/** Main menu, rally cup, single race and time attack: everything between the start of the game and the start line. */
import { LEVELS, newRace, type Level } from '../../game/race';
import { skiesOf, skyOn } from '../../game/stage';
import { TOP, placeOf, type Board } from '../../net/rules';
import { carFor } from '../../types';
import { CUPS, stagesOf } from '../../world/cups';
import { LIGHTS, type LightId } from '../../world/lights';
import { forRace, inLight, type Stage } from '../../world/stages';
import { h } from '../dom';
import { clock, distance } from '../format';
import { slowGpuNote } from '../pages';
import { day, entries, otherKind } from '../results';
import { pictureOf, roadOf } from '../stages';
import { count } from '../times';
import { Menu, art, bar, go, note, pick, tile, tiles, type Desk, type Page } from './kit';
import { RIVALS, decide, isOn, planned, rivalsOn, stageOfPlan, stagesOn } from './plan';

export function mainMenu(d: Desk, to: { cup(): Page; single(): Page; attack(): Page; online(): Page; garage(): Page }): Page {
  const m = new Menu(d, 'menu', { art: 'main', root: true }); m.icons();
  const car = m.spot(h('button', 'car', 'VARG R4', h('b', '', 'Garage')), { ok: () => d.open(to.garage()) }), who = h('p', 'who'); car.type = 'button';
  const all = ([['Rally cup', 'tile-cup', to.cup], ['Single race', 'tile-single', to.single], ['Time attack', 'tile-attack', to.attack], ['Online', 'tile-online', to.online]] as const).map(([name, picture, page]) => m.spot(tile(name, art(picture)), { ok: () => d.open(page()) }));
  m.main.append(car, tiles('low', ...all)); m.first = all[0]; m.el.append(who); m.tips({ back: '' });
  m.onPaint(() => { who.replaceChildren(...[d.driver.entered && h('span', '', h('bdi', '', d.driver.name)), d.online > 0 && h('span', 'online', count(d.online) + ' online')].filter((x): x is HTMLSpanElement => !!x)); }); let told = false; m.onPaint(() => { if (d.gpu && !told) { told = true; m.el.append(slowGpuNote(d.gpu)); } }); return m;
}

const level = () => pick(Object.entries(LEVELS).map(([k, v]) => [k as Level, v.name] as const), () => planned().level, v => decide({ level: v })), rivals = (now: () => number, set: (n: number) => void) => pick(RIVALS.map(n => [n, String(n)] as const), now, set);

export function cupPage(d: Desk): Page {
  const m = new Menu(d, 'cup', { title: 'Rally cup', art: 'calm', cls: 'shaded' }); m.icons(); let n = 0;
  const row = tiles('body'), start = m.spot(go('Start cup'), { ok: () => { const c = CUPS[n], p = planned(), all = stagesOf(c, isOn); if (all.length) d.drive(newRace('cup', c.name, all.map(forRace), p.cup, p.level), 'stage'); } });
  const show = () => { const c = CUPS[n], all = stagesOf(c, isOn); m.mark.textContent = c.name; row.replaceChildren(...all.map((q, i) => { const e = h('div', 'tile', h('b', 'place', String(i + 1)), roadOf(q), h('footer', '', h('span', '', q.name), h('small', '', distance(q.finish - q.start, d.settings.units)))); e.style.backgroundImage = `url("${pictureOf(q)}")`; return e; })); start.disabled = !all.length; if (!all.length) row.append(note('All stages of this cup are switched off. You find them in Mods.')); };
  if (CUPS.length > 1) m.turn = k => { n = (n + k + CUPS.length) % CUPS.length; show(); };
  d.expect(); m.main.append(row, bar(m.box('Rivals', rivals(() => planned().cup, cup => decide({ cup }))), m.box('Level', level()), start)); m.first = start; m.onPaint(show); m.tips({ tabs: CUPS.length > 1 }); return m;
}

/** Stages beside or below each other; the one with the cursor is the chosen one. */
function stageTiles(m: Menu, d: Desk, side: (q: Stage) => string, chosen: (q: Stage) => void, ok: () => void): HTMLElement[] {
  const all = stagesOn(), now = stageOfPlan(d.stage), list = all.map(q => m.spot(tile(q.name, pictureOf(q), side(q), roadOf(q)), { enter: () => choose(q), ok })), choose = (q: Stage) => { list.forEach((e, i) => e.classList.toggle('on', all[i] === q)); if (planned().stage !== q.id) decide({ stage: q.id }); chosen(q); };
  list[all.indexOf(now)].classList.add('on'); return list;
}

/** Times of the day that this stage has. */
export const times = (q: Stage): (readonly [LightId | null, string])[] => [[null, 'Evening'], ...(q.lights ?? []).map(l => [l, LIGHTS[l].name] as const)];

/** The boxes Time and Weather. Single race and Time attack keep their choice under different names of the plan. */
const conditions = (m: Menu, d: Desk, light: 'light' | 'attackLight', sky: 'sky' | 'attackSky') => [m.box('Time', pick(() => times(stageOfPlan(d.stage)), () => inLight(stageOfPlan(d.stage), planned()[light]).light ?? null, v => decide({ [light]: v }))), m.box('Weather', pick(() => skiesOf(stageOfPlan(d.stage)), () => skyOn(planned()[sky], stageOfPlan(d.stage)), v => decide({ [sky]: v })))];

export function singlePage(d: Desk): Page {
  const m = new Menu(d, 'single', { title: 'Single race', art: 'calm', cls: 'shaded' }); m.icons();
  const start = m.spot(go('Start race'), { ok: () => { const p = planned(), q = forRace(inLight(stageOfPlan(d.stage), p.light)); d.drive(newRace('single', q.name, [q], rivalsOn(q), p.level), p.sky); } });
  d.expect(); m.main.append(tiles('body stages', ...stageTiles(m, d, q => distance(q.finish - q.start, d.settings.units), () => m.paint(), () => m.focus(start))),
    bar(...conditions(m, d, 'light', 'sky'), m.box('Rivals', rivals(() => rivalsOn(stageOfPlan(d.stage)), single => decide({ single }))), m.box('Level', level()), start)); m.first = start; m.tips(); return m;
}

export function attackPage(d: Desk): Page {
  const driving = carFor(d.settings), m = new Menu(d, 'attack', { title: 'Time attack', mark: otherKind(driving), art: 'chase' }); m.icons('attack'); let world = true, asked = 0, stage = stageOfPlan(d.stage);
  const list = h('div', 'lines'), own = h('div', 'own'), start = m.spot(go('Start'), { ok: () => { const p = planned(); d.drive(newRace('time', stage.name, [inLight(stage, p.attackLight)]), p.attackSky); } });
  const row = (n: string, who: string, t: string, me = false) => h('div', 'line' + (me ? ' me' : ''), h('span', 'no', n), h('span', 'who', h('bdi', '', who)), h('span', '', t));
  const show = (b: Board | null, calling = false) => {
    own.replaceChildren(); let me = -1;
    if (!world) { const a = d.test ? [] : entries(stage, driving); list.replaceChildren(...a.length ? a.map((e, i) => row(String(i + 1), day(e.date), clock(e.time, 2, true), !i)) : [note('No times yet.')]); }
    else if (!b) list.replaceChildren(note(calling ? 'Asking for the times' : 'The world times cannot be reached now.'));
    else if (!b.top.length) list.replaceChildren(note('Nobody stands here yet. Be the first.'));
    else { const tag = d.scores.tag(d.driver.id, d.driver.name); me = b.top.findIndex(l => l.tag === tag); list.replaceChildren(...b.top.slice(0, TOP).map((l, i) => row(String(i + 1), l.name, clock(l.time / 1000, 2, true), i === me))); const t = me < 0 ? d.scores.best(d.driver.name) : null; if (t) own.append(row(count(placeOf(b, t)), d.driver.name, clock(t / 1000, 2, true), true)); }
    list.scrollTop = 0; if (me > 6) (list.children[me] as HTMLElement).scrollIntoView({ block: 'center' });
  };
  /** Another stage may have been chosen before the answer is there: then nobody waits for it any more. */
  const ask = async () => { const n = ++asked; show(null, true); if (!world) return; await d.table(stage); if (n !== asked) return; if (d.scores.table) show(d.scores.table); const b = await d.scores.load(); if (n === asked && world) { if (b) d.scores.lost(b, d.driver.id, d.driver.name); show(b); } };
  const seg = m.tabs('seg', [[true, 'World'], [false, 'Mine']] as const, () => world, v => { world = v; void ask(); }); m.turn = k => { if (world !== k < 0) { world = k < 0; m.paint(); void ask(); } };
  const scroll = m.spot(h('div', 'table', list, own), { nav: n => { if (n !== 'up' && n !== 'down') return false; const was = list.scrollTop, line = (list.firstElementChild as HTMLElement | null)?.offsetHeight || 1; list.scrollTop += (n === 'up' ? -1 : 1) * line; return Math.abs(list.scrollTop - was) > 1; } });
  const best = (q: Stage) => { const t = d.best(q); return t ? clock(t, 2, true) : distance(q.finish - q.start, d.settings.units); }, col = tiles('column', ...stageTiles(m, d, best, q => { if (q !== stage) { stage = q; m.paint(); void ask(); } }, () => m.focus(start)));
  m.main.append(h('div', 'split', col, h('div', 'space'), h('div', 'side', h('div', 'panel', seg, scroll, m.line('Ghost', pick([[false, 'Off'], [true, 'My best']] as const, () => d.settings.ghost, v => d.change({ ...d.settings, ghost: v })))), bar(...conditions(m, d, 'attackLight', 'attackSky')), start))); m.first = start; m.tips({ tabs: true });
  const open = m.open.bind(m); m.open = () => { open(); void ask(); }; return m;
}
