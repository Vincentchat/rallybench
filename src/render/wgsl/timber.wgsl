// The logs of the stacks, second models (timber.ts). Comes after props.wgsl, near_skin.wgsl and stones.wgsl (StoneIn).
struct Log { a: vec4f, b: vec4f, bend: vec4f, place: vec4f, sky: array<vec4u, 4> }        // ends (world) and how thick it is there; way of its middle beside the line, w = height of the ground; s, d of both ends; share of the sky, a byte each: 3 rings of 16, both cuts with 8
@group(2) @binding(9) var<storage, read> logs: array<Log>;
const LOG_LO = vec3f(-.04, -1.6, -1.6); const LOG_SIZE = vec3f(1.08, 3.2, 3.2);          // box of the models: BOX in pipeline/veg/near/timber.py
const LOG_CUT = 3u;                                                         // layer of the sawn ends; its last quarter holds four of them

fn log_sky(id: u32, i: u32) -> f32 { let w = i >> 2u; return f32((logs[id].sky[w >> 2u][w & 3u] >> ((i & 3u) * 8u)) & 255u) / 255; }
/** Share of the sky in the direction t (0 .. 1 round it) of a ring of n that begins at o. */
fn log_ring(id: u32, o: u32, n: u32, t: f32) -> f32 { let x = fract(t) * f32(n); let i = u32(x) % n; return mix(log_sky(id, o + i), log_sky(id, o + (i + 1u) % n), fract(x)); }

/** How far the axis of a log is off its line at x: no trunk grows straight. The same in timber.read.ts, which keeps the logs out of each other. w = its own numbers, 0 .. 1. */
fn log_crook(x: f32, w: vec3f) -> vec2f { let a = w.x * 2 * PI; return vec2f(cos(a), sin(a)) * (.012 + .030 * w.y) * sin(x * (4.2 + 3.6 * w.z)) * 4 * x * (1 - x) + vec2f(-sin(a), cos(a)) * .010 * sin(x * 11 + w.z * 6) * 4 * x * (1 - x); }

struct LogOut { @builtin(position) pos: vec4f, @location(0) rel: vec3f, @location(1) normal: vec3f, @location(2) uv: vec2f, @location(3) vis: f32, @location(4) @interpolate(flat) layer: u32, @location(5) at: vec3f, @location(6) face: vec3f, @location(7) place: vec3f, @location(8) @interpolate(flat) tone: vec4f }
@vertex fn log_vs(v: StoneIn, @builtin(instance_index) id: u32) -> LogOut {
  let L = logs[id]; let p = LOG_LO + LOG_SIZE * v.pos.xyz; let k = oct_decode(v.nrm); let line = L.b.xyz - L.a.xyz; let len = length(line); let d = line / len; let e1 = normalize(vec3f(-d.y, d.x, 0)); let e2 = cross(d, e1); let x = p.x; let r = mix(L.a.w, L.b.w, x); var o: LogOut;
  // every log is turned, bent and flattened another way, and has another cut and tone
  let h = fract(vec3f(f32(id) * .61803, f32(id) * .75488 + .3, f32(id) * .56984 + .7)); let c = cos(h.x * 2 * PI); let s = sin(h.x * 2 * PI); let w = fract(h.yzx * 7.13 + .21); let flat_ = vec2f(1 + .015 + .045 * w.y, 1 - .015 - .045 * w.y); let y0 = p.yz * flat_; let k0 = k.yz / flat_; let q = vec2f(y0.x * c - y0.y * s, y0.x * s + y0.y * c); let m = vec2f(k0.x * c - k0.y * s, k0.x * s + k0.y * c);
  let bow = log_crook(x, w); let way = (log_crook(x + .01, w) - log_crook(x - .01, w)) * 50; var rel = (L.a.xyz - V.cam) + line * x + L.bend.xyz * (4 * x * (1 - x)) + e1 * (q.x * r + bow.x) + e2 * (q.y * r + bow.y);
  let side = (e1 * m.x + e2 * m.y) / r; let slope = e1 * way.x + e2 * way.y + L.bend.xyz * (4 - 8 * x); let n = normalize(d * ((k.x - dot(slope, side)) / len) + side); let kind = u32(v.light.y * 255 + .5); let layer = kind & 7u; let twig = kind > 7u; let turn = atan2(q.y, q.x) / (2 * PI) + 1; let far = min(length(q), 1);
  let y = x * 2; let half = u32(y > 1) * 16u; let around = mix(log_ring(id, half, 16u, turn), log_ring(id, half + 16u, 16u, turn), select(y, y - 1, y > 1));
  if (layer == LOG_CUT) { let k4 = fract(h.y + x * .37); let which = select(select(select(2u, 1u, k4 < .94), 3u, k4 < .76), 0u, k4 < .46); let e = u32(x > .5) * 8u; o.uv = vec2f(.5) + .25 * (vec2f(f32(which & 1u), f32(which >> 1u)) + clamp(v.uv, vec2f(.02), vec2f(.98))); let rim = log_ring(id, 48u + e, 8u, turn); let all = (log_sky(id, 48u + e) + log_sky(id, 50u + e) + log_sky(id, 52u + e) + log_sky(id, 54u + e)) * .25; o.vis = select(mix(all, rim, far), around * .8, twig); }
  else { o.uv = vec2f(v.uv.x + h.y, x * len / (PI * (L.a.w + L.b.w)) + h.z); o.vis = around; }
  let old = f32(L.a.w < .08); o.tone = vec4f(mix(mix(vec3f(.78, .78, .80), vec3f(1.22, 1.14, 1.04), h.z), vec3f(.62, .64, .66), old), h.y);            // the carriers under the stack have been used for years
  let sd = mix(L.place.xy, L.place.zw, x); o.place = vec3f(light_place(sd, rel + V.cam), max(rel.z + V.cam.z - L.bend.w, 0)); o.layer = layer; o.at = vec3f(x * len + h.x * 7, q * r); o.face = k;
  if (V.kind == 1) { let below = dot(V.mirrorClip.xyz, rel + V.cam) + V.mirrorClip.w; if (below < 0) { rel -= V.mirrorClip.xyz * below; } }
  o.pos = V.viewProj * vec4f(rel, 1); o.rel = rel; o.normal = n; return o;
}
/** Colour of this log: another tone for each, and along the bark lighter and darker stretches, so that its picture does not show that it repeats. */
fn log_tone(i: LogOut) -> vec3f { if (i.layer == LOG_CUT) { return mix(vec3f(.88), i.tone.rgb, .45); } let q = i.uv * vec2f(1, .173) + vec2f(0, i.tone.w * 3); return i.tone.rgb * (.62 + .52 * textureSampleLevel(nearBase, linearRepeat, q, 5u, 5).a); }
@fragment fn log_fs(i: LogOut) -> @location(0) vec4f {
  let n = normalize(i.normal); let q = near_skin(i.uv, i.layer, 0, i.at, i.face, n, i.rel, .5); var s = surface_default(); s.geo = n; s.albedo = q.albedo * log_tone(i); s.normal = q.normal; s.rough = max(q.rough, .2); s.ao = q.ao * i.vis;
  return with_shares(shade(s, i.rel, ambient_fetch(i.place.xy, i.place.z), sun_visible(i.rel, n, i.pos.xy), vec3f(0)), 1);
}
/** Mirror and cube. */
@fragment fn log_far(i: LogOut) -> @location(0) vec4f {
  let c = textureSampleBias(nearBase, linearRepeat, i.uv, i.layer, 1).rgb * log_tone(i); let n = normalize(i.normal); var o = c * i.vis * ambient_eval(ambient_fetch(i.place.xy, i.place.z), n); if (F.sun > 0) { let NoL = dot(n, F.sunDir); if (NoL > 0) { o += F.sunColor * F.sun * sun_visible_vertex(i.rel) * NoL * c / PI; } } return vec4f(o, 1);
}
