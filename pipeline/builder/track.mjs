// track.pack: everything that the physics needs (docs/stage.md describes the arrays).
//   node --experimental-strip-types pipeline/builder/track.mjs stage=NAME      after terrain.mjs, scatter.mjs and props.mjs; the last two leave lists of the solid things
import fs from 'node:fs'; import path from 'node:path'; import { BUILD, OUT, RECIPE, clamp, loadJson, log, mix, sst, writePack } from './lib.mjs';
import { BOX, DS, LOOP, MORE, ROAD, bankAt, headAt, kAt, nearest, xy, zAt } from './road.mjs'; import { BLOCKS, OLD, edgeAt, ground, lent } from './terrain.mjs'; import { clearing } from './clearings.mjs';

const f32 = a => Float32Array.from(a), n = ROAD.n, L = ROAD.length, at = i => i * DS, eL = f32({ length: n }.length ? Array.from({ length: n }, (_, i) => edgeAt(at(i), -1)) : []), eR = f32(Array.from({ length: n }, (_, i) => edgeAt(at(i), 1)));

// ---------------------------------------------------------------- racing line: the least bent way between the edges (halving the step again and again), and the speed that goes with it
function line() {
  const room = 1.02; let st = 8, d = new Float64Array(Math.floor(L / st) + 1);
  for (; st >= 1; st /= 2) {
    const m = Math.floor(L / st) + 1; if (d.length !== m) { const o = d; d = Float64Array.from({ length: m }, (_, i) => { const f = clamp(i / 2, 0, o.length - 1.001), k = Math.floor(f); return o[k] + (o[k + 1] - o[k]) * (f - k); }); }
    const C = Array.from({ length: m }, (_, i) => { const s = i * st, [x, y] = xy(s), h = headAt(s), q = Math.min(n - 1, Math.round(s / DS)); return { x, y, nx: Math.cos(h), ny: -Math.sin(h), lo: -(eL[q] - room), hi: eR[q] - room }; }), P = i => { i = clamp(i, 0, m - 1); const c = C[i]; return [c.x + c.nx * d[i], c.y + c.ny * d[i]]; };
    // each point goes to where the fourth difference of the line vanishes, and a little to the middle of its neighbours, which keeps the way short
    for (let it = 0; it < 2500; it++) for (let i = 1; i < m - 1; i++) { const a = P(i - 2), b = P(i - 1), c = P(i + 1), e = P(i + 2), q = C[i], gx = (4 * (b[0] + c[0]) - a[0] - e[0]) / 6, gy = (4 * (b[1] + c[1]) - a[1] - e[1]) / 6, hx = (b[0] + c[0]) / 2, hy = (b[1] + c[1]) / 2, w = .06, to = ((gx * (1 - w) + hx * w) - q.x) * q.nx + ((gy * (1 - w) + hy * w) - q.y) * q.ny; d[i] = clamp(d[i] + 1.3 * (to - d[i]), q.lo, q.hi); }
    if (st === 1) break;
  }
  const m = d.length, X = [], Y = []; for (let i = 0; i < m; i++) { const [x, y] = xy(i, d[i]); X.push(x); Y.push(y); }
  const v = new Float64Array(m); for (let i = 0; i < m; i++) { const a = Math.max(0, i - 3), b = Math.min(m - 1, i + 3), h0 = Math.atan2(X[i] - X[a], Y[i] - Y[a]), h1 = Math.atan2(X[b] - X[i], Y[b] - Y[i]); let t = h1 - h0; t = Math.atan2(Math.sin(t), Math.cos(t)); v[i] = Math.min(33, Math.sqrt(8.2 / Math.max(Math.abs(t) / 3, 1e-4))); }
  for (let i = 1; i < m; i++) v[i] = Math.min(v[i], Math.sqrt(v[i - 1] ** 2 + 2 * 3.6)); for (let i = m - 2; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 2 * 6.2));
  const pick = a => f32(Array.from({ length: n }, (_, i) => { const f = clamp(at(i), 0, m - 1.001), k = Math.floor(f); return a[k] + (a[k + 1] - a[k]) * (f - k); })); return [pick(d), pick(v)];
}
/** The same on a circuit: the first and the last point are one, every neighbour is found over the seam. */
function round() {
  const room = 1.02; let st = 8, d = new Float64Array(L / st);
  for (; ; st /= 2) {
    const m = L / st; if (d.length !== m) { const o = d; d = Float64Array.from({ length: m }, (_, i) => i % 2 ? (o[i >> 1] + o[((i >> 1) + 1) % o.length]) / 2 : o[i >> 1]); }
    const C = Array.from({ length: m }, (_, i) => { const s = i * st, [x, y] = xy(s), h = headAt(s), q = Math.min(n - 1, Math.round(s / DS)); return { x, y, nx: Math.cos(h), ny: -Math.sin(h), lo: -(eL[q] - room), hi: eR[q] - room }; }), P = i => { i = (i + m) % m; const c = C[i]; return [c.x + c.nx * d[i], c.y + c.ny * d[i]]; };
    for (let it = 0; it < 2500; it++) for (let i = 0; i < m; i++) { const a = P(i - 2), b = P(i - 1), c = P(i + 1), e = P(i + 2), q = C[i], gx = (4 * (b[0] + c[0]) - a[0] - e[0]) / 6, gy = (4 * (b[1] + c[1]) - a[1] - e[1]) / 6, hx = (b[0] + c[0]) / 2, hy = (b[1] + c[1]) / 2, w = .06, to = ((gx * (1 - w) + hx * w) - q.x) * q.nx + ((gy * (1 - w) + hy * w) - q.y) * q.ny; d[i] = clamp(d[i] + 1.3 * (to - d[i]), q.lo, q.hi); }
    if (st === 1) break;
  }
  const m = L, X = [], Y = []; for (let i = 0; i < m; i++) { const [x, y] = xy(i, d[i]); X.push(x); Y.push(y); }
  const v = new Float64Array(m), way = (a, b) => Math.atan2(X[b] - X[a], Y[b] - Y[a]); for (let i = 0; i < m; i++) { let t = way(i, (i + 3) % m) - way((i + m - 3) % m, i); t = Math.atan2(Math.sin(t), Math.cos(t)); v[i] = Math.min(33, Math.sqrt(8.2 / Math.max(Math.abs(t) / 3, 1e-4))); }
  for (let i = 1; i < 2 * m; i++) v[i % m] = Math.min(v[i % m], Math.sqrt(v[(i - 1) % m] ** 2 + 2 * 3.6)); for (let i = 2 * m - 1; i >= 0; i--) v[i % m] = Math.min(v[i % m], Math.sqrt(v[(i + 1) % m] ** 2 + 2 * 6.2));
  const pick = a => f32(Array.from({ length: n }, (_, i) => { const f = at(i) % L, k = Math.floor(f); return a[k] + (a[(k + 1) % m] - a[k]) * (f - k); })); return [pick(d), pick(v)];
}
const [lineD, lineV] = LOOP ? round() : line(); log('line: from', Math.min(...lineD).toFixed(2), 'to', Math.max(...lineD).toFixed(2));

// ---------------------------------------------------------------- the ground under the wheels
const road = { ds: .125, d0: -4, dd: .0625, unit: 5e-5, ns: Math.round(L / .125) + 1, nd: 129 }, land = { ds: .5, d0: -30, dd: .25, unit: 1e-3, ns: Math.round(L / .5) + 1, nd: 241 }, surf = { ds: .25, d0: -8, dd: .125, waterUnit: .00025, ns: Math.round(L / .25) + 1, nd: 129 };
if (MORE) for (const [g, half] of [[road, 4], [surf, 8]]) { const k = Math.ceil((half + MORE) / g.dd); g.d0 = -k * g.dd; g.nd = 2 * k + 1; }
let most = 0; const i16 = (z, unit) => { const v = Math.round(z / unit); most = Math.max(most, Math.abs(v)); return clamp(v, -32767, 32767); };
const heights = g => { const a = new Int16Array(g.ns * g.nd); for (let i = 0; i < g.ns; i++) for (let j = 0; j < g.nd; j++) { const s = i * g.ds, d = g.d0 + j * g.dd, [x, y] = xy(s, d); a[i * g.nd + j] = i16(ground(x, y, Math.abs(d) < 6 + MORE ? [s, d, Math.abs(d)] : undefined) - zAt(s), g.unit); } return a; };
const hRoad = heights(road); log('h_road, largest', most); most = 0; const hLand = heights(land); log('h_land, largest', most);
/** Water runs off on a slope: only thin films and small puddles are left there. */
export const dry = s => { const g = Math.abs(zAt(s + 5) - zAt(s - 5)) / 10; return mix(1, .42, sst(.03, .075, g)); };
const S = new Uint8Array(surf.ns * surf.nd * 4), o = { water: 0, dirt: 0, soft: 0, patch: 0 };
for (let i = 0; i < surf.ns; i++) { const s = i * surf.ds, w = dry(s); for (let j = 0; j < surf.nd; j++) { const d = surf.d0 + j * surf.dd, q = [0, 0, 0, 0]; lent(s, d, (k, os, od) => { OLD.surface(os, od, o); q[0] += k * o.water; q[1] += k * o.dirt; q[2] += k * o.soft; q[3] += k * o.patch; }); const p = 4 * (i * surf.nd + j), film = Math.min(q[0], .0022); S[p] = clamp(Math.round((film + (q[0] - film) * w) / surf.waterUnit), 0, 255); for (let c = 1; c < 4; c++) S[p + c] = Math.round(q[c] * 255); } }

// ---------------------------------------------------------------- the nearest place of the road, for whoever does not know where he is
const map = { step: 2, x0: Math.floor(BOX.x0 - 140), y0: Math.floor(BOX.y0 - 140), sUnit: L < 2040 ? 1 / 16 : 1 / 8, dUnit: 1 / 100 }; map.w = Math.ceil((BOX.x1 + 140 - map.x0) / 2) + 1; map.h = Math.ceil((BOX.y1 + 140 - map.y0) / 2) + 1; const M = new Int16Array(map.w * map.h * 2);
for (let j = 0; j < map.h; j++) for (let i = 0; i < map.w; i++) { const q = nearest(map.x0 + i * 2, map.y0 + j * 2, 420) ?? [0, 300, 300], p = 2 * (j * map.w + i); M[p] = Math.round(q[0] / map.sUnit); M[p + 1] = clamp(Math.round(q[1] / map.dUnit), -32767, 32767); } log('map', map.w, 'x', map.h);

// ---------------------------------------------------------------- how much sky there is: 0 = wood on both sides, 1 = open land (sound and rain use it)
/** Without a table in the recipe: a fifth between the trees, more where the clearings lie. */
const OPEN = RECIPE.open ?? Array.from({ length: Math.floor(L / 20) + 1 }, (_, i) => { let c = 0; for (let q = -30; q <= 30; q += 10) for (const d of [-24, -16, -9, 9, 16, 24]) c += clearing(...xy(LOOP ? i * 20 + q : clamp(i * 20 + q, 0, L), d + Math.sign(d) * MORE)) / 42; return [i * 20, Math.min(.18 + 1.1 * c, .92)]; }); const tab = (T, x) => { for (let i = 1; i < T.length; i++) if (x < T[i][0]) return mix(T[i - 1][1], T[i][1], sst(T[i - 1][0], T[i][0], x)); return T[T.length - 1][1]; };
// the first stage has no granite stones. One of them weighs 130 kg; it counts as less, so that a row of them slows a car down and does not stop it
const T = { ...OLD.meta, solidTypes: [...OLD.meta.solidTypes, 'stone'], solidInfo: [...OLD.meta.solidInfo, { name: 'stone', kind: 'breaks', mass: 30 }] }, things = ['solids_props.json', 'solids_veg.json'].flatMap(f => fs.existsSync(path.join(BUILD, f)) ? loadJson(f) : []);     // the props come first: their pieces know their numbers
const solids = new Float32Array(things.length * 5); things.forEach((q, i) => { if (!q.slice(0, 4).every(Number.isFinite)) throw new Error(`${q[4]} ${i} has no place`); solids.set([q[0], q[1], q[2], q[3], T.solidTypes.indexOf(q[4])], i * 5); if (T.solidTypes.indexOf(q[4]) < 0) throw new Error(q[4]); });
const seg = ROAD.pins.map(p => [p.s0, p.s1 - p.s0, p.r]); const table = (columns, rows) => ({ columns, rows });
const meta = { stage: RECIPE.id, length: L, ds: DS, n, halfWidth: 2.45 + MORE, ...(LOOP && { loop: true }), ...(MORE && { blend: [3.4 + MORE, 3.95 + MORE] }), jump: 0, road, land, surf, sdmap: map, solidTypes: T.solidTypes, solidInfo: T.solidInfo, pools: table(T.pools.columns, []), wash: table(T.wash.columns, []), patches: table(T.patches.columns, []), segments: table(['s', 'length', 'radius (0 = straight, + = right)'], seg), zones: table(T.zones.columns, []), blocks: table(['s', 'place on the first stage', 'mirrored'], BLOCKS.map(b => b.slice(0, 3))) };
writePack(path.join(OUT, 'track.pack'), meta, { x: [f32(ROAD.x), [n]], y: [f32(ROAD.y), [n]], z: [f32(ROAD.z), [n]], head: [f32(ROAD.head), [n]], k: [f32(ROAD.k), [n]], bank: [f32(ROAD.bank), [n]], edgeL: [eL, [n]], edgeR: [eR, [n]], open: [f32(Array.from({ length: n }, (_, i) => tab(OPEN, at(i)))), [n]], line_d: [lineD, [n]], line_v: [lineV, [n]], h_road: [hRoad, [road.ns, road.nd]], h_land: [hLand, [land.ns, land.nd]], surf: [S, [surf.ns, surf.nd, 4]], solids: [solids, [things.length, 5]], sdmap: [M, [map.h, map.w, 2]] });
log(things.length, 'solid things');
