// What the wind does to the water on the ground in the new rain (docs/weather.md, "Wind on the water"): a gust runs over road, shoulders and ditches as patches of fine ripples, pushes low waves in front of it, drags the film along with it, and breaks the rings of the drops. Nothing here is white: one sees it only in what the water mirrors.
// For road.wgsl, land.wgsl and water.wgsl, comes after road_common.wgsl and before boil.wgsl. The gusts are those that the plants feel (src/render/weather/gusts.wgsl). F.pushes = how much of all this, 0 = none: the wind of now, or the rain of now.
@group(0) @binding(18) var gustField: texture_2d<f32>;

/** Wind on the water at one place. All directions as seen from the road: x to its right, y along it. */
struct Push {
  dir: vec2f, strong: f32, paw: f32,        // where it blows to; how strong the air is here now, 0 calm .. 1 a strong gust; the same, torn into patches that run with it
  slope: vec2f, lost: f32, thin: f32,       // slope of the waves; mean square slope of those that are too fine for this pixel; how much of the mist above the ground is left
  drift: vec2f, crest: f32,                 // how fast the film is dragged along, m/s; more (> 0) or less water than around it, for the low waves carry it with them: -1 .. 1
}
fn no_push() -> Push { return Push(vec2f(0), 0, 0, vec2f(0), 0, 1, vec2f(0), 0); }

/** world = place, m; right, along = directions of the road; dx, dy = change of (metres to the right, metres along) from pixel to pixel. */
fn push_at(world: vec2f, right: vec3f, along: vec3f, dx: vec2f, dy: vec2f) -> Push {
  var o = no_push(); if (F.pushes <= 0) { return o; }
  let go = F.air.xy; let side = vec2f(-go.y, go.x); o.dir = vec2f(dot(go, right.xy), dot(go, along.xy)); let across = vec2f(-o.dir.y, o.dir.x); let much = min(F.pushes, 1.0); let air = textureSampleLevel(gustField, linearRepeat, world / 512, 0).x; o.strong = smoothstep(4.0, 23.0, air) * much; o.drift = o.dir * (o.strong * .62 * F.pushes); if (o.strong < .004) { return o; }
  let foot = sqrt(max(dot(dx, dx), dot(dy, dy)));
  // all that has a shape is there only close to the camera, up to about 8 m, and gone at 14: at a flat angle every pattern on the road is squeezed into bars across it
  let close = 1 - smoothstep(.045, .14, foot);
  // patches: two pictures that the air carries along at different speeds, so their shape changes on the way. The sizes go into 4096 m a whole number of times, for there the way of the air begins anew
  let a = (world - F.fell.xy * .75) / 4; let b = (world - F.fell.xy * .5) / 1.3653333; let texel = f32(textureDimensions(noiseTex).x); let n0 = textureSampleLevel(noiseTex, softRepeat, a, N_ROAD, log2(texel * max(foot, .16) / 4)); let n1 = textureSampleLevel(noiseTex, softRepeat, b + .37, N_ROAD, log2(texel * max(foot, .045) / 1.3653333));
  let n = n0.x * .62 + n1.y * .38; let gate = mix(.60, .43, o.strong); let patch_ = smoothstep(gate - .09, gate + .11, n); o.paw = o.strong * mix(.55, patch_, close);
  // the mist gets thinner under a gust. One looks through a long piece of it at a flat angle, so holes in it can only be seen from close by; two large pictures, so that none of them is seen again a few metres farther on
  let m0 = textureSampleLevel(noiseTex, softRepeat, (world - F.fell.xy * .5) / 13.979522, N_ROAD, log2(texel / 28)).y; let m1 = textureSampleLevel(noiseTex, softRepeat, (world.yx - F.fell.yx * .75) / 9.0420753 + .23, N_ROAD, log2(texel / 18)).x; o.thin = 1 - o.strong * mix(.42, .30 + .24 * smoothstep(1.24, .80, m0 + m1), close);
  // ripples: crests across the wind, a few centimetres from one to the next; the finer ones run more slowly
  let p = vec2f(dot(world, go), dot(world, side)); let px = vec2f(dot(dx, o.dir), dot(dx, across)); let py = vec2f(dot(dy, o.dir), dot(dy, across)); let t = F.drape.z; let k0 = vec2f(1 / .60, 1 / 1.30); let k1 = vec2f(1 / .31, 1 / .57);
  let r0 = textureSampleGrad(noiseTex, softRepeat, p * k0 - vec2f(fract(t * .62 * k0.x), 0), N_WATER, px * k0, py * k0); let r1 = textureSampleGrad(noiseTex, softRepeat, p * k1 - vec2f(fract(t * .41 * k1.x), .27), N_WATER, px * k1, py * k1); var fine = (r0.xy - .5) * vec2f(1.0, .45) + (r1.zw - .5) * vec2f(.9, .40); fine = select(fine * close, vec2f(0), without(OFF_RIPPLES));
  // low waves that the gust pushes in front of it: long backs, short fronts, no two crests alike
  let c = textureSampleLevel(noiseTex, softRepeat, world / 6.1 + .11, N_ROAD, log2(texel * max(foot, .22) / 6.1)); let torn = smoothstep(.36, .60, c.z + (n1.w - .5) * .5) * close * select(1.0, 0.0, without(OFF_FRONTS)); let phase = fract(p.x / .62 + (c.x - .5) * 1.5 + (c.y - .5) * .7 + (r0.x - .5) * .30 - fract(t * 1.5 / .62)); let front = smoothstep(.66, .80, phase) * smoothstep(1.0, .90, phase); let wave = (.10 * smoothstep(0.0, .2, phase) * (1 - smoothstep(.6, .74, phase)) - .46 * front) * torn;
  let high = o.paw * F.pushes; let s = vec2f(fine.x * .85 + wave * .62, fine.y * .80) * high; let load = (smoothstep(.30, .76, phase) * smoothstep(1.0, .84, phase) - .42) * torn * high * 2.0 + (fine.x + fine.y) * high * 1.3; o.crest = clamp(select(load, load * .5, load > 0), -1, 1); o.slope = o.dir * s.x + across * s.y; o.lost = select(high * high * .013 * smoothstep(.012, .11, foot), 0.0, without(OFF_RIPPLES)); if (without(OFF_PATCHES)) { o.paw = 0; o.thin = 1; } if (without(OFF_DRAG)) { o.drift = vec2f(0); o.strong = 0; } return o;
}
