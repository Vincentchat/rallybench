/** Plan of a stage: start, finish, weather along the road, pace notes. The numbers of each stage stand in src/world/stages.ts. */
import type { Weather } from '../types.ts';
import { centrePoint, type Track } from '../world/track.ts';
import { lightOf } from '../world/lights.ts';
import { FIRST, inRound, type Stage } from '../world/stages.ts';
import { curve } from './mat.ts';

/** Of the first stage: place of the car (its middle) at the start and where the clock stops. Behind the finish 104 m are left to brake. */
export const START = FIRST.start, FINISH = FIRST.finish;
/** Split times are taken at these fractions of the whole stage (s = 401, 802, 1203). */
export const SPLITS = FIRST.splits;

// ---------------------------------------------------------------- weather
const RAD = Math.PI / 180;
export const newWeather = (): Weather => ({ rain: .8, sun: 0, sunAzimuth: -41 * RAD, sunElevation: 9 * RAD, fog: 1, sky: 1 });
export function weatherAt(s: number, o: Weather, stage: Stage = FIRST) { s = inRound(stage, s); const late = s > stage.late, w = stage.weather, L = lightOf(stage.light); o.sun = curve(w.sun, s); o.rain = curve(w.rain, s); o.fog = curve(w.fog, s); o.sky = curve(w.sky, s); o.sunAzimuth = (L ? L.azimuth : late ? -76.5 : -41) * RAD; o.sunElevation = (L ? L.elevation : late ? 6.9 : 9) * RAD; o.haze = undefined; o.storm = undefined; }

/** Another weather than that of the stage. Only for the eyes and ears: the road is as wet as it was made, and nobody is faster or slower. sun 1 = the whole sun of the light it is shown in: the evening, or a light set (lights.ts). Names for the menu. */
export type Sky = 'stage' | 'clear' | 'clear2' | 'clear3' | 'clouds' | 'rain' | 'fog' | 'thunder';
const CLEAR = { rain: 0, sun: 1, fog: .85 };
/** `only`: the same sun from start to finish, on a stage that has two of them (0 = the first, 1 = the late one). No other stage offers these. */
export const SKIES: Readonly<Record<Sky, { name: string; is: Partial<Weather> | null; only?: 0 | 1 }>> = {
  stage: { name: 'Changing', is: null }, clear: { name: 'Clear', is: CLEAR }, clear2: { name: 'Clear v2', is: { ...CLEAR, sunAzimuth: -41 * RAD, sunElevation: 9 * RAD, haze: .8 }, only: 0 }, clear3: { name: 'Clear v3', is: { ...CLEAR, sunAzimuth: -76.5 * RAD, sunElevation: 6.9 * RAD }, only: 1 }, clouds: { name: 'Clouds', is: { rain: 0, sun: 0, fog: 1 } }, rain: { name: 'Rain', is: { rain: .95, sun: 0, fog: 1.25 } }, fog: { name: 'Fog', is: { rain: .08, sun: 0, fog: 2.6 } }, thunder: { name: 'Thunderstorm', is: { rain: 1, sun: 0, fog: 1.25, storm: 1 } },
};
/** The sun changes its place on the way (Stage.late). */
const twoSuns = (q: Stage) => !q.light && q.late > 0;
/** The weathers that a stage offers, and what becomes of a choice that it does not offer. */
export const skyOn = (sky: Sky, stage: Stage): Sky => SKIES[sky].only !== undefined && !twoSuns(stage) ? 'clear' : sky;
export const skiesOf = (stage: Stage): (readonly [Sky, string])[] => (Object.keys(SKIES) as Sky[]).filter(k => skyOn(k, stage) === k).map(k => [k, SKIES[k].name]);
/** A cloud hides the sun while it changes its place: metres of the road in full shade on both sides of that point, and metres in which the sun goes and comes back. */
const CLOUD = { dark: 10, fade: 70 };
/** The weather at s under the sky that somebody has chosen. */
export function weatherUnder(sky: Sky, s: number, o: Weather, stage: Stage = FIRST) {
  weatherAt(s, o, stage); const q = SKIES[skyOn(sky, stage)]; if (!q.is) return; Object.assign(o, q.is);
  if (q.only === undefined && twoSuns(stage)) { const k = Math.min(Math.max((Math.abs(s - stage.late) - CLOUD.dark) / CLOUD.fade, 0), 1); o.sun *= k * k * (3 - 2 * k); }
}

// ---------------------------------------------------------------- pace notes
export interface Note {
  /** where the corner begins and ends */
  s0: number; s1: number;
  /** 1 = hairpin … 6 = nearly flat; 0 = no corner (jump, water) */
  grade: number; side: number; radius: number; text: string;
}
/** Radius below which a corner gets a grade; the same table as the map of the interface (src/ui/map.ts). */
const GRADES = [[52, 1], [70, 2], [92, 3], [135, 4], [205, 5]] as const;
const gradeOf = (r: number) => { for (const [a, g] of GRADES) if (r < a) return g; return 6; };

/** Reads the road like a co-driver: every stretch with a clear bend becomes a corner, graded by its tightest radius. */
export function paceNotes(track: Track): Note[] {
  const P = centrePoint(), ds = 1, n = Math.floor((track.loop ? track.stage.finish + 60 : track.length) / ds), k = new Float64Array(n), z = new Float64Array(n), out: Note[] = []; for (let i = 0; i < n; i++) { track.sample(i * ds, P); k[i] = P.curvature; z[i] = track.profile(i * ds); }
  for (let i = 0; i < n;) {
    const limit = 1 / 420; if (Math.abs(k[i]) < limit) { i++; continue; } const side = Math.sign(k[i]); let j = i, turn = 0, top = 0; while (j < n && k[j] * side > limit * .7) { turn += Math.abs(k[j]) * ds; top = Math.max(top, Math.abs(k[j])); j++; }
    if (turn > .10) {
      // begin and end where a third of the tightest curvature is reached
      let a = i, b = j - 1; while (a < b && Math.abs(k[a]) < top / 3) a++; while (b > a && Math.abs(k[b]) < top / 3) b--; const R = 1 / top, grade = gradeOf(R), mean = (p: number, q: number) => { let m = 0, c = 0; for (let e = p; e < q; e++) { m += Math.abs(k[e]); c++; } return m / Math.max(c, 1); };
      let text = grade === 1 ? `hairpin ${side < 0 ? 'left' : 'right'}` : `${grade} ${side < 0 ? 'left' : 'right'}`; if (b - a > 82) text += ' long'; if (mean(a + (b - a) * .6 | 0, b) > 1.25 * mean(a, a + (b - a) * .4 | 0)) text += ' tightens'; else if (mean(a + (b - a) * .6 | 0, b) < .72 * mean(a, a + (b - a) * .4 | 0)) text += ' opens';
      out.push({ s0: a * ds, s1: b * ds, grade, side, radius: R, text });
    } i = j;
  }
  // what else a driver wants to hear
  const jump = track.meta.jump; if (jump) out.push({ s0: jump - 6, s1: jump + 6, grade: 0, side: 0, radius: 0, text: 'jump, stay straight' });
  const over = (s0: number, s1: number) => { let m = 0; for (let s = s0 - 12; s < Math.min(s1, s0 + 25); s += 2) m = Math.max(m, 2 * track.profile(s) - track.profile(s - 14) - track.profile(s + 14)); return m; };
  out.sort((a, b) => a.s0 - b.s0); for (let i = 0; i < out.length; i++) { const c = out[i]; if (!c.grade) continue; if (over(c.s0, c.s1) > .75) c.text += ' over crest'; const q = out[i + 1]; if (q && q.grade && q.s0 - c.s1 < 32) c.text += ` into ${q.grade === 1 ? 'hairpin' : q.grade} ${q.side < 0 ? 'left' : 'right'}`; }
  return out;
}
