// Water beside the road in the new rain (docs/weather.md, "Water beside the road"): it leaves the tarmac as a film, breaks up into runnels on the shoulder and gathers in the ditch, where it flows downhill or stands. For road.wgsl and land.wgsl, comes after rings, road_common and boil.
// How high it stands was worked out from the shape of the ground by src/render/weather/runoff.ts. It lies behind the rows of landChunks, so that no shader needs one more buffer; the last row of all tells where. How much of it is there now: F.soak (pour.ts). Nothing of it is called in the rain of now.

/** first row of the ditches, rows along the road, cells of the hollows across the road, first row of the hollows; all 0 = not worked out yet */
fn runoff_head() -> vec4f { return landChunks[arrayLength(&landChunks) - 1u]; }
fn soaks() -> bool { return F.pour.w > 0 && !without(OFF_BESIDE) && F.soak.x + F.soak.z > 0 && runoff_head().y > 1; }

/** level = height of the water in the world, m, far below everything where there is none; edge = metres from the middle of the road to its edge; speed in m/s, + = towards larger s; heading of the road; how steep the road goes downhill towards larger s */
struct Ditch { level: f32, edge: f32, speed: f32, heading: f32, falls: f32 }
/** p = metres along the road and to the right of its middle, both as they were baked. */
fn ditch_at(p: vec2f) -> Ditch {
  let H = runoff_head(); let a = abs(p.y); let long = H.y * .5; let s = select(p.x, p.x - A.place.w * floor(p.x / A.place.w), A.how.x == 2); let f = clamp(s * 2, 0, H.y - 1.001); let i = floor(f); let u = f - i; let k0 = u32(H.x) + u32(i) * 4u; let k = k0 + select(0u, 2u, p.y > 0); let R = mix(landChunks[k], landChunks[k + 4u], u); let B = mix(landChunks[k + 1u], landChunks[k + 5u], u);
  let run = R.x + select(R.y, R.y * F.soak.x, R.y > 0); let still = mix(B.x, B.y, F.soak.y); return Ditch(select(-1e5, max(run, still), a < R.z && a > R.w - .3 && s > -1 && s < long + 1), R.w, B.z, mix(landChunks[k0 + 1u].w, landChunks[k0 + 5u].w, u), mix(landChunks[k0 + 3u].w, landChunks[k0 + 7u].w, u));
}
/** How deep water can stand here before it runs off, m. */
fn hollow_cell(H: vec4f, i: i32, j: i32) -> f32 { let n = u32(clamp(i, 0, i32(H.y) - 1) * i32(H.z) + clamp(j, 0, i32(H.z) - 1)); let row = bitcast<vec4u>(landChunks[u32(H.w) + (n >> 4u)]); return f32((row[(n >> 2u) & 3u] >> ((n & 3u) * 8u)) & 255u) * .001; }
fn hollow_at(p: vec2f) -> f32 {
  let H = runoff_head(); if (abs(p.y) > 10.9) { return 0; } let s = select(p.x, p.x - A.place.w * floor(p.x / A.place.w), A.how.x == 2); let q = vec2f(s * 2, p.y * 4 + (H.z - 1) * .5); let c = floor(q); let u = q - c; let i = i32(c.x); let j = i32(c.y); return mix(mix(hollow_cell(H, i, j), hollow_cell(H, i, j + 1), u.y), mix(hollow_cell(H, i + 1, j), hollow_cell(H, i + 1, j + 1), u.y), u.x);
}
/** How far a point of the ground has to be lifted to lie on the water. */
fn ditch_lift(p: vec2f, z: f32) -> f32 { if (!soaks() || abs(p.y) > 11) { return 0; } return clamp(ditch_at(p).level - z, 0, .6); }

/** Share of the ground under water that runs down the shoulder: at the road a film with holes, farther out threads that wander, join and end. p = metres along the road and away from its middle (> 0 on both sides); over = metres beyond the edge; falls = how steep it goes down away from the road (< 0: towards it); lean = metres that a thread goes along the road while it gets one metre away from it. */
fn runnels(p: vec2f, dx0: vec2f, dy0: vec2f, over: f32, falls: f32, side: f32, lean: f32) -> f32 {
  let much = F.soak.z * smoothstep(.010, .05, abs(falls)); if (much <= .01) { return 0; } let q = p + vec2f(side * 3.7 - lean * over, 0); let dx = dx0 - vec2f(lean * dx0.y, 0); let dy = dy0 - vec2f(lean * dy0.y, 0); let far = smoothstep(.1, 1.5, over);
  let k0 = vec2f(1 / 3.3, 1 / 5.0); let n0 = textureSampleGrad(noiseTex, softRepeat, q * k0 + .17, N_ROAD, dx * k0, dy * k0); let x = q + vec2f((n0.x - .5) * 1.5 + (n0.w - .5) * .5, 0); let k1 = vec2f(1 / 1.9, 1 / 12.0); let n1 = textureSampleGrad(noiseTex, softRepeat, x * k1 + .53, N_ROAD, dx * k1, dy * k1);
  let foot = max(length(vec2f(dx.x, dy.x)), 1e-4); let real = .022 + .075 * much; let wide = real + foot * .16; let gate = smoothstep(.74 - .62 * much, .98 - .58 * much, n0.y + (n1.y - .5) * .5); let thread = (1 - smoothstep(wide * .5, wide, abs(n1.x - .5))) * gate * (real / wide) * mix(1.0, .75, smoothstep(1.2, 3.4, over));
  let least = .84 - .80 * much + .50 * far; let film = smoothstep(least, least + .30, n0.z + (n1.w - .5) * .7) * mix(.92, .55, far); return sat(max(thread, film));
}

/** The ground of the shoulder and of the wood in the rain: wet all over, with the water on it that runs off the road. It has the waves, the foam and the white of the water on the road, so that one goes over into the other.
    right, along = directions of the road; at = metres to the right of its middle and along it, with its change from pixel to pixel; over = metres beyond its edge; room = share of the pixel that all this belongs to; drop = how steep the road goes downhill along itself. */
fn soak_film(o0: Ground, geo: vec3f, right: vec3f, along: vec3f, rel: vec3f, at: vec2f, dx: vec2f, dy: vec2f, over: f32, room: f32, drop: f32, w: Push) -> Ground {
  var o = o0; let side = select(-1.0, 1.0, at.x > 0); let falls = dot(geo.xy, right.xy) * side / max(geo.z, .2); let dist = length(rel); let wet = sat(F.soak.z * 1.2) * room; let foot = sqrt(max(dot(dx, dx), dot(dy, dy)));
  o.s.albedo *= mix(1, .80, wet); o.s.coat = max(o.s.coat, .5 * wet); o.s.coatRough = mix(o.s.coatRough, min(o.s.coatRough, .24), wet); if (abs(at.x) > 11 || over < -.2) { return o; }
  let cover = runnels(vec2f(at.y, abs(at.x)), vec2f(dx.y, dx.x * side), vec2f(dy.y, dy.x * side), over, falls, side, clamp(drop / .28, -.7, .7)) * room; let p = vec2f(at.x, at.y - 64 * floor(at.y / 64)); let fl = boil_flow(p, dx, dy, vec2f(dot(geo.xy, right.xy), dot(geo.xy, along.xy)) / max(geo.z, .2), true, w.drift); let steep = smoothstep(.06, .27, rel.z / -dist);
  let mist = boil_mist(rel, rel / dist, w.thin) * (1 - smoothstep(.2, 2.6, over)) * room; let white = 1 - (1 - min(boil_flicks(p, foot, F.time, F.pour.z, w) * .24, 1.0) * mix(.30, 1.0, cover) * room) * (1 - min(fl.foam * cover * (.35 + .65 * steep) * .55, .9)) * (1 - mist);
  o.s.albedo = mix(o.s.albedo, o.s.albedo * .72, cover); o.s.albedo = mix(o.s.albedo, vec3f(.150, .132, .106), clamp(fl.mud * cover * (.20 + .45 * steep) * (1 + .6 * w.crest), 0, 1)); o.s.albedo = mix(o.s.albedo, vec3f(.61, .60, .575), white);
  o.s.coat *= 1 - white; o.sheet = max(o.sheet, cover * .96) * (1 - white); let g = fl.slope * 1.25 + w.slope; let n = normalize(geo - right * g.x - along * g.y); o.sheetNormal = normalize(mix(o.sheetNormal, n, room)); o.sheetRough = mix(o.sheetRough, sqrt(sqrt(sq(sq(.10)) + fl.lost + w.lost + .004)), room); o.sheetF0 = mix(o.sheetF0, .0201, room); return o;
}

/** Water that stands or flows beside the road: a level mirror, brown with what it carries. under = colour of the ground below it; at = metres along the road and to the right of its middle; over = metres beyond its edge; ditch = 1 in a ditch, 0 in a puddle; cover = share of the pixel; depth in metres. */
fn soak_water(o0: Ground, under: vec3f, geo: vec3f, right: vec3f, along: vec3f, rel: vec3f, at: vec2f, dx: vec2f, dy: vec2f, speed: f32, over: f32, ditch: f32, cover: f32, depth: f32, w0: Push) -> Ground {
  var o = o0; let foot = sqrt(max(dot(dx, dx), dot(dy, dy))); let dist = length(rel);
  // two pictures of the current take turns, each of them runs for a moment and begins anew while the other one is seen: so every place can have a speed of its own
  let fast = smoothstep(.08, .50, abs(speed)) * ditch * min(F.soak.x + .15, 1.2); let v = speed * 1.3 * ditch + w0.drift.y * .5; let k = vec2f(1.15, .55); let l = vec2f(1 / .8, 1 / 2.4); let p = at.yx; let ax = dx.yx; let ay = dy.yx; var g = vec2f(0); var f = 0.0;
  for (var i = 0; i < 2; i++) { let phase = fract(F.drape.z / 1.3 + f32(i) * .5); let r = p - vec2f(0, v * (phase - .5) * 1.3) + f32(i) * vec2f(.11, .37); let share = 1 - abs(phase * 2 - 1); let w = textureSampleGrad(noiseTex, softRepeat, r * k, N_WATER, ax * k, ay * k); let n = textureSampleGrad(noiseTex, softRepeat, r * l + (w.xy - .5) * .12, N_ROAD, ax * l, ay * l); g += (w.xy - .5 + (w.wz - .5) * .6) * share; f += (1 - smoothstep(.02 + foot * .3, .07 + foot * .5, abs(n.x - .5))) * smoothstep(.36, .62, n.y) * share; }
  if (without(OFF_WAVES)) { g = vec2f(0); } if (without(OFF_FOAM)) { f = 0; }
  var wave = g * (.45 * sat(.3 + F.soak.z) + .55 * fast); var lost = .0009 + .010 * fast * fast * smoothstep(.01, .08, foot) + sq(F.flood.z) * .03; wave += w0.slope * .85; lost += w0.lost * .8; let near = 1 - smoothstep(6.0, 16.0, dist); let m = vec2f(at.y, at.x - 64 * floor(at.x / 64));
  if (near > 0 && F.flood.y > 0 && !without(OFF_RINGS)) { let r = rain_rings(m * 1.5 + 3.1, ax * 1.5, ay * 1.5, F.time * 1.2, min(F.flood.y, 1.2)); wave += r.xy * (1.15 * near * (1 - .6 * w0.paw)); lost += r.z * near * near * .7; }
  let steep = smoothstep(.06, .27, rel.z / -dist); let white = 1 - (1 - min(boil_flicks(m, foot, F.time, F.pour.z, w0) * .28, 1.0)) * (1 - min(f * (.22 * ditch * F.soak.z + fast) * (.35 + .65 * steep) * .55, .9)) * (1 - boil_mist(rel, rel / dist, w0.thin) * (1 - smoothstep(.2, 2.6, over)));
  // the more it rains, the more earth is in it: nothing of the bottom is seen any more
  let silt = mix(vec3f(.026, .022, .015), vec3f(.088, .073, .051), sat(.15 + .55 * fast + .45 * F.soak.z * (.35 + .65 * fast))); let seen_ = exp(-depth / mix(.050, .014, sat(F.soak.z))); var body = mix(silt * clamp(1 + 2.6 * (g.x + g.y), .45, 1.9), under * .55, seen_); body = mix(body, vec3f(.27, .235, .185), min(f * (.10 + .55 * fast), .6) * ditch) * clamp(1 + .55 * w0.crest, .5, 1.6); body = mix(body, vec3f(.61, .60, .575), white);
  o.s.albedo = mix(o.s.albedo, body, cover); let up = vec3f(0, 0, 1); let n = normalize(up - right * wave.x - along * wave.y); o.s.geo = normalize(mix(geo, up, cover)); o.s.normal = normalize(mix(o.s.normal, up, cover)); o.s.ao = mix(o.s.ao, 1, cover); o.lost *= 1 - cover; o.s.coat *= 1 - cover;
  o.sheet = mix(o.sheet, 1 - white, cover); o.sheetNormal = normalize(mix(o.sheetNormal, n, cover)); o.sheetRough = mix(o.sheetRough, sqrt(sqrt(sq(sq(.045)) + lost)), cover); o.sheetF0 = .0201; return o;
}

/** Everything that the rain does to a place beside the road. geo = smooth normal of the ground, rel = place, lift = how far it was lifted onto the water; at = metres along the road and to the right of its middle, with its change from pixel to pixel; dz = that of the height; grain = fine noise 0 .. 1, stones = roughness of the ground 0 .. 1 */
fn land_soak(o0: Ground, geo: vec3f, rel: vec3f, lift: f32, at: vec2f, dx: vec2f, dy: vec2f, dz: vec2f, end: u32, grain: f32, stones: f32) -> Ground {
  let D = ditch_at(at); let c = cos(D.heading); let q = sin(D.heading); let along = world_image_dir(vec3f(q, c, 0), end); let right = world_image_dir(vec3f(c, -q, 0), end); let over = abs(at.y) - D.edge; let w = push_at(rel.xy + V.cam.xy, right, along, dx.yx, dy.yx);
  var o = soak_film(o0, geo, right, along, rel, at.yx, dx.yx, dy.yx, over, 1.0, D.falls, w); if (abs(at.y) > 11) { return o; }

  let ground = rel.z + V.cam.z - lift; let rough = (grain - .5) * .022 + (stones - .5) * .020; let blur = dot(dz, dz) * .0833; let deep = D.level - ground - rough; let pool = hollow_at(at) - (1 - F.soak.y) * .050 - .006 - rough * .8; let ditch = cov(deep, -.004, .012, blur); let puddle = cov(pool, -.002, .010, blur * .04) * step(.001, F.soak.w) * smoothstep(-.1, .3, over); let cover = max(ditch, puddle); if (cover < .002) { return o; } let depth = max(max(deep, pool), 0);
  return soak_water(o, o0.s.albedo, geo, right, along, rel, at, dx, dy, D.speed, over, ditch, cover, depth, w);
}
