// The second models among the plants: scans (rock, logs, stumps, sticks) and cards (leaves on the ground, ferns). Comes after scatter.wgsl, scatter_shade.wgsl, near_skin.wgsl. Vertex as in scatter.wgsl; light.y: layer (3 bits), moss or light that comes through (5 bits).
struct ScanOut { @builtin(position) pos: vec4f, @location(0) rel: vec3f, @location(1) normal: vec3f, @location(2) color: vec4f, @location(3) uv: vec2f, @location(4) @interpolate(flat) layer: u32, @location(5) e: vec3f, @location(6) g: vec4f, @location(7) vis: vec4f, @location(8) at: vec3f, @location(9) face: vec3f, @location(10) way: vec3f }
@vertex fn scan_vertex(v: VegIn) -> ScanOut {
  let p = place(v); let T = variants[p.variant]; var o: ScanOut; o.pos = V.viewProj * vec4f(p.rel, 1); o.way = p.way; o.rel = p.rel; o.normal = p.normal; o.color = vec4f(srgb_to_linear(v.color.rgb) * 2 * vary(p.id, T), v.color.a * 2); o.uv = v.uv; let b = u32(v.light.y * 255 + .5); o.layer = b & 7u; o.vis = vec4f(v.light.x, f32(b >> 3u) / 31, sward_place(p.sd, p.height, T.height * p.scale));
  o.at = (T.lo + T.size * v.pos.xyz) * p.scale; o.face = oct_decode(v.nrm); let s = soft_fetch(p.sd, p.height); o.e = s.e * (1 + vec3f(s.tint.x, 0, s.tint.y) * p.normal.z); o.g = s.g; return o;
}
@fragment fn scan_fragment(i: ScanOut) -> @location(0) vec4f { return scan_color(i); }
@fragment fn scan_moved(i: ScanOut) -> Moved { return Moved(scan_color(i), vec4f(i.way, i.pos.z)); }
fn scan_color(i: ScanOut) -> vec4f {
  let n0 = normalize(i.normal); let s = near_skin(i.uv, i.layer, i.vis.y, i.at, i.face, n0, i.rel, select(.5, noise4(i.pos.xy, F.frame + 5).z, V.kind == 0)); let n = s.normal; let c = s.albedo * i.color.rgb; let rough = clamp(s.rough * i.color.a, .2, 1); let deep = sward_light(i.vis.zw); let own = i.vis.x * s.ao * deep.x;
  let v = normalize(-i.rel); let NoV = max(dot(n, v), .05); let eb = env_brdf(rough, NoV);
  var o = c * soft_eval(i.e, i.g, n) * own; let g = soft_eval(i.e, i.g, normalize(mix(reflect(-v, n), n, rough * rough))) * ((.034 * eb.x + eb.y) * .8 * own);
  if (F.sun > 0) { let l = F.sunDir; let NoL = dot(n, l); if (NoL > 0) { let h = normalize(l + v); let e = F.sunColor * (F.sun * sun_visible(i.rel, n0, i.pos.xy) * NoL * s.ao * deep.y * smoothstep(-.1, .15, dot(n0, l))); direct = e * (c / PI + fresnel1(.034, sat(dot(v, h))) * ggx(sat(dot(n, h)), NoL, NoV, max(rough, .25))); o += direct; } }
  if (flashing()) { o += flash_glint(n, v, max(rough, .35)) * (.35 * own * flash_open(i.e.g * 2)); }
  return with_shares(o + g, 1);
}

struct CardOut { @builtin(position) pos: vec4f, @location(0) rel: vec3f, @location(1) normal: vec3f, @location(2) color: vec4f, @location(3) uv: vec2f, @location(4) @interpolate(flat) layer: u32, @location(5) e: vec3f, @location(6) g: vec4f, @location(7) vis: vec4f /* sky, light that comes through; place in the grass */, @location(8) @interpolate(flat) more: vec3f, @location(9) @interpolate(flat) plant: vec2u, @location(10) way: vec3f }
@vertex fn card_vertex(v: VegIn) -> CardOut {
  let p = place(v); let T = variants[p.variant]; var o: CardOut; o.pos = V.viewProj * vec4f(p.rel, 1); o.way = p.way; o.rel = p.rel; o.normal = p.normal; o.uv = v.uv; let b = u32(v.light.y * 255 + .5); o.layer = b & 7u; o.vis = vec4f(v.light.x, f32(b >> 3u) / 31, sward_place(p.sd, p.height, T.height * p.scale));
  let low = select(0.0, 1.0, T.height < 1.3); o.color = vec4f(srgb_to_linear(v.color.rgb) * 2 * vary(p.id, T) * shot_tone(mix(.5, 1, low)), v.color.a * 2); let s = soft_fetch(p.sd, p.height); o.e = s.e; o.g = s.g; o.more = vec3f(s.tint, low); o.plant = vec2u(u32(T.season), p.id); return o;
}
/** Cover of a cut-out: its edge is as sharp as a pixel. In the small pictures leaflets and gaps are one number: there it is the share of the pixel, so a frond far away stays airy. */
fn card_cover(a: f32, du: vec2f, dv: vec2f) -> f32 {
  let r = max(dot(du, du), dot(dv, dv)) * 4194304.0; let level = max(.5 * log2(max(r, 1e-8)), 0); let k = a * (1 + .04 * level); return sat((k - .5) / clamp(max(fwidth(a) * 1.2, .08 + .3 * level), .08, 1) + .5);
}
@fragment fn card_fragment(i: CardOut) -> @location(0) vec4f { return card_color(i); }
@fragment fn card_moved(i: CardOut) -> Moved { return Moved(card_color(i), vec4f(i.way, i.pos.z)); }
fn card_color(i: CardOut) -> vec4f {
  let du = dpdx(i.uv); let dv = dpdy(i.uv); let dx = dpdx(i.rel); let dy = dpdy(i.rel); let c = textureSampleGrad(nearBase, linearClamp, i.uv, i.layer, du, dv); let m = textureSampleGrad(nearNormal, linearClamp, i.uv, i.layer, du, dv); let cover = card_cover(c.a, du, dv);
  if (cover < select(.5, clamp(noise4(i.pos.xy, F.frame + 3).x, .04, .96), V.kind == 0)) { discard; }
  let n0 = normalize(i.normal); let n = normalize(n0 + near_bent(n0, m.rg * 2 - 1, dx, dy, du, dv)); let q = card_light(summer(c.rgb * i.color.rgb, i.plant.x, 1, i.plant.y), n, i, m.a * i.vis.y, clamp(m.b * i.color.a, .12, 1), sun_visible(i.rel, n0 * sign(dot(n0, F.sunDir)), i.pos.xy)); return pack_shares(q.rgb, 1, q.w, 0);
}
@fragment fn card_depth(i: CardOut) { let du = dpdx(i.uv); let dv = dpdy(i.uv); if (textureSampleGrad(nearBase, linearClamp, i.uv, i.layer, du, dv).a < .4) { discard; } }
/** leaf_light() of scatter_shade.wgsl for every pixel: the same formulas, so that both models of a plant stand in the same light. The light of the forest and the shadow of the sun come from outside.
    What neighbouring leaves pass on to each other counts only by CARD_LOW: the pictures have the leaflets close together, the old ones were thin triangles that needed more light to be seen. */
const CARD_LOW = .4;
fn card_light(albedo: vec3f, n: vec3f, i: CardOut, trans: f32, rough: f32, shine: f32) -> vec4f {
  let deep = sward_light(i.vis.zw); let rel = i.rel; let vis = i.vis.x; let low = i.more.z * CARD_LOW; let v = normalize(-rel); let d = dot(n, v); let r = 2 * d * n - v; let zz = vec2f(n.z * n.z, r.z * r.z) - .3333; let tint = vec3f(i.more.x, 0, i.more.y);
  let k = dot(i.g.xyz, n); let m = 1 + i.g.w * zz.x; let one = max(m + k, .15) * (1 + tint * n.z); let two = max(m - k, .15) * (1 - tint * n.z); let front = mix(two, one, sat(.5 + 2.5 * d)); let back = one + two - front;
  let NoV = max(abs(d), .05); let eb = env_brdf(rough, NoV); let body = albedo * (1 - trans); let through = albedo * LEAF_TINT * trans;
  let own = vis * beside_sky(rel) * deep.x; let e0 = i.e * own; let lamps = beside_lamps(rel, n, 1) * vis; var c = e0 * (body * front + through * back) + lamps * (body + through); var sun_part = 0.0; var g = e0 * (1 + tint * r.z) * (max(1 + dot(i.g.xyz, r) + i.g.w * zz.y, .15) * (.034 * eb.x + eb.y) * .85);
  if (F.sun > 0) {
    let sun = shine * F.sun * vis;
    if (sun > 0) {
      let l = F.sunDir; let q = select(-1.0, 1.0, d >= 0); let NoL = dot(n, l) * q; let e = F.sunColor * sun;
      let w = SUN_WRAP * low; let a = max(vec2f(NoL, -NoL), vec2f(0)) * (1 - w) + w * .5; let f = e * (sun_gain(low) / PI); c += f * (body * (a.x * deep.y) + through * (a.y * deep.z)); sun_part = lum(f * body) * a.x * deep.y;
      if (NoL > 0) { let h = normalize(l + v); let t = e * (deep.y * NoL * mix(1.0, SUN_GLOSS, low) * fresnel1(.034, sat(dot(v, h))) * ggx(sat(dot(n, h) * q), NoL, NoV, max(rough, .3))); g += t; sun_part += lum(t); }
    }
  }
  if (flashing()) { let o = vis * flash_open(i.e.g * 2); g += flash_glint(select(-n, n, d >= 0), v, max(rough, .35)) * (.35 * o); c += FLASH * (F.flash.w * o * max(-dot(n, F.flash.xyz) * sign(d), 0) * .5) * through; }
  let all = c + g; return vec4f(all, sun_part / max(lum(all), 1e-6));
}
