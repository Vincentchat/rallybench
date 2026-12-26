/** F10: the menu with everything that can be turned while the game runs. Three big tabs, each with tabs of its own: Driving (driving.ts), Post effects (effects.ts) and Weather (weather.ts). app.ts leaves it out of a release (build-settings.json).
 *
 * It stops the drive and lets it go on from the same place. Over the free camera (F8) it leaves the rest of the window alone, so that one can fly on beside it. */
import style from './panel.css?inline';
import { h } from '../ui/dom';
import { drivingPage } from './driving';
import { effectsPage } from './effects';
import { button, tabs, type Page, type PanelHooks } from './kit';
import { weatherPage } from './weather';

export type { PanelHooks } from './kit';
export interface Panel { readonly el: HTMLElement; readonly isOpen: boolean; open(): void; hide(): void; /** another stage, another game */ follow(): void }

export function createPanel(on: PanelHooks): Panel {
  const css = document.createElement('style'); css.textContent = style; document.head.append(css); let paused = false, at = 0;
  const menu = { hide: () => hide(), paused: () => paused }, driving = drivingPage(on, menu), pages: Page[] = [driving, effectsPage(on), weatherPage(on)];
  const top = tabs(pages.map(p => p.name), 'dev-top', 'dev-top', i => { show(i); }), close = button('close', 'F10', () => hide()), resume = button('main', 'Resume', () => hide()), body = h('div', 'dev-main'), foot = h('div', 'dev-last'); close.setAttribute('aria-label', 'Close this menu');
  const root = h('dialog', '', h('header', '', top.bar, h('b', '', 'DEV'), close), body, foot); root.id = 'dev-handling'; root.setAttribute('aria-label', 'Driving, post effects and weather'); document.body.append(root);

  function show(i: number) { if (i !== at || !body.firstChild) { if (body.firstChild) pages[at].close(); at = i; body.replaceChildren(pages[i].el); foot.replaceChildren(...pages[i].actions, resume); } top.mark(i); pages[i].open(); }
  function open() {
    if (root.open || !on.allowed()) return; const game = on.game(), fly = on.flying(); paused = !fly && (game.phase === 'drive' || game.phase === 'countdown'); if (paused) game.pause();
    resume.textContent = paused ? 'Resume' : 'Close'; on.cover(true); if (fly) root.show(); else root.showModal(); show(at); pages[at].first().focus({ preventScroll: true }); on.redraw();
  }
  /** A drive that was paused before stays paused. */
  function hide() { if (!root.open) return; pages[at].close(); root.close(); on.cover(false); if (paused) on.game().resume(); paused = false; on.redraw(); }

  root.oncancel = e => { e.preventDefault(); hide(); }; root.onclick = e => { if (e.target === root && e.clientX < root.getBoundingClientRect().left) hide(); };
  addEventListener('keydown', e => {
    if (e.code === 'F10' && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) { if (root.open) hide(); else open(); } return; }
    if (!root.open) return; if (e.code === 'F9' && pages[at].hold) { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) pages[at].hold!(true); return; } if (e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) hide(); return; } if (!root.contains(e.target as Node)) e.stopImmediatePropagation();
  }, true);
  addEventListener('keyup', e => { if (e.code === 'F9') pages[at].hold?.(false); }, true); addEventListener('blur', () => { pages[at].hold?.(false); });
  // the keys belong to the menu: the game never hears of them, the menu itself does
  for (const t of ['keydown', 'keyup'] as const) root.addEventListener(t, e => { e.stopPropagation(); });
  return { el: root, get isOpen() { return root.open; }, open, hide, follow: driving.follow };
}
