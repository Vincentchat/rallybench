/** The picture: all passes of a frame in their order. See docs/ARCHITECTURE.md. */
import { breathe } from '../core/flow';
import type { Gpu } from '../core/gpu';
import { FULLSCREEN, Timer, bufferOf, shader, target } from '../core/gpu';
import type { Loader } from '../core/loader';
import { Textures } from '../core/textures';
import { cross, dot, halton, mat4, norm, type Mat4, type Vec3 } from '../core/math';
import { burning } from '../damage/parts';
import { AIR, DEPTH, FRAME_BYTES, HDR, POUR, SOAK, STORM, SUN_BYTES, VIEW_BYTES, depthState, entry, layoutOf, MOVE } from './layouts';
import { ViewData } from './view';
import { Scatter, type ViewOptions } from './scatter';
import { loadAmbient, type Ambient } from './ambient';
import { CarLayer } from './cabin';
import { Flames } from './flames';
import { Crowd } from './crowd';
import { Near } from './near';
import { Meadow } from './meadow';
import { Nearby } from './nearby';
import type { Models } from './post/tuned';
import { Nearest, OtherCar } from './others';
import { FilmPost, HERO, OUTSIDE, type FilmQuality } from './post/film';
import { FocusPass } from './post/focus';
import { SHARED } from './shared';
import { Gusts } from './weather/gusts';
import { StormSky } from './weather/storm_sky';
import type { Stage } from '../world/stages';
import type { Track } from '../world/track';
import type { FrameInput, Piece, StageSet, ViewTarget, WorldPart, WorldView } from './parts';
import passCode from './wgsl/passes.wgsl?raw';
import taaCode from './wgsl/taa.wgsl?raw';
import motionCode from './wgsl/motion.wgsl?raw';
import crowdCode from './wgsl/crowd.wgsl?raw';

export { SHARED } from './shared';
export type { FrameInput } from './parts';
/** out = size of the finished picture when it is smaller than what is drawn (render scale above 100 %) */
export interface RenderOptions { width: number; height: number; /** size of the world picture before the anti-aliasing / size after it */ scale: number; out?: [w: number, h: number] }
export interface SunBaked { volume: GPUTexture; ground: GPUTexture; height: GPUTexture }
export interface ViewSpec { name: string; target: ViewTarget; /** null = depth only */ format?: GPUTextureFormat | null; /** the camera matrix contains a reflection (mirror, cube faces) */ mirrored?: boolean; far?: number; /** which plants, null = none */ scatter?: Partial<ViewOptions> | null }

const SLOTS = 48;
/** Levels of the anti-aliasing: pictures until the pattern of the samples begins anew, share of the new picture, strength of what a pixel remembers of thin things (taa.wgsl): how much they flicker, where they are; share of the new picture while driving, from so many pixels of movement on; sharper samples. */
const SMOOTH = [[8, .1, 0, 0, .3, 12, 0], [16, .075, 1.2, 0, .35, 8, 0], [16, .075, 2.2, 1, .35, 8, 0], [16, .06, 2.2, 1, .4, 8, .2], [32, .05, 2.2, 1, .4, 8, .4]];
/** Numbers of the anti-aliasing: twelve, then how the own car has moved since the last picture, the seven others, the car of the best run. */
const TAA_BYTES = 48 + 9 * 64;

export class Renderer {
  readonly textures: Textures; readonly timer: Timer; readonly frameLayout: GPUBindGroupLayout; readonly scatter: Scatter; private frameBuf: GPUBuffer; private viewBuf: GPUBuffer; private sunBuf: GPUBuffer; private frameData = new Float32Array(FRAME_BYTES / 4); private frameU32 = new Uint32Array(this.frameData.buffer);
  readonly views: ViewData[] = Array.from({ length: SLOTS }, () => new ViewData()); frame = 0; private slots = 0; ambient!: Ambient; group!: GPUBindGroup; private noise: GPUTexture; private samplers: GPUSampler[]; private sunMap: GPUTexture; /** what the sun reaches on this stage; bindFrame() after a change */ sunBaked: SunBaked; /** no such data */ readonly noSun: SunBaked; private readonly noSward: GPUTexture; readonly white: GPUTexture;
  private pass1: GPUBindGroupLayout; private taaLayout: GPUBindGroupLayout; private mbLayout: GPUBindGroupLayout; private pipes: Record<string, GPURenderPipeline> = {}; private taaBuf: GPUBuffer; private mbBuf: [GPUBuffer, GPUBuffer];
  t!: Record<'color' | 'depth' | 'fogged' | 'motion' | 'blurA' | 'world', GPUTexture> & { hist: [GPUTexture, GPUTexture]; /** what every pixel remembers of thin things */ guide: [GPUTexture, GPUTexture] }; opt: RenderOptions = { width: 0, height: 0, scale: 1 }; rw = 0; rh = 0; reset = true; readonly main: WorldView; readonly car: CarLayer; input: FrameInput | null = null; /** the other cars of a race by their numbers (others.ts), those of this picture, the nearest first, and who has a sharp shadow */ readonly cars: OtherCar[] = []; others: OtherCar[] = []; readonly nearest = new Nearest(2); /** what they do to the light around them */ readonly crowd: Crowd; /** shade between things that stand close together */ readonly near: Near; /** the second models of stones, logs, leaves and ferns */ readonly nearby: Nearby; private chosen: Models | null = null; private bare!: GPUBindGroup; /** depth of field */ readonly focus: FocusPass; /** what burns at the exhaust of the own car */ readonly flames = new Flames(); film: FilmPost | null = null; private wanted: FilmQuality = 1; /** level of the anti-aliasing, 0 … 4, and what they mean */ smooth = 4; readonly smoothing = SMOOTH; private small: GPUTexture | null = null; /** the last picture before lens and film, for tests */ hdr!: GPUTexture; private blitPipe!: GPURenderPipeline; halfPipe!: GPURenderPipeline; private carPrev = mat4.create(); private ghostPrev = mat4.create(); private ghostSeen = false; private groups = new Map<string, GPUBindGroup>(); private fogBound: GPUTexture[] = [];
  /** everything that stands in the world, drawn in this order; what is marked with `atEnd` comes last, see encodeView() */
  readonly parts: WorldPart[] = [];
  /** every view of the world: a part builds its programs for all of them while it loads (core/pipes.ts) */
  readonly worlds: WorldView[] = [];
  /** everything that has data of its own for every stage */
  readonly staged: Piece[] = [];
  /** passes that run before the world is drawn: shadows of the sun, mirror, cube around the car */
  readonly before: ((enc: GPUCommandEncoder, i: FrameInput) => void)[] = [];
  /** passes after the world is drawn and before the fog is put over it: share of the sun that reaches the air, result in `shaft` */
  readonly air: ((enc: GPUCommandEncoder, i: FrameInput) => void)[] = []; shaft: GPUTexture | null = null;
  /** passes that draw into the finished, blurred picture of the world: water, smoke and dirt in the air, with motion blur and smooth edges of their own (colour only, alpha stays). front = depth of the bonnet when the camera sits in the car */
  readonly over: ((enc: GPUCommandEncoder, i: FrameInput, picture: GPUTexture, front: GPUTexture | null) => void)[] = [];
  /** the same from every camera, before the cabin comes in front of the world: what belongs to the other cars */
  readonly behind: ((enc: GPUCommandEncoder, i: FrameInput, picture: GPUTexture) => void)[] = [];
  /** the new wind: how strongly it blows where; how far the plants have moved since the last picture, null while it does not blow */
  readonly gusts: Gusts; private ways: GPUTexture | null = null; private readonly plant: WorldPart; private movedFor: GPUBindGroup | null = null;
  /** the clouds of the thunderstorm; what takes the place of the sky of the stage while there is one, null = nothing */
  readonly storm: StormSky; private clouds: GPUTexture | null = null;
  /** group 1 of the ground shaders */
  readonly aroundLayout: GPUBindGroupLayout; readonly aroundNone: GPUBindGroup;

  /** the programs of the passes and the noise; load() waits for them */
  readonly programs: Promise<unknown>;

  constructor(readonly gpu: Gpu) {
    const d = gpu.device, { tex, smp, uni } = entry; this.textures = new Textures(gpu); this.timer = new Timer(gpu);
    this.frameLayout = layoutOf(gpu, 'frame', [uni(0), uni(1, true, 7, VIEW_BYTES), smp(2), smp(3), smp(4, 'comparison'), tex(5), tex(6, 'depth', '2d-array'), uni(7), tex(8, 'float', '3d'), tex(9), uni(10), tex(11, 'float', '3d'), tex(12), tex(13), tex(14), tex(15), tex(16), tex(17), tex(18, 'float', '2d', 7), tex(19), tex(20, 'float', '2d-array')]); this.gusts = new Gusts(gpu); this.storm = new StormSky(gpu); this.crowd = new Crowd(gpu); this.near = new Near(this); this.focus = new FocusPass(d);
    this.frameBuf = d.createBuffer({ size: FRAME_BYTES, usage: 72, label: 'frame' }); this.viewBuf = d.createBuffer({ size: VIEW_BYTES * SLOTS, usage: 72, label: 'views' }); this.sunBuf = d.createBuffer({ size: SUN_BYTES, usage: 72, label: 'sun' });
    this.samplers = [d.createSampler({ magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear' }), d.createSampler({ magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear', addressModeU: 'repeat', addressModeV: 'repeat', maxAnisotropy: 8 }), d.createSampler({ compare: 'greater-equal', magFilter: 'linear', minFilter: 'linear' })];
    this.noise = d.createTexture({ size: [NOISE, NOISE], format: 'rgba8unorm', usage: 6, label: 'blue noise' }); this.sunMap = target(d, { w: 16, h: 16, layers: 2, format: DEPTH, label: 'sun map' });
    const one = (dimension: GPUTextureDimension) => { const t = d.createTexture({ size: [1, 1, 1], dimension, format: 'rgba8unorm', usage: 6, label: 'white' }); gpu.queue.writeTexture({ texture: t }, new Uint8Array([255, 255, 255, 255]), { bytesPerRow: 256 }, [1, 1]); return t; }; this.white = one('2d'); this.noSward = d.createTexture({ size: [1, 1, 2], format: 'rgba8unorm', usage: GPUTextureUsage.TEXTURE_BINDING, label: 'no small plants' }); this.sunBaked = this.noSun = { volume: one('3d'), ground: this.white, height: this.white };
    this.aroundLayout = layoutOf(gpu, 'around', [tex(0, 'float', '2d', 2), tex(1, 'float', 'cube', 2)]); this.aroundNone = this.aroundGroup(target(d, { w: 1, h: 1, format: HDR }), target(d, { w: 1, h: 1, layers: 6, format: HDR }));
    this.nearby = new Nearby(gpu); this.scatter = new Scatter(gpu, this.frameLayout, SHARED, this.nearby, new Meadow(gpu, this.textures)); this.staged.push({ load: async () => {}, stage: (q, loader, track) => this.scatter.stage(q, loader, track), bare: () => this.scatter.bare() });
    this.main = this.addView({ name: 'main', target: 'main', scatter: { lodMin: 0, lodMax: 3, maxDist: 320, minSize: .0011 } }); this.parts.push(this.plant = this.plants());
    const F2 = 2; this.pass1 = layoutOf(gpu, 'pass', [tex(0, 'float', '2d', F2), tex(1, 'depth', '2d', F2), tex(2, 'float', '2d', F2)]); this.taaLayout = layoutOf(gpu, 'taa', [tex(0, 'float', '2d', F2), tex(1, 'depth', '2d', F2), tex(2, 'float', '2d', F2), uni(3, false, F2), tex(4, 'float', '2d', F2), tex(5, 'float', '2d', F2)]); this.mbLayout = layoutOf(gpu, 'motion blur', [tex(0, 'float', '2d', F2), tex(1, 'float', '2d', F2), uni(2, false, F2)]);
    this.taaBuf = d.createBuffer({ size: TAA_BYTES, usage: 72 }); this.mbBuf = [d.createBuffer({ size: 16, usage: 72 }), d.createBuffer({ size: 16, usage: 72 })];
    this.programs = Promise.all([this.build(), this.gusts.build(), this.focus.build(), blueNoise(gpu, this.noise)]); this.programs.catch(() => { /* load() hears of it */ });
    this.car = new CarLayer(this); this.parts.unshift(this.car.part());
  }

  /** The programs of the passes. */
  private async build() {
    const { gpu } = this, d = gpu.device, text = (code: string, label: string) => gpu.flow.alone(() => shader(d, code, label)), jobs: Promise<void>[] = [], make = (q: GPURenderPipelineDescriptor, put: (p: GPURenderPipeline) => void) => { jobs.push(d.createRenderPipelineAsync(q).then(put)); };
    const m = await text(SHARED + passCode, 'passes'), full = (name: string, module: GPUShaderModule, entryPoint: string, formats: GPUTextureFormat[], l1: GPUBindGroupLayout | null, ds?: GPUDepthStencilState) => make({ label: name, layout: d.createPipelineLayout({ bindGroupLayouts: l1 ? [this.frameLayout, l1] : [this.frameLayout] }), vertex: { module, entryPoint: 'fs_vertex' }, fragment: { module, entryPoint, targets: formats.map(format => ({ format })) }, ...(ds ? { depthStencil: ds } : {}) }, p => { this.pipes[name] = p; });
    full('sky', m, 'sky', [HDR], null, depthState(false, 'greater-equal')); full('fog', m, 'fog', [HDR], this.near.layout); full('mirrorFog', m, 'mirror_fog', [HDR], this.pass1); full('down', m, 'down', [HDR], this.pass1); full('copy', m, 'copy', [HDR], this.pass1); full('shrink', m, 'shrink', [HDR], this.pass1); full('show', m, 'show', [gpu.canvasFormat], this.pass1); full('raw', m, 'raw', [HDR], this.pass1);
    make({ label: 'half', layout: d.createPipelineLayout({ bindGroupLayouts: [this.frameLayout, this.pass1] }), vertex: { module: m, entryPoint: 'fs_vertex' }, fragment: { module: m, entryPoint: 'copy', targets: [{ format: 'rgba8unorm-srgb' }] } }, p => { this.halfPipe = p; });
    make({ label: 'blit', layout: d.createPipelineLayout({ bindGroupLayouts: [this.frameLayout, this.pass1] }), vertex: { module: m, entryPoint: 'fs_vertex' }, fragment: { module: m, entryPoint: 'copy_world', targets: [{ format: HDR }, { format: MOVE, writeMask: 0 }] }, depthStencil: depthState(false, 'always') }, p => { this.blitPipe = p; });
    const fsv = passCode.slice(passCode.indexOf('@vertex'), passCode.indexOf('@fragment')); full('taa', await text(SHARED + taaCode + fsv, 'taa'), 'taa', [HDR, HDR, HDR], this.taaLayout); full('blur', await text(SHARED + motionCode + fsv, 'motion blur'), 'blur', [HDR], this.mbLayout); jobs.push(this.near.build(), this.crowd.build(await text(SHARED + crowdCode, 'maps of the others'), this.frameLayout)); await Promise.all(jobs);
  }

  /** What all stages share: film, plants, car. */
  async load(loader: Loader) { await Promise.all([this.programs, FilmPost.create(this.gpu.device, loader.base, this.gpu.canvasFormat, { quality: this.wanted }).then(f => { this.film = f; this.lens(this.wanted); }, e => console.warn('no film look:', String(e))), this.scatter.load(loader, this.textures).catch(e => console.warn('no plants yet:', String(e))), this.car.load(loader)]); }

  /** Lens and film in full, or the cheap version for weak graphics cards. The other one takes over as soon as its programs are there. */
  lens(q: FilmQuality) {
    this.wanted = q; const f = this.film; if (!f || f.quality === q) return;
    f.other(q).then(g => { if (this.film !== f || this.wanted !== q) { g.destroy(); return; } const [w, h] = this.outSize; if (w) g.resize(w, h); this.film = g; f.destroy(); }, e => console.warn('lens and film stay as they are:', String(e)));
  }
  /** Pixels of the finished picture. */
  get outSize(): [w: number, h: number] { return this.opt.out ?? [this.opt.width, this.opt.height]; }

  /** Brings the data of a stage onto the graphics card. Another stage may be drawn meanwhile; it goes on until show(). A file that does not exist (a stage that is still being made) costs only that part of the picture, anything else is an error. */
  async stage(q: Stage, loader: Loader, track: Track): Promise<StageSet> {
    const none = (p: Piece): StageSet => ({ show: () => p.bare?.(), free() {} }), light = loadAmbient(this.gpu, loader, this.textures, q), all = await Promise.allSettled([light.then((a): StageSet => ({ show: () => { this.ambient = a; }, free: a.free })), ...this.staged.map(p => p.stage!(q, loader, track).catch(e => { if (!/^Error: 404 /.test(String(e))) throw e; console.warn('not there yet:', String(e)); return none(p); }))]);
    const sets = all.flatMap(r => r.status === 'fulfilled' ? [r.value] : []), bad = all.find(r => r.status === 'rejected'), free = () => { for (const s of sets) s.free(); }; if (bad) { free(); throw (bad as PromiseRejectedResult).reason; }
    return { free, show: () => { for (const s of sets) s.show(); this.main.far = q.sight.far; if (this.main.scatter) this.main.scatter.o.maxDist = q.sight.trees; this.bindFrame(); this.reset = true; } };
  }
  /** First or second models of the things beside the road. */
  models(o: Partial<Models>) { const was = this.nearby.key; this.nearby.models = { ...this.nearby.models, ...o }; if (this.nearby.key !== was) this.scatter.choose(); }
  /** Shade inside the grass, and the ground behind it: their numbers stand in free places among those of the light (wgsl/sward.wgsl). */
  private grassy() {
    const m = this.nearby.models, g = this.nearby.grass, there = !!this.scatter.sward, a = this.ambient, now = [[6, there && m.depth ? g.shade : 0, m.meadow ? 1 : 0], [15, there && m.afar ? g.reach : 0], [70, g.afar]] as const;
    for (const [at, ...q] of now) if (q.some((x, k) => a.numbers[at + k] !== Math.fround(x))) { a.numbers.set(q, at); this.gpu.queue.writeBuffer(a.params, at * 4, new Float32Array(q)); }
  }
  bindFrame() { this.group = this.frameGroup('frame', this.frameBuf); this.bare = this.frameGroup('frame without the maps of the others', this.frameBuf, false); for (const o of this.cars) o.frame = this.frameGroup(`frame, car ${o.id + 2}`, o.buffer); }
  private frameGroup(label: string, buffer: GPUBuffer, maps = true): GPUBindGroup {
    const a = this.ambient, v = (t: GPUTexture, dimension?: GPUTextureViewDimension) => t.createView(dimension ? { dimension } : {}); return this.gpu.device.createBindGroup({ layout: this.frameLayout, label, entries: [{ binding: 0, resource: { buffer } }, { binding: 1, resource: { buffer: this.viewBuf, size: VIEW_BYTES } }, { binding: 2, resource: this.samplers[0] }, { binding: 3, resource: this.samplers[1] }, { binding: 4, resource: this.samplers[2] }, { binding: 5, resource: v(this.noise) }, { binding: 6, resource: v(this.sunMap, '2d-array') }, { binding: 7, resource: { buffer: this.sunBuf } }, { binding: 8, resource: v(this.sunBaked.volume, '3d') }, { binding: 9, resource: v(this.sunBaked.ground) }, { binding: 15, resource: v(this.sunBaked.height) }, { binding: 10, resource: { buffer: a.params } }, { binding: 11, resource: v(a.volume) }, { binding: 12, resource: v(a.open) }, { binding: 13, resource: v(this.clouds ?? a.sky) }, { binding: 14, resource: v(a.ground) }, { binding: 16, resource: v(maps ? this.crowd.lamps : this.white) }, { binding: 17, resource: v(maps ? this.crowd.shade : this.white) }, { binding: 18, resource: v(this.gusts.field) }, { binding: 19, resource: v(a.fine ?? this.white) }, { binding: 20, resource: v(this.scatter.sward ?? this.noSward, '2d-array') }] });
  }

  resize(o: RenderOptions) {
    const [w0, h0] = this.outSize, [w1, h1] = o.out ?? [o.width, o.height], less = w1 !== o.width || h1 !== o.height; if (w0 !== w1 || h0 !== h1 || !!this.small !== less) { this.small?.destroy(); this.small = less ? target(this.gpu.device, { w: w1, h: h1, format: HDR, label: 'shrunk' }) : null; this.film?.resize(w1, h1); }
    if (o.width === this.opt.width && o.height === this.opt.height && o.scale === this.opt.scale) { this.opt = o; return; } const same = this.t && o.width === this.opt.width && o.height === this.opt.height; this.opt = o; const d = this.gpu.device, W = o.width, H = o.height, w = this.rw = Math.max(8, Math.round(W * o.scale / 2) * 2), h = this.rh = Math.max(8, Math.round(H * o.scale / 2) * 2); this.groups.clear(); const inner = () => ({ color: target(d, { w, h, format: HDR, label: 'world color' }), depth: target(d, { w, h, format: DEPTH, label: 'world depth' }), fogged: target(d, { w, h, format: HDR, label: 'world fogged' }) });
    if (same) { this.t.color.destroy(); this.t.depth.destroy(); this.t.fogged.destroy(); Object.assign(this.t, inner()); return; }   // only the inner resolution changes: the history stays
    if (this.t) for (const t of Object.values(this.t).flat()) t.destroy();
    this.t = { ...inner(), motion: target(d, { w: W, h: H, format: HDR, label: 'motion' }), blurA: target(d, { w: W, h: H, format: HDR, label: 'blur a' }), world: target(d, { w: W, h: H, format: HDR, mips: 6, label: 'world' }), hist: [target(d, { w: W, h: H, format: HDR, label: 'history 0' }), target(d, { w: W, h: H, format: HDR, label: 'history 1' })], guide: [target(d, { w: W, h: H, format: HDR, label: 'thin things 0' }), target(d, { w: W, h: H, format: HDR, label: 'thin things 1' })] }; this.reset = true;
  }

  /** Uniforms of the frame and of the main view. */
  prepare(i: FrameInput) {
    this.input = i; if (i.models && i.models !== this.chosen) { this.chosen = i.models; this.models(i.models); } if (i.grass && i.grass !== this.nearby.grass) { const was = this.nearby.key; this.nearby.grass = i.grass; if (this.nearby.key !== was) this.scatter.choose(); } if (this.ambient) this.grassy(); if (i.cut) this.reset = true; this.heaven(i); this.meet(i);
    const f = this.frameData, q = this.gpu.queue, n = this.frame++, j = n % this.smoothing[this.smooth][0] + 1, jx = halton(j, 2) - .5, jy = halton(j, 3) - .5, c = i.car;
    f.set([...i.sunDir, i.sun, ...i.sunColor, i.sky, c[12], c[13], c[14], i.time, c[0], c[1], c[2], i.rain, c[4], c[5], c[6], 1, c[8], c[9], c[10], i.fog, ...i.road, ...i.wind, 0, i.sd[0], i.sd[1], i.speed, i.dt, i.lamps?.head ?? 0, i.lamps?.aux ?? 0, (i.state?.brake ?? 0) > .04 ? 1 : 0, i.lamps?.tail ?? 0]); this.frameU32[31] = n; this.list(i, f, this.frameU32);
    const v = this.main.data; for (const p of this.parts) p.prepare?.(i); v.set(i.camera, { tanX: i.tanX, tanY: i.tanY, near: i.near ?? .08 }, this.rw, this.rh, jx, jy, 0, i.lodScale); if (v.jumped) this.reset = true; this.writeView(this.main.slot);
    if (this.ambient.haze !== (i.haze ?? .8)) { this.ambient.haze = i.haze ?? .8; q.writeBuffer(this.ambient.params, 7 * 16 + 12, new Float32Array([this.ambient.haze])); }
  }
  /** The clouds of a storm come and go. Until they are ready for the first time the sky stays as it is. */
  private heaven(i: FrameInput) { const s = i.storm, S = this.storm, map = s && S.on(s) ? S.map : null; if (s && map) S.step(s); if (map === this.clouds) return; this.clouds = map; this.bindFrame(); this.reset = true; }
  /** Which other cars are in this picture, and which of them have a sharp shadow. */
  private meet(i: FrameInput) {
    const C = this.cars, N = this.nearest; for (const o of C) { o.was = o.seen; o.seen = false; }
    for (const r of i.rivals ?? []) if (r.show > .01) { while (C.length <= r.id) { const o = new OtherCar(C.length, this.gpu.device); if (this.ambient) o.frame = this.frameGroup(`frame, car ${o.id + 2}`, o.buffer); C.push(o); } C[r.id].meet(i, r); }
    const L = this.others = C.filter(o => o.seen).sort((a, b) => a.away - b.away); N.share(L, this.car.options.sharp, i.dt, !!i.cut); for (const o of L) { o.slot = N.at(o); o.sharp = o.slot < 0 ? 0 : N.much[o.slot]; }
  }
  /** The own car and the list of the others for the shaders of the world, then for each of the others the whole once more in which that one is "the car". */
  private list(i: FrameInput, f: Float32Array, u: Uint32Array) {
    const F = this.flames, L = this.others; F.step(i); f.fill(0, 40); u[41] = L.reduce((n, o) => Math.max(n, o.id + 1), 0); u[43] = burning(i.damage); f[44] = F.light; f[45] = F.place; f[46] = 1; f[47] = i.air && i.pour ? i.air.water : 0; this.crowd.place(i, f, L.length > 0); if (i.air) f.set(i.air.frame, AIR); if (i.pour) { f.set(i.pour.frame, POUR); f.set(i.pour.soak, SOAK); } if (i.storm && this.clouds) f.set(i.storm.frame, STORM); for (const o of L) o.list(f, u); this.gpu.queue.writeBuffer(this.frameBuf, 0, f); for (const o of L) o.write(f, u);
  }
  /** Finished picture as background of a pass that has a depth buffer; alpha 0 = world. */
  blitInto(p: GPURenderPassEncoder, src: GPUTextureView, offsets: number[]) { p.setPipeline(this.blitPipe); p.setBindGroup(0, this.group, offsets); p.setBindGroup(1, this.pictureGroup(src)); p.draw(3); }
  /** Group 1 of the full-screen passes that read one picture. */
  pictureGroup(src: GPUTextureView) { return this.gpu.device.createBindGroup({ layout: this.pass1, entries: [{ binding: 0, resource: src }, { binding: 1, resource: this.t.depth.createView() }, { binding: 2, resource: this.noise.createView() }] }); }
  /** Level m of a picture from the level before. */
  down(enc: GPUCommandEncoder, t: GPUTexture, m: number) { const v = (k: number) => t.createView({ baseMipLevel: k, mipLevelCount: 1 }); this.fullscreen(enc, 'down', [v(m)], this.pictureGroup(v(m - 1))); }
  writeView(slot: number) { this.gpu.queue.writeBuffer(this.viewBuf, slot * VIEW_BYTES, this.views[slot].f); }
  cone(v: ViewData) { const f = v.forward, l = Math.hypot(f[0], f[1]); const h = Math.atan(Math.hypot(v.lens.tanX, v.lens.tanY)) + Math.abs(Math.asin(Math.min(1, Math.abs(f[2])))) * .5; if (l < .3 || h > 1.5) return null; return { x: f[0] / l, y: f[1] / l, cos: Math.cos(h), sin: Math.sin(h) }; }

  private bind(key: string, layout: GPUBindGroupLayout, res: (GPUTextureView | GPUBuffer)[]): GPUBindGroup { let g = this.groups.get(key); if (!g) { g = this.gpu.device.createBindGroup({ layout, label: key, entries: res.map((r, binding) => ({ binding, resource: 'mapState' in r ? { buffer: r } : r })) }); this.groups.set(key, g); } return g; }
  fullscreen(enc: GPUCommandEncoder, name: string, out: GPUTextureView[], group: GPUBindGroup | null, slot = this.main.slot, load: GPULoadOp = 'clear', label = name) {
    const p = enc.beginRenderPass({ label, colorAttachments: out.map(view => ({ view, loadOp: load, storeOp: 'store', clearValue: [0, 0, 0, 0] })), timestampWrites: this.timer.pass(label) }); p.setPipeline(this.pipes[name]); p.setBindGroup(0, this.group, [slot * VIEW_BYTES]); if (group) p.setBindGroup(1, group); p.draw(3); p.end();
  }

  /** What the wet ground reflects: mirrored picture and cube. */
  aroundGroup(mirror: GPUTexture, cube: GPUTexture): GPUBindGroup { return this.gpu.device.createBindGroup({ layout: this.aroundLayout, label: 'around', entries: [{ binding: 0, resource: mirror.createView() }, { binding: 1, resource: cube.createView({ dimension: 'cube' }) }] }); }
  /** Light of the sun: depth map of the car (2d-array), uniform, baked visibility (volume over the stage, fine map of the ground, height of the ground). Bindings 6 - 9 and 15 of group 0. */
  setSun(map: GPUTexture | null, uniform: GPUBuffer) { if (map) this.sunMap = map; this.sunBuf = uniform; if (this.ambient) this.bindFrame(); }

  /** A new camera for the world. Set `view.data` every frame, then writeView(view.slot), then encodeView(). */
  addView(o: ViewSpec): WorldView {
    const slot = this.slots++, format = o.format === undefined ? HDR : o.format, frontFace: GPUFrontFace = o.mirrored ? 'cw' : 'ccw'; if (slot >= SLOTS) throw new Error('too many views');
    const w: WorldView = { name: o.name, target: o.target, slot, data: this.views[slot], format, frontFace, around: this.aroundNone, far: o.far ?? 900, scatter: o.scatter === null ? null : this.scatter.addView({ name: o.name, lodMin: 2, lodMax: 3, maxDist: 160, minSize: .01, formats: format ? [format] : [], depthOnly: !format, frontFace, ...o.scatter }) }; this.worlds.push(w); return w;
  }
  /** Draw the world into a picture: choose what is visible, all parts, sky. The matrices of the view must have been written before. */
  encodeView(enc: GPUCommandEncoder, w: WorldView, color: GPUTextureView | null, depth: GPUTextureView, sky = true) {
    const off = [w.slot * VIEW_BYTES]; for (const q of this.parts) q.cull?.(enc, w);
    const begin = (loadOp: GPULoadOp, ways?: GPUTexture) => enc.beginRenderPass({ label: w.name, colorAttachments: color ? [{ view: color, loadOp, storeOp: 'store', clearValue: [0, 0, 0, 0] }, ...(ways ? [{ view: ways.createView(), loadOp: 'clear' as const, storeOp: 'store' as const, clearValue: [0, 0, 0, 0] }] : [])] : [], depthStencilAttachment: { view: depth, depthLoadOp: loadOp, depthClearValue: 0, depthStoreOp: 'store' }, timestampWrites: this.timer.pass(w.name) }); let p = begin('clear');
    // in the main view the ground comes after the plants that hide much of it: 2 to 4 ms less. Not in the mirror and the cube: there the ground is cheap and hides plants. From the seat it is not painted behind the cabin either, so a few drops at the edge of the windscreen, which show what lies behind the pillars, are a little darker
    const wait = w === this.main, draw = (q: WorldPart) => { const two = wait && this.ways && q === this.plant; if (two) { p.end(); p = begin('load', this.ways!); } p.setBindGroup(0, this.group, off); q.draw(p, w); if (two) { p.end(); p = begin('load'); } }; for (const q of this.parts) if (!(wait && q.atEnd)) draw(q); if (wait) for (const q of this.parts) if (q.atEnd) draw(q);
    if (color && sky) { p.setPipeline(this.pipes.sky); p.setBindGroup(0, this.group, off); p.draw(3); } for (const q of this.parts) if (q.late) { p.setBindGroup(0, this.group, off); q.late(p, w); } p.end();
  }
  private plants(): WorldPart {
    const S = this.scatter, made = new Map<WorldView, GPUBindGroup>(); return { name: 'plants',
      cull: (enc, w) => { const v = w.scatter; if (!v || !S.instances) return; S.reset(enc, v); const c = enc.beginComputePass({ label: 'cull', timestampWrites: this.timer.pass('cull') }); S.cull(c, v, this.group, [w.slot * VIEW_BYTES], w.data.pos, w.target === 'shadow' ? null : this.cone(w.data), w.target === 'main' && v.maskTexture !== null); c.end(); },
      draw: (pass, w) => { const v = w.scatter; if (!v || !S.instances) return; if (w === this.main && this.ways) { if (!v.moved || this.movedFor !== this.group) { v.moved = S.bundle(v, this.group, [w.slot * VIEW_BYTES], true); this.movedFor = this.group; } pass.executeBundles([v.moved]); return; } if (!v.bundle || made.get(w) !== this.group) { v.bundle = S.bundle(v, this.group, [w.slot * VIEW_BYTES]); made.set(w, this.group); } pass.executeBundles([v.bundle]); } };
  }

  /** A picture for the ways of the plants, as large as that of the world, for as long as they are needed. */
  private follow(on: boolean) { const o = this.ways; if (on ? o && o.width === this.rw && o.height === this.rh : !o) return; o?.destroy(); this.ways = on ? target(this.gpu.device, { w: this.rw, h: this.rh, format: HDR, label: 'ways of the plants' }) : null; this.groups.delete('taa0'); this.groups.delete('taa1'); }
  /** The world layer up to the finished, blurred picture in t.world. */
  world(enc: GPUCommandEncoder, i: FrameInput) {
    if (i.storm && this.clouds) this.storm.encode(enc, i.storm, this.timer); if (i.air) this.gusts.encode(enc, i.air, this.timer); this.follow(!!i.air && this.scatter.instances > 0 && this.scatter.movers);
    const t = this.t, view = this.main.data, v = (x: GPUTexture, m = 0) => x.createView({ baseMipLevel: m, mipLevelCount: 1 }); this.crowd.encode(enc, this.bare, this.frameU32[41], l => this.timer.pass(l)); this.car.encodeShadow(enc, i); for (const f of this.before) f(enc, i); this.car.encodeMask(enc, i);
    this.encodeView(enc, this.main, v(t.color), v(t.depth));
    const N = this.near; N.encode(enc, i); for (const f of this.air) f(enc, i); const more = [this.shaft ?? this.white, N.darkness, N.openness]; if (more.some((x, k) => x !== this.fogBound[k])) { this.groups.delete('fog'); this.fogBound = more; }
    this.fullscreen(enc, 'fog', [v(t.fogged)], this.bind('fog', N.layout, [v(t.color), v(t.depth), ...more.map(x => v(x)), N.uniform]));
    // resolve over time, blur along the motion
    const a = this.frame & 1, step = mat4.create(), inv = mat4.create(), g = i.ghost;
    // relative to the cameras: prev = step * (rel + cam) - camPrev
    const cam = view.pos, f = new Float32Array(TAA_BYTES / 4), put = (at: number, now: Mat4, was: Mat4) => { mat4.mul(step, was, mat4.invert(inv, now)); f.set(step, at); for (let k = 0; k < 3; k++) f[at + 12 + k] = step[k] * cam[0] + step[4 + k] * cam[1] + step[8 + k] * cam[2] + step[12 + k] - (cam[k] - view.f[68 + k]); mat4.copy(was, now); }; f[0] = this.reset ? 1 : 0; f[1] = this.opt.scale < .95 ? 1.6 : 2.4; f[2] = this.opt.width; f[3] = this.opt.height; f.set(this.smoothing[this.smooth].slice(1), 4); f[10] = this.ways ? 1 : 0; put(12, i.car, this.carPrev); for (const o of this.others) { const c = o.input.car; if (!o.was || o.input.jumped) mat4.copy(o.before, c); put(28 + o.id * 16, c, o.before); } if (g) { if (!this.ghostSeen) mat4.copy(this.ghostPrev, g.car); put(28 + 7 * 16, g.car, this.ghostPrev); } this.ghostSeen = !!g; this.gpu.queue.writeBuffer(this.taaBuf, 0, f); this.reset = false;
    this.fullscreen(enc, 'taa', [v(t.hist[a]), v(t.motion), v(t.guide[a])], this.bind('taa' + a, this.taaLayout, [v(t.fogged), v(t.depth), v(t.hist[1 - a]), this.taaBuf, v(t.guide[1 - a]), v(this.ways ?? this.white)]));
    const sh = i.dt > 0 ? i.shutter / Math.max(i.dt, 1 / 240) : 0; this.gpu.queue.writeBuffer(this.mbBuf[0], 0, new Float32Array([sh, 9, 0, .12])); this.gpu.queue.writeBuffer(this.mbBuf[1], 0, new Float32Array([sh, 5, 1, .12]));
    this.fullscreen(enc, 'blur', [v(t.blurA)], this.bind('mb' + a, this.mbLayout, [v(t.hist[a]), v(t.motion), this.mbBuf[0]]), this.main.slot, 'clear', 'blur wide'); this.fullscreen(enc, 'blur', [v(t.world)], this.bind('mb2', this.mbLayout, [v(t.blurA), v(t.motion), this.mbBuf[1]]), this.main.slot, 'clear', 'blur fine'); for (const f of this.behind) f(enc, i, t.world);
    if (!i.cockpit || !this.car.car.sets.size) for (const f of this.over) f(enc, i, t.world, null);
    for (let m = 1; m < 6; m++) this.fullscreen(enc, 'down', [v(t.world, m)], this.bind('down' + m, this.pass1, [v(t.world, m - 1), v(t.depth), v(this.noise)]), this.main.slot, 'clear', 'down');
  }
  /** The whole frame, to the canvas. */
  render(i: FrameInput, out: GPUTextureView) { const enc = this.gpu.device.createCommandEncoder(); this.timer.begin(); this.prepare(i); this.car.prepare(i); this.world(enc, i); let hdr = this.car.encode(enc, i, this.t.world); if (this.small) { this.fullscreen(enc, 'shrink', [this.small.createView()], this.pictureGroup(hdr.createView({ baseMipLevel: 0, mipLevelCount: 1 }))); hdr = this.small; } hdr = this.soft(enc, i, hdr); this.hdr = hdr; if (this.film && this.useFilm) { const look = i.look ?? (i.cockpit ? HERO : OUTSIDE); if (i.cut) this.film.cut(); this.film.render(enc, hdr.createView({ baseMipLevel: 0, mipLevelCount: 1 }), out, { ...look, ...i.without, grade: i.grade, grain: look.grain * (i.grain ?? 1), autoExposure: i.autoExposure ?? 1, time: i.time, frame: this.frame, dt: i.eye ?? i.dt }); } else this.show(enc, hdr, out); const done = this.timer.end(enc); this.gpu.queue.submit([enc.finish()]); done(); }
  useFilm = true;
  /** Depth of field over the finished picture. */
  private soft(enc: GPUCommandEncoder, i: FrameInput, color: GPUTexture): GPUTexture {
    if (!i.focus) { this.focus.rest(); return color; } const C = this.car, v = C.view.data, m = i.camera, c = i.car, far = -(m[8] * (c[12] - m[12]) + m[9] * (c[13] - m[13]) + m[10] * (c[14] - m[14])); return this.focus.encode(enc, { color, motion: this.t.motion, cabin: i.cockpit && C.car.sets.size ? { depth: C.depth, near: v.f[67], shift: v.f.subarray(88, 90) } : null, car: i.cockpit ? null : far, tanX: i.tanX, tanY: i.tanY, dt: i.eye ?? i.dt, jump: !!i.cut, now: i.focus }, this.timer.pass('focus'));
  }
  /** Copy a rgba16float picture to the CPU (tests). */
  async read(t: GPUTexture): Promise<{ w: number; h: number; data: Uint16Array }> {
    const d = this.gpu.device, row = Math.ceil(t.width * 8 / 256) * 256, tmp = target(d, { w: t.width, h: t.height, format: HDR, usage: 1 | 16 }), b = d.createBuffer({ size: row * t.height, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ }), enc = d.createCommandEncoder();
    this.fullscreen(enc, 'raw', [tmp.createView()], this.pictureGroup(t.createView({ baseMipLevel: 0, mipLevelCount: 1 }))); enc.copyTextureToBuffer({ texture: tmp }, { buffer: b, bytesPerRow: row }, [t.width, t.height]); d.queue.submit([enc.finish()]);
    await b.mapAsync(GPUMapMode.READ); const src = new Uint8Array(b.getMappedRange()), out = new Uint8Array(t.width * t.height * 8); for (let y = 0; y < t.height; y++) out.set(src.subarray(y * row, y * row + t.width * 8), y * t.width * 8); b.unmap(); b.destroy(); tmp.destroy(); return { w: t.width, h: t.height, data: new Uint16Array(out.buffer) };
  }
  /** Test output without the film look. */
  show(enc: GPUCommandEncoder, src: GPUTexture, out: GPUTextureView) { this.fullscreen(enc, 'show', [out], this.pictureGroup(src.createView({ baseMipLevel: 0, mipLevelCount: 1 }))); }
}

/** 128 x 128 noise whose neighbours differ as much as possible, made once at start, in small steps (void and cluster in a cheap form: filtered white noise, ranks restored). */
const NOISE = 128;
async function blueNoise(gpu: Gpu, texture: GPUTexture) {
  const n = NOISE, N = n * n, out = new Uint8Array(N * 4), bell = Array.from({ length: 25 }, (_, k) => { const i = k % 5 - 2, j = Math.floor(k / 5) - 2; return Math.exp(-(i * i + j * j) / 2.2); }); let seed = 7; const rnd = () => { seed = Math.imul(seed ^ (seed >>> 15), 2246822519) + 3266489917 | 0; return ((seed ^ (seed >>> 13)) >>> 0) / 4294967296; };
  for (let c = 0; c < 4; c++) {
    let a = new Float32Array(N).map(rnd); for (let it = 0; it < 7; it++) {
      await breathe();
      const b = new Float32Array(N); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let s = 0, w = 0; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const g = bell[(j + 2) * 5 + i + 2]; s += a[((y + j) & 127) * n + ((x + i) & 127)] * g; w += g; } b[y * n + x] = a[y * n + x] - s / w; }
      const o = Array.from(b.keys()).sort((p, q) => b[p] - b[q]); o.forEach((k, r) => a[k] = (r + .5) / N);
    }
    for (let k = 0; k < N; k++) out[k * 4 + c] = Math.floor(a[k] * 256);
  }
  gpu.queue.writeTexture({ texture }, out, { bytesPerRow: n * 4 }, [n, n]);
}
