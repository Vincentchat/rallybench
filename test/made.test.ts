/** Every stage that the builder has made (src/world/made.ts): can it be driven, by everybody, in every car, and is there something to see afterwards? A new stage needs no change here.
 *
 *    node test/made.test.ts                      all of them, one after the other
 *    node test/made.test.ts granlia              one stage, a minute
 *    node test/made.test.ts granlia people       only the parts whose names begin like that
 *
 *  Parts: fresh road stand last people replay apart server.      What only one stage has: climb.test.ts */
// @ts-nocheck – runs in Node, and the project does without the types of Node
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
import { loadTrack, f } from './physics.lib.ts'; import { wideTrack } from './race.track.ts'; import { parsePack } from '../src/core/pack.ts';
import { ARCADE_STYLES, SIM_STYLES, STYLES, ULTRA_STYLES, planFor } from './physics.drivers.ts';
import { playGame, watchReplay } from './physics.replay.ts';
import { Plan, BRISK, WILD } from '../src/physics/ai.ts';
import { Game } from '../src/game/game.ts'; import { DEFAULT_SETTINGS, askFor } from '../src/types.ts'; import { checkRun } from '../src/game/check.ts'; import { fingerprint } from '../src/game/record.ts'; import { STAGES, linesOf } from '../src/world/stages.ts'; import { MADE } from '../src/world/made.ts';
import { checkPost, cut } from '../src/net/rules.ts'; import { boardOf } from '../src/net/scores.ts'; import { onRequest } from '../functions/api/scores.ts'; import { openDatabase } from '../tools/scores_server.ts';
import { litFrom, madeFrom, recipes } from '../pipeline/builder/entry.mjs';

const args = process.argv.slice(2), named = args.filter(a => MADE[a]), only = args.filter(a => !MADE[a]), root = path.join(import.meta.dirname, '..'), node = (script: string, ...more: string[]) => { try { execFileSync(process.execPath, ['--experimental-strip-types', '--no-warnings', path.join(root, script), ...more], { stdio: 'pipe' }); return true; } catch { return false; } }; let bad = 0, count = 0;
const PARTS = ['fresh', 'road', 'stand', 'last', 'people', 'replay', 'apart', 'server'], unknown = only.filter(o => !PARTS.some(p => p.startsWith(o))); if (unknown.length) { console.log(`no stage and no part has the name ${unknown.join(', ')}. Stages: ${Object.keys(MADE).join(' ')}. Parts: ${PARTS.join(' ')}`); process.exit(1); }
const ok = (name: string, good: boolean, info: any = '') => { count++; if (!good) bad++; console.log(`${good ? '  ok  ' : ' FAIL '} ${name.padEnd(66)} ${info}`); };
const range = (name: string, x: number, a: number, b: number, unit = '', n = 2) => ok(name, x >= a && x <= b, `${f(x, n, 8)} ${unit.padEnd(5)} (${+a.toFixed(3)} … ${+b.toFixed(3)})`);
const RECIPES = await recipes(), CARS = ['normal', 'simulation', 'arcade', 'boost', 'ultra'];

for (const id of named.length ? named : Object.keys(MADE)) {
  const Q = STAGES[id], track = await loadTrack(id), way = Q.finish - Q.start; console.log(`\n======== ${Q.name} (${id})`);
  const part = async (name: string, what: string, fn: () => void | Promise<void>) => { if (only.length && !only.some(o => name.startsWith(o))) return; console.log(`\n${name}: ${what}`); await fn(); };
  const planOf = (driving: string) => driving === 'normal' || driving === 'simulation' ? planFor(track) : new Plan(track, driving === 'ultra' ? WILD : BRISK), drive = (driving: string, style: any, who = 1, more = {}) => playGame(track, planOf(driving), style, .5, who, { driving, ...more });

  await part('fresh', 'nothing is older than its recipe', () => {
    const R = RECIPES.find(q => q.id === id), file = path.join(root, 'public/assets', id, 'made.txt'), was = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').trim() : 'nothing'; ok('its data were made from the recipe as it is now', !!R && was === madeFrom(R), `else: npm run stage ${id}`);
    for (const l of R?.lights ?? []) { const at = path.join(root, 'public/assets', id, l, 'made.txt'), old = fs.existsSync(at) ? fs.readFileSync(at, 'utf8').trim() : 'nothing'; ok(`its light set ${l} from the recipe and the light as they are now`, old === litFrom(R, l), `else: npm run stage ${id} ${l}`); }
    ok('so was its entry in the game', node('pipeline/builder/entry.mjs', 'check=1'), 'else: npm run stage NAME entry'); ok('and the drawing on the page of stages', node('pipeline/builder/lines.mjs', 'check=1'), 'else: npm run stage NAME lines');
  });

  await part('road', 'what the stage is made of', async () => {
    ok('the road knows its stage', track.stage === Q && track.length === Q.length, `${track.length} m`); let steep = 0, worst = 0; for (let s = Q.start; s < Q.finish; s += .5) { const p = track.sample(s); steep = Math.max(steep, Math.abs(p.slope)); const q = track.project(p.x, p.y, s + 2); worst = Math.max(worst, Math.hypot(q.s - s, q.d)); } range('steepest place', steep * 100, 0, 17, '%', 1); range('a place on the road finds itself again', worst, 0, .1, 'm', 3);
    // whoever is lost asks without knowing where he was
    let lost = 0; for (let s = 5; s < track.length - 5; s += 7) for (const d of [-3, 0, 3]) { const p = track.toWorld(s, d), q = track.project(p.x, p.y, NaN); lost = Math.max(lost, Math.hypot(q.s - s, q.d - d)); } range('  also without a hint', lost, 0, 1.5, 'm', 2);
    // on a circuit the culverts once lay in the lane, 4 m from the middle of a road that is 13 m wide: so every metre from edge to edge is looked at. (At 7 m from both ends a pile of timber closes the road on purpose)
    const near: any[] = []; for (const [name, T] of [['', track], ...(Q.width ? [] : [[' of the races', await wideTrack(id)]])] as any[]) { let blocked = ''; for (let s = T.loop ? 0 : 11; s < T.length - (T.loop ? 0 : 11); s++) { const e = T.sample(s); for (let d = -e.edgeL + .3; d < e.edgeR - .2; d += .5) { const p = T.toWorld(s, d); for (const q of T.solidsNear(p.x, p.y, .3, near)) if (q.top > p.z + .05) blocked ||= `${q.type} at ${s} m, ${d.toFixed(1)}`; } } ok(`nothing stands on the road${name}`, !blocked, blocked); }
    // Trollkleiva and Granlia once had 750 stones that stopped every car and that nobody could see: a sign without a direction had taken everything around it out of the picture
    const props = parsePack(new Uint8Array(fs.readFileSync(path.join(root, 'public/assets', id, 'props.pack')))), pc: any = await props.get('pieces'), N = props.meta.nodes, nowhere = N.filter((n: any) => ![...n.lo, ...n.size].every((x: any) => typeof x === 'number' && Number.isFinite(x))), at = (x: number, y: number) => N.some((n: any) => x > n.lo[0] - .5 && x < n.lo[0] + n.size[0] + .5 && y > n.lo[1] - .5 && y < n.lo[1] + n.size[1] + .5); ok('all things beside the road have a place in the picture', N.length > 0 && !nowhere.length, `${N.length - nowhere.length} of ${N.length} stretches`);
    const pieces = new Map<number, number>(); let apart = 0; for (let i = 0; i < pc.length / 12; i++) { const q = track.solids[Math.round(pc[i * 12 + 3])]; pieces.set(q?.index, i); if (!q || q.type !== props.meta.pieceTypes[pc[i * 12 + 4]] || !(Math.hypot(q.x - pc[i * 12], q.y - pc[i * 12 + 1]) < .02)) apart++; } ok('  what falls is where one sees it', pieces.size > 50 && !apart, `${pieces.size} pieces`);
    const unseen = track.solids.filter((q: any) => (q.kind === 'breaks' && !pieces.has(q.index)) || (['stack', 'culvert'].includes(q.type) && !at(q.x, q.y))); ok('  and nothing stops a car that one does not see', !unseen.length, unseen.length ? `${unseen.length}, the first: ${unseen[0].type}` : '');
    let lo = 1, hi = 0; for (let s = Q.start; s < Q.finish; s += 2) { const o = track.sample(s).open; lo = Math.min(lo, o); hi = Math.max(hi, o); } ok('the sound knows how open it is', lo >= 0 && hi <= 1, `${lo.toFixed(2)} … ${hi.toFixed(2)}`);
  });

  await part('stand', 'the car stands still until somebody drives', () => {
    const g: any = new Game(track, null), run = (sec: number) => { for (let t = 0; t < sec; t += 1 / 60) g.update(1 / 60); }; g.input.poll = () => {}; run(8); const m = g.car.s; run(4); ok('behind the menu', g.phase === 'menu' && Math.abs(g.car.s - m) < .01 && Math.abs(m - Q.menu.s) < 1, `s = ${m.toFixed(1)} m`);
    g.start(); run(1); const a = g.car.s; run(3.5); ok('in the countdown', g.phase === 'countdown' && Math.abs(g.car.s - a) < .005, `${((g.car.s - a) * 1000).toFixed(1)} mm`);
  });

  await part('last', 'the last camera sees the car that has stopped, however fast it came', () => {
    const near: any[] = []; for (const driving of ['arcade', 'ultra']) for (const kmh of [100, 170, 195, 230]) {
      const g: any = new Game(track, null, { ...DEFAULT_SETTINGS, ...askFor(driving as any) }); g.start(); for (let k = 0; k < 400 && g.phase !== 'drive'; k++) g.update(1 / 60); g.body.place(Q.finish - 12, 0, 0, kmh / 3.6); for (let k = 0; k < 60 * 13; k++) g.update(1 / 60);
      const m = g.view.matrix, c = g.car, dx = m[12] - c.x, dy = m[13] - c.y, l = Math.hypot(dx, dy), way = track.solidsNear(c.x + dx / 2, c.y + dy / 2, l / 2 + 1, near).filter(q => { const x = q.x - c.x, y = q.y - c.y, a = (x * dx + y * dy) / l; return q.kind === 'fixed' && q.top > c.z + .5 && a > 2 && a < l + .5 && Math.abs(x * dy - y * dx) / l < q.r + .2; });
      ok(`${driving} at ${kmh} km/h`, g.phase === 'finish' && g.view.shot === 'stop' && l > 5 && l < 32 && !way.length, `${l.toFixed(1)} m away${way.length ? ', behind ' + way[0].type : ''}`);
    }
  });

  await part('people', 'everybody arrives, driven well and less well', () => {
    // mean speeds in m/s that a stage may have, from many bends to nearly none, and the seconds of penalty that are no surprise
    const all: [string, any, number, number, number][] = [['normal', STYLES[0], 12, 27, 10], ['normal', STYLES[1], 14, 31, 10], ['normal', STYLES.find(q => q.name === 'clumsy'), 5, 30, 90], ['simulation', SIM_STYLES[1], 9, 31, 40], ['arcade', ARCADE_STYLES[0], 20, 45, 10], ['arcade', ARCADE_STYLES[1], 18, 45, 15], ['boost', ARCADE_STYLES[0], 20, 47, 15], ['ultra', ULTRA_STYLES[0], 24, 62, 15]], best: any = {};
    for (const [car, style, a, b, pen] of all) { const r = drive(car, style), t = r.g.hud.result?.time ?? 999, v = way / (t - r.g.hud.penalties); best[car] = Math.min(best[car] ?? 999, t); ok(`${car}: ${style.name}`, r.g.phase === 'finish' && v >= a && v <= b && r.g.hud.penalties <= pen && r.longest < 9, `${t.toFixed(1)} s with +${r.g.hud.penalties}, ${v.toFixed(1)} m/s, ${r.longest.toFixed(1)} s at one place${r.log.length ? ', ' + r.log.join(', ') : ''}`); }
    ok('the wilder the car, the sooner it is there', best.ultra < best.arcade && best.arcade < best.normal);
  });

  await part('replay', 'every picture of the replay', () => {
    for (const [car, style, who] of [['normal', STYLES[1], 0], ['normal', STYLES.find(q => q.name === 'clumsy'), 1], ['arcade', ARCADE_STYLES[0], 1], ['ultra', ULTRA_STYLES[0], 1]] as any[]) {
      const r = drive(car, style, who), w = watchReplay(track, r.g); console.log(`      ${car}, ${style.name}: ${w.real.toFixed(0)} s, ${w.cuts.length} cuts`);
      ok('  the car is in the picture', w.out < .035 && w.outMax < .9, `outside ${(w.out * 100).toFixed(1)} %, longest ${w.outMax.toFixed(2)} s, ${w.outAt}`); ok('  not behind trunks', w.hidden < .06, `${(w.hidden * 100).toFixed(1)} %`); ok('  no pole or sign close to the lens', w.spoilt < .012, `${(w.spoilt * 100).toFixed(2)} % ${w.spoiltAt}`); ok('  no camera in the car, in the ground, in a tree', w.nearest > .3 && w.ground > .3 && !w.inTree, `${w.nearest.toFixed(2)} m, ${w.ground.toFixed(2)} m, ${w.inTree}`); ok('  no picture shorter than a second', w.shortest > 1, `${w.shortest.toFixed(1)} s`);
    }
  });

  await part('apart', 'its times never meet those of another stage', async () => {
    const others = await Promise.all(Object.values(STAGES).filter(q => q !== Q).map(q => loadTrack(q.id))), mine = CARS.map(c => fingerprint(track, c)), all = [...mine, ...others.flatMap(t => CARS.map(c => fingerprint(t, c)))]; ok('every table of the world has a number of its own', new Set(all).size === all.length, mine.join(' '));
    const { g } = drive('arcade', ARCADE_STYLES[0]), record = g.hud.result.record; ok('its record counts here and on no other road', checkRun(track, record).ok && others.every(t => !checkRun(t, record).ok));
  });

  await part('server', 'the list of the world', async () => {
    const { g } = drive('arcade', ARCADE_STYLES[0], 2), r = g.hud.result, q: any = { stage: id, board: boardOf(r.record), id: '3'.repeat(32), name: 'Moose', record: r.record, time: cut(r.time), splits: r.splits.map(cut), pen: r.penalties, top: r.topSpeed, gear: 'auto', help: 0, arcade: true };
    const env = { DB: await openDatabase(':memory:', fs.readFileSync(path.join(root, 'schema.sql'), 'utf8')), SALT: 'test', CHECK: '1', ASSETS: { fetch: async u => new Response(fs.readFileSync(path.join(root, 'public', new URL(String(u)).pathname))) } }, send = async (body: any) => { const t = JSON.stringify(body), a = await onRequest({ request: new Request('http://test/api/scores', { method: 'POST', body: t, headers: { 'content-length': String(t.length), 'CF-Connecting-IP': '1.2.3.4' } }), env } as any); return { status: a.status, ...(await a.json()) }; };
    ok('a run is plausible', 'run' in checkPost(q) && linesOf(Q).length === 5, JSON.stringify((checkPost(q) as any).error ?? '')); let a: any = await send(q); ok('driven again by the server and accepted', a.status === 200 && a.n === 1 && a.top[0].ok && a.top[0].time === q.time, `${(q.time / 1000).toFixed(2)} s`); a = await send({ ...q, id: '4'.repeat(32), time: q.time - 900 }); ok('a better time than it drove: refused', a.status === 400, `${a.status} ${a.error}`);
  });
}

console.log(bad ? `\n${bad} of ${count} FAIL` : `\nall fine: ${count}`); process.exit(bad ? 1 : 0);
