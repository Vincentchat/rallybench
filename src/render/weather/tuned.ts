/** Wind and rain as they were chosen in the F10 menu (src/dev/weather.ts). "Save to game" writes them into tuned.json beside this file, and from then on every player has them.
 *
 *  Every kind of weather has two styles: "now" is the one that the game had first, F10 calls it Old; "new" came on 26 December 2026. New wind and new rain are the usual ones; a thunderstorm comes only when the weather is one. Nothing of the new one runs as long as the old one is chosen. Plain TypeScript, no DOM. */
import saved from './tuned.json' with { type: 'json' };

export type Style = 'now' | 'new';
export interface Wind {
  /** now = a breath of 1.5 m/s, the wind of the film; new = the wind of all numbers below */
  readonly style: Style;
  /** mean, m/s, 10 m above the ground; where it blows to, degrees from north, clockwise */
  readonly speed: number; readonly to: number;
  /** strength of the gusts, 1 = as measured outside; their length, m; seconds between two of them */
  readonly gusts: number; readonly length: number; readonly pause: number;
  /** how far things move, 1 = as in the videos: grass and ferns lie down, whole trees swing, branches, leaves and blades tremble */
  readonly lean: number; readonly trees: number; readonly branches: number; readonly leaves: number;
  /** what it does to the water of the new rain on road, shoulders and ditches, and to the splashes: ripples, low waves, the film is dragged along */
  readonly water: number;
}
export interface Rain {
  /** now = the rain that the game has always had; new = the rain of all numbers below. It falls when it rains on the stage */
  readonly style: Style;
  /** mm in an hour when it rains with all its might: 2 drizzle, 10 rain, 25 heavy, 50 pouring, 100 cloudburst, the strongest there is */
  readonly amount: number;
  /** all the others: 1 = as chosen for this amount, 0 = none of it. Size of the drops; how many of them near the camera; layers of streaks behind those */
  readonly size: number; readonly drops: number; readonly sheets: number;
  /** thickness of the rain far away, how much of the light the clouds take away, how uneven the rain is from place to place */
  readonly veil: number; readonly dark: number; readonly curtains: number;
  /** what drops do where they hit: how many of them splash, how large, how long */
  readonly splashes: number; readonly splash: number; readonly life: number;
  /** rings and flicks in the water on the road, how much water stands and runs there, the mist of tiny drops just above it */
  readonly rings: number; readonly water: number; readonly mist: number;
  /** water that runs off the road: runnels on the shoulders, what flows and stands in the ditches, puddles in the wood */
  readonly beside: number;
  /** big slow drops below trees and from the edges of the car; what the wheels throw up */
  readonly drips: number; readonly spray: number;
}
export interface Storm {
  /** now = no thunderstorm, as it has always been; new = the storm of all numbers below. It comes with the rain, whichever of the two that is */
  readonly style: Style;
  /** all of them: 1 = as chosen, 0 = none of it. How much darker the day gets; how fast the clouds run; rain that hangs from far clouds; light below the clouds at the horizon */
  readonly dark: number; readonly clouds: number; readonly shafts: number; readonly gap: number;
  /** flashes a minute; how bright; share of them that show a bolt, 0 … 1 */
  readonly often: number; readonly flash: number; readonly bolts: number;
  /** loudness of the thunder; leaves and twigs in the air; a faint white spray that gusts carry over the road, painted: 0 = none, and then one sees the wind only in the water itself (Wind.water) */
  readonly thunder: number; readonly leaves: number; readonly gusts: number;
}
export interface Weathers { wind: Wind; rain: Rain; storm: Storm }

export const WIND: Wind = { style: 'new', speed: 5, to: 70, gusts: 1, length: 40, pause: 6, lean: 1, trees: 1, branches: 1, leaves: 1, water: 1 };
export const RAIN: Rain = { style: 'new', amount: 50, size: 1, drops: 1, sheets: 1, veil: 1, dark: 1, curtains: 1, splashes: 1, splash: 1, life: 1, rings: 1, water: 1, mist: 1, beside: 1, drips: 1, spray: 1 };
export const STORM: Storm = { style: 'now', dark: 1, clouds: 1, shafts: 1, gap: 1, often: 8, flash: 1, bolts: .5, thunder: 1, leaves: 1, gusts: 0 };

export type SavedWeathers = { wind?: Partial<Wind>; rain?: Partial<Rain>; storm?: Partial<Storm> };
export const read = (q: SavedWeathers): Weathers => ({ wind: { ...WIND, ...q.wind }, rain: { ...RAIN, ...q.rain }, storm: { ...STORM, ...q.storm } });
/** As it goes into the file: only what differs from the numbers above. */
export function write(w: Weathers): SavedWeathers {
  const less = (o: any, base: any) => Object.fromEntries(Object.entries(o).filter(([k, v]) => v !== base[k]).map(([k, v]) => [k, typeof v === 'number' ? Number(v.toFixed(3)) : v])), out: any = { wind: less(w.wind, WIND), rain: less(w.rain, RAIN), storm: less(w.storm, STORM) };
  for (const k in out) if (!Object.keys(out[k]).length) delete out[k]; return out;
}

/** What the game shows now. The menu changes it. */
export const WEATHER: Weathers = read(saved as SavedWeathers);
export const WEATHER_SAVED: Readonly<Weathers> = read(saved as SavedWeathers);
/** What belongs together in the weather "Thunderstorm" of the menu (src/game/stage.ts): a gale, a cloudburst, and the storm above them. Whoever moves wind or rain in F10 meanwhile gets those numbers instead (weatherMoved). */
export const THUNDERSTORM: Readonly<Weathers> = { wind: { ...WEATHER.wind, style: 'new', speed: 17 }, rain: { ...WEATHER.rain, style: 'new', amount: 100 }, storm: { ...WEATHER.storm, style: 'new' } };
const KEYS = { wind: Object.keys(WIND), rain: Object.keys(RAIN) };
/** Is it another one than the saved one? Asked in every picture. */
export function weatherMoved(k: 'wind' | 'rain'): boolean { const a = WEATHER[k] as any, b = WEATHER_SAVED[k] as any; if (a === b) return false; for (const q of KEYS[k]) if (a[q] !== b[q]) return true; return false; }
export const keepWeather = () => { Object.assign(WEATHER_SAVED, read(structuredClone(write(WEATHER)))); };
export const putWeatherBack = () => { Object.assign(WEATHER, read(structuredClone(write(WEATHER_SAVED)))); };
export const weatherUnsaved = () => JSON.stringify(write(WEATHER)) !== JSON.stringify(write(WEATHER_SAVED));

/** A word in the address, for tests and pictures: wind=now, wind=new, or a speed in m/s, which means the new one. */
export function windOf(word: string | null): Partial<Wind> | null {
  if (word === 'now' || word === 'new') return { style: word }; const v = word ? Number(word) : NaN; return Number.isFinite(v) && v >= 0 && v <= 40 ? { style: 'new', speed: v } : null;
}
/** downpour=now, downpour=new, or an amount in mm an hour, which means the new one. (rain= is something else: how much of it falls on this stage, 0 … 1.) */
export function rainOf(word: string | null): Partial<Rain> | null {
  if (word === 'now' || word === 'new') return { style: word }; const v = word ? Number(word) : NaN; return Number.isFinite(v) && v >= 0 && v <= 100 ? { style: 'new', amount: v } : null;
}
/** storm=now, storm=new, storm=white (the new one with the faint white spray over the road), or flashes a minute, which means the new one. */
export function stormOf(word: string | null): Partial<Storm> | null {
  if (word === 'white') return { style: 'new', gusts: 1 }; if (word === 'now' || word === 'new') return { style: word }; const v = word ? Number(word) : NaN; return Number.isFinite(v) && v >= 0 && v <= 12 ? { style: 'new', often: v } : null;
}
