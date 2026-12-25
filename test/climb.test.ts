/** The second stage, Trollkleiva: up the mountain through eight hairpins.
 *
 *    node test/climb.test.ts            everything, about a minute
 *    node test/climb.test.ts replay     only the parts whose names begin like that
 *
 *  Parts: road stand people pull replay apart server */
// @ts-nocheck – runs in Node, and the project does without the types of Node
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
import { loadTrack, f } from './physics.lib.ts';
import { ARCADE_STYLES, SIM_STYLES, STYLES, ULTRA_STYLES, keys, planFor } from './physics.drivers.ts';
import { playGame, watchReplay } from './physics.replay.ts';
import { Car } from '../src/physics/car.ts'; import { Driver } from '../src/physics/driver.ts'; import { Plan, BRISK, WILD } from '../src/physics/ai.ts'; import { ARCADE_CAR } from '../src/physics/params.ts';
import { Game } from '../src/game/game.ts'; import { checkRun } from '../src/game/check.ts'; import { fingerprint } from '../src/game/record.ts'; import { STAGES, VALLEY, linesOf } from '../src/world/stages.ts';
import { checkPost, cut } from '../src/net/rules.ts'; import { boardOf } from '../src/net/scores.ts'; import { onRequest } from '../functions/api/scores.ts'; import { openDatabase } from '../tools/scores_server.ts';

const only = process.argv.slice(2), root = path.join(import.meta.dirname, '..'), CLIMB = STAGES.climb, track = await loadTrack('climb'); let bad = 0, count = 0;
const ok = (name: string, good: boolean, info: any = '') => { count++; if (!good) bad++; console.log(`${good ? '  ok  ' : ' FAIL '} ${name.padEnd(66)} ${info}`); };
const range = (name: string, x: number, a: number, b: number, unit = '', n = 2) => ok(name, x >= a && x <= b, `${f(x, n, 8)} ${unit.padEnd(5)} (${+a.toFixed(3)} … ${+b.toFixed(3)})`);
const part = async (name: string, what: string, fn: () => void | Promise<void>) => { if (only.length && !only.some(o => name.startsWith(o))) return; console.log(`\n${name}: ${what}`); await fn(); };
const planOf = (driving: string) => driving === 'normal' || driving === 'simulation' ? planFor(track) : new Plan(track, driving === 'ultra' ? WILD : BRISK);
const drive = (driving: string, style: any, who = 1, more = {}) => playGame(track, planOf(driving), style, .5, who, { driving, ...more });

// ------------------------------------------------------------------------------------------------------------------------
await part('road', 'what the stage is made of', () => {
  ok('it knows which stage it is', track.stage === CLIMB && track.length === CLIMB.length, `${track.length} m`);
  const a = track.sample(CLIMB.start), b = track.sample(CLIMB.finish); range('climbs from start to finish', b.z - a.z, 110, 135, 'm', 0);
  let steep = 0, worst = 0, tight: number[] = [], inside = false; for (let s = CLIMB.start; s < CLIMB.finish; s += .5) { const p = track.sample(s); steep = Math.max(steep, Math.abs(p.slope)); const k = Math.abs(p.curvature); if (k > 1 / 22 && !inside) { tight.push(s); inside = true; } else if (k < 1 / 40) inside = false; const q = track.project(p.x, p.y, s + 2); worst = Math.max(worst, Math.hypot(q.s - s, q.d)); }
  ok('eight hairpins', tight.length === 8, tight.map(s => s.toFixed(0)).join(' ')); range('steepest place', steep * 100, 6, 16, '%', 1); range('a place on the road finds itself again', worst, 0, .1, 'm', 3);
  // (at 7 m from both ends a pile of timber closes the road on purpose: there it has to be, and nothing else)
  const near: any[] = []; let blocked = '', closed = 0; for (let s = 5; s < track.length - 5; s += 1) for (const d of [-1.6, 0, 1.6]) { const p = track.toWorld(s, d); for (const q of track.solidsNear(p.x, p.y, .3, near)) if (q.top > p.z + .05) { if (q.type === 'stack' && (s < 11 || s > track.length - 11)) closed |= s < 11 ? 1 : 2; else blocked ||= `${q.type} at ${s} m, ${d}`; } } ok('nothing stands on the road', !blocked, blocked); ok('timber closes it at both ends', closed === 3);
  let lo = 1, hi = 0, patches = 0; for (let s = 60; s < 1790; s += 2) { const o = track.sample(s).open; lo = Math.min(lo, o); hi = Math.max(hi, o); for (const d of [-1.5, -.5, .5, 1.5]) if (track.surface(s, d).patch > .5) patches++; } ok('the sound finds dense wood, open places and repair patches', lo >= 0 && lo < .35 && hi > .5 && hi <= 1 && patches > 20, `open ${lo.toFixed(2)} … ${hi.toFixed(2)}, ${patches} places on patches`);
  let same = true; try { execFileSync(process.execPath, ['--experimental-strip-types', '--no-warnings', path.join(root, 'pipeline/builder/lines.mjs'), 'check=1'], { stdio: 'pipe' }); } catch { same = false; } ok('the drawing on the page of stages belongs to this road', same);
});

// ------------------------------------------------------------------------------------------------------------------------
await part('stand', 'the car stands on the slope until somebody drives', () => {
  const g: any = new Game(track, null), run = (sec: number) => { for (let t = 0; t < sec; t += 1 / 60) g.update(1 / 60); }; g.input.poll = () => {}; run(8); const m = g.car.s; run(4); ok('behind the menu', g.phase === 'menu' && Math.abs(g.car.s - m) < .01 && Math.abs(m - CLIMB.menu.s) < 1, `s = ${m.toFixed(1)} m`);
  g.start(); run(1); const a = g.car.s; run(3.5); ok('in the countdown', g.phase === 'countdown' && Math.abs(g.car.s - a) < .005, `${((g.car.s - a) * 1000).toFixed(1)} mm`);
});

// ------------------------------------------------------------------------------------------------------------------------
await part('people', 'every car gets to the top, driven well and less well', () => {
  const all: [string, any, number, number, number][] = [['normal', STYLES[0], 100, 130, 0], ['normal', STYLES[1], 88, 110, 0], ['normal', STYLES.find(q => q.name === 'clumsy'), 100, 260, 60], ['simulation', SIM_STYLES[1], 90, 150, 25], ['arcade', ARCADE_STYLES[0], 64, 80, 0], ['arcade', ARCADE_STYLES[1], 64, 85, 5], ['ultra', ULTRA_STYLES[0], 48, 72, 5]], mean: any = {};
  for (const [car, style, a, b, pen] of all) { const r = drive(car, style), t = r.g.hud.result?.time ?? 999; mean[car] = Math.min(mean[car] ?? 999, t); ok(`${car}: ${style.name}`, r.g.phase === 'finish' && t >= a && t <= b + pen && r.g.hud.penalties <= pen && r.longest < 9, `${t.toFixed(1)} s with +${r.g.hud.penalties}, ${r.longest.toFixed(1)} s at one place`); }
  ok('the wilder the car, the sooner it is up', mean.ultra < mean.arcade && mean.arcade < mean.normal);
});

// ------------------------------------------------------------------------------------------------------------------------
await part('pull', 'Arcade: one short pull of the handbrake saves time in a hairpin', () => {
  const plan = new Plan(track, BRISK), eyes = { ...ARCADE_STYLES[0], delay: .10, skill: .95, sight: .46, way: undefined }, PAD = { analogSteer: true, analogPedals: true, help: 0, gearbox: 'auto', arcade: true, boost: false }, c = new Car(track, structuredClone(ARCADE_CAR)), d = new Driver(c);
  /** The same lines for everybody: brakes from, for so many metres, throttle after, side force that he expects; the pull from h metres before the slowest place for .4 s. */
  const best = (apex: number, pulls: number[], sec: number) => { let t0 = 99; for (const h of pulls) for (const b of [-49, -46]) for (const len of [36, 40]) for (const gas of [2, 8]) for (const most of [11, 13, 15]) { c.body.mend(); c.place(apex - 88, 0, 0, 26); d.reset(); d.arcade.fresh(); c.events.length = 0; const look = keys(c, plan, { ...eyes, most }); let t = 0, from = -1, out = false; for (; t < 12 && c.s < apex + 62; t += 1 / 60) { const i = look(), s = c.s - apex; if (from < 0 && s >= h) from = t; const lever = sec > 0 && from >= 0 && t < from + sec; i.brake = s >= b && s < b + len ? 1 : 0; i.throttle = !lever && (s < b || s >= b + len + gas) ? 1 : 0; i.handbrake = lever ? 1 : 0; if (c.speed < 4) { i.brake = 0; i.throttle = 1; } for (let q = 0; q < 8; q++) c.step(d.step(i, PAD)); if (t > t0 + .4 || Math.abs(c.d) > 3.4 || c.events.some(q => q.type === 'hit' && q.strength > .08)) { out = true; break; } c.events.length = 0; } if (!out && c.s >= apex + 62) t0 = Math.min(t0, t - (c.speed - 22) * .03); } return t0; };
  for (const apex of [411, 1259, 1569]) { const no = best(apex, [0], 0), yes = best(apex, [-28, -24, -20], .4); ok(`hairpin at ${apex} m`, no < 20 && no - yes > .3 && no - yes < 1.3, `${no.toFixed(2)} → ${yes.toFixed(2)} s, saves ${(no - yes).toFixed(2)} s`); }
});

// ------------------------------------------------------------------------------------------------------------------------
await part('replay', 'every picture of the replay', () => {
  for (const [car, style, who] of [['normal', STYLES[1], 0], ['normal', STYLES.find(q => q.name === 'clumsy'), 1], ['arcade', ARCADE_STYLES[0], 1], ['ultra', ULTRA_STYLES[0], 1]] as any[]) {
    const r = drive(car, style, who), w = watchReplay(track, r.g); console.log(`      ${car}, ${style.name}: ${w.real.toFixed(0)} s, ${w.cuts.length} cuts`);
    ok('  the car is in the picture', w.out < .035 && w.outMax < .9, `outside ${(w.out * 100).toFixed(1)} %, longest ${w.outMax.toFixed(2)} s, ${w.outAt}`); ok('  not behind trunks', w.hidden < .06, `${(w.hidden * 100).toFixed(1)} %`); ok('  no pole or sign close to the lens', w.spoilt < .012, `${(w.spoilt * 100).toFixed(2)} % ${w.spoiltAt}`); ok('  no camera in the car, in the ground, in a tree', w.nearest > .3 && w.ground > .3 && !w.inTree, `${w.nearest.toFixed(2)} m, ${w.ground.toFixed(2)} m, ${w.inTree}`); ok('  no picture shorter than a second', w.shortest > 1, `${w.shortest.toFixed(1)} s`);
  }
});

// ------------------------------------------------------------------------------------------------------------------------
await part('apart', 'times of the two stages never meet', async () => {
  const old = await loadTrack(), cars = ['normal', 'simulation', 'arcade', 'boost', 'ultra'], numbers = [...cars.map(c => fingerprint(old, c)), ...cars.map(c => fingerprint(track, c))]; ok('ten tables', new Set(numbers).size === 10, numbers.join(' '));
  const mem: Record<string, string> = {}, had = globalThis.localStorage; Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k: string) => mem[k] ?? null, setItem: (k: string, v: string) => { mem[k] = v; } } });
  const r = drive('arcade', ARCADE_STYLES[0]), best = r.g.hud.result.time; const up: any = new Game(track, null, { ...r.g.settings, driving: 'arcade' }), down: any = new Game(old, null, { ...r.g.settings, driving: 'arcade' }); ok('the best time of the climb is known on the climb', Math.abs(up.hud.best - best) < 1e-6, `${best.toFixed(2)} s`); ok('  and not on the first stage', !down.hud.best, String(down.hud.best)); ok('  every key in the store names the stage', Object.keys(mem).length > 0 && Object.keys(mem).every(k => k.includes(CLIMB.key)), Object.keys(mem).join(' '));
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: had }); ok('its record is none on the other road', checkRun(track, r.g.hud.result.record).ok && !checkRun(old, r.g.hud.result.record).ok);
});

// ------------------------------------------------------------------------------------------------------------------------
await part('server', 'the list of the world', async () => {
  const { g } = drive('arcade', ARCADE_STYLES[0], 2), r = g.hud.result, q: any = { stage: 'climb', board: boardOf(r.record), id: '3'.repeat(32), name: 'Moose', record: r.record, time: cut(r.time), splits: r.splits.map(cut), pen: r.penalties, top: r.topSpeed, gear: 'auto', help: 0, arcade: true };
  const L = linesOf(CLIMB); ok('lines', L[0] === CLIMB.start && L[4] === CLIMB.finish && linesOf(VALLEY)[4] !== L[4], L.map(x => x.toFixed(0)).join(' '));
  const env = { DB: await openDatabase(':memory:', fs.readFileSync(path.join(root, 'schema.sql'), 'utf8')), SALT: 'test', CHECK: '1', ASSETS: { fetch: async u => new Response(fs.readFileSync(path.join(root, 'public', new URL(String(u)).pathname))) } }, send = async (body: any) => { const t = JSON.stringify(body), a = await onRequest({ request: new Request('http://test/api/scores', { method: 'POST', body: t, headers: { 'content-length': String(t.length), 'CF-Connecting-IP': '1.2.3.4' } }), env } as any); return { status: a.status, ...(await a.json()) }; };
  ok('a run is plausible', 'run' in checkPost(q), JSON.stringify((checkPost(q) as any).error ?? '')); for (const stage of ['valley', 'x', 1, null, '../climb']) ok(`refused: stage ${JSON.stringify(stage)}`, (checkPost({ ...q, stage }) as any).error === 'stage');
  let a: any = await send({ ...q, stage: undefined }); ok('without the name of its stage it is refused', a.status === 400, `${a.status} ${a.error}`); a = await send(q); ok('driven again by the server and accepted', a.status === 200 && a.n === 1 && a.top[0].ok && a.top[0].time === q.time, `${(q.time / 1000).toFixed(2)} s`);
  a = await send({ ...q, id: '4'.repeat(32), time: q.time - 900 }); ok('a better time than it drove: refused', a.status === 400, `${a.status} ${a.error}`); a = await send({ ...q, id: '4'.repeat(32), arcade: undefined }); ok('the wrong car: refused', a.status === 400, `${a.status} ${a.error}`);
});

console.log(bad ? `\n${bad} of ${count} FAIL` : `\nall fine: ${count}`); process.exit(bad ? 1 : 0);
