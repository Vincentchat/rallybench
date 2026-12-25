/** Pause and results. Behind both stands the game itself: in the pause the frozen race, blurred; after the finish the car as it comes to rest. */
import { last, nth, standOf, totals, type Line, type Race } from '../../game/race';
import { cut } from '../../net/rules';
import type { HudState, RunResult } from '../../types';
import { h } from '../dom';
import { clock, delta, speed } from '../format';
import { slowGpuNote } from '../pages';
import { asText } from '../results';
import { count, standing } from '../times';
import { plate } from '../place';
import { points } from '../ultra';
import { Menu, bar, button, gap, go, type Desk, type Page } from './kit';

const MODE = { time: 'Time attack', single: 'Single race' }, EXIT = { time: 'Exit', single: 'Exit race', cup: 'Exit cup' };

export function pausePage(d: Desk, race: Race, on: { resume(): void; settings(): void; restart(): void; menu(): void }): Page {
  const m = new Menu(d, 'pause'); m.leave = on.resume; m.wrap = true;
  m.main.append(h('h2', '', 'Paused'), h('p', '', `${d.stage.name} \u00a0•\u00a0 ${race.mode === 'cup' ? `Stage ${race.at + 1}/${race.stages.length}` : MODE[race.mode]}`), h('div', 'stack', m.spot(button('Resume', 'play'), { ok: on.resume }), m.spot(button('Restart', 'again'), { ok: on.restart }), m.spot(button('Settings', 'gear'), { ok: on.settings }),m.spot(button(EXIT[race.mode], 'exit'), { ok: on.menu })));
  if (d.gpu) m.el.append(slowGpuNote(d.gpu)); m.tips(); return m;
}

/** way = metres from start to finish; world = the run is on its way to the table of the world; arrived = asked with every picture: has one more of the others come to the finish? Then the race knows it already */
export function resultsPage(d: Desk, race: Race, s: HudState, o: { way: number; world: Promise<unknown> | null; arrived?: (() => boolean) | null }, on: { again(): void; replay(): void; next(): void; menu(): void }): Page {
  const r: RunResult = s.result ?? { time: s.time, splits: [], penalties: 0, best: false, previousBest: null, topSpeed: 0 }, q = d.stage, units = d.settings.units, cup = race.mode === 'cup', over = !cup || last(race), place = (l: Line[]) => l.find(x => x.you)?.place ?? 0; let stand: Line[] = [], all: Line[] = []; const look = () => { stand = race.mode === 'time' ? [] : standOf(race); all = cup ? totals(race) : []; return stand.length ? nth(place(cup && over ? all : stand)) : ''; };
  const m = new Menu(d, 'finish', { title: cup && over ? `${race.name} cup` : q.name, mark: look() }); if (o.arrived) m.tick = () => { if (o.arrived!()) { m.mark.textContent = look(); m.paint(); } return false; };
  const sum = cup && over ? all.find(x => x.you)?.time : undefined, tags = [sum !== undefined ? 'All stages' : r.best && (r.previousBest === null ? 'First time' : 'New best'), r.penalties > 0 && `+${r.penalties.toFixed(0)} s penalties`, r.ultra && `${points(r.points ?? 0)} points`].filter((t): t is string => !!t); m.el.append(h('div', 'score', clock(sum ?? r.time, 2, true), h('div', '', ...tags.map(t => h('b', '', t)))));

  // ---- who stands where, or what the clock has said on the way
  const panel = h('div', 'panel results'), list = h('div', 'lines'), row = (n: string, seat: number, who: string, t: string, me = false) => h('div', 'line' + (me ? ' me' : ''), h('span', 'no', n), plate(seat), h('span', 'who', who), h('span', '', t));
  const table = (l: Line[]) => { const first = l.find(x => !x.away); list.replaceChildren(...l.map(x => row(String(x.place), x.seat, x.name, x.away ? 'on the way' : x === first ? clock(x.time, 2, true) : delta(x.time - first!.time), x.you))); (list.querySelector('.me') as HTMLElement | null)?.scrollIntoView({ block: 'nearest' }); };
  if (stand.length) { let total = cup && race.at > 0; if (cup && race.at > 0) { panel.append(m.tabs('seg', [[false, 'Stage'], [true, 'Cup']] as const, () => total, v => { total = v; table(v ? all : stand); })); m.turn = k => { total = k > 0; m.paint(); table(total ? all : stand); }; } table(total ? all : stand); m.onPaint(() => table(total ? all : stand)); panel.append(list); }
  else {
    const line = (a: string, b: string, c = '', fast = false) => h('div', 'line', h('span', '', a), h('span', '', b), h('span', 'diff' + (fast ? ' fast' : ''), c)), world = line('World', ''), diff = r.previousBest === null ? null : r.time - r.previousBest;
    list.append(...r.splits.map((t, i) => { const k = s.splits[i]?.delta ?? null; return line((q.laps ? 'Lap ' : 'Split ') + (i + 1), clock(q.laps ? t - (r.splits[i - 1] ?? 0) : t, 2, true), k === null ? '' : delta(k), (k ?? 0) < 0); }), ...(q.laps && r.splits.length ? [line('Lap ' + q.laps, clock(r.time - r.penalties - r.splits.at(-1)!, 2, true))] : []), line('Finish', clock(r.time, 2, true), diff === null ? '' : delta(diff), (diff ?? 0) < 0), line('Top speed', `${speed(r.topSpeed, units)} ${units}`)); panel.append(list);
    if (o.world) { list.append(world); const say = (a: string, b = '') => { world.children[1].textContent = a; world.children[2].textContent = b; }; say('Asking'); void o.world.then(() => { const b = d.scores.table, t = cut(r.time), best = d.scores.best(d.driver.name); if (!b) return say('Sent later'); const w = standing(b, best !== null && best < t ? best : t, d.scores.tag(d.driver.id, d.driver.name)); say(`${nth(w.place)} of ${count(w.of)}`, w.first ? delta(w.first) : ''); }); }
  }

  // ---- what next
  const copy = button('Copy', 'copy'), label = copy.querySelector('span')!, again = m.spot(over && !cup ? go('Again', 'again') : button('Again', 'again'), { ok: on.again }), exit = m.spot(button('Menu', 'exit'), { ok: on.menu }), next = cup ? m.spot(go(over ? 'Finish' : 'Next stage'), { ok: over ? on.menu : on.next }) : null;
  m.spot(copy, { ok: () => { const text = asText(q, r, o.way, units, d.driver.name, stand.length ? `${nth(place(stand))} of ${stand.length}` : ''); (navigator.clipboard?.writeText(text) ?? Promise.reject()).then(() => { label.textContent = 'Copied'; }, () => { label.textContent = 'Not allowed'; }); setTimeout(() => { label.textContent = 'Copy'; }, 1600); } });
  m.main.append(gap(), panel, bar(gap(), cup && over ? null : exit, copy, m.spot(button('Replay', 'film'), { ok: on.replay }), again, next)); m.first = next ?? again; m.tips({ back: '', tabs: !!m.turn }); m.leave = () => m.focus(cup && over ? next! : exit); return m;
}
