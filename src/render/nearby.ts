/** The second models of what lies and stands beside the road: stones, logs, leaves on the ground, ferns (pipeline/veg/near, docs/nature.md). The first ones stay in the game; F10 (page Models) chooses, and the kinds are chosen one by one. */
import type { Gpu } from '../core/gpu';
import { bufferOf } from '../core/gpu';
import type { Loader } from '../core/loader';
import type { Textures } from '../core/textures';
import type { Grass, Models } from './post/tuned';
import { TUNED } from './post/tuned';
import type { VariantMeta } from './scatter';

/** A shape out of near.pack. posts = the nine granite stones at the edge of the road, which are no plants but belong to props.ts; half = half of their width. */
export interface NearShape extends VariantMeta { group: Exclude<keyof Models, 'bark' | 'meadow' | 'flowers' | 'needles' | 'depth' | 'afar'> | 'posts'; half?: number }
/** What the pipelines need to know about a vertex; the same 20 bytes as the plants have, but the place in the picture goes from 0 to 1. */
export const NEAR_VERTEX: GPUVertexBufferLayout = { arrayStride: 20, attributes: [{ shaderLocation: 0, offset: 0, format: 'unorm16x4' }, { shaderLocation: 1, offset: 8, format: 'snorm8x2' }, { shaderLocation: 2, offset: 10, format: 'unorm8x2' }, { shaderLocation: 3, offset: 12, format: 'unorm8x4' }, { shaderLocation: 4, offset: 16, format: 'unorm16x2' }] };

export class Nearby {
  /** which of the kinds are drawn with the second models */ models: Models = { ...TUNED.models }; /** how far the meadow is drawn */ grass: Grass = TUNED.grass;
  shapes: Record<string, NearShape> = {}; vb: GPUBuffer | null = null; ib: GPUBuffer | null = null; base!: GPUTextureView; nrm!: GPUTextureView; private coming: Promise<void> | null = null;
  constructor(private gpu: Gpu) {}
  /** Without the files the first models stay. Several parts of the picture ask for them. */
  load(loader: Loader, textures: Textures): Promise<void> { return this.coming ??= this.fetch(loader, textures).catch(e => { console.warn('no second models yet:', String(e)); }); }
  private async fetch(loader: Loader, textures: Textures) {
    const d = this.gpu.device, U = GPUBufferUsage, p = await loader.pack<{ variants: Record<string, NearShape>; layers: string[] }>('veg/near.pack'), layers = p.meta.layers.length, all = { dimension: '2d-array' as const };
    const [vb, ib, base, nrm] = await Promise.all([p.bytes('vb'), p.bytes('ib'), textures.file(loader, 'veg/near_base.avif', { kind: 'color', label: 'near base', layers }), textures.file(loader, 'veg/near_nrm.avif', { kind: 'data', label: 'near normals', layers })]);
    this.vb = bufferOf(d, vb, U.VERTEX, 'near vertices'); this.ib = bufferOf(d, ib, U.INDEX, 'near indices'); this.base = base.createView(all); this.nrm = nrm.createView(all); this.shapes = p.meta.variants;
  }
  /** Shape of a plant, or null when the first one is on. */
  shape(name: string): NearShape | null { const s = this.shapes[name]; return s && s.group !== 'posts' && this.models[s.group] ? s : null; }
  /** The stones at the edge of the road are drawn here. */
  get posts() { return !!this.vb && this.models.stones; }
  /** The logs of the stacks are drawn here. */
  get timber() { return !!this.vb && this.models.timber; }
  /** Changes with every other choice. */
  get key() { const m = this.models; return [!!this.vb, m.stones, m.logs, m.leaves, m.ferns, m.timber, m.bark, m.meadow, m.flowers, m.needles].map(Number).join('') + ' ' + this.grass.reach; }
}
