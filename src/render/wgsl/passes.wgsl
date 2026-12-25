// Full-screen passes of the world layer.
struct FsOut { @builtin(position) pos: vec4f, @location(0) uv: vec2f }
@vertex fn fs_vertex(@builtin(vertex_index) i: u32) -> FsOut { let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u)); var o: FsOut; o.pos = vec4f(p.x * 2 - 1, 1 - p.y * 2, 0, 1); o.uv = p; return o; }
@fragment fn sky(i: FsOut) -> @location(0) vec4f { return with_shares(sky_seen(ray_dir(i.uv - V.jitter.xy)), 1); }

@group(1) @binding(0) var color: texture_2d<f32>;
@group(1) @binding(1) var depth: texture_depth_2d;
@group(1) @binding(2) var more: texture_2d<f32>;
/** Shade between things that stand close together, see near.wgsl. */
struct Near { contact: f32, ao: f32, car: f32, show: f32, radius: f32, most: f32, slices: f32, steps: f32, size: vec2f, thick: f32, every: f32, which: vec2f, spare: vec2f }
@group(1) @binding(3) var darkness: texture_2d<f32>;
@group(1) @binding(4) var openness_: texture_2d<f32>;
@group(1) @binding(5) var<uniform> N: Near;
/** Share of the sky that a pixel sees, d = its distance along the view: from the four nearest places of the smaller picture, those at another distance do not count. */
fn sky_left(pix: vec2f, d: f32) -> f32 {
  let q = (pix - .5 - N.which) / N.every; let f = fract(q); let at = (floor(q) + 1) / N.size; let a = textureGather(0, openness_, linearClamp, at); let z = textureGather(1, openness_, linearClamp, at);
  let w = vec4f((1 - f.x) * f.y, f.x * f.y, f.x * (1 - f.y), (1 - f.x) * (1 - f.y)) + .02; let k = w / (.004 + abs(z - d) / d); return dot(a, k) / dot(k, vec4f(1));
}
/** The picture of the world gets the shade of what stands close, then its fog; and its alpha only tells again what a pixel belongs to. */
@fragment fn fog(i: FsOut) -> @location(0) vec4f {
  let p = vec2i(i.pos.xy); let c = textureLoad(color, p, 0); if (c.a <= 0) { return c; } let z = textureLoad(depth, p, 0); let m = shares_of(c.a); if (z <= 0) { return vec4f(c.rgb, m.kind); }
  let rel = rel_from_depth(i.uv, z); let dark = N.contact * select(0.0, textureLoad(darkness, p, 0).r, N.contact > 0); var open = 1.0; if (N.ao > 0) { open = max(1 - (1 - sky_left(i.pos.xy, V.near / z)) * N.ao * select(N.car, 1.0, m.kind > .95), 0); }
  // the sun has another colour than the sky, so its share is greater in red than in blue
  let sky = mix(A.up.rgb, A.lateUp.rgb, evening()); let warm = F.sunColor * (lum(sky) / lum(F.sunColor)) / max(sky, vec3f(1e-5)); let rest = 1 - m.kept; let e = warm * m.sun; let sun = rest * e / max(e + max(rest - m.sun, 0), vec3f(1e-5));
  let left = m.kept + sun * (1 - dark) + (rest - sun) * open; if (N.show > 0) { return vec4f(select(select(vec3f(open), vec3f(1 - dark), N.show > 1.5), sun, N.show > 2.5) * .5, m.kind); }
  return vec4f(fog_apply(c.rgb * left, rel, shaft_at(more, i.uv, length(rel))), m.kind);
}
/** The picture in the road: the way through the fog starts at the plane of the road, not at the mirrored camera. */
@fragment fn mirror_fog(i: FsOut) -> @location(0) vec4f {
  let p = vec2i(i.pos.xy); let c = textureLoad(color, p, 0); let z = textureLoad(depth, p, 0); if (z <= 0) { return c; } let rel = rel_from_depth(i.uv, z);
  let n = V.mirrorClip.xyz; let dc = dot(n, V.cam) + V.mirrorClip.w; let dr = dot(n, rel); let t = sat(-dc / max(dr, 1e-4)); let f = fog_between(V.cam + rel * t, V.cam + rel); return vec4f(mix(c.rgb, f.sky + f.sun, f.amount), 1);
}
/** Half size with a soft kernel (13 reads), skips places without picture. */
@fragment fn down(i: FsOut) -> @location(0) vec4f {
  let t = 1 / vec2f(textureDimensions(color)); var s = vec4f(0); let o = array<vec3f, 13>(vec3f(0, 0, .125), vec3f(-1, -1, .125), vec3f(1, -1, .125), vec3f(-1, 1, .125), vec3f(1, 1, .125), vec3f(-2, 0, .0625), vec3f(2, 0, .0625), vec3f(0, -2, .0625), vec3f(0, 2, .0625), vec3f(-2, -2, .03125), vec3f(2, -2, .03125), vec3f(-2, 2, .03125), vec3f(2, 2, .03125));
  for (var k = 0; k < 13; k++) { s += textureSampleLevel(color, linearClamp, i.uv + o[k].xy * t, 0) * o[k].z; } return select(vec4f(0), vec4f(s.rgb / s.a, 1), s.a > .001);
}
@fragment fn raw(i: FsOut) -> @location(0) vec4f { return textureLoad(color, vec2i(i.pos.xy), 0); }
@fragment fn copy(i: FsOut) -> @location(0) vec4f { return textureSampleLevel(color, linearClamp, i.uv, 0); }
@fragment fn copy_world(i: FsOut) -> @location(0) vec4f { return vec4f(textureSampleLevel(color, linearClamp, i.uv, 0).rgb, 0); }
/** More pixels than the screen has (render scale above 100 %) become fewer: every new one is the mean of the area that it covers. Bright points are held back meanwhile like in taa.wgsl, so a spark that is finer than a pixel does not light all of it. */
@fragment fn shrink(i: FsOut) -> @location(0) vec4f {
  let r = vec2f(textureDimensions(color)) * i.uv / i.pos.xy; let a = (i.pos.xy - .5) * r; let b = a + r; let hi = vec2i(textureDimensions(color)) - 1; var s = vec3f(0); var ws = 0.0;
  for (var y = floor(a.y + .01); y < b.y - .01; y += 1) { let h = min(b.y, y + 1) - max(a.y, y); for (var x = floor(a.x + .01); x < b.x - .01; x += 1) { let w = h * (min(b.x, x + 1) - max(a.x, x)); let c = max(textureLoad(color, min(vec2i(vec2f(x, y)), hi), 0).rgb, vec3f(0)); s += c / (1 + 6 * max(c.r, max(c.g, c.b))) * w; ws += w; } }
  s /= ws; return vec4f(s / max(1 - 6 * max(s.r, max(s.g, s.b)), 1e-4), 1);
}
/** Simple picture for tests, until the film look is in place. */
@fragment fn show(i: FsOut) -> @location(0) vec4f { let c = textureSampleLevel(color, linearClamp, i.uv, 0).rgb * 2.0; let x = (c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14); let k = clamp(x, vec3f(0), vec3f(1)); return vec4f(select(1.055 * pow(k, vec3f(1 / 2.4)) - .055, k * 12.92, k <= vec3f(.0031308)), 1); }
