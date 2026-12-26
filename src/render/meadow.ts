/** The meadow of the summer: five grasses and clovers and eight flowers in five steps of distance (pipeline/veg/meadow.mjs, docs/nature.md 8c). Shapes and pictures are shared by all stages, where they stand is a file of the light set: STAGE/summer/meadow.pack (pipeline/builder/meadow.mjs).
 *  In the evening and by day nothing of it is loaded. F10 (page Models) switches it, and its flowers by themselves; without the grasses our own grass stands in their place again. */
import type { Gpu } from '../core/gpu';
import { bufferOf } from '../core/gpu';
import type { Loader } from '../core/loader';
import type { Pack } from '../core/pack';
import type { Textures } from '../core/textures';
import { lightOf } from '../world/lights';
import type { Stage } from '../world/stages';
import type { ScatterMeta, VariantMeta } from './scatter';

/** of = how many plants the stage had when the meadow was made: `hide` has one bit for each of them */
export interface FieldMeta extends ScatterMeta { of: number }
/** The plants of a stage with its meadow behind them, as one list. hidden: numbers of our own grass that gives way, and what stood there. */
export interface Grown { meta: ScatterMeta; inst: Uint8Array; sd: Uint8Array; hidden: Uint32Array; was: Uint32Array }

export class Meadow {
  shapes: Record<string, VariantMeta> = {}; vb: GPUBuffer | null = null; ib: GPUBuffer | null = null; group: GPUBindGroup | null = null; private coming: Promise<void> | null = null;
  constructor(private gpu: Gpu, private textures: Textures) {}

  /** What stands on this stage in this light; null = no meadow. */
  async field(q: Stage, loader: Loader, layout: GPUBindGroupLayout): Promise<Pack<FieldMeta> | null> {
    if (!q.meadow || !lightOf(q.light)?.green) return null;
    try { const [p] = await Promise.all([loader.pack<FieldMeta>(q.sun + 'meadow.pack'), this.coming ??= this.fetch(loader, layout)]); return p; } catch (e) { this.coming = this.group ? this.coming : null; console.warn('no meadow yet:', String(e)); return null; }
  }
  /** Shape of a plant, or null when it is switched off. */
  shape(name: string, on: { readonly meadow: boolean; readonly flowers: boolean }): VariantMeta | null { const s = this.shapes[name]; return s && (s.flower ? on.flowers : on.meadow) ? s : null; }
  private async fetch(loader: Loader, layout: GPUBindGroupLayout) {
    const d = this.gpu.device, U = GPUBufferUsage, p = await loader.pack<{ variants: Record<string, VariantMeta>; layers: string[] }>('meadow/plants.pack'), layers = p.meta.layers.length, all = { dimension: '2d-array' as const };
    const [vb, ib, base, nrm] = await Promise.all([p.bytes('vb'), p.bytes('ib'), this.textures.file(loader, 'meadow/base.avif', { kind: 'color', label: 'meadow base', layers }), this.textures.file(loader, 'meadow/nrm.avif', { kind: 'data', label: 'meadow normals', layers })]);
    this.vb = bufferOf(d, vb, U.VERTEX, 'meadow vertices'); this.ib = bufferOf(d, ib, U.INDEX, 'meadow indices'); this.shapes = p.meta.variants; this.group = d.createBindGroup({ layout, entries: [{ binding: 6, resource: base.createView(all) }, { binding: 7, resource: nrm.createView(all) }] });
  }
}

/** The map of the small plants (wgsl/sward.wgsl): two layers, as large as the stage on the map of the light. null = a file from before there was one. */
export async function swardOf(d: GPUDevice, field: Pack<FieldMeta>): Promise<GPUTexture | null> {
  if (!field.has('sward')) return null; const [layers, h, w] = field.shape('sward'), t = d.createTexture({ size: [w, h, layers], format: 'rgba8unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST, label: 'small plants' }); d.queue.writeTexture({ texture: t }, await field.get<Uint8Array>('sward') as Uint8Array<ArrayBuffer>, { bytesPerRow: w * 4, rowsPerImage: h }, [w, h, layers]); return t;
}

/** Its plants come behind those of the stage, its shapes behind theirs. */
export async function together(meta: ScatterMeta, inst: Uint8Array, sd: Uint8Array, field: Pack<FieldMeta>): Promise<Grown> {
  const F = field.meta, n = inst.byteLength / 16, [more, bits] = await Promise.all([field.bytes('inst'), field.bytes('hide')]); if (F.of !== n) throw new Error(`the meadow was made for ${F.of} plants, the stage has ${n}: npm run stage NAME meadow`); if (meta.variants.length + F.variants.length > 256) throw new Error('more than 256 shapes');
  const all = new Uint8Array(inst.byteLength + more.byteLength); all.set(inst); all.set(more, inst.byteLength); const W = new Uint32Array(all.buffer), own = meta.variants.length * 2 ** 24; for (let i = n * 4 + 3; i < W.length; i += 4) W[i] += own;
  const hidden: number[] = []; for (let i = 0; i < n; i++) if (bits[i >> 3] >> (i & 7) & 1) hidden.push(i); const wide = new Uint8Array(all.byteLength / 4); wide.set(sd);
  // their own cells hold few plants: longer stretches of the list, fewer calls. The numbers of plants that one view can hold have to be there for both
  return { meta: { ...meta, variants: [...meta.variants, ...F.variants], tilt: [...meta.tilt ?? meta.variants.map(() => .04), ...F.tilt ?? []], near: meta.near && [...meta.near, ...F.near ?? []], classes: [...meta.classes, ...F.classes.map(c => ({ ...c, first: c.first + n, cell: c.cell.map(k => k + n) }))] }, inst: all, sd: wide, hidden: Uint32Array.from(hidden), was: Uint32Array.from(hidden, i => W[i * 4 + 3]) };
}
/** Our own grass gives way (size 0 is never drawn), or stands there again. */
export function giveWay(g: Grown, on: boolean) { const W = new Uint32Array(g.inst.buffer, g.inst.byteOffset, g.inst.byteLength / 4); g.hidden.forEach((i, k) => { W[i * 4 + 3] = on ? (g.was[k] & 0xffff00ff) >>> 0 : g.was[k]; }); }
