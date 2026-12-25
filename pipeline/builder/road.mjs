// The road of the stage that is made. Everything else is built around it.
import { RECIPE, clamp, sst } from './lib.mjs'; import { DS, NARROW, roadOf } from './line.mjs';
if (!RECIPE) throw new Error('Which stage? Add stage=NAME, or use: npm run stage NAME');
export { DS }; export const ROAD = roadOf(RECIPE), BOX = ROAD.box, LOOP = !!ROAD.loop;
/** Metres that each side of the road has more than the first stage. */
export const MORE = RECIPE.road.width ? RECIPE.road.width / 2 - NARROW : 0;
/** On a circuit the place s of any lap, as a place of the first one. */
export const lap = LOOP ? s => s - ROAD.length * Math.floor(s / ROAD.length) : s => s;
/** Metres along the road from a to b, on a circuit the short way. */
export const between = LOOP ? (a, b) => { const e = lap(b - a); return e > ROAD.length / 2 ? e - ROAD.length : e; } : (a, b) => b - a;
/** Wider in the hairpins, mostly on the inside: factor on every distance from the centre line, by the side (1 = right, -1 = left). */
export function widen(s, side) { let w = MORE ? 1 + MORE / NARROW : 1; if (LOOP) s = lap(s); for (const p of ROAD.pins) { const e = sst(17, 1, Math.max(p.s0 - s, s - p.s1, 0)); w += e * (Math.sign(p.r) === side ? .30 : .12); } return w; }

const cell = (a, s) => { if (LOOP) s = lap(s); const f = clamp(s / DS, 0, ROAD.n - 1.000001), i = Math.floor(f); return a[i] + (a[i + 1] - a[i]) * (f - i); };
export const zAt = s => cell(ROAD.z, s), headAt = s => cell(ROAD.head, s) + (LOOP ? Math.floor(s / ROAD.length) * (ROAD.head[ROAD.n - 1] - ROAD.head[0]) : 0), kAt = s => cell(ROAD.k, s), bankAt = s => cell(ROAD.bank, s);
/** Place in the world. In front of the beginning and behind the end the road goes straight on. */
export function xy(s, d = 0) { const h = headAt(s); let x = cell(ROAD.x, s), y = cell(ROAD.y, s); const o = LOOP ? 0 : s < 0 ? s : s > ROAD.length ? s - ROAD.length : 0; x += Math.sin(h) * o; y += Math.cos(h) * o; return [x + Math.cos(h) * d, y - Math.sin(h) * d]; }

// ---------------------------------------------------------------- the nearest place of the road
const G = 8, cells = new Map(), key = (i, j) => i * 4096 + j; for (let i = 0; i < ROAD.n; i++) { const q = key(Math.floor(ROAD.x[i] / G) + 512, Math.floor(ROAD.y[i] / G) + 512); let l = cells.get(q); if (!l) cells.set(q, l = []); l.push(i); }
/** [s, d, distance] of the nearest place, null when it is farther than `reach` metres. not = [s0, s1] leaves a part of the road out. */
export function nearest(x, y, reach = 60, not = null) {
  const ci = Math.floor(x / G) + 512, cj = Math.floor(y / G) + 512, R = Math.ceil(reach / G); let best = reach * reach, bi = -1;
  const look = (i, j) => { const l = cells.get(key(i, j)); if (l) for (const q of l) { if (not && q * DS > not[0] && q * DS < not[1]) continue; const dx = x - ROAD.x[q], dy = y - ROAD.y[q], e = dx * dx + dy * dy; if (e < best) { best = e; bi = q; } } };
  for (let r = 0; r <= R; r++) { if (bi >= 0 && r > 1 && ((r - 1) * G) ** 2 > best) break; if (!r) { look(ci, cj); continue; } for (let i = -r; i <= r; i++) { look(ci + i, cj - r); look(ci + i, cj + r); } for (let j = 1 - r; j < r; j++) { look(ci - r, cj + j); look(ci + r, cj + j); } }
  if (bi < 0) return null; let s = bi * DS; for (let it = 0; it < 4; it++) { const h = headAt(s), [px, py] = xy(s), along = (x - px) * Math.sin(h) + (y - py) * Math.cos(h), d = (x - px) * Math.cos(h) - (y - py) * Math.sin(h); s += clamp(along / Math.max(1 - d * kAt(s), .3), -.2, .2); s = LOOP ? lap(s) : clamp(s, 0, ROAD.length); }
  const h = headAt(s), [px, py] = xy(s), dx = x - px, dy = y - py, d = dx * Math.cos(h) - dy * Math.sin(h), l = Math.hypot(dx, dy); return [s, Math.abs(d) < l - .05 ? Math.sign(d || 1) * l : d, l];
}
