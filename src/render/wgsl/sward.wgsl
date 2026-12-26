// The small plants as one layer: how dark it gets inside of them, and what they look like where they are too far away to be drawn (docs/nature.md 8b and 8c). Comes after light.wgsl.
// Plants and ground read the same map, made of the plants that stand there (pipeline/builder/sward.mjs). It covers the same part of the world as the light and lies on it in the same way. A stage or a light without a meadow has none: then A.d.z and A.hs.w are 0 and nothing of this is read.
//
// Group 0:  20 swardMap  layer 0: height / 2 m, leaf / 8, leaf of our own plants alone / 8, leaf as it looks from afar / 8 (leaf = m² of it over a m² of ground); layer 1: colour (square root), share of the light that comes through the leaves
// A.d.z  = how strong the shade is, 1 = as worked out, 0 = off;  A.d.w = 1: the meadow is drawn, 0: our own plants alone;  A.hs.w = metres up to which the meadow is drawn, 0 = the ground stays bare behind it
@group(0) @binding(20) var swardMap: texture_2d_array<f32>;

const LEAF_TINT = vec3f(1.45, 1.38, .80);                                   // light that comes through a leaf is yellower
/** Leaves stand in all directions, so a m² of them hides half a m², and because they stand in tufts with gaps between them, a third. The sky shines in from all sides, on average flatter than the sun: 1.25 times the way. What one leaf passes on to the next, and what comes in from the side, never lets it get quite black. */
const SWARD_HIDES = .34; const SWARD_SKY = 1.25; const SWARD_LEAST = .10;
/** The map knows how high the plants stand on average. One that stays lower stands in a gap, or it would not have grown there: only this share of what is above its own top shades it. The same for the ground, which one sees only where there is a gap. */
const SWARD_LOWER = .30; const SWARD_FLOOR = .55;

fn sward_uv(sd: vec2f) -> vec2f { return vec2f(sd.x * A.groundUV.x, sd.y * A.groundUV.z + A.groundUV.w); }
/** Where a point of a plant stands in the grass; top = height of the plant. A carpet is dense below and thin above, so the leaf over a point grows with the square of its depth. x = root of that leaf, 0 at the top of the grass, less above it (this changes evenly along a blade, so the corners of a triangle can hand it on); y = what does not count of it, because the plant itself is lower. */
fn sward_place(sd: vec2f, height: f32, top: f32) -> vec2f {
  if (A.d.z <= 0 || height > 2.5) { return vec2f(-1, 0); }
  let q = textureSampleLevel(swardMap, linearClamp, sward_uv(sd), 0, 0.0); let h = max(q.r * 2, .12); let leaf = mix(q.b, q.g, A.d.w) * (8 * SWARD_HIDES * A.d.z); let above = max(1 - max(top, 0) / h, 0);
  return vec2f((1 - max(height, 0) / h) * sqrt(leaf), leaf * above * above * select(1 - SWARD_LOWER, 1 - SWARD_FLOOR, top <= 0));
}
/** What the grass above leaves of the light: of the sky, of the sun, and of the sun through a leaf, because that light is passed on. */
fn sward_light(p: vec2f) -> vec3f {
  let d = max(p.x, 0) * max(p.x, 0) - p.y; if (d <= 0) { return vec3f(1); } let low = d / max(F.sunDir.z, .2); return vec3f(mix(SWARD_LEAST, 1, exp(-SWARD_SKY * d)), exp(-low), exp(-.55 * low));
}
