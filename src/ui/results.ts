/** Best times of this browser and the result as text. */
import { drivingOf, type Driving, type RunResult } from '../types';
import { AUTHOR } from './author';
import { clock, delta, speed, type Units } from './format';

/** name, help: missing in lists of the first version */
export interface Entry { time: number; splits: number[]; penalties: number; topSpeed: number; gearbox: 'auto' | 'manual'; date: number; name?: string; help?: number }
const KEY = 'trollvei84.times', MAX = 10;
/** The other cars have lists of their own, and a name behind that of the stage. (Ultra arcade was called Arcade first.) */
const place = (d: Driving) => KEY + { normal: '', simulation: '.sim', ultra: '.arcade', arcade: '.arcade2', boost: '.arcade2b' }[d];
export const kind = (d: Driving) => ({ normal: '', simulation: ', simulation', arcade: ', arcade', boost: ', arcade + boost', ultra: ', ultra arcade' })[d];
/** as the menu says it; the normal mode says nothing */
export const modeName = (d: Driving) => ({ normal: '', simulation: 'Simulation', arcade: 'Arcade', boost: 'Arcade, exit boost', ultra: 'Ultra arcade' })[d];

export function entries(driving: Driving = 'normal'): Entry[] {
  try { const a = JSON.parse(localStorage.getItem(place(driving)) ?? '[]'); return Array.isArray(a) ? a.filter(e => Number.isFinite(e?.time) && Array.isArray(e.splits)).sort((x, y) => x.time - y.time).slice(0, MAX) : []; } catch { return []; }
}

export function addEntry(e: Entry, driving: Driving = 'normal') { try { localStorage.setItem(place(driving), JSON.stringify([...entries(driving), e].sort((x, y) => x.time - y.time).slice(0, MAX))); } catch { /* private window */ } }

export const day = (t: number) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

/** The time card as plain text, for the clipboard. */
export function asText(r: RunResult, way: number, units: Units, name = ''): string {
  const best = r.previousBest !== null ? ` (${r.best ? 'new best, ' : ''}${delta(r.time - r.previousBest)})` : '';
  return [`TROLLVEI 84, SS7, ${(way / 1000).toFixed(2)} km${kind(drivingOf(r))}`, name && `Driver ${name}`, `Time ${clock(r.time, 2, true)}${best}`, r.splits.length ? `Splits ${r.splits.map(t => clock(t, 2, true)).join('  ')}` : '', r.penalties ? `Penalties +${r.penalties.toFixed(0)} s` : '', r.points ? `Points ${Math.round(r.points).toLocaleString('en-GB')}` : '', `Top speed ${speed(r.topSpeed, units)} ${units}`, `Made by ${AUTHOR.name}`, location.protocol === 'https:' ? location.origin + location.pathname : ''].filter(Boolean).join('\n');
}
