/** Road, land beside it and the water in the ditches. Data: pipeline/road (docs/road.md), materials: wgsl/road_common, road, land, water. */
import type { Loader } from '../core/loader';
import { Pipes } from '../core/pipes';
import { bufferOf, shader } from '../core/gpu';
import { depthState, entry, layoutOf } from './layouts';
import type { Renderer } from './renderer';
import type { FrameInput, Piece, StageSet, WorldPart, WorldView } from './parts';
import { LENGTH, REACH, reflect, type End } from '../world/ends';
import type { Stage } from '../world/stages';
import type { Track } from '../world/track';
import { WIDE_CODE, widen } from '../world/wide';
import { SHARED_GROUND } from './shared';
import { wideLand, wideRoad, wideWater } from './wide';
import { trackTexture } from './outside_tracks';
import { ACROSS, REACH as ASIDE, STEP, WIDE, landRows, placeLand, runoff } from './weather/runoff';
import boil from '../rain/boil.wgsl?raw';
import windy from '../rain/windy.wgsl?raw';
import rings from '../rain/rings.wgsl?raw';
import besideCode from '../rain/runoff.wgsl?raw';
import trackCode from './wgsl/outside_tracks.wgsl?raw';
import common from './wgsl/road_common.wgsl?raw';
import roadCode from './wgsl/road.wgsl?raw';
import landCode from './wgsl/land.wgsl?raw';
import waterCode from './wgsl/water.wgsl?raw';

/** Text of the shader module of the ground, without SHARED_GROUND in front of it. */
export const GROUND_CODE = [rings, trackCode, WIDE_CODE, common, windy, boil, besideCode, roadCode, landCode, waterCode].join('\n');

interface TexInfo { file: string; size: [number, number]; layers: number; srgb: boolean; compress?: boolean }
interface RoadMeta { rows: number; cols: number; lods: { first: number; count: number; until: number }[] }
interface LandMeta { bands: string[]; bandColumn: number; lodUntil: Record<string, number[]>; water: { cell: number; first: number[] } }
/** id = number of the chunk + copy << 14 (0 = the stage, 1, 2 = its mirror image behind the start and the finish, src/world/ends.ts) */
interface Draw { first: number; count: number; base: number; id: number }
/** What a view draws. The entries are used again in every picture (n = how many count), so that nothing has to be thrown away. */
class List { all: (Draw & { dist: number })[] = []; n = 0; add(first: number, count: number, base: number, id: number, dist: number) { const q = this.all[this.n++] ??= { first, count, base, id, dist }; q.first = first; q.count = count; q.base = base; q.id = id; q.dist = dist; }
  /** from near to far; the order hardly changes from picture to picture */
  sort() { const a = this.all; for (let i = 1; i < this.n; i++) { const q = a[i]; let k = i - 1; while (k >= 0 && a[k].dist > q.dist) { a[k + 1] = a[k]; k--; } a[k + 1] = q; } } }
interface Lists { road: List; land: List; water: List }
/** Something that is drawn as a whole: chunk, copy, ball or box around it. */
interface Ball { i: number; end: End; x: number; y: number; z: number; r: number }
interface Box { i: number; end: End; lo: [number, number, number]; hi: [number, number, number] }
/** Place of the planes around the view in ViewData.f. */
const PLANES_AT = 92;
/** Is a ball (relative to the camera) inside of the view? */
const inView = (f: ArrayLike<number>, x: number, y: number, z: number, r: number) => { for (let o = PLANES_AT; o < PLANES_AT + 20; o += 4) if (f[o] * x + f[o + 1] * y + f[o + 2] * z + f[o + 3] < -r) return false; return true; };
const SHIFT = 14, idOf = (q: { i: number; end: End }) => q.i + (q.end << SHIFT);
/** The copies of a piece of the stage from s0 to s1. */
const copies = (mirror: boolean, s0: number, s1: number): End[] => !mirror ? [0] : [0, ...(s0 < REACH ? [1 as End] : []), ...(s1 > LENGTH - REACH ? [2 as End] : [])];
type Kind = 'road' | 'land' | 'water';

const A = (format: GPUVertexFormat, offset: number, shaderLocation: number): GPUVertexAttribute => ({ format, offset, shaderLocation });
const BUFFERS: Record<Kind, GPUVertexBufferLayout> = {
  road: { arrayStride: 36, attributes: [A('snorm16x4', 0, 0), A('snorm16x2', 8, 1), A('float32x2', 12, 2), A('snorm16x4', 20, 3), A('unorm8x4', 28, 4), A('uint32', 32, 5)] },
  land: { arrayStride: 20, attributes: [A('snorm16x4', 0, 0), A('snorm8x2', 8, 1), A('unorm8x2', 10, 2), A('unorm8x4', 12, 3), A('uint32', 16, 4)] },
  water: { arrayStride: 24, attributes: [A('float32x3', 0, 0), A('float32', 12, 1), A('float32x2', 16, 2)] },
};

/** The ground of one stage. */
interface Laid { group: GPUBindGroup; vb: Record<Kind, GPUBuffer>; ib: Record<Kind, GPUBuffer>; roadMeta: RoadMeta; landMeta: LandMeta; landChunks: Float32Array; roads: Ball[]; lands: Box[]; waters: Ball[]; /** works out where the water goes that runs off the road, when it rains in the new way for the first time (weather/runoff.ts) */ soak: (() => void) | null }

export class Ground implements WorldPart, Piece {
  readonly name = 'ground'; readonly atEnd = true; readonly layout: GPUBindGroupLayout; readonly module: GPUShaderModule; private now: Laid | null = null; /** samplers and textures: the first bindings of the group */ private surfaces: GPUBindingResource[] = [];
  private lists = new Map<WorldView, Lists>(); private pipes: Pipes;
  /** for tests: which parts are drawn */
  show: Record<Kind, boolean> = { road: true, land: true, water: true };
  /** triangles in the last main view */
  triangles = 0;

  /** test: values for `override` numbers of the shaders, another text instead of GROUND_CODE, more shader text, ending of the fragment functions of the main view (test/road.ts) */
  constructor(private R: Renderer, private test: { constants?: Record<string, number>; text?: string; code?: string; entry?: string } = {}) {
    const { tex, smp, sto } = entry, F = 2; this.pipes = new Pipes(R.gpu.device); this.layout = layoutOf(R.gpu, 'ground', [{ ...smp(0), visibility: F }, { ...smp(1), visibility: F }, tex(2, 'float', '2d', F), tex(3, 'float', '2d', F), tex(4, 'float', '2d', F), tex(5, 'float', '2d-array', F), tex(6, 'float', '2d-array', F), tex(7, 'float', '2d-array', F), sto(8), sto(9), tex(10, 'float', '2d', F)]);
    this.module = shader(R.gpu.device, SHARED_GROUND + '\n' + (test.text ?? GROUND_CODE) + (test.code ?? ''), 'ground');
  }

  get ready() { return !!this.now; }

  /** What all stages share: surfaces and shaders. */
  async load(loader: Loader) {
    const d = this.R.gpu.device, tex = await loader.json<Record<string, TexInfo>>('stage/tex.json'), load = async (k: string) => { const t = tex[k]; return this.R.textures.file(loader, 'stage/' + t.file, { kind: t.srgb ? 'color' : 'data', layers: t.layers, compress: t.compress ?? t.srgb, label: k }); };
    const pipes = Promise.all(this.R.worlds.flatMap(v => (v.target === 'main' ? ['road', 'land', 'water'] as Kind[] : ['road', 'land'] as Kind[]).flatMap(k => [false, true].map(flip => this.pipes.ahead(...this.plan(k, v, flip))))));
    const [ac, an, ck, tc, tn, no] = await Promise.all(['road_agg_c', 'road_agg_n', 'road_crack', 'tile_c', 'tile_n', 'noise'].map(load)), layers = (t: GPUTexture) => t.createView({ dimension: '2d-array' });
    const sampler = (maxAnisotropy: number) => d.createSampler({ magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear', addressModeU: 'repeat', addressModeV: 'repeat', maxAnisotropy }); this.surfaces = [sampler(16), sampler(4), ac.createView(), an.createView(), ck.createView(), layers(tc), layers(tn), layers(no)]; await pipes;
  }

  /** The ground of a stage. */
  async stage(q: Stage, loader: Loader, track: Track): Promise<StageSet> {
    const d = this.R.gpu.device, U = GPUBufferUsage, [road, land] = await Promise.all([loader.pack<RoadMeta>(q.dir + 'road.pack'), loader.pack<LandMeta>(q.dir + 'land.pack')]), roads: Ball[] = [], lands: Box[] = [], waters: Ball[] = [], twice = (s0: number, s1: number) => copies(q.mirror, s0, s1);
    const [rv, ri, rc, lv, li, lc, wv, wi] = await Promise.all([road.bytes('vb'), road.bytes('ib'), road.get<Float32Array>('chunks'), land.bytes('vb'), land.bytes('ib'), land.get<Float32Array>('chunks'), land.get<Float32Array>('water_vb'), land.get<Uint32Array>('water_ib')]);
    if (q.wide) { wideRoad(rv, rc, (road.meta as RoadMeta & { scale: number }).scale); wideLand(lv, new Uint32Array(li.buffer, li.byteOffset, li.byteLength / 4), lc, track); wideWater(wv, track); }
    const vertex = (a: ArrayBufferView, l: string) => bufferOf(d, a, U.VERTEX, l), index = (a: ArrayBufferView, l: string) => bufferOf(d, a, U.INDEX, l);
    const vb = { road: vertex(rv, 'road vertices'), land: vertex(lv, 'land vertices'), water: vertex(wv, 'ditch vertices') }, ib = { road: index(ri, 'road indices'), land: index(li, 'land indices'), water: index(wi, 'ditch indices') };
    for (let i = 0; i < rc.length / 8; i++) for (const end of twice(rc[i * 8 + 3], rc[i * 8 + 4])) roads.push({ i, end, ...reflect(end, { x: rc[i * 8], y: rc[i * 8 + 1] }), z: rc[i * 8 + 2], r: rc[i * 8 + 5] });
    for (let i = 0; i < lc.length / 20; i++) {
      const [x0, y0, z0, x1, y1, z1] = lc.subarray(i * 20 + 4, i * 20 + 10); for (const end of twice(lc[i * 20 + 16], lc[i * 20 + 17])) { const c = [[x0, y0], [x1, y0], [x0, y1], [x1, y1]].map(([x, y]) => reflect(end, { x, y })), X = c.map(p => p.x), Y = c.map(p => p.y); lands.push({ i, end, lo: [Math.min(...X), Math.min(...Y), z0], hi: [Math.max(...X), Math.max(...Y), z1] }); }
    }
    // a ball around every piece of ditch water
    const first = land.meta.water.first, cell = land.meta.water.cell;
    for (let i = 0; i < first.length - 1; i++) {
      if (first[i + 1] <= first[i]) continue; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, z = 0; for (let k = first[i]; k < first[i + 1]; k++) { const o = wi[k] * 6; x0 = Math.min(x0, wv[o]); x1 = Math.max(x1, wv[o]); y0 = Math.min(y0, wv[o + 1]); y1 = Math.max(y1, wv[o + 1]); z = wv[o + 2]; }
      for (const end of twice(i * cell, (i + 1) * cell)) waters.push({ i, end, ...reflect(end, { x: (x0 + x1) / 2, y: (y0 + y1) / 2 }), z, r: Math.hypot(x1 - x0, y1 - y0) / 2 + 1 });
    }
    // behind the chunks of the land there is room for the water beside the road: rows of the ditches, hollows, and a last row that tells where they begin (all 0: nothing there yet)
    const rows = Math.floor(track.length / STEP) + 1, across = 2 * Math.round(ASIDE / ACROSS) + 1, r0 = lc.length / 4, r1 = r0 + rows * 2 * WIDE / 4, r2 = r1 + Math.ceil(rows * across / 16), room = new Float32Array((r2 + 1) * 4); room.set(lc);
    const whose = q.map ? landRows(new Uint32Array(li.buffer, li.byteOffset, li.byteLength / 4), lc) : null;
    const pieces = [bufferOf(d, rc, U.STORAGE, 'road chunks'), bufferOf(d, room, U.STORAGE, 'land chunks')], group = d.createBindGroup({ layout: this.layout, label: 'ground', entries: [...this.surfaces, ...pieces.map(buffer => ({ buffer })), trackTexture(this.R.gpu).createView()].map((resource, binding) => ({ binding, resource })) });
    const all: Laid = { group, vb, ib, roadMeta: road.meta, landMeta: land.meta, landChunks: lc, roads, lands, waters, soak: () => { const q0 = this.R.gpu.queue, w = runoff(track, q.wide ? widen : undefined), cells = new Uint8Array((r2 - r1) * 16); cells.set(w.hollows); if (whose) { placeLand(lv, whose, lc, track); q0.writeBuffer(vb.land, 0, lv as Uint8Array<ArrayBuffer>); q0.writeBuffer(pieces[1], 0, lc as Float32Array<ArrayBuffer>); } q0.writeBuffer(pieces[1], r0 * 16, w.ditch as Float32Array<ArrayBuffer>); q0.writeBuffer(pieces[1], r1 * 16, cells); q0.writeBuffer(pieces[1], r2 * 16, new Float32Array([r0, rows, across, r1])); } }; return { show: () => { this.now = all; this.lists.clear(); }, free: () => { for (const b of [...pieces, ...Object.values(vb), ...Object.values(ib)]) b.destroy(); } };
  }
  bare() { this.now = null; }
  /** The first picture with the new rain on this stage. */
  prepare(i: FrameInput) { const N = this.now; if (i.pour && N?.soak) { const f = N.soak; N.soak = null; f(); } }

  /** flip = pipeline of the mirrored copies, whose triangles turn the other way round; the main view draws both sides, there one pipeline does for all. */
  private descriptor(kind: Kind, v: WorldView, flip = false): GPURenderPipelineDescriptor {
    const d = this.R.gpu.device, module = this.module, main = v.target === 'main', frontFace = flip ? (v.frontFace === 'cw' ? 'ccw' : 'cw') : v.frontFace;
    return { label: `${kind} ${v.name}`, layout: d.createPipelineLayout({ bindGroupLayouts: [this.R.frameLayout, this.R.aroundLayout, this.layout] }), vertex: { module, entryPoint: kind + '_vs', buffers: [BUFFERS[kind]] }, primitive: { topology: 'triangle-list', cullMode: main || kind === 'water' || (kind === 'land' && v.target === 'mirror') ? 'none' : 'back', frontFace }, depthStencil: depthState(), ...(v.format ? { fragment: { module, entryPoint: kind + (main ? this.test.entry ?? '_fs' : '_far'), targets: [{ format: v.format }], constants: main ? this.test.constants ?? {} : {} } } : {}) };
  }
  private plan(kind: Kind, v: WorldView, flip: boolean): [string, () => GPURenderPipelineDescriptor] { flip &&= v.target !== 'main'; return [`${kind} ${v.format} ${v.frontFace} ${v.target}${flip ? ' flip' : ''}`, () => this.descriptor(kind, v, flip)]; }

  /** Choose chunks and levels of detail for a view: road, then land from near to far, then the ditches. */
  cull(_: GPUCommandEncoder, v: WorldView) {
    const N = this.now; if (!N) return; let L = this.lists.get(v); if (!L) this.lists.set(v, L = { road: new List(), land: new List(), water: new List() }); const { road, land, water } = L, main = v.target === 'main', f = v.data.f, pos = v.data.pos, cx = pos[0], cy = pos[1], cz = pos[2], coarse = main ? 0 : 1; let tris = 0; road.n = land.n = water.n = 0;
    // long lenses bring things closer: f[75] = tangent of half the width of the picture, .65 in the cockpit
    const scale = (f[83] || 1) * (main ? Math.min(1, Math.max(f[75] / .65, .15)) : 1);
    if (this.show.road) {
      const m = N.roadMeta, lods = m.lods, last = lods.length - 1, step = m.rows * m.cols;
      for (let i = 0; i < N.roads.length; i++) {
        const q = N.roads[i], x = q.x - cx, y = q.y - cy, z = q.z - cz, dist = Math.max(0, Math.sqrt(x * x + y * y + z * z) - q.r); if (dist > v.far || !inView(f, x, y, z, q.r)) continue; let k = 0; while (k < last && dist * scale > lods[k].until) k++;
        const l = lods[Math.min(last, k + coarse)]; road.add(l.first, l.count, q.i * step, idOf(q), dist); tris += l.count / 3;
      }
    }
    if (this.show.land) {
      const c = N.landChunks, m = N.landMeta;
      for (let i = 0; i < N.lands.length; i++) {
        const b = N.lands[i], lo = b.lo, hi = b.hi, lx = lo[0] - cx, ly = lo[1] - cy, lz = lo[2] - cz, hx = hi[0] - cx, hy = hi[1] - cy, hz = hi[2] - cz; let out = false; for (let q = PLANES_AT; q < PLANES_AT + 20 && !out; q += 4) out = (f[q] > 0 ? hx : lx) * f[q] + (f[q + 1] > 0 ? hy : ly) * f[q + 1] + (f[q + 2] > 0 ? hz : lz) * f[q + 2] + f[q + 3] < 0; if (out) continue;
        const x = Math.max(lx, -hx, 0), y = Math.max(ly, -hy, 0), z = Math.max(lz, -hz, 0), dist = Math.sqrt(x * x + y * y + z * z); if (dist > v.far) continue; const o = b.i * 20, u = m.lodUntil[m.bands[c[o + m.bandColumn]]], k = Math.min(2, (dist * scale > u[1] ? 2 : dist * scale > u[0] ? 1 : 0) + coarse), count = c[o + 11 + k * 2]; if (count > 0) { land.add(c[o + 10 + k * 2], count, 0, idOf(b), dist); tris += count / 3; }
      }
      land.sort();
    }
    if (this.show.water && main) { const w = N.landMeta.water.first; for (let i = 0; i < N.waters.length; i++) { const q = N.waters[i]; if (inView(f, q.x - cx, q.y - cy, q.z - cz, q.r)) { const count = w[q.i + 1] - w[q.i]; water.add(w[q.i], count, 0, idOf(q), 0); tris += count / 3; } } }
    if (main) this.triangles = tris;
  }

  draw(pass: GPURenderPassEncoder, v: WorldView) {
    const L = this.lists.get(v), N = this.now; if (!N || !L) return; pass.setBindGroup(1, v.around); pass.setBindGroup(2, N.group);
    this.run(pass, v, N, 'road', 'uint16', L.road); this.run(pass, v, N, 'land', 'uint32', L.land); this.run(pass, v, N, 'water', 'uint32', L.water);
  }
  private run(pass: GPURenderPassEncoder, v: WorldView, N: Laid, kind: Kind, format: GPUIndexFormat, l: List) {
    if (!l.n) return; pass.setVertexBuffer(0, N.vb[kind]); pass.setIndexBuffer(N.ib[kind], format); const main = v.target === 'main';
    for (let turn = 0; turn < (main ? 1 : 2); turn++) {
      let ready = false; for (let i = 0; i < l.n; i++) { const q = l.all[i]; if (!main && (q.id >> SHIFT ? 1 : 0) !== turn) continue; if (!ready) { pass.setPipeline(this.pipes.get(...this.plan(kind, v, turn > 0))); ready = true; } pass.drawIndexed(q.count, 1, q.first, q.base, q.id); }
    }
  }
}
