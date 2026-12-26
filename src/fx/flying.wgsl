// What a thunderstorm carries along (docs/weather.md, step 9): leaves and twigs in the air and over the road, and, when somebody wants it, a faint white spray over the tarmac. Drawn over the finished picture like the rain. src/render/flying.ts.
// Comes after common, light, draw and sheet.wgsl. Nothing here has a memory: every leaf has its place in a box that repeats itself, and the box goes with the wind.
struct Fly {
  blown: vec2f, leaves: f32, gusts: f32,     // way of the air, m; how many leaves, how much white spray over the road, 1 = as made
  shutter: f32, gust: f32, outside: f32, clock: f32,     // exposure time, s; how much the wind carries now, 0 up to 4 m/s .. 1 in a gust of a gale (lifts() in weather/wind.ts); 1 = the car is seen from outside; seconds
  path: array<vec4f, 16>,                     // the road around the camera: places on its middle, every 4 m; metres from there to its edge
}
/** Light at the camera: the six sides of ambient.wgsl. */
struct Glow { side: array<vec4f, 6> }

#ifdef DRAW
@group(2) @binding(0) var<uniform> P: Fly;
@group(2) @binding(1) var<storage, read> glow: Glow;
@group(2) @binding(2) var veils: texture_2d<f32>;
@group(2) @binding(3) var threads: texture_2d<f32>;

fn around() -> AmbientCube { return AmbientCube(glow.side[0].rgb, glow.side[1].rgb, glow.side[2].rgb, glow.side[3].rgb, glow.side[4].rgb, glow.side[5].rgb); }
fn lamps_on() -> bool { return F.lamps.x + F.lamps.y + F.lamps.z + F.lamps.w > 0 || F.count > 0; }
fn passes(rel: vec3f, v: vec3f) -> Seen { if (X.gain > 0) { return seen(rel, v); } var s: Seen; s.now = V.viewProjStill * vec4f(rel, 1); s.old = V.viewProjStill * vec4f(rel - v * P.shutter, 1); s.ok = s.now.w > .06 && s.old.w > .05; s.now = vec4f(s.now.xy / s.now.w, s.now.w, 0); s.old = vec4f(s.old.xy / max(s.old.w, .05), s.old.w, 0); return s; }

// ---------------------------------------------------------------- leaves and twigs
struct LeafOut { @builtin(position) pos: vec4f, @location(0) at: vec2f, @location(1) @interpolate(flat) turn: vec4f, @location(2) @interpolate(flat) way: vec4f, @location(3) @interpolate(flat) c: vec4f, @location(4) @interpolate(flat) more: vec4f }
@vertex fn leaf_vertex(@builtin(vertex_index) i: u32, @builtin(instance_index) k: u32) -> LeafOut {
  var o: LeafOut; o.pos = vec4f(0, 0, -1, 1); dice = hash_u(k * 2654435761u + 133u); let h = vec3f(roll(), roll(), roll()); let kind = roll(); let when = roll(); let low = roll() < .45; let twig = kind > .93; let own = roll(); let t = P.clock; let summer_here = A.dry.y;
  // more under the trees than over open land. Without wind a few fall from the trees, in summer half as many; what hops over the ground needs a wind, twigs a strong one
  let box = select(vec3f(30, 30, 9), vec3f(11, 11, 5.5), k % 5u < 2u); let middle = vec3f(V.cam.xy + V.forward.xy * box.x * .36, V.cam.z + box.z * .22); let carried = select(.55 + .40 * own, .30 + .35 * own, low); var p = vec3f(h.xy * box.xy + P.blown * carried, h.z * box.z - t * (.35 + .5 * own));
  let a = t * (2.2 + 3.4 * own) + h.x * 40; let b = t * (1.3 + 2.1 * h.y) + h.y * 40; let whirl = .22 + .38 * P.gust; p += vec3f(sin(a), cos(b), .8 * sin(a * .7 + b)) * whirl; var v = vec3f(F.wind.xy * carried, 0) + vec3f(cos(a) * (2.2 + 3.4 * own), -sin(b) * (1.3 + 2.1 * h.y), 0) * whirl;
  var rel = (fract((p - middle) / box) - .5) * box + middle - V.cam; let c = abs(rel - (middle - V.cam)) / box; var edge = max(c.x, c.y);
  if (low) { let hop = abs(sin(a * 1.4)); let N = F.mirrorPlane; let q = rel + V.cam; rel.z += .015 + hop * hop * (.06 + .5 * own * P.gust) - (dot(N.xyz, q) + N.w) / N.z; v.z = 0; } else { edge = max(edge, c.z); }
  let q = rel + V.cam; let there = P.leaves * (1 - .5 * summer_here) * (select(.015, 0.0, low || twig) + .68 * P.gust * select(1.0, smoothstep(.30, .80, P.gust), twig)) * (1.05 - .55 * openness(q.xy)); let grown = smoothstep(when, when * 1.15 + .012, there) * smoothstep(.5, .42, edge); if (grown <= .02) { return o; }
  let f = q - F.carPos; let e = vec3f(dot(f, F.carX), dot(f, F.carY), dot(f, F.carZ)); if (abs(e.x) < .95 && e.y > -2 && e.y < 2.1 && e.z < 1.5 && e.z > -.2) { return o; }
  let g = passes(rel, v); if (!g.ok || g.now.z < .35 || max(abs(g.now.x), abs(g.now.y)) > 1.6) { return o; }
  // it turns around an axis of its own and wobbles
  let ax = normalize(vec3f(roll(), roll(), roll()) * 2 - 1 + vec3f(0, 0, .001)); let s0 = normalize(cross(ax, select(vec3f(0, 0, 1), vec3f(1, 0, 0), abs(ax.z) > .8))); let s1 = cross(ax, s0); let spin = t * (4 + 11 * own) + h.z * 40; let u = s0 * cos(spin) + s1 * sin(spin); let wob = .5 + .9 * sin(b * 1.7); let w = cross(ax, u) * cos(wob) + ax * sin(wob);
  let size = select(.015 + .019 * own, .035 + .06 * own * own, twig) * grown; let hs = X.size.xy * .5; let px = hs.x / (V.tanX * g.now.z) * size; var a1 = vec2f(dot(u, V.right), dot(u, V.up)) * px; var a2 = vec2f(dot(w, V.right), dot(w, V.up)) * px; var strong = 1.0;
  // nothing gets thinner than a pixel can show: it gets fainter instead
  var l1 = length(a1); if (l1 < .9) { strong *= max(l1 / .9, .25); a1 = select(a1 / max(l1, 1e-4), vec2f(1, 0), l1 < 1e-3) * .9; l1 = .9; } let thin = select(.62, .07, twig); let d = (a1.x * a2.y - a1.y * a2.x) / l1; let least = .55 / thin; if (abs(d) < least) { strong *= max(abs(d) / least, .22); a2 = vec2f(-a1.y, a1.x) / l1 * least; }
  let det = a1.x * a2.y - a1.y * a2.x; o.turn = vec4f(a2.y, -a2.x, -a1.y, a1.x) / det; let A = g.now.xy * hs; let B = g.old.xy * hs; let way = A - B; let l = length(way); let dir = select(vec2f(1, 0), way / max(l, 1e-4), l > .05); let R = l1 + length(a2) * thin * .7 + 1; let q2 = vec2f(f32(i & 1u) * 2 - 1, f32(i >> 1u) * 2 - 1) * vec2f(l * .5 + R, R); o.at = dir * q2.x + vec2f(-dir.y, dir.x) * q2.y; o.pos = vec4f(((A + B) * .5 + o.at) / hs, .5, 1);
  o.way = vec4f(way, l, abs(det) / l1 * thin); o.more = vec4f(g.now.z, thin, l1, select(0.0, 1.0, twig));
  // its colour: birch in autumn, old brown ones, green ones torn off; in summer nearly all of them are green
  var col = mix(vec3f(.62, .43, .07), vec3f(.52, .24, .05), sat(own * 1.4 - .2)); if (kind < .22) { col = vec3f(.15, .185, .055); } else if (kind < .46) { col = vec3f(.24, .13, .055); } if (summer_here > 0 && (kind < .22 || kind >= .34)) { col = mix(col, mix(vec3f(.10, .155, .04), vec3f(.19, .21, .06), own), summer_here); } if (twig) { col = vec3f(.055, .040, .030); } col *= .6 + .6 * h.z;
  let n = cross(u, w); let C = around(); let to = normalize(rel); let face = select(-n, n, dot(n, to) < 0); var light = ambient_eval(C, face) * .72 + ambient_eval(C, -face) * vec3f(.42, .38, .16); if (lamps_on()) { light += lamps_in_air(q, to, .35) * 2.2; }
  o.c = vec4f(col * light * 1.05 + C.zp * .02, strong * smoothstep(.35, .9, g.now.z)); return o;
}
fn leaf_mask(q: vec2f, turn: vec4f, more: vec4f, wide: f32) -> f32 { let x = dot(q, turn.xy); let y = dot(q, turn.zw); let one = 1 - x * x; if (one <= 0) { return 0.0; } let form = select(more.y * sqrt(one) * (1 - .30 * x), more.y * (1 + .35 * sin(x * 9)), more.w > .5); return sat((form - abs(y)) / more.y * wide + .5) * sat(one * more.z + .2); }
@fragment fn leaf_fragment(i: LeafOut) -> @location(0) vec4f {
  let l = i.way.z; var a = 0.0; let R = i.more.z; var fast = smoothstep(5.0, 9.0, l / R);
  // a twig that moves sideways sweeps over a piece of the picture: exactly that piece, no row of copies
  let a1 = vec2f(i.turn.w, -i.turn.z) * (i.way.w * R / i.more.y); let area = a1.x * i.way.y - a1.y * i.way.x; let wide = abs(area) / R;
  if (i.more.w > .5 && wide > 2 * i.way.w + 1) { let x = (i.at.x * i.way.y - i.at.y * i.way.x) / area; let s = (a1.x * i.at.y - a1.y * i.at.x) / area; a = (2 * i.way.w + .4) / wide * sat((1 - abs(x)) * R + .5) * sat((.5 - abs(s)) * wide + .5) * smoothstep(.5, .2, abs(s)); fast = 2; }
  if (fast < 1) { let n = clamp(i32(l / max(i.way.w * .7, .7)) + 1, 1, 24); let j = noise4(i.pos.xy, F.frame).x; for (var k = 0; k < n; k++) { a += leaf_mask(i.at - i.way.xy * ((f32(k) + j) / f32(n) - .5), i.turn, i.more, i.way.w); } a /= f32(n); }
  // a long trace: no leaf any more, only how much of the time one was there
  if (fast > 0 && fast < 1.5) { let e = i.way.xy / l; let y = abs(dot(i.at, vec2f(-e.y, e.x))); let x = abs(dot(i.at, e)); let hw = max(.5 * (R + i.way.w), .6); a = mix(a, min(R * i.way.w * 2.4 / (l * hw * 2), 1.0) * sat(hw + .5 - y) * smoothstep(l * .5 + R, l * .5 - R, x), fast); }
  a *= i.c.a; if (a < .003 || solid_at(i.pos.xy * X.size.zw) < i.more.x - .05) { discard; } return vec4f(i.c.rgb * a, a);
}

// ---------------------------------------------------------------- white spray over the road
/** Metres from p to the edge of the tarmac, > 0 on the road; height over the road there. The level of the mirror alone is no measure for it: it goes on beyond the edge, over ditches and slopes. */
fn over_road(p: vec3f) -> vec2f {
  var best = 1e9; var o = vec2f(-9, 0); for (var i = 0; i < 15; i++) { let a = P.path[i]; let b = P.path[i + 1]; let e = b.xy - a.xy; let u = clamp(dot(p.xy - a.xy, e) / max(dot(e, e), 1e-4), 0, 1); let c = mix(a, b, u); let v = p.xy - c.xy; let q = dot(v, v); if (q < best) { best = q; o = vec2f(c.w - sqrt(q), p.z - c.z); } } return o;
}
/** Painted wisps of spray that a gust drives over the tarmac: wide veils and, a little faster, thin torn threads (public/assets/rain/spray_*.webp, drawn for a wind from left to right). Very faint, near the camera only. Two things were here before and were too much: streamers in five layers became straight white lines, patches without a texture a white fog. */
fn wisps(which: texture_2d<f32>, p: vec2f, size: vec2f, blur: f32, texel: f32) -> f32 { let lod = max(log2(f32(textureDimensions(which).x) / size.x * texel), .6); var m = 0.0; for (var k = -1; k <= 1; k++) { m += textureSampleLevel(which, linearRepeat, (p + vec2f(f32(k) * blur, 0)) / size, lod).r; } return m / 3; }
@fragment fn gust_fragment(i: FsOut) -> @location(0) vec4f {
  let d0 = V.forward + V.right * ((i.uv.x * 2 - 1) * V.tanX) + V.up * ((1 - i.uv.y * 2) * V.tanY); let long = length(d0); let d = d0 / long; let N = F.mirrorPlane; let h = dot(N.xyz, V.cam) + N.w; let lean = dot(d, N.xyz); if (lean > -.03) { discard; }
  let t = (.07 - h) / lean; if (t < .8 || t > 26 || t > solid_at(i.uv) * long) { discard; } let p = V.cam + d * t; let place = over_road(p); let on = smoothstep(.05, 1.3, place.x) * smoothstep(.34, .14, abs(place.y - .07)) * smoothstep(26.0, 8.0, t) * smoothstep(.8, 2.4, t) * smoothstep(.03, .16, -lean); if (on <= 0) { discard; }
  // the air near the ground curls: what bends the wisps moves more slowly than they do, so they change their shape on the way
  let go = normalize(F.wind.xy + vec2f(1e-3, 0)); let side = vec2f(-go.y, go.x); let c = p.xy - P.blown * .45; let bend = (vec2f(drape_noise(c / 1.7), drape_noise(c / 1.7 + 9.1)) - .5) * vec2f(.9, .6); let q0 = p.xy - P.blown * .72; let q1 = p.xy - P.blown * .92;
  let texel = t * 2 * V.tanX * X.size.z * inverseSqrt(max(-lean, .05)); let blur = min(length(F.wind.xy) * P.shutter * .4, .12); let m = wisps(veils, vec2f(dot(q0, go), dot(q0, side)) + bend, vec2f(6.4, 4.8), blur, texel) * .80 + wisps(threads, vec2f(dot(q1, go), dot(q1, side)) + bend.yx * .7, vec2f(4.1, 3.3), blur, texel) * .60;
  let front = smoothstep(.30, .68, drape_noise((p.xy - P.blown * .8) / 8.5)); let a = min(m * mix(.20, 1.0, front) * on * .22 * P.gusts * P.gust * P.gust, .34); if (a < .002) { discard; }
  let C = around(); var light = ambient_eval(C, d) * .35 + ambient_mean(C) * .30 + C.zp * .45; if (lamps_on()) { light += lamps_in_air(p, d, .72) * .25; } return vec4f(light * a, a);
}
#endif

#ifdef MAKE
@group(2) @binding(0) var<uniform> P: Fly;
@group(2) @binding(1) var<storage, read_write> glow: Glow;
@compute @workgroup_size(1) fn shine() { let c = ambient_fetch(light_beside((V.cam - F.carPos).xy, X.along), 1.0); glow.side = array<vec4f, 6>(vec4f(c.xp, P.clock * 0), vec4f(c.xn, 0), vec4f(c.yp, 0), vec4f(c.yn, 0), vec4f(c.zp, 0), vec4f(c.zn, 0)); }
#endif
