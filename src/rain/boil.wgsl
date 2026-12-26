// Water on the road in the new rain (docs/weather.md, step 7): it runs downhill in small waves, it boils under the drops, foam gathers in lines, and a mist of tiny drops stands just above it. For road.wgsl, comes after rings.wgsl and road_common.wgsl.
// Numbers: F.pour, F.veil, F.drape, F.flood (src/render/weather/pour.ts). Nothing of it is called in the rain of now.

/** Tiny white flicks, share of the ground that they cover: two turned grids, every cell gets a drop at its own time and at a new place each time. foot = size of a pixel on the ground, m; much = 0 .. 1.5; w = the wind there, which draws them out. */
fn boil_flicks(p: vec2f, foot: f32, time: f32, much: f32, w: Push) -> f32 {
  if (without(OFF_FLICKS)) { return 0; } const CELL = .052; let mean = .060 * much; let near = 1 - smoothstep(.010, .030, foot); if (near <= 0) { return mean; } var c = 0.0;
  for (var i = 0u; i < 2u; i++) {
    let q = select(p, vec2f(.5403 * p.x - .8415 * p.y, .8415 * p.x + .5403 * p.y) * 1.13, i == 1u) / CELL + 512; let n = floor(q); let id = rr_hash(u32(n.x) * 73u + rr_hash(u32(n.y) + i * 977u)); let t = time / .13 + f32(id & 65535u) / 65536; let age = fract(t); let h = rr_hash(id ^ (u32(floor(t)) * 2654435761u)); if (f32(h & 1023u) / 1023 > much * .72) { continue; }
    let v = (q - n - .5 - (vec2f(f32((h >> 10u) & 1023u), f32((h >> 20u) & 1023u)) / 1023 - .5) * .66) * CELL; let to = select(w.dir, vec2f(.5403 * w.dir.x - .8415 * w.dir.y, .8415 * w.dir.x + .5403 * w.dir.y), i == 1u); let e = dot(v, to) * (1 - 1 / (1 + 1.9 * w.strong)); let r = .0022 + .0055 * age * f32((h >> 5u) & 255u) / 255; let soft = max(foot, .0012); c += (1 - smoothstep(r - soft * .5, r + soft, length(v - to * e))) * (1 - age) * min(r * r / (soft * soft * .3), 1.0);
  }
  return mix(mean, min(c, 1.0), near);
}

/** mud = share of the film of water that dirt and air have made dull */
struct Flow { slope: vec2f, foam: f32, lost: f32, mud: f32 }
/** Waves and lines of foam at p = metres to the right of the middle and along the road (the second one wrapped at 64). down = how steep it goes downhill, in the same two directions: that way the water runs, wherever it points. turned = the foam is drawn out across the road and not along it, for the shoulders. wind = how fast a gust drags the water along, m/s (windy.wgsl). */
fn boil_flow(p: vec2f, dx: vec2f, dy: vec2f, down: vec2f, turned: bool, wind: vec2f) -> Flow {
  var o: Flow; let foot = sqrt(max(dot(dx, dx), dot(dy, dy))); let much = F.drape.w; let hill = length(down); let dir = down / max(hill, .002); let k = smoothstep(.002, .028, hill); let speed = dir * (k * (.28 + .55 * smoothstep(.03, .30, hill))) + wind;
  // every place has a direction and a speed of its own. One picture that moves would be torn apart by that in time, so two of them take turns: each runs for a moment and begins anew while only the other one is seen. They do not all do that at the same time
  let beat = F.drape.z / 1.1 + .30 * sin(p.y * .5890486 + 1.9 * sin(p.x * 1.3)); let far = select(vec2f(1.8824, 3.2), vec2f(3.2, 1.8824), turned); let small = select(vec2f(.6214, 1.0492), vec2f(1.0492, .6214), turned); let wide = .030 + foot * .45; let thin = .030 / wide; let calm = .19 * much * (1 - smoothstep(.02, .12, foot) * .7); o.lost = .0016 * much * much * smoothstep(.006, .06, foot);
  for (var i = 0; i < 2; i++) {
    let age = fract(beat + f32(i) * .5); let share = 1 - abs(age * 2 - 1); if (share < .02) { continue; } let q = p - speed * ((age - .5) * 1.1) + f32(i) * vec2f(.43, 1.7); let r = p - speed * ((age - .5) * .85) + f32(i) * vec2f(.71, 2.3);
    let w0 = textureSampleGrad(noiseTex, softRepeat, q * vec2f(.625, 1.25), N_WATER, dx * vec2f(.625, 1.25), dy * vec2f(.625, 1.25)); let w1 = textureSampleGrad(noiseTex, softRepeat, q.yx * vec2f(.9375, .625) + .185, N_WATER, dx.yx * vec2f(.9375, .625), dy.yx * vec2f(.9375, .625));
    o.slope += ((w0.xy - .5) * (.45 + .85 * k * abs(dir.y)) + (w1.wz - .5) * (.45 + .85 * k * abs(dir.x))) * (calm * share / sqrt(share * share + (1 - share) * (1 - share)));
    // foam: thin lines along which two currents meet
    let n0 = textureSampleGrad(noiseTex, softRepeat, r / far + (w0.xy - .5) * .11, N_ROAD, dx / far, dy / far); let n2 = textureSampleGrad(noiseTex, softRepeat, r / small + (w1.xy - .5) * .20 + .31, N_ROAD, dx / small, dy / small); let line = min(abs(n0.x - .5), abs(n2.x - .5) * 1.6); let torn = smoothstep(.30, .62, n0.y + (w1.x - .5) * .9); let fine = smoothstep(.60, .82, w0.x * .55 + w1.w * .55) * (.35 + .65 * torn);
    o.foam += share * min((1 - smoothstep(wide * .25, wide, line)) * thin * torn * 1.6 + fine * .05, 1.0); o.mud += share * (.58 + .34 * (n0.y - .5) + .10 * (n2.y - .5));
  }
  o.foam *= F.flood.w * (1 - .45 * smoothstep(.03, .20, foot)); o.mud = sat(F.flood.w * o.mud); if (without(OFF_WAVES)) { o.slope = vec2f(0); o.lost = 0; } if (without(OFF_FOAM)) { o.foam = 0; } if (without(OFF_DULL)) { o.mud = 0; } return o;
}
/** Mist of splashed water above the ground, share of the light that it hides. dir = from the eye to the place, thin = how much of it the gusts have left. By night the lamps would make a white floor of it. */
fn boil_mist(rel: vec3f, dir: vec3f, thin: f32) -> f32 { if (without(OFF_MIST)) { return 0; } let near = smoothstep(1.5, 13.0, length(rel)); return min(1 - exp(-F.veil.w * thin * drape(rel.xy + V.cam.xy) * near / max(abs(dir.z), .03)), .50) * mix(.30, 1.0, smoothstep(.12, .45, F.sky)); }
