// The ground of the climb: a mountain side with the road cut into it, as a function of the place in the world.
//   node --experimental-strip-types pipeline/climb/terrain.mjs      builds the grid once (build/climb/ground.f32)
// The fine detail of the road (ruts, cracked edges, ditch, puddles, dirt) comes from the first stage: every 40 m of the climb use the stretch of it that leans the same way.
import fs from 'node:fs'; import path from 'node:path'; import { Track } from '../../src/world/track.ts';
import { BUILD, bilinear, clamp, fbm, load, log, mix, noise, pack, save, saveJson, sst, table } from './lib.mjs';
import { BOX, DS, ROAD, bankAt, headAt, nearest, widen, xy, zAt } from './road.mjs';

export const OLD = await Track.from(pack('stage/track.pack')), OLDC = (() => { const c = OLD.sample(0); return s => OLD.sample(s, c); })();
/** Half width of the tarmac of the first stage, which all widths go back to. */
export const EDGE = 2.45;

// ---------------------------------------------------------------- which stretch of the first stage lends its surface
const BLOCK = 40, FADE = 8;
/** [begin on the climb, place of that on the first stage, 1 or -1 = left and right swapped] */
export const BLOCKS = (() => {
  const n = Math.ceil(ROAD.length / BLOCK), used = new Float64Array(1610), out = []; let last = null;
  for (let b = 0; b < n; b++) {
    const s0 = b * BLOCK; let best = null;
    for (let o = 12; o + BLOCK + FADE < 1592; o += 4) { if (o + BLOCK + FADE > 1215 && o < 1262) continue; for (const m of [1, -1]) {     // not the jump
      let e = 0, u = 0; for (let q = 0; q <= BLOCK; q += 4) { e += Math.abs(bankAt(s0 + q) - m * OLDC(o + q).bank); u += used[o + q]; } e /= 11; u /= 11; const goesOn = last && last[1] + BLOCK === o && last[2] === m;
      const cost = e + .012 * u + (goesOn ? -.008 : 0) + (m < 0 ? .002 : 0); if (!best || cost < best[3]) best = [s0, o, m, cost];
    } }
    for (let q = -8; q <= BLOCK + 8; q++) used[best[1] + q]++; out.push(best); last = best;
  } return out;
})();
/** Calls f(weight, s on the first stage, d on the first stage, 1 or -1) for the one or two stretches that cover the place s, d of the climb. */
export function lent(s, d, f) {
  s = clamp(s, 0, ROAD.length - .001); const b = Math.floor(s / BLOCK), q = s - b * BLOCK, side = d < 0 ? -1 : 1, w = widen(s, side), lim = EDGE * w, o = Math.abs(d) <= lim ? d / w : d - side * (lim - EDGE), B = BLOCKS[b], P = BLOCKS[b - 1];
  if (P && q < FADE && !(P[1] + BLOCK === B[1] && P[2] === B[2])) { const k = sst(0, FADE, q); f(k, B[1] + q, o * B[2], B[2]); f(1 - k, P[1] + BLOCK + q, o * P[2], P[2]); } else f(1, B[1] + q, o * B[2], B[2]);
}
/** Half width of the tarmac on one side. */
export const edgeAt = (s, side) => { let e = 0; lent(s, side * .01, (w, o, _, m) => { const c = OLDC(o); e += w * (side * m > 0 ? c.edgeR : c.edgeL); }); return e * widen(s, side); };
/** Height of the road and of its verges above the centre line (|d| up to 6 m or so). */
export function profile(s, d) {
  let h = 0; lent(s, d, (w, o, e, m) => { h += w * (OLD.height(o, e) - OLD.profile(o) + OLDC(o).bank * clamp(e, -2.9, 2.9)); }); const lim = 2.9 + EDGE * (widen(s, Math.sign(d) || 1) - 1); return h - bankAt(s) * clamp(d, -lim, lim);
}

// ---------------------------------------------------------------- the mountain
/** Height by the distance to the east; the valley floor in the west, a second, lower ridge behind it. */
const RISE = [[-1500, 74], [-1150, 92], [-800, 66], [-520, 22], [-330, 4], [-200, -1], [-80, 0], [0, 2], [70, 6], [130, 12], [190, 24], [270, 43], [365, 70], [440, 91], [510, 107], [580, 117], [640, 123], [720, 132], [820, 146], [960, 160], [1200, 172], [2000, 176]];
const rise = x => { let v = 0; for (let k = -3; k <= 3; k++) v += table(RISE, x + k * 14); return v / 7; };
/** The mountain without the road. */
export const mountain = (x, y) => { const a = 34 * fbm(x / 420 + 3.1, y / 420, 5, 2), far = sst(120, 420, Math.max(BOX.x0 - x, x - BOX.x1, BOX.y0 - y, y - BOX.y1, 0)); return rise(x + a * .8 + 60 * far * noise(y / 260, 7.7, 9)) + far * 22 * fbm(x / 300, y / 300, 77, 3); };
export const GRID = { step: .5, margin: 190 }; GRID.x0 = Math.floor(BOX.x0 - GRID.margin); GRID.y0 = Math.floor(BOX.y0 - GRID.margin); GRID.w = Math.ceil((BOX.x1 + GRID.margin - GRID.x0) / GRID.step) + 1; GRID.h = Math.ceil((BOX.y1 + GRID.margin - GRID.y0) / GRID.step) + 1;

const PTS = []; for (let s = 0; s <= ROAD.length; s += 2) { const [x, y] = xy(s); PTS.push({ s, x, y, z: zAt(s) }); } for (const o of [-1, 1]) for (let q = 4; q <= 120; q += 4) { const s = o < 0 ? -q : ROAD.length + q, [x, y] = xy(s); PTS.push({ s, x, y, z: o < 0 ? zAt(0) - q * .022 : zAt(ROAD.length) + q * .034 }); }
/** The mountain bent so that it passes through the road (coarse grid of 4 m, then smooth in between). */
function natural() {
  const st = 4, w = Math.ceil((GRID.w - 1) * GRID.step / st) + 2, h = Math.ceil((GRID.h - 1) * GRID.step / st) + 2, a = new Float32Array(w * h), P = PTS.filter((_, i) => i % 2 === 0).map(p => ({ ...p, r: p.z - mountain(p.x, p.y) }));
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const x = GRID.x0 + i * st, y = GRID.y0 + j * st; let sw = 2e-6, sr = 0; for (const p of P) { const e = (x - p.x) ** 2 + (y - p.y) ** 2, q = 1 / (e + 30) ** 1.6; sw += q; sr += q * p.r; } a[j * w + i] = mountain(x, y) + sr / sw; }
  const cub = (p, q, r, s, t) => q + .5 * t * (r - p + t * (2 * p - 5 * q + 4 * r - s + t * (3 * (q - r) + s - p)));
  return (x, y) => { const u = clamp((x - GRID.x0) / st, 1, w - 2.001), v = clamp((y - GRID.y0) / st, 1, h - 2.001), i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, R = k => { const o = (j + k) * w + i; return cub(a[o - 1], a[o], a[o + 1], a[o + 2] ?? a[o + 1], f); }; return cub(R(-1), R(0), R(1), R(2), g); };
}
/** Share of a side that falls away from the road: there the verge ends early and the fill begins; on the other side lies the ditch and then the bank that was cut into the mountain. */
let DROP = null; const dropAt = (s, side) => { const f = clamp(s / 2, 0, DROP[0].length - 1.001), i = Math.floor(f), a = DROP[side < 0 ? 0 : 1]; return a[i] + (a[i + 1] - a[i]) * (f - i); };
export const drop = dropAt;
/** Distance from the centre line where the shape of the road ends. */
export const shoulder = (s, side) => EDGE * widen(s, side) + mix(1.95, 1.0, dropAt(s, side));

let G = null;
function build() {
  const N = natural(), { w, h, step, x0, y0 } = GRID; log('mountain'); const n = Math.floor(ROAD.length / 2) + 1; DROP = [new Float32Array(n), new Float32Array(n)];
  for (let i = 0; i < n; i++) for (const k of [0, 1]) { const side = k ? 1 : -1, s = i * 2, [x, y] = xy(s, side * 9); DROP[k][i] = sst(.2, 1.6, zAt(s) - N(x, y)); }
  for (const a of DROP) { const c = a.slice(); for (let i = 0; i < n; i++) { let m = 0, q = 0; for (let j = Math.max(0, i - 5); j <= Math.min(n - 1, i + 5); j++) { m += c[j]; q++; } a[i] = m / q; } }
  const R = 46, cell = new Map(); for (const p of PTS) { p.h = clamp(p.s, 0, ROAD.length); const a = headAt(p.h); p.cx = Math.cos(a); p.cy = -Math.sin(a); p.sh = [shoulder(p.h, -1), shoulder(p.h, 1)]; const k = Math.floor(p.x / R) * 1000 + Math.floor(p.y / R); if (!cell.has(k)) cell.set(k, []); cell.get(k).push(p); }
  G = new Float32Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = x0 + i * step, y = y0 + j * step, ci = Math.floor(x / R), cj = Math.floor(y / R); let near = 1e9, U = 1e9, L = -1e9;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const l = cell.get((ci + a) * 1000 + cj + b); if (l) for (const p of l) { const dx = x - p.x, dy = y - p.y, e = Math.sqrt(dx * dx + dy * dy); if (e > R) continue; near = Math.min(near, e); const t = Math.max(e - p.sh[dx * p.cx + dy * p.cy < 0 ? 0 : 1], 0); U = Math.min(U, p.z + .1 + t * (.80 + .02 * t)); L = Math.max(L, p.z - .16 - t * (.60 + .012 * t)); } }
    const rough = sst(5, 26, near), wild = sst(20, R, near); let v = N(x, y) + rough * (.42 * noise(x / 4.2, y / 4.2, 21) + .8 * fbm(x / 15, y / 15, 22, 2)) + wild * 3.4 * fbm(x / 62, y / 62, 23, 2) + sst(6, 12, near) * .10 * noise(x / 1.3, y / 1.3, 24);
    // rock steps in the wild parts of the slope
    const st = sst(18, 40, near) * sst(.1, .5, fbm(x / 70 + 9, y / 70, 31, 2)); if (st > 0) { const q = v / 3.2, f = q - Math.floor(q); v = mix(v, 3.2 * (Math.floor(q) + sst(.28, .72, f)), st * .55); }
    if (near < R) { const k = .7, softMin = (a, b) => { const e = clamp(.5 + .5 * (b - a) / k, 0, 1); return mix(b, a, e) - k * e * (1 - e); }; v = softMin(v, Math.max(U, L)); v = -softMin(-v, -L); }
    G[j * w + i] = v;
  }
  save('ground.f32', G); save('drop0.f32', DROP[0]); save('drop1.f32', DROP[1]); log('ground', w, 'x', h);
}
const file = path.join(BUILD, 'ground.f32'); if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename || !fs.existsSync(file)) build(); else { G = load('ground.f32'); DROP = [load('drop0.f32'), load('drop1.f32')]; }

/** Height of the ground at a place of the world; `at` = nearest(x, y) when it is known already. */
export function ground(x, y, at) {
  const v = bilinear(G, GRID.w, GRID.h, (x - GRID.x0) / GRID.step, (y - GRID.y0) / GRID.step); at ??= nearest(x, y, 9); if (!at || at[2] > 8) return v;
  const side = at[1] < 0 ? -1 : 1, sh = shoulder(at[0], side), a = Math.abs(at[1]), k = 1 - sst(sh - .45, sh + .75, a); return k <= 0 ? v : mix(v, zAt(at[0]) + profile(at[0], at[1]), k);
}
/** Slope of the ground: [dz/dx, dz/dy]. */
export function slope(x, y, e = .5) { return [(ground(x + e, y) - ground(x - e, y)) / (2 * e), (ground(x, y + e) - ground(x, y - e)) / (2 * e)]; }
/** Far away, where the grid ends, the mountain goes on. */
export function wide(x, y) { const e = Math.min(x - GRID.x0, GRID.x0 + (GRID.w - 1) * GRID.step - x, y - GRID.y0, GRID.y0 + (GRID.h - 1) * GRID.step - y); return e > 1 ? ground(x, y) : mountain(x, y); }
if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) saveJson('blocks.json', BLOCKS);
