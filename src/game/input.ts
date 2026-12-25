/** Keyboard, mouse and gamepads, all at once: whoever does more wins. Keys are read by their place on the keyboard, so W A S D works on every layout. */
import type { DriveInput } from '../types.ts';
import { Wheel, calibrated, isWheel } from './wheel.ts';
import { Hands, kindOf, padConfig, standardPad } from './pad.ts';
import { actionOf, keysOf, type KeyAction } from './keys.ts';
import { CURVE, newInput } from '../physics/driver.ts';
import { clamp } from './mat.ts';

export type Action = 'pause' | 'camera' | 'restart' | 'reset' | 'hud' | 'lights' | 'shiftUp' | 'shiftDown' | 'away';
/** What happens once when a key goes down; which key it is stands in keys.ts, only the pause is always the same. */
const ONCE: Partial<Record<KeyAction, Action>> = { camera: 'camera', restart: 'restart', reset: 'reset', hud: 'hud', lights: 'lights', gearUp: 'shiftUp', gearDown: 'shiftDown' };
const onceOf = (code: string): Action | undefined => { if (code === 'Escape' || code === 'KeyP') return 'pause'; const a = actionOf(code); return a ? ONCE[a] : undefined; };
/** Keys that would do something in the browser: leave the page for its buttons, open the search. (Ctrl is not used at all: with W it closes the tab.) */
const EAT = new Set(['Tab', 'Slash', 'Quote']);
/** Standard layout, after pad.ts has applied the player's set-up: left stick steers, RT throttle, LT brake, A handbrake, B look back, X camera, Y back to the road, RB / LB gears, View restart, Menu pause, 16 (none of the pad itself) nitro. (A GameCube controller: A or R throttle, B or L brake, X handbrake, Y nitro, D-pad gears.) */
const PAD: Record<number, Action> = { 5: 'shiftUp', 4: 'shiftDown', 2: 'camera', 3: 'reset', 8: 'restart', 9: 'pause' };
/** The keys for driving are held. */
const HOLD = new Set<KeyAction>(['throttle', 'brake', 'left', 'right', 'handbrake', 'nitro']), sideOf = (code: string, old: number) => { const a = actionOf(code); return a === 'left' ? -1 : a === 'right' ? 1 : old; };

export class Input {
  private wheel = new Wheel();
  private focused = true;
  readonly drive: DriveInput = newInput();
  /** true while a stick or trigger is in use */
  analogSteer = false; analogPedals = false;
  /** the steering comes from a steering wheel */
  rim = false;
  /** Set by the game before every poll: how hard a key or a button steps on the brake, 0 … 1 (a trigger or pedal says so itself); somebody changes the gears */
  firm = 1; manual = true;
  /** Set by the game before every poll: how far full stick turns the front wheels at the moment, to the left and to the right, rad (Driver.travel); null = nobody drives, a stick needs no hands */
  travel: readonly [number, number] | null = null; private hands: (Hands | undefined)[] = [];
  /** view: to the right, up (rad), backwards, zoom (1 = as set) */
  readonly look = { yaw: 0, pitch: 0, back: false, zoom: 1 };
  /** actions of this frame */
  readonly actions = new Set<Action>();
  /** false: keys are left to the menu */
  enabled = true;
  /** the right stick pressed is the button to talk to the other driver (src/ui/voice.ts), not to look back */
  talks = false;
  /** keys that are held, the last one pressed at the end; keys that went down since the last picture: a tap between two pictures counts for one */
  private down = new Set<string>(); private fresh = new Set<string>(); private pad: boolean[] = []; private drag = false; private idle = 9; private mx = 0; private my = 0; private off: (() => void)[] = []; private queue: Action[] = []; private rumbleT = 0;

  /** Listen to a page. `area` = element in which the mouse turns the view. */
  attach(win: Window = window, area: HTMLElement | null = null) {
    const on = (t: EventTarget, n: string, f: (e: any) => void, o?: AddEventListenerOptions) => { t.addEventListener(n, f, o); this.off.push(() => t.removeEventListener(n, f, o)); };
    on(win, 'keydown', (e: KeyboardEvent) => {
      // Cmd and Alt lie beside the space bar and are hit by mistake: with an arrow they would leave the page, with S open a window. So the keys for driving stay with the game; all others belong to the browser then
      const act = actionOf(e.code), hold = !!act && HOLD.has(act); if (!this.enabled || (!hold && (e.metaKey || e.altKey)) || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement)?.tagName ?? '')) return; if (hold || onceOf(e.code) || (EAT.has(e.code) && !e.ctrlKey)) e.preventDefault();
      // a repeated key is still held: it was pressed before the game listened, or before the window lost the focus
      this.down.add(e.code); if (e.repeat) return; this.fresh.add(e.code); const a = onceOf(e.code); if (a) this.queue.push(a);
    });
    // macOS says nothing about keys that are let go while Cmd is down: better none is held then than one for ever
    on(win, 'keyup', (e: KeyboardEvent) => { this.down.delete(e.code); if (e.key === 'Meta') this.down.clear(); }); on(win, 'blur', () => { this.down.clear(); this.fresh.clear(); this.drag = false; }); if (win.document) on(win.document, 'visibilitychange', () => { if (win.document.hidden) this.queue.push('away'); });
    on(win, 'blur', () => { this.focused = false; if (this.wheel.active) this.queue.push('away'); this.wheel.reset(); });
    on(win, 'focus', () => { this.focused = true; });
    on(win, 'gamepaddisconnected', (e: GamepadEvent) => {
      if (this.wheel.active && calibrated(e.gamepad)) { this.wheel.reset(); this.queue.push('away'); }
    });
    if (area) { on(area, 'pointerdown', (e: PointerEvent) => { if (this.enabled) { this.drag = true; area.setPointerCapture?.(e.pointerId); } }); on(area, 'pointerup', (e: PointerEvent) => { if (!e.buttons) this.drag = false; }); on(area, 'pointercancel', () => { this.drag = false; }); on(area, 'pointermove', (e: PointerEvent) => { if (this.drag) { this.mx += e.movementX; this.my += e.movementY; } }); on(area, 'contextmenu', (e: Event) => e.preventDefault()); on(area, 'wheel', (e: WheelEvent) => { if (this.enabled) this.look.zoom = clamp(this.look.zoom * Math.exp(e.deltaY * .0012), .45, 1.5); }, { passive: true }); }
  }
  dispose() { this.off.forEach(f => f()); this.off = []; this.down.clear(); this.fresh.clear(); }
  /** Forget everything that is held down. */
  clear() { this.down.clear(); this.fresh.clear(); this.queue.length = 0; this.actions.clear(); this.hands.length = 0; }
  has(...k: string[]) { for (const q of k) if (this.down.has(q) || this.fresh.has(q)) return true; return false; }
  /** −1, 0 or 1. Both sides at once: the key that was pressed last counts, so a quick change from one side to the other does not wait for the first finger. */
  private side() { let x = 0; for (const q of this.fresh) x = sideOf(q, x); for (const q of this.down) x = sideOf(q, x); return x; }

  /** Once per frame, before the physics. */
  poll(dt: number) {
    const o = this.drive, L = this.look; this.actions.clear(); for (const a of this.queue) this.actions.add(a); this.queue.length = 0; this.analogSteer = this.analogPedals = this.rim = false;
    let steer = this.enabled ? this.side() : 0, gas = this.enabled && this.has(...keysOf('throttle')) ? 1 : 0, brake = this.enabled && this.has(...keysOf('brake')) ? this.firm : 0, hand = this.enabled && this.has(...keysOf('handbrake')) ? 1 : 0, nitro = this.enabled && this.has(...keysOf('nitro')) ? 1 : 0, lx = (this.has('Numpad6') ? 1 : 0) - (this.has('Numpad4') ? 1 : 0), ly = (this.has('Numpad8') ? 1 : 0) - (this.has('Numpad2') ? 1 : 0), back = this.has(...keysOf('lookBack')); this.fresh.clear();
    const pads = this.enabled && typeof navigator !== 'undefined' ? navigator.getGamepads?.() ?? [] : [];
    const armed = this.wheel.active, wheel = this.focused && this.enabled ? this.wheel.poll(pads) : null;
    if (!this.enabled) { this.wheel.reset(); this.hands.length = 0; }
    if (armed && this.enabled && !wheel) this.actions.add('away');
    for (const raw of pads) {
      if (!raw || !raw.connected || calibrated(raw)) continue; const g = standardPad(raw, 'drive', this); if (!g) continue; const dead = (x: number, z: number) => Math.abs(x) < z ? 0 : (x - Math.sign(x) * z) / (1 - z), b = (i: number) => g.buttons[i]?.value ?? 0, speed = padConfig(kindOf(raw)).hands, x = speed && this.travel ? (this.hands[raw.index] ??= new Hands()).turn(clamp(g.axes[0] ?? 0, -1, 1), speed, this.travel, dt) : g.axes[0] ?? 0, rt = dead(b(7), .03), lt = dead(b(6), .03);
      if (Math.abs(x) > Math.abs(steer)) { steer = clamp(x, -1, 1); this.analogSteer = true; } if (b(14) > .5) steer = -1; if (b(15) > .5) steer = 1; if (rt > gas) { gas = rt; this.analogPedals = true; } if (lt > brake) { brake = lt; this.analogPedals = true; } hand = Math.max(hand, b(0)); if (b(16) > .5) nitro = 1; const rx = dead(g.axes[2] ?? 0, .15), ry = dead(g.axes[3] ?? 0, .15); if ((rx || ry) && g.mapping === 'standard') { lx = rx; ly = -ry; } if (b(1) > .5 || (b(11) > .5 && !this.talks)) back = true;
      for (const k in PAD) { const i = +k, p = b(i) > .5; if (p && !this.pad[i]) this.actions.add(PAD[i]); this.pad[i] = p; }
    }
    if (wheel) {
      // Invert the driver's stick curve so the calibrated rim maps linearly to the driver's demand.
      // The ordinary analogue path keeps replay and leaderboard verification identical.
      if (Math.abs(wheel.steer) >= Math.abs(steer)) {
        steer = Math.sign(wheel.steer) * Math.pow(Math.abs(wheel.steer), 1 / CURVE); this.analogSteer = this.rim = true;
      }
      // A fully released pedal is also an analogue sample. Keep the keyboard ramp for keys alone.
      if (wheel.gas || wheel.brake || (!gas && !brake)) this.analogPedals = true;
      gas = Math.max(gas, wheel.gas); brake = Math.max(brake, wheel.brake);
      if (wheel.hand) hand = 1;
      if (wheel.shiftUp) this.actions.add('shiftUp');
      if (wheel.shiftDown) this.actions.add('shiftDown');
    }
    o.steer = steer; o.throttle = gas; o.brake = brake; o.handbrake = hand; o.nitro = nitro; o.clutch = 0; o.shiftUp = this.actions.has('shiftUp'); o.shiftDown = this.actions.has('shiftDown'); o.reset = this.actions.has('reset');
    // Looking around: all the way round, with any button of the mouse or with the right stick. While the car drives, the eyes go back to the road a moment after the hand has let go; when it stands, the view stays where it was left.
    const [l, r] = this.reach, all = l === -Infinity, held = this.drag || !!(lx || ly); if (this.mx || this.my) { L.yaw += this.mx * .0050; L.pitch -= this.my * .0034; this.mx = this.my = 0; }
    if (lx || ly) { if (this.moving || !all) { L.yaw += (lx * 1.5 - L.yaw) * (1 - Math.exp(-dt * 7)); L.pitch += (ly * .5 - L.pitch) * (1 - Math.exp(-dt * 7)); } else { L.yaw += lx * 2.6 * dt; L.pitch += ly * 1.2 * dt; } }
    L.yaw = all ? L.yaw - 2 * Math.PI * Math.round(L.yaw / (2 * Math.PI)) : clamp(L.yaw, l, r); L.pitch = clamp(L.pitch, this.low, .55); this.idle = held ? 0 : this.idle + dt; if (this.moving && this.idle > (this.wasStick ? .15 : .7) && !this.keep) { const k = Math.exp(-dt * 3.6); L.yaw = Math.abs(L.yaw) < 1e-4 ? 0 : L.yaw * k; L.pitch = Math.abs(L.pitch) < 1e-4 ? 0 : L.pitch * k; } if (held) this.wasStick = !this.drag; L.back = back;
  }
  /** the view stays where the mouse left it, also while the car drives (photo mode) */
  keep = false;
  /** Set by the game before every poll: does the car drive? How far may the view turn, rad to the left and to the right; -Infinity, Infinity = all the way round. And how far down */
  moving = false; reach: readonly [number, number] = [-Infinity, Infinity]; low = -1.35;
  private wasStick = false;

  /** Shake all gamepads: strong = heavy motor, weak = light motor, 0 … 1. */
  rumble(strong: number, weak: number, dt: number) {
    this.rumbleT -= dt; if (this.rumbleT > 0 || typeof navigator === 'undefined' || !navigator.getGamepads || (strong < .02 && weak < .02)) return; this.rumbleT = .05;
    for (const g of navigator.getGamepads()) { if (g && isWheel(g)) continue; const v = (g as any)?.vibrationActuator; if (v?.playEffect) v.playEffect('dual-rumble', { duration: 90, strongMagnitude: clamp(strong, 0, 1), weakMagnitude: clamp(weak, 0, 1) }).catch(() => {}); }
  }
}
