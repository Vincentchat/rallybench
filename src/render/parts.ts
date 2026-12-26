/** What the parts of the world have in common, so that each of them can be drawn into every view: the picture itself, the mirror in the wet road, the cube around the car, the shadows of the sun. */
import type { Mat4, Vec3 } from '../core/math';
import type { ViewData } from './view';
import type { FocusNow } from './post/focus';
import type { FilmLook } from './post/looks';
import type { Grade, Grass, Models } from './post/tuned';
import type { ScatterView } from './scatter';
import type { Air } from './weather/wind';
import type { Shower } from './weather/pour';
import type { Tempest } from './weather/storm';
import type { CarEvent, CarState } from '../types';
import type { DamageNow } from '../damage/types';
import type { Loader } from '../core/loader';
import type { Stage } from '../world/stages';
import type { Track } from '../world/track';
import type { Broken, Past } from '../fx/steam';

export interface Lamps { readonly head: number; readonly aux: number; readonly tail: number }
/** Everything a frame depends on. */
export interface FrameInput {
  time: number; dt: number; /** seconds for the exposure of the film, when the world stands still and only the camera moves; missing = dt */ eye?: number;
  /** camera to world (column-major, looks along -Z), and tangent of half the opening of the lens */
  camera: ArrayLike<number>; tanX: number; tanY: number; near?: number;
  /** 0 = closed clouds .. 1 = the sun of the film; unit vector to the sun; its irradiance at normal incidence; brightness of the sky, fog and rain (1 = film) */
  sun: number; sunDir: Vec3; sunColor: Vec3; sky: number; fog: number; rain: number;
  /** strengths of the shade between things that stand close together (near.ts): contact shadows of the sun, ambient occlusion; none = without */
  shade?: { contact: number; ao: number };
  /** which models stones, logs, leaves and ferns are drawn with (nearby.ts); a new object when it has changed */
  models?: Models;
  /** shade and reach of the grass (wgsl/sward.wgsl); a new object when it has changed */
  grass?: Grass;
  /** strength of the haze in front of the sun: .8 in the cockpit shot of the film, .45 at its end */
  haze?: number; wind: Vec3; /** its mean, without the gusts: what stays in the air for a while drifts with it, m/s */ breeze?: Vec3; /** the new wind (weather/wind.ts); null = the one of now, `wind` is all there is of it */ air?: Air | null; /** the new rain (weather/pour.ts); null = the one of now, or it does not rain */ pour?: Shower | null; /** the thunderstorm (weather/storm.ts); null = none */ storm?: Tempest | null;
  /** car space to world, speed in m/s, place on the stage */
  car: Mat4; speed: number; sd: [number, number];
  /** the stage that is seen: height of the ground, for what falls on it and flies over it */
  track?: Track | null;
  /** plane of the road in front of the car for reflections: unit normal and distance, dot(n, world) + d = 0 */
  road: [number, number, number, number];
  /** true: the camera sits in the car, cabin and glass are drawn over the world; false: the car stands in the world */
  cockpit: boolean;
  /** exposure time of the film camera in seconds, 0 = no motion blur */
  shutter: number;
  /** head lamps, lamp pod, tail lamps 0 … 1; the brake lamps follow the state of the car */
  lamps?: Lamps; /** the same of the other cars; missing = as the own one */ theirs?: Lamps;
  /** > 1: coarser plants */
  lodScale: number;
  /** the car itself: steering, wheels, head, lever, engine speed (none = everything at rest) and what has just happened to it */
  state?: CarState | null; events?: readonly CarEvent[];
  /** what is bent and broken, and the moment of it that is to be seen (seconds on the tape; runs backwards in a replay that is wound back). none = the car is whole */
  damage?: DamageNow | null;
  /** where the car was before, on the same clock: its smoke stays in the air there. none = as if it had always moved as it does now */
  past?: Past | null;
  /** more cars whose engine may steam (fx/steam.ts) */
  others?: readonly Broken[] | null;
  /** the car of the best run: car space to world, its state, how clearly it may be seen 0 … 1 */
  ghost?: { car: Mat4; state: CarState; show: number } | null;
  /** a race: the other cars, seven at most */
  rivals?: readonly RivalInput[] | null;
  /** the camera has jumped: forget the pictures of the past */
  cut?: boolean;
  /** lens, film stock and print (default: HERO in the cockpit, OUTSIDE elsewhere); strength of the grain, 1 = film; how much the exposure follows the light, 1 = film */
  look?: Readonly<FilmLook>; grain?: number; autoExposure?: number; /** what somebody has switched off of it */ without?: Readonly<Partial<FilmLook>>; /** the hand of the grader; null = the film as it is */ grade?: Readonly<Grade> | null;
  /** depth of field; null = everything is sharp */ focus?: FocusNow | null;
}

/** Another car of the race in one picture. `id` 0 … 6 is its number as long as it drives (others.ts), `livery` the one it wears (src/game/liveries.ts), `sd` the place on the stage as it was baked, `show` how clearly it may be seen 0 … 1, `jumped`: it has been put somewhere else. */
export interface RivalInput { id: number; livery: number; car: Mat4; state: CarState; events: readonly CarEvent[]; damage: DamageNow | null; sd: [number, number]; show: number; jumped: boolean; past?: Past | null }

export type ViewTarget = 'main' | 'mirror' | 'cube' | 'shadow';
export interface WorldView {
  name: string; target: ViewTarget;
  /** number of the view in the uniform buffer: dynamic offset of group 0 = slot * VIEW_BYTES */
  slot: number; data: ViewData;
  /** the plants this view shows (null = none) */
  scatter: ScatterView | null;
  /** format of the colour target; null = only depth */
  format: GPUTextureFormat | null;
  /** mirrored pictures (mirror, cube faces) turn the triangles around */
  frontFace: GPUFrontFace;
  /** group 1 of the ground shaders: what wet surfaces reflect (see wgsl/around.wgsl) */
  around: GPUBindGroup;
  /** nothing farther away than this is drawn, metres */
  far: number;
}

/** The data of one stage for one part of the picture. It is on the graphics card, and nobody sees it yet. */
export interface StageSet {
  /** From now on this is what is drawn. Called between two pictures, for all parts at once; takes no time. */
  show(): void;
  /** Nobody draws it any more, or it was never shown: give the memory back. */
  free(): void;
}
/** What the picture is made of, besides the passes of the renderer itself. The three steps are apart so that everything can be loaded side by side, a stage can be loaded while another one is on the screen, and the order of drawing never depends on what was ready first. */
export interface Piece {
  /** Once: what all stages share, shaders and surfaces. Must not change the renderer. */
  load(loader: Loader): Promise<unknown>;
  /** Hooks itself into the renderer; called in a fixed order when everything is loaded. Must work again after it was undone (scene.ts looks for broken parts that way). */
  attach?(): void;
  /** The data of a stage, for pieces that have some. */
  stage?(q: Stage, loader: Loader, track: Track): Promise<StageSet>;
  /** This stage has no data for it: draw nothing. */
  bare?(): void;
}

/** A part of the world: road, land, plants, props ... */
export interface WorldPart {
  name: string;
  /** once per frame, before everything else: upload what has changed */
  prepare?(i: FrameInput): void;
  /** once per view, outside of render passes: choose what is visible */
  cull?(enc: GPUCommandEncoder, v: WorldView): void;
  /** inside the render pass, group 0 is set by the renderer and must stay */
  draw(pass: GPURenderPassEncoder, v: WorldView): void;
  /** drawn after all others in the main view: its pixels are expensive, and the plants hide many of them */
  readonly atEnd?: boolean;
  /** the same after all parts and the sky: things one can look through */
  late?(pass: GPURenderPassEncoder, v: WorldView): void;
}
