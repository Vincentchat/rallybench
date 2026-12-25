/** How the others of a race look on the instruments: the line below the clock with the place and the seconds to the one in front and to the one behind, below it the seconds that are left when the first one is at the finish, and the colours and numbers of the cars. */
import { LIVERIES } from '../game/liveries';
import type { HudState } from '../types';
import { Flag, Txt, h } from './dom';
import { delta } from './format';

/** The livery of a seat. */
export const coat = (seat: number) => LIVERIES[seat % LIVERIES.length];
/** A small number plate in the colours of this car. */
export function plate(seat: number): HTMLElement { const q = coat(seat), e = h('i', 'plate', String(q.number)), [r, g, b] = [1, 3, 5].map(k => parseInt(q.body.slice(k, k + 2), 16)); e.style.background = q.body; e.style.color = .3 * r + .59 * g + .11 * b > 110 ? '#14130f' : '#fbf4e4'; return e; }

export class PlaceLine {
  readonly el = h('div', 'rival places'); /** the countdown, a line of its own */ readonly end = h('div', 'rival limit'); private ends = new Flag(this.end, 'on'); private left = new Txt(); private place = new Txt(); private of = new Txt(); private ahead = new Txt(); private behind = new Txt(); private say = new Txt();
  constructor() { for (const [cls, t] of [['p', this.place], ['of', this.of], ['d', this.ahead], ['d less', this.behind], ['say', this.say]] as const) { const e = h('span', cls); e.append(t.node); this.el.append(e); } const e = h('span', 'p'); e.append(this.left.node); this.end.append(e, h('span', 'of', 's left')); }
  /** Yellow and + = the one in front is so far away, green and − = the one behind. */
  update(r: NonNullable<HudState['race']>) { this.place.set(String(r.place)); this.of.set('/ ' + r.of); this.ahead.set(r.ahead === null ? '' : delta(r.ahead, 1)); this.behind.set(r.behind === null ? '' : delta(-r.behind, 1)); this.say.set(r.silent ? 'no signal' : ''); const s = r.left ?? null; this.ends.set(s !== null); if (s !== null) this.left.set(String(Math.ceil(s))); }
}
