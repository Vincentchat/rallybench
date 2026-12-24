/** The numbers behind the handling menu (F10, src/dev): node test/handling.test.ts */
// @ts-nocheck – runs in Node, and the project does without the types of Node
import { NORMAL, loadTrack, plane } from './physics.lib.ts';
import { FIELDS, GROUPS, Handling, fits } from '../src/dev/handling.ts';
import { ARCADE, ARCADE_CAR, ULTRA, ULTRA_CAR, CAR, CARS, HANDS, HZ, SIM_CAR } from '../src/physics/params.ts';
import { Car } from '../src/physics/car.ts';
import { Driver, newInput } from '../src/physics/driver.ts';
import { Game } from '../src/game/game.ts';
import { fingerprint } from '../src/game/record.ts';
import { FINISH } from '../src/game/stage.ts';
import { marksOf } from '../src/types.ts';

let bad = 0; const ok = (name: string, good: boolean, info: any = '') => { if (!good) bad++; console.log(`${good ? '  ok  ' : ' FAIL '} ${name.padEnd(58)} ${info}`); };
const before = JSON.stringify([CAR, HANDS]), ultraBefore = JSON.stringify([ULTRA_CAR, ULTRA]), arcadeBefore = JSON.stringify([ARCADE_CAR, ARCADE]), KEYS = { analogSteer: false, analogPedals: false, help: .5, gearbox: 'auto' }, track = await loadTrack(), number = fingerprint(track);
const make = (T = plane(), mode = 'normal') => { const p = structuredClone(CARS[mode]), hands = { ...HANDS }, ultra = { ...ULTRA }, arcade = { ...ARCADE }, car = new Car(T, p), driver = new Driver(car, hands, ultra, arcade); return { p, hands, ultra, arcade, car, driver, H: new Handling(p, hands, () => mode, ultra, arcade) }; };
const finite = (c: Car) => [...c.pos, ...c.vel, ...c.rot, ...c.q, ...c.spinV, ...c.heave, ...c.heaveV, ...c.load, c.drive.w].every(Number.isFinite);

{ const { p, hands, H } = make(), off = FIELDS.filter(f => H.get(f) < f.min || H.get(f) > f.max || H.get(f) !== H.standard(f)); ok('every default lies on its slider', !off.length && !H.tuned, off.map(f => f.title).join());
  for (const f of FIELDS) { H.set(f, f.max); if (!H.changed(f) || H.get(f) !== f.max) off.push(f); H.set(f, H.standard(f)); if (H.changed(f)) off.push(f); H.set(f, 1e9); if (H.get(f) !== f.max) off.push(f); H.set(f, NaN); if (H.get(f) !== f.max) off.push(f); }
  ok('to the end of the slider and exactly back', !off.length, [...new Set(off)].map(f => f.title).join()); H.reset(); ok('reset gives the numbers of params.ts', JSON.stringify([p, hands]) === before && !H.tuned && !Object.keys(H.changes).length); }

{ const p = structuredClone(SIM_CAR), H = new Handling(p, { ...HANDS }, () => 'simulation'), off = FIELDS.filter(f => H.get(f) < f.min || H.get(f) > f.max); ok('the car of the simulation has defaults of its own', !off.length && !H.tuned, off.map(f => f.title).join()); for (const f of FIELDS) { H.set(f, f.max); H.set(f, H.standard(f)); } ok('  and goes exactly back to them', JSON.stringify(p) === JSON.stringify(SIM_CAR) && !H.tuned); }

// Ultra arcade: other pages, another car, numbers of its own
const pagesOf = (d: any) => FIELDS.filter(f => fits(f, d) && GROUPS.some(g => g.fields.includes(f) && fits(g, d))), ARC = pagesOf('ultra'), names = (d: any) => GROUPS.filter(g => fits(g, d)).map(g => g.name).join();
{ const { p, ultra, H } = make(plane(), 'ultra'), off = ARC.filter(f => H.get(f) < f.min || H.get(f) > f.max || H.get(f) !== H.standard(f)); ok('every default of Ultra arcade lies on its slider', ARC.length > 30 && !off.length && !H.tuned, off.map(f => f.title).join() || ARC.length + ' sliders'); for (const f of ARC) { H.set(f, f.max); if (!H.changed(f) || H.get(f) !== f.max) off.push(f); H.set(f, H.standard(f)); if (H.changed(f)) off.push(f); } ok('  to the end and exactly back', !off.length && JSON.stringify([p, ultra]) === ultraBefore, [...new Set(off)].map(f => f.title).join());
  H.set(FIELDS.find(f => f.title === 'Drift angle')!, 60); H.set(FIELDS.find(f => f.title === 'Tarmac grip')!, 1); ok('  the names are those of params.ts', JSON.stringify(H.changes) === '{"ULTRA.angle":1.0472,"ULTRA_CAR.tarmac.mu":1}' && Math.abs(ultra.angle - Math.PI / 3) < 1e-9, JSON.stringify(H.changes)); H.reset(); ok('  and reset brings all back', JSON.stringify([p, ultra]) === ultraBefore && !H.tuned);
  ok('each mode has its pages', names('ultra') === 'Bends,Drift,Nitro,Road,Grip,Car' && names('normal') === 'Grip,Car,Steering,Slides,Assist' && names('simulation') === names('normal'), names('ultra')); }

// Arcade and its variant with the exit boost: the same car and the same numbers, one page more
const SOFT = pagesOf('arcade'), KICK = pagesOf('boost');
for (const mode of ['arcade', 'boost']) { const { p, arcade, ultra, H } = make(plane(), mode), all = mode === 'boost' ? KICK : SOFT, off = all.filter(f => H.get(f) < f.min || H.get(f) > f.max || H.get(f) !== H.standard(f)); ok(`every default of ${mode} lies on its slider`, all.length > 40 && !off.length && !H.tuned, off.map(f => f.title).join() || all.length + ' sliders'); for (const f of all) { H.set(f, f.max); if (!H.changed(f) || H.get(f) !== f.max) off.push(f); H.set(f, H.standard(f)); if (H.changed(f)) off.push(f); } ok('  to the end and exactly back', !off.length && JSON.stringify([p, arcade]) === arcadeBefore && JSON.stringify(ultra) === JSON.stringify(ULTRA), [...new Set(off)].map(f => f.title).join());
  const at = (t: string) => all.find(f => f.title === t)!; H.set(at('Brake: tighter'), 50); H.set(at('Tarmac grip'), 1); ok('  the names are those of params.ts', JSON.stringify(H.changes) === '{"ARCADE.bite":0.5,"ARCADE_CAR.tarmac.mu":1}' && arcade.bite === .5, JSON.stringify(H.changes)); H.reset(); ok('  and reset brings all back', JSON.stringify([p, arcade]) === arcadeBefore && !H.tuned); }
ok('the exit boost has a page of its own', names('arcade') === 'Weight,Body,Handbrake,Road,Grip,Car' && names('boost') === 'Weight,Body,Handbrake,Exit boost,Road,Grip,Car' && KICK.length > SOFT.length && !SOFT.some(f => ARC.includes(f) && f.at.some(a => /^(ultra|arcade)/.test(a))), names('boost'));
{ const titles = GROUPS.flatMap(g => g.fields.map(f => [g, f] as const)); ok('no page shows the same name twice', GROUPS.every(g => new Set(g.fields.map(f => f.title)).size === g.fields.length), titles.length + ' rows'); }

// every slider at both ends: twelve wild seconds on the stage, starting on the road
const wild = (set: (H: Handling) => void, mode = 'normal') => { let good = true, top = 0; for (const s of [60, 700, 1120]) { const q = make(track, mode), i = newInput(); set(q.H); q.car.place(s, 0, 0, 24); q.driver.reset(); for (let k = 0; k < 4 * HZ && good; k++) { const t = k / HZ % 2; i.steer = t < .5 ? 1 : t < 1 ? -1 : 0; i.throttle = t < .8 || t > 1.4 ? 1 : 0; i.brake = t > .9 && t < 1.2 ? 1 : 0; i.handbrake = t > .4 && t < .7 ? 1 : 0; i.nitro = mode === 'boost' && t > .9 && t < 1.7 ? 1 : 0; q.car.step(q.driver.step(i, { ...KEYS, ...marksOf(mode) })); q.car.events.length = 0; top = Math.max(top, Math.hypot(...q.car.vel)); good = finite(q.car) && top < (mode === 'normal' ? 75 : 110); } } return { good, top }; };
{ let worst = 0; const broken: string[] = []; for (const f of FIELDS) for (const x of [f.min, f.max]) { const r = wild(H => H.set(f, x)); worst = Math.max(worst, r.top); if (!r.good) broken.push(`${f.title} ${x}`); } ok('the car survives both ends of every slider', !broken.length, broken.join() || `never above ${worst.toFixed(0)} m/s`);
  { let worst = 0; const broken: string[] = []; for (const f of ARC) for (const x of [f.min, f.max]) { const r = wild(H => H.set(f, x), 'ultra'); worst = Math.max(worst, r.top); if (!r.good) broken.push(`${f.title} ${x}`); } ok('so does the Ultra car', !broken.length, broken.join() || `never above ${worst.toFixed(0)} m/s`); for (const [name, end] of [['lowest', 'min'], ['highest', 'max']]) ok(`  all its sliders at their ${name}`, wild(H => { for (const f of ARC) H.set(f, f[end]); }, 'ultra').good); }
  { let worst = 0; const broken: string[] = []; for (const f of KICK) for (const x of [f.min, f.max]) { const r = wild(H => H.set(f, x), 'boost'); worst = Math.max(worst, r.top); if (!r.good) broken.push(`${f.title} ${x}`); } ok('and the Arcade car', !broken.length, broken.join() || `never above ${worst.toFixed(0)} m/s`); for (const [name, end] of [['lowest', 'min'], ['highest', 'max']]) ok(`  all its sliders at their ${name}`, wild(H => { for (const f of KICK) H.set(f, f[end]); }, 'boost').good); }
  for (const [name, end] of [['lowest', 'min'], ['highest', 'max']]) ok(`all sliders at their ${name}`, wild(H => { for (const f of FIELDS) H.set(f, f[end]); }).good); }

// the sliders do what they say
const field = (t: string) => FIELDS.find(f => f.title === t)!, corner = (set: (H: Handling) => void) => { const q = make(), i = newInput(); set(q.H); q.car.place(0, 0, 0, 22); i.steer = 1; i.throttle = .3; let g = 0; for (let k = 0; k < 2 * HZ; k++) { q.car.step(q.driver.step(i, KEYS)); if (k > HZ / 2) g = Math.max(g, Math.abs(q.car.acc[0]) / 9.81); } return g; };
{ const a = corner(H => H.set(field('Tarmac grip'), .6)), b = corner(() => {}), c = corner(H => H.set(field('Tarmac grip'), 1.4)); ok('more tarmac grip corners harder', a < b && b < c, `${a.toFixed(2)} / ${b.toFixed(2)} / ${c.toFixed(2)} g`); }

{ const braked = (x: number) => { const q = make(plane(), 'arcade'), i = newInput(); q.H.set(SOFT.find(f => f.title === 'Brake: tighter')!, x); q.car.place(0, 0, 0, 33); let g = 0; for (let k = 0; k < HZ; k++) { const t = k / HZ; i.steer = t > .25 ? 1 : 0; i.brake = t < .55 ? 1 : 0; q.car.step(q.driver.step(i, { ...KEYS, arcade: true })); if (t > .7 && t < .9) g = Math.max(g, Math.abs(q.car.acc[0]) / 9.81); } return g; }, a = braked(0), b = braked(32), c = braked(60); ok('Brake: tighter does what it says', a < b - .1 && b < c - .05, `${a.toFixed(2)} / ${b.toFixed(2)} / ${c.toFixed(2)} g`); }

// a game with other numbers: its runs do not count, the board of times stays the same
{ const finish = (g: Game) => { g.restart(); g.body.place(FINISH - 30, 0, 0, 25); g.input.poll = () => {}; g.input.drive.throttle = 1; for (let k = 0; k < 900 && g.phase !== 'finish'; k++) g.update(1 / 60); return g.hud.result; };
  const g = new Game(track, null, NORMAL), H = new Handling(g.body.p, g.driver.hands); g.counts = true; H.set(field('Tarmac grip'), 1.4); g.tuned = H.tuned; const r = finish(g); ok('a tuned run is no best time and has no record', r?.driver === 'tuned' && !r.best && !r.record, r?.driver);
  g.restart(); g.tuned = true; H.reset(); g.tuned = false; g.body.place(FINISH - 30, 0, 0, 25); for (let k = 0; k < 900 && g.phase !== 'finish'; k++) g.update(1 / 60); ok('nor one that was tuned only for a while', g.hud.result?.driver === 'tuned', g.hud.result?.driver);
  const q = finish(g); ok('after reset and restart the runs count again', q?.driver === 'player' && !!q.record, q?.driver); }
ok('params.ts and the number of the physics are untouched', JSON.stringify([CAR, HANDS]) === before && JSON.stringify([ULTRA_CAR, ULTRA]) === ultraBefore && JSON.stringify([ARCADE_CAR, ARCADE]) === arcadeBefore && fingerprint(track) === number, number);

console.log(bad ? `\n${bad} failed` : '\nall fine'); if (bad) process.exit(1);
