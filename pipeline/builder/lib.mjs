// Shared helpers of the stage builder: which stage it is, data files, numbers by chance, smooth noise.
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import { pathToFileURL } from 'node:url'; import { MeshoptEncoder } from 'meshoptimizer/encoder';
import { parsePack } from '../../src/core/pack.ts'; import { LIGHTS } from '../../src/world/lights.ts';
await MeshoptEncoder.ready;
export const ROOT = path.join(import.meta.dirname, '../..'), ASSETS = path.join(ROOT, 'public/assets'), STAGES = path.join(ROOT, 'stages');

// ---------------------------------------------------------------- which stage
/** Names that stages cannot have: these folders in public/assets belong to everybody. */
const TAKEN = ['audio', 'car', 'grade', 'meadow', 'rain', 'sky', 'stage', 'sun', 'ui', 'veg', 'valley', 'recipe'];
export async function recipeOf(id) {
  if (!/^[a-z][a-z0-9_]{1,30}$/.test(id)) throw new Error(`"${id}" is no name for a stage: small letters, digits and _ only`); if (TAKEN.includes(id)) throw new Error(`the name "${id}" is taken`);
  const f = path.join(STAGES, id + '.ts'); if (!fs.existsSync(f)) throw new Error(`there is no stages/${id}.ts`); const R = (await import(pathToFileURL(f).href)).default; if (R?.id !== id) throw new Error(`stages/${id}.ts says id: '${R?.id}', it has to be the name of the file`); return R;
}
/** The stage that is made: STAGE=name in the environment (threads get it from there) or stage=name behind the script. */
const NAMED = process.argv.find(a => a.startsWith('stage='))?.slice(6); if (NAMED) process.env.STAGE = NAMED;
export const RECIPE = process.env.STAGE ? await recipeOf(process.env.STAGE) : null;
/** The light set that is baked (src/world/lights.ts): LIGHT_SET=name or light=name behind the script; null = the evening that every stage has. */
const SETNAME = process.argv.find(a => a.startsWith('light='))?.slice(6); if (SETNAME) process.env.LIGHT_SET = SETNAME;
export const LIGHT_ID = process.env.LIGHT_SET || null, LIGHT = LIGHT_ID ? LIGHTS[LIGHT_ID] : null; if (LIGHT_ID && !LIGHT) throw new Error(`there is no light "${LIGHT_ID}" in src/world/lights.ts`);
/** Where the data of the game goes; folder for what one step leaves for the next. OUT_DIR and BUILD_DIR put them elsewhere, for tests. */
export const outOf = id => path.join(process.env.OUT_DIR || ASSETS, id), buildOf = id => path.join(process.env.BUILD_DIR || path.join(ROOT, 'build'), id);
export const OUT = RECIPE && outOf(RECIPE.id), BUILD = RECIPE && buildOf(RECIPE.id); if (RECIPE) { fs.mkdirSync(BUILD, { recursive: true }); fs.mkdirSync(OUT, { recursive: true }); }
const T0 = performance.now(); export const log = (...a) => console.log(`[${((performance.now() - T0) / 1000).toFixed(1).padStart(5)}s]`, ...a);

// ---------------------------------------------------------------- data files (the format of pipeline/lib/pack.py)
/** A data file of the game. */
export const pack = (f, dir = ASSETS) => parsePack(new Uint8Array(fs.readFileSync(path.join(dir, f))), f);
const NAME = new Map([[Uint8Array, 'u8'], [Int8Array, 'i8'], [Uint16Array, 'u16'], [Int16Array, 'i16'], [Uint32Array, 'u32'], [Int32Array, 'i32'], [Float32Array, 'f32']]);
/** arrays = { name: [typed array, shape, hint] }; hint "vertex" or "index" uses the mesh codecs, "f16" says that the words are half floats. */
export function writePack(file, meta, arrays) {
  const table = {}, blobs = []; let off = 0; const rows = [];
  for (const [k, [a, shape, hint]] of Object.entries(arrays)) {
    const raw = new Uint8Array(a.buffer, a.byteOffset, a.byteLength), n = shape.reduce((p, q) => p * q, 1); if (n !== a.length) throw new Error(`${k}: ${a.length} numbers, shape ${shape}`); const e = { dtype: hint === 'f16' ? 'f16' : NAME.get(a.constructor), shape, offset: off, rawBytes: raw.length, codec: 'gz' }; let best = zlib.gzipSync(raw, { level: 9 });
    if (hint === 'vertex') { const count = shape[0], stride = raw.length / count, m = zlib.gzipSync(MeshoptEncoder.encodeVertexBuffer(raw, count, stride), { level: 9 }); Object.assign(e, { hint, count, stride }); if (m.length < best.length) { best = m; e.codec = 'mvgz'; } }
    if (hint === 'index') { const s = a.BYTES_PER_ELEMENT, m = zlib.gzipSync(MeshoptEncoder.encodeIndexBuffer(raw, a.length, s), { level: 9 }); Object.assign(e, { hint, count: a.length, stride: s }); if (m.length < best.length) { best = m; e.codec = 'migz'; } }
    e.bytes = best.length; const pad = Buffer.alloc((8 - best.length % 8) % 8); blobs.push(best, pad); off += best.length + pad.length; table[k] = e; rows.push(`${k} ${(best.length / 1e6).toFixed(2)}`);
  }
  let j = Buffer.from(JSON.stringify({ meta, arrays: table })); j = Buffer.concat([j, Buffer.alloc((8 - (8 + j.length) % 8) % 8, 32)]); const head = Buffer.alloc(8); head.write('VPK1', 'latin1'); head.writeUInt32LE(j.length, 4); fs.writeFileSync(file, Buffer.concat([head, j, ...blobs])); log(`${path.basename(file)} ${((8 + j.length + off) / 1e6).toFixed(2)} MB: ${rows.join(', ')}`);
}
/** Numbers for the next step: plain files, one per array. */
export const save = (name, a) => fs.writeFileSync(path.join(BUILD, name), new Uint8Array(a.buffer, a.byteOffset, a.byteLength));
export const load = (name, T = Float32Array) => { const b = fs.readFileSync(path.join(BUILD, name)); return new T(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
export const saveJson = (name, o) => fs.writeFileSync(path.join(BUILD, name), JSON.stringify(o)), loadJson = name => JSON.parse(fs.readFileSync(path.join(BUILD, name), 'utf8'));

// ---------------------------------------------------------------- numbers
export const clamp = (x, a, b) => x < a ? a : x > b ? b : x, mix = (a, b, t) => a + (b - a) * t, sst = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** Same seed, same numbers (mulberry32). */
export function random(seed) { let a = seed >>> 0; const f = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; f.range = (p, q) => p + (q - p) * f(); f.normal = (m = 0, s = 1) => m + s * Math.sqrt(-2 * Math.log(1 - f())) * Math.cos(2 * Math.PI * f()); f.int = n => Math.floor(f() * n); return f; }
const hash = (i, j, k) => { let h = Math.imul(i, 0x9E3779B1) ^ Math.imul(j, 0x85EBCA6B) ^ Math.imul(k, 0xC2B2AE35); h = Math.imul(h ^ h >>> 15, 0x2C1B3C6D); h = Math.imul(h ^ h >>> 12, 0x297A2D39); return ((h ^ h >>> 15) >>> 0) / 4294967296; };
/** Smooth noise, -1 … 1, one bump per metre of x, y. */
export function noise(x, y, seed = 0) { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * u * (u * (u * 6 - 15) + 10), b = v * v * v * (v * (v * 6 - 15) + 10), p = hash(i, j, seed), q = hash(i + 1, j, seed), r = hash(i, j + 1, seed), s = hash(i + 1, j + 1, seed); return 2 * (p + (q - p) * a + (r - p) * b + (p - q - r + s) * a * b) - 1; }
export function fbm(x, y, seed = 0, n = 3) { let v = 0, a = 1, t = 0; for (let k = 0; k < n; k++) { v += a * noise(x, y, seed + k * 17); t += a; a *= .5; x = x * 2.03 + 11.7; y = y * 2.03 - 5.3; } return v / t; }
/** Place on a curve that fills the plane (Hilbert), so that neighbours in the list are neighbours in the world. */
export const hil = (x, y, n = 1024) => { let d = 0; for (let s = n / 2; s > 0; s = s >> 1) { const rx = x & s ? 1 : 0, ry = y & s ? 1 : 0; d += s * s * ((3 * rx) ^ ry); if (!ry) { if (rx) { x = n - 1 - x; y = n - 1 - y; } [x, y] = [y, x]; } } return d; };
/** Reads a table [[x, y], …] with straight lines in between. */
export function table(T, x) { if (x <= T[0][0]) return T[0][1]; for (let i = 1; i < T.length; i++) if (x < T[i][0]) return mix(T[i - 1][1], T[i][1], (x - T[i - 1][0]) / (T[i][0] - T[i - 1][0])); return T[T.length - 1][1]; }
/** Bilinear value of a grid with w columns. */
export function bilinear(a, w, h, u, v) { u = clamp(u, 0, w - 1.0001); v = clamp(v, 0, h - 1.0001); const i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, k = j * w + i; return (a[k] * (1 - f) + a[k + 1] * f) * (1 - g) + (a[k + w] * (1 - f) + a[k + w + 1] * f) * g; }
export const snorm = (x, bits) => Math.round(clamp(x, -1, 1) * ((1 << bits - 1) - 1)), unorm = (x, bits) => Math.round(clamp(x, 0, 1) * (2 ** bits - 1));
/** Unit vector to two numbers on an octahedron. */
export function oct(x, y, z) { const l = Math.abs(x) + Math.abs(y) + Math.abs(z) + 1e-20; x /= l; y /= l; return z >= 0 ? [x, y] : [(1 - Math.abs(y)) * (x >= 0 ? 1 : -1), (1 - Math.abs(x)) * (y >= 0 ? 1 : -1)]; }
