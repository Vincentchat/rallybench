/** The car of the opponent in an online race.
 *
 *  Each computer decides only about the car of its own player: that one answers at once and is never moved by the network. Many times a second it tells the other computer everything about it, down to the bend of the tyres, and what the player does with keys and pedals.
 *  Here such a word is some hundredths of a second old when it arrives. So the car starts from there and drives the missing steps with the same physics and the same feet on the pedals, up to the step at which the own car is. It is therefore seen, heard and touched where it is
 *  now and not where it was. When a new word says something else than what has been guessed, the picture passes over to it within a tenth of a second. */
import { DRIVINGS, marksOf, type CarEvent, type CarEventType, type CarState, type Driving } from '../types.ts';
import type { Track } from '../world/track.ts';
import { Car, type Controls } from '../physics/car.ts';
import { Driver, newInput, type DriverMode } from '../physics/driver.ts';
import { after, copyCar, fromTurn, lerpCar, newCarState, noTurn, toTurn } from '../physics/state.ts';
import { clear, copyBody, newBody, type Body } from '../physics/meet.ts';
import { NOBODY } from '../physics/collide.ts';
import { CAR, CARS, DT, refill } from '../physics/params.ts';
import { cos, exp, hypot, sin } from '../physics/num.ts';

/** Numbers in front of a word: what it is, which race, how many steps the car has made since the countdown began, switches, how often it was put somewhere else, what the player does, help with the steering in percent, how far the bent car leans on what it has hit, penalties, the helmet, the button of the exit boost. Then the car (Car.carry), then its driver (Driver.carry). */
export const H = { kind: 0, race: 1, tick: 2, flags: 3, jumps: 4, steer: 5, throttle: 6, brake: 7, handbrake: 8, help: 9, leanX: 10, leanY: 11, fines: 12, headYaw: 13, headPitch: 14, headRoll: 15, nitro: 16, size: 17 } as const;
export const KIND = 1;
/** the computer drives (behind the finish) · gears by hand · stick, wheel · pedals with a way · nobody can touch the car · it is behind the finish · a steering wheel turns the front wheels · from here on: which car it is (DRIVINGS) */
export const FLAG = { computer: 1, manual: 2, steer: 4, pedals: 8, loose: 16, done: 32, rim: 64, car: 128 } as const;

/** Steps that are remembered: a word may be this old, 1.07 s. */
const PAST = 512, BODY = 18;
/** Where the own car was during the last second, in the steps in which the two could touch: that is what the opponent ran into when his steps are made once more. */
export class Past {
  private a = new Float64Array(PAST * BODY); private at = new Int32Array(PAST).fill(-1); private out = newBody();
  /** it does not hit him either (meet.ts) */ set gentle(on: boolean) { this.out.gentle = on; }
  clear() { this.at.fill(-1); }
  put(tick: number, b: Body) { const k = tick % PAST, o = k * BODY; this.a.set(b.pos, o); this.a.set(b.vel, o + 3); this.a.set(b.rot, o + 6); this.a.set(b.R, o + 9); this.at[k] = tick; }
  get(tick: number): Body | null { const k = tick % PAST, o = k * BODY, b = this.out, a = this.a; if (this.at[k] !== tick) return null; for (let i = 0; i < 3; i++) { b.pos[i] = a[o + i]; b.vel[i] = a[o + 3 + i]; b.rot[i] = a[o + 6 + i]; } for (let i = 0; i < 9; i++) b.R[i] = a[o + 9 + i]; return b; }
}

/** What the car does by itself and can be guessed. Blows and everything that breaks are told by the other computer (Race). */
const GUESSED = new Set<CarEventType>(['shiftUp', 'shiftDown', 'splash', 'bang', 'land', 'liftOff', 'backfire']);
/** Steps after which the same thing may happen again, bangs in the exhaust sooner; older than so many steps it is not told any more. */
const AGAIN = 96, SOON = 16, OLD = 120;
/** The picture makes up a wrong guess with this time constant, s; from so many metres on it jumps. */
const EASE = .09, FAR = 3.5, Q = noTurn(), SEEN = noTurn();

export class Rival {
  /** state for this picture, and what has happened since the last one */
  readonly car: CarState = newCarState(); readonly events: CarEvent[] = [];
  readonly body: Car; readonly driver: Driver;
  /** switches of the last word (FLAG), his penalties, step of the last word (−1 = nothing heard in this race) */
  flags = 0; fines = 0; heard = -1;
  /** goes up when the car was put somewhere else */
  cuts = 0;
  /** how far the last guess was off, m (for tests and the numbers in the corner) */
  miss = 0;
  /** what he has knocked over here, and in which step: his own computer tells the same a moment later (Race), until then it may turn out to be a wrong guess */
  private fell: { index: number; tick: number }[] = []; private known = 0;
  /** words that wait, the oldest first: when the clock over there is ahead of ours, the newest one belongs to a step that has not come yet */
  /** in a race with more than two (net/player.ts): whom he can touch in a step, instead of the own car alone; and where he was in every step, for the others */ near: ((tick: number) => readonly Body[]) | null = null; readonly trace = new Past(); private here = newBody(); /** where he was seen before the news, and whether they have put him somewhere else */ private was = new Float64Array(3); private wasTurn = noTurn(); private put = false; /** posts that he has just knocked over here, for the own car */ readonly down: { index: number; tick: number }[] = [];
  private words: Float32Array[] = []; private spare: Float32Array[] = []; private inp = newInput(); private mode: DriverMode = { analogSteer: false, analogPedals: false, help: .5, gearbox: 'auto' }; private a = newCarState(); private b = newCarState(); /** what the picture still adds to the guess, m, and as a turn */ private off = new Float64Array(3); private tilt = noTurn(); private jumps = 0; private lean = [0, 0]; private head = [0, 0, 0]; private told = new Map<string, number>(); private start = 0; private one: Body[] = [];

  constructor(track: Track) { this.body = new Car(track, structuredClone(CAR)); this.driver = new Driver(this.body); }
  /** Which of the cars he drives. */
  driving: Driving = 'normal';
  private equip(to: Driving) { if (to === this.driving) return; this.driving = to; const w = marksOf(to), q = this.mode; q.sim = !!w.sim; q.ultra = !!w.ultra; q.arcade = !!w.arcade; q.boost = !!w.boost; refill(this.body.p, CARS[to]); this.body.refit(); }

  /** A new race: the car stands at (s, d) and waits; `start` = steps of the countdown. */
  place(s: number, d: number, start: number, driving: Driving = this.driving) {
    this.equip(driving); this.start = start; this.body.place(s, d); this.driver.reset(); this.body.body.mend(); this.fell.length = this.known = this.down.length = 0; this.spare.push(...this.words.splice(0)); this.heard = -1; this.flags = this.fines = this.jumps = 0; this.straight(); this.told.clear(); this.trace.clear(); this.events.length = 0; this.cuts++; this.lean[0] = this.lean[1] = 0; this.head.fill(0); const i = this.inp; i.steer = i.throttle = i.brake = i.handbrake = i.nitro = 0;
    this.body.write(this.a); this.body.write(this.b); copyCar(this.b, this.car);
  }

  /** A word has arrived. They may overtake each other, what is older than the last one is of no use. */
  hear(m: Float32Array) { const W = this.words; if (m[H.tick] <= (W.length ? W[W.length - 1][H.tick] : this.heard)) return; const s = this.spare.pop(); if (s?.length === m.length) { s.set(m); W.push(s); } else W.push(m.slice()); if (W.length > 64) this.spare.push(W.shift()!); }

  /** Before the own car makes its next steps; `tick` = steps that it has made, world = the own car's list of what lies on the ground. */
  begin(tick: number, past: Past, world: { readonly broken: Uint8Array; readonly brokenList: readonly number[] }) { const from = this.open(tick, world); if (from < 0) return; for (let j = from; j < tick; j++) this.again(j, past.get(j), tick); this.shut(); }
  /** The same in three parts, for a race in which several cars are driven again together (net/player.ts). First he is put where the newest word says. Returns the step from which on his steps have to be made again, −1 = there is no news. */
  open(tick: number, world: { readonly broken: Uint8Array; readonly brokenList: readonly number[] }): number {
    for (const mine = this.body.body.broken, L = world.brokenList; this.known < L.length; this.known++) mine[L[this.known]] = 1;
    const W = this.words; while (W.length > 1 && W[1][H.tick] < tick) this.spare.push(W.shift()!); const m = W[0]; if (!m || m[H.tick] >= tick) return -1; W.shift(); this.spare.push(m);
    const b = this.b, off = this.off, p = this.was, from = Math.max(m[H.tick], tick - PAST + 1); p[0] = b.x + off[0]; p[1] = b.y + off[1]; p[2] = b.z + off[2]; after(this.tilt, toTurn(b, Q), this.wasTurn); this.put = m[H.jumps] !== this.jumps; this.jumps = m[H.jumps]; this.stand(world.broken, from, tick); this.take(m); return from;
  }
  /** One of these steps. */
  again(j: number, own: Body | null, now: number) { if (j === now - 1) this.body.write(this.a); this.step(j, own, now); }
  /** He has made them all: the picture passes over from where he was seen. */
  shut() {
    const b = this.b, off = this.off, [x, y, z] = this.was; this.body.write(b); this.miss = hypot(b.x - x + off[0], b.y - y + off[1]);
    if (this.put || hypot(x - b.x, y - b.y) > FAR) { this.straight(); this.cuts++; } else { off[0] = x - b.x; off[1] = y - b.y; off[2] = z - b.z; after(this.wasTurn, toTurn(b, Q), this.tilt, true); }
  }
  /** Posts that fall only in the steps that are made again stand once more, and those that nobody else has seen fall within a second. */
  private stand(world: Uint8Array, from: number, now: number) { const F = this.fell; let n = 0; for (const q of F) { if (world[q.index]) continue; if (q.tick >= from || now - q.tick > 480) this.body.body.broken[q.index] = 0; else F[n++] = q; } F.length = n; }
  private take(m: Float32Array) {
    const f = this.flags = m[H.flags], i = this.inp, q = this.mode; this.heard = m[H.tick]; this.fines = m[H.fines]; this.equip(DRIVINGS[Math.floor(f / FLAG.car)] ?? 'normal'); q.rim = (f & FLAG.rim) > 0; i.nitro = m[H.nitro]; i.steer = m[H.steer]; i.throttle = m[H.throttle]; i.brake = m[H.brake]; i.handbrake = m[H.handbrake]; q.help = m[H.help] / 100; q.gearbox = f & FLAG.manual ? 'manual' : 'auto'; q.analogSteer = (f & FLAG.steer) > 0; q.analogPedals = (f & FLAG.pedals) > 0; this.lean[0] = m[H.leanX]; this.lean[1] = m[H.leanY]; for (let k = 0; k < 3; k++) this.head[k] = m[H.headYaw + k]; this.driver.carry(m, this.body.carry(m, H.size, true), true);
  }

  /** The own car makes the step `tick`: this one makes it too. own = the own car just before the contacts of that step, or null when nothing can touch. last = the last step before the picture. */
  follow(tick: number, own: Body | null, last: boolean) { if (last) this.body.write(this.a); this.step(tick, own, tick); if (last) this.body.write(this.b); }
  /** Where he is before the step `tick`, and what he is about to do: what somebody else runs into in this step. */
  mark(tick: number) { const o = this.here, b = this.body, u = b.body.drift; copyBody(b, o); if (Math.abs(u[0]) + Math.abs(u[1]) < .2) { o.vel[0] += u[0]; o.vel[1] += u[1]; } this.trace.put(tick, o); }
  private step(j: number, own: Body | null, now: number) {
    const wait = j < this.start, i = this.inp; let c: Controls; if (this.flags & FLAG.computer) c = this.driver.out; else { i.clutch = wait ? 1 : 0; c = this.driver.step(i, this.mode); if (wait) c.brake = 1; } this.body.body.others = this.near ? this.near(j) : own ? this.one : NOBODY; if (own) this.one[0] = own; this.body.t = j * DT; this.body.step(c); const L = this.body.body.brokenList; if (L.length) { for (const index of L) { this.fell.push({ index, tick: j }); if (this.near) this.down.push({ index, tick: j }); } L.length = 0; } const E = this.body.events; if (!E.length) return;
    for (const e of E) { if (!GUESSED.has(e.type)) continue; const k = e.type + e.wheel, was = this.told.get(k) ?? -1e9; if (j - was < (e.type === 'backfire' ? SOON : AGAIN)) continue; this.told.set(k, j); if (now - j < OLD) this.events.push(e); } E.length = 0;
  }

  private straight() { this.off.fill(0); this.tilt.set([0, 0, 0, 1]); }
  private tilted(c: CarState) { const q = this.tilt; if (hypot(q[0], q[1], q[2]) > 1e-9) fromTurn(after(q, toTurn(c, Q), SEEN), c); }

  /** The state for the tape: as it is seen now, not smoothed between two steps. */
  stamp(o: CarState) { this.body.write(o); const f = this.off; o.x += f[0]; o.y += f[1]; o.z += f[2]; this.tilted(o); [o.headYaw, o.headPitch, o.headRoll] = this.head; this.bend(o); }
  /** The car goes on until its bent metal touches what it has hit (Damage.lean). */
  private bend(c: CarState) { const sn = sin(c.yaw), cs = cos(c.yaw), [x, y] = this.lean; c.x += x * cs + y * sn; c.y += y * cs - x * sn; }

  /** The state for the picture, `k` of the way from the last step but one to the last. */
  show(k: number, dt: number) {
    const c = this.car, o = this.off, q = this.tilt, h = exp(-dt / EASE), r = q[3] < 0 ? -h : h; lerpCar(this.a, this.b, k, c); for (let i = 0; i < 3; i++) { o[i] *= h; q[i] *= r; } q[3] = Math.sqrt(Math.max(0, 1 - q[0] * q[0] - q[1] * q[1] - q[2] * q[2])); this.bend(c); c.x += o[0]; c.y += o[1]; c.z += o[2]; this.tilted(c); for (const w of c.wheels) { w.x += o[0]; w.y += o[1]; w.z += o[2]; }
    [c.headYaw, c.headPitch, c.headRoll] = this.head;
  }

  /** In the picture he does not stand in the own car: the smoothing, or metal that leans on a tree, may have put him there. some: perhaps they could not touch each other then. */
  apart(own: CarState, some = false) {
    const c = this.car, d = clear(pose(own, OWN), pose(c, HIS), IN, some, OUT); if (!d[0] && !d[1]) return; c.x += d[0]; c.y += d[1]; for (const w of c.wheels) { w.x += d[0]; w.y += d[1]; }
  }
}
/** How deep two cars that lean on each other may stand in each other in the picture, m: paint against paint, no more. */
const IN = .05, OWN = newBody(), HIS = newBody(), OUT = [0, 0];
export function pose(c: CarState, o: Body): Body { const sn = sin(c.yaw), cs = cos(c.yaw), R = o.R; R[0] = cs; R[1] = -sn; R[3] = sn; R[4] = cs; R[8] = 1; o.pos[0] = c.x + sn * CAR.cgY; o.pos[1] = c.y + cs * CAR.cgY; o.pos[2] = c.z + CAR.cgZ; return o; }

/** Can this be a word about a car? Nothing that comes from outside is believed: a number that is none would creep into the own car with the first touch. */
export function sound(m: Float32Array, size: number): boolean {
  if (m.length !== size || m[H.kind] !== KIND) return false; for (let i = 0; i < size; i++) if (!Number.isFinite(m[i]) || Math.abs(m[i]) > 1e10) return false; const p = H.size;
  return Math.abs(m[p]) < 4000 && Math.abs(m[p + 1]) < 4000 && Math.abs(m[p + 2]) < 1000 && hypot(m[p + 3], m[p + 4]) < 90 && Math.abs(m[p + 5]) < 60 && Math.abs(m[p + 6]) < 12 && Math.abs(m[p + 7]) < 12 && Math.abs(m[p + 8]) < 12 && Math.abs(m[H.leanX]) < 1 && Math.abs(m[H.leanY]) < 1 && m[H.help] >= 0 && m[H.help] <= 100 && Number.isInteger(m[H.tick]) && m[H.tick] >= 0 && Number.isInteger(m[H.flags]) && m[H.flags] >= 0 && m[H.flags] < FLAG.car * DRIVINGS.length;
}
/** Numbers in a word. */
export const wordSize = (car: Car, driver: Driver): number => driver.carry(new Float32Array(400), car.carry(new Float32Array(400), H.size, false), false);
