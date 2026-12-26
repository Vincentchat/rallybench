// Shared by every shader of the world and the car: uniforms of the frame and of the view, samplers, small helpers.
const PI = 3.14159265359;

struct Frame {
  sunDir: vec3f, sun: f32,              // direction to the sun (world), 0 = closed clouds .. 1
  sunColor: vec3f, sky: f32,            // irradiance of the sun at normal incidence, brightness of the sky (1 = film)
  carPos: vec3f, time: f32,             // car origin in the world, seconds
  carX: vec3f, rain: f32,               // axes of the car space in the world, rain 0..1
  carY: vec3f, wet: f32,
  carZ: vec3f, fog: f32,                // fog density factor, 1 = film
  mirrorPlane: vec4f,                   // plane of the road for the mirrored picture: n, d  (dot(n, world) + d = 0)
  wind: vec3f, frame: u32,              // wind at the plants, m/s; frame counter
  carSD: vec2f, speed: f32, dt: f32,
  lamps: vec4f,                         // head lamps, lamp pod, brake lamps, tail lamps: 0..1, as if none were broken
  his: f32,                             // 0 = "the car" of all these numbers is the own one; k + 1: they are for drawing the other car k, and the own one stands in his place in the list (src/render/others.ts)
  count: u32,                           // others[] is empty from here on
  me: u32,                              // layer of "the car" in the map of the sun, 9 = it has none
  burns: u32,                           // the lamps of the car that still burn, one bit each (burning() in src/damage/parts.ts)
  flame: vec2f,                         // flames at the exhaust (src/render/flames.ts): their light per steradian, how far behind the mouth it comes from
  sharp: f32, pushes: f32,              // 0..1: how much of its own shadow on itself the car has; how much the new wind does to the water on the ground in the new rain (src/rain/windy.wgsl), 0 = nothing
  others: array<OtherCar, 7>,           // a race: the other cars, each of them always in the same place
  crowd: vec4f,                         // where the maps of their light and shade lie, see crowd_read.wgsl; w = 0: nobody else is here
  air: vec4f,                           // the new wind (src/render/weather/wind.ts): where it blows to, mean speed, 1 = it is on; 0 = the wind of now, all of these four are 0
  gale: vec4f,                          // how far things move, 1 = as outside: small plants, whole trees, branches, leaves and blades
  beat: vec4f,                          // clocks: trees and branches in this picture, in the last one; leaves and blades in this picture, in the last one
  fell: vec4f,                          // way of the air near the ground since the start, m; its speed at the camera; 0 between the gusts .. 1 in one
  pour: vec4f,                          // the new rain (src/render/weather/pour.ts): mm in an hour, how strong that is 0 .. 1, how much splashes on the road, 1 = it is on, and more when F10 has switched parts of it off, see without(); 0 = the rain of now, all of these four are 0
  veil: vec4f,                          // how much light the falling rain takes away on a metre, how uneven it is from place to place, share of the sky that it hides, mist of tiny drops on the road (its thickness from above)
  drape: vec4f,                         // way of the curtains of rain since the start, m; clock of the running water, s; waves on it
  flood: vec4f,                         // more water on the road, mm; rings in it; roughness of the water between them; foam
  storm: vec4f,                         // the thunderstorm (src/render/weather/storm.ts): how much of it is here, 0 = none; how far the older picture of the clouds has turned into the newer one; which of the three they are
  flow: vec4f,                          // how far the clouds have come since each of the two was made, m
  scud: vec4f,                          // way of the low torn clouds, m; light below the clouds at the horizon; where they run to, radians from north
  flash: vec4f,                         // a flash: direction to its light, how strong that is on whatever looks at it
  glare: vec4f,                         // what it adds to the light from everywhere, as a share of that; how bright it is in the clouds
  bolt: vec4f,                          // the bolt: its direction, radians from north; height of its upper end, radians; brightness of its main line, of its branches
  light: vec4f,                         // a second, small glow of the same flash elsewhere in the clouds: radians from north; how wide the clouds glow around the flash, radians; height of the second one, radians; its brightness
  soak: vec4f,                          // water beside the road in the new rain (src/render/weather/pour.ts): how deep it runs in the ditches, 1 = as in a cloudburst; how full ponds and puddles are 0 .. 1; how much runs down the shoulders; 1 = there are puddles in the wood
}
/** Another car: its place and axes; show = how clearly it can be seen, 0..1, 0 = nobody is here. */
struct OtherCar { pos: vec3f, show: f32, x: vec3f, burns: u32, y: vec3f, flame: f32, z: vec3f, place: f32, lamps: vec4f }
/** Colours in the picture carry in their alpha what they belong to, for the anti-aliasing. This is the number of the other cars: .75 + 1/64 .. .75 + 7/64; .875 is the car of the best run. */
fn his_tag() -> f32 { return .75 + F.his / 64; }
/** F10 → Weather → Parts: is this part of the new rain or wind on the ground switched off? Order as in src/render/weather/parts.ts. */
const OFF_WAVES = 0u; const OFF_FOAM = 1u; const OFF_DULL = 2u; const OFF_RINGS = 3u; const OFF_FLICKS = 4u; const OFF_MIST = 5u; const OFF_RIPPLES = 6u; const OFF_FRONTS = 7u; const OFF_PATCHES = 8u; const OFF_DRAG = 9u; const OFF_LEAN = 10u; const OFF_BESIDE = 11u;
fn without(part: u32) -> bool { return ((u32(F.pour.w) >> (part + 1u)) & 1u) == 1u; }

struct View {
  viewProj: mat4x4f,                    // relative position (world - cam) to clip space, with jitter
  viewProjStill: mat4x4f,               // the same without jitter
  prevViewProj: mat4x4f,                // last frame without jitter, for positions relative to the camera of the last frame
  invViewProj: mat4x4f,                 // clip space (with jitter) to relative position
  cam: vec3f, near: f32,
  camStep: vec3f, kind: f32,            // camera now - camera of the last frame; 0 = main, 1 = mirror, 2 = cube, 3 = shadow
  right: vec3f, tanX: f32,
  up: vec3f, tanY: f32,
  forward: vec3f, lodScale: f32,        // LOD distances are multiplied with this
  size: vec4f,                          // width, height, 1 / width, 1 / height
  jitter: vec4f,                        // shift of this frame in uv, shift of the last frame
  planes: array<vec4f, 6>,              // frustum in relative space, inside: dot(p.xyz, rel) + p.w > 0
  mirrorClip: vec4f,                    // world plane, geometry below it is cut in the mirror (0 = off)
}

@group(0) @binding(0) var<uniform> F: Frame;
@group(0) @binding(1) var<uniform> V: View;
@group(0) @binding(2) var linearClamp: sampler;
@group(0) @binding(3) var linearRepeat: sampler;
@group(0) @binding(4) var shadowCompare: sampler_comparison;
@group(0) @binding(5) var blueNoise: texture_2d<f32>;

fn sat(x: f32) -> f32 { return clamp(x, 0.0, 1.0); }
/** What still burns at the front: share of the head lamps, share of the pod, places of the outermost ones left and right, m. */
fn front_lamps(bits: u32) -> vec4f { let x = array<f32, 6>(-.5575, -.292, -.0975, .0975, .292, .5575); return vec4f(f32(countOneBits(bits & 33u)) * .5, f32(countOneBits(bits & 30u)) * .25, x[firstTrailingBit((bits & 63u) | 32u)], x[firstLeadingBit((bits & 63u) | 1u)]); }
fn sq(x: f32) -> f32 { return x * x; }
fn lum(c: vec3f) -> f32 { return dot(c, vec3f(.2126, .7152, .0722)); }
fn srgb_to_linear(c: vec3f) -> vec3f { return select(pow((c + .055) / 1.055, vec3f(2.4)), c / 12.92, c <= vec3f(.04045)); }

fn oct_decode(e: vec2f) -> vec3f { var n = vec3f(e, 1.0 - abs(e.x) - abs(e.y)); let t = max(-n.z, 0.0); n.x += select(t, -t, n.x >= 0); n.y += select(t, -t, n.y >= 0); return normalize(n); }

/** Four blue noise values for a pixel, another set in every frame. */
fn noise4(pix: vec2f, frame: u32) -> vec4f { let n = textureLoad(blueNoise, vec2u(pix) & vec2u(127), 0); return fract(n + f32(frame & 63u) * vec4f(.61803399, .75487767, .56984029, .8191725)); }
fn hash1(p: u32) -> f32 { var x = p * 747796405u + 2891336453u; x = ((x >> ((x >> 28u) + 4u)) ^ x) * 277803737u; return f32((x >> 22u) ^ x) / 4294967295.0; }
fn hash_u(p: u32) -> u32 { var x = p * 747796405u + 2891336453u; x = ((x >> ((x >> 28u) + 4u)) ^ x) * 277803737u; return (x >> 22u) ^ x; }

/** What the light of a pixel is made of, for the shade between things that stand close together (near.wgsl): light straight from the sun, and light that this shade leaves alone (mirror images, lamps). The rest comes from the sky. The shading functions add it up here on their way. */
var<private> direct: vec3f; var<private> kept: vec3f;
/** Colour and alpha of a pixel of the world. The alpha tells what it belongs to (his_tag() above; 1 = the world, up to .5 = the own car). In the main view it carries the two shares as well, until fog() in passes.wgsl takes them out again:
    a half float is 16 bits, and nothing blends or filters this picture before that. */
fn with_shares(c: vec3f, kind: f32) -> vec4f { let all = max(lum(c), 1e-6); return pack_shares(c, kind, lum(direct) / all, lum(kept) / all); }
fn pack_shares(c: vec3f, kind: f32, sun: f32, still: f32) -> vec4f {
  if (V.kind != 0) { return vec4f(c, kind); } let s = sat(sun); let k = clamp(still, 0.0, 1 - s); let who = select(select(u32((kind - .75) * 64 + .5), 0u, kind < .7), 9u, kind > .95);
  return vec4f(c, unpack2x16float(1024u + (who * 64u + u32(s * 63 + .5)) * 32u + u32(k * 31 + .5)).x);
}
struct Shares { kind: f32, sun: f32, kept: f32 }
fn shares_of(alpha: f32) -> Shares { let q = (pack2x16float(vec2f(alpha, 0)) & 0xffffu) - 1024u; let who = q >> 11u; return Shares(select(select(.75 + f32(who) / 64, .5, who == 0u), 1.0, who > 8u), f32((q >> 5u) & 63u) / 63, f32(q & 31u) / 31); }

/** Relative position of a pixel (uv, reversed depth). */
fn rel_from_depth(uv: vec2f, z: f32) -> vec3f { let p = V.invViewProj * vec4f(uv.x * 2 - 1, 1 - uv.y * 2, z, 1); return p.xyz / p.w; }
/** Direction of the ray through a pixel. */
fn ray_dir(uv: vec2f) -> vec3f { return normalize(V.forward + V.right * (uv.x * 2 - 1) * V.tanX + V.up * (1 - uv.y * 2) * V.tanY); }
