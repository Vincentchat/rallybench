/** Thunder, made while it is heard, without recordings.
 *
 *  A bolt is some kilometres long, and all of it bangs at the same moment. What makes the thunder long is the way of the sound: every piece of the bolt is another distance away. So a strike is a list of claps: one for every forty metres of a crooked line, first up from the ground to the clouds and then on inside them; each comes as late as its place is farther away than the nearest one.
 *    near   a tearing, then a hard crack and a blow in the stomach, then it rolls away
 *    far    the air has swallowed everything high: a low rolling that swells and sinks, up to a quarter of a minute long
 *  When it comes at all is the matter of src/render/weather/storm.ts: 343 metres in a second after the flash.
 *  In the cabin the sheet metal keeps the high part out; the low part goes through and is felt in the seat (`deep`). */
import { Biquad, clamp, clip01, design, FRAME, Rand, SR, tanh } from './dsp.ts';

const F = () => new Float32Array(FRAME), CLAPS = 260, SOUND = 343, /** everything together: outside, in the cabin, the push in the seat */ OUT = .85, IN = .75, PUSH = .95;

class Roll {
  on = false; private t = 0; private n = 0; private i = 0; private at = new Float64Array(CLAPS); private a = new Float32Array(CLAPS); private pan = new Float32Array(CLAPS); private end = 0;
  /** strength now of what is high, in the middle, low; left and right each; how fast each of them fades */ private e = new Float64Array(6); private fade = [0, 0, 0]; private gain = [0, 0, 0]; private low = [0, 0]; private hum = 0; private phase = 0; private humFade = 0;
  private f = [new Biquad(design.lp2(3000)), new Biquad(design.lp2(3000)), new Biquad(design.lp2(500)), new Biquad(design.lp2(500)), new Biquad(design.lp2(90)), new Biquad(design.lp2(90))]; private y = [F(), F(), F(), F(), F(), F()];
  get left() { return this.end - this.t; }

  start(power: number, side: number, far: number, r: Rand) {
    const near = Math.exp(-far / 1300), claps: [number, number, number][] = []; let x = far, y = 0, h = 0, first = Math.max(far, 60); const tear = far < 1700 ? .10 + .16 * r.next() : 0;
    // up to the clouds, then inside them, away from us or towards us and past
    const up = 800 + 500 * r.next(), long = 2200 + 3800 * r.next(), turn = r.range(0, 2 * Math.PI), cx = Math.cos(turn), cy = Math.sin(turn); let swell = 1;
    for (let k = 0, way = 0; claps.length < CLAPS - 60 && way < up + long; k++, way += 40) { if (h < up) h += 40; else { x += cx * 40 + r.range(-26, 26); y += cy * 40 + r.range(-26, 26); h += r.range(-14, 14); } if (k % 9 === 0) swell = .25 + 1.5 * r.next() ** 2; const d = Math.hypot(x, y, h); first = Math.min(first, d); claps.push([d, (.25 + .75 * r.next()) * swell * (h < up ? 1.25 : 1), clamp(side * .8 * far / Math.max(d, 1) + y / Math.max(d, 1) * .8, -.95, .95)]); }
    const list = claps.map(([d, a, p]): [number, number, number] => [tear + (d - first) / SOUND, a * ((first + 200) / (d + 200)) ** .9, p]); list.push([tear, 1.4 + 1.6 * near, side * .6]); if (tear) for (let k = 0; k < 46; k++) { const u = r.next(); list.push([tear * u ** .6, (.10 + .55 * u * u) * r.next(), clamp(side * .6 + r.range(-.3, .3), -1, 1)]); }
    list.sort((a, b) => a[0] - b[0]); /* a crooked line can fold back on itself by chance: the loudest moment is always the same */ let sum = 0, most = 0, before = 0; for (const [t, a] of list) { sum = sum * Math.exp((before - t) / .3) + a; before = t; most = Math.max(most, sum); } const even = 9 / most; this.n = Math.min(list.length, CLAPS); for (let k = 0; k < this.n; k++) { this.at[k] = list[k][0] * SR; this.a[k] = list[k][1] * even; this.pan[k] = list[k][2]; }
    const g = power * (.34 + .66 * Math.exp(-far / 2800)); this.gain = [g * 3.2 * near, g * 2.6 / (1 + (far / 6000) ** 1.5), g * 5.2]; this.fade = [.011 + far * 1.2e-5, .075 + far * 2.2e-5, .42 + far * 5e-5].map(s => Math.exp(-1 / (s * SR))); this.hum = g * .85 * Math.exp(-far / 1500); this.humFade = Math.exp(-1 / (.55 * SR)); this.phase = 0;
    this.f[0].set(design.lp2(clamp(11000 * Math.exp(-far / 1500), 900, 11000))); this.f[1].set(design.lp2(clamp(11000 * Math.exp(-far / 1500), 900, 11000))); for (const k of [2, 3]) this.f[k].set(design.lp2(clamp(1500 * Math.exp(-far / 4500), 320, 1500))); for (const q of this.f) q.reset();
    this.e.fill(0); this.low.fill(0); this.t = 0; this.i = 0; this.end = this.at[this.n - 1] + 3.5 * SR; this.on = true;
  }
  add(noise: Float32Array[], l: Float32Array, r: Float32Array, deep: Float32Array) {
    const { e, fade, gain, y, low } = this, [c0, b0, r0] = fade, ease = 1 / (.045 * SR), start = tearEnd(this.at, this.a, this.n); let hum = this.hum, p = this.phase;
    for (let j = 0; j < FRAME; j++) {
      while (this.i < this.n && this.at[this.i] <= this.t + j) { const a = this.a[this.i], q = this.pan[this.i], L = a * Math.sqrt(.5 * (1 - q)), R = a * Math.sqrt(.5 * (1 + q)); e[0] += L; e[1] += R; e[2] += L * .8; e[3] += R * .8; e[4] += L * .45; e[5] += R * .45; this.i++; }
      e[0] *= c0; e[1] *= c0; e[2] *= b0; e[3] *= b0; e[4] *= r0; e[5] *= r0; low[0] += (e[4] - low[0]) * ease; low[1] += (e[5] - low[1]) * ease; const a = noise[0][j], b = noise[1][j], m = noise[2][j];
      y[0][j] = a * e[0]; y[1][j] = b * e[1]; y[2][j] = b * e[2]; y[3][j] = m * e[3]; y[4][j] = m * low[0]; y[5][j] = a * low[1]; let h = 0; if (hum > 1e-4 && this.t + j >= start) { p += (34 + 52 * hum / (this.hum + .35)) / SR; h = Math.sin(2 * Math.PI * p) * hum; hum *= this.humFade; } deep[j] += h; l[j] += h * .7; r[j] += h * .7;
    }
    this.hum = hum; this.phase = p % 1; this.t += FRAME; for (let k = 0; k < 6; k++) this.f[k].run(y[k], y[k], FRAME);
    for (let j = 0; j < FRAME; j++) { const a = y[4][j] * gain[2], b = y[5][j] * gain[2]; l[j] += y[0][j] * gain[0] + y[2][j] * gain[1] + a; r[j] += y[1][j] * gain[0] + y[3][j] * gain[1] + b; deep[j] += .5 * (a + b); }
    if (this.t > this.end) this.on = false;
  }
}
/** When the strongest clap comes, samples: the blow comes with it. */
const tearEnd = (at: Float64Array, a: Float32Array, n: number) => { let k = 0; for (let i = 1; i < n; i++) if (a[i] > a[k]) k = i; return at[k]; };

/** How loud the thunder may get against everything else: the ear shuts itself, so engine, road and rain step back by this part when it is loudest. */
const BACK = .60;

export class Thunder {
  /** what is left of everything else, at the start and at the end of the frame */ duck0 = 1; duck1 = 1; private loud = 0;
  /** what a listener in the open hears; what is left of it in the cabin */ readonly left = F(); readonly right = F(); readonly inL = F(); readonly inR = F();
  private rolls = [new Roll(), new Roll(), new Roll()]; private r = new Rand(911); private noise = [F(), F(), F()]; private deep = F(); private dull = [new Biquad(design.lp2(900)), new Biquad(design.lp2(900))];
  clear() { this.duck0 = this.duck1 = 1; this.loud = 0; for (const q of this.rolls) q.on = false; for (const b of this.dull) b.reset(); }
  /** power 0 … 1; side −1 left … 1 right; far = metres to the flash. The thunder begins now. */
  strike(power: number, side: number, far: number) { if (!(power > 0)) return; const q = this.rolls.find(q => !q.on) ?? this.rolls.reduce((a, b) => a.left < b.left ? a : b); q.start(clip01(power * .9) , clamp(side, -1, 1), clamp(far, 50, 12000), this.r); }
  /** One frame; false = silence. */
  frame(): boolean {
    this.duck0 = this.duck1; if (!this.rolls.some(q => q.on)) { this.loud = 0; this.duck1 = 1; return false; } const { left, right, inL, inR, deep, noise, r } = this; left.fill(0); right.fill(0); deep.fill(0); for (const n of noise) for (let i = 0; i < FRAME; i++) n[i] = r.next() * 2 - 1;
    for (const q of this.rolls) if (q.on) q.add(noise, left, right, deep); let e = 0; for (let i = 0; i < FRAME; i++) { left[i] = tanh(left[i] * OUT); right[i] = tanh(right[i] * OUT); e += left[i] * left[i] + right[i] * right[i]; } e = Math.sqrt(e / (2 * FRAME)); this.loud += (e - this.loud) * (e > this.loud ? .35 : .012); this.duck1 = 1 - BACK * clip01(this.loud / .36); this.dull[0].run(left, inL, FRAME); this.dull[1].run(right, inR, FRAME); for (let i = 0; i < FRAME; i++) { const d = tanh(deep[i] * PUSH); inL[i] = inL[i] * IN + d * .5; inR[i] = inR[i] * IN + d * .5; } return true;
  }
}
