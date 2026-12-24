/** A pretended GameCube adapter goes into the real input, with the defaults and with a changed set-up.
 *    node test/gamecube.test.ts */
// @ts-nocheck – runs in Node, and the project does without the types of Node
import { Input } from '../src/game/input.ts';
import { DEFAULTS, HAND_SPEEDS, assign, padConfig, savePad, standardPad } from '../src/game/pad.ts';
import { RACK } from '../src/physics/params.ts';

let bad = 0; const ok = (what: string, is: boolean) => { if (!is) bad++; console.log(`${is ? '  ok  ' : ' FAIL '} ${what}`); };
const cube = (index = 1) => ({ id: 'USB GamePad (Vendor: 1a34 Product: f705)', index, connected: true, mapping: '', axes: [0, 0, 0, -.7, -.83, 0, 0, 0, 0, 3.286], buttons: Array.from({ length: 16 }, () => ({ pressed: false, value: 0 })) });
const ghost = cube(0); ghost.axes[3] = ghost.axes[4] = -1;
const g = cube(); const pads = [ghost, g];
Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => pads }, configurable: true });
const I = new Input(), d = () => { I.poll(1 / 60); return I.drive; };
const press = (i: number, on = true) => { g.buttons[i] = { pressed: on, value: on ? 1 : 0 }; };

let q = d(); ok('at rest nothing happens', !q.steer && !q.throttle && !q.brake && !q.handbrake && !I.actions.size);
press(1); q = d(); ok('A accelerates', q.throttle === 1 && !q.brake && !q.handbrake); press(1, false);
press(2); q = d(); ok('B brakes', q.brake === 1 && !q.throttle && !I.look.back); press(2, false);
press(0); q = d(); ok('X is the handbrake', q.handbrake === 1); press(0, false);
for (const [button, action] of [[15, 'shiftUp'], [14, 'shiftDown'], [7, 'camera'], [13, 'reset'], [9, 'pause'], [12, 'restart']] as const) { d(); press(button); d(); ok(`button ${button}: ${action}, once`, I.actions.has(action) && I.actions.size === 1); d(); ok('… not again while held', !I.actions.size); press(button, false); }
g.axes[4] = .04; q = d(); ok('R squeezed half: half the throttle', Math.abs(q.throttle - .5) < .03 && I.analogPedals && !I.actions.size); press(1); q = d(); ok('… with A as well: all of it', q.throttle === 1); press(1, false); g.axes[4] = .905; q = d(); ok('… to the end: all of it', q.throttle === 1); g.axes[4] = -.83;
g.axes[3] = .07; q = d(); ok('L squeezed half: half the brake', Math.abs(q.brake - .5) < .03 && !q.throttle && !I.actions.size); press(2); q = d(); ok('… with B as well: all of it', q.brake === 1);
I.firm = .65; g.axes[3] = -.7; q = d(); ok('simulation: B is a firm foot, not the floor', Math.abs(q.brake - .65) < .015); g.axes[3] = .84; q = d(); ok('… L goes to the floor', q.brake === 1); g.axes[3] = -.7; press(2, false); I.firm = 1;
press(3); q = d(); ok('Y is the nitro, and nothing else', q.nitro === 1 && !q.handbrake && !q.throttle && !I.actions.size); press(3, false); q = d(); ok('… only while it is held', q.nitro === 0);
{ let back = false; for (let i = 0; i < 16; i++) { press(i); d(); back ||= I.look.back; press(i, false); } d(); ok('no button looks back as delivered: the C-stick does it', !back && padConfig('cube').keys.lookBack === -1); ok('… until one is given to it', assign('cube', 'lookBack', 7)); press(7); d(); ok('… then it does', I.look.back && !I.actions.has('camera')); press(7, false); d(); savePad('cube', DEFAULTS.cube); }
{ const all = Object.values(DEFAULTS.cube.keys).filter(i => i >= 0); ok('no button has two jobs as delivered', new Set(all).size === all.length); }
ok('the nitro can be given back', assign('cube', 'nitro', 3) && padConfig('cube').keys.nitro === -1); press(3); q = d(); ok('… Y does nothing then', !q.nitro && !I.actions.size); press(3, false); d(); savePad('cube', DEFAULTS.cube);
ok('nitro on X: the handbrake gets Y in exchange', assign('cube', 'nitro', 0) && padConfig('cube').keys.handbrake === 3 && padConfig('cube').keys.nitro === 0); savePad('cube', DEFAULTS.cube);
ok('looking back on Z while every button is taken: the camera goes without', assign('cube', 'lookBack', 7) && padConfig('cube').keys.camera === -1); savePad('cube', DEFAULTS.cube);
g.axes[0] = .66; q = d(); ok('a stick that stops at 66 % still gives full lock', q.steer === 1 && I.analogSteer); g.axes[0] = -.075; q = d(); ok('the forward notch does not steer', q.steer === 0);
savePad('cube', { ...padConfig('cube'), full: .85 }); g.axes[0] = .66; q = d(); ok('full lock set to 85 %: 66 % is not all of it', q.steer < .8 && q.steer > .7); g.axes[0] = 0;
press(14); q = d(); ok('manual gearbox: the D-pad does not steer', q.steer === 0); I.manual = false; d(); press(14, false); d(); press(14); q = d(); ok('automatic gearbox: it steers and changes no gear', q.steer === -1 && !I.actions.size); press(14, false); I.manual = true;
// hands that need their time: .25 rad of the front wheels to full stick, as at 90 km/h
{ const way = .25, frames = (x: number, until: (s: number) => boolean) => { g.axes[0] = x; let n = 0; do n++; while (!until(d().steer) && n < 200); return n / 60; }, rest = () => { g.axes[0] = 0; I.clear(); d(); };
  I.travel = [way, way]; savePad('cube', { ...padConfig('cube'), full: .65 }); g.axes[0] = .66; ok('steering speed as delivered: full stick is full lock at once', d().steer === 1); rest();
  for (const speed of [400, 700]) { savePad('cube', { ...padConfig('cube'), full: .65, hands: speed }); rest(); const want = way * RACK * 180 / Math.PI / speed, t = frames(.66, s => s === 1); ok(`${speed}°/s: full lock takes ${want.toFixed(2)} s`, Math.abs(t - want) < .025); }
  const back = frames(0, s => s === 0), there = frames(-.66, s => s === -1), over = frames(.66, s => s === 1); ok('… let go: back sooner than there', back < there * .7 && back > .08); ok('… from one side to the other: back and there', Math.abs(over - back - there) < .04);
  rest(); g.axes[0] = .3; const half = [d().steer, ...Array.from({ length: 60 }, () => d().steer)]; const end = standardPad(g, 'drive')!.axes[0]; ok('… half the stick: comes to rest where the stick is, never beyond', Math.abs(half.at(-1)! - end) < 1e-9 && Math.max(...half) <= end + 1e-9 && half.every((s, i) => !i || s >= half[i - 1] - 1e-12) && I.analogSteer);
  rest(); g.axes[0] = .66; for (let i = 0; i < 60; i++) d(); I.clear(); ok('… a new start begins in the middle', d().steer < .5);
  I.travel = null; ok('… nobody drives (replay): at once', d().steer === 1); rest(); ok('only the speeds of the list', HAND_SPEEDS.includes(700) && HAND_SPEEDS.at(-1) === 0); savePad('cube', { ...DEFAULTS.cube, full: .85 }); }
g.axes[3] = g.axes[4] = 0; d(); ok('axes that were never read do not press L or R', !I.actions.size);
g.axes[3] = -.7; g.axes[4] = -.83;
ok('throttle moved to R: A becomes the second button', assign('cube', 'throttle', 5) && padConfig('cube').keys.throttle2 === 1);
g.axes[4] = .04; q = d(); ok('… half a squeeze is half the throttle', Math.abs(q.throttle - .5) < .03); g.axes[4] = -.83;
press(1); q = d(); ok('… and A still gives all of it', q.throttle === 1); press(1, false);
ok('the same button again: no second button', assign('cube', 'throttle2', 1) && padConfig('cube').keys.throttle2 === -1); press(1); q = d(); ok('… A does nothing now', !q.throttle && !I.actions.size); press(1, false);
ok('gear up on R: the throttle gets the old button', assign('cube', 'gearUp', 5) && padConfig('cube').keys.throttle === 15);
{ const k = padConfig('cube').keys, used = Object.values(k).filter(i => i >= 0); ok('no button has two jobs', new Set(used).size === used.length); }
ok('handbrake taken by a second button that had none', assign('cube', 'throttle2', 0) && padConfig('cube').keys.handbrake >= 0 && padConfig('cube').keys.handbrake !== 9);
ok('Start cannot be taken, pause cannot be moved', !assign('cube', 'brake', 9) && !assign('cube', 'pause', 1));
savePad('cube', DEFAULTS.cube);
press(1); let m = standardPad(g, 'menu')!; ok('menu: A chooses', m.buttons[0].pressed && !m.buttons[7].pressed); press(1, false); press(2); m = standardPad(g, 'menu')!; ok('menu: B goes back', m.buttons[1].pressed); press(2, false);
ok('an empty port is no gamepad', standardPad(ghost, 'menu') === null);
// set-ups that were stored before there were second buttons; the module is loaded again for each, because it reads the storage once
const old = { throttle: 1, brake: 2, handbrake: 0, gearUp: 5, gearDown: 4, camera: 7, reset: 3, lookBack: 13, restart: 12, pause: 9 }; let n = 0;
const stored = async (kind: 'cube' | 'standard', o: unknown) => { Object.defineProperty(globalThis, 'localStorage', { value: { getItem: () => JSON.stringify(o), setItem() {} }, configurable: true }); return (await import('../src/game/pad.ts?' + ++n)).padConfig(kind); };
let c = await stored('cube', { keys: old, full: .7, dead: .1 }); ok('old set-up: R and L become pedals, the gears go to the D-pad, the stick stays', c.keys.throttle2 === 5 && c.keys.brake2 === 4 && c.keys.gearUp === 15 && c.keys.gearDown === 14 && c.full === .7 && c.dead === .1);
ok('… Y becomes the nitro, back to the road goes to the D-pad down', c.keys.nitro === 3 && c.keys.reset === 13 && c.keys.lookBack === -1);
c = await stored('cube', { keys: { ...old, reset: 13, lookBack: 3 }, full: .7, dead: .1 }); ok('… somebody who looked back with Y keeps that, and has no nitro button yet', c.keys.lookBack === 3 && c.keys.reset === 13 && c.keys.nitro === -1 && c.keys.throttle2 === 5);
c = await stored('cube', { keys: { ...old, throttle: 5, gearUp: 1 }, full: .7, dead: .1 }); ok('old set-up with the throttle on R: it stays there', c.keys.throttle === 5 && c.keys.gearUp === 1 && c.keys.throttle2 === -1 && c.keys.brake2 === 4 && c.keys.gearDown === 14);
c = await stored('standard', { keys: { throttle: 7, brake: 6, handbrake: 1, gearUp: 5, gearDown: 4, camera: 2, reset: 3, lookBack: 0, restart: 8, pause: 9 }, full: 1, dead: .06 }); ok('another gamepad keeps what it had, the nitro comes on a free button', c.keys.handbrake === 1 && c.keys.gearUp === 5 && c.keys.throttle2 === -1 && c.keys.reset === 3 && c.keys.lookBack === 0 && c.keys.nitro === 10);
c = await stored('cube', { keys: { ...DEFAULTS.cube.keys, throttle2: 1 }, full: .7, dead: .1 }); ok('one button for two jobs is not taken over', c.keys.throttle2 === 5);
c = await stored('cube', { ...DEFAULTS.cube, hands: 700 }); ok('the steering speed is kept', c.hands === 700); c = await stored('cube', { ...DEFAULTS.cube, hands: 5 }); ok('… a speed that is not in the list is not taken over', c.hands === 0);
console.log(bad ? `${bad} failed` : 'all passed'); if (bad) process.exit(1);
