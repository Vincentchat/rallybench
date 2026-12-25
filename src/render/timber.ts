/** The logs of the stacks, second models (nearby.ts). The first ones are a part of the triangles of props.ts; timber.read.ts finds every one of them, and here lies a new log in its place, as long and as thick, with the same light, but grown: bent, flattened, with stubs of branches. Shader: wgsl/timber.wgsl. */
import type { Pipes } from '../core/pipes';
import { bufferOf } from '../core/gpu';
import { depthState, entry, layoutOf } from './layouts';
import { NEAR_VERTEX, type NearShape } from './nearby';
import type { WorldView } from './parts';
import type { Renderer } from './renderer';
import { FLOATS, SHAPES, type Lay } from './timber.read';

/** Logs that are drawn together: those of a stretch of the road that have the same shape. */
interface Stack { x: number; y: number; z: number; r: number; first: number; count: number; shape: NearShape }
/** The stacks of one stage. */
export interface Yard { group: GPUBindGroup; buffer: GPUBuffer; of: Stack[][] }

export class Timber {
  private layout: GPUBindGroupLayout; private lists = new Map<WorldView, { of: Stack; lod: number }[]>(); triangles = 0;
  constructor(private R: Renderer, private module: GPUShaderModule, private pipes: Pipes) { const { tex, sto } = entry; this.layout = layoutOf(R.gpu, 'timber', [tex(6, 'float', '2d-array', 2), tex(7, 'float', '2d-array', 2), sto(9)]); }
  on(yard: Yard | null): yard is Yard { return !!yard && this.R.nearby.timber; }

  /** null = no stacks here, or no files. */
  stage({ counts, data }: Lay): Yard | null {
    const N = this.R.nearby, shapes = Object.values(N.shapes).filter(s => s.group === 'timber'); if (shapes.length !== SHAPES || !data.length) return null; const d = this.R.gpu.device, of: Stack[][] = counts.map(() => []); let n = 0;
    counts.forEach((logs, k) => shapes.forEach((shape, w) => {
      const count = Math.ceil((logs - w) / SHAPES); if (count <= 0) return; const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = n; i < n + count; i++) for (const p of [0, 4]) for (let e = 0; e < 3; e++) { const x = data[i * FLOATS + p + e]; lo[e] = Math.min(lo[e], x); hi[e] = Math.max(hi[e], x); }
      of[k].push({ x: (lo[0] + hi[0]) / 2, y: (lo[1] + hi[1]) / 2, z: (lo[2] + hi[2]) / 2, r: Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2 + .5, first: n, count, shape }); n += count;
    }));
    const buffer = bufferOf(d, data, GPUBufferUsage.STORAGE, 'timber'); return { of, buffer, group: d.createBindGroup({ layout: this.layout, label: 'timber', entries: [{ binding: 6, resource: N.base }, { binding: 7, resource: N.nrm }, { binding: 9, resource: { buffer } }] }) };
  }
  begin(v: WorldView) { let L = this.lists.get(v); if (!L) this.lists.set(v, L = []); L.length = 0; if (v.target === 'main') this.triangles = 0; }
  /** Stacks of a stretch of the road that is in the view. */
  add(v: WorldView, yard: Yard, node: number) {
    const L = this.lists.get(v)!, f = v.data.f, at = v.data.pos, main = v.target === 'main', scale = f[91] || 1;
    for (const s of yard.of[node]) {
      const x = s.x - at[0], y = s.y - at[1], z = s.z - at[2]; let out = false; for (let q = 92; q < 112; q += 4) if (x * f[q] + y * f[q + 1] + z * f[q + 2] + f[q + 3] < -s.r) { out = true; break; } if (out) continue;
      const d = Math.max(0, Math.sqrt(x * x + y * y + z * z) - s.r) * scale; let k = main ? 0 : 1; while (k < s.shape.lods.length - 1 && d > s.shape.lods[k].until) k++; L.push({ of: s, lod: k }); if (main) this.triangles += s.shape.lods[k].tris * s.count;
    }
  }
  draw(pass: GPURenderPassEncoder, v: WorldView, yard: Yard) {
    const L = this.lists.get(v), N = this.R.nearby; if (!L?.length) return; pass.setPipeline(this.pipes.get(this.key(v), () => this.descriptor(v))); pass.setBindGroup(1, v.around); pass.setBindGroup(2, yard.group); pass.setVertexBuffer(0, N.vb!); pass.setIndexBuffer(N.ib!, 'uint32');
    for (const { of, lod } of L) { const p = of.shape.lods[lod].parts[0]; pass.drawIndexed(p.count, of.count, p.first, 0, of.first); }
  }
  bare() { this.lists.clear(); }

  /** Programs for a view, built while the game loads. */
  ahead(v: WorldView) { return this.pipes.ahead(this.key(v), () => this.descriptor(v)); }
  private key(v: WorldView) { return `timber ${v.format} ${v.frontFace} ${v.target === 'main'}`; }
  private descriptor(v: WorldView): GPURenderPipelineDescriptor {
    const module = this.module; return { label: `timber ${v.name}`, layout: this.R.gpu.device.createPipelineLayout({ bindGroupLayouts: [this.R.frameLayout, this.R.aroundLayout, this.layout] }), vertex: { module, entryPoint: 'log_vs', buffers: [NEAR_VERTEX] }, primitive: { topology: 'triangle-list', cullMode: 'back', frontFace: v.frontFace }, depthStencil: depthState(), ...(v.format ? { fragment: { module, entryPoint: v.target === 'main' ? 'log_fs' : 'log_far', targets: [{ format: v.format }] } } : {}) };
  }
}
