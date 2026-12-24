/**
 * Races: which stages, against whom, how good they are, and who has won. As in a real rally everybody drives alone and the clock decides, so a rival is a list of times and costs nothing while somebody drives.
 *
 * A rival needs as long as the plan of the computer driver (src/physics/ai.ts) for the same stage and the same car, times a number for how good he is: no table of times has to be kept, a new stage has rivals by itself.
 * The same seed gives the same times: whoever drives a stage again meets the same field. No DOM in here, test: test/race.test.ts.
 */
import type { Driving } from '../types.ts';
import type { Plan } from '../physics/ai.ts';
import type { Stage } from '../world/stages.ts';

export type RaceMode = 'time' | 'single' | 'cup';
export type Level = 'easy' | 'medium' | 'hard' | 'expert';
/** The best and the last one of the field, as shares of the plan. People made of code need 1.04 in arcade when they brake into the bends, 1.1 as beginners, 1.2 flat out (docs/arcade.md). */
export const LEVELS: Readonly<Record<Level, { name: string; best: number; last: number }>> = {
  easy: { name: 'Easy', best: 1.17, last: 1.42 }, medium: { name: 'Medium', best: 1.09, last: 1.28 }, hard: { name: 'Hard', best: 1.045, last: 1.17 }, expert: { name: 'Expert', best: 1.005, last: 1.1 },
};
/** The plan of the two calm cars leaves more to a good driver than those of the arcade modes. */
const LEFT: Readonly<Record<Driving, number>> = { normal: .95, simulation: .98, arcade: 1, boost: .98, ultra: .97 };
const NAMES = ['Haldor', 'Kaisa', 'Birk', 'Tilda', 'Runa', 'Odd', 'Signe', 'Einar', 'Liv', 'Torvald', 'Maren'];
export const MOST = NAMES.length;

/** What the computer driver would need: at the three splits and at the finish, seconds. */
export interface Par { splits: number[]; time: number }
export function parOf(plan: Plan, q: Stage): Par {
  const marks = [...q.splits.map(k => k * q.length), q.finish], out: number[] = []; let t = 0, v = 0;
  for (let s = q.start; s < q.finish; s++) { v = Math.min(plan.speed(s + .5), Math.sqrt(v * v + 10)); t += 1 / Math.max(v, .5); while (out.length < marks.length && s + 1 >= marks[out.length]) out.push(t); }
  while (out.length < 4) out.push(t); return { splits: out.slice(0, 3), time: out[3] };
}

export interface Race {
  readonly mode: RaceMode; readonly name: string; readonly stages: readonly Stage[]; readonly level: Level; /** how many there are beside the player */ readonly rivals: number; readonly seed: number;
  /** the stage that is driven now */ at: number;
  /** what the player and the rivals needed on every stage that is over; a stage that is driven again counts anew */ readonly done: { you: number; field: number[] }[];
}
export const newRace = (mode: RaceMode, name: string, stages: readonly Stage[], rivals = 0, level: Level = 'medium', seed = (Math.random() * 2 ** 31) | 0): Race => ({ mode, name, stages, level, rivals: mode === 'time' ? 0 : Math.min(MOST, Math.max(0, rivals)), seed, at: 0, done: [] });

/** 0 … 1 out of whole numbers. */
function roll(...n: number[]): number { let h = 2166136261; for (const x of n) { h = Math.imul(h ^ x, 16777619); h ^= h >>> 13; h = Math.imul(h, 1540483477); h ^= h >>> 15; } return (h >>> 0) / 2 ** 32; }
/** Another order of the names in every race. */
export function namesOf(r: Race): string[] { const a = NAMES.map((n, i) => [roll(r.seed, i, 7), n] as const).sort((x, y) => x[0] - y[0]); return a.slice(0, r.rivals).map(x => x[1]); }

/** Times of all rivals on the stage that is driven now: at the splits and at the finish. */
export function field(r: Race, par: Par, driving: Driving): Par[] {
  const L = LEVELS[r.level], k = LEFT[driving];
  return Array.from({ length: r.rivals }, (_, i) => {
    const place = r.rivals > 1 ? i / (r.rivals - 1) : .3, luck = (n: number) => (roll(r.seed, r.at, i, n) - .5) * .03, much = k * (L.best + (L.last - L.best) * place + luck(0)), cut = (t: number) => Math.floor(t * 1000) / 1000;
    return { splits: par.splits.map((t, n) => cut(t * (much + luck(n + 1) * .6))), time: cut(par.time * much) };
  });
}

export interface Line { place: number; name: string; you: boolean; time: number }
const table = (rows: { name: string; you: boolean; time: number }[]): Line[] => rows.sort((a, b) => a.time - b.time || Number(b.you) - Number(a.you)).map((x, i) => ({ place: i + 1, ...x }));
/** Writes down the stage that has just been driven. */
export function finish(r: Race, you: number, others: Par[]) { r.done[r.at] = { you, field: others.map(q => q.time) }; }
/** Who stands where on stage n, and after all stages so far. */
export function standOf(r: Race, n = r.at): Line[] { const d = r.done[n], names = namesOf(r); return d ? table([{ name: 'You', you: true, time: d.you }, ...d.field.map((time, i) => ({ name: names[i], you: false, time }))]) : []; }
export function totals(r: Race): Line[] { const d = r.done.filter(Boolean), sum = (f: (q: Race['done'][number]) => number) => d.reduce((t, q) => t + f(q), 0); return d.length ? table([{ name: 'You', you: true, time: sum(q => q.you) }, ...namesOf(r).map((name, i) => ({ name, you: false, time: sum(q => q.field[i]) }))]) : []; }
export const last = (r: Race) => r.at >= r.stages.length - 1;
/** Place at a split, 1 = in front. */
export const placeAt = (others: Par[], split: number, time: number) => 1 + others.filter(q => q.splits[split] < time).length;
/** 1st, 2nd, 3rd, 4th … */
export const nth = (n: number) => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
