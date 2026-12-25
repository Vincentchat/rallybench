/** What the pages of the F10 menu are made of. Everything reads its value again when `paint` is called; nothing is kept in the page. */
import type { Settings } from '../types';
import type { FrameBuilder } from '../app/frame';
import type { Renderer } from '../render/renderer';
import type { Game } from '../game/game';
import { h } from '../ui/dom';

export interface PanelHooks {
  /** the game that runs now; every stage has one of its own */
  game(): Game;
  /** false while the page loads or cannot run */
  allowed(): boolean;
  /** the menu lies over the page (true) or has gone */
  cover(on: boolean): void;
  settings(): Settings; /** keep = like on the settings page, else only for this visit */ change(s: Settings, keep?: boolean): void;
  /** what makes the pictures; draw them again, the game may stand still */
  frame(): FrameBuilder; renderer(): Renderer; redraw(): void; /** wind and rain go on although the game stands still */ breathe(on: boolean): void;
  /** the free camera is out: the game stands still anyway */
  flying(): boolean;
}
/** One of the big tabs. */
export interface Page {
  name: string; el: HTMLElement; /** buttons beside Resume */ actions: HTMLElement[];
  /** its tab is chosen and the menu open, or not any more */
  open(): void; close(): void; paint(): void;
  /** where the cursor begins */
  first(): HTMLElement;
  /** F9 is pressed (true) or let go: the old state for a moment, to compare with */
  hold?(on: boolean): void;
}
/** What the menu does for its pages. */
export interface Frame { hide(): void; /** the menu has stopped a drive */ paused(): boolean }

export const button = (cls: string, text: string, run: () => void) => { const b = h('button', cls, text); b.type = 'button'; b.onclick = run; return b; };

/** What a slider shows and how far it goes. */
export interface Dial { title: string; unit?: string; min: number; max: number; step: number; help?: string }
export type Paint = (() => void)[];
interface Binding { get(): number; set(x: number): void; changed?(): boolean; hidden?(): boolean; /** a button puts it back */ reset?(): void }

/** Name, number, slider. The number can be typed; it counts when it is a whole valid one. */
export function slider(paint: Paint, f: Dial, on: Binding): HTMLElement {
  const range = h('input'), num = h('input'), undo = on.reset ? [button('undo', '↺', () => on.reset!())] : [], box = h('div', 'dev-row', h('span', 'name', f.title), h('span', 'num', ...undo, num, h('i', '', f.unit ?? '')), range, ...(f.help ? [h('small', '', f.help)] : [])), digits = Math.max(0, Math.ceil(-Math.log10(f.step) - 1e-9));
  range.type = 'range'; num.type = 'number'; for (const e of [range, num]) { e.min = String(f.min); e.max = String(f.max); e.step = String(f.step); }
  for (const b of undo) { b.title = 'As it was'; b.setAttribute('aria-label', f.title + ', as it was'); } range.setAttribute('aria-label', f.title); num.setAttribute('aria-label', f.title + (f.unit ? ', ' + f.unit : '')); const get = () => Number(on.get().toFixed(digits));
  range.oninput = () => on.set(range.valueAsNumber); const good = () => { const v = num.validity; return !!num.value && !v.badInput && !v.rangeOverflow && !v.rangeUnderflow; };       // between two steps is fine too
  num.oninput = () => { const ok = good(); num.classList.toggle('off', !ok); if (ok) on.set(num.valueAsNumber); }; num.onchange = () => { if (Number.isFinite(num.valueAsNumber)) on.set(Math.min(f.max, Math.max(f.min, num.valueAsNumber))); num.value = String(get()); num.classList.remove('off'); };
  paint.push(() => { box.hidden = !!on.hidden?.(); const v = get(); range.value = String(v); if (num.valueAsNumber !== v && document.activeElement !== num) num.value = String(v); range.style.setProperty('--fill', Math.min(100, Math.max(0, (v - f.min) / (f.max - f.min) * 100)) + '%'); const c = !!on.changed?.(); box.classList.toggle('changed', c); for (const b of undo) b.style.visibility = c ? '' : 'hidden'; });
  return box;
}
/** One of a few, side by side. */
export function choice<T>(paint: Paint, title: string, options: readonly (readonly [T, string])[] | (() => readonly (readonly [T, string])[]), on: { get(): T; set(v: T): void; changed?(): boolean }, help = ''): HTMLElement {
  let list: { v: T; b: HTMLButtonElement }[] = [], now = ''; const row = h('div', 'dev-kinds'), fill = () => { const all = typeof options === 'function' ? options() : options, names = all.map(q => q[1]).join('|'); if (names === now) return; now = names; list = all.map(([v, text]) => ({ v, b: button('', text, () => on.set(v)) })); row.replaceChildren(...list.map(q => q.b)); }, box = h('div', 'dev-row wide', h('span', 'name', title), row, ...(help ? [h('small', '', help)] : [])); row.setAttribute('role', 'group'); row.setAttribute('aria-label', title);
  paint.push(() => { fill(); const v = on.get(); for (const q of list) q.b.setAttribute('aria-pressed', String(q.v === v)); box.classList.toggle('changed', !!on.changed?.()); }); return box;
}
/** On or off. */
export function flip(paint: Paint, title: string, on: { get(): boolean; set(v: boolean): void; changed?(): boolean }, help = ''): HTMLElement {
  const b = button('dev-flip', '', () => on.set(!on.get())), box = h('div', 'dev-row', h('span', 'name', title), b, ...(help ? [h('small', '', help)] : [])); b.setAttribute('role', 'switch'); b.setAttribute('aria-label', title);
  paint.push(() => { const v = on.get(); b.textContent = v ? 'On' : 'Off'; b.setAttribute('aria-checked', String(v)); box.classList.toggle('changed', !!on.changed?.()); }); return box;
}

/** A row of tabs; the arrow keys go through those that can be seen. */
export function tabs(names: string[], id: string, cls: string, show: (i: number) => void): { bar: HTMLElement; all: HTMLButtonElement[]; mark(i: number): void } {
  const all = names.map((t, i) => { const b = button('', t, () => show(i)); b.setAttribute('role', 'tab'); b.id = `${id}-tab-${i}`; b.setAttribute('aria-controls', `${id}-page-${i}`); return b; }), bar = h('div', cls, ...all); bar.setAttribute('role', 'tablist');
  bar.onkeydown = e => { const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0, at = all.indexOf(e.target as HTMLButtonElement); if (!step || at < 0) return; e.preventDefault(); let to = at; do to = (to + step + all.length) % all.length; while (all[to].hidden); show(to); all[to].focus(); };
  return { bar, all, mark: i => all.forEach((b, k) => { b.setAttribute('aria-selected', String(k === i)); b.tabIndex = k === i ? 0 : -1; }) };
}
/** The page that belongs to a tab. */
export const sheet = (id: string, i: number, hint: string) => { const el = h('section', '', ...(hint ? [h('p', 'about', hint)] : [])); el.id = `${id}-page-${i}`; el.setAttribute('role', 'tabpanel'); el.setAttribute('aria-labelledby', `${id}-tab-${i}`); return el; };

/** Puts a text on the clipboard, or shows it where it can be copied by hand. */
export async function copy(text: string, box: HTMLTextAreaElement, done: string): Promise<string> { try { await navigator.clipboard.writeText(text); return done; } catch { box.value = text; box.hidden = false; box.focus(); box.select(); return 'Press Ctrl+C to copy.'; } }
export function textBox(label: string) { const t = h('textarea'); t.readOnly = true; t.rows = 6; t.hidden = true; t.setAttribute('aria-label', label); return t; }
