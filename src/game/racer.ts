/** One who takes part in a race: his car, his driver, his dents, and all that the rules know about him: clock, splits, penalties, whether he is lost, the way back to the road, the finish.
 *
 * He knows nothing of the others on the road (field.ts) and nothing of those who look at him: no picture, no sound, no keys, no clock of the computer. So he drives in Node as well as in the browser, and the same input always gives the same drive.
 * Whoever sits at the wheel writes into `inp` and `mode`; with `auto` it is the computer. One step of the physics is drive() and then settle(): in between the car stands as it has come out of the step, before the rules may put it somewhere else. */
import type { CarEvent, CarState, Driving } from '../types.ts';
import { drivingOf, marksOf } from '../types.ts';
import { centrePoint, type Track } from '../world/track.ts';
import { linesOf, type Stage } from '../world/stages.ts';
import { Car, type Controls } from '../physics/car.ts';
import { Driver, newInput, type DriverMode } from '../physics/driver.ts';
import { Ai, BRISK, PACE, Plan, WILD } from '../physics/ai.ts';
import { turn } from '../physics/state.ts';
import { ARCADE, ULTRA, CAR, CARS, DT, G, HANDS, refill } from '../physics/params.ts';
import { hypot } from '../physics/num.ts';
import { Damage } from '../damage/model.ts';
import { Helmet } from './helmet.ts';
import { clamp } from './mat.ts';

/** Penalties for a reset and for cutting a corner, seconds. */
const RESET = 5, CUT = 5;
/** Metres that somebody has to win beside the road before it counts as cutting. */
const GAIN = 8;
/** A car is stuck when it does not get this far away from its place with the throttle open: metres and seconds. The second pair is for one that rocks to and fro beside the road. */
const MOVED = 2.5, STUCK = 3.5, ROCKED = 8, ROCKING = 6.5;
/** After so many seconds in the forest nobody finds the road again. */
const LOST = 15;
/** How the computer holds the cars of the two arcade modes. */
const PLAYS: DriverMode = { analogSteer: true, analogPedals: true, help: 0, gearbox: 'auto', arcade: true }, RAVES: DriverMode = { ...PLAYS, arcade: false, ultra: true };

/** What the computer drives on a stage: another plan for each of the arcade modes, made when it is needed, the same for all who drive there. */
const plans = new WeakMap<Track, Plan[]>();
export function planOf(track: Track, driving: Driving): Plan {
  let all = plans.get(track); if (!all) plans.set(track, all = []); const w = marksOf(driving), k = w.ultra ? 1 : w.arcade ? 2 : 0; return all[k] ??= new Plan(track, [PACE, WILD, BRISK][k], track.stage.finish + 74);
}

/** Somebody who has to know at once what the rules have done with him (the game: camera, tape, best times). */
export interface Watcher {
  /** the countdown is over · split number i · the car was put somewhere else · it is behind the finish */
  go(): void; split(i: number): void; placed(): void; finished(): void;
}

export class Racer {
  readonly track: Track; readonly stage: Stage; readonly body: Car; readonly driver: Driver; readonly ai: Ai; readonly helmet = new Helmet();
  /** what is bent and broken since the start; only to be looked at, the car drives as before */ readonly hurt: Damage;
  /** what has happened to the car; whoever looks at him takes it away */ readonly events: CarEvent[] = [];
  /** what he does with keys, sticks and pedals, and how it is to be understood */ readonly inp = newInput(); readonly mode: DriverMode = { analogSteer: false, analogPedals: false, help: .5, gearbox: 'auto', sim: false, rim: false, ultra: false, arcade: false, boost: false };
  /** rest: he stands in the wood behind the menu and there are no rules · race: from the countdown to the finish line · over: behind it */
  state: 'rest' | 'race' | 'over' = 'rest';
  /** the computer drives, also during the race */ auto = false;
  /** seconds of the countdown that are left; steps since he stands at the start line; seconds since the start, without the penalties; the penalties */
  count = 0; tick = 0; clock = 0; pen = 0;
  /** seconds at the splits, without and with the penalties of that moment; highest speed */
  splits: number[] = []; totals: number[] = []; top = 0;
  /** he drives the wrong way; he is beside the road */
  astray = false; off = false;
  /** seconds since the finish line, and seconds that he has been standing behind it */
  endT = 0; rest = 0;
  watcher: Watcher | null = null;
  /** In a race: where he may be put back on the road, when he should stand at (s, d); null = nowhere yet, he has to wait. */ room: ((s: number, d: number) => { s: number; d: number } | null) | null = null; /** he waits for that */ private due = false;
  /** goes up when the car is put somewhere else */ jumps = 0;
  /** A referee somewhere else decides about him (net/player.ts): no penalties here, nobody is put back on the road, and he is at the finish when the referee says so (arrive). */ judged = false;
  /** Who holds the wheel of a judged car behind the finish: '' = the computer here · word = what the referee has told about stick and pedals stands in inp and mode · still = the wheels stay as they are */ wheel: '' | 'word' | 'still' = '';

  /** s of the splits; metres from the middle beyond which a car is beside the road, whatever its wheels do */ private lines: number[]; private beside: number;
  private counting = false; private nextSplit = 0; private lastS = 0; private wrong = 0; /** metres driven and seconds spent beside the road, and where it was left */ private out = 0; private away = 0; private outS = 0; private flip = 0; private stuck = 0; private anchorX = 0; private anchorY = 0; private rockX = 0; private rockY = 0; private rocking = 0; private P = centrePoint();

  constructor(track: Track) {
    this.track = track; this.stage = track.stage; this.lines = linesOf(track.stage).slice(1, -1); this.beside = track.side(2.6); this.body = new Car(track, structuredClone(CAR)); this.body.events = this.events; const hurt = this.hurt = new Damage(track); hurt.onEvent = e => { this.events.push(e); }; this.body.body.onTouch = q => { if (this.state !== 'rest') hurt.touch(q, this.tick / 480, this.body); }; this.driver = new Driver(this.body, { ...HANDS }, { ...ULTRA }, { ...ARCADE }); this.ai = new Ai(this.body, planOf(track, 'normal'));
  }

  /** Which of the cars he drives. */
  get driving(): Driving { return drivingOf(this.mode); }
  equip(to: Driving) {
    const w = marksOf(to), m = this.mode; m.sim = !!w.sim; m.ultra = !!w.ultra; m.arcade = !!w.arcade; m.boost = !!w.boost; refill(this.body.p, CARS[to]); refill(this.driver.hands, HANDS); refill(this.driver.ultra.a, ULTRA); refill(this.driver.arcade.a, ARCADE); this.body.refit(); this.ai.plan = planOf(this.track, to);
  }
  /** The clock runs for him. */
  get running() { return this.state === 'race' && this.count <= 0; }
  /** The computer has the wheel: always behind the menu and behind the finish. */
  get computer() { return this.state !== 'race' || this.auto; }
  /** Seconds with all penalties, at the finish or so far. */
  get total() { return this.clock + this.pen; }

  /** Everything is new: clock, penalties, bodywork. */
  fresh() { this.driver.ultra.fresh(); this.driver.arcade.fresh(); this.clock = 0; this.pen = 0; this.splits = []; this.totals = []; this.nextSplit = 0; this.top = 0; this.counting = false; this.hurt.clear(); this.tick = 0; this.wrong = this.out = this.flip = this.stuck = this.rest = this.rocking = 0; this.astray = this.off = false; }
  /** The clock begins here, somewhere on the stage: the splits before it are left out (demo). */
  from(s: number) { this.count = 0; this.clock = 0; this.nextSplit = this.lines.filter(q => q < s).length; }
  /** The car stands on the road, or rolls with v m/s. */
  put(s: number, d: number, v = 0) { this.jumps++; this.due = false; this.body.place(s, d, 0, v); this.driver.reset(); this.ai.reset(); this.helmet.reset(); this.lastS = s; this.flip = this.stuck = this.out = this.away = this.wrong = 0; this.outS = s; this.anchorX = this.anchorY = this.rockX = this.rockY = 1e9; this.hurt.lift(this.tick / 480); this.watcher?.placed(); }
  /** Back on the road: where he left it, not where he came to rest. Costs five seconds. */
  back() {
    if (this.judged) return; const { start: START, finish: FINISH } = this.stage, on = this.running, at = this.body.s; let s = clamp((on ? Math.min(at, this.outS) : at) - 4, START, on ? FINISH - 12 : FINISH + 60), d = this.track.sample(s, this.P).lineD * .6;
    if (this.room) { const p = this.room(s, d); if (!p) { this.due = true; return; } s = p.s; d = p.d; } this.put(s, d, 0); if (on) this.fine(RESET);
  }
  private fine(sec: number) { if (!this.judged) this.pen += sec; }
  /** The referee has seen him at the finish: seconds with the penalties, and these. */
  arrive(total: number, pen: number) { if (this.state !== 'race') return; this.pen = pen; this.finish(total - pen); }

  /** One step of the physics for the car. computer: who drives now is decided for the whole picture, see Game. */
  drive(computer = this.computer) { const w = this.wheel; this.body.step(w === 'still' ? this.driver.out : computer && !w ? this.think() : this.hands()); }
  /** … and what follows from it: dents, helmet, rules. */
  settle() { this.hurt.step(this.tick / 480, this.body); this.helmet.step(this.body); this.rules(); this.tick++; }
  /** State of the car for picture and tape. */
  write(o: CarState) { this.body.write(o); o.headYaw = this.helmet.yaw; o.headPitch = this.helmet.pitch; o.headRoll = this.helmet.roll; }

  private hands(): Controls { const i = this.inp; i.clutch = this.count > 0 ? 1 : 0; const c = this.driver.step(i, this.mode); if (this.count > 0) c.brake = 1; i.shiftUp = i.shiftDown = false; return c; }
  private think(): Controls {
    const m = this.mode, w = this.driver.ultra, c = m.ultra ? this.driver.step(this.ai.wild(w.a.corner * G * (w.dir ? 1 + w.a.hook : 1), this.count > 0 || this.state === 'over' ? 0 : w.tank), RAVES) : m.arcade ? this.driver.step(this.ai.wild(this.driver.arcade.full, 0), PLAYS) : this.ai.step();
    if (this.count > 0) { c.clutch = 1; c.brake = 1; c.steer = 0; c.throttle = clamp((4700 - this.body.drive.rpm) / 500, 0, 1); this.ai.hold(); } else if (this.state === 'rest') { c.clutch = 1; c.brake = 1; c.throttle = 0; c.steer = this.stage.menu.steer * CAR.steerMax; this.ai.hold(); } return c;
  }

  /** Clock, splits, finish, wrong way, automatic reset; once per step of the physics. */
  private rules() {
    if (this.state === 'rest') return; const SPLITS = this.lines, FINISH = this.stage.finish, T = this.track, B = this.body, s = B.s, v = B.speed; if (this.count > 0) { this.count -= DT; if (this.count <= 0) { this.count = 0; this.counting = true; this.watcher?.go(); } }
    else if (this.running) this.counting = true; const on = this.running; if (this.state === 'over') { this.endT += DT; this.rest = Math.abs(v) < .5 ? this.rest + DT : 0; }
    if (this.counting && this.state !== 'over') {
      this.clock += DT; this.top = Math.max(this.top, v);
      // a round counts only for those who went round: whoever cuts through the middle of a circuit is about to be put back
      const cut = T.loop && this.out > 0 && s - this.outS - this.out > this.stage.shortcut;
      if (this.nextSplit < SPLITS.length && s >= SPLITS[this.nextSplit] && !cut) { const i = this.nextSplit++; this.splits.push(this.clock); this.totals.push(this.clock + this.pen); this.watcher?.split(i); }
      if (s >= FINISH && !cut && (this.lastS < FINISH || T.loop || this.judged)) { if (this.judged) this.clock -= DT; else this.finish(this.lastS < FINISH ? this.clock - DT * (s - FINISH) / Math.max(s - this.lastS, 1e-6) : this.clock); }
    } this.lastS = s;
    // ---- lost: far away, on the roof, or the wheels turn and the car stays where it is
    const computer = !on || this.auto, far = Math.abs(B.d) > 25 || (!T.loop && (s < -20 || s > T.length + 110)), dx = B.pos[0] - this.anchorX, dy = B.pos[1] - this.anchorY, k = this.inp, wants = computer || k.throttle > .4 || (k.brake > .4 && (this.mode.gearbox === 'auto' || B.drive.gear < 0)); this.flip = B.R[8] < .35 ? this.flip + DT : 0;
    if (dx * dx + dy * dy > MOVED * MOVED || this.count > 0) { this.anchorX = B.pos[0]; this.anchorY = B.pos[1]; this.stuck = 0; }
    else if (this.state !== 'over') { if (wants && (computer || Math.abs(B.d) > this.beside || (k.handbrake < .3 && Math.min(k.throttle, k.brake) < .3))) this.stuck += Math.abs(v) < .7 ? DT * 1.5 : DT; }
    const rx = B.pos[0] - this.rockX, ry = B.pos[1] - this.rockY; if (rx * rx + ry * ry > ROCKED * ROCKED || Math.abs(B.d) < this.beside || this.state === 'over' || this.count > 0) { this.rockX = B.pos[0]; this.rockY = B.pos[1]; this.rocking = 0; } else if (wants) this.rocking += DT;
    if (far || this.flip > 1.6 || this.stuck > STUCK || this.rocking > ROCKING || this.away > LOST || this.due) this.back();
    if (on) {
      const P = T.sample(T.bound(s, 0), this.P), away = Math.abs(turn(P.heading, B.yaw)) > 1.9; this.wrong = away && (v > 2 || hypot(B.vel[0], B.vel[1]) < 2) ? this.wrong + DT : 0; this.astray = this.wrong > 1.2; const off = B.d < -P.edgeL - .4 || B.d > P.edgeR + .4; if (off) { this.out += hypot(B.vel[0], B.vel[1]) * DT; this.away += DT; } else if (this.out > 0 && s - this.outS - this.out > this.stage.shortcut) { this.back(); this.off = false; return; } else { if (this.out > 0 && s - this.outS - this.out > GAIN) this.fine(CUT); this.out = this.away = 0; this.outS = s; } this.off = off;
    }
  }

  /** The line is crossed `time` seconds after the start. The computer takes the wheel as the driver has left it and brakes. */
  private finish(time: number) {
    this.state = 'over'; this.endT = 0; this.counting = false; this.clock = time; this.astray = this.off = false; const d = this.driver.out, a = this.ai.out; if (!this.auto) { this.ai.reset(); a.steer = d.steer; a.throttle = 0; a.brake = d.brake; } this.watcher?.finished();
  }
}
