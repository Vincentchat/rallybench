/** F10, Driving: which car is driven, and its numbers.
 *
 * It changes the numbers of the running car and lets it go on from the same place; with another car the stage begins again. After a reload everything is as players have it: Arcade, with the numbers of params.ts. These come back too when the game changes between its cars. The arcade modes have pages of their own. */
import type { Game } from '../game/game';
import { askFor, carFor, type Driving } from '../types';
import { h } from '../ui/dom';
import { kindName } from '../ui/results';
import { FIELDS, GROUPS, Handling, fits, type Field } from './handling';
import { button, copy, sheet, slider, tabs, textBox, type Frame, type Page, type Paint, type PanelHooks } from './kit';

/** The cars of the game. Players have the first one. */
const KINDS: [Driving, string][] = [
  ['arcade', 'What players get. Easy, with weight: brake into the bend and it turns.'],
  ['boost', 'Arcade, and a push out of every bend you braked into.'],
  ['ultra', 'Drifts at 200 km/h, nitro, and it never spins.'],
  ['normal', 'A real rally car with a hand that helps to catch a slide.'],
  ['simulation', 'The same road, 370 hp and nobody who helps.'],
];

/** The steering help is a setting and no number of the car, it only looks like the others. */
const HELP: Field = { at: [], title: 'Steering help', unit: '%', min: 0, max: 100, step: 10, help: 'How much the hand helps to catch a slide. Runs still count.' };

export function drivingPage(on: PanelHooks, menu: Frame): Page & { follow(): void } {
  const refresh: Paint = [], handling = () => { const g = game; return new Handling(g.body.p, g.driver.hands, () => g.driving, g.driver.ultra.a, g.driver.arcade.a); }; let game = on.game(), H = handling();
  let tab = 0, seen: Game['driving'] | '' = '';
  const row = (f: Field, get: () => number, set: (x: number) => void, changed: () => boolean) => slider(refresh, f, { get, set: x => { set(x); paint(); }, changed, hidden: () => !fits(f, game.driving) });

  const bar = tabs(GROUPS.map(g => g.name), 'dev', 'dev-tabs', i => show(i));
  const pages = GROUPS.map((g, i) => {
    const el = sheet('dev', i, g.hint);
    if (g.name === 'Assist') el.append(row(HELP, () => Math.round(on.settings().steeringHelp * 100), x => on.change({ ...on.settings(), steeringHelp: Math.min(100, Math.max(0, Math.round(x / 10) * 10)) / 100 }), () => false));
    el.append(...g.fields.map(f => row(f, () => H.get(f), x => H.set(f, x), () => H.changed(f)))); return el;
  });
  const kinds = KINDS.map(([d]) => { const b = button('', kindName(d), () => choose(d)); b.dataset.kind = d; return b; }), about = h('p', 'about'), cars = h('div', 'dev-kinds', ...kinds); cars.setAttribute('role', 'group'); cars.setAttribute('aria-label', 'Driving type');
  const state = h('p', 'state'), json = textBox('Changed numbers'), again = button('', 'Restart stage', () => { const drive = menu.paused() || game.phase === 'pause'; menu.hide(); if (drive) game.restart(); }); state.setAttribute('role', 'status');
  const resetPage = button('', '', () => { H.reset(GROUPS[tab].fields); paint(); }), resetAll = button('', 'Reset all', () => { H.reset(); paint(); }), list = h('div', 'dev-body', ...pages);
  // only numbers of params.ts: the steering help is a setting of the player
  const el = h('div', 'dev-page', cars, about, bar.bar, list, h('footer', '', state, json, h('div', '', resetPage, resetAll, button('', 'Copy JSON', async () => { state.textContent = await copy(JSON.stringify(H.changes, null, 2), json, 'Copied. The names are those in src/physics/params.ts.'); }))));

  function paint() {
    for (const b of kinds) b.setAttribute('aria-pressed', String(b.dataset.kind === game.driving)); about.textContent = KINDS.find(q => q[0] === game.driving)![1] + (game.phase === 'menu' ? '' : ' Another one starts the stage again.');
    for (const f of refresh) f(); game.tuned = H.tuned; const n = FIELDS.filter(f => H.changed(f)).length; json.hidden = true; again.hidden = game.phase !== 'pause' || on.flying();
    state.textContent = n ? `${n} changed. Times do not count until you reset and restart. Reload clears all.` : kindName(game.driving) + ' car. Times count.'; state.classList.toggle('on', n > 0);
    resetPage.textContent = 'Reset ' + GROUPS[tab].name; resetPage.disabled = !GROUPS[tab].fields.some(f => H.changed(f)); resetAll.disabled = !n; GROUPS.forEach((g, i) => { bar.all[i].hidden = !fits(g, game.driving); bar.all[i].classList.toggle('changed', g.fields.some(f => H.changed(f))); });
  }
  /** In the menu the other car stands there at once. On a stage it begins again with it. */
  function choose(d: Driving) {
    if (d === carFor(on.settings()) || on.flying()) return; const drives = game.phase !== 'menu'; on.change({ ...on.settings(), ...askFor(d) }); if (!drives) return show(tab); menu.hide(); game.restart();
  }
  /** Another mode has other pages and begins with the first of them. */
  function show(i: number) { if (seen !== game.driving) { seen = game.driving; i = GROUPS.findIndex(g => fits(g, game.driving)); } tab = i; bar.mark(i); pages.forEach((p, k) => { p.hidden = k !== i; }); list.scrollTop = 0; paint(); }

  /** Another stage, another game: the numbers that were changed go along. */
  function follow() { const old = H, same = game.driving === on.game().driving; if (game === on.game()) return; game = on.game(); H = handling(); if (same) for (const f of FIELDS) if (old.changed(f)) H.set(f, old.get(f)); game.tuned = H.tuned; }

  return { name: 'Driving', el, actions: [again], open: () => show(tab), close() {}, paint, first: () => bar.all[tab], follow };
}
