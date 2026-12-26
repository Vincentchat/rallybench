// Makes the pictures that the sky of the thunderstorm is made of (docs/weather.md, step 9). dome.wgsl comes before it, storm_sky.ts runs it.
//   grain   a ball of noise, once
//   torn    a flat pattern for the torn clouds that run low over the wood, once
//   clouds  the sky all round: a march through two layers of cloud, some rows of it for every picture of the game
//   strike  the lines of a bolt, once for every bolt
struct Make {
  way: vec2f, turn: f32, row: f32,      // how far the clouds have come, m; seconds, for their slow change; first row of this dispatch
  to: vec2f, which: f32, shafts: f32,   // where the wind blows to; which of the three pictures; how much rain hangs from the clouds
  bolt: vec4f,                          // how many pieces the bolt has; free
}
@group(0) @binding(0) var<uniform> M: Make;
@group(0) @binding(1) var picture: texture_storage_2d<rgba16float, write>;
@group(0) @binding(2) var grains: texture_3d<f32>;
@group(0) @binding(3) var wrap: sampler;
@group(0) @binding(4) var<storage, read> lines: array<vec4f>;
@group(0) @binding(5) var ball: texture_storage_3d<rgba8unorm, write>;

fn clip(x: f32) -> f32 { return clamp(x, 0.0, 1.0); }
fn mixed(p: vec3u) -> vec3u { var v = p * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> vec3u(16u); v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return v; }
fn three(c: vec3i, n: i32, seed: u32) -> vec3f { let q = vec3u(((c % n) + n) % n); return vec3f(mixed(q + vec3u(seed * 131u, seed * 57u, seed * 17u)) >> vec3u(8u)) / 16777215.0; }
/** Smooth noise that repeats after n cells, -1 .. 1. */
fn soft(p: vec3f, n: i32, seed: u32) -> f32 {
  let c = vec3i(floor(p)); let f = p - floor(p); let u = f * f * f * (f * (f * 6 - 15) + 10); var s = 0.0;
  for (var i = 0; i < 8; i++) { let o = vec3i(i & 1, (i >> 1) & 1, i >> 2); let g = three(c + o, n, seed) * 2 - 1; let w = mix(1 - u, u, vec3f(o)); s += dot(g, f - vec3f(o)) * w.x * w.y * w.z; } return s * 1.15;
}
/** Round heads like those of cauliflower, 1 in the middle of one .. 0 between them. */
fn heads(p: vec3f, n: i32, seed: u32) -> f32 {
  let c = vec3i(floor(p)); let f = p - floor(p); var d = 9.0;
  for (var z = -1; z <= 1; z++) { for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) { let o = vec3i(x, y, z); let r = vec3f(o) + three(c + o, n, seed) - f; d = min(d, dot(r, r)); } } } return clip(1 - sqrt(d));
}
/** r: smooth noise of several sizes, g: heads of several sizes, b: other smooth noise, a: fine heads. */
@compute @workgroup_size(4, 4, 4) fn grain(@builtin(global_invocation_id) id: vec3u) {
  let p = (vec3f(id) + .5) / vec3f(textureDimensions(ball)); let r = soft(p * 5, 5, 1) + soft(p * 10, 10, 2) * .5 + soft(p * 20, 20, 3) * .25 + soft(p * 40, 40, 4) * .12;
  let g = heads(p * 6, 6, 5) * .58 + heads(p * 12, 12, 6) * .28 + heads(p * 24, 24, 7) * .14; let b = soft(p * 7, 7, 8) + soft(p * 14, 14, 9) * .5 + soft(p * 28, 28, 10) * .25; let a = heads(p * 16, 16, 11) * .6 + heads(p * 32, 32, 12) * .4;
  textureStore(ball, id, clamp(vec4f(r * .62 + .5, g * 1.35 - .08, b * .66 + .5, a * 1.3 - .05), vec4f(0), vec4f(1)));
}
fn n3(p: vec3f) -> vec4f { return textureSampleLevel(grains, wrap, p, 0.0); }

fn head(p: vec2f) -> f32 { let w = (n3(vec3f(p, .21)).rb - .5) * .11; let q = p + w; let v = (n3(vec3f(q * 2, .13)).rb - .5) * .030; return n3(vec3f(q, .63)).g * .60 + n3(vec3f(q * 2 + v, .37)).g * .27 + n3(vec3f(q * 5 + v * 2, .82)).a * .13; }
/** The flat pattern: r = where there is a shred, g = its torn edge, b = heads of cloud, light on the side of the evening sky and dark behind, a = fine grain. Two steps of rim on every side, so it can be read with smoothing across its end. */
@compute @workgroup_size(8, 8) fn torn(@builtin(global_invocation_id) id: vec3u) {
  if (any(id.xy >= vec2u(1028u))) { return; } let p = (vec2f(id.xy) - 1.5) / TORN_SIZE; let w = (n3(vec3f(p, .21)).rb - .5) * .16; let a = n3(vec3f(p + w, .63)); let b = n3(vec3f(p * 3 + w * 2, .37)); let c = n3(vec3f(p * 7 + w, .82)); let h = head(p); let lit = clip(.5 + (h - head(p + CLEAR * .008)) * 2.2 + (h - head(p + CLEAR * .035)) * 1.7 + (.42 - h) * .5);
  textureStore(picture, vec2i(TORN_AT) - 2 + vec2i(id.xy), vec4f(a.r * .75 + a.b * .25, b.r * .55 + c.g * .45, lit, c.r * .5 + b.a * .5));
}

// ---------------------------------------------------------------- the clouds
/** Height of the underside of the clouds above a place, m, and how much of it hangs down there 0 .. 1. It is one closed ceiling with deep folds: rolls that lie across the wind hang down to 350 m, between them it goes up to 1700 m, and all of it is made of heads.
    fine = how much of the small shapes can still be seen from here. */
fn under(p: vec3f, fine: f32) -> vec2f {
  let t = M.turn; let w = (n3(vec3f(p.xy / 9700, .13 + t * .0011)).rb - .5) * 3400; let q = p.xy + w; let along = dot(q, M.to); let across = dot(q, vec2f(-M.to.y, M.to.x));
  let roll = n3(vec3f(along / 11500, across / 26000, .71 + t * .0005)).r; let much = n3(vec3f(q / 21000, .37 + t * .0007)).b; let hang = smoothstep(.40, .63, roll * .72 + much * .28);
  let swirl = p + vec3f(w * .35, 0); let big = n3(vec3f(swirl.xy / 9000, p.z / 6500 + t * .0014)).g; let mid = n3(vec3f(swirl.xy / 3000, p.z / 2600 + t * .003)).g; let small = n3(p / vec3f(900, 900, 700) + vec3f(0, 0, t * .006)).g; let tiny = n3(p / 330 + vec3f(.3, .1, t * .012)).a;
  return vec2f(1800 - 1050 * hang - 1350 * (big - .35) - 560 * (mid - .4) - (130 * (small - .4) + 30 * (tiny - .4)) * fine, hang);
}
/** Colours are made later; here it is only light. r: by day, g: when it flashes inside the clouds there, b: when a bolt lights them from below, a: how much of the light behind the rain at the horizon comes through. */
@compute @workgroup_size(8, 4) fn clouds(@builtin(global_invocation_id) id: vec3u) {
  let y = u32(M.row) + id.y; if (y >= u32(DOME.y)) { return; } let texel = vec2i(i32(id.x), i32(y)); let dir = dome_dir(vec2f(f32(id.x), f32(y)) + .5); let up = max(dir.z, .010); let j = f32(mixed(vec3u(id.x, y, 77u)).x >> 8u) / 16777215.0; let flat = dir.xy / max(length(dir.xy), .05);
  var left = 1.0; var c = vec3f(0); var t = 260 / up * (.9 + .1 * j);
  for (var i = 0; i < 110; i++) {
    let z = up * t; if (z > 2100 || t > 46000) { break; } let q = vec3f(dir.xy * t, z); let p = vec3f(q.xy - M.way, z); let fine = smoothstep(16000.0, 3000.0, t); let u = under(p, fine);
    let base = u.x; let deep = z - base;
    // still below them: as far as it is safe to go
    if (deep < -14) { t += clamp(-deep * .62 / (up + .55), 30 + t * .004, 1500.0); continue; }
    let step = (34 + t * .0052) * (.7 + .6 * f32(mixed(vec3u(id.x, y, u32(i))).x >> 8u) / 16777215.0); let near = under(p + vec3f(CLEAR * 130, -20), fine).x; let next = under(p + vec3f(CLEAR * 420, -60), fine).x; let wide = under(p + vec3f(CLEAR * 1300, -120), .3).x; let face = clip(.26 + (near - base) / 420 + (next - base) / 950 + (wide - base) / 2300); let h = clip((z - 420) / 1150); let hole = smoothstep(.50, .78, n3(vec3f(p.xy / 12500, .83)).b) * h; let fold = clip(1 - deep / 260);
    let day = .006 + .018 * h + .110 * h * h * h + .20 * hole + (.040 + .42 * h) * face * face * face * fold; let inside = .004 + .06 * h * h + .55 * h * h * h + .70 * hole + .60 * face * face * face * h; let below = (.03 + 1.05 * face * face * face) * (.25 + .75 * fold);
    let a = 1 - exp(-smoothstep(-14.0, 120.0, deep) * step / 58); let air = exp(-t / 17000); c += mix(vec3f(.105, .20, .10), vec3f(day, inside, below), air) * (a * left); left *= 1 - a; if (left < .012) { left = 0; break; } t += step;
  }
  c += vec3f(.105, .20, .10) * left; c = mix(c, vec3f(.105, .20, .10), .9 * smoothstep(.020, -.045, dir.z - .020 - .12 * n3(vec3f(f32(id.x) / DOME.x * 3, .37, .52)).b));       // so near the horizon the march ends before it has met all clouds: haze instead
  // rain that hangs from the clouds, a few kilometres away: it slants with the wind and stands in front of all of them
  let turn = f32(id.x) / DOME.x; let slant = dir.z * dot(vec2f(-flat.y, flat.x), M.to) * .30; let stripe = n3(vec3f((turn + slant) * 1, dir.z * .9 + .2, .44)).b * .60 + n3(vec3f((turn + slant) * 2, dir.z * 1.6, .91)).b * .40; var wet = 1.0;
  for (var i = 0; i < 9; i++) { let far = 1500 * exp2((f32(i) + j) * .33); let z = far * dir.z / max(length(dir.xy), .05); let n = n3(vec3f((flat * far - M.way * .55 + M.to * (z * .6)) / 46000, .27 + M.turn * .0003)).b; wet *= exp(-smoothstep(.36, .74, n) * smoothstep(1500.0, 200.0, z) * .62 * M.shafts * (.55 + .9 * smoothstep(.2, .8, stripe))); }
  let shaft = 1 - wet; c = c * wet + vec3f(.095, .27, .20) * (shaft * (.90 + .2 * stripe)); 
  textureStore(picture, texel + vec2i(0, i32(M.which * DOME.y)), vec4f(c, wet * wet));
}

// ---------------------------------------------------------------- the bolt
/** Distance to the nearest piece of the main line and of the branches, in heights of the box; a thin branch counts as farther away. */
@compute @workgroup_size(8, 8) fn strike(@builtin(global_invocation_id) id: vec3u) {
  if (any(id.xy >= vec2u(BOLT_SIZE))) { return; } let p = (vec2f(id.xy) + .5 - vec2f(BOLT_SIZE.x * .5, 0)) / BOLT_SIZE.y; var d = vec2f(9); let n = u32(M.bolt.x);
  for (var i = 0u; i < n; i++) { let l = lines[2 * i]; let wide = lines[2 * i + 1].x; let e = l.zw - l.xy; let q = p - l.xy; let r = q - e * clip(dot(q, e) / max(dot(e, e), 1e-9)); let m = length(r) / wide; if (wide > .9) { d.x = min(d.x, m); } else { d.y = min(d.y, m); } }
  textureStore(picture, vec2i(BOLT_AT) + vec2i(id.xy), vec4f(d, 0, 1));
}
