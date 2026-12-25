/** Textures and numbers for ambient.wgsl: light volume of the forest, light on the ground, sky, openness; the same once more for the evening of the last part of the stage. Made by pipeline/light. */
import { breathe } from '../core/flow';
import type { Gpu } from '../core/gpu';
import type { Loader } from '../core/loader';
import type { Textures } from '../core/textures';
import { AMBIENT, BRIGHT, ENDS, endAt, endRows, reflect } from '../world/ends';
import { lightOf, lightRows, skyFiles } from '../world/lights';
import { shortLight } from './short';
import type { Stage } from '../world/stages';

export interface Ambient { params: GPUBuffer; numbers: Float32Array; volume: GPUTexture; open: GPUTexture; sky: GPUTexture; ground: GPUTexture; /** the sky of the light set as fine as its photo is, if it has one */ fine?: GPUTexture | null; meta: any; haze: number; /** openness 0..1 at a place of the world */ openAt(x: number, y: number): number; /** the stage is not drawn any more */ free(): void }

/** Destroys what a stage alone had on the graphics card. */
const release = (...all: (GPUTexture | GPUBuffer)[]) => () => { for (const q of all) q.destroy(); };

/** Several pictures of the same height side by side (volumes) or of the same width under each other (flat pictures) in one texture. */
function upload(d: GPUDevice, dimension: GPUTextureDimension, format: GPUTextureFormat, bytes: number, label: string, parts: { size: number[]; data: ArrayBufferView }[]) {
  const along = dimension === '3d' ? 0 : 1, size = [...parts[0].size], at = [0, 0, 0]; size[along] = parts.reduce((n, p) => n + p.size[along], 0);
  const t = d.createTexture({ size, format, dimension, usage: 6, label }); for (const p of parts) { d.queue.writeTexture({ texture: t, origin: at }, p.data as unknown as BufferSource, { bytesPerRow: p.size[0] * bytes, rowsPerImage: p.size[1] }, p.size); at[along] += p.size[along]; } return t;
}

/** What lies before the evening's part of the volume (s < 1040), down to the start, because the late sun may shine on the whole stage ("Clear v3" in game/stage.ts): `n` places of the closed volume from `from` on, as dark as the evening sky is against the closed one (f per colour, .125 ... .25). */
function dimmed(amb: Uint32Array, [z, y, x]: readonly number[], from: number, n: number, f: readonly number[]): Uint32Array {
  const out = new Uint32Array(z * y * n), k = f.map(v => v * 8); for (let j = 0, i = 0; j < z * y; j++) for (let q = j * x + from, end = q + n; q < end; q++, i++) {
    const w = amb[q]; let r = (w & 511) * k[0], g = (w >>> 9 & 511) * k[1], b = (w >>> 18 & 511) * k[2], e = (w >>> 27) - 3; if (Math.max(r, g, b) > 511) { r /= 2; g /= 2; b /= 2; e++; } for (; e < 0; e++) { r /= 2; g /= 2; b /= 2; }
    out[i] = ((e << 27) | (Math.round(b) << 18) | (Math.round(g) << 9) | Math.round(r)) >>> 0; } return out;
}
/** Two volumes one behind the other along the stage. */
function join(a: Uint32Array, b: Uint32Array, na: number, nb: number): Uint32Array { const n = na + nb, rows = a.length / na, out = new Uint32Array(rows * n); for (let r = 0; r < rows; r++) { out.set(a.subarray(r * na, (r + 1) * na), r * n); out.set(b.subarray(r * nb, (r + 1) * nb), r * n + na); } return out; }

/** Openness in a picture: bilinear, 0 … 1. */
const reader = (open: Uint8Array, w: number, h: number, o: { x0: number; y0: number; step: number }) => (px: number, py: number) => { const u = Math.min(Math.max((px - o.x0) / o.step - .5, 0), w - 1.001), v = Math.min(Math.max((py - o.y0) / o.step - .5, 0), h - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * w + i; return ((open[k] * (1 - a) + open[k + 1] * a) * (1 - b) + (open[k + w] * (1 - a) + open[k + w + 1] * a) * b) / 255; };
/** Clouds as numbers of the sky picture: red alone, steps of 1/256. */
const cloudy = (clouds: Uint8Array) => { const cover = new Uint32Array(clouds.length), step = new Uint32Array(256); for (let i = 0; i < 256; i++) step[i] = (0x80000000 | Math.round(i * 256 / 255)) >>> 0; for (let i = 0; i < cover.length; i++) cover[i] = step[clouds[i]]; return cover; };

/** The same for a stage whose light lies on a map of the world (pipeline/builder/light.mjs): both skies side by side in one volume, one picture for the ground. Skies and clouds are those of the first stage. In the light of a set its volume takes the place of the evening, and the photo of its sky, if it has one, that of the clouds. */
async function loadMap(gpu: Gpu, loader: Loader, textures: Textures, stage: Stage): Promise<Ambient> {
  const { dir, map } = stage, L = lightOf(stage.light), [photo, detail] = skyFiles(L), d = gpu.device, [p, s, q, g, own, fine] = await Promise.all([loader.pack(dir + 'light.pack'), loader.pack('sky/sky.pack'), loader.pack(photo ?? 'sky/evening.pack'), textures.file(loader, dir + 'ground_light.avif', { kind: 'data', label: 'ground light' }), L ? loader.pack(stage.sun + 'light.pack') : null, detail ? textures.file(loader, detail, { kind: 'data', mips: false, label: 'sky, fine' }) : null]);
  const shape = p.shape('amb'), [z, y, x] = shape, [h, w] = p.shape('open'), [sh, sw] = s.shape('rgb9e5'), o = p.meta.open, m = p.meta, upLate = own ? own.meta.up : m.upLate, W = map!.x1 - map!.x0, H = map!.y1 - map!.y0, [closed, late, open, banks, clouds] = await Promise.all([p.get<Uint32Array>('amb'), own ? own.get<Uint32Array>('amb') : p.get<Uint32Array>('amb_late'), p.get<Uint8Array>('open'), p.get<Uint8Array>('banks'), photo ? q.get<Uint32Array>('rgb9e5') : q.get<Uint8Array>('clouds').then(cloudy)]), below = new Uint32Array(sw * sh); below.set(clouds);
  // the rows of AmbientParams (ambient.wgsl). The scale across is as good as even: asinh of very small numbers
  const tiny = 1e-5, numbers = new Float32Array(AMBIENT); numbers.set(endRows(stage), ENDS); numbers.set(lightRows(L), BRIGHT); numbers.set([.5 / W, 0, 1 / 9, 0, tiny, 1 / (tiny * H), 0, 0, ...m.heights, ...m.depth, o.x0, o.y0, 1 / (w * o.step), 1 / (h * o.step), 1e9, 1, 1 / m.ground.texel, H / 2, 1 / W, 0, 1 / H, .5, ...m.up, .8, 0, .5 / W, .5, 0, ...upLate, 1e9, ...upLate, photo ? 1 : 1 / q.meta.clouds.reach]);
  numbers[12] /= 1.5; numbers[13] /= 1.5; const params = d.createBuffer({ size: numbers.byteLength, usage: 72, label: 'ambient' }); d.queue.writeBuffer(params, 0, numbers); const both = new Uint8Array(w * h * 2); for (let i = 0; i < w * h; i++) { both[2 * i] = open[i]; both[2 * i + 1] = banks[i]; }
  await breathe(); const day = shortLight(closed, shape as [number, number, number]); await breathe(); const evening = shortLight(late, shape as [number, number, number]); await breathe();
  const volume = upload(d, '3d', 'rgb9e5ufloat', 4, 'light volume', [day, evening].map(data => ({ size: [x, y, z * 1.5], data }))), wide = upload(d, '2d', 'rg8unorm', 2, 'openness, mist', [{ size: [w, h, 1], data: both }]), sky = upload(d, '2d', 'rgb9e5ufloat', 4, 'sky, clouds', [{ size: [sw, sh, 1], data: await s.get('rgb9e5') }, { size: [sw, sh, 1], data: below }]);
  return { params, numbers, meta: m, haze: numbers[31], openAt: reader(open, w, h, o), volume, open: wide, sky, ground: g, fine, free: release(params, volume, wide, sky, g, ...(fine ? [fine] : [])) };
}

/** The light of a stage, on the graphics card and ready to be bound. */
export async function loadAmbient(gpu: Gpu, loader: Loader, textures: Textures, stage: Stage): Promise<Ambient> {
  if (stage.map) return loadMap(gpu, loader, textures, stage);
  const { dir } = stage, d = gpu.device, [p, s, q, g] = await Promise.all([loader.pack(dir + 'light.pack'), loader.pack('sky/sky.pack'), loader.pack('sky/evening.pack'), textures.file(loader, dir + 'ground_light.avif', { kind: 'data', label: 'ground light' })]);
  const [z, y, x] = p.shape('amb'), [h, w] = p.shape('open'), [sh, sw] = s.shape('rgb9e5'), BACK = Math.round(q.meta.amb.s0 / q.meta.amb.ds), late = q.shape('amb')[2] + BACK, open = await p.get<Uint8Array>('open'), banks = await q.get<Uint8Array>('banks'), clouds = await q.get<Uint8Array>('clouds'), o = p.meta.open, e = q.meta;
  // ---- numbers: those of the pack for the closed sky, three more rows for the evening (AmbientParams in ambient.wgsl)
  const numbers = new Float32Array(AMBIENT), all = x + late, strips = Math.round(g.height / p.meta.ground.rows); numbers.set(p.meta.params); numbers[0] *= x / all; numbers[1] *= x / all; numbers[21] = 1 / strips; for (const i of [2, 12, 13]) numbers[i] /= 1.5;   // three more blocks of layers behind the six sides (short.ts)
  const u = 1 / (e.amb.ds * all), s0 = e.amb.s0 - BACK * e.amb.ds, closed = await p.get<Uint32Array>('amb'), back = dimmed(closed, [z, y, x], s0 / e.amb.ds, BACK, [0, 1, 2].map(k => e.up[k] / numbers[28 + k])); numbers.set([s0, u, (x + .5) / all - s0 * u, e.ground.strips - 1, ...e.ground.top, e.ground.s0, ...e.up, 1 / e.clouds.reach], 32); numbers.set(endRows(stage), ENDS); numbers.set(lightRows(null), BRIGHT); const params = d.createBuffer({ size: numbers.byteLength, usage: 72, label: 'ambient' }); d.queue.writeBuffer(params, 0, numbers);
  // ---- openness and banks of mist side by side in one picture; clouds as numbers of the sky picture (red alone, steps of 1/256)
  const both = new Uint8Array(w * h * 2); for (let i = 0; i < w * h; i++) { both[2 * i] = open[i]; both[2 * i + 1] = banks[i]; } const cover = cloudy(clouds), look = reader(open, w, h, o), at = { x: 0, y: 0 }, openAt = (px: number, py: number) => { at.x = px; at.y = py; reflect(endAt(px, py), at); return look(at.x, at.y); };
  const amb = await q.get<Uint32Array>('amb'); await breathe(); const day = shortLight(closed, [z, y, x]); await breathe(); const evening = shortLight(join(back, amb, BACK, late - BACK), [z, y, late]); await breathe();
  const volume = upload(d, '3d', 'rgb9e5ufloat', 4, 'light volume', [{ size: [x, y, z * 1.5], data: day }, { size: [late, y, z * 1.5], data: evening }]), wide = upload(d, '2d', 'rg8unorm', 2, 'openness, mist', [{ size: [w, h, 1], data: both }]), sky = upload(d, '2d', 'rgb9e5ufloat', 4, 'sky, clouds', [{ size: [sw, sh, 1], data: await s.get('rgb9e5') }, { size: [sw, clouds.length / sw, 1], data: cover }]);
  return { params, numbers, meta: p.meta, haze: numbers[31], openAt, volume, open: wide, sky, ground: g, free: release(params, volume, wide, sky, g) };
}
