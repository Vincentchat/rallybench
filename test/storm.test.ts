// @ts-nocheck – runs in Node, and the project does without the types of Node
/** The flashes of the thunderstorm (src/render/weather/storm.ts, docs/weather.md, step 9): the same ones again in a replay, thunder later than its flash, nothing that flickers with Lightning: Off, never too many beats for the eyes.
 *    node --experimental-strip-types test/storm.test.ts */
import { STORM } from '../src/render/weather/tuned.ts';
import { SOUND, Thunderhead, flashOf, shine } from '../src/render/weather/storm.ts';

const STORM_NEW = { ...STORM, style: 'new' as const };
let bad = 0, n = 0; const check = (name: string, ok: boolean, more = '') => { n++; if (!ok) bad++; if (!ok) console.log('WRONG ', name, more); };
const M = [1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1], WIND = [12, 5, 0];
/** Drives from `from` to `to` seconds of the drive with a car that turns slowly. Gives for every picture: brightness, direction; and every thunder. */
function drive(from: number, to: number, fps: number, how: 'full' | 'soft' | 'off', began = 100) {
  const s = new Thunderhead(), yaw = (t: number) => .3 * Math.sin(t / 9), seen = new Map<number, [number, number, number]>(), thunder: { at: number; far: number }[] = [];
  for (let i = 0; i <= (to - from) * fps; i++) { const t = from + i / fps; s.step(began + i / fps, STORM_NEW, 1, t, yaw(t), yaw, M, WIND, how); seen.set(Math.round(t * 60), [s.frame[19], Math.atan2(s.frame[12], s.frame[13]), s.frame[22]]); for (const q of s.thunder.splice(0)) thunder.push({ at: t, far: q.far }); }
  return { seen, thunder };
}
const differs = (a: Map<number, [number, number, number]>, b: Map<number, [number, number, number]>) => { let most = 0; for (const [k, p] of b) { const q = a.get(k); if (q) most = Math.max(most, Math.abs(p[0] - q[0]), Math.abs(p[2] - q[2]), p[0] > .02 && q[0] > .02 ? Math.abs(p[1] - q[1]) : 0); } return most; };

const A = drive(0, 120, 60, 'full'), again = drive(0, 120, 60, 'full', 977.3), middle = drive(43, 120, 60, 'full', 5);
check('there are flashes', [...A.seen.values()].filter(q => q[0] > .05).length > 60);
check('a replay shows the same flashes in the same place', differs(A.seen, again.seen) < 1e-6, String(differs(A.seen, again.seen)));
check('also when it is started in the middle', differs(A.seen, middle.seen) < 1e-6, String(differs(A.seen, middle.seen)));
check('thunder sounds the same again', JSON.stringify(A.thunder.map(q => q.far)) === JSON.stringify(again.thunder.map(q => q.far)) && A.thunder.length > 6, `${A.thunder.length}`);
{ const own: number[] = []; for (let k = 0; k < 60; k++) { const f = flashOf(k, STORM_NEW.often, STORM_NEW.bolts); if (f) own.push(f.born + f.far / SOUND); } check('thunder comes as much later as sound needs', A.thunder.every(q => own.some(t => Math.abs(t - q.at) < .03)) && A.thunder.every(q => q.far / SOUND > .9)); }
{ const off = drive(0, 120, 60, 'off'); check('Lightning: Off has no light at all', [...off.seen.values()].every(q => q[0] === 0 && q[2] === 0)); check('but its thunder stays', off.thunder.length === A.thunder.length); }
{ const soft = [...drive(0, 120, 60, 'soft').seen.values()]; let step = 0; for (let i = 1; i < soft.length; i++) step = Math.max(step, Math.abs(soft[i][0] - soft[i - 1][0])); check('Lightning: Soft never jumps', step < .012 && soft.every(q => q[2] === 0), step.toFixed(4)); }
// how often it gets bright within any one second: more than three times is bad for people with photosensitive epilepsy
{ const v = [...A.seen.values()].map(q => q[0]), ups: number[] = []; let low = v[0], high = v[0], up = false; for (let i = 1; i < v.length; i++) { if (!up) { low = Math.min(low, v[i]); if (v[i] > low + .02) { up = true; high = v[i]; ups.push(i); } } else { high = Math.max(high, v[i]); if (v[i] < high - .02) { up = false; low = v[i]; } } } let most = 0; for (let i = 0; i < ups.length; i++) { let k = i; while (k < ups.length && ups[k] - ups[i] < 60) k++; most = Math.max(most, k - i); } check('at most three beats in one second', most <= 3, String(most)); }
{ let worst = 0; for (let k = 0; k < 400; k++) { const f = flashOf(k, 8, .5); if (!f) continue; for (let a = 0; a < 3; a += 1 / 240) { const [all, branches, line] = shine(f, a, 'full'); if (!(all >= 0 && branches >= 0 && line >= 0 && Number.isFinite(all + branches + line))) worst = 1; } } check('no flash has a broken number', worst === 0); }
// F10: the game stands still in the middle of a flash, the air goes on
{ const s = new Thunderhead(), f = [...Array(40).keys()].map(k => flashOf(k, STORM_NEW.often, STORM_NEW.bolts)).find(q => q && q.power > .6)!, at = (i: number) => f.born - .5 + Math.min(i / 60, .55); let first = 0, last = 0; for (let i = 0; i < 60 * 4; i++) { s.step(50 + i / 60, { ...STORM_NEW }, 1, at(i), 0, null, M, WIND, 'full'); const v = s.frame[19]; if (i < 45) first = Math.max(first, v); if (i > 60 * 3.7 && s.bolt === null) last = Math.max(last, v); } check('a flash ends although the drive stands still', first > .05 && last < .01, `${first.toFixed(3)} ${last.toFixed(3)}`); }
console.log(bad ? `${bad} of ${n} wrong` : `${n} of ${n} fine`); process.exit(bad ? 1 : 0);
