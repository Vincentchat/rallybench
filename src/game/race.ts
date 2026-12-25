/**
 * Races: which stages, against whom, how good they are, who stands where at the start, and who has won. The rivals drive on the road with the player (field.ts), and their times come from there; in a cup the times of all stages are added up.
 *
 * The same seed gives the same rivals: whoever drives a stage again meets the same field. No DOM in here, test: test/race.test.ts.
 */
import type { Stage } from '../world/stages.ts';

export type RaceMode = 'time' | 'single' | 'cup';
export type Level = 'easy' | 'medium' | 'hard' | 'expert';
/** The best and the last one of the field, as shares of the plan. People made of code need 1.04 in arcade when they brake into the bends, 1.1 as beginners, 1.2 flat out (docs/arcade.md). */
export const LEVELS: Readonly<Record<Level, { name: string; best: number; last: number }>> = {
  easy: { name: 'Easy', best: 1.17, last: 1.42 }, medium: { name: 'Medium', best: 1.09, last: 1.28 }, hard: { name: 'Hard', best: 1.045, last: 1.17 }, expert: { name: 'Expert', best: 1.005, last: 1.1 },
};
const NAMES = ['Haldor', 'Kaisa', 'Birk', 'Tilda', 'Runa', 'Odd', 'Signe', 'Einar', 'Liv', 'Torvald', 'Maren'];
/** So many of them at most, beside the player. */
export const MOST = 7;

export interface Race {
  readonly mode: RaceMode; readonly name: string; readonly stages: readonly Stage[]; readonly level: Level; /** how many there are beside the player */ readonly rivals: number; readonly seed: number;
  /** the stage that is driven now */ at: number;
  /** what the player and the rivals needed on every stage that is over; a stage that is driven again counts anew */ readonly done: { you: number; field: number[]; /** who was still on the way: his time is only a guess */ away?: boolean[] }[];
}
export const newRace = (mode: RaceMode, name: string, stages: readonly Stage[], rivals = 0, level: Level = 'medium', seed = (Math.random() * 2 ** 31) | 0): Race => ({ mode, name, stages, level, rivals: mode === 'time' ? 0 : Math.min(MOST, Math.max(0, rivals)), seed, at: 0, done: [] });

/** 0 … 1 out of whole numbers. */
export function roll(...n: number[]): number { let h = 2166136261; for (const x of n) { h = Math.imul(h ^ x, 16777619); h ^= h >>> 13; h = Math.imul(h, 1540483477); h ^= h >>> 15; } return (h >>> 0) / 2 ** 32; }
/** Another order of the names in every race. */
export function namesOf(r: Race): string[] { const a = NAMES.map((n, i) => [roll(r.seed, i, 7), n] as const).sort((x, y) => x[0] - y[0]); return a.slice(0, r.rivals).map(x => x[1]); }

/** Who stands where at the start of the stage that is driven now, the first ones in front; numbers of the seats, 0 = the player. In the first race he is the last one, later in a cup they stand as they are in it. */
export function gridOf(r: Race): number[] {
  const n = r.rivals + 1, sum = (i: number) => { let t = 0; for (const d of r.done.slice(0, r.at)) if (d) t += i ? d.field[i - 1] : d.you; return t; };
  return Array.from({ length: n }, (_, k) => (k + 1) % n).map(i => ({ i, t: sum(i) })).sort((a, b) => a.t - b.t || (a.t ? Number(!b.i) - Number(!a.i) : 0)).map(x => x.i);
}

export interface Line { place: number; name: string; you: boolean; /** his seat in the race, and so his car: src/game/liveries.ts */ seat: number; time: number; /** still on the way, the time is only a guess */ away?: boolean }
const table = (rows: Omit<Line, 'place'>[]): Line[] => rows.sort((a, b) => a.time - b.time || Number(b.you) - Number(a.you)).map((x, i) => ({ place: i + 1, ...x }));
/** Writes down the stage that has just been driven. */
export function finish(r: Race, you: number, others: { time: number; away?: boolean }[]) { r.done[r.at] = { you, field: others.map(q => q.time), away: others.map(q => !!q.away) }; }
/** Who stands where on stage n, and after all stages so far. */
export function standOf(r: Race, n = r.at): Line[] { const d = r.done[n], names = namesOf(r); return d ? table([{ name: 'You', you: true, seat: 0, time: d.you }, ...d.field.map((time, i) => ({ name: names[i], you: false, seat: i + 1, time, away: d.away?.[i] }))]) : []; }
export function totals(r: Race): Line[] { const d = r.done.filter(Boolean), sum = (f: (q: Race['done'][number]) => number) => d.reduce((t, q) => t + f(q), 0); return d.length ? table([{ name: 'You', you: true, seat: 0, time: sum(q => q.you) }, ...namesOf(r).map((name, i) => ({ name, you: false, seat: i + 1, time: sum(q => q.field[i]), away: d.at(-1)!.away?.[i] }))]) : []; }
export const last = (r: Race) => r.at >= r.stages.length - 1;
/** 1st, 2nd, 3rd, 4th … */
export const nth = (n: number) => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
