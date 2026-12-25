// A race: what the other cars do to the light around them, read from the two maps of src/render/crowd.ts. F.crowd: corner of the maps in the world, 1 / metres along one side, 1 = there are other cars.
/** Front lamps: light on a surface that faces them, on level ground; the same for the tail lamps. */
@group(0) @binding(16) var crowdLamps: texture_2d<f32>;
/** Light of the flames / CROWD_FIRE; share of the sky that is left. */
@group(0) @binding(17) var crowdShade: texture_2d<f32>;
const CROWD_FIRE = 8.0;
/** Which of the other cars the functions with _2 speak of (src/render/two.ts). */
var<private> J: u32;

fn crowd_at(rel: vec3f) -> vec2f { return (rel.xy + V.cam.xy - F.crowd.xy) * F.crowd.z; }
/** 1 inside of the maps, 0 at their border. */
fn crowd_in(q: vec2f) -> f32 { let e = min(q, 1 - q); return sat(min(e.x, e.y) * 16); }
/** Metres above the road. The plane of the road is that at the own car, so farther away it may be a little more. */
fn crowd_high(rel: vec3f) -> f32 { return dot(F.mirrorPlane.xyz, rel + V.cam) + F.mirrorPlane.w - length(rel.xy) * .04; }
fn crowd_lamps_at(rel: vec3f) -> vec4f { let q = crowd_at(rel); let k = crowd_in(q) * (1 - smoothstep(2.5, 7.0, crowd_high(rel))); if (k <= 0) { return vec4f(0); } return textureSampleLevel(crowdLamps, linearClamp, q, 0) * k; }
fn crowd_shade_at(rel: vec3f) -> vec4f { let q = crowd_at(rel); let k = crowd_in(q) * (1 - smoothstep(.6, .9, crowd_high(rel))); if (k <= 0) { return vec4f(0, 0, 0, 1); } return mix(vec4f(0, 0, 0, 1), textureSampleLevel(crowdShade, linearClamp, q, 0) * vec4f(vec3f(CROWD_FIRE), 1), k); }

fn beside_sky(rel: vec3f) -> f32 { var a = beside_sky_1(rel); if (F.crowd.w > 0) { a *= crowd_shade_at(rel).a; } return a; }
/** The red shine of their tail lamps on wet ground: it tells who brakes. m, coat, rough: the film of water; w, sheet, still: standing water. Only asked where the map has light of tail lamps, and no farther behind a car than nine metres. */
fn crowd_shine(rel: vec3f, v: vec3f, m: vec3f, coat: f32, rough: f32, w: vec3f, sheet: f32, still: f32) -> f32 {
  let NcV = max(dot(m, v), .02); let NwV = max(dot(w, v), .02); var sum = 0.0;
  for (var c = 0u; c < F.count; c++) {
    let L = F.others[c].lamps; if (F.others[c].show <= 0 || L.z + L.w <= 0) { continue; } let Y = F.others[c].y; let q = rel + V.cam - F.others[c].pos; let y = dot(q, Y); if (y > -1.92 || y < -9) { continue; } let X = F.others[c].x; if (abs(dot(q, X)) > 7) { continue; } J = c;
    for (var k = 0; k < 2; k++) {
      let on = beside_burns_2(k, false).x; if (on <= 0) { continue; } let d = q - X * (-.66 + 1.32 * f32(k)) + Y * 1.90 - F.others[c].z * .69; let d2 = dot(d, d) + .01; let far = sqrt(d2); let e = beside_tail_2() * max(-dot(d, Y) / far, 0) * on / d2; if (e < .0008) { continue; }
      let l = -d / far; let h = normalize(l + v); let NcL = max(dot(m, l), 0); let NwL = max(dot(w, l), 0); let soft = .018 / far; sum += e * smoothstep(-9.0, -7.0, y) * fresnel1(.02, sat(dot(v, h))) * (NcL * coat * (1 - sheet) * ggx(sat(dot(m, h)), NcL, NcV, sqrt(rough * rough + soft)) + NwL * sheet * ggx(sat(dot(w, h)), NwL, NwV, sqrt(still * still + soft)));
    }
  } return sum;
}
/** Of the other cars what the matt ground throws back, and the shine of their tail lamps. Their front lamps themselves are in the mirrored picture. */
fn beside_lamps_ground(rel: vec3f, v: vec3f, n: vec3f, albedo: vec3f, m: vec3f, coat: f32, rough: f32, w: vec3f, sheet: f32, still: f32) -> vec3f {
  var a = beside_lamps_ground_1(rel, v, n, albedo, m, coat, rough, w, sheet, still); if (F.crowd.w > 0) { let q = crowd_lamps_at(rel); a += ((BESIDE_WARM * q.y + BESIDE_RED * (.45 * q.w)) * lum(albedo) + crowd_shade_at(rel).rgb * albedo) * ((1 - sheet) * .31830989); if (q.w > .0008 && coat + sheet > .01) { a += BESIDE_RED * (crowd_shine(rel, v, m, coat, rough, w, sheet, still) * smoothstep(.0008, .0016, q.w)); } } return a;
}
/** From where the light comes is not in the map: a mean of all directions. */
fn beside_lamps(rel: vec3f, n: vec3f, soft: f32) -> vec3f {
  var a = beside_lamps_1(rel, n, soft); if (F.crowd.w > 0) { let q = crowd_lamps_at(rel); a += ((BESIDE_WARM * q.x + BESIDE_RED * q.z) * mix(.30, .42, soft) + crowd_shade_at(rel).rgb * .5) * .31830989; } return a;
}
/** What the lamps of the other cars send to a car, for the normal n. In a race all look the same way: head lamps shine at its back, tail lamps at its front. Of the own car, while another one is drawn, it is known better.
 *  Six lamps at five metres are far brighter than the day in the wood: held back there, so that the car in front stays a picture and no white patch. */
fn beside_other(rel: vec3f, n: vec3f) -> vec3f {
  if (F.crowd.w <= 0) { return vec3f(0); } let q = crowd_lamps_at(rel); let along = dot(n, F.carY); var c = (BESIDE_WARM * (q.x * max(-along, 0)) + BESIDE_RED * (q.z * max(along, 0))) * .31830989; if (F.his > 0) { J = u32(F.his) - 1; c += beside_lamps_2(rel, n, 0); } return c / (1 + 2.5 * lum(c));
}
