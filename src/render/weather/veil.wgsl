// The new rain as every shader of the world knows it (docs/weather.md, step 7): how thick it is far away, and that it hangs in curtains which the wind carries over the land. Numbers: pour.ts. Comes before ambient.wgsl, whose fog uses it.

/** Smooth noise over the land, 0 .. 1. */
fn drape_noise(p: vec2f) -> f32 {
  let c = floor(p); let f = p - c; let u = f * f * (3 - 2 * f); let i = vec2u(vec2i(c)); let a = i.x * 1597334677u; let b = i.y * 3812015801u; let a1 = a + 1597334677u; let b1 = b + 3812015801u;
  return mix(mix(hash1(a ^ b), hash1(a1 ^ b), u.x), mix(hash1(a ^ b1), hash1(a1 ^ b1), u.x), u.y);
}
/** How much rain falls at a place against its mean: curtains of 20 to 90 m. */
fn drape(xy: vec2f) -> f32 { let p = xy - F.drape.xy; let n = drape_noise(p / 57) * .62 + drape_noise(p.yx / 21 + 7.3) * .38; return max(1 + F.veil.y * (n * 2 - 1) * 1.7, .12); }

/** Falling rain between the eye and a point len metres away in the direction dir: its optical depth (less of it near the eye, there the drops are drawn one by one), and how bright it is against its mean (behind a thick curtain there is less light). */
fn rain_depth(eye: vec3f, dir: vec3f, len: f32) -> vec2f {
  let l = min(len, 700.0); let r = dir.xy * min(l, 190.0); let c = vec3f(drape(eye.xy + r * .16), drape(eye.xy + r * .48), drape(eye.xy + r * .88)); let m = dot(c, vec3f(.32, .36, .32));
  return vec2f(F.veil.x * l * l / (l + 50) * m, 1.12 - .12 * m);
}
/** Colour of the air full of rain: grey by day (the air of the game is bluish, the water in it takes that away); at dusk, when nothing but the high sky gives light, it turns blue. Below a thunderstorm the air is darker than the road: over it hang the same clouds as over us. */
fn rain_tint() -> vec3f { return mix(mix(vec3f(1.05, 1, .92), vec3f(.60, .84, 1.16), smoothstep(.50, .12, F.sky)), vec3f(.24, .27, .29), F.storm.x); }
/** The sky behind the rain: grey, a little lighter low down, with the curtains in it. */
fn rain_sky(c: vec3f, dir: vec3f) -> vec3f {
  let up = max(dir.z, 0.0); let l = 260 / (up + .22); let far = dir.xy / max(length(dir.xy), .05); let a = drape(V.cam.xy + far * 60); let b = drape(V.cam.xy + far * 170 + 31.7); let m = a * .55 + b * .45;
  let hide = min(1 - exp(-F.veil.x * l * m), .97) * F.veil.z; let grey = vec3f(.590, .648, .722) * (F.sky * (.50 - .08 * m) * (1.3 - .45 * F.pour.y) * (1 - .06 * up)) * rain_tint(); return mix(c, grey, hide);
}
