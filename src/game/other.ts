/** Another car of the race as the player sees and hears it: its state for this picture, its events, its tape for the replay, and how clearly it may be seen. The drive itself is that of its `Racer` (racer.ts), nothing here changes it. */
import type { CarEvent, CarState } from '../types.ts';
import type { DamageNow } from '../damage/types.ts';
import { lerpCar, newCarState } from '../physics/state.ts';
import { cos, hypot, sin } from '../physics/num.ts';
import type { View } from './cameras.ts';
import type { Seat } from './field.ts';
import { clamp, sst } from './mat.ts';
import type { Racer } from './racer.ts';
import { Tape } from './tape.ts';

/** Metres from which on nobody hears or sees what happens to a car; the sound looks after the rest. Only what it knocks over is told from everywhere: who comes by later must not find it standing. */
const FAR = 90;

export class Other {
  readonly seat: Seat; readonly racer: Racer;
  /** state for this picture, and what has happened since the last one */ readonly car: CarState = newCarState(); readonly events: CarEvent[] = [];
  /** his dents, and the moment of them that belongs to this picture */ readonly damage: DamageNow; readonly tape = new Tape();
  /** how clearly he may be seen, 0 … 1: not while a camera sits in him, and only faintly while nobody can touch him and he stands in the way */ seen = 1;
  /** goes up when the car was put somewhere else */ cuts = 0;
  private a = newCarState(); private b = newCarState(); private jumps = 0; /** the tape does not know yet that he was put somewhere else */ private cut = false; private evAt = 0;

  constructor(seat: Seat) { this.seat = seat; this.racer = seat.racer; this.damage = { state: seat.racer.hurt, t: 0 }; }
  /** He stands at the start line. */
  fresh() { this.tape.clear(); this.jumps = this.racer.jumps; this.cuts++; this.cut = false; this.seen = 1; this.evAt = 0; this.events.length = 0; this.racer.write(this.a); this.racer.write(this.b); }

  /** Around the last step before a picture. */
  before() { this.racer.write(this.a); }
  after(tape: boolean) { const r = this.racer; r.write(this.b); if (r.jumps !== this.jumps) { this.jumps = r.jumps; this.cuts++; this.cut = true; r.write(this.a); } if (!tape) return; if (this.cut) { this.cut = false; this.tape.jump(); } this.tape.add(this.b); }

  /** The picture stands k of the way between the last two steps. */
  show(k: number, dt: number, view: View) {
    const r = this.racer, c = this.car, E = this.events, T = this.tape; lerpCar(this.a, this.b, k, c); this.lean(r.tick / 480); this.damage.t = r.tick / 480; E.length = 0; for (const e of r.events.splice(0)) { T.events.push({ t: T.seconds, e }); if ((e.type === 'hit' && e.solid !== undefined) || hypot(view.matrix[12] - c.x, view.matrix[13] - c.y) < FAR) E.push(e); }
    const want = this.clear(view) * (this.seat.loose ? .45 : 1); this.seen = clamp(this.seen + (want - this.seen) * (1 - Math.exp(-dt / .12)), 0, 1); if (Math.abs(want - this.seen) < .004) this.seen = want;
  }
  /** The replay at the time t; was = at the last picture. */
  play(t: number, was: number, view: View) {
    const T = this.tape, E = T.events; this.events.length = 0; if (!T.n) return; T.at(t, this.car); this.lean(t); this.damage.t = t; this.seen = this.clear(view); if (T.jumped(was, t)) this.cuts++;
    if (t < was || t > was + .1) { for (this.evAt = 0; this.evAt < E.length && E[this.evAt].t <= t;) this.evAt++; return; } while (this.evAt < E.length && E[this.evAt].t <= t) this.events.push(E[this.evAt++].e);
  }
  /** The car goes on until its bent metal touches what it has hit (Damage.lean). */
  private lean(t: number) { const c = this.car, [x, y] = this.racer.hurt.lean(t), sn = sin(c.yaw), cs = cos(c.yaw); c.x += x * cs + y * sn; c.y += y * cs - x * sn; }
  /** A camera outside of the own car that he stands in, or right behind him: one sees through him. */
  private clear(v: View): number {
    if (v.mode === 'cockpit' || v.mode === 'bonnet') return 1; const c = this.car, m = v.matrix, x = m[12] - c.x, y = m[13] - c.y, sn = sin(c.yaw), cs = cos(c.yaw); return sst(.3, 2.4, hypot(hypot(Math.max(0, Math.abs(x * cs - y * sn) - .9), Math.max(0, Math.abs(x * sn + y * cs) - 2)), Math.max(0, m[14] - c.z - 1.35)));
  }
}
