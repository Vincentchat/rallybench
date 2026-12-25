/** The keys as the player has set them up. Keys are known by their place on the keyboard (KeyboardEvent.code), so W A S D lies in the same place on every layout; keyName() says what is printed on them here.
 *  Gamepads: pad.ts. */
export const KEY_ACTIONS = ['throttle', 'brake', 'left', 'right', 'handbrake', 'nitro', 'gearUp', 'gearDown', 'camera', 'lookBack', 'reset', 'restart', 'hud', 'lights'] as const;
export type KeyAction = (typeof KEY_ACTIONS)[number];
type Keys = Record<KeyAction, string[]>;
/** Every action has one or more keys, the first one is the one that can be changed. */
export const KEY_DEFAULTS: Readonly<Keys> = {
  throttle: ['KeyW', 'ArrowUp'], brake: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], handbrake: ['Space'], nitro: ['KeyX'], gearUp: ['KeyE', 'ShiftLeft', 'ShiftRight'], gearDown: ['KeyQ', 'KeyZ'], camera: ['KeyC'], lookBack: ['KeyV', 'KeyB'], reset: ['KeyR', 'Backspace'], restart: ['Enter', 'NumpadEnter'], hud: ['KeyH'], lights: ['KeyL'],
};
/** These stay what they are: pause, full screen, and what belongs to the browser or to the system. */
const FIXED = /^(Escape|KeyP|KeyF|F\d+|Tab|CapsLock|(Meta|Control|Alt)(Left|Right)|ContextMenu|PrintScreen|Fn.*|)$/;
export const isFree = (code: string) => !FIXED.test(code);

const STORE = 'trollvei84.keys', copy = (k: Readonly<Keys>) => Object.fromEntries(KEY_ACTIONS.map(a => [a, [...k[a]]])) as Keys;
/** Somebody has saved his keys before an action came into the game: it gets its own key, or one of these when he uses that for something else. */
const SPARE = [...'OGNUTMYIJK1234567890'].map(c => (c < 'A' ? 'Digit' : 'Key') + c);
let now: Keys | null = null;
function load(): Keys {
  const c = copy(KEY_DEFAULTS); try {
    const o = JSON.parse(localStorage.getItem(STORE) ?? 'null'), own = KEY_ACTIONS.filter(a => Array.isArray(o?.[a]) && o[a].length), all: string[] = own.flatMap(a => o[a]);
    if (all.length && all.every(q => typeof q === 'string' && isFree(q)) && new Set(all).size === all.length) for (const a of [...own, ...KEY_ACTIONS.filter(a => !own.includes(a))]) { if (own.includes(a)) { c[a] = [...o[a]]; continue; } const free = [...c[a], ...SPARE].filter(q => !all.includes(q)), usual = free.filter(q => c[a].includes(q)); c[a] = usual.length ? usual : free.slice(0, 1); all.push(...c[a]); }
  } catch { /* no storage, or something else in it: the defaults */ } return c;
}
export const keysOf = (a: KeyAction): readonly string[] => (now ??= load())[a];
export function actionOf(code: string): KeyAction | null { const k = now ??= load(); for (const a of KEY_ACTIONS) if (k[a].includes(code)) return a; return null; }
const save = () => { try { localStorage.setItem(STORE, JSON.stringify(now)); } catch { /* for this visit only */ } };

/** Another key for an action. Whoever had it takes the old one in exchange, so no action is ever without a key. false = this key cannot be chosen. */
export function assignKey(a: KeyAction, code: string): boolean {
  if (!isFree(code)) return false; const k = now ??= load(), old = k[a][0], other = actionOf(code); if (code === old) return true;
  if (other === a) k[a] = [code, ...k[a].filter(q => q !== code)]; else { if (other) { k[other] = k[other].filter(q => q !== code); if (!k[other].length) k[other] = [old]; } k[a] = [code, ...k[a].slice(1)]; }
  save(); return true;
}
export function resetKeys() { now = copy(KEY_DEFAULTS); try { localStorage.removeItem(STORE); } catch { /* private window */ } }

const NAMES: Record<string, string> = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'Right Shift', Enter: 'Enter', NumpadEnter: 'Num Enter', Backspace: 'Backspace', Delete: 'Del', Insert: 'Ins', PageUp: 'Page up', PageDown: 'Page down', Home: 'Home', End: 'End' };
/** The letters that are printed on the keys here: a French keyboard has Z where this file says KeyW. Only some browsers tell; else the English ones stand there. */
let printed: { get(code: string): string | undefined } | null = null;
if (typeof navigator !== 'undefined') (navigator as any).keyboard?.getLayoutMap?.().then((m: any) => { printed = m; }, () => { /* the English ones */ });
export const keyName = (code: string): string => NAMES[code] ?? (printed?.get(code)?.toUpperCase() || code.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Num '));
/** The first key of an action as the hints write it: one word. */
export const keyFor = (a: KeyAction) => keyName(keysOf(a)[0]).replace(/ /g, '_');
