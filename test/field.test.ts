/** The race itself (src/game/field.ts) without picture and page: same input same race, exact copies, who hits whom, back on the road, places, and whole races of the bots.
 *  node --experimental-strip-types --no-warnings test/field.test.ts [part …]   parts: alone copies hits road places people valley climb granlia elgring, with eight cars: levels crowd-valley crowd-climb crowd-granlia crowd-1 … crowd-4 (all on Elgring) */
// @ts-nocheck – runs in Node, and the project does without the types of Node
import fs from 'node:fs'; import path from 'node:path'; import { createHash } from 'node:crypto';
import { Field, GRID, LAST } from '../src/game/field.ts';
import { Game } from '../src/game/game.ts';
import { THINK } from '../src/game/bot.ts';
import { depth, OTHER } from '../src/physics/meet.ts';
import { DT } from '../src/physics/params.ts';
import { DEFAULT_SETTINGS } from '../src/types.ts';
import { STAGES } from '../src/world/stages.ts';
import { wideTrack } from './race.track.ts';

const kept = new Map(); globalThis.localStorage = { getItem: k => kept.get(k) ?? null, setItem: (k, v) => { kept.set(k, v); }, removeItem: k => { kept.delete(k); } };
let bad = 0; const ok = (what, good, more = '') => { if (!good) bad++; console.log(good ? 'ok   ' : 'WRONG', what, more); };
const want = process.argv.slice(2), part = async (name, f) => { if (!want.length || want.includes(name)) await f(); }, tracks = {}, road = async (id = 'valley') => tracks[id] ??= await wideTrack(id);
const make = (T, n, level = 'hard', seed = 1, o = {}) => { const F = new Field(T, { seed, ...o }); F.bots(n, level); for (const s of F.seats) s.racer.equip('arcade'); return F; };
/** Everything that somebody could see of a race, as one number. */
const print = F => { const h = createHash('sha256'); for (const { racer: r } of F.seats) h.update(JSON.stringify([...r.body.pos, ...r.body.vel, ...r.body.rot, ...r.body.q, ...r.body.spinV, r.body.drive.w, r.clock, r.pen, r.tick, r.splits, r.state, r.hurt.dents, r.hurt.bursts.length, r.helmet.yaw])); h.update(F.seats[0].racer.body.body.broken); h.update(F.order().join()); return h.digest('hex').slice(0, 16); };
const run = (F, n) => { for (let k = 0; k < n; k++) { F.step(); for (const s of F.seats) s.racer.events.length = 0; } return F; };

/** A race to its end, and everything that must not happen in it. */
function whole(F, most = 400) {
  const L = F.seats, back = L.map(() => 0), was = L.map(s => s.racer.jumps), still = L.map(() => 0), deep = {}, out = { back, stood: 0, inside: 0, hits: 0, F }; let k = 0;
  for (; k < most * 480 && !F.over; k++) {
    F.step(); for (const s of L) { const r = s.racer; if (r.jumps !== was[s.id]) { was[s.id] = r.jumps; if (r.state === 'race') back[s.id]++; } for (const e of r.events) if (e.type === 'hit' && e.solid >= OTHER) out.hits++; r.events.length = 0; if (r.running) { still[s.id] = Math.abs(r.body.speed) < .5 ? still[s.id] + DT : 0; out.stood = Math.max(out.stood, still[s.id]); } }
    if (k % 8 === 0) for (let i = 0; i < L.length; i++) for (let j = 0; j < i; j++) { const key = i * 99 + j; if (!L[i].loose && !L[j].loose && depth(L[i].racer.body, L[j].racer.body) > .10) { deep[key] = (deep[key] ?? 0) + 8 * DT; out.inside = Math.max(out.inside, deep[key]); } else deep[key] = 0; }
  } out.there = L.filter(s => s.racer.state === 'over').length; return out;
}

await part('alone', async () => {
  // ---- it needs nothing but itself: every file that it reaches is read
  const root = path.join(import.meta.dirname, '../src'), seen = new Set(), visit = f => { if (seen.has(f)) return; seen.add(f); const t = fs.readFileSync(f, 'utf8'); for (const m of t.matchAll(/^import (?!type )[^;]*?from '(\.[^']+)'/gm)) visit(path.join(path.dirname(f), m[1].endsWith('.ts') ? m[1] : m[1] + '.ts')); }; visit(path.join(root, 'game/field.ts'));
  const files = [...seen].map(f => path.relative(root, f).replace(/\\/g, '/')), wrong = files.filter(f => /^(render|audio|ui|app|net|dev)\//.test(f)); ok('the race knows nothing of picture, sound, pages and network', files.length > 15 && !wrong.length, `${files.length} files ${wrong.join(' ')}`);
  const clocks = [...seen].filter(f => /\b(performance\.now|Date\.now|new Date|document\.|window\.|requestAnimationFrame)/.test(fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, ''))).map(f => path.basename(f)); ok('no page, no clock of the computer', !clocks.length, clocks.join(' '));
  const chance = files.filter(f => /^(physics|game)\//.test(f)).filter(f => /Math\.random/.test(fs.readFileSync(path.join(root, f), 'utf8').replace(/newRace[\s\S]*?=>/, ''))); ok('no chance but that of the seed', !chance.length, chance.join(' '));

  // ---- the same race again, another one with another seed
  const T = await road(), race = seed => { const F = make(T, 3, 'hard', seed); F.line(1); return print(run(F, 480 * 14)); }, a = race(1); ok('the same seed gives the same race, to the last bit', a === race(1), a); ok('another seed gives another one', a !== race(2));
});

await part('copies', async () => {
  // ---- a race that was saved goes on like the one that was not: at the start, in the middle of a push, in the air, after the finish; into the same race and into another one that was made in the same way
  const T = await road(), wild = (F, k) => { if (k % 240 === 0) { const i = (k / 240) % F.seats.length, r = F.seats[i].racer; F.at(i, { tick: k + 7, inp: { steer: ((k / 240) % 5 - 2) * .4, throttle: 1, brake: k % 720 ? 0 : 1, handbrake: k % 1200 ? 0 : 1 } }); } };
  const same = async (what, prepare, at, on) => {
    const A = prepare(), step = (F, k) => { wild(F, k); F.step(); for (const s of F.seats) s.racer.events.length = 0; }; for (let k = 0; k < at; k++) step(A, k); const kept = A.save(), first = print(A); for (let k = at; k < at + on; k++) step(A, k); const end = print(A);
    const B = prepare(); B.load(kept); const b0 = print(B); for (let k = at; k < at + on; k++) step(B, k); A.load(kept); const a0 = print(A); for (let k = at; k < at + on; k++) step(A, k); ok(`${what}: goes on to the last bit, there and in another race`, b0 === first && a0 === first && print(B) === end && print(A) === end, `${first} → ${end}`);
  };
  const four = (people = 2) => () => { const F = new Field(T, { seed: 5 }); for (let i = 0; i < people; i++) F.add(); F.bots(4 - people, 'hard'); for (const s of F.seats) s.racer.equip('arcade'); F.line(1); return F; };
  await same('in the countdown', four(), 200, 2400); await same('in the first bends', four(), 480 * 6 + 3, 3000); await same('when people drive into each other', four(4), 480 * 9 + 11, 3000); await same('behind the finish', () => { const F = four(0)(); for (const [i, s] of F.seats.entries()) s.racer.put(1380 - 14 * i, 0, 20); return F; }, 480 * 5, 480 * 4);
  const F = run(four()(), 4000), t = performance.now(); for (let k = 0; k < 40; k++) F.save(); console.log(`      one copy of four cars takes ${((performance.now() - t) / 40).toFixed(2)} ms`);

  // ---- what somebody does counts from its step on
  const race = tick => { const F = four()(); F.at(0, { tick, inp: { throttle: 1 } }); return print(run(F, 2000)); }, late = () => { const F = four()(); run(F, 700); F.at(0, { tick: 100, inp: { throttle: 1 } }); return print(run(F, 1300)); };
  ok('a step earlier or later is another race', race(700) !== race(701)); ok('what comes too late counts from now on', late() === race(700)); const G = four()(), H = four()(); G.at(0, { tick: 900, inp: { steer: 1 } }); G.at(0, { tick: 600, inp: { throttle: 1 } }); H.at(0, { tick: 600, inp: { throttle: 1 } }); H.at(0, { tick: 900, inp: { steer: 1 } }); ok('in which order the words arrive does not matter', print(run(G, 2000)) === print(run(H, 2000)));
});

await part('hits', async () => {
  // ---- a hit from behind pushes both, and neither gets energy out of nothing
  const T = await road(), two = (v0, v1, gap = 8) => { const F = new Field(T); F.add(); F.add(); for (const s of F.seats) s.racer.equip('arcade'); F.line(0); const at = 200; F.seats[0].racer.put(at + gap, 0, v0); F.seats[1].racer.put(at, 0, v1); F.step(); for (const s of F.seats) { s.loose = false; s.until = 0; } return F; };
  for (const [v0, v1] of [[10, 18], [0, 12], [20, 26]]) {
    const F = two(v0, v1), [a, b] = F.seats.map(s => s.racer), dv = [0, 0]; let first = -1, energy = 0; for (let k = 0; k < 480 * 3; k++) { const e0 = [a, b].map(r => r.body.speed), before = first; F.step(); for (const [i, r] of [a, b].entries()) { for (const e of r.events) if (e.type === 'hit' && e.solid >= OTHER && first < 0) first = k; r.events.length = 0; } if (first >= 0 && before < 0) { dv[0] = -e0[0]; dv[1] = -e0[1]; } if (first >= 0 && k === first + 24) { dv[0] += a.body.speed; dv[1] += b.body.speed; } }
    ok(`${v1 * 3.6 | 0} km/h into ${v0 * 3.6 | 0} km/h from behind: the front one gets faster, the other one slower, by the same`, first >= 0 && dv[0] > .5 && dv[1] < -.5 && Math.abs(dv[0] + dv[1]) < .35 * dv[0] + .4, dv.map(x => x.toFixed(2)).join(' '));
    ok('… and both have a dent', a.hurt.dents.length > 0 && b.hurt.dents.length > 0, `${a.hurt.dents.length} ${b.hurt.dents.length}`);
  }
  // three in a row: the push goes on to the first one; each knows whom he has hit
  { const F = new Field(T); for (let i = 0; i < 3; i++) F.add(); for (const s of F.seats) s.racer.equip('arcade'); F.line(0); F.seats.forEach((s, i) => s.racer.put(230 - 4.6 * i - (i === 2 ? 6 : 0), 0, i === 2 ? 14 : 0)); F.step(); for (const s of F.seats) { s.loose = false; s.until = 0; } const whom = [new Set(), new Set(), new Set()]; let most = 0; for (let k = 0; k < 900; k++) { F.step(); most = Math.max(most, F.seats[0].racer.body.speed); F.seats.forEach((s, i) => { for (const e of s.racer.events) if (e.type === 'hit' && e.solid >= OTHER) whom[i].add(Math.floor((e.solid - OTHER) / 4)); s.racer.events.length = 0; }); } ok('three in a row: the push reaches the first one', most > 1, most.toFixed(2)); ok('everybody knows whom he has touched', whom[2].has(1) && whom[1].has(2) && !whom[2].has(2) && !whom[0].has(0), whom.map(s => [...s].join('+')).join(' | ')); }
  // the switch
  { const F = new Field(T, { contact: false }); F.add(); F.add(); for (const s of F.seats) s.racer.equip('arcade'); F.line(0); F.seats[0].racer.put(208, 0, 0); F.seats[1].racer.put(200, 0, 15); run(F, 480 * 3); ok('without contact nobody touches anybody', F.seats.every(s => !s.racer.hurt.any) && F.seats[1].racer.body.s > F.seats[0].racer.body.s + 5); }
  // posts lie on the ground for everybody
  { const q = T.solids.find(o => o.kind === 'breaks' && Math.abs(T.project(o.x, o.y).d) < 9 && T.project(o.x, o.y).s > 100), at = T.project(q.x, q.y), F = new Field(T); F.add(); F.add(); for (const s of F.seats) s.racer.equip('arcade'); F.line(0); F.seats[0].racer.put(at.s - 6, at.d, 14); F.seats[1].racer.put(at.s - 60, 0, 0); run(F, 480); const [a, b] = F.seats.map(s => s.racer.body.body); ok('what one of them knocks over lies there for all', a.broken[q.index] === 1 && a.broken === b.broken && a.brokenList === b.brokenList && b.brokenList.includes(q.index), q.type); F.line(0); ok('and stands again at the next start', a.broken[q.index] === 0); }
});

await part('road', async () => {
  // ---- the grid
  for (const id of Object.keys(STAGES)) { const T = await road(id), F = make(T, 8); F.line(3); run(F, 480 * 2); const B = F.seats.map(s => s.racer.body); let near = 9; for (let i = 0; i < 8; i++) for (let j = 0; j < i; j++) near = Math.min(near, Math.hypot(B[i].pos[0] - B[j].pos[0], B[i].pos[1] - B[j].pos[1])); ok(`${id}: eight cars stand on the road at the start, level and apart`, B.every((b, i) => { const P = T.sample(b.s); return Math.abs(b.speed) < .2 && b.d > -P.edgeL + .9 && b.d < P.edgeR - .9 && b.R[8] > .97 && Math.abs(b.s - F.place(i).s) < .6; }) && near > 3.2 && F.seats.every(s => !s.racer.hurt.any), `${near.toFixed(1)} m`); }
  // ---- back on the road only where nobody is
  const T = await road(), F = new Field(T); for (let i = 0; i < 3; i++) F.add(); for (const s of F.seats) s.racer.equip('arcade'); F.line(0); const [a, b, c] = F.seats.map(s => s.racer);
  a.put(300, 0, 0); b.put(294, .3, 0); c.put(294, -3, 0); run(F, 960 * 2 + 480 + 200); for (const s of F.seats) for (let k = 0; k < 4; k++) s.racer.inp.brake = 0; const pen = a.pen, jumps = a.jumps; a.back(); run(F, 480 * 5); ok('somebody stands where he should go: another place', a.jumps === jumps + 1 && a.pen === pen + 5 && [b, c].every(o => Math.hypot(o.body.pos[0] - a.body.pos[0], o.body.pos[1] - a.body.pos[1]) > 2), `${a.body.s.toFixed(1)}, ${a.body.d.toFixed(1)}`);
  a.put(420, 0, 0); b.put(360, 0, 26); c.put(200, 0, 0); b.auto = true; run(F, 10); a.back(); ok('somebody comes: he waits', a.body.s > 418); let when = -1; for (let k = 0; k < 480 * 8 && when < 0; k++) { F.step(); if (a.body.s < 418) when = k; } ok('… until the road is free', when > 100 && b.body.s > a.body.s && when < 480 * 6, `${(when / 480).toFixed(1)} s`);
  // ---- nobody can touch him for two seconds, then he can be hit again
  const S = F.seats[0]; ok('for two seconds nobody can touch him', S.loose); run(F, 962); ok('… and then he is there again', !S.loose);
  // ---- a bot that lies on its roof or stands against a tree gets back by itself
  const G = make(T, 1); G.line(0); const r = G.seats[0].racer; run(G, 480 * 4); r.body.attitude(r.body.yaw, 0, 3.0); r.body.pos[2] += .65; let t = 0; for (; t < 480 * 12 && !(t > 480 && r.body.R[8] > .9 && r.body.speed > 6 && Math.abs(r.body.d) < 3.4); t++) G.step(); ok('a bot on its roof soon drives again', t < 480 * 8, `${(t / 480).toFixed(1)} s`); r.put(500, 7, 0); const j2 = r.jumps; for (t = 0; t < 480 * 12 && Math.abs(r.body.d) > 3; t++) G.step(); ok('… and one that stands in the wood', Math.abs(r.body.d) < 3 && t < 480 * 10, `${(t / 480).toFixed(1)} s`);
});

await part('places', async () => {
  const T = await road(), F = make(T, 4, 'medium', 3); F.line(0); run(F, 480 * 18); const s = F.order().map(i => F.seats[i].racer.body.s); ok('without penalties the order is that on the road', s.every((x, i) => !i || x < s[i - 1]), s.map(x => x.toFixed(0)).join(' ')); const o = F.order(), g = F.gap(o[2], o[0]); ok('the gap is the time between two at the same place', g > 0 && Math.abs(g + F.gap(o[0], o[2])) < 1e-9 && Math.abs(g - (s[0] - s[2]) / 30) < 2.5, g.toFixed(2));
  F.seats[o[0]].racer.pen += 60; ok('penalties count at once', F.order()[3] === o[0] && F.placeOf(o[0]) === 4 && F.placeOf(o[1]) === 1); F.seats[o[0]].racer.pen -= 60; const guess = F.seats.map((_, i) => F.total(i)), end = whole(F); ok('everybody arrives', end.there === 4 && F.over); ok('what somebody will need is guessed well after a third of the way', F.seats.every((q, i) => Math.abs(guess[i] - q.racer.total) < 4), F.seats.map((q, i) => (guess[i] - q.racer.total).toFixed(1)).join(' '));
  const t = F.order().map(i => F.total(i)); ok('at the end the times decide', t.every((x, i) => !i || x >= t[i - 1]), t.map(x => x.toFixed(2)).join(' ')); const stop = F.seats.map(q => q.racer.body); run(F, 480 * 8); ok('behind the finish they come to a stand one behind the other', stop.every(b => Math.abs(b.speed) < 1 && Math.abs(b.d) < 3.4 && b.s < STAGES.valley.finish + 90) && end.inside < .2, stop.map(b => b.s.toFixed(0)).join(' '));
  // somebody who never arrives
  const G = new Field(T); G.add(); G.bots(1, 'expert'); for (const q of G.seats) q.racer.equip('arcade'); G.line(0); for (let k = 0; k < 480 * (60 + LAST) && !G.over; k++) { G.step(); for (const q of G.seats) q.racer.events.length = 0; } ok('nobody waits for ever for one who does not drive', G.over && G.seats[0].racer.state === 'race' && G.order()[0] === 1 && G.total(0) > G.total(1) + LAST);
});

await part('people', async () => {
  // ---- a person among bots, in the game, with 30, 60 and 144 pictures a second: the same race. He holds his foot down and nothing else, so he is in everybody's way
  const T = await road(), drive = (fps, sec = 24) => {
    const g = new Game(T, null, { ...DEFAULT_SETTINGS }); g.counts = false; g.versus({ seed: 9, rivals: 2, level: 'hard' }); g.start(); g.input.poll = () => { g.input.actions.clear(); }; const D = g.input.drive; let n = 0; while (g.me.tick < 480 * sec) { D.throttle = g.me.tick >= 480 * 5 ? 1 : 0; g.update(Math.min(1 / fps, (480 * sec - g.me.tick) / 480)); n++; } return [print(g.field), n, g];
  };
  const R = [30, 60, 144].map(f => drive(f)); ok('a race in the game is the same at 30, 60 and 144 pictures a second', new Set(R.map(r => r[0])).size === 1 && R[0][1] < R[1][1] && R[1][1] < R[2][1], R.map(r => r[0]).join(' ')); const g = R[1][2]; ok('the rivals can be seen, with their tapes', g.others.length === 2 && g.others.every(o => o.tape.n > 400 && Number.isFinite(o.car.x) && o.car.x !== 0), g.others.map(o => o.tape.n).join(' '));
  // nothing of it stays behind: the next run against the clock is the one that it always was
  const alone = after => { const g = new Game(T, null, { ...DEFAULT_SETTINGS }); g.counts = false; if (after) { g.versus({ seed: 9, rivals: 2, level: 'hard' }); g.demo(); for (let k = 0; k < 600; k++) g.update(1 / 60); g.versus(null); } g.demo(); for (let k = 0; k < 900; k++) g.update(1 / 60); return JSON.stringify([...g.body.pos, ...g.body.vel, g.me.clock]); };
  ok('a run against the clock is the same after a race', alone(false) === alone(true));
  // to the end, and once more
  const h = new Game(T, null, { ...DEFAULT_SETTINGS }), told = []; h.versus({ seed: 4, rivals: 1, level: 'easy' }); h.demo(); for (let k = 0; k < 60 * 200 && !h.field.over; k++) h.update(1 / 60); ok('the result: who, when, which place', h.hud.result && h.hud.race.place === 1 && h.hud.race.of === 2 && !h.hud.result.best && !h.hud.result.record, JSON.stringify(h.hud.race)); ok('it does not count as a best time', ![...kept.keys()].some(k => /best/.test(k)), [...kept.keys()].join(' ')); h.replay(); for (let k = 0; k < 120; k++) h.update(1 / 20); ok('the replay shows both', h.phase === 'replay' && h.others[0].car.s > 0); h.endReplay(); h.restart(); for (let k = 0; k < 60 * 8; k++) h.update(1 / 60); ok('and once more', h.phase === 'drive' && h.others[0].tape.n > 100 && h.field.seats.every(s => s.racer.clock > 3));
});

// ---- whole races: ten on every stage, against one bot, and the player is one, too
const races = id => async () => {
  const T = await road(id), sum = { races: 0, there: 0, back: 0, stood: 0, inside: 0, hits: 0 }; for (let seed = 1; seed <= 10; seed++) { const F = make(T, 2, ['easy', 'medium', 'hard', 'expert'][seed % 4], seed); F.line(2, [1, 0]); const e = whole(F); sum.races++; sum.there += e.there; sum.back += e.back.reduce((a, b) => a + b, 0); sum.stood = Math.max(sum.stood, e.stood); sum.inside = Math.max(sum.inside, e.inside); sum.hits += e.hits; }
  ok(`${id}: ten races, everybody reaches the finish`, sum.there === 20 && sum.back <= 1, JSON.stringify(sum)); ok('never one in the other for longer than .2 s', sum.inside < .2, sum.inside.toFixed(2)); ok('nobody stands still for longer than 5 s', sum.stood < 5, sum.stood.toFixed(1));
};
await part('valley', races('valley'));
await part('climb', races('climb'));
await part('granlia', races('granlia'));
await part('elgring', races('elgring'));
// ---- eight cars, all driven by bots; the best one starts behind all others and has to get past them
const crowd = (id, seeds) => async () => {
  const T = await road(id), sum = { cars: 0, there: 0, often: 0, back: 0, stood: 0, inside: 0, hits: 0, won: '' }; for (const seed of seeds) { const F = make(T, 8, ['easy', 'medium', 'hard', 'expert'][seed % 4], seed); F.line(2, [1, 2, 3, 4, 5, 6, 7, 0]); const e = whole(F, 600); sum.cars += 8; sum.there += e.there; sum.often += e.back.filter(n => n > 1).length; sum.back += e.back.reduce((a, b) => a + b, 0); sum.stood = Math.max(sum.stood, +e.stood.toFixed(1)); sum.inside = Math.max(sum.inside, +e.inside.toFixed(2)); sum.hits += e.hits; sum.won += F.order()[0]; }
  ok(`${id}: ${seeds.length} races of eight, everybody reaches the finish`, sum.there === sum.cars, JSON.stringify(sum)); ok('at least 95 of 100 are put back once at most', sum.often <= sum.cars * .05, `${sum.often} of ${sum.cars}`); ok('never one in the other for longer than .2 s', sum.inside < .2, String(sum.inside)); ok('nobody stands still for longer than 5 s', sum.stood < 5, String(sum.stood));
};
await part('crowd-valley', crowd('valley', [1, 2, 3, 4, 5]));
await part('crowd-climb', crowd('climb', [1, 2, 3, 4, 5]));
await part('crowd-granlia', crowd('granlia', [1, 2, 3, 4, 5]));
await part('crowd-1', crowd('elgring', [1, 2, 3, 4, 5]));
await part('crowd-2', crowd('elgring', [6, 7, 8, 9, 10]));
await part('crowd-3', crowd('elgring', [11, 12, 13, 14, 15]));
await part('crowd-4', crowd('elgring', [16, 17, 18, 19, 20]));
await part('levels', async () => {
  const T = await road(), R = ['easy', 'medium', 'hard', 'expert'].map(level => [1, 2].map(seed => { const F = make(T, 8, level, seed); F.line(1, [1, 2, 3, 4, 5, 6, 7, 0]); whole(F); const t = F.seats.map(q => q.racer.total).sort((a, b) => a - b); return { t, F }; })), best = R.map(r => (r[0].t[0] + r[1].t[0]) / 2), mean = R.map(r => r.flatMap(q => q.t).reduce((a, b) => a + b, 0) / 16);
  ok('every level is quicker than the one before: the winner and the whole field', [best, mean].every(Q => Q.every((x, i) => !i || x < Q[i - 1] - .3)), `${best.map(x => x.toFixed(1)).join(' > ')} | ${mean.map(x => x.toFixed(1)).join(' > ')}`);
  const F = make(T, 8, 'hard', 2); F.line(1, [1, 2, 3, 4, 5, 6, 7, 0]); whole(F); ok('eight cars, the same seed: the same race to the last bit', print(F) === print(R[2][1].F));
});
{ const here = ['valley', 'climb', 'granlia', 'elgring'], gone = Object.keys(STAGES).filter(id => !here.includes(id)); if (gone.length) ok('every stage has its races here', false, gone.join(' ')); }
console.log(bad ? `${bad} wrong` : 'all fine'); process.exit(bad ? 1 : 0);
