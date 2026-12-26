/** F10, Weather: wind, rain and thunderstorm (docs/weather.md). Every kind of weather has the style that the game has always had, "Now", and a new one beside it. While this page is open the air moves, although the game stands still. Save writes the numbers into the game (src/render/weather/tuned.ts). */
import { h } from '../ui/dom';
import { RAIN, STORM, THUNDERSTORM, WEATHER, WEATHER_SAVED, WIND, keepWeather, putWeatherBack, weatherUnsaved, write, type Rain, type Storm, type Style, type Wind } from '../render/weather/tuned';
import { BELOW } from '../render/weather/wind';
import { button, choice, copy, sheet, slider, tabs, textBox, type Dial, type Page, type Paint, type PanelHooks } from './kit';

/** tools/looks_server.ts; only the dev server has it. */
const SERVER = '/__weather', FILE = 'src/render/weather/tuned.json';
/** Ready-made winds, m/s, and rains, mm in an hour. Everything else is as measured. */
const READY = [['breeze', 'Breeze', 5], ['windy', 'Windy', 10], ['gale', 'Gale', 18]] as const, RAINS = [['drizzle', 'Drizzle', 2], ['rain', 'Rain', 10], ['heavy', 'Heavy', 25], ['pouring', 'Pouring', 50], ['cloudburst', 'Cloudburst', 100]] as const;
type Part = Exclude<keyof Wind, 'style'>; type Drop = Exclude<keyof Rain, 'style'>; type Bolt = Exclude<keyof Storm, 'style'>;
const NUMBERS = Object.keys(WIND).filter(k => k !== 'style') as Part[], DROPS = Object.keys(RAIN).filter(k => k !== 'style') as Drop[], BOLTS = Object.keys(STORM).filter(k => k !== 'style') as Bolt[], STYLES = [['now', 'Now'], ['new', 'New']] as const;
/** What one looks at alone: all that lies in the air, on the ground or on the car besides it is left out for as long. The amount of water stays. */
const LAYERS: Drop[] = ['drops', 'sheets', 'veil', 'splashes', 'rings', 'water', 'mist', 'beside', 'drips'], ALONE: readonly (readonly [string, string, Drop[]])[] = [['', 'All', LAYERS], ['drops', 'Near drops', ['drops']], ['sheets', 'Layers', ['sheets']], ['veil', 'Veil', ['veil']], ['splashes', 'Splashes', ['splashes']], ['water', 'Water on the road', ['water', 'rings', 'mist']], ['beside', 'Water beside the road', ['beside', 'rings']], ['drips', 'Drips', ['drips']]];

export function weatherPage(on: PanelHooks): Page {
  const F = () => on.frame(), sheets: { name: string; el: HTMLElement; paint: Paint; reset(): void; changed(): boolean }[] = []; let tab = 0, timer = 0, note = '';
  const touch = () => { note = ''; on.redraw(); paint(); }, wind = () => WEATHER.wind, set = (q: Partial<Wind>) => { WEATHER.wind = { ...WEATHER.wind, ...q }; touch(); };
  /** The address wins over this page (wind=8). */
  const asked = () => F().windAsked ? 'The address of this page says which wind blows (wind=…). Without that word it can be chosen here.' : '', blows = () => F().wind.style === 'new', same = (w: Wind, but: Part[] = []) => NUMBERS.every(k => but.includes(k) || Math.abs(w[k] - WIND[k]) < 1e-6);
  /** Rows that do nothing as long as `why` has a reason, which stands above them. */
  const only = (p: Paint, why: () => string, ...rows: HTMLElement[]) => { const text = h('p', 'about'), box = h('div', 'dev-only', ...rows); p.push(() => { const w = why(); text.textContent = w; text.hidden = !w; box.inert = !!w; }); return [text, box]; };
  const page = (name: string, hint: string, list: (p: Paint) => HTMLElement[], reset = () => {}, changed = () => false) => { const p: Paint = [], el = sheet('air', sheets.length, hint); el.append(...list(p)); sheets.push({ name, el, paint: p, reset, changed }); }, head = (text: string) => h('h3', '', text);
  const row = (p: Paint, k: Part, f: Dial, by = 1) => slider(p, f, { get: () => wind()[k] * by, set: x => set({ [k]: x / by }), changed: () => Math.abs(wind()[k] - WIND[k]) > 1e-6, reset: () => set({ [k]: WIND[k] }) }), share = (p: Paint, k: Part, title: string, max: number, help?: string) => row(p, k, { title, min: 0, max, step: 5, unit: '%', help }, 100);
  // the same for the rain
  const rain = () => WEATHER.rain, pour = (q: Partial<Rain>) => { WEATHER.rain = { ...WEATHER.rain, ...q }; touch(); }, askedRain = () => F().rainAsked ? 'The address of this page says which rain falls (downpour=…). Without that word it can be chosen here.' : '', falls = () => F().rain.style === 'new', like = (w: Rain, but: Drop[] = []) => DROPS.every(k => but.includes(k) || Math.abs(w[k] - RAIN[k]) < 1e-6);
  /** Does it rain here at all? */
  const wets = () => F().here || F().input.rain > .05, alone = (k: string) => { const a = ALONE.find(q => q[0] === k)!; F().part = k ? Object.fromEntries(LAYERS.filter(q => !a[2].includes(q)).map(q => [q, 0])) : null; only_ = k; on.redraw(); paint(); }; let only_ = '';
  const drop = (p: Paint, k: Drop, f: Dial, by = 1) => slider(p, f, { get: () => rain()[k] * by, set: x => pour({ [k]: x / by }), changed: () => Math.abs(rain()[k] - RAIN[k]) > 1e-6, reset: () => pour({ [k]: RAIN[k] }) }), much = (p: Paint, k: Drop, title: string, max: number, help?: string, min = 0) => drop(p, k, { title, min, max, step: 5, unit: '%', help }, 100);

  // and for the storm
  const storm = () => WEATHER.storm, brew = (q: Partial<Storm>) => { WEATHER.storm = { ...WEATHER.storm, ...q }; touch(); }, askedStorm = () => F().tempestAsked ? 'The address of this page says which storm it is (storm=…). Without that word it can be chosen here.' : '', brews = () => F().tempest.style === 'new', calm = (w: Storm) => BOLTS.every(k => Math.abs(w[k] - STORM[k]) < 1e-6);
  const bolt = (p: Paint, k: Bolt, f: Dial, by = 1) => slider(p, f, { get: () => storm()[k] * by, set: x => brew({ [k]: x / by }), changed: () => Math.abs(storm()[k] - STORM[k]) > 1e-6, reset: () => brew({ [k]: STORM[k] }) }), mighty = (p: Paint, k: Bolt, title: string, max: number, help?: string) => bolt(p, k, { title, min: 0, max, step: 5, unit: '%', help }, 100);

  page('Wind', '', p => only(p, asked,
    choice<Style>(p, 'Style', STYLES, { get: () => F().wind.style, set: style => set({ style }), changed: () => wind().style !== 'now' }, 'Now: the breath of wind that the game has always had. New: gusts run over the land, and everything gives way to them.'),
    ...only(p, () => asked() || blows() ? '' : 'The wind of now has no numbers. Style New has these:',
      row(p, 'speed', { title: 'Speed', min: 0, max: 30, step: .5, unit: 'm/s', help: 'The mean, 10 m above the ground. 5 breeze, 10 windy, 18 gale.' }), row(p, 'to', { title: 'Blows to', min: 0, max: 360, step: 5, unit: '°', help: '0 north, 90 east, 180 south, 270 west.' }),
      head('Gusts'), (() => { const b = button('', 'One gust now', () => { F().gale.blow(); on.redraw(); }), box = h('div', 'dev-row', h('span', 'name', 'A strong one'), b, h('small', '', 'It gets here in about a second.')); return box; })(), share(p, 'gusts', 'Strength', 200, '100 = as measured outside. 0 = the same wind all the time.'), row(p, 'length', { title: 'Length', min: 10, max: 80, step: 1, unit: 'm' }), row(p, 'pause', { title: 'Pause between two', min: 1, max: 20, step: .5, unit: 's' }),
      head('What moves'), share(p, 'lean', 'Grass and ferns lie down', 150), share(p, 'trees', 'Trees swing', 250), share(p, 'branches', 'Branches', 250), share(p, 'leaves', 'Leaves tremble', 250))),
    () => { set({ ...WIND, style: wind().style }); }, () => !same(wind()));
  page('Rain', '', p => [
    choice<boolean>(p, 'It rains', [[false, 'As the stage has it'], [true, 'Here and now']], { get: () => F().here, set: v => { F().here = v; touch(); } }, 'Here and now: on every stage and in every light, also while you drive. It is never saved, a reload ends it.'),
    ...only(p, askedRain,
      choice<Style>(p, 'Style', STYLES, { get: () => F().rain.style, set: style => pour({ style }), changed: () => rain().style !== 'now' }, 'Now: the rain that the game has always had. New: drops, splashes, running water and a grey veil far away.'),
      ...only(p, () => askedRain() || falls() ? '' : 'The rain of now has no numbers. Style New has these:',
        drop(p, 'amount', { title: 'Amount', min: 0, max: 100, step: 1, unit: 'mm/h', help: '2 drizzle, 10 rain, 25 heavy, 50 pouring, 100 cloudburst.' }),
        head('In the air'), much(p, 'size', 'Size of the drops', 200, undefined, 50), much(p, 'drops', 'Drops near the camera', 200), much(p, 'sheets', 'Layers behind them', 200), much(p, 'veil', 'Veil far away', 250), much(p, 'curtains', 'Curtains', 250, 'How uneven it is from place to place.'), much(p, 'dark', 'Dark clouds', 250),
        head('Where it hits'), much(p, 'splashes', 'Splashes', 250), much(p, 'splash', 'Their size', 250, undefined, 25), much(p, 'life', 'How long they last', 250, undefined, 25),
        head('Water'), much(p, 'water', 'Running water on the road', 200), much(p, 'rings', 'Rings and flicks in it', 200), much(p, 'mist', 'Mist just above the road', 300), much(p, 'beside', 'Water beside the road', 200, 'Runnels on the shoulders, water in the ditches, puddles in the wood. The more it rains, the more of it.'),
        head('Trees and cars'), much(p, 'drips', 'Drips', 250, 'Below trees, and from the edges of the car.'), much(p, 'spray', 'Spray of the wheels', 250),
        head('Look at one part'), choice<string>(p, 'Only this', ALONE.map(q => [q[0], q[1]] as const), { get: () => only_, set: alone }, 'To judge it alone. Ends when the menu closes.')))],
    () => { pour({ ...RAIN, style: rain().style }); }, () => !like(rain()));
  page('Storm', '', p => only(p, askedStorm,
    choice<Style>(p, 'Style', STYLES, { get: () => F().tempest.style, set: style => brew({ style }), changed: () => storm().style !== 'now' }, 'Now: no thunderstorm. New: dark clouds, lightning and thunder. It comes with the rain, so it has to rain. The wind and the rain that belong to it: Ready-made weather, Thunderstorm, above.'),
    ...only(p, () => askedStorm() || brews() ? wets() ? '' : 'It does not rain on this stage now, so there is no storm. Rain, It rains: Here and now.' : 'Without a storm there are no numbers. Style New has these:',
      head('Sky'), mighty(p, 'dark', 'Darkness', 160), mighty(p, 'clouds', 'Speed of the clouds', 300), mighty(p, 'shafts', 'Rain below far clouds', 200), mighty(p, 'gap', 'Light at the horizon', 250, 'A clear evening far away, on one side of the sky.'),
      head('Lightning'), (() => { const b = button('', 'One flash now', () => { F().storm.strike(); on.redraw(); }); return h('div', 'dev-row', h('span', 'name', 'A near one'), b, h('small', '', 'In front of the camera. The thunder follows after two to six seconds.')); })(), bolt(p, 'often', { title: 'Flashes', min: 0, max: 12, step: 1, unit: '/min', help: 'How many in a minute.' }), mighty(p, 'flash', 'How bright', 150), mighty(p, 'bolts', 'How many show a bolt', 100, 'The others light up the clouds from inside.'), mighty(p, 'thunder', 'Loudness of the thunder', 150),
      head('What flies'), mighty(p, 'leaves', 'Leaves and twigs', 200), mighty(p, 'gusts', 'Water off the road', 250, 'Gusts tear it off and drive it along.'))),
    () => { brew({ ...STORM, style: storm().style }); }, () => !calm(storm()));

  // ---- around them
  const top: Paint = [], ready = h('div', '', ...only(top, asked, choice<string>(top, 'Ready-made wind', [['now', 'Now'], ...READY.map(([k, t]) => [k, t] as const)], { get: () => !blows() ? 'now' : READY.find(r => r[2] === wind().speed && same(wind(), ['speed', 'to']))?.[0] ?? '', set: k => { const r = READY.find(q => q[0] === k); if (r) set({ ...WIND, to: wind().to, style: 'new', speed: r[2] }); else set({ style: 'now' }); } })), ...only(top, askedRain, choice<string>(top, 'Ready-made rain', [['now', 'Now'], ...RAINS.map(([k, t]) => [k, t] as const)], { get: () => !falls() ? 'now' : RAINS.find(r => r[2] === rain().amount && like(rain(), ['amount']))?.[0] ?? '', set: k => { const r = RAINS.find(q => q[0] === k); if (!r) return pour({ style: 'now' }); if (!wets()) F().here = true; pour({ ...RAIN, style: 'new', amount: r[2] }); } }, 'Where the stage is dry, these let it rain here and now.')), ...only(top, () => asked() || askedRain() || askedStorm(), choice<string>(top, 'Ready-made weather', [['now', 'Now'], ['thunder', 'Thunderstorm']], { get: () => !brews() ? blows() || falls() ? '' : 'now' : blows() && falls() && wind().speed === THUNDERSTORM.wind.speed && rain().amount === THUNDERSTORM.rain.amount ? 'thunder' : '', set: k => { const T = THUNDERSTORM, on_ = k === 'thunder'; if (on_ && !wets()) F().here = true; WEATHER.wind = on_ ? { ...WIND, to: wind().to, style: 'new', speed: T.wind.speed } : { ...wind(), style: 'now' }; WEATHER.rain = on_ ? { ...RAIN, style: 'new', amount: T.rain.amount } : { ...rain(), style: 'now' }; brew(on_ ? { ...STORM, style: 'new' } : { style: 'now' }); } }, 'A gale, a cloudburst and lightning together. The menu of the game has it as a weather, too.')));
  const bar = tabs(sheets.map(s => s.name), 'air', 'dev-tabs', i => show(i)), list = h('div', 'dev-body', ready, ...sheets.map(s => s.el)), where = h('b'), line = h('div', 'dev-place', where), state = h('p', 'state'), json = textBox('Numbers of the weather'); state.setAttribute('role', 'status');
  const hold = button('', 'Hold (F9): weather of now', () => {}), see = (v: boolean) => { v &&= blows() || falls() || brews(); if (F().before === v) return; F().before = v; hold.classList.toggle('on', v); on.redraw(); paint(); };
  hold.onpointerdown = e => { hold.setPointerCapture(e.pointerId); see(true); }; hold.onpointerup = hold.onpointercancel = hold.onblur = () => see(false); hold.onkeydown = e => { if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat) see(true); }; hold.onkeyup = e => { if (e.code === 'Space' || e.code === 'Enter') see(false); };
  const resetPage = button('', '', () => { sheets[tab].reset(); }), back = button('', 'Undo to saved', () => { putWeatherBack(); touch(); });
  const save = button('', 'Save to game', async () => { save.disabled = true; let ok = false; try { ok = (await fetch(SERVER, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(write(WEATHER)) })).ok; } catch { /* a build without the dev server */ } if (ok) { keepWeather(); note = 'Saved in the files of the game, for good. Players get it with the next build.'; } else note = `The dev server did not take it. Copy JSON and put it into ${FILE}.`; paint(); });
  const el = h('div', 'dev-page', bar.bar, line, list, h('footer', '', state, json, h('div', '', hold, resetPage), h('div', '', back, button('', 'Copy JSON', async () => { note = await copy(JSON.stringify(write(WEATHER), null, 2), json, `Copied. It belongs into ${FILE}.`); state.textContent = note; }), save)));

  /** How strong it blows and rains at the camera at this moment. */
  function tell() { const wet = () => !wets() ? 'It does not rain on this stage now' : falls() ? `${Math.round(F().pouring.mm)} mm in an hour` : 'The rain of now'; where.textContent = F().before ? 'The weather of now' : sheets[tab].name === 'Rain' ? wet() : sheets[tab].name === 'Storm' ? !brews() ? 'No thunderstorm' : F().input.storm ? 'The storm is here' : wet() : blows() ? `At the camera ${(F().gale.here / BELOW).toFixed(0)} m/s` : 'Every stage, every light'; }
  function paint() {
    const s = sheets[tab], dirty = weatherUnsaved(); for (const f of top) f(); for (const f of s.paint) f(); json.hidden = true; tell();
    state.textContent = note || (dirty ? 'Not saved yet. A reload forgets it.' : 'As it is saved in the game.'); state.classList.toggle('on', dirty || !!note); hold.disabled = !blows() && !falls() && !brews(); hold.title = !hold.disabled ? 'Let go: the new one again, at the same place' : 'Nothing to compare: the style is Now';
    resetPage.textContent = 'Reset ' + s.name; resetPage.disabled = !s.changed(); back.disabled = save.disabled = !dirty; save.classList.toggle('main', dirty); sheets.forEach((q, i) => bar.all[i].classList.toggle('changed', q.changed() || i === 0 && WEATHER.wind.style !== WEATHER_SAVED.wind.style || i === 1 && WEATHER.rain.style !== WEATHER_SAVED.rain.style || i === 2 && WEATHER.storm.style !== WEATHER_SAVED.storm.style));
  }
  function show(i: number) { tab = i; note = ''; bar.mark(i); sheets.forEach((s, k) => { s.el.hidden = k !== i; }); list.scrollTop = 0; paint(); }
  return {
    name: 'Weather', el, actions: [], paint, first: () => bar.all[tab], hold: see,
    open() { on.breathe(true); clearInterval(timer); timer = window.setInterval(tell, 300); show(tab); },
    close() { clearInterval(timer); timer = 0; see(false); if (only_) { only_ = ''; F().part = null; on.redraw(); } on.breathe(false); },
  };
}
