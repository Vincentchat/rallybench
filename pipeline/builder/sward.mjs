// The map of the small plants: how high they stand, how much leaf there is, which colour they show from above. A part of meadow.pack, made by meadow.mjs out of the plants that really stand there.
// Plants and ground read the same numbers in the game (src/render/wgsl/sward.wgsl): deep in the grass it gets dark (docs/nature.md 8b), and where the plants end the ground goes on in their colour (8c, 4).
//
// 1 m from place to place, over the same part of the world as the light (mapOf in line.mjs), rows from the north. Two pictures of four bytes:
//   0   height / 2 m, leaf / 8, leaf of our own plants alone / 8, leaf as it looks from afar / 8          leaf = m² of leaf over a m² of ground
//   1   colour (square root), share of the light that comes through the leaves
// Height is not the longest blade: a carpet is dense below and thin above, and its leaf is counted as (1 - z / height)² from the top down. For that the height has to be three times that of the middle of all leaves.
import fs from 'node:fs'; import path from 'node:path';
import { bilinear, clamp, fbm, log, mix, sst } from './lib.mjs'; import { clearing, inside } from './clearings.mjs'; import { mapOf } from './line.mjs'; import { MORE, ROAD, nearest } from './road.mjs';
export const HIGH = 2, LEAF = 8;
const MEANS = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, '../veg/means.json'), 'utf8')), BLUR = .8;

/** lists = [{ inst: Uint32Array of four words per plant, names of the shapes, own: is it one of our own plants, skip(i) }] */
export function swardMap(lists) {
  const M = mapOf(ROAD), w = M.x1 - M.x0, h = M.y1 - M.y0, n = w * h, all = Array.from({ length: 9 }, () => new Float32Array(n)); let count = 0;   // leaf, leaf of our own, leaf x height, r, g, b, through (each x leaf seen), leaf seen from above, leaf with the moss: it lies on the ground, so it has a colour but shades nothing
  for (const { inst, names, own, skip } of lists) {
    const F = new Float32Array(inst.buffer, inst.byteOffset, inst.length), kinds = names.map(k => MEANS[k] ?? null), flat = names.map(k => /^moss/.test(k)); for (let i = 0; i < inst.length; i += 4) {
      const kind = inst[i + 3] >>> 24, q = kinds[kind]; if (!q || skip?.(i / 4)) continue; const s = (inst[i + 3] >>> 8 & 255) * .01, u = F[i] - M.x0 - .5, v = M.y1 - F[i + 1] - .5, a = Math.floor(u), b = Math.floor(v); if (!s || a < 1 || b < 1 || a > w - 3 || b > h - 3) continue; count++;
      const leaf = q.area * s * s, up = q.up * s, seen = leaf * (.15 + up), f = u - a, g = v - b; for (const [k, t] of [[b * w + a, (1 - f) * (1 - g)], [b * w + a + 1, f * (1 - g)], [(b + 1) * w + a, (1 - f) * g], [(b + 1) * w + a + 1, f * g]]) { all[8][k] += leaf * t; if (!flat[kind]) { all[0][k] += leaf * t; if (own) all[1][k] += leaf * t; all[2][k] += leaf * up * t; } for (let m = 0; m < 3; m++) all[3 + m][k] += seen * q.color[m] * t; all[6][k] += seen * q.through * t; all[7][k] += seen * t; }
    }
  }
  const blur = (src, sigma) => { const R = Math.ceil(sigma * 2.5), K = Array.from({ length: 2 * R + 1 }, (_, i) => Math.exp(-((i - R) ** 2) / (2 * sigma * sigma))), S = K.reduce((a, b) => a + b); let a = src; for (const step of [1, w]) { const o = new Float32Array(n), m = step === 1 ? w : h; for (let l = 0; l < (step === 1 ? h : w); l++) for (let i = 0; i < m; i++) { let t = 0; for (let j = -R; j <= R; j++) { const e = i + j; if (e >= 0 && e < m) t += K[j + R] * a[step === 1 ? l * w + e : e * w + l]; } o[step === 1 ? l * w + i : i * w + l] = t / S; } a = o; } return a; };
  const near = all.map(a => blur(a, BLUR)), around = all.map(a => blur(a, 5));

  // ---- behind the plants the wood goes on without any: 34 m from the road, in the clearings 58 m. From afar there is the same there as in front of it, on average, in patches
  const GW = Math.ceil(w / 4) + 2, GH = Math.ceil(h / 4) + 2, away = new Float32Array(GW * GH), open = new Float32Array(GW * GH); for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) { const x = M.x0 + 4 * i, y = M.y1 - 4 * j; away[j * GW + i] = (nearest(x, y, 80 + MORE)?.[2] ?? 80 + MORE) - MORE; open[j * GW + i] = Math.max(clearing(x, y), inside(x, y)); }
  const mean = [new Float64Array(10), new Float64Array(10)]; for (let j = 0; j < h; j += 2) for (let i = 0; i < w; i += 2) { const d = bilinear(away, GW, GH, (i + .5) / 4, (j + .5) / 4), o = bilinear(open, GW, GH, (i + .5) / 4, (j + .5) / 4), k = d < 12 || d > (o > .7 ? 38 : 26) ? -1 : o > .7 ? 1 : o < .1 ? 0 : -1; if (k < 0) continue; for (let m = 0; m < 9; m++) mean[k][m] += near[m][j * w + i]; mean[k][9]++; }
  for (const q of mean) for (let m = 0; m < 9; m++) q[m] /= Math.max(q[9], 1); if (!mean[1][9]) mean[1] = mean[0]; log('leaf over a m²: in the wood', mean[0][0].toFixed(2), 'in the clearings', mean[1][0].toFixed(2));

  const out = new Uint8Array(n * 8), byte = x => Math.round(clamp(x, 0, 1) * 255), sum = [0, 0, 0, 0]; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const k = j * w + i, d = bilinear(away, GW, GH, (i + .5) / 4, (j + .5) / 4), o = bilinear(open, GW, GH, (i + .5) / 4, (j + .5) / 4), v = mix(sst(22, 34, d), sst(40, 58, d), sst(.2, .7, o)), rim = Math.min(i, j, w - 1 - i, h - 1 - j) < 1, x = M.x0 + i, y = M.y1 - j, patch = clamp(1 + 1.1 * fbm(x / 9, y / 9, 811, 3), .2, 2), at = m => near[m][k] + v * patch * mix(mean[0][m], mean[1][m], o);
    const leaf = near[0][k], c = m => (at(m) + .03 * around[m][k]) / Math.max(at(7) + .03 * around[7][k], 1e-9), high = 3 * (near[2][k] + .03 * around[2][k]) / Math.max(near[0][k] + .03 * around[0][k], 1e-9), a = k * 4, b = (n + k) * 4;
    out[a] = byte(clamp(high, .06, HIGH) / HIGH); out[a + 1] = rim ? 0 : byte(leaf / LEAF); out[a + 2] = rim ? 0 : byte(near[1][k] / LEAF); out[a + 3] = byte(at(8) / LEAF); for (let m = 0; m < 3; m++) out[b + m] = byte(Math.sqrt(c(3 + m))); out[b + 3] = byte(c(6)); if (d > 4.5 && d < 9) { sum[0]++; sum[1] += leaf; sum[2] += near[1][k]; sum[3] += high; }
  }
  log(count, 'small plants in the map', w, 'x', h, '| beside the road:', (sum[1] / sum[0]).toFixed(2), 'm² of leaf over a m², our own', (sum[2] / sum[0]).toFixed(2), '| height', (sum[3] / sum[0]).toFixed(2), 'm'); return { data: out, w, h };
}
