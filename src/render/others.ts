/** The other cars of a race, as the picture needs them.
 *
 *  Each of them has a number (RivalInput.id) that it keeps as long as it drives. With this number it stands in the list of the frame uniforms (F.others in frame.wgsl), and everything that belongs to it, its poses, dents, bits, wheel tracks, is found under it.
 *  To draw such a car there is a second kind of frame uniforms, one for every car: in them it is "the car", and the own one stands in its place in the list. So all shaders of the own car serve the others too.
 *
 *  A few things are too dear to have seven times: a sharp shadow, the water that the wheels throw up. There are only a few of each, for the nearest cars (Nearest). */
import { mat4 } from '../core/math';
import { burning } from '../damage/parts';
import { Flames } from './flames';
import { FRAME_BYTES } from './layouts';
import type { FrameInput, RivalInput } from './parts';

/** Most other cars in one picture (F.others); numbers per car there, and where they begin. */
export const OTHERS = 7; const CAR = 20, FIRST = 48;
/** Metres from the camera: up to here the lamps of every car light up the road, from there on only those of the nearest ones; the fade between the two. */
const LAMPS = 55, LAMPS_END = 65;
/** Seconds in which one of the dear things comes and goes. */
const FADE = .5;

export class OtherCar {
  /** the picture as if this car were the own one */ his!: FrameInput; input!: RivalInput; /** it is in this picture; it was in the last one */ seen = false; was = false; /** metres from the camera */ away = 1e9;
  /** what burns at its exhaust */ readonly flames = new Flames(); /** where it stood one picture ago, for the anti-aliasing */ readonly before = mat4.create();
  /** which of the two sharp shadows it has, −1 = none, and how much of that is to be seen, 0 … 1 */ slot = -1; sharp = 0;
  /** frame uniforms in which it is "the car" */ readonly buffer: GPUBuffer; frame!: GPUBindGroup; private f = new Float32Array(FRAME_BYTES / 4); private u = new Uint32Array(this.f.buffer);
  constructor(readonly id: number, private d: GPUDevice) { this.buffer = d.createBuffer({ size: FRAME_BYTES, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST, label: `frame, car ${id + 2}` }); }

  /** A new picture. */
  meet(i: FrameInput, r: RivalInput) {
    const m = i.camera, c = r.car; this.input = r; this.seen = true; this.away = Math.hypot(c[12] - m[12], c[13] - m[13], c[14] - m[14]);
    this.his = { ...i, lamps: i.theirs ?? i.lamps, car: c, state: r.state, events: r.events, damage: r.damage, speed: r.state.speed, sd: r.sd, cockpit: false, ghost: null, rivals: null, past: r.past, others: null, cut: !!i.cut || r.jumped }; this.flames.step(this.his);
  }
  /** How much of its lamps reaches the world. */
  private get shines() { return this.input.show * Math.max(this.sharp, Math.min(1, Math.max(0, (LAMPS_END - this.away) / (LAMPS_END - LAMPS)))); }
  /** Into the list of the frame of the own car: f = its numbers, u = the same as whole numbers. */
  list(f: Float32Array, u: Uint32Array) {
    const r = this.input, c = r.car, L = this.his.lamps, o = FIRST + this.id * CAR, k = this.shines;
    f.set([c[12], c[13], c[14], r.show, c[0], c[1], c[2], 0, c[4], c[5], c[6], this.flames.light * r.show, c[8], c[9], c[10], this.flames.place, (L?.head ?? 0) * k, (L?.aux ?? 0) * k, r.state.brake > .04 ? k : 0, (L?.tail ?? 0) * k], o); u[o + 7] = burning(r.damage);
  }
  /** The whole frame once more with this car as "the car": f, u = finished numbers of the own one. */
  write(f: Float32Array, u: Uint32Array) {
    const h = this.f, r = this.input, c = r.car, L = this.his.lamps, o = FIRST + this.id * CAR; h.set(f); for (let k = 0; k < 3; k++) { h[8 + k] = c[12 + k]; h[12 + k] = c[k]; h[16 + k] = c[4 + k]; h[20 + k] = c[8 + k]; } h[32] = r.sd[0]; h[33] = r.sd[1]; h[34] = r.state.speed;
    h[36] = L?.head ?? 0; h[37] = L?.aux ?? 0; h[38] = r.state.brake > .04 ? 1 : 0; h[39] = L?.tail ?? 0; h[40] = this.id + 1; this.u[42] = this.slot < 0 ? 9 : this.slot + 1; this.u[43] = burning(r.damage); h[44] = this.flames.light * r.show; h[45] = this.flames.place; h[46] = this.sharp;
    for (let k = 0; k < 3; k++) { h[o + k] = f[8 + k]; h[o + 4 + k] = f[12 + k]; h[o + 8 + k] = f[16 + k]; h[o + 12 + k] = f[20 + k]; } h[o + 3] = 1; this.u[o + 7] = u[43]; h[o + 11] = f[44]; h[o + 15] = f[45]; h.set(f.subarray(36, 40), o + 16); this.d.queue.writeBuffer(this.buffer, 0, h);
  }
}

/** Who has the things of which there are only a few. A change is soft: whoever is no longer among the nearest gives his up in half a second, then the next one gets it. */
export class Nearest {
  /** who has the first, the second … */ readonly who: (OtherCar | null)[]; /** how much of it is to be seen, 0 … 1 */ readonly much: number[];
  constructor(n: number) { this.who = Array.from({ length: n }, () => null); this.much = this.who.map(() => 0); }
  /** L = the cars of this picture; most = how many may have one (fewer on weak graphics cards); atOnce: the camera has jumped. */
  share(L: readonly OtherCar[], most: number, dt: number, atOnce: boolean) {
    const W = this.who, M = this.much, step = dt / FADE; W.forEach((o, k) => { if (o && (atOnce || !o.seen)) W[k] = null; });
    // whoever has one keeps it until somebody else is clearly nearer
    const near = (o: OtherCar) => o.away * (W.includes(o) ? .85 : 1), wanted = new Set([...L].sort((a, b) => near(a) - near(b)).slice(0, most));
    W.forEach((o, k) => { if (!o) return; if (wanted.has(o)) M[k] = Math.min(1, M[k] + step); else if ((M[k] -= step) <= 0) W[k] = null; });
    for (const o of wanted) if (!W.includes(o)) { const k = W.indexOf(null); if (k < 0) break; W[k] = o; M[k] = atOnce || !o.was ? 1 : 0; }
  }
  /** Which one this car has, −1 = none. */
  at(o: OtherCar) { return this.who.indexOf(o); }
}
