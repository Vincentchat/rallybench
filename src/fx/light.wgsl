// Part 2: light on water in the air, and the way of a point during the exposure.
/** How much light a small cloud sends on in a direction with this cosine to its way, per steradian. */
fn phase(c: f32, g: f32) -> f32 { let q = 1 + g * g - 2 * g * c; return (1 - g * g) / (12.566371 * q * sqrt(q)); }
/** Light that water in the air at p sends to the camera, for full coverage: sky and wood through it and from all sides, sun mostly from behind, tail lamps. g = how much it goes straight on. */
fn air_light(p: vec3f, rel: vec3f, height: f32, g: f32) -> vec3f { var sun = 0.0; if (F.sun > 0) { sun = sun_visible_vertex(rel); } return air_lit(p, rel, height, g, sun); }
fn air_lit(p: vec3f, rel: vec3f, height: f32, g: f32, sun: f32) -> vec3f {
  let dir = normalize(rel); let off = p - F.carPos; let sd = light_beside(off.xy, X.along); let amb = ambient_fetch(sd, max(height, .1));
  var c = ambient_mean(amb) * .5 + ambient_eval(amb, dir) * .5;
  if (F.sun > 0) { let cs = dot(dir, F.sunDir); c += F.sunColor * (F.sun * sun * (phase(cs, g) * select(.32, .55, g > .6) + phase(cs, .2) * .22)); }
  return (c + lamps_in_air(p, dir, g)) * vec3f(.985, .983, .975);
}
/** Lamps of one car. q = the place in its space, d = the direction in which it is looked at. */
fn lamps_of(q: vec3f, d: vec3f, lamps: vec4f, burns: u32, g: f32) -> vec3f {
  var c = vec3f(0);
  if (q.y < -1.7 && q.y > -9 && lamps.z + lamps.w > 0) { for (var k = 0u; k < 2; k++) { if (((burns >> (6 + k)) & 1u) == 0) { continue; } let to = q - vec3f(f32(k) * 1.24 - .62, -1.84, .74); let d2 = dot(to, to) + .45; let back = max(-to.y / sqrt(d2), 0.0); c += vec3f(1, .035, .012) * (((.040 * lamps.w + .10 * lamps.z) * select(1.0, .45, g > .6)) * back * (.3 + .7 * back) * (.16 - F.pour.y * (.05 + .07 * smoothstep(.15, .45, F.sky))) * (1 + dot(to, d) * -.6 / sqrt(d2)) / d2); } }
  if (q.y > 2.0 && lamps.x + lamps.y > 0) { let on = front_lamps(burns); let to = q - vec3f(clamp(q.x, on.z, on.w), 1.95, .62); let d2 = dot(to, to) + .3; let cone = to.y / sqrt(d2); c += vec3f(1, .86, .66) * ((lamps.x * on.x + 1.5 * lamps.y * on.y) * 5 * exp(-(1 - cone) * 60) / d2); }
  return c;
}
/** Light of a flame at the exhaust. q = the place in the space of its car. */
fn flame_in_air(q: vec3f, flame: vec2f) -> vec3f { let to = q - vec3f(.413, -1.8585 - abs(flame.y), .33); let d2 = dot(to, to); let reach = max(1 - d2 / 2.25, 0.0); return flame_color(flame, vec3f(1, .36, .075)) * (.09 * flame.x * reach * reach / (d2 + .10)); }
/** Lamps of the car and the flame at its exhaust, seen in the direction dir; in a race those of the other cars too: whoever drives behind lights up what the one in front throws. */
fn lamps_in_air(p: vec3f, dir: vec3f, g: f32) -> vec3f {
  let off = p - F.carPos; let q = vec3f(dot(off, F.carX), dot(off, F.carY), dot(off, F.carZ)); var c = lamps_of(q, vec3f(dot(dir, F.carX), dot(dir, F.carY), dot(dir, F.carZ)), F.lamps, F.burns, g);
  if (F.flame.x > 0) { c += flame_in_air(q, F.flame); }
  // nothing of it reaches farther than thirty metres
  for (var k = 0u; k < F.count; k++) {
    let O = F.others[k]; let o = p - O.pos; if (O.show <= 0 || dot(o, o) > 900) { continue; } let r = vec3f(dot(o, O.x), dot(o, O.y), dot(o, O.z));
    c += lamps_of(r, vec3f(dot(dir, O.x), dot(dir, O.y), dot(dir, O.z)), O.lamps * vec4f(.38, .38, 1, 1), O.burns, g); if (O.flame > 0) { c += flame_in_air(r, vec2f(O.flame, O.place)); }
  }
  return c;
}
fn in_fog(c: vec3f, p: vec3f) -> vec3f { let f = fog_between(V.cam, p); return mix(c, f.sky + f.sun, f.amount); }
struct Seen { now: vec4f, old: vec4f, ok: bool }
/** Both ends of the way during the exposure, in clip space. */
fn seen(rel: vec3f, vel: vec3f) -> Seen { var s: Seen; s.now = V.viewProjStill * vec4f(rel, 1); let was = X.prevVP * vec4f(rel - vel * X.back + X.camStep, 1); s.ok = s.now.w > .06 && was.w > .06; let n = s.now.xy / s.now.w; let o = was.xy / max(was.w, .06); s.now = vec4f(n, s.now.w, 0); s.old = vec4f(n + (o - n) * X.gain, s.now.z + (was.w - s.now.z) * X.gain, 0); s.ok = s.ok && s.old.z > .05; return s; }
