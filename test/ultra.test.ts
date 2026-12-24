/** The setting "Ultra arcade": brake and steer at once, drifts that cannot end in a spin, nitro, points, and everything of the other two cars as it was.
 *
 *    node test/ultra.test.ts          everything, about 25 s
 *    node test/ultra.test.ts drift    only the parts whose names begin like that
 *
 *  Parts: brake drift nitro edge fuzz stage apart */
// @ts-nocheck – runs in Node, and the project does without the types of Node
import { loadTrack, plane, f, deg } from './physics.lib.ts';
import { ULTRA_STYLES } from './physics.drivers.ts';
import { playGame } from './physics.replay.ts';
import { DEFAULT_SETTINGS } from '../src/types.ts';
import { Car } from '../src/physics/car.ts';
import { Driver, newInput } from '../src/physics/driver.ts';
import { Plan, WILD } from '../src/physics/ai.ts';
import { ULTRA, ULTRA_CAR, CAR, DT, G, HANDS, HZ } from '../src/physics/params.ts';
import { Game } from '../src/game/game.ts';
import { checkRun } from '../src/game/check.ts';
import { fingerprint, read } from '../src/game/record.ts';
import { checkPost, cut } from '../src/net/rules.ts';

const store = new Map(); Object.defineProperty(globalThis, 'localStorage', { value: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) }, configurable: true });
const only = process.argv.slice(2), track = await loadTrack(); let bad = 0, count = 0;
const ok = (name: string, good: boolean, info: any = '') => { count++; if (!good) bad++; console.log(`${good ? '  ok  ' : ' FAIL '} ${name.padEnd(66)} ${info}`); };
const range = (name: string, x: number, a: number, b: number, unit = '', n = 2) => ok(name, x >= a && x <= b, `${f(x, n, 8)} ${unit.padEnd(5)} (${+a.toFixed(3)} … ${+b.toFixed(3)})`);
const part = async (name: string, what: string, fn: () => void | Promise<void>) => { if (only.length && !only.some(o => name.startsWith(o))) return; console.log(`\n${name}: ${what}`); await fn(); };
const PAD = { analogSteer: true, analogPedals: true, help: 0, gearbox: 'auto' as const, ultra: true }, KEYS = { ...PAD, analogSteer: false, analogPedals: false }, NORMAL = { ...PAD, ultra: false, help: .5 };
const V = (c: Car) => Math.hypot(c.vel[0], c.vel[1]), way = (c: Car) => Math.atan2(c.vel[0], c.vel[1]), slide = (c: Car) => deg(Math.atan2(-c.sideSpeed, Math.max(c.speed, .5))), finite = (c: Car) => [...c.pos, ...c.vel, ...c.rot, ...c.q, ...c.spinV, c.drive.w].every(Number.isFinite);
const make = (kmh: number, m: any = PAD, T = plane(), s = 0) => { const c = new Car(T, structuredClone(m.ultra ? ULTRA_CAR : CAR)), d = new Driver(c, { ...HANDS }, { ...ULTRA }), i = newInput(); c.place(s, 0, 0, kmh / 3.6); d.reset(); d.ultra.fresh(); return { c, d, i, w: d.ultra, step: () => { c.step(d.step(i, m)); c.events.length = 0; }, run: (sec: number, each?: (t: number) => void) => { for (let k = 0; k < sec * HZ; k++) { each?.(k / HZ); c.step(d.step(i, m)); c.events.length = 0; } } }; };
/** By how many degrees the way of the car has turned after `sec` seconds with the brake to the floor and the stick at the end. */
const braked = (m: any) => { const q = make(150, m); q.i.steer = 1; q.i.brake = 1; const a = way(q.c); q.run(.9); return { turned: deg(way(q.c) - a), v: V(q.c) * 3.6 }; };

await part('brake', 'to the floor, and the car still turns', () => {
  const wild = braked(PAD), plain = braked(NORMAL), key = braked(KEYS); range('full brake and full stick from 150 km/h: turned after 0.9 s', wild.turned, 25, 90, '°', 0); ok('  much more than the normal car', wild.turned > 2.5 * plain.turned, `${wild.turned.toFixed(0)}° / ${plain.turned.toFixed(0)}°`); range('  with keys', key.turned, 22, 90, '°', 0); ok('  and it slows down at the same time', wild.v < 120, `${wild.v.toFixed(0)} km/h`);
  { const q = make(100); q.i.brake = 1; let t = 0; while (V(q.c) > .5 && t < 5) { q.step(); t += DT; } range('100 km/h to 0', q.c.pos[1], 12, 28, 'm', 1); }
  { const q = make(140); q.i.steer = 1; q.i.throttle = .6; q.run(1.2); range('full stick without brake: side acceleration', V(q.c) * Math.abs(q.c.rot[2]) / G, 1.6, 2.6, 'g'); range('  and no drift', Math.abs(slide(q.c)), 0, 12, '°', 1); }
  { const q = make(0); q.i.throttle = 1; let t = 0; while (V(q.c) < 100 / 3.6 && t < 9) { q.step(); t += DT; } range('0 to 100 km/h', t, 1.5, 3.2, 's'); }
  { const q = make(30); q.i.brake = 1; q.run(3); ok('the brake is still the reverse gear afterwards', q.c.speed < -1, `${(q.c.speed * 3.6).toFixed(0)} km/h`); q.i.brake = 0; q.i.throttle = 1; q.run(2.5); ok('  and the throttle brings it forwards again', q.c.speed > 8); }
});

/** A drift to the right: a stab of the brake with the stick over, then throttle. */
const drift = (m: any = PAD, side = 1, stab = .3) => { const q = make(130, m); q.i.steer = side; q.i.brake = 1; q.run(stab); q.i.brake = 0; q.i.throttle = 1; return q; };
await part('drift', 'a stab of the brake and the stick', () => {
  for (const [name, m] of [['pad', PAD], ['keys', KEYS]] as const) { const q = drift(m); q.run(1); const a = slide(q.c), v = V(q.c); q.run(2); range(`${name}: angle after a second`, a, 28, 62, '°', 0); ok('  it stays like that', Math.abs(slide(q.c) - a) < 9, `${slide(q.c).toFixed(0)}°`); ok('  full throttle keeps the speed', V(q.c) > v * .95, `${(v * 3.6).toFixed(0)} → ${(V(q.c) * 3.6).toFixed(0)} km/h`); q.i.steer = 0; let t = 0; while (Math.abs(slide(q.c)) > 6 && t < 4) { q.step(); t += DT; } range('  the stick is let go: straight again after', t, .2, 1.4, 's'); }
  { const q = drift(); q.run(1); const a = way(q.c); q.run(1); const turning = deg(way(q.c) - a) * Math.PI / 180 * V(q.c) / G, p = make(130); p.i.steer = 1; p.i.throttle = .7; p.run(1.5); ok('a drift turns tighter than a car that does not drift', turning > 1.15 * V(p.c) * Math.abs(p.c.rot[2]) / G, `${turning.toFixed(2)} / ${(V(p.c) * Math.abs(p.c.rot[2]) / G).toFixed(2)} g`); }
  { const q = drift(); q.run(1); q.i.steer = .35; q.run(1); const small = slide(q.c); q.i.steer = 1; q.run(1); ok('the stick sets the angle', small < slide(q.c) - 6, `${small.toFixed(0)}° / ${slide(q.c).toFixed(0)}°`); }
  { const q = drift(); q.run(.9); q.i.steer = -1; q.i.brake = 1; q.i.throttle = 0; let t = 0; while (slide(q.c) > -20 && t < 3) { q.step(); t += DT; } range('from one side to the other', t, .2, 1.1, 's'); ok('  and it says so', q.w.call.text === 'Flick' && q.w.total > 0, q.w.call.text); }
  { const q = drift(); q.run(.9); q.i.steer = -1; q.run(.08); q.i.steer = 1; q.run(.5); ok('a short tap to the other side does not throw it over', q.w.dir === 1 && slide(q.c) > 20, `${slide(q.c).toFixed(0)}°`); }
  { const q = drift(); q.run(1.6); q.i.steer = 0; q.run(1.6); ok('the end of a drift: points and a kick', q.w.call.text === 'Drift' && q.w.call.points > 100 && q.w.total === q.w.call.points || Math.abs(q.w.total - q.w.call.points) < 1, `${q.w.call.points} points`); ok('  the next one counts twice', q.w.combo === 2); }
  let most = 0; for (const side of [1, -1]) for (const kmh of [60, 120, 200]) for (const stab of [.2, .8, 2]) { const q = make(kmh); q.i.steer = side; q.i.brake = 1; q.run(stab, () => { if (V(q.c) > 8) most = Math.max(most, Math.abs(slide(q.c))); }); q.i.brake = 0; q.i.throttle = 1; q.run(3, () => { if (V(q.c) > 8) most = Math.max(most, Math.abs(slide(q.c))); }); } range('no way to spin: largest angle of 18 brutal ones', most, 35, 75, '°', 0);
});

await part('nitro', 'the handbrake button', () => {
  const go = (on: number) => { const q = make(80); q.w.tank = 1; q.i.throttle = 1; q.i.handbrake = on; q.run(1.5); return V(q.c); }, a = go(0), b = go(1); ok('it pushes', b > a + 8, `${(a * 3.6).toFixed(0)} / ${(b * 3.6).toFixed(0)} km/h after 1.5 s`);
  { const q = make(80); q.w.tank = 1; q.i.throttle = 1; q.i.handbrake = 1; let t = 0; while (q.w.tank > .001 && t < 9) { q.step(); t += DT; } range('a full tank lasts', t, ULTRA.burn - .1, ULTRA.burn + .1, 's'); q.run(.5); ok('  then it is over', q.w.fire === 0 && q.w.tank < .01 && q.c.glow === 0); }
  { const q = drift(); q.w.tank = 0; q.run(3); range('three seconds of drift fill', q.w.tank * 100, 20, 100, '%', 0); }
  { const q = make(0); q.i.handbrake = 1; q.i.clutch = 1; q.run(1); ok('nothing burns while the car waits for the start', q.w.tank === ULTRA.tank && q.w.fire === 0); }
  { const q = make(150); let top = 0; q.i.throttle = 1; q.i.handbrake = 1; q.run(12, () => { q.w.tank = 1; top = Math.max(top, V(q.c)); }); range('nitro without end: top speed', top * 3.6, 240, 285, 'km/h', 0); }
});

await part('edge', 'beside the road', () => {
  for (const side of [1, -1]) { let far = 0, up = 1; for (const s of [90, 340, 600, 1150]) { const q = make(130, PAD, track, s); q.i.steer = side; q.i.throttle = 1; q.run(1.2, () => { far = Math.max(far, Math.abs(q.c.d)); up = Math.min(up, q.c.R[8]); }); } range(`full stick to the ${side > 0 ? 'right' : 'left'} at 130 km/h: as far as`, far, 2, 6, 'm', 1); ok('  on its wheels', up > .7, up.toFixed(2)); }
  const lean = (rub: number) => { const q = make(170, PAD, track, 90); q.d.ultra.a.rub = rub; q.i.steer = 1; q.i.throttle = 1; q.run(1.6); return V(q.c); }, a = lean(0), b = lean(ULTRA.rub); ok('who leans on the soft wall loses speed', b < a - 2, `${(a * 3.6).toFixed(0)} / ${(b * 3.6).toFixed(0)} km/h`);
});

await part('fuzz', 'any keys in any order', () => {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; let good = true, top = 0, down = 0, worst = 0; const M: any = { ...KEYS };
  for (let run = 0; run < 8; run++) { const q = make(60, M, track, 40 + run * 170); q.d.ultra.fresh(); let next = 0; down = 0; q.run(12, t => { if (t >= next) { next = t + .05 + rnd() * .7; M.analogSteer = M.analogPedals = rnd() < .5; M.gearbox = rnd() < .7 ? 'auto' : 'manual'; q.i.steer = M.analogSteer ? rnd() * 2 - 1 : Math.floor(rnd() * 3) - 1; q.i.throttle = rnd() < .7 ? 1 : 0; q.i.brake = rnd() < .35 ? 1 : 0; q.i.handbrake = rnd() < .3 ? 1 : 0; q.i.shiftUp = rnd() < .1; q.i.shiftDown = rnd() < .1; } top = Math.max(top, V(q.c)); down = q.c.R[8] < .3 ? down + DT : 0; worst = Math.max(worst, down); good &&= finite(q.c); }); }
  ok('96 s at random: every number stays a number', good); range('  never faster than', top * 3.6, 60, 300, 'km/h', 0); range('  longest time on its side or roof', worst, 0, 3, 's', 1);
});

const plan = new Plan(track, WILD), MODE = { driving: 'ultra' as const };
await part('stage', 'people drive the whole stage, and the runs can be checked', () => {
  let fast: any = null; const time: Record<string, number> = {};
  for (const style of ULTRA_STYLES) {
    const { g, resets } = playGame(track, plan, style, .5, 1, MODE), r = g.hud.result; ok(`${style.name}`, !!r && r.ultra && r.driver === 'player' && r.penalties <= 5 && resets <= 1, r ? `${r.time.toFixed(2)} s, top ${(r.topSpeed * 3.6).toFixed(0)} km/h, ${r.points.toFixed(0)} points, ${r.penalties} s penalties` : 'did not arrive'); if (!r) continue; time[style.name] = r.time;
    const c = checkRun(track, r.record); ok('  driven again from its record: the same time and points', c.ok && c.result.time === r.time && c.result.points === r.points && c.result.ultra, c.ok ? c.result.time.toFixed(4) : c.why); if (!fast || r.time < fast.time) fast = r;
  }
  ok('who never brakes is not the fastest', time['ultra, flat out'] > Math.min(...Object.values(time)), Object.values(time).map(t => t.toFixed(1)).join(' / '));
  const r = fast, m = read(r.record)!; ok('the record says ultra, without help', m.mode.ultra && !m.mode.sim && m.mode.help === 0 && m.physics === fingerprint(track, 'ultra'));
  const post = { board: fingerprint(track, 'ultra'), id: '1'.repeat(32), name: 'Moose', record: r.record, time: cut(r.time), splits: r.splits.map(cut), pen: r.penalties, top: r.topSpeed, gear: 'auto', help: 0, ultra: true }; ok('it may go to the table of the world', (checkPost(post) as any).run?.ultra === true, JSON.stringify((checkPost(post) as any).error ?? '')); ok('  not as a run of another car', 'error' in checkPost({ ...post, ultra: undefined }) && 'error' in checkPost({ ...post, ultra: undefined, sim: true }) && 'error' in checkPost({ ...post, sim: true }));
  { const g = new Game(track, null, { ...DEFAULT_SETTINGS, ...MODE }); g.counts = false; g.demo(); let t = 0, wait = 0; while (wait < 6 && t < 120) { g.update(1 / 60); t += 1 / 60; if (g.phase === 'finish') wait += 1 / 60; } ok('the computer drives it, too', g.phase === 'finish' && g.hud.penalties === 0, `${g.hud.result?.time.toFixed(2)} s, ${g.hud.result?.points.toFixed(0)} points`); ok('  and stops behind the finish', Math.abs(g.body.speed) < 1 && Math.abs(g.car.d) < 4, `s = ${g.car.s.toFixed(0)}`); ok('  points stand still after the finish', g.hud.ultra.total === g.hud.result.points); }
});

await part('apart', 'the other two cars do not notice', () => {
  const same = (a: any, b: any) => JSON.stringify(a) === JSON.stringify(b), run = (g: Game) => { const p: number[] = []; g.input.poll = () => {}; g.restart(); g.input.drive.throttle = 1; for (let k = 0; k < 60 * 9; k++) { g.input.drive.steer = k > 300 ? Math.sin(k / 20) * .5 : 0; g.update(1 / 60); } p.push(...g.body.pos, ...g.body.vel, g.body.drive.w); return p; }, numbers = [fingerprint(track), fingerprint(track, 'simulation'), fingerprint(track, 'ultra')];
  ok('three cars, three numbers', new Set(numbers).size === 3, numbers.join(', ')); const plain = new Game(track), other = new Game(track), first = run(plain); other.setSettings({ ...DEFAULT_SETTINGS, ...MODE }); ok('behind the menu the setting counts at once', other.driving === 'ultra' && same(other.body.p, ULTRA_CAR)); other.driver.ultra.a.angle = 1; const wild = run(other); ok('  it is another car', !same(first, wild) && !!other.hud.ultra);
  other.setSettings({ ...DEFAULT_SETTINGS }); ok('on the stage only from the next start on', other.driving === 'ultra'); const back = run(other); ok('back again: the normal car to the last digit', other.driving === 'normal' && same(other.body.p, CAR) && same(other.driver.hands, HANDS) && same(other.driver.ultra.a, ULTRA) && other.hud.ultra === null && other.body.glow === 0 && same(first, back));
  store.clear(); const finish = (g: Game) => { g.input.poll = () => {}; g.restart(); g.body.place(1470, 0); g.input.drive.throttle = 1; for (let k = 0; k < 900 && g.phase !== 'finish'; k++) g.update(1 / 60); return g.hud.result!; };
  const g = new Game(track), a = finish(g); g.toMenu(); g.setSettings({ ...DEFAULT_SETTINGS, ...MODE }); const none = g.hud.best, r = finish(g); ok('best runs are kept apart', a.best && none === null && r.ultra && r.best && r.previousBest === null && store.has('trollvei84.best') && store.has('trollvei84.best.arcade'), [...store.keys()].join(', ')); g.toMenu(); g.setSettings({ ...DEFAULT_SETTINGS }); ok('  and come back with the setting', g.hud.best === a.time);
});

console.log(bad ? `\n${bad} of ${count} WRONG` : `\n${count} of ${count} fine`); process.exit(bad ? 1 : 0);
