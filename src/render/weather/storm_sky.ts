/** The clouds of the thunderstorm on the graphics card (docs/weather.md, step 9; shaders: storm_make.wgsl, storm.wgsl).
 *
 *  A march through real layers of cloud is far too dear for every pixel of every picture. So the sky all round is one picture that is made anew every two seconds, some rows of it with each picture of the game; what one sees is always a mix of the last two that are finished, moved with the wind. What is quick (flash, bolt, torn clouds, rain) is worked out for every pixel.
 *  Nothing of this exists until a storm is chosen for the first time. Its picture takes the place of today's sky in the group of the frame, so no shader needs one more texture. */
import type { Gpu } from '../../core/gpu';
import { shader } from '../../core/gpu';
import type { Timer } from '../../core/gpu';
import { HDR, layoutOf } from '../layouts';
import domeCode from './dome.wgsl?raw';
import code from './storm_make.wgsl?raw';
import { boltOf, type Tempest } from './storm';

const W = 3072, H = 3920, DOME = 960, BALL = 128, /** seconds for a new picture of the sky */ TURN = 2, /** pieces of a bolt at most */ PIECES = 512;
type Job = 'grain' | 'torn' | 'clouds' | 'strike';

export class StormSky {
  /** the picture; null until it can be looked at */ map: GPUTexture | null = null;
  private pipes: Record<Job, GPUComputePipeline> | null = null; private made: Promise<void> | null = null; private picture!: GPUTexture; private numbers!: GPUBuffer; private lines!: GPUBuffer; private groups!: Record<Job, GPUBindGroup>; private f = new Float32Array(12);
  /** rows of the third picture that are finished; which of the three are looked at; how far the clouds had come when each of them was begun, and when */ private row = 0; private old = 0; private at = [[0, 0], [0, 0], [0, 0]]; private turn = 0; private bolt = -1;
  constructor(private gpu: Gpu) {}

  private async build() {
    const d = this.gpu.device, U = GPUTextureUsage, B = GPUBufferUsage, m = await this.gpu.flow.alone(() => shader(d, domeCode + code, 'storm sky')); this.picture = d.createTexture({ label: 'storm sky', size: [W, H], format: HDR, usage: U.STORAGE_BINDING | U.TEXTURE_BINDING }); const ball = d.createTexture({ label: 'grain of the clouds', dimension: '3d', size: [BALL, BALL, BALL], format: 'rgba8unorm', usage: U.STORAGE_BINDING | U.TEXTURE_BINDING });
    this.numbers = d.createBuffer({ label: 'storm sky', size: 48, usage: B.UNIFORM | B.COPY_DST }); this.lines = d.createBuffer({ label: 'bolt', size: PIECES * 32, usage: B.STORAGE | B.COPY_DST }); const wrap = d.createSampler({ label: 'grain of the clouds', magFilter: 'linear', minFilter: 'linear', addressModeU: 'repeat', addressModeV: 'repeat', addressModeW: 'repeat' });
    const uni: GPUBindGroupLayoutEntry = { binding: 0, visibility: 4, buffer: { type: 'uniform' } }, out: GPUBindGroupLayoutEntry = { binding: 1, visibility: 4, storageTexture: { access: 'write-only', format: HDR } }, look: GPUBindGroupLayoutEntry[] = [{ binding: 2, visibility: 4, texture: { viewDimension: '3d' } }, { binding: 3, visibility: 4, sampler: {} }];
    const L: Record<Job, GPUBindGroupLayoutEntry[]> = { grain: [{ binding: 5, visibility: 4, storageTexture: { access: 'write-only', format: 'rgba8unorm', viewDimension: '3d' } }], torn: [out, ...look], clouds: [uni, out, ...look], strike: [uni, out, { binding: 4, visibility: 4, buffer: { type: 'read-only-storage' } }] }, res: GPUBindingResource[] = [{ buffer: this.numbers }, this.picture.createView(), ball.createView(), wrap, { buffer: this.lines }, ball.createView()], pipes = {} as Record<Job, GPUComputePipeline>, groups = {} as Record<Job, GPUBindGroup>;
    await Promise.all((Object.keys(L) as Job[]).map(async k => { const layout = layoutOf(this.gpu, 'storm ' + k, L[k]); groups[k] = d.createBindGroup({ label: 'storm ' + k, layout, entries: L[k].map(e => ({ binding: e.binding, resource: res[e.binding] })) }); pipes[k] = await d.createComputePipelineAsync({ label: 'storm ' + k, layout: d.createPipelineLayout({ bindGroupLayouts: [layout] }), compute: { module: m, entryPoint: k } }); })); this.groups = groups; this.pipes = pipes;
  }
  /** True: the clouds can be looked at. The first call begins to make them. */
  on(s: Tempest): boolean { this.made ??= this.build().catch(e => console.error('the clouds of the storm:', e)); if (!this.pipes) return false; if (!this.map) { this.last = s; this.fill(); } return true; }
  private shafts = -1;
  /** resolves when the programs are there */ get ready() { return this.made; }

  private send(s: Tempest | null, which: number, row: number, pieces = 0) { const f = this.f, to = s?.to ?? [1, 0], [x, y] = this.at[which]; f.set([x, y, this.turn, row, to[0], to[1], which, s?.numbers.shafts ?? 1, pieces]); this.gpu.queue.writeBuffer(this.numbers, 0, f); }
  private run(enc: GPUCommandEncoder, k: Job, x: number, y: number, z = 1, timer?: Timer) { const p = enc.beginComputePass({ label: 'storm ' + k, timestampWrites: timer?.pass('clouds') as GPUComputePassTimestampWrites | undefined }); p.setPipeline(this.pipes![k]); p.setBindGroup(0, this.groups[k]); p.dispatchWorkgroups(x, y, z); p.end(); }
  private go(f: (enc: GPUCommandEncoder) => void) { const enc = this.gpu.device.createCommandEncoder(); f(enc); this.gpu.queue.submit([enc.finish()]); }
  private last: Tempest | null = null;
  /** The very first pictures, all at once. */
  private fill() { this.go(e => this.run(e, 'grain', BALL / 4, BALL / 4, BALL / 4)); this.go(e => this.run(e, 'torn', 129, 129)); this.all(this.last); this.map = this.picture; }
  private all(s: Tempest | null) { if (s) for (const a of this.at) { a[0] = s.way[0]; a[1] = s.way[1]; } for (const k of [0, 1]) { this.send(s, k, 0); this.go(e => this.run(e, 'clouds', W / 8, DOME / 4)); } this.old = 0; this.row = 0; }

  /** Before the picture: finishes what is needed and writes the rows `storm` and `flow` of the frame (storm.ts). fresh = everything anew at once, after a slider has moved. */
  step(s: Tempest, fresh = false) {
    if (this.shafts !== s.numbers.shafts) { this.shafts = s.numbers.shafts; fresh = true; }     if (this.last !== s || fresh) { this.last = s; if (this.map) this.all(s); } const f = s.frame, dt = s.dt, third = (this.old + 2) % 3, next = (this.old + 1) % 3; this.turn += dt; if (dt > 0 && this.row === 0) { this.at[third][0] = s.way[0]; this.at[third][1] = s.way[1]; }
    f[1] = Math.min(this.row / DOME, 1); f[2] = this.old; f[3] = next; f[4] = s.way[0] - this.at[this.old][0]; f[5] = s.way[1] - this.at[this.old][1]; f[6] = s.way[0] - this.at[next][0]; f[7] = s.way[1] - this.at[next][1];
  }
  encode(enc: GPUCommandEncoder, s: Tempest, timer: Timer) {
    if (!this.map) return; if (s.bolt && s.bolt.id !== this.bolt) { this.bolt = s.bolt.id; const b = boltOf(s.bolt.id), n = Math.min(b.count, PIECES); this.gpu.queue.writeBuffer(this.lines, 0, b.lines as BufferSource, 0, n * 8); this.send(s, 0, 0, n); this.go(e => this.run(e, 'strike', 64, 80)); }
    if (s.dt <= 0) return; const third = (this.old + 2) % 3, rows = Math.max(1, Math.round(DOME * s.dt / TURN / 4)); this.send(s, third, this.row); this.run(enc, 'clouds', W / 8, rows, 1, timer); this.row += rows * 4; if (this.row >= DOME) { this.row = 0; this.old = (this.old + 1) % 3; }
  }
}
