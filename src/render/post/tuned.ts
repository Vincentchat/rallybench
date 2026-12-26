/** What was tuned by eye in the F10 menu (src/dev/effects.ts): the picture of every light set, from outside and at the wheel, and the lens. "Save" writes it into tuned.json beside this file, and from then on every player sees it so.
 *
 *  The numbers of the looks (looks.ts, lights.ts) stay what they are; here stands only by how much they were moved. So a change of the evening goes with it in the rain and against the low sun too. Plain TypeScript, no DOM. */
import type { FilmLook } from './looks.ts';
import saved from './tuned.json' with { type: 'json' };

/** film = the table that was fitted to the film; the others are there to compare with. */
export type Curve = 'film' | 'agx' | 'punchy' | 'neutral' | 'uchimura' | 'aces';
export const CURVES: readonly Curve[] = ['film', 'agx', 'punchy', 'neutral', 'uchimura', 'aces'];
/** Colour of a part of the brightness: place on the colour wheel (x to the right, y up, length up to 1; red is up, green down to the right, blue down to the left), light in stops, contrast, saturation. */
export interface Zone { readonly x: number; readonly y: number; readonly light: number; readonly contrast: number; readonly sat: number }
export interface Grade {
  readonly curve: Curve;
  readonly all: Zone; readonly dark: Zone; readonly mid: Zone; readonly bright: Zone;
  /** in stops from middle grey: where the shadows end and where the highlights begin */
  readonly darkTo: number; readonly brightFrom: number;
  /** what black and white become on the screen, 0 … 1 */
  readonly black: number; readonly white: number;
  /** a table of another program (cube.ts): its file in assets/grade/luts, '' = none, and how much of it */
  readonly lut: string; readonly lutMix: number;
}
export interface Focus {
  /** f-number of the lens: the smaller, the softer is what is out of focus */
  readonly stop: number;
  /** auto = the car, and what is in the middle at the wheel or when the free camera turns away from the car; middle = always the middle; hand = `at` metres */
  readonly aim: 'auto' | 'middle' | 'hand'; readonly at: number;
  /** seconds until the focus is where it should be; only for the middle */
  readonly pull: number;
  /** widest blur in percent of the picture height */
  readonly most: number;
  /** shape of the discs of light: blades of the iris (below 5 = round), how much the corners cut them, how much taller than wide */
  readonly blades: number; readonly cat: number; readonly oval: number;
  /** "Enabled" in the F10 menu: also while somebody drives; else only in replays, at the finish and in the menu. F8 and F10 show what the game shows at that moment */
  readonly always: boolean;
  /** the own car is always sharp, whatever the lens is focused on; F10 offers it for the hood view */
  readonly sharp: boolean;
}
/** By how much contact shadows and ambient occlusion differ from the light set. */
export interface ShadeMoved { readonly contact?: number; readonly ao?: number }
/** Which model a kind of thing beside the road is drawn with: true = the second one (nearby.ts), false = the first one. */
export interface Models { readonly stones: boolean; /** single logs, stumps, sticks */ readonly logs: boolean; /** logs in stacks */ readonly timber: boolean; readonly leaves: boolean; readonly ferns: boolean; /** bark of the trees with its own roughness and hollows */ readonly bark: boolean; /** the grasses and clovers of the summer; false = our own grass alone */ readonly meadow: boolean; /** the flowers among them */ readonly flowers: boolean; /** lighter spruces and pines in summer */ readonly needles: boolean; /** it gets dark deep in the grass */ readonly depth: boolean; /** behind the last plants of the meadow the ground looks like grass */ readonly afar: boolean }
/** The grass of the summer (wgsl/sward.wgsl). */
export interface Grass { /** how dark it gets inside, 1 = as worked out: much too dark for Vincent's eye */ readonly shade: number; /** metres up to which the low plants of the meadow are drawn; the high ones go half as far again */ readonly reach: number; /** how much of the ground behind them it covers, 1 = as worked out */ readonly afar: number }
export interface Tuned { look: Record<string, Partial<FilmLook>>; grade: Record<string, Grade>; shade: Record<string, ShadeMoved>; /** every view but the one over the hood */ focus: Focus; /** the view over the hood */ hood: Focus; models: Models; grass: Grass }

export const PLAIN: Zone = { x: 0, y: 0, light: 0, contrast: 1, sat: 1 };
export const NEUTRAL: Grade = { curve: 'film', all: PLAIN, dark: PLAIN, mid: PLAIN, bright: PLAIN, darkTo: -1, brightFrom: 1, black: 0, white: 1, lut: '', lutMix: 1 };
export const LENS: Focus = { stop: 2, aim: 'auto', at: 8, pull: .35, most: 6, blades: 0, cat: .5, oval: 1, always: false, sharp: false };
/** The view over the hood has a lens of its own, also while somebody drives. */
export const HOOD: Focus = { ...LENS, stop: 3.2, aim: 'hand', at: 5, always: true };

export const SECOND: Models = { stones: true, logs: true, timber: true, leaves: true, ferns: true, bark: true, meadow: true, flowers: true, needles: true, depth: true, afar: true }, FIRST: Models = { stones: false, logs: false, timber: false, leaves: false, ferns: false, bark: false, meadow: false, flowers: false, needles: false, depth: false, afar: false };
export const GRASS: Grass = { shade: .2, reach: 62, afar: 1 };
/** The word grass= in the address: shade:0,reach:30,afar:.5, whatever F10 says. */
export function grassOf(word: string | null): Partial<Grass> | null { if (!word) return null; const q = word.split(/[,+ ]/).map(p => p.split(':')).filter(([k, v]) => k in GRASS && v && Number(v) >= 0).map(([k, v]) => [k, Math.min(Number(v), k === 'reach' ? 200 : 4)]); return q.length ? Object.fromEntries(q) : null; }

/** Whose picture it is: the light set, and from where. */
export const placeOf = (light: string | null | undefined, inside: boolean) => `${light ?? 'evening'} ${inside ? 'cockpit' : 'outside'}`;

type Saved = { look?: Tuned['look']; grade?: Record<string, Partial<Grade>>; shade?: Tuned['shade']; focus?: Partial<Focus>; hood?: Partial<Focus>; models?: Partial<Models>; grass?: Partial<Grass> };
const zone = (z?: Partial<Zone>): Zone => z ? { ...PLAIN, ...z } : PLAIN;
export const read = (q: Saved): Tuned => ({ look: structuredClone(q.look ?? {}), shade: structuredClone(q.shade ?? {}), focus: { ...LENS, ...q.focus }, hood: { ...HOOD, ...q.hood }, models: { ...SECOND, ...q.models }, grass: { ...GRASS, ...q.grass }, grade: Object.fromEntries(Object.entries(q.grade ?? {}).map(([k, g]) => [k, { ...NEUTRAL, ...g, all: zone(g.all), dark: zone(g.dark), mid: zone(g.mid), bright: zone(g.bright) }])) });

/** Only what differs from `base`, numbers short. */
const less = (o: any, base: any): any => { const out: any = {}; for (const k in o) { const v = o[k], b = base?.[k]; if (v && typeof v === 'object') { const q = less(v, b); if (Object.keys(q).length) out[k] = q; } else if (v !== b) out[k] = typeof v === 'number' ? Number(v.toFixed(4)) : v; } return out; };
/** As it goes into the file. */
export function write(t: Tuned): Saved {
  const each = (o: Record<string, any>, base: any) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, less(v, base)]).filter(([, v]) => Object.keys(v).length).sort(([a], [b]) => a < b ? -1 : 1)), out: any = { look: each(t.look, null), grade: each(t.grade, NEUTRAL), shade: each(t.shade, null), focus: less(t.focus, LENS), hood: less(t.hood, HOOD), models: less(t.models, SECOND), grass: less(t.grass, GRASS) };
  for (const k in out) if (!Object.keys(out[k]).length) delete out[k]; return out;
}
/** What is shown now has been written into the file. */
export function keep() { Object.assign(SAVED, read(structuredClone(write(TUNED)))); }
/** Everything as it was saved last. */
export function putBack() { Object.assign(TUNED, read(structuredClone(write(SAVED)))); }
export const unsaved = () => JSON.stringify(write(TUNED)) !== JSON.stringify(write(SAVED));
export const sameGrade = (a: Grade, b: Grade) => a === b || JSON.stringify(a) === JSON.stringify(b);

/** What the game shows now. The menu changes it. */
export const TUNED: Tuned = read(saved as Saved);
export const SAVED: Readonly<Tuned> = read(saved as Saved);
/** Nothing tuned at all, to compare with. */
export const BARE: Readonly<Tuned> = read({});

/** Place on the wheel and light of a zone as stops for red, green, blue. */
export function tintOf(z: Zone): [number, number, number] { const g = Math.sqrt(3) / 2; return [z.light + z.y, z.light - z.y / 2 + g * z.x, z.light - z.y / 2 - g * z.x]; }
