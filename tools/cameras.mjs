// Eight fixed cameras, always the same places, by day and in the evening: what a change of the picture does, and what it costs.
//   node tools/cameras.mjs before                      takes the pictures and the time of every pass → shots/cameras/before
//   node tools/cameras.mjs after against=before        the same again, and sheets with both side by side → shots/cameras/after_against_before_day.jpg, …_evening.jpg
//   node tools/cameras.mjs both "off=&shadows=0&ao=0"  one command for something that has a switch in the address: once without it, once with it
// More: only=grass,car   lights=day   quality=ultra   scale=1   w=1920 h=1080   "more=&..." for the address   base=http://localhost:5198/ for another server   patch=file.js runs in the page before the first picture   times=0 without the times
// The dev server has to run. Times are only worth something when nobody else uses the graphics card.
import fs from 'fs'; import os from 'os'; import path from 'path'; import { openBrowser, openPage, options } from './page.mjs'; import { install } from './studio.mjs';
/** What suits the one light may be wrong in the other, so every place is taken in both. The wet road has a closed sky and stands on the sheet of the evening. */
export const LIGHTS = { day: ['granlia', 'day', { sun: 1, rain: 0, fog: .85 }], evening: ['granlia', null, { sun: 1, rain: 0, fog: .6 }], rain: ['valley', null, { sun: 0, rain: 1, fog: 1 }] };
/** view: like in look.mjs. drive = the computer drives through it, blur = with motion blur. detail = what is shown larger on the sheet: middle in shares of the picture. */
export const PLACES = [
  { name: 'grass', title: 'Grass in the sun', s: 960, view: 'walk:-30:-9:1.5:-2.2', detail: [.4, .8] },
  { name: 'shade', title: 'Shade of the forest', s: 1140, view: 'walk:-30:-6:1.5:-2.2', detail: [.3, .72] },
  { name: 'car', title: 'The car from close', s: 330, view: 'out:35:5.5:1.0', detail: [.42, .74] },
  { name: 'behind', title: 'From behind', s: 600, view: 'chase', detail: [.85, .6] },
  { name: 'road', title: 'From behind, posts and bank', s: 330, view: 'chase', detail: [.3, .6] },
  { name: 'cockpit', title: 'Cockpit', s: 600, view: 'cockpit', drive: true, detail: [.72, .42] },
  { name: 'replay', title: 'Replay', s: 1050, view: 'trackside', drive: true, blur: 1, detail: [.5, .6] },
  { name: 'wet', title: 'Wet road', in: ['rain'], s: 520, view: 'chase', detail: [.5, .75] },
];

/** The pictures of one run. → { place_light: { jpg, ms, specks, … } } */
async function take(name, { o, w, h, extra = '' }) {
  const out = path.join('shots/cameras', name), only = o.only?.split(','), wanted = o.lights?.split(',') ?? Object.keys(LIGHTS), jobs = wanted.flatMap(l => PLACES.filter(p => (p.in ?? ['day', 'evening']).includes(l) && (!only || only.includes(p.name))).map(p => ({ ...p, light: l, key: `${p.name}_${l}` }))), got = {}; fs.mkdirSync(out, { recursive: true });
  // a browser profile of its own keeps the unpacked pictures and the shaders from one run to the next; stage and light change within one page
  const t0 = Date.now(), B = await openBrowser({ w, h, on: o.on, copy: false, timeout: 300000, flags: ['--user-data-dir=' + path.join(os.tmpdir(), 'rally-cameras')] });
  try {
    const [stage, light] = LIGHTS[jobs[0].light], q = new URLSearchParams({ ui: '0', audio: '0', auto: '1', s: '20', w, h, scale: o.scale || '1', quality: o.quality || 'ultra', frames: '3', mb: '0', store: '1', stage, ...(light ? { light } : {}) }), { page: p, log } = await openPage(B.browser, `/?${q}${o.more || ''}${extra}`, { w, h, quiet: true, base: o.base }); await p.evaluate(install); if (o.patch) await p.evaluate(fs.readFileSync(o.patch, 'utf8'));
    for (const c of jobs) {
      const r = await p.evaluate(async ({ go, s, view, drive, blur, times }) => {
        const L = window.__look, A = window.__app, T = A.scene.R.timer, dt = 1 / 60, n = 48; await L.go(...go); A.p.mb = blur ?? 0; L.set(drive ? Math.max(11, s - A.game.ai.plan.speed(Math.max(s - 12, 11)) * n * dt) : s, view, !!drive); for (let k = 0; k < n; k++) { L.draw(view, dt, !drive); if (k % 10 === 9) await L.done(); } const r = await L.read(.93), all = [];
        for (let k = 0; k < times; k++) { for (const x in T.ms) delete T.ms[x]; L.draw(view, dt, true); await L.done(); for (let i = 0; i < 20 && T.ms['(gpu)'] === undefined; i++) await new Promise(r => setTimeout(r, 1)); if (T.ms['(gpu)'] !== undefined) all.push({ ...T.ms }); }
        r.ms = {}; for (const k of new Set(all.flatMap(m => Object.keys(m)))) { const v = all.map(m => m[k] ?? 0).sort((a, b) => a - b); r.ms[k] = v[v.length >> 1]; } return r;
      }, { ...c, go: LIGHTS[c.light], times: +(o.times ?? 24) });
      fs.writeFileSync(path.join(out, c.key + '.jpg'), Buffer.from(r.jpg, 'base64')); delete r.jpg; got[c.key] = r; console.log(`${name.padEnd(8)} ${c.key.padEnd(16)} ${(r.ms['(gpu)'] ?? 0).toFixed(2).padStart(6)} ms, ${r.specks} specks`);
    }
    for (const l of log) if (!/powerPreference/.test(l)) console.log(l.slice(0, 600)); await p.close();
  } finally { await B.close(); }
  console.log(`${name}: ${((Date.now() - t0) / 1000).toFixed(0)} s`); const file = path.join(out, 'list.json'), old = (only || o.lights) && fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {}; fs.writeFileSync(file, JSON.stringify({ ...old, ...got }, null, 1)); return got;
}

/** Two runs side by side, one sheet for each light, with a detail of each at its real size and what has changed in the times. */
async function sheets(a, b, w, h) {
  const dir = n => path.join('shots/cameras', n), read = n => JSON.parse(fs.readFileSync(path.join(dir(n), 'list.json'), 'utf8')), A = read(a), C = read(b), pic = (n, p) => 'data:image/jpeg;base64,' + fs.readFileSync(path.join(dir(n), p + '.jpg')).toString('base64'), F = x => x.toFixed(2);
  const row = l => p => {
    const key = `${p.name}_${l}`, x = A[key], y = C[key]; if (!x || !y) return ''; const names = [...new Set([...Object.keys(x.ms), ...Object.keys(y.ms)])].filter(k => k !== '(gpu)').map(k => [k, x.ms[k] ?? 0, y.ms[k] ?? 0]), main = names.filter(([, u, v]) => Math.abs(u - v) > .08).sort((u, v) => Math.abs(v[2] - v[1]) - Math.abs(u[2] - u[1])).slice(0, 7), one = n => `<div class=p><img class=full src="${pic(n, key)}"></div><div class=d style="background-image:url(${pic(n, key)});background-position:${-Math.round(Math.min(Math.max(p.detail[0] * w - 230, 0), w - 460))}px ${-Math.round(Math.min(Math.max(p.detail[1] * h - 226, 0), h - 452))}px"></div>`;
    return `<h2>${p.title}</h2><p>graphics card ${F(x.ms['(gpu)'] ?? 0)} → <b>${F(y.ms['(gpu)'] ?? 0)} ms</b> · specks ${x.specks} → ${y.specks} · ${main.map(([k, u, v]) => `${k} ${F(u)} → ${F(v)}`).join(' · ') || 'no pass has changed'}</p><div class=r>${one(a)}${one(b)}</div>`;
  };
  const B = await openBrowser({ w: 2540, h: 1000, on: 'local', copy: false, light: true }); try {
    for (const [name, lights] of [['day', ['day']], ['evening', ['evening', 'rain']]]) { const rows = lights.flatMap(l => PLACES.map(row(l))).filter(Boolean); if (!rows.length) continue; const page = await B.browser.newPage(); await page.setViewport({ width: 2540, height: 1000 }); await page.setContent(`<style>body{margin:0;padding:10px;background:#16181a;color:#ddd;font:17px system-ui}h1,h2{margin:14px 0 2px;font-weight:600}h2{font-size:21px}h1{font-size:26px}p{margin:0 0 6px;color:#aaa}b{color:#fff}.r{display:flex;gap:8px}.full{height:452px;display:block}.d{width:460px;height:452px}</style><h1>${name}: ${a} (left) · ${b} (right)</h1>${rows.join('')}`, { waitUntil: 'load' }); const file = path.join('shots/cameras', `${b}_against_${a}_${name}.jpg`); await page.screenshot({ path: file, type: 'jpeg', quality: 86, fullPage: true }); console.log('sheet → ' + file); await page.close(); }
  } finally { await B.close(); }
}

if (/cameras\.mjs$/.test(process.argv[1])) {
const o = options(), w = +(o.w || 1920), h = +(o.h || 1080), name = o._[0] || 'now';
if (name === 'both') { await take('off', { o, w, h, extra: o.off || '&shadows=0&ao=0' }); await take('on', { o, w, h }); await sheets('off', 'on', w, h); }
else { if (name !== 'sheet') await take(name, { o, w, h }); if (o.against) await sheets(o.against, name === 'sheet' ? o._[1] : name, w, h); }
process.exit(0);
}
