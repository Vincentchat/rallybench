/** Depth of field (focus.wgsl): what is nearer or farther than the focus gets soft like with a real lens. It takes the finished picture in linear HDR, before lens and film, and needs no memory while it is off.
 *
 *    const picture = focus.encode(enc, { color, motion, cabin, car, tanX, tanY, dt, jump, now });
 */
import code from './focus.wgsl?raw';
import { SENSOR, opening } from './focus_math';
import type { Focus } from './tuned';

/** The lens of one picture. at = distance of what it is focused on, m; null = whatever is in the middle of the picture. show = colours tell what is sharp */
export interface FocusNow { lens: Readonly<Focus>; at: number | null; show?: boolean }
export interface FocusInput {
  color: GPUTexture; /** way and distance of every pixel of the world (taa.wgsl) */ motion: GPUTexture;
  /** depth of what is drawn over the world, its near plane and its shift in uv */ cabin: { depth: GPUTexture; near: number; shift: ArrayLike<number> } | null;
  /** distance of the own car, m; null = the camera sits in it */ car: number | null; tanX: number; tanY: number; dt: number; /** the camera has jumped */ jump: boolean; now: FocusNow;
}

/** What has no depth in the cockpit lies on the bonnet, about so far away. */
const BONNET = 1.6;
/** The coarsest level of the half picture. */
const LEVELS = 3;
const HDR: GPUTextureFormat = 'rgba16float', STEPS = ['measure', 'aim', 'halve', 'shrink', 'tiles', 'reach', 'gather', 'fill', 'join'] as const;
type Name = typeof STEPS[number];

export class FocusPass {
  /** rings of samples: 3 = 36 of them, 4 = 60, 5 = 90, 6 = 126; twice where something near lies over something far */
  rings = 4;
  private pipes: Partial<Record<Name, GPUComputePipeline>> = {}; private ready = false; private ubo: GPUBuffer; private eye: GPUBuffer; private disc: GPUBuffer; private lin: GPUSampler; private none: GPUTexture; private shape = ''; private samples = 0;
  private t: { away: [GPUTexture, GPUTexture]; layer: GPUTexture; thin: GPUTexture; tiles: GPUTexture; reach: GPUTexture; far: [GPUTexture, GPUTexture]; near: [GPUTexture, GPUTexture]; out: GPUTexture } | null = null; private W = 0; private H = 0; private turn = 0; private fresh = true;
  private groups = new Map<string, GPUBindGroup>(); private ids = new WeakMap<object, number>(); private count = 0;

  constructor(private d: GPUDevice) {
    const { UNIFORM, STORAGE, COPY_DST, COPY_SRC } = GPUBufferUsage, b = (size: number, usage: number, label: string) => d.createBuffer({ size, usage, label: 'focus ' + label });
    this.ubo = b(128, UNIFORM | COPY_DST, 'numbers'); this.eye = b(16, STORAGE | COPY_SRC, 'eye'); this.disc = b(16 * 126, STORAGE | COPY_DST, 'opening'); this.lin = d.createSampler({ minFilter: 'linear', magFilter: 'linear', mipmapFilter: 'linear' });
    this.none = d.createTexture({ size: [1, 1], format: 'depth32float', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT, label: 'focus, no cabin' });
  }
  async build() {
    const module = this.d.createShaderModule({ code, label: 'focus' }); await Promise.all(STEPS.map(async entryPoint => { this.pipes[entryPoint] = await this.d.createComputePipelineAsync({ layout: 'auto', compute: { module, entryPoint }, label: 'focus ' + entryPoint }); })); this.ready = true;
  }

  /** Off: the memory goes back. */
  rest() { if (!this.t) return; for (const x of Object.values(this.t).flat()) x.destroy(); this.t = null; this.W = this.H = 0; this.groups.clear(); this.fresh = true; }

  private resize(W: number, H: number) {
    if (this.t && W === this.W && H === this.H) return; this.rest(); this.W = W; this.H = H; const w = (W + 1) >> 1, h = (H + 1) >> 1, use = GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING;
    const make = (label: string, x: number, y: number, format = HDR, mipLevelCount = 1, more = 0) => this.d.createTexture({ size: [x, y], format, mipLevelCount, usage: use | more, label: 'focus ' + label }), two = (label: string, x: number, y: number, format = HDR): [GPUTexture, GPUTexture] => [make(label, x, y, format), make(label + ' 2', x, y, format)], tw = Math.ceil(w / 8), th = Math.ceil(h / 8);
    this.t = { away: two('distance', W, H, 'r32float'), layer: make('half', w, h, HDR, LEVELS), thin: make('near of it', w, h, HDR, LEVELS), tiles: make('tiles', tw, th), reach: make('reach', tw, th), far: two('far', w, h), near: two('near', w, h), out: make('picture', W, H, HDR, 1, GPUTextureUsage.COPY_SRC) };
  }
  private id(o: object) { let n = this.ids.get(o); if (n === undefined) this.ids.set(o, n = this.count++); return n; }

  /** Returns the picture to go on with. */
  encode(enc: GPUCommandEncoder, i: FocusInput, timestampWrites?: GPUComputePassTimestampWrites): GPUTexture {
    if (!this.ready) return i.color; const { color, motion, cabin } = i, L = i.now.lens, W = color.width, H = color.height, q = this.d.queue; this.resize(W, H); const t = this.t!, w = (W + 1) >> 1, h = (H + 1) >> 1, a = this.turn ^= 1;
    const shape = `${this.rings} ${L.blades} ${L.oval}`; if (shape !== this.shape) { this.shape = shape; const p = opening(this.rings, L.blades, L.oval); this.samples = p.length / 4; q.writeBuffer(this.disc, 0, p as BufferSource); }
    const f = SENSOR / 2 / i.tanY, most = L.most / 200 * H, tile = Math.max(8, Math.ceil(most / 2 / 4) * 4), tw = Math.ceil(w / tile), th = Math.ceil(h / tile), jump = i.jump || this.fresh; this.fresh = false;
    q.writeBuffer(this.ubo, 0, new Float32Array([W, H, 1 / W, 1 / H, w, h, 1 / w, 1 / h, i.tanX, i.tanY, f * f / L.stop / SENSOR / 2 * H, f, i.now.at === null ? 0 : 1 / Math.max(i.now.at, .1), i.now.at === null ? 1 : 0, i.now.at === null ? L.pull : 0, i.dt, most, L.cat, tile, this.rings, cabin ? 1 / cabin.near : 0, cabin?.shift[0] ?? 0, cabin?.shift[1] ?? 0, cabin ? 1 / BONNET : 0, tw, th, this.samples, i.now.show ? 1 : 0, jump ? 1 : 0, i.car && i.car > .5 ? 1 / i.car : 0, L.sharp ? 1 : 0, 0]));
    const p = enc.beginComputePass({ label: 'focus', ...(timestampWrites ? { timestampWrites } : {}) }), ubo = { buffer: this.ubo }, eye = { buffer: this.eye }, view = (x: GPUTexture, m = 0) => x.createView({ baseMipLevel: m, mipLevelCount: 1 });
    /** outside = textures of the renderer, which may change from picture to picture */
    const run = (name: Name, x: number, y: number, outside: GPUTexture[], key: string | number, bind: () => Record<number, GPUBindingResource>) => {
      const k = `${name} ${key} ${outside.map(o => this.id(o))}`, pipe = this.pipes[name]!; let g = this.groups.get(k); if (!g) { if (this.groups.size > 40) this.groups.clear(); this.groups.set(k, g = this.d.createBindGroup({ label: 'focus ' + k, layout: pipe.getBindGroupLayout(0), entries: Object.entries(bind()).map(([n, resource]) => ({ binding: +n, resource })) })); }
      p.setPipeline(pipe); p.setBindGroup(0, g); p.dispatchWorkgroups(x, y);
    }, eighth = (x: number) => Math.ceil(x / 8), depth = cabin?.depth ?? this.none;
    run('measure', eighth(W), eighth(H), [motion, depth], a, () => ({ 0: ubo, 2: eye, 4: view(motion), 5: view(depth), 6: view(t.away[1 - a]), 14: view(t.away[a]) }));
    run('aim', 1, 1, [], a, () => ({ 0: ubo, 1: eye, 7: view(t.away[a]) }));
    run('halve', eighth(w), eighth(h), [color], a, () => ({ 0: ubo, 2: eye, 3: view(color), 7: view(t.away[a]), 15: view(t.layer), 16: view(t.thin) }));
    for (let m = 1; m < LEVELS; m++) run('shrink', eighth(Math.max(1, w >> m)), eighth(Math.max(1, h >> m)), [], m, () => ({ 8: view(t.layer, m - 1), 15: view(t.layer, m), 16: view(t.thin, m), 17: view(t.thin, m - 1) }));
    run('tiles', Math.ceil(tw / 4), Math.ceil(th / 4), [], '', () => ({ 0: ubo, 8: view(t.layer, 1), 15: view(t.tiles) }));
    run('reach', Math.ceil(tw / 4), Math.ceil(th / 4), [], '', () => ({ 0: ubo, 9: view(t.tiles), 15: view(t.reach) }));
    run('gather', eighth(w), eighth(h), [], '', () => ({ 0: ubo, 8: t.layer.createView(), 9: view(t.reach), 12: this.lin, 13: { buffer: this.disc }, 15: view(t.far[0]), 16: view(t.near[0]), 17: t.thin.createView() }));
    run('fill', eighth(w), eighth(h), [], '', () => ({ 0: ubo, 8: view(t.layer), 9: view(t.reach), 10: view(t.far[0]), 11: view(t.near[0]), 12: this.lin, 15: view(t.far[1]), 16: view(t.near[1]) }));
    run('join', eighth(W), eighth(H), [color, motion], a, () => ({ 0: ubo, 2: eye, 3: view(color), 4: view(motion), 7: view(t.away[a]), 10: view(t.far[1]), 11: view(t.near[1]), 12: this.lin, 15: view(t.out) }));
    p.end(); return t.out;
  }

  /** On what the lens is focused now, m (Infinity = the sky). For the F10 menu. */
  async distance(): Promise<number> {
    const b = this.d.createBuffer({ size: 16, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST }), e = this.d.createCommandEncoder(); e.copyBufferToBuffer(this.eye, 0, b, 0, 16); this.d.queue.submit([e.finish()]); await b.mapAsync(GPUMapMode.READ); const d = new Float32Array(b.getMappedRange())[0]; b.destroy(); return 1 / d;
  }
}
