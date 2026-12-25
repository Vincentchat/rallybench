/** Circuits: the seam where the last metre of a round meets the first one, places in every round, laps that count and laps that do not, the plan and the bots over all rounds, the map.
 *  node --experimental-strip-types --no-warnings test/loop.test.ts [part …]   parts: seam place race cut notes */
// @ts-nocheck – runs in Node, and the project does without the types of Node
import { Field } from '../src/game/field.ts';
import { Game } from '../src/game/game.ts';
import { planOf } from '../src/game/racer.ts';
import { paceNotes } from '../src/game/stage.ts';
import { DEFAULT_SETTINGS } from '../src/types.ts';
import { StageMap } from '../src/ui/map.ts';
import { forRace, inRound, isWide, linesOf, STAGES } from '../src/world/stages.ts';
import { loadTrack } from './physics.lib.ts';

let bad = 0; const ok = (what, good, more = '') => { if (!good) bad++; console.log(good ? 'ok   ' : 'WRONG', what, more); };
const want = process.argv.slice(2), part = async (name, f) => { if (!want.length || want.includes(name)) await f(); };
const LOOPS = Object.values(STAGES).filter(q => q.laps); ok('there is a circuit', LOOPS.length > 0, LOOPS.map(q => q.id).join(' '));

for (const Q of LOOPS) {
  const T = await loadTrack(Q.id), L = T.length, turn = a => Math.atan2(Math.sin(a), Math.cos(a)); console.log(`---- ${Q.name}: ${L} m, ${Q.laps} rounds, ${Q.width} m wide`);
  ok('the stage and its road say the same', T.loop && T.length === Q.length && Math.abs(2 * T.meta.halfWidth - Q.width) < 1e-6 && Q.finish === Q.start + Q.laps * L && linesOf(Q).every((s, i) => s === Q.start + i * L), linesOf(Q).join(' ')); ok('it is wide by itself', isWide(Q) && forRace(Q) === Q);

  await part('seam', () => {
    // from 6 cm to 6 cm: over the seam nothing may change more than it does somewhere else on the way round
    const step = .0625, ds = [-14, -6.2, -5, -2.5, 0, 2.5, 5, 6.2, 14], look = s => { const p = T.sample(s), o = { heading: p.heading, slope: p.slope, bend: p.curvature, bank: p.bank, left: p.edgeL, right: p.edgeR, open: p.open, line: p.lineD, speed: p.lineV }; const w = {}; for (const d of ds) { const a = T.toWorld(s, d), n = T.normal(s, d), q = T.surface(s, d); w[`x ${d}`] = a.x; w[`y ${d}`] = a.y; w[`height ${d}`] = a.z; w[`normal ${d}`] = n.x + 2 * n.y; w[`water ${d}`] = q.water; w[`dirt ${d}`] = q.dirt; w[`soft ${d}`] = q.soft; w[`patch ${d}`] = q.patch; } return { ...o, ...w }; };
    const most = {}, over = {}; let a = look(1); for (let s = 1 + step; s < L - 1; s += step) { const b = look(s); for (const k in b) most[k] = Math.max(most[k] ?? 0, Math.abs(b[k] - a[k])); a = b; }
    for (let k = 0; k <= Q.laps; k++) { a = look(k * L - 1); for (let s = k * L - 1 + step; s <= k * L + 1; s += step) { const b = look(s); for (const q in b) over[q] = Math.max(over[q] ?? 0, Math.abs(b[q] - a[q])); a = b; } }
    const worst = Object.keys(over).map(k => [k, over[k], most[k]]).filter(([, x, m]) => x > m * 1.02 + 1e-9); ok('the seam is like every other place', !worst.length, worst.slice(0, 6).map(([k, x, m]) => `${k}: ${x.toPrecision(3)} instead of ${m.toPrecision(3)}`).join(', '));
    // the tables have 32 bit numbers: a whole turn in them is right to two ten-millionths
    const p = T.sample(37.3); for (const k of [-1, 1, 4]) { const q = T.sample(37.3 + k * L); ok(`the same place ${k} rounds later`, Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) < 1e-6 && Math.abs(turn(p.heading - q.heading)) < 1e-6 && Math.abs(q.heading - p.heading - k * (T.sample(L - 1e-9).heading - T.sample(0).heading)) < 1e-6 && Math.abs(q.s - 37.3 - k * L) < 1e-9); }
  });

  await part('place', () => {
    // from the world and back, over all rounds: with a hint that is a little wrong, and with none
    let far = 0, at = ''; for (let s = -30; s < Q.finish + 160; s += 1.37) for (const d of [-6.2, -3, 0, 3, 6.2]) { const w = T.toWorld(s, d), q = T.project(w.x, w.y, s + (d > 0 ? 1.8 : -1.8)), e = Math.hypot(q.s - s, q.d - d); if (e > far) { far = e; at = `${s.toFixed(1)}, ${d}`; } } ok('a place finds itself again in every round', far < 1e-5, `${far.toExponential(1)} m at ${at}`);
    let lost = 0; for (let s = 3; s < L - 3; s += 3.1) for (const d of [-6, 0, 6]) { const w = T.toWorld(s, d), q = T.project(w.x, w.y); lost = Math.max(lost, Math.hypot(q.s - s, q.d - d)); } ok('without a hint: the first round', lost < 1e-4, lost.toExponential(1));
    let wrong = 0; for (let k = 0; k < Q.laps; k++) for (let s = 5; s < L; s += 97) { const w = T.toWorld(s, 0), hint = s + k * L + 260, q = T.project(w.x, w.y, hint); if (Math.abs(q.d) > .01 || Math.abs(q.s - hint) > L / 2 + 1) wrong++; } ok('a hint from another part of the road: the round next to it', !wrong, wrong);
    // the car itself drives over the seam: s goes on, nothing jumps
    const g = new Game(T, null, { ...DEFAULT_SETTINGS }); g.counts = false; g.demo(L - 40); let s0 = g.body.s, d0 = g.body.d, jump = 0; for (let k = 0; k < 480 * 5; k++) { g.update(1 / 480); jump = Math.max(jump, Math.abs(g.body.s - s0), Math.abs(g.body.d - d0)); s0 = g.body.s; d0 = g.body.d; } ok('a car drives over the seam', s0 > L + 30 && jump < .25, `${s0.toFixed(0)} m, at most ${jump.toFixed(3)} m in a step`);
  });

  await part('race', () => {
    for (const [level, n] of [['hard', 1], ['medium', 1]]) {
      const F = new Field(T, { seed: 3 }); F.bots(n, level); F.seats[0].racer.equip('arcade'); F.line(1); const r = F.seats[0].racer; for (let k = 0; k < 480 * 400 && r.state !== 'over'; k++) { F.step(); r.events.length = 0; }
      const t = [0, ...r.splits, r.clock], laps = t.slice(1).map((x, i) => x - t[i]), later = laps.slice(1), mean = later.reduce((a, b) => a + b, 0) / later.length; ok(`${level}: a bot drives ${Q.laps} rounds, all but the first take equally long`, r.state === 'over' && r.pen === 0 && laps.length === Q.laps && later.every(x => Math.abs(x / mean - 1) < .015), `${laps.map(x => x.toFixed(2)).join(' ')}, all ${r.clock.toFixed(2)} s, top ${(r.top * 3.6).toFixed(0)} km/h`);
      ok('the first one takes longer, it begins at rest', laps[0] > later[0]); for (let k = 0; k < 480 * 12; k++) F.step(); ok('behind the finish he stops at the side', Math.abs(r.body.speed) < .5 && r.body.s < Q.finish + 100 && Math.abs(r.body.d) > 3 && Math.abs(r.body.d) < 5.5, `${(r.body.s - Q.finish).toFixed(0)} m behind it, ${r.body.d.toFixed(1)}`);
    }
    const P = planOf(T, 'arcade'); let odd = 0; for (let s = Q.start + 120; s < Q.start + L; s += 1) for (let k = 1; k < Q.laps - 1; k++) odd = Math.max(odd, Math.abs(P.speed(s) - P.speed(s + k * L)), Math.abs(P.offset(s) - P.offset(s + k * L)) * 5); ok('the plan is the same in every round', odd < .05, odd.toExponential(1)); ok('and ends behind the finish', P.speed(Q.finish) > 10 && P.speed(Q.finish + 80) === 0);
  });

  await part('cut', () => {
    const race = () => { const F = new Field(T); F.add(); const r = F.seats[0].racer; r.equip('arcade'); F.line(0); const run = n => { for (let k = 0; k < n; k++) F.step(); }; run(4); return { F, r, run, move: (s, d, v = 0) => { r.body.place(s, d, 0, v); } }; };
    // across the grass to another part of the circuit: back to where he left it, with a penalty, and the round is not over
    { const { r, run, move } = race(); r.put(200, 0, 0); run(10); move(210, 9); run(10); const off = r.off; move(700, 0); run(4); ok('whoever cuts through the middle is put back to where he left the road', off && r.body.s < 212 && r.pen === 5 && r.splits.length === 0, `${r.body.s.toFixed(0)} m, +${r.pen}`); }
    { const { r, run, move } = race(); r.put(Q.start + L - 300, 0, 0); run(10); move(Q.start + L - 290, 9); run(10); move(Q.start + L + 3, 9); run(4); const early = r.splits.length; move(Q.start + L + 5, 0); run(4); ok('… and over the line beside the road does not count either', early === 0 && r.splits.length === 0 && r.body.s < Q.start + L - 280, `${r.body.s.toFixed(0)} m`); }
    { const { r, run, move } = race(); r.put(Q.finish - 300, 0, 0); run(10); move(Q.finish - 290, 9); run(10); move(Q.finish + 3, 9); run(4); ok('… nor the finish', r.state === 'race'); }
    { const { r, run } = race(); r.put(Q.start + 6, 0, 0); run(4); r.put(Q.start - 20, 0, 0); run(4); r.put(Q.start + 6, 0, 0); run(4); ok('to and fro over the start line is no round', r.splits.length === 0); }
    { const { r, run, move } = race(); for (let k = 0; k < 3; k++) r.splits.push(0), r.totals.push(0); r.from(Q.finish - 20); r.put(Q.finish - 8, 0, 20); run(480); ok('the honest way it ends', r.state === 'over' && r.clock < 1, r.clock.toFixed(3)); }
    // nobody but the one who is out there: far from the road he does not wait for the end of the race
    { const { r, run, move } = race(); r.put(200, 0, 0); run(4); move(205, 26); run(4); ok('far out he is put back at once', Math.abs(r.body.d) < 6 && r.body.s < 206); }
    // two cars, one a round behind the other: they stand in the same place of the world
    { const F = new Field(T); F.add(); F.bots(1, 'hard'); for (const s of F.seats) s.racer.equip('arcade'); F.line(0); const [a, b] = F.seats.map(s => s.racer); a.put(300, 0, 0); b.put(270 + L, 0, 14); let near = 99, hit = false; for (let k = 0; k < 480 * 6; k++) { F.step(); near = Math.min(near, Math.hypot(a.body.pos[0] - b.body.pos[0], a.body.pos[1] - b.body.pos[1])); hit ||= a.events.some(e => e.type === 'hit' && e.strength > .3); a.events.length = b.events.length = 0; } ok('a bot drives round somebody who is a round behind', b.body.s > 330 + L && near < 6 && !hit, `${near.toFixed(1)} m apart`); }
  });

  await part('notes', () => {
    const N = paceNotes(T), round = k => N.filter(n => n.s0 >= Q.start + k * L && n.s0 < Q.start + (k + 1) * L).map(n => `${Math.round(inRound(Q, n.s0))} ${n.text}`); ok('the co-driver reads every round in the same way', round(0).length > 2 && [1, 2, 3].slice(0, Q.laps - 1).every(k => round(k).join() === round(0).join()), round(0).join(' | ')); ok('and knows a hairpin', N.some(n => n.grade === 1));
    const { x, y, z } = T.points, m = new StageMap(Q, x, y, z, L), a = { x: 0, y: 0, a: 0 }, b = { x: 0, y: 0, a: 0 }; m.at(m.start, a); m.at(m.finish, b); ok('the map is closed, and flat rather than high', Math.hypot(a.x - b.x, a.y - b.y) < .01 && m.w > m.h && !m.splits.length, `${m.w.toFixed(0)} x ${m.h.toFixed(0)} m`); m.at(700, a); m.at(700 + 2 * L, b); ok('a car is on it in every round', Math.hypot(a.x - b.x, a.y - b.y) < .01); let leap = 0; m.at(m.start, a); for (let s = m.start; s < m.start + 2 * L; s += 2) { m.at(s, b); leap = Math.max(leap, Math.hypot(a.x - b.x, a.y - b.y)); Object.assign(a, b); } ok('and never jumps', leap < 3, leap.toFixed(2)); ok('its bends', m.corners.length >= 4, m.corners.map(c => `${c.grade}${c.side < 0 ? 'l' : 'r'} at ${c.apex.toFixed(0)}`).join(' '));
  });
}
console.log(bad ? `${bad} wrong` : 'all fine'); process.exit(bad ? 1 : 0);
