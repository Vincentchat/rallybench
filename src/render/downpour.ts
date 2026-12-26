/** The new rain on the graphics card (docs/weather.md, step 7): drops near the camera, layers of streaks, splashes on everything that is hit, water that runs off the car. fx.ts draws it in the pass of the spray, in the place of the rain of now.
 *
 *  Its programs are made when it rains like this for the first time, so nobody waits for them who never sees it. Until they are there the rain of now falls. Shaders: src/fx/downpour.wgsl; numbers: weather/pour.ts; the picture book of the splashes: weather/crowns.ts. */
import { shader } from '../core/gpu';
import code from '../fx/downpour.wgsl?raw';
import { VIEW_BYTES, entry, layoutOf } from './layouts';
import type { FrameInput } from './parts';
import type { Renderer } from './renderer';
import type { Kit, Spray } from './spray';
import top from './weather/car_top.json';
import { AGES, FOOT, HEIGHT, KINDS, LOOKS, SPAN, TILE, WIDTH, crowns } from './weather/crowns';

/** Five levels of the settings: drops near the camera, splashes that live at the same time, layers of streaks. */
export const LEVELS = [{ drops: 12000, splashes: 4096, layers: 3 }, { drops: 22000, splashes: 8192, layers: 4 }, { drops: 40000, splashes: 14336, layers: 5 }, { drops: 58000, splashes: 20480, layers: 6 }, { drops: 84000, splashes: 32768, layers: 6 }] as const;
const PLACES = 32768, DRIPS = 900, NUMBERS = 32;

export class Downpour {
  /** level of the settings, 0 … 4; for measurements, what is left out: 1 drops, 2 layers, 4 splashes, 8 drips */ level = 2; skip = 0;
  /** resolves when the programs are there */ made: Promise<void> | null = null; private ready = false; private f = new Float32Array(NUMBERS); private u = new Uint32Array(this.f.buffer);
  private pipes!: Record<'shine' | 'born', GPUComputePipeline> & Record<'drop' | 'drip' | 'sheets' | 'splash', GPURenderPipeline>; private numbers!: GPUBuffer; private splashes!: GPUBuffer; private glow!: GPUBuffer; private book!: GPUTexture; private car!: GPUTexture; private makeLayout!: GPUBindGroupLayout; private drawGroup!: GPUBindGroup; private made_: { group: GPUBindGroup; depth: GPUTexture; front: GPUTexture } | null = null;
  private next = 0; private rest = 0; private clock = 1; private turn = 0; private living = 0; private births = 0; private blown = [0, 0];

  /** text = everything that stands before the shaders of the spray that are drawn; air, draw = layouts of their group 1 */
  constructor(private R: Renderer, private kit: () => Kit, private text: { make: string; draw: string }) {}

  /** True: this rain is drawn in this picture. */
  on(i: FrameInput): boolean { if (!i.pour) { this.living = 0; return false; } this.made ??= this.load().then(() => { this.ready = true; }, e => { console.error('the new rain:', e); }); return this.ready; }

  private async load() {
    const R = this.R, d = R.gpu.device, flow = R.gpu.flow, { uni, tex, rw, sto } = entry, kit = this.kit(), U = GPUBufferUsage, consts = `const PAGE = ${TILE}.0; const AGES = ${AGES}.0; const KINDS = ${KINDS}.0; const KINDS_ = ${KINDS}; const LOOKS = ${LOOKS.length}.0; const SPAN = ${SPAN}; const FOOT = ${FOOT};\n`, part = (keep: string, less: string) => code.replace(new RegExp(`#ifdef ${less}[\\s\\S]*?#endif`), '').replace(`#ifdef ${keep}`, '').replace('#endif', '');
    this.numbers = d.createBuffer({ label: 'downpour', size: NUMBERS * 4, usage: U.UNIFORM | U.COPY_DST }); this.splashes = d.createBuffer({ label: 'splashes', size: PLACES * 48, usage: U.STORAGE | U.COPY_DST }); this.glow = d.createBuffer({ label: 'light in the rain', size: 112, usage: U.STORAGE });
    const make = this.makeLayout = layoutOf(R.gpu, 'downpour make', [uni(0, false, 4), rw(1), rw(2), tex(3, 'depth', '2d', 4), tex(4, 'depth', '2d', 4), tex(5, 'unfilterable-float', '2d', 4)]), draw = layoutOf(R.gpu, 'downpour draw', [uni(0, false, 3), sto(1, 1), sto(2, 3), tex(3, 'float', '2d', 2)]), lay = (a: GPUBindGroupLayout, b: GPUBindGroupLayout) => d.createPipelineLayout({ bindGroupLayouts: [R.frameLayout, a, b] });
    const mm = await flow.alone(() => shader(d, this.text.make + consts + part('MAKE', 'DRAW'), 'downpour make')), md = await flow.alone(() => shader(d, this.text.draw + consts + part('DRAW', 'MAKE'), 'downpour draw')), c = (entryPoint: string) => d.createComputePipelineAsync({ label: entryPoint, layout: lay(kit.air, make), compute: { module: mm, entryPoint } }), one = (dstFactor: GPUBlendFactor): GPUBlendComponent => ({ srcFactor: 'one', dstFactor });
    const r = (vertex: string, fragment: string, topology: GPUPrimitiveTopology = 'triangle-strip') => d.createRenderPipelineAsync({ label: vertex, layout: lay(kit.draw, draw), vertex: { module: md, entryPoint: vertex }, fragment: { module: md, entryPoint: fragment, targets: [{ format: 'rgba16float', writeMask: 7, blend: { color: one('one-minus-src-alpha'), alpha: one('one') } }] }, primitive: { topology } });
    const [shine, born, drop, drip, sheets, splash] = await Promise.all([c('shine'), c('born'), r('drop_vertex', 'drop_fragment'), r('drip_vertex', 'drop_fragment'), r('over_vertex', 'sheets_fragment', 'triangle-list'), r('splash_vertex', 'splash_fragment')]); this.pipes = { shine, born, drop, drip, sheets, splash };
    this.book = this.pages(); const T = top as { cell: number; x: number; y: number; w: number; h: number; mm: number[] }; this.car = d.createTexture({ label: 'car from above', size: [T.w, T.h], format: 'r32float', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST }); R.gpu.queue.writeTexture({ texture: this.car }, Float32Array.from(T.mm, x => x / 1000), { bytesPerRow: T.w * 4 }, [T.w, T.h]); this.f.set([T.x, T.y, 1 / (T.w * T.cell), 1 / (T.h * T.cell)], 28);
    this.drawGroup = d.createBindGroup({ label: 'downpour draw', layout: draw, entries: [{ binding: 0, resource: { buffer: this.numbers } }, { binding: 1, resource: { buffer: this.splashes } }, { binding: 2, resource: { buffer: this.glow } }, { binding: 3, resource: this.book.createView() }] });
  }
  /** The picture book with its smaller levels, which never mix two pages. */
  private pages(): GPUTexture {
    const d = this.R.gpu.device, mips = 5, t = d.createTexture({ label: 'crowns', size: [WIDTH, HEIGHT], format: 'rg8unorm', mipLevelCount: mips, usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST }); let a = crowns(), w = WIDTH, h = HEIGHT;
    for (let m = 0; m < mips; m++) { d.queue.writeTexture({ texture: t, mipLevel: m }, a as BufferSource, { bytesPerRow: w * 2 }, [w, h]); const W = w >> 1, H = h >> 1, b = new Uint8Array(W * H * 2); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let c = 0; c < 2; c++) { const k = (y * 2 * w + x * 2) * 2 + c; b[(y * W + x) * 2 + c] = (a[k] + a[k + 2] + a[k + w * 2] + a[k + w * 2 + 2] + 2) >> 2; } a = b; w = W; h = H; } return t;
  }

  /** Before the pass of the spray, when the world is finished: numbers of this picture, light at the camera, new splashes on what is to be seen. */
  prepare(enc: GPUCommandEncoder, i: FrameInput, S: Spray, front: GPUTexture | null) {
    const R = this.R, p = i.pour!, L = LEVELS[this.level], f = this.f, u = this.u, dt = p.dt, out = !i.cockpit; f.set(p.field); this.clock += dt; if (this.clock > 2048) { this.clock = 1; this.living = 0; } for (const k of [0, 1]) this.blown[k] = (this.blown[k] + i.wind[k] * .9 * dt) % 4096;
    // the ring holds what lives at the same time; a jump of the camera begins with an empty road
    const places = Math.max(64, Math.round(Math.min(1, .25 + 1.1 * p.force) * L.splashes * Math.min(p.splashes, 1.5) / 64) * 64), life = Math.max(f[13] * 1.35, .02); if (i.cut) this.living = 0; this.rest = Math.min(this.rest + dt / life * places, places); let n = this.births = Math.floor(this.rest); this.rest -= n; if (p.splashes <= 0 || this.skip & 4) n = this.births = 0; const N = Math.min(places, PLACES); n = this.births = Math.min(n, N); if (this.next >= N) this.next = 0;
    f[16] = this.clock; f[17] = dt; f[18] = Math.min(8, Math.round(L.layers * p.sheets)); f[19] = p.drips; f[20] = this.blown[0]; f[21] = this.blown[1]; const m = i.camera, c = i.car, away = Math.hypot(m[12] - c[12], m[13] - c[13], m[14] - c[14]); f[22] = out ? 1 : 0; f[23] = away < 30 ? out ? .22 * Math.min(1, 8 / Math.max(away, 1)) : .08 : 0; u[24] = n; u[25] = this.next; u[26] = N; u[27] = ++this.turn; R.gpu.queue.writeBuffer(this.numbers, 0, f);
    this.next = (this.next + n) % N; this.living = Math.min(N, this.living + n); const depth = R.t.depth, F = front ?? this.kit().none; if (this.made_?.depth !== depth || this.made_.front !== F) this.made_ = { depth, front: F, group: R.gpu.device.createBindGroup({ label: 'downpour make', layout: this.makeLayout, entries: [{ binding: 0, resource: { buffer: this.numbers } }, { binding: 1, resource: { buffer: this.splashes } }, { binding: 2, resource: { buffer: this.glow } }, { binding: 3, resource: depth.createView() }, { binding: 4, resource: F.createView() }, { binding: 5, resource: this.car.createView() }] }) };
    const q = enc.beginComputePass({ label: 'splashes', timestampWrites: R.timer.pass('splashes') as GPUComputePassTimestampWrites | undefined }); q.setBindGroup(0, R.group, [R.main.slot * VIEW_BYTES]); q.setBindGroup(1, S.air); q.setBindGroup(2, this.made_.group); q.setPipeline(this.pipes.shine); q.dispatchWorkgroups(1); if (n) { q.setPipeline(this.pipes.born); q.dispatchWorkgroups(Math.ceil(n / 64)); } q.end();
  }
  /** In the pass of the spray; groups 0 and 1 are set. From far to near. */
  draw(p: GPURenderPassEncoder, i: FrameInput) {
    const P = i.pour!, L = LEVELS[this.level], q = this.pipes, s = this.skip, n = Math.round(L.drops * Math.min(P.drops, 2) * P.force), N = this.u[26]; p.setBindGroup(2, this.drawGroup);
    if (this.f[18] > 0 && !(s & 2)) { p.setPipeline(q.sheets); p.draw(3); } if (this.living && !(s & 4)) { p.setPipeline(q.splash); p.draw(4, N); } if (!i.cockpit && P.drips > 0 && !(s & 8)) { p.setPipeline(q.drip); p.draw(4, Math.round(DRIPS * Math.min(P.drips, 2) * P.force)); } if (n && !(s & 1)) { p.setPipeline(q.drop); p.draw(4, n); }
  }
}
