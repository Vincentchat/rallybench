/** Best times of this browser and the result as text. */
import { DEFAULT_SETTINGS, carFor, drivingOf, type Driving, type RunResult } from '../types';
import type { Stage } from '../world/stages';
import { clock, delta, speed, type Units } from './format';

/** name, help: missing in lists of the first version */
export interface Entry { time: number; splits: number[]; penalties: number; topSpeed: number; gearbox: 'auto' | 'manual'; date: number; name?: string; help?: number }
const KEY = 'trollvei84.times', MAX = 10;
/** Every stage has lists of its own, and the other cars too, with a name behind that of the stage. (Ultra arcade was called Arcade first.) */
const place = (q: Stage, d: Driving) => KEY + q.key + { normal: '', simulation: '.sim', ultra: '.arcade', arcade: '.arcade3', boost: '.arcade3b' }[d];
export const kindName = (d: Driving) => ({ normal: 'Normal', simulation: 'Simulation', arcade: 'Arcade', boost: 'Arcade + exit boost', ultra: 'Ultra arcade' })[d];
/** The name of a car that players do not have, else nothing. */
export const otherKind = (d: Driving) => d === carFor(DEFAULT_SETTINGS) ? '' : kindName(d);

export function entries(q: Stage, driving: Driving = 'normal'): Entry[] {
  try { const a = JSON.parse(localStorage.getItem(place(q, driving)) ?? '[]'); return Array.isArray(a) ? a.filter(e => Number.isFinite(e?.time) && Array.isArray(e.splits)).sort((x, y) => x.time - y.time).slice(0, MAX) : []; } catch { return []; }
}

export function addEntry(q: Stage, e: Entry, driving: Driving = 'normal') { try { localStorage.setItem(place(q, driving), JSON.stringify([...entries(q, driving), e].sort((x, y) => x.time - y.time).slice(0, MAX))); } catch { /* private window */ } }

export const day = (t: number) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

/** The result as plain text, for the clipboard. */
export function asText(q: Stage, r: RunResult, way: number, units: Units, name = '', place = ''): string {
  const best = r.previousBest !== null ? ` (${r.best ? 'new best, ' : ''}${delta(r.time - r.previousBest)})` : '';
  return [['OPEN RALLY', q.name, `${(way / 1000).toFixed(2)} km`, otherKind(drivingOf(r))].filter(Boolean).join(', '), name && `Driver ${name}`, `Time ${clock(r.time, 2, true)}${best}`, place && `Place ${place}`, r.splits.length ? `Splits ${r.splits.map(t => clock(t, 2, true)).join('  ')}` : '', r.penalties ? `Penalties +${r.penalties.toFixed(0)} s` : '', r.points ? `Points ${Math.round(r.points).toLocaleString('en-GB')}` : '', `Top speed ${speed(r.topSpeed, units)} ${units}`, location.protocol === 'https:' ? location.origin + location.pathname : ''].filter(Boolean).join('\n');
}
