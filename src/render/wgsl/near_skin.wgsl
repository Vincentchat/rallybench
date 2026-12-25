// Surfaces of the second models (nearby.ts): scans of rock and wood, baked granite, cut-outs of leaves and fern fronds, all in two arrays. Pictures and layers: pipeline/veg/near/common.py.
@group(2) @binding(6) var nearBase: texture_2d_array<f32>;                  // colour; height (scans) or cover (leaves)
@group(2) @binding(7) var nearNormal: texture_2d_array<f32>;                // normal x, y; roughness; hollows (scans) or light that comes through (leaves)
const NEAR_ROCKS = 0u; const NEAR_MOSS = 5u; const NEAR_GRAIN = 6u;          // layers: boulders; what is repeated on them
const NEAR_MOSS_TILE = 2.2; const NEAR_GRAIN_TILE = .9;                     // tiles per metre

/** Direction that a normal map turns the normal to, from the way the picture lies on the screen. */
fn near_bent(n: vec3f, k: vec2f, dx: vec3f, dy: vec3f, du: vec2f, dv: vec2f) -> vec3f {
  let a = cross(dy, n); let b = cross(n, dx); let T = a * du.x + b * dv.x; let B = a * du.y + b * dv.y; let q = sign(dot(dx, a)) * inverseSqrt(max(max(dot(T, T), dot(B, B)), 1e-20)); return (T * k.x + B * k.y) * q;
}
struct NearSkin { albedo: vec3f, rough: f32, normal: vec3f, ao: f32 }
/** Rock, bark or granite with moss on it; from near boulders have the grain of a second scan. at = place on the thing itself (metres, turns with it), face = its normal there: from them the moss gets its picture, one of the three sides, chosen by noise where they meet. */
fn near_skin(uv: vec2f, layer: u32, moss: f32, at: vec3f, face: vec3f, n: vec3f, rel: vec3f, noise: f32) -> NearSkin {
  let dx = dpdx(rel); let dy = dpdy(rel); let du = dpdx(uv); let dv = dpdy(uv); let ax = dpdx(at); let ay = dpdy(at);
  let c = textureSampleGrad(nearBase, linearRepeat, uv, layer, du, dv); let m = textureSampleGrad(nearNormal, linearRepeat, uv, layer, du, dv); var s: NearSkin; s.albedo = c.rgb; s.rough = m.b; s.ao = m.a; var bend = near_bent(n, m.rg * 2 - 1, dx, dy, du, dv);
  let fine = select(0.0, 1 - smoothstep(9.0, 22.0, length(rel)), layer == NEAR_ROCKS); if (moss <= .01 && fine <= 0) { s.normal = normalize(n + bend); return s; }
  let w = pow(abs(face), vec3f(5)); let t = noise * (w.x + w.y + w.z); let p = at; var q = p.xy; var qx = ax.xy; var qy = ay.xy; if (t < w.x) { q = p.yz; qx = ax.yz; qy = ay.yz; } else if (t < w.x + w.y) { q = p.xz; qx = ax.xz; qy = ay.xz; }
  if (fine > 0) {
    let G = NEAR_GRAIN_TILE; let g = textureSampleGrad(nearBase, linearRepeat, q * G, NEAR_GRAIN, qx * G, qy * G); let h = textureSampleGrad(nearNormal, linearRepeat, q * G, NEAR_GRAIN, qx * G, qy * G);
    s.albedo *= mix(vec3f(1), min(g.rgb * 4.67, vec3f(1.8)), .5 * fine); s.rough = mix(s.rough, h.b, .5 * fine); s.ao *= mix(1, h.a, .6 * fine); bend += near_bent(n, h.rg * 2 - 1, dx, dy, qx, qy) * fine;
  }
  if (moss > .01) {
    let M = NEAR_MOSS_TILE; let g = textureSampleGrad(nearBase, linearRepeat, q * M, NEAR_MOSS, qx * M, qy * M); let h = textureSampleGrad(nearNormal, linearRepeat, q * M, NEAR_MOSS, qx * M, qy * M); let patch_ = textureSampleGrad(nearBase, linearRepeat, q * .53 + .31, NEAR_MOSS, qx * .53, qy * .53).a;
    let k = smoothstep(.40, .60, moss + ((patch_ - .5) * 3.4 + (g.a - c.a) * 1.3) * 2 * moss * (1 - moss) + (noise - .5) * .05);           // it grows in patches, and fills the hollows first
    s.albedo = mix(s.albedo * mix(1, .78, smoothstep(0, .4, moss)), g.rgb, k); s.rough = mix(s.rough, h.b, k); s.ao = mix(s.ao, h.a, k); bend = mix(bend, near_bent(n, h.rg * 2 - 1, dx, dy, qx, qy), k);
  }
  s.normal = normalize(n + bend); return s;
}
