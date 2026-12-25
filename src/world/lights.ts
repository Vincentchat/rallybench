/** Light sets: other times of the day than the evening that every stage has. docs/light.md explains the whole.
 *
 *  A stage always has two lights: the closed sky (clouds, rain, fog) and a bright one that shines as far as `weather.sun` lets it. The bright one is the evening of the film; a light set takes its place. So all weathers go with every set.
 *  A set is these numbers and a small folder of the stage, public/assets/STAGE/SET/, which `npm run stage STAGE SET` bakes: what the sun reaches, and the soft light that sky, leaves and ground give under it.
 *  Shaders know no set by its name, they only get the numbers (AmbientParams in ambient.wgsl). A new time of the day is therefore a new entry here, and a bake.
 *
 *  Plain TypeScript: the builder reads the same numbers in Node. */
import type { FilmLook } from '../render/post/looks.ts';

type RGB = readonly [r: number, g: number, b: number];

export interface Shade { readonly contact: number; readonly ao: number }
/** A sky made of numbers. */
export interface Painted {
  /** overhead; at the horizon away from the sun and below it. low: how quickly the one becomes the other, side: how narrow the sunny part of the horizon is */
  readonly zenith: RGB; readonly horizon: RGB; readonly sunny: RGB; readonly low: number; readonly side: number;
  /** glow around the sun, wide and narrow: colour and exponent of the cosine */
  readonly glow: RGB; readonly glowPower: number; readonly near: RGB; readonly nearPower: number;
  /** Clouds: colour of thin edges and of thick bellies. The picture is that of the evening, whose sky is nearly closed. They begin where it has the density cover[0] and are closed where it has cover[1]. If the first number is the greater one, the gaps of the evening become the clouds: few and torn, a fair sky. */
  readonly lit: RGB; readonly belly: RGB; readonly cover: readonly [from: number, to: number];
}
/** A real sky: the photo public/assets/PICTURE.pack and .avif (pipeline/light/sky_photo.mjs), turned so that its sun stands where the light has it. The height of the sun has to be that of the photo. strength: factor on its brightness; at 1 it is as bright as the photo. */
export interface Photo { readonly picture: string; readonly strength: number }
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
  readonly sky: Painted | Photo;
  /** 1 = the plants are green as in summer, whatever the weather is; missing = the autumn in which all models were made. The colours: summer() in ambient.wgsl. Baked in because leaves and ground throw back other light. */
  readonly green?: number;

  // ---- these can be changed at any time
  /** the disc as the camera sees it */
  readonly face: RGB;
  /** Colour of the haze, and what it adds towards the sun. thick: 1 = as dense as in the film; mist: banks of mist on the meadows, 0 … 1. */
  readonly haze: { readonly color: RGB; readonly sunny: RGB; readonly thick: number; readonly mist: number };
  /** Stops by which plants and land are darker than the film paints them in its first shots; share of the sun's mirror image that the wet road loses; how much more small plants pass the sun on to each other. */
  readonly tone: number; readonly glitter: number; readonly carpet: number;
  /** how dry the road looks, 0 = as wet as it was made. Only for the eyes. */
  readonly dry: number;
  /** true: it is so dark that everybody drives with his lamps on, until he switches them off himself. Missing: they are off until somebody wants them. */
  readonly night?: boolean;
  /** Shade between things that stand close together (src/render/near.ts), while the sun shines: contact shadows, and how much less of the sky a crevice sees; 0 = none, 1 = as it is worked out. */
  readonly shade: Shade;
  /** What is different on the film (src/render/post/looks.ts) while the sun shines: from outside, and at the wheel. */
  readonly look: { readonly outside: Partial<FilmLook>; readonly inside: Partial<FilmLook> };
}

export const LIGHTS = {
  /** An afternoon in summer. The sun stands high enough to reach the road through the wood, and low enough for the shadows of the trees to lie across it. */
  day: {
    name: 'Day', azimuth: 232, elevation: 42, disc: .35, sun: [4.1, 3.8, 3.3],
    sky: { zenith: [.034, .076, .188], horizon: [.145, .215, .32], sunny: [.24, .28, .34], low: 4, side: 3, glow: [.05, .05, .045], glowPower: 8, near: [.40, .38, .33], nearPower: 90, lit: [.74, .74, .74], belly: [.44, .47, .52], cover: [.93, .62] },
    face: [34, 32, 28], haze: { color: [.30, .37, .46], sunny: [.10, .095, .08], thick: .55, mist: 0 }, tone: .3, glitter: .5, carpet: 1.2, dry: .8, shade: { contact: .7, ao: .75 },
    look: { outside: { contrast: 1.48, open: .28, temp: .03 }, inside: { contrast: 1.75, open: .12, temp: .04 } },
  },
  /** Early afternoon in June under a real sky with fair-weather clouds. The light of the summer theme (docs/nature.md); in the photo the sun gives a level plate 2.2 times as much light as the sky, here 2.8 times. */
  summer: {
    name: 'Summer', azimuth: 232, elevation: 47.9, disc: .35, sun: [4.1, 3.85, 3.4],
    sky: { picture: 'sky/summer', strength: .7 }, green: 1,
    face: [34, 32, 28], haze: { color: [.20, .31, .46], sunny: [.10, .095, .08], thick: .75, mist: 0 }, tone: .3, glitter: .5, carpet: 1.2, dry: .8, shade: { contact: .7, ao: .75 },
    look: { outside: { contrast: 1.48, open: .28, temp: .03 }, inside: { contrast: 1.75, open: .12, temp: .04 } },
  },
} as const satisfies Readonly<Record<string, Light>>;
export type LightId = keyof typeof LIGHTS;
export const lightOf = (id: LightId | null | undefined): Light | null => id ? LIGHTS[id] : null;
/** null = no set has this name */
export const lightId = (id: unknown): LightId | null => typeof id === 'string' && Object.hasOwn(LIGHTS, id) ? id as LightId : null;

/** The files of the sky that this light brings along: true brightness, and the fine picture for the eye. None if its sky is made of numbers. */
export const skyFiles = (q: Light | null): readonly string[] => q && 'picture' in q.sky ? [q.sky.picture + '.pack', q.sky.picture + '.avif'] : [];
const SKIES = new Set(Object.values(LIGHTS).flatMap(skyFiles));
/** The plants of the meadow (src/render/meadow.ts) lie in this folder of assets/. Only a green light has use for them. */
export const MEADOW = 'meadow/';
/** Is this file, which no stage owns, of use in this light? All are, except the skies of the other ones, and the meadow where nothing is green. */
export const useful = (id: LightId | null | undefined, path: string) => path.startsWith(MEADOW) ? !!lightOf(id)?.green : !SKIES.has(path) || skyFiles(lightOf(id)).includes(path);

/** Unit vector to the sun: x = east, y = north, z = up. */
export function towards(azimuth: number, elevation: number): [number, number, number] { const a = azimuth * Math.PI / 180, e = elevation * Math.PI / 180; return [Math.sin(a) * Math.cos(e), Math.cos(a) * Math.cos(e), Math.sin(e)]; }

/** What the evening of the film has in the places of a set. The low sun draws long shadows, so contact shadows do much there; what lies in the shade is nearly black already, so its crevices get little. Its sky is a formula of its own (evening_sky in ambient.wgsl). */
const EVENING = { tone: .585, glitter: .86, carpet: 1.5, dry: 0, shade: { contact: .8, ao: .4 }, haze: { color: [.2728, .2376, .2068], sunny: [.45, .279, .135], thick: 1, mist: 1 } } as const;
/** Under the closed sky there is no sun: only the crevices are left. */
const CLOUDY: Shade = { contact: 0, ao: .6 };
/** The shade of a picture: sun = how much of the bright light there is, 0 … 1. */
export function shadeOf(q: Light | null, sun: number, out: { contact: number; ao: number }) { const s = (q ?? EVENING).shade, k = Math.min(Math.max(sun, 0), 1); out.contact = CLOUDY.contact + (s.contact - CLOUDY.contact) * (k > 0 ? 1 : 0); out.ao = CLOUDY.ao + (s.ao - CLOUDY.ao) * k; return out; }
/** Rows of AmbientParams behind those of the stage: what the bright light of a stage is like. */
export const LIGHT_ROWS = 12;
export function lightRows(q: Light | null): number[] {
  const e = q ?? EVENING, s = q && !('picture' in q.sky) ? q.sky : null, photo = q && 'picture' in q.sky ? q.sky.strength : 0, none = [0, 0, 0];
  return [-e.tone, e.glitter, e.carpet, q ? 1 : 0, ...e.haze.color, e.haze.thick, ...e.haze.sunny, e.haze.mist, e.dry, q?.green ?? 0, 0, 0,
    ...s?.zenith ?? none, s?.low ?? 0, ...s?.horizon ?? none, s?.side ?? 0, ...s?.sunny ?? none, photo, ...s?.glow ?? none, s?.glowPower ?? 0, ...s?.near ?? none, s?.nearPower ?? 0, ...s?.lit ?? none, s?.cover[0] ?? 0, ...s?.belly ?? none, s?.cover[1] ?? 0, ...q?.face ?? none, q?.disc ?? 0];
}
