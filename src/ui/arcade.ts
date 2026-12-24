/** The instruments of the arcade mode, on top of the usual ones: what the brake and the throttle add to the grip at this moment, a warning when the car is too fast for the bend, and with the exit boost what the brakes have saved for it. Styles in arcade.css. */
import './arcade.css';
import type { HudState } from '../types';
import { Flag, Txt, h } from './dom';
import { hint } from './widgets';

/** The bars move in steps of this: nothing is written into the page for less. */
const STEP = 1 / 80;

/** A bar that grows out of one end. */
class Bar { readonly el = h('i'); private at = -1; set(x: number) { const q = Math.round(Math.min(1, Math.max(0, x)) / STEP) * STEP; if (q !== this.at) { this.at = q; this.el.style.transform = `scaleX(${q.toFixed(4)})`; } } }

export class ArcadeHud {
  readonly el = h('div', 'arcade'); private on = new Flag(this.el, 'on'); private drive = new Flag(this.el, 'drive'); private boosts = new Flag(this.el, 'boosts'); private full = new Flag(this.el, 'full'); private burn = new Flag(this.el, 'burn'); private wide = new Flag(this.el, 'wide'); private more = new Flag(this.el, 'more'); private whip = new Flag(this.el, 'whip');
  private nose = new Bar(); private dig = new Bar(); private saved = new Bar(); private grip = new Txt(); private word = new Txt(); private cap = h('div', 'cap'); private ready = false; private with = false; private thrown = false;

  constructor() {
    const figure = h('b'), word = h('span', 'word'), left = h('div', 'half', this.nose.el), right = h('div', 'half', this.dig.el); figure.append(this.grip.node); word.append(this.word.node);
    this.el.append(h('div', 'rush'), h('div', 'weight', h('div', 'exit', this.cap, h('div', 'store', this.saved.el)), h('div', 'say-grip', word, figure), h('div', 'halves', left, right), h('div', 'names', h('span', '', 'Brake'), h('span', '', 'Throttle')))); this.keyName();
  }

  /** drive = the clock runs, go = the countdown */
  update(a: HudState['arcade'], drive: boolean, go: boolean) {
    this.on.set(!!a); if (!a) return; if (go !== this.ready) { this.ready = go; if (go) this.keyName(); }
    this.drive.set(drive); this.nose.set(a.nose); this.dig.set(a.dig);
    // a word stays until the state has really changed. Beside the road the dirt is the news, not the speed that led there
    const wide = a.wide > (this.with ? .25 : .45) && a.dirt < .5, gain = Math.round((a.grip - 1) * 100); /* only when the pull counted, so one learns when to do it */ const whip = !wide && a.whip > (this.thrown ? .25 : .5); this.with = wide; this.thrown = whip; this.whip.set(whip); this.wide.set(wide); this.more.set(!wide && gain > 3); this.word.set(wide ? 'Too fast' : whip ? 'Handbrake turn' : a.dirt > .2 ? 'Dirty tyres' : 'Grip'); this.grip.set(wide ? '' : `${gain < 0 ? '−' : '+'}${Math.abs(gain)} %`);
    const b = a.boost; this.boosts.set(!!b); if (b) { this.saved.set(b.kick > .02 ? b.kick : b.charge); this.full.set(b.charge > .15 && b.kick <= .02); } this.burn.set(drive && !!b && b.kick > .25);
  }
  /** The button may have been changed since the last start. */
  private keyName() { this.cap.replaceChildren(hint('X', 'exit boost', '@nitro')); }
}
