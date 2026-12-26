/** Plants, trees and stones: a few hundred shapes, half a million instances, chosen and drawn by the graphics card. */
import { breathe } from '../core/flow';
import type { Gpu } from '../core/gpu';
import { Pipes } from '../core/pipes';
import { bufferOf, shader } from '../core/gpu';
import type { Loader } from '../core/loader';
import type { Pack } from '../core/pack';
import { DEPTH, HDR, depthState, entry, layoutOf } from './layouts';
import type { Textures } from '../core/textures';
import { season } from '../world/season';
import { lightOf } from '../world/lights';
import type { Stage } from '../world/stages';
import type { Track } from '../world/track';
import { NEAR_VERTEX, type Nearby } from './nearby';
import { giveWay, swardOf, together, type Grown, type Meadow } from './meadow';
import { GRASS } from './post/tuned';
import type { StageSet } from './parts';
import { widePlants } from './wide';
import cullCode from './wgsl/scatter_cull.wgsl?raw';
import { Cells, type Cone } from './cells';
import bendCode from './weather/bend.wgsl?raw';
import { stalks } from './weather/leaves';
import vegCode from './wgsl/scatter.wgsl?raw';
import shadeCode from './wgsl/scatter_shade.wgsl?raw';
import skinCode from './wgsl/near_skin.wgsl?raw';
import nearCode from './wgsl/scatter_near.wgsl?raw';

/** scan, card = the second models (nearby.ts): scanned rock and wood, cut-outs of leaves; blade = plants of the meadow (meadow.ts): drawn like cards, out of files of their own */
type Mat = 'leaf' | 'bark' | 'rock' | 'wood' | 'impostor' | 'scan' | 'card' | 'blade';
type Kind = 'solid' | 'scan' | 'leaf' | 'card' | 'blade' | 'impostor';
const KINDS: Kind[] = ['solid', 'scan', 'leaf', 'card', 'blade', 'impostor'], kindOf = (m: Mat): Kind => m === 'leaf' || m === 'impostor' || m === 'scan' || m === 'card' || m === 'blade' ? m : 'solid', isNear = (k: Kind) => k === 'scan' || k === 'card';
interface PartMeta { mat: Mat; zlo: number; zhi: number; first: number; count: number; tex?: number; tex2?: number }
export interface VariantMeta { kind: string; height: number; radius: number; lo: number[]; size: number[]; lods: { tris: number; until: number; parts: PartMeta[] }[]; impostor: number | null; /** metres at which it is two pixels high */ far?: number; /** from here on only the share thin / distance is drawn */ thin?: number; /** a flower of the meadow: F10 switches them by themselves */ flower?: boolean; vary?: { tint0: number[]; tint1: number[]; bright: number[] } }
interface VegMeta { variants: Record<string, VariantMeta>; impostors?: any[]; bark?: { name: string; uvTile: number }[] }
export interface ScatterMeta { variants: string[]; tilt?: number[]; classes: { name: string; first: number; count: number; cell: number[] }[]; big: string[]; /** most plants of a shape that one view can hold; missing = counted here, for cells that follow each other along the road */ near?: number[]; /** cells out of sight between two others are looked through with them when they hold no more plants than this: fewer, longer ranges */ gap?: number; /** metres up to which a class is drawn */ far?: Record<string, number>; /** classes that keep their finer shapes longer: where one looks down on them from a mountain, the coarse ones look like leaves of a maple */ longer?: Record<string, number> }

export interface ViewOptions { name: string; lodMin: number; lodMax: number; maxDist: number; /** smaller things (radius / distance) are left out */ minSize: number; /** finest level for plants without an impostor (4 = the fifth, a handful of triangles) */ small?: number; mask?: boolean; classes?: (name: string) => boolean; formats: GPUTextureFormat[]; frontFace?: GPUFrontFace; depthOnly?: boolean; /** a second target says how far everything has moved since the last picture (weather/bend.wgsl) */ moved?: boolean }

interface Bucket { variant: number; /** levels of detail that use it: the coarsest one also stands in for missing ones */ lods: number[]; part: PartMeta; base: number; cap: number }
/** How easily a plant gives way to the new wind: 1 = tall grass, a birch. Whatever is not in here lies still. */
const GIVE: Record<string, number> = { grass_tall: 1, grass_short: 1, fern: .72, bracken: .66, heather: .34, blueberry: .36, lingonberry: .28, moss: .1, spruce_edge: .75, spruce_deep: .7, young_spruce: .95, pine: .82, birch: 1.12, small_birch: 1.4, rowan: 1.25, shrub: 1.25, sapling: 1.5,
  /* the meadow of the summer: grasses lie down like our own ones, clover is a carpet, tall flowers have stiff stems */ meadow_wild: .95, meadow_tall: 1, meadow_cocksfoot: 1, meadow_velvet: 1, meadow_clover: .5, meadow_heads: .5, meadow_buttercup: .9, meadow_daisy: .85, meadow_parsley: .7, meadow_lupin: .6, meadow_goldenrod: .65, meadow_campion: .6, meadow_thrift: .6 };
const RANGE = 256, STRIDE = 40, VARY = { tint0: [1.11, 1.01, .94], tint1: [.89, .99, 1.06], bright: [.82, 1.18] };

export class ScatterView {
  args!: GPUBuffer; list!: GPUBuffer; draw!: GPUBindGroup; cull: GPUBindGroup | null = null; maskTexture: GPUTexture | null = null; bundle: GPURenderBundle | null = null; /** the same into two targets, while the new wind blows */ moved: GPURenderBundle | null = null; ranges!: GPUBuffer; readonly rangeData = new ArrayBuffer(RANGE * 256); count = 0;
  constructor(readonly o: ViewOptions) {}
}

/** What depends on the shapes: other ones come with nearby.ts. */
interface Tables { /** for this choice */ key: string; /** metres up to which each class is drawn */ reach: number[]; variantBuf: GPUBuffer; partBuf: GPUBuffer; zero: GPUBuffer; buckets: Bucket[]; listSize: number; argsInit: Uint32Array }
/** The plants of one stage. */
interface Planted extends Tables { inst: GPUBuffer; sd: GPUBuffer; tables(): Tables; classes: { name: string; maxDist: number; cells: Cells }[]; gap: number; names: string[]; count: number; /** the summer has a meadow here; shown = our own grass gives way to it at the moment */ grown: Grown | null; shown: boolean; /** plants are green in this light */ summer: boolean; /** how high and how dense the small plants stand (wgsl/sward.wgsl) */ sward: GPUTexture | null }

export class Scatter {
  /** the shapes of all plants, for every stage */ private vb!: GPUBuffer; private ib!: GPUBuffer; private shapes: Record<string, VariantMeta> = {};
  /** what stands on this stage; null = no stage yet, or none of its plants */ private now: Planted | null = null;
  private cullLayout: GPUBindGroupLayout; private drawLayout: GPUBindGroupLayout; private matLayout: GPUBindGroupLayout; private cullPipe!: GPUComputePipeline; private finishPipe!: GPUComputePipeline; /** surfaces of bark, stone and far trees; the second one has the bark with roughness and hollows (pipeline/veg/near/bark.py) */ private material!: GPUBindGroup; private material2: GPUBindGroup | null = null; private white: GPUTexture; private nearLayout: GPUBindGroupLayout; private nearMaterial: GPUBindGroup | null = null;
  readonly views: ScatterView[] = []; instances = 0; private pipes: Pipes;
  maxDist: Record<string, number> = {}; /** shapes in the order of the variants, for the tools */ names: string[] = [];

  constructor(private gpu: Gpu, private frameLayout: GPUBindGroupLayout, private shared: string, private nearby: Nearby, private meadow: Meadow) {
    const { sto, rw, uni, tex } = entry; const C = 4; this.pipes = new Pipes(gpu.device);
    this.cullLayout = layoutOf(gpu, 'scatter cull', [sto(0, C), sto(1, C), sto(2, C), rw(3), rw(4), uni(5, true, C), tex(6, 'float', '2d', C)]);
    this.drawLayout = layoutOf(gpu, 'scatter draw', [sto(0), sto(1), sto(2), sto(3)]);
    this.matLayout = layoutOf(gpu, 'scatter material', [tex(0, 'float', '2d-array', 2), tex(1, 'float', '2d-array', 2), tex(2, 'float', '2d-array', 2), tex(3, 'float', '2d-array', 2), tex(4, 'float', '2d-array', 2), sto(5), uni(8, false, 2)]);
    this.nearLayout = layoutOf(gpu, 'scatter near', [tex(6, 'float', '2d-array', 2), tex(7, 'float', '2d-array', 2)]);
    this.white = gpu.device.createTexture({ size: [1, 1], format: 'r8unorm', usage: 6 }); gpu.queue.writeTexture({ texture: this.white }, new Uint8Array([255, 0, 0, 0]), { bytesPerRow: 256 }, [1, 1]);
  }

  /** What all stages share: shapes, surfaces, shaders. */
  async load(loader: Loader, textures: Textures) {
    const d = this.gpu.device, V = GPUBufferUsage, [veg, litter] = await Promise.all([loader.pack<VegMeta>('veg/veg.pack').catch(() => { console.warn('no plants yet'); return null; }), loader.pack<VegMeta>('stage/litter.pack').catch(() => null)]), shapes = this.shapes = { ...veg?.meta.variants } as Record<string, VariantMeta>, surfaces = this.materials(loader, textures, veg?.meta), near = this.nearby.load(loader, textures).then(() => { const N = this.nearby; if (N.vb) this.nearMaterial = d.createBindGroup({ layout: this.nearLayout, entries: [{ binding: 6, resource: N.base }, { binding: 7, resource: N.nrm }] }); });
    let [vb, ib] = await Promise.all([veg?.bytes('vb') ?? new Uint8Array(0), veg?.bytes('ib') ?? new Uint8Array(0)]);
    if (litter) {                                                            // leaves, stones and twigs on the road: a second file of the same kind behind the first
      const [vb2, ib2] = await Promise.all([litter.bytes('vb'), litter.bytes('ib')]), nv = vb.byteLength / 20, ni = ib.byteLength / 4, V2 = new Uint8Array(vb.byteLength + vb2.byteLength), I2 = new Uint32Array(ni + ib2.byteLength / 4); V2.set(vb); V2.set(vb2, vb.byteLength); I2.set(new Uint32Array(ib.buffer, ib.byteOffset, ni)); new Uint32Array(ib2.buffer, ib2.byteOffset, ib2.byteLength / 4).forEach((x, i) => { I2[ni + i] = x + nv; });
      vb = V2; ib = new Uint8Array(I2.buffer); for (const [k, m] of Object.entries(litter.meta.variants)) shapes[k] = { ...m, lods: m.lods.map(l => ({ ...l, parts: l.parts.map(p => ({ ...p, first: p.first + ni })) })) };
    }
    // the vertices of bark and stone carry the number of their texture where leaves have their translucency; leaves have no picture, so their place in it is free (weather/leaves.ts)
    const tags = async (vb: Uint8Array, iu: Uint32Array, all: VariantMeta[]) => { for (const m of all) { await breathe(); for (const l of m.lods) for (const p of l.parts) if (p.mat === 'leaf') for (let i = p.first; i < p.first + p.count; i++) vb.fill(0, iu[i] * 20 + 16, iu[i] * 20 + 20); else if (p.tex2 === undefined) for (let i = p.first; i < p.first + p.count; i++) vb[iu[i] * 20 + 11] = p.tex ?? 255; } await breathe(); };
    await tags(vb, new Uint32Array(ib.buffer, ib.byteOffset, ib.byteLength / 4), Object.values(shapes));
    this.leaves = async () => { const again = await loader.pack<VegMeta>('veg/veg.pack'), [v, i] = await Promise.all([again.bytes('vb'), again.bytes('ib')]), iu = new Uint32Array(i.buffer, i.byteOffset, i.byteLength / 4), all = Object.values(again.meta.variants); await tags(v, iu, all); await stalks(v, iu, all, breathe); for (let at = 0; at < v.byteLength; at += 4e6) { d.queue.writeBuffer(this.vb, at, v as BufferSource, at, Math.min(4e6, v.byteLength - at)); await breathe(); } };
    this.vb = bufferOf(d, vb, V.VERTEX, 'veg vertices'); await breathe(); this.ib = bufferOf(d, ib, V.INDEX, 'veg indices');
    const cm = await this.gpu.flow.alone(() => shader(d, this.shared + cullCode, 'scatter cull')); this.module ??= await this.gpu.flow.alone(() => shader(d, this.code(), 'scatter')); const pl = d.createPipelineLayout({ bindGroupLayouts: [this.frameLayout, this.cullLayout] }), pipe = (entryPoint: string) => d.createComputePipelineAsync({ label: entryPoint, layout: pl, compute: { module: cm, entryPoint } }); [this.cullPipe, this.finishPipe] = await Promise.all([pipe('cull'), pipe('finish'), surfaces, near, ...this.views.flatMap(v => KINDS.map(k => this.pipes.ahead(...this.plan(k, v.o))))]);
  }

  /** Where they stand on this stage. */
  async stage(q: Stage, loader: Loader, track: Track): Promise<StageSet> {
    const d = this.gpu.device, V = GPUBufferUsage, [own, field] = await Promise.all([loader.pack<ScatterMeta>(q.dir + 'scatter.pack'), this.meadow.field(q, loader, this.nearLayout)]), shapes = this.shapes, M = this.meadow, bare = await Promise.all([own.bytes('inst'), own.has('sd') ? own.bytes('sd') : Promise.resolve(new Uint8Array(own.shape('inst')[0] * 4))]), grown = field && await together(own.meta, bare[0], bare[1], field), sc = { meta: grown?.meta ?? own.meta }, [inst, sd] = grown ? [grown.inst, grown.sd] : bare, shown = this.nearby.models.meadow; if (grown) giveWay(grown, shown);
    const n = inst.byteLength / 16, word = new Uint32Array(inst.buffer, inst.byteOffset, n * 4), pos = new Float32Array(inst.buffer, inst.byteOffset, n * 4); if (q.wide) widePlants(pos, new Int16Array(sd.buffer, sd.byteOffset, n * 2), track);
    // the slowest changing thing first: which shapes exist
    const names = sc.meta.variants, cls = new Int32Array(names.length).fill(0);
    sc.meta.classes.forEach((c, ci) => { for (let i = c.first; i < c.first + c.count; i++) cls[word[i * 4 + 3] >>> 24] = ci; });
    // the largest number of instances of a shape that can be near the camera at the same time
    await breathe();
    const near = sc.meta.near?.slice() ?? names.map(() => 0), RAD = 27; if (!sc.meta.near) for (const c of sc.meta.classes) { await breathe(); const cells = c.cell.length - 1, per = names.map(() => new Uint32Array(cells)); for (let k = 0; k < cells; k++) for (let i = c.cell[k]; i < c.cell[k + 1]; i++) per[word[i * 4 + 3] >>> 24][k]++; per.forEach((p, v) => { let m = 0; for (let k = 0; k < cells; k++) { let s = 0; for (let q = Math.max(0, k - RAD); q <= Math.min(cells - 1, k + RAD); q++) s += p[q]; m = Math.max(m, s); } near[v] = Math.max(near[v], m); }); }
    await breathe();
    const many = new Uint32Array(names.length); for (let i = 3; i < word.length; i += 4) many[word[i] >>> 24]++;
    const tables = (): Tables => {
    const wide = this.nearby.grass.reach / GRASS.reach, room = (v: number) => (wide > 1 && v >= own.meta.variants.length ? Math.min(many[v], Math.ceil(near[v] * wide ** 1.5)) : near[v]) + 8;   // the meadow may be drawn farther than its list was made for
    const vf = new Float32Array(names.length * STRIDE), vu = new Uint32Array(vf.buffer), buckets: Bucket[] = [], metas = names.map((k, v) => v >= own.meta.variants.length ? M.shape(k, this.nearby.models) : this.nearby.shape(k) ?? shapes[k] ?? null); let base = 0, missing = 0; names.forEach((name, v) => {
      const m = metas[v], o = v * STRIDE; if (!m) { if (v < own.meta.variants.length) missing++; vf[o + 21] = 0; return; } const more = sc.meta.longer?.[sc.meta.classes[cls[v]].name] ?? 1, u = m.lods.map((l, k) => k > 0 ? l.until * more : l.until), last = m.lods.length - 1, tree = m.impostor != null, grass = v >= own.meta.variants.length ? wide : grown && /^(grass|sedge)/.test(name) ? Math.min(wide, 1) : 1, far = (this.maxDist[sc.meta.classes[cls[v]].name] ?? m.far ?? u[last] ?? 100) * grass, tone = m.vary ?? VARY;
      vf.set([...m.lo, m.radius, ...m.size, m.height, last > 0 ? u[0] : 1e9, last > 1 ? u[1] : 1e9, tree || last > 2 ? u[2] : 1e9, !tree && last > 3 ? u[3] : 1e9], o); vf.set([cls[v], tree ? Math.max(far, sc.meta.far?.[sc.meta.classes[cls[v]].name] ?? 1e3) : far, m.impostor ?? -1, sc.meta.tilt?.[v] ?? .04, ...tone.tint0, (m.thin ?? 0) * grass, ...tone.tint1, season(name, this.nearby.models.needles), ...tone.bright, 0, 0, GIVE[m.kind] ?? 0], o + 20);
      for (let l = 0; l < 4; l++) {
        if (l < 3 && l > last) { vu[o + 12 + l] = vu[o + 12 + last]; vu[o + 16 + l] = vu[o + 16 + last]; for (let k = 0; k < vu[o + 16 + last]; k++) buckets[vu[o + 12 + last] + k].lods.push(l); continue; }
        const parts = l < 3 ? m.lods[l].parts : tree ? [{ mat: 'impostor' as Mat, zlo: 0, zhi: m.height, first: 0, count: 6 }] : m.lods[3]?.parts ?? []; vu[o + 12 + l] = buckets.length; vu[o + 16 + l] = parts.length;
        for (const part of parts) { const cap = room(v); buckets.push({ variant: v, lods: [l], part, base, cap }); base += cap; }
      }
      if (!tree && last > 3) { vu[o + 34] = buckets.length; vu[o + 35] = m.lods[4].parts.length; for (const part of m.lods[4].parts) { const cap = room(v); buckets.push({ variant: v, lods: [4], part, base, cap }); base += cap; } }    // far away a handful of triangles is enough
    });
    if (missing) console.warn(missing, 'plants without a shape'); const B = buckets.length, pf = new Float32Array(B * 4), pu = new Uint32Array(pf.buffer), a = new Uint32Array(B * 5); buckets.forEach((b, i) => { pf[i * 4] = b.part.zlo; pf[i * 4 + 1] = b.part.zhi; pu[i * 4 + 2] = b.base; pu[i * 4 + 3] = b.cap; a.set(b.part.mat === 'impostor' ? [6, 0, 0, b.base, b.base] : [b.part.count, 0, b.part.first, 0, b.base], i * 5); });
    return { key: this.nearby.key, variantBuf: bufferOf(d, vf, V.STORAGE), partBuf: bufferOf(d, pf, V.STORAGE), zero: bufferOf(d, a, V.COPY_SRC), buckets, listSize: base, argsInit: a, reach: sc.meta.classes.map(c => { let md = 0; names.forEach((_, v) => { if (vf[v * STRIDE + 21] && near[v] && sc.meta.classes[cls[v]] === c) md = Math.max(md, vf[v * STRIDE + 21]); }); return md; }) }; }, first = tables();
    // cells of 10 m with a circle around them
    await breathe();
    const classes = sc.meta.classes.map((c, ci) => ({ name: c.name, maxDist: first.reach[ci], cells: new Cells(c.cell.slice(0, -1).map((first, k) => {
      const end = c.cell[k + 1]; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (let i = first; i < end; i++) { const x = pos[i * 4], y = pos[i * 4 + 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } return { first, count: end - first, x: (x0 + x1) / 2, y: (y0 + y1) / 2, r: end > first ? Math.hypot(x1 - x0, y1 - y0) / 2 + 3 : 0 };
    })) }));
    await breathe(); const all: Planted = { inst: bufferOf(d, inst, V.STORAGE, 'instances'), sd: bufferOf(d, sd, V.STORAGE, 'instance s, d'), ...first, tables, classes, gap: sc.meta.gap ?? 0, names, count: n, grown, shown, summer: !!lightOf(q.light)?.green, sward: field && await swardOf(d, field) };
    return { show: () => this.plant(all), free: () => { for (const b of [all.inst, all.sd, all.variantBuf, all.partBuf, all.zero]) b.destroy(); all.sward?.destroy(); } };
  }
  bare() { this.now = null; this.instances = 0; }
  /** Other shapes were chosen (nearby.ts): the same plants at the same places, the lists for them made anew. */
  choose() { if (this.now) this.plant(this.now); }
  private plant(all: Planted) { if (all.key !== this.nearby.key) { for (const b of [all.variantBuf, all.partBuf, all.zero]) b.destroy(); Object.assign(all, all.tables()); all.classes.forEach((c, i) => { c.maxDist = all.reach[i]; }); const on = this.nearby.models.meadow; if (all.grown && on !== all.shown) { giveWay(all.grown, on); all.shown = on; this.gpu.queue.writeBuffer(all.inst, 0, all.grown.inst as Uint8Array<ArrayBuffer>); } } this.now = all; this.instances = all.count; this.names = all.names; for (const v of this.views) this.setup(v); }

  private async materials(loader: Loader, textures: Textures, meta: VegMeta | undefined) {
    const d = this.gpu.device, one = (c: number[], srgb = false) => { const t = d.createTexture({ size: [4, 4, 1], format: srgb ? 'rgba8unorm-srgb' : 'rgba8unorm', usage: 6 }); d.queue.writeTexture({ texture: t }, new Uint8Array(Array(16).fill(c).flat()), { bytesPerRow: 16 }, [4, 4]); return t; };
    const nb = Math.max(1, meta?.bark?.length ?? 1), pages = Math.max(1, (meta as any)?.impostorPages ?? 1), get = async (f: string, kind: 'color' | 'data' | 'normal', layers: number, fallback: GPUTexture) => { try { return await textures.file(loader, 'veg/' + f, { kind, label: f, layers }); } catch (e) { console.warn('missing', f, String(e)); return fallback; } };
    const second = (k: 'base' | 'nrm') => textures.file(loader, `veg/bark_pbr_${k}.avif`, { kind: k === 'base' ? 'color' : 'data', label: 'bark pbr ' + k, layers: nb }).catch(e => { console.warn('no second bark yet:', String(e)); return null; }), [bb, bn, ib, inr, ia, b2, n2] = await Promise.all([get('bark_base.avif', 'color', nb, one([110, 95, 80, 255], true)), get('bark_nrm.avif', 'data', nb, one([128, 128, 255, 255])), get('imp_base.avif', 'color', pages, one([40, 60, 30, 255], true)), get('imp_nrm.avif', 'data', pages, one([128, 128, 255, 128])), get('imp_ao.avif', 'data', pages, one([160, 60, 160, 255])), second('base'), second('nrm')]);
    const imps = meta?.impostors ?? [], f = new Float32Array(Math.max(1, imps.length) * 16); imps.forEach((m: any, i: number) => f.set([m.x, m.y, m.w, m.h, m.lo[0], m.lo[1], m.lo[2], m.page, m.size[0], m.size[1], m.size[2], m.azimuth0 ?? 0, m.center[0], m.center[1], m.center[2], m.radius], i * 16));
    const table = bufferOf(d, f, GPUBufferUsage.STORAGE), arr = (t: GPUTexture) => t.createView({ dimension: '2d-array' });
    const bound = (base: GPUTexture, nrm: GPUTexture, full: number) => d.createBindGroup({ layout: this.matLayout, entries: [{ binding: 0, resource: arr(base) }, { binding: 1, resource: arr(nrm) }, { binding: 2, resource: arr(ib) }, { binding: 3, resource: arr(inr) }, { binding: 4, resource: arr(ia) }, { binding: 5, resource: { buffer: table } }, { binding: 8, resource: { buffer: bufferOf(d, new Float32Array([full, 0, 0, 0]), GPUBufferUsage.UNIFORM) } }] });
    this.material = bound(bb, bn, 0); this.material2 = b2 && n2 ? bound(b2, n2, 1) : null;
  }

  addView(o: ViewOptions): ScatterView { const v = new ScatterView(o); this.views.push(v); this.setup(v); return v; }

  /** The lists of a view are as long as the stage needs them. */
  private setup(v: ScatterView) {
    const d = this.gpu.device, U = GPUBufferUsage, P = this.now; if (!P) return; v.args?.destroy(); v.list?.destroy(); v.ranges?.destroy(); v.bundle = v.moved = null; v.args = d.createBuffer({ size: P.argsInit.byteLength, usage: U.STORAGE | U.INDIRECT | U.COPY_DST | U.COPY_SRC, label: v.o.name + ' args' }); v.list = d.createBuffer({ size: Math.max(16, P.listSize * 4), usage: U.STORAGE, label: v.o.name + ' list' }); v.ranges = d.createBuffer({ size: v.rangeData.byteLength, usage: U.UNIFORM | U.COPY_DST });
    v.draw = d.createBindGroup({ layout: this.drawLayout, entries: [P.inst, v.list, P.variantBuf, P.sd].map((buffer, binding) => ({ binding, resource: { buffer } })) }); this.setMask(v, v.maskTexture);
  }
  /** Picture of the windows for the cockpit: 1 = open. */
  setMask(v: ScatterView, t: GPUTexture | null) {
    v.maskTexture = t; const P = this.now; if (!P) return; v.cull = this.gpu.device.createBindGroup({ layout: this.cullLayout, entries: [P.inst, P.variantBuf, P.partBuf, v.args, v.list].map((buffer, binding) => ({ binding, resource: { buffer } }) as GPUBindGroupEntry).concat([{ binding: 5, resource: { buffer: v.ranges, size: 32 } }, { binding: 6, resource: (t ?? this.white).createView() }]) });
  }

  /** Copy the empty draw arguments; must run outside of a pass. */
  reset(enc: GPUCommandEncoder, v: ScatterView) { const P = this.now!; enc.copyBufferToBuffer(P.zero, 0, v.args, 0, P.argsInit.byteLength); }

  /** Choose the instances for a view. cam: position; dirs: 2D view cone (unit vector and cosine), or null for all around. */
  cull(pass: GPUComputePassEncoder, v: ScatterView, frame: GPUBindGroup, offsets: number[], cam: ArrayLike<number>, cone: Cone | null, useMask: boolean) {
    const dv = new DataView(v.rangeData), P = this.now!; let k = 0; const o = v.o;
    const add = (first: number, end: number) => { if (k >= 255) return; const at = k++ * RANGE; dv.setUint32(at, first, true); dv.setUint32(at + 4, end - first, true); dv.setUint32(at + 8, o.lodMin, true); dv.setUint32(at + 12, o.lodMax, true); dv.setFloat32(at + 16, o.maxDist, true); dv.setFloat32(at + 20, o.minSize, true); dv.setFloat32(at + 24, useMask ? 1 : 0, true); dv.setUint32(at + 28, o.small ?? 0, true); };
    for (const c of P.classes) if (!o.classes || o.classes(c.name)) c.cells.seen(cam[0], cam[1], Math.min(c.maxDist, o.maxDist), cone, P.gap, add);
    this.gpu.queue.writeBuffer(v.ranges, 0, v.rangeData, 0, Math.max(1, k) * RANGE); v.count = 0; pass.setBindGroup(0, frame, offsets); pass.setPipeline(this.cullPipe);
    for (let i = 0; i < k; i++) { const n = dv.getUint32(i * RANGE + 4, true); v.count += n; pass.setBindGroup(1, v.cull!, [i * RANGE]); pass.dispatchWorkgroups(Math.ceil(n / 64)); }
    pass.setBindGroup(1, v.cull!, [0]); pass.setPipeline(this.finishPipe); pass.dispatchWorkgroups(Math.ceil(P.buckets.length / 64));
  }

  /** The programs that also write down how far everything has moved. They are built when the new wind blows for the first time, and every leaf learns then where its stalk is (.7 s, beside the game); true = all is there. */
  get movers(): boolean { if (this.moving === undefined) { this.moving = false; Promise.all([this.leaves?.().catch(e => console.warn('the leaves stay still:', String(e))), ...this.views.filter(v => v.o.name === 'main').flatMap(v => KINDS.map(k => this.pipes.ahead(...this.plan(k, this.twice(v.o)))))]).then(() => { this.moving = true; }, e => console.warn('the new wind will smear:', String(e))); } return this.moving; }
  private moving?: boolean; private leaves?: () => Promise<void>; private twice = (o: ViewOptions): ViewOptions => ({ ...o, formats: [...o.formats, HDR], moved: true });

  private code() { return this.shared + bendCode + vegCode + shadeCode + skinCode + nearCode; }
  private plan(kind: Kind, o: ViewOptions): [string, () => GPURenderPipelineDescriptor] { if (kind === 'blade') kind = 'card'; const name = `${kind} ${o.formats} ${o.frontFace} ${o.depthOnly}${o.moved ? ' moved' : ''}`; return [name, () => this.descriptor(name, kind, o)]; }
  private descriptor(label: string, kind: Kind, o: ViewOptions): GPURenderPipelineDescriptor {
    const d = this.gpu.device; this.module ??= shader(d, this.code(), 'scatter'); const targets = o.formats.map(format => ({ format }));
    const near = isNear(kind), buffers: GPUVertexBufferLayout[] = near ? [NEAR_VERTEX] : [{ arrayStride: 20, attributes: [{ shaderLocation: 0, offset: 0, format: 'unorm16x4' }, { shaderLocation: 1, offset: 8, format: 'snorm8x2' }, { shaderLocation: 2, offset: 10, format: 'unorm8x2' }, { shaderLocation: 3, offset: 12, format: 'unorm8x4' }, { shaderLocation: 4, offset: 16, format: 'float16x2' }] }];
    const name = kind === 'impostor' ? 'imp' : kind, vs = name + '_vertex', fs = !o.depthOnly ? name + (o.moved ? '_moved' : '_fragment') : kind === 'impostor' || kind === 'card' ? name + '_depth' : '';
    return { label, layout: d.createPipelineLayout({ bindGroupLayouts: [this.frameLayout, this.drawLayout, near ? this.nearLayout : this.matLayout] }), vertex: { module: this.module, entryPoint: vs, buffers: kind === 'impostor' ? [] : buffers }, ...(fs ? { fragment: { module: this.module, entryPoint: fs, targets: o.depthOnly ? [] : targets } } : {}), primitive: { topology: 'triangle-list', cullMode: kind === 'solid' || kind === 'scan' ? 'back' : 'none', frontFace: o.frontFace ?? 'ccw' }, depthStencil: depthState() };
  }
  private module?: GPUShaderModule;

  /** Record the draws of a view once; the numbers of instances come from the graphics card. */
  bundle(v: ScatterView, frame: GPUBindGroup, offsets: number[], moved = false): GPURenderBundle {
    const o = moved ? this.twice(v.o) : v.o, e = this.gpu.device.createRenderBundleEncoder({ colorFormats: o.formats, depthStencilFormat: DEPTH, label: o.name }); e.setBindGroup(0, frame, offsets); e.setBindGroup(1, v.draw); const N = this.nearby, M = this.meadow;
    for (const kind of KINDS) { let set = false; const near = isNear(kind), blade = kind === 'blade'; if (near && !this.nearMaterial || blade && !M.group) continue; this.now!.buckets.forEach((b, i) => {
      if (kindOf(b.part.mat) !== kind || !b.lods.some(l => l >= Math.min(o.lodMin, 2) && Math.min(l, 3) <= o.lodMax)) return; if (!set) { e.setPipeline(this.pipes.get(...this.plan(kind, o))); e.setBindGroup(2, blade ? M.group! : near ? this.nearMaterial! : N.models.bark && this.material2 ? this.material2 : this.material); if (kind !== 'impostor') { e.setVertexBuffer(0, blade ? M.vb! : near ? N.vb! : this.vb); e.setIndexBuffer(blade ? M.ib! : near ? N.ib! : this.ib, 'uint32'); } set = true; }
      if (kind === 'impostor') e.drawIndirect(v.args, i * 20); else e.drawIndexedIndirect(v.args, i * 20);
    }); }
    return e.finish();
  }
  /** Size and levels of a shape, for the tools. */
  /** This stage has a meadow in this light, whether it is shown or not. */
  get hasMeadow() { return !!this.now?.grown; }
  /** The map of the small plants; null = there is none here. */
  get sward() { return this.now?.sward ?? null; }
  /** The plants are green here. */
  get summer() { return !!this.now?.summer; }
  shapeOf(name: string) { return this.shapes[name] ?? this.meadow.shapes[name]; }
  get bucketCount() { return this.now?.buckets.length ?? 0; }
}
