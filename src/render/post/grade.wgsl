// Makes the colour table that the picture is developed with (`table` in picture.wgsl) out of the one of the film, whenever a number of the grade has changed (tuned.ts). The picture itself costs nothing more for it.
// Every place of the table stands for the exposure of the three layers in stops from middle grey. The hand of the grader works on that, like on a negative: light, colour, contrast and saturation, for all of it and for shadows, middle and highlights apart.
// Then comes the curve: that of the film, or another one to compare with; at last black, white and a table of another program, on the colours of the screen.
struct Grade {
  table: vec4f,            // middle grey, stretch below and above, size
  bend: vec4f,             // a, b: bend of the stretch below and above; contrast of a usual picture; curve: 0 = film
  zones: array<vec4f, 4>,  // all, shadows, middle, highlights: stops for red, green, blue; contrast
  sat: vec4f,
  edge: vec4f,             // shadows end, highlights begin (stops); black, white
  cube: vec4f,             // size of the other table (0 = none), how much of it
  light: vec4f,            // weights of the layers in the brightness
  back: array<vec4f, 3>,   // rows: from the layers of the film to linear Rec.709
}
@group(0) @binding(0) var<uniform> G: Grade;
@group(0) @binding(1) var stock: texture_3d<f32>;
@group(0) @binding(2) var other: texture_3d<f32>;
@group(0) @binding(3) var lin: sampler;
@group(0) @binding(4) var dst: texture_storage_3d<rgba16float, write>;

/** Middle grey comes out as bright as on the film with every curve (test/grade.ts): only the character differs. */
const GAIN = array<f32, 6>(1.0, .658, 1.466, 1.057, .855, 1.279);
const WIDE = 3.0;                                                        // stops over which shadows and highlights fade in

fn look_up(e: vec3f) -> vec3f {                                          // the same way as develop() in picture.wgsl
  let up = e > vec3f(0); let q = e / select(vec3f(G.bend.x), vec3f(G.bend.y), up); let u = G.table.x + select(vec3f(G.table.y), vec3f(G.table.z), up) * q * inverseSqrt(1 + q * q);
  return textureSampleLevel(stock, lin, (u * (G.table.w - 1) + .5) / G.table.w, 0).rgb;
}
fn luma(c: vec3f) -> f32 { return dot(c, G.light.xyz); }
fn richer(e: vec3f, k: f32) -> vec3f { if (k == 1) { return e; } let c = exp2(e); let l = luma(c); return log2(max(l + (c - l) * k, vec3f(1e-5))); }

fn encode(c: vec3f) -> vec3f { let q = saturate(c); return select(1.055 * pow(q, vec3f(1 / 2.4)) - .055, 12.92 * q, q <= vec3f(.0031308)); }
/** AgX of Blender, the fit of Wrensch; punchy = its stronger look. */
fn agx(q: vec3f, power: f32, sat: f32) -> vec3f {
  var c = mat3x3f(.6274, .0691, .0164, .3293, .9195, .0880, .0433, .0113, .8956) * q; c = mat3x3f(.856627153, .137318973, .111898213, .095121241, .761241991, .076799419, .048251606, .101439036, .811302368) * c;
  c = saturate((log2(max(c, vec3f(1e-10))) + 12.47393) / 16.5); let x2 = c * c; let x4 = x2 * x2; c = 15.5 * x4 * x2 - 40.14 * x4 * c + 31.96 * x4 - 6.868 * x2 * c + .4298 * x2 + .1191 * c - .00232;
  let l = dot(c, vec3f(.2126729, .7151522, .072175)); c = l + (pow(max(c, vec3f(0)), vec3f(power)) - l) * sat;
  c = mat3x3f(1.127100582, -.141329763, -.141329763, -.110606643, 1.157823702, -.110606643, -.016493939, -.016493939, 1.251936407) * c; c = pow(max(c, vec3f(0)), vec3f(2.2)); return mat3x3f(1.6605, -.1246, -.0182, -.5876, 1.1329, -.1006, -.0728, -.0083, 1.1187) * c;
}
/** Khronos PBR Neutral. */
fn neutral(q: vec3f) -> vec3f {
  let x = min(q.r, min(q.g, q.b)); var c = q - select(.04, x - 6.25 * x * x, x < .08); let peak = max(c.r, max(c.g, c.b)); if (peak < .76) { return c; }
  let p = 1 - .0576 / (peak + .24 - .76); c *= p / peak; return mix(vec3f(p), c, 1 / (.15 * (peak - p) + 1));
}
/** Uchimura's curve of Gran Turismo. */
fn uchimura(x: vec3f) -> vec3f { let w0 = 1 - smoothstep(vec3f(0), vec3f(.22), x); let w2 = step(vec3f(.532), x); return pow(max(x / .22, vec3f(0)), vec3f(1.33)) * .22 * w0 + x * (1 - w0 - w2) + (1 - .468 * exp(-(x - .532) / .468)) * w2; }
/** ACES, the fit of Hill; close to what the Unreal Engine does. */
fn aces(q: vec3f) -> vec3f { let c = mat3x3f(.59719, .076, .0284, .35458, .90834, .13383, .04823, .01566, .83777) * q; let r = (c * (c + .0245786) - .000090537) / (c * (.983729 * c + .432951) + .238081); return mat3x3f(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602) * r; }
fn curve(e: vec3f) -> vec3f {
  let k = i32(G.bend.w); if (k == 0) { return look_up(e); } let l = exp2(e / G.bend.z) * .18; let c = max(vec3f(dot(G.back[0].xyz, l), dot(G.back[1].xyz, l), dot(G.back[2].xyz, l)), vec3f(0)) * GAIN[k];
  switch (k) { case 1: { return encode(agx(c, 1, 1)); } case 2: { return encode(agx(c, 1.35, 1.4)); } case 3: { return encode(neutral(c)); } case 4: { return encode(uchimura(c)); } default: { return encode(aces(c)); } }
}

/** How much of a brightness belongs to shadows, middle and highlights. */
fn zones(l: f32) -> vec3f { let d = 1 - smoothstep(G.edge.x - WIDE, G.edge.x, l); let b = smoothstep(G.edge.y, G.edge.y + WIDE, l); return vec3f(d, max(1 - d - b, 0), b); }

@compute @workgroup_size(4, 4, 4) fn bake(@builtin(global_invocation_id) id: vec3u) {
  let n = G.table.w; if (any(vec3f(id) >= vec3f(n))) { return; }
  let u = vec3f(id) / (n - 1) - G.table.x; let up = u > vec3f(0); let s = clamp(u / select(vec3f(G.table.y), vec3f(G.table.z), up), vec3f(-.9995), vec3f(.9995)); var e = s * inverseSqrt(1 - s * s) * select(vec3f(G.bend.x), vec3f(G.bend.y), up);
  // all of it, then the three parts by the brightness it has now
  e = richer(e * G.zones[0].w + G.zones[0].xyz, G.sat.x); let l = log2(max(luma(exp2(e)), 1e-5)); let w = zones(l); let pivot = vec3f(G.edge.x - WIDE * .5, (G.edge.x + G.edge.y) * .5, G.edge.y + WIDE * .5); let first = e;
  for (var k = 0; k < 3; k++) { let z = G.zones[k + 1]; e += w[k] * (z.xyz + (z.w - 1) * (first - pivot[k])); } e = richer(e, dot(w, G.sat.yzw));
  var c = curve(e); c = G.edge.z + c * (G.edge.w - G.edge.z);
  if (G.cube.x > 1) { let q = saturate(c); c = mix(c, textureSampleLevel(other, lin, (q * (G.cube.x - 1) + .5) / G.cube.x, 0).rgb, G.cube.y); }
  textureStore(dst, id, vec4f(c, 1));
}
