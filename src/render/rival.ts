/** The other cars of a race: as solid as the own one, each with a driver, colours, dents, lamps and a shadow of its own.
 *
 *  Meshes, materials and shaders are those of the own car (car.ts), only the numbers differ: they stand in frame uniforms (others.ts) in which this car is "the car" and the own one "another". It is always drawn from outside, also while the
 *  own camera sits in the cabin, and into the mirror of the wet road and the cube around the own car, so that it can be seen in the wing mirrors. While nobody can touch it, or a line is lost, it fades: see tag() in wgsl/car.wgsl.
 *
 *  What a car costs falls with its distance: fine sheet metal only from near, a shadow of its own on itself only for the two nearest (Nearest), glass and underside not from far away. In the wet road one looks through the windows of the nearest one only. */
import { target } from '../core/gpu';
import { BELLY, Car, type CarView, type DrawKind } from './car';
import { DEPTH, HDR, VIEW_BYTES } from './layouts';
import type { FrameInput, WorldView } from './parts';
import { CarPose } from './pose';
import type { OtherCar } from './others';
import type { Renderer } from './renderer';
import { SHARED } from './shared';
import type { Broken, Windscreen } from './windscreen';

/** Texels of a shadow map at the beginning (CarLayer.mapSize changes them). */
export const SHADOW = 2048;
/** Ball around the car, m; place of the planes around the view in ViewData.f. */
const RADIUS = 2.6, PLANES = 92;
/** Metres from the camera from which on the coarse car is enough: for the two nearest, for all others; from which on nobody sees the driver, the wet windscreen and what is below the car. */
const NEAR = 14, SOON = 9, FAR = 70;
/** Metres up to which the cube around the own car shows another one, and the wet road. */
const REFLECTED = 45, MIRRORED = 90;
const SOLID: DrawKind[] = ['opaque', 'mirror', 'lamp', 'emissive', 'led', 'screen', 'cutout', 'visor'], INNER: CarView['sets'] = ['cabin', 'driver', 'wheel'];

/** What the light around the cars is made of, and where the share of one of them stands. */
interface Around { cube: GPUTextureView; pano: GPUTexture; lobes: (o: OtherCar) => GPUBuffer }

export class RivalCar {
  readonly car: Car; private pose: CarPose; /** its windscreen */ glass: Broken | null = null;
  /** bindings without a shadow of its own, with the first and with the second */ private groups: (GPUBindGroup | null)[] = [null, null, null]; private bare: GPUBindGroup | null = null;

  constructor(private R: Renderer, own: Car, private o: OtherCar, private all: Rivals) { this.car = new Car(R.gpu, R.frameLayout, SHARED, own); this.pose = new CarPose(R.gpu, this.car, `car ${o.id + 2}`); this.pose.load(); if (own.hurt) this.car.hurt = own.hurt.twin(this.car); void this.car.wear(o.id + 1); this.glass = all.glass?.() ?? null; }
  /** Another light, another shadow map. */
  unbind() { this.groups.fill(null); this.bare = null; }
  private get group(): GPUBindGroup { const k = this.o.slot + 1; return this.groups[k] ??= this.bind(k ? this.all.shadows[k - 1] : this.all.none); }
  private bind(shadow: GPUTexture) {
    const A = this.all, { cube, lobes, pano } = A.light!, blank = A.blank.createView();
    return this.R.gpu.device.createBindGroup({ label: `car ${this.o.id + 2}`, layout: this.car.layout, entries: [{ buffer: this.car.nodeBuf }, { buffer: lobes(this.o) }, cube, pano.createView(), shadow.createView(), { buffer: this.pose.uniform }, blank, blank, blank].map((resource, binding) => ({ binding, resource })) });
  }
  private get fades() { return this.pose.data[59] < .995; }

  prepare() { const o = this.o; if (this.car.worn !== o.input.livery) void this.car.wear(o.input.livery); this.pose.prepare(o.his, 1, 0, Math.min(1, Math.max(.001, o.input.show))); this.pose.send(); }
  /** Its shadow on itself; sun.ts makes the one on the world of it. */
  encodeShadow(enc: GPUCommandEncoder, offsets: number[], lod: number) {
    const R = this.R, g = this.o.frame, b = this.bare ??= this.bind(this.all.none), p = enc.beginRenderPass({ label: 'shadow of another car', colorAttachments: [], depthStencilAttachment: { view: this.all.shadows[this.o.slot].createView(), depthLoadOp: 'clear', depthClearValue: 0, depthStoreOp: 'store' }, timestampWrites: R.timer.pass('shadow of the others') });
    this.car.draw(p, g, offsets, b, { sets: ['cabin', 'driver', 'wheel', 'exterior'], lod, hero: false, kinds: ['opaque', 'lamp', 'mirror'], without: this.pose.rim }, [], { depthOnly: true }); if (this.car.belly) this.car.draw(p, g, offsets, b, BELLY, [], { depthOnly: true }); this.car.hurt?.world(p, g, offsets, b, 1, [], { depthOnly: true }); p.end();
  }

  /** Is a part of it in this view? */
  private within(v: WorldView, i: FrameInput) { const f = v.data.f, c = v.data.pos, x = i.car[12] - c[0], y = i.car[13] - c[1], z = i.car[14] + .7 - c[2]; if (Math.hypot(x, y, z) > Math.min(v.far, v.target === 'cube' ? REFLECTED : v.target === 'mirror' ? MIRRORED : 1e9)) return false; for (let o = PLANES; o < PLANES + 20; o += 4) if (f[o] * x + f[o + 1] * y + f[o + 2] * z + f[o + 3] < -RADIUS) return false; return true; }
  private get near() { return this.o.away < (this.o.slot < 0 ? SOON : NEAR) ? 0 : 1; }
  draw(pass: GPURenderPassEncoder, v: WorldView) {
    const o = this.o, i = o.his, g = o.frame, main = v.target === 'main', off = [v.slot * VIEW_BYTES], q = { frontFace: v.frontFace, fades: this.fades }, near = main ? this.near : 1, look = (sets: CarView['sets'], lod: number, kinds = SOLID) => this.car.draw(pass, g, off, this.group, { sets, lod, outside: near, low: v.target !== 'cube' && this.pose.low(v.target === 'mirror'), hero: false, kinds, without: this.pose.rim }, [HDR], q);
    if (v.target !== 'cube') this.car.hurt?.world(pass, g, off, this.group, main ? 0 : 1, [HDR], q); if (!this.within(v, i)) return; look(['exterior'], near); if (v.target !== 'mirror' || o === this.R.others[0]) look(o.away < FAR ? INNER : ['cabin', 'wheel'], 1);
    const low = this.car.belly && v.target !== 'cube' && o.away < FAR ? this.pose.belly(this.R.rh / (2 * this.R.input!.tanY * Math.max(o.away, 1)), main && o.slot >= 0 && !this.R.car.options.shadowLod) : null; if (low !== null) look(['floor'], low, ['floor']);
  }
  /** What one can look through, over everything that is solid. */
  late(pass: GPURenderPassEncoder, v: WorldView, wet: Windscreen | null, behind: GPUTextureView, cube: GPUTextureView) {
    const o = this.o, i = o.his, g = o.frame; if (!this.within(v, i)) return; const off = [v.slot * VIEW_BYTES], q = { frontFace: v.frontFace, fades: this.fades }, look = (sets: CarView['sets'], kinds: DrawKind[], lod: number) => this.car.draw(pass, g, off, this.group, { sets, lod, hero: false, kinds, without: this.pose.rim }, [HDR], q);
    const shell = () => { if (this.glass) wet?.shell(pass, off, this.group, behind, cube, g, this.glass, this.fades); }, last = !!this.car.hurt?.on && !!wet?.inFront(this.pose.eye); if (!last) shell(); if (o.away < FAR) look(INNER, ['glass'], 1); look(['exterior'], ['glass', 'print'], this.near); if (last) shell();
  }
}

/** All of them. A car is made when it comes into the picture for the first time. */
export class Rivals {
  /** by their numbers */ readonly cars: RivalCar[] = []; light: Around | null = null; /** makes a windscreen for one more car */ glass: (() => Broken) | null = null;
  /** the two shadow maps for the nearest ones; no shadow; nothing to be seen */ shadows: [GPUTexture, GPUTexture]; readonly none: GPUTexture; readonly blank: GPUTexture;
  constructor(private R: Renderer, private own: Car) { const d = R.gpu.device; this.shadows = this.maps(SHADOW); this.none = target(d, { w: 4, h: 4, format: DEPTH, label: 'no shadow' }); this.blank = target(d, { w: 1, h: 1, format: HDR }); }
  private maps(n: number): [GPUTexture, GPUTexture] { const map = (k: number) => target(this.R.gpu.device, { w: n, h: n, format: DEPTH, label: `shadow of another car on itself, ${k}` }); return [map(1), map(2)]; }
  mapSize(n: number) { for (const t of this.shadows) t.destroy(); this.shadows = this.maps(n); for (const c of this.cars) c.unbind(); }
  /** After the meshes of the own car. */
  async load() { await Promise.all((['ccw', 'cw'] as const).map(frontFace => this.own.ahead([...SOLID, ...(frontFace === 'ccw' ? ['glass', 'print'] as const : [])], [HDR], { frontFace, fades: true }))); }
  /** The damaged car has arrived. */
  hurt() { for (const c of this.cars) if (this.own.hurt) c.car.hurt = this.own.hurt.twin(c.car); }
  /** The world around the cars, the share of each of them, the cabin for what its panes mirror. */
  setLight(cube: GPUTextureView, pano: GPUTexture, lobes: Around['lobes']) { this.light = { cube, pano, lobes }; for (const c of this.cars) c.unbind(); }

  /** Those of this picture, the nearest first. */
  get now(): readonly OtherCar[] { return this.light && this.own.sets.size ? this.R.others : NOBODY; }
  of(o: OtherCar): RivalCar { const C = this.cars; for (const q of this.R.cars) if (q.id >= C.length && q.id <= o.id) C.push(new RivalCar(this.R, this.own, q, this)); return C[o.id]; }
  prepare() { for (const o of this.now) this.of(o).prepare(); }
  encodeShadow(enc: GPUCommandEncoder, offsets: number[], lod: number) { if (this.R.input!.sun > 0) for (const o of this.now) if (o.slot >= 0) this.of(o).encodeShadow(enc, offsets, lod); }
  draw(pass: GPURenderPassEncoder, v: WorldView) { if (v.target !== 'shadow') for (const o of this.now) this.of(o).draw(pass, v); }
}
const NOBODY: readonly OtherCar[] = [];
