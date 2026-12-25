/** Garage, online, mods and credits. What is not there yet is not shown as if it were: an empty place says what will stand in it. */
import { carFor, type Driving } from '../../types';
import { STAGES } from '../../world/stages';
import { h } from '../dom';
import { distance } from '../format';
import { pictureOf } from '../stages';
import { count } from '../times';
import { Menu, art, bar, go, icon, note, tile, tiles, toggle, word, type Desk, type Page } from './kit';
import { isOn, switchStage } from './plan';
import { joinPage } from './room';

// ------------------------------------------------------------------ garage
/** The bars: mean speed of the computer driver on the first stage, grip of the tyres on tarmac (src/physics/params.ts), both as shares of the wildest car; how willingly it slides is a judgement. */
const BARS: Record<Driving, [number, number, number]> = { normal: [54, 63, 40], simulation: [55, 63, 55], arcade: [77, 83, 60], boost: [82, 83, 65], ultra: [100, 100, 100] };
function meter() {
  const bars = ['Speed', 'Grip', 'Drift'].map(t => { const i = h('i'); return { e: h('div', '', h('span', '', t), i), i }; }), el = h('div', 'box meter', ...bars.map(b => b.e)); return { el, show(id: Driving) { BARS[id].forEach((v, n) => bars[n].i.style.setProperty('--v', v + '%')); } };
}
export function garagePage(d: Desk): Page {
  const m = new Menu(d, 'garage', { title: 'Garage', art: 'garage' }), b = meter(); m.icons(); const paint = m.spot(tile('Paint', art('tile-paint'), 'Works'), { ok: () => d.open(onePage(d, 'Paint', 'Works', 'More paints come together with cars from mods.')) });
  m.main.append(tiles('low', b.el, paint, m.spot(tile('Cars', art('tile-cars'), 'VARG R4'), { ok: () => d.open(onePage(d, 'Cars', 'VARG R4', 'It is the only car so far. The next ones come as mods.')) })));
  m.onPaint(() => b.show(carFor(d.settings))); m.first = paint; m.tips(); return m;
}
function onePage(d: Desk, what: string, name: string, text: string): Page {
  const m = new Menu(d, 'choose', { title: 'Garage', mark: what, art: 'garage' }); m.icons(); m.main.append(h('div', 'panel narrowside', m.spot(h('div', 'line chosen', h('span', '', name), h('span', 'tick', icon('yes'))), { ok: () => d.close() }), note(text))); m.tips(); return m;
}

// ------------------------------------------------------------------ online
export function onlinePage(d: Desk): Page {
  const m = new Menu(d, 'online', { title: 'Online', art: 'calm', cls: 'shaded' }); m.icons(); const say = h('span'), who = h('b'), room = (name: string, picture: string, ok: () => void) => m.spot(tile(name, art(picture)), { ok: () => { if (d.rooms !== false) ok(); } });
  const create = room('Create room', 'tile-online', () => d.visit('')), join = room('Join with a code', 'tile-you', () => d.open(joinPage(d))), times = m.spot(tile('World times', art('tile-attack')), { ok: () => d.go('attack') });
  d.expect(); m.main.append(tiles('body', create, join, times), bar(h('div', 'box wide', say, who)));
  m.onPaint(() => { create.disabled = join.disabled = d.rooms === false; say.textContent = d.rooms === false ? 'No connection to a server with rooms. Everything else works.' : 'Open a room, send the link to a friend, and race each other.'; who.textContent = d.online ? count(d.online) + ' online' : ''; }); m.first = create; m.tips(); return m;
}

// ------------------------------------------------------------------ mods
type Kind = 'cars' | 'stages' | 'modes';
/** What is given to Claude, word for word. Only stages have their tools (docs/stages.md); for the others the plan has a step (PLAN.md). */
const ASK = 'Make a new stage for this game: a narrow road along a cliff above the sea, about 2 km, four hairpins, evening sun. Read docs/stages.md first, then show me the map before you build it.';
export function modsPage(d: Desk): Page {
  const m = new Menu(d, 'mods', { title: 'Mods', art: 'calm', cls: 'shaded' }), KINDS = [['cars', 'Cars'], ['stages', 'Stages'], ['modes', 'Modes']] as const, grid = tiles('body grid'); let kind: Kind = 'stages';
  const fixed = (name: string, picture: string) => m.spot(tile(name, art(picture), 'Built in')), later = (name: string, picture: string) => m.spot(tile(name, art(picture), 'Not yet'));
  const show = () => {
    m.forget(grid); if (kind === 'cars') grid.replaceChildren(fixed('VARG R4', 'tile-cars'), later('Your own car', 'tile-new-car')); else if (kind === 'modes') grid.replaceChildren(fixed('Rally cup', 'tile-cup'), fixed('Single race', 'tile-single'), fixed('Time attack', 'tile-attack'), later('Your own mode', 'tile-new-mode'));
    else grid.replaceChildren(...Object.values(STAGES).map(q => { const c = toggle(() => isOn(q), on => { switchStage(q, on); }), e = m.spot(tile(q.name, pictureOf(q), c.el), { ok: () => c.ok!(), tip: 'On, off' }); c.paint(); return e; }), m.spot(tile('Make your own', art('tile-new-stage'), icon('plus')), { ok: () => d.open(makePage(d)) })); if (m.el.isConnected) m.focus(grid.firstElementChild as HTMLElement);
  };
  const tabs = m.tabs('tabs', KINDS, () => kind, v => { kind = v; show(); }); m.el.querySelector('h1')!.after(tabs); m.icons('mods'); m.turn = k => { const i = KINDS.findIndex(q => q[0] === kind) + k; if (KINDS[i]) { kind = KINDS[i][0]; m.paint(); show(); } };
  show(); m.main.append(grid); m.first = grid.firstElementChild as HTMLElement; m.tips({ tabs: true }); return m;
}
function makePage(d: Desk): Page {
  const m = new Menu(d, 'make', { title: 'Mods', mark: 'Make your own', art: 'calm', cls: 'shaded' }), copy = go('Copy the text', 'copy'), label = copy.querySelector('span')!; m.icons();
  m.spot(copy, { ok: () => { (navigator.clipboard?.writeText(ASK) ?? Promise.reject()).then(() => { label.textContent = 'Copied'; }, () => { label.textContent = 'Not allowed here'; }); setTimeout(() => { label.textContent = 'Copy the text'; }, 1800); } });
  m.main.append(h('div', 'panel reading', h('h2', '', 'You say it, Claude builds it'), note('Open the folder of the game in Claude Code and write what you want. For example:'), h('blockquote', '', ASK), note('It draws a map first. When you like it, the stage is built, tested and stands in the game. For cars and modes the same way is planned, stages come first.')), bar(h('div', 'space'), copy)); m.tips({ ok: 'Copy' }); return m;
}

// ------------------------------------------------------------------ credits
const CREDITS: [string, string][] = [
  ['Open Rally', 'Grew out of RallyBench by Matthew Abides (x.com/matthewabides), changed since. Its code: MIT License. Its models, textures and sound: CC BY 4.0.'],
  ['Surfaces and sky', 'Scans from Poly Haven, public domain (CC0). Thank you.'],
  ['Letters and signs', 'Poppins by the Indian Type Foundry, SIL Open Font License. Material Icons by Google, Apache License 2.0.'],
  ['Menu pictures', 'Made with an image generator for this game.'],
  ['Everything else', 'Car, driver, road, forest, rain and sound were drawn, modelled or computed, with Claude.'],
  ['Not real', 'VARG R4, KESTREL, NORDLYS, HALDEN, ISBRE, FJELLRADIO and all stages are invented.'],
];
export function creditsPage(d: Desk): Page {
  const m = new Menu(d, 'credits', { title: 'Credits' }), dl = h('dl'); for (const [a, b] of CREDITS) dl.append(h('dt', '', a), h('dd', '', b)); const panel = m.spot(h('div', 'panel left reading', dl), { ok: () => d.close(), nav: n => { if (n !== 'up' && n !== 'down') return false; panel.scrollTop += n === 'up' ? -80 : 80; return true; } }); m.main.append(panel); m.tips({ ok: 'Close' }); return m;
}
