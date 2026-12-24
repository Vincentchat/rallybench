// The road of the climb as a line: bends, height, width, banking. Everything else is built around it.
import { clamp, mix, sst } from './lib.mjs';
const RAD = Math.PI / 180;

/** The road from piece to piece: [metres] = straight on; [radius, compass direction in degrees at the end of the bend, name of the hairpin]. The mountain rises to the east; the legs fan apart so that there is forest between them. */
const PLAN = [
  [92], [150, 6], [34], [105, 40], [46], [120, 14], [40],
  [13.2, 168, 'h1'], [46], [130, 183], [110, 165], [34],
  [11.2, 8, 'h2'], [48], [95, -7], [90, 13], [46],
  [14.6, 169, 'h3'], [62],
  [11.4, 9, 'h4'], [62], [260, 21], [58],
  [10.2, 177, 'h5'], [40], [150, 160], [160, 173], [26],
  [13.4, 16, 'h6'], [44], [115, 34], [42],
  [12.0, 186, 'h7'], [50], [170, 171], [28],
  [12.2, 24, 'h8'], [64], [210, 42], [56], [160, 20], [84],
];
const HEAD = 30;
/** The same as [length, radius (0 = straight, + = to the right), name]. */
export const SEG = (() => { let h = HEAD; return PLAN.map(([r, to, name]) => { if (to === undefined) return [r, 0]; const turn = to - h; h = to; return [r * Math.abs(turn) * RAD, r * Math.sign(turn), name]; }); })();
export const HEAD0 = HEAD * RAD, DS = .25;
/** Slope of the road: flat in the valley, 8 to 10 % on the legs, less in the hairpins, nearly level at the top. */
const GRADE = { valley: .022, leg: .092, hairpin: .052, top: .034 };

function build() {
  const fine = .05, L = Math.round(SEG.reduce((a, q) => a + q[0], 0) / DS) * DS, n = Math.round(L / fine) + 1, k0 = new Float64Array(n), at = [], pins = []; let s = 0; for (const [l, r, name] of SEG) { at.push([s, s + l, r, name]); if (name) pins.push({ name, s0: s, s1: s + l, r }); s += l; }
  let q = 0; for (let i = 0; i < n; i++) { const x = i * fine; while (q < at.length - 1 && x >= at[q][1]) q++; k0[i] = at[q][2] ? 1 / at[q][2] : 0; }
  // every bend begins and ends gently: over some 9 m in front of a hairpin, over 20 m elsewhere (two running means each)
  const soft = (a, w) => { const c = new Float64Array(n + 1); for (let i = 0; i < n; i++) c[i + 1] = c[i] + a[i]; const h = Math.round(w / fine / 2), o = new Float64Array(n); for (let i = 0; i < n; i++) { const p = Math.max(0, i - h), r = Math.min(n, i + h + 1); o[i] = (c[r] - c[p]) / (r - p); } return o; };
  const tight = k0.map(v => Math.abs(v) > 1 / 20 ? v : 0), wide = k0.map(v => Math.abs(v) > 1 / 20 ? 0 : v), a = soft(soft(tight, 6.5), 5), b = soft(soft(wide, 15), 12), k = a.map((v, i) => v + b[i]);
  const X = new Float64Array(n), Y = new Float64Array(n), H = new Float64Array(n), Z = new Float64Array(n); H[0] = HEAD0; for (let i = 1; i < n; i++) { H[i] = H[i - 1] + (k[i - 1] + k[i]) / 2 * fine; const h = (H[i] + H[i - 1]) / 2; X[i] = X[i - 1] + Math.sin(h) * fine; Y[i] = Y[i - 1] + Math.cos(h) * fine; }
  const near = x => { let m = 0; for (const p of pins) m = Math.max(m, sst(16, 2, Math.max(p.s0 - x, x - p.s1, 0))); return m; }, first = pins[0].s0, last = pins[pins.length - 1].s1;
  let g = new Float64Array(n); for (let i = 0; i < n; i++) { const x = i * fine, leg = mix(GRADE.leg * (1 + .10 * Math.sin(x / 37 + 1)), GRADE.hairpin, near(x)); g[i] = x < first ? mix(GRADE.valley, leg, sst(first - 190, first - 30, x)) : mix(leg, GRADE.top, sst(last + 20, last + 130, x)); }
  g = soft(soft(g, 18), 14); Z[0] = 2.6; for (let i = 1; i < n; i++) Z[i] = Z[i - 1] + (g[i] + g[i - 1]) / 2 * fine;
  const N = Math.round(L / DS) + 1, st = Math.round(DS / fine), pick = v => Float64Array.from({ length: N }, (_, i) => v[Math.min(i * st, n - 1)]);
  const K = pick(k), bank = K.map((_, i) => { let m = 0, c = 0; for (let j = Math.max(0, i - 24); j <= Math.min(N - 1, i + 24); j++) { m += K[j]; c++; } return clamp(m / c * .62, -.062, .062); });
  return { length: L, n: N, x: pick(X), y: pick(Y), z: pick(Z), head: pick(H), k: K, bank, pins, start: 60, finish: last + 206 };
}
export const ROAD = build();
/** Wider in the hairpins, mostly on the inside: factor on every distance from the centre line, by the side (1 = right, -1 = left). */
export function widen(s, side) { let w = 1; for (const p of ROAD.pins) { const e = sst(17, 1, Math.max(p.s0 - s, s - p.s1, 0)); w += e * (Math.sign(p.r) === side ? .30 : .12); } return w; }

const cell = (a, s) => { const f = clamp(s / DS, 0, ROAD.n - 1.000001), i = Math.floor(f); return a[i] + (a[i + 1] - a[i]) * (f - i); };
export const zAt = s => cell(ROAD.z, s), headAt = s => cell(ROAD.head, s), kAt = s => cell(ROAD.k, s), bankAt = s => cell(ROAD.bank, s);
/** Place in the world. In front of the beginning and behind the end the road goes straight on. */
export function xy(s, d = 0) { const h = headAt(s); let x = cell(ROAD.x, s), y = cell(ROAD.y, s); const o = s < 0 ? s : s > ROAD.length ? s - ROAD.length : 0; x += Math.sin(h) * o; y += Math.cos(h) * o; return [x + Math.cos(h) * d, y - Math.sin(h) * d]; }

// ---------------------------------------------------------------- the nearest place of the road
const G = 8, box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }; for (let i = 0; i < ROAD.n; i++) { box.x0 = Math.min(box.x0, ROAD.x[i]); box.x1 = Math.max(box.x1, ROAD.x[i]); box.y0 = Math.min(box.y0, ROAD.y[i]); box.y1 = Math.max(box.y1, ROAD.y[i]); }
export const BOX = box; const cells = new Map(), key = (i, j) => i * 4096 + j; for (let i = 0; i < ROAD.n; i++) { const q = key(Math.floor(ROAD.x[i] / G) + 512, Math.floor(ROAD.y[i] / G) + 512); let l = cells.get(q); if (!l) cells.set(q, l = []); l.push(i); }
/** [s, d, distance] of the nearest place, null when it is farther than `reach` metres. not = [s0, s1] leaves a part of the road out. */
export function nearest(x, y, reach = 60, not = null) {
  const ci = Math.floor(x / G) + 512, cj = Math.floor(y / G) + 512, R = Math.ceil(reach / G); let best = reach * reach, bi = -1;
  const look = (i, j) => { const l = cells.get(key(i, j)); if (l) for (const q of l) { if (not && q * DS > not[0] && q * DS < not[1]) continue; const dx = x - ROAD.x[q], dy = y - ROAD.y[q], e = dx * dx + dy * dy; if (e < best) { best = e; bi = q; } } };
  for (let r = 0; r <= R; r++) { if (bi >= 0 && r > 1 && ((r - 1) * G) ** 2 > best) break; if (!r) { look(ci, cj); continue; } for (let i = -r; i <= r; i++) { look(ci + i, cj - r); look(ci + i, cj + r); } for (let j = 1 - r; j < r; j++) { look(ci - r, cj + j); look(ci + r, cj + j); } }
  if (bi < 0) return null; let s = bi * DS; for (let it = 0; it < 4; it++) { const h = headAt(s), [px, py] = xy(s), along = (x - px) * Math.sin(h) + (y - py) * Math.cos(h), d = (x - px) * Math.cos(h) - (y - py) * Math.sin(h); s = clamp(s + clamp(along / Math.max(1 - d * kAt(s), .3), -.2, .2), 0, ROAD.length); }
  const h = headAt(s), [px, py] = xy(s), dx = x - px, dy = y - py, d = dx * Math.cos(h) - dy * Math.sin(h), l = Math.hypot(dx, dy); return [s, Math.abs(d) < l - .05 ? Math.sign(d || 1) * l : d, l];
}
