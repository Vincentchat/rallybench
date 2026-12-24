/** Set-up of the gamepad: range and dead zone of the stick, buttons. Works with keyboard, mouse and the pad itself. */
import { ACTIONS, DEFAULTS, HAND_SPEEDS, LIMITS, PERSON, START, assign, buttonName, isEmptyPort, isOptional, kindOf, padConfig, savePad, sources, tune, type PadAction, type PadKind } from '../game/pad';
import { isWheel } from '../game/wheel';
import { h } from './dom';
import { relabel, shownPad, type Nav } from './widgets';

const LABELS: Record<PadAction, string> = { throttle: 'Throttle', throttle2: 'Throttle, second button', brake: 'Brake, reverse', brake2: 'Brake, second button', handbrake: 'Handbrake', nitro: 'Nitro, exit boost', gearUp: 'Gear up', gearDown: 'Gear down', camera: 'Camera', reset: 'Back to the road', lookBack: 'Look back', restart: 'Restart stage', pause: 'Pause' };
const STICK = [['full', 'Stick: full lock at', .05], ['dead', 'Stick: dead zone', .01]] as const;

/** root = where the hints live that name buttons */
export function gamepadPage(root: ParentNode, close: () => void) {
  let kind: PadKind = shownPad(), index = 0, choosing: PadAction | null = null, held = new Set<number>(), used = -1;
  const name = h('p', 'wheel-keys'), live = h('p', 'pad-live'), message = h('p', 'wheel-message'); message.setAttribute('role', 'status');
  const rows: { el: HTMLElement; value: HTMLElement; text(): string; change?(d: number): void; ok(): void }[] = [];
  const row = (label: string, text: () => string, ok: () => void, change?: (d: number) => void) => {
    const value = h('span', 'pad-value'), el = h('div', 'row pad-row', h('span', 'name', label), value), i = rows.length;
    el.onclick = () => { select(i); if (!change) ok(); };
    if (change) for (const [sign, d] of [['−', -1], ['+', 1]] as const) { const b = h('button', '', sign); b.type = 'button'; b.tabIndex = -1; b.onclick = () => { select(i); change(d); }; el.append(b); }
    rows.push({ el, value, text, change, ok });
  };
  const set = (k: 'full' | 'dead', step: number, d: number) => { const c = padConfig(kind), [lo, hi] = LIMITS[k]; stored(savePad(kind, { ...c, [k]: Math.round(Math.min(hi, Math.max(lo, c[k] + d * step)) * 100) / 100 })); };
  for (const [k, label, step] of STICK) row(label, () => Math.round(padConfig(kind)[k] * 100) + ' %', () => {}, d => set(k, step, d));
  const turn = (hands: number) => { stored(savePad(kind, { ...padConfig(kind), hands })); if (!message.textContent) message.textContent = hands ? 'Full stick turns a steering wheel this fast. Quick hands: about 700°/s.' : 'The front wheels follow the stick at once.'; };
  row('Stick: steering speed', () => padConfig(kind).hands ? padConfig(kind).hands + '°/s' : 'at once', () => turn(padConfig(kind).hands ? 0 : PERSON), d => turn(HAND_SPEEDS[Math.min(HAND_SPEEDS.length - 1, Math.max(0, HAND_SPEEDS.indexOf(padConfig(kind).hands) + d))]));
  for (const a of ACTIONS) row(LABELS[a], () => choosing === a ? 'press a button…' : buttonName(kind, padConfig(kind).keys[a]) || 'none', () => {
    if (a === 'pause') { message.textContent = 'Start always pauses.'; return; }
    choosing = a; held = pressed(); message.textContent = isOptional(a) ? 'Press the new button, or the same one for none. Start or Esc keeps it.' : 'Press the new button. Start or Esc keeps the old one.'; paint();
  });
  row('Reset to defaults', () => '', () => { stored(savePad(kind, DEFAULTS[kind])); message.textContent = 'Defaults are back.'; });
  row('Back', () => '', close);

  const back = h('button', 'back', 'Back'); back.type = 'button'; back.tabIndex = -1; back.onclick = close;
  const el = h('section', 'page plate wheel-setup pad-setup', h('div', 'body', h('header', '', h('h1', '', 'Gamepad'), back), name, live, ...rows.map(r => r.el), message)); el.tabIndex = -1;
  let at = 0;
  function select(i: number) { at = (i + rows.length) % rows.length; rows.forEach((r, n) => r.el.classList.toggle('sel', n === at)); rows[at].el.scrollIntoView?.({ block: 'nearest' }); }
  function paint() { for (const r of rows) r.value.textContent = r.text(); relabel(root, kind); }
  function stored(ok: boolean) { message.textContent = ok ? '' : 'Storage unavailable. Kept for this visit only.'; paint(); }

  const all = () => Array.from(navigator.getGamepads?.() ?? []).filter((g): g is Gamepad => !!g?.connected && !isWheel(g) && !isEmptyPort(g));
  const pad = () => all().find(g => g.index === index);
  const pressed = () => { const g = pad(); return new Set(g ? sources(g).flatMap((b, i) => b.pressed ? [i] : []) : []); };
  /** Every frame. true = the buttons are being chosen from, they must not move the cursor. */
  function tick(): boolean {
    // the pad that somebody uses is the one to set up
    const list = all(), active = list.find(g => g.buttons.some(b => b.pressed)) ?? list.find(g => g.index === index) ?? list[0];
    if (active && !choosing) index = active.index;
    const g = pad(), k = g ? kindOf(g) : kind;
    if (k !== kind || used !== index) { kind = k; used = index; paint(); }
    name.textContent = g ? (kind === 'cube' ? 'GameCube controller' : g.id.replace(/\s*\(.*$/, '')) : 'Press a button on your gamepad';
    const x = g?.axes[0] ?? 0;
    live.textContent = `Stick ${Math.round(Math.abs(x) * 100)} %  →  steering ${Math.round(Math.abs(tune(x, padConfig(kind))) * 100)} %`;
    if (!choosing) return false;
    const now = pressed(), fresh = [...now].find(i => !held.has(i)); held = now;
    if (fresh === undefined) return true;
    if (fresh === START) cancel(); else if (assign(kind, choosing, fresh)) { choosing = null; message.textContent = ''; paint(); }
    return true;
  }
  function cancel() { choosing = null; message.textContent = ''; paint(); }
  function nav(n: Nav) {
    if (choosing) { if (n === 'back') cancel(); return true; }
    const r = rows[at];
    if (n === 'back') close(); else if (n === 'up') select(at - 1); else if (n === 'down') select(at + 1);
    else if ((n === 'left' || n === 'right') && r.change) r.change(n === 'left' ? -1 : 1); else if (n === 'ok') r.ok();
    return true;
  }
  return { name: 'gamepad', el, nav, tick, open() { el.focus({ preventScroll: true }); select(at); paint(); tick(); } };
}
