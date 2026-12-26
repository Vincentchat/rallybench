/** F10, Post effects: the picture. Film, colour, lens, focus and shadows are tuned by eye for the light and the view that one sees; Save writes them into the game (src/render/post/tuned.ts). Everything that players find in their settings is here too, and is kept like there. */
import type { Quality, Settings } from '../types';
import { h } from '../ui/dom';
import { LEVELS, ROWS, valueOf, withLevel, withSwitch, withValue, type Row } from '../ui/settings';
import { addCube, parseCube } from '../render/post/cube';
import type { FilmLook } from '../render/post/looks';
import { BARE, CURVES, GRASS, HOOD, LENS, NEUTRAL, SAVED, SECOND, TUNED, keep, placeOf, putBack, sameGrade, unsaved, write, type Curve, type Focus, type Grade, type Grass, type Models, type Zone } from '../render/post/tuned';
import { button, choice, copy, flip, sheet, slider, tabs, textBox, type Dial, type Page, type Paint, type PanelHooks } from './kit';

/** tools/looks_server.ts; only the dev server has it. */
const SERVER = '/__tuned';
type Knob = Dial & { key: keyof FilmLook };
const knob = (key: keyof FilmLook, title: string, min: number, max: number, step: number, help?: string, unit?: string): Knob => ({ key, title, min, max, step, help, unit });
const K = {
  ev: knob('ev', 'Exposure', -2, 6, .05, undefined, 'EV'), contrast: knob('contrast', 'Contrast', .6, 2.8, .02, '1 = the film as it was copied. A harder print is higher.'), sat: knob('sat', 'Saturation', 0, 2, .02), temp: knob('temp', 'Warmth', -1, 1, .01), tint: knob('tint', 'Tint', -1, 1, .01, 'Left: magenta. Right: green.'),
  open: knob('open', 'Open the shadows', 0, 1, .02, 'Brightens large dark areas, the light ones stay.'), openMax: knob('openMax', 'At most', 0, 4, .1, undefined, 'EV'), clarity: knob('clarity', 'Clarity', 0, .6, .01, 'Contrast of small things.'),
  auto: knob('auto', 'Follows the light', 0, 1, .02, 'How much of a change the exposure makes up for. 0 = fixed.'), close: knob('close', 'Closes stronger', 1, 5, .1, 'So many times as much when it gets brighter.'), tau: knob('tau', 'Takes', .1, 4, .1, undefined, 's'),
  bloom: knob('bloom', 'Bloom', 0, .25, .002, 'Share of the light that spreads around bright things.'), veil: knob('veil', 'Veil', 0, .05, .001, 'Light that spreads over the whole picture.'), halo: knob('halo', 'Red halo', 0, .15, .002, 'Light that comes back from the film base.'),
  flare: knob('flare', 'Star and streak', 0, 4, .05), flareFrom: knob('flareFrom', 'From brightness', 1, 80, .5), ghost: knob('ghost', 'Mirror pictures', 0, 3, .05), ca: knob('ca', 'Colour fringes', 0, 4, .05, undefined, 'px'),
  vignette: knob('vignette', 'Vignette', 0, 1, .02), corner: knob('corner', 'Soft corners', 0, 3, .05), sharpen: knob('sharpen', 'Sharpness', 0, 2, .05), grain: knob('grain', 'Grain of the film', 0, .2, .002),
};
const CURVE: Record<Curve, string> = { film: 'Film', agx: 'AgX', punchy: 'AgX punchy', neutral: 'Neutral', uchimura: 'GT', aces: 'ACES' };
const ZONES = [['all', 'All'], ['dark', 'Shadows'], ['mid', 'Midtones'], ['bright', 'Highlights']] as const;
type ZoneKey = typeof ZONES[number][0];
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
/** What a page changes: the look of one light and view, the shadows of a light, the lens, what stands in the world, or only settings. */
type Scope = 'place' | 'light' | 'lens' | 'world' | 'player';
const MODELS: readonly (readonly [keyof Models, string, string])[] = [['stones', 'Stones', 'At the edge of the road, boulders and small ones.'], ['logs', 'Fallen wood', 'Single logs, stumps and sticks.'], ['timber', 'Log stacks', 'Beside the road and across its ends.'], ['leaves', 'Leaves', 'On the ground and on the road.'], ['ferns', 'Ferns', 'Bracken too.'], ['bark', 'Bark of trees', 'New: every spot has its own gloss, and light gets lost in the cracks.'], ['meadow', 'Meadow', 'Five grasses and clovers on the verges and in the clearings. Old: our own grass alone.'], ['flowers', 'Flowers', 'Buttercups, daisies, cow parsley, clover heads, lupins, goldenrod, thrift and campion. Old: none.'], ['needles', 'Spruces and pines', 'In summer they are lighter, as in June. Old: as dark as in autumn.']], SWARD: typeof MODELS = [['depth', 'Shade inside the grass', 'It gets dark between the blades. Old: bright down to the ground.'], ['afar', 'Grass from afar', 'Behind the last plants the ground looks like grass. Old: bare ground.']];

/** Colour wheel. The nearer to its middle, the finer: the way out is the root of the strength. */
function wheel(paint: Paint, title: string, get: () => Zone, set: (z: Partial<Zone>) => void): HTMLElement {
  const dot = h('i'), el = h('div', 'dev-wheel', dot); el.tabIndex = 0; el.setAttribute('role', 'slider'); el.setAttribute('aria-label', title + ', colour'); el.setAttribute('aria-valuemin', '0'); el.setAttribute('aria-valuemax', '100'); el.title = 'Drag for a colour, double click for none';
  const to = (e: PointerEvent) => { const b = el.getBoundingClientRect(), x = (e.clientX - b.left) / b.width * 2 - 1, y = 1 - (e.clientY - b.top) / b.height * 2, r = Math.hypot(x, y), k = r > 1 ? 1 / r : r; set({ x: x * k, y: y * k }); };
  el.onpointerdown = e => { if (e.button) return; el.setPointerCapture(e.pointerId); to(e); }; el.onpointermove = e => { if (el.hasPointerCapture(e.pointerId)) to(e); }; el.ondblclick = () => set({ x: 0, y: 0 });
  el.onkeydown = e => { const q = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] } as Record<string, number[]>)[e.key], k = e.shiftKey ? .05 : .01; if (e.key === 'Home') set({ x: 0, y: 0 }); else if (q) { const z = get(), x = z.x + q[0] * k, y = z.y + q[1] * k, l = Math.max(1, Math.hypot(x, y)); set({ x: x / l, y: y / l }); } else return; e.preventDefault(); };
  paint.push(() => { const z = get(), l = Math.hypot(z.x, z.y), k = l > 1e-6 ? 1 / Math.sqrt(l) : 0; dot.style.left = 50 + z.x * k * 50 + '%'; dot.style.top = 50 - z.y * k * 50 + '%'; el.setAttribute('aria-valuenow', String(Math.round(l * 100))); }); return el;
}

export function effectsPage(on: PanelHooks): Page {
  const F = () => on.frame(), sheets: { name: string; scope: Scope; hint: string; paint: Paint; el: HTMLElement; reset(): void; changed(): boolean }[] = []; let tab = 0, shown = '', timer = 0, server = false, files: string[] = [], note = '';
  const touch = () => { note = ''; on.redraw(); paint(); };

  // ---- what the rows change
  const moved = () => TUNED.look[F().place], grade = (): Grade => TUNED.grade[F().place] ?? NEUTRAL;
  const setGrade = (q: Partial<Grade>) => { const g = { ...grade(), ...q }; if (sameGrade(g, NEUTRAL)) delete TUNED.grade[F().place]; else TUNED.grade[F().place] = g; touch(); };
  const setZone = (k: ZoneKey, q: Partial<Zone>) => setGrade({ [k]: { ...grade()[k], ...q } });
  const setLook = (k: keyof FilmLook, by: number) => { const m = TUNED.look[F().place] ??= {}; if (by) m[k] = by; else delete m[k]; if (!Object.keys(m).length) delete TUNED.look[F().place]; touch(); };
  /** The view over the hood has a lens of its own; the page shows the one of this view, and its usual numbers. */
  const L = () => F().hood ? TUNED.hood : TUNED.focus, usual = () => F().hood ? HOOD : LENS, setLens = (q: Partial<Focus>) => { const l = { ...L(), ...q }; if (F().hood) TUNED.hood = l; else TUNED.focus = l; touch(); };
  /** The game has depth of field at this moment. What the menu and the free camera show is always what the game shows. */
  const soft = () => on.settings().focusOn && (L().always || F().watched);
  /** Rows that do nothing as long as `why` has a reason, which stands above them. */
  const only = (p: Paint, why: () => string, ...rows: HTMLElement[]) => { const text = h('p', 'about'), box = h('div', 'dev-only', ...rows); p.push(() => { const w = why(); text.textContent = w; text.hidden = !w; box.inert = !!w; }); return [text, box]; };
  const setShade = (k: 'contact' | 'ao', by: number | undefined) => { const m = { ...TUNED.shade[F().set], [k]: by }; if (!by) delete m[k]; if (Object.keys(m).length) TUNED.shade[F().set] = m; else delete TUNED.shade[F().set]; touch(); };

  /** A new page. `list` makes its rows, `looks` are the numbers of the film that Reset puts back with it. */
  const page = (name: string, scope: Scope, hint: string, list: (p: Paint) => HTMLElement[], looks: Knob[] = [], more?: { reset(): void; changed(): boolean }) => {
    const p: Paint = [], el = sheet('fx', sheets.length, hint); el.append(...list(p));
    sheets.push({ name, scope, hint, paint: p, el, reset() { for (const f of looks) setLook(f.key, 0); more?.reset(); touch(); }, changed: () => looks.some(f => !!moved()?.[f.key]) || !!more?.changed() });
  };
  const head = (text: string) => h('h3', '', text);
  /** A number of the look: what stands there is the whole of it, what is kept is by how much it was moved. */
  const look = (p: Paint, f: Knob) => { const base = () => F().base[f.key], by = () => moved()?.[f.key] ?? 0; return slider(p, f, { get: () => base() + by(), set: x => { const d = x - base(); setLook(f.key, Math.abs(d) < f.step / 2 ? 0 : d); }, changed: () => !!by(), reset: () => setLook(f.key, 0) }); };
  const number = (p: Paint, f: Dial, get: () => number, set: (x: number) => void, usual: number, hidden?: () => boolean) => slider(p, f, { get, set, changed: () => Math.abs(get() - usual) > 1e-6, reset: () => set(usual), hidden });

  // ---- the settings of the player, the same as on the settings page
  const change = (s: Settings) => { on.change(s, true); touch(); };
  const setting = (p: Paint, key: keyof Settings): HTMLElement => {
    const r = ROWS.find(q => q.key === key) as Row, S = on.settings, get = () => valueOf(r, S()), set = (v: any) => change(withValue(r, S(), v)), help = typeof r.help === 'string' ? r.help.replace(/ Enter switches .*$/, '') : '';
    if (key === 'quality') return choice(p, r.label, LEVELS, { get: () => S().quality, set: (v: Quality) => change(withLevel(S(), v)) }, 'All parts below follow it.');
    if (r.kind === 'level') return choice<string>(p, r.label, [...(r.on ? [['off', 'Off'] as const] : []), ...LEVELS], { get: () => r.shown && !r.shown(S()) ? 'off' : get(), set: v => change(v === 'off' ? withSwitch(r, S(), false) : withSwitch(r, withValue(r, S(), v), true)), changed: () => S()[r.key] !== null }, help);
    if (r.kind === 'switch') return flip(p, r.label, { get, set }, help); if (r.kind === 'choice') return choice(p, r.label, () => typeof r.options === 'function' ? r.options(S()) : r.options, { get, set }, help);
    const k = r.max <= 2 ? 100 : 1, round = (x: number) => Math.min(r.max, Math.max(r.min, Math.round(x / k / r.step) * r.step)); return slider(p, { title: r.label, unit: k > 1 ? '%' : '°', min: r.min * k, max: r.max * k, step: r.step * k, help: key === 'renderScale' ? 'Finer or coarser than the resolution.' : help }, { get: () => get() * k, set: x => set(Number(round(x).toFixed(4))) });
  };

  // ---- the pages
  const ink = (k: 'black' | 'white') => ({ get: () => grade()[k] * 100, set: (x: number) => setGrade({ [k]: x / 100 }) });
  page('Film', 'place', '', p => [
    choice(p, 'Tone curve', CURVES.map(c => [c, CURVE[c]] as const), { get: () => grade().curve, set: v => setGrade({ curve: v }), changed: () => grade().curve !== 'film' }, 'Film is ours. The others are there to compare with (GT: Gran Turismo). Middle grey stays as bright.'),
    look(p, K.ev), look(p, K.contrast), look(p, K.sat), look(p, K.temp), look(p, K.tint), head('Shadows and depth'), look(p, K.open), look(p, K.openMax), look(p, K.clarity),
    number(p, { title: 'Black', min: -10, max: 20, step: .5, unit: '%', help: 'Higher: faded blacks.' }, ink('black').get, ink('black').set, 0), number(p, { title: 'White', min: 60, max: 120, step: .5, unit: '%' }, ink('white').get, ink('white').set, 100),
    head('Exposure by itself'), look(p, K.auto), look(p, K.close), look(p, K.tau),
  ], [K.ev, K.contrast, K.sat, K.temp, K.tint, K.open, K.openMax, K.clarity, K.auto, K.close, K.tau], { reset: () => setGrade({ curve: 'film', black: 0, white: 1 }), changed: () => { const g = grade(); return g.curve !== 'film' || g.black !== 0 || g.white !== 1; } });

  const pick = h('select'), file = h('input'); file.type = 'file'; file.accept = '.cube'; file.hidden = true; pick.setAttribute('aria-label', 'Colour table'); pick.onchange = () => setGrade({ lut: pick.value });
  file.onchange = async () => {
    const f = file.files?.[0]; file.value = ''; if (!f) return; const name = f.name.replace(/[^\w .()-]+/g, '_'); let said = '';
    try {
      const text = await f.text(); addCube(name, parseCube(text)); if (!files.includes(name)) files.push(name);
      said = server && await send('/lut?name=' + encodeURIComponent(name), text) ? `${name} is in the game's files now.` : `${name} works until the next reload. For good, put it into public/assets/grade/luts.`;
    } catch (e) { note = e instanceof Error ? e.message : String(e); paint(); return; } setGrade({ lut: name, lutMix: 1 }); note = said; paint();
  };
  const colours = { reset: () => setGrade(PLAIN_ZONES()), changed: () => { const g = grade(); return ZONES.some(([k]) => JSON.stringify(g[k]) !== JSON.stringify(NEUTRAL[k])) || g.darkTo !== NEUTRAL.darkTo || g.brightFrom !== NEUTRAL.brightFrom || !!g.lut; } };
  page('Colour', 'place', '', p => [
    h('div', 'dev-zones', ...ZONES.map(([k, title]) => {
      const row = (t: string, q: 'light' | 'contrast' | 'sat', min: number, max: number, usual: number) => number(p, { title: t, min, max, step: .02 }, () => grade()[k][q], x => setZone(k, { [q]: x }), usual), box = h('div', 'dev-zone', h('b', '', title), wheel(p, title, () => grade()[k], z => setZone(k, z)), row('Light', 'light', -3, 3, 0), row('Contrast', 'contrast', .4, 2, 1), row('Colour', 'sat', 0, 2, 1));
      p.push(() => { box.classList.toggle('on', JSON.stringify(grade()[k]) !== JSON.stringify(NEUTRAL[k])); }); return box;
    })),
    number(p, { title: 'Shadows end', min: -6, max: 0, step: .1, unit: 'EV', help: 'Below middle grey. They fade in over three stops.' }, () => grade().darkTo, x => setGrade({ darkTo: x }), -1), number(p, { title: 'Highlights begin', min: 0, max: 6, step: .1, unit: 'EV' }, () => grade().brightFrom, x => setGrade({ brightFrom: x }), 1),
    (() => { const box = h('div', 'dev-row wide', h('span', 'name', 'Colour table (.cube)'), h('div', 'dev-file', pick, button('', 'Load …', () => file.click()), file), h('small', '', 'A LUT from DaVinci Resolve, Photoshop or Lightroom, for colours of the screen (sRGB in and out).')); p.push(() => { const g = grade(), all = [...new Set([...files, ...(g.lut ? [g.lut] : [])])].sort(); if (pick.dataset.all !== all.join('|')) { pick.dataset.all = all.join('|'); pick.replaceChildren(...['', ...all].map(n => { const o = h('option', '', n || 'None'); o.value = n; return o; })); } pick.value = g.lut; box.classList.toggle('changed', !!g.lut); }); return box; })(),
    number(p, { title: 'Strength of the table', min: 0, max: 100, step: 1, unit: '%' }, () => grade().lutMix * 100, x => setGrade({ lutMix: x / 100 }), 100, () => !grade().lut),
  ], [], colours);

  page('Lens', 'place', 'Switches are the settings of the player. Sliders belong to the look of this light.', p => [
    head('Glow'), setting(p, 'glow'), look(p, K.bloom), look(p, K.veil), look(p, K.halo), head('Flare'), setting(p, 'flare'), look(p, K.flare), look(p, K.flareFrom), look(p, K.ghost), head('Edges'), setting(p, 'fringes'), look(p, K.ca), setting(p, 'vignette'), look(p, K.vignette), look(p, K.corner),
    head('Film'), look(p, K.sharpen), setting(p, 'grain'), look(p, K.grain), head('Camera'), setting(p, 'motionBlur'), setting(p, 'fov'),
  ], [K.bloom, K.veil, K.halo, K.flare, K.flareFrom, K.ghost, K.ca, K.vignette, K.corner, K.sharpen, K.grain]);

  const lens = (p: Paint, k: 'stop' | 'at' | 'pull' | 'most' | 'cat' | 'oval', f: Dial, hidden?: () => boolean) => slider(p, f, { get: () => L()[k], set: x => setLens({ [k]: x }), changed: () => Math.abs(L()[k] - usual()[k]) > 1e-6, reset: () => setLens({ [k]: usual()[k] }), hidden });
  page('Focus', 'lens', '', p => [
    flip(p, 'Enabled', { get: () => on.settings().focusOn && L().always, set: v => { if (v && !on.settings().focusOn) change({ ...on.settings(), focusOn: true }); setLens({ always: v }); }, changed: () => L().always !== usual().always }, 'While driving, and so here and with F8 too. Replays, the finish and the menu have it anyway.'),
    ...only(p, () => soft() ? '' : on.settings().focusOn ? 'Off here, as in the game.' : 'Depth of field is off in the settings (page Quality).', head('Lens'), lens(p, 'stop', { title: 'Aperture', min: .7, max: 16, step: .1, help: 'The f-number: smaller is softer. Long lenses are softer by themselves.' }),
    choice(p, 'Focus on', [['auto', 'Car'], ['middle', 'Middle'], ['hand', 'Distance']] as const, { get: () => L().aim, set: v => setLens({ aim: v }), changed: () => L().aim !== usual().aim }, 'Car: at the wheel, and when F8 turns away from it, what is in the middle.'), lens(p, 'at', { title: 'Distance', min: .3, max: 80, step: .1, unit: 'm' }, () => L().aim !== 'hand'), lens(p, 'pull', { title: 'Time to focus', min: 0, max: 2, step: .05, unit: 's' }, () => L().aim === 'hand'),
    (() => { const row = flip(p, 'Make hood sharp', { get: () => L().sharp, set: v => setLens({ sharp: v }), changed: () => L().sharp !== usual().sharp }, 'The own car stays sharp, whatever the focus is on.'); p.push(() => { row.hidden = !F().hood; }); return row; })(),
    flip(p, 'Show what is sharp', { get: () => F().peak, set: v => { F().peak = v; touch(); } }, 'Orange is too near, blue too far.'),
    head('Discs of light'), lens(p, 'most', { title: 'Largest blur', min: .5, max: 12, step: .1, unit: '%', help: 'Of the picture height.' }), choice(p, 'Blades', [[0, 'Round'], [5, '5'], [6, '6'], [7, '7'], [8, '8'], [9, '9']] as const, { get: () => L().blades, set: v => setLens({ blades: v }), changed: () => L().blades !== usual().blades }), lens(p, 'cat', { title: "Cat's eye", min: 0, max: 1, step: .02, help: 'The corners cut the discs.' }), lens(p, 'oval', { title: 'Tall discs', min: 1, max: 2.5, step: .05, help: 'Above 1: like a cinema scope lens.' })),
  ], [], { reset: () => setLens(usual()), changed: () => (Object.keys(LENS) as (keyof Focus)[]).some(k => L()[k] !== usual()[k]) });

  const sunny = () => F().input.sun > 0, isOn = (key: 'contacts' | 'occlusion') => { const r = ROWS.find(q => q.key === key) as Extract<Row, { kind: 'level' }>; return r.shown!(on.settings()); };
  const shade = (p: Paint, k: 'contact' | 'ao', title: string, max: number) => { const base = () => F().plain[k], by = () => TUNED.shade[F().set]?.[k] ?? 0; return slider(p, { title, min: 0, max, step: .02 }, { get: () => Math.min(max, Math.max(0, base() + by())), set: x => { const d = x - base(); setShade(k, Math.abs(d) < .01 ? 0 : d); }, changed: () => !!by(), reset: () => setShade(k, 0) }); };
  page('Shadows', 'light', '', p => [head('Contact shadows'), ...only(p, () => !isOn('contacts') ? 'Switched off below.' : sunny() ? '' : 'No sun at this place, so there are none, here and in the game. Weather Clear has them everywhere.', shade(p, 'contact', 'Strength', 1)), setting(p, 'contacts'), head('Ambient occlusion'), ...only(p, () => isOn('occlusion') ? '' : 'Switched off below.', shade(p, 'ao', 'Strength', 2)), setting(p, 'occlusion'), head('Others'), setting(p, 'shadows'), setting(p, 'beams')], [], { reset: () => { setShade('contact', 0); setShade('ao', 0); }, changed: () => !!TUNED.shade[F().set] });
  const kinds = Object.keys(SECOND) as (keyof Models)[], setModels = (q: Partial<Models>) => { TUNED.models = { ...TUNED.models, ...q }; touch(); }, every = (v: boolean) => setModels(Object.fromEntries(kinds.map(k => [k, v]))), setGrass = (q: Partial<Grass>) => { TUNED.grass = { ...TUNED.grass, ...q }; touch(); }, models = () => { const n = kinds.filter(k => TUNED.models[k]).length; return n === kinds.length ? 'new' : n ? '' : 'old'; };
  const oldNew = (p: Paint, [k, title, help]: typeof MODELS[number]) => choice(p, title, [[false, 'Old'], [true, 'New']] as const, { get: () => TUNED.models[k], set: v => setModels({ [k]: v }), changed: () => TUNED.models[k] !== SECOND[k] }, help), noMeadow = () => on.renderer().scatter.hasMeadow ? '' : 'There is no meadow here. It stands on Granlia in summer.';
  const blade = (p: Paint, k: keyof Grass, f: Dial, by: number, hidden?: () => boolean) => number(p, f, () => TUNED.grass[k] * by, x => setGrass({ [k]: x / by }), GRASS[k] * by, hidden);
  page('Models', 'world', 'Old and new stand at the same places in the same sizes. Only the picture changes.', p => [
    choice<string>(p, 'All of them', [['old', 'Old'], ['new', 'New']], { get: models, set: v => every(v === 'new'), changed: () => models() !== 'new' }), head('One by one'),
    ...MODELS.flatMap(m => { const [k] = m, row = oldNew(p, m); return k === 'needles' ? only(p, () => on.renderer().scatter.summer ? '' : 'It is autumn here, and in autumn they stay as they are.', row) : k === 'meadow' || k === 'flowers' ? only(p, noMeadow, row) : [row]; }),
    head('Grass in summer'), ...only(p, noMeadow, oldNew(p, SWARD[0]), blade(p, 'shade', { title: 'How dark', min: 0, max: 100, step: 1, unit: '%' }, 100, () => !TUNED.models.depth), oldNew(p, SWARD[1]), blade(p, 'afar', { title: 'How much', min: 0, max: 100, step: 5, unit: '%' }, 100, () => !TUNED.models.afar),
      blade(p, 'reach', { title: 'Plants up to', min: 20, max: 120, step: 2, unit: 'm', help: 'So far the low plants are drawn, the high ones half as far again. Less is faster.' }, 1)),
  ], [], { reset: () => { setModels(SECOND); setGrass(GRASS); }, changed: () => kinds.some(k => TUNED.models[k] !== SECOND[k]) || (Object.keys(GRASS) as (keyof Grass)[]).some(k => TUNED.grass[k] !== GRASS[k]) });
  page('Quality', 'player', 'The same as Settings, Graphics. Kept on this computer.', p => [setting(p, 'quality'), setting(p, 'maxPixels'), setting(p, 'renderScale'), setting(p, 'fps'), ...ROWS.filter(r => r.group === 'Quality' && r.key !== 'shadows' && r.key !== 'contacts' && r.key !== 'occlusion' && r.key !== 'beams').map(r => setting(p, r.key))]);

  // ---- around them
  const bar = tabs(sheets.map(s => s.name), 'fx', 'dev-tabs', i => show(i)), list = h('div', 'dev-body', ...sheets.map(s => s.el)), where = h('b'), state = h('p', 'state'), json = textBox('Tuned numbers'); state.setAttribute('role', 'status');
  /** The other view of the same light gets the same picture. */
  const both = button('', '', () => { const to = other(), from = F().place, m = TUNED.look[from], g = TUNED.grade[from]; if (m) TUNED.look[to] = { ...m }; else delete TUNED.look[to]; if (g) TUNED.grade[to] = g; else delete TUNED.grade[to]; touch(); }), line = h('div', 'dev-place', where, both), inside = () => F().place.endsWith('cockpit'), other = () => placeOf(F().set, !inside());
  const against = () => unsaved() ? SAVED : BARE, hold = button('', '', () => {}), see = (v: boolean) => { F().compare(v ? against() : null); hold.classList.toggle('on', v); on.redraw(); };
  hold.onpointerdown = e => { hold.setPointerCapture(e.pointerId); see(true); }; hold.onpointerup = hold.onpointercancel = hold.onblur = () => see(false); hold.onkeydown = e => { if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat) see(true); }; hold.onkeyup = e => { if (e.code === 'Space' || e.code === 'Enter') see(false); };
  const resetPage = button('', '', () => { sheets[tab].reset(); }), back = button('', 'Undo to saved', () => { putBack(); touch(); });
  const save = button('', 'Save to game', async () => { save.disabled = true; if (await send('', JSON.stringify(write(TUNED)))) { keep(); note = 'Saved in the files of the game, for good. Players get it with the next build.'; } else note = 'The dev server did not take it. Copy JSON and put it into src/render/post/tuned.json.'; paint(); });
  const el = h('div', 'dev-page', bar.bar, line, list, h('footer', '', state, json, h('div', '', hold, resetPage), h('div', '', back, button('', 'Copy JSON', async () => { note = await copy(JSON.stringify(write(TUNED), null, 2), json, 'Copied. It belongs into src/render/post/tuned.json.'); state.textContent = note; }), save)));

  async function send(path: string, body: string) { try { return (await fetch(SERVER + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body })).ok; } catch { return false; } }
  async function ask() { try { const r = await fetch(SERVER); if (!r.ok) return; const q = await r.json(); if (!Array.isArray(q?.luts)) return; server = true; files = [...new Set([...files, ...q.luts as string[]])]; paint(); } catch { /* a build without the dev server: then by hand */ } }

  /** What the page depends on besides its own rows: camera and light, sun, and whether the lens is soft. */
  const seen = () => `${F().place} ${F().hood} ${sunny()} ${soft()}`;
  function paint() {
    const s = sheets[tab], dirty = unsaved(), m = moved(), g = TUNED.grade[F().place], to = other(); for (const f of s.paint) f(); json.hidden = true; shown = seen();
    line.hidden = s.scope === 'player'; where.textContent = s.scope === 'world' ? 'Every light, every view' : s.scope === 'lens' ? F().hood ? 'Hood view' : 'Every view but the hood' : `${cap(F().set)} light, ${s.scope === 'light' ? 'every view' : inside() ? 'in the car' : 'from outside'}`; both.hidden = s.scope !== 'place'; both.textContent = inside() ? 'Same outside' : 'Same in the car'; both.disabled = JSON.stringify([m, g]) === JSON.stringify([TUNED.look[to], TUNED.grade[to]]);
    state.textContent = note || (dirty ? 'Not saved yet. A reload forgets it.' : 'As it is saved in the game.'); state.classList.toggle('on', dirty || !!note); hold.textContent = dirty ? 'Hold: as saved' : 'Hold: untouched'; hold.disabled = !dirty && JSON.stringify(write(SAVED)) === '{}';
    resetPage.textContent = 'Reset ' + s.name; resetPage.hidden = s.scope === 'player'; resetPage.disabled = !s.changed(); back.disabled = save.disabled = !dirty; save.classList.toggle('main', dirty); sheets.forEach((q, i) => bar.all[i].classList.toggle('changed', q.changed()));
  }
  /** Another camera or light, and on what the lens is focused. */
  async function look_around() {
    if (seen() !== shown) paint(); if (sheets[tab].name !== 'Focus' || note || !soft()) return; const z = await on.renderer().focus.distance().catch(() => NaN); if (!timer || sheets[tab].name !== 'Focus' || note || !soft() || Number.isNaN(z)) return;
    state.textContent = `Sharp at ${z > 2000 ? 'the sky' : z.toFixed(z < 10 ? 1 : 0) + ' m'}. ${unsaved() ? 'Not saved yet.' : 'As it is saved in the game.'}`;
  }
  function show(i: number) { const f = F(), was = f.peak; tab = i; note = ''; bar.mark(i); sheets.forEach((s, k) => { s.el.hidden = k !== i; }); if (sheets[i].name !== 'Focus') { f.peak = false; if (was) on.redraw(); } list.scrollTop = 0; paint(); }

  return {
    name: 'Post effects', el, actions: [], paint, first: () => bar.all[tab],
    open() { if (!server) void ask(); clearInterval(timer); timer = window.setInterval(() => { void look_around(); }, 300); show(tab); },
    close() { clearInterval(timer); timer = 0; const f = F(); f.peak = false; f.compare(null); on.redraw(); },
  };
}
const PLAIN_ZONES = (): Partial<Grade> => ({ all: NEUTRAL.all, dark: NEUTRAL.dark, mid: NEUTRAL.mid, bright: NEUTRAL.bright, darkTo: NEUTRAL.darkTo, brightFrom: NEUTRAL.brightFrom, lut: '', lutMix: 1 });
