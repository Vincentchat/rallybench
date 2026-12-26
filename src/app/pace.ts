/**
 * Speed of the pictures. Three decisions, all with memory, so that nothing pumps:
 *
 *  - How often: every refresh of the display, or every second, third … one when the machine cannot do more. An even 60 looks better than an uneven 90.
 *    Up to High the pictures have to be quick: 60 a second, coarser ones if need be. Very high and Ultra are for the eye: about 40 and 24 a second are enough, and the picture stays fine.
 *  - `scale`, how fine the world is drawn in front of the anti-aliasing. Since 26 December 2026 the player chooses it (`held`, 100 % when nothing else is said), then scale and size stay, and only the first decision is left. Without `held` it moves in small steps while somebody drives; the anti-aliasing keeps its memory, therefore a step of a few percent cannot be seen.
 *  - `size`, how fine everything else is (cabin, rain on the glass, lens, grain). A change builds all pictures anew, so it is chosen behind the loading screen and later changes only when nothing else helps, or when it is much too coarse for what the machine can do.
 *
 * Behind the loading screen App.calibrate() measures what the picture costs on this machine: time = fixed + output · size² + world · (size · scale)². The best pair for the time that one picture may take follows from that.
 * While driving, the measured time / the expected time tells how heavy the place is and how busy the machine is with other things. It may have been busy during the measurement too: when pictures out of the seat cost much less than they did there, the costs are corrected (relearn).
 */
import type { Quality, Settings } from '../types';

export interface Preset {
  /** pictures a second that are enough: only when a machine cannot do that, the picture gets coarser. More of them when they cost no sharpness. */
  rate: number;
  /** smallest and largest size of the world picture / size of the output */
  scale: [number, number];
  /** smallest size of the output / size that the window has and the settings allow */
  size: number;
  /** > 1: plants change to coarser shapes earlier */
  lod: number;
  /** picture in the wet road: size / size of the world picture, plants in it like `lod`; steps through the beams of the sun, 0 = none */
  mirror: number; mirrorLod: number; beams: number;
  /** shadows of the cars: texels of a map, shape of the car that throws it (0 = the finest), a race: so many of the other cars have a sharp one */
  shadowSize: number; shadowLod: number; sharp: number;
  /** levels of contact shadows and ambient occlusion (src/render/near.ts) and of the anti-aliasing (SMOOTH in src/render/renderer.ts), 0 = none */
  contact: number; ao: number; smooth: number;
  /** rain and spray: share of the drops, so many of the other cars throw some; lens and film: 0 = the cheap version */
  drops: number; sprays: number; film: 0 | 1; /** the new rain, level of src/render/downpour.ts */ rain: number;
  /** depth of field: rings of samples in the opening of the lens (src/render/post/focus.ts) */
  focus: number;
}
export const PRESETS: Record<Quality, Preset> = {
  low: { rate: 60, scale: [.5, .75], size: .4, lod: 1.8, mirror: .35, mirrorLod: 2.2, beams: 7, shadowSize: 1024, shadowLod: 1, sharp: 1, contact: 1, ao: 1, smooth: 0, drops: .4, sprays: 1, film: 0, rain: 0, focus: 3 },
  medium: { rate: 60, scale: [.55, .85], size: .45, lod: 1.3, mirror: .42, mirrorLod: 1.8, beams: 9, shadowSize: 1536, shadowLod: 1, sharp: 1, contact: 1, ao: 1, smooth: 1, drops: .65, sprays: 1, film: 1, rain: 1, focus: 3 },
  high: { rate: 60, scale: [.6, 1], size: .5, lod: 1, mirror: .5, mirrorLod: 1.5, beams: 12, shadowSize: 2048, shadowLod: 0, sharp: 1, contact: 2, ao: 2, smooth: 2, drops: 1, sprays: 2, film: 1, rain: 2, focus: 4 },
  very: { rate: 40, scale: [.68, 1], size: .58, lod: .62, mirror: .75, mirrorLod: 1, beams: 22, shadowSize: 2048, shadowLod: 0, sharp: 2, contact: 3, ao: 3, smooth: 3, drops: 1, sprays: 3, film: 1, rain: 3, focus: 5 },
  ultra: { rate: 24, scale: [.75, 1], size: .65, lod: .4, mirror: 1, mirrorLod: .6, beams: 36, shadowSize: 3072, shadowLod: 0, sharp: 2, contact: 4, ao: 4, smooth: 4, drops: 1, sprays: 3, film: 1, rain: 4, focus: 6 },
};
/** A level says how fine, a switch says whether. Contact shadows and ambient occlusion are the only two that a level leaves out. */
export const withShade = (on: boolean | null, level: Quality) => on ?? level !== 'low';

type Parts = Pick<Settings, 'quality'> & Partial<Pick<Settings, 'forest' | 'shadows' | 'reflections' | 'beams' | 'contacts' | 'occlusion' | 'smoothing' | 'spray' | 'rain' | 'lens' | 'focus' | 'contactsOn' | 'occlusionOn' | 'beamsOn'>>;
/** The preset of the settings, with the parts that somebody wants finer, coarser or not at all. */
export function presetOf(s: Parts): Preset {
  const of = (q?: Quality | null) => PRESETS[q ?? s.quality], r = of(s.reflections), c = of(s.shadows), w = of(s.spray);
  return { ...PRESETS[s.quality], lod: of(s.forest).lod, mirror: r.mirror, mirrorLod: r.mirrorLod, beams: s.beamsOn === false ? 0 : of(s.beams).beams, shadowSize: c.shadowSize, shadowLod: c.shadowLod, sharp: c.sharp, contact: withShade(s.contactsOn ?? null, s.quality) ? of(s.contacts).contact : 0, ao: withShade(s.occlusionOn ?? null, s.quality) ? of(s.occlusion).ao : 0, smooth: of(s.smoothing).smooth, drops: w.drops, sprays: w.sprays, rain: of(s.rain).rain, film: of(s.lens).film, focus: of(s.focus).focus };
}

/** What a picture costs, milliseconds. */
export interface Cost { fixed: number; output: number; world: number }
export const price = (c: Cost, size: number, scale: number) => c.fixed + (c.output + c.world * scale * scale) * size * size;
/** Three measured times → what they are made of. a = size Z and scale 1, b = size Z and scale lo, c = the small size and scale lo. Other programs disturb the three in different ways, so the shares are kept to what a graphics card can have: an eighth of the pixels is always much cheaper, and the world costs neither nothing nor far more than the rest. */
export function shares(a: number, b: number, c: number, Z: number, small: number, lo: number): Cost {
  const all = Z * Z, both = Math.max(.05, (b - Math.min(c, b * .75)) / (all - small * small)), k = clamp((a - b) / (1 - lo * lo) / all / both, .18, .85); return { fixed: Math.max(.1, b - both * all), output: both * (1 - k * lo * lo), world: both * k };
}

const STEP = .05, clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x, down = (s: number) => Math.floor(s / STEP + 1e-6) * STEP;
/** Share of the time of one picture that stays free for the browser and other programs. */
const SPARE = .12;
/** Below this time between two refreshes there is no display that waits (tests without a window). */
const NO_DISPLAY = 3.2;
/** The heaviest places of the stage (low sun, haze, open wood) cost this much more than the start line, where the cost is measured. The size is chosen so that the smallest scale still holds there; the rate so that it holds in most places. */
const HEAVY = 1.3, MOST = 1.15;
/** Where scale and size are given, a drive begins with as many pictures as the measurement hopes for, and has fewer only when they are really too slow. The measurement is on the safe side: it was made in the seat, the most expensive place. */
const HOPE = .95;
/** The timer of the renderer is a running mean; the expected time goes through the same filter. */
const LAG = .08;
/** In the seat a picture never costs less than this share of the start line, unless the machine was busy with something else when it was measured. */
const LIGHT = .8;
/** The size grows during a drive by no more than this at once, so that every step is measured before the next one; smaller gains than GAIN wait for a quiet moment. */
const GROW = .25, GAIN = .1;
/** Where the picture is taken from. The costs are measured in the seat; from outside the cabin is missing and everything is cheaper, which says nothing about the drive that comes next. In the replay it counts. */
export type Place = 'seat' | 'outside' | 'replay';

export class Pace {
  /** milliseconds between two refreshes of the display; one picture every `every` refreshes. 1.5 = after one and after two in turn: 40 a second on a display with 60 */
  period = 1000 / 60; every = 1;
  scale = 1; size = 1;
  /** render scale of the settings: scale and size stay, how often there is a picture is still decided here. null = the machine decides about all of it */
  held: number | null = null;
  /** set for tests: scale and size stay, and every refresh gets a picture */
  fixed: number | null = null;
  /** set for tests: refreshes per second of a display that does not exist */
  hz: number | null = null;
  /** why the last change was made, how many there were, the first hundred of them: for the statistics */
  note = ''; changes = 0; readonly history: string[] = [];
  /** what a picture costs on this machine, null = not measured; measured / expected time at this place */
  cost: Cost | null = null; load = 1;
  /** milliseconds between two pictures, mean of the last ones */
  mean = 0;
  private wanted = 60; private range: [number, number] = [.6, 1]; private least = 1; private expect = 0; private slowLoad = 1; private planSize = 1; private planScale = 1;
  private last = 0; private turn = 0; private gaps = new Float64Array(90); private gapAt = 0; private gapN = 0; private sorted = new Float64Array(90); private debt = 0; private due = 0;
  private since = 0; private calm = 0; private late = 0; private over = 0; private under = 0; private sizeAt = -1e9; private rateAt = -1e9; private rateWait = 20e3; /** after a change of the size it may grow again during a drive when this time is over, ms: longer whenever a growth had to be taken back */ private sizeWait = 2500; private grownAt = -1e9; private roomy = 0; private light = 0; private at: Place = 'seat'; /** load and slowLoad of the places that are not on the screen now */ private loads: Record<Place, [number, number]> = { seat: [1, 1], outside: [1, 1], replay: [1, 1] };

  // ---------------------------------------------------------------- settings and measurement
  /** Preset of the settings. gently = during a drive: the picture grows step by step from what it is. */
  private limits(p: Preset, size = 0) { const k = this.held; this.range = k === null ? p.scale : [k, k]; this.least = k === null ? Math.max(p.size, size) : 1; }
  use(p: Preset, gently = false) {
    const other = this.wanted !== p.rate; this.wanted = p.rate; this.limits(p); this.rateAt = -1e9; this.rateWait = 20e3; if (other && this.fixed === null) this.every = this.cost ? this.rate(this.held === null ? Math.max(this.load, 1.04) : this.load * HOPE) : Math.min(this.every, this.enough); if (this.fixed !== null) { this.scale = this.fixed; this.size = 1; } else if (gently || !this.cost) { if (gently || this.held !== null) this.size = Math.max(this.size, this.least); this.scale = clamp(this.scale, ...this.range); } else this.plan(this.load); this.fresh();
  }
  /** Result of the measurement: choose rate, size and scale for it. */
  learn(c: Cost) { this.cost = c; this.load = this.slowLoad = 1; for (const p in this.loads) this.loads[p as Place] = [1, 1]; if (this.fixed === null) { this.every = this.rate(this.held === null ? 1.04 : HOPE); this.plan(1.04); } this.fresh(); }
  /** The machine was busy with something else when it was measured: for some seconds pictures out of the seat have cost much less than expected. The costs follow. True: they have changed, a finer preset may fit now. */
  relearn(): boolean {
    const c = this.cost, k = Math.min(this.slowLoad, this.load * 1.05); if (!c || this.light < 2000) return false; this.cost = { fixed: c.fixed * k, output: c.output * k, world: c.world * k }; this.expect *= k; this.load /= k; this.slowLoad = 1; for (const p in this.loads) for (const n of [0, 1]) this.loads[p as Place][n] /= k; this.light = 0; return true;
  }
  /** Would this preset reach 60 pictures a second here with at least this size? spare = how much more than measured it may cost, grow = longer side of the picture / that of the measurement. */
  fits(p: Preset, size: number, spare = 1, grow = 1): boolean {
    const r = this.range, l = this.least, c = this.cost; if (!c) return true; if (this.held !== null) return price({ fixed: c.fixed, output: c.output * grow * grow, world: c.world * grow * grow }, 1, this.held) * spare * MOST < (this.live ? Math.max(this.period, Math.floor(1000 / 58 / this.period) * this.period) : 1000 / 60); this.limits(p, size); this.cost = { fixed: c.fixed, output: c.output * grow * grow, world: c.world * grow * grow }; const T = this.live ? Math.max(this.period, Math.floor(1000 / 58 / this.period) * this.period) : 1000 / 60, ok = this.best(T * (1 - SPARE) * .94, spare); this.range = r; this.least = l; this.cost = c; return ok;
  }
  /** After a pause, a change of the window, a jump: forget what was measured. */
  fresh() { this.since = 0; this.calm = 0; this.late = 0; this.over = this.under = this.roomy = this.light = 0; this.last = 0; this.debt = 0; this.expect = 0; }

  /** refreshes per picture that are enough for this level */
  private get enough() { const p = this.period; return this.wanted > 58 ? Math.max(1, Math.floor(1000 / 58 / p)) : Math.max(1, Math.round(1000 / this.wanted / p / this.by) * this.by); }
  /** steps of `every` */
  private get by() { return this.wanted > 58 ? 1 : .5; }
  /** for the eye: the picture may lose this much sharpness (see best()) for twice as many of them */
  private get give() { return this.wanted > 58 ? .25 : .12; }
  /** false: the browser runs as fast as it can */
  get live() { return this.period >= NO_DISPLAY; }
  /** milliseconds that one picture may take */
  get target() { return this.live ? this.period * this.every : 1000 / this.wanted; }
  private get room() { return this.target * (1 - SPARE); }
  /** The coarsest picture is still too slow for three quarters of the pictures that are enough. */
  get struggling() { const most = 1.34 * Math.max(1000 / 60, this.period * (this.wanted > 58 ? 1 : this.enough)); return this.fixed === null && this.scale <= this.range[0] + 1e-3 && this.size <= this.least + .051 && (this.target > most || this.mean > most); }

  /** The finest pair for `room` ms at this load: sharpness of the cabin (size) and of the world (size · scale) count alike. A size is good when its smallest scale still holds in the heaviest places. false = nothing does, then it is the coarsest pair. */
  private best(room: number, load: number, heavy = HEAVY, slow = this.slowLoad): boolean {
    const c = this.cost!, [lo, hi] = this.range, worst = Math.max(heavy * Math.min(1, slow), load * 1.04), w = Math.max(c.world, .01); let top = -1e9; this.planSize = this.least; this.planScale = lo;
    for (let k = 0; ; k++) { const z = 1 - k * STEP, zz = z * z; if (z < this.least - 1e-3) break; if (c.fixed + (c.output + w * lo * lo) * zz > room / worst) continue; const s = Math.min(hi, Math.max(lo, down(Math.sqrt(Math.max(room / load - c.fixed - c.output * zz, 0) / (w * zz))))), q = 2 * Math.log(z) + Math.log(s); if (q > top + 1e-4) { top = q; this.planSize = z; this.planScale = s; } }
    this.quality = top; return top > -1e8;
  }
  private quality = 0;
  private plan(load: number) { const ok = this.best(this.room * .94, load); this.size = this.planSize; this.scale = this.planScale; return ok; }
  /** Refreshes per picture: as many as are enough and as fine as possible, more of them when that costs hardly any sharpness, fewer when nothing else helps. */
  private rate(load: number): number {
    if (!this.live) return 1;
    // the size stays: as many pictures as what they really cost leaves room for
    if (this.held !== null) { const c = price(this.cost!, 1, this.held) * load, p = this.period; let e = 1; while (c > p * e * (1 - SPARE) && (e < this.enough || p * e < 40)) e += this.by; return e; }
    const p = this.period, slow = this.enough, can = (e: number, heavy: number) => this.best(p * e * (1 - SPARE) * .92, load, heavy); if (!can(slow, MOST)) { let e = slow; while (p * e < 40 && !can(e += this.by, MOST)); return e; }
    const q = this.quality; for (let e = 1; e < slow; e += this.by) if (can(e, HEAVY) && this.quality > q - this.give) return e; return slow;
  }

  // ---------------------------------------------------------------- when
  /** Call it at every refresh with its time. True: draw a picture now. flying = pictures that the graphics card has not finished yet: when it is behind, no more are sent. A queue of old pictures would answer late to the wheel, and when it is full the browser stands still for half a second. */
  refresh(now: number, flying = 0): boolean {
    const full = flying > (this.period < 12 ? 2 : 1);
    if (this.hz) { this.period = 1000 / this.hz; if (now < this.due - .5 || full) return false; this.due = Math.max(this.due + this.period, now - this.period); return this.next(); }
    if (this.last > 0) { const gap = now - this.last; if (gap > .3 && gap < 60) { this.gaps[this.gapAt] = gap; this.gapAt = (this.gapAt + 1) % this.gaps.length; this.gapN = Math.min(this.gapN + 1, this.gaps.length); if (this.gapN >= 30 && this.gapAt % 30 === 0) this.measure(); } }
    this.last = now; if (full) { this.turn++; return false; } return this.next();
  }
  private next() { if (++this.turn < this.every) return false; this.turn = this.every % 1 ? Math.min(this.turn - this.every, .5) : 0; return true; }
  /** The time between two refreshes is what the shorter ones of the gaps have in common: late pictures only make them longer. */
  private measure() {
    const n = this.gapN, a = this.sorted.subarray(0, n); a.set(this.gaps.subarray(0, n)); a.sort(); const p = a[Math.floor(n * .25)], old = this.period; if (Math.abs(p - old) < old * .02) return;
    this.period = p; if (Math.abs(p - old) > old * .15) { this.every = p < NO_DISPLAY ? 1 : this.cost ? this.rate(this.load) : this.enough; this.since = 0; this.calm = 0; this.late = 0; }
  }

  /** Real time since the last picture → time of the game: whole numbers of refreshes where the clock of the browser trembles. What is cut off is given back slowly, so both clocks stay together. */
  smooth(ms: number): number {
    const p = this.period, k = Math.round(ms / p); if (!this.live || k < 1 || Math.abs(ms - k * p) > .2 * p) { this.debt = 0; return ms; } const back = clamp(this.debt * .05, -.2, .2), out = k * p + back; this.debt += ms - out; return out;
  }

  // ---------------------------------------------------------------- how fine
  /**
   * After every picture: time of the graphics card (running mean in ms, 0 = unknown), real time since the last picture. quiet = nobody is driving, a change of the size does not matter. True: scale or size has changed.
   */
  step(gpu: number, ms: number, now: number, quiet = false, at: Place = 'seat'): boolean {
    this.mean += (Math.min(ms, 200) - this.mean) * .05; if (this.fixed !== null) { const other = this.scale !== this.fixed; this.scale = this.fixed; return other; }
    const T = this.target, live = this.live, [lo, hi] = this.range, c = this.cost, known = gpu > .2 && c !== null; this.since++; if (live && ms > T * 1.45) { this.late++; this.calm = 0; } else this.calm += Math.min(ms, 50);
    if (!known) return this.blind();
    // from outside a picture costs something else: every place has its own load
    if (at !== this.at) { this.loads[this.at] = [this.load, this.slowLoad]; [this.load, this.slowLoad] = this.loads[at]; this.at = at; this.since = 0; this.over = this.under = this.roomy = this.light = 0; }
    const want = price(c, this.size, this.scale); this.expect = this.expect ? this.expect + (want - this.expect) * LAG : want; if (this.since < 8) return false;
    const L = gpu / this.expect; this.load += (L - this.load) * .06; this.slowLoad += (L - this.slowLoad) * (this.light ? .03 : .008); if (this.since < 26) return false; const room = this.room, need = want * this.load; this.light = at === 'seat' && this.slowLoad < LIGHT && this.load < LIGHT ? this.light + ms : 0;
    // ---- the scale that fits here
    const left = room * .95 / this.load - c.fixed - c.output * this.size ** 2, fits = Math.min(hi, down(Math.sqrt(Math.max(left, 0) / (Math.max(c.world, .01) * this.size ** 2)) + .012));
    if (need > room) {
      this.under = this.roomy = 0; this.over += ms; if (this.over < (need > room * 1.2 ? 120 : 350)) return false;
      // where looks count, fewer pictures come before a coarser world, as long as they are enough
      if (live && this.wanted < 58 && this.every < this.enough && Math.min(fits, this.scale - STEP) < hi - this.give) { this.every += this.by; if (now - this.rateAt < 12e3) this.rateWait = Math.min(this.rateWait * 2, 300e3); this.rateAt = now; this.best(this.room * .92, this.load); return this.change(Math.max(this.size, this.planSize), this.planScale, `every ${this.every}`); }
      if (this.scale > lo + 1e-3) return this.change(this.size, clamp(fits, Math.max(lo, this.scale - .2), this.scale - STEP), `${need.toFixed(1)} ms > ${room.toFixed(1)}`);
      // smallest scale and still too slow: a smaller picture, and only when the smallest one does not hold either, fewer ones, but even ones
      if (this.over < 1000) return false; this.best(room * .92, this.load);
      if (this.size > this.least + 1e-3) { if (now - this.grownAt < 30e3) this.sizeWait = Math.min(Math.max(20e3, this.sizeWait * 3), 300e3); this.sizeAt = now; return this.change(Math.min(this.planSize, this.size - STEP), this.planScale, `size ${this.planSize.toFixed(2)}`); }
      if (live && T < 40 && need > (this.held === null ? room * 1.12 : T * 1.08) && this.over > 2500) { this.every += this.by; if (now - this.rateAt < 12e3) this.rateWait = Math.min(this.rateWait * 2, 300e3); this.rateAt = now; this.best(this.room * .92, this.load); return this.change(this.planSize, this.planScale, `every ${this.every}`); } return false;
    }
    this.over = 0;
    // ---- enough time: more pictures first
    if (live && this.every > 1 && this.calm > 2500 && now - this.rateAt > this.rateWait) {
      this.rateAt = now - this.rateWait + 3000; const e = this.rate(this.held === null ? Math.max(this.load, this.slowLoad, 1) * 1.04 : Math.max(this.load, this.slowLoad) * 1.02); if (e < this.every) { this.every = e; this.rateAt = now; this.best(this.room * .92, Math.max(this.load, this.slowLoad)); return this.change(this.planSize, this.planScale, `every ${this.every}`); }
    }
    // ---- a finer one: the whole picture at once when it is much too coarse, the world soon, small gains of the whole picture only when nobody looks
    const slow = at === 'outside' ? Math.max(this.slowLoad, 1) : this.slowLoad, load = Math.max(this.load, slow);
    if (!quiet && this.size < 1 - GAIN + 1e-3 && now - this.sizeAt > this.sizeWait && (!live || this.every <= this.enough)) {
      if (this.best(room * .9, load, HEAVY, slow) && this.planSize > this.size + GAIN - 1e-3) {
        this.roomy += ms; if (this.roomy > 1500) { const z = Math.min(this.planSize, this.size + GROW), zz = z * z, s = z === this.planSize ? this.planScale : clamp(down(Math.sqrt(Math.max(room * .9 / load - c.fixed - c.output * zz, 0) / (Math.max(c.world, .01) * zz))), lo, hi); this.sizeAt = this.grownAt = now; return this.change(z, s, `size ${z.toFixed(2)}, much room`); }
      } else this.roomy = 0;
    }
    if (fits > this.scale + 1e-3) { this.under += ms; if (this.under > (fits > this.scale + .16 ? 1500 : fits > this.scale + .06 ? 3500 : 8000)) return this.change(this.size, Math.min(fits, this.scale + .1), `${need.toFixed(1)} ms < ${room.toFixed(1)}`); return false; } this.under = 0;
    if (quiet && this.size < 1 - 1e-3 && now - this.sizeAt > 20e3 && this.best(room * .9, load, HEAVY, slow) && this.planSize > this.size + .06) { this.sizeAt = now; return this.change(this.planSize, this.planScale, `size ${this.planSize.toFixed(2)}`); }
    return false;
  }
  /** Without a timer in the graphics card only pictures that come too late can be counted. So something finer or quicker is tried after some calm seconds, soon until it fails for the first time, and taken back when it brings late pictures. */
  private blind(): boolean {
    if (this.since < 30) return false; const [lo, hi] = this.range;
    if (this.late > 4) {
      this.late = 0; this.rateWait = Math.min(this.rateWait * 1.5, 300e3); if (this.tried) { const [z, s, e] = this.tried; this.tried = null; this.rateWait = Math.min(this.rateWait * (e > this.every ? 3 : 1), 300e3); this.every = e; return this.change(z, s, 'taken back'); }
      if (this.scale > lo + 1e-3) return this.change(this.size, Math.max(lo, this.scale - .1), 'late'); if (this.size > this.least + 1e-3) return this.change(Math.max(this.least, this.size - .15), this.scale, 'late'); if (this.live && this.target < 40) { this.every += this.by; return this.change(this.size, this.scale, `every ${this.every}`); } return false;
    }
    if (this.calm > 3000) { this.late = 0; this.tried = null; } if (this.calm < (this.rateWait > 20e3 ? this.rateWait * .4 : 4000)) return false; const now: [number, number, number] = [this.size, this.scale, this.every];
    if (this.live && this.every > this.enough) { this.tried = now; this.every -= this.by; return this.change(this.size, this.scale, `every ${this.every}`); }
    if (this.scale < hi - 1e-3) { this.tried = now; return this.change(this.size, Math.min(hi, this.scale + 2 * STEP), 'calm'); }
    if (this.size < 1 - 1e-3) { this.tried = now; return this.change(Math.min(1, this.size + 2 * STEP), Math.max(lo, hi - 2 * STEP), 'calm'); } return false;
  }
  private tried: [number, number, number] | null = null;
  private change(size: number, scale: number, why: string) { const other = Math.abs(scale - this.scale) > 1e-3 || Math.abs(size - this.size) > 1e-3; this.scale = Math.round(scale / STEP) * STEP; this.size = Math.round(size / STEP) * STEP; this.note = why; this.changes++; if (this.history.length < 100) this.history.push(`${(performance.now() / 1000).toFixed(1)} s: ${this.size.toFixed(2)} · ${this.scale.toFixed(2)} (${why})`); this.since = 0; this.calm = 0; this.late = 0; this.over = this.under = this.roomy = 0; return other; }
}
