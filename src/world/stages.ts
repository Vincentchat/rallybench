/** The stages of the game: what is different between them apart from their data. Everything that drives a car asks `track.stage`; whatever draws the world asks `stageHere()`, because a page shows one stage as long as it lives (another choice in the menu loads the page again).
 *
 *  Plain TypeScript, runs in the browser, in Node and on the server. */
export type StageId = 'valley' | 'climb';
type Curve = readonly (readonly [s: number, v: number])[];

export interface Stage {
  readonly id: StageId;
  /** folder in assets/ with track.pack, road.pack, …; folder of the sun */
  readonly dir: string; readonly sun: string;
  readonly name: string; readonly line: string; readonly about: string;
  readonly length: number;
  /** Place of the car (its middle) at the start and where the clock stops. */
  readonly start: number; readonly finish: number;
  /** split times are taken at these fractions of the whole length */
  readonly splits: readonly [number, number, number];
  /** Behind both ends the world goes on as its own mirror image (ends.ts); false = the road simply ends, there is world enough around it. */
  readonly mirror: boolean;
  /** Light, plants and things beside the road know their place as s and d (false) or as metres on a map of the world (true): the climb passes the same trees twice. */
  readonly map: { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number } | null;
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
  /** ends of the names under which the browser keeps best times */
  readonly key: string;
}

/** The first one, special stage 7: through the wood along the river, 1604 m. The film was made on it. */
export const VALLEY: Stage = {
  id: 'valley', dir: 'stage/', sun: 'sun/', name: 'Trollvei', line: 'Special stage 7, wet tarmac', about: '1.5 km through the forest, fast', length: 1604, start: 10, finish: 1500, splits: [.25, .5, .75], mirror: true, map: null,
  // The film: closed clouds and rain; a first hole in the clouds behind the dark wood (hero shot), a second one, lower and warmer, over the open land at the end, where the rain has stopped.
  weather: {
    sun: [[395, 0], [471, .75], [540, 1], [600, 1], [670, 0], [1085, 0], [1175, 1], [1604, 1]],
    rain: [[0, .80], [60, .92], [230, .86], [300, .62], [420, .70], [470, .60], [560, .34], [690, .45], [760, .85], [1040, .80], [1130, .42], [1200, .14], [1255, 0], [1604, 0]],
    fog: [[0, 1], [300, 1.1], [360, 1.35], [420, 1.25], [500, 1], [1604, 1]], sky: [[0, 1], [1604, 1]],
  }, late: 850, haze: [520, 1172], menu: { s: 388, d: .25, steer: -.45 }, shortcut: Infinity, probe: [[720, 0, 24], [300, .5, 26]], probeArcade: [788, 0, 27], warm: [20, 520, 560, 900, 1200, 60], key: '',
};

/** Special stage 8: up the mountain above it, eight hairpins, 126 m higher at the top. Made by pipeline/climb. */
export const CLIMB: Stage = {
  id: 'climb', dir: 'climb/', sun: 'climb/sun/', name: 'Trollstigen', line: 'Special stage 8, wet tarmac', about: '1.7 km uphill, 8 hairpins', length: 1915.25, start: 60, finish: 1790, splits: [.26, .5, .75], mirror: false, map: { x0: -60, y0: -60, x1: 740, y1: 636 },
  // Out of the rain and the mist of the valley; the clouds open on the way up, the evening sun comes over the ridge on the other side.
  weather: {
    sun: [[0, 0], [880, 0], [960, .75], [1060, .85], [1130, .15], [1200, .2], [1300, 1], [1915, 1]],
    rain: [[0, .82], [250, .90], [430, .75], [620, .62], [800, .40], [950, .15], [1040, 0], [1915, 0]],
    fog: [[0, 1.35], [300, 1.25], [600, 1.05], [900, 1], [1915, .9]], sky: [[0, 1], [1915, 1]],
  }, late: 0, haze: [700, 1300], menu: { s: 1636, d: 0, steer: 0 }, shortcut: 30, probe: [[372, 0, 20], [1180, .5, 24]], probeArcade: [548, 0, 22], warm: [70, 560, 1010, 1340, 1500, 110], key: '.climb',
};

export const STAGES: Readonly<Record<StageId, Stage>> = { valley: VALLEY, climb: CLIMB };
export const stageOf = (id: unknown): Stage => STAGES[id as StageId] ?? VALLEY;
/** Start line, the three splits, finish, in metres. */
export const linesOf = (q: Stage) => [q.start, ...q.splits.map(k => k * q.length), q.finish];

let here: Stage = VALLEY;
/** The stage that this page shows. */
export const stageHere = () => here;
export const showStage = (q: Stage) => { here = q; };
