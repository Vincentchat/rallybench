/** The granite stones at the edge of the road, second models (nearby.ts). They stand where the first ones stand, which are a part of the triangles of props.ts, and fall like them: place, turn and size come from the pieces of props.ts. Shader: wgsl/stones.wgsl. */
import type { Pipes } from '../core/pipes';
import { bufferOf } from '../core/gpu';
import { depthState, entry, layoutOf } from './layouts';
import { NEAR_VERTEX, type NearShape } from './nearby';
import type { WorldView } from './parts';
import type { Piece } from './props';
import type { Renderer } from './renderer';

/** The stones of one stage. */
export interface Row { group: GPUBindGroup; buffer: GPUBuffer; /** pieces of every stretch of the road */ of: number[][]; /** by piece */ shape: (NearShape | null)[] }

export class Stones {
  private layout: GPUBindGroupLayout; private lists = new Map<WorldView, number[]>(); triangles = 0;
  constructor(private R: Renderer, private module: GPUShaderModule, private pipes: Pipes) { const { tex, sto } = entry; this.layout = layoutOf(R.gpu, 'stones', [sto(5), tex(6, 'float', '2d-array', 2), tex(7, 'float', '2d-array', 2), sto(8)]); }
  /** The second models are chosen, and there are some on this stage. */
  on(row: Row | null): row is Row { return !!row && this.R.nearby.posts; }

  /** null = no stones here, or no files. light = where the light of a stone is looked up (s, d). */
  stage(pieces: readonly Piece[], of: number[][], light: Map<number, [number, number]>, poses: GPUBuffer): Row | null {
    const N = this.R.nearby, all = Object.values(N.shapes).filter(s => s.group === 'posts'); if (!all.length || !light.size) return null; const d = this.R.gpu.device, f = new Float32Array(pieces.length * 16), shape: (NearShape | null)[] = pieces.map(() => null);
    // nine sizes, as in pipeline/builder/props.mjs: the relation of height and width tells which one it is
    for (const [i, sd] of light) { const p = pieces[i], k = p.height / p.half, far = (s: NearShape) => Math.abs(s.height / s.half! - k), s = all.reduce((a, b) => far(b) < far(a) ? b : a), m = 1 / p.height; shape[i] = s; f.set([...p.side, p.height / s.height, p.top[0] * m, p.top[1] * m, p.top[2] * m, 0, ...s.lo, sd[0], ...s.size, sd[1]], i * 16); }
    const buffer = bufferOf(d, f, GPUBufferUsage.STORAGE, 'stones'); return { of, shape, buffer, group: d.createBindGroup({ layout: this.layout, label: 'stones', entries: [{ binding: 5, resource: { buffer: poses } }, { binding: 6, resource: N.base }, { binding: 7, resource: N.nrm }, { binding: 8, resource: { buffer } }] }) };
  }
  begin(v: WorldView) { let L = this.lists.get(v); if (!L) this.lists.set(v, L = []); L.length = 0; if (v.target === 'main') this.triangles = 0; }
  /** Stones of a stretch of the road that is in the view. loose = something was knocked over there: then every one is drawn. */
  add(v: WorldView, row: Row, pieces: readonly Piece[], node: number, loose: boolean) {
    const L = this.lists.get(v)!, f = v.data.f, at = v.data.pos, main = v.target === 'main', scale = f[91] || 1;
    for (const i of row.of[node]) {
      const p = pieces[i], x = p.x - at[0], y = p.y - at[1], z = p.z - at[2] + .3; let out = false; if (!loose) for (let q = 92; q < 112; q += 4) if (x * f[q] + y * f[q + 1] + z * f[q + 2] + f[q + 3] < -.75) { out = true; break; } if (out) continue;
      const s = row.shape[i]!, d = Math.sqrt(x * x + y * y + z * z) * scale; let k = main ? 0 : 2; while (k < s.lods.length - 1 && d > s.lods[k].until) k++; L.push(i, k); if (main) this.triangles += s.lods[k].tris;
    }
  }
  draw(pass: GPURenderPassEncoder, v: WorldView, row: Row) {
    const L = this.lists.get(v), N = this.R.nearby; if (!L?.length) return; pass.setPipeline(this.pipes.get(this.key(v), () => this.descriptor(v))); pass.setBindGroup(1, v.around); pass.setBindGroup(2, row.group); pass.setVertexBuffer(0, N.vb!); pass.setIndexBuffer(N.ib!, 'uint32');
    for (let i = 0; i < L.length; i += 2) { const p = row.shape[L[i]]!.lods[L[i + 1]].parts[0]; pass.drawIndexed(p.count, 1, p.first, 0, L[i]); }
  }
  bare() { this.lists.clear(); }

  /** Programs for a view, built while the game loads. */
  ahead(v: WorldView) { return this.pipes.ahead(this.key(v), () => this.descriptor(v)); }
  private key(v: WorldView) { return `stones ${v.format} ${v.frontFace} ${v.target === 'main'}`; }
  private descriptor(v: WorldView): GPURenderPipelineDescriptor {
    const module = this.module; return { label: `stones ${v.name}`, layout: this.R.gpu.device.createPipelineLayout({ bindGroupLayouts: [this.R.frameLayout, this.R.aroundLayout, this.layout] }), vertex: { module, entryPoint: 'stone_vs', buffers: [NEAR_VERTEX] }, primitive: { topology: 'triangle-list', cullMode: 'back', frontFace: v.frontFace }, depthStencil: depthState(), ...(v.format ? { fragment: { module, entryPoint: v.target === 'main' ? 'stone_fs' : 'stone_far', targets: [{ format: v.format }] } } : {}) };
  }
}
