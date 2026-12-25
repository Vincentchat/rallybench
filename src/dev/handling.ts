/** The numbers of params.ts that the handling menu (F10) can change while the game runs, and the way to and from them. No DOM: test/handling.test.ts drives the car with every slider at both ends.
 *
 * Not in here, because the car works them out only once when it is built: masses, wheelbase, tyre springs, gear speeds. */
import { ARCADE, ULTRA, CARS, HANDS, type ArcadeParams, type UltraParams, type CarParams, type HandParams } from '../physics/params.ts';
import type { Driving } from '../types.ts';

export interface Field {
  /** places in params.ts, "car.tarmac.mu", "hands.slip", "arcade.bite" or "ultra.angle"; more than one move together */
  at: string[];
  title: string; unit: string; min: number; max: number; step: number;
  /** shown = number · scale */
  scale?: number;
  /** shown in percent of the number in params.ts; the place may be a list */
  share?: boolean;
  help: string;
  /** only in these modes, else in all */
  only?: Driving[];
}
export interface Group { name: string; hint: string; fields: Field[]; only?: Driving[] }

const DEG = 180 / Math.PI;
const one = (at: string, title: string, unit: string, min: number, max: number, step: number, help: string, scale = 1): Field => ({ at: [at], title, unit, min, max, step, scale, help });
const share = (at: string[], title: string, min: number, max: number, help: string): Field => ({ at, title, unit: '%', min, max, step: 1, share: true, help });
const ARC: Driving[] = ['ultra'], BRISK: Driving[] = ['arcade', 'boost'], ROAD: Driving[] = ['normal', 'simulation'];
const GLANCE = one('car.glance', 'Slip past trees', '%', 0, 100, 5, '100: a tree never stops the car.', 100);
/** Does a page or a slider belong to this mode? */
export const fits = (x: { only?: Driving[] }, d: Driving) => !x.only || x.only.includes(d);

export const GROUPS: Group[] = [
  { name: 'Weight', only: BRISK, hint: 'Where the weight is decides how much the car holds: on the nose after braking, on the driven wheels under power.', fields: [
    one('arcade.corner', 'Cornering', 'g', .6, 3, .05, 'Side force at full stick, without brake or throttle.'),
    one('arcade.most', 'Invisible grip', 'g', 0, 3, .05, 'The most that is added to what the tyres hold. 0: only the tyres.'),
    one('arcade.bite', 'Brake: tighter', '%', 0, 100, 1, 'Extra side force with all the weight on the nose.', 100),
    one('arcade.need', 'Brake: speed it takes', 'km/h', 1.8, 54, 1.8, 'So much has to be braked off for all of that. Lower: a tap is enough.', 3.6),
    one('arcade.fade', 'Brake: how long it stays', 's', .1, 3, .05, 'After the foot has left the brake.'),
    one('arcade.grab', 'Throttle: more grip', '%', 0, 100, 1, 'Extra side force while the driven wheels dig in.', 100),
    one('arcade.pull', 'Throttle: more pull', 'm/s²', 0, 12, .25, 'Out of the bend, on top of the engine.'),
    one('arcade.digIn', 'Throttle: time to dig in', 'ms', 50, 1500, 25, 'Until the throttle grip is there.', 1000),
    one('arcade.plough', 'Too fast: runs wide', '%', 0, 80, 1, 'Side force lost under power when the bend is too tight for the speed.', 100),
  ] },
  { name: 'Body', only: BRISK, hint: 'How heavy the car feels, and how far its tail comes round.', fields: [
    one('arcade.mass', 'Laziness', 'ms', 10, 500, 5, 'Until the car follows the stick. Higher: heavier.', 1000),
    one('arcade.trail', 'Tail on the brake', '°', 0, 40, 1, 'How far it comes round with the weight on the nose.', DEG),
    one('arcade.power', 'Tail under power', '°', 0, 30, 1, 'How far it stays out on the throttle.', DEG),
    one('arcade.hold', 'Firmness', '', 5, 120, 1, 'Lower: the car swings into the angle and past it.'),
    one('arcade.calm', 'Calm', '', 1, 25, .5, 'Higher: it stops swinging sooner.'),
    one('arcade.swing', 'Swing', '°/s', 30, 500, 5, 'How fast the angle may change.', DEG),
    one('arcade.stop', 'Extra braking', 'm/s²', 0, 20, .5, 'On top of what the tyres brake.'),
    one('arcade.press', 'Key press', 'ms', 20, 500, 5, 'From nothing to full steering. Does nothing with a stick.', 1000),
    one('arcade.over', 'Side to side', 'ms', 20, 500, 5, 'Per half, when the other key is pressed.', 1000),
  ] },
  { name: 'Handbrake', only: BRISK, hint: 'One short pull as you turn in throws the car round, but only in a really tight bend. On this stage that is the hairpin.', fields: [
    one('arcade.whip', 'More grip', '%', 0, 150, 1, 'Extra side force after a good pull. 0: the handbrake is only for show.', 100),
    one('arcade.tight', 'Tight means', 'm', 20, 120, 1, 'Radius of the road. The hairpin has 43 m, the next bends 61 m and 66 m.'),
    one('arcade.throw', 'Pull needed', 'ms', 50, 1000, 10, 'Until all the grip is there. Lower: a tap is enough.', 1000),
    one('arcade.tug', 'Longest pull', 'ms', 100, 2000, 10, 'Whoever holds it longer only brakes.', 1000),
    one('arcade.stay', 'How long it stays', 's', .1, 4, .05, 'After the handbrake is let go, while the road is still tight.'),
    one('arcade.carry', 'Takes the bend by itself', '%', 0, 100, 5, 'After a good pull the car follows the road, even if you steer back for a moment.', 100),
    one('arcade.hook', 'Slide: grip to the nose', 'm/s²', 0, 80, 1, 'On the throttle, while the tail is still out: the car goes more to where it points. Less of it forgives more. 0: off.'),
    one('arcade.drive', 'Slide: push out', 'm/s²', 0, 20, .5, 'On the throttle, while the tail is still out: more speed out of the hairpin, and a wider way. 0: off.'),
    one('arcade.hand', 'Tail comes round', '°', 0, 80, 1, 'At full stick, in every bend.', DEG),
  ] },
  { name: 'Exit boost', only: ['boost'], hint: 'The brakes save speed for a second. The nitro button gives a part of it back.', fields: [
    one('arcade.kickPush', 'Push', 'm/s²', 0, 40, .5, 'At the first moment. It fades from there.'),
    one('arcade.kickTime', 'Lasts', 's', .1, 3, .05, 'Until the push is gone.'),
    one('arcade.save', 'Speed for a full one', 'km/h', 3.6, 72, 1.8, 'So much has to be braked off.', 3.6),
    one('arcade.keep', 'Kept for', 's', .2, 5, .1, 'After braking. Higher: the button can wait.'),
    one('arcade.kickGrip', 'More grip', '%', 0, 100, 1, 'Extra side force during the push.', 100),
    one('arcade.squat', 'Nose up', 'rad/s²', 0, 30, .5, 'How hard the push lifts the nose.'),
  ] },
  { name: 'Road', only: BRISK, hint: 'What keeps the car on the stage.', fields: [
    one('arcade.road', 'Follow the road', '%', 0, 100, 1, 'Share of a bend that the car takes with the stick let go.', 100),
    one('arcade.guide', 'Soft wall', 'm/s²', 0, 60, 1, 'Per metre beside the road. 0: nothing holds you.'),
    one('arcade.rub', 'Speed lost at the wall', '%', 0, 200, 5, 'Higher: whoever does not brake is slow.', 100),
    one('arcade.verge', 'Room beside the road', 'm', -1, 3, .05, 'From the edge of the road to the soft wall.'),
    one('arcade.ease', 'Soft wall begins gently', 'm', .05, 2, .05, 'Over so many metres it grows to its full force.'),
    one('arcade.edge', 'Help at the edge', '%', 0, 100, 5, 'Share of a mistake that is taken away when it would lead off the road.', 100),
    one('arcade.mud', 'Dirty tyres: less grip', '%', 0, 70, 1, 'After a trip into the grass.', 100),
    one('arcade.bog', 'Dirty tyres: less drive', '%', 0, 100, 5, 'The same for the engine.', 100),
    one('arcade.clean', 'Dirty tyres: how long', 's', .1, 6, .1, 'Until the dirt has come off.'),
    one('arcade.air', 'Level in the air', '%', 0, 200, 5, 'Lower: the car tumbles after a jump.', 100),
    GLANCE,
  ] },
  { name: 'Bends', only: ARC, hint: 'The stick is a side force here, and the car gets it with the brake to the floor, too.', fields: [
    one('ultra.corner', 'Cornering', 'g', .8, 5, .05, 'Side force at full stick. 1 g is what a good road tyre holds.'),
    one('ultra.most', 'Invisible grip', 'g', 0, 6, .1, 'The most that is added to what the tyres hold. 0: only the tyres.'),
    one('ultra.bite', 'Tighter on the brake', '%', 0, 150, 1, 'Extra side force with the brake to the floor.', 100),
    one('ultra.hook', 'Tighter in a drift', '%', 0, 150, 1, 'Extra side force while the tail is out. This makes the drift the fast way round.', 100),
    one('ultra.follow', 'Answer', 'ms', 10, 300, 5, 'Until the side force is there. Higher: lazier.', 1000),
    one('ultra.stop', 'Extra braking', 'm/s²', 0, 40, .5, 'On top of what the tyres brake.'),
    one('ultra.nose', 'Nose into the bend', '°', 0, 25, 1, 'How far the car points into a bend without a drift.', DEG),
    one('ultra.press', 'Key press', 'ms', 20, 500, 5, 'From nothing to full steering. Does nothing with a stick.', 1000),
    one('ultra.over', 'Side to side', 'ms', 20, 500, 5, 'Per half, when the other key is pressed.', 1000),
  ] },
  { name: 'Drift', only: ARC, hint: 'Brake and steer: the tail comes out. The stick sets the angle, let it go to straighten.', fields: [
    one('ultra.angle', 'Drift angle', '°', 10, 80, 1, 'At full stick.', DEG),
    one('ultra.more', 'More on the brake', '°', 0, 50, 1, 'Added with the brake to the floor.', DEG),
    one('ultra.open', 'Angle that stays', '%', 0, 100, 1, 'Share of the angle with little stick.', 100),
    one('ultra.throwAt', 'Stick to start', '%', 5, 95, 5, 'So much stick with the brake throws the tail out.', 100),
    one('ultra.from', 'Slowest drift', 'km/h', 18, 144, 1.8, 'No drift begins below this speed.', 3.6),
    one('ultra.swing', 'Swing', '°/s', 40, 600, 5, 'How fast the tail comes round.', DEG),
    one('ultra.hold', 'Firmness', '', 10, 160, 5, 'Lower: the angle is held loosely and the tail swings.'),
    one('ultra.rest', 'Time to straighten', 's', .1, 2, .05, 'After the stick is let go.'),
    one('ultra.keep', 'Speed gained', 'm/s²', -5, 15, .5, 'At full throttle in a drift. Below 0 every drift costs speed.'),
    one('ultra.slow', 'Speed lost on the brake', 'm/s²', 0, 30, .5, 'In a drift with the brake to the floor.'),
  ] },
  { name: 'Nitro', only: ARC, hint: 'The nitro or the handbrake button burns it. Drifts, jumps and close trees fill the tank.', fields: [
    one('ultra.nitro', 'Push', 'm/s²', 0, 50, .5, '9.8 presses the driver into the seat with his own weight.'),
    one('ultra.burn', 'Full tank lasts', 's', .5, 20, .1, 'Seconds of nitro.'),
    one('ultra.charge', 'Filled by a drift', '%/s', 0, 200, 1, 'Per second of a good drift.', 100),
    one('ultra.tank', 'Tank at the start', '%', 0, 100, 1, 'Counts from the next start.', 100),
    one('ultra.kick', 'Kick after a drift', 'm/s²', 0, 40, .5, 'A push for nothing when a drift ends.'),
    one('ultra.kickTime', 'Longest kick', 's', 0, 4, .05, 'After a drift of two seconds.'),
    one('ultra.top', 'No push above', 'km/h', 108, 360, 1.8, 'Nitro and kick end here.', 3.6),
    one('ultra.close', 'Close to a tree', 'm', 0, 3, .1, 'Room beside the car that still counts as close.'),
  ] },
  { name: 'Road', only: ARC, hint: 'What keeps the car on the stage.', fields: [
    one('ultra.road', 'Follow the road', '%', 0, 100, 1, 'Share of a bend that the car takes by itself.', 100),
    one('ultra.guide', 'Soft wall', 'm/s²', 0, 60, 1, 'Per metre beside the road. 0: nothing holds you.'),
    one('ultra.rub', 'Speed lost at the wall', '%', 0, 150, 5, 'Higher: whoever does not brake is slow.', 100),
    one('ultra.verge', 'Room beside the road', 'm', -1, 3, .05, 'From the edge of the road to the soft wall.'),
    one('ultra.air', 'Level in the air', '%', 0, 200, 5, 'Lower: the car tumbles after a jump.', 100),
    GLANCE,
  ] },
  { name: 'Grip', hint: 'Friction of the tyres on each kind of ground. More rear grip makes the car stable, less lets the tail out.', fields: [
    one('car.tarmac.mu', 'Tarmac grip', 'µ', .4, 1.6, .01, 'The road itself. Higher corners, brakes and pulls harder.'),
    one('car.dirt.mu', 'Dirt grip', 'µ', .3, 1.4, .01, 'Loose dirt on the road and beside it.'),
    one('car.soft.mu', 'Grass and mud grip', 'µ', .2, 1.2, .01, 'Moss, grass and mud beside the road.'),
    one('car.rearGrip', 'Rear grip', '%', 60, 130, 1, 'Rear tyres against the front ones. Below 100 the tail slides first.', 100),
    one('car.tarmac.shape', 'Grip lost in a slide', '', 1.05, 1.7, .01, 'Higher: tarmac grip falls away more once the tyre slides.'),
    one('car.tarmac.peakY', 'Slip at best grip', '%', 6, 35, .5, 'Higher: the tyre lets go later and more gently.', 100),
  ] },
  { name: 'Car', hint: 'Engine, brakes and springs.', fields: [
    share(['car.torque'], 'Engine power', 50, 200, 'Torque at all revs.'),
    one('car.frontShare', 'Power to the front', '%', 0, 100, 1, 'The rest drives the rear wheels. Lower: more slides under power.', 100),
    one('car.rear.ramp', 'Rear diff lock', '%', 0, 100, 1, 'How hard the rear wheels are held together under power.', 100),
    one('car.brakeFront', 'Front brakes', 'N m', 500, 5000, 50, 'Per wheel, pedal to the floor.'),
    one('car.brakeRear', 'Rear brakes', 'N m', 0, 5000, 50, 'More at the rear turns the car in under braking.'),
    { ...one('car.handbrakeRear', 'Handbrake', 'N m', 500, 6000, 50, 'Per rear wheel.'), only: [...ROAD, ...BRISK] },
    share(['car.spring'], 'Spring stiffness', 50, 200, 'Lower: the body rolls and dives more.'),
    share(['car.damperBump', 'car.damperRebound'], 'Damping', 50, 150, 'Lower: the body moves for longer after a bump.'),
    one('car.bar.0', 'Front anti-roll bar', 'N/m', 0, 20000, 100, 'Higher: less roll and less turn-in.'),
    one('car.bar.1', 'Rear anti-roll bar', 'N/m', 0, 20000, 100, 'Higher: less roll and a looser tail.'),
    one('car.liftFront', 'Front downforce', '', 0, 3, .05, 'Grows with the square of the speed.'),
    one('car.liftRear', 'Rear downforce', '', 0, 3, .05, 'Holds the tail at high speed.'),
  ] },
  { name: 'Steering', only: ROAD, hint: 'From the key or stick to the front wheels. Key times do nothing with a stick or wheel. In the simulation only the lock counts.', fields: [
    one('hands.slip', 'Turn-in', '%', 50, 160, 1, 'Slip asked of the front tyres at full key. 100 is their best grip.', 100),
    one('car.steerMax', 'Steering lock', '°', 20, 50, .5, 'Largest angle of the front wheels.', DEG),
    one('hands.press', 'Key press, slow car', 'ms', 30, 600, 5, 'From nothing to full steering.', 1000),
    one('hands.pressFast', 'Key press, fast car', 'ms', 30, 600, 5, 'The same above about 115 km/h.', 1000),
    one('hands.release', 'Key release', 'ms', 30, 600, 5, 'From full steering back to the middle.', 1000),
    one('hands.over', 'Side to side', 'ms', 30, 600, 5, 'Per half, when the other key is pressed.', 1000),
  ] },
  { name: 'Slides', only: ROAD, hint: 'How far the tail may come round, and how the driver brings it back. Not in the simulation.', fields: [
    one('hands.catchFrom', 'Free slide angle', '°', 0, 30, .5, 'Beyond this angle the hands steer against the slide.', DEG),
    one('hands.dare', 'Extra angle with a key', '°', 0, 40, .5, 'Added while you steer into the slide.', DEG),
    one('hands.catch', 'Counter steering', '×', 0, 2, .05, 'How hard the hands catch a slide beyond that angle.'),
    one('hands.hold', 'Hold on the way back', '×', 0, 1.5, .05, 'Higher: the tail does not whip to the other side.'),
    one('hands.back', 'Time to straighten', 's', .3, 2, .05, 'Until the tail is back in line.'),
    one('hands.lockTurn', 'Brake into a slide', '×', 0, 2, .05, 'Higher: a stab of the brake and a key brings the tail round more.'),
  ] },
  { name: 'Assist', only: ROAD, hint: 'Steering help sets how strong these are. At 0 % only the extra angle is left. Not in the simulation.', fields: [
    one('hands.calmHelp', 'Calm the car', '×', 0, 3, .05, 'Stops the car from turning by itself while no key is pressed.'),
    one('hands.catchHelp', 'Extra catching', '×', 0, 2, .05, 'Added to Counter steering on the Slides page.'),
    one('hands.catchFree', 'Extra angle without help', '°', 0, 30, .5, 'Free slide angle that comes back as the help goes down.', DEG),
    one('hands.road', 'Follow the road', '×', 0, .99, .01, 'Steers along the bend while no key is pressed.'),
    one('hands.spinHelp', 'Traction control', '%', 0, 100, 1, 'Wheelspin that is taken away. For the throttle key; a trigger always has 50 %.', 100),
  ] },
];
/** each once, also when it stands on two pages */
export const FIELDS = [...new Set(GROUPS.flatMap(g => g.fields))];

type Tree = { car: CarParams; hands: HandParams; ultra: UltraParams; arcade: ArcadeParams };
const tree = (car: CarParams): Tree => ({ car, hands: HANDS, ultra: ULTRA, arcade: ARCADE }), BASE: Record<Driving, Tree> = { normal: tree(CARS.normal), simulation: tree(CARS.simulation), arcade: tree(CARS.arcade), boost: tree(CARS.boost), ultra: tree(CARS.ultra) }, NAMES: Record<Driving, string> = { normal: 'CAR', simulation: 'SIM_CAR', arcade: 'ARCADE_CAR', boost: 'ARCADE_CAR', ultra: 'ULTRA_CAR' };
const read = (t: Tree, at: string): number | number[] => at.split('.').reduce((o: any, k) => o[k], t);
const write = (t: Tree, at: string, v: number | number[]) => {
  const k = at.split('.'), last = k.pop()!, o = k.reduce((q: any, n) => q[n], t);
  if (Array.isArray(v)) v.forEach((x, i) => { o[last][i] = x; }); else o[last] = v;
};
const first = (v: number | number[]) => Array.isArray(v) ? v.reduce((a, b) => Math.max(a, b)) : v;
const onStep = (f: Field, x: number) => Number((f.min + Math.round((x - f.min) / f.step) * f.step).toFixed(4));
const shown = (f: Field, t: Tree, base: Tree) => { const x = first(read(t, f.at[0])); return onStep(f, f.share ? 100 * x / first(read(base, f.at[0])) : x * (f.scale ?? 1)); };
const same = (a: number | number[], b: number | number[]) => String(a) === String(b);

/** The numbers of one car and one driver. The defaults in params.ts are only read. */
export class Handling {
  private t: Tree; private driving: () => Driving;
  /** driving = which of the cars is it at the moment? */
  constructor(car: CarParams, hands: HandParams, driving: () => Driving = () => 'normal', ultra: UltraParams = { ...ULTRA }, arcade: ArcadeParams = { ...ARCADE }) { this.t = { car, hands, ultra, arcade }; this.driving = driving; }
  private get base() { return BASE[this.driving()]; }

  /** The value as the slider shows it, and that of params.ts. */
  get(f: Field) { return shown(f, this.t, this.base); }
  standard(f: Field) { return shown(f, this.base, this.base); }
  /** On the step of the default the number is exactly the one of params.ts, not the rounded one. */
  set(f: Field, x: number) {
    if (!Number.isFinite(x)) return; const v = onStep(f, Math.min(f.max, Math.max(f.min, x))), home = v === this.standard(f);
    for (const at of f.at) { const d = read(this.base, at), k = v / 100; write(this.t, at, home ? d : f.share ? Array.isArray(d) ? d.map(n => n * k) : d * k : v / (f.scale ?? 1)); }
  }
  changed(f: Field) { return f.at.some(at => !same(read(this.t, at), read(this.base, at))); }
  get tuned() { return FIELDS.some(f => this.changed(f)); }
  reset(fields: Field[] = FIELDS) { for (const f of fields) for (const at of f.at) write(this.t, at, read(this.base, at)); }
  /** What differs from params.ts, by its place there. */
  get changes(): Record<string, number | number[]> {
    const o: Record<string, number | number[]> = {}, short = (x: number) => Number(x.toFixed(4));
    for (const f of FIELDS) if (this.changed(f)) for (const at of f.at) { const v = read(this.t, at); o[at.replace(/^car/, NAMES[this.driving()]).replace(/^hands/, 'HANDS').replace(/^ultra/, 'ULTRA').replace(/^arcade/, 'ARCADE')] = Array.isArray(v) ? v.map(short) : short(v); }
    return o;
  }
}
