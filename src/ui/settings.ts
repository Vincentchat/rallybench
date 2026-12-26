/** The rows of the settings page, and the place where the settings are kept between visits. A new setting is a field in Settings (src/types.ts) and one line here. What has no line here is not kept: which car is driven, and the steering help of the normal one, belong to the F10 menu (src/dev). */
import { DEFAULT_SETTINGS, type Quality, type Settings } from '../types';
import { SMALLER, drawn, output, screenSide, windowSize } from '../core/size';

const KEY = 'trollvei84.settings';
/** Graphics and sharpness follow from the measurement at the start until somebody chooses them. Before that they are not kept: a visit while the computer was busy would set them for good. The first version kept them with every other change (no `v` in the entry); of those only what the measurement cannot have chosen counts. */
let own = false;
export const chosen = () => own;
/** Parts of the picture that follow the level until somebody wants one otherwise, and the two effects that a level can leave out. */
const PARTS = ['forest', 'shadows', 'reflections', 'beams', 'contacts', 'occlusion', 'smoothing', 'spray', 'rain', 'lens', 'focus', 'contactsOn', 'occlusionOn'] as const;
/** What the measurement chooses, and what goes with it. */
const MEASURED: readonly (keyof Settings)[] = ['quality', 'maxPixels', 'renderScale', ...PARTS];

/** Settings of the last visit, or the defaults. Unknown or damaged values are ignored. */
export function loadSettings(): Settings {
  const s: any = { ...DEFAULT_SETTINGS };
  try { const o = JSON.parse(localStorage.getItem(KEY) ?? '{}'); own = o.v === 2 ? 'quality' in o : o.quality === 'ultra' || (o.maxPixels ?? 2560) !== 2560; for (const r of ROWS) for (const k of keysOf(r)) if (k in o && (k === r.key ? r.valid(o[k]) : typeof o[k] === 'boolean' || o[k] === null) && (own || !MEASURED.includes(k))) s[k] = o[k]; } catch { /* private window */ }
  return tidy(s);
}
/** As many pixels as the screen has or more: that is all of them, on every other screen too. */
const tidy = (s: Settings): Settings => typeof screen !== 'undefined' && s.maxPixels >= screenSide() ? { ...s, maxPixels: 0 } : s;
/** before = what they were: tells whether somebody has just chosen the graphics. measured = leave them to the measurement again */
export function saveSettings(s: Settings, before = s, measured = false) { own = !measured && (own || MEASURED.some(k => s[k] !== before[k])); const kept = Object.fromEntries(Object.entries(s).filter(([k]) => ROWS.some(r => (keysOf(r) as string[]).includes(k)) && (own || !MEASURED.includes(k as keyof Settings)))); try { localStorage.setItem(KEY, JSON.stringify({ v: 2, ...kept })); } catch { /* private window */ } }

export type Tab = 'game' | 'controls' | 'graphics' | 'sound';
export const TABS: readonly (readonly [Tab, string])[] = [['game', 'Game'], ['controls', 'Controls'], ['graphics', 'Graphics'], ['sound', 'Sound']];
interface Base { key: keyof Settings; /** null = it is chosen somewhere else */ tab: Tab | null; group: string; label: string; help: string | ((s: Settings) => string); valid(v: any): boolean; /** when what is shown is not simply the value */ get?(s: Settings): any; set?(s: Settings, v: any): Settings }
/** level = one of the five levels, for some with a switch in front of it: `on` is its key, `shown` what it stands at */
export type Row = Base & ({ kind: 'choice'; options: Choices | ((s: Settings) => Choices) } | { kind: 'level'; on?: Switch; shown?(s: Settings): boolean } | { kind: 'scale'; min: number; max: number; step: number; text(v: number): string } | { kind: 'switch' });

type Choices = [value: any, label: string][];
type Switch = 'contactsOn' | 'occlusionOn' | 'beamsOn' | 'focusOn';
const keysOf = (r: Row): (keyof Settings)[] => r.kind === 'level' && r.on ? [r.key, r.on] : [r.key];

type Place = [tab: Tab | null, group: string];
const choice = ([tab, group]: Place, key: keyof Settings, label: string, options: Choices, help = ''): Row => ({ kind: 'choice', key, tab, group, label, options, help, valid: v => options.some(o => o[0] === v) });
const scale = ([tab, group]: Place, key: keyof Settings, label: string, min: number, max: number, step: number, text: (v: number) => string, help = ''): Row => ({ kind: 'scale', key, tab, group, label, min, max, step, text, help, valid: v => typeof v === 'number' && v >= min && v <= max });
const flip = ([tab, group]: Place, key: keyof Settings, label: string, help = ''): Row => ({ kind: 'switch', key, tab, group, label, help, valid: v => typeof v === 'boolean' });
const at = ([tab, group]: Place) => ({ tab, group });
const percent = (v: number) => v < .005 ? 'Off' : Math.round(v * 100) + ' %';

export const LEVELS: [Quality, string][] = [['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['very', 'Very high'], ['ultra', 'Ultra']];
/** A part of the picture that is as fine as the graphics level says until somebody wants it otherwise. on = the key of a switch, for what can be left out. */
const part = (key: Exclude<typeof PARTS[number], Switch>, label: string, help: string, on?: Switch): Row => ({ kind: 'level', key, on, tab: 'graphics', group: 'Quality', label, help, valid: v => v === null || LEVELS.some(o => o[0] === v), get: s => s[key] ?? s.quality, set: (s, v) => ({ ...s, [key]: v === s.quality ? null : v }), ...(on && { shown: (s: Settings) => s[on] ?? s.quality !== 'low' }) });
/** The switch in front of a level. Where the graphics level has an opinion of its own, agreeing with it is no choice. */
export const withSwitch = (r: Row, s: Settings, v: boolean): Settings => r.kind !== 'level' || !r.on ? s : { ...s, [r.on]: (r.on === 'contactsOn' || r.on === 'occlusionOn') && v === (s.quality !== 'low') ? null : v };
/** Everything as the level says. */
export const withLevel = (s: Settings, quality: Quality): Settings => ({ ...s, quality, ...Object.fromEntries(PARTS.map(k => [k, null])) });

const size = ([w, h]: readonly [number, number]) => `${Math.round(w)} x ${Math.round(h)}`;
/** All pixels of the window, or fewer. */
const sizes = (): Choices => { const n = windowSize(), side = Math.max(...n); return [[0, `Native ${size(n)}`], ...SMALLER.filter(m => m < side).map((m): Choices[0] => [m, size(output(n, m))])]; };
/** What is really drawn: with very many pixels it is less than somebody has asked for. */
export const drawnSize = (s: Settings) => s.renderScale ? size(drawn(output(windowSize(), s.maxPixels), s.renderScale)) : '';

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
  { kind: 'choice', key: 'maxPixels', ...at(DISPLAY), label: 'Resolution', options: sizes, help: 'Native is every pixel of the window. The first thing to lower on a weak graphics card.', valid: v => v === 0 || (SMALLER as readonly number[]).includes(v), get: s => s.maxPixels >= Math.max(...windowSize()) ? 0 : s.maxPixels },
  { ...scale(DISPLAY, 'renderScale', 'Render scale', .45, 2, .05, v => v < .5 ? 'Auto' : Math.round(v * 100) + ' %', ''), help: s => s.renderScale > 1 ? `Drawn in ${drawnSize(s)} and shrunk: finer, and heavy for the graphics card.` : s.renderScale ? `Drawn in ${drawnSize(s)}.` : 'Auto keeps the pictures quick: the world gets coarser where a place is heavy.', valid: (v: any) => v === 0 || (typeof v === 'number' && v >= .5 && v <= 2), get: (s: Settings) => s.renderScale || .45, set: (s: Settings, v: number) => ({ ...s, renderScale: v < .5 ? 0 : v }) },
  flip(DISPLAY, 'fps', 'Show FPS', 'Pictures per second, in the corner.'),
  part('forest', 'Forest', 'How far away trees and bushes keep their fine shape.'),
  part('shadows', 'Shadows of the cars', 'How sharp they are, and how many cars in a race have a sharp one.'),
  part('contacts', 'Contact shadows', 'Small shadows where things touch: grass, stones, tyres. Enter switches them on and off.', 'contactsOn'),
  part('occlusion', 'Ambient occlusion', 'Less light from the sky between things that stand close together. Enter switches it on and off.', 'occlusionOn'),
  part('reflections', 'Reflections', 'The picture in the wet road.'),
  part('beams', 'Light beams', 'Sun between the trees. Enter switches them on and off.', 'beamsOn'),
  part('focus', 'Depth of field', 'Soft where the lens is not focused: in replays, at the finish and in the view over the hood. Enter switches it on and off.', 'focusOn'),
  part('smoothing', 'Anti-aliasing', 'Smooth edges, and thin stems that stay whole.'),
  part('spray', 'Rain and spray', 'How many drops there are, and how many rivals throw some.'),
  part('rain', 'New rain', 'Drops near the camera, layers behind them, splashes. Only where the new rain falls; the row above is for the other one.'),
  part('lens', 'Lens and film', 'Low is a simple version for weak graphics cards. All others are the same.'),
  flip(EFFECTS, 'glow', 'Bloom and glare', 'Light that spreads around bright things.'),
  flip(EFFECTS, 'flare', 'Lens flare', 'Star and mirror pictures of lamps and of the sun.'),
  flip(EFFECTS, 'fringes', 'Colour fringes', 'Fine coloured edges near the sides of the picture.'),
  flip(EFFECTS, 'vignette', 'Vignette', 'Darker corners.'),
  choice(EFFECTS, 'lightning', 'Lightning', [['full', 'Full'], ['soft', 'Soft'], ['off', 'Off']], 'Soft: a slow glow in the clouds, nothing flickers. Off: only the thunder is heard.'),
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
export function resetTab(s: Settings, tab: Tab): Settings { const o: any = { ...s }; for (const r of ROWS) if (r.tab === tab) for (const k of keysOf(r)) o[k] = DEFAULT_SETTINGS[k]; return tidy(o); }
/** Somebody has made single parts finer or coarser than the level. */
export const custom = (s: Settings) => PARTS.some(k => s[k] !== null);
