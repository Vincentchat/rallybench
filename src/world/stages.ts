/** The stages of the game: everything that is different between them, apart from their data. The first one stands here, all others are made by the stage builder out of a file in stages/ (docs/stages.md) and stand in made.ts.
 *  No other file knows a stage by its name. test/stages.test.ts looks after all of them.
 *
 *  There is no "present stage" here, because one may be loaded while another one is shown: whoever needs it gets it, as `track.stage` or as an argument.
 *  Plain TypeScript, runs in the browser, in Node and on the server. */
import type { Shot } from '../game/cameras.ts';
import type { LightId } from './lights.ts';
import { MADE } from './made.ts';

export type StageId = string;
type Curve = readonly (readonly [s: number, v: number])[];

export interface Stage {
  readonly id: StageId;
  /** folder in assets/ with track.pack, road.pack, …; folder of the sun */
  readonly dir: string; readonly sun: string;
  /** The files that only this stage needs: how their paths in assets/ begin. What no stage claims is shared by all of them; it is loaded first and stays. */
  readonly own: readonly string[];
  /** its picture in assets/ui/: stands behind the menu until the stage itself is there */
  readonly photo: string;
  /** The film was made here: the stage comes with the run of its car (run.pack), and the sound knows its road by heart. */
  readonly film: boolean;
  /** number of the special stage */
  readonly no: number; readonly name: string; /** what is special, for the loading page */ readonly about: string;
  readonly length: number;
  /** Place of the car (its middle) at the start and where the clock stops. */
  readonly start: number; readonly finish: number;
  /** split times are taken at these fractions of the whole length */
  readonly splits: readonly [number, number, number];
  /** A circuit: so many rounds of `length` metres from start to finish; `splits` are the ends of rounds then. Metres along the road go on growing from round to round, only the tables of the road are looked up in the one round that they have (track.ts). Missing = a road from one place to another. */
  readonly laps?: number;
  /** Metres of tarmac, for a road that was built for several cars side by side; it has no other version for races. Missing = the narrow road of a rally. */
  readonly width?: number;
  /** Behind both ends the world goes on as its own mirror image; the planes of these mirrors (ends.ts) are those of the first stage. false = the road simply ends, there is world enough around it: right for every new stage. */
  readonly mirror: boolean;
  /** Light, plants and things beside the road know their place as s and d (false) or as metres on a map of the world: a road that turns back passes the same trees twice. */
  readonly map: { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number } | null;
  /** Banks too steep for a texture that is laid on them from above (land.wgsl). */
  readonly steep: boolean;
  /** Metres up to which one sees the world, and single trees: from a mountain one looks over the whole valley. */
  readonly sight: { readonly far: number; readonly trees: number };
  readonly weather: { readonly sun: Curve; readonly rain: Curve; readonly fog: Curve; readonly sky: Curve };
  /** From here on the late sun stands in the sky (azimuth -76.5°, 6.9° high), before it the first one (-41°, 9°). */
  readonly late: number;
  /** Between these places the light goes over from the closed forest to the evening. */
  readonly haze: readonly [number, number];
  /** Where the car stands behind the menu. */
  readonly menu: { readonly s: number; readonly d: number; readonly steer: number };
  /** Metres that somebody may win beside the road; whoever wins more is put back to where he left it. Infinity = a penalty is enough. */
  readonly shortcut: number;
  /** Pieces of three seconds that make the fingerprint of the physics (src/game/record.ts): place, offset, speed; the last one only for the arcade modes. */
  readonly probe: readonly (readonly [number, number, number])[]; readonly probeArcade: readonly [number, number, number];
  /** Places that are drawn once behind the loading screen (seat, seat, behind the car, beside the road, seat and beside, beside), so that every shader and texture is there. */
  readonly warm: readonly [number, number, number, number, number, number];
  /** Light sets that are baked for it besides the evening (lights.ts). */
  readonly lights?: readonly LightId[];
  /** A meadow stands beside the road when a light is green (src/render/meadow.ts). */
  readonly meadow?: boolean;
  /** The set it is shown in, only on a stage that inLight() has made. Missing = the evening. */
  readonly light?: LightId;
  /** The road is wide enough for several cars (wide.ts): only on a stage that forRace() has made. */
  readonly wide?: boolean;
  /** ends of the names under which the browser keeps best times */
  readonly key: string;
  /** Cameras of the replay from start to finish, and the one in front of which the car stops; missing = those of the film (src/game/cameras.ts). */
  readonly shots?: readonly Shot[]; readonly stop?: Shot;
}

/** The first one, special stage 7: through the wood along the river, 1604 m. The film was made on it. */
export const VALLEY: Stage = {
  id: 'valley', dir: 'stage/', sun: 'sun/', own: ['sun/', 'stage/track.', 'stage/run.', 'stage/road.', 'stage/land.', 'stage/light.', 'stage/ground_light.', 'stage/scatter.', 'stage/props.'], photo: 'still.avif', film: true, no: 7, name: 'Trollvei', about: 'Fast through the forest, a jump and one hairpin', length: 1604, start: 10, finish: 1500, splits: [.25, .5, .75], mirror: true, map: null, steep: false, sight: { far: 900, trees: 320 },
  // The film: closed clouds and rain; a first hole in the clouds behind the dark wood (hero shot), a second one, lower and warmer, over the open land at the end, where the rain has stopped.
  weather: {
    sun: [[395, 0], [471, .75], [540, 1], [600, 1], [670, 0], [1085, 0], [1175, 1], [1604, 1]],
    rain: [[0, .80], [60, .92], [230, .86], [300, .62], [420, .70], [470, .60], [560, .34], [690, .45], [760, .85], [1040, .80], [1130, .42], [1200, .14], [1255, 0], [1604, 0]],
    fog: [[0, 1], [300, 1.1], [360, 1.35], [420, 1.25], [500, 1], [1604, 1]], sky: [[0, 1], [1604, 1]],
  }, late: 850, haze: [520, 1172], menu: { s: 388, d: .25, steer: -.45 }, shortcut: Infinity, probe: [[720, 0, 24], [300, .5, 26]], probeArcade: [788, 0, 27], warm: [20, 520, 560, 900, 1200, 60], key: '',
};

export const STAGES: Readonly<Record<StageId, Stage>> = { valley: VALLEY, ...MADE };
/** The one that everybody gets who has not chosen. It was there before there were others: runs in the table of the world that name no stage belong to it. */
export const FIRST: Stage = VALLEY;
export const stageOf = (id: unknown): Stage => typeof id === 'string' && Object.hasOwn(STAGES, id) ? STAGES[id] : FIRST;
/** Start line, the three splits, finish, in metres. */
export const linesOf = (q: Stage) => [q.start, ...q.splits.map(k => q.laps ? q.start + k * q.length : k * q.length), q.finish];
/** The same place in the first round of a circuit; on every other road it stays what it is. */
export const inRound = (q: Stage, s: number) => q.laps ? s - Math.floor(s / q.length) * q.length : s;
/** Is there room for several cars side by side? */
export const isWide = (q: Stage) => !!(q.wide || q.width);
/** Whose file is it? null = it is shared by all stages. */
export const ownerOf = (path: string): Stage | null => Object.values(STAGES).find(q => q.own.some(k => path.startsWith(k))) ?? null;

const dressed = new Map<string, Stage>(), widened = new Map<Stage, Stage>();
/** The same stage in another light, always the same object for the same light. For everybody who loads or draws it is a stage of its own; road, times and tables are found by `id` and `key`, which stay. No light, or one that it does not have: the evening. */
export function inLight(q: Stage, light?: LightId | null): Stage {
  const own = STAGES[q.id] ?? q; if (!light || !own.lights?.includes(light)) return own;
  const name = own.id + ' ' + light; let d = dressed.get(name); if (!d) dressed.set(name, d = { ...own, light, sun: own.dir + light + '/' }); return d;
}
/** The same stage, in the same light, with the wide road of the races: like another light a stage of its own for everybody who loads or draws it, and always the same object. inLight() leads back to the narrow one, which alone has best times and tables. A stage that was built wide stays as it is. */
export function forRace(q: Stage): Stage { if (isWide(q)) return q; let w = widened.get(q); if (!w) widened.set(q, w = { ...q, wide: true }); return w; }
/** Does this stage, in the light it is in, need the file? Of its own files all but those of the other lights. */
export function needs(q: Stage, path: string): boolean {
  const own = ownerOf(path); return own?.id === q.id && ![own.sun, ...(own.lights ?? []).map(l => own.dir + l + '/')].some(d => d !== q.sun && path.startsWith(d));
}
