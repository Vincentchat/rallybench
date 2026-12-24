/**
 * An online race for two on the screen: the room, the menu during the race, the result. So far only the address leads here (?race=ABC234, docs/race.md); the page "Online" gets its entry with a later step of PLAN.md.
 * The pages ask the race (RoomDesk) for its state with every picture and write only what has changed.
 */
import type { RaceView } from '../../game/online';
import type { Contact } from '../../net/contact';
import type { LinkState } from '../../net/link';
import type { HudState, RunResult } from '../../types';
import { h } from '../dom';
import { nameOf } from '../duel';
import { EntryForm } from '../entry';
import { clock, delta, distance, speed } from '../format';
import { Menu, bar, button, gap, go, pick, word, type Desk, type Page } from './kit';

/** The race of this page as the interface needs it (src/app/room.ts). */
export interface RoomDesk {
  /** code of the room, and the address for the friend */ readonly code: string; readonly address: string; readonly link: LinkState; /** 0 = has opened the room, number 84 */ readonly side: number;
  readonly state: 'lobby' | 'go' | 'race' | 'over'; readonly view: RaceView; /** the page of the other one: how far it is with loading, 0 … 1 */ readonly far: number; readonly name: string;
  /** nobody has looked at this page and somebody else wanted to drive: it has given up its place */ readonly away: boolean; /** take a place again */ back(): void;
  /** the own page is so far */ loads(part: number): void; called(name: string): void; ready(on: boolean): void; /** may the cars touch each other */ touch(c: Contact): void; /** out of the race, back to the room */ lobby(): void; /** back to the game for one */ leave(): void;
}
/** Start numbers by side, the same as on the cars (src/render/paint.ts). */
const NUMBERS = [84, 17];
const put = (e: Node, t: string) => { if (e.textContent !== t) e.textContent = t; };
/** From both have said yes to the countdown nobody can be asked any more. */
const begun = (R: RoomDesk) => R.state === 'go' || R.state === 'race';
const who = (R: RoomDesk) => R.view.name || R.name || 'Player 2';

/** The two in their lines, the own one is yellow; say = what stands at the right end. */
function drivers(d: Desk, R: RoomDesk) {
  const rows = NUMBERS.map(n => { const name = h('span', 'who'), is = h('span'); return { name, is, el: h('div', 'line', h('span', 'no', String(n)), name, is) }; });
  return { rows: rows.map(r => r.el), paint(mine: string, his: string, name: string) { const k = R.side ? 1 : 0, a = rows[k], b = rows[1 - k]; a.el.classList.add('me'); b.el.classList.remove('me'); put(a.name, d.driver.name); put(a.is, mine); put(b.name, name); put(b.is, his); } };
}

export function roomPage(d: Desk, R: RoomDesk, settings: () => void): Page {
  const m = new Menu(d, 'room', { title: 'Online', root: true, cls: 'finish' }), two = drivers(d, R), title = h('h2'), yes = go('Ready'), label = yes.querySelector('span')!, copy = button('Copy link', 'copy'), copied = copy.querySelector('span')!; let was = '';
  const contact = pick(() => [['auto', `Auto, ${R.view.fit ? 'on' : 'off'}`], ['on', 'On'], ['off', 'Off']] as const, () => R.view.choice, c => R.touch(c));
  m.spot(yes, { ok: () => { const v = R.view; if (R.away) R.back(); else if (v.other) location.reload(); else if (v.me || d.test || d.driver.entered) R.ready(!v.me); else d.open(new EntryForm(d, true, () => { d.close(); R.ready(true); })); } });
  m.spot(copy, { ok: () => { (navigator.clipboard?.writeText(R.address) ?? Promise.reject()).then(() => put(copied, 'Copied'), () => put(copied, 'Not allowed')); setTimeout(() => put(copied, 'Copy link'), 1600); } });
  m.main.append(gap(), h('div', 'panel results', title, h('div', 'lines', ...two.rows, m.line('Contact', contact), m.line('Room', word(() => R.code)))), bar(m.spot(button('Leave', 'exit'), { ok: () => R.leave() }), m.spot(button('Settings', 'gear'), { ok: settings }), copy, gap(), yes)); m.first = yes; m.tips({ back: '' });
  const head = (v: RaceView) => R.away ? 'Your place has gone to somebody else' : R.link === 'full' ? 'This room is full' : R.link === 'off' ? 'No connection to the server' : v.other ? `${who(R)} has another version` : begun(R) ? 'Here we go' : v.there === 'nobody' ? 'Send the link to a friend' : v.there === 'loading' ? `${who(R)} is loading` : v.me ? `Waiting for ${who(R)}` : v.ready ? `${who(R)} is ready` : 'Ready?';
  m.tick = () => {
    const v = R.view, k = v.choice + v.fit + R.code; put(title, head(v)); put(label, R.away ? 'Come back' : v.other ? 'Load again' : v.me ? 'Not yet' : 'Ready');
    two.paint(v.me || begun(R) ? 'Ready' : '', v.there === 'nobody' ? '' : v.there === 'loading' ? `${Math.floor(R.far * 100)} %` : v.ready || begun(R) ? 'Ready' : '', v.there === 'nobody' ? 'Nobody yet' : who(R)); if (k !== was) { was = k; m.paint(); } return false;
  };
  m.tick(); return m;
}

/** The race does not wait: only the hands are off the wheel. */
export function heldPage(d: Desk, R: RoomDesk, s: HudState, on: { resume(): void; settings(): void }): Page {
  const m = new Menu(d, 'pause', { cls: 'held' }), say = h('p'); m.leave = on.resume; m.wrap = true;
  m.main.append(h('h2', '', 'Still racing'), say, h('div', 'stack', m.spot(button('Resume', 'play'), { ok: on.resume }), m.spot(button('Settings', 'gear'), { ok: on.settings }), m.spot(button('Leave race', 'exit'), { ok: () => R.lobby() })));   // no key hints: they would lie over the speed
  m.tick = () => { const v = R.view; put(say, v.left ? `${nameOf(v)} has left` : `${v.gap === null ? '' : delta(v.gap) + ' s \u00a0•\u00a0 '}${distance(s.toGo, d.settings.units)} to go`); return false; }; m.tick(); return m;
}

export function duelPage(d: Desk, R: RoomDesk, s: HudState, on: { replay(): void }): Page {
  const r: RunResult = s.result!, units = d.settings.units, m = new Menu(d, 'finish', { title: d.stage.name }), two = drivers(d, R), title = h('h2'), diff = h('b'), again = go('Again', 'again'), label = again.querySelector('span')!; let seen: RaceView['result'] | undefined;
  m.el.append(h('div', 'score', clock(r.time, 2, true), h('div', '', r.penalties ? h('b', '', `+${r.penalties.toFixed(0)} s penalties`) : null, diff)));
  const rows = [...r.splits.map((_, i) => 'Split ' + (i + 1)), 'Top speed'].map(t => { const a = h('span'), b = h('span', 'diff'); return { a, b, el: h('div', 'line', h('span', '', t), a, b) }; }); r.splits.forEach((t, i) => put(rows[i].a, clock(t, 2, true))); put(rows.at(-1)!.a, `${speed(r.topSpeed, units)} ${units}`);
  m.spot(again, { ok: () => R.ready(!R.view.me) }); m.main.append(gap(), h('div', 'panel results', title, h('div', 'lines', ...two.rows, ...rows.map(q => q.el))), bar(gap(), m.spot(button('Leave', 'exit'), { ok: () => R.leave() }), m.spot(button('Room'), { ok: () => R.lobby() }), m.spot(button('Replay', 'film'), { ok: on.replay }), again)); m.first = again; m.tips({ back: '' });
  m.tick = () => {
    const v = R.view, q = v.result, name = nameOf(v), gone = v.there === 'nobody', next = v.name && v.name !== name ? v.name : name;
    if (q !== seen) { seen = q; const by = q ? (Math.floor(q.time * 100 + 1e-6) - Math.floor(r.time * 100 + 1e-6)) / 100 : 0; diff.hidden = !q; if (q) { put(m.mark, by > 0 ? '1st' : by ? '2nd' : 'Dead heat'); put(diff, by ? `${Math.abs(by).toFixed(2)} s ${by > 0 ? 'ahead' : 'behind'}` : 'The same time'); r.splits.forEach((t, i) => { const h = q.splits[i]; if (h === undefined) return; put(rows[i].b, delta(t - h)); rows[i].b.classList.toggle('fast', t < h); }); } }
    two.paint(clock(r.time, 2, true), q ? clock(q.time, 2, true) : v.left ? 'has left' : 'still driving', name); put(label, v.me ? 'Not yet' : 'Again'); put(title, begun(R) ? 'Here we go' : gone ? `${name} has left` : v.me ? `Waiting for ${next}` : v.ready ? `${next} wants to race again` : 'Race again?'); return false;
  };
  m.tick(); return m;
}
