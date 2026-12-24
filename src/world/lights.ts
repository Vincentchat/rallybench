/** Light sets: other times of the day than the evening that every stage has. docs/light.md explains the whole.
 *
 *  A stage always has two lights: the closed sky (clouds, rain, fog) and a bright one that shines as far as `weather.sun` lets it. The bright one is the evening of the film; a light set takes its place. So all weathers go with every set.
 *  A set is these numbers and a small folder of the stage, public/assets/STAGE/SET/, which `npm run stage STAGE SET` bakes: what the sun reaches, and the soft light that sky, leaves and ground give under it.
 *  Shaders know no set by its name, they only get the numbers (AmbientParams in ambient.wgsl). A new time of the day is therefore a new entry here, and a bake.
 *
 *  Plain TypeScript: the builder reads the same numbers in Node. */
import type { FilmLook } from '../render/post/looks.ts';

type RGB = readonly [r: number, g: number, b: number];

export interface Light {
  /** for the menu */
  readonly name: string;

  // ---- these are baked in: whoever changes one of them has to bake the set again
  /** Where the sun stands, degrees: 0 = north, 90 = east, 180 = south; height above the horizon. */
  readonly azimuth: number; readonly elevation: number;
  /** half the width of its disc in degrees: .27 in truth, more = softer shadows */
  readonly disc: number;
  /** its light on a plate that faces it (irradiance, film units) */
  readonly sun: RGB;
  readonly sky: {
    /** overhead; at the horizon away from the sun and below it. low: how quickly the one becomes the other, side: how narrow the sunny part of the horizon is */
    readonly zenith: RGB; readonly horizon: RGB; readonly sunny: RGB; readonly low: number; readonly side: number;
    /** glow around the sun, wide and narrow: colour and exponent of the cosine */
    readonly glow: RGB; readonly glowPower: number; readonly near: RGB; readonly nearPower: number;
    /** Clouds: colour of thin edges and of thick bellies. The picture is that of the evening, whose sky is nearly closed. They begin where it has the density cover[0] and are closed where it has cover[1]. If the first number is the greater one, the gaps of the evening become the clouds: few and torn, a fair sky. */
    readonly lit: RGB; readonly belly: RGB; readonly cover: readonly [from: number, to: number];
  };

  // ---- these can be changed at any time
  /** the disc as the camera sees it */
  readonly face: RGB;
  /** Colour of the haze, and what it adds towards the sun. thick: 1 = as dense as in the film; mist: banks of mist on the meadows, 0 … 1. */
  readonly haze: { readonly color: RGB; readonly sunny: RGB; readonly thick: number; readonly mist: number };
  /** Stops by which plants and land are darker than the film paints them in its first shots; share of the sun's mirror image that the wet road loses; how much more small plants pass the sun on to each other. */
  readonly tone: number; readonly glitter: number; readonly carpet: number;
  /** how dry the road looks, 0 = as wet as it was made. Only for the eyes. */
  readonly dry: number;
  /** What is different on the film (src/render/post/looks.ts) while the sun shines: from outside, and at the wheel. */
  readonly look: { readonly outside: Partial<FilmLook>; readonly inside: Partial<FilmLook> };
}

export const LIGHTS = {
  /** An afternoon in summer. The sun stands high enough to reach the road through the wood, and low enough for the shadows of the trees to lie across it. */
  day: {
    name: 'Day', azimuth: 232, elevation: 42, disc: .35, sun: [4.1, 3.8, 3.3],
    sky: { zenith: [.034, .076, .188], horizon: [.145, .215, .32], sunny: [.24, .28, .34], low: 4, side: 3, glow: [.05, .05, .045], glowPower: 8, near: [.40, .38, .33], nearPower: 90, lit: [.74, .74, .74], belly: [.44, .47, .52], cover: [.93, .62] },
    face: [34, 32, 28], haze: { color: [.30, .37, .46], sunny: [.10, .095, .08], thick: .55, mist: 0 }, tone: .3, glitter: .5, carpet: 1.2, dry: .8,
    look: { outside: { contrast: 1.48, open: .28, temp: .03 }, inside: { contrast: 1.75, open: .12, temp: .04 } },
  },
} as const satisfies Readonly<Record<string, Light>>;
export type LightId = keyof typeof LIGHTS;
export const lightOf = (id: LightId | null | undefined): Light | null => id ? LIGHTS[id] : null;
/** null = no set has this name */
export const lightId = (id: unknown): LightId | null => typeof id === 'string' && Object.hasOwn(LIGHTS, id) ? id as LightId : null;

/** Unit vector to the sun: x = east, y = north, z = up. */
export function towards(azimuth: number, elevation: number): [number, number, number] { const a = azimuth * Math.PI / 180, e = elevation * Math.PI / 180; return [Math.sin(a) * Math.cos(e), Math.cos(a) * Math.cos(e), Math.sin(e)]; }

/** What the evening of the film has in the places of a set. Its sky is a formula of its own (evening_sky in ambient.wgsl). */
const EVENING = { tone: .585, glitter: .86, carpet: 1.5, dry: 0, haze: { color: [.2728, .2376, .2068], sunny: [.45, .279, .135], thick: 1, mist: 1 } } as const;
/** Rows of AmbientParams behind those of the stage: what the bright light of a stage is like. */
export const LIGHT_ROWS = 12;
export function lightRows(q: Light | null): number[] {
  const e = q ?? EVENING, s = q?.sky, none = [0, 0, 0];
  return [-e.tone, e.glitter, e.carpet, q ? 1 : 0, ...e.haze.color, e.haze.thick, ...e.haze.sunny, e.haze.mist, e.dry, 0, 0, 0,
    ...s?.zenith ?? none, s?.low ?? 0, ...s?.horizon ?? none, s?.side ?? 0, ...s?.sunny ?? none, 0, ...s?.glow ?? none, s?.glowPower ?? 0, ...s?.near ?? none, s?.nearPower ?? 0, ...s?.lit ?? none, s?.cover[0] ?? 0, ...s?.belly ?? none, s?.cover[1] ?? 0, ...q?.face ?? none, q?.disc ?? 0];
}
