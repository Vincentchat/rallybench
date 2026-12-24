// Does every stage load, and can one go from each of them to the next without loading the page again? Chooses them under Time attack with the keyboard, like a player.
//
//   node tools/check_stages.mjs [http://localhost:5199/] [out=folder for pictures]
//
// Goes through everything that stands in src/world/stages.ts, a new stage needs no change here. It looks after:
//   · a choice before anything is loaded, and one that is changed again at once: the last one counts
//   · the right stage in the game, in the interface and in the picture, and the drive begins by itself; nothing in the console; no part of the picture missing; no shader program built late (src/core/pipes.ts)
//   · the memory of the graphics card: whoever comes back to a stage uses as much as the first time
//   · a stage that cannot be downloaded: the one before stays and can be driven, a line says why, and the next try works
import fs from 'node:fs'; import path from 'node:path'; import { openBrowser, options, sleep } from './page.mjs'; import { STAGES } from '../src/world/stages.ts';
const o = options(), base = o._[0] ?? process.env.BASE ?? 'http://localhost:5199/', list = Object.values(STAGES), bad = [], t0 = Date.now(), at = () => ((Date.now() - t0) / 1000).toFixed(1).padStart(5);
const want = (ok, text) => { if (!ok) { bad.push(text); console.log(at(), '  WRONG:', text); } }; if (o.out) fs.mkdirSync(o.out, { recursive: true });

/** Counts what lies on the graphics card: textures and buffers that were made and not given back. */
const count = () => {
  localStorage.clear(); const size = f => f.startsWith('bc') ? /bc[14]/.test(f) ? .5 : 1 : /rgba32/.test(f) ? 16 : /rgba16|rg32/.test(f) ? 8 : /32|8unorm|rg16|rg11|rgb/.test(f) ? /^r8/.test(f) ? 1 : 4 : /16|rg8/.test(f) ? 2 : 1, G = window.__gpu = { bytes: 0, live: new Map() }, D = GPUDevice.prototype;
  const watch = (P, make, bytes) => { const f = D[make]; D[make] = function (q) { const x = f.call(this, q), n = bytes(q); G.bytes += n; G.live.set(x, [n, q.label ?? '?']); return x; }; const end = P.prototype.destroy; P.prototype.destroy = function () { const e = G.live.get(this); if (e) { G.bytes -= e[0]; G.live.delete(this); } return end.call(this); }; };
  watch(GPUBuffer, 'createBuffer', q => q.size); watch(GPUTexture, 'createTexture', q => { const s = Array.isArray(q.size) ? q.size : [...q.size], [w, h = 1, d = 1] = s; let n = 0; for (let m = 0; m < (q.mipLevelCount ?? 1); m++) n += Math.max(1, w >> m) * Math.max(1, h >> m) * (q.dimension === '3d' ? Math.max(1, d >> m) : d); return n * size(q.format) * (q.sampleCount ?? 1); });
};

const B = await openBrowser({ w: 1280, h: 720, timeout: 60000 }), stop = setTimeout(async () => { console.log('it takes too long'); await B.close(); process.exit(1); }, 150000); let blocked = null, silent = false;
try {
  const p = await B.browser.newPage(); await p.setViewport({ width: 1280, height: 720 }); await p.evaluateOnNewDocument(count);
  p.on('console', m => { const t = m.text(); if (!['error', 'warning', 'warn'].includes(m.type()) || silent || /powerPreference|\[vite\]|status of (404|503)|WebSocket connection/.test(t)) return; want(false, `console: ${t.slice(0, 300)}`); }); p.on('pageerror', e => want(false, `page error: ${String(e.stack ?? e).slice(0, 500)}`));
  let loads = 0; p.on('framenavigated', f => { if (f === p.mainFrame() && f.url() !== 'about:blank') loads++; }); await p.setRequestInterception(true); p.on('request', r => { const u = new URL(r.url()).pathname, k = u.indexOf('/assets/'); if (blocked && k >= 0 && blocked.own.some(q => u.slice(k + 8).startsWith(q))) r.abort(); else r.continue(); });
  await p.goto(`${base.replace(/\/$/, '')}/?audio=0&store=0&quality=high&scale=1`, { waitUntil: 'domcontentloaded' });

  const until = async (f, name, limit = 60) => { for (const t = Date.now(); !await p.evaluate(f).catch(() => false); await sleep(50)) { const fail = await p.evaluate(() => window.__fail).catch(() => null); if (fail) throw new Error('the page says: ' + fail); if (Date.now() - t > limit * 1000) throw new Error('waited in vain: ' + name); } };
  const key = async k => { await p.keyboard.press(k); await sleep(70); }, page = () => p.evaluate(() => document.querySelector('.ui')?.dataset.page);
  const choose = async q => {
    if (await page() === 'loading') await key('Escape'); if (await page() === 'drive') { await key('Escape'); await sleep(150); await key('ArrowUp'); await key('Enter'); await sleep(150); } if (await page() === 'menu') for (const k of ['ArrowRight', 'ArrowRight', 'Enter']) await key(k); await sleep(100); want(await page() === 'attack', `the page with the stages does not open, this is ${await page()}`);
    const n = list.indexOf(q), now = () => p.evaluate(() => [...document.querySelectorAll('.page:not(.under) .column .tile')].findIndex(c => c.classList.contains('on'))), here = () => p.evaluate(() => !!document.querySelector('.page:not(.under) .column .sel')); for (let k = 0; k < 4 && !await here(); k++) await key('ArrowLeft'); for (let k = 0; k <= list.length && await now() !== n; k++) await key(await now() < n ? 'ArrowDown' : 'ArrowUp'); await key('Enter'); await key('Enter');
  };
  const seen = new Map(), arrived = async q => {
    await until(() => window.__app?.live === true, `${q.name} can be seen`); await p.evaluate(() => window.__app.damaged); await sleep(1300);      // the look of the damaged car comes after everything else
    const s = await p.evaluate(() => { const a = window.__app; return { shown: a.stages.shown?.stage.id, track: a.game?.track.stage.id, phase: a.game?.hud.phase, said: a.ui.stage.id, photo: !!document.querySelector('.backdrop'), page: document.querySelector('.ui').dataset.page, missing: a.scene.missing, late: a.late, MB: Math.round(window.__gpu.bytes / 1e6), took: a.times.warm, parts: a.scene.R.staged.length }; });
    want(s.shown === q.id && s.track === q.id, `${q.name} was chosen, ${s.shown} is shown and ${s.track} is driven`); want(s.said === q.id, `the interface shows ${s.said} instead of ${q.name}`); want(!s.photo, `the photo still covers ${q.name}`); want(s.page === 'drive' && ['countdown', 'drive'].includes(s.phase), `not at the start but in ${s.page}/${s.phase}`); want(!s.missing.length, `parts are missing: ${s.missing}`); want(!s.late.length, `shader programs were built late: ${s.late}`);
    if (seen.has(q)) want(Math.abs(s.MB - seen.get(q)) <= 3, `${q.name} uses ${s.MB} MB of the graphics card, the first time it was ${seen.get(q)}`); else seen.set(q, s.MB);
    const shot = await p.screenshot(); want(shot.length > 4e5, `the picture of ${q.name} is nearly empty`); if (o.out) fs.writeFileSync(path.join(o.out, q.id + '.png'), shot); console.log(at(), `${q.name}: ${(s.took / 1000).toFixed(1)} s, ${s.MB} MB on the graphics card`);
  };

  // the first choice comes before anything is loaded, and changes its mind
  const [first, ...others] = list, last = list.at(-1); await until(() => !!document.querySelector('.ui .tile.sel'), 'menu', 20); console.log(at(), 'menu'); await choose(last); await choose(first); await choose(last); await arrived(last);
  for (const q of [first, ...others, first]) { await choose(q); await arrived(q); }
  if (others.length) {
    await p.evaluate(async () => { for (const n of await caches.keys()) { const c = await caches.open(n); for (const r of await c.keys()) await c.delete(r); } });      // the finished game keeps what it has downloaded, and then nothing could fail
    silent = true; blocked = last; await choose(last); await until(() => window.__app.live === true, 'the stage before is back', 40); await sleep(400); silent = false;
    const s = await p.evaluate(() => ({ shown: window.__app.stages.shown.stage.id, sorry: document.querySelector('.arriving.sorry')?.textContent ?? '', said: window.__app.ui.stage.id })); want(s.shown === first.id && s.said === first.id, 'after a failed download the stage before is not back'); want(s.sorry.includes(last.name), 'nobody says that the download has failed'); console.log(at(), 'failed download:', s.sorry);
    blocked = null; await choose(last); await arrived(last);
  }
  want(loads === 1, `the page was loaded ${loads} times`);
} catch (e) { want(false, String(e.message ?? e)); } finally { clearTimeout(stop); await B.close(); }
console.log(bad.length ? `${bad.length} wrong` : `all ${list.length} stages load and change cleanly`); process.exit(bad.length ? 1 : 0);
