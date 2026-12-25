/** Numbers of the car "VARG R4". Mass, springs, dampers, bars, tyre and gear speeds come from the simulation of the film (drive.py, hardpoints.py); what the film did not need (tyre curves, engine, differentials) is chosen to fit them. */

import type { Driving } from '../types.ts';

export const G = 9.81;
/** Physics steps per second. */
export const HZ = 480;
export const DT = 1 / HZ;
/** Every number of `from` into `to`, lists and groups too: others hold on to them (src/dev/panel.ts). */
export const refill = (to: any, from: any) => { for (const k in from) if (typeof from[k] === 'object') refill(to[k], from[k]); else to[k] = from[k]; };

export interface GripSet {
  /** friction at the design load */
  mu: number;
  /** slip at the peak: along (ratio) and across (tangent of the slip angle) */
  peakX: number; peakY: number;
  /** shape: the higher, the more grip is lost beyond the peak (1.0 none, 1.5 a third) */
  shape: number;
  /** rolling resistance as a share of the load */
  roll: number;
}

export const CAR = {
  // ---- masses. The body swings on the springs, a corner = wheel, hub, brake and half of the links
  bodyMass: 1090, cornerMass: 32,
  /** moments of inertia of the whole car about its centre of mass, kg m²: pitch (about X), roll (about Y), yaw (about Z) */
  Ipitch: 1700, Iroll: 500, Iyaw: 1950,
  /** centre of mass in car space: a little in front of the middle, height above the ground */
  cgY: .05, cgZ: .48,
  wheelbase: 2.46, trackHalf: .78, yFront: 1.23, yRear: -1.23,
  tyreR: .325, tyreW: .205,

  // ---- suspension, per wheel: front, rear
  spring: [34e3, 33e3], damperBump: [1500, 1450], damperRebound: [2900, 2800],
  /** deep in the travel the dampers get harder, by this share, and rubber stops and tyres give back only a part of the push: a car that lands from a jump stays down */
  bumpDeep: 6.5, reboundDeep: 1, stopReturn: .15, tyreReturn: .2,
  /** anti-roll bars, N per metre of difference between left and right */
  bar: [500, 0],
  /** free travel up and down before the rubber stops work, and their stiffness */
  bumpStop: .09, droopStop: .095, bumpRate: 420e3, bumpDamp: 6000, droopRate: 90e3,
  /** tyre as a vertical spring; close to the rim it gets hard */
  tyreRate: 205e3, tyreDamp: 550, rimGap: .085, rimRate: 700e3,
  /** nothing below a wheel pushes harder than this, N */
  loadMax: 34e3,

  // ---- tyres
  /** friction falls with the load: mu · (1 − loadFade · (load / loadRef − 1)) */
  loadRef: 3000, loadFade: .075,
  /** metres that a tyre has to roll until its force follows */
  relaxX: .12, relaxY: .32,
  wheelInertia: 1.15,
  /** grass, moss and mud against a wheel beside the road, N per m/s */
  brush: 48,
  tarmac: { mu: .95, peakX: .105, peakY: .170, shape: 1.37, roll: .014 } as GripSet,
  dirt: { mu: .74, peakX: .20, peakY: .26, shape: 1.18, roll: .040 } as GripSet,
  soft: { mu: .60, peakX: .28, peakY: .32, shape: 1.10, roll: .120 } as GripSet,

  /** grip of the rear tyres against the front ones */
  rearGrip: .94,

  // ---- engine: five cylinders, 2.1 litres, turbo
  idle: 1050, limiter: 8180, engineInertia: .17,
  /** full load at full boost, N m, every 1000 rpm from 0 */
  torque: [0, 110, 175, 270, 372, 408, 400, 368, 318, 210],
  /** share of the torque without boost */
  noBoost: .50,
  frictionA: 14, frictionB: .0062,

  // ---- drive
  /** speed at 8200 rpm in the gears 1 … 6, m/s; reverse */
  top: [11.5, 16.5, 21.6, 27.0, 33.0, 40.0], topReverse: 10.5,
  /** losses between crankshaft and wheels */
  efficiency: .88,
  clutchTorque: 760,
  /** foot off the throttle: the engine holds the car back by this share more than its friction (race engine, high compression), and the centre differential hands that to the rear axle: share that the front axle gets, and how much of the lock is left.
   * The nose goes down, the rear tyres brake with less load on them, and the car turns in. Not while the brakes work: they have their own balance */
  coast: { drag: .7, front: .12, lock: .25 },
  /** automatic gearbox, rpm: up above `up`, when the next gear would turn faster than `keep`; down when the gear below would turn slower than this while braking, with the throttle open and rolling, and this one slower than `low` */
  shift: { up: 7650, keep: 4300, brake: 6900, gas: 5300, roll: 4700, low: 6200 },
  /** share of the torque that goes to the front axle */
  frontShare: .28,
  /** differentials: locking torque without load, share of the axle torque added to it, and what a difference of speed adds (N m per rad/s) */
  centre: { preload: 30, ramp: .10, viscous: 9 }, front: { preload: 15, ramp: .15, viscous: 4 }, rear: { preload: 30, ramp: .30, viscous: 8 },

  // ---- brakes, N m per wheel at full pedal
  brakeFront: 2200, brakeRear: 1750, handbrakeRear: 2800,

  // ---- air: 0.5 · density · area · coefficient
  drag: .56, liftFront: .10, liftRear: .24, airY: .1, airZ: .62,
  /** a help: lever arm of the weight that brings a car on its side back on its wheels, m */
  right: .5,

  // ---- only the two arcade modes have other numbers here
  /** how much of the side force stays when a tyre brakes or drives as well, and the other way round: 0 = both share one grip, 1 = neither takes anything from the other */
  split: 0,
  /** a tree is hit like something that lies beside the way: 0 = as it stands, 1 = the car always slips past */
  glance: 0,
  /** standing water: grip that a fast tyre loses in it, and how hard it holds the wheel back */
  swim: .62, wash: 62,

  // ---- steering
  /** largest angle of the front wheels, rad, and how the steering wheel follows: 9 : 1 around the middle, quicker towards the lock (the hands never leave the rim) */
  steerMax: .60, steerRatio: 9, steerWheelMax: 108,
  /** inner wheel turns further (share of the ideal) */
  ackermann: .35,

  /** body for collisions: half width, nose, tail (car space) */
  halfW: .89, nose: 2.0, tail: -1.83,
};
export type CarParams = typeof CAR;

/** The car of the setting "Simulation": the same body and the same rubber, set up for tarmac like a car of the nineties with 370 hp, and without everything that helps. */
export const SIM_CAR: CarParams = {
  ...CAR,
  // ---- set up for tarmac
  spring: [52e3, 48e3], damperBump: [2000, 1900], damperRebound: [3900, 3700], bar: [4000, 9000],
  /** the same tyres on both axles: the tail only comes out when the driver makes it */
  rearGrip: 1,
  // ---- 500 N m at 4000 rpm, 367 hp at 6000, longer gears: 185 km/h
  torque: [0, 120, 230, 410, 500, 490, 430, 350, 270, 180], top: [13, 19, 26, 33.5, 42, 52],
  frontShare: .42, shift: { up: 7100, keep: 4300, brake: 6400, gas: 5000, roll: 4300, low: 6200 },
  /** lifting only takes the drive away and leaves the friction of the engine, through the same differentials */
  coast: { drag: .2, front: .42, lock: 1 },
  /** two thirds in front, so the front wheels lock first and the tail stays behind; on the wet road they lock at about three quarters of the pedal */
  brakeFront: 1650, brakeRear: 750,
  /** it stays where it falls */
  right: 0,
};

/** The car of the setting "Arcade": 480 hp, tyres that hold a third more than the normal ones, and springs soft enough to show where the weight is. How it is held is in ARCADE below. */
export const ARCADE_CAR: CarParams = {
  ...CAR,
  cgZ: .39,
  // ---- leans five degrees in a bend, dives on the brakes and sits down on the throttle, and stands again at once
  spring: [26e3, 25e3], damperBump: [1600, 1500], damperRebound: [2700, 2500], bar: [700, 1500],
  tarmac: { mu: 1.25, peakX: .11, peakY: .17, shape: 1.28, roll: .013 }, dirt: { mu: 1.00, peakX: .19, peakY: .25, shape: 1.15, roll: .030 }, soft: { mu: .80, peakX: .26, peakY: .31, shape: 1.09, roll: .080 },
  rearGrip: 1, brush: 30, split: .55, swim: .30, wash: 34,
  // ---- 600 N m, 480 hp at 6000 rpm, 210 km/h
  torque: [0, 180, 330, 500, 590, 600, 575, 510, 440, 320], noBoost: .66, engineInertia: .14, clutchTorque: 1200, top: [14, 20.5, 28, 36.5, 46.5, 58],
  frontShare: .42, shift: { up: 7600, keep: 4100, brake: 6900, gas: 5400, roll: 4700, low: 6400 },
  brakeFront: 2900, brakeRear: 2300,
  drag: .54, liftFront: .28, liftRear: .38, steerMax: .62,
  glance: .7,
};

/** What the arcade mode does with that car, see arcade.ts. */
export const ARCADE = {
  // ---- the bend: side acceleration at full stick, g; how much of it does not have to come from the tyres, g; how quickly that is there, s; how long the car takes to follow the stick, s
  corner: 1.30, most: 1.0, follow: .07, mass: .13,
  // ---- weight on the nose: how much tighter it turns; m/s that the brakes have to take for all of it; how fast it goes away, s
  bite: .45, need: 3, fade: .7,
  // ---- throttle in the bend: how much more the car holds, how hard it pulls on top of the engine (m/s²), seconds until it is there and gone; too fast for the bend: how much the throttle takes away
  grab: .31, pull: 3, digIn: .30, digOut: .15, plough: .25,
  // ---- a short pull of the handbrake in a tight bend: how much more the car holds; radius of the road in metres below which a bend is tight; seconds of pulling until all of it is there, and the longest pull that counts; how fast it goes away while the road stays tight, s; how much of the bend the car takes by itself meanwhile, whatever the stick does while the tail swings; and as long as that slide lasts: how hard full throttle turns the car's way to where its nose points, and how hard it pushes the car on, m/s² (0 = tyres and engine alone)
  whip: .71, tight: 52, throw: .20, tug: .5, stay: 2, carry: .9, hook: 40, drive: 14.5,
  // ---- how far the nose points into the bend, rad: by itself, with the weight on the nose, under power, with the handbrake
  nose: .045, trail: .22, power: .08, hand: .60,
  // ---- the spring between the nose and that angle (1/s²), what calms it (1/s), the most that it can do (rad/s²), how fast the angle may grow, and become less while the stick is held, rad/s
  hold: 30, calm: 7, turn: 18, swing: 2.8, back: .9,
  /** what the brakes get on top of the tyres, m/s² */
  stop: 1.5,
  // ---- exit boost: m/s that the brakes have to take for a full one, how long they are kept, s; push, m/s², and seconds; more side force; the nose goes up, rad/s²
  save: 6, keep: 1.1, kickPush: 20, kickTime: .8, kickGrip: .25, squat: 9,
  // ---- the road: share of a bend that the car follows with the stick let go; share of a mistake that is taken away when it would lead off the road; how hard the edge leans against it, m/s² per metre, how much of that it takes from the speed, how far beside the road it begins, m, and over how many metres it grows to its full force; dirt on the tyres: grip and drive that it takes, seconds until it has come off; how well the car stays level in the air
  road: .45, edge: .6, guide: 10, rub: .2, verge: .1, ease: .6, mud: .22, bog: .55, clean: 1.8, air: .6,
  // ---- a key, seconds to full (slowly, and above 130 km/h), back and from side to side; feet; wheelspin that is taken away
  press: .13, pressFast: .26, release: .10, over: .08, gas: .09, gasOff: .05, brake: .07, brakeOff: .06, spin: .6,
};
export type ArcadeParams = typeof ARCADE;

/** The car of the setting "Ultra arcade": the same body with 650 hp, tyres that hold twice as much, brakes that take nothing away from the steering, and a low centre of mass, so that it leans and never falls over. What makes it fly through the bends is in ULTRA below. */
export const ULTRA_CAR: CarParams = {
  ...CAR,
  cgZ: .30,
  // ---- soft enough to lean and dive, and it still lands on its springs
  spring: [44e3, 42e3], damperBump: [2300, 2200], damperRebound: [3900, 3700], bar: [2500, 3500], bumpDamp: 9000,
  tarmac: { mu: 1.50, peakX: .12, peakY: .19, shape: 1.22, roll: .012 }, dirt: { mu: 1.35, peakX: .18, peakY: .24, shape: 1.12, roll: .020 }, soft: { mu: 1.10, peakX: .24, peakY: .30, shape: 1.08, roll: .035 },
  rearGrip: 1, brush: 10, split: 1, swim: .10, wash: 14,
  // ---- 760 N m, 650 hp at 6500 rpm, and it answers at once
  torque: [0, 260, 460, 640, 740, 760, 740, 680, 590, 420], noBoost: .75, engineInertia: .12, clutchTorque: 1500, top: [17, 25, 34, 45, 58, 74],
  frontShare: .40, shift: { up: 7700, keep: 4000, brake: 7000, gas: 5600, roll: 4800, low: 6600 },
  brakeFront: 3600, brakeRear: 3000,
  drag: .50, liftFront: .45, liftRear: .55, steerMax: .66,
  glance: .85,
};

/** What Ultra arcade does with that car, see ultra.ts. */
export const ULTRA = {
  // ---- the bend: side acceleration at full stick, g; how much of it does not have to come from the tyres, g; how quickly it is there, s; how much tighter the car turns with the brake to the floor, and in a drift
  corner: 2.0, most: 3.2, follow: .045, bite: .15, hook: .45,
  /** how far the nose points into the bend without a drift, rad */
  nose: .07,
  // ---- the drift: from this speed on (m/s) and with so much stick a stab of the brake throws the tail out
  from: 8, throwAt: .3,
  /** angle at full stick, share of it that is left with the stick in the middle, and what the brake adds, rad; how fast the tail comes round, rad/s; seconds until it is back in line when the stick is let go */
  angle: .72, open: .45, more: .16, swing: 3.4, rest: .55,
  /** full throttle: the drift gains so much speed, brake: it loses so much, m/s² */
  keep: 2.5, slow: 9,
  /** the spring between the nose and that angle (1/s²), what calms it (1/s), and the most that it can do (rad/s²) */
  hold: 60, calm: 13, turn: 45,
  /** the kick after a drift, m/s² and seconds */
  kick: 9, kickTime: .9,
  /** what the brakes get on top of the tyres, m/s² */
  stop: 7,
  // ---- nitro: push, m/s²; no faster than this, m/s; seconds that a full tank burns; how full it is at the start; what a second of a good drift fills
  nitro: 12, top: 72, burn: 2.8, tank: .5, charge: .16,
  /** a tree that is passed with less room than this fills it, too, m */
  close: 1.5,
  // ---- the road: share of the bend that the car follows by itself; how hard the edge pushes back, m/s² per metre, how much of that push it takes from the speed, and how far beside the road it begins, m; how well the car stays level in the air
  road: .7, guide: 16, rub: .9, verge: -.3, air: 1,
  // ---- a key, seconds to full, back and from side to side; feet
  press: .11, release: .09, over: .06, gas: .04, gasOff: .05, brake: .05, brakeOff: .05,
};
export type UltraParams = typeof ULTRA;

/** The car of each mode. */
export const CARS: Readonly<Record<Driving, CarParams>> = { normal: CAR, simulation: SIM_CAR, arcade: ARCADE_CAR, boost: ARCADE_CAR, ultra: ULTRA_CAR };

/** Hands and feet of the driver, see driver.ts. "help" below is the steering help of the settings, 0 … 1. */
export const HANDS = {
  // ---- a key becomes a turn of the hands: seconds from nothing to full (slow and fast car), back to nothing, from one side to the other (per half)
  press: .19, pressFast: .15, release: .10, over: .10,
  /** full key: slip of the front tyres, as a share of their best slip */
  slip: 1.25,
  /** tail out: from this slip angle of the rear axle on (rad; less help allows more, a key into the slide too) the hands steer against it, rad per rad */
  catchFrom: .12, catchFree: .11, dare: .23, catch: .55, catchHelp: .3,
  /** a key against the slide, or none any more, brings the tail back within about so many seconds. Shares of the side force of the front tyres: against the push of the rear ones, per rad/s of wrong turning speed, and the most that helps the tail back while no key is pressed */
  back: .8, hold: .9, meet: 1.8, push: .75,
  /** without a key the hands calm the turning of the car, rad per rad/s, and what the help adds */
  calm: .12, calmHelp: 1.1,
  /** the car follows the road by itself a little while no key is pressed: share of the side force that the road needs; the hands turn the car back to the road at most as fast as with so many g */
  road: .95, lane: 2,
  /** fastest movement of the front wheels, rad/s, and how directly they follow, s */
  rate: 4.6, lag: .024,
  /** how much of the wheelspin the help takes away, and how much less while a steering key is pressed; how much more a rear wheel may lock then. A stab of the brake lets the tail come round; a foot that stays on the brake for longer than `stab` seconds does not: `sure` = how much of `dare` it takes away */
  spinHelp: .8, spinTurn: .85, lockTurn: .5, stab: .3, sure: 1,
  // ---- pedals: seconds from nothing to full and back
  gas: .12, gasOff: .06, brake: .12, brakeOff: .06,
};
export type HandParams = typeof HANDS;

/** Hands and feet in the simulation, see Driver.direct(). */
export const SIM = {
  /** full stick: slip angle of the front tyres (rad, their best is .17), and the side acceleration whose bend comes on top (m/s²) */
  slip: .22, side: 8,
  /** the stick is let go: how far the castor turns the front wheels towards where they roll freely, 1 = all the way */
  castor: .65,
  /** a steering key, seconds to full and back; fastest movement of the front wheels with a stick and with a steering wheel, rad/s (9 times that at the rim); how directly they follow, s */
  press: .24, release: .16, rate: 1.9, rim: 4.6, lag: .024,
  /** a foot needs so many seconds to the floor and back */
  gas: .08, gasOff: .05, brake: .09, brakeOff: .05,
  /** a key or button on the brake: a firm foot, just below the pressure at which the wheels lock on a straight wet road */
  firm: .65,
};

/** How far a real steering wheel turns for the front wheels: 2.2 turns from lock to lock, a quick rack. The hands of somebody with a gamepad are counted with it (src/game/pad.ts); the wheel in the picture turns less, see steerRatio. */
export const RACK = 2.2 * Math.PI / CAR.steerMax;

/** Steering wheel in degrees for an angle of the front wheels, and back. */
export function wheelDegrees(steer: number, p: CarParams = CAR): number {
  const x = Math.min(1, Math.abs(steer) / p.steerMax), k = p.steerRatio * (p.steerMax * 180 / Math.PI) / p.steerWheelMax;
  return Math.sign(steer) * p.steerWheelMax * (1 - (1 - x) ** k);
}
