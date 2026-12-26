/** From the state of the game to everything that one picture depends on (FrameInput). Nothing is allocated while driving. */
import type { CameraMode, CarEvent, CarState, Phase, Settings, Weather } from '../types';
import { bodyMatrix, mat4, type Mat4, type Vec3 } from '../core/math';
import type { DamageNow } from '../damage/types';
import type { Broken, Past } from '../fx/steam';
import type { FrameInput, Lamps, RivalInput } from '../render/parts';
import type { FocusNow } from '../render/post/focus';
import { FINAL, HERO, OUTSIDE, mixLooks, type FilmLook } from '../render/post/looks';
import { FIRST, LENS, SECOND, TUNED, placeOf, type Grass, type Tuned } from '../render/post/tuned';
import { Pour, sunny } from '../render/weather/pour';
import { THUNDERSTORM, WEATHER, weatherMoved, type Rain, type Storm, type Wind } from '../render/weather/tuned';
import { Thunderhead } from '../render/weather/storm';
import { BELOW, Gale } from '../render/weather/wind';
import { lightOf, shadeOf, type Light } from '../world/lights';
import { newCarState } from '../physics/state';
import { centrePoint, type StagePoint, type Track, type Vec3 as Point } from '../world/track';

const RAD = Math.PI / 180;
/** Exposure time of the film camera in seconds: half of a picture (1/30 s) in the car, .3 of it outside. The length of the blur per second of movement stays that of the film at every frame rate. */
export const SHUTTER = { inside: .5 / 30, outside: .3 / 30 };
/** The two holes in the clouds: irradiance of the sun at normal incidence and strength of the haze in front of it (cockpit shot, last shot). */
const SUNS = [[3.4, 3.4 * .72, 3.4 * .44], [3.6, 3.6 * .67, 3.6 * .37]] as const, HAZE = [.8, .45];
/** Heading that lies between the two suns. */
const SECOND_SUN = -58 * RAD;
/** Mean wind of the film (its rain drifts with it), m/s. */
const WIND = [1.4, .5], /** without its gusts, as `build` makes them */ BREEZE: Vec3 = [.62 * WIND[0], .62 * WIND[1], 0];

export interface Lens { tanX: number; tanY: number }
/**
 * Opening of the lens for a window of any shape. `fov` is the horizontal angle at 16 : 9 as in the film. The height of the picture stays the same, wide windows show more on both sides (up to about 113°),
 * tall ones more above and below, so that road and dash never leave the picture.
 */
export function lensFor(fov: number, aspect: number, out: Lens = { tanX: 0, tanY: 0 }): Lens {
  let y = Math.tan(Math.min(Math.max(fov, 5), 120) * RAD / 2) * 9 / 16, x = y * aspect; const least = y * 1.25;
  if (x < least) { x = least; y = x / aspect; } if (x > 1.5) { x = 1.5; y = x / aspect; } if (y > 1.2) { y = 1.2; x = y * aspect; }
  out.tanX = x; out.tanY = y; return out;
}

/**
 * The last shot of the film is exposed for the sun that shines into the lens. Its exposure lies on the curve of the other shots from outside (2.48 stops at the metered level −5.5, −.1 at −1.5) if that curve may go on for more than the usual 1.5 stops.
 * So only the colours belong to the sun; the exposure follows the light, and where the wood hides the sun the picture opens by itself.
 */
const LOW_SUN: Readonly<FilmLook> = { ...FINAL, ev: OUTSIDE.ev, key: OUTSIDE.key, auto: OUTSIDE.auto, close: OUTSIDE.close }, RANGE = 4;
/** In the car the same: driving into the second sun the exposure has to follow for more than 1.5 stops. The shots of the film stay as they are. */
const INSIDE = { ...HERO, exposureRange: RANGE };
/** The film in a light set while its sun shines, from outside and at the wheel. */
const looksOf = (q: Light) => ({ outside: { ...OUTSIDE, ...q.look.outside } as Readonly<FilmLook>, inside: { ...HERO, ...q.look.inside } as Readonly<FilmLook> });

/** What somebody has switched off of lens and film: the glow around bright things, the star and the mirror pictures of the sun, coloured edges, darker corners. */
const withoutOf = (s: Settings): Partial<FilmLook> => ({ ...(s.glow ? {} : { bloom: 0, veil: 0, halo: 0 }), ...(s.flare ? {} : { flare: 0, ghost: 0 }), ...(s.fringes ? {} : { ca: 0 }), ...(s.vignette ? {} : { vignette: 0 }) });

/** Smooth noise over the time, −1 … 1. */
function drift(t: number, seed: number) { const i = Math.floor(t), f = t - i, u = f * f * f * (f * (f * 6 - 15) + 10), h = (k: number) => { let x = Math.imul(k ^ Math.imul(seed, 0x9E3779B1), 0x85EBCA6B); x = Math.imul(x ^ (x >>> 13), 0xC2B2AE35); return ((x ^ (x >>> 16)) >>> 0) / 2147483647.5 - 1; }; return h(i) * (1 - u) + h(i + 1) * u; }

/** The plane that lies best in the road which a camera sees: least squares through the surface from 3 to 26 m in front of it. The places move evenly with the camera, so the plane never jumps. */
export class RoadPlane {
  readonly plane: [number, number, number, number] = [0, 0, 1, 0]; private at: StagePoint = { s: 0, d: 0 }; private p: Point = { x: 0, y: 0, z: 0 }; private c = centrePoint(); private hint = NaN;
  constructor(private track: Track) {}
  /** m = camera to world; s = place of the car, tells which part of the road is meant. */
  update(m: ArrayLike<number>, s: number) {
    const T = this.track, fx = -m[8], fy = -m[9], l = Math.hypot(fx, fy) || 1; T.project(m[12], m[13], Math.abs(s - this.hint) < 60 ? this.hint : s, this.at); this.hint = this.at.s; T.sample(this.at.s, this.c);
    const along = (fx * Math.sin(this.c.heading) + fy * Math.cos(this.c.heading)) / l, mid = this.at.s + along * 14.5, span = 11.5, ox = m[12], oy = m[13];
    let w = 0, x = 0, y = 0, z = 0, xx = 0, xy = 0, yy = 0, xz = 0, yz = 0;
    for (let i = 0; i < 12; i++) { const q = mid + ((i + .5) / 6 - 1) * span, dist = Math.abs(q - this.at.s), k = 1 / (5 + dist); for (let j = 0; j < 4; j++) { T.toWorld(q, -1.8 + j * 1.2, this.p); const px = this.p.x - ox, py = this.p.y - oy, pz = this.p.z; w += k; x += k * px; y += k * py; z += k * pz; xx += k * px * px; xy += k * px * py; yy += k * py * py; xz += k * px * pz; yz += k * py * pz; } }
    x /= w; y /= w; z /= w; xx = xx / w - x * x; xy = xy / w - x * y; yy = yy / w - y * y; xz = xz / w - x * z; yz = yz / w - y * z; const det = xx * yy - xy * xy, a = Math.abs(det) > 1e-6 ? (xz * yy - yz * xy) / det : 0, b = Math.abs(det) > 1e-6 ? (yz * xx - xz * xy) / det : 0, h = z - a * x - b * y, n = 1 / Math.hypot(a, b, 1), o = this.plane;
    o[0] = -a * n; o[1] = -b * n; o[2] = n; o[3] = -(o[0] * ox + o[1] * oy + o[2] * h); return o;
  }
}

/** What a picture needs from the game; `view` is that of src/game/cameras.ts. */
export interface Moment { car: CarState; events: readonly CarEvent[]; weather: Weather; view: { mode: CameraMode; matrix: ArrayLike<number>; fov: number; inCar: ArrayLike<number> | null; car: ArrayLike<number>; cut: boolean; shot?: string; /** the free camera: the view that it left */ from?: CameraMode; /** place on the road that is nearest to a camera which may be far from the car */ s?: number }; damage?: DamageNow | null; /** the drive so far */ tape?: Past | null; /** car of the best run, and how clearly it may be seen */ ghost?: CarState | null; ghostShow?: number; rivals?: readonly Opponent[] | null; /** in replays, at the finish and in the menu the lens may be soft */ phase?: Phase }
/** Another car of a race. id: its number 0 … 6 as long as it drives, livery: src/game/liveries.ts; `cuts` counts how often it has been put somewhere else; quiet = nothing is known about it any more, so it is not heard. */
export interface Opponent { id: number; livery: number; car: CarState; events: readonly CarEvent[]; damage: DamageNow | null; show: number; cuts: number; quiet?: boolean; /** his drive so far, on the clock of the own one */ tape?: Past | null }
/** Values that win over those of the stage (tests). */
export interface Overrides { sun?: number | null; rain?: number | null; fog?: number | null; mb?: number | null; lod?: number | null; grain?: number | null; shadows?: number | null; ao?: number | null; /** depth of field: 1 = always, 0 = never */ dof?: number | null; models?: 'old' | 'new' | null; /** shade and reach of the grass, whatever F10 says */ grass?: Partial<Grass> | null; /** the wind and the rain, whatever F10 says */ wind?: Partial<Wind> | null; downpour?: Partial<Rain> | null; storm?: Partial<Storm> | null; /** brightness of the sky */ sky?: number | null }

const NOBODY: readonly Opponent[] = [], ON: Lamps = { head: 1, aux: 1, tail: 1 }, OFF: Lamps = { head: 0, aux: 0, tail: 0 };
/** The plants get coarser by this share for every other car of a race. */
const CROWD = .04;

export class FrameBuilder {
  /** how fast the world runs, less than 1 in slow motion: the shutter is then shorter too, like that of a fast camera */
  flow = 1;
  /** Head lamps, pod and tail lamps of the own car: on, off, or null = as the light of the stage wants it, only on at night. The other cars always do what the light wants. Brake lamps shine whenever somebody brakes. */
  lit: boolean | null = null;
  get dark() { return !!this.light?.night || !!this.input.storm; }
  /** the free camera (src/dev/fly.ts): seconds for the exposure while the world stands still; and once, when the camera has jumped without the game knowing it */
  eye: number | null = null; jump = false;
  /** For the F10 menu: colours that tell what is sharp; and whether this is a replay, the finish or the menu, which have depth of field without being told to. */
  peak = false; watched = false; /** the lens is that of the view over the hood */ hood = false;
  /** Whose picture it is (tuned.ts), its light set, and the look before anything was moved by hand. */
  place = 'evening cockpit'; set = 'evening'; base: Readonly<FilmLook> = HERO; private own: Partial<FilmLook> & { exposureRange?: number } = {}; private tuned: Readonly<Tuned> = TUNED; private grown: Grass | null = null; private now: FocusNow = { lens: LENS, at: null };
  /** Contact shadows while the sun shines, and ambient occlusion as it is now, before that. */
  readonly plain = { contact: 0, ao: 0 };
  /** Other numbers for a moment, to compare with (null = those of the game). */
  compare(q: Readonly<Tuned> | null) { this.tuned = q ?? TUNED; }
  /** the new wind, it blows only when it is chosen; F10: wind and rain of now for a moment, to compare with */ readonly gale = new Gale(); before = false; private drift: Vec3 = [0, 0, 0];
  /** What was chosen, or what the address asks for. */
  get wind(): Readonly<Wind> { const o = this.over.wind; return o ? { ...WEATHER.wind, ...o } : WEATHER.wind; }
  get windAsked() { return !!this.over.wind; }
  /** the new rain, it falls only when it is chosen and when it rains; F10: rain here and now, whatever the stage says, never saved */ readonly pouring = new Pour(); here = false; /** F10: one part of it alone; layers of it that are switched off. Never saved */ part: Partial<Rain> | null = null; off: Partial<Rain> | null = null;
  get rain(): Readonly<Rain> { const o = this.over.downpour, q = this.part; return o || q ? { ...WEATHER.rain, ...o, ...q } : WEATHER.rain; }
  get rainAsked() { return !!this.over.downpour; }
  /** the thunderstorm, there only when it is chosen, or when the weather of the stage is one */ readonly storm = new Thunderhead(); private seen = newCarState(); private aloft: Vec3 = [0, 0, 0];
  get tempest(): Readonly<Storm> { const o = this.over.storm; return o ? { ...WEATHER.storm, ...o } : WEATHER.storm; }
  get tempestAsked() { return !!this.over.storm; }
  plane!: RoadPlane; private look: Partial<FilmLook> & { exposureRange: number } = { exposureRange: RANGE }; private light: Light | null = null; private looks: ReturnType<typeof looksOf> | null = null; private lens: Lens = { tanX: 1, tanY: 1 }; private inside = true; private haze: readonly [number, number] = [0, 1]; private ghost = { car: mat4.create(), state: null as unknown as CarState, show: 0 }; /** the other cars by their numbers, and how often each of them had been put somewhere else; those of this picture */ private others: (RivalInput & { cuts: number })[] = []; private rivals: RivalInput[] = []; private steam: Broken[] = [];
  readonly input: FrameInput = {
    time: 0, dt: 0, camera: mat4.create(), tanX: 1, tanY: 1, sun: 0, sunDir: [0, 1, 0], sunColor: [3.4, 2.4, 1.5], sky: 1, fog: 1, rain: 0, haze: .8, shade: { contact: 0, ao: 0 }, wind: [0, 0, 0], car: mat4.create(), speed: 0, sd: [0, 0], road: [0, 0, 1, 0], cockpit: true, shutter: SHUTTER.inside, lodScale: 1, state: null, events: [], cut: true, look: HERO, grain: 1, autoExposure: 1, lamps: OFF, theirs: OFF,
  };
  constructor(track: Track | null, private over: Overrides = {}) { if (track) this.use(track); }
  /** The stage that is shown from now on. */
  use(track: Track) { this.plane = new RoadPlane(track); this.haze = track.stage.haze; this.input.track = track; this.set = track.stage.light ?? 'evening'; this.light = lightOf(track.stage.light); this.looks = this.light && looksOf(this.light); }

  private asked: Settings | null = null;
  /** time = seconds of the picture (wind, water, grain), dt = since the last one, aspect = width / height, lod = coarseness of the plants. */
  build(g: Moment, st: Settings, time: number, dt: number, aspect: number, lod: number, calm = false): FrameInput {
    const i = this.input, c = g.car, w = g.weather, v = g.view, o = this.over, late = w.sunAzimuth < SECOND_SUN ? 1 : 0, S = this.light?.sun ?? SUNS[late], K = this.looks, ce = Math.cos(w.sunElevation);
    i.time = time; i.dt = dt; mat4.copy(i.camera as Mat4, v.matrix); lensFor(v.fov, aspect, this.lens); i.tanX = this.lens.tanX; i.tanY = this.lens.tanY;
    i.sun = o.sun ?? w.sun; i.sunDir[0] = Math.sin(w.sunAzimuth) * ce; i.sunDir[1] = Math.cos(w.sunAzimuth) * ce; i.sunDir[2] = Math.sin(w.sunElevation); i.sunColor[0] = S[0]; i.sunColor[1] = S[1]; i.sunColor[2] = S[2]; i.haze = w.haze ?? Math.round((HAZE[0] + (HAZE[1] - HAZE[0]) * Math.min(Math.max((c.s - this.haze[0]) / (this.haze[1] - this.haze[0]), 0), 1)) * 100) / 100; i.sky = o.sky ?? w.sky; i.fog = o.fog ?? w.fog; i.rain = o.rain ?? w.rain; if (this.here && !calm) { i.rain = 1; i.sun = 0; i.fog = o.fog ?? Math.max(w.fog, 1); } const told = !calm && !this.before && (w.storm ?? 0) > 0, D = told && !this.rainAsked && !weatherMoved('rain') ? THUNDERSTORM.rain : this.rain, falls = !calm && !this.before && D.style === 'new' && i.rain > .003; if (falls) i.sun *= sunny(D.amount * i.rain); const near = shadeOf(this.light, i.sun, i.shade!); const more = this.tuned.shade[this.set]; shadeOf(this.light, 1, this.plain); this.plain.ao = near.ao; near.contact = o.shadows ?? (i.sun > 0 ? Math.max(0, near.contact + (more?.contact ?? 0)) : 0); near.ao = o.ao ?? Math.max(0, near.ao + (more?.ao ?? 0)); i.models = o.models ? o.models === 'old' ? FIRST : SECOND : this.tuned.models; if (this.grown !== this.tuned.grass) { this.grown = this.tuned.grass; i.grass = o.grass ? { ...this.grown, ...o.grass } : this.grown; }
    // gusts: the plants bend and tremble with the wind, in the still pictures of the film they stand still
    const gust = calm ? 0 : Math.max(.15, .62 + .34 * drift(time * .21, 1) + .22 * drift(time * .67, 2)), turn = calm ? 0 : .35 * drift(time * .13, 3); i.wind[0] = gust * (WIND[0] * Math.cos(turn) - WIND[1] * Math.sin(turn)); i.wind[1] = gust * (WIND[0] * Math.sin(turn) + WIND[1] * Math.cos(turn)); i.breeze = calm ? i.wind : BREEZE; i.air = null;
    const W = told && !this.windAsked && !weatherMoved('wind') ? THUNDERSTORM.wind : this.wind; if (!calm && !this.before && W.style === 'new') { const g = i.air = this.gale.step(time, W, v.matrix[12], v.matrix[13]), m = this.drift; i.wind[0] = g.dx * g.here; i.wind[1] = g.dy * g.here; m[0] = g.dx * W.speed * BELOW; m[1] = g.dy * W.speed * BELOW; i.breeze = m; }
    i.pour = null; if (falls) { if (v.cut) this.pouring.fresh(); const p = i.pour = this.pouring.step(time, this.part || this.off ? { ...D, ...this.part, ...this.off } : D, i.rain, i.wind, i.breeze!, v.matrix, SHUTTER.outside); i.sky *= p.dim; }
    i.storm = null; const T = told && this.tempest.style === 'now' && !this.tempestAsked ? THUNDERSTORM.storm : this.tempest; if (!calm && !this.before && T.style === 'new' && i.rain > .003) {
      const q = this.seen, P = g.tape, u = this.aloft, blows = i.air ? W.speed : 9, l = i.air ? 1 : Math.hypot(WIND[0], WIND[1]); u[0] = (i.air ? this.gale.dx : WIND[0]) / l * blows; u[1] = (i.air ? this.gale.dy : WIND[1]) / l * blows;
      const s = i.storm = this.storm.step(time, T, told ? w.storm! : i.rain, c.t, c.yaw, P ? t => { P.at(t, q); return q.yaw; } : null, v.matrix, u, st.lightning); i.sky *= s.dim; s.over(i.sky, v.mode === 'cockpit' || (v.mode === 'trackside' && v.shot === 'cabin'));
    } else this.storm.thunder.length = 0;
    mat4.copy(i.car, v.car); i.speed = c.speed; i.sd[0] = c.s; i.sd[1] = i.track!.baked(c.d); i.road = this.plane.update(v.matrix, v.s ?? c.s); const dark = this.dark; i.lamps = this.lit ?? dark ? ON : OFF; i.theirs = dark ? ON : OFF; i.eye = i.storm?.bright ? 0 : this.eye ?? undefined; /* the camera man does not follow a flash */
    // the cameras on the bonnet and at the wheel are fixed to the body too, but they see the car from outside
    const inside = i.cockpit = v.mode === 'cockpit' || (v.mode === 'trackside' && v.shot === 'cabin'); i.shutter = (inside || v.mode === 'bonnet' ? SHUTTER.inside : SHUTTER.outside) * (o.mb ?? st.motionBlur) * this.flow; i.lodScale = o.lod ?? lod * (1 + CROWD * (g.rivals?.length ?? 0)) * Math.min(1, Math.tan(v.fov * Math.PI / 360) / .649);     // a long lens brings far plants near: finer levels for them; in a race nobody looks at the wood, and the cars need their share
    i.near = v.mode === 'chase' ? .9 : undefined;     // twigs that brush the lens are cut away; car and ground are never that near
    i.state = c; i.events = g.events; i.damage = g.damage ?? null; i.past = g.tape ?? null; const b = st.ghost && !g.rivals?.length ? g.ghost : null, B = this.ghost; if (b) { bodyMatrix(B.car, b.x, b.y, b.z, b.yaw, b.pitch, b.roll); B.state = b; B.show = g.ghostShow ?? 1; } i.ghost = b ? B : null; i.cut = v.cut || this.jump || inside !== this.inside; this.inside = inside; this.jump = false; this.meet(g.rivals ?? NOBODY); i.grain = o.grain ?? st.grain; if (st !== this.asked) { this.asked = st; i.without = withoutOf(st); } this.place = placeOf(this.set, inside); i.grade = this.tuned.grade[this.place] ?? null; i.focus = this.lensOf(g, st, inside); i.look = this.moved(K && i.sun > 0 ? inside ? mixLooks(HERO, K.inside, i.sun, this.look) : mixLooks(OUTSIDE, K.outside, i.sun, this.look) : inside ? INSIDE : late && i.sun > 0 ? mixLooks(OUTSIDE, LOW_SUN, i.sun, this.look) : OUTSIDE); if (i.pour) i.look = this.gloomy(i.look, i.pour.force, i.sky, inside); return i;
  }
  private gloom: Partial<FilmLook> & { exposureRange?: number } = {};
  /** The new rain: the camera man leaves a dark day dark, and dusk even more so; at the wheel the light outside must not burn out. */
  private gloomy(look: Readonly<FilmLook>, force: number, sky: number, inside: boolean): Readonly<FilmLook> { const o = mixLooks(look, look, 0, this.gloom); o.ev -= (inside ? -.08 : 0) * (this.input.storm?.frame[0] ?? 0) + (inside ? .42 : .10) * force + (inside ? .30 : .25) * Math.min(Math.max((.45 - sky) / .3, 0), 1); this.gloom.exposureRange = (look as typeof this.gloom).exposureRange; return o; }
  /** The look with everything that was moved in the F10 menu. */
  private moved(look: Readonly<FilmLook>): Readonly<FilmLook> { this.base = look; const m = this.tuned.look[this.place]; if (!m) return look; const o = mixLooks(look, look, 0, this.own); for (const k in m) o[k as keyof FilmLook] += m[k as keyof FilmLook]!; this.own.exposureRange = (look as typeof this.own).exposureRange; return o; }
  /** Depth of field belongs to pictures that somebody looks at; whoever drives needs to see everything, only the view over the hood has a lens of its own for it. From outside the car is what counts, at the wheel what is in the middle. The free camera has it when the game had it, and looks at the middle as soon as the car is not there any more. */
  private lensOf(g: Moment, st: Settings, inside: boolean): FocusNow | null {
    const v = g.view, hood = this.hood = v.mode === 'bonnet' || v.mode === 'free' && v.from === 'bonnet', L = hood ? this.tuned.hood : this.tuned.focus, w = this.over.dof ?? null, p = g.phase, n = this.now; this.watched = p === 'replay' || p === 'finish' || p === 'menu'; if (w === 0 || !(w !== null || st.focusOn && (L.always || this.watched))) return null;
    n.at = null; if (L.aim === 'hand') n.at = L.at; else if (L.aim === 'auto' && !inside) { const m = g.view.matrix, c = g.view.car, z = -(m[8] * (c[12] - m[12]) + m[9] * (c[13] - m[13]) + m[10] * (c[14] + .7 - m[14])); const to = (k: number) => Math.abs(m[8] * c[k] + m[9] * c[k + 1] + m[10] * c[k + 2]); const x = m[0] * (c[12] - m[12]) + m[1] * (c[13] - m[13]) + m[2] * (c[14] + .7 - m[14]); if (z > 1.2 && (g.view.mode !== 'free' || Math.abs(x) < .6 * z * this.input.tanX)) n.at = z - Math.min(1.4 * to(4) + .6 * to(0), z * .3); }       // on the side of the car that one sees: nose, tail or door
    n.lens = L; n.show = this.peak; return n;
  }
  /** The other cars of a race. Who was not in the last picture has jumped. */
  private meet(list: readonly Opponent[]) {
    const i = this.input, L = this.rivals, S = this.steam, before = new Set(L.map(r => r.id)); L.length = S.length = 0;
    for (const o of list) {
      const r = this.others[o.id] ??= { id: o.id, livery: 0, car: mat4.create(), state: o.car, events: [], damage: null, sd: [0, 0], show: 0, jumped: true, cuts: -1 }, c = o.car; bodyMatrix(r.car, c.x, c.y, c.z, c.yaw, c.pitch, c.roll); r.livery = o.livery; r.state = c; r.events = o.events; r.damage = o.damage; r.sd[0] = c.s; r.sd[1] = i.track!.baked(c.d); r.show = o.show; r.past = o.tape ?? null; r.jumped = o.cuts !== r.cuts || !before.has(o.id); r.cuts = o.cuts; L.push(r);
      if (r.damage && r.show > .3 && r.damage.t > r.damage.state.steam) S.push({ id: r.id, car: r.car, state: c, damage: r.damage, past: r.past });
    }
    // a cloud of steam costs about as much as a car: the nearest three of them are enough
    if (S.length > 3) { const m = i.camera, far = (q: Broken) => Math.hypot(q.car[12] - m[12], q.car[13] - m[13], q.car[14] - m[14]); S.sort((a, b) => far(a) - far(b)); S.length = 3; } i.rivals = L.length ? L : null; i.others = S.length ? S : null;
  }
}
