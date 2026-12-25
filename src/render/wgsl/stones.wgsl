// The granite stones at the edge of the road, second models (stones.ts). Comes after props.wgsl (how a thing moves that was hit) and near_skin.wgsl.
struct Stone { side: vec4f, top: vec4f, lo: vec4f, size: vec4f }            // the way of its width, w = how much larger than the model; the way up; box of the model, w = s; size of the box, w = d
@group(2) @binding(8) var<storage, read> stones: array<Stone>;              // one for every thing that can fall; only those of the stones are filled in

struct StoneIn { @location(0) pos: vec4f, @location(1) nrm: vec2f, @location(2) light: vec2f, @location(3) color: vec4f, @location(4) uv: vec2f }
struct StoneOut { @builtin(position) pos: vec4f, @location(0) rel: vec3f, @location(1) normal: vec3f, @location(2) uv: vec2f, @location(3) vis: vec2f, @location(4) @interpolate(flat) layer: u32, @location(5) at: vec3f, @location(6) face: vec3f, @location(7) place: vec3f }
@vertex fn stone_vs(v: StoneIn, @builtin(instance_index) id: u32) -> StoneOut {
  let S = stones[id]; let P = propsPieces[id]; let out = cross(S.top.xyz, S.side.xyz); let p = (S.lo.xyz + S.size.xyz * v.pos.xyz) * S.side.w; let k = oct_decode(v.nrm); var o: StoneOut;
  var rel = (P.foot.xyz - V.cam) + S.side.xyz * p.x + out * p.y + S.top.xyz * p.z; var n = S.side.xyz * k.x + out * k.y + S.top.xyz * k.z; let b = u32(v.light.y * 255 + .5); o.vis = vec2f(v.light.x, f32(b >> 3u) / 31); o.layer = b & 7u; o.place = vec3f(light_place(vec2f(S.lo.w, S.size.w), rel + V.cam), max(p.z, 0));
  if (P.foot.w > 0) { rel = props_moved(P, rel); n = props_turn(P, n); o.vis.x = max(o.vis.x, mix(.5, .95, sat(n.z * .5 + .5))); }        // out of the ground its foot sees the sky too
  if (V.kind == 1) { let below = dot(V.mirrorClip.xyz, rel + V.cam) + V.mirrorClip.w; if (below < 0) { rel -= V.mirrorClip.xyz * below; } }
  o.pos = V.viewProj * vec4f(rel, 1); o.rel = rel; o.normal = n; o.uv = v.uv; o.at = p + vec3f(f32(id) * .37, 0, 0); o.face = k; return o;
}
@fragment fn stone_fs(i: StoneOut) -> @location(0) vec4f {
  let earth = 1 - smoothstep(-.05, .015, i.at.z);                       // what was in the ground: no moss, but soil. Seen when a stone was knocked over
  let n = normalize(i.normal); let q = near_skin(i.uv, i.layer, i.vis.y * (1 - earth), i.at, i.face, n, i.rel, noise4(i.pos.xy, F.frame + 5).z); var s = surface_default(); s.geo = n; s.albedo = q.albedo * mix(vec3f(1), vec3f(1.25, .92, .64), earth); s.normal = q.normal; s.rough = max(q.rough, .2); s.ao = q.ao * i.vis.x;
  return with_shares(shade(s, i.rel, ambient_fetch(i.place.xy, i.place.z), sun_visible(i.rel, n, i.pos.xy), vec3f(0)), 1);
}
/** Mirror and cube. */
@fragment fn stone_far(i: StoneOut) -> @location(0) vec4f {
  let c = textureSampleBias(nearBase, linearRepeat, i.uv, i.layer, 1).rgb; let n = normalize(i.normal); let a = c * i.vis.x; var o = a * ambient_eval(ambient_fetch(i.place.xy, i.place.z), n); if (F.sun > 0) { let NoL = dot(n, F.sunDir); if (NoL > 0) { o += F.sunColor * F.sun * sun_visible_vertex(i.rel) * NoL * c / PI; } } return vec4f(o, 1);
}
