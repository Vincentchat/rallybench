/** The rows for the gamepad on the settings page: range and dead zone of the stick, buttons. Works with keyboard, mouse and the pad itself. */
import { ACTIONS, DEFAULTS, HAND_SPEEDS, LIMITS, START, assign, buttonName, isEmptyPort, isOptional, kindOf, padConfig, savePad, sources, tune, type PadAction, type PadKind } from '../game/pad';
import { isWheel } from '../game/wheel';
import { hasHands, hasNitro, type Driving } from '../types';
import { h } from './dom';
import { group, pick, slide, word, type Menu } from './menus/kit';
import { pads, relabel, shownPad } from './widgets';

const LABELS: Record<PadAction, string> = { throttle: 'Throttle', throttle2: 'Throttle, second button', brake: 'Brake, reverse', brake2: 'Brake, second button', handbrake: 'Handbrake', nitro: 'Nitro, exit boost', gearUp: 'Gear up', gearDown: 'Gear down', camera: 'Camera', reset: 'Reset car', lookBack: 'Look back', restart: 'Restart stage', pause: 'Pause' };
const percent = (v: number) => Math.round(v * 100) + ' %';

/** root = where the hints live that name buttons; say = a line of help for the row, or what went wrong; car = what is driven: rows that mean nothing to it are left out */
export function gamepadRows(m: Menu, into: HTMLElement, root: ParentNode, say: (t: string) => void, car: Driving) {
  let kind: PadKind = shownPad(), index = 0, choosing: PadAction | null = null, held = new Set<number>(), used = -1; const name = h('span'), live = h('span'), lines = new Map<PadAction, HTMLElement>();
  const store = (c: Partial<ReturnType<typeof padConfig>>) => { if (!savePad(kind, { ...padConfig(kind), ...c })) say('This browser keeps nothing. It holds for this visit.'); relabel(root, kind); };
  const paint = () => { relabel(root, kind); for (const [a, e] of lines) e.classList.toggle('wait', a === choosing); m.paint(); }, stop = () => { choosing = null; say(''); paint(); };

  into.append(h('div', 'line plain', name, live), group('Stick'));
  for (const [k, label, step, help] of [['full', 'Full lock at', .05, 'How far the stick is pushed for the full lock.'], ['dead', 'Dead zone', .01, 'What a resting thumb does not steer.']] as const) into.append(m.line(label, slide(LIMITS[k][0], LIMITS[k][1], step, percent, () => padConfig(kind)[k], v => store({ [k]: v })), () => say(help)));
  if (hasHands(car)) into.append(m.line('Steering speed', pick(HAND_SPEEDS.map(v => [v, v ? v + '°/s' : 'At once'] as const), () => padConfig(kind).hands, v => store({ hands: v })), () => say('How fast the stick turns the steering wheel. Quick hands: about 700°/s.'))); into.append(group('Buttons'));
  for (const a of ACTIONS) {
    if (a === 'nitro' && !hasNitro(car)) continue;
    const e = m.line(LABELS[a], word(() => { const t = buttonName(kind, padConfig(kind).keys[a]); return choosing === a ? 'Press a button' : t ? pads(t.replace(/ /g, '_')) : 'None'; }, () => { if (a === 'pause') return say('Start always pauses.'); choosing = a; held = pressed(); say(isOptional(a) ? 'The same button again takes it away. Start or Esc keeps it.' : 'Start or Esc keeps the old one.'); paint(); }), () => { if (!choosing) say(''); }); lines.set(a, e); into.append(e);
  }

  const all = () => Array.from(navigator.getGamepads?.() ?? []).filter((g): g is Gamepad => !!g?.connected && !isWheel(g) && !isEmptyPort(g)), pad = () => all().find(g => g.index === index);
  const pressed = () => { const g = pad(); return new Set(g ? sources(g).flatMap((b, i) => b.pressed ? [i] : []) : []); };
  return {
    /** Every picture. true = the buttons are being chosen from, they must not move the cursor. */
    tick(): boolean {
      // the pad that somebody uses is the one to set up
      const list = all(), active = list.find(g => g.buttons.some(b => b.pressed)) ?? list.find(g => g.index === index) ?? list[0]; if (active && !choosing) index = active.index;
      const g = pad(), k = g ? kindOf(g) : kind, x = Math.abs(g?.axes[0] ?? 0), text = (e: HTMLElement, t: string) => { if (e.textContent !== t) e.textContent = t; }; if (k !== kind || used !== index) { kind = k; used = index; paint(); }
      text(name, g ? (kind === 'cube' ? 'GameCube controller' : g.id.replace(/\s*\(.*$/, '')) : 'Press a button on your gamepad'); text(live, g ? `Stick ${percent(x)}, steering ${percent(Math.abs(tune(x, padConfig(kind))))}` : '');
      if (!choosing) return false; const now = pressed(), fresh = [...now].find(i => !held.has(i)); held = now; if (fresh === START) stop(); else if (fresh !== undefined && assign(kind, choosing, fresh)) stop(); return true;
    },
    key(e: KeyboardEvent): boolean { if (!choosing) return false; e.preventDefault(); if (e.code === 'Escape') stop(); return true; },
    reset() { choosing = null; store(DEFAULTS[kind]); paint(); },
  };
}
