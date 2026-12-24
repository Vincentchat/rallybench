/** The one who drives against us in an online race: how the interface calls him, and the line below the clock that says how far away he is. */
import type { RaceView } from '../game/online';
import { Flag, Txt, h } from './dom';
import { delta } from './format';

/** The one of the last race, else the one who is in the room now. */
export const nameOf = (v: RaceView) => v.rival || v.name || 'Player 2';

export class RaceLine {
  readonly el = h('div', 'rival'); private gap = new Txt(); private who = new Txt(); private say = new Txt(); private fast = new Flag(this.el, 'fast');
  constructor() { for (const [cls, t] of [['d', this.gap], ['n', this.who], ['say', this.say]] as const) { const e = h('span', cls); e.append(t.node); this.el.append(e); } }
  /** Yellow and + = he is ahead, green and − = he is behind. */
  update(v: RaceView) { const g = v.left ? null : v.gap; this.gap.set(g === null ? '' : delta(g)); this.fast.set((g ?? 0) < 0); this.who.set(nameOf(v) + (v.fines && !v.left ? ` +${v.fines.toFixed(0)} s` : '')); this.say.set(v.left ? 'has left' : v.silent ? 'no signal' : ''); }
}
