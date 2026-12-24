/** Pictures to GPU textures: decode, mip-maps and block compression (BC7, BC5, BC4) in compute shaders at load time. */
import type { Gpu } from './gpu';
import { shader } from './gpu';
import { hand } from './hands';
import type { Loader } from './loader';
import { word, type Plan, type Ready } from './ready';

/** What the picture means:  'color' sRGB, 'data' linear RGBA, 'normal' xy in RG (z is rebuilt), 'gray' one channel (red). */
export type Kind = 'color' | 'data' | 'normal' | 'gray';

const MIP = /* wgsl */`
@group(0) @binding(0) var src: texture_2d<f32>; @group(0) @binding(1) var dst: texture_storage_2d<rgba8unorm, write>; @group(0) @binding(2) var<uniform> mode: vec4u;
fn lin(c: vec3f) -> vec3f { return select(pow((c + .055) / 1.055, vec3f(2.4)), c / 12.92, c <= vec3f(.04045)); }
fn enc(c: vec3f) -> vec3f { return select(1.055 * pow(c, vec3f(1 / 2.4)) - .055, c * 12.92, c <= vec3f(.0031308)); }
@compute @workgroup_size(8, 8) fn mip(@builtin(global_invocation_id) id: vec3u) {
  let d = textureDimensions(dst); if (any(id.xy >= d)) { return; } let m = textureDimensions(src) - 1u; let p = id.xy * 2u; var s = vec4f(0);
  for (var i = 0u; i < 4u; i++) { var c = textureLoad(src, min(p + vec2u(i & 1u, i >> 1u), m), 0); if (mode.x == 1u) { c = vec4f(lin(c.rgb), c.a); } if (mode.x == 2u) { c = vec4f(c.rg * 2 - 1, c.ba); } s += c * .25; }
  if (mode.x == 1u) { s = vec4f(enc(s.rgb), s.a); } if (mode.x == 2u) { s = vec4f(s.rg * .5 + .5, s.ba); }
  textureStore(dst, id.xy, s);
}`;

const BC = /* wgsl */`
@group(0) @binding(0) var src: texture_2d<f32>; @group(0) @binding(1) var<storage, read_write> out: array<vec4u>; @group(0) @binding(2) var<uniform> P: vec4u; // blocks per row (padded), kind, block rows of this picture, blocks per row
fn texel(b: vec2u, i: u32) -> vec4f { let m = textureDimensions(src) - 1u; return textureLoad(src, min(b * 4u + vec2u(i & 3u, i >> 2u), m), 0) * 255.0; }
const W = array<f32, 16>(0, 4, 9, 13, 17, 21, 26, 30, 34, 38, 43, 47, 51, 55, 60, 64);
var<private> px: array<vec4f, 16>; var<private> idx: array<u32, 16>;

fn put(v: ptr<function, vec4u>, at: u32, n: u32, x: u32) { let w = at >> 5u; let s = at & 31u; (*v)[w] |= x << s; if (s + n > 32u) { (*v)[w + 1u] |= x >> (32u - s); } }
fn weight(i: u32) -> f32 { var w = W; return w[i]; }

struct End { v: vec4u, p: u32 }
/** Endpoints with 7 bits + a shared low bit; tries both low bits. */
fn quant(e: vec4f, opaque_: bool) -> End {
  var best = vec4u(0); var bp = 0u; var be = 1e9;
  for (var p = select(0u, 1u, opaque_); p < 2u; p++) { let q = vec4u(clamp(round((e - f32(p)) * .5), vec4f(0), vec4f(127))); let r = vec4f(q * 2u + p) - e; let d = dot(r, r); if (d < be) { be = d; best = q; bp = p; } }
  return End(best, bp);
}
fn assign(a: vec4f, b: vec4f) -> f32 {
  let d = b - a; let l = dot(d, d); var err = 0.0;
  for (var i = 0u; i < 16u; i++) {
    var k = 0u; if (l > 0) { k = u32(clamp(round(dot(px[i] - a, d) / l * 15), 0, 15)); }
    idx[i] = k; let c = floor((a * (64 - weight(k)) + b * weight(k) + 32) / 64); let r = c - px[i]; err += dot(r, r);
  }
  return err;
}
fn bc7(b: vec2u) -> vec4u {
  var mean = vec4f(0); var lo = vec4f(255); var hi = vec4f(0); for (var i = 0u; i < 16u; i++) { px[i] = texel(b, i); mean += px[i]; lo = min(lo, px[i]); hi = max(hi, px[i]); } mean /= 16;
  let opaque_ = lo.a > 254.5; var ax = hi - lo; var c0 = vec4f(0); var c1 = vec4f(0); var c2 = vec4f(0); var c3 = vec4f(0);
  for (var i = 0u; i < 16u; i++) { let d = px[i] - mean; c0 += d * d.x; c1 += d * d.y; c2 += d * d.z; c3 += d * d.w; }
  // sign of the start vector from the covariance with its largest component
  let v = vec4f(c0.x, c1.y, c2.z, c3.w); if (v.y >= v.x && v.y >= v.z && v.y >= v.w) { ax = c1; } else if (v.x >= v.z && v.x >= v.w) { ax = c0; } else if (v.z >= v.w) { ax = c2; } else { ax = c3; }
  for (var k = 0; k < 6; k++) { let n = vec4f(dot(c0, ax), dot(c1, ax), dot(c2, ax), dot(c3, ax)); let m = max(max(abs(n.x), abs(n.y)), max(abs(n.z), abs(n.w))); if (m < 1e-6) { break; } ax = n / m; }
  let l = length(ax); var t0 = 0.0; var t1 = 0.0; if (l > 1e-6) { ax /= l; for (var i = 0u; i < 16u; i++) { let t = dot(px[i] - mean, ax); t0 = min(t0, t); t1 = max(t1, t); } } else { ax = vec4f(0); }
  var ea = clamp(mean + ax * t0, vec4f(0), vec4f(255)); var eb = clamp(mean + ax * t1, vec4f(0), vec4f(255));
  var bestErr = 1e12; var ba = vec4u(0); var bb = vec4u(0); var pa = 0u; var pb = 0u; var bi: array<u32, 16>;
  for (var k = 0; k < 3; k++) {
    let qa = quant(ea, opaque_); let qb = quant(eb, opaque_); let a = vec4f(qa.v * 2u + qa.p); let bq = vec4f(qb.v * 2u + qb.p); let err = assign(a, bq);
    if (err < bestErr) { bestErr = err; ba = qa.v; bb = qb.v; pa = qa.p; pb = qb.p; bi = idx; } else { break; }
    // least squares for the endpoints with these indices
    var aa = 0.0; var ab = 0.0; var b2 = 0.0; var xa = vec4f(0); var xb = vec4f(0);
    for (var i = 0u; i < 16u; i++) { let w = weight(idx[i]) / 64; let u = 1 - w; aa += u * u; ab += u * w; b2 += w * w; xa += px[i] * u; xb += px[i] * w; }
    let det = aa * b2 - ab * ab; if (abs(det) < 1e-5) { break; } ea = clamp((xa * b2 - xb * ab) / det, vec4f(0), vec4f(255)); eb = clamp((xb * aa - xa * ab) / det, vec4f(0), vec4f(255));
  }
  if (bi[0] >= 8u) { let t = ba; ba = bb; bb = t; let p = pa; pa = pb; pb = p; for (var i = 0u; i < 16u; i++) { bi[i] = 15u - bi[i]; } }
  var o = vec4u(0); put(&o, 6u, 1u, 1u); var at = 7u; for (var c = 0u; c < 4u; c++) { put(&o, at, 7u, ba[c]); put(&o, at + 7u, 7u, bb[c]); at += 14u; } put(&o, 63u, 1u, pa); put(&o, 64u, 1u, pb);
  put(&o, 65u, 3u, bi[0]); at = 68u; for (var i = 1u; i < 16u; i++) { put(&o, at, 4u, bi[i]); at += 4u; } return o;
}
/** One BC4 block (8 bytes) of channel c. */
fn bc4(c: u32) -> vec2u {
  var lo = 255.0; var hi = 0.0; for (var i = 0u; i < 16u; i++) { lo = min(lo, px[i][c]); hi = max(hi, px[i][c]); }
  var a = hi; var b = lo; var best = vec2u(0); var be = 1e12;
  for (var k = 0; k < 2; k++) {
    let r0 = u32(round(a)); let r1 = u32(round(b)); if (r0 <= r1) { if (k == 0) { return vec2u(r0 | (r1 << 8u), 0); } break; }
    var bits = vec4u(0); var err = 0.0; var aa = 0.0; var ab = 0.0; var bb = 0.0; var xa = 0.0; var xb = 0.0; let d = f32(r0) - f32(r1);
    for (var i = 0u; i < 16u; i++) {
      let t = u32(clamp(round((f32(r0) - px[i][c]) / d * 7), 0, 7)); let w = f32(t) / 7; let r = mix(f32(r0), f32(r1), w) - px[i][c]; err += r * r; aa += (1 - w) * (1 - w); ab += (1 - w) * w; bb += w * w; xa += px[i][c] * (1 - w); xb += px[i][c] * w;
      var code = t + 1u; if (t == 0u) { code = 0u; } else if (t == 7u) { code = 1u; } put(&bits, 16u + i * 3u, 3u, code);
    }
    if (err < be) { be = err; best = vec2u(bits.x | r0 | (r1 << 8u), bits.y); } else { break; }
    let det = aa * bb - ab * ab; if (abs(det) < 1e-5) { break; } a = clamp((xa * bb - xb * ab) / det, 0, 255); b = clamp((xb * aa - xa * ab) / det, 0, 255);
  }
  return best;
}
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= P.w || id.y >= P.z) { return; }
  let at = id.y * P.x + id.x;
  if (P.y == 0u) { out[at] = bc7(id.xy); return; }
  for (var i = 0u; i < 16u; i++) { px[i] = texel(id.xy, i); }
  out[at] = vec4u(bc4(0u), bc4(1u));
}`;

const HALF = /* wgsl */`@group(0) @binding(0) var<storage, read> a: array<vec4u>; @group(0) @binding(1) var<storage, read_write> b: array<vec2u>; @group(0) @binding(2) var<uniform> P: vec4u; @compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) { let y = id.x / P.y; let x = id.x % P.y; if (y < P.z) { b[y * P.x + x] = a[id.x].xy; } }`;

const LARGE = 4096 * 4096, LIMIT = 4 * LARGE, /** pixels that go to the graphics card in one piece */ STRIP = 1 << 20;
/** Number of pixels out of the head of an AVIF file (box "ispe": width, height); any other file counts as a large one. */
export function pixels(b: Uint8Array): number {
  let most = 0; const v = new DataView(b.buffer, b.byteOffset, b.byteLength), n = Math.min(b.length - 16, 4096); for (let i = 4; i < n; i++) if (b[i] === 0x69 && b[i + 1] === 0x73 && b[i + 2] === 0x70 && b[i + 3] === 0x65) most = Math.max(most, v.getUint32(i + 8) * v.getUint32(i + 12)); return most || LARGE;
}
/** Fingerprint of the contents of a file. */
const print = async (b: Uint8Array) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', b as BufferSource)).subarray(0, 8), x => x.toString(16).padStart(2, '0')).join('');

export interface TextureOptions { kind: Kind; /** false = one level only */ mips?: boolean; /** false = keep 8 bit RGBA */ compress?: boolean; label?: string; /** several pictures stacked vertically become the layers of an array */ layers?: number; /** last work on the largest level (rgba8unorm), before the smaller ones are made of it */ change?: (enc: GPUCommandEncoder, picture: GPUTexture) => void }

/** the programs that make the smaller levels and the blocks */
interface Tools { mip: GPUComputePipeline; bc: GPUComputePipeline; half: GPUComputePipeline }

export class Textures {
  /** textures that were made on an earlier visit */ ready: Ready | null = null; /** called with every texture of file(), for the progress */ arrived: () => void = () => {};
  private made: Promise<Tools> | null = null; private modes: Record<string, GPUBuffer> = {}; bytes = 0;
  constructor(private gpu: Gpu) {
    const d = gpu.device; for (const [k, v] of [['data', 0], ['gray', 0], ['color', 1], ['normal', 2]] as const) { const b = d.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }); d.queue.writeBuffer(b, 0, new Uint32Array([v, 0, 0, 0])); this.modes[k] = b; }
  }

  /** A picture out of the folder of the game; several of the same size become the layers of an array. This is the way for everything that belongs to the game: what was unpacked once comes out of the store (ready.ts), and then the file is not even read. */
  async file(loader: Loader, path: string | string[], o: TextureOptions): Promise<GPUTexture> {
    const many = Array.isArray(path), paths = many ? path : [path], store = this.ready, read = () => Promise.all(paths.map(p => loader.bytes(p))); let files: Uint8Array[] | null = null, name = '', from: string[] = [];
    if (store) {
      let hashes = paths.map(p => loader.hash(p)); if (hashes.some(h => !h)) { files = await read(); hashes = await Promise.all(files.map(print)); }       // without a list of the files only their contents tell whether they are still the same
      from = paths.map((p, i) => `${p}?${hashes[i]}`); name = paths[0].replace(/\.\w+$/, '').replace(/\W+/g, '_') + '-' + word([...from, o.kind, o.mips !== false, o.compress !== false, many ? 'array' : o.layers ?? 1, MIP, BC].join('|')); const t = await this.turn(paths.length * 4e6, () => store.get(name)); if (t) { this.arrived(); return t; }
    }
    files ??= await read(); const t = await (many ? this.array(files, o) : this.image(files[0], o)), plan: Plan = { from, format: t.format, w: t.width, h: t.height, layers: t.depthOrArrayLayers, mips: t.mipLevelCount, label: o.label }; store?.keep(name, plan, t); this.arrived(); return t;
  }

  /** Decoded pictures are large: 4096 x 4096 pixels are 64 MB, and on their way to the compressed texture the graphics card needs twice as much again for a moment. All parts of the game ask for their pictures at the same time, so they wait for each other here: never more than LIMIT
   *  pixels are on the way. A picture makes room for the next one when the graphics card is done with it; if the card is busy with other things, a quarter of a second later. */
  private async turn<X>(n: number, work: () => Promise<X>): Promise<X> {
    await new Promise<void>(go => { this.line.push({ n, go }); this.next(); }); const free = () => { this.busy -= n; this.next(); }; try { return await work(); } finally { Promise.race([this.gpu.device.queue.onSubmittedWorkDone(), new Promise(r => setTimeout(r, 250))]).then(free, free); }
  }
  private busy = 0; private line: { n: number; go: () => void }[] = [];
  private next() { while (this.line.length && (this.busy === 0 || this.busy + this.line[0].n <= LIMIT)) { const q = this.line.shift()!; this.busy += q.n; q.go(); } }

  /** Only built when a picture has to be unpacked. */
  private tools(): Promise<Tools> {
    const d = this.gpu.device, one = async (label: string, code: string, entryPoint: string) => { const module = await this.gpu.flow.alone(() => shader(d, code, label)); return d.createComputePipelineAsync({ layout: 'auto', compute: { module, entryPoint }, label }); };
    return this.made ??= Promise.all([one('mip', MIP, 'mip'), one('bc', BC, 'main'), one('half', HALF, 'main')]).then(([mip, bc, half]) => ({ mip, bc, half }));
  }

  /** Pixels into level 0 of a texture that nobody sees yet, a strip at a time. from = row of the picture where it begins. */
  async put(img: ImageBitmap | { width: number; height: number; data: Uint8Array | Uint8ClampedArray }, texture: GPUTexture, w = img.width, h = img.height, from = 0) {
    const q = this.gpu.queue, step = Math.max(1, Math.floor(STRIP / w)); for (let y = 0; y < h; y += step) {
      const n = Math.min(step, h - y); await this.gpu.flow.send(w * n * 4, () => {
        if ('data' in img) q.writeTexture({ texture, origin: [0, y] }, img.data as BufferSource, { offset: (from + y) * w * 4, bytesPerRow: w * 4, rowsPerImage: n }, [w, n]);
        else q.copyExternalImageToTexture({ source: img, origin: [0, from + y] }, { texture, origin: [0, y], premultipliedAlpha: false }, [w, n]);
      });
    }
  }
  /** A picture as it is in the file: one level, no blocks, for a shader that makes something else out of it. */
  async plain(bytes: Uint8Array, label: string): Promise<GPUTexture> {
    const b = await hand('picture', bytes), U = GPUTextureUsage, t = this.gpu.device.createTexture({ size: [b.width, b.height], format: 'rgba8unorm', usage: U.TEXTURE_BINDING | U.COPY_DST | U.RENDER_ATTACHMENT, label }); try { await this.put(b, t); } finally { b.close(); } return t;
  }

  /** File bytes (AVIF, WebP, PNG, JPEG) to a texture. */
  image(bytes: Uint8Array, o: TextureOptions): Promise<GPUTexture> { return this.turn(pixels(bytes), () => this.unpack(bytes, o)); }
  private async unpack(bytes: Uint8Array, o: TextureOptions): Promise<GPUTexture> {
    const bmp = await hand('picture', bytes); try { return await this.source(bmp, o); } finally { bmp.close(); }
  }

  /** Several files of the same size become the layers of one array texture. */
  array(files: Uint8Array[], o: TextureOptions): Promise<GPUTexture> { return this.turn(files.reduce((a, b) => a + pixels(b), 0), () => this.unpackAll(files, o)); }
  private async unpackAll(files: Uint8Array[], o: TextureOptions): Promise<GPUTexture> {
    const b = await Promise.all(files.map(f => hand('picture', f))); try { return await this.source(b, { ...o, layers: b.length }); } finally { b.forEach(x => x.close()); }
  }

  /** Picture or raw RGBA8 pixels to a texture with mip-maps, block compressed when the device can do it. */
  async source(src: ImageBitmap | ImageBitmap[] | { width: number; height: number; data: Uint8Array | Uint8ClampedArray }, o: TextureOptions): Promise<GPUTexture> {
    const list = Array.isArray(src) ? src : null, img = list ? list[0] : src as ImageBitmap | { width: number; height: number; data: Uint8Array }, d = this.gpu.device, { mip, bc, half } = await this.tools(), w = img.width, layers = o.layers ?? 1, h = list ? img.height : img.height / layers, big = Math.max(w, h), mips = o.mips === false ? 1 : Math.max(1, Math.floor(Math.log2(big)) + 1), U = GPUTextureUsage;
    if (h !== Math.floor(h)) throw new Error(`${o.label}: height ${img.height} is not divisible by ${layers}`);
    const comp = o.compress !== false && this.gpu.bc && w % 4 === 0 && h % 4 === 0, srgb = o.kind === 'color';
    const raw: GPUTextureFormat = srgb ? 'rgba8unorm-srgb' : 'rgba8unorm', fmt: GPUTextureFormat = !comp ? raw : o.kind === 'normal' ? 'bc5-rg-unorm' : o.kind === 'gray' ? 'bc4-r-unorm' : srgb ? 'bc7-rgba-unorm-srgb' : 'bc7-rgba-unorm';
    // block compressed levels must be made of whole blocks at level 0 only; smaller levels are padded
    const out = d.createTexture({ size: [w, h, layers], format: fmt, mipLevelCount: mips, usage: U.TEXTURE_BINDING | U.COPY_DST | U.COPY_SRC, label: o.label });
    const tmp = d.createTexture({ size: [w, h], format: 'rgba8unorm', mipLevelCount: mips, usage: U.TEXTURE_BINDING | U.STORAGE_BINDING | U.COPY_DST | U.COPY_SRC | U.RENDER_ATTACHMENT, label: 'staging' });
    const unit = o.kind === 'gray' ? 8 : 16, trash: GPUBuffer[] = []; let bytes = 0;
    for (let layer = 0; layer < layers; layer++) {
      await this.put(list ? list[layer] : img, tmp, w, h, list ? 0 : layer * h);
      const enc = d.createCommandEncoder(); o.change?.(enc, tmp);
      for (let m = 1; m < mips; m++) {
        const p = enc.beginComputePass(); p.setPipeline(mip); p.setBindGroup(0, d.createBindGroup({ layout: mip.getBindGroupLayout(0), entries: [{ binding: 0, resource: tmp.createView({ baseMipLevel: m - 1, mipLevelCount: 1 }) }, { binding: 1, resource: tmp.createView({ baseMipLevel: m, mipLevelCount: 1 }) }, { binding: 2, resource: { buffer: this.modes[o.kind] } }] }));
        p.dispatchWorkgroups(Math.ceil(Math.max(1, w >> m) / 8), Math.ceil(Math.max(1, h >> m) / 8)); p.end();
      }
      for (let m = 0; m < mips; m++) {
        const mw = Math.max(1, w >> m), mh = Math.max(1, h >> m); if (!comp) { enc.copyTextureToTexture({ texture: tmp, mipLevel: m }, { texture: out, mipLevel: m, origin: [0, 0, layer] }, [mw, mh]); bytes += mw * mh * 4; continue; }
        const bw = Math.ceil(mw / 4), bh = Math.ceil(mh / 4), row = Math.ceil(bw / 16) * 16, st = d.createBuffer({ size: row * bh * 16, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC }), u = d.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }); trash.push(st, u);
        d.queue.writeBuffer(u, 0, new Uint32Array([row, unit === 8 || o.kind === 'normal' ? 1 : 0, bh, bw])); const p = enc.beginComputePass(); p.setPipeline(bc);
        p.setBindGroup(0, d.createBindGroup({ layout: bc.getBindGroupLayout(0), entries: [{ binding: 0, resource: tmp.createView({ baseMipLevel: m, mipLevelCount: 1 }) }, { binding: 1, resource: { buffer: st } }, { binding: 2, resource: { buffer: u } }] })); p.dispatchWorkgroups(Math.ceil(bw / 8), Math.ceil(bh / 8)); p.end();
        if (unit === 16) enc.copyBufferToTexture({ buffer: st, bytesPerRow: row * 16, rowsPerImage: bh }, { texture: out, mipLevel: m, origin: [0, 0, layer] }, [bw * 4, bh * 4]); else this.copyHalf(half, enc, st, out, m, layer, row, bw, bh, trash);
        bytes += bw * bh * unit;
      }
      d.queue.submit([enc.finish()]);
    }
    tmp.destroy(); d.queue.onSubmittedWorkDone().then(() => trash.forEach(b => b.destroy())); this.bytes += bytes; return out;
  }

  /** BC4 uses 8 byte blocks, the compressor writes 16: keep the first half. */
  private copyHalf(half: GPUComputePipeline, enc: GPUCommandEncoder, st: GPUBuffer, out: GPUTexture, m: number, layer: number, row: number, bw: number, bh: number, trash: GPUBuffer[]) {
    const d = this.gpu.device;
    const r8 = Math.ceil(bw / 32) * 32, b = d.createBuffer({ size: r8 * bh * 8, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC }), u = d.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }); trash.push(b, u); d.queue.writeBuffer(u, 0, new Uint32Array([r8, row, bh, 0]));
    const p = enc.beginComputePass(); p.setPipeline(half); p.setBindGroup(0, d.createBindGroup({ layout: half.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: st } }, { binding: 1, resource: { buffer: b } }, { binding: 2, resource: { buffer: u } }] })); const n = Math.ceil(row * bh / 64); p.dispatchWorkgroups(Math.min(n, 65535)); p.end();
    enc.copyBufferToTexture({ buffer: b, bytesPerRow: r8 * 8, rowsPerImage: bh }, { texture: out, mipLevel: m, origin: [0, 0, layer] }, [bw * 4, bh * 4]);
  }
}
