/** The thunderstorm (docs/weather.md, step 9), the part of the processor: when it flashes, where, how far away and how bright, when the thunder arrives, and how far the clouds have come.
 *
 *  A flash follows from a number, and the number from the clock of the drive. So nothing is stored, and a replay shows the same flashes again. Where the clock of the drive stands still (countdown, F10), other flashes follow the clock of the pictures.
 *  Flashing light can hurt people: never more than three beats in one second, whatever the sliders say; and the settings have a row for it: full, soft (one slow glow without beats), off.
 *  Plain TypeScript, no DOM. The clouds themselves: storm_sky.ts, storm_make.wgsl; how the world sees all this: storm.wgsl. */
import type { Storm } from './tuned';

export type Lightning = 'full' | 'soft' | 'off';
export interface Flash {
  readonly id: number; /** seconds on its clock */ readonly born: number;
  /** metres; radians to the right of the car's nose when it begins; share of full strength */ readonly far: number; readonly side: number; readonly power: number;
  /** one can see the bolt, not only its light in the clouds */ readonly bolt: boolean;
  /** seconds after the beginning, strength, seconds until most of it is gone */ readonly beats: readonly (readonly [at: number, strong: number, fades: number])[];
}
/** Thunder that has just arrived: 0 … 1, metres, direction in the world. */
export interface Thunder { power: number; far: number; az: number; bolt: boolean }
/** What the storm does in one picture. */
export interface Tempest {
  /** the last seven rows of the uniforms of the frame (frame.wgsl) */ readonly frame: Float32Array;
  /** what is left of the light of the sky */ readonly dim: number;
  /** there is a flash: the camera man must not follow it */ readonly bright: boolean;
  /** seconds since the last picture; metres that the clouds have come; where the wind blows to */ readonly dt: number; readonly way: readonly [number, number]; readonly to: readonly [number, number];
  /** the bolt of this moment, null = none; a new object for a new one */ readonly bolt: Flash | null;
  readonly numbers: Readonly<Storm>;
}

/** Seconds from the beginning of a flash until another one may begin; share of the places in time that have one: the others are the pauses. */
const REST = 1.7, LIT = .84;
export const SOUND = 343, /** thunder from farther away is not heard */ HEARD = 9200;
/** Metres from the ground to the clouds: from there the bolts come. */
const BASE = 780;
/** Light from everywhere that a flash of full strength adds, against that of the sky of the film. */
const FILL = .30;
const clamp = (x: number, a = 0, b = 1) => x < a ? a : x > b ? b : x, ease = (x: number) => { const t = clamp(x); return t * t * (3 - 2 * t); };
const hash = (x: number, y: number, z: number) => { let h = (x + Math.imul(y, 0x9E3779B1) + Math.imul(z, 0x85EBCA6B)) | 0; h = Math.imul(h ^ (h >>> 16), 0x21F0AAAD); h = Math.imul(h ^ (h >>> 15), 0x735A2D97); return ((h ^ (h >>> 15)) >>> 0) / 4294967295; };

/** How bright a flash is that is so many metres away. */
const strength = (far: number) => clamp(1.3 / (1 + (far / 3800) ** 1.5), .1, 1.1);
function make(id: number, born: number, bolts: number, clock: number): Flash {
  const h = (i: number) => hash(id, i, clock), bolt = h(3) < bolts, r = h(2), far = bolt ? 450 + 5300 * r ** 1.15 : 700 + 8300 * r ** 1.3, more = h(8) < .55;
  // what one can see of a bolt comes mostly where the driver looks, light in the clouds from everywhere
  const side = bolt ? ((h(4) + h(5) + h(6)) / 3 * 2 - 1) * 1.05 : (h(4) + h(5) - 1) * 2.4, a = .07 + .09 * h(9), b = a + .09 + .13 * h(10), beats: [number, number, number][] = [[0, .72 + .28 * h(11), .035 + .03 * h(12)], [a, h(13) < .4 ? 1 : .42 + .4 * h(13), .045 + .03 * h(14)]]; if (more) beats.push([b, .30 + .45 * h(15), .05]); beats[beats.length - 1][2] += .08 + .08 * h(16);
  return { id, born, far, side, bolt, power: strength(far) * (.85 + .3 * h(7)), beats };
}
/** The flash number k of a clock, null = a pause. often = flashes a minute, bolts = share that show one. */
export function flashOf(k: number, often: number, bolts: number, clock = 5): Flash | null {
  if (often <= 0 || k < 0 || hash(k, 0, clock) > LIT) return null; const L = 60 * LIT / often; return make(k, (k + .03) * L + hash(k, 1, clock) * Math.max(L * .94 - REST, 0), bolts, clock);
}
/** Number of the last flash that may have begun. */
export const lastOf = (t: number, often: number) => often > 0 ? Math.floor(t * often / (60 * LIT)) : -1;
/** Brightness of a flash `age` seconds after its beginning: all of it, and that of the branches, which only the first beat lights up. */
export function shine(f: Flash, age: number, how: Lightning): readonly [all: number, branches: number, line: number] {
  if (age < 0 || age > 3 || how === 'off') return [0, 0, 0]; if (how === 'soft') return [.36 * ease(age / .45) * Math.exp(-Math.max(age - .45, 0) / .55) * ease((3 - age) / .8), 0, 0];
  let all = 0, first = 0, line = 0; for (const [at, strong, fades] of f.beats) { const t = age - at; if (t < 0) break; const v = strong * Math.min(1, .35 + t / .012) * Math.exp(-Math.max(t - .02, 0) / fades); all = Math.max(all, v); /* the line itself goes out at once, only the clouds glow on */ const s = (strong * Math.min(1, .35 + t / .012) * Math.exp(-Math.max(t - .025 - fades * .4, 0) / .020)) ** 2; line = Math.max(line, s); if (at === 0) first = s; }
  return [all + .10 * Math.min(age / .05, 1) * Math.exp(-age / .30), Math.max(first, line * .12), line];
}

export class Thunderhead implements Tempest {
  readonly frame = new Float32Array(28); dim = 1; bright = false; dt = 0; readonly way: [number, number] = [0, 0]; readonly to: [number, number] = [1, 0]; bolt: Flash | null = null; numbers!: Readonly<Storm>;
  /** thunder that arrives with this picture: whoever makes the sound takes it out */ readonly thunder: Thunder[] = [];
  /** for tests and pictures: this flash, so many seconds after its beginning, in this direction (radians to the right of the camera) */ held: { flash: Flash; age: number; side: number } | null = null; /** for films: the clock of the drive is so many seconds later */ ahead = 0;
  private last = NaN; private t = NaN; private scud: [number, number] = [0, 0]; private known = new Map<number, number>(); /** flashes of the other clock that still shine or have not been heard */ private loose: { flash: Flash; az: number; heard: boolean }[] = []; private tried = -1; private count = 0; private asked = false; /** the flash that shone last, and until when, s; those that came too soon after another one and are left out */ private shone: Flash | null = null; private until = -9; private late = new Set<Flash>(); private mine = new Map<number, Flash | null>();

  /** The flashes of the clock of the drive, each of them one object as long as the numbers stay. */
  private flash(k: number, w: Readonly<Storm>) { if (this.often !== w.often || this.bolts !== w.bolts || this.mine.size > 99) { this.often = w.often; this.bolts = w.bolts; this.mine.clear(); } let q = this.mine.get(k); if (q === undefined) this.mine.set(k, q = flashOf(k, w.often, w.bolts)); return q; }
  private often = 0; private bolts = 0; /** for so many seconds the drive has stood still while the air went on (F10): a flash that had begun goes on too and ends */ private stand = 0;
  /** F10: one flash now, in front of the camera. */
  strike() { this.asked = true; }
  /** A bolt for pictures: number, metres, beats as always. */
  static sample(id: number, far: number, bolt = true): Flash { return { ...make(id, 0, bolt ? 1 : 0, 5), far, bolt, power: strength(far) }; }

  /** A new picture at `time` seconds; `t` = clock of the drive, `yaw` = the car's nose now, `was` = where it pointed at another moment of the drive (null = nobody knows). rain 0 … 1 = how much of the storm is here; m = camera to world; wind in the clouds, m/s. */
  step(time: number, w: Readonly<Storm>, rain: number, t: number, yaw: number, was: ((t: number) => number) | null, m: ArrayLike<number>, wind: ArrayLike<number>, wish: Lightning): this {
    t += this.ahead; const dt = this.dt = Math.min(Math.max(time - this.last, 0), .1) || 0, f = this.frame, a = clamp(rain * 1.6), step = t - this.t, runs = step > 0 && step < .6; this.numbers = w; this.last = time; this.t = t; if (!(step >= 0) || step > 5) this.known.clear();
    // a replay that runs fast would make the beats too quick: then a flash is one slow glow
    const how: Lightning = wish === 'full' && step > dt * 1.6 + .001 ? 'soft' : wish;
    const v = Math.hypot(wind[0], wind[1]) || 1; this.to[0] = wind[0] / v; this.to[1] = wind[1] / v; const high = Math.max(v * 1.35, 9) * w.clouds, low = Math.max(v * 1.1, 7) * w.clouds; for (const i of [0, 1]) { this.way[i] += this.to[i] * high * dt; this.scud[i] = (this.scud[i] + this.to[i] * low * dt) % 65536; }
    // ---- which flash is to be seen, and which thunder arrives
    let seen: Flash | null = null, az = 0, all = 0, branches = 0, line = 0; const look = Math.atan2(-m[8], -m[9]), show = (q: Flash, at: number, age: number) => { const [x, y, z] = shine(q, age, how); if (x < .02 || this.late.has(q)) return; if (q !== this.shone && time - this.until < 1) { this.late.add(q); return; } if (x * q.power > all * (seen?.power ?? 0)) { seen = q; az = at; all = x; branches = y; line = z; } };
    if (step === 0) this.stand += dt; const goesOn = step > 0 && this.stand > 0;
    if (a > .2) for (let k = lastOf(t, w.often), n = 0; k >= 0 && n < 9; k--, n++) {
      const q = this.flash(k, w); if (!q || q.born > t) continue; let at = this.known.get(k); if (at === undefined) this.known.set(k, at = (was ? was(q.born) : yaw) + q.side); if (goesOn && t - q.born < 3) this.late.add(q); show(q, at, t - q.born + (step === 0 ? this.stand : 0)); const comes = q.born + q.far / SOUND; if (runs && comes <= t && comes > t - step && q.far < HEARD) this.thunder.push({ power: q.power * a, far: q.far, az: at, bolt: q.bolt });
    }
    if (step !== 0) this.stand = 0; if (this.known.size > 64) this.known.clear(); if (this.late.size > 16) this.late.clear();
    // the drive stands still: flashes come by the other clock. Those that have begun go on when it moves again
    const L = this.loose, k = lastOf(time, w.often); if (step === 0 && dt > 0 && a > .2 && k !== this.tried) { const q = flashOf(k, w.often, w.bolts, 11); if (!q || time - q.born > .1) this.tried = k; else if (q.born <= time) { this.tried = k; L.push({ flash: q, az: yaw + q.side, heard: false }); } }
    if (this.asked) { this.asked = false; const q = make(7000 + this.count++, time, 1, 17); L.push({ flash: { ...q, far: 500 + .45 * q.far, power: Math.max(q.power, .8) }, az: look + q.side * .35, heard: false }); }
    for (let i = L.length; i--;) { const o = L[i], age = time - o.flash.born; show(o.flash, o.az, age); if (!o.heard && age >= o.flash.far / SOUND) { o.heard = true; if (o.flash.far < HEARD) this.thunder.push({ power: o.flash.power, far: o.flash.far, az: o.az, bolt: o.flash.bolt }); } if (o.heard && age > 3 || age < 0) L.splice(i, 1); }
    if (this.thunder.length > 6) this.thunder.splice(0, this.thunder.length - 6);
    if (seen) { this.shone = seen; this.until = time; } if (time < this.until) this.until = -9;
    if (this.held) { const h = this.held; [all, branches, line] = shine(h.flash, h.age, 'full'); seen = h.flash; az = look + h.side; }
    // ---- numbers for the shaders. Rows: storm, flow, scud, flash, glare, bolt, light
    this.dim = 1 - .52 * clamp(w.dark, 0, 1.6) * a; f.fill(0); f[0] = a; f[8] = this.scud[0]; f[9] = this.scud[1]; f[10] = w.gap; f[11] = Math.atan2(this.to[0], this.to[1]); this.bolt = null; this.bright = false; if (!seen || all <= .002) return this;
    const q = seen as Flash, e = all * q.power * w.flash * a, top = Math.atan2(BASE, q.far), rise = clamp(q.bolt ? top * .80 : top, .10, 1.15), c = Math.cos(rise); this.bright = e > .01;
    f[12] = Math.sin(az) * c; f[13] = Math.cos(az) * c; f[14] = Math.sin(rise); f[15] = .35 * e; f[19] = .22 * e; f[25] = clamp(.10 + 200 / q.far, .13, .32); /* somewhere else the same flash shines through a thin place */ const two = az + (hash(q.id, 20, 3) < .5 ? -1 : 1) * (.45 + .5 * hash(q.id, 21, 3)), up = .10 + .16 * hash(q.id, 22, 3); f[24] = two; f[26] = up; f[27] = e * (.35 + .4 * hash(q.id, 23, 3));
    if (q.bolt && how === 'full') { this.bolt = q; f[20] = az; f[21] = Math.min(top + .02, 1.25); f[22] = line * w.flash; f[23] = branches * w.flash; }
    return this;
  }
  /** sky = brightness of the sky in this picture: what a flash adds is a share of it. */
  /** inside: the camera in the cabin is set for the dark wood, so the same flash would burn the road white. */
  over(sky: number, inside: boolean) { const f = this.frame; if (inside) { f[15] *= .74; } const k = FILL * (inside ? .74 : 1) * f[19] / .30 / Math.max(sky, .02); f[16] = k * .72; f[17] = k * .82; f[18] = k * 1.14; }
}

/** The lines of a bolt in a box of height 1, from the clouds (y = 0) to the ground (y = 1): x0, y0, x1, y1 of every piece; the first `main` of them are the main one, the others branches with a share of its width. */
export function boltOf(id: number): { lines: Float32Array; main: number; count: number } {
  let n = 0; const rnd = () => hash(id, ++n, 29), out: number[] = [], line = (x0: number, y0: number, x1: number, y1: number, deep: number, wide: number, keep?: number[][]) => {
    let p = [[x0, y0], [x1, y1]]; for (let k = 0; k < deep; k++) { const q = [p[0]]; for (let i = 1; i < p.length; i++) { const [a, b] = p[i - 1], [c, d] = p[i], l = Math.hypot(c - a, d - b), s = (rnd() + rnd() - 1) * l * (k === 0 ? .30 : .42), u = .5 + (rnd() - .5) * .3; q.push([a + (c - a) * u - (d - b) / l * s, b + (d - b) * u + (c - a) / l * s], p[i]); } p = q; }
    /* a branch gets thinner to its end */ for (let i = 1; i < p.length; i++) out.push(...p[i - 1], ...p[i], wide < 1 ? wide * (1 - .8 * i / p.length) : wide, 0, 0, 0); keep?.push(...p);
  };
  const way: number[][] = [], lean = (rnd() - .5) * .34; line(-lean * .5, 0, lean * .5, 1, 6, 1, way); const main = out.length / 8, twigs = 5 + Math.floor(rnd() * 4); let side = rnd() < .5 ? -1 : 1;
  for (let i = 0; i < twigs; i++) { const [x, y] = way[Math.floor((.05 + .72 * (i + rnd()) / twigs) * way.length)], long = (.16 + .30 * rnd()) * (1 - y * .7), a = side * (.35 + .75 * rnd()); side = rnd() < .7 ? -side : side; const own: number[][] = [], x1 = clamp(x + Math.sin(a) * long, -.38, .38), y1 = Math.min(y + Math.cos(a) * long, 1); line(x, y, x1, y1, 4, .55, own); for (let j = 0; j < 2; j++) if (rnd() < .6) { const [u, v] = own[4 + Math.floor(rnd() * 9)], l = long * (.25 + .25 * rnd()), b = a + (rnd() - .5) * 1.5; line(u, v, clamp(u + Math.sin(b) * l, -.39, .39), Math.min(v + Math.cos(b) * l, 1), 3, .35); } }
  return { lines: Float32Array.from(out), main, count: out.length / 8 };
}
