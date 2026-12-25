// road.pack: the mesh of the road. Every row of points is a row of the first stage's road, laid across the new centre line: the same cracks, repairs, ragged edges and puddles (docs/road.md has the format).
//   node --experimental-strip-types pipeline/builder/roadmesh.mjs stage=NAME      after track.mjs
import path from 'node:path'; import { OUT, clamp, log, oct, pack, snorm, sst, writePack } from './lib.mjs';
import { LOOP, MORE, ROAD, headAt, lap, widen, xy, zAt } from './road.mjs'; import { BLOCKS, EDGE, OLD, ground, inward } from './terrain.mjs';

const old = pack('stage/road.pack'), M = old.meta, vb = await old.bytes('vb'), ib = await old.get('ib'), chunks = await old.get('chunks'), V = new DataView(vb.buffer, vb.byteOffset), C = M.cols, R = M.rows, STEP = M.chunk / (R - 1), track = pack('track.pack', OUT), lineD = await track.get('line_d'), DS = track.meta.ds;
if (C % 2 === 0) throw new Error('no column in the middle');
const NA = 12;   // d, height above the ground of the first stage, water, over, patch, dirt, cracks, needles, moss, fat, one free, one free
/** Row k (every 12 cm) of the first stage. */
const oldRow = (k, out) => { k = clamp(k, 0, chunks.length / 8 * (R - 1)); const c = Math.min(Math.floor(k / (R - 1)), chunks.length / 8 - 1), r = k - c * (R - 1), oz = chunks[c * 8 + 2]; for (let j = 0; j < C; j++) { const p = ((c * R + r) * C + j) * 36, d = V.getFloat32(p + 12, true), s = V.getFloat32(p + 16, true), o = j * NA; out[o] = d; out[o + 1] = oz + V.getInt16(p + 4, true) / 4096 - OLD.height(s, d); out[o + 2] = V.getInt16(p + 20, true) / 32767 * .08; out[o + 3] = V.getInt16(p + 22, true) / 32767 * 4; out[o + 4] = V.getInt16(p + 24, true) / 32767 * 4; for (let q = 0; q < 4; q++) out[o + 5 + q] = V.getUint8(p + 28 + q) / 255; out[o + 9] = V.getUint8(p + 32) / 255; } return out; };
const cache = new Map(), row = k => { let r = cache.get(k); if (!r) { if (cache.size > 400) cache.clear(); cache.set(k, r = oldRow(k, new Float64Array(C * NA))); } return r; };
/** What lies across the road at the place s of the first stage, seen from the other side when m = -1; added to `out` with the weight w. */
function add(s, m, w, out) { const f = s / STEP, k = Math.floor(f), u = f - k, a = row(k), b = row(k + 1); for (let j = 0; j < C; j++) { const o = j * NA, p = (m > 0 ? j : C - 1 - j) * NA; for (let q = 0; q < NA; q++) { const v = a[p + q] * (1 - u) + b[p + q] * u; out[o + q] += w * (q === 0 ? m * v : v); } } }
const dry = s => { const g = Math.abs(zAt(s + 5) - zAt(s - 5)) / 10; return 1 - .58 * sst(.03, .075, g); };

/** Of a wide road only the borders keep their points, KEEP on each side; those between them stand evenly over the tarmac and take what lies at the place of the first stage that the ground is taken from (inward() in terrain.mjs). w = widen() of both sides. */
const KEEP = 29, HALF = EDGE + MORE; function broad(T, w) {
  const D = new Float64Array(C), out = T.slice(), put = j => { const e = T[j * NA], side = e < 0 ? -1 : 1, lim = EDGE * w[side < 0 ? 0 : 1], a = Math.abs(e); D[j] = side * (a <= EDGE ? (a + MORE) * lim / HALF : a + lim - EDGE); }; for (let j = 0; j < KEEP; j++) { put(j); put(C - 1 - j); }
  const a = KEEP - 1, b = C - KEEP; for (let j = a + 1, k = 0; j < b; j++) { const d = D[j] = D[a] + (D[b] - D[a]) * (j - a) / (b - a), side = d < 0 ? -1 : 1, lim = EDGE * w[side < 0 ? 0 : 1], e = side * inward(Math.abs(d) * HALF / lim); for (k = 0; k < C - 2 && T[(k + 1) * NA] < e; k++); const p = k * NA, u = clamp((e - T[p]) / Math.max(T[p + NA] - T[p], 1e-6), 0, 1); for (let q = 1; q < NA; q++) out[j * NA + q] = T[p + q] * (1 - u) + T[p + NA + q] * u; out[j * NA + 3] = -Math.min(lim - Math.abs(d), 4); }
  T.set(out); return D;
}

const N = Math.ceil(ROAD.length / M.chunk), rows = N * (R - 1) + 1, P = new Float64Array((rows + 2) * C * 3), A = new Float32Array(rows * C * NA), D = new Float32Array(rows * C);
for (let i = -1; i <= rows; i++) {
  const s = i * STEP, at = LOOP ? lap(s) : clamp(s, 0, ROAD.length - .01), b = Math.floor(at / 40), q = at - b * 40, B = BLOCKS[b], L = BLOCKS[LOOP && !b ? BLOCKS.length - 1 : b - 1], T = new Float64Array(C * NA); if (L && q < 8 && !(L[1] + 40 === B[1] && L[2] === B[2])) { const k = sst(0, 8, q); add(B[1] + q, B[2], k, T); add(L[1] + 40 + q, L[2], 1 - k, T); } else add(B[1] + q, B[2], 1, T);
  const w = [widen(at, -1), widen(at, 1)], wide = MORE ? broad(T, w) : null; for (let j = 0; j < C; j++) {
    const o = j * NA, e = T[o], g = w[e < 0 ? 0 : 1], d = wide ? wide[j] : Math.abs(e) <= EDGE ? e * g : e + Math.sign(e) * EDGE * (g - 1), [x, y] = xy(s, d), p = ((i + 1) * C + j) * 3; P[p] = x; P[p + 1] = y; P[p + 2] = ground(x, y, [at, d, Math.abs(d)]) + clamp(T[o + 1], -.2, .05); if (s < 0 || s > ROAD.length) P[p + 2] += 0;
    if (i >= 0 && i < rows) { D[i * C + j] = d; const film = Math.min(T[o + 2], .0022); T[o + 2] = film + (T[o + 2] - film) * dry(at); A.set(T.subarray(o, o + NA), (i * C + j) * NA); }
  }
} log('rows', rows);

// a wide road does not fit into the numbers of the first stage: 1/2048 m instead of 1/4096, and up to 8 m from the middle to the driven line instead of 4. The shader reads both from the piece (road.wgsl), 0 = as on the first stage
const FINE = MORE ? 2048 : 4096, LINE = MORE ? 8 : 4, OWN = MORE ? [32767 / FINE, LINE] : [0, 0];
const n = N * R * C, buf = new ArrayBuffer(n * 36), W = new DataView(buf), box = new Float32Array(N * 8); let most = 0;
for (let c = 0; c < N; c++) {
  const mid = xy((c + .5) * M.chunk), oz = zAt((c + .5) * M.chunk), O = [Math.round(mid[0] * 16) / 16, Math.round(mid[1] * 16) / 16, Math.round(oz * 16) / 16]; let r2 = 0;
  for (let r = 0; r < R; r++) for (let j = 0; j < C; j++) {
    const i = c * (R - 1) + r, g = (i + 1) * C + j, at = k => k * 3, p = at(g), a = at(g + (j < C - 1 ? 1 : 0)), b = at(g - (j > 0 ? 1 : 0)), u = at(g + C), v = at(g - C), ax = P[a] - P[b], ay = P[a + 1] - P[b + 1], az = P[a + 2] - P[b + 2], bx = P[u] - P[v], by = P[u + 1] - P[v + 1], bz = P[u + 2] - P[v + 2];
    let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; if (nz < .2) { nx = ny = 0; nz = 1; }
    const o = ((c * R + r) * C + j) * 36, X = P[p] - O[0], Y = P[p + 1] - O[1], Z = P[p + 2] - O[2], e = oct(nx, ny, nz), T = A.subarray((i * C + j) * NA, (i * C + j) * NA + NA), s = i * STEP; most = Math.max(most, Math.abs(X), Math.abs(Y), Math.abs(Z)); r2 = Math.max(r2, X * X + Y * Y + Z * Z);
    [X, Y, Z].forEach((q, k) => W.setInt16(o + 2 * k, clamp(Math.round(q * FINE), -32767, 32767), true)); W.setInt16(o + 8, snorm(e[0], 16), true); W.setInt16(o + 10, snorm(e[1], 16), true); W.setFloat32(o + 12, D[i * C + j], true); W.setFloat32(o + 16, s, true);
    const f = clamp(s / DS, 0, lineD.length - 1.001), k = Math.floor(f), line = lineD[k] + (lineD[k + 1] - lineD[k]) * (f - k); W.setInt16(o + 20, snorm(T[2] / .08, 16), true); W.setInt16(o + 22, snorm(T[3] / 4, 16), true); W.setInt16(o + 24, snorm(T[4] / 4, 16), true); W.setInt16(o + 26, snorm(line * .85 / LINE, 16), true);
    for (let q = 0; q < 4; q++) W.setUint8(o + 28 + q, Math.round(clamp(T[5 + q], 0, 1) * 255)); W.setUint8(o + 32, Math.round(clamp(T[9], 0, 1) * 255)); let h = headAt(s); h = Math.atan2(Math.sin(h), Math.cos(h)); W.setInt16(o + 34, snorm(h / Math.PI, 16), true);
  }
  box.set([...O, c * M.chunk, (c + 1) * M.chunk, Math.sqrt(r2) + .05, ...OWN], c * 8);
}
if (most > 32700 / FINE) throw new Error('a piece of road is too large: ' + most); log(N, 'pieces, farthest point', most.toFixed(2), 'm');
writePack(path.join(OUT, 'road.pack'), { ...M, ...(MORE && { scale: 32767 / FINE }), length: N * M.chunk }, { vb: [new Uint8Array(buf), [n, 36], 'vertex'], ib: [ib, [ib.length], 'index'], chunks: [box, [N, 8]] });
