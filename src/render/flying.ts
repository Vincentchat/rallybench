/** What a thunderstorm carries along (docs/weather.md, step 9): leaves, twigs, and water that the gusts tear off the road. fx.ts draws it in the pass of the spray, before the rain.
 *
 *  Its programs are made with the first thunderstorm, so nobody waits for them who never sees one. Shaders: src/fx/flying.wgsl; how much of it: `leaves` and `gusts` of weather/tuned.ts. */
import { shader } from '../core/gpu';
import code from '../fx/flying.wgsl?raw';
import { centrePoint } from '../world/track';
import { VIEW_BYTES, entry, layoutOf } from './layouts';
import type { FrameInput } from './parts';
import type { Renderer } from './renderer';
import type { Kit, Spray } from './spray';

/** Leaves in the boxes around the camera, by the level of the rain in the settings. Between the gusts most of them wait. */
const LEAVES = [1000, 1800, 3000, 4300, 5600] as const;

export class Flying {
  /** level of the settings, 0 … 4; for measurements, what is left out: 1 leaves, 2 water off the road */ level = 2; skip = 0;
  made: Promise<void> | null = null; private ready = false; private f = new Float32Array(72); private at = { s: 0, d: 0 }; private c = centrePoint(); private numbers!: GPUBuffer; private pipes!: { shine: GPUComputePipeline; leaf: GPURenderPipeline; gust: GPURenderPipeline }; private groups!: { make: GPUBindGroup; draw: GPUBindGroup }; private clock = 0; private last = NaN; private gust = 0;

  /** text = everything that stands before the shaders of the spray */
  constructor(private R: Renderer, private kit: () => Kit, private text: { make: string; draw: string }) {}

  /** True: there is something to draw in this picture. */
  on(i: FrameInput): boolean { const q = i.storm; if (!q || q.frame[0] <= .02 || !(q.numbers.leaves > 0 || q.numbers.gusts > 0)) return false; this.made ??= this.load().then(() => { this.ready = true; }, e => { console.error('leaves in the storm:', e); }); return this.ready; }

  private async load() {
    const R = this.R, d = R.gpu.device, flow = R.gpu.flow, { uni, rw, sto } = entry, kit = this.kit(), U = GPUBufferUsage, part = (keep: string, less: string) => code.replace(new RegExp(`#ifdef ${less}[\\s\\S]*?#endif`), '').replace(`#ifdef ${keep}`, '').replace('#endif', '');
    const numbers = this.numbers = d.createBuffer({ label: 'flying', size: 288, usage: U.UNIFORM | U.COPY_DST }), glow = d.createBuffer({ label: 'light on the leaves', size: 96, usage: U.STORAGE }), make = layoutOf(R.gpu, 'flying make', [uni(0, false, 4), rw(1)]), draw = layoutOf(R.gpu, 'flying draw', [uni(0, false, 3), sto(1, 3)]), lay = (a: GPUBindGroupLayout, b: GPUBindGroupLayout) => d.createPipelineLayout({ bindGroupLayouts: [R.frameLayout, a, b] });
    const mm = await flow.alone(() => shader(d, this.text.make + part('MAKE', 'DRAW'), 'flying make')), md = await flow.alone(() => shader(d, this.text.draw + part('DRAW', 'MAKE'), 'flying draw')), one = (dstFactor: GPUBlendFactor): GPUBlendComponent => ({ srcFactor: 'one', dstFactor });
    const r = (vertex: string, fragment: string, topology: GPUPrimitiveTopology) => d.createRenderPipelineAsync({ label: fragment, layout: lay(kit.draw, draw), vertex: { module: md, entryPoint: vertex }, fragment: { module: md, entryPoint: fragment, targets: [{ format: 'rgba16float', writeMask: 7, blend: { color: one('one-minus-src-alpha'), alpha: one('one') } }] }, primitive: { topology } });
    const [shine, leaf, gust] = await Promise.all([d.createComputePipelineAsync({ label: 'light on the leaves', layout: lay(kit.air, make), compute: { module: mm, entryPoint: 'shine' } }), r('leaf_vertex', 'leaf_fragment', 'triangle-strip'), r('over_vertex', 'gust_fragment', 'triangle-list')]); this.pipes = { shine, leaf, gust };
    const group = (layout: GPUBindGroupLayout) => d.createBindGroup({ label: 'flying', layout, entries: [{ binding: 0, resource: { buffer: numbers } }, { binding: 1, resource: { buffer: glow } }] }); this.groups = { make: group(make), draw: group(draw) };
  }

  /** Before the pass of the spray. */
  prepare(enc: GPUCommandEncoder, i: FrameInput, S: Spray) {
    const R = this.R, f = this.f, w = i.storm!.numbers, a = i.storm!.frame[0], dt = i.storm!.dt, v = Math.hypot(i.wind[0], i.wind[1]), mean = Math.max(i.air ? Math.hypot(...(i.breeze ?? i.wind).slice(0, 2) as [number, number]) : v, 1); this.clock = (this.clock + dt) % 3600;
    // the leaves come with the gust and settle slowly behind it
    const now = Math.min(Math.max((v / mean - .75) / .75, 0), 1); this.gust += (now - this.gust) * (1 - Math.exp(-dt / (now > this.gust ? .25 : 1.4))); for (const k of [0, 1]) f[k] = (f[k] + i.wind[k] * dt) % 65536;
    f[2] = w.leaves * a; f[3] = w.gusts * a; f[4] = Math.max(i.shutter, 1e-3); f[5] = this.gust; f[6] = i.cockpit ? 0 : 1; f[7] = this.clock;
    // the road around the camera: only over the tarmac there is water to tear off
    const T = i.track, e = R.main.data.pos; f.fill(0, 8); if (T) { const s = T.project(e[0], e[1], i.sd[0], this.at).s, c = this.c; for (let k = 0; k < 16; k++) { T.sample(s + (k - 7.5) * 4, c); f.set([c.x, c.y, c.z, Math.min(c.edgeL, c.edgeR)], 8 + k * 4); } } R.gpu.queue.writeBuffer(this.numbers, 0, f);
    const q = enc.beginComputePass({ label: 'light on the leaves' }); q.setBindGroup(0, R.group, [R.main.slot * VIEW_BYTES]); q.setBindGroup(1, S.air); q.setBindGroup(2, this.groups.make); q.setPipeline(this.pipes.shine); q.dispatchWorkgroups(1); q.end();
  }
  /** In the pass of the spray; groups 0 and 1 are set. */
  draw(p: GPURenderPassEncoder, i: FrameInput) {
    const w = i.storm!.numbers; p.setBindGroup(2, this.groups.draw); if (w.gusts > 0 && !(this.skip & 2)) { p.setPipeline(this.pipes.gust); p.draw(3); } if (w.leaves > 0 && !(this.skip & 1)) { p.setPipeline(this.pipes.leaf); p.draw(4, Math.round(LEAVES[this.level] * Math.max(1, Math.min(w.leaves, 2)))); }
  }
}
