/** The instruments of Ultra arcade, on top of the usual ones: the tank of nitro, the drift that is running, what was done well, all points, and the light around the picture while the nitro burns. Styles in ultra.css. */
import './ultra.css';
import type { HudState } from '../types';
import { Flag, Txt, h } from './dom';
import { hint } from './widgets';

type Now = NonNullable<HudState['ultra']>;
/** 3901 → "3,901" */
export const points = (n: number) => Math.round(n).toLocaleString('en-GB');
/** What a drift is called, by its points. */
const DRIFTS: [number, string][] = [[6000, 'Insane drift'], [3000, 'Epic drift'], [1200, 'Great drift'], [0, 'Drift']];
const nameOf = (c: Now['call']) => c.text === 'Drift' ? DRIFTS.find(d => c.points >= d[0])![1] : c.text === 'Air' ? 'Big air' : c.text === 'Close' ? 'Close!' : c.text;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export class UltraHud {
  readonly el = h('div', 'ultra'); private on = new Flag(this.el, 'on'); private drive = new Flag(this.el, 'drive'); private full = new Flag(this.el, 'full'); private burn = new Flag(this.el, 'burn');
  private fill = h('i'); private filled = -1; private cap = h('div', 'cap'); private ready = false;
  private slide = h('div', 'slide'); private slides = new Flag(this.slide, 'on'); private tilt = h('div', 'tilt'); private pts = new Txt(); private times = h('b', 'mult'); private mult = new Txt(); private deg = new Txt(); private leaned = 0; private combo = 1;
  private sum = h('div', 'sum'); private sums = new Flag(this.sum, 'on'); private all = new Txt();
  private says = [0, 1, 2].map(i => { const what = new Txt(), got = new Txt(), a = h('b'), b = h('span'), el = h('div', 'say', a, b); a.append(what.node); b.append(got.node); el.style.setProperty('--i', String(i)); return { el, what, got }; }); private seen = 0;

  constructor() {
    const big = h('b', 'pts'), deg = h('span', 'deg'), all = h('b'); big.append(this.pts.node); this.times.append(this.mult.node); deg.append(this.deg.node); all.append(this.all.node); this.tilt.append(h('div', 'line', big, this.times), deg); this.slide.append(this.tilt); this.sum.append(all, ' points'); this.keyName();
    this.el.append(h('div', 'rush'), h('div', 'nitro', this.cap, h('div', 'tank', this.fill)), this.slide, ...this.says.map(s => s.el), this.sum);
  }

  /** drive = the clock runs, go = the countdown */
  update(a: HudState['ultra'], drive: boolean, go: boolean) {
    this.on.set(!!a); if (!a) return; if (go !== this.ready) { this.ready = go; if (go) this.keyName(); }
    this.drive.set(drive); const q = Math.round(a.tank * 160) / 160; if (q !== this.filled) { this.filled = q; this.fill.style.transform = `scaleX(${q})`; } this.full.set(a.tank > .985); this.burn.set(drive && a.fire > .3);
    // the drift: the figures lean with the car
    const worth = a.points * a.combo, out = Math.abs(a.angle), on = drive && a.angle !== 0 && worth > 60; this.slides.set(on);
    if (on) {
      this.pts.set(points(Math.round(worth / 10) * 10)); this.deg.set(`${Math.round(out * 180 / Math.PI)}°`); this.mult.set(a.combo > 1 ? '×' + a.combo : ''); const t = Math.round(Math.max(-1, Math.min(1, a.angle)) * 24) / 3; if (t !== this.leaned) { this.leaned = t; this.tilt.style.transform = `rotate(${t}deg) scale(${1 + Math.min(.35, worth / 24000)})`; }
      if (a.combo > this.combo && !calm()) this.times.animate([{ transform: 'scale(2.2)' }, { transform: 'scale(1)' }], { duration: 260, easing: 'ease-out' });
    }
    this.combo = a.combo; const c = a.call; if (c.n < this.seen) this.seen = c.n; if (c.n > this.seen) { this.seen = c.n; if (drive) this.say(c); }
    this.sums.set(a.total > 0); if (a.total > 0) this.all.set(points(a.total));
  }
  /** The button may have been changed since the last start. */
  private keyName() { this.cap.replaceChildren(hint('Space', 'nitro', '@nitro')); }
  private say(c: Now['call']) {
    const s = this.says[c.n % this.says.length]; s.what.set(nameOf(c) + (c.time >= .3 ? ` ${c.time.toFixed(1)} s` : '')); s.got.set('+' + points(c.points)); const at = (y: number, k: number) => calm() ? 'translateX(-50%)' : `translate(-50%, ${y}rem) scale(${k})`;
    s.el.animate([{ opacity: 0, transform: at(-.1, 1.7) }, { opacity: 1, transform: at(0, 1), offset: .12, easing: 'linear' }, { opacity: 1, transform: at(.04, 1), offset: .68 }, { opacity: 0, transform: at(.4, .96) }], { duration: 1500, easing: 'ease-out' });
  }
}
