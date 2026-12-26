// The new rain in the air (docs/weather.md, step 7), drawn over the finished picture of the world like the spray: single drops near the camera, layers of streaks behind them, drips from the edges of the car, light of the lamps in all of it. src/render/downpour.ts.
// Comes after common, light, draw and sheet.wgsl. The farther rain is the veil in the fog (src/render/weather/veil.wgsl).
struct Pour {
  axis: vec3f, way: f32,                // direction in which the rain goes past the camera, how far it has come, m
  side: vec3f, speed: f32,              // a direction across it; how fast, m/s
  thin: f32, clear: f32, size: f32, shutter: f32,   // how quickly large drops get rare, per mm; opacity; size of the drops; exposure time, s
  crown: f32, life: f32, hits: f32, reach: f32,     // splashes: length of a crown, m; seconds; how many on a square metre in a second; up to which distance, m
  clock: f32, dt: f32, layers: f32, drips: f32,     // clock of the splashes, seconds of this picture; layers of streaks; how much drips
  blown: vec2f, body: vec2f,            // way of the air near the ground, m; 1 = the car can be seen from outside, share of the splashes that are kept for it
  ring: vec4u,                          // splashes: births in this picture, place of the first one, number of places, a number that is new in every picture
  top: vec4f,                           // map of the car from above: its corner, 1 / its size, m
}
/** Light at the camera: the six sides of ambient.wgsl, then how open the sky is there. */
struct Glow { side: array<vec4f, 6>, open: vec4f }
/** a = place (world, or car space), birth; b = length, life, number for its kind, 1 = on the car, 2 = a puff of fine spray there; c = light, opacity */
struct Splash { a: vec4f, b: vec4f, c: vec4f }

/** Fall of a drop, m/s, by its diameter in mm (Atlas). */
fn falls(mm: f32) -> f32 { return max(9.65 - 10.3 * exp(-.6 * mm), 1.5); }
fn in_car(p: vec3f) -> vec3f { let c = p - F.carPos; return vec3f(dot(c, F.carX), dot(c, F.carY), dot(c, F.carZ)); }
fn lamps_on() -> bool { return F.lamps.x + F.lamps.y + F.lamps.z + F.lamps.w > 0 || F.count > 0; }

#ifdef DRAW
@group(2) @binding(0) var<uniform> P: Pour;
@group(2) @binding(1) var<storage, read> splashes: array<Splash>;
@group(2) @binding(2) var<storage, read> glow: Glow;
@group(2) @binding(3) var crowns: texture_2d<f32>;

/** What a drop shows: it bends the light of half the world into the eye, so it is about as bright as everything around it together. */
fn drop_light(dir: vec3f) -> vec3f { let c = AmbientCube(glow.side[0].rgb, glow.side[1].rgb, glow.side[2].rgb, glow.side[3].rgb, glow.side[4].rgb, glow.side[5].rgb); return ambient_eval(c, dir) * .55 + ambient_mean(c) * .35 + c.zp * .30; }

/** seen() of light.wgsl; but where the world stands still and only the camera flies (F8), things keep the streaks of their own movement. */
fn passes(rel: vec3f, v: vec3f) -> Seen { if (X.gain > 0) { return seen(rel, v); } var s: Seen; s.now = V.viewProjStill * vec4f(rel, 1); s.old = V.viewProjStill * vec4f(rel - v * P.shutter, 1); s.ok = s.now.w > .06 && s.old.w > .05; s.now = vec4f(s.now.xy / s.now.w, s.now.w, 0); s.old = vec4f(s.old.xy / max(s.old.w, .05), s.old.w, 0); return s; }

// ---------------------------------------------------------------- drops near the camera
struct DropOut { @builtin(position) pos: vec4f, @location(0) at: vec2f, @location(1) @interpolate(flat) size: vec2f, @location(2) @interpolate(flat) c: vec4f, @location(3) dist: f32 }
/** A drop of the radius r at rel with the velocity v as a streak. */
fn streak_of(i: u32, rel: vec3f, v: vec3f, r: f32, light: vec3f, strong: f32, most: f32) -> DropOut {
  var o: DropOut; o.pos = vec4f(0, 0, -1, 1); let g = passes(rel, v); if (!g.ok || max(abs(g.now.x), abs(g.now.y)) > 1.5) { return o; }
  let fast = P.body.x * smoothstep(9.0, 22.0, P.speed); let hs = X.size.xy * .5; let a = g.now.xy * hs; let b = g.old.xy * hs; let way = (a - b) * mix(1 + 1.5 * exp(-max(P.speed - 8, 0.0) * .06), .30 + 2.2 * exp(-max(P.speed - 8, 0.0) * .08), P.body.x); let l = length(way); let e = select(vec2f(0, 1), way / max(l, 1e-4), l > .01); let px = hs.x / (V.tanX * g.now.z);
  let soft = .42 + X.lens.x * px * abs(1 - g.now.z * X.lens.y); let hw = max(r * px * (1 - .45 * fast), .32) + soft * .5; let hide = (2 * r * px) * (2 * r * px + 1) / ((l + 2 * hw) * 2 * hw); let hl = l * .5; let side = f32(i & 1u) * 2 - 1; let end = f32(i >> 1u) * 2 - 1;
  // the eye keeps a drop longer than the film: its streak is longer than the exposure makes it, and so much fainter
  let at = vec2f(end * (hl + hw + .5), side * (hw + .5)); let m = (a + b) * .5 + e * at.x + vec2f(-e.y, e.x) * at.y; o.pos = vec4f(m / hs, .5, 1); o.at = at; o.size = vec2f(hl, hw); o.dist = g.now.z; o.c = vec4f(light, min(hide * strong, most) * smoothstep(mix(.28, .9, fast), mix(.8, 2.8, fast), g.now.z)); return o;
}
@vertex fn drop_vertex(@builtin(vertex_index) i: u32, @builtin(instance_index) k: u32) -> DropOut {
  var o: DropOut; o.pos = vec4f(0, 0, -1, 1); dice = hash_u(k * 2654435761u + 91u); let h = vec3f(roll(), roll(), roll()); var mm = min(.75 - log(max(roll(), 1e-6)) / P.thin, 5.8); var fall = falls(mm); var own = vec2f(gauss(), gauss()) * .22; var air = P.blown; var v = vec3f(F.wind.xy * .9 + own, -fall);
  // no memory: every drop has its place in a box that repeats itself. Three boxes one inside the other, so that near ones are many and far ones not missing
  let part = k % 20u; let box = select(select(vec3f(19, 19, 11), vec3f(8.2, 8.2, 6.4), part < 15u), vec3f(3.6, 3.6, 3.2), part < 8u); let middle = V.cam + V.forward * box.x * .34 + vec3f(0, 0, .3);
  // below crowns less rain comes through, and what does comes in big drops, always from the same twigs
  let spot = roll(); let chance = roll(); let dripping = chance < .30; if (dripping) { mm = 4.2 + 1.6 * spot; fall = 5.5 + 2 * spot; own = vec2f(0); air = vec2f(0); v = vec3f(F.wind.xy * .12, -fall); }
  let gone = vec3f(air + own * F.time, -fall * F.time); let rel = (fract(h + (gone - middle) / box) - .5) * box + middle - V.cam; let p = rel + V.cam; let open = smoothstep(.06, .52, openness(p.xy)); if (dripping) { if (spot > (1 - open) * .8 * P.drips) { return o; } } else if (spot > .42 + .58 * open) { return o; }
  if (roll() < .1 * P.body.x * smoothstep(12.0, 32.0, P.speed)) { return o; } let q = in_car(p); if (abs(q.x) < .90 && q.y > -1.9 && q.y < 2.05 && q.z < 1.48 && q.z > -.1 && (q.y < .8 || q.z < .95)) { return o; }
  let c = abs(rel - (middle - V.cam)) / box; let edge = smoothstep(.5, .38, max(c.x, max(c.y, c.z))); let dir = normalize(rel); var light = drop_light(dir) * (.75 + .5 * h.z); if (lamps_on()) { light += lamps_in_air(p, dir, .75) * (.22 + 1.1 * h.z * h.z * h.z); }
  o = streak_of(i, rel, v, mm * .0005 * (.5 + .5 * P.size), light * 1.05, 12 * P.clear * (1 + mix(.9, -.10, P.body.x) * smoothstep(12.0, 34.0, P.speed)), .40 * P.clear * edge); return o;
}
@fragment fn drop_fragment(i: DropOut) -> @location(0) vec4f { let along = sat(1 - abs(i.at.x) / (i.size.x + i.size.y)); let across = sat(1 - abs(i.at.y) / i.size.y); let a = i.c.a * across * smoothstep(0, .30, along); if (a < .002 || solid_at(i.pos.xy * X.size.zw) < i.dist) { discard; } return vec4f(i.c.rgb * a, a); }

// ---------------------------------------------------------------- water that runs off the car
/** Edges from which it drips, car space: where they begin and end. The last number: how much more of it than from the others. */
const EDGES = array<array<vec4f, 2>, 8>(array(vec4f(-.60, -1.655, 1.455, 1), vec4f(.60, -1.655, 1.455, 0)), array(vec4f(-.70, -1.80, .40, 1), vec4f(.70, -1.80, .40, 0)), array(vec4f(-.70, -1.755, .84, 1), vec4f(.70, -1.755, .84, 0)), array(vec4f(-.71, .10, 1.32, 1), vec4f(-.73, -1.2, 1.30, 0)), array(vec4f(.71, .10, 1.32, 1), vec4f(.73, -1.2, 1.30, 0)), array(vec4f(-.83, .75, .25, 1), vec4f(-.83, -.75, .25, 0)), array(vec4f(.83, .75, .25, 1), vec4f(.83, -.75, .25, 0)), array(vec4f(-.70, 1.98, .34, 1), vec4f(.70, 1.98, .34, 0)));
@vertex fn drip_vertex(@builtin(vertex_index) i: u32, @builtin(instance_index) k: u32) -> DropOut {
  var o: DropOut; o.pos = vec4f(0, 0, -1, 1); dice = hash_u(k * 2654435761u + 7u); let which = u32(roll() * 7.999); let x = roll(); let again = .10 + .42 * roll() * roll(); let t = F.time / again + roll(); let age = fract(t) * again * 1.0; dice = hash_u(k * 977u + u32(floor(t)) * 2654435761u); let mm = 1.6 + 2.2 * roll();
  // the places from which it runs stay the same, only a little to and fro; it falls until it meets the road, and there is always a next one on its way
  let life = .62; let born = age; let e = EDGES[which]; let from_ = mix(e[0].xyz, e[1].xyz, sat(x + (roll() - .5) * .006)); let start = F.carPos + F.carX * from_.x + F.carY * from_.y + F.carZ * from_.z; let fast = length(X.carVel); let s = max(fast, .001);
  for (var n = 0u; n < 1u; n++) { let a = born + again * floor(roll() * life / again); let w = fly(start - X.carVel * a, X.carVel / s, s, X.carVel.xy * .25, .11, a); let q = in_car(w.p); if (q.z < .01) { return o; } let rel = w.p - V.cam; let dir = normalize(rel); var light = drop_light(dir) * 1.05; if (lamps_on()) { light += lamps_in_air(w.p, dir, .5); } o = streak_of(i, rel, w.v, mm * .0005, light, 9, .62 * sat(1.3 - fast / 22)); } return o;
}

// ---------------------------------------------------------------- layers of streaks
/** One look at every pixel. The rain goes past the camera along one axis; around it lie cylinders, and on each of them streaks that slide along the axis. So the layers move, tilt and come towards a fast car as single drops do. */
@fragment fn sheets_fragment(i: FsOut) -> @location(0) vec4f {
  let d0 = V.forward + V.right * ((i.uv.x * 2 - 1) * V.tanX) + V.up * ((1 - i.uv.y * 2) * V.tanY); let long = length(d0); let d = d0 / long; let solid = solid_at(i.uv) * long; let ca = dot(d, P.axis); let out = d - P.axis * ca; let sa = length(out); var c = vec4f(0);
  if (sa > .03 && solid > 5) {
    let turned = atan2(dot(out, cross(P.axis, P.side)), dot(out, P.side)) * .15915494 + .5; let pixel = 2 * V.tanY * X.size.w / long; let base = drop_light(d); let lamps = lamps_on(); let seam = smoothstep(.03, .16, sa); let thick = drape(V.cam.xy + d.xy * min(solid, 22.0)); let long_ = max(P.speed * P.shutter, .05) * mix(1 + 1.3 * exp(-max(P.speed - 8, 0.0) * .06), .30 + 2.0 * exp(-max(P.speed - 8, 0.0) * .08), P.body.x); let quick = .66 + mix(.7, .40, P.body.x) * smoothstep(12.0, 34.0, P.speed);
    for (var k = 0u; k < u32(P.layers); k++) {
      let rho = 5.0 * exp2(.56 * f32(k)); let D = rho / sa; if (D > solid) { break; } let round = floor(1250 + 260 * f32(k)); let x = turned * round; let col = floor(x); let h0 = hash_u(u32(col) * 2654435761u + k * 7919u); let own = f32(h0 & 1023u) / 1023; let L = long_ * (.7 + .8 * own); let high = L * (1.9 + .9 * own) + .05 * f32(k);
      let y = (rho * ca / sa - P.way * (.84 + .32 * f32((h0 >> 10u) & 1023u) / 1023)) / high + own * 61; let row = floor(y); let h = hash_u(h0 ^ (u32(i32(row)) * 1597334677u)); let share = f32(h & 1023u) / 1023; let there = sat(F.pour.y * 1.05 * thick + .04); if (share > there) { continue; }
      let mid = vec2f(.2 + .6 * f32((h >> 10u) & 1023u) / 1023, .5 + .22 * (f32((h >> 20u) & 1023u) / 1023 - .5)); let r = (.0005 + .0008 * share / there * share / there) * (.4 + .6 * P.size); let wide = 6.2831853 / round * sa / pixel; let px = r / (D * pixel); let hw = max(px, .55); let across = sat(hw + .5 - abs(x - col - mid.x) * wide); let half = L / high * .5; let along = smoothstep(half, half * .25, abs(y - row - mid.y));
      let a = across * along * min(px / hw * 1.15, 1.0) * (.25 + .75 * f32((h >> 7u) & 255u) / 255) * P.clear * quick * seam * exp(-D * .016) * smoothstep(0, .6, solid - D); if (a < .002) { continue; } var l = base * (.8 + .4 * own); if (lamps) { l += lamps_in_air(V.cam + d * D, d, .75) * (.20 + .9 * own * own); } c += vec4f(l * a, a) * (1 - c.a);
    }
  }
  // the beams of the lamps stand in the rain
  if (lamps_on() && F.veil.x > 0) { let far = min(solid, 34.0); let n = 10; let dt = far / f32(n); var g = vec3f(0); let j = noise4(i.pos.xy, F.frame).x; for (var k = 0; k < n; k++) { let t = (f32(k) + j) * dt; g += lamps_in_air(V.cam + d * t, d, .80) * exp(-F.veil.x * t); } c = vec4f(c.rgb + g * (dt * (.0025 + F.veil.x * .75)), c.a); }
  if (c.a < .001 && c.r + c.b < .0005) { discard; } return c;
}

// ---------------------------------------------------------------- splashes
struct CrownOut { @builtin(position) pos: vec4f, @location(0) at: vec2f, @location(1) @interpolate(flat) tile: vec2f, @location(2) @interpolate(flat) c: vec4f, @location(3) @interpolate(flat) dist: vec2f, @location(4) @interpolate(flat) blur: vec3f }
@vertex fn splash_vertex(@builtin(vertex_index) i: u32, @builtin(instance_index) k: u32) -> CrownOut {
  var o: CrownOut; o.pos = vec4f(0, 0, -1, 1); let s = splashes[k]; let age = (P.clock - s.a.w) / max(s.b.y, .001); if (s.b.y <= 0 || age < 0 || age >= 1) { return o; }
  var p = s.a.xyz; var v = vec3f(0); if (s.b.w > .5) { p = F.carPos + F.carX * p.x + F.carY * p.y + F.carZ * p.z; v = X.carVel; }
  // the wind takes a splash along: it needs a moment for that, and close to the ground it is weak. Its foot stays nearly where the drop fell, so this is little
  let t = P.clock - s.a.w; let push = select(min(F.pushes, 2.0), 0.0, without(OFF_LEAN)); let gale = vec3f(F.wind.xy * (.06 * push), 0); p += gale * (t * t / (t + .06)); v += gale * smoothstep(0.0, .1, t); let rel = p - V.cam; let g = passes(rel, v); if (!g.ok || max(abs(g.now.x), abs(g.now.y)) > 1.4) { return o; }
  let hs = X.size.xy * .5; let px = hs.x / (V.tanX * g.now.z); let real = s.b.x * px * (1 + .045 * clamp(g.now.z - 4, 0.0, 12.0)); let size = max(real, 1.5); let a = g.now.xy * hs; let b = g.old.xy * hs; let way = a - b; let l = length(way); let full = size * SPAN * (.62 + .52 * sqrt(age));      // pixels of a page
  let own = hash_u((k * 2654435761u) ^ bitcast<u32>(s.a.w)); let form = full * vec2f(.75 + .6 * f32(own & 255u) / 255, .62 + .85 * f32((own >> 8u) & 255u) / 255); let turned = (own & 65536u) != 0u;
  let e = select(vec2f(1, 0), way / max(l, 1e-4), l > .5); let q = vec2f(f32(i & 1u), f32(i >> 1u)); var at = (q - vec2f(.5, FOOT / SPAN)) * form; let smear = select(0.0, l, l > .5); at += e * (sign(dot(at, e)) * smear * .5); var m = (a + b) * .5 + at;
  if (push > 0) { let high = s.b.x * SPAN * .62; let lean = V.viewProjStill * vec4f(rel + vec3f(F.wind.xy * (.028 * push * high), 0), 1); if (lean.w > .06) { m += (lean.xy / lean.w * hs - a) * q.y; } }
  o.pos = vec4f(m / hs, .5, 1); o.at = at / form + vec2f(.5, FOOT / SPAN); if (turned) { o.at.x = 1 - o.at.x; } if (s.b.w > 1.5) { o.tile = vec2f(-1, age); o.dist = vec2f(g.now.z, .08); o.blur = vec3f(0); o.c = vec4f(s.c.rgb, s.c.a * smoothstep(.45, 1.3, g.now.z)); return o; }
  let steep = asin(clamp(-rel.z / length(rel), -1.0, 1.0)); let look = select(select(2.0, 1.0, steep < .82), 0.0, steep < .36); o.tile = vec2f(min(floor(age * AGES), AGES - 1), look * KINDS + s.b.z); o.dist = vec2f(g.now.z, s.b.x * min(1.2 / max(sin(steep), .10), 5.0) + .02);
  o.blur = vec3f(e * smear / full, log2(max(max(PAGE / full, smear / full * PAGE / 5), 1.0))); o.c = vec4f(s.c.rgb, s.c.a * min(real / size, 1.0) * smoothstep(.45, 1.3, g.now.z) / (1 + smear / full * .6)); return o;
}
/** One page of the picture book, not beyond its edges. */
fn page(uv: vec2f, tile: vec2f, lod: f32) -> vec2f { let q = clamp(uv, vec2f(.02), vec2f(.98)); let inside = select(0.0, 1.0, all(abs(uv - .5) < vec2f(.5))); return textureSampleLevel(crowns, linearClamp, (tile + vec2f(q.x, 1 - q.y)) / vec2f(AGES, KINDS * LOOKS), min(lod, 4.0)).rg * inside; }
@fragment fn splash_fragment(i: CrownOut) -> @location(0) vec4f {
  if (i.tile.x < 0) { let q = (i.at - vec2f(.5, FOOT / SPAN + .05 + .10 * i.tile.y)) * vec2f(1.0, 1.35); let age = i.tile.y; let a = i.c.a * exp(-dot(q, q) * (34 - 18 * age)) * (1 - age) * smoothstep(0.0, .12, age) * smoothstep(.5, .3, length(i.at - .5)) * sat((solid_at(i.pos.xy * X.size.zw) - i.dist.x + i.dist.y) / .10); if (a < .002) { discard; } return vec4f(i.c.rgb * a, a); }
  var m = vec2f(0); if (dot(i.blur.xy, i.blur.xy) < 1e-4) { m = page(i.at, i.tile, i.blur.z); } else { for (var k = 0; k < 5; k++) { m += page(i.at + i.blur.xy * ((f32(k) + .5) / 5 - .5), i.tile, i.blur.z) * .2; } }
  let a = m.r * i.c.a; if (a < .003 || solid_at(i.pos.xy * X.size.zw) < i.dist.x - i.dist.y) { discard; } return vec4f(i.c.rgb * (m.g * 1.35 * i.c.a), a);
}
#endif

#ifdef MAKE
@group(2) @binding(0) var<uniform> P: Pour;
@group(2) @binding(1) var<storage, read_write> splashes: array<Splash>;
@group(2) @binding(2) var<storage, read_write> glow: Glow;
@group(2) @binding(3) var worldDepth: texture_depth_2d;
@group(2) @binding(4) var frontDepth: texture_depth_2d;
@group(2) @binding(5) var carTop: texture_2d<f32>;                         // height of the car from above, m, 0 = it is not there (car_top.json)

@compute @workgroup_size(1) fn shine() {
  var c = ambient_calm(light_beside((V.cam - F.carPos).xy, X.along), 1.5); if (F.glare.w > 0) { let b = flash_cube(c); c = AmbientCube(mix(c.xp, b.xp, .30), mix(c.xn, b.xn, .30), mix(c.yp, b.yp, .30), mix(c.yn, b.yn, .30), mix(c.zp, b.zp, .30), mix(c.zn, b.zn, .30)); }       // in a flash the drops stay darker than the wood behind them, or one would see nothing but rain
  glow.side = array<vec4f, 6>(vec4f(c.xp, 0), vec4f(c.xn, 0), vec4f(c.yp, 0), vec4f(c.yn, 0), vec4f(c.zp, 0), vec4f(c.zn, 0)); glow.open = vec4f(openness(V.cam.xy), 0, 0, 0);
}
/** Distance along the view of what stands in the picture, y = 1: it is the bonnet before the seat. */
fn stands(uv: vec2f) -> vec2f {
  let p = vec2i(clamp((uv + V.jitter.xy) * X.inner.xy, vec2f(0), X.inner.xy - 1)); let z = X.inner.z / max(textureLoad(worldDepth, p, 0), 1e-8); let n = textureDimensions(frontDepth);
  if (n.x > 1u) { let f = X.inner.w / max(textureLoad(frontDepth, vec2i(clamp(uv, vec2f(0), vec2f(.9999)) * vec2f(n)), 0), 1e-8); if (f < z) { return vec2f(f, 1); } } return vec2f(z, 0);
}
fn ray(uv: vec2f) -> vec3f { return V.forward + V.right * ((uv.x * 2 - 1) * V.tanX) + V.up * ((1 - uv.y * 2) * V.tanY); }
const TRIES = 5;
/** New splashes. Where? A place in the picture is drawn by lot and kept as often as its share of the ground asks for: so there are as many on every square metre, on whatever can be seen, and none where nobody looks. */
@compute @workgroup_size(64) fn born(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= P.ring.x) { return; } let k = (P.ring.y + id.x) % P.ring.z; dice = hash_u((k * 2654435761u) ^ hash_u(P.ring.w)); var s: Splash; s.b = vec4f(0); let down = normalize(vec3f(F.wind.xy * .9, -8.5));
  if (roll() < P.body.y) {
    // roof, bonnet, spoiler: a rim of fine spray stands on them. In the picture they are often no more than a line
    let q = vec2f(roll(), roll()); let n = vec2f(textureDimensions(carTop)); let z = textureLoad(carTop, vec2i(q * n), 0).r; let at = P.top.xy + q / P.top.zw; let next = textureLoad(carTop, vec2i(q * n) + vec2i(0, 1), 0).r; let steep = (next - z) / .018; if (z > .3 && roll() * (1 + steep * steep) < 1 && (P.body.x > .5 || at.y > .95)) { let p = vec3f(at, z + .004); s = made(p, F.carPos + F.carX * p.x + F.carY * p.y + F.carZ * p.z, 1, select(1.0, 1.9, roll() < .5), .62); s.b.z = 4 + floor(roll() * 3.999); if (roll() < .34) { s.b.w = 2; s.b.x = .07 + .10 * roll(); s.b.y = .16 + .20 * roll(); s.c.a = .17 * F.pour.y * F.pour.y; } }
  } else {
    for (var t = 0; t < TRIES; t++) {
      // most of what is hit lies in the lower half
      let low = roll() < .8; let uv = vec2f(roll(), select(roll() * .5, .5 + roll() * .5, low)); let often = select(.4, 1.6, low); let a = stands(uv); if (a.x > P.reach) { continue; }
      let e = X.size.zw * 1.5; let zx = stands(uv + vec2f(e.x, 0)).x; let zy = stands(uv - vec2f(0, e.y)).x; let zw = stands(uv - vec2f(e.x, 0)).x; let d = ray(uv); let rel = d * a.x; let n0 = cross(ray(uv + vec2f(e.x, 0)) * zx - rel, ray(uv - vec2f(0, e.y)) * zy - rel); let n = n0 / max(length(n0), 1e-9);
      // grass and twigs are rough: the distance jumps from pixel to pixel. They swallow most drops and throw little
      let rough = abs(zx + zw - 2 * a.x) > a.x * .012 || n.z < .55; let face = max(dot(n, -down), 0.0); let slant = max(abs(dot(n, d)) / length(d), .035); let area = a.x * a.x * 4 * V.tanX * V.tanY / (slant * often * f32(P.ring.x) * f32(TRIES) * (1 - P.body.y)); let p = V.cam + rel; let open = smoothstep(.05, .5, openness(p.xy));
      if (roll() > P.hits * P.dt * area * face * select(1.0, .15, rough) * (.35 + .65 * open) * drape(p.xy) * smoothstep(P.reach, P.reach * .55, a.x)) { continue; }
      let q = in_car(p); if (abs(q.x) < .82 && abs(q.y - .05) < 1.9 && q.z < .22 && q.z > -1) { break; }        // it is dry below the car
      let soil = rough || n.z < .955; let own = a.y > .5 || (abs(q.x) < .98 && q.y > -2.0 && q.y < 2.12 && q.z > .22 && q.z < 1.62); if (own) { let g = vec2f(textureDimensions(carTop)); let z = textureLoad(carTop, vec2i(clamp((q.xy - P.top.xy) * P.top.zw, vec2f(0), vec2f(.999)) * g), 0).r; if (abs(z - q.z) > .09) { break; } }
      s = made(select(p, q, own), p, select(0.0, 1.0, own), select(select(1.0, .34, soil), .8, own), select(1.0, .14, soil)); if (own || soil) { s.b.z = 5 + floor(roll() * 2.999); } break;
    }
  }
  splashes[k] = s;
}
fn made(p: vec3f, world: vec3f, own: f32, size: f32, strong: f32) -> Splash {
  var s: Splash; let rel = world - V.cam; let dir = normalize(rel); let c = ambient_fetch(light_beside((world - F.carPos).xy, X.along), .4); var light = ambient_eval(c, dir) * .35 + ambient_mean(c) * .25 + c.zp * .55; if (lamps_on()) { light += lamps_in_air(world, dir, .5) * .6; }
  let big = clamp(exp(gauss() * .62) * .47, .20, 1.6); let which = clamp(5.0 - 4.2 * log(big) + gauss() * 1.6, 0.0, f32(KINDS_ - 1)); s.a = vec4f(p, P.clock - P.dt * roll()); s.b = vec4f(P.crown * size * big, P.life * (.65 + .5 * roll()) * sqrt(big), floor(which), own); s.c = vec4f(light * .82, .60 * strong * (1 - .22 * smoothstep(.62, 1.0, F.pour.y) * (1 - own) * smoothstep(3.0, 12.0, length(rel)))); return s;       // in a cloudburst nobody sees the single ones any more, except near by
}
#endif
