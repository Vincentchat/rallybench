// One thread of light.mjs: light from the six sides at a list of places.
//   places   Float32 [n, 3] in the world
//   source   { closed, late } Float32 [w * h, 8, 3]: mean light over every cell of the wood at the seven heights and on its ground, what leaves and ground throw back
//   sun      Uint8 [w * h * LAYERS] how much of the evening's sun (or that of the light set) arrives there
//   throwBack { leaf, ground, leafSun, groundSun } colours; missing = the parts are written one by one [n, 8 parts, 6 sides, 3], else [n, 2 skies, 6 sides, 3]
//   open     Float32 [n] share of the upper sky that is seen, weighted for a level plate
import { workerData as D } from 'node:worker_threads'; import { brightSky, closedSky, follow, HEIGHTS, LAYER, LAYERS, rays, SUN } from './wood.mjs';
const { W, places, source, sun, out, open, part, parts, count, throwBack: R } = D, n = places.length / 3, dirs = rays(count), skies = [await closedSky(), await brightSky()], sky = dirs.map(d => [skies[0](d.v), skies[1](d.v)]), P = new Float64Array(24), hit = [0, 0], S = 24, share = SUN.light.map(c => c / Math.PI);
const at = Array.from({ length: LAYERS }, (_, k) => { const z = (k + .5) * LAYER; let i = 0; while (i < 5 && HEIGHTS[i + 1] < z) i++; return [i * 3, Math.min(1, Math.max(0, (z - HEIGHTS[i]) / (HEIGHTS[i + 1] - HEIGHTS[i])))]; });
const leaf = (k, a) => { const c = Math.floor(k / LAYERS), [i, f] = at[k - c * LAYERS], q = c * S + i, u = a * (1 - f), v = a * f, l = a * .5 * sun[k] / 255; for (let j = 0; j < 3; j++) { P[3 + j] += u * source.closed[q + j] + v * source.closed[q + 3 + j]; P[12 + j] += u * source.late[q + j] + v * source.late[q + 3 + j]; P[18 + j] += l * share[j]; } };
for (let i = part; i < n; i += parts) {
  const x = places[3 * i], y = places[3 * i + 1], z = places[3 * i + 2], o = i * (R ? 36 : 144); let seen = 0;
  for (let d = 0; d < dirs.length; d++) {
    const { v, side } = dirs[d]; P.fill(0); follow(W, x, y, z, v, leaf, hit); const [s0, s1] = sky[d]; for (let j = 0; j < 3; j++) { P[j] = hit[0] * s0[j]; P[9 + j] = hit[0] * s1[j]; } seen += hit[0] * side[4];
    if (hit[1]) { const c = Math.floor((hit.y - W.box.y0) / 2) * W.w + Math.floor((hit.x - W.box.x0) / 2), q = c * S + 21, l = hit[1] * SUN.dir[2] * sun[c * LAYERS] / 255; for (let j = 0; j < 3; j++) { P[6 + j] = hit[1] * source.closed[q + j]; P[15 + j] = hit[1] * source.late[q + j]; P[21 + j] = l * share[j]; } }
    for (let k = 0; k < 6; k++) { const w = side[k]; if (!w) continue; if (R) for (let j = 0; j < 3; j++) { out[o + k * 3 + j] += w * (P[j] + R.leaf[j] * P[3 + j] + R.ground[j] * P[6 + j]); out[o + 18 + k * 3 + j] += w * (P[9 + j] + R.leaf[j] * P[12 + j] + R.ground[j] * P[15 + j] + R.leafSun[j] * P[18 + j] + R.groundSun[j] * P[21 + j]); } else for (let p = 0; p < 24; p++) out[o + Math.floor(p / 3) * 18 + k * 3 + p % 3] += w * P[p]; }
  }
  open[i] = seen;
}
