// Depth of field of a real lens. How wide a point is smeared follows from focal length, aperture and distance (thin lens); in 1 / distance that is a straight line, so everything here counts in 1 / m.
//   measure  1 / distance of every pixel, steadied over time     aim     where the lens is focused
//   halve, shrink  half the size with two coarser levels         tiles, reach  how far something near can smear into this place
//   gather   light of the opening, near and far apart            fill    closes the gaps between the samples         join  over the sharp picture
// The far layer never takes light from something sharp in front of it. The near layer lies over everything with soft edges and covers only as much as there really is: a blade of grass, thinner than a pixel of the half picture, must not hide the car.
// Where something near was, the far layer holds what was seen beside it.
struct Lens {
  size: vec4f,      // picture: width, height, 1 / width, 1 / height
  half: vec4f,      // the same of the half picture
  view: vec4f,      // tangents of half the opening; radius of the blur in pixels per 1/m away from the focus; focal length, m
  aim: vec4f,       // wanted 1 / distance; 1 = look for it in the middle of the picture; seconds to get there; seconds since the last picture
  most: vec4f,      // largest radius, pixels; cat's eyes; width of a tile in pixels of the half picture; rings of samples
  cabin: vec4f,     // 1 / near plane of the depth of the cabin (0 = there is none); its shift in uv; 1 / distance of what has no depth
  grid: vec4f,      // tiles; samples; 1 = show what is sharp
  more: vec4f,      // 1 = forget the last pictures; 1 / distance of the own car, 0 = the camera sits in it; 1 = the own car is always sharp
}
struct Eye { d: f32, speed: f32, k: f32, ready: f32 }
@group(0) @binding(0) var<uniform> P: Lens;
@group(0) @binding(1) var<storage, read_write> E: Eye;
@group(0) @binding(2) var<storage, read> eye: Eye;
@group(0) @binding(3) var color: texture_2d<f32>;
@group(0) @binding(4) var motion: texture_2d<f32>;                       // way of the pixel in uv, distance (taa.wgsl)
@group(0) @binding(5) var cabin: texture_depth_2d;
@group(0) @binding(6) var was: texture_2d<f32>;
@group(0) @binding(7) var away: texture_2d<f32>;                         // 1 / distance
@group(0) @binding(17) var thin: texture_2d<f32>;                        // half picture, only what is nearer than the focus, times a; a = share of the pixel that it fills
@group(0) @binding(8) var layer: texture_2d<f32>;                        // half picture, a = radius of its blur in its own pixels, negative = nearer than the focus
@group(0) @binding(9) var tile: texture_2d<f32>;
@group(0) @binding(10) var far_in: texture_2d<f32>;                      // times a; a = 1 where something far is
@group(0) @binding(11) var near_in: texture_2d<f32>;                     // times a; a = how much it covers
@group(0) @binding(12) var lin: sampler;
@group(0) @binding(13) var<storage, read> disc: array<vec4f>;            // places in the opening of the lens, z = distance from its middle before it got its shape
@group(0) @binding(14) var one: texture_storage_2d<r32float, write>;
@group(0) @binding(15) var dst: texture_storage_2d<rgba16float, write>;
@group(0) @binding(16) var dst2: texture_storage_2d<rgba16float, write>;

fn clean(c: vec3f) -> vec3f { return clamp(select(c, vec3f(0), (bitcast<vec3u>(c) & vec3u(0x7fffffff)) > vec3u(0x7f800000)), vec3f(0), vec3f(120)); }
/** Radius of the blur in pixels of the picture; positive = behind the focus. */
fn blur_of(d: f32) -> f32 { return clamp(eye.k * (eye.d - d), -P.most.x, P.most.x); }
/** Does it belong to the near layer? a = radius in pixels of the half picture. */
fn is_near(a: f32) -> f32 { return smoothstep(.1, .6, -a); }

// ---------------------------------------------------------------- distance
fn raw(p: vec2i) -> vec3f {                                              // 1 / distance along the view, way of the pixel
  let uv = (vec2f(clamp(p, vec2i(0), vec2i(P.size.xy) - 1)) + .5) * P.size.zw;
  if (P.cabin.x > 0) { let n = vec2f(textureDimensions(cabin)); let z = textureLoad(cabin, clamp(vec2i((uv + P.cabin.yz) * n), vec2i(0), vec2i(n) - 1), 0); if (z > 0) { return vec3f(z * P.cabin.x, 0, 0); } }
  let m = textureLoad(motion, vec2i(uv * vec2f(textureDimensions(motion))), 0); if (m.z <= 0) { return vec3f(P.cabin.w, 0, 0); }
  if (P.more.z > .5 && m.w < .75) { return vec3f(select(eye.d, P.aim.x, P.aim.y < .5), m.xy); }      // as if it were in the focus: neither soft itself nor smeared over the road
  let c = (uv * 2 - 1) * P.view.xy; let d = sqrt(1 + dot(c, c)) / min(m.z, 60000); return vec3f(select(d, max(d, P.more.y), m.w < .75), m.xy);        // letters on the windows have the depth of what one sees through the glass
}
/** The depth trembles with the shift of the anti-aliasing while the picture does not: twigs would flicker between sharp and soft. */
@compute @workgroup_size(8, 8) fn measure(@builtin(global_invocation_id) id: vec3u) {
  let p = vec2i(id.xy); if (any(p >= vec2i(P.size.xy))) { return; } let now = raw(p); var lo = now.x; var hi = now.x;
  for (var k = 0; k < 4; k++) { let q = raw(p + select(vec2i(0, k * 2 - 5), vec2i(k * 2 - 1, 0), k < 2)).x; lo = min(lo, q); hi = max(hi, q); }
  let back = (vec2f(p) + .5) * P.size.zw - now.yz; var d = now.x; if (P.more.x < .5 && all(back > vec2f(0)) && all(back < vec2f(1))) { d = mix(clamp(textureLoad(was, vec2i(back * P.size.xy), 0).x, lo, hi), d, .14); }
  textureStore(one, p, vec4f(d, 0, 0, 0));
}
@compute @workgroup_size(1) fn aim() {
  var want = P.aim.x;
  if (P.aim.y > .5) {                                                    // 25 places in the middle: the nearer ones win, but a twig in front of them does not
    var L: array<f32, 25>;
    for (var i = 0; i < 25; i++) { let o = (vec2f(f32(i % 5), f32(i / 5)) - 2) * .017 * P.size.y; let q = textureLoad(away, vec2i(P.size.xy * .5 + o), 0).x; var j = i; while (j > 0 && L[max(j - 1, 0)] < q) { L[j] = L[j - 1]; j--; } L[j] = q; }
    want = 0; for (var i = 4; i < 12; i++) { want += L[i] / 8; }
  }
  if (E.ready != 1 || P.more.x > .5 || P.aim.z < .02 || !(E.d >= 0 && E.d < 1000) || !(abs(E.speed) < 1e5)) { E.d = want; E.speed = 0; E.ready = 1; }
  else { let w = 4 / P.aim.z; let h = min(P.aim.w, .1) / 4; for (var i = 0; i < 4; i++) { E.speed += (w * w * (want - E.d) - 2 * w * E.speed) * h; E.d = max(E.d + E.speed * h, 0.0); } }
  E.k = P.view.z / max(1 - P.view.w * E.d, .1);
}

// ---------------------------------------------------------------- half the size
/** Four pixels become one. The nearest decides how soft it is, and pixels at another depth count little. */
fn weights(c: array<vec4f, 4>) -> vec4f { let a = vec4f(c[0].a, c[1].a, c[2].a, c[3].a); let m = min(min(a.x, a.y), min(a.z, a.w)); return saturate(1 - (a - m) / (1 + abs(m) * .5)); }
fn four(c: array<vec4f, 4>, w: vec4f) -> vec4f {
  let m = min(min(c[0].a, c[1].a), min(c[2].a, c[3].a)); let s = dot(w, vec4f(1));
  return vec4f((c[0].rgb * w.x + c[1].rgb * w.y + c[2].rgb * w.z + c[3].rgb * w.w) / s, m);
}
@compute @workgroup_size(8, 8) fn halve(@builtin(global_invocation_id) id: vec3u) {
  if (any(vec2f(id.xy) >= P.half.xy)) { return; } var c: array<vec4f, 4>; let hi = vec2i(P.size.xy) - 1;
  for (var k = 0; k < 4; k++) { let p = min(vec2i(id.xy) * 2 + vec2i(k & 1, k >> 1), hi); c[k] = vec4f(clean(textureLoad(color, p, 0).rgb), blur_of(textureLoad(away, p, 0).x) * .5); }
  let w = weights(c); textureStore(dst, id.xy, four(c, w)); var t = vec4f(0); for (var k = 0; k < 4; k++) { t += vec4f(c[k].rgb, 1) * w[k] * is_near(c[k].a) * .25; } textureStore(dst2, id.xy, t);
}
@compute @workgroup_size(8, 8) fn shrink(@builtin(global_invocation_id) id: vec3u) {
  var c: array<vec4f, 4>; var t = vec4f(0); let hi = vec2i(textureDimensions(layer)) - 1; for (var k = 0; k < 4; k++) { let p = min(vec2i(id.xy) * 2 + vec2i(k & 1, k >> 1), hi); c[k] = textureLoad(layer, p, 0); t += textureLoad(thin, p, 0) * .25; } textureStore(dst, id.xy, four(c, weights(c))); textureStore(dst2, id.xy, t);
}
/** The widest blur of something near in a tile. */
@compute @workgroup_size(4, 4) fn tiles(@builtin(global_invocation_id) id: vec3u) {
  if (any(vec2f(id.xy) >= P.grid.xy)) { return; } let n = i32(P.most.z) / 2; let hi = vec2i(textureDimensions(layer)) - 1; var m = 0.0;
  for (var y = 0; y < n; y++) { for (var x = 0; x < n; x++) { m = max(m, -textureLoad(layer, min(vec2i(id.xy) * n + vec2i(x, y), hi), 0).a); } } textureStore(dst, id.xy, vec4f(m, 0, 0, 0));
}
@compute @workgroup_size(4, 4) fn reach(@builtin(global_invocation_id) id: vec3u) {
  let hi = vec2i(P.grid.xy) - 1; if (any(vec2i(id.xy) > hi)) { return; } var m = 0.0;
  for (var y = -1; y < 2; y++) { for (var x = -1; x < 2; x++) { m = max(m, textureLoad(tile, clamp(vec2i(id.xy) + vec2i(x, y), vec2i(0), hi), 0).x); } } textureStore(dst, id.xy, vec4f(m, 0, 0, 0));
}

// ---------------------------------------------------------------- the opening of the lens
/** Towards the corners the barrel of the lens cuts the opening from two sides. */
fn open(o: vec2f, s: vec2f) -> bool { let a = o + s; let b = o - s; return max(dot(a, a), dot(b, b)) <= 1.0001; }
@compute @workgroup_size(8, 8) fn gather(@builtin(global_invocation_id) id: vec3u) {
  let p = vec2i(id.xy); if (any(vec2f(id.xy) >= P.half.xy)) { return; }
  let uv = (vec2f(p) + .5) * P.half.zw; let c = textureLoad(layer, p, 0); let mine = c.a; let n = u32(P.grid.z); let ring = P.most.w; let top = f32(textureNumLevels(layer) - 1);
  let cat = (uv * 2 - 1) * vec2f(P.size.x * P.size.w, 1) * P.most.y * .32; let whole = dot(cat, cat) < 1e-5; var far = vec4f(0); var near = vec4f(0);
  if (mine > .2) {                                                       // light from behind the focus
    var s = vec4f(c.rgb, 1); let level = clamp(log2(max(mine / ring, 1.0)), 0.0, top);
    for (var i = 0u; i < n; i++) { let o = disc[i]; if (!whole && !open(o.xy, cat)) { continue; } let q = textureSampleLevel(layer, lin, uv + o.xy * mine * P.half.zw, level); s += vec4f(q.rgb, 1) * saturate(min(q.a, mine) - o.z * mine + 1); }
    far = vec4f(s.rgb / s.a, 1);
  }
  let r = textureLoad(tile, p / i32(P.most.z), 0).x;
  if (r > .35) {                                                         // light from in front of it: each point spreads over the area of its own blur
    let R = r + .5; var s = vec4f(0); var b = vec4f(0); var kept = 1.0; let level = clamp(log2(max(R / ring, 1.0)), 0.0, top); let l = i32(level + .5); let n0 = vec2f(textureDimensions(layer, l));
    if (mine < 0) { s = textureLoad(thin, p, 0) / max((.5 - mine) * (.5 - mine), 1.0); } else { b = vec4f(c.rgb, 1); }
    for (var i = 0u; i < n; i++) {
      let o = disc[i]; if (!whole && !open(o.xy, cat)) { continue; } let at = uv + o.xy * R * P.half.zw; let q = textureSampleLevel(layer, lin, at, level); kept += 1;
      let a = .5 - textureLoad(layer, vec2i(clamp(at, vec2f(0), vec2f(.99999)) * n0), l).a;      // between something near and something far there is no blur in between
      if (a > .5) { s += textureSampleLevel(thin, lin, at, level) * saturate(a + .5 - o.z * R) / max(a * a, 1.0); } b += vec4f(q.rgb, 1) * saturate(1 + q.a);
    }
    let front = s.rgb / max(s.a, 1e-5); if (s.a > 1e-5) { near = vec4f(front, 1) * saturate(s.a * R * R / kept); }
    if (mine < 0) { if (b.a > .5) { far = vec4f(b.rgb / b.a, 1); } else if (s.a > 1e-5) { far = vec4f(front, 1); } }
  }
  textureStore(dst, p, far); textureStore(dst2, p, near);
}
@compute @workgroup_size(8, 8) fn fill(@builtin(global_invocation_id) id: vec3u) {
  let p = vec2i(id.xy); if (any(vec2f(id.xy) >= P.half.xy)) { return; } let uv = (vec2f(p) + .5) * P.half.zw; var f = textureLoad(far_in, p, 0); var n = textureLoad(near_in, p, 0); let k = .55 / P.most.w;
  let a = max(textureLoad(layer, p, 0).a, 0.0) * k; let b = textureLoad(tile, p / i32(P.most.z), 0).x * k;
  if (a > .3) { for (var i = 0; i < 8; i++) { let t = f32(i) * .7853982 + .39; f += textureSampleLevel(far_in, lin, uv + vec2f(cos(t), sin(t)) * a * P.half.zw, 0); } f /= 9; }
  if (b > .3) { for (var i = 0; i < 8; i++) { let t = f32(i) * .7853982 + .39; n += textureSampleLevel(near_in, lin, uv + vec2f(cos(t), sin(t)) * b * P.half.zw, 0); } n /= 9; }
  textureStore(dst, p, f); textureStore(dst2, p, n);
}

// ---------------------------------------------------------------- over the sharp picture
@compute @workgroup_size(8, 8) fn join(@builtin(global_invocation_id) id: vec3u) {
  let p = vec2i(id.xy); if (any(vec2f(id.xy) >= P.size.xy)) { return; } let uv = (vec2f(p) + .5) * P.size.zw; let b = blur_of(textureLoad(away, p, 0).x); var c = clean(textureLoad(color, p, 0).rgb);
  if (P.grid.w > .5) { let k = smoothstep(.45, 1.8, abs(b) * 1080 * P.size.w); let l = dot(c, vec3f(.2126, .7152, .0722)); textureStore(dst, p, vec4f(mix(c, l * select(vec3f(2.4, .8, .15), vec3f(.2, .7, 2.6), b > 0), k * .85), 1)); return; }      // orange = too near, blue = too far
  let f = textureSampleLevel(far_in, lin, uv, 0); if (f.a > .004) { c = mix(c, f.rgb / f.a, select(is_near(b * .5), smoothstep(.45, 1.5, b), b > 0)); }
  if (P.more.z > .5) { let m = textureLoad(motion, vec2i(uv * vec2f(textureDimensions(motion))), 0); if (m.z > 0 && m.w < .75) { textureStore(dst, p, vec4f(clean(textureLoad(color, p, 0).rgb), 1)); return; } }      // nothing soft lies over it either
  let n = textureSampleLevel(near_in, lin, uv, 0); textureStore(dst, p, vec4f(c * (1 - n.a) + n.rgb, 1));
}
