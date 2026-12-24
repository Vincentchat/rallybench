/** F10: which car is driven, and its numbers. app.ts leaves it out of a release (build-settings.json).
 *
 * It stops the drive, changes the numbers of the running car and lets it go on from the same place; with another car the stage begins again. After a reload everything is as players have it: Arcade, with the numbers of params.ts. These come back too when the game changes between its cars. The arcade modes have pages of their own. */
import style from './panel.css?inline';
import type { Game } from '../game/game';
import { askFor, carFor, type Driving, type Settings } from '../types';
import { h } from '../ui/dom';
import { kindName } from '../ui/results';
import { FIELDS, GROUPS, Handling, fits, type Field } from './handling';

export interface PanelHooks {
  /** the game that runs now; every stage has one of its own */
  game(): Game;
  /** false while the page loads or cannot run */
  allowed(): boolean;
  /** the menu lies over the page (true) or has gone */
  cover(on: boolean): void;
  settings(): Settings; /** for this visit, nothing is kept */ change(s: Settings): void;
}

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

const button = (cls: string, text: string, run: () => void) => { const b = h('button', cls, text); b.type = 'button'; b.onclick = run; return b; };

export function createPanel(on: PanelHooks) {
  const css = document.createElement('style'); css.textContent = style; document.head.append(css);
  const refresh: (() => void)[] = [], handling = () => { const g = game; return new Handling(g.body.p, g.driver.hands, () => g.driving, g.driver.ultra.a, g.driver.arcade.a); }; let game = on.game(), H = handling();
  let tab = 0, paused = false, seen: Game['driving'] | '' = '';

  /** Name, number, slider. The number can be typed; it counts when it is a whole valid one. */
  const row = (f: Field, get: () => number, set: (x: number) => void, changed: () => boolean) => {
    const range = h('input'), num = h('input'), box = h('div', 'dev-row', h('span', 'name', f.title), h('span', 'num', num, h('i', '', f.unit)), range, h('small', '', f.help));
    range.type = 'range'; num.type = 'number'; for (const e of [range, num]) { e.min = String(f.min); e.max = String(f.max); e.step = String(f.step); }
    range.setAttribute('aria-label', f.title); num.setAttribute('aria-label', f.title + (f.unit ? ', ' + f.unit : ''));
    const put = (x: number) => { set(x); sync(); };
    range.oninput = () => put(range.valueAsNumber); num.oninput = () => { if (num.value && num.validity.valid) put(num.valueAsNumber); }; num.onchange = () => { if (Number.isFinite(num.valueAsNumber)) put(num.valueAsNumber); num.value = String(get()); };
    refresh.push(() => { box.hidden = !fits(f, game.driving); const v = get(); range.value = String(v); if (num.valueAsNumber !== v) num.value = String(v); range.style.setProperty('--fill', (v - f.min) / (f.max - f.min) * 100 + '%'); box.classList.toggle('changed', changed()); });
    return box;
  };

  const tabs = GROUPS.map((g, i) => { const b = button('', g.name, () => show(i)); b.setAttribute('role', 'tab'); b.id = 'dev-tab-' + i; b.setAttribute('aria-controls', 'dev-page-' + i); return b; });
  const pages = GROUPS.map((g, i) => {
    const el = h('section', '', h('p', 'about', g.hint)); el.id = 'dev-page-' + i; el.setAttribute('role', 'tabpanel'); el.setAttribute('aria-labelledby', 'dev-tab-' + i);
    if (g.name === 'Assist') el.append(row(HELP, () => Math.round(on.settings().steeringHelp * 100), x => on.change({ ...on.settings(), steeringHelp: Math.min(100, Math.max(0, Math.round(x / 10) * 10)) / 100 }), () => false));
    el.append(...g.fields.map(f => row(f, () => H.get(f), x => H.set(f, x), () => H.changed(f)))); return el;
  });
  const kinds = KINDS.map(([d]) => { const b = button('', kindName(d), () => choose(d)); b.dataset.kind = d; return b; }), about = h('p', 'about'), choice = h('div', 'dev-kinds', ...kinds); choice.setAttribute('role', 'group'); choice.setAttribute('aria-label', 'Driving type');
  const state = h('p', 'state'), json = h('textarea'), again = button('', 'Restart stage', () => { const drive = paused || game.phase === 'pause'; hide(); if (drive) game.restart(); });
  state.setAttribute('role', 'status'); json.readOnly = true; json.rows = 6; json.hidden = true; json.setAttribute('aria-label', 'Changed numbers');
  const resetPage = button('', '', () => { H.reset(GROUPS[tab].fields); sync(); }), resetAll = button('', 'Reset all', () => { H.reset(); sync(); }), resume = button('main', 'Resume', () => hide());
  const close = button('close', 'F10', () => hide()); close.setAttribute('aria-label', 'Close the driving menu');
  const list = h('div', 'dev-body', ...pages), bar = h('div', 'dev-tabs', ...tabs); bar.setAttribute('role', 'tablist');
  const root = h('dialog', '', h('header', '', h('h2', '', 'Driving'), h('b', '', 'DEV'), close), choice, about, bar, list, h('footer', '', state, json, h('div', '', resetPage, resetAll, button('', 'Copy JSON', copy)), h('div', '', again, resume)));
  root.id = 'dev-handling'; root.setAttribute('aria-label', 'Driving'); document.body.append(root);

  function sync() {
    for (const b of kinds) b.setAttribute('aria-pressed', String(b.dataset.kind === game.driving)); about.textContent = KINDS.find(q => q[0] === game.driving)![1] + (game.phase === 'menu' ? '' : ' Another one starts the stage again.');
    for (const f of refresh) f(); game.tuned = H.tuned; const n = FIELDS.filter(f => H.changed(f)).length; json.hidden = true;
    state.textContent = n ? `${n} changed. Times do not count until you reset and restart. Reload clears all.` : kindName(game.driving) + ' car. Times count.'; state.classList.toggle('on', n > 0);
    resetPage.textContent = 'Reset ' + GROUPS[tab].name; resetPage.disabled = !GROUPS[tab].fields.some(f => H.changed(f)); resetAll.disabled = !n; GROUPS.forEach((g, i) => { tabs[i].hidden = !fits(g, game.driving); tabs[i].classList.toggle('changed', g.fields.some(f => H.changed(f))); });
  }
  /** In the menu the other car stands there at once. On a stage it begins again with it. */
  function choose(d: Driving) {
    if (d === carFor(on.settings())) return; const drives = game.phase !== 'menu'; on.change({ ...on.settings(), ...askFor(d) }); if (!drives) return show(tab); hide(); game.restart();
  }
  /** Another mode has other pages and begins with the first of them. */
  function show(i: number) { if (seen !== game.driving) { seen = game.driving; i = GROUPS.findIndex(g => fits(g, game.driving)); } tab = i; tabs.forEach((b, k) => { b.setAttribute('aria-selected', String(k === i)); b.tabIndex = k === i ? 0 : -1; pages[k].hidden = k !== i; }); list.scrollTop = 0; sync(); }
  async function copy() {
    const text = JSON.stringify(H.changes, null, 2);   // only numbers of params.ts: the steering help is a setting of the player
    try { await navigator.clipboard.writeText(text); state.textContent = 'Copied. The names are those in src/physics/params.ts.'; } catch { json.value = text; json.hidden = false; json.focus(); json.select(); state.textContent = 'Press Ctrl+C to copy.'; }
  }
  function open() {
    if (root.open || !on.allowed()) return; paused = game.phase === 'drive' || game.phase === 'countdown'; if (paused) game.pause();
    const drive = game.phase === 'pause'; again.hidden = !drive; resume.textContent = paused ? 'Resume' : 'Close'; on.cover(true); show(tab); root.showModal(); tabs[tab].focus({ preventScroll: true });
  }
  /** A drive that was paused before stays paused. */
  function hide() { if (!root.open) return; root.close(); on.cover(false); if (paused) game.resume(); paused = false; }

  /** Another stage, another game: the numbers that were changed go along. */
  function follow() { const old = H, same = game.driving === on.game().driving; if (game === on.game()) return; game = on.game(); H = handling(); if (same) for (const f of FIELDS) if (old.changed(f)) H.set(f, old.get(f)); game.tuned = H.tuned; }

  root.oncancel = e => { e.preventDefault(); hide(); }; root.onclick = e => { if (e.target === root && e.clientX < root.getBoundingClientRect().left) hide(); };
  addEventListener('keydown', e => {
    if (e.code === 'F10' && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) { if (root.open) hide(); else open(); } return; }
    if (!root.open) return; e.stopImmediatePropagation(); if (e.code === 'Escape') { e.preventDefault(); if (!e.repeat) hide(); return; }
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (step && (e.target as HTMLElement)?.getAttribute('role') === 'tab') { e.preventDefault(); let to = tab; do to = (to + step + tabs.length) % tabs.length; while (tabs[to].hidden); show(to); tabs[tab].focus(); }
  }, true);
  return { follow };
}
