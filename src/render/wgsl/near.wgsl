// The shade between things that stand close together: contact shadows of the sun, and how much of the sky a crevice sees. Both are looked up in the depth of the finished picture (src/render/near.ts, docs/near.md). frame.wgsl is put in front.

// ================================================================ contact shadows
// The method of Bend Studio (Days Gone), as Godot 4.8 uses it. Every pixel looks along the line from itself to the sun in the picture. All pixels of one line are worked on together, 64 at a time, and share what they have read: so 60 or 250 looks per pixel cost only two or five.
//
//   Copyright 2023 Sony Interactive Entertainment, https://www.bendstudio.com, Apache License 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Changed: WGSL, one precision, dark lines are skipped, darkness instead of light is written.
//   The perspective trick and the numbers for reversed depth follow Godot Engine (MIT, © 2014-present Godot Engine contributors).
struct Ray {
  light: vec4f,                         // the sun in the picture: pixels, its depth, 1 = in front of the camera, -1 = behind it
  size: vec2i, offset: vec2i,           // pixels of the picture; first group of this dispatch
  thick: f32, soft: f32, phase: f32, free: f32,   // depth that a thing is thought to have, share of its distance; noise at the rim of a shadow; number of the picture for it
}
@group(1) @binding(0) var worldDepth: texture_depth_2d;
@group(1) @binding(1) var worldColor: texture_2d<f32>;
@group(1) @binding(2) var darkOut: texture_storage_2d<r32float, write>;
@group(1) @binding(3) var<uniform> R: Ray;

const WAVE = 64;
/** How often every line is read: 2 = 63 looks along it, 3 = 127, 4 = 191, 5 = 255. */
override READS: i32 = 3;
var<workgroup> stored: array<f32, READS * WAVE>;
var<workgroup> lit: atomic<u32>;

fn depth_at(p: vec2i) -> f32 { if (any(p < vec2i(0)) || any(p >= R.size)) { return 0; } return textureLoad(worldDepth, p, 0); }
@compute @workgroup_size(64) fn contact(@builtin(workgroup_id) group: vec3u, @builtin(local_invocation_index) thread: u32) {
  let g = vec3i(group); let t = i32(thread);
  // the line of this group: 64 pixels from start towards the sun
  let mid = floor(R.light.xy) + .5; let part = R.light.xy - mid; var xy = g.yz * WAVE + R.offset; let way = sign(xy); let flat = abs(xy.x + way.y) < abs(xy.y - way.x); xy += select(vec2i(0, -way.x), vec2i(way.y, 0), flat) * g.x;
  let q = vec2f(xy); let wide = abs(q.x) > abs(q.y); let main = select(q.y, q.x, wide); let frac = select(part.y, part.x, wide) * select(1.0, -1.0, main > 0); let from_ = abs(main); let start = q + mid; let end = mix(R.light.xy, start, (from_ - f32(WAVE) + frac) / (from_ + frac));
  let hi = max(start, end); let lo = min(start, end); if (any(hi < vec2f(0)) || any(lo > vec2f(R.size))) { return; }
  // this pixel, and how it goes on: every further read is 64 pixels along the line
  let to = -R.light.w; let k = f32(select(63 - t, t, R.light.w > 0)); var at = mix(start, end, k / f32(WAVE)); let gone = from_ - k + frac; let step = (start - end) * to; let here = vec2i(floor(at));
  let own = depth_at(here); let a = select(0.0, textureLoad(worldColor, max(here, vec2i(0)), 0).a, own > 0); let sunny = own > 0 && a > 0 && shares_of(a).sun > .02; if (sunny) { atomicStore(&lit, 1u); }
  workgroupBarrier(); let any_lit = atomicLoad(&lit) > 0u;
  if (any_lit) { for (var i = 0; i < READS; i++) {
    let p = vec2i(floor(at)); let side = select(-1, 1, fract(select(at.x, at.y, wide)) > .5); let z = depth_at(p); let z2 = depth_at(p + select(vec2i(side, 0), vec2i(0, side), wide)); let far = abs(z - z2);
    // between two pixels of one surface the farther one counts, or a slope would shade itself
    let casts = select(z - far, z, far > z * .02); let d = gone + f32(WAVE * i) * to; stored[i * WAVE + t] = select(1e10, (casts - R.light.z) / d, i == 0 || d > 0); at += step;
  } }
  workgroupBarrier(); if (own <= 0) { return; } if (!sunny) { textureStore(darkOut, here, vec4f(0)); return; }
  // in this space all lines to the sun are parallel: whoever has the same number as this pixel stands in its light
  let scale = min(gone + to, 1 / R.thick) * gone / own; let mine = (own - R.light.z) / gone * scale + 1 + R.soft * fract(52.9829189 * fract(dot(vec2f(here) + R.phase * 5.588238, vec2f(.06711056, .00583715)))); var hard = 1.0; var parts = vec4f(1); let n = (READS - 1) * WAVE - 1;
  for (var i = 0; i < 4; i++) { hard = min(hard, abs(mine - stored[t + 1 + i] * scale)); }
  for (var i = 4; i < n; i++) { let end = f32(max(i + 9 - n, 0)) / 9 * .75; parts[i & 3] = min(parts[i & 3], abs(mine - stored[t + 1 + i] * scale) + end); }
  parts = clamp(parts * 2 - 1, vec4f(0), vec4f(1)); textureStore(darkOut, here, vec4f(1 - min(sat(hard * 2 - 1), dot(parts, vec4f(.25)))));
}

// ================================================================ ambient occlusion
/** For both effects; fog() in passes.wgsl reads it too. */
struct Near {
  contact: f32, ao: f32, car: f32, show: f32,       // strengths of the two, share of the second one on cars (their own crevices are baked); picture for tests: 1 = the sky's share, 2 = contact shadows, 3 = share of the sun
  radius: f32, most: f32, slices: f32, steps: f32,  // how far away things still hide the sky, m and at most pixels; directions, looks on each of the two sides
  size: vec2f, thick: f32, every: f32,              // pixels of the picture that this is worked out in; depth of things, m; one of so many pixels of the world, across
  which: vec2f, spare: vec2f,                       // and which of them: another one in every picture, the same everywhere, so that places and directions are exact
}
@group(1) @binding(4) var<uniform> N: Near;
@group(1) @binding(5) var farOut: texture_storage_2d<r32float, write>;
@group(1) @binding(6) var farIn: texture_2d<f32>;
@group(1) @binding(7) var openOut: texture_storage_2d<r32float, write>;
@group(1) @binding(8) var openIn: texture_2d<f32>;
@group(1) @binding(9) var skyOut: texture_storage_2d<rgba16float, write>;

/** Distances along the view. */
@compute @workgroup_size(8, 8) fn far_small(@builtin(global_invocation_id) id: vec3u) {
  let p = vec2i(id.xy); if (any(p >= vec2i(N.size))) { return; } let z = textureLoad(worldDepth, min(p * i32(N.every) + vec2i(N.which), vec2i(textureDimensions(worldDepth)) - 1), 0); textureStore(farOut, p, vec4f(V.near / max(z, 1e-7)));
}

fn far_at(p: vec2i) -> f32 { return textureLoad(farIn, clamp(p, vec2i(0), vec2i(N.size) - 1), 0).r; }
/** Place in front of the camera: right, up, away. */
fn seen_at(p: vec2i, d: f32) -> vec3f { let uv = (vec2f(p) * N.every + N.which + .5) * V.size.zw * 2 - 1; return vec3f(uv.x * V.tanX, -uv.y * V.tanY, 1) * d; }
/** Sectors from a to b (0 .. 1) of the 32 of one slice. */
fn sectors(a: f32, b: f32) -> u32 { let i = u32(sat(a) * 32); let n = u32(ceil(sat(b) * 32 - sat(a) * 32 - .5)); if (n == 0u || i > 31u) { return 0; } return select((1u << n) - 1u, 0xffffffffu, n > 31u) << i; }

/** Slices through the half ball above the surface. In each of them the things around hide 32 sectors one by one, and each has a depth: light passes behind a blade of grass (Therrien, Levesque, Gilet: Screen Space Indirect Lighting with Visibility Bitmask, 2023).
    A slice is compared with the open half ball of its own, so a slope that nothing stands on stays bright however few slices there are. */
@compute @workgroup_size(8, 8) fn sky_share(@builtin(global_invocation_id) id: vec3u) {
  let p = vec2i(id.xy); if (any(p >= vec2i(N.size))) { return; } let d = far_at(p); let px = N.size.y / (2 * V.tanY * d); let fade = smoothstep(1.5, 5.0, N.radius * px); if (fade <= 0 || d > 1e4) { textureStore(openOut, p, vec4f(1)); return; }
  let c = seen_at(p, d); let r = min(N.radius, N.most / px); let reach = r * px;
  // the normal, from the flatter one of the two sides
  let l = c - seen_at(p - vec2i(1, 0), far_at(p - vec2i(1, 0))); let o = seen_at(p + vec2i(1, 0), far_at(p + vec2i(1, 0))) - c; let u = c - seen_at(p - vec2i(0, 1), far_at(p - vec2i(0, 1))); let b = seen_at(p + vec2i(0, 1), far_at(p + vec2i(0, 1))) - c;
  let v = -normalize(c); var n = normalize(cross(select(b, u, abs(u.z) < abs(b.z)), select(o, l, abs(l.z) < abs(o.z)))); if (dot(n, v) < 0) { n = -n; }
  let nz = noise4(vec2f(p), F.frame); var sum = 0.0; var ws = 0.0; let q = c + n * (.002 + .0012 * d);
  for (var s = 0.0; s < N.slices; s += 1) {
    let phi = (s + nz.x) / N.slices * PI; let e = vec2f(cos(phi), sin(phi)); let dir = vec3f(e.x, -e.y, 0); let side = normalize(dir - v * dot(dir, v)); let axis = cross(side, v); let m = n - axis * dot(n, axis); let w = length(m); if (w < 1e-3) { continue; }
    // angles from the view towards `side`; sine of the angle to the normal = place in the slice, weighted like the light of an even sky
    let sn = dot(m, side) / w; let cn = dot(m, v) / w; let lean = axis * (dot(n, axis) / w); var bits = 0u;
    for (var h = -1.0; h < 2; h += 2) { for (var k = 0.0; k < N.steps; k += 1) {
      let f = (k + nz.y) / N.steps; let at = p + vec2i(round(e * (h * (1.2 + (reach - 1.2) * f * f)))); if (any(at < vec2i(0)) || any(at >= vec2i(N.size))) { break; } let z = far_at(at); let g = seen_at(at, z) - q; let len = length(g); let near = 1 - smoothstep(.5, 1.0, len / r); if (near <= 0) { continue; }
      // looks fall on whole pixels, beside the slice: what counts is how high a thing stands above the surface, or steep faces would hide themselves
      let x0 = vec2f(dot(g, side), dot(g, v)) + vec2f(sn, cn) * dot(g, lean); let x1 = x0 - vec2f(0, N.thick * near); if (x0.y * cn + x0.x * sn <= 0 && x1.y * cn + x1.x * sn <= 0) { continue; }
      let i0 = place_in(x0, sn, cn); let i1 = place_in(x1, sn, cn); bits |= sectors(min(i0, i1), max(i0, i1));
    } }
    sum += w * (1 - f32(countOneBits(bits)) / 32); ws += w;
  }
  textureStore(openOut, p, vec4f(mix(1, sum / max(ws, 1e-4), fade)));
}
/** A direction of the slice (along side, along the view) as its place in the open half circle around the normal, 0 .. 1. */
fn place_in(x: vec2f, sn: f32, cn: f32) -> f32 { let s = (x.x * cn - x.y * sn) / max(length(x), 1e-5); return select(select(0.0, 1.0, s > 0), s * .5 + .5, x.y * cn + x.x * sn > 0); }

/** Takes the grain out, over things at the same distance only. Result: share of the sky, distance. */
@compute @workgroup_size(8, 8) fn sky_soft(@builtin(global_invocation_id) id: vec3u) {
  let p = vec2i(id.xy); if (any(p >= vec2i(N.size))) { return; } let d = far_at(p); var sum = 0.0; var ws = 0.0; let hi = vec2i(N.size) - 1; let gx = min(abs(far_at(p + vec2i(1, 0)) - d), abs(far_at(p - vec2i(1, 0)) - d)); let gy = min(abs(far_at(p + vec2i(0, 1)) - d), abs(far_at(p - vec2i(0, 1)) - d)); let slope = vec2f(gx, gy);
  for (var y = -2; y <= 2; y++) { for (var x = -2; x <= 2; x++) { let q = clamp(p + vec2i(x, y), vec2i(0), hi); let o = vec2f(f32(x), f32(y)); let w = exp(-.28 * dot(o, o) - max(abs(far_at(q) - d) - dot(abs(o), slope), 0) / (.012 * d + .01)); sum += textureLoad(openIn, q, 0).r * w; ws += w; } }
  textureStore(skyOut, p, vec4f(sum / ws, d, 0, 0));
}
