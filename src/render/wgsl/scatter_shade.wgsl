// Shading of plants (light per vertex), bark and stone (per pixel) and impostors.
struct Imp { rect: vec4f, lo: vec3f, page: f32, size: vec3f, azimuth0: f32, center: vec3f, radius: f32 }
@group(2) @binding(0) var barkBase: texture_2d_array<f32>;
@group(2) @binding(1) var barkNormal: texture_2d_array<f32>;
@group(2) @binding(2) var impBase: texture_2d_array<f32>;
@group(2) @binding(3) var impNormal: texture_2d_array<f32>;
@group(2) @binding(4) var impLight: texture_2d_array<f32>;
@group(2) @binding(5) var<storage, read> imps: array<Imp>;
@group(2) @binding(8) var<uniform> barkFull: vec4f;                         // x = 1: these are the second pictures of the bark, with hollows (alpha of the colour) and roughness (blue of the normal); 0 = the first ones

/** Second layer of the bark and stone pictures: birch trunks turn black at the foot, stones and logs carry moss. */
const SECOND = array<u32, 8>(6, 2, 2, 4, 4, 6, 6, 6);
const RATIO = array<vec2f, 8>(vec2f(1.1, 1.24), vec2f(1), vec2f(1), vec2f(1), vec2f(1), vec2f(3.64), vec2f(1), vec2f(1.2));

/** The sun on plants, measured in the sunny frames of the film (495 and 528): neighbouring leaves pass it on to each other, more in a carpet of small plants (SUN_LOW) than in a tree (SUN_HIGH). In the carpet it hardly matters where one leaf looks (SUN_WRAP), and its gloss is SUN_GLOSS times stronger. */
const SUN_LOW = 2.6; const SUN_HIGH = 1.3; const SUN_WRAP = 0.3; const SUN_GLOSS = 1.6;
fn sun_gain(low: f32) -> f32 { return mix(mix(SUN_HIGH, SUN_LOW, low), mix(1, A.tone.z, low), evening()); }

/** Light of a leaf; w = the share of it that comes straight from the sun (not what comes through the leaf: that stays when something stands in front of its bright side).
    A leaf has two sides: the viewer sees the light on the side that looks at him, and what comes through from the other one. The change from one side to the other is soft, because one vertex stands for several leaves.
    deep: what the grass above leaves of the light (sward_light() in sward.wgsl), 1 1 1 = nothing stands there.
    Colour, sky visibility and translucency of the plants are fitted to renders of the film with exactly these formulas (pipeline/veg/build.py, shader()): changes here must go there too. */
fn leaf_light(albedo: vec3f, n: vec3f, rel: vec3f, sd: vec2f, height: f32, vis: f32, trans: f32, rough: f32, low: f32, deep: vec3f) -> vec4f {
  let v = normalize(-rel); let d = dot(n, v); let r = 2 * d * n - v; let s = soft_fetch(sd, height); let zz = vec2f(n.z * n.z, r.z * r.z) - .3333; let tint = vec3f(s.tint.x, 0, s.tint.y);
  let k = dot(s.g.xyz, n); let m = 1 + s.g.w * zz.x; let one = max(m + k, .15) * (1 + tint * n.z); let two = max(m - k, .15) * (1 - tint * n.z); let front = mix(two, one, sat(.5 + 2.5 * d)); let back = one + two - front;
  let NoV = max(abs(d), .05); let eb = env_brdf(rough, NoV); let body = albedo * (1 - trans); let through = albedo * LEAF_TINT * trans;
  let own = vis * beside_sky(rel) * deep.x; let e0 = s.e * own; let lamps = beside_lamps(rel, n, 1) * vis; var c = e0 * (body * front + through * back) + lamps * (body + through); var sun_part = 0.0; var g = e0 * (1 + tint * r.z) * (max(1 + dot(s.g.xyz, r) + s.g.w * zz.y, .15) * (.034 * eb.x + eb.y) * .85);
  if (F.sun > 0) {
    let sun = sun_visible_vertex(rel) * F.sun * vis;
    if (sun > 0) {
      let l = F.sunDir; let q = select(-1.0, 1.0, d >= 0); let NoL = dot(n, l) * q; let e = F.sunColor * sun;
      let w = SUN_WRAP * low; let a = max(vec2f(NoL, -NoL), vec2f(0)) * (1 - w) + w * .5; let f = e * (sun_gain(low) / PI); c += f * (body * (a.x * deep.y) + through * (a.y * deep.z)); sun_part = lum(f * body) * a.x * deep.y;
      if (NoL > 0) { let h = normalize(l + v); let t = e * (deep.y * NoL * mix(1.0, SUN_GLOSS, low) * fresnel1(.034, sat(dot(v, h))) * ggx(sat(dot(n, h) * q), NoL, NoV, max(rough, .3))); g += t; sun_part += lum(t); }
    }
  }
  if (flashing()) { let w = FLASH * (F.flash.w * vis * flash_open(s.e.g * 2)); g += flash_glint(select(-n, n, d >= 0), v, max(rough, .35)) * (.35 * vis * flash_open(s.e.g * 2)); c += w * through * (max(-dot(n, F.flash.xyz) * sign(d), 0) * .5); }       // a flash of the thunderstorm shines through leaves and glints on them
  let all = c + g; return vec4f(all, sun_part / max(lum(all), 1e-6));
}

struct LeafOut { @builtin(position) pos: vec4f, @location(0) color: vec4f, @location(1) way: vec3f }
@vertex fn leaf_vertex(v: VegIn) -> LeafOut {
  let p = place_leaf(v, v.uv); var o: LeafOut; o.pos = V.viewProj * vec4f(p.rel, 1); o.way = p.way;
  let T = variants[p.variant]; let low = select(0.0, 1.0, T.height < 1.3); let kind = u32(T.season); let q = summer_light(v.light, kind); let base = summer(srgb_to_linear(v.color.rgb) * vary(p.id, T), kind, v.light.y, p.id) * shot_tone(mix(.5, 1, low)); o.color = leaf_light(base, p.normal, p.rel, p.sd, p.height, q.x, q.y, v.color.a, low, sward_light(sward_place(p.sd, p.height, T.height * p.scale)));
  return o;
}
@fragment fn leaf_fragment(i: LeafOut) -> @location(0) vec4f { return pack_shares(i.color.rgb, 1, i.color.w, 0); }
@fragment fn leaf_moved(i: LeafOut) -> Moved { return Moved(pack_shares(i.color.rgb, 1, i.color.w, 0), vec4f(i.way, i.pos.z)); }

struct SolidOut { @builtin(position) pos: vec4f, @location(0) rel: vec3f, @location(1) normal: vec3f, @location(2) color: vec4f, @location(3) uv: vec2f, @location(4) @interpolate(flat) layer: u32, @location(5) e: vec3f, @location(6) g: vec4f, @location(7) vis: vec4f /* sky, second layer; place in the grass */, @location(8) way: vec3f }
@vertex fn solid_vertex(v: VegIn) -> SolidOut {
  let p = place(v); var o: SolidOut; o.pos = V.viewProj * vec4f(p.rel, 1); o.way = p.way; o.rel = p.rel; o.normal = p.normal; o.color = vec4f(srgb_to_linear(v.color.rgb) * vary(p.id, variants[p.variant]), v.color.a); o.uv = v.uv; let b = u32(v.light.y * 255 + .5); o.layer = select(b & 7u, 255u, b == 255u); o.vis = vec4f(v.light.x, f32(b >> 3u) / 31, sward_place(p.sd, p.height, variants[p.variant].height * p.scale));
  let s = soft_fetch(p.sd, p.height); o.e = s.e * (1 + vec3f(s.tint.x, 0, s.tint.y) * p.normal.z); o.g = s.g; return o;
}
@fragment fn solid_fragment(i: SolidOut) -> @location(0) vec4f { return solid_color(i); }
@fragment fn solid_moved(i: SolidOut) -> Moved { return Moved(solid_color(i), vec4f(i.way, i.pos.z)); }
fn solid_color(i: SolidOut) -> vec4f {
  var n = normalize(i.normal); var c = i.color.rgb; var rough = i.color.a; var ao = 1.0;
  let dx = dpdx(i.rel); let dy = dpdy(i.rel); let du = dpdx(i.uv); let dv = dpdy(i.uv);
  let full = barkFull.x > 0 && i.layer < 200u; var f0 = .03; var env0 = .028; var own = 1.0;
  if (i.layer < 200u) {
    var t = textureSampleGrad(barkBase, linearRepeat, i.uv, i.layer, du, dv); var m = textureSampleGrad(barkNormal, linearRepeat, i.uv, i.layer, du, dv); let w = i.vis.y;
    if (w > .004) { let r = RATIO[i.layer]; let l = SECOND[i.layer]; t = mix(t, textureSampleGrad(barkBase, linearRepeat, i.uv * r, l, du * r, dv * r), w); m = mix(m, textureSampleGrad(barkNormal, linearRepeat, i.uv * r, l, du * r, dv * r), w); }
    c *= t.rgb * 2; ao = mix(.8, 1.12, m.a);
    if (full) { ao = t.a; rough = clamp(m.b + (rough - .6) * .25, .3, 1); f0 = .04; env0 = .04; own = ao; }                   // measured roughness; the corners of the trunk only say where it is wetter
    let a = cross(dy, n); let b = cross(n, dx); let T = a * du.x + b * dv.x; let B = a * du.y + b * dv.y; let q = sign(dot(dx, a)) * inverseSqrt(max(max(dot(T, T), dot(B, B)), 1e-20)); let k = m.rg * 2 - 1; n = normalize(n + (T * k.x + B * k.y) * q);   // the sign: y of the screen points down, and mirrored views turn it round again
  }
  let bark = ao; let deep = sward_light(i.vis.zw); ao *= deep.x;
  let v = normalize(-i.rel); let NoV = max(dot(n, v), .05); let eb = env_brdf(rough, NoV);
  var o = c * soft_eval(i.e, i.g, n) * (i.vis.x * ao); let g = soft_eval(i.e, i.g, normalize(mix(reflect(-v, n), n, rough * rough))) * ((env0 * eb.x + eb.y) * .8 * i.vis.x * ao * own);
  if (F.sun > 0) { let l = F.sunDir; let NoL = dot(n, l); if (NoL > 0) { let h = normalize(l + v); let hollow = select(bark, sat((NoL + 2 * bark * bark - 1) * 1.6 + .25), full) * deep.y; let e = F.sunColor * (F.sun * sun_visible(i.rel, n, i.pos.xy) * NoL * hollow); direct = e * (c / PI + fresnel1(f0, sat(dot(v, h))) * ggx(sat(dot(n, h)), NoL, NoV, max(rough, .25))); o += direct; } }
  return with_shares(o + g, 1);
}

struct ImpOut { @builtin(position) pos: vec4f, @location(0) uv: vec2f, @location(1) @interpolate(flat) rect: vec4f, @location(2) @interpolate(flat) views: vec4f, @location(3) @interpolate(flat) misc: vec4f, @location(4) e: vec3f, @location(5) g: vec4f, @location(6) rel: vec3f, @location(7) @interpolate(flat) tone: vec3f, @location(8) @interpolate(flat) blow: vec4f /* the new wind: way of the top to the right now, one picture ago, swing of the branches, all in widths of the picture; the number of the tree */ }              // views: which two of the eight pictures and how far between them, page, which green it gets in summer (and in its fraction which plant it is); misc: half the width, the direction to the right, the height
@vertex fn imp_vertex(@builtin(vertex_index) vi: u32, @builtin(instance_index) at: u32) -> ImpOut {
  let id = list[at]; let I = inst[id]; let T = variants[I.w >> 24u]; let m = imps[u32(T.misc.z)]; let scale = f32((I.w >> 8u) & 255u) * .01; let yaw = f32(I.w & 255u) * (2 * PI / 256); let foot = vec3f(I.x, I.y, I.z) - V.cam;
  let q = vec2f(f32((0x1Au >> vi) & 1u), f32((0x34u >> vi) & 1u));         // 0 0, 1 0, 0 1, 1 0, 1 1, 0 1 -> two triangles
  let c = vec2f(q.x * 2 - 1, q.y); let to = normalize(vec2f(-foot.x, -foot.y)); let right = vec2f(-to.y, to.x);   // towards the camera, and to the right as seen from there
  let half = max(m.size.x, m.size.y) * .5 * scale; let h = m.lo.z + m.size.z * c.y; var o: ImpOut; var wide = 1.0;
  if (F.air.w > 0 && T.give > 0) { let g = gust_at(vec2f(I.x, I.y)); let own = hash1(id * 7u + 5u); let H = T.height * scale; o.blow = vec4f(dot(tree_top(H, T.give, own, g.y, F.beat.x), right), dot(tree_top(H, T.give, own, g.w, F.beat.y), right), limb(T.give, g.y) * half * .5, own) / vec4f(vec3f(2 * half), 1); wide = 1 + 2 * (abs(o.blow.x) + 2.1 * o.blow.z); }
  let p = vec3f(foot.xy + right * half * c.x * wide + to * 0, foot.z + h * scale);
  o.pos = V.viewProj * vec4f(p + vec3f(to * half * .25, 0), 1); o.uv = vec2f(c.x * wide * .5 + .5, 1 - c.y); o.rel = p; o.tone = vary(id, T) * shot_tone(select(.5, 1, T.height < 1.3)); o.rect = m.rect;
  // direction from the tree to the camera in the space of the tree, as an index of the eight pictures
  let az = atan2(to.y, to.x) - yaw; let k = fract((az - m.azimuth0) / (2 * PI) + 2) * 8; o.views = vec4f(floor(k), fract(k), m.page, T.season + f32(id & 63u) / 64); o.misc = vec4f(half, right, m.size.z * scale);
  let sd = instSD[id]; let s = soft_fetch(light_place(vec2f(f32(i32(sd << 16u) >> 16u) / 20, f32(i32(sd) >> 16u) / 200), vec3f(I.x, I.y, I.z)), max(h * scale, .3)); o.e = s.e * select(1.0, 1.25, T.height < 5.5) * (1 + vec3f(s.tint.x, 0, s.tint.y) * .3); o.g = s.g; return o;
}
struct ImpHit { uv: vec2f, page: u32 }
/** How far the branches of a tree have swung in its picture, in widths of it: to the right and up. */
fn imp_swing(i: ImpOut, side: f32, u: f32, t: f32) -> vec2f {
  let y = young(i.misc.w); let ph = i.blow.w * 53 + u * mix(15.0, .9, y); let s2 = side * (1 - .65 * y); let free = 1 - .55 * y; let w = 6.2832 * clamp(.64 / sqrt(max(i.misc.x, .3)), .30, .95) * (.78 + .44 * i.blow.w); return i.blow.z * smoothstep(.08, .8, abs(side)) * lift(clamp(u, 0.0, 1.0), y) * vec2f(dot(F.air.xy, i.misc.yz) + free * (.7 * sin(t * w + ph + s2 * 2) + .4 * sin(t * w * 1.43 + ph * 1.7)), free * .45 * sin(t * w * 1.15 + ph * 1.3 + s2 * 3));
}
/** Where the picture is to be read: the tree bends like the near ones (bend.wgsl), its branches stream away from the wind and swing. Outside of it there is nothing. */
fn imp_bent(i: ImpOut) -> vec2f {
  if (F.air.w <= 0) { return i.uv; } let u = 1 - i.uv.y; let x = i.uv.x - i.blow.x * bow(u); let o = imp_swing(i, (x - .5) * 2, u, F.beat.x); return vec2f(x - o.x, i.uv.y + o.y * 2 * i.misc.x / max(i.misc.w, .1));
}
fn imp_pick(i: ImpOut, at: vec2f) -> ImpHit {                                          // one of the two nearest pictures, mixed by noise over the pixels
  let n = noise4(i.pos.xy, F.frame).y; var k = u32(i.views.x) + select(0u, 1u, n < i.views.y); k = k & 7u; let cell = vec2f(f32(k & 3u), f32(k >> 2u)); var r: ImpHit; r.uv = (i.rect.xy + (cell + clamp(at, vec2f(.004), vec2f(.996))) * i.rect.zw * vec2f(.25, .5)); r.page = u32(i.views.z); return r;
}
@fragment fn imp_fragment(i: ImpOut) -> @location(0) vec4f { return imp_color(i); }
@fragment fn imp_moved(i: ImpOut) -> Moved {
  let u = 1 - i.uv.y; let side = (i.uv.x - i.blow.x * bow(u) - .5) * 2; let o = (imp_swing(i, side, u, F.beat.x) - imp_swing(i, side, u, F.beat.y) + vec2f((i.blow.x - i.blow.y) * bow(u), 0)) * 2 * i.misc.x; return Moved(imp_color(i), vec4f(i.misc.yz * o.x, o.y, i.pos.z));
}
fn imp_color(i: ImpOut) -> vec4f {
  let size = vec2f(textureDimensions(impBase)); let ddx = dpdx(i.uv) * i.rect.zw * vec2f(.25, .5) / size; let ddy = dpdy(i.uv) * i.rect.zw * vec2f(.25, .5) / size; let at = imp_bent(i); let h = imp_pick(i, at); let uv = h.uv / size;
  let b = textureSampleGrad(impBase, linearClamp, uv, h.page, ddx, ddy); if (abs(at.x - .5) > .5 || sat((b.a - 0.06) * 1.25) < select(.5, clamp(noise4(i.pos.xy, F.frame + 3).x, .04, .96), V.kind == 0)) { discard; }
  let m = textureSampleGrad(impNormal, linearClamp, uv, h.page, ddx, ddy); let m2 = textureSampleGrad(impLight, linearClamp, uv, h.page, ddx, ddy); let q = vec3f(summer_light(m2.rg, u32(i.views.w)), m2.b); let nv = normalize(m.rgb * 2 - 1); let right = vec3f(i.misc.yz, 0); let to = vec3f(right.y, -right.x, 0); let n = normalize(right * nv.x + vec3f(0, 0, 1) * nv.y + to * nv.z);
  let c = summer(b.rgb * i.tone, u32(i.views.w), m2.g, u32(fract(i.views.w) * 64 + .5));
  var o = (c * (1 - q.g) * soft_eval(i.e, i.g, n) + c * LEAF_TINT * q.g * soft_eval(i.e, i.g, -n)) * q.r; let v = normalize(-i.rel); let NoV = max(dot(n, v), .08); let eb = env_brdf(q.b, NoV); let g = soft_eval(i.e, i.g, reflect(-v, n)) * ((.034 * eb.x + eb.y) * .8 * q.r);
  if (F.sun > 0) { let NoL = dot(n, F.sunDir); let e = F.sunColor * (F.sun * sun_visible(i.rel, n, i.pos.xy) * q.r * sun_gain(0) / PI); if (NoL > 0) { direct = e * NoL * c * (1 - q.g); o += direct; } else { o += e * -NoL * c * LEAF_TINT * q.g; } }
  return with_shares(o + g, 1);
}
@fragment fn imp_depth(i: ImpOut) { let at = imp_bent(i); let h = imp_pick(i, at); let size = vec2f(textureDimensions(impBase)); if (abs(at.x - .5) > .5 || textureSampleLevel(impBase, linearClamp, h.uv / size, h.page, 2).a < .5) { discard; } }
