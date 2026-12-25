// props.pack: signs, posts, poles, tape, timber of the first stage, put up again along the road, and rows of granite stones where the road falls away.
//   node --experimental-strip-types pipeline/builder/props.mjs stage=NAME      after terrain.mjs and scatter.mjs; leaves solids_props.json for track.mjs
import fs from 'node:fs'; import path from 'node:path'; import { BUILD, OUT, RECIPE, clamp, load, log, noise, oct, pack, random, saveJson, snorm, writePack } from './lib.mjs';
import { LOOP, ROAD, between, headAt, kAt, lap, widen, xy } from './road.mjs'; import { OLD, drop, edgeAt, ground } from './terrain.mjs'; import { shotsOf, stopOf } from './shots.mjs';
const r = random(8401), THINGS = RECIPE.things ?? {}, START = ROAD.start, FINISH = ROAD.finish, TAU = Math.PI * 2;

// ---------------------------------------------------------------- the things of the first stage, one by one, seen from their foot: x to the right, y along the road, z up
const old = pack('stage/props.pack'), M = old.meta, vb = await old.bytes('vb'), wh = await old.bytes('wh'), ib = await old.get('ib'), pc = await old.get('pieces'), V = new DataView(vb.buffer, vb.byteOffset, vb.byteLength), W = new DataView(wh.buffer, wh.byteOffset, wh.byteLength), T0 = pack('stage/track.pack'), S0 = await T0.get('solids'), TYPES = T0.meta.solidTypes, sd = { s: 0, d: 0 };
const unoct = (x, y) => { let z = 1 - Math.abs(x) - Math.abs(y); if (z < 0) { const a = x; x = (1 - Math.abs(y)) * (a >= 0 ? 1 : -1); y = (1 - Math.abs(a)) * (y >= 0 ? 1 : -1); } const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };
/** Direction of the road of the first stage. */
const headOf = s => OLD.sample(s).heading, at = i => i * 20;
/** Triangles that `take(vertex)` accepts, as one model with its foot at X Y Z and the direction h of the road. */
function model(take, [X, Y, Z], h) {
  const c = Math.cos(h), s = Math.sin(h), turn = (x, y) => [x * c - y * s, x * s + y * c], parts = [];
  for (const N of M.nodes) for (const d of N.draws) { const map = new Map(), v = [], t = []; for (let i = d.first; i < d.first + d.count; i += 3) { if (!take(ib[i])) continue; for (let e = 0; e < 3; e++) { const k = ib[i + e]; let j = map.get(k); if (j === undefined) { map.set(k, j = v.length); const a = at(k), p = [0, 1, 2].map(q => N.lo[q] + V.getUint16(a + 2 * q, true) / 65535 * N.size[q]), n = unoct(V.getInt16(a + 8, true) / 32767, V.getInt16(a + 10, true) / 32767), g = unoct(V.getInt8(a + 12) / 127, V.getInt8(a + 13) / 127); v.push({ p: [...turn(p[0] - X, p[1] - Y), p[2] - Z], n: [...turn(n[0], n[1]), n[2]], t: [...turn(g[0], g[1]), g[2]], hand: V.getInt8(a + 14), code: V.getInt8(a + 15), uv: [V.getUint16(a + 16, true), V.getUint16(a + 18, true)], q: V.getUint16(a + 6, true) & 63, h: W.getInt16(k * 8 + 4, true), level: W.getInt16(k * 8 + 6, true) }); } t.push(j); } } if (t.length) parts.push({ kind: d.kind, lod: d.lod, v, t }); }
  return parts;
}
const piece = i => { const q = pc.subarray(i * 12, i * 12 + 12); OLD.project(q[0], q[1], NaN, sd); const h = headOf(sd.s), c = Math.cos(h), s = Math.sin(h), turn = a => [a[0] * c - a[1] * s, a[0] * s + a[1] * c, a[2]], S = S0.subarray(q[3] * 5, q[3] * 5 + 5), parts = model(k => V.getUint16(at(k) + 6, true) >> 6 === i + 1, [q[0], q[1], q[2]], h); return { type: M.pieceTypes[q[4]], typeId: q[4], half: q[5], top: turn(q.subarray(6, 9)), side: turn(q.subarray(9, 12)), foot: q[2] - OLD.height(sd.s, sd.d), r: S[2], over: S[3] - q[2], body: parts.map(p => ({ ...p, t: p.t.filter((_, j) => { const b = j - j % 3; return !p.v[p.t[b]].q && p.kind !== 'tape' && p.kind !== 'wire'; }) })).filter(p => p.t.length), span: parts.map(p => ({ ...p, t: p.t.filter((_, j) => { const b = j - j % 3; return p.kind === 'tape' && (p.v[p.t[b]].q || p.v[p.t[b + 1]].q || p.v[p.t[b + 2]].q); }) })).filter(p => p.t.length) }; };
/** Something that stands fast: all of it between s0, s1 and d0, d1. */
const fixed = (s0, s1, d0, d1, type) => { const s = (s0 + s1) / 2, d = (d0 + d1) / 2, p = OLD.toWorld(s, d), z = OLD.height(s, d), h = headOf(s), c = Math.cos(h), n = Math.sin(h), solids = []; for (let i = 0; i < S0.length / 5; i++) { const q = S0.subarray(i * 5, i * 5 + 5), x = q[0] - p.x, y = q[1] - p.y; if (TYPES[q[4]] === type && Math.hypot(x, y) < 5) solids.push([x * c - y * n, x * n + y * c, q[2], q[3] - z]); } return { type, foot: 0, solids, body: model(k => { if (V.getUint16(at(k) + 6, true) >> 6) return false; const a = W.getInt16(k * 8, true) / 20, b = W.getInt16(k * 8 + 2, true) / 200; return a > s0 && a < s1 && b > d0 && b < d1; }, [p.x, p.y, z], h) }; };
/** Which picture of the atlas the largest face of a sign shows. */
const PICTURES = { moose: [.16, 0, .5, .31], chevron: [.53, 0, .78, .25], left: [.155, .32, .46, .54], pass: [.53, .26, .78, .5], right: [.47, .51, .775, .74], stop: [0, .55, .175, .72], start: [.182, .55, .355, .72], finish: [.79, .32, .96, .49], soon: [0, .73, .175, .9] };
const shows = m => { const area = {}; for (const p of m.body) if (!p.lod && p.kind === 'opaque') for (let i = 0; i < p.t.length; i += 3) { const [a, b, c] = [0, 1, 2].map(e => p.v[p.t[i + e]].uv.map(x => x / 65535)), u = (a[0] + b[0] + c[0]) / 3, v = (a[1] + b[1] + c[1]) / 3, w = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])); for (const [n, q] of Object.entries(PICTURES)) if (u > q[0] && u < q[2] && v > q[1] && v < q[3]) area[n] = (area[n] ?? 0) + w; } return Object.entries(area).sort((a, b) => b[1] - a[1])[0]?.[0]; };
const K = { post: [], pole: [], tape: [] }, SIGN = {}; for (let i = 0; i < pc.length / 12; i++) { const t = M.pieceTypes[pc[i * 12 + 4]]; if (t === 'sign' || t === 'board') { const m = piece(i), n = shows(m); if (n && !SIGN[n]) SIGN[n] = m; } else if (K[t] && K[t].length < 9 && i % 5 === 1) { const m = piece(i); if (t !== 'tape' || m.span.length) K[t].push(m); } }
log('signs:', Object.keys(SIGN).join(' '), '| posts', K.post.length, 'poles', K.pole.length, 'tape', K.tape.length); for (const n of Object.keys(PICTURES)) if (!SIGN[n]) throw new Error('no sign ' + n);
const STACK = [fixed(512, 518, -9.8, -5.3, 'stack'), fixed(1102.3, 1107.7, 5.5, 10, 'stack')];

// ---------------------------------------------------------------- granite: posts of rough stone, hewn on four sides. A car knocks them over like a post, only that they are heavier (track.mjs): they stand where every car touches them that has two wheels in the grass
const PIECES = [...M.pieceTypes, 'stone'];
function stone(k) {
  const q = random(900 + k), w = q.range(.135, .175), t = q.range(.11, .14), H = q.range(.56, .78), LEVEL = 200, parts = []; let skin = [.20, .755, .43, .875];
  for (const lod of [0, 1]) {
    const around = lod ? 8 : 20, rings = lod ? [-.25, .30, .88, 1] : [-.25, 0, .12, .3, .5, .7, .86, .95, 1], v = [], tri = [], P = rings.map((f, j) => Array.from({ length: around }, (_, i) => { const a = i / around * TAU + .2, c = Math.cos(a), s = Math.sin(a), e = 1 / (Math.abs(c) ** 5 + Math.abs(s) ** 5) ** .2, tip = j === rings.length - 1 ? .55 : f > .9 ? .84 : 1, z = f < 0 ? f : f * H, taper = 1.07 - .16 * Math.max(f, 0), n = lod ? 0 : .016 * noise(c * 2.6 + k * 9, z * 5 + s * 2.6, 31) + .007 * noise(c * 9 + k, z * 17 + s * 9, 32); return [c * e * w * taper * tip + n * c, s * e * t * taper * tip + n * s, z + (f > .9 ? .025 * noise(c * 2 + k, s * 2, 33) : 0)]; }));
    const N = (j, i) => { const a = P[Math.min(j + 1, rings.length - 1)][i], b = P[Math.max(j - 1, 0)][i], c = P[j][(i + 1) % around], d = P[j][(i + around - 1) % around], u = [c[0] - d[0], c[1] - d[1], c[2] - d[2]], w2 = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], n = [u[1] * w2[2] - u[2] * w2[1], u[2] * w2[0] - u[0] * w2[2], u[0] * w2[1] - u[1] * w2[0]], l = Math.hypot(...n) || 1, g = Math.hypot(...u) || 1; return [n.map(x => x / l), u.map(x => x / g)]; };
    const uv = (i, z) => { const f = Math.abs(((i / around * 2 + k * .37) % 2) - 1); return [Math.round((skin[0] + (skin[2] - skin[0]) * (.1 + .8 * f)) * 65535), Math.round((skin[3] - (skin[3] - skin[1]) * clamp((z + .1) / .95, 0, 1)) * 65535)]; }, one = (p, n, g, i) => { v.push({ p, n, t: g, hand: 127, code: 0, uv: uv(i, p[2]), q: Math.round(63 * clamp(.42 + p[2] * 1.7, .42, 1)), h: Math.round(p[2] * 100), level: LEVEL }); return v.length - 1; };
    for (let j = 0; j < rings.length; j++) for (let i = 0; i <= around; i++) { const [n, g] = N(j, i % around); one(P[j][i % around], n, g, i); } for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < around; i++) { const a = j * (around + 1) + i, b = a + 1, c = a + around + 1, d = c + 1; tri.push(a, b, d, a, d, c); }
    const top = P[rings.length - 1], m = one([0, 0, top.reduce((a, p) => a + p[2], 0) / around + .012], [0, 0, 1], [1, 0, 0], 3), first = v.length; top.forEach((p, i) => { const c = [p[0], p[1], 0], l = Math.hypot(...c) || 1; one(p, [c[0] / l * .45, c[1] / l * .45, .89], [1, 0, 0], i); }); for (let i = 0; i < around; i++) tri.push(m, first + i, first + (i + 1) % around);
    parts.push({ kind: 'opaque', lod, v, t: tri });
  } return { type: 'stone', typeId: PIECES.indexOf('stone'), foot: 0, half: w, top: [0, 0, H], side: [1, 0, 0], r: .17, over: H, body: parts };
}
const STONES = Array.from({ length: 9 }, (_, k) => stone(k));

// ---------------------------------------------------------------- putting up
const NODE = 50, nodes = new Map(), pieces = [], solids = [], trees = load('trees.f32'), count = {};
const bin = (s, kind, lod) => { const n = clamp(Math.floor(s / NODE), 0, Math.ceil(ROAD.length / NODE) - 1); let N = nodes.get(n); if (!N) nodes.set(n, N = new Map()); const k = kind + lod; let b = N.get(k); if (!b) N.set(k, b = { kind, lod, v: [], t: [] }); return b; };
/** Puts a model up at s, d. yaw = direction that counts as "along the road" for it; mirror = left and right swapped; lean = [to the right, forward]. */
function put(m, s, d, { yaw = headAt(s), mirror = false, scale = 1, lean = [0, 0], name = m.type } = {}) {
  if (LOOP) s = lap(s); const [X, Y] = xy(s, d), Z = ground(X, Y) + m.foot * scale, c = Math.cos(yaw), n = Math.sin(yaw), e = mirror ? -1 : 1, tilt = ([x, y, z]) => [x + lean[0] * z, y + lean[1] * z, z - lean[0] * x - lean[1] * y], world = a => { const [x, y, z] = tilt([a[0] * e, a[1], a[2]]); return [x * c + y * n, -x * n + y * c, z]; }, id = m.solids ? 0 : pieces.length + 1;
  for (const p of m.body) { const b = bin(s, p.kind, p.lod), base = b.v.length; for (const v of p.v) { const q = world(v.p.map(x => x * scale)); b.v.push({ ...v, p: [X + q[0], Y + q[1], Z + q[2]], n: world(v.n), t: world(v.t), hand: v.hand * e, id, q: id ? 0 : v.q, s, d }); } for (let i = 0; i < p.t.length; i += 3) mirror ? b.t.push(base + p.t[i], base + p.t[i + 2], base + p.t[i + 1]) : b.t.push(base + p.t[i], base + p.t[i + 1], base + p.t[i + 2]); }
  if (m.solids) for (const q of m.solids) { const w = world([q[0], q[1], 0]); solids.push([X + w[0], Y + w[1], q[2] * scale, Z + q[3] * scale, m.type]); }
  else { const top = world(m.top.map(x => x * scale)), side = world(m.side); solids.push([X, Y, m.r * scale, Z + m.over * scale, m.type]); pieces.push({ X, Y, Z, solid: solids.length - 1, type: m.typeId, half: m.half * scale, top, side, s, m }); } count[name] = (count[name] ?? 0) + 1; return pieces.length - 1;
}
/** The ribbon from piece a to the next one. */
function ribbon(a, m) {
  const A = pieces[a], B = pieces[a + 1], dir = Math.atan2(B.X - A.X, B.Y - A.Y); for (const p of m.span) {
    const far = p.v.reduce((g, v) => v.q > g.q ? v : g, p.v[0]), was = Math.atan2(far.p[0], far.p[1]), turn = dir - was, c = Math.cos(turn), n = Math.sin(turn), spin = v => [v[0] * c + v[1] * n, -v[0] * n + v[1] * c, v[2]], slope = far.p[2] - p.v.reduce((g, v) => v.q < g.q ? v : g, p.v[0]).p[2], b = bin(A.s, p.kind, p.lod), base = b.v.length;
    for (const v of p.v) { const t = v.q / 63; b.v.push({ ...v, p: [A.X + (B.X - A.X) * t, A.Y + (B.Y - A.Y) * t, A.Z + (B.Z - A.Z) * t + v.p[2] - slope * t], n: spin(v.n), t: spin(v.t), id: a + 1, s: A.s, d: 0 }); } for (const i of p.t) b.t.push(base + i);
  }
}
const any = l => l[r.int(l.length)], edge = (s, side) => edgeAt(s, side), PINS = ROAD.pins.map(p => ({ ...p, turn: Math.sign(p.r), out: -Math.sign(p.r) })), inPin = (s, m = 0) => PINS.find(p => s > p.s0 - m && s < p.s1 + m), taken = [], free = (s, side, w) => !taken.some(q => q[1] === side && Math.abs(between(q[0], s)) < q[2] + w), hold = (s, side, w) => taken.push([s, side, w]);

// nothing stands in front of a tripod that the builder has placed; whoever places them by hand has looked
if (!RECIPE.shots) for (const q of [...shotsOf(RECIPE, ROAD), stopOf(RECIPE, ROAD)]) if (q.kind === 'stand') hold(q.s, Math.sign(q.d), 9);
// start, finish, stop: signs on both sides of the road like on the first stage. On a circuit the finish is the line of every lap, and nobody has to stop
for (const [n, s] of LOOP ? [['start', START + 7], ['finish', START]] : [['start', START + 7], ['soon', FINISH - 98], ['finish', FINISH]]) for (const side of [-1, 1]) { put(SIGN[n], s, side * (edge(s, side) + .9), { name: n }); hold(s, side, 1); }
if (!LOOP) { put(SIGN.stop, FINISH + 97, edge(FINISH + 97, 1) + .9, { name: 'stop' }); hold(FINISH + 97, 1, 1); }
for (const [n, s, side] of THINGS.signs ?? []) { put(SIGN[n], s, side * (edge(s, side) + 1.25), { name: n }); hold(s, side, 1); }
// before every hairpin the arrow of the rally, in it the yellow boards that show the way round
for (const p of PINS) {
  const s = p.s0 - 36; put(SIGN[p.turn > 0 ? 'right' : 'left'], s, edge(s, 1) + 1.05, { name: 'arrow' }); hold(s, 1, 1); const l = p.s1 - p.s0; for (const f of [.10, .36, .62]) { const q = p.s0 + f * l; put(SIGN.chevron, q, p.out * (edge(q, p.out) + 1.75), { yaw: headAt(q - 8), mirror: p.turn > 0, scale: 1.18, name: 'chevron' }); hold(q, p.out, .3); }
}
// where the road falls away stand the stones, close together in the hairpins
for (const side of [-1, 1]) for (let s = LOOP ? 0 : 30; s < ROAD.length - (LOOP ? 2 : 24);) {
  const p = inPin(s, 13), f = drop(s, side), here = p && p.out === side ? f > .10 : f > .5; if (here && free(s, side, .35) && r() > (p ? .02 : .07)) { const k = r.int(STONES.length), wide = edge(s, side) + (p ? .92 : .86) + r.range(-.05, .06); put(STONES[k], s, side * wide, { yaw: headAt(s) + Math.PI / 2 * r.int(2) + r.range(-.16, .16), scale: r.range(.92, 1.12), lean: [r.normal(0, .035) + side * .02, r.normal(0, .03)], name: 'stone' }); } if (here) hold(s, side, .1);
  s += p ? r.range(2.5, 3.0) : r.range(3.6, 4.6);
}
// tape where people would stand: outside of the bends and high above the hairpins
for (const [s0, n, side, out] of [...(THINGS.tape ?? []).map(([name, from, posts, out]) => { const p = PINS.find(q => q.name === name); if (!p) throw new Error('tape at ' + name + ': no such hairpin'); return [p.s0 + from, posts, p.out, out]; }), [START - 16, 6, 1, 2.3], [START - 16, 6, -1, 2.3], ...(LOOP ? [] : [[FINISH - 14, 6, -1, 2.2], [FINISH - 14, 6, 1, 2.2]])]) { let last = null; for (let k = 0; k < n; k++) { const m = K.tape[k % K.tape.length], s = s0 + k * 5.1, q = put(m, s, side * (edge(s, side) + out + .15 * noise(s, side, 5))); if (last) ribbon(last[0], last[1]); last = [q, m]; } }
// snow poles on both sides, marker posts on the outside of the bends
for (let s = LOOP ? 0 : 22; s < ROAD.length - (LOOP ? 12 : 16); s += 24) for (const side of [-1, 1]) { const q = s + (side > 0 ? 0 : 3) + r.range(-.6, .6); if (inPin(q, 3) || !free(q, side, .5)) continue; put(any(K.pole), q, side * (edge(q, side) + .98 + r.range(-.05, .08)), { lean: [r.normal(0, .02), r.normal(0, .02)] }); hold(q, side, .4); }
for (let s = LOOP ? 6 : 34; s < ROAD.length - (LOOP ? 0 : 20); s += 12) { const k = kAt(s); if (Math.abs(k) < 1 / 260 || inPin(s, 8)) continue; const side = k > 0 ? -1 : 1; if (!free(s, side, .8)) continue; put(any(K.post), s, side * (edge(s, side) + .82)); hold(s, side, .4); }
// timber: one pile at each end closes the road (a circuit has no ends), others wait for the lorry
const blocked = (x, y, R) => { for (let i = 0; i < trees.length; i += 6) if (Math.hypot(trees[i] - x, trees[i + 1] - y) < R) return true; return false; };
for (const [s, k] of LOOP ? [] : [[7, 0], [ROAD.length - 7, 1]]) for (const side of [-1, 1]) put(STACK[(k + (side > 0 ? 1 : 0)) % 2], s + side * .25, side * 2.38, { yaw: headAt(s) + Math.PI / 2 + side * .03, name: 'pile across' });
for (const [near, side] of THINGS.piles ?? []) { let done = false; for (let q = 0; q < 60 && !done; q++) { const s = near + (q % 2 ? 1 : -1) * q * .8; if (inPin(s, 25)) continue; for (const out of [3.9, 4.6, 5.4]) { const d = side * (edge(s, side) + out + 1.6), [x, y] = xy(s, d), z = [[-2.2, -1.5], [2.2, -1.5], [-2.2, 1.5], [2.2, 1.5]].map(([a, b]) => { const [u, v] = xy(s + a, d + b); return ground(u, v); }); if (Math.max(...z) - Math.min(...z) > 1.1 || blocked(x, y, 3.6)) continue; put(STACK[r.int(2)], s, d, { name: 'pile' }); done = true; break; } } if (!done) log('no room for a pile near', near); }

// ---------------------------------------------------------------- writing
const verts = [], idx = [], out = []; let nv = 0;
for (const n of [...nodes.keys()].sort((a, b) => a - b)) {
  const N = nodes.get(n), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const b of N.values()) for (const v of b.v) for (let k = 0; k < 3; k++) { /* one place that is no number takes everything within 50 m out of the picture, and all of it still stops a car */ if (!Number.isFinite(v.p[k])) throw new Error(`a thing near ${n * NODE} m has no place`); lo[k] = Math.min(lo[k], v.p[k]); hi[k] = Math.max(hi[k], v.p[k]); } const size = lo.map((a, k) => Math.max(hi[k] - a, .01)), draws = [];
  for (const b of N.values()) { const used = new Map(), first = idx.length; for (const i of b.t) { let j = used.get(i); if (j === undefined) { used.set(i, j = nv++); verts.push([b.v[i], lo, size]); } idx.push(j); } draws.push({ kind: b.kind, lod: b.lod, first, count: idx.length - first }); } out.push({ name: `s${n * NODE}`, lo, size, draws });
}
const B = new ArrayBuffer(nv * 20), H = new ArrayBuffer(nv * 8), D = new DataView(B), E = new DataView(H); verts.forEach(([v, lo, size], i) => {
  const a = i * 20, unit = q => { const l = Math.hypot(...q) || 1; return oct(q[0] / l, q[1] / l, q[2] / l); }, n = unit(v.n), t = unit(v.t); for (let k = 0; k < 3; k++) D.setUint16(a + 2 * k, clamp(Math.round((v.p[k] - lo[k]) / size[k] * 65535), 0, 65535), true); D.setUint16(a + 6, v.id << 6 | v.q, true); D.setInt16(a + 8, snorm(n[0], 16), true); D.setInt16(a + 10, snorm(n[1], 16), true); D.setInt8(a + 12, snorm(t[0], 8)); D.setInt8(a + 13, snorm(t[1], 8)); D.setInt8(a + 14, v.hand); D.setInt8(a + 15, v.code); D.setUint16(a + 16, v.uv[0], true); D.setUint16(a + 18, v.uv[1], true);
  E.setInt16(i * 8, Math.round(v.s * 10), true); E.setInt16(i * 8 + 2, clamp(Math.round(v.d * 200), -32767, 32767), true); E.setInt16(i * 8 + 4, v.h, true); E.setInt16(i * 8 + 6, v.level, true);
});
const PC = new Float32Array(pieces.length * 12); pieces.forEach((p, i) => PC.set([p.X, p.Y, p.Z, p.solid, p.type, p.half, ...p.top, ...p.side], i * 12)); if (pieces.length > 1022) throw new Error('too many pieces');
saveJson('solids_props.json', solids); log(JSON.stringify(count), '| pieces', pieces.length, 'solids', solids.length, 'vertices', nv, 'triangles', idx.length / 3, 'nodes', out.length);
writePack(path.join(OUT, 'props.pack'), { nodes: out, atlas: M.atlas, lodDistance: M.lodDistance, wireDistance: M.wireDistance, pieceTypes: PIECES }, { vb: [new Uint8Array(B), [nv, 20], 'vertex'], wh: [new Uint8Array(H), [nv, 8], 'vertex'], ib: [Uint32Array.from(idx), [idx.length], 'index'], pieces: [PC, [pieces.length, 12]] }); void fs; void BUILD; void widen;
