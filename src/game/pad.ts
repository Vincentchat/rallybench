/** Gamepads as the player has set them up: stick range, dead zone and buttons. Every pad is rewritten into the standard layout,
 *  so the rest of the game needs to know nothing about this.
 *  A GameCube controller on a USB adapter reports no standard mapping (buttons in another order, triggers as axes);
 *  its layout was measured on a 1a34:f705 adapter. */
import { CURVE } from '../physics/driver.ts';
import { RACK, SIM } from '../physics/params.ts';

const CUBE = /gamecube|mayflash|wup-?028|057e.*0337|0079.*184[36]|1a34.*f705/i;

export type PadKind = 'standard' | 'cube';
export const ACTIONS = ['throttle', 'throttle2', 'brake', 'brake2', 'handbrake', 'nitro', 'gearUp', 'gearDown', 'camera', 'reset', 'lookBack', 'restart', 'pause'] as const;
export type PadAction = (typeof ACTIONS)[number];
/** Actions that can do without a button, −1 = none: the second button for the same pedal (a trigger can give half of it while the button is all of it), the nitro that two modes know, and looking back, which the right stick does as well. */
export const isOptional = (a: PadAction) => a === 'throttle2' || a === 'brake2' || a === 'nitro' || a === 'lookBack';
/** full = share of the stick's way that already counts as all of it; dead = share around the middle that counts as nothing.
 *  hands = how fast the hands turn the steering wheel to where the stick points, degrees per second; 0 = the front wheels follow the thumb at once */
export interface PadConfig { keys: Record<PadAction, number>; full: number; dead: number; hands: number }
/** What can be chosen, the slowest first. People kept up 960°/s for a second at most when they had to get round something (NHTSA, DOT HS 809 875); quick hands are at about 700. */
export const HAND_SPEEDS = [400, 550, 700, 850, 1000, 0], PERSON = 700;

/** Button of the standard layout that the game reads for an action. */
const OUT: Record<PadAction, number> = { throttle: 7, throttle2: 7, brake: 6, brake2: 6, handbrake: 0, nitro: 16, gearUp: 5, gearDown: 4, camera: 2, reset: 3, lookBack: 1, restart: 8, pause: 9 };
export const DEFAULTS: Record<PadKind, PadConfig> = {
  standard: { keys: { ...OUT, throttle2: -1, brake2: -1, nitro: 10 }, full: 1, dead: .06, hands: 0 },
  // the stick of a GameCube controller ends well short of 1. A and B are pedals to the floor, R and L the same ones by degrees; the gears are on the D-pad, right and left. Y is the nitro; that leaves no button for looking back, the C-stick does it
  cube: { keys: { throttle: 1, throttle2: 5, brake: 2, brake2: 4, handbrake: 0, nitro: 3, gearUp: 15, gearDown: 14, camera: 7, reset: 13, lookBack: -1, restart: 12, pause: 9 }, full: .65, dead: .08, hands: 0 },
};
export const LIMITS = { full: [.35, 1], dead: [0, .25] } as const;
const NAMES: Record<PadKind, string[]> = {
  standard: ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'LS', 'RS', '↑', '↓', '←', '→'],
  cube: ['X', 'A', 'B', 'Y', 'L', 'R', '', 'Z', '', 'Start', '', '', '↑', '↓', '←', '→'],
};
/** Buttons that know more than on and off. */
const ANALOG: Record<PadKind, number[]> = { standard: [6, 7], cube: [4, 5] };
/** Start stays what it is: it pauses, and it gets out of choosing a button. */
export const START = 9;

export const isCube = (g: Gamepad) => g.mapping !== 'standard' && CUBE.test(g.id);
export const kindOf = (g: Gamepad): PadKind => isCube(g) ? 'cube' : 'standard';
/** The adapter shows every port as a gamepad, the empty ones too: both triggers far below their rest. */
export const isEmptyPort = (g: Gamepad) => isCube(g) && g.axes[3] === -1 && g.axes[4] === -1 && !g.buttons.some(b => b.pressed);

const copy = (c: PadConfig): PadConfig => ({ keys: { ...c.keys }, full: c.full, dead: c.dead, hands: c.hands });
const cache: Partial<Record<PadKind, PadConfig>> = {};
const store = (kind: PadKind) => 'rallybench.pad.' + kind;
/** A set-up from before there were second buttons: the gears leave the triggers of the GameCube controller, if they were still there, and the triggers become pedals. */
function second(kind: PadKind, keys: Record<PadAction, number>) {
  if ('throttle2' in keys) return; const k = keys as Record<PadAction, number>, free = (b: number) => !ACTIONS.some(a => k[a] === b); k.throttle2 = k.brake2 = -1; if (kind !== 'cube') return;
  for (const [a, from, to] of [['gearUp', 5, 15], ['gearDown', 4, 14]] as const) if (k[a] === from && free(to)) k[a] = to; if (free(5)) k.throttle2 = 5; if (free(4)) k.brake2 = 4;
}
/** A set-up from before the nitro had a button of its own. On the GameCube controller it gets Y, if that still puts the car back on the road: this goes to the button that looked back. Otherwise it gets its usual button when that is free, or none. */
function nitro(kind: PadKind, keys: Record<PadAction, number>) {
  if ('nitro' in keys) return; const k = keys as Record<PadAction, number>, b = DEFAULTS[kind].keys.nitro; k.nitro = -1; if (kind === 'cube' && k.reset === b && k.lookBack >= 0) { k.reset = k.lookBack; k.lookBack = -1; } if (!ACTIONS.some(a => k[a] === b)) k.nitro = b;
}
export function padConfig(kind: PadKind): PadConfig {
  const known = cache[kind]; if (known) return known;
  const c = copy(DEFAULTS[kind]);
  try {
    const s = JSON.parse(localStorage.getItem(store(kind)) ?? 'null');
    for (const k of ['full', 'dead'] as const) if (typeof s?.[k] === 'number' && s[k] >= LIMITS[k][0] && s[k] <= LIMITS[k][1]) c[k] = s[k];
    if (HAND_SPEEDS.includes(s?.hands)) c.hands = s.hands;
    if (s?.keys && typeof s.keys === 'object') { second(kind, s.keys); nitro(kind, s.keys); }
    const keys = ACTIONS.map(a => s?.keys?.[a]), used = keys.filter(i => i !== -1);
    if (keys.every((i, n) => (i === -1 && !NEEDED.has(ACTIONS[n])) || (Number.isInteger(i) && NAMES[kind][i])) && new Set(used).size === used.length && s.keys.pause === START) ACTIONS.forEach((a, i) => { c.keys[a] = keys[i]; });
  } catch { /* no storage, or something else in it: the defaults */ }
  return cache[kind] = c;
}
/** false = it counts for this visit only */
export function savePad(kind: PadKind, c: PadConfig): boolean {
  cache[kind] = copy(c);
  try { localStorage.setItem(store(kind), JSON.stringify(c)); return true; } catch { return false; }
}
/** There are more actions than buttons on some pads, so any of them may have to go without, but not these. */
const NEEDED = new Set<PadAction>(['throttle', 'brake', 'pause']);
/** Give an action a button. Whoever had it gets the old one in exchange, or a free one, or none; a pedal then takes over its second button. The same button again takes it away from an action that can do without. */
export function assign(kind: PadKind, action: PadAction, button: number): boolean {
  if (action === 'pause' || button === START || !NAMES[kind][button]) return false;
  const c = copy(padConfig(kind)), old = c.keys[action], other = ACTIONS.find(a => c.keys[a] === button);
  if (other === action) { if (isOptional(action)) c.keys[action] = -1; }
  else {
    if (other) c.keys[other] = old >= 0 || isOptional(other) ? old : NAMES[kind].findIndex((n, i) => n && i !== START && !ACTIONS.some(a => c.keys[a] === i));
    c.keys[action] = button; for (const [a, b] of [['throttle', 'throttle2'], ['brake', 'brake2']] as const) if (c.keys[a] < 0) { c.keys[a] = c.keys[b]; c.keys[b] = -1; }
  }
  savePad(kind, c); return true;
}
export const buttonName = (kind: PadKind, button: number) => NAMES[kind][button] ?? '';

/** The buttons of the pad in its own order. The L and R of a GameCube controller are on axes, with a click at the end: here they are analog buttons 4 and 5. */
export function sources(g: Gamepad): { pressed: boolean; value: number }[] {
  const b = Array.from(g.buttons, q => ({ pressed: q.pressed || q.value > .5, value: q.pressed && !q.value ? 1 : q.value }));
  if (isCube(g)) for (const [i, axis, rest, end] of [[4, 3, -.7, .84], [5, 4, -.83, .905]]) {
    // before the first input all axes read exactly 0, which a real trigger never does
    const raw = g.axes[axis] ?? 0, v = b[i]?.pressed ? 1 : raw ? Math.min(1, Math.max(0, (raw - rest) / (end - rest))) : 0;
    b[i] = { pressed: v > .5, value: v < .1 ? 0 : v };
  }
  return b;
}

/** A stick axis with dead zone and range of the player, −1 … 1. */
export const tune = (v: number, c: PadConfig) => Math.sign(v) * Math.min(1, Math.max(0, Math.abs(v) - c.dead) / (c.full - c.dead));

/** Hands on a steering wheel, between the thumb and the car. They need their time to turn it away from the middle; back to the middle it runs through them, as fast as the castor pulls. */
export class Hands {
  private at = 0;
  /** where they are, −1 … 1 */
  get turned() { return this.at; }
  /** to = the stick; speed = degrees of the steering wheel per second; way = how far the front wheels go to full stick, left and right, rad (Driver.travel). Gives the stick that a slower thumb would have moved. */
  turn(to: number, speed: number, [left, right]: readonly [number, number], dt: number): number {
    const goal = Math.sign(to) * Math.abs(to) ** CURVE, k = this.at;
    // the part of the way that leads to the middle, then the part that leads away from it
    const stop = k * goal > 0 ? Math.sign(k) * Math.min(Math.abs(k), Math.abs(goal)) : 0, back = Math.abs(k - stop), run = SIM.rate / (k < 0 ? left : right), need = back / run;
    if (need > dt) this.at = k - Math.sign(k) * run * dt;
    else { const push = speed / RACK * Math.PI / 180 / (goal < 0 ? left : right) * (dt - need), rest = goal - stop; this.at = stop + Math.sign(rest) * Math.min(Math.abs(rest), push); }
    return Math.sign(this.at) * Math.abs(this.at) ** (1 / CURVE);
  }
}

/** firm: how hard a button without degrees steps on the brake. manual: somebody changes gears; else the buttons for it are free. drive: the buttons as set up. menu: A chooses, B goes back, X deletes, on every pad. An empty port is null. */
export function standardPad(g: Gamepad | null, use: 'drive' | 'menu', { firm = 1, manual = true } = {}): Gamepad | null {
  if (!g || isEmptyPort(g)) return null;
  const cube = isCube(g), kind = kindOf(g), c = padConfig(kind), raw = sources(g);
  const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }));
  const put = (to: number, from: number, share = 1) => { const q = raw[from], v = (q?.value ?? 0) * share; if (q && (q.pressed || v > 0) && v >= buttons[to].value) buttons[to] = { pressed: q.pressed, value: v }; };
  if (use === 'menu') { if (cube) for (const [to, from] of [[0, 1], [1, 2], [2, 0], [9, 9], [12, 12], [13, 13], [14, 14], [15, 15]]) put(to, from); else raw.forEach((_, i) => put(i, i)); }
  else {
    const does = ACTIONS.filter(a => manual || (a !== 'gearUp' && a !== 'gearDown')); for (const a of does) put(OUT[a], c.keys[a], OUT[a] === OUT.brake && !ANALOG[kind].includes(c.keys[a]) ? firm : 1);
    // the D-pad steers, and a press of the right stick looks back, where the player has given them nothing else to do
    const free = (i: number) => !does.some(a => c.keys[a] === i);
    for (const i of [14, 15]) if (free(i)) put(i, i);
    if (!cube && free(11)) put(11, 11);
  }
  // left stick, then the right one (C-stick: axis 5 sideways, axis 2 up and down)
  const c2 = (v = 0) => Math.sign(v) * Math.min(1, Math.max(0, Math.abs(v) - .08) / .6);
  const axes = [tune(g.axes[0] ?? 0, c), tune(g.axes[1] ?? 0, c), cube ? c2(g.axes[5]) : g.axes[2] ?? 0, cube ? c2(g.axes[2]) : g.axes[3] ?? 0];
  return { id: g.id, index: g.index, connected: g.connected, mapping: cube ? 'standard' : g.mapping, timestamp: g.timestamp, axes, buttons } as unknown as Gamepad;
}
