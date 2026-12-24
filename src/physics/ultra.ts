/** Ultra arcade: what holds the car while it does things that no car can do.
 *
 * Tyres, springs, engine and road are the same as in the other two modes, only with the numbers of ULTRA_CAR: braking takes nothing away from the side force there. On top of them comes an invisible hand on the body. It looks at what the tyres
 * have done in the last step and adds what is missing to what the stick asks for:
 *   path     the stick is a side acceleration, and the car gets it, on tarmac, in mud, with the brake to the floor;
 *   angle    how far the nose points into the bend. A stab of the brake while steering throws the tail out; from then on the stick says how far, the throttle keeps the speed, and nothing can make the car spin. A car that drifts turns tighter than one that does not: the drift is the fast way round;
 *   nitro    drifts, jumps and trees that are passed closely fill the tank, the handbrake button burns it. The end of a drift gives a kick for nothing;
 *   edge     beside the road a soft wall pushes back, and whoever leans on it loses speed.
 * All of it runs with the steps of the physics and depends on nothing else, so a run can be recorded and driven again like every other one. The numbers are in params.ts (ULTRA), more about it in docs/ultra.md. */
import type { Solid } from '../world/track.ts';
import type { Car, Controls, Hand } from './car.ts';
import { ULTRA, DT, G, type UltraParams } from './params.ts';
import { atan2, cos, exp, sin } from './num.ts';
import { carry } from './carry.ts';

const clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x, sst = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const toward = (x: number, goal: number, step: number) => x < goal ? Math.min(goal, x + step) : Math.max(goal, x - step);

/** What the player has just done well. n counts them, so that the instruments see a new one. */
export interface Call { n: number; text: 'Drift' | 'Air' | 'Close' | 'Flick'; points: number; /** seconds of the drift or in the air, 0 = says nothing */ time: number }
/** A drift that ends after less than this was none, s. The next one within CHAIN seconds counts more, up to MOST times. */
const SHORT = .5, CHAIN = 2.2, MOST = 8;
/** The stick has to be held against a drift for so long, with the brake, before the tail changes sides, s. */
const FLICK = .11;
/** How much of the turning that the tyres make by themselves the hand takes away: what is left is felt as the ground. */
const SURE = .85;

/** What the next step depends on, without the points. */
const KEPT = ['dir', 'aim', 'time', 'tank', 'fire', 'kick', 'idle', 'against', 'way', 'push', 'pull', 'flown', 'since', 'pop', 'lit', 'beat', 'last'];

export class Ultra {
  readonly car: Car; /** his numbers */ readonly a: UltraParams;
  /** what the car gets in the next step */ readonly hand: Hand = { side: 0, ahead: 0, turn: 0, pitch: 0, roll: 0 };
  /** the drift: +1 = nose to the right, 0 = none; the angle that is asked for, rad; seconds of it */
  dir = 0; aim = 0; time = 0;
  /** nitro: how full the tank is, how hard it burns, 0 … 1; seconds that are left of the kick after a drift */
  tank = 0; fire = 0; kick = 0;
  /** points of this drift, of the whole run, and how many drifts hang together */
  points = 0; total = 0; combo = 1; readonly call: Call = { n: 0, text: 'Drift', points: 0, time: 0 };
  private idle = 0; private against = 0; private way = 0; private push = 0; private pull = 0; private flown = 0; private since = 9; private pop = 0; private lit = false; private beat = 0; private last = -1; private near: Solid[] = [];

  constructor(car: Car, a: UltraParams = ULTRA) { this.car = car; this.a = a; this.fresh(); }
  /** The car was put somewhere else. The tank and the points stay. */
  reset() { this.dir = this.aim = this.time = this.fire = this.kick = this.points = this.idle = this.against = this.way = this.push = this.pull = this.flown = this.pop = this.beat = 0; this.since = 9; this.combo = 1; this.last = -1; this.lit = false; const h = this.hand; h.side = h.ahead = h.turn = h.pitch = h.roll = 0; }
  /** A new run. */
  fresh() { this.reset(); this.tank = this.a.tank; this.total = this.call.n = this.call.points = this.call.time = 0; }
  /** The state as numbers, see Car.carry. */
  carry(a: Float32Array, o: number, read: boolean): number { this.beat &= 7; return carry(this, KEPT, a, o, read); }
  /** how brightly the exhaust burns, 0 … 1; for the picture and the sound */
  get glow() { return Math.max(this.fire, Math.min(1, this.kick * 4) * .6); }

  private say(text: Call['text'], points: number, time: number) { const c = this.call; c.n++; c.text = text; c.points = Math.round(points); c.time = time; }

  /** The drift is over: the longer it was the harder the kick. */
  private end(good: boolean) {
    if (this.time > SHORT && good) { const p = this.points * this.combo; this.total += p; this.say('Drift', p, this.time); this.kick = Math.min(1, .25 + .4 * this.time) * this.a.kickTime; this.combo = Math.min(MOST, this.combo + 1); this.since = 0; }
    this.dir = this.time = this.points = this.idle = this.against = this.way = 0;
  }

  /** One step. k = stick (−1 … 1), pedals as the driver holds them, button = nitro, forward = no reverse gear, lane = side acceleration that follows the road, m/s². Writes the front wheels into `o`. */
  step(k: number, gas: number, brake: number, button: number, forward: boolean, lane: number, o: Controls) {
    const c = this.car, p = c.p, A = this.a, h = this.hand, R = c.R, v = c.speed, vs = c.sideSpeed, V = Math.sqrt(v * v + vs * vs), r = -c.rot[2], mass = p.bodyMass + 4 * p.cornerMass, L = c.load, down = clamp((L[0] + L[1] + L[2] + L[3]) / (mass * G * .5), 0, 1), /* fades with the speed of the car, not with the forward part of it: that is small in a wide slow drift, and the tail would run away */ quick = sst(3, 9, V) * sst(-1, 1.5, v), on = forward ? down * quick : 0, soft = (c.soft[0] + c.soft[1] + c.soft[2] + c.soft[3]) * .25;
    // how far the nose points to the right of the way that the car goes
    const beta = V > 1 ? atan2(-vs, Math.max(v, 3)) : 0, full = A.corner * G * (1 - .3 * soft);

    // ---- the drift: brake and steer, or a tail that is out anyway
    const live = forward && v > A.from && down > .3, hard = Math.abs(k) > A.throwAt; this.way += DT; this.against = this.dir && live && brake > .25 && k * this.dir < -.5 ? this.against + DT : 0;
    if (!this.dir) { if (live && ((hard && brake > .25) || (Math.abs(beta) > .3 && beta * k >= 0))) { this.dir = hard ? Math.sign(k) : Math.sign(beta); this.idle = this.way = 0; if (this.since > CHAIN) this.combo = 1; } }
    else if (this.against > FLICK) { if (this.way > SHORT) { const p = 300 * this.combo; this.total += p; this.tank = Math.min(1, this.tank + .06); this.say('Flick', p, 0); } this.dir = -this.dir; this.idle = this.against = this.way = 0; }
    const D = this.dir, into = k * D; let want = k * A.nose;
    if (D) {
      this.idle = into > .22 ? 0 : this.idle + DT; const share = into > 0 ? A.open + (1 - A.open) * into : Math.max(0, A.open * (1 + 2 * into));
      want = D * (A.angle * share + A.more * brake * Math.max(0, into)) * (1 - sst(.12, .12 + A.rest, this.idle)); this.time += DT;
      const wild = Math.min(1.6, Math.abs(beta) / .5) * Math.min(1.5, V / 25) * (beta * D > .1 ? 1 : 0); this.points += 400 * wild * DT; this.tank = Math.min(1, this.tank + A.charge * wild * DT);
      if (V < A.from * .7 || !forward) this.end(false); else if (this.idle > 0 && Math.abs(this.aim) < .08 && Math.abs(beta) < .14) this.end(true);
    } else this.since += DT;
    this.aim += clamp(want - this.aim, -A.swing * DT, A.swing * DT); const out = Math.min(1, Math.abs(this.aim) / .3);

    // ---- the path: what the stick asks for, what the tyres gave, and the difference
    const free = 1 - Math.abs(k), q = clamp(k + .2 * D * out * free, -1, 1), ask = clamp(q * full * (1 + A.bite * brake + (D ? A.hook * out : 0)) + A.road * free * free * clamp(lane, -full, full), -2.6 * V, 2.6 * V), iV = 1 / Math.max(V, 1), tx = c.tyre[0] / mass, ty = c.tyre[1] / mass, has = (tx * v - ty * vs) * iV, runs = (tx * vs + ty * v) * iV;
    this.push += (clamp(ask - has, -A.most * G, A.most * G) * on - this.push) * (1 - exp(-DT / A.follow));
    // along the way: the brakes get help, a drift keeps its speed, nitro and kick
    const slow = brake * sst(1, 6, v), hold = clamp(gas * A.keep - slow * A.slow - runs, 0, 25) * out * (D ? 1 : 0), burn = button > .5 && forward && this.tank > (this.lit ? 0 : .06); this.lit = burn; if (burn) this.tank = Math.max(0, this.tank - DT / A.burn);
    this.fire = toward(this.fire, burn ? 1 : 0, DT / (burn ? .10 : .18)); this.kick = Math.max(0, this.kick - DT);
    const jet = (A.nitro * this.fire + (this.kick > 0 ? A.kick : 0)) * (1 - sst(A.top - 8, A.top, V)); this.pull += ((hold - A.stop * slow * (1 - .6 * out)) * down - this.pull) * (1 - exp(-DT / .05));
    const along = this.pull + jet; h.side = (this.push * v + along * vs) * iV; h.ahead = (along * v - this.push * vs) * iV;

    // ---- the angle: a spring between the nose and what is asked for, and calm turning along the path
    const bend = V > 3 ? clamp(ask * iV, -3, 3) : 0, fly = 1 - down;
    h.turn = clamp((A.hold * (this.aim - beta) + A.calm * (bend - r)) * on + SURE * c.tyre[2] / p.Iyaw * on, -A.turn, A.turn) + fly * A.air * (12 * (k * .35 - beta) - 5 * r) * sst(3, 9, V);
    // in the air it stays level with the road below and lands on four wheels
    h.pitch = fly * A.air * (26 * (sin(c.road.slope) - R[5]) - 7 * c.rot[0]); h.roll = fly * A.air * (34 * R[2] - 8 * c.rot[1]);

    // ---- beside the road a soft wall, straight across the road whatever the car does
    const P = c.road, over = c.d > 0 ? Math.max(0, c.d - P.edgeR - A.verge) : Math.min(0, c.d + P.edgeL + A.verge);
    if (over && forward && V > 4) { const wx = cos(P.heading), wy = -sin(P.heading), leave = Math.max(0, (c.vel[0] * wx + c.vel[1] * wy) * Math.sign(over)), push = A.guide > 0 ? Math.min(A.guide * Math.abs(over) + .45 * A.guide * leave, 45) : 0, back = -Math.sign(over) * push, rub = A.rub * push * sst(8, 20, V) * iV; h.side += back * (wx * R[0] + wy * R[1]) - rub * vs; h.ahead += back * (wx * R[3] + wy * R[4]) - rub * v; }

    // ---- the front wheels, mostly for the eyes: they point where the car goes, and into the bend
    const calm = quick, roll = V > 2 && v > 0 ? atan2(vs - c.rot[2] * (p.yFront - p.cgY), Math.max(v, 3)) : 0, goal = clamp(k * p.steerMax * (1 - calm) + (roll + p.tarmac.peakY * 1.15 * q) * calm, -p.steerMax, p.steerMax);
    o.steer += clamp((goal - o.steer) * (1 - exp(-DT / .03)), -7 * DT, 7 * DT); o.hand = h;

    // ---- flames, jumps, trees
    this.pop -= DT; if (this.glow > .3 && this.pop <= 0) { c.emit('backfire', .6 + .4 * this.glow, 1); this.pop = .065; }
    if (down < .1) this.flown += DT; else if (this.flown) { if (this.flown > .3 && V > 12) { const p = 600 * this.flown; this.total += p; this.tank = Math.min(1, this.tank + .3 * this.flown); this.say('Air', p, this.flown); } this.flown = 0; }
    if ((this.beat++ & 7) === 0 && V > 22 && c.sinceHit > .5) for (const t of c.track.solidsNear(c.pos[0], c.pos[1], 3, this.near)) {
      if (t.kind !== 'fixed' || t.index === this.last || t.top < c.pos[2] + .7) continue; const dx = t.x - c.pos[0], dy = t.y - c.pos[1], lx = dx * R[0] + dy * R[1], ly = dx * R[3] + dy * R[4]; if (ly > 0 || ly < -1.5 || Math.abs(lx) - t.r - p.halfW > A.close) continue;
      this.last = t.index; const q = 150; this.total += q; this.tank = Math.min(1, this.tank + .05); this.say('Close', q, 0); break;
    }
  }
}
