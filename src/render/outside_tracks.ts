/** Tracks of the tyres on the wet road and beside it: a strip of 12 x 102.4 m that goes along with the car. The ground shaders read it with tyre_tracks() (wgsl/outside_tracks.wgsl). See docs/outside.md. */
import { shader } from '../core/gpu';
import type { Gpu } from '../core/gpu';
import { OTHERS } from './others';
import type { FrameInput } from './parts';
import type { Renderer } from './renderer';
import type { CarState } from '../types';
import { isWide } from '../world/stages';
import type { Track } from '../world/track';
import code from './wgsl/outside_tracks_draw.wgsl?raw';

/** Metres in front of the car up to which the strip is kept: in a race the others drive there. The ground shows a little less of it, see tyre_tracks(). */
const ahead = (T: Track) => isWide(T.stage) ? 48 : 8;
const W = 384, H = 1024, LONG = 102.4, WHEELS = 4 * (1 + OTHERS), FORMAT: GPUTextureFormat = 'rgba16float';
const strips = new WeakMap<GPUDevice, GPUTexture>();
/** The strip: there from the beginning, empty until the car drives. For the bind group of the ground. */
export function trackTexture(gpu: Pick<Gpu, 'device'>): GPUTexture { let t = strips.get(gpu.device); if (!t) { t = gpu.device.createTexture({ label: 'tyre tracks', size: [W, H], format: FORMAT, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING }); strips.set(gpu.device, t); } return t; }

const sst = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export class Tracks {
  private data = new Float32Array(8 * WHEELS); private uniform: GPUBuffer; private group: GPUBindGroup; private fade!: GPURenderPipeline; private clear!: GPURenderPipeline; private add!: GPURenderPipeline; private made: Promise<void>; /** where each wheel was: the own car, then the others by their numbers */ private old: { s: number; d: number; on: boolean }[] = Array.from({ length: WHEELS }, () => ({ s: 0, d: 0, on: false })); private head = NaN; private on: Track | null = null; private p = { s: 0, d: 0 }; private view: GPUTextureView;

  static async create(R: Renderer) { const t = new Tracks(R); await t.made; return t; }
  private constructor(private R: Renderer) {
    const d = R.gpu.device, module = shader(d, code, 'tyre tracks'), one = (srcFactor: GPUBlendFactor, dstFactor: GPUBlendFactor, operation: GPUBlendOperation = 'add') => ({ color: { srcFactor, dstFactor, operation }, alpha: { srcFactor, dstFactor, operation } }), layout = d.createBindGroupLayout({ label: 'tyre tracks', entries: [{ binding: 0, visibility: 3, buffer: {} }] }), pl = d.createPipelineLayout({ bindGroupLayouts: [layout] });
    const pipe = (label: string, vs: string, fs: string, blend?: GPUBlendState, topology: GPUPrimitiveTopology = 'triangle-list') => d.createRenderPipelineAsync({ label, layout: pl, vertex: { module, entryPoint: vs }, fragment: { module, entryPoint: fs, targets: [{ format: FORMAT, ...(blend ? { blend } : {}) }] }, primitive: { topology } });
    this.made = Promise.all([pipe('tracks fade', 'whole', 'nothing', one('zero', 'constant')), pipe('tracks end', 'whole', 'nothing'), pipe('tracks', 'piece', 'press', one('one', 'one', 'max'), 'triangle-strip')]).then(([a, b, c]) => { this.fade = a; this.clear = b; this.add = c; });
    this.uniform = d.createBuffer({ size: this.data.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST, label: 'tyre tracks' }); this.group = d.createBindGroup({ layout, entries: [{ binding: 0, resource: { buffer: this.uniform } }] }); this.view = trackTexture(R.gpu).createView();
  }

  /** Before the world is drawn. */
  encode(enc: GPUCommandEncoder, i: FrameInput) {
    const T = i.track, st = i.state, u = this.data, s = i.sd[0]; if (!T || !st || i.dt <= 0) return; const AHEAD = ahead(T); if (this.on !== T) { this.on = T; this.head = NaN; } const jump = !(Math.abs(s - this.head) < 30); if (jump) for (const o of this.old) o.on = false; let cars = 1, any = this.roll(T, st, s, 0, 0);
    // the others as long as they are on the strip; those that roll stand one after the other in the list
    for (const o of this.R.cars) { const h = o.input, at = 4 + o.id * 4, far = o.seen ? T.apart(h.sd[0] - s) : 1e9; if (o.seen && !h.jumped && h.show > .5 && far < AHEAD - 3 && far > AHEAD - LONG + 5) { if (this.roll(T, h.state, s + far, at, cars * 4)) { cars++; any = true; } } else for (let k = 0; k < 4; k++) this.old[at + k].on = false; }
    this.R.gpu.queue.writeBuffer(this.uniform, 0, u, 0, cars * 32); const p = enc.beginRenderPass({ label: 'tyre tracks', colorAttachments: [{ view: this.view, loadOp: jump ? 'clear' : 'load', storeOp: 'store', clearValue: [0, 0, 0, 0] }], timestampWrites: this.R.timer.pass('tyre tracks') }); p.setBindGroup(0, this.group);
    // water flows back, foam bursts, mud and rubber stay
    const dt = Math.min(i.dt, .1), rain = .6 + .5 * i.rain; p.setPipeline(this.fade); p.setBlendConstant({ r: Math.exp(-dt * rain / 1.6), g: Math.exp(-dt / .55), b: Math.exp(-dt / 40), a: Math.exp(-dt * rain / .9) }); p.draw(3);
    if (!jump && s > this.head) this.empty(p, this.head + AHEAD, s + AHEAD); if (any) { p.setScissorRect(0, 0, W, H); p.setPipeline(this.add); p.draw(4, cars * 8); } p.end(); this.head = jump ? s : Math.max(this.head, s); if (s < this.head - 20) this.head = s;
  }
  /** What the four wheels of a car have done since the last picture. at: its place in the memory, to: in the list of this picture. */
  private roll(T: Track, st: CarState, s: number, at: number, to: number): boolean {
    let any = false; const v = Math.abs(st.speed);
    for (let k = 0; k < 4; k++) {
      const w = st.wheels[k], o = this.old[at + k], q = T.project(w.x, w.y, s, this.p), run = Math.hypot(q.s - o.s, q.d - o.d), way = o.on && w.contact && run < 6, angle = way && run > .01 ? Math.abs(Math.atan2(q.d - o.d, q.s - o.s)) : 0, slip = Math.hypot(w.slipLat, w.slipLong), load = Math.min(1.4, w.load / 3000);
      // a tyre that goes sideways leaves a wider mark
      const half = .5 * (Math.abs(Math.cos(angle)) * .19 + Math.abs(Math.sin(angle)) * .15) + .012, soft = Math.min(1, w.soft + .5 * w.dirt), scrape = (sst(1.2, 6, slip) * (.55 + .45 * soft) + .38 * sst(.3, .8, soft)) * load;
      this.data.set([o.d, o.s, q.d, q.s, half, way ? sst(.4, 4, v) * Math.min(1, .5 + load) : 0, way ? sst(5, 20, v) * (.35 + .65 * sst(.0005, .006, w.water)) : 0, way ? Math.min(1, scrape) * sst(.3, 2, v) : 0], (to + k) * 8); any ||= way; o.s = q.s; o.d = q.d; o.on = w.contact;
    } return any;
  }
  /** The strip repeats: what lies in front of the car is an old piece from far behind. */
  private empty(p: GPURenderPassEncoder, a: number, b: number) {
    const row = (x: number) => Math.floor((x / LONG) * H), r0 = row(a), n = Math.min(H, row(b) - r0); if (n <= 0) return; const y = ((r0 % H) + H) % H; p.setPipeline(this.clear); p.setScissorRect(0, y, W, Math.min(n, H - y)); p.draw(3); if (y + n > H) { p.setScissorRect(0, 0, W, y + n - H); p.draw(3); }
  }
}
