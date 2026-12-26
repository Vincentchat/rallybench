/**
 * What the address of the page can ask for. Without parameters the game starts with its menu; everything else is for tests and pictures (docs/app.md has the full list).
 *
 *   ?film=150                       frame 150 of the film's main shot: its camera, its car, time stands still
 *   ?film=150&mb=1                  the same with the motion blur of the film: the drive runs up to that frame and stops there
 *   ?shot=hairpin&f=40              another camera of the film
 *   ?s=300&cam=chase                car standing on the road at s = 300 m
 *   ?auto=1&s=200                   the computer drives, starts at once
 *   ?keys=ArrowUp:0-9,KeyC:4        scripted keys: code : from - to, in seconds after the start
 *   ?stage=climb                    the second stage; without it the one that was chosen in the menu, for tests the first one
 *   ?stage=granlia&light=day        the same stage in a light set (src/world/lights.ts), if it has it
 *   …&out=215&dist=6&up=1.6         a camera outside: degrees around the car, distance, height
 *   ?s=300&cam=chase&ghost=12      the car of a best run stands 12 m ahead
 *   ?drive=ultra                    another car than Arcade: normal, simulation, arcade, boost, ultra
 *   ?race=ABC234                    the room of an online race; without a code a new room
 *   ?race=ABC234&contact=off        can the cars touch each other in a new room: on, off
 *   …&lights=1                      the lamps of the own car are on (0 = off); without it as the light of the stage wants it
 *   …&wind=now                      the old wind, whatever F10 says; new = the new one; 8 = the new one with 8 m/s
 *   …&downpour=now                  the old rain, whatever F10 says; new = the new one; 50 = the new one with 50 mm an hour. How much of it falls on this stage says rain=0 … 1
 *   …&storm=new                     a thunderstorm above the rain, whatever F10 says; now = none; white = with the faint white spray over the road; 8 = the new one with 8 flashes a minute
 *   …&grass=shade:0,reach:30        the grass of the summer, whatever F10 says: how dark it gets inside (0 = not at all, .2 = as usual, 1 = very), metres up to which its plants are drawn, afar:0 = the ground behind them stays bare
 *   …&dof=1                         depth of field in every picture (0 = never)
 *   ?s=300&dmg=front:12,left:6:.3   the car that stands there has just been hit (blows: Damage.strike in src/damage/model.ts)
 */
import { DRIVINGS, type CameraMode, type Driving, type Quality } from '../types.ts';
import { lightId, type LightId } from '../world/lights.ts';
import { cleanCode } from '../net/code.ts';
import { contactOf, type Contact } from '../net/contact.ts';
import { STAGES, type StageId } from '../world/stages.ts';
import { grassOf, type Grass } from '../render/post/tuned.ts';
import { rainOf, stormOf, windOf, type Rain, type Storm, type Wind } from '../render/weather/tuned.ts';

export interface Params {
  /** frame of the film, 1 …, or null = game */
  film: number | null; shot: string;
  /** which stage, null = nobody asks for one */
  stage: StageId | null; /** and in which light; null = the evening */ light: LightId | null;
  /** place on the stage where the car is put */
  s: number | null; auto: boolean; keys: string | null; cam: CameraMode | null;
  /** 0 = no interface; 'skip' goes past the menu */
  ui: boolean; stats: boolean; audio: boolean;
  /** size of the picture in pixels (else that of the window), size of the world picture in front of the anti-aliasing / size of the output (else dynamic) */
  w: number | null; h: number | null; scale: number | null;
  quality: Quality | null;
  /** another car than the one that players have */
  drive: Driving | null;
  /** strength of the sun, rain, fog, motion blur, coarseness of the plants instead of the values of the stage */
  sun: number | null; rain: number | null; fog: number | null; mb: number | null; lod: number | null; grain: number | null; /** strengths of contact shadows and ambient occlusion */ shadows: number | null; ao: number | null; /** the lamps of the own car */ lights: boolean | null; /** first or second models of stones, logs, leaves, ferns, whatever F10 says */ models: 'old' | 'new' | null; /** the grass of the summer, whatever F10 says */ grass: Partial<Grass> | null; /** the wind and the rain, whatever F10 says */ wind: Partial<Wind> | null; downpour: Partial<Rain> | null; storm: Partial<Storm> | null; /** depth of field: 1 = always, 0 = never, else as in the game */ dof: number | null;
  /** pictures until window.__ready; in the film mode the last picture stays */
  frames: number; live: boolean;
  /** every picture advances the time by 1 / step seconds, however long it takes */
  step: number | null;
  /** refreshes per second of the display, for tests without a display */
  hz: number | null;
  /** which parts to leave out, comma separated names (no=ground,props) */
  no: string[];
  /** a camera outside: degrees around the car (0 = in front of it), metres from it, metres above the road */
  out: number | null; dist: number; up: number;
  /** blows for the car that stands on the road (only with s) */
  dmg: string | null;
  /** a ghost that stands this many metres ahead of the car on the road (only with s) */
  ghost: number | null;
  /** the room of an online race, '' = a new one, null = no online race */
  race: string | null; /** may the cars touch each other in a new room */ contact: Contact;
  /** another folder with the data of the car */
  car: string | null;
  /** true when the page is driven by a test: starts without a click, tells the numbers of every frame */
  test: boolean;
  /** keep the unpacked pictures from one visit to the next (src/core/ready.ts); tests do without */
  store: boolean;
}

const CAMS: CameraMode[] = ['cockpit', 'bonnet', 'chase', 'trackside', 'free'], QUALITIES: Quality[] = ['low', 'medium', 'high', 'very', 'ultra'];

/** All that the address may say in a release: the room of an online race, the stage and its light. The menu writes the last two there itself where the browser keeps nothing. */
export function forPlayers(search: string) { const q = new URLSearchParams(search), race = cleanCode(q.get('race')), s = q.get('stage'), l = q.get('light'), t = String(new URLSearchParams({ ...(race && { race }), ...(s && { stage: s }), ...(s && l && { light: l }) })); return t && '?' + t; }

export function readParams(search = location.search): Params {
  const q = new URLSearchParams(search), num = (k: string) => { const v = q.get(k); return v === null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v); }, on = (k: string, d: boolean) => q.has(k) ? !['0', 'false', 'off'].includes(q.get(k)!) : d;
  const pick = <T extends string>(k: string, list: readonly T[]) => list.includes(q.get(k) as T) ? q.get(k) as T : null;
  const film = num('film') ?? (q.has('shot') ? num('f') ?? 1 : null), still = film !== null, drives = on('auto', false) || q.has('keys') || q.has('s');
  return {
    film, shot: q.get('shot') ?? 'hero', stage: pick('stage', Object.keys(STAGES)), light: lightId(q.get('light')), s: num('s'), auto: on('auto', false), keys: q.get('keys'), cam: pick('cam', CAMS), ui: on('ui', !still), stats: on('stats', false), audio: on('audio', !still), w: num('w'), h: num('h'), scale: num('scale') ?? (still ? 1 : null), quality: pick('quality', QUALITIES), drive: pick('drive', DRIVINGS),
    sun: num('sun'), rain: num('rain'), fog: num('fog'), mb: num('mb'), lod: num('lod'), grain: num('grain'), shadows: num('shadows'), ao: num('ao'), lights: q.has('lights') ? on('lights', true) : null, models: pick('models', ['old', 'new'] as const), grass: grassOf(q.get('grass')), wind: windOf(q.get('wind')), downpour: rainOf(q.get('downpour')), storm: stormOf(q.get('storm')), dof: num('dof'), frames: num('frames') ?? (still ? 40 : 60), live: on('live', false), step: num('step'), hz: num('hz'), out: num('out'), dist: num('dist') ?? 6, up: num('up') ?? 1.6, dmg: q.get('dmg'), ghost: num('ghost'), race: q.has('race') ? cleanCode(q.get('race')) : null, contact: contactOf(q.get('contact')), car: q.get('car'), no: (q.get('no') ?? '').split(',').filter(Boolean), store: on('store', !still && !on('test', false)), test: still || drives || q.has('step') || on('test', false),
  };
}
