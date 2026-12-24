/** The setting "Simulation": the car against figures of real ones, nobody who helps, and everything of the normal game as it was.
 *
 *    node test/simulation.test.ts          everything, about 20 s
 *    node test/simulation.test.ts brakes   only the parts whose names begin like that
 *
 *  Parts: engine brakes corners slides over stage apart */
// @ts-nocheck – runs in Node, and the project does without the types of Node
import { loadTrack, plane, f, deg } from './physics.lib.ts';
import { SIM_STYLES, planFor } from './physics.drivers.ts';
import { playGame } from './physics.replay.ts';
import { DEFAULT_SETTINGS } from '../src/types.ts';
import { Car, newControls } from '../src/physics/car.ts';
import { Driver, newInput } from '../src/physics/driver.ts';
import { CAR, DT, G, HANDS, HZ, SIM, SIM_CAR } from '../src/physics/params.ts';
import { Game } from '../src/game/game.ts';
import { checkRun } from '../src/game/check.ts';
import { fingerprint, read } from '../src/game/record.ts';
import { checkPost, cut } from '../src/net/rules.ts';

const store = new Map(); Object.defineProperty(globalThis, 'localStorage', { value: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) }, configurable: true });
const only = process.argv.slice(2), track = await loadTrack(); let bad = 0, count = 0;
const ok = (name: string, good: boolean, info: any = '') => { count++; if (!good) bad++; console.log(`${good ? '  ok  ' : ' FAIL '} ${name.padEnd(66)} ${info}`); };
const range = (name: string, x: number, a: number, b: number, unit = '', n = 2) => ok(name, x >= a && x <= b, `${f(x, n, 8)} ${unit.padEnd(5)} (${a} … ${b})`);
const part = async (name: string, what: string, fn: () => void | Promise<void>) => { if (only.length && !only.some(o => name.startsWith(o))) return; console.log(`\n${name}: ${what}`); await fn(); };
const PAD = { analogSteer: true, analogPedals: true, help: 0, gearbox: 'auto' as const, sim: true }, NORMAL = { ...PAD, help: .5, sim: false }, V = (c: Car) => Math.hypot(c.vel[0], c.vel[1]), way = (c: Car) => Math.atan2(c.vel[0], c.vel[1]), slide = (c: Car) => deg(Math.atan2(-c.sideSpeed, Math.max(c.speed, .5)));
const make = (kmh: number, m = PAD, T = plane()) => { const c = new Car(T, structuredClone(m.sim ? SIM_CAR : CAR)), d = new Driver(c), i = newInput(); c.place(0, 0, 0, kmh / 3.6); d.reset(); return { c, d, i, step: () => { c.step(d.step(i, m)); c.events.length = 0; } }; };
/** One axle turns more than 30 % slower than the road goes past. */
const locked = (c: Car, axle: number) => Math.min(c.spinV[axle], c.spinV[axle + 1]) * c.p.tyreR < .7 * c.speed;

await part('engine', '500 N m, 367 hp, 1218 kg', () => {
  const power = Math.max(...SIM_CAR.torque.map((t, k) => t * k * 1000 * Math.PI / 30 / 735.5)); range('largest power in the table', power, 350, 385, 'hp', 0); range('largest torque', Math.max(...SIM_CAR.torque), 500, 500, 'N m', 0);
  const q = make(0), c = q.c, t: any = {}; q.i.clutch = q.i.throttle = 1; for (let k = 0; k < HZ; k++) q.step(); q.i.clutch = 0; const t0 = c.t; while (c.t - t0 < 22) { q.step(); for (const v of [100, 160]) if (!t[v] && c.speed * 3.6 > v) t[v] = c.t - t0; } range('0 – 100 km/h', t[100], 3.3, 4.3, 's'); range('0 – 160 km/h', t[160], 7, 9, 's'); range('largest speed', c.speed * 3.6, 180, 190, 'km/h', 0);
});

await part('brakes', 'no ABS: the pedal decides whether the wheels turn', () => {
  const stop = (b: number) => { const q = make(100), c = q.c; q.i.brake = b; c.rot[2] = .05; let lock = 0, n = 0, turn = 0; while (c.speed > .3 && c.t < 12) { q.step(); if (c.speed > 4) { n++; if (locked(c, 0)) lock++; } turn = Math.max(turn, Math.abs(deg(c.yaw))); } return { way: V(c) >= 0 ? Math.hypot(c.pos[0], c.pos[1]) : 0, lock: lock / n, turn }; };
  const firm = stop(SIM.firm), floor = stop(1), half = stop(.5); range('100 – 0 km/h with the button', firm.way, 44, 54, 'm', 1); range('  front wheels locked', firm.lock * 100, 0, 5, '%', 0); range('100 – 0 km/h, trigger to the end', floor.way, 42, 50, 'm', 1); range('  front wheels locked', floor.lock * 100, 60, 100, '%', 0); range('100 – 0 km/h, half a trigger', half.way, 55, 70, 'm', 1); range('nudged, the car turns by itself', Math.max(firm.turn, floor.turn, half.turn), 0, 3, '°');
  // the brake is on for .4 s, then the stick goes over for a second
  const turn = (b: number, stick: number) => { const q = make(90), c = q.c; let a = 0; for (let k = 0; k < HZ * 1.4; k++) { q.i.brake = b; q.i.steer = k > HZ * .4 ? stick : 0; if (k === Math.floor(HZ * .4)) a = way(c); q.step(); } return deg(way(c) - a); };
  const free = turn(0, .5); range('90 km/h, half the stick for a second: the way turns', free, 14, 24, '°', 1); range('  with 30 % of the brake', turn(.3, .5), .8 * free, 1.15 * free, '°', 1); range('  with 50 % of the brake', turn(.5, .5), .65 * free, 1.05 * free, '°', 1); range('  with the button', turn(SIM.firm, .5), .4 * free, free, '°', 1); range('  with locked wheels: straight on, as in a real car', turn(1, 1), -1, 1.5, '°', 1);
});

await part('corners', 'the stick is an angle of the front wheels', () => {
  const g = (kmh: number, x: number) => { const q = make(kmh), c = q.c; let sum = 0, n = 0; for (let k = 0; k < HZ * 3; k++) { q.i.steer = Math.min(x, k / HZ * 4); q.i.throttle = Math.max(0, Math.min(1, (kmh / 3.6 - V(c)) * .6 + .15)); const a = way(c); q.step(); if (k > HZ * 2) { sum += Math.atan2(Math.sin(way(c) - a), Math.cos(way(c) - a)) * HZ * V(c) / G; n++; } } return sum / n; };
  for (const v of [40, 60, 90, 120, 150]) { const a = g(v, .2), b = g(v, .5), c = g(v, 1); ok(`${v} km/h: stick at 20, 50, 100 %`, a > .3 && a < .55 && b > .74 && b < .95 && c > .68 && c < .95 && a < b, `${a.toFixed(2)}, ${b.toFixed(2)}, ${c.toFixed(2)} g`); }
  { const q = make(90, { ...PAD, rim: true }), c = q.c; q.i.steer = (.1) ** (1 / 1.35); for (let k = 0; k < HZ; k++) q.step(); range('a steering wheel: a tenth of the lock is a tenth', q.d.out.steer / SIM_CAR.steerMax, .099, .101); }
  { const q = make(90), c = q.c; let most = 0; q.i.steer = .6; for (let k = 0; k < HZ; k++) q.step(); q.i.steer = 0; for (let k = 0; k < HZ * 1.2; k++) q.step(); for (let k = 0; k < HZ; k++) { q.step(); most = Math.max(most, Math.abs(deg(c.rot[2]))); } range('stick let go: the car runs straight again, turns with', most, 0, 1, '°/s'); }
});

await part('slides', 'nobody catches it', () => {
  const go = (m, gas) => { const q = make(80, m), c = q.c; let most = 0; for (let k = 0; k < HZ * 5; k++) { const t = k / HZ; q.i.steer = t < 1.5 ? 1 : 0; q.i.throttle = t < 1.5 ? gas : .2; q.step(); most = Math.max(most, Math.abs(slide(c))); } return { most, end: Math.abs(slide(c)) }; };
  const wild = go(PAD, 1), calm = go(PAD, .3); range('full stick and full throttle at 80 km/h: the tail comes round to', wild.most, 25, 95, '°', 0); range('full stick, a third of the throttle', calm.most, 0, 15, '°', 0);
  { const q = make(80), c = q.c; let most = 0; for (let k = 0; k < HZ * 5; k++) { const t = k / HZ; q.i.steer = t < .5 ? 1 : 0; q.i.handbrake = t > .1 && t < .35 ? 1 : 0; q.i.throttle = t > 1.5 ? .3 : 0; q.step(); most = Math.max(most, Math.abs(slide(c))); } range('a short pull at the handbrake, hands off: slides', most, 12, 45, '°', 0); range('  and is straight again after 5 s', Math.abs(slide(c)), 0, 3, '°'); }
});

await part('over', 'it can lie on its side', () => {
  const lie = (p: typeof CAR) => { const c = new Car(plane(), structuredClone(p)), con = newControls(); c.place(0, 0); const a = Math.PI / 4; c.q[0] = 0; c.q[1] = Math.sin(a); c.q[2] = 0; c.q[3] = Math.cos(a); c.matrix(); c.pos[2] = 1.2; con.brake = 1; for (let k = 0; k < HZ * 4; k++) c.step(con); return c.R[8]; };
  const up = lie(CAR), side = lie(SIM_CAR); ok('put down on its side: the normal car stands up, this one does not', up > .9 && side < .2, `${deg(Math.acos(up)).toFixed(0)}° and ${deg(Math.acos(side)).toFixed(0)}°`);
});

const plan = planFor(track), MODE = { driving: 'simulation' as const };
await part('stage', 'people drive the whole stage, and the runs can be checked', () => {
  let fast: any = null; for (const [style, seed] of [[SIM_STYLES[0], 1], [SIM_STYLES[0], 2], [SIM_STYLES[1], 1], [SIM_STYLES[1], 2]] as const) {
    const { g, resets } = playGame(track, plan, style, .5, seed, MODE), r = g.hud.result; ok(`${style.name}, pace ${style.pace}`, !!r && r.sim && r.driver === 'player' && r.penalties <= 5 && resets <= 1, r ? `${r.time.toFixed(2)} s, top ${(r.topSpeed * 3.6).toFixed(0)} km/h, ${r.penalties} s penalties` : 'did not arrive'); if (!r) continue; const c = checkRun(track, r.record); ok('  driven again from its record: the same time', c.ok && c.result.time === r.time && c.result.sim, c.ok ? c.result.time.toFixed(4) : c.why);
    const m = read(r.record)!; ok('  the record says simulation, without help', m.mode.sim && m.mode.help === 0 && m.physics === fingerprint(track, 'simulation') && m.changes.every(x => (x.flags & 8) > 0)); if (!fast || r.time < fast.r.time) fast = { r, g };
  }
  const r = fast.r, post = { board: fingerprint(track, 'simulation'), id: '1'.repeat(32), name: 'Moose', record: r.record, time: cut(r.time), splits: r.splits.map(cut), pen: r.penalties, top: r.topSpeed, gear: 'auto', help: 0, sim: true }; ok('it may go to the table of the world', (checkPost(post) as any).run?.sim === true, JSON.stringify((checkPost(post) as any).error ?? '')); ok('180 km/h only there', 'run' in checkPost({ ...post, top: 50 }) && 'error' in checkPost({ ...post, top: 50, sim: undefined }));
  { const b = Buffer.from(r.record.replace(/-/g, '+').replace(/_/g, '/'), 'base64'); let done = false; for (let k = 3; k < 9 && !done; k++) { const x = Buffer.from(b); x[k] ^= 8; const q = read(x.toString('base64url')); if (q && !q.mode.sim && q.countdown === read(r.record)!.countdown) { done = true; } } ok('a run cannot change the car on the way', !done); }
  { const g = new Game(track, null, { ...DEFAULT_SETTINGS, ...MODE }); g.counts = false; g.demo(); let t = 0; while (g.phase !== 'finish' && t < 120) { g.update(1 / 60); t += 1 / 60; } ok('the computer can drive this car too', g.phase === 'finish' && g.hud.penalties === 0, `${g.hud.result?.time.toFixed(2)} s`); }
});

await part('apart', 'the normal game does not notice', () => {
  const same = (a: any, b: any) => JSON.stringify(a) === JSON.stringify(b), run = (g: Game) => { const p: number[] = []; g.input.poll = () => {}; g.restart(); g.input.drive.throttle = 1; for (let k = 0; k < 60 * 9; k++) { g.input.drive.steer = k > 300 ? Math.sin(k / 20) * .5 : 0; g.update(1 / 60); } p.push(...g.body.pos, ...g.body.vel, g.body.drive.w); return p; };
  ok('two cars, two numbers', fingerprint(track) !== fingerprint(track, 'simulation'), `${fingerprint(track)}, ${fingerprint(track, 'simulation')}`);
  const plain = new Game(track), other = new Game(track), first = run(plain); other.setSettings({ ...DEFAULT_SETTINGS, ...MODE }); const p = other.body.p; ok('behind the menu the setting counts at once', other.driving === 'simulation' && same(p, SIM_CAR)); const wild = run(other); ok('  it is another car', !same(first, wild));
  other.setSettings({ ...DEFAULT_SETTINGS }); ok('on the stage only from the next start on', other.driving === 'simulation' && same(p, SIM_CAR)); const back = run(other); ok('back again: the normal car to the last digit', other.driving === 'normal' && other.body.p === p && same(p, CAR) && same(other.driver.hands, HANDS) && same(first, back));
  store.clear(); const finish = (g: Game) => { playEnd(g); return g.hud.result!; }, playEnd = (g: Game) => { g.input.poll = () => {}; g.restart(); g.body.place(1470, 0); g.input.drive.throttle = 1; for (let k = 0; k < 900 && g.phase !== 'finish'; k++) g.update(1 / 60); };
  const g = new Game(track), a = finish(g), keys = [...store.keys()]; g.toMenu(); g.setSettings({ ...DEFAULT_SETTINGS, ...MODE }); const none = g.hud.best; const r = finish(g); ok('best runs are kept apart', a.best && keys.join() === 'trollvei84.best' && none === null && r.sim && r.best && r.previousBest === null && store.has('trollvei84.best.sim'), [...store.keys()].join(', ')); g.toMenu(); g.setSettings({ ...DEFAULT_SETTINGS }); ok('  and come back with the setting', g.hud.best === a.time && JSON.parse(store.get('trollvei84.best')).time === a.time && JSON.parse(store.get('trollvei84.best.sim')).time === r.time);
});

console.log(`\n${count - bad} of ${count} fine`); if (bad) process.exit(1);
