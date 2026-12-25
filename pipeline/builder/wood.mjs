// How light goes through the wood: crowns as a thin cloud on a grid that follows the ground, and rays through it. light.mjs makes the light of a stage with it; the same on the first stage, whose light was traced
// properly for the film, tells how thick the cloud has to be and how much the leaves and the ground throw back (docs/climb.md).
//
// The work is split over threads: `spread(file, data, n)` starts this many copies of a worker, everything large is shared memory.
import { Worker } from 'node:worker_threads'; import os from 'node:os'; import { pathToFileURL } from 'node:url'; import { ASSETS, LIGHT, pack } from './lib.mjs'; import { towards } from '../../src/world/lights.ts';

export const CELL = 2, LAYER = 1.25, LAYERS = 20;
/** Heights of the seven places above the ground, as the shader reads them; sides in the order +X -X +Y -Y +Z -Z. */
export const HEIGHTS = [.15, .8002, 1.9479, 3.9736, 7.5489, 13.8594, 24.9973];
export const shared = (T, n) => new T(new SharedArrayBuffer(n * T.BYTES_PER_ELEMENT));

/** What the crowns of every shape hide, from the table of the film: [height of a band, half its silhouette's width] */
function shapes(names) {
  const veg = pack('veg/veg.pack').meta.variants; return names.map(n => { const v = veg[n], f = v?.film; if (!f || v.height < 2) return null; return f.cover.map((a, i) => { const dz = f.bands[i + 1] - f.bands[i]; return { z0: f.bands[i], z1: f.bands[i + 1], w: a / dz / 2 }; }); });
}

/** trees = [x, y, z, variant, scale, turn] …; height(x, y) = the ground. thick = how much light a crown swallows. */
export function makeWood(trees, names, height, box, thick = 1) {
  const w = Math.ceil((box.x1 - box.x0) / CELL), h = Math.ceil((box.y1 - box.y0) / CELL), g = shared(Float32Array, w * h), f = new Float32Array(w * h * LAYERS), S = shapes(names);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) g[j * w + i] = height(box.x0 + (i + .5) * CELL, box.y0 + (j + .5) * CELL);
  for (let t = 0; t < trees.length; t += 6) {
    const bands = S[trees[t + 3]]; if (!bands) continue; const k = trees[t + 4], x = (trees[t] - box.x0) / CELL, y = (trees[t + 1] - box.y0) / CELL; if (x < 3 || y < 3 || x > w - 4 || y > h - 4) continue;
    for (const b of bands) {
      // a crown is a soft cylinder, a little wider than its silhouette, that lets a fifth of the light through on average
      const r = Math.max(b.w * k * 1.3, .15), s = thick / r, z0 = Math.max(b.z0 * k / LAYER, 0), z1 = b.z1 * k / LAYER, R = Math.max(r / CELL, .5), n = Math.ceil(R + .5); let sum = 0; const list = [];
      for (let j = Math.floor(y) - n; j <= Math.floor(y) + n; j++) for (let i = Math.floor(x) - n; i <= Math.floor(x) + n; i++) { const d = Math.hypot(i + .5 - x, j + .5 - y), c = Math.max(0, Math.min(1, R + .5 - d)); if (c > 0) { list.push([j * w + i, c]); sum += c; } }
      const area = Math.PI * r * r / (CELL * CELL) / sum; for (let q = Math.floor(z0); q < Math.min(z1, LAYERS); q++) { const part = Math.min(q + 1, z1) - Math.max(q, z0); for (const [p, c] of list) f[p * LAYERS + q] += s * area * c * part; }
    }
  }
  const e = shared(Uint8Array, f.length); for (let i = 0; i < f.length; i++) e[i] = Math.min(255, Math.round(f[i] * 100)); return { box, w, h, ground: g, thick: e };
}

/** Directions all over the sphere, evenly, and the weights of the six sides: a sky that is 1 everywhere gives 1 on each. */
export function rays(n) { const d = [], G = Math.PI * (3 - Math.sqrt(5)); for (let i = 0; i < n; i++) { const z = 1 - (2 * i + 1) / n, r = Math.sqrt(1 - z * z), a = i * G; d.push([r * Math.cos(a), r * Math.sin(a), z]); } const sum = [0, 0, 0, 0, 0, 0], side = d.map(v => [v[0], -v[0], v[1], -v[1], v[2], -v[2]].map((c, k) => { c = Math.max(c, 0); sum[k] += c; return c; })); return d.map((v, i) => ({ v, side: side[i].map((c, k) => c / sum[k]) })); }

const REACH = 700;
/** Follows one ray. out = [share that reaches the sky, share that meets the ground at `out.x, out.y`]; leaf(i, amount) hears of every piece of wood on the way: number of its cell, share of the ray that ends there. */
export function follow(W, x, y, z, v, leaf, out) {
  const { box, w, h, ground, thick } = W; let T = 1, a = 0, step = .7; out[0] = out[1] = 0; const [vx, vy, vz] = v, flat = Math.hypot(vx, vy);
  for (;;) {
    a += step; const px = x + vx * a, py = y + vy * a, pz = z + vz * a, u = (px - box.x0) / CELL, t = (py - box.y0) / CELL; if (u < 1 || t < 1 || u >= w - 1 || t >= h - 1 || a > REACH) { out[0] = T; return; }
    const c = Math.floor(t) * w + Math.floor(u), up = pz - ground[c]; if (up <= 0) { out[1] = T; out.x = px; out.y = py; return; }
    if (up < LAYERS * LAYER) { const k = c * LAYERS + Math.floor(up / LAYER), s = thick[k]; if (s) { const e = Math.exp(-s * .01 * step); leaf(k, T * (1 - e)); T *= e; if (T < .015) return; } step = Math.min(a < 30 ? 1.1 : a < 90 ? 2 : 5, step * 1.25); }
    else if (vz > .62 * flat) { out[0] = T; return; } else step = Math.min(Math.max((up - LAYERS * LAYER) / (.62 * flat - vz + 1e-6), 2), 40);
  }
}

// ---------------------------------------------------------------- skies
const E9 = new Float64Array(32).map((_, e) => 2 ** (e - 24)), unpack = (u, o) => { const s = E9[u >>> 27]; o[0] = (u & 511) * s; o[1] = (u >>> 9 & 511) * s; o[2] = (u >>> 18 & 511) * s; return o; };
/** to rgb9e5 */
export const pack9 = (() => { const q = new Float32Array(1), b = new Uint32Array(q.buffer); return (r, g, bl) => { const m = Math.max(r, g, bl, 2 ** -16); q[0] = m; let e = Math.max(0, (b[0] >>> 23) - 111), k = 2 ** (24 - e); if (Math.round(m * k) > 511) { e++; k /= 2; } return ((e << 27) | (Math.round(Math.max(bl, 0) * k) << 18) | (Math.round(Math.max(g, 0) * k) << 9) | Math.round(Math.max(r, 0) * k)) >>> 0; }; })(), unpack9 = unpack;
/** The closed sky of the film: mean of the picture around a direction (cells of 8 x 8 pixels). */
export async function closedSky() { const p = pack('sky/sky.pack'), a = await p.get('rgb9e5'), W = 256, H = 128, m = new Float64Array(W * H * 3), c = [0, 0, 0]; for (let j = 0; j < 1024; j++) for (let i = 0; i < 2048; i++) { unpack(a[j * 2048 + i], c); const k = 3 * ((j >> 3) * W + (i >> 3)); for (let q = 0; q < 3; q++) m[k + q] += c[q] / 64; } return v => { const i = Math.min(W - 1, Math.floor(((.5 - Math.atan2(v[1], v[0]) / (2 * Math.PI)) % 1 + 1) % 1 * W)), j = Math.min(H - 1, Math.floor((.5 - Math.asin(v[2]) / Math.PI) * H)), k = 3 * (j * W + i); return [m[k], m[k + 1], m[k + 2]]; }; }
const sst = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, mx = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
/** The evening after the rain, evening_sky() of ambient.wgsl. */
export async function eveningSky() {
  const p = pack('sky/evening.pack'), clouds = await p.get('clouds'), { reach } = p.meta.clouds, l = SUN.dir, ah = [l[0] / Math.hypot(l[0], l[1]), l[1] / Math.hypot(l[0], l[1])];
  return v => {
    const z = Math.max(v[2], .012), k = 1 / reach / (z + .055), qx = Math.min(.999, Math.max(-.999, (v[0] * ah[1] - v[1] * ah[0]) * k)), qy = Math.min(.999, Math.max(-.999, (v[0] * ah[0] + v[1] * ah[1]) * k)), i = Math.floor((qx * .5 + .5) * 2048), j = Math.floor((qy * .5 + .5) * 1024); let den = 0; for (let a = -6; a <= 6; a += 4) for (let b = -6; b <= 6; b += 4) den += clouds[Math.min(1023, Math.max(0, j + b)) * 2048 + Math.min(2047, Math.max(0, i + a))] / 255 / 16;
    const c = Math.max(v[0] * l[0] + v[1] * l[1] + v[2] * l[2], 1e-4), c16 = c ** 16, lc = Math.log2(c), near = 2 ** (110 * lc), side = c ** 5, low = Math.exp(-10 * z), light = [0, 1, 2].map(q => [1, .7551, .4767][q] * 7.8 * 2 ** (500 * lc) + [1, .6, .26][q] * 3.9 * near + [1, .5701, .2272][q] * .9 * c16);
    const clear = mx([.33, .43, .58], mx([.44, .49, .56], [.82, .55, .31], side), low).map((q, n) => q + light[n]), cloud = mx([.25, .30, .39], mx([.34, .38, .44], [.46, .43, .42], side), low).map((q, n) => q * .65 + light[n] * ((1 - den) * .7 + .18) + [1, .6, .26][n] * (den * (1 - den) * 4 * (near * 1.6 + c16 * .8 + .05)));
    return mx(clear, cloud, den * (sst(.012, .09, v[2]) * .82 + .15)).map(q => q * .315);
  };
}
/** The sky of a light set, set_sky() of ambient.wgsl: both have to say the same. */
async function setSky(L) {
  const p = pack('sky/evening.pack'), clouds = await p.get('clouds'), { reach } = p.meta.clouds, l = SUN.dir, f = Math.hypot(l[0], l[1]), ah = [l[0] / f, l[1] / f], S = L.sky;
  return v => {
    const z = Math.max(v[2], .012), k = 1 / reach / (z + .055), qx = Math.min(.999, Math.max(-.999, (v[0] * ah[1] - v[1] * ah[0]) * k)), qy = Math.min(.999, Math.max(-.999, (v[0] * ah[0] + v[1] * ah[1]) * k)), i = Math.floor((qx * .5 + .5) * 2048), j = Math.floor((qy * .5 + .5) * 1024); let cover = 0, thick = 0;
    for (let a = -6; a <= 6; a += 4) for (let b = -6; b <= 6; b += 4) { const den = clouds[Math.min(1023, Math.max(0, j + b)) * 2048 + Math.min(2047, Math.max(0, i + a))] / 255; const much = (den - S.cover[0]) / (S.cover[1] - S.cover[0]); cover += sst(0, 1, much) / 16; thick += sst(.5, 2, much) / 16; }
    const c = Math.max(v[0] * l[0] + v[1] * l[1] + v[2] * l[2], 1e-4), low = Math.exp(-S.low * z), near = c ** S.nearPower, glow = S.glow.map((q, n) => q * c ** S.glowPower + S.near[n] * near);
    const clear = mx(S.zenith, mx(S.horizon, S.sunny, c ** S.side), low).map((q, n) => q + glow[n]), cloud = mx(S.lit, S.belly, thick).map((q, n) => mx([q], [S.horizon[n]], low * .5)[0] + glow[n] * (1 - thick)); return mx(clear, cloud, cover * sst(.012, .12, v[2]));
  };
}
/** The photo that is the sky of a light set, photo_uv() and set_sky() of ambient.wgsl: mean of the picture around a direction (cells of 8 x 8 pixels). */
async function photoSky({ sky }) {
  const p = pack(sky.picture + '.pack'), a = await p.get('rgb9e5'), [h, w] = p.shape('rgb9e5'), W = w / 8, H = h / 8, m = new Float64Array(W * H * 3), c = [0, 0, 0], l = SUN.dir, f = Math.hypot(l[0], l[1]), ah = [l[0] / f, l[1] / f]; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { unpack(a[j * w + i], c); const k = 3 * ((j >> 3) * W + (i >> 3)); for (let q = 0; q < 3; q++) m[k + q] += c[q] / 64 * sky.strength; }
  return v => { const u = .5 + Math.atan2(v[0] * ah[1] - v[1] * ah[0], v[0] * ah[0] + v[1] * ah[1]) / (2 * Math.PI), i = Math.min(W - 1, Math.floor(u * W)), j = Math.min(H - 1, Math.floor((1 - Math.asin(Math.min(1, Math.max(0, v[2]))) / (Math.PI / 2)) * H)), k = 3 * (j * W + i); return [m[k], m[k + 1], m[k + 2]]; };
}
/** The bright sky that is baked: evening, or that of the light set. */
export const brightSky = () => !LIGHT ? eveningSky() : 'picture' in LIGHT.sky ? photoSky(LIGHT) : setSky(LIGHT);
/** The evening's sun, or that of the light set: direction to it, light on a plate that faces it. */
export const SUN = LIGHT ? { dir: towards(LIGHT.azimuth, LIGHT.elevation), light: LIGHT.sun } : (() => { const m = pack('sky/evening.pack').meta.sun, a = m.azimuth * Math.PI / 180, e = m.elevation * Math.PI / 180; return { dir: [Math.sin(a) * Math.cos(e), Math.cos(a) * Math.cos(e), Math.sin(e)], light: m.color.map(c => c * m.power) }; })();

/** How much of the sun arrives in every cell of the wood: from the side of the sun to the other one, each cell looks at the ones in front of it. */
export function sunThrough(W) {
  const { box, w, h, ground, thick } = W, out = shared(Uint8Array, thick.length), v = SUN.dir, o = [0, 0]; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) for (let k = 0; k < LAYERS; k++) { const c = j * w + i, q = c * LAYERS + k; if (!thick[q] && k) continue; follow(W, box.x0 + (i + .5) * CELL, box.y0 + (j + .5) * CELL, ground[c] + (k + .5) * LAYER, v, () => {}, o); out[q] = Math.round(o[0] * 255); } return out;
}

// ---------------------------------------------------------------- threads
export const THREADS = Math.min(12, Math.max(2, os.availableParallelism() - 4));
/** Runs `file` on every thread with { ...data, part, parts } and waits for all of them. */
export const spread = (file, data, n = THREADS) => Promise.all(Array.from({ length: n }, (_, part) => new Promise((ok, no) => { const t = new Worker(pathToFileURL(file), { workerData: { ...data, part, parts: n } }); t.on('error', no); t.on('exit', c => c ? no(new Error('thread ended with ' + c)) : ok()); })));
export { ASSETS };
