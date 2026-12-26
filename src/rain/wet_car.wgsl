// Water on the outside of the car in the new rain (docs/weather.md, step 7): beads that sit, drops that run down in crooked ways, and on roof and bonnet a skin of water that never comes to rest. For car.wgsl, comes before it.
// A pattern without a memory, in millimetres on the car. Numbers: F.pour. Nothing of it is called in the rain of now.

fn wc_hash4(p: vec2f) -> vec4f { var q = fract(vec4f(p.xyxy) * vec4f(.1031, .1030, .0973, .1099)); q += dot(q, q.wzxy + 33.33); return fract((q.xxyz + q.yzzw) * q.zywx); }
fn wc_noise(p: vec2f) -> f32 { let c = floor(p); let f = p - c; let u = f * f * (3 - 2 * f); return mix(mix(wc_hash4(c).x, wc_hash4(c + vec2f(1, 0)).x, u.x), mix(wc_hash4(c + vec2f(0, 1)).x, wc_hash4(c + vec2f(1, 1)).x, u.x), u.y); }
/** Round drop: r = place seen from its middle, a = radius, mm. Slope, and how much of the place it covers. */
fn wc_cap(r: vec2f, a: f32, soft: f32) -> vec3f { let l = length(r); let c = smoothstep(a + soft, a - soft, l); return vec3f(r / a * (1.1 * c), c); }
/** On something steep: q = mm to the side and upwards, pixel = its size there, mm; wet 0 .. 1. Slope of the water to the side and upwards, share of the pixel that it covers. */
fn wc_steep(q: vec2f, pixel: f32, wet: f32, time: f32) -> vec3f {
  var o = vec3f(0); let soft = max(pixel * .5, .25);
  // two sets of drops that run; each draws a thin thread of water behind it
  for (var i = 0u; i < 2u; i++) {
    let wide = select(15.0, 27.0, i == 1u); let column = floor(q.x / wide + f32(i) * .5); let h = wc_hash4(vec2f(column * 1.7 + f32(i) * 31 + 5, 7.3)); if (h.x > wet * 1.15) { continue; }
    let bend = (wc_noise(vec2f(q.y / 33 + h.y * 90, column)) - .5) * .5 + (wc_noise(vec2f(q.y / 9 + h.z * 70, column)) - .5) * .12; let x = (fract(q.x / wide + f32(i) * .5) - .5 - bend) * wide;
    let long = 130.0 + 260 * h.w; let run = q.y / long + time * (.35 + 1.1 * h.y) + h.z * 9; let part = fract(run); let v = wc_hash4(vec2f(column, floor(run) + f32(i) * 57)); let a = (1.5 + 1.6 * v.x) * (.7 + .5 * wet); let behind = part * long;                     // mm behind the drop
    let head = wc_cap(vec2f(x, min(behind, long - behind) * select(1.0, .45, behind < long * .5)), a, soft); o += head;
    let w = max(a * .42 * (1 - part * .5), .35); let c = smoothstep(w + soft, w - soft * .5, abs(x)) * (1 - part) * min(2 * w / max(pixel, .1), 1.0); o += vec3f(clamp(x / w, -1.0, 1.0) * c * .75, 0, c * .8);
  }
  // beads that sit there until they are heavy enough; far away they are too small to be seen
  let near = 1 - smoothstep(1.6, 4.5, pixel); if (near > 0) {
    for (var i = 0u; i < 2u; i++) { let cell = select(5.5, 10.0, i == 1u); let p = q / cell + f32(i) * 17.3; let id = floor(p); let h = wc_hash4(id + f32(i) * 91); let age = fract(time * .11 + h.x); let v = wc_hash4(id + floor(time * .11 + h.x) * 3.7 + 19); if (v.x > wet * .75) { continue; } let a = cell * (.10 + .17 * v.y) * min(.45 + age * 1.5, 1.0); o += wc_cap((p - id - .5 - (v.zw - .5) * .5) * cell, a, soft) * near; }
  }
  return vec3f(o.xy, min(o.z, 1.0));
}
/** On something flat every drop shakes the skin of water. q = mm; slope of it. */
fn wc_flat(q: vec2f, pixel: f32, wet: f32, time: f32) -> vec3f {
  let t = time * 9; let p = q / 26; let a = vec2f(wc_noise(p + vec2f(t * .31, -t * .23)), wc_noise(p.yx + vec2f(t * .27, t * .33) + 41)) - .5; let r = q / 9; let b = (vec2f(wc_noise(r + vec2f(-t * .8, t * .6)), wc_noise(r.yx + vec2f(t * .7, t * .9) + 17)) - .5) * (1 - smoothstep(4.0, 12.0, pixel));
  return vec3f((a * .30 + b * .55) * (.35 + .65 * wet), .75 * smoothstep(.08, .5, wet));
}
/** Water at a place of the car: the slope as a direction in car space (to be taken off the normal), share that it covers. p = car space, m; g = normal of the metal; pixel = size of a pixel there, mm. */
fn car_water(p: vec3f, g: vec3f, pixel: f32) -> vec4f {
  let wet = F.pour.y; let q = p * 1000; let time = F.drape.z; let lying = smoothstep(.55, .85, g.z); if (g.z < -.35) { return vec4f(0); } var o = vec4f(0);
  if (lying < 1) { let side = abs(g.x) > abs(g.y); let across = select(vec3f(1, 0, 0), vec3f(0, 1, 0), side); let up = normalize(vec3f(0, 0, 1) - g * g.z); let w = wc_steep(vec2f(select(q.x, q.y + 500, side), q.z / max(sqrt(1 - g.z * g.z), .4)), pixel, wet, time); o = vec4f(across * w.x + up * w.y, w.z) * (1 - lying); }
  if (lying > 0) { let w = wc_flat(q.xy, pixel, wet, time); o += vec4f(w.x, w.y, 0, w.z) * lying; } return o;
}
