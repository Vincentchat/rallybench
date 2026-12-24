// Are the unpacked pictures kept, and does the next visit use them? (src/core/ready.ts)
//
//   node tools/check_store.mjs [http://localhost:5199/]
//
// Three visits in a browser that has never seen the game: the first one unpacks everything and saves it, the second one must find all of it and open no picture file of a stage or the car, and before the third one a file of the store is cut short and another one deleted: those two are unpacked again, and nothing
// else happens.
import { openBrowser, options, sleep } from './page.mjs';
const o = options(), base = (o._[0] ?? process.env.BASE ?? 'http://localhost:5199/').replace(/\/$/, ''), bad = [], t0 = Date.now(), at = () => ((Date.now() - t0) / 1000).toFixed(1).padStart(5), want = (ok, text) => { if (!ok) { bad.push(text); console.log(at(), '  WRONG:', text); } };
const B = await openBrowser({ w: 1280, h: 720, timeout: 60000 }), stop = setTimeout(async () => { console.log('it takes too long'); await B.close(); process.exit(1); }, 170000);
try {
  const p = await B.browser.newPage(); await p.setViewport({ width: 1280, height: 720 }); let asked = [], told = []; p.on('request', r => { const u = new URL(r.url()).pathname; if (/\/assets\/(?!rain\/|ui\/|grade\/).*\.avif/.test(u)) asked.push(u.split('/assets/')[1]); }); p.on('pageerror', e => want(false, `page error: ${String(e.stack ?? e).slice(0, 400)}`));
  p.on('console', m => { const t = m.text(); if (['error', 'warning', 'warn'].includes(m.type()) && !/powerPreference|\[vite\]|status of 404|WebSocket connection/.test(t)) told.push(t.slice(0, 200)); });
  const until = async (f, name, limit = 70) => { for (const t = Date.now(); !await p.evaluate(f).catch(() => false); await sleep(100)) { const fail = await p.evaluate(() => window.__fail).catch(() => null); if (fail) throw new Error('the page says: ' + fail); if (Date.now() - t > limit * 1000) throw new Error('waited in vain: ' + name); } };
  const visit = async name => {
    asked = []; told = []; await p.goto(`${base}/?audio=0&quality=medium&scale=1`, { waitUntil: 'domcontentloaded' }); await until(() => window.__app?.live === true, 'the stage can be seen'); await p.evaluate(() => window.__app.damaged); await until(() => window.__app.store && !window.__app.store.waiting && !window.__app.store.saving, 'everything is saved'); await sleep(300);
    const s = await p.evaluate(() => { const a = window.__app, q = a.store; return { found: q.found, missed: q.missed, MB: Math.round(q.size / 1e6), missing: a.scene.missing, took: a.times.warm }; }); console.log(at(), `${name}: ready after ${(s.took / 1000).toFixed(1)} s, ${s.found} textures out of the store, ${s.missed} unpacked, ${s.MB} MB kept`); want(!s.missing.length, `parts are missing: ${s.missing}`); return s;
  };
  await p.goto(`${base}/?audio=0`, { waitUntil: 'domcontentloaded' }); if (!await p.evaluate(async () => !!(await navigator.gpu?.requestAdapter())?.features.has('texture-compression-bc') && !!navigator.storage?.getDirectory)) { console.log('this browser keeps nothing, there is nothing to check'); process.exit(0); }
  const a = await visit('first visit'); want(a.found === 0 && a.missed > 20 && a.MB > 100, 'the first visit does not fill the store'); want(!told.length, `console: ${told.join(' | ')}`);
  const b = await visit('second visit'); want(b.missed === 0 && b.found === a.missed, `the second visit finds ${b.found} of ${a.missed} textures`); want(!asked.length, `it opens pictures all the same: ${asked.slice(0, 5)}`); want(!told.length, `console: ${told.join(' | ')}`);
  await p.goto('about:blank'); await p.goto(`${base}/assets/manifest.json`).catch(() => {});      // nobody has the files open now
  const hurt = await p.evaluate(async () => { const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('trollvei-84-ready'), names = []; for await (const k of dir.keys()) if (k !== 'index.json') names.push(k); names.sort(); const w = await (await dir.getFileHandle(names[0])).createWritable(); await w.write('nothing'); await w.close(); await dir.removeEntry(names.at(-1)); return [names[0], names.at(-1)]; });
  const c = await visit('two files damaged'); want(c.missed === 2 && c.found === a.missed - 2, `${c.missed} textures were unpacked again instead of 2`); want(told.length === 2 && hurt.every(n => told.some(t => t.startsWith(n))), `console: ${told.join(' | ')}`); want(c.MB === a.MB, `the store has ${c.MB} MB instead of ${a.MB}`);
} catch (e) { want(false, String(e.message ?? e)); } finally { clearTimeout(stop); await B.close(); }
console.log(bad.length ? `${bad.length} wrong` : 'what was unpacked once stays unpacked'); process.exit(bad.length ? 1 : 0);
