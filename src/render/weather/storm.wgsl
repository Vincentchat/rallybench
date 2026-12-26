// The thunderstorm as every shader of the world knows it (docs/weather.md, step 9): its sky, and the light of a flash on everything below. Numbers: storm.ts; the clouds: storm_make.wgsl. While it is on, skyMap holds their picture instead of today's sky.

/** Colour of a flash: cold, a little violet. */
const FLASH = vec3f(.69, .76, 1.18);
/** Is there a flash now? Not for the cube around the car: only one of its sides is drawn per picture, so the car would get the light in pieces and keep it too long. Car and cabin get it directly instead (flash_car). */
fn flashing() -> bool { return F.glare.w > 0 && V.kind != 2; }

/** One of the three pictures of the clouds. moved = how far they have come since it was made, m: clouds of the usual height stay where they belong. */
fn storm_dome(dir: vec3f, which: f32, moved: vec2f) -> vec4f { let z = max(dir.z, .004); return textureSampleLevel(skyMap, linearRepeat, dome_uv(normalize(vec3f(dir.xy - moved * (z / 900), z)), which), 0.0); }
/** The flat pattern of torn clouds. */
fn storm_torn(p: vec2f) -> vec4f { return textureSampleLevel(skyMap, linearClamp, (TORN_AT + fract(p) * TORN_SIZE) / STORM_SIZE, 0.0); }

/** The sky in the direction dir, for the eye and for everything that mirrors it. */
fn storm_sky(dir: vec3f) -> vec3f {
  let z = max(dir.z, .004); let flat = dir.xy / (z + .07);
  // the picture is coarser than the screen: a fine pattern frays the edges of the clouds
  let fray = storm_torn(flat * .21 - F.scud.xy / 6200); let fine = storm_torn(flat * .93 - F.scud.xy / 1500); let shake = (vec2f(fray.g, fine.g) - .5) * vec2f(.016, .006); let side = vec3f(-dir.y, dir.x, 0); let d = normalize(vec3f(dir.xy, z) + side * (shake.x + shake.y) + vec3f(0, 0, (fray.r - .5) * .020 + (fine.r - .5) * .010) * smoothstep(.0, .12, z));
  let q = mix(storm_dome(d, F.storm.z, F.flow.xy), storm_dome(d, F.storm.w, F.flow.zw), F.storm.y); 
  // and heads of cloud, lit from the side, give it the crispness that it lacks. Their pattern hangs in a round vault and not on a flat ceiling: there it would be squeezed to streaks towards the horizon
  let go = vec2f(sin(F.scud.w), cos(F.scud.w)); let along = dot(flat, go); let run_ = vec2f(along, dot(flat, vec2f(-go.y, go.x))); let came = length(F.scud.xy); let round_ = dir.xy / (z + .55); let heads = (storm_torn(round_ * .30 - F.scud.xy / 6700 + shake * .4).b - .5) * 1.35 * smoothstep(.02, .10, z) + (storm_torn(vec2f(round_.y, round_.x) * .85 - F.scud.yx / 2370 + shake * .6).b - .5) * .55 * smoothstep(.05, .22, z) + (storm_torn(vec2f(run_.x * .16 - came / 5600, run_.y * .74 + .3)).g - .5) * .12 * smoothstep(.06, .30, z); let grain = max(1 + heads * 1.35 + (fine.a - .5) * .06, .10);
  var c = mix(vec3f(.46, .55, .68), vec3f(.60, .72, .76), sat(q.r * 3.2)) * (q.r * grain * F.sky * mix(1.25, .66, smoothstep(.02, .34, z)));      // dark above, lighter towards the horizon, so that the tops of the trees stand out
  // below the clouds, on one side, the light of a clear evening far away
  let level = dir.xy / max(length(dir.xy), .05); let to = dot(level, CLEAR); let turn = atan2(dir.x, dir.y) * .15915494; let ragged = storm_torn(vec2f(turn * 4, .37 + dir.z * 2.2)).r * .6 + storm_torn(vec2f(turn * 11, .71 + dir.z * 5)).r * .4; let through = mix(1.0, q.a, .55); let high = .004 + .068 * smoothstep(.33, .72, ragged); let band = smoothstep(high * 1.45, high * .20, dir.z) * smoothstep(.38, .92, to + (ragged - .5) * .3) * through; let low = exp(-z * 42); c = mix(c, mix(vec3f(.20, .25, .21), vec3f(1.05, 1.02, .66), low) * F.sky, sat(band * F.scud.z)); c += vec3f(.17, .19, .12) * (F.sky * F.scud.z * smoothstep(.2, 1.0, to) * exp(-z * 11) * through * .5);
  let on = select(0.0, 1.0, flashing()); if (on > 0) {
    let a = acos(clamp(dot(dir, F.flash.xyz), -1.0, 1.0)) * (1 + (fray.g - .5) * .5 * smoothstep(.01, .12, dir.z)); let w = F.light.y; let near = exp(-a * a / (w * w)); let wide = exp(-a / (w * 1.5)); let two = vec3f(sin(F.light.x) * cos(F.light.z), cos(F.light.x) * cos(F.light.z), sin(F.light.z)); let b = length((dir - two) * vec3f(1, 1, 1.7)); c += FLASH * (F.glare.w * grain * (q.g * (near * 2.6 + wide * .13 + .008) + q.b * (near * 1.7 + wide * .10 + .006))) + vec3f(.84, .79, 1.10) * (F.light.w * grain * (q.g + .12) * exp(-b * b * 130) * 1.6);
    if (F.bolt.z + F.bolt.w > 0) { c += storm_bolt(dir, d.z - dir.z); }
  }
  // torn clouds that run low over the wood, darker than everything behind them
  let run = storm_torn(flat * .34 - F.scud.xy / 1900); let rag = storm_torn(flat * 1.25 - F.scud.xy / 520); let thick = run.r + (rag.g - .5) * .34 * smoothstep(.04, .25, z) + (fine.a - .5) * .12 * smoothstep(.10, .35, z); let shred = smoothstep(.50, .80, thick) * smoothstep(.02, .22, z) * F.storm.x; let glow = on * F.glare.w * exp(-length(dir - F.flash.xyz) * 1.4) * .16;
  c = mix(c, vec3f(.50, .60, .68) * (F.sky * (.020 + .06 * rag.b * rag.b)) + FLASH * glow * rag.b, shred * .90);
  // the rain in front of it: grey, moving in curtains
  let far = dir.xy / max(length(dir.xy), .05); let m = .45 + .55 * (drape(V.cam.xy + far * (9 + 20 * z)) * .6 + drape(V.cam.xy + far * (26 + 60 * z) + 31.7) * .4); let hide = (.05 + .36 * exp(-z * 9)) * sat(F.pour.y * 1.15) * m * F.storm.x; let grey = vec3f(.590, .648, .722) * (F.sky * .092 * (1 + F.glare.rgb * (.35 * on)));
  return mix(vec3f(.59, .648, .722) * (F.sky * .4), mix(c, grey, min(hide, .85)), F.storm.x);
}
/** The line of the bolt in the sky: a white core, a violet rim. */
fn storm_bolt(dir: vec3f, up: f32) -> vec3f {
  let e = asin(clamp(dir.z, -1.0, 1.0)); let high = F.bolt.y + .10; let v = (F.bolt.y - e) / high; let s = atan2(dir.x, dir.y) - F.bolt.x; let a = (s - 6.2831853 * round(s * .15915494)) * cos(e); let u = a / high * (BOLT_SIZE.y / BOLT_SIZE.x) + .5; if (v < 0 || v > .995 || u < .004 || u > .996) { return vec3f(0); }
  let d = textureSampleLevel(skyMap, linearClamp, (BOLT_AT + clamp(vec2f(u, v) * BOLT_SIZE, vec2f(.5), BOLT_SIZE - .5)) / STORM_SIZE, 0.0).rg; let px = 2 * V.tanY * V.size.w / high; let w = max(.0017, px * .70);
  let core = exp(-sq(d.x / w)) * F.bolt.z * min(.0030 / w, 1.0) + exp(-sq(d.y / (w * .8))) * F.bolt.w * .34 * min(.0030 / w, 1.0); let rim = exp(-d.x * 62) * F.bolt.z * .055 + exp(-d.y * 95) * F.bolt.w * .016; let edge = smoothstep(0.0, .30, v) * smoothstep(.5, .46, abs(u - .5));
  return (vec3f(.90, .86, 1.14) * (core * 24) + vec3f(.58, .38, 1.15) * (rim * 3.4)) * edge;
}

// ---------------------------------------------------------------- the light of a flash
/** What is baked knows no flash. All of it gets brighter for a moment, and the sides that look at the flash get more where the sky is open: like the light of the bright clouds in glow_on(). c = light of a side with F.sky in it, open = its value on open land. */
fn flash_side(c: vec3f, open: f32, cosine: f32) -> vec3f { let v = min(c.g / (open * F.sky), 1.0); return c * (1 + F.glare.rgb) + FLASH * (F.flash.w * max(cosine, 0.0) * v * v * sqrt(v)); }
fn flash_cube(c: AmbientCube) -> AmbientCube { let d = F.flash.xyz; return AmbientCube(flash_side(c.xp, .2, d.x), flash_side(c.xn, .2, -d.x), flash_side(c.yp, .2, d.y), flash_side(c.yn, .2, -d.y), flash_side(c.zp, .4, d.z), flash_side(c.zn, .4, 0.0)); }
/** The same for the short form of the light. */
fn flash_soft(q: Soft) -> Soft {
  var s = q; let d = F.flash.xyz; let k = 1 - s.g.w * .3333; let v = clamp(s.e.g / F.sky * (vec3f(k, k, k + s.g.w) + sign(d) * s.g.xyz) * vec3f(5, 5, 2.5), vec3f(0), vec3f(1)); let G = abs(d) * v * v * sqrt(v); let l = FLASH * F.flash.w; s.e *= 1 + F.glare.rgb;
  let old = lum(s.e); s.e += l * ((G.x + G.y + G.z) / 6); let r = .5 / max(lum(s.e), 1e-5); s.g = s.g * (old * 2 * r) + vec4f(sign(d) * G, G.z - .5 * (G.x + G.y)) * (lum(l) * r); return s;
}
/** Light in the air: the rain between here and there glows, most of all towards the flash. open = how open the sky is there. */
fn flash_air(c: vec3f, dir: vec3f, open: f32) -> vec3f { let a = max(dot(dir, F.flash.xyz), 0.0); let a2 = a * a; let a8 = a2 * a2 * a2 * a2; return c * (1 + F.glare.rgb * .7) + FLASH * (F.flash.w * open * (.012 + .13 * a8 * a8)); }

// ---------------------------------------------------------------- the glint of a flash on whatever is wet
/** How open the sky is at a place, 0 .. 1; up = light that comes from above there, the flash already in it. */
fn flash_open(up: f32) -> f32 { let v = min(up / (.4 * F.sky * (1 + F.glare.g) + FLASH.g * F.flash.w * F.flash.z), 1.0); return v * v; }
/** Light that a film of water with the normal n throws back to the eye (v). A bolt with the bright clouds around it is no point, so rough is never small. */
fn flash_glint(n: vec3f, v: vec3f, rough: f32) -> vec3f { let l = F.flash.xyz; let NoL = dot(n, l); if (NoL <= 0) { return vec3f(0); } let h = normalize(l + v); return FLASH * (F.flash.w * 3.6 * NoL * fresnel1(.025, sat(dot(v, h))) * min(ggx(sat(dot(n, h)), NoL, max(dot(n, v), .03), max(rough, .20)), 8.0)); }
/** The long bright streak below a flash on the wet road, as below every light over water: narrow from side to side, long towards the eye, torn by the waves. n = up at that place, bump = its waves, v = to the eye. */
fn flash_streak(n: vec3f, bump: vec3f, v: vec3f) -> vec3f { let r = reflect(-v, normalize(n * 1.6 + bump)); let at = dot(normalize(r.xy + vec2f(1e-5, 0)), normalize(F.flash.xy + vec2f(1e-5, 0))); let off = (1 - at) / .0035; return FLASH * (F.flash.w * 5.5 * exp(-off) * smoothstep(.75, .25, abs(r.z)) * fresnel1(.02, max(dot(n, v), .02))); }
/** Light of a flash on the car, on top of what its light maps give. n = normal in the world, soft = the light from everywhere, open = how much of the sky the point sees. */
fn flash_car(n: vec3f, soft: vec3f, open: f32) -> vec3f { return soft * F.glare.rgb + FLASH * (F.flash.w * open * (.18 + .82 * max(dot(n, F.flash.xyz), 0.0))); }
