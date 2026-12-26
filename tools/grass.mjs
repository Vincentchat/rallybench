// The grass of the summer with other numbers, all from one page load: it moves the same switches as the page Models of F10.
//   node tools/grass.mjs out=shots/grass "at=960:walk:-30:-9:1.5:-2.2|570:walk:-40:-14:9:-2.5" "sets=old:depth=0,afar=0;new:;near:reach=20"
// at = place:view (views as in look.mjs), divided by |; sets = name:numbers. depth, afar, meadow, flowers = 0 or 1 are switches (Models), shade, reach, cover are numbers (cover = "How much" of the grass from afar)
// stage=granlia light=summer quality=ultra w=1920 h=1080 frames=40   times=24: also the milliseconds of the graphics card for each picture
import fs from 'fs'; import path from 'path'; import { openBrowser, openPage, options } from './page.mjs'; import { install } from './studio.mjs';
const o = options(), out = o.out || 'shots/grass', w = +(o.w || 1920), h = +(o.h || 1080), t0 = Date.now(); fs.mkdirSync(out, { recursive: true });
const cut = (t, by) => { const i = t.indexOf(by); return i < 0 ? [t, ''] : [t.slice(0, i), t.slice(i + 1)]; }, at = (o.at || '960:walk:-30:-9:1.5:-2.2').split('|').map(t => cut(t, ':')), sets = (o.sets || 'old:depth=0,afar=0;new:').split(';').map(t => { const [name, q] = cut(t, ':'); return [name, Object.fromEntries(q.split(',').filter(Boolean).map(x => x.split('=')).map(([k, v]) => [k, +v]))]; });
const B = await openBrowser({ w, h, on: o.on, copy: false, timeout: 300000 }); try {
  const q = new URLSearchParams({ pc: '1', ui: '0', audio: '0', w, h, scale: o.scale || '1', frames: '3', mb: '0', quality: o.quality || 'ultra', stage: o.stage || 'granlia', light: o.light || 'summer', sun: '1', rain: '0', fog: '.85', wind: 'now' }), { page: p, log } = await openPage(B.browser, `/?${q}${o.more || ''}`, { w, h, quiet: true, base: o.base }); await p.evaluate(install); console.log(`loaded in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  for (const [s, view] of at) for (const [name, q] of sets) {
    const r = await p.evaluate(async ({ s, view, q, frames, times }) => {
      const { TUNED, GRASS, SECOND } = await import('/src/render/post/tuned.ts'), L = window.__look, T = window.__app.scene.R.timer, m = { ...SECOND }, g = { ...GRASS }; for (const k in q) if (k === 'cover') g.afar = q[k]; else if (k in m) m[k] = !!q[k]; else g[k] = q[k]; TUNED.models = m; TUNED.grass = g;
      L.set(s, view, false); for (let k = 0; k < frames; k++) { L.draw(view, 1 / 60, true); if (k % 10 === 9) await L.done(); } const r = await L.read(.93), all = [];
      for (let k = 0; k < times; k++) { for (const x in T.ms) delete T.ms[x]; L.draw(view, 1 / 60, true); await L.done(); for (let i = 0; i < 20 && T.ms['(gpu)'] === undefined; i++) await new Promise(r => setTimeout(r, 1)); if (T.ms['(gpu)'] !== undefined) all.push(T.ms['(gpu)']); } r.ms = all.sort((a, b) => a - b)[all.length >> 1]; return r;
    }, { s: +s, view, q, frames: +(o.frames || 40), times: +(o.times || 0) });
    const file = path.join(out, `${s}_${view.replace(/:/g, '_').replace(/-/g, 'm')}_${name}.jpg`); fs.writeFileSync(file, Buffer.from(r.jpg, 'base64')); console.log(file, r.ms === undefined ? '' : r.ms.toFixed(2) + ' ms');
  }
  for (const l of new Set(log)) if (!/powerPreference/.test(l)) console.log(l.slice(0, 600));
} finally { await B.close(); } console.log(`${((Date.now() - t0) / 1000).toFixed(0)} s`);
