/**
 * An online race on the screen: the page where a code is written, the room, the menu during the race, the result (docs/race.md).
 * The pages ask the room (RoomDesk) for its state with every picture and write only what has changed.
 */
import { LEVELS, nth, type Level } from '../../game/race';
import { SKIES, type Sky } from '../../game/stage';
import type { Done } from '../../net/referee';
import type { Choice, Seat } from '../../net/room';
import type { WireState } from '../../net/wire';
import type { HudState, RunResult } from '../../types';
import { STAGES, inLight, stageOf } from '../../world/stages';
import { h } from '../dom';
import { CodeForm, EntryForm } from '../entry';
import { clock, delta, distance } from '../format';
import { plate } from '../place';
import { Menu, bar, button, gap, go, pick, word, type Desk, type Page } from './kit';
import { isOn } from './plan';
import { times } from './race';

/** The room of this page as the interface needs it (src/app/room.ts). */
export interface RoomDesk {
  /** code of the room, and the address for friends */ readonly code: string; readonly address: string; readonly link: WireState; /** all seats are taken: who sits there, and how many wait in front of this page */ readonly full: { names: string[]; racing: boolean; ahead: number } | null;
  readonly state: 'lobby' | 'go' | 'race' | 'over'; /** everybody in the room, in the order of the seats, computer drivers as well */ readonly seats: readonly Seat[]; /** this page has said that it is ready */ readonly ready: boolean; /** the others drive, and this page does not */ readonly racing: boolean;
  /** this page chooses for everybody; what is chosen; this page shows that stage */ readonly host: boolean; readonly choice: Readonly<Choice>; choose(p: Partial<Choice>): void; readonly same: boolean;
  /** the result as far as it is known, the first one in front; the race is over for everybody; nothing is heard from the referee */ readonly table: readonly (Done & { name: string; me: boolean })[]; readonly ended: boolean; readonly silent: boolean;
  /** take a place again */ back(): void; /** the own page is so far */ loads(part: number): void; called(name: string): void; ask(ready: boolean): void; /** out of the race, back to the room */ lobby(): void; /** out of the room, back to the main menu */ leave(): void;
}
const put = (e: Node, t: string) => { if (e.textContent !== t) e.textContent = t; };
/** From the moment when all have said yes nobody can be asked any more. */
const begun = (R: RoomDesk) => R.state === 'go' || R.state === 'race';
const nameIn = (q: Seat, d: Desk) => q.bot ? 'Bot' : q.me ? d.driver.name : q.name || `Player ${q.id + 1}`;
/** The other people, without those whose line is cut. */
const people = (R: RoomDesk) => R.seats.filter(q => !q.me && !q.bot && q.state !== 'away');
/** One of them by his name, more of them by their number. */
const named = (L: readonly Seat[], d: Desk, one: string, more: string) => L.length === 1 ? `${nameIn(L[0], d)} ${one}` : `${L.length} ${more}`, waitFor = (L: readonly Seat[], d: Desk) => `Waiting for ${L.length === 1 ? nameIn(L[0], d) : `${L.length} others`}`;

/** Everybody in a line of his own, the own one is yellow. say = what stands at the right end. */
function drivers(d: Desk, R: RoomDesk, say: (q: Seat) => string) {
  const el = h('div', 'lines'); let was = ''; return { el, paint() { const L = R.seats.map(q => [q, nameIn(q, d), say(q)] as const), k = JSON.stringify(L.map(([q, n, t]) => [q.id, n, t, q.me])); if (k === was) return; was = k; el.replaceChildren(...L.map(([q, name, t]) => h('div', 'line' + (q.me ? ' me' : ''), plate(q.id), h('span', 'who', name), h('span', '', t)))); } };
}
const STATE = { here: '', ready: 'Ready', races: 'Racing', over: 'Finished', away: 'Away', other: 'Other version' };

/** Six signs, and the room opens. */
export const joinPage = (d: Desk): Page => new CodeForm(d, code => d.visit(code));

export function roomPage(d: Desk, R: RoomDesk, settings: () => void): Page {
  const m = new Menu(d, 'room', { title: 'Online', root: true, cls: 'finish' }), all = drivers(d, R, q => q.bot ? LEVELS[R.choice.level].name : q.state === 'loads' ? `${Math.floor(q.far * 100)} %` : STATE[q.state] || (q.host ? 'Host' : '')), title = h('h2'), yes = go('Ready'), label = yes.querySelector('span')!, copy = button('Copy link', 'copy'), copied = copy.querySelector('span')!; let was = '';
  /** Only the host has something to choose. The others see the same lines, without arrows. */
  const line = <K extends keyof Choice>(name: string, k: K, options: () => (readonly [Choice[K], string])[]) => m.line(name, pick(() => { const a = options(); return R.host && !begun(R) ? a : a.filter(o => o[0] === R.choice[k]); }, () => R.choice[k], v => R.choose({ [k]: v } as Partial<Choice>)));
  const chosen = h('div', 'lines', line('Stage', 'stage', () => Object.values(STAGES).filter(q => isOn(q) || q.id === R.choice.stage).map(q => [q.id, q.name])), line('Time', 'light', () => times(stageOf(R.choice.stage))), line('Weather', 'sky', () => Object.entries(SKIES).map(([k, v]) => [k as Sky, v.name])), line('Contact', 'contact', () => [['on', 'On'], ['off', 'Off']]), line('Bots', 'bots', () => Array.from({ length: 8 }, (_, n) => [n, n ? String(n) : 'None'] as const)), line('Level', 'level', () => Object.entries(LEVELS).map(([k, v]) => [k as Level, v.name] as const)), m.line('Code', word(() => R.code)));
  const away = () => R.link === 'away', other = () => R.seats.some(q => q.me && q.state === 'other'), alone = () => R.seats.length < 2, can = () => away() || other() || (R.link === 'seated' && R.same && !begun(R) && !alone());
  m.spot(yes, { nav: n => { if (n !== 'left') return false; m.focus(copy); return true; }, ok: () => { if (!can()) return; if (away()) R.back(); else if (other()) location.reload(); else if (R.ready || d.test || d.driver.entered) R.ask(!R.ready); else d.open(new EntryForm(d, true, () => { d.close(); R.ask(true); })); } });
  m.spot(copy, { ok: () => { (navigator.clipboard?.writeText(R.address) ?? Promise.reject()).then(() => put(copied, 'Copied'), () => put(copied, 'Not allowed')); setTimeout(() => put(copied, 'Copy link'), 1600); } });
  m.main.append(gap(), h('div', 'pair', h('div', 'panel results', title, all.el), h('div', 'panel results', chosen)), bar(m.spot(button('Leave', 'exit'), { ok: () => R.leave() }), m.spot(button('Settings', 'gear'), { ok: settings }), copy, gap(), yes)); m.first = yes; m.tips({ back: '' });
  const head = () => {
    if (away()) return 'Your place has gone to somebody else'; if (R.link === 'full') return R.full?.ahead ? `This room is full, ${R.full.ahead} wait before you` : 'This room is full, you wait in line'; if (R.link === 'busy') return 'The server is full, please wait'; if (R.link === 'off') return 'No connection to the server'; if (R.link === 'opening') return 'Looking for the room'; if (other()) return 'The server has another version'; if (begun(R)) return 'Here we go';
    const L = people(R), late = L.filter(q => q.state === 'loads'), yet = L.filter(q => q.state !== 'ready'), go = L.filter(q => q.state === 'ready'); return !R.same ? 'The stage is loading' : R.racing ? 'The others are racing' : alone() ? 'Send the link to a friend' : late.length ? named(late, d, 'is loading', 'are loading') : R.ready && yet.length ? waitFor(yet, d) : go.length ? named(go, d, 'is ready', 'are ready') : 'Ready?';
  };
  m.tick = () => {
    const k = JSON.stringify([R.choice, R.host, R.code, begun(R)]); put(title, head()); put(label, away() ? 'Come back' : other() ? 'Load again' : R.ready ? 'Not yet' : 'Ready'); if (yes.disabled === can()) yes.disabled = !can(); all.paint(); if (k !== was) { was = k; m.paint(); } return false;
  };
  m.tick(); return m;
}

/** The race does not wait: only the hands are off the wheel. */
export function heldPage(d: Desk, R: RoomDesk, s: HudState, on: { resume(): void; settings(): void }): Page {
  const m = new Menu(d, 'pause', { cls: 'held' }), say = h('p'); m.leave = on.resume; m.wrap = true;
  m.main.append(h('h2', '', 'Still racing'), say, h('div', 'stack', m.spot(button('Resume', 'play'), { ok: on.resume }), m.spot(button('Settings', 'gear'), { ok: on.settings }), m.spot(button('Leave race', 'exit'), { ok: () => R.lobby() })));   // no key hints: they would lie over the speed
  m.tick = () => { const r = s.race; put(say, R.silent ? 'No signal from the server' : `${r ? `${nth(r.place)} of ${r.of} \u00a0•\u00a0 ` : ''}${distance(s.toGo, d.settings.units)} to go`); return false; }; m.tick(); return m;
}

/** Everybody of this race. Those who still drive are filled in as they arrive, and the race can go into the next round as soon as all want it. */
export function overPage(d: Desk, R: RoomDesk, s: HudState, on: { replay(): void }): Page {
  const r: RunResult = s.result!, m = new Menu(d, 'finish', { title: d.stage.name }), title = h('h2'), time = h('span'), fines = h('b'), list = h('div', 'lines'), again = go('Again', 'again'), label = again.querySelector('span')!; let was = '';
  m.el.append(h('div', 'score', time, h('div', '', fines))); m.spot(again, { ok: () => { if (R.same) R.ask(!R.ready); else R.lobby(); } }); m.main.append(gap(), h('div', 'panel results', title, list), bar(gap(), m.spot(button('Leave', 'exit'), { ok: () => R.leave() }), m.spot(button('Room'), { ok: () => R.lobby() }), m.spot(button('Replay', 'film'), { ok: on.replay }), again)); m.first = again; m.tips({ back: '' });
  const paint = () => {
    const T = R.table, k = JSON.stringify([T, R.ended, d.driver.name]); if (k === was) return; was = k; const me = T.find(q => q.me), first = T.find(q => q.time !== null)?.time ?? null, pen = me?.time != null ? me.pen : r.penalties; put(time, R.ended && me?.time === null ? 'Not there' : clock(me?.time ?? r.time, 2, true)); fines.hidden = !(pen > 0); put(fines, `+${pen.toFixed(0)} s penalties`); put(m.mark, me?.time != null ? nth(T.indexOf(me) + 1) : '');
    list.replaceChildren(...T.map((q, i) => h('div', 'line' + (q.me ? ' me' : ''), h('span', 'no', q.time === null ? '' : String(i + 1)), plate(q.id), h('span', 'who', q.me ? d.driver.name : q.name), h('span', '', q.time === null ? R.ended ? 'not there' : 'on the way' : q.time === first ? clock(q.time, 2, true) : delta(q.time - first!))))); (list.querySelector('.me') as HTMLElement | null)?.scrollIntoView({ block: 'nearest' });
  };
  m.tick = () => {
    paint(); const L = people(R), yet = L.filter(q => q.state !== 'ready'), wants = L.filter(q => q.state === 'ready'), alone = R.seats.length < 2, can = R.link === 'seated' && !begun(R) && (!R.same || !alone); put(label, !R.same ? 'Next race' : R.ready ? 'Not yet' : 'Again'); if (again.disabled === can) again.disabled = !can;
    put(title, begun(R) ? 'Here we go' : R.link !== 'seated' ? 'No connection to the server' : !R.same ? `Next: ${inLight(stageOf(R.choice.stage), R.choice.light).name}` : alone ? 'The others have left' : R.ready && yet.length ? waitFor(yet, d) : wants.length ? named(wants, d, 'wants to race again', 'want to race again') : 'Race again?'); return false;
  };
  m.tick(); return m;
}
