/** Settings, one block in the middle: on the left the title, the tabs, Reset and Back; beside them the open tab with its name, its rows and a line of help. Every change counts at once. The rows are data in ../settings.ts; only what is more than a value stands here: graphics levels, full screen, keys, gamepad, steering wheel. */
import { KEY_ACTIONS, assignKey, keyName, keysOf, resetKeys, type KeyAction } from '../../game/keys';
import { wheelProfile } from '../../game/wheel';
import { carFor, hasNitro } from '../../types';
import { h } from '../dom';
import { EntryForm } from '../entry';
import { gamepadRows } from '../gamepad';
import { LEVELS, ROWS, TABS, custom, resetTab, valueOf, withLevel, withSwitch, withValue, type Row, type Tab } from '../settings';
import { wheelPage } from '../wheel';
import { keys } from '../widgets';
import { creditsPage } from './more';
import { Menu, both, button, group, pick, slide, toggle, word, type Control, type Desk, type Page } from './kit';

const KEYS: Record<KeyAction, string> = { throttle: 'Throttle', brake: 'Brake, reverse', left: 'Steer left', right: 'Steer right', handbrake: 'Handbrake', nitro: 'Nitro, exit boost', gearUp: 'Gear up', gearDown: 'Gear down', camera: 'Camera', lookBack: 'Look back', reset: 'Reset car', restart: 'Restart stage', hud: 'Instruments', lights: 'Lights' };
type Device = 'keyboard' | 'gamepad' | 'wheel';

/** root = where the hints live that name buttons; racing = out of the pause: nothing leads away from the race */
export function settingsPage(d: Desk, root: ParentNode, racing = false): Page {
  const m = new Menu(d, 'settings', { title: 'Settings', cls: 'tabbed' }), name = h('h2'), panel = h('div', 'rows'), help = h('p', 'help'); let tab: Tab = 'game', device: Device = 'keyboard', again: (() => void) | null = null, /** the row with the cursor, when its help depends on the value */ row: Row | null = null;
  const say = (t: string) => { row = null; help.textContent = t; }, explain = (r: Row) => { const t = r.help; say(typeof t === 'function' ? t(d.settings) : t); if (typeof t === 'function') row = r; };
  const change = (s: typeof d.settings) => { d.change(s); m.paint(); if (row) explain(row); };
  const control = (r: Row): Control => { const get = () => valueOf(r, d.settings), set = (v: any) => change(withValue(r, d.settings, v)), o = r.kind === 'choice' ? r.options : null; if (r.kind === 'level') { const level = pick(LEVELS, get, set); return r.on ? both(level, toggle(() => r.shown!(d.settings), v => change(withSwitch(r, d.settings, v)))) : level; } return o ? pick(typeof o === 'function' ? () => o(d.settings) : o, get, set) : r.kind === 'scale' ? slide(r.min, r.max, r.step, r.text, get, set) : toggle(get, set); };
  /** The rows of a tab; after = more rows at the end of a group */
  const rows = (after: Record<string, HTMLElement[]> = {}, before: Record<string, HTMLElement[]> = {}) => { let g = ''; const end = () => { panel.append(...after[g] ?? []); }; for (const r of ROWS) if (r.tab === tab && r.group) { if (r.group !== g) { end(); g = r.group; panel.append(group(g), ...before[g] ?? []); } panel.append(m.line(r.label, control(r), () => explain(r))); } end(); };

  const TAB: Record<Tab, () => void> = {
    game() {
      let sure = false, done: string | null = null; const mine = m.line('Remove my world times', word(() => sure ? 'Press again' : done ?? '', async () => { if (!sure) { sure = true; m.paint(); return; } sure = false; done = 'Removing'; m.paint(); done = await d.scores.remove(d.driver.id) ? 'Removed' : 'Not reached, try again later'; m.paint(); }), () => say('Takes everything back that this computer has sent.')); mine.hidden = !d.scores.any;
      rows({ Driver: [mine], Screen: [group('Open Rally'), m.line('Credits', word(() => 'Show', () => d.open(creditsPage(d))), () => say(''))] }, { Driver: [m.line('Name', word(() => h('bdi', '', d.driver.name), () => d.open(new EntryForm(d, false, () => d.close()))), () => say('Stands beside your times.'))] });
    },
    graphics() {
      const seg = m.tabs('seg', LEVELS, () => custom(d.settings) ? null : d.settings.quality, v => change(withLevel(d.settings, v)), { enter: () => say('Sets all of Quality at once.') }), own = h('span', 'custom', 'Custom'); seg.append(own); m.onPaint(() => { own.classList.toggle('on', custom(d.settings)); }); panel.append(seg);
      rows({}, { Display: [m.line('Full screen', toggle(() => !!document.fullscreenElement, () => d.fullscreen()), () => say('F does the same at any time.'))] });
    },
    sound() { rows(); },
    controls() {
      panel.append(m.tabs('seg', [['keyboard', 'Keyboard'], ['gamepad', 'Gamepad'], ['wheel', 'Wheel']] as const, () => device, v => { device = v; show(0); }, { enter: () => say('') }));
      if (device === 'gamepad') { const g = gamepadRows(m, panel, root, say, carFor(d.settings)); m.tick = g.tick; m.key = g.key; again = g.reset; }
      else if (device === 'wheel') { const p = wheelProfile(); panel.append(m.line(p ? p.id.replace(/\s*\(.*$/, '') : 'Steering wheel and pedals', word(() => p ? 'Set up again' : 'Set up', () => d.open(wheelPage(() => { d.close(); show(); }))), () => say('Eight steps: turn, press, done. For paddles choose the manual gearbox.'))); }
      else {
        let wait: KeyAction | null = null; const lines = new Map<KeyAction, HTMLElement>(), paint = () => { for (const [a, e] of lines) e.classList.toggle('wait', a === wait); m.paint(); }, end = () => { wait = null; say(''); paint(); };
        for (const a of KEY_ACTIONS) { if (a === 'nitro' && !hasNitro(carFor(d.settings))) continue; const e = m.line(KEYS[a], word(() => wait === a ? 'Press a key' : keysOf(a).map(k => keys(keyName(k).replace(/ /g, '_'))), () => { wait = a; say('Esc keeps the old one.'); paint(); }), () => { if (wait) end(); }); lines.set(a, e); panel.append(e); }
        m.key = e => { if (!wait) return false; e.preventDefault(); if (e.code === 'Escape') end(); else if (!e.repeat) { if (assignKey(wait, e.code)) end(); else say(`${keyName(e.code)} cannot be used here.`); } return true; }; again = () => { wait = null; resetKeys(); paint(); };
      }
    },
  };
  /** at = which place gets the cursor, missing = the first row */
  const show = (at?: number, /** the cursor stays on the tabs */ stay = false) => { m.forget(panel); panel.replaceChildren(); panel.scrollTop = 0; m.tick = undefined; m.key = undefined; again = null; say(''); name.textContent = TABS.find(t => t[0] === tab)![1]; TAB[tab](); m.paint(); if (m.el.isConnected && !stay) into(at); };
  const into = (at?: number) => { const to = panel.querySelectorAll<HTMLElement>('.spot'); if (to.length) m.focus(to[at ?? (to[0].classList.contains('seg') && tab !== 'graphics' ? 1 : 0)]); };
  const turn = (k: number) => { const to = TABS[TABS.findIndex(t => t[0] === tab) + k]; if (to) { tab = to[0]; show(undefined, m.at?.el === rail); } return !!to; };
  const rail: HTMLElement = m.tabs('rail', TABS, () => tab, v => { tab = v; show(); }, { nav: n => { if (n === 'up') return turn(-1); if (n === 'down') { if (!turn(1)) m.focus(reset); } else if (n === 'right' || n === 'ok') into(); return true; }, enter: () => say('') }); if (!racing) m.icons('settings');
  const foot = (text: string, help: string, ok: () => void, up?: () => void) => m.spot(button(text), { ok, enter: () => say(help), nav: n => { if (n === 'right') into(); else if (n === 'up' && up) up(); else return false; return true; } });
  const reset = foot('Reset', 'This tab as it was at the beginning.', () => m.reset!(), () => m.focus(rail)), back = foot('Back', 'All changes are kept.', () => m.leave());
  /** Out of the rows: up from the first one and left, where left changes nothing, to the tabs; down from the last one to Reset */
  const nav = m.nav.bind(m); m.nav = n => { const q = m.at; if (q && panel.contains(q.el) && (n === 'left' ? !q.step : n === 'up' && q.el === panel.querySelector('.spot'))) { m.focus(rail); return true; } if (q && n === 'down' && q.el === [...panel.querySelectorAll<HTMLElement>('.spot')].filter(e => !e.hidden).at(-1)) { m.focus(reset); return true; } return nav(n); };
  m.turn = k => { turn(k); }; m.reset = () => { if (again) again(); else d.change(resetTab(d.settings, tab), tab === 'graphics'); m.paint(); say('As it was at the beginning.'); };
  m.main.append(h('div', 'side', m.el.querySelector('h1'), rail, h('div', 'space'), reset, back), h('div', 'panel sheet', name, panel, help)); show(); m.first = panel.querySelector('.spot'); m.tips({ tabs: true }); for (const [t, e] of [[document, 'fullscreenchange'], [window, 'resize']] as const) t.addEventListener(e, function on() { if (m.el.isConnected) { m.paint(); if (row) explain(row); } else t.removeEventListener(e, on); }); return m;
}
