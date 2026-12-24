/** Hands and feet: turns keys or sticks into what a driver would do with them. Runs with the physics (480 Hz), so it does not depend on the frame rate.
 *
 * Steering. A key asks for a share of the side force of the front tyres, not for an angle of the wheels. The front wheels point by themselves where the front axle goes, the key adds the slip that the force needs: the car turns in as hard as the
 * ground allows, on tarmac, in mud and over a crest, and its tail is free to slide. Let go, or against the slide, the hands bring the tail back without a swing to the other side. While no key is pressed the car follows the bend of the road a
 * little. `help` 0 … 1 says how strong all that is. The numbers are in params.ts (HANDS), more about it in docs/physics.md.
 * Pedals. A key is a foot flat on the pedal; the help keeps the tyres near their best slip, so there is grip left for steering.
 * Simulation. None of that: direct() below.
 * Arcade. The stick asks for a bend, and gets as much of it as the weight on the wheels allows: brisk() below and arcade.ts.
 * Ultra arcade. The stick asks for a bend and an angle, and gets both: wild() below and ultra.ts. */
import type { DriveInput } from '../types.ts';
import type { Car, Controls } from './car.ts';
import { newControls } from './car.ts';
import { centrePoint } from '../world/track.ts';
import { ARCADE, ULTRA, DT, G, HANDS, SIM, type ArcadeParams, type UltraParams, type HandParams } from './params.ts';
import { Arcade } from './arcade.ts';
import { Ultra } from './ultra.ts';
import { asin, atan2, cos, exp, pow, sin, tan } from './num.ts';
import { carry } from './carry.ts';

export interface DriverMode {
  /** true = the value comes from a stick, wheel or trigger and is passed on more directly */
  analogSteer: boolean; analogPedals: boolean;
  /** steeringHelp of the settings */
  help: number;
  gearbox: 'auto' | 'manual';
  /** the simulation: no help of any kind; rim = a steering wheel turns the front wheels, not a stick (only looked at in the simulation) */
  sim?: boolean; rim?: boolean;
  /** Ultra arcade: another car, and an invisible hand on it; the handbrake is the button for the nitro */
  ultra?: boolean;
  /** the arcade mode: a third car, held by arcade.ts; boost = with the exit boost */
  arcade?: boolean; boost?: boolean;
}
export const newInput = (): DriveInput => ({ steer: 0, throttle: 0, brake: 0, handbrake: 0, nitro: 0, clutch: 0, shiftUp: false, shiftDown: false, reset: false });

const clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x, sst = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const toward = (x: number, goal: number, step: number) => x < goal ? Math.min(goal, x + step) : Math.max(goal, x - step);

/** A stick is softer around the middle: its way to this power is what the hands do. */
export const CURVE = 1.35;

/** The left foot: how fast it learns the pressure that the tyres hold (1/s, down and up again), and how much it gives way at once when a wheel slips too much. */
const LOCK = { down: 8, up: 3.5, give: .8 };

/** What the next step depends on; `out` too, the angle of the front wheels goes on from there. */
const KEPT = ['key', 'gas', 'pedal', 'grip', 'lock', 'lockR', 'tread', 'still', 'wait', 'clutch', 'down', 'reverse', 'side', 'beat'], OUT = ['steer', 'throttle', 'brake', 'handbrake', 'rear', 'clutch'], HAND = ['side', 'ahead', 'turn', 'pitch', 'roll'];

export class Driver {
  readonly out: Controls = newControls(); readonly car: Car;
  private key = 0; private gas = 0; private pedal = 0; private grip = 1; private lock = 1; private lockR = 1; private tread = 0; private still = 0; private wait = 0; private clutch = 0; private down = false;
  /** the brake key drives backwards */
  reverse = false;

  /** his numbers */ readonly hands: HandParams; /** drift, nitro and points of Ultra arcade, with its numbers in `ultra.a` */ readonly ultra: Ultra; /** the weight of the arcade mode */ readonly arcade: Arcade;

  constructor(car: Car, hands: HandParams = HANDS, ultra: UltraParams = ULTRA, arcade: ArcadeParams = ARCADE) { this.car = car; this.hands = hands; this.ultra = new Ultra(car, ultra); this.arcade = new Arcade(car, arcade); }
  reset() { this.key = this.gas = this.pedal = this.tread = this.still = this.wait = this.clutch = 0; this.grip = this.lock = this.lockR = 1; this.reverse = this.down = false; const o = this.out; o.steer = o.throttle = o.brake = o.handbrake = o.clutch = 0; o.rear = 1; o.hand = null; this.side = this.beat = 0; this.ultra.reset(); this.arcade.reset(); this.car.glow = 0; }

  /** The state as numbers, see Car.carry. */
  carry(a: Float32Array, o: number, read: boolean): number {
    this.beat &= 7; o = carry(this.out, OUT, a, carry(this, KEPT, a, o, read), read); o = this.ultra.carry(a, this.arcade.carry(a, o, read), read);
    // whose hand is on the car: of nobody, of the arcade mode, of Ultra arcade
    const hands = [null, this.arcade.hand, this.ultra.hand]; if (read) this.out.hand = hands[a[o]] ?? null; else a[o] = Math.max(0, hands.indexOf(this.out.hand ?? null)); const h = hands[a[o]]; o++; if (h) return carry(h, HAND, a, o, read); if (!read) a.fill(0, o, o + HAND.length); return o + HAND.length;
  }

  /** Angle of the front wheels at which the front tyres roll without slip. */
  freeAngle(): number { const c = this.car, v = c.speed, side = c.sideSpeed - c.rot[2] * (c.p.yFront - c.p.cgY); return atan2(side, Math.max(Math.abs(v), 2.5)) * sst(1.5, 5, v); }

  /** What full stick asks of the front wheels at this speed, on top of where they roll freely, rad: a little more slip than the front tyres can use, and the bend that they can hold. */
  private full(v: number) { const p = this.car.p; return Math.min(p.steerMax, SIM.slip + p.wheelbase * SIM.side / Math.max(v * v, 1)); }
  /** How far the front wheels have to turn, rad, from the stick in the middle to the stick at its end, left and right: the work of the hands. Against a slide it is more. Only looked at, it changes nothing. */
  travel(sim: boolean): [number, number] {
    // the normal game asks for slip of the tyres, slowly for an angle, and follows the slide by itself: see step()
    const p = this.car.p, v = this.car.speed, most = p.steerMax, calm = sst(2.5, 8, v), full = sim ? this.full(v) : most * (1 - calm) + p.tarmac.peakY * this.hands.slip * calm, free = sim && v > 0 ? this.freeAngle() : 0, way = (d: number) => Math.max(.05, Math.abs(clamp(d * (full + Math.max(0, d * free)), -most, most) - SIM.castor * free));
    return [way(-1), way(1)];
  }

  /** Slip of the axles as shares of the best slip: x = along (+ = wheelspin, − = locking), y = across; the wheel with more load counts more. */
  private front = { x: 0, y: 0 }; private back = { x: 0, y: 0 };
  private axles(dir: number) {
    const c = this.car; for (let a = 0; a < 2; a++) { const i = a * 2, j = i + 1, p = c.load[i] + 60, q = c.load[j] + 60, o = a ? this.back : this.front, n = 1 / (p + q); o.x = (c.useX[i] * p + c.useX[j] * q) * n * dir; o.y = (Math.abs(c.useY[i]) * p + Math.abs(c.useY[j]) * q) * n; }
  }

  /** What it takes to follow the road from here: side acceleration, m/s², + = right. Looked up 60 times a second. */
  private side = 0; private beat = 0; private ahead = centrePoint();
  private look(v: number) {
    const c = this.car, V = Math.sqrt(c.vel[0] * c.vel[0] + c.vel[1] * c.vel[1]); if (v < 3) { this.side = 0; return; }
    const far = clamp(5 + V * .55, 7, 26), P = c.track.sample(c.s + far, this.ahead), d = clamp(c.d, 1.35 - P.edgeL, P.edgeR - 1.35) * .85, x = P.x + cos(P.heading) * d - c.pos[0], y = P.y - sin(P.heading) * d - c.pos[1];
    this.side = 2 * V * (x * c.vel[1] - y * c.vel[0]) / (Math.sqrt(x * x + y * y) * far);
  }

  step(inp: DriveInput, m: DriverMode): Controls {
    if (m.sim) return this.direct(inp, m); if (m.ultra) return this.wild(inp, m); if (m.arcade) return this.brisk(inp, m); const c = this.car, o = this.out, p = c.p, v = c.speed, av = Math.abs(v), help = 1 - pow(1 - m.help, 1.5), fast = sst(8, 32, av);
    // ---- steering: how far the key is pressed in the hands of the driver, k
    const H = this.hands, x = clamp(inp.steer, -1, 1), L = p.wheelbase;
    if (m.analogSteer) this.key += (Math.sign(x) * pow(Math.abs(x), CURVE) - this.key) * (1 - exp(-DT / .022));
    else this.key = toward(this.key, x, DT / (x === 0 ? H.release : x * this.key < 0 ? H.over : H.press + (H.pressFast - H.press) * fast));
    const k = this.key, V = Math.max(av, 2.5), free = this.freeAngle(), r = -c.rot[2]; if ((this.beat++ & 7) === 0) this.look(v);
    // best slip of the front tyres on this ground, and the share of their side force that is asked for: the key alone, a little of the road while there is no key
    const T = p.tarmac, s2 = Math.max(c.soft[0], c.soft[1]), d2 = Math.max(c.dirt[0], c.dirt[1]) * (1 - s2), best = T.peakY * (1 - s2 - d2) + p.dirt.peakY * d2 + p.soft.peakY * s2;
    const lane = clamp(this.side, -.5 * G, .5 * G), wide = clamp(this.side, -H.lane * G, H.lane * G), road = v > 3 ? lane / (.8 * G) * H.road * help * (1 - Math.abs(k)) * sst(5, 12, v) : 0, q = clamp(k + road, -1, 1);
    // a stab of the brake lets the tail come round, a foot that stays on the brake does not
    this.tread = this.pedal > .3 && !this.reverse ? this.tread + DT : 0; const long = sst(H.stab, H.stab + .3, this.tread);
    // the tail: slip angle of the rear axle, + = the nose points to the right of the way that it goes. The player may throw it out; only when it comes round too far the hands steer against it
    const tail = v > 3 ? atan2(r * (p.cgY - p.yRear) - c.sideSpeed, V) : 0, room = H.catchFrom + H.catchFree * (1 - help) + H.dare * (1 - H.sure * long) * Math.max(0, k * Math.sign(tail)), much = Math.sign(tail) * Math.max(0, Math.abs(tail) - room);
    // the front wheels point where the front axle really goes, like castor does it in a car, plus the slip that the key asks for; slowly a key is an angle
    // a key against the slide, or none any more: the rear tyres push the tail back by themselves, so hard that the car would swing over to the other side. The front axle holds against that and lets the tail come back so fast that it stands still when it is in line
    const off = 1 - Math.abs(k), way = Math.sign(tail), home = sst(.03, .12, -tail * Math.sign(k)) * (1 - off) + sst(.03, .12, Math.abs(tail)) * off, back = way * clamp(H.hold * sst(0, best, Math.abs(tail)) + way * (k * .9 * G / V + off * lane / V - tail / H.back - r) * H.meet, -1 + (1 - H.push) * off, 1);
    const share = (x: number) => Math.sign(x) * tan(asin(Math.min(Math.abs(x), .995)) / T.shape) / tan(Math.PI / 2 / T.shape) * best * H.slip, ask = share(q) * (1 - home) + share(back) * home;
    const slide = free + ask - (1 - home) * ((H.catch + H.catchHelp * help) * much + (H.calm + H.calmHelp * help) * off * (r - wide / V) * sst(8, 20, v)), calm = sst(2.5, 8, v), goal = v < 0 ? k * p.steerMax : clamp(k * p.steerMax * (1 - calm) + slide * calm, -p.steerMax, p.steerMax);
    o.steer += clamp((goal - o.steer) * (1 - exp(-DT / H.lag)), -H.rate * DT, H.rate * DT);

    // ---- pedals
    this.feet(inp, m, v); const gas = this.wantGas, brake = this.wantBrake;
    if (m.analogPedals) { this.gas = gas; this.pedal = brake; } else { this.gas = toward(this.gas, gas, DT / (gas > this.gas ? H.gas : H.gasOff)); this.pedal = toward(this.pedal, brake, DT / (brake > this.pedal ? H.brake : H.brakeOff)); }
    // the right foot feels wheelspin, the left one feels wheels that are about to lock; both leave the grip that the corner needs
    const press = Math.abs(k), footGas = help * (m.analogPedals ? .5 : H.spinHelp) * (1 - H.spinTurn * press), footStop = m.analogPedals ? help * .7 : .6 + .4 * help, dir = this.reverse ? -1 : 1;
    this.axles(dir); const F = this.front, B = this.back, stopF = -F.x / clamp(1.05 - .55 * F.y, .42, 1) - 1, stopR = -B.x / clamp(1.05 - .30 * B.y + H.lockTurn * press * (1 - long), .6, 2.5) - 1, spin = Math.max(F.x / clamp(2.6 - .8 * help - .4 * F.y, 1, 2.6), B.x / clamp(3 - 1 * help - .2 * B.y, 1.4, 3)) - 1;
    // each axle for itself: the foot learns the pressure that the tyres hold, and gives way at once when they slip too much
    this.lock = clamp(this.lock + DT * (stopF > 0 ? -Math.min(stopF, 1.5) * LOCK.down : Math.min(-stopF, .5) * LOCK.up), .08, 1); this.lockR = clamp(this.lockR + DT * (stopR > 0 ? -Math.min(stopR, 1.5) * LOCK.down : Math.min(-stopR, .5) * LOCK.up), .08, 1); this.grip = clamp(this.grip + DT * (spin > 0 ? -Math.min(spin, 2) * 8 : -spin * 2.6), .12, 1);
    o.throttle = this.gas * (1 - footGas * (1 - this.grip)); const held = av > 2.5 && v * dir > 0 ? footStop : 0, pF = 1 - held * (1 - this.lock * (1 - clamp(stopF * LOCK.give, 0, .7))), pR = 1 - held * (1 - this.lockR * (1 - clamp(stopR * LOCK.give, 0, .7))); o.brake = this.pedal * pF; o.rear = pR / pF; o.handbrake = inp.handbrake;
    this.levers(inp, m, brake); return o;
  }

  /** The simulation: nobody helps. The feet press as hard as they are told to, wheels lock and spin.
   * Steering: the stick is an angle of the front wheels. A thumb has a centimetre where a steering wheel has a turn and a half, so full stick is less lock the faster the car goes: a little more than the front tyres can use, and the angle by which the tail is out on top
   * of it, so there is always enough to steer against a slide. When the thumb lets go, the castor turns the front wheels towards where they roll freely, as it does in a car whose steering wheel is let go; it does not wait for the tail and does not catch it in time.
   * A real steering wheel is just that: its share of the lock, whatever the car does. */
  private direct(inp: DriveInput, m: DriverMode): Controls {
    const c = this.car, o = this.out, p = c.p, v = c.speed, S = SIM, x = clamp(inp.steer, -1, 1);
    if (m.analogSteer) this.key += (Math.sign(x) * pow(Math.abs(x), CURVE) - this.key) * (1 - exp(-DT / .022)); else this.key = toward(this.key, x, DT / (x === 0 ? S.release : S.press));
    const k = this.key, free = v > 0 ? this.freeAngle() : 0, full = this.full(v), goal = m.rim ? k * p.steerMax : k * (full + Math.max(0, Math.sign(k) * free)) + (1 - Math.abs(k)) * S.castor * free, most = (m.rim ? S.rim : S.rate) * DT;
    o.steer += clamp((clamp(goal, -p.steerMax, p.steerMax) - o.steer) * (1 - exp(-DT / S.lag)), -most, most);
    this.feet(inp, m, v); const gas = this.reverse ? Math.min(1, this.wantGas / S.firm) : this.wantGas, brake = this.wantBrake;
    this.gas = toward(this.gas, gas, DT / (gas > this.gas ? S.gas : S.gasOff)); this.pedal = toward(this.pedal, brake, DT / (brake > this.pedal ? S.brake : S.brakeOff)); o.throttle = this.gas; o.brake = this.pedal; o.rear = 1; o.handbrake = inp.handbrake;
    this.levers(inp, m, brake); return o;
  }

  /** Ultra arcade: the stick is a bend, the pedals are a foot flat on the floor, and wheels never lock for long, so they keep turning in the picture. */
  private wild(inp: DriveInput, m: DriverMode): Controls {
    const c = this.car, o = this.out, v = c.speed, A = this.ultra.a, x = clamp(inp.steer, -1, 1);
    if (m.analogSteer) this.key += (Math.sign(x) * pow(Math.abs(x), CURVE) - this.key) * (1 - exp(-DT / .018)); else this.key = toward(this.key, x, DT / (x === 0 ? A.release : x * this.key < 0 ? A.over : A.press));
    if ((this.beat++ & 7) === 0) this.look(v); this.feet(inp, m, v); const gas = this.wantGas, brake = this.wantBrake;
    this.gas = toward(this.gas, gas, DT / (gas > this.gas ? A.gas : A.gasOff)); this.pedal = toward(this.pedal, brake, DT / (brake > this.pedal ? A.brake : A.brakeOff));
    this.sure(v); o.throttle = this.gas; o.handbrake = 0;
    this.ultra.step(this.key, this.gas, this.pedal, (inp.clutch ?? 0) > .5 ? 0 : inp.handbrake, !this.reverse && v > -1, this.side, o); c.glow = this.ultra.glow; this.levers(inp, m, brake); return o;
  }

  /** The arcade mode: quick feet, brakes that do not lock, and a stick whose bend depends on where the weight is. */
  private brisk(inp: DriveInput, m: DriverMode): Controls {
    const c = this.car, o = this.out, v = c.speed, A = this.arcade.a, x = clamp(inp.steer, -1, 1);
    if (m.analogSteer) this.key += (Math.sign(x) * pow(Math.abs(x), CURVE) - this.key) * (1 - exp(-DT / .022)); else this.key = toward(this.key, x, DT / (x === 0 ? A.release : x * this.key < 0 ? A.over : A.press + (A.pressFast - A.press) * sst(12, 36, v)));
    if ((this.beat++ & 7) === 0) this.look(v); this.feet(inp, m, v); const gas = this.wantGas, brake = this.wantBrake;
    this.gas = toward(this.gas, gas, DT / (gas > this.gas ? A.gas : A.gasOff)); this.pedal = toward(this.pedal, brake, DT / (brake > this.pedal ? A.brake : A.brakeOff));
    // a foot on the brake takes the drive away: both pedals at once are no trick
    this.sure(v); const B = this.back, F = this.front, spin = Math.max(F.x / clamp(2.0 - .4 * F.y, 1, 2), B.x / clamp(2.2 - .2 * B.y, 1.3, 2.2)) - 1; this.grip = clamp(this.grip + DT * (spin > 0 ? -Math.min(spin, 2) * 8 : -spin * 2.6), .12, 1);
    o.throttle = this.gas * (1 - A.spin * (1 - this.grip)) * (1 - this.pedal); o.handbrake = inp.handbrake;
    this.arcade.step(this.key, this.gas, this.pedal, inp.handbrake, m.boost && (inp.clutch ?? 0) < .5 ? inp.nitro : 0, !this.reverse && v > -1, this.side, o); c.glow = this.arcade.glow; this.levers(inp, m, brake); return o;
  }

  /** Brakes of the two arcade modes: wheels never lock for long, so they keep turning in the picture and hold to the side. */
  private sure(v: number) {
    const o = this.out; this.axles(this.reverse ? -1 : 1); const slow = Math.abs(v) < 2.5, stopF = -this.front.x / 1.1 - 1, stopR = -this.back.x / 1.1 - 1; this.lock = slow ? 1 : clamp(this.lock + DT * (stopF > 0 ? -Math.min(stopF, 1.5) * LOCK.down : Math.min(-stopF, .5) * LOCK.up), .08, 1); this.lockR = slow ? 1 : clamp(this.lockR + DT * (stopR > 0 ? -Math.min(stopR, 1.5) * LOCK.down : Math.min(-stopR, .5) * LOCK.up), .08, 1);
    const pF = this.lock * (1 - clamp(stopF * LOCK.give, 0, .7)), pR = this.lockR * (1 - clamp(stopR * LOCK.give, 0, .7)); o.brake = this.pedal * (slow ? 1 : pF); o.rear = slow ? 1 : pR / pF;
  }

  /** Which pedals are meant: with the automatic gearbox the brake key drives backwards after a stop. */
  private wantGas = 0; private wantBrake = 0;
  private feet(inp: DriveInput, m: DriverMode, v: number) {
    const av = Math.abs(v); let gas = clamp(inp.throttle, 0, 1), brake = clamp(inp.brake, 0, 1);
    if (m.gearbox === 'auto') {
      this.still = av < .6 ? this.still + DT : 0; const pressed = brake > .1 && !this.down; this.down = brake > .1;
      if (!this.reverse && this.still > .12 && brake > .1 && gas < .1 && (pressed || this.still > .45) && inp.handbrake < .5) this.reverse = true; else if (this.reverse && gas > .1 && v > -1.2) this.reverse = false; if (this.reverse) { const g = gas; gas = brake; brake = g; }
    } else this.reverse = false;
    this.wantGas = gas; this.wantBrake = brake;
  }

  /** Clutch and gears. */
  private levers(inp: DriveInput, m: DriverMode, brake: number) {
    const c = this.car, o = this.out, p = c.p, D = c.drive, av = Math.abs(c.speed);
    // ---- clutch: held before the start, let in quickly at the start
    const hold = inp.clutch > .5; this.clutch = hold ? 1 : toward(this.clutch, 0, DT / .16); o.clutch = Math.max(this.clutch, inp.clutch); if (hold && av < 1) { o.throttle = Math.min(o.throttle, clamp((4700 - D.rpm) / 500, 0, 1)); this.grip = 1; }
    // ---- gears
    this.wait -= DT;
    if (m.gearbox === 'auto') this.automatic(o, brake, av, hold); else if (inp.shiftUp) D.shift(1); else if (inp.shiftDown) { const to = D.gear - 1, over = to >= 1 ? av / p.top[to - 1] * 8200 : 0; if (over < 8600 && (to >= 0 || av < 3)) D.shift(-1); }
  }

  private automatic(o: Controls, brake: number, av: number, hold: boolean) {
    const c = this.car, D = c.drive, p = c.p, S = p.shift; if (D.shifting || this.wait > 0) return; const g = D.gear;
    if (this.reverse) { if (g !== -1 && av < 1.5) { D.shift(-1, -1); this.wait = .3; } return; } if (g < 1) { if (av < 2.5 || c.speed > 0) { D.shift(1, 1); this.wait = .3; } return; } if (hold) return;
    const rpm = D.rpm, at = (q: number) => av / p.top[q - 1] * 8200, side = Math.abs(c.sideSpeed) / Math.max(av, 4);
    if (g < 6 && rpm > S.up && at(g + 1) > S.keep && c.air < .02 && brake < .1) { D.shift(1); this.wait = .28; }
    else if (g > 1 && at(g - 1) < (brake > .15 ? S.brake : o.throttle > .5 ? S.gas - 700 * Math.min(1, side * 3) : S.roll) && at(g) < S.low) { D.shift(-1); this.wait = brake > .15 ? .20 : .35; }
  }
}
