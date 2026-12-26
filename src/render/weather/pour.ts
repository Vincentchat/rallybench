/** The new rain (docs/weather.md, step 7), the part of the processor: from millimetres in an hour to everything that the shaders need for one picture.
 *
 *  Nobody can draw every drop of pouring rain, so it is made of layers: single drops near the camera, layers of streaks behind them, and what is farther only as a veil that takes the light and hangs in curtains. Where drops hit, water splashes; on the road it stands, runs and boils.
 *  How many drops of which size there are: Marshall and Palmer; how fast they fall: Atlas, Srivastava and Sekhon. Both as in DreamP (packages/rendering/vfx/precipitation.ts). How strongly each layer is seen was chosen beside the pictures in docs/pictures/rain.
 *  Everything that moves is added up from picture to picture: speed times time would jump whenever the speed changes. Plain TypeScript, no DOM. */
import { share } from './runoff.ts';
import type { Rain } from './tuned';

/** What the rain does in one picture. */
export interface Shower {
  /** four rows of the uniforms of the frame (frame.wgsl): pour, veil, drape, flood */ readonly frame: Float32Array;
  /** the last row of all of them: water beside the road (src/rain/runoff.wgsl) */ readonly soak: Float32Array;
  /** the numbers of downpour.wgsl */ readonly field: Float32Array;
  /** mm in an hour here and now; the same as 0 … 1, 1 = a cloudburst */ readonly mm: number; readonly force: number;
  /** shares of what the slider says: drops near the camera, layers of streaks, splashes, drips */ readonly drops: number; readonly sheets: number; readonly splashes: number; readonly drips: number;
  /** seconds since the last picture: the rain goes on in the menu F10, too, where the time of the game stands still */ readonly dt: number;
  /** what the wheels throw up, against the rain of now; what is left of the light of the sky and of the sun */ readonly spray: number; readonly dim: number; readonly sunny: number;
  /** how much of it falls on the windscreen, in the measure of the rain of now, where 1 is the most */ readonly glass: number;
}

/** Without wind drops fall like this: mean of what one sees at the camera, m/s. */
const FALL = 8.2;
const clamp = (x: number, a = 0, b = 1) => x < a ? a : x > b ? b : x;
/** The strongest rain, mm in an hour. */
export const MOST = 100;
/** 0 … 1 out of mm in an hour. More rain adds less and less to what one sees, for its drops get larger, too: with this one the levels lie at .10, .25, .44, .66 and 1. */
export const force = (mm: number) => (clamp(mm, 0, MOST) / MOST) ** .6;
/** Light that falls through a rain cloud, and sun behind it. */
export const dimmed = (mm: number, dark = 1) => Math.exp(-.33 * dark * (clamp(mm, 0, MOST) / 50) ** .75), sunny = (mm: number) => clamp(1.12 - mm / 34);

export class Pour implements Shower {
  readonly frame = new Float32Array(16); readonly soak = new Float32Array(4); /** parts that F10 has switched off, one bit each (parts.ts) */ skip = 0; readonly field = new Float32Array(24); mm = 0; force = 0; drops = 1; sheets = 1; splashes = 1; drips = 1; spray = 1; dim = 1; sunny = 1; glass = 0; dt = 0; private last = NaN;
  /** way of the rain past the camera and its direction, of the curtains; clock of the running water */ private way = 0; private axis: [number, number, number] = [0, 0, -1]; private drift = [0, 0]; private clock = 0; private eye = [NaN, 0, 0];

  /** A new picture at `time` seconds. rain = how much of it falls on this stage now, 0 … 1; wind near the ground and its mean, m/s; m = camera to world. */
  step(time: number, w: Rain, rain: number, wind: ArrayLike<number>, mean: ArrayLike<number>, m: ArrayLike<number>, shutter: number): this {
    const mm = this.mm = clamp(w.amount * rain, 0, MOST), k = this.force = force(mm), f = this.frame, o = this.field, h = clamp(mm / 50, 0, 2), t = this.dt = Math.min(Math.max(time - this.last, 0), .1) || 0; this.last = time; this.drops = w.drops; this.sheets = w.sheets; this.splashes = w.splashes; this.drips = w.drips; this.spray = 1 + (.25 + .75 * h) * w.spray * k; this.dim = dimmed(mm, w.dark); this.sunny = sunny(mm); this.glass = 1.7 * k ** 1.35;
    // how the camera moves through the rain: the streaks come out of that direction. A camera that has jumped tells nothing
    const e = this.eye, step = [m[12] - e[0], m[13] - e[1], m[14] - e[2]], far = Math.hypot(step[0], step[1], step[2]), v = t > 0 && far < 90 * t + .5 ? step.map(x => x / t) : t > 0 ? null : [0, 0, 0]; if (t > 0 || !Number.isFinite(e[0])) { e[0] = m[12]; e[1] = m[13]; e[2] = m[14]; }
    const fall = FALL * Math.min(1, .62 + .4 * k) * (.75 + .25 * w.size); if (t > 0 && v) { const now = [wind[0] * .9 - v[0], wind[1] * .9 - v[1], -fall - v[2]], a = this.axis, s = Math.hypot(a[0], a[1], a[2]) > 1.01 ? 1 - Math.exp(-t / .07) : 1; for (let i = 0; i < 3; i++) a[i] += (now[i] - a[i]) * s; } else if (Math.hypot(...this.axis) < 1.01) this.axis = [wind[0] * .9, wind[1] * .9, -fall];
    const a = this.axis, speed = Math.hypot(a[0], a[1], a[2]) || 1; this.way = (this.way + speed * t) % 8192; this.clock = (this.clock + t) % 4096; for (const i of [0, 1]) this.drift[i] = (this.drift[i] + (mean[i] * 1.6 + (i ? .5 : .9)) * t) % 65536;
    f[0] = mm; f[1] = k; f[2] = w.splashes * w.rings * clamp(h ** .8, 0, 1.6); f[3] = 1 + 2 * this.skip;
    f[4] = .0132 * (h ** 1.18 + 1.6 * Math.max(h - 1, 0) ** 1.2) * w.veil; f[5] = w.curtains * (.22 + .22 * k); f[6] = clamp(1.3 * k ** .5) * clamp(w.veil * 1.5); f[7] = .026 * h ** 1.5 * w.mist;
    f[8] = this.drift[0]; f[9] = this.drift[1]; f[10] = this.clock; f[11] = clamp((h - .12) * 1.1, 0, 1.5) * w.water;
    f[12] = 3.4 * h ** .8 * w.water; f[13] = clamp(k * 1.35, 0, 1.3) * w.rings; f[14] = .27 * k * w.rings; f[15] = clamp(h * 1.15 - .2, 0, 1.4) * w.water;
    // runoff.wgsl: four times the water stands little more than twice as deep
    const q = share(mm); this.soak[0] = q ** .45 * w.beside; this.soak[1] = clamp(clamp(q * 1.8) ** .6 * w.beside); this.soak[2] = clamp(k * 1.25 - .08, 0, 1.2) * w.beside; this.soak[3] = w.beside > 0 ? 1 : 0;
    // downpour.wgsl
    const n = Math.hypot(a[0], a[2]) || 1; o[0] = a[0] / speed; o[1] = a[1] / speed; o[2] = a[2] / speed; o[3] = this.way; o[4] = -a[2] / n; o[5] = 0; o[6] = a[0] / n; o[7] = speed;
    o[8] = 4.1 * Math.max(mm, .5) ** -.21 / w.size; o[9] = clamp(.30 + .36 * k + .46 * k * k, 0, 1.15); o[10] = w.size; o[11] = Math.max(shutter, .015);
    o[12] = .046 * w.splash * (.7 + .4 * k); o[13] = .17 * w.life; o[14] = 900 * h ** 1.05 * w.splashes; o[15] = 30;
    return this;
  }
  /** Somebody else begins: the curtains stay where they are, the camera has jumped. */
  fresh() { this.eye[0] = NaN; }
}
