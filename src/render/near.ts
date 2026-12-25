/** The shade between things that stand close together: contact shadows (what the baked shadows of the sun are too coarse for: blades of grass, stones, the car on the road) and ambient occlusion (crevices see less of the sky). See docs/near.md.
 *
 *  Both only look at the depth of the finished picture and tell fog() in passes.wgsl how dark it gets. Shadows take light of the sun only, occlusion light of the sky only: how much of each a pixel has comes with its alpha (with_shares() in frame.wgsl). So nothing gets dark twice, and leaves go on glowing against the sun. */
import { shader } from '../core/gpu';
import { entry, layoutOf, VIEW_BYTES } from './layouts';
import { lines, sunInPicture } from './near.lines';
import type { FrameInput } from './parts';
import type { Renderer } from './renderer';
import frameCode from './wgsl/frame.wgsl?raw';
import nearCode from './wgsl/near.wgsl?raw';

/** Levels of the contact shadows: how often every line to the sun is read in a picture of 1080 rows, 64 pixels each time (the first one only fills up: 2 = a reach of 63 pixels). More rows need more to reach as far, but not twice as many for twice the rows: that would cost eight times as much. */
const READS = [0, 2, 3, 4, 6], FEWEST = 2, OFTEN = 8, reads = (level: number, rows: number) => Math.min(OFTEN, Math.max(FEWEST, Math.round(READS[level] * Math.sqrt(rows / 1080))));
/** Levels of the ambient occlusion: directions, looks to each side, one of so many pixels across. */
const SKY = [[0, 0, 2], [2, 3, 2], [2, 5, 2], [3, 6, 1], [4, 8, 1]] as const;
/** Numbers of one dispatch and of the whole (Ray and Near in near.wgsl); dispatches at most; places in the buffer lie so many bytes apart. */
const RAY = 48, NUMBERS = 64, MOST = 8, APART = 256;

type Name = 'far_small' | 'sky_share' | 'sky_soft';
export class Near {
  /** Levels, 0 = off, 4 = finest. radius, thick: how far things hide the sky from each other and how deep they are thought to be, m; most = the same radius in pixels of a picture of 1080 rows at most; car = share of it on cars; body = depth of a thing for the contact shadows, share of its distance; soft = grain at their rims; show: see Near in near.wgsl */
  readonly options = { contact: 3, ao: 3, radius: 1.1, thick: .22, most: 90, car: .35, body: .005, soft: .6, show: 0 };
  readonly layout: GPUBindGroupLayout; readonly uniform: GPUBuffer; private rays: GPUBuffer; private rayLayout: GPUBindGroupLayout; private skyLayouts: Record<Name, GPUBindGroupLayout>; private numbers = new Float32Array(NUMBERS / 4); private data = new ArrayBuffer(MOST * APART);
  /** by the number of reads; others are built when a picture asks for them, the nearest one there is stands in meanwhile */ private contacts: (GPUComputePipeline | undefined)[] = []; private asked = new Set<number>(); private line!: (reads: number) => Promise<GPUComputePipeline>; private pipes: Record<Name, GPUComputePipeline> | null = null; private none: GPUTexture; private noSky: GPUTexture;
  private bound: GPUTexture | null = null; private every = 0; private dark: GPUTexture | null = null; private far: GPUTexture | null = null; private open: GPUTexture | null = null; private sky: GPUTexture | null = null; private rayGroup!: GPUBindGroup; private skyGroups!: Record<Name, GPUBindGroup>;
  /** what fog() reads: how dark the shadows are, how much of the sky is left */
  darkness!: GPUTexture; openness!: GPUTexture;

  constructor(private R: Renderer) {
    const d = R.gpu.device, { tex, uni } = entry, C = 4, out = (binding: number, format: GPUTextureFormat): GPUBindGroupLayoutEntry => ({ binding, visibility: C, storageTexture: { access: 'write-only', format } }), raw = (binding: number, visibility = C) => tex(binding, 'unfilterable-float', '2d', visibility);
    this.layout = layoutOf(R.gpu, 'fog', [tex(0, 'float', '2d', 2), tex(1, 'depth', '2d', 2), tex(2, 'float', '2d', 2), raw(3, 2), tex(4, 'float', '2d', 2), uni(5, false, 2)]);
    this.rayLayout = layoutOf(R.gpu, 'contact shadows', [tex(0, 'depth', '2d', C), tex(1, 'float', '2d', C), out(2, 'r32float'), uni(3, true, C, RAY)]);
    this.skyLayouts = { far_small: layoutOf(R.gpu, 'distances', [tex(0, 'depth', '2d', C), uni(4, false, C), out(5, 'r32float')]), sky_share: layoutOf(R.gpu, 'share of the sky', [uni(4, false, C), raw(6), out(7, 'r32float')]), sky_soft: layoutOf(R.gpu, 'share of the sky, soft', [uni(4, false, C), raw(6), raw(8), out(9, 'rgba16float')]) };
    const usage = GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST; this.uniform = d.createBuffer({ size: NUMBERS, usage, label: 'near' }); this.rays = d.createBuffer({ size: MOST * APART, usage, label: 'contact shadows' });
    const one = (format: GPUTextureFormat) => d.createTexture({ size: [1, 1], format, usage: GPUTextureUsage.TEXTURE_BINDING, label: 'nothing near' }); this.darkness = this.none = one('r32float'); this.openness = this.noSky = one('rgba16float');
  }
  async build() {
    const R = this.R, d = R.gpu.device, module = await R.gpu.flow.alone(() => shader(d, frameCode + '\n' + nearCode, 'near')), pipe = (entryPoint: string, l: GPUBindGroupLayout, constants?: Record<string, number>) => d.createComputePipelineAsync({ label: entryPoint, layout: d.createPipelineLayout({ bindGroupLayouts: [R.frameLayout, l] }), compute: { module, entryPoint, ...(constants ? { constants } : {}) } }), names = Object.keys(this.skyLayouts) as Name[];
    this.line = n => pipe('contact', this.rayLayout, { READS: n }); const first = READS.slice(1), [lines, sky] = await Promise.all([Promise.all(first.map(this.line)), Promise.all(names.map(n => pipe(n, this.skyLayouts[n])))]); first.forEach((n, k) => { this.contacts[n] = lines[k]; this.asked.add(n); }); this.pipes = Object.fromEntries(names.map((n, k) => [n, sky[k]])) as Record<Name, GPUComputePipeline>;
  }

  private lineOf(n: number): GPUComputePipeline { if (!this.asked.has(n)) { this.asked.add(n); this.line(n).then(p => { this.contacts[n] = p; }, e => console.warn('contact shadows:', String(e))); } for (let k = n; k > 0; k--) if (this.contacts[k]) return this.contacts[k]!; return this.contacts[FEWEST]!; }

  /** The pictures of its own follow the size of the world. */
  private fit(every: number) {
    const R = this.R, d = R.gpu.device, t = R.t; if (this.bound === t.color && this.every === every) return; const w = Math.ceil(R.rw / every), h = Math.ceil(R.rh / every), make = (label: string, format: GPUTextureFormat, W = w, H = h) => d.createTexture({ size: [W, H], format, usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING, label }); for (const x of [this.dark, this.far, this.open, this.sky]) x?.destroy(); this.bound = t.color; this.every = every;
    const dark = this.dark = make('contact shadows', 'r32float', R.rw, R.rh), far = this.far = make('distances', 'r32float'), open = this.open = make('share of the sky, raw', 'r32float'), sky = this.sky = make('share of the sky', 'rgba16float'), depth = t.depth.createView(), N = { buffer: this.uniform };
    const group = (layout: GPUBindGroupLayout, all: Record<number, GPUBindingResource>) => d.createBindGroup({ layout, entries: Object.entries(all).map(([k, resource]) => ({ binding: +k, resource })) }); this.rayGroup = group(this.rayLayout, { 0: depth, 1: t.color.createView(), 2: dark.createView(), 3: { buffer: this.rays, size: RAY } });
    this.skyGroups = { far_small: group(this.skyLayouts.far_small, { 0: depth, 4: N, 5: far.createView() }), sky_share: group(this.skyLayouts.sky_share, { 4: N, 6: far.createView(), 7: open.createView() }), sky_soft: group(this.skyLayouts.sky_soft, { 4: N, 6: far.createView(), 8: open.createView(), 9: sky.createView() }) };
  }

  /** After the world has been drawn, before its fog. */
  encode(enc: GPUCommandEncoder, i: FrameInput) {
    const R = this.R, o = this.options, q = R.gpu.queue, s = i.shade ?? { contact: 0, ao: 0 }, contact = i.sun > 0 && this.contacts.length ? Math.min(s.contact, 1) * +(o.contact > 0) : 0, ao = this.pipes ? s.ao * +(o.ao > 0) : 0, [slices, steps, one] = SKY[o.ao], /** above 100 % half of the drawn size is as fine as the screen */ every = one > 1 || R.opt.width > R.outSize[0] * 1.4 ? 2 : 1, off = [R.main.slot * VIEW_BYTES], v = R.main.data;
    if (contact > 0 || ao > 0) this.fit(every); const w = Math.ceil(R.rw / every), h = Math.ceil(R.rh / every); this.numbers.set([contact, ao, o.car, o.show, o.radius, o.most * h / 1080, slices, steps, w, h, o.thick, every, every > 1 ? R.frame & 1 : 0, every > 1 ? (R.frame >> 1 ^ R.frame) & 1 : 0]); q.writeBuffer(this.uniform, 0, this.numbers); this.darkness = contact > 0 ? this.dark! : this.none; this.openness = ao > 0 ? this.sky! : this.noSky;
    if (contact > 0) {
      const light = sunInPicture(v.f, i.sunDir, R.rw, R.rh), list = lines(light[0], light[1], R.rw, R.rh).slice(0, MOST), f = new Float32Array(this.data), n = new Int32Array(this.data); list.forEach((x, k) => { const at = k * APART / 4; f.set(light, at); n.set([R.rw, R.rh, ...x.offset], at + 4); f.set([o.body, o.soft, R.frame & 63, 0], at + 8); }); q.writeBuffer(this.rays, 0, this.data);
      const p = enc.beginComputePass({ label: 'contact shadows', timestampWrites: R.timer.pass('contact shadows') }); p.setPipeline(this.lineOf(reads(o.contact, R.rh))); p.setBindGroup(0, R.group, off); list.forEach((x, k) => { p.setBindGroup(1, this.rayGroup, [k * APART]); p.dispatchWorkgroups(...x.groups); }); p.end();
    }
    if (ao > 0) { const p = enc.beginComputePass({ label: 'ambient occlusion', timestampWrites: R.timer.pass('ambient occlusion') }); p.setBindGroup(0, R.group, off); for (const n of ['far_small', 'sky_share', 'sky_soft'] as const) { p.setPipeline(this.pipes![n]); p.setBindGroup(1, this.skyGroups[n]); p.dispatchWorkgroups(Math.ceil(w / 8), Math.ceil(h / 8)); } p.end(); }
  }
}
