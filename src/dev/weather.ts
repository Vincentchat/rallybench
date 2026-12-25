/** F10, Weather: wind, later rain and storm (docs/weather.md). Every kind of weather has the style that the game has always had, "Now", and a new one beside it. While this page is open the air moves, although the game stands still. Save writes the numbers into the game (src/render/weather/tuned.ts). */
import { h } from '../ui/dom';
import { WEATHER, WEATHER_SAVED, WIND, keepWeather, putWeatherBack, weatherUnsaved, write, type Style, type Wind } from '../render/weather/tuned';
import { BELOW } from '../render/weather/wind';
import { button, choice, copy, sheet, slider, tabs, textBox, type Dial, type Page, type Paint, type PanelHooks } from './kit';

/** tools/looks_server.ts; only the dev server has it. */
const SERVER = '/__weather', FILE = 'src/render/weather/tuned.json';
/** Ready-made winds, m/s. Everything else is as measured. */
const READY = [['breeze', 'Breeze', 5], ['windy', 'Windy', 10], ['gale', 'Gale', 18]] as const, LATER = ['Drizzle', 'Rain', 'Pouring', 'Cloudburst', 'Thunderstorm'];
type Part = Exclude<keyof Wind, 'style'>;
const NUMBERS = Object.keys(WIND).filter(k => k !== 'style') as Part[], STYLES = [['now', 'Now'], ['new', 'New']] as const;

export function weatherPage(on: PanelHooks): Page {
  const F = () => on.frame(), sheets: { name: string; el: HTMLElement; paint: Paint; reset(): void; changed(): boolean }[] = []; let tab = 0, timer = 0, note = '';
  const touch = () => { note = ''; on.redraw(); paint(); }, wind = () => WEATHER.wind, set = (q: Partial<Wind>) => { WEATHER.wind = { ...WEATHER.wind, ...q }; touch(); };
  /** The address wins over this page (wind=8). */
  const asked = () => F().windAsked ? 'The address of this page says which wind blows (wind=…). Without that word it can be chosen here.' : '', blows = () => F().wind.style === 'new', same = (w: Wind, but: Part[] = []) => NUMBERS.every(k => but.includes(k) || Math.abs(w[k] - WIND[k]) < 1e-6);
  /** Rows that do nothing as long as `why` has a reason, which stands above them. */
  const only = (p: Paint, why: () => string, ...rows: HTMLElement[]) => { const text = h('p', 'about'), box = h('div', 'dev-only', ...rows); p.push(() => { const w = why(); text.textContent = w; text.hidden = !w; box.inert = !!w; }); return [text, box]; };
  const page = (name: string, hint: string, list: (p: Paint) => HTMLElement[], reset = () => {}, changed = () => false) => { const p: Paint = [], el = sheet('air', sheets.length, hint); el.append(...list(p)); sheets.push({ name, el, paint: p, reset, changed }); }, head = (text: string) => h('h3', '', text);
  const row = (p: Paint, k: Part, f: Dial, by = 1) => slider(p, f, { get: () => wind()[k] * by, set: x => set({ [k]: x / by }), changed: () => Math.abs(wind()[k] - WIND[k]) > 1e-6, reset: () => set({ [k]: WIND[k] }) }), share = (p: Paint, k: Part, title: string, max: number, help?: string) => row(p, k, { title, min: 0, max, step: 5, unit: '%', help }, 100);

  page('Wind', '', p => only(p, asked,
    choice<Style>(p, 'Style', STYLES, { get: () => F().wind.style, set: style => set({ style }), changed: () => wind().style !== 'now' }, 'Now: the breath of wind that the game has always had. New: gusts run over the land, and everything gives way to them.'),
    ...only(p, () => asked() || blows() ? '' : 'The wind of now has no numbers. Style New has these:',
      row(p, 'speed', { title: 'Speed', min: 0, max: 30, step: .5, unit: 'm/s', help: 'The mean, 10 m above the ground. 5 breeze, 10 windy, 18 gale.' }), row(p, 'to', { title: 'Blows to', min: 0, max: 360, step: 5, unit: '°', help: '0 north, 90 east, 180 south, 270 west.' }),
      head('Gusts'), (() => { const b = button('', 'One gust now', () => { F().gale.blow(); on.redraw(); }), box = h('div', 'dev-row', h('span', 'name', 'A strong one'), b, h('small', '', 'It gets here in about a second.')); return box; })(), share(p, 'gusts', 'Strength', 200, '100 = as measured outside. 0 = the same wind all the time.'), row(p, 'length', { title: 'Length', min: 10, max: 80, step: 1, unit: 'm' }), row(p, 'pause', { title: 'Pause between two', min: 1, max: 20, step: .5, unit: 's' }),
      head('What moves'), share(p, 'lean', 'Grass and ferns lie down', 150), share(p, 'trees', 'Trees swing', 250), share(p, 'branches', 'Branches', 250), share(p, 'leaves', 'Leaves tremble', 250))),
    () => { set({ ...WIND, style: wind().style }); }, () => !same(wind()));
  page('Rain', '', p => only(p, () => 'The new rain is not built yet, it comes after the wind. Until then there is the rain of now.', choice<Style>(p, 'Style', STYLES, { get: () => WEATHER.rain.style, set: () => {} })));
  page('Storm', '', p => only(p, () => 'The thunderstorm is not built yet, it comes after the rain.', h('div', 'dev-row', h('span', 'name', 'One flash now'), button('', 'Flash', () => {}))));

  // ---- around them
  const top: Paint = [], ready = h('div', '', ...only(top, asked, choice<string>(top, 'Ready-made', [['now', 'Now'], ...READY.map(([k, t]) => [k, t] as const)], { get: () => !blows() ? 'now' : READY.find(r => r[2] === wind().speed && same(wind(), ['speed', 'to']))?.[0] ?? '', set: k => { const r = READY.find(q => q[0] === k); if (r) set({ ...WIND, to: wind().to, style: 'new', speed: r[2] }); else set({ style: 'now' }); } })), (() => { const b = h('div', 'dev-kinds', ...LATER.map(t => { const q = button('', t, () => {}); q.disabled = true; return q; })), box = h('div', 'dev-row wide', b, h('small', '', 'These come with the new rain and the storm.')); return box; })());
  const bar = tabs(sheets.map(s => s.name), 'air', 'dev-tabs', i => show(i)), list = h('div', 'dev-body', ready, ...sheets.map(s => s.el)), where = h('b'), line = h('div', 'dev-place', where), state = h('p', 'state'), json = textBox('Numbers of the weather'); state.setAttribute('role', 'status');
  const hold = button('', 'Hold (F9): wind of now', () => {}), see = (v: boolean) => { v &&= blows(); if (F().before === v) return; F().before = v; hold.classList.toggle('on', v); on.redraw(); paint(); };
  hold.onpointerdown = e => { hold.setPointerCapture(e.pointerId); see(true); }; hold.onpointerup = hold.onpointercancel = hold.onblur = () => see(false); hold.onkeydown = e => { if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat) see(true); }; hold.onkeyup = e => { if (e.code === 'Space' || e.code === 'Enter') see(false); };
  const resetPage = button('', '', () => { sheets[tab].reset(); }), back = button('', 'Undo to saved', () => { putWeatherBack(); touch(); });
  const save = button('', 'Save to game', async () => { save.disabled = true; let ok = false; try { ok = (await fetch(SERVER, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(write(WEATHER)) })).ok; } catch { /* a build without the dev server */ } if (ok) { keepWeather(); note = 'Saved in the files of the game, for good. Players get it with the next build.'; } else note = `The dev server did not take it. Copy JSON and put it into ${FILE}.`; paint(); });
  const el = h('div', 'dev-page', bar.bar, line, list, h('footer', '', state, json, h('div', '', hold, resetPage), h('div', '', back, button('', 'Copy JSON', async () => { note = await copy(JSON.stringify(write(WEATHER), null, 2), json, `Copied. It belongs into ${FILE}.`); state.textContent = note; }), save)));

  /** How strong it blows at the camera at this moment. */
  function tell() { where.textContent = F().before ? 'The wind of now' : blows() ? `At the camera ${(F().gale.here / BELOW).toFixed(0)} m/s` : 'Every stage, every light'; }
  function paint() {
    const s = sheets[tab], dirty = weatherUnsaved(); for (const f of top) f(); for (const f of s.paint) f(); json.hidden = true; tell();
    state.textContent = note || (dirty ? 'Not saved yet. A reload forgets it.' : 'As it is saved in the game.'); state.classList.toggle('on', dirty || !!note); hold.disabled = !blows(); hold.title = blows() ? 'Let go: the new one again, at the same place' : 'Nothing to compare: the style is Now';
    resetPage.textContent = 'Reset ' + s.name; resetPage.disabled = !s.changed(); back.disabled = save.disabled = !dirty; save.classList.toggle('main', dirty); sheets.forEach((q, i) => bar.all[i].classList.toggle('changed', q.changed() || i === 0 && WEATHER.wind.style !== WEATHER_SAVED.wind.style));
  }
  function show(i: number) { tab = i; note = ''; bar.mark(i); sheets.forEach((s, k) => { s.el.hidden = k !== i; }); list.scrollTop = 0; paint(); }
  return {
    name: 'Weather', el, actions: [], paint, first: () => bar.all[tab], hold: see,
    open() { on.breathe(true); clearInterval(timer); timer = window.setInterval(tell, 300); show(tab); },
    close() { clearInterval(timer); timer = 0; see(false); on.breathe(false); },
  };
}
