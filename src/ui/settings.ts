/** The rows of the settings page, and the place where the settings are kept between visits. A new setting is a field in Settings (src/types.ts) and one line here. What has no line here is not kept: which car is driven, and the steering help of the normal one, belong to the F10 menu (src/dev). */
import { DEFAULT_SETTINGS, type Quality, type Settings } from '../types';

const KEY = 'trollvei84.settings';
/** Graphics and sharpness follow from the measurement at the start until somebody chooses them. Before that they are not kept: a visit while the computer was busy would set them for good. The first version kept them with every other change (no `v` in the entry); of those only what the measurement cannot have chosen counts. */
let own = false;
export const chosen = () => own;
/** What the measurement chooses, and what goes with it. */
const MEASURED: readonly (keyof Settings)[] = ['quality', 'maxPixels', 'forest', 'shadows', 'reflections', 'beams', 'renderScale'];

/** Settings of the last visit, or the defaults. Unknown or damaged values are ignored. */
export function loadSettings(): Settings {
  const s: any = { ...DEFAULT_SETTINGS };
  try { const o = JSON.parse(localStorage.getItem(KEY) ?? '{}'); own = o.v === 2 ? 'quality' in o : o.quality === 'ultra' || (o.maxPixels ?? 2560) !== 2560; for (const r of ROWS) if (r.key in o && r.valid(o[r.key]) && (own || !MEASURED.includes(r.key))) s[r.key] = o[r.key]; } catch { /* private window */ }
  return s;
}
/** before = what they were: tells whether somebody has just chosen the graphics. measured = leave them to the measurement again */
export function saveSettings(s: Settings, before = s, measured = false) { own = !measured && (own || MEASURED.some(k => s[k] !== before[k])); const kept = Object.fromEntries(Object.entries(s).filter(([k]) => ROWS.some(r => r.key === k) && (own || !MEASURED.includes(k as keyof Settings)))); try { localStorage.setItem(KEY, JSON.stringify({ v: 2, ...kept })); } catch { /* private window */ } }

export type Tab = 'game' | 'controls' | 'graphics' | 'sound';
export const TABS: readonly (readonly [Tab, string])[] = [['game', 'Game'], ['controls', 'Controls'], ['graphics', 'Graphics'], ['sound', 'Sound']];
interface Base { key: keyof Settings; /** null = it is chosen somewhere else */ tab: Tab | null; group: string; label: string; help: string; valid(v: any): boolean; /** when what is shown is not simply the value */ get?(s: Settings): any; set?(s: Settings, v: any): Settings }
export type Row = Base & ({ kind: 'choice'; options: [value: any, label: string][] } | { kind: 'scale'; min: number; max: number; step: number; text(v: number): string } | { kind: 'switch' });

type Place = [tab: Tab | null, group: string];
const choice = ([tab, group]: Place, key: keyof Settings, label: string, options: [any, string][], help = ''): Row => ({ kind: 'choice', key, tab, group, label, options, help, valid: v => options.some(o => o[0] === v) });
const scale = ([tab, group]: Place, key: keyof Settings, label: string, min: number, max: number, step: number, text: (v: number) => string, help = ''): Row => ({ kind: 'scale', key, tab, group, label, min, max, step, text, help, valid: v => typeof v === 'number' && v >= min && v <= max });
const flip = ([tab, group]: Place, key: keyof Settings, label: string, help = ''): Row => ({ kind: 'switch', key, tab, group, label, help, valid: v => typeof v === 'boolean' });
const percent = (v: number) => v < .005 ? 'Off' : Math.round(v * 100) + ' %';

export const LEVELS: [Quality, string][] = [['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['very', 'Very high'], ['ultra', 'Ultra']];
/** A part of the picture that is as fine as the graphics level says until somebody wants it otherwise. */
const part = (key: 'forest' | 'shadows' | 'reflections' | 'beams', label: string, help: string, options = LEVELS, as: (q: Quality) => Quality = q => q): Row => ({ kind: 'choice', key, tab: 'graphics', group: 'Quality', label, options, help, valid: v => v === null || options.some(o => o[0] === v), get: s => as(s[key] ?? s.quality), set: (s, v) => ({ ...s, [key]: v === as(s.quality) ? null : v }) });

const DRIVE: Place = ['game', 'Driving'], VIEW: Place = ['game', 'Screen'], WORLD: Place = ['game', 'Driver'], DISPLAY: Place = ['graphics', 'Display'], EFFECTS: Place = ['graphics', 'Effects'], SOUND: Place = ['sound', 'Volume'], ELSEWHERE: Place = [null, ''];
export const ROWS: Row[] = [
  flip(WORLD, 'share', 'World times', 'Sends your name and your best runs to the world table.'),
  choice(DRIVE, 'gearbox', 'Gearbox', [['auto', 'Automatic'], ['manual', 'Manual']], 'Manual: you change the six gears yourself.'),
  flip(DRIVE, 'ghost', 'Ghost', 'Your best run drives along as a car of light.'),
  choice(VIEW, 'units', 'Units', [['km/h', 'km/h'], ['mph', 'mph']], 'Speed and distance.'),
  flip(VIEW, 'hud', 'Instruments', 'Off: only the car, the road and the time at the finish.'),
  flip(VIEW, 'pedals', 'Pedals', 'How far you press throttle and brake, above the speed.'),
  scale(VIEW, 'cameraShake', 'Camera shake', 0, 1, .1, percent, 'The camera is bolted to the roll cage.'),
  { ...choice(ELSEWHERE, 'quality', 'Graphics', LEVELS), tab: 'graphics' },
  choice(DISPLAY, 'maxPixels', 'Resolution', [[1280, '1280 x 720'], [1600, '1600 x 900'], [1920, '1920 x 1080'], [2560, '2560 x 1440'], [3840, '3840 x 2160']], 'The most the picture may have. The first thing to lower on a weak graphics card.'),
  { ...scale(DISPLAY, 'renderScale', 'Render scale', .45, 1, .05, v => v < .5 ? 'Auto' : Math.round(v * 100) + ' %', 'Auto keeps the pictures quick: the world gets coarser where a place is heavy.'), valid: (v: any) => v === 0 || (typeof v === 'number' && v >= .5 && v <= 1), get: (s: Settings) => s.renderScale || .45, set: (s: Settings, v: number) => ({ ...s, renderScale: v < .5 ? 0 : v }) },
  flip(DISPLAY, 'fps', 'Show FPS', 'Pictures per second, in the corner.'),
  part('forest', 'Forest', 'How far away trees and bushes keep their fine shape.'),
  part('shadows', 'Shadows', 'Shape of the car that throws its shadow.', [['low', 'Low'], ['high', 'High']], q => q === 'low' || q === 'medium' ? 'low' : 'high'),
  part('reflections', 'Reflections', 'The picture in the wet road.'),
  part('beams', 'Light beams', 'Sun between the trees.'),
  scale(EFFECTS, 'motionBlur', 'Motion blur', 0, 1, .1, percent, '100 % is the open shutter of a film camera.'),
  scale(EFFECTS, 'grain', 'Film grain', 0, 1, .1, percent, 'Grain of the film stock.'),
  scale(EFFECTS, 'fov', 'Field of view', 50, 90, 2, v => v + '°', 'How wide the camera sees.'),
  scale(SOUND, 'volume', 'Master', 0, 1, .1, percent, 'Everything you hear.'),
  scale(SOUND, 'engineVolume', 'Engine', 0, 1, .1, percent, 'Engine, turbo, gearbox.'),
  scale(SOUND, 'effectsVolume', 'Road and rain', 0, 1, .1, percent, 'Tyres, stones, water, wiper.'),
];
export const valueOf = (r: Row, s: Settings): any => r.get ? r.get(s) : s[r.key];
export const withValue = (r: Row, s: Settings, v: any): Settings => r.set ? r.set(s, v) : { ...s, [r.key]: v };
/** Everything on this tab as it was at the beginning. */
export function resetTab(s: Settings, tab: Tab): Settings { const o: any = { ...s }; for (const r of ROWS) if (r.tab === tab) o[r.key] = DEFAULT_SETTINGS[r.key]; return o; }
/** Somebody has made single parts finer or coarser than the level. */
export const custom = (s: Settings) => s.forest !== null || s.shadows !== null || s.reflections !== null || s.beams !== null;
