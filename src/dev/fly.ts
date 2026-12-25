/** F8, not in a release: the camera leaves the car and flies wherever one wants, while the game stands still exactly where it is. For looking at things closely, for pictures, and for telling somebody where something is wrong: the guide shows the place on the road.
 *  This file moves the camera and has the keys for itself. The app (src/app/app.ts) stops the game, draws `view`, and goes on afterwards as if nothing had been. */
import { mat4 } from '../core/math';
import type { Game } from '../game/game';
import { keyName } from '../game/keys';
import type { CameraMode } from '../types';
import { h } from '../ui/dom';

export interface FlyHost {
  canvas: HTMLCanvasElement; game(): Game;
  /** '' = go on, null = not now, else the reason that is shown */
  refuse(): string | null;
  /** the game stops or goes on */
  hold(on: boolean): void; lights(): void; fullscreen(): void;
  /** the F10 menu while it is open beside the picture */ beside(): HTMLElement | null;
}

/** To the right, ahead, up. */
const MOVE: Record<string, readonly [number, number, number]> = { KeyW: [0, 1, 0], ArrowUp: [0, 1, 0], KeyS: [0, -1, 0], ArrowDown: [0, -1, 0], KeyA: [-1, 0, 0], ArrowLeft: [-1, 0, 0], KeyD: [1, 0, 0], ArrowRight: [1, 0, 0], KeyE: [0, 0, 1], KeyQ: [0, 0, -1] };
/** Metres a second: as it is, with Shift, with Space. Seconds in which it gets there. */
const WALK = 8, RUN = 39, CREEP = 1.2, SOFT = .08;
/** Radians for a pixel of the mouse at 66 degrees; steepest view up and down; opening of the lens in degrees; nearest to the ground, m; up to this distance from the road its height is known. */
const TURN = .0021, STEEP = 1.553, WIDE = 99, LONG = 8, GROUND = .08, KNOWN = 24;
const STYLE = `#dev-fly { position: fixed; left: 24px; bottom: 22px; display: grid; grid-template-columns: auto auto; gap: 5px 14px; padding: 14px 18px; background: rgba(19, 22, 21, .86); color: #efeadd; font: 500 14px/1.35 Trollvei, Bahnschrift, Arial, sans-serif; pointer-events: none; user-select: none; }
#dev-fly[hidden] { display: none; } #dev-fly b { font-weight: 600; color: #f7b71d; } #dev-fly > :is(h2, p) { grid-column: 1 / -1; margin: 0; } #dev-fly h2 { font-size: 17px; } #dev-fly p { font-variant-numeric: tabular-nums; }`;

export class Fly {
  on = false;
  readonly view = { mode: 'free' as CameraMode, matrix: mat4.create(), fov: 66, inCar: null, car: mat4.create() as ArrayLike<number>, cut: true, /** the view that it left */ from: 'cockpit' as CameraMode, /** place on the road that is nearest to the camera, m */ s: 0 };
  private x = 0; private y = 0; private z = 0; private yaw = 0; private pitch = 0; private v = [0, 0, 0]; private keys = new Set<string>(); private home = [0, 0, 0, 0, 0, 66]; private before = 0; private locked = false; private quiet = 0; private guide = true; private save = false; /** the mouse button went down on the picture */ private drag = false; private at = { s: 0, d: 0 };
  private where = h('p'); private text = h('h2', '', 'Free camera'); private box = h('div', '', this.text); private timer = 0;

  constructor(private host: FlyHost) {
    const css = h('style'), k = (...c: string[]) => c.map(keyName).join(' '); css.textContent = STYLE; document.head.append(css); this.box.id = 'dev-fly'; this.box.hidden = true; document.body.append(this.box);
    for (const [key, what] of [['Mouse', 'look, wheel: zoom'], [k('KeyW', 'KeyA', 'KeyS', 'KeyD'), 'move'], [k('KeyQ', 'KeyE'), 'down, up'], ['Shift, Space', 'faster, slower'], [k('KeyT'), 'from above and back'], [k('KeyL'), 'lights of the car'], [k('KeyP'), 'save a picture'], ['Home', 'where it began'], ['F10', 'tune the picture'], [k('KeyH'), 'hide this'], ['F8, Esc', 'back to the game']]) this.box.append(h('b', '', key), h('span', '', what)); this.box.append(this.where);
    addEventListener('keydown', this.key, true); addEventListener('keyup', e => { this.keys.delete(e.code); }, true); addEventListener('blur', () => { this.keys.clear(); });
    addEventListener('pointermove', e => { if (!this.on || !(this.locked || e.buttons && this.drag)) return; const k = TURN * this.view.fov / 66, far = (q: number) => Math.max(-250, Math.min(250, q)) * k; this.yaw += far(e.movementX); this.pitch = Math.max(-STEEP, Math.min(STEEP, this.pitch - far(e.movementY))); });
    addEventListener('pointerdown', e => { if (!this.on) return; const P = host.beside(); this.drag = !P?.contains(e.target as Node); if (P && this.drag) (document.activeElement as HTMLElement | null)?.blur?.(); else if (!P && !this.locked) this.grab(); }); addEventListener('wheel', e => { if (this.on && !host.beside()?.contains(e.target as Node)) this.view.fov = Math.max(LONG, Math.min(WIDE, this.view.fov * Math.exp(Math.sign(e.deltaY) * .103))); }, { passive: true });
    // Esc takes the mouse out of the page, and mostly nobody hears of the key: that is the way back too. Another window that comes to the front, and full screen, take it as well
    document.addEventListener('pointerlockchange', () => { const had = this.locked; this.locked = document.pointerLockElement === host.canvas; if (had && !this.locked && this.on) setTimeout(() => { if (this.on && !this.locked && document.hasFocus() && performance.now() > this.quiet) this.leave(); }, 80); });
  }
  /** The mouse goes back to the page, and the camera stays out. */
  release() { if (!this.on || !this.locked) return; this.quiet = performance.now() + 1500; document.exitPointerLock(); }
  private grab() { try { (this.host.canvas.requestPointerLock() as unknown as Promise<void> | undefined)?.catch?.(() => { /* then by dragging */ }); } catch { /* the same */ } }

  private key = (e: KeyboardEvent) => {
    if (e.code === 'F8' && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) { if (this.on) this.leave(); else this.enter(); } return; }
    if (!this.on || e.ctrlKey || e.metaKey || /^F\d+$/.test(e.code)) return;
    // beside the menu: what is typed there stays there, and so do the arrows; the letters still fly
    const P = this.host.beside(), t = e.target as HTMLInputElement; if (P && (e.code === 'Escape' || P.contains(t) && (!/^(Key|Shift)/.test(e.code) || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) && t.type !== 'range'))) return; e.preventDefault(); e.stopImmediatePropagation(); this.keys.add(e.code); if (e.repeat) return;
    if (e.code === 'Escape') this.leave(); else if (e.code === 'KeyH') { this.guide = !this.guide; this.box.hidden = !this.guide; } else if (e.code === 'KeyL') this.host.lights(); else if (e.code === 'KeyP') this.save = true;
    else if (e.code === 'KeyT') { if (this.pitch <= -STEEP) this.pitch = this.before; else { this.before = this.pitch; this.pitch = -STEEP; } } else if (e.code === 'Home') { this.put(this.home); this.view.cut = true; } else if (e.code === 'KeyF') { this.quiet = performance.now() + 1500; this.host.fullscreen(); }
  };

  enter() {
    const no = this.host.refuse(); if (no === null) return; if (no) { this.say(no); return; } const v = this.host.game().view, m = v.matrix, c = v.car; let p = [m[12], m[13], m[14]], f = [-m[8], -m[9], -m[10]];
    // the cabin is only made to be seen from the seat: from there the camera steps out behind the car
    if (v.mode === 'cockpit' || v.shot === 'cabin') { p = [c[12] - c[4] * 6.4, c[13] - c[5] * 6.4, c[14] + 1.9]; f = [c[12] - p[0], c[13] - p[1], c[14] + .8 - p[2]]; }
    const l = Math.hypot(f[0], f[1], f[2]) || 1; this.home = [p[0], p[1], p[2], Math.atan2(f[0], f[1]), Math.asin(f[2] / l), v.fov]; this.put(this.home); this.view.car = c; this.view.from = v.mode; this.view.cut = true; this.view.s = this.host.game().car.s; this.keys.clear(); this.on = true; clearTimeout(this.timer); this.say(''); this.box.hidden = !this.guide; this.host.hold(true); this.host.canvas.style.cursor = 'grab'; if (!this.host.beside()) this.grab();
  }
  leave() { if (!this.on) return; this.on = false; this.box.hidden = true; this.host.canvas.style.cursor = ''; if (document.pointerLockElement) document.exitPointerLock(); this.host.hold(false); }
  private put(q: number[]) { [this.x, this.y, this.z, this.yaw, this.pitch] = q; this.view.fov = q[5]; this.v = [0, 0, 0]; }
  /** One line for a moment instead of the guide. */
  private say(why: string) { this.text.textContent = why || 'Free camera'; for (const e of [...this.box.children].slice(1) as HTMLElement[]) e.hidden = !!why; if (!why) return; this.box.hidden = false; clearTimeout(this.timer); this.timer = window.setTimeout(() => { if (!this.on) this.box.hidden = true; }, 2500); }

  /** Once per picture, before it is drawn. */
  step(dt: number) {
    const K = this.keys, T = this.host.game().track, q = [0, 0, 0]; for (const c of K) { const m = MOVE[c]; if (m) for (let k = 0; k < 3; k++) q[k] += m[k]; } const l = Math.hypot(q[0], q[1], q[2]) || 1, fast = K.has('ShiftLeft') || K.has('ShiftRight') ? RUN : K.has('Space') ? CREEP : WALK, soft = 1 - Math.exp(-dt / SOFT);
    for (let k = 0; k < 3; k++) this.v[k] += (q[k] / l * fast - this.v[k]) * soft; const [right, ahead, up] = this.v, sn = Math.sin(this.yaw), cs = Math.cos(this.yaw), sp = Math.sin(this.pitch), cp = Math.cos(this.pitch);
    this.x += (cs * right + sn * cp * ahead) * dt; this.y += (-sn * right + cs * cp * ahead) * dt; this.z += (sp * ahead + up) * dt; T.project(this.x, this.y, this.view.s, this.at); this.view.s = this.at.s; const ground = Math.abs(this.at.d) < KNOWN ? T.height(this.at.s, this.at.d) : null; if (ground !== null) this.z = Math.max(this.z, ground + GROUND);
    mat4.lookAlong(this.view.matrix, [this.x, this.y, this.z], [sn * cp, cs * cp, sp], [0, 0, 1]); if (!this.box.hidden) this.where.textContent = `${T.stage.name}  s ${this.at.s.toFixed(1)}  d ${this.at.d.toFixed(1)}${ground === null ? '' : `  ${(this.z - ground).toFixed(1)} m up`}`;
  }
  /** The picture has just been drawn. */
  drawn() {
    this.view.cut = false; if (!this.save) return; this.save = false; const name = `${this.host.game().track.stage.name}-${Math.round(this.at.s)}-${Date.now().toString(36)}.png`.toLowerCase();
    this.host.canvas.toBlob(b => { if (!b) return; const a = h('a') as HTMLAnchorElement; a.href = URL.createObjectURL(b); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }, 'image/png');
  }
}
