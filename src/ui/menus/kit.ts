/**
 * The building blocks of all menus: a page with places to choose from, photo tiles, the bar below them, panels with rows, and what stands in a row (a choice between arrows, a slider, a switch).
 *
 *   const m = new Menu(desk, 'garage', { title: 'Garage', art: 'garage' });
 *   m.main.append(tiles(m.spot(tile('Paint', art('tile-paint')), { ok: () => … })));  m.tips({ ok: 'Select' });  return m;
 *
 * Nobody has to say where the arrow keys lead: the next place is found on the screen (Menu.move). A new page is therefore only a list of its parts. How everything looks: menu.css, four text sizes, one yellow.
 */
import type { Race } from '../../game/race';
import type { Sky } from '../../game/stage';
import type { Scores } from '../../net/scores';
import type { Settings } from '../../types';
import type { Stage } from '../../world/stages';
import { h, markup } from '../dom';
import type { Driver } from '../driver';
import { clamp } from '../format';
import { hint, type Nav } from '../widgets';

/** pad = the button of a gamepad, not a key */
export interface Page {
  readonly name: string; readonly el: HTMLElement; /** nothing of the game can be seen behind it, so the game need not be drawn */ readonly opaque?: boolean;
  nav(n: Nav, pad?: boolean): boolean; /** it comes to the front, for the first time or again */ open(): void;
  /** every picture; true = it reads the gamepad itself now */ tick?(): boolean; /** every picture, instead of the gamepad moving the cursor */ update?(): void; /** a key before it means anything; true = the page has used it */ key?(e: KeyboardEvent): boolean;
}

/** What the pages may ask the interface for. */
export interface Desk {
  readonly settings: Settings; change(s: Settings, /** the graphics are left to the measurement again */ measured?: boolean): void;
  /** what is loaded, or on its way */ readonly stage: Stage; readonly driver: Driver; readonly scores: Scores; /** nobody plays: no time is kept or shown */ readonly test: boolean; /** people who have the game open, 0 = nobody knows */ readonly online: number; /** is there a server with rooms for online races? null = not known yet */ readonly rooms: boolean | null; /** name of a slow graphics card at work */ readonly gpu: string | null;
  open(p: Page): void; close(): void; /** one of the pages behind the icons, straight behind the main menu */ go(to: Shortcut): void;
  /** best time of this computer with the present car, seconds */ best(q: Stage): number | null;
  /** The table of the world is that of this stage and the present car from now on. */ table(q: Stage): Promise<void>;
  /** The stage comes if it is not there, then the drive begins. */ drive(r: Race, sky: Sky): void;
  /** A race against others is about to be chosen: their cars get ready. */ expect(): void;
  /** Into the room with this code, '' = a new one. */ visit(code: string): void;
  fullscreen(): void; saveName(name: string): void;
}
export type Shortcut = 'attack' | 'mods' | 'settings';

// ------------------------------------------------------------------ pictures
/** Material Icons by Google, Apache License 2.0 (CREDITS.md). */
const P = {
  cup: 'M19 5h-2V3H7v2H5c-1.1 0-2 .9-2 2v1c0 2.55 1.92 4.63 4.39 4.94.63 1.5 1.98 2.63 3.61 2.96V19H7v2h10v-2h-4v-3.1c1.63-.33 2.98-1.46 3.61-2.96C19.08 12.63 21 10.55 21 8V7c0-1.1-.9-2-2-2zM5 8V7h2v3.82C5.84 10.4 5 9.3 5 8zm14 0c0 1.3-.84 2.4-2 2.82V7h2v1z',
  mod: 'M20.5 11H19V7c0-1.1-.9-2-2-2h-4V3.5C13 2.12 11.88 1 10.5 1S8 2.12 8 3.5V5H4c-1.1 0-1.99.9-1.99 2v3.8H3.5c1.49 0 2.7 1.21 2.7 2.7s-1.21 2.7-2.7 2.7H2V20c0 1.1.9 2 2 2h3.8v-1.5c0-1.49 1.21-2.7 2.7-2.7 1.49 0 2.7 1.21 2.7 2.7V22H17c1.1 0 2-.9 2-2v-4h1.5c1.38 0 2.5-1.12 2.5-2.5S21.88 11 20.5 11z',
  gear: 'M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58c.18-.14.23-.41.12-.61l-1.92-3.32c-.12-.22-.37-.29-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54c-.04-.24-.24-.41-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58c-.18.14-.23.41-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z',
  again: 'M12 5V1L7 6l5 5V7c3.31 0 6 2.69 6 6s-2.69 6-6 6-6-2.69-6-6H4c0 4.42 3.58 8 8 8s8-3.58 8-8-3.58-8-8-8z', film: 'M17 10.5V7c0-.55-.45-1-1-1H4c-.55 0-1 .45-1 1v10c0 .55.45 1 1 1h12c.55 0 1-.45 1-1v-3.5l4 4v-11l-4 4z',
  play: 'M8 5v14l11-7z', exit: 'M17 7l-1.41 1.41L18.17 11H8v2h10.17l-2.58 2.58L17 17l5-5zM4 5h8V3H4c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h8v-2H4V5z', yes: 'M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z', plus: 'M11.2 2h1.6v9.2H22v1.6h-9.2V22h-1.6v-9.2H2v-1.6h9.2z',
  copy: 'M16 1H4c-1.1 0-2 .9-2 2v14h2V3h12V1zm3 4H8c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h11c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2zm0 16H8V7h11v14z',
};
export type Icon = keyof typeof P;
export const icon = (n: Icon) => markup(`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${P[n]}"/></svg>`);
/** One of the pictures that were made for the menus (tools/menu_art.py). */
export const art = (f: string) => `assets/ui/menu/${f}.avif`;
const photo = <E extends HTMLElement>(e: E, url: string): E => { e.style.backgroundImage = `url("${url}")`; return e; };

// ------------------------------------------------------------------ parts
type Kid = Node | string | null | undefined | false;
const plain = (cls: string, ...kids: Kid[]) => { const b = h('button', cls, ...kids); b.type = 'button'; b.tabIndex = -1; return b; };
/** A photo with its name below. side = what stands at the right end of the name; more = what lies on the photo. */
export const tile = (name: string, picture: string, side: Kid = null, ...more: Kid[]) => photo(plain('tile', ...more, h('footer', '', h('span', '', name), side ? h('small', '', side) : null)), picture);
/** An empty place. */
export const empty = (text: string, i: Icon = 'plus') => h('div', 'tile empty', icon(i), h('span', '', text));
export const go = (text: string, i?: Icon) => plain('go', i ? icon(i) : null, h('span', '', text));
export const button = (text: string, i?: Icon) => plain('button', i ? icon(i) : null, h('span', '', text));
export const tiles = (cls: string, ...kids: Kid[]) => h('div', 'tiles ' + cls, ...kids);
export const bar = (...kids: Kid[]) => h('div', 'bar', ...kids);
export const gap = () => h('div', 'space');
export const group = (t: string) => h('div', 'group', t);
export const note = (...t: Kid[]) => h('p', 'text', ...t);

// ------------------------------------------------------------------ what stands in a row
export interface Control { readonly el: HTMLElement; /** what Enter does */ readonly tip?: string; step?(d: number): void; ok?(): void; paint(): void }
const arrow = (d: number, run: (d: number) => void) => { const b = plain('arrow ' + (d < 0 ? 'less' : 'more')); b.setAttribute('aria-label', d < 0 ? 'less' : 'more'); b.addEventListener('click', e => { e.stopPropagation(); run(d); }); return b; };
type Options<T> = readonly (readonly [T, string])[];
/** One of several, between two arrows. With only one there is nothing to choose, and no arrows. What there is to choose may depend on the rest of the page: then a function says it. */
export function pick<T>(options: Options<T> | (() => Options<T>), get: () => T, set: (v: T) => void): Control {
  const all = typeof options === 'function' ? options : () => options, val = h('span', 'value'), at = () => all().findIndex(o => o[0] === get()), to = (i: number) => { const o = all()[i]; if (i !== at() && o) set(o[0]); c.paint(); }, step = (d: number) => to(clamp(at() + d, 0, all().length - 1)), less = arrow(-1, step), more = arrow(1, step), el = h('div', 'pick', less, val, more);
  const c: Control = { el, step, ok: () => to((at() + 1) % all().length), paint() { const i = at(), n = all().length; el.classList.toggle('only', n < 2); val.textContent = all()[i]?.[1] ?? '–'; less.classList.toggle('end', i <= 0); more.classList.toggle('end', i >= n - 1); } }; return c;
}
export function slide(min: number, max: number, by: number, text: (v: number) => string, get: () => number, set: (v: number) => void): Control {
  const rail = h('i'), val = h('b'), el = h('div', 'slider', rail, val), put = (v: number) => { const n = clamp(Math.round((Math.round((v - min) / by) * by + min) * 1000) / 1000, min, max); if (n !== get()) set(n); c.paint(); };
  const at = (e: PointerEvent) => { const b = rail.getBoundingClientRect(); put(min + clamp((e.clientX - b.left) / b.width, 0, 1) * (max - min)); };
  rail.addEventListener('pointerdown', e => { rail.setPointerCapture(e.pointerId); at(e); }); rail.addEventListener('pointermove', e => { if (rail.hasPointerCapture(e.pointerId)) at(e); });
  const c: Control = { el, step: d => put(get() + d * by), paint() { const v = get(); rail.style.setProperty('--v', ((v - min) / (max - min) * 100).toFixed(2) + '%'); val.textContent = text(v); } }; return c;
}
export function toggle(get: () => boolean, set: (on: boolean) => void): Control {
  const el = h('div', 'switch'), to = (on: boolean) => { if (on !== get()) set(on); c.paint(); }; el.setAttribute('role', 'switch');
  const c: Control = { el, step: d => to(d > 0), ok: () => to(!get()), paint() { const on = get(); el.classList.toggle('yes', on); el.setAttribute('aria-checked', String(on)); } }; return c;
}
/** A switch and, beside it, how fine the thing is: arrows choose the level, Enter switches. */
export function both(level: Control, on: Control): Control {
  const el = h('div', 'both', on.el, level.el); on.el.addEventListener('click', e => e.stopPropagation()); on.el.addEventListener('click', () => { on.ok!(); c.paint(); });
  const c: Control = { el, tip: 'On, off', step: d => { level.step!(d); c.paint(); }, ok: () => { on.ok!(); c.paint(); }, paint() { on.paint(); level.paint(); el.classList.toggle('none', !on.el.classList.contains('yes')); } }; return c;
}
/** Words or key caps that something happens to when they are chosen. */
export function word(text: () => Kid | Kid[], ok?: () => void): Control { const el = h('div', 'word'); return { el, ok, paint() { const t = text(); el.replaceChildren(...(Array.isArray(t) ? t : [t]).filter((k): k is Node | string => !!k)); } }; }

// ------------------------------------------------------------------ a page
/** A place that can be chosen. */
export interface Spot { el: HTMLElement; ok?(): void; /** arrow keys to the left and right change it */ step?(d: number): void; /** the cursor has come here */ enter?(): void; /** looks at every key first, true = done */ nav?(n: Nav): boolean; /** what Enter does here, when it is not what the page says */ tip?: string }
export interface Look { title?: string; /** yellow, behind the title */ mark?: string; /** picture behind the page; without one the game shows through */ art?: string; cls?: string; /** the main menu: nothing to go back to */ root?: boolean }

export class Menu implements Page {
  readonly el: HTMLElement; readonly main = h('div', 'main'); readonly opaque: boolean; readonly mark = h('em'); /** goes round at the ends of a list */ wrap = false;
  /** where the cursor begins */ first: HTMLElement | null = null; at: Spot | null = null;
  /** the next tab; everything back to what it was */ turn?: (d: number) => void; reset?: () => void; /** X on a gamepad, Delete */ del?: () => void; tick?: () => boolean; key?: (e: KeyboardEvent) => boolean; leave: () => void; private spots: Spot[] = []; private painters: (() => void)[] = []; private tip: HTMLElement | null = null; private usual = ''; private head = h('header', 'head');
  constructor(readonly desk: Desk, readonly name: string, o: Look = {}) {
    this.opaque = !!o.art; this.leave = o.root ? () => {} : () => desk.close(); this.mark.textContent = o.mark ?? '';
    this.el = h('section', 'page menu ' + name + (o.cls ? ' ' + o.cls : ''), o.art ? photo(h('div', 'art'), art(o.art)) : null, o.title ? h('h1', '', o.title, this.mark) : null, this.head, this.main);
  }
  spot<E extends HTMLElement>(el: E, s: Omit<Spot, 'el'> = {}): E {
    const q: Spot = { el, ...s }; this.spots.push(q); el.tabIndex = -1; el.classList.add('spot'); el.addEventListener('click', () => this.select(q, false), true); el.addEventListener('click', () => q.ok?.()); return el;      // the mouse chooses with a click only, never by lying there; true = also when an arrow inside keeps the click to itself
  }
  /** Places inside of e are gone, others come in their stead. */
  forget(e: HTMLElement) { this.spots = this.spots.filter(q => !e.contains(q.el)); if (this.at && e.contains(this.at.el)) this.at = null; }
  onPaint(f: () => void) { this.painters.push(f); }
  paint() { for (const f of this.painters) f(); }

  // ---- parts that belong to a page
  /** Boxes stand side by side: left and right lead to the next one, Enter goes on to the next value. */
  box(label: string, c: Control, cls = ''): HTMLElement { c.paint(); this.onPaint(() => c.paint()); const e = h('div', 'box ' + cls, h('b', '', label), c.el); return c.ok ? this.spot(e, { ok: c.ok.bind(c), tip: 'Change' }) : e; }
  line(label: string, c: Control, enter?: () => void): HTMLElement { c.paint(); this.onPaint(() => c.paint()); return this.spot(h('div', 'line', h('span', '', label), c.el), { ok: c.ok?.bind(c), step: c.step?.bind(c), enter, tip: c.tip ?? (c.ok && c.step ? 'Change' : undefined) }); }
  /** Tabs or a choice of a few words that all can be seen. */
  tabs<T>(cls: 'tabs' | 'seg' | 'rail', options: readonly (readonly [T, string])[], get: () => T | null, set: (v: T) => void, /** more about the place: help, other keys */ how: Omit<Spot, 'el'> = {}): HTMLElement {
    const all = options.map(([v, t]) => { const b = plain('', t); b.addEventListener('click', e => { e.stopPropagation(); this.select(spot, false); if (get() !== v) { set(v); paint(); } }); return b; }), paint = () => all.forEach((b, i) => b.classList.toggle('on', options[i][0] === get()));
    const step = (d: number) => { const i = options.findIndex(o => o[0] === get()), n = i < 0 ? (d > 0 ? options.length - 1 : 0) : clamp(i + d, 0, options.length - 1); if (n !== i) { set(options[n][0]); paint(); } }, el = this.spot(h('div', cls, ...all), { step, ...how }), spot = this.spots.at(-1)!; paint(); this.onPaint(paint); return el;
  }
  /** In the corner: world times, mods, settings. here = this page is one of them */
  icons(here?: Shortcut) {
    const box = h('nav', 'icons'); for (const [i, to, name] of [['cup', 'attack', 'World times'], ['mod', 'mods', 'Mods'], ['gear', 'settings', 'Settings']] as const) { const b = plain(to === here ? 'here' : '', icon(i), h('span', '', name)); b.setAttribute('aria-label', name); box.append(this.spot(b, { ok: () => { if (to !== here) this.desk.go(to); } })); } this.head.append(box);
  }
  /** What the buttons do, at the lower edge. */
  tips(o: { ok?: string; back?: string; tabs?: boolean; reset?: string } = {}) {
    this.usual = o.ok ?? 'Select'; const tip = (key: string, pad: string, text: string, run?: () => void) => { const b = plain('tip', hint(key, text, pad)); if (run) b.addEventListener('click', run); else b.classList.add('idle'); return b; };
    const ok = tip('Enter', 'A', this.usual); ok.classList.add('ok'); this.tip = ok.querySelector('.hint > span:last-child');
    this.el.append(h('footer', 'hints', o.tabs ? tip('Q E', 'LB RB', 'Tab') : null, ok, o.back === '' ? null : tip('Esc', 'B', o.back ?? 'Back', () => this.leave())), ...(o.reset ? [h('footer', 'hints left', tip('R', 'Y', o.reset, () => this.reset?.()))] : []));
  }

  // ---- choosing
  open() { this.paint(); const q = this.at ?? this.spots.find(s => s.el === this.first) ?? this.spots.find(s => this.main.contains(s.el)) ?? this.spots[0]; if (q) this.select(q, false); }
  focus(el: HTMLElement) { const q = this.spots.find(s => s.el === el); if (q) this.select(q); }
  protected select(q: Spot, scroll = true) { const other = this.at !== q; if (other) this.at?.el.classList.remove('sel'); this.at = q; if (this.tip) this.tip.textContent = q.tip ?? this.usual; q.el.classList.add('sel'); q.el.focus({ preventScroll: true }); if (scroll) q.el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); if (other) q.enter?.(); }
  nav(n: Nav): boolean {
    const q = this.at; if (q?.nav?.(n)) return true;
    if (n === 'back') this.leave(); else if (n === 'ok') q?.ok?.(); else if (n === 'prev' || n === 'next') this.turn?.(n === 'next' ? 1 : -1); else if (n === 'reset') this.reset?.(); else if (n === 'del') this.del?.(); else if (q?.step && (n === 'left' || n === 'right')) q.step(n === 'left' ? -1 : 1); else this.move(n); return true;
  }
  /** The nearest place in that direction. What lies straight ahead comes before what is closer but off to the side. */
  private move(n: Nav) {
    const all = this.spots.filter(q => q.el.getClientRects().length && !(q.el as HTMLButtonElement).disabled), from = this.at; if (!from || !all.length) { if (all[0]) this.select(all[0]); return; }
    const flat = n === 'left' || n === 'right', ahead = n === 'right' || n === 'down' ? 1 : -1, span = (q: Spot) => { const r = q.el.getBoundingClientRect(); return flat ? [r.left, r.right, r.top, r.bottom] : [r.top, r.bottom, r.left, r.right]; }, a = span(from);
    const cost = (q: Spot, round = false) => { const b = span(q), main = ahead > 0 ? b[0] - a[1] : a[0] - b[1], mid = (b[0] + b[1] - a[0] - a[1]) / 2 * ahead, off = Math.max(0, b[2] - a[3], a[2] - b[3]); return (round ? mid > -1 : mid < 1 || main < -Math.min(a[1] - a[0], b[1] - b[0]) / 2) ? Infinity : (round ? mid : Math.max(0, main)) + 3 * off + .3 * Math.abs(b[2] + b[3] - a[2] - a[3]) / 2; };
    const best = (round: boolean) => { let to: Spot | null = null, least = Infinity; for (const q of all) if (q !== from) { const c = cost(q, round); if (c < least) { least = c; to = q; } } return to; }, to = best(false) ?? (this.wrap && !flat ? best(true) : null); if (to) this.select(to);
  }
}
