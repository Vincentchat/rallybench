/** Where a run stands in the table of the world. */
import { TOP, placeOf, type Board } from '../net/rules';

/** 5310 → "5,310" */
export const count = (n: number) => n.toLocaleString('en-GB');

/** first, next: seconds behind the best run and behind the one in front; top: the next one is the last of the printed table, not the neighbour. */
export interface Standing { place: number; of: number; first: number; next: { place: number; behind: number; top: boolean } | null }
export function standing(b: Board, time: number, tag: string): Standing {
  const place = placeOf(b, time, tag), others = b.top.filter(l => l.tag !== tag), far = place > TOP + 1, l = far ? b.top[TOP - 1] : others.filter(o => o.time <= time).at(-1) ?? others[0]; return { place, of: Math.max(b.n, place), first: place > 1 ? (time - b.top[0].time) / 1000 : 0, next: l ? { place: far ? TOP : place > 1 ? place - 1 : 2, behind: (time - l.time) / 1000, top: far } : null };
}
