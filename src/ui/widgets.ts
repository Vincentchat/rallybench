/** Key caps, buttons of a gamepad, and what the interface understands of both. */
import { buttonName, padConfig, type PadAction, type PadKind } from '../game/pad';
import { h, markup } from './dom';

/** prev, next: the tabs; reset: back to the defaults */
export type Nav = 'up' | 'down' | 'left' | 'right' | 'ok' | 'back' | 'del' | 'prev' | 'next' | 'reset';

const ARROWS: Record<string, string> = { '←': 'M13 8H3M7 4L3 8L7 12', '→': 'M3 8H13M9 4L13 8L9 12', '↑': 'M8 13V3M4 7L8 3L12 7', '↓': 'M8 3V13M4 9L8 13L12 9' };
/** Key caps: "← → / A D" makes caps for every word, "/" becomes "or"; a word in small letters stays a word. */
export function keys(text: string): HTMLElement {
  const e = h('span', 'keys'); for (const w of text.split(' ')) e.append(w === '/' || /^[a-z]/.test(w) ? h('span', 'or', w === '/' ? 'or' : w) : ARROWS[w] ? h('kbd', 'ar', markup(`<svg viewBox="0 0 16 16"><path d="${ARROWS[w]}"/></svg>`)) : h('kbd', '', w.replace(/_/g, ' '))); return e;
}
/** Buttons of a gamepad: letters are round, "_" stands for a space. */
/** A word "@throttle" names the button that does this on the pad in use, "@look" its second stick. */
export const pads = (text: string) => {
  const e = h('span', 'pads');
  for (const w of text.split(' ')) { const i = h('i', '', w.replace(/_/g, ' ')); if (w[0] === '@') { i.dataset.act = w.slice(1); name(i); } else round(i); e.append(i); }
  return e;
};
let shown: PadKind = 'standard';
const round = (i: HTMLElement) => i.classList.toggle('round', /^[ABXYZ]$/.test(i.textContent ?? ''));
const name = (i: HTMLElement) => { const a = i.dataset.act!; i.textContent = a === 'look' ? (shown === 'cube' ? 'C stick' : 'Right stick') : buttonName(shown, padConfig(shown).keys[a as PadAction]); i.style.display = i.textContent ? '' : 'none'; round(i); };
export const shownPad = () => shown;
/** Another pad is in use, or its buttons have changed. */
export function relabel(root: ParentNode, kind = shown) { shown = kind; for (const i of root.querySelectorAll<HTMLElement>('i[data-act]')) name(i); }
/** Key and what it does; with a gamepad in the hands its button is shown instead. */
export const hint = (k: string, text: string, pad = '') => h('span', 'hint', keys(k), pad ? pads(pad) : null, h('span', '', text));
