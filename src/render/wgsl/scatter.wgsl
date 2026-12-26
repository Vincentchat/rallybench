// Plants, trees, stones: instanced geometry with colours in the vertices, light per vertex (the triangles are as small as pixels).
struct Inst { x: f32, y: f32, z: f32, w: u32 }
struct Variant { lo: vec3f, radius: f32, size: vec3f, height: f32, until: vec4f, first: vec4u, count: vec4u, misc: vec4f, tint0: vec3f, thin: f32, tint1: vec3f, season: f32, bright: vec2f, first4: u32, count4: u32, give: f32 }  // season: which green it gets in summer; give: how easily it bends in the new wind, 0 = it lies still
@group(1) @binding(0) var<storage, read> inst: array<Inst>;
@group(1) @binding(1) var<storage, read> list: array<u32>;
@group(1) @binding(2) var<storage, read> variants: array<Variant>;
@group(1) @binding(3) var<storage, read> instSD: array<u32>;

struct VegIn {
  @builtin(instance_index) at: u32,
  @location(0) pos: vec4f,       // place in the box of the variant, w = flexibility
  @location(1) nrm: vec2f,
  @location(2) light: vec2f,     // sky visibility inside the plant, translucency
  @location(3) color: vec4f,     // sRGB, roughness
  @location(4) uv: vec2f,
}
struct Placed { world: vec3f, rel: vec3f, normal: vec3f, sd: vec2f, height: f32, id: u32, variant: u32, scale: f32, turn: vec2f, way: vec3f /* since the last picture, only in the new wind and only for the main view */ }

/** Every plant is a little different, like in the film: tint and brightness. */
fn vary(id: u32, T: Variant) -> vec3f { return mix(T.tint0, T.tint1, hash1(id * 3u + 2u)) * mix(T.bright.x, T.bright.y, hash1(id * 3u + 1u)); }
fn turn_z(p: vec3f, cs: vec2f) -> vec3f { return vec3f(p.x * cs.x - p.y * cs.y, p.x * cs.y + p.y * cs.x, p.z); }

fn place(v: VegIn) -> Placed { return place_leaf(v, vec2f(0)); }
/** leaf: number of the leaf and metres from its stalk (weather/leaves.ts); 0 = no leaf. */
fn place_leaf(v: VegIn, leaf: vec2f) -> Placed {
  var o: Placed; let id = list[v.at]; let I = inst[id]; let vi = I.w >> 24u; let T = variants[vi]; o.id = id; o.variant = vi;
  let a = f32(I.w & 255u) * (2 * PI / 256); let cs = vec2f(cos(a), sin(a)); var scale = f32((I.w >> 8u) & 255u) * .01; let tilt = (vec2f(f32((I.w >> 16u) & 15u), f32((I.w >> 20u) & 15u)) - 8) * T.misc.w;
  let foot = vec3f(I.x, I.y, I.z); let away = distance(foot.xy, V.cam.xy);
  scale *= 1 - smoothstep(T.misc.y * .82, T.misc.y, away) * f32(T.misc.y < 200);            // small plants shrink away at their largest distance instead of popping
  if (T.thin > 0 && away > T.thin) { let gone = T.thin / max(hash1(id * 5u + 3u), 1e-3); scale *= 1.07 * sqrt(away / T.thin) * (1 - smoothstep(gone * .86, gone, away)); }   // the ones that stay grow, the ones that go shrink
  var p = (T.lo + T.size * v.pos.xyz) * scale; var n = oct_decode(v.nrm);
  let cx = cos(tilt.x); let sx = sin(tilt.x); let cy = cos(tilt.y); let sy = sin(tilt.y);
  p = vec3f(p.x, p.y * cx - p.z * sx, p.y * sx + p.z * cx); p = vec3f(p.x * cy + p.z * sy, p.y, -p.x * sy + p.z * cy); n = vec3f(n.x, n.y * cx - n.z * sx, n.y * sx + n.z * cx); n = vec3f(n.x * cy + n.z * sy, n.y, -n.x * sy + n.z * cy);
  p = turn_z(p, cs); n = turn_z(n, cs);
  var upright = p.z;
  if (F.air.w > 0) {                                                        // the new wind: weather/bend.wgsl
    if (T.give > 0) {
      let s = Stem(T.height * scale, max(T.size.x, T.size.y) * .5 * scale, T.give, hash1(id * 7u + 5u), away, T.misc.z >= 0, vec2f(leaf.x, leaf.y * scale)); let near = V.kind == 0 && (s.tree || away < 26); /* small plants farther away move by less than a pixel */ let b = blown(p, n, v.pos.w, s, gust_at(foot.xy), near); if (near) { o.way = b.p - b.was; } p = b.p; n = b.n;
    }
  } else {                                                                 // the wind of now
  let ph = foot.x * .31 + foot.y * .23; let sway = vec2f(sin(F.time * 1.7 + ph) + .5 * sin(F.time * 3.9 + ph * 2.3 + v.pos.z * 4), cos(F.time * 1.3 + ph * 1.7) + .5 * sin(F.time * 4.7 + ph + v.pos.x * 5)); let flex = v.pos.w * v.pos.w * min(T.height * scale, 3.0);
  p += vec3f(F.wind.xy * .012 * flex + sway * length(F.wind.xy) * .0035 * flex, 0); upright = p.z;
  }
  o.world = foot + p; o.rel = (foot - V.cam) + p; o.normal = n; o.height = upright; o.scale = scale; o.turn = cs;
  let q = instSD[id]; o.sd = light_place(vec2f(f32(i32(q << 16u) >> 16u) / 20, f32(i32(q) >> 16u) / 200), foot);
  if (V.kind == 1) { let below = dot(V.mirrorClip.xyz, o.world) + V.mirrorClip.w; if (below < 0) { o.world -= V.mirrorClip.xyz * below; o.rel -= V.mirrorClip.xyz * below; } }
  return o;
}
