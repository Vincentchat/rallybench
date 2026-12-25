// The two maps of src/render/crowd.ts: one patch of ground around each of the other cars, seen from above. Every place is taken as if it lay in the plane on which the car stands.
struct CrowdOut { @builtin(position) pos: vec4f, /** place in car space: right, ahead */ @location(0) p: vec2f, @location(1) @interpolate(flat) who: u32 }
fn crowd_corner(who: u32, p: vec2f) -> CrowdOut {
  let O = F.others[who]; let q = (O.pos.xy + O.x.xy * p.x + O.y.xy * p.y - F.crowd.xy) * F.crowd.z; var o: CrowdOut; o.pos = vec4f(q.x * 2 - 1, 1 - q.y * 2, 0, 1); if (O.show <= 0) { o.pos = vec4f(2, 2, 0, 1); } o.p = p; o.who = who; return o;
}
fn crowd_quad(k: u32) -> vec2f { return array<vec2f, 6>(vec2f(-1, 0), vec2f(1, 0), vec2f(-1, 1), vec2f(-1, 1), vec2f(1, 0), vec2f(1, 1))[k]; }

/** The front lamps light up a strip that gets wider, the tail lamps a small patch. Metres: where they end. */
const CROWD_FAR = 48.0; const CROWD_BACK = 14.0;
fn crowd_half(y: f32) -> f32 { return 3 + y * .5; }
@vertex fn crowd_lamps_vertex(@builtin(vertex_index) i: u32, @builtin(instance_index) who: u32) -> CrowdOut { let q = crowd_quad(i % 6); if (i < 6) { let y = mix(2.05, CROWD_FAR, q.y); return crowd_corner(who, vec2f(q.x * crowd_half(y), y)); } return crowd_corner(who, vec2f(q.x * 7, mix(-CROWD_BACK, -1.92, q.y))); }
@fragment fn crowd_lamps(i: CrowdOut) -> @location(0) vec4f {
  J = i.who; let L = F.others[J].lamps; let p = vec3f(i.p, 0); let ahead = p.y > 0; if (select(L.z + L.w, L.x + L.y, ahead) <= 0) { discard; } var sum = vec2f(0);
  for (var k = 0; k < select(2, 4, ahead); k++) {
    let on = beside_burns_2(k, ahead); if (on.x <= 0) { continue; } var at = vec3f(-.66 + 1.32 * f32(k), -1.90, .69); var pod = 0.0; if (ahead) { let q = BESIDE_FRONT[k]; at = q.xyz; at.x += on.y; pod = q.w; }
    let d = p - at; let d2 = dot(d, d) + .01; let far = sqrt(d2); var e = 0.0; if (ahead) { e = beside_beam_2(d, pod); } else { e = beside_tail_2() * max(-d.y / far, 0); } sum += e * on.x / d2 * vec2f(1, at.z / far);
  }
  let end = select(smoothstep(-CROWD_BACK, -CROWD_BACK + 4, p.y) * (1 - smoothstep(4.5, 7.0, abs(p.x))), (1 - smoothstep(CROWD_FAR - 14, CROWD_FAR, p.y)) * (1 - smoothstep(.7, 1.0, abs(p.x) / crowd_half(p.y))), ahead); return select(vec4f(0, 0, sum), vec4f(sum, 0, 0), ahead) * end;
}

@vertex fn crowd_shade_vertex(@builtin(vertex_index) i: u32, @builtin(instance_index) who: u32) -> CrowdOut { let q = crowd_quad(i); return crowd_corner(who, vec2f(q.x * 4.4, q.y * 12 - 6)); }
@fragment fn crowd_shade(i: CrowdOut) -> @location(0) vec4f {
  J = i.who; let O = F.others[J]; let p = vec3f(i.p, 0); var fire = vec3f(0); if (O.flame > 0) { let q = beside_flame_2(p); fire = flame_color(vec2f(O.flame, O.place), BESIDE_FIRE) * (q.w * (.35 + .65 * max(q.z, 0)) * O.show / CROWD_FIRE); } return vec4f(fire, 1 - .97 * beside_shade(p) * O.show);
}
