/** The arcade mode: a car with weight that is easy to drive, and faster the better it is driven.
 *
 * Tyres, springs, engine and road do most of the work, with the numbers of ARCADE_CAR. A hand on the body adds what is missing, but only a little: it is lazy, and it can do less than the tyres. What it asks for depends on where the weight is, and that is what
 * the player plays with:
 *   nose     braking puts the weight on the front wheels: they bite, the car turns in sooner and tighter, and the tail comes round a little. It is earned with speed that was really lost, so a tap of the brake gives next to nothing, and it stays for a moment after the
 *            foot has gone: brake late, take it into the bend, let go;
 *   dig      throttle in the bend puts the weight on the driven wheels: they dig in, the car holds more and pulls itself out;
 *   wide     but not when it is too fast for the bend: then the throttle takes the weight off the nose and the car runs wide. Whoever does not brake is slow;
 *   dirt     and whoever runs into the grass brings some of it back on his tyres: less grip and less drive until it has come off. The soft edge of the road is no brake for nothing;
 *   whip     one short pull of the handbrake throws the car round, and it holds more until that is over. Only where the road is really tight (on this stage: the hairpin), and only once: whoever keeps pulling has nothing but locked rear wheels;
 *   hook     while the tail is still out after such a pull, the throttle turns the way of the car to where its nose points: more grip in the slide;
 *   drive    and it pushes the car out of that slide, to where the nose points;
 *   exit     (only with the setting "Exit boost") the speed that the brakes took is kept for a second. The button gives a part of it back.
 * The brake and exit rules come from the racer with the hovering ships ("brake plant", "boost kick"). Runs with the steps of the physics and depends on nothing else, so a run can be recorded and driven again. Numbers: ARCADE in params.ts; more in docs/arcade.md. */
import type { Car, Controls, Hand } from './car.ts';
import { ARCADE, DT, G, type ArcadeParams } from './params.ts';
import { atan2, cos, exp, sin } from './num.ts';
import { carry } from './carry.ts';
import { centrePoint } from '../world/track.ts';

const clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x, sst = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const toward = (x: number, goal: number, step: number) => x < goal ? Math.min(goal, x + step) : Math.max(goal, x - step);

/** Lifting the foot is a weak brake: so much of it counts for the nose. */
const LIFT = .35;
/** Seconds without the handbrake until the next pull counts. */
const REST = 1;
/** Share of the turning that the tyres make by themselves and the hand takes away. The rest is the road that one feels. */
const SURE = .7;

/** What the next step depends on. */
const KEPT = ['nose', 'dig', 'wide', 'dirt', 'whip', 'held', 'rest', 'first', 'slide', 'inside', 'charge', 'kick', 'lost', 'saved', 'bend', 'push', 'pull', 'aim', 'lever', 'strong', 'left', 'off', 'was', 'pop'];

export class Arcade {
  readonly car: Car; /** his numbers */ readonly a: ArcadeParams;
  /** what the car gets in the next step */ readonly hand: Hand = { side: 0, ahead: 0, turn: 0, pitch: 0, roll: 0 };
  /** weight on the nose; driven wheels dig in; too fast for this bend; dirt on the tyres: 0 … 1 each */
  nose = 0; dig = 0; wide = 0; dirt = 0;
  /** the car is thrown round by the handbrake, 0 … 1 */
  whip = 0; private held = 0; private rest = 9; private first = false; private next = centrePoint();
  /** the slide of a good pull is not over yet, 0 … 1; the side to which that bend goes */ private slide = 0; private inside = 0;
  /** side acceleration of the full stick at the moment, m/s² */
  full = 0;
  /** exit boost: what the brakes have saved for it, how hard it pushes, 0 … 1; how many there were */
  charge = 0; kick = 0; kicks = 0;
  /** m/s that braking took: for the nose, and for the exit boost */ private lost = 0; private saved = 0;
  private bend = 0; private push = 0; private pull = 0; private aim = 0; private lever = 0; private strong = 0; private left = 0; private off = 9; private was = false; private pop = 0;

  constructor(car: Car, a: ArcadeParams = ARCADE) { this.car = car; this.a = a; this.fresh(); }
  /** The car was put somewhere else. */
  reset() { this.rest = 9; this.first = false; this.nose = this.dig = this.wide = this.dirt = this.whip = this.slide = this.inside = this.held = this.charge = this.kick = this.lost = this.saved = this.bend = this.push = this.pull = this.aim = this.lever = this.strong = this.left = this.pop = 0; this.off = 9; this.was = false; this.full = this.a.corner * G; const h = this.hand; h.side = h.ahead = h.turn = h.pitch = h.roll = 0; }
  /** A new run. */
  fresh() { this.reset(); this.kicks = 0; }
  /** The state as numbers, see Car.carry. */
  carry(a: Float32Array, o: number, read: boolean): number { return carry(this, KEPT, a, o, read); }
  /** how brightly the exhaust burns, 0 … 1; for the picture and the sound */
  get glow() { return this.kick > .02 ? Math.min(1, .25 + this.kick) : 0; }

  /** One step. k = stick (−1 … 1), pedals and lever as the driver holds them, button = exit boost, forward = no reverse gear, lane = side acceleration that follows the road, m/s². Writes the front wheels into `o`. */
  step(k: number, gas: number, brake: number, lever: number, button: number, forward: boolean, lane: number, o: Controls) {
    const c = this.car, p = c.p, A = this.a, h = this.hand, R = c.R, v = c.speed, vs = c.sideSpeed, V = Math.sqrt(v * v + vs * vs), r = -c.rot[2], mass = p.bodyMass + 4 * p.cornerMass, L = c.load, down = clamp((L[0] + L[1] + L[2] + L[3]) / (mass * G * .5), 0, 1), quick = sst(3, 9, V) * sst(-1, 1.5, v), on = forward ? down * quick : 0, soft = (c.soft[0] + c.soft[1] + c.soft[2] + c.soft[3]) * .25;
    const iV = 1 / Math.max(V, 1), tx = c.tyre[0] / mass, ty = c.tyre[1] / mass, has = (tx * v - ty * vs) * iV, runs = (tx * vs + ty * v) * iV, press = Math.abs(k), beta = V > 1 ? atan2(-vs, Math.max(v, 3)) : 0;

    // ---- where the weight is
    const slow = forward ? brake * sst(1, 6, v) : 0, loses = forward ? (slow + LIFT * (1 - brake) * (1 - gas)) * (Math.max(0, -runs) + A.stop * slow) * down : 0;
    this.lost = Math.min(this.lost + loses * DT, A.need * 1.25) * exp(-DT / A.fade); this.nose = Math.min(1, this.lost / A.need);
    this.saved = (this.saved + slow * (Math.max(0, -runs) + A.stop * slow) * down * DT) * exp(-DT / A.keep); this.charge = Math.min(1, this.saved / A.save);
    const P = c.road, out = c.d > 0 ? Math.max(0, c.d - P.edgeR - A.verge) : Math.min(0, c.d + P.edgeL + A.verge); this.dirt = out && V > 4 ? Math.min(1, this.dirt + DT / .35) : Math.max(0, this.dirt - DT / A.clean); o.throttle *= 1 - A.bog * this.dirt;
    // the handbrake: is the road tight here, or half a second further on? Then the first pull counts, as long as it is short
    const bends = (q: number) => sst(1 / (A.tight + 5), 1 / (A.tight - 5), Math.abs(q)), far = lever > .5 || this.whip > 0 ? c.track.sample(c.s + .5 * Math.max(v, 0), this.next).curvature : 0, tight = far || this.whip > 0 ? Math.max(bends(P.curvature), bends(far)) : 0, into = k * (Math.abs(far) > Math.abs(P.curvature) ? far : P.curvature) > 0 ? 1 : 0;
    if (lever > .5) { if (!this.held) this.first = this.rest > REST; this.held += DT; this.rest = 0; } else { this.held = 0; this.rest += DT; }
    if (this.held > A.tug) { this.whip = toward(this.whip, 0, DT / .15); this.first = false; } else { const throws = this.held && this.first ? tight * into * Math.min(1, press * 1.5) * sst(8, 14, V) * on : 0; if (throws > this.whip) this.whip = Math.min(throws, this.whip + DT / A.throw); else this.whip = tight > .3 ? this.whip * exp(-DT / A.stay) : toward(this.whip, 0, DT / .35); }
    // its slide lasts a little longer than its grip: until the tail is back in line, and at most for a moment after the bend. Only a pull that counted starts one, so there is nothing of it outside of tight bends
    if (this.whip > 0 && tight > 0) this.inside = Math.sign(Math.abs(far) > Math.abs(P.curvature) ? far : P.curvature); const tail = this.slide > 0 || this.whip > 0 ? sst(.08, .35, beta * this.inside) : 0; this.slide = Math.max(this.whip, this.slide - DT / (tail > 0 ? 1.2 : .15), 0);
    const base = A.corner * G * (1 - .35 * soft) * (1 - A.mud * this.dirt), over = Math.max(0, lane * Math.sign(k)) / (base * (1 + A.bite * this.nose + A.whip * this.whip)); this.wide += (sst(1.08, 1.45, over) * press * on - this.wide) * (1 - exp(-DT / .10));
    const dig = gas * (1 - brake) * Math.min(1, press * 1.4) * (1 - this.wide) * on; this.dig = toward(this.dig, dig, DT / (dig > this.dig ? A.digIn : A.digOut));

    // ---- the exit boost: one push of the button, once the brakes have saved something for it
    if (button > .5) { if (!this.was && this.off > .3 && this.charge > .15 && down > .3 && forward) { this.strong = this.charge; this.left = A.kickTime; this.saved = 0; this.kicks++; } this.off = 0; } else this.off += DT; this.was = button > .5;
    this.left = Math.max(0, this.left - DT); const kick = this.kick = this.strong * this.left / A.kickTime;

    // ---- the path. The stick asks for a share of what the car can hold now, and the car needs a moment for it: less with the weight on the nose
    this.lever = toward(this.lever, lever, DT / (lever > this.lever ? .08 : .30)); const free = 1 - press, full = this.full = base * (1 + A.bite * this.nose + A.whip * this.whip + A.grab * this.dig - A.plough * this.wide * gas + A.kickGrip * kick);
    const line = clamp(lane, -full, full); /* the handbrake's share comes only with much stick: with little the car must not dart to the inside */ let want = k * (full - base * A.whip * this.whip * (1 - k * k)) + A.road * free * free * clamp(line, -.7 * full, .7 * full);
    if (this.whip > 0 && want * line < line * line) want += (line - want) * A.carry * this.whip;
    // somebody steers off the road by mistake: where he would be in half a second there is no room left, so a part of what he does too much is taken away. It cannot do more than the grip that is there: too fast stays too fast
    const wx = cos(P.heading), wy = -sin(P.heading), more = want - line, will = c.d + (c.vel[0] * wx + c.vel[1] * wy) * .5, room = more > 0 ? P.edgeR - will : P.edgeL + will; want -= more * A.edge * (1 - sst(.2, 1.7, room)) * on; want = clamp(want, -2.4 * V, 2.4 * V); this.bend += (want - this.bend) * (1 - exp(-DT / (A.mass * (1 - .5 * Math.max(this.nose, this.whip))))); const most = (A.most + A.whip * this.whip) * G * (1 - .5 * soft);
    this.push += (clamp(this.bend - has, -most, most) * on - this.push) * (1 - exp(-DT / A.follow));
    /* only where the road itself bends, and not only the way back to its middle: weaving on a straight is worth nothing */ const turns = Math.min(lane, V * V * P.curvature, 99) * (k > 0 ? 1 : 0) + Math.min(-lane, -V * V * P.curvature, 99) * (k < 0 ? 1 : 0), jet = A.kickPush * kick * (1 - sst(p.top[5] - 4, p.top[5] + 3, V)) + A.pull * this.dig * sst(1.5, 5, turns); this.pull += (-A.stop * slow * down - this.pull) * (1 - exp(-DT / .05)); const along = this.pull + jet * down;
    h.side = (this.push * v + along * vs) * iV; h.ahead = (along * v - this.push * vs) * iV;
    if (this.slide > 0) { const go = this.slide * tail * gas * (1 - brake) * on * iV, turn = -A.hook * go * vs * iV, out = A.drive * go * v * iV; h.side += turn * v + out * vs; h.ahead += out * v - turn * vs; }

    // ---- the angle: a little by itself, more on the brakes, some under power, a lot with the handbrake. A soft spring: the car swings into it like something heavy, and comes back slowly while the stick still holds the bend
    const goal = (k * (A.nose + A.trail * this.nose + A.power * this.dig) + Math.sign(k) * Math.min(1, press * 1.5) * A.hand * this.lever * sst(6, 12, V)) * (1 - .6 * kick); const home = Math.abs(goal) < Math.abs(this.aim) && goal * this.aim >= 0 ? A.back * (1 + free) : A.swing; this.aim += clamp(goal - this.aim, -home * DT, home * DT);
    const path = V > 3 ? clamp(this.bend * iV, -2.5, 2.5) : 0, fly = 1 - down;
    h.turn = clamp((A.hold * (this.aim - beta) + A.calm * (path - r)) * on + SURE * c.tyre[2] / p.Iyaw * on, -A.turn, A.turn) + fly * A.air * (5 * (k * .2 - beta) - 3 * r) * sst(3, 9, V);
    h.pitch = fly * A.air * (26 * (sin(c.road.slope) - R[5]) - 7 * c.rot[0]) + A.squat * kick * down; h.roll = fly * A.air * (34 * R[2] - 8 * c.rot[1]);

    // ---- beside the road something soft leans against the car. It begins gently (`ease`) and takes little speed: what makes the grass slow are the dirty tyres. It used to push with all its force from the first centimetre on and to brake with more than 1 g, and that felt like a wall
    if (out && forward && V > 4) { const leave = Math.max(0, (c.vel[0] * wx + c.vel[1] * wy) * Math.sign(out)), lean = A.guide > 0 ? Math.min(A.guide * Math.abs(out) + .45 * A.guide * leave, 30) * sst(0, A.ease, Math.abs(out)) : 0, back = -Math.sign(out) * lean, rub = A.rub * lean * sst(8, 20, V) * iV; h.side += back * (wx * R[0] + wy * R[1]) - rub * vs; h.ahead += back * (wx * R[3] + wy * R[4]) - rub * v; }

    // ---- the front wheels: they roll where the front axle goes and add the slip that the stick asks for
    const roll = V > 2 && v > 0 ? atan2(vs - c.rot[2] * (p.yFront - p.cgY), Math.max(v, 3)) : 0, point = clamp(k * p.steerMax * (1 - quick) + (roll + p.tarmac.peakY * k) * quick, -p.steerMax, p.steerMax);
    o.steer += clamp((point - o.steer) * (1 - exp(-DT / .035)), -6 * DT, 6 * DT); o.hand = h;
    this.pop -= DT; if (this.glow > .3 && this.pop <= 0) { c.emit('backfire', .5 + .5 * this.glow, 1); this.pop = .065; }
  }
}
