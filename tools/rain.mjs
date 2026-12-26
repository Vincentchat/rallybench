// The new rain (docs/weather.md, step 7): films and pictures of it beside the rain of now, its numbers against the painted target, and what it costs.
//   node tools/rain.mjs pics                          full HD, every level at every place → shots/rain/pics/<place>_<level>.jpg, one sheet for each place, and the numbers of `behind` against those of docs/weather.md
//   node tools/rain.mjs video levels=pouring only=behind,close      films of six seconds → shots/rain/video/<place>_<level>.mp4. Places with "drive" in their name are driven
//   node tools/rain.mjs cost quality=high             time of every pass, now and new in turns. Only worth something when nobody else uses the graphics card
//   node tools/rain.mjs parts                         every part of the rain alone, at pouring
// Levels: now, drizzle, rain, heavy, pouring, cloudburst, or mm/h, also with numbers of the page Weather: levels=50:veil=0:splashes=2. A level with _dusk behind it: little light and the lamps on.
// More: only=behind,forest (above, verge, stream, ditch: water beside the road)   quality=ultra   w=1920 h=1080   out=name   wind=8   seconds=6   "more=&..." for the address   base=http://localhost:5198/ for another server
// The dev server has to run.
import fs from 'fs'; import path from 'path'; import { openBrowser, openPage, options } from './page.mjs'; import { install } from './studio.mjs'; import { recorder } from './recorder.mjs'; import { mp4 } from './mp4.mjs';
/** view: like in look.mjs. The first three are the places of the target, docs/pictures/rain. */
const PLACES = [
  { name: 'behind', title: 'From behind', s: 600, view: 'chase' }, { name: 'cockpit', title: 'From the seat', s: 600, view: 'cockpit' }, { name: 'forest', title: 'Forest beside the road', s: 600, view: 'walk:-20:-5:1.5:-2.2' },
  { name: 'close', title: 'The road from close', s: 600, view: 'walk:-8:-14:1.1:-1.2' }, { name: 'car', title: 'The car from close', s: 600, view: 'out:35:5.5:1.0' }, { name: 'open', title: 'Much sky', s: 520, view: 'chase' },
  { name: 'drive', title: 'Driving, from behind', s: 560, view: 'chase', drive: true }, { name: 'seatdrive', title: 'Driving, from the seat', s: 560, view: 'cockpit', drive: true },
  // water beside the road, chosen on Granlia: more=&stage=granlia
  { name: 'down', title: 'Shoulder from straight above', s: 422, view: 'walk:0:-88:3.2:3.0:14' }, { name: 'edge', title: 'Where the road ends', s: 422, view: 'walk:25:-40:2.6:1.2:12' }, { name: 'above', title: 'Road and verges from above', s: 378, view: 'walk:0:-14:3.3:-1.2' }, { name: 'ditch', title: 'Ditch on the right', s: 378, view: 'walk:35:-20:1.7:1.5' }, { name: 'verge', title: 'Ditch on the left', s: 378, view: 'walk:-40:-22:1.7:-1.5' }, { name: 'stream', title: 'The ditch from close', s: 384, view: 'walk:-32:-26:1.4:-2.3' },
];
const LEVELS = { drizzle: 2, rain: 10, heavy: 25, pouring: 50, cloudburst: 100 }, PARTS = ['drops', 'sheets', 'veil', 'splashes', 'rings', 'water', 'mist', 'beside', 'drips'];
const o = options(), mode = o._[0] || 'pics', small = mode === 'video', w = +(o.w || (small ? 1280 : 1920)), h = +(o.h || (small ? 720 : 1080)), out = path.join('shots/rain', o.out || mode), levels = (o.levels || (mode === 'pics' ? 'now,drizzle,rain,heavy,pouring,cloudburst,pouring_dusk' : mode === 'cost' ? 'now,pouring,cloudburst' : 'pouring')).split(','), places = PLACES.filter(p => (o.only || (mode === 'pics' ? 'behind,forest,cockpit' : mode === 'cost' ? 'behind,cockpit' : 'behind')).split(',').includes(p.name)); fs.mkdirSync(out, { recursive: true });

/** In the page. */
const more = ([LEVELS, PARTS]) => {
  const A = window.__app, S = A.scene, L = window.__look, F = S.frame, T = S.R.timer;
  L.rain = (word, wind) => {
    const dusk = word.endsWith('_dusk'), [s, ...q] = word.replace('_dusk', '').split(':'), n = Object.fromEntries(q.map(x => x.split('=')).map(([k, v]) => [k, Number(v)]));
    Object.assign(F.over, { sun: 0, rain: 1, fog: 1, sky: dusk ? .2 : null }); F.lit = dusk ? true : null; F.over.downpour = s === 'now' ? { style: 'now' } : { style: 'new', amount: LEVELS[s] ?? Number(s), ...n }; F.over.wind = wind ? { style: 'new', speed: Number(wind) } : { style: 'now' };
  };
  L.only = k => { const all = Object.fromEntries(PARTS.map(p => [p, 0])); F.over.downpour = { ...F.over.downpour, dark: 0, spray: 0, ...all, [k]: 1 }; };
  L.settle = async (view, drive, seconds = 1.5) => { const D = S.parts.get('fx').downpour; if (F.over.downpour?.style === 'new' && !D.made) L.draw(view, .05, true); await D.made; for (let k = 0; k * .05 < seconds; k++) { L.draw(view, drive ? 1 / 60 : .05, !drive); if (k % 8 === 7) await L.done(); } for (let k = 0; k < 20; k++) L.draw(view, 1 / 60, !drive); await L.done(); };
  /** Medians of the times of the passes, ms. */
  L.cost = async (view, n = 40) => { const all = []; for (let k = 0; k < n; k++) { for (const x in T.ms) delete T.ms[x]; L.draw(view, 1 / 60, true); await L.done(); for (let i = 0; i < 20 && T.ms['(gpu)'] === undefined; i++) await new Promise(r => setTimeout(r, 1)); if (T.ms['(gpu)'] !== undefined) all.push({ ...T.ms }); } const ms = {}; for (const k of new Set(all.flatMap(m => Object.keys(m)))) { const v = all.map(m => m[k] ?? 0).sort((a, b) => a - b); ms[k] = v[v.length >> 1]; } return ms; };
  /** The table of docs/weather.md: brightness (linear, 0 … 1) and colour of three areas, in shares of the picture. */
  L.numbers = async () => {
    const im = await createImageBitmap(await (await fetch('data:image/jpeg;base64,' + (await L.read(.95)).jpg)).blob()), c = new OffscreenCanvas(960, 540), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, 960, 540); const lin = v => v <= 10 ? v / 255 / 12.92 : ((v / 255 + .055) / 1.055) ** 2.4;
    const area = (x0, y0, x1, y1) => { const D = g.getImageData(x0 * 960, y0 * 540, (x1 - x0) * 960, (y1 - y0) * 540).data, l = []; let sat = 0; for (let i = 0; i < D.length; i += 4) { const [r, q, b] = [lin(D[i]), lin(D[i + 1]), lin(D[i + 2])], m = Math.max(r, q, b); l.push(.2126 * r + .7152 * q + .0722 * b); sat += m > 0 ? (m - Math.min(r, q, b)) / m : 0; } l.sort((a, b) => a - b); const at = p => l[Math.min(l.length - 1, Math.floor(p * l.length))]; return { low: at(.1), mid: at(.5), high: at(.9), ratio: at(.9) / Math.max(at(.1), 1e-4), colour: sat / (D.length / 4) }; };
    return { sky: area(.36, .0, .56, .14).high, hill: area(.42, .16, .6, .36), trees: area(.72, .1, .98, .5), road: area(.12, .72, .34, .98) };
  };
};

const t0 = Date.now(), B = await openBrowser({ w, h, on: o.on, copy: false, timeout: 300000 }), file = (p, l) => path.join(out, `${p}_${l.replaceAll(/[:=]/g, '_')}`), table = [];
try {
  const q = new URLSearchParams({ ui: '0', audio: '0', auto: '1', s: '20', w, h, scale: o.scale || '1', quality: o.quality || (mode === 'pics' || mode === 'parts' ? 'ultra' : 'high'), frames: '3', mb: '1', store: '1', stage: 'granlia', rain: '1', sun: '0', fog: '1' }), { page: p, log } = await openPage(B.browser, `/?${q}${o.more || ''}`, { w, h, quiet: true, base: o.base }); await p.evaluate(install); await p.evaluate(recorder); await p.evaluate(more, [LEVELS, PARTS]);
  for (const c of places) {
    if (mode === 'cost') { const r = await p.evaluate(async ({ s, view, levels, wind }) => { const L = window.__look; L.set(s, view, false); const sum = levels.map(() => []); for (let k = 0; k < 3; k++) for (let i = 0; i < levels.length; i++) { L.rain(levels[i], wind); await L.settle(view, false, .5); sum[i].push(await L.cost(view)); } return sum.map(v => { const m = {}; for (const k of new Set(v.flatMap(q => Object.keys(q)))) m[k] = v.map(q => q[k] ?? 0).sort((a, b) => a - b)[1]; return m; }); }, { ...c, levels, wind: o.wind }); levels.slice(1).forEach((l, i) => { const a = r[0], b = r[i + 1], F = x => (x ?? 0).toFixed(2); console.log(`${c.name} ${l}: ${F(a['(gpu)'])} → ${F(b['(gpu)'])} ms (${F(b['(gpu)'] - a['(gpu)'])} more) · ${[...new Set([...Object.keys(a), ...Object.keys(b)])].filter(k => k !== '(gpu)' && Math.abs((a[k] ?? 0) - (b[k] ?? 0)) > .04).map(k => `${k} ${F(a[k])} → ${F(b[k])}`).join(' · ')}`); }); continue; }
    for (const l of mode === 'parts' ? PARTS : levels) {
      const r = await p.evaluate(async ({ mode, s, view, drive, l, wind, seconds }) => {
        const L = window.__look; L.rain(mode === 'parts' ? 'pouring' : l, wind); if (mode === 'parts') L.only(l); L.set(s, view, !!drive); await L.settle(view, drive); if (mode === 'video') return { video: await L.film(view, { n: Math.round(seconds * 60), drive, rate: 40e6 }) }; const { jpg } = await L.read(.93); return { jpg, numbers: await L.numbers() };
      }, { ...c, mode, l, wind: o.wind, seconds: +(o.seconds || 6) });
      if (r.video) { const b = Buffer.from(r.video.film, 'base64'); let at = 0; fs.writeFileSync(file(c.name, l) + '.mp4', mp4({ w, h, fps: 60, setup: Buffer.from(r.video.setup, 'base64'), frames: r.video.sizes.map((n, i) => ({ data: b.subarray(at, at += n), key: r.video.keys[i] })) })); console.log(`${file(c.name, l)}.mp4, ${(b.length / 1e6).toFixed(1)} MB`); continue; }
      fs.writeFileSync(file(c.name, l) + '.jpg', Buffer.from(r.jpg, 'base64')); if (c.name === 'behind') table.push([l, r.numbers]);
    }
  }
  for (const [l, n] of table) { const F = x => x.toFixed(3); console.log(`${l.padEnd(16)} sky ${F(n.sky)} · hill ${n.hill.ratio.toFixed(1)}:1 colour ${n.hill.colour.toFixed(2)} · trees ${F(n.trees.mid)} colour ${n.trees.colour.toFixed(2)} · road ${n.road.ratio.toFixed(1)}:1 middle ${F(n.road.mid)}`); }
  for (const l of log) if (!/powerPreference/.test(l)) console.log(l.slice(0, 900)); await p.close();
  if (mode === 'pics' || mode === 'parts') for (const c of places) { const list = mode === 'parts' ? PARTS : levels, page = await B.browser.newPage(), pic = f => 'data:image/jpeg;base64,' + fs.readFileSync(f).toString('base64'), cells = list.map(l => [l, file(c.name, l) + '.jpg']); if (mode === 'pics') for (const t of ['pouring', 'cloudburst', 'dusk']) { const f = `docs/pictures/rain/${c.name}_${t}.jpg`; if (fs.existsSync(f)) cells.push(['target: ' + t, f]); } await page.setViewport({ width: 1920, height: 1080 }); await page.setContent(`<style>body{margin:0;background:#16181a;color:#fff;font:600 22px system-ui;display:grid;grid-template-columns:1fr 1fr;gap:4px}div{position:relative}img{width:100%;display:block}b{position:absolute;left:10px;top:8px;background:#000a;padding:3px 10px;border-radius:4px}</style>${cells.map(([l, f]) => `<div><img src="${pic(f)}"><b>${l}</b></div>`).join('')}`, { waitUntil: 'load' }); const f = path.join(out, `${c.name}.jpg`); await page.screenshot({ path: f, type: 'jpeg', quality: 88, fullPage: true }); console.log('sheet → ' + f); await page.close(); }
} finally { await B.close(); }
console.log(`${((Date.now() - t0) / 1000).toFixed(0)} s → ${out}`); process.exit(0);
