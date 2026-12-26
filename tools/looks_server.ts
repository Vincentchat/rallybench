/**
 * "Save to game" of the F10 menu (src/dev/effects.ts, src/dev/weather.ts), only in the dev server: it writes what was tuned into src/render/post/tuned.json and src/render/weather/tuned.json, and colour tables into public/assets/grade/luts. It writes to no other place, and only for pages of this server.
 *
 *   GET  /__tuned                  → { luts: names of the tables that are there }
 *   POST /__tuned                  the numbers as JSON
 *   POST /__tuned/lut?name=x.cube  a table as text
 *   POST /__weather                wind and rain as JSON
 */
// @ts-nocheck – runs in Node, and the project does without the types of Node
import fs from 'node:fs';
import path from 'node:path';
import type { Plugin } from 'vite';
import { parseCube } from '../src/render/post/cube.ts';

/** A file name and nothing else, no folder. */
export const goodName = (n: unknown): n is string => typeof n === 'string' && n.length < 100 && /^[\w(][\w .()-]*\.cube$/i.test(n) && !n.includes('..');
/** Objects of numbers, short texts and switches, with the seven parts of tuned.ts at the top. */
export function goodNumbers(q: unknown): boolean {
  const plain = (v: any, deep: number): boolean => typeof v === 'number' ? Number.isFinite(v) : typeof v === 'boolean' || (typeof v === 'string' && v.length < 100) || (!!v && typeof v === 'object' && !Array.isArray(v) && deep < 5 && Object.values(v).every(x => plain(x, deep + 1)));
  return !!q && typeof q === 'object' && !Array.isArray(q) && Object.entries(q).every(([k, v]) => ['look', 'grade', 'shade', 'focus', 'hood', 'models', 'grass'].includes(k) && typeof v === 'object' && plain(v, 1));
}
/** Wind and rain as in src/render/weather/tuned.ts: only names that are known there, numbers, and one of the two styles. */
export const WEATHER_NAMES: Record<string, string[]> = { wind: ['style', 'speed', 'to', 'gusts', 'length', 'pause', 'lean', 'trees', 'branches', 'leaves', 'water'], rain: ['style', 'amount', 'size', 'drops', 'sheets', 'veil', 'dark', 'curtains', 'splashes', 'splash', 'life', 'rings', 'water', 'mist', 'beside', 'drips', 'spray'], storm: ['style', 'dark', 'clouds', 'shafts', 'gap', 'often', 'flash', 'bolts', 'thunder', 'leaves', 'gusts'] };
export function goodWeather(q: unknown): boolean {
  const table = (v: any) => !!v && typeof v === 'object' && !Array.isArray(v);
  return table(q) && Object.entries(q as object).every(([part, v]) => Object.hasOwn(WEATHER_NAMES, part) && table(v) && Object.entries(v).every(([k, x]) => WEATHER_NAMES[part].includes(k) && (k === 'style' ? x === 'now' || x === 'new' : typeof x === 'number' && x >= 0 && x <= 360)));
}

async function body(req: any, most: number): Promise<string> { const parts: Buffer[] = []; let n = 0; for await (const p of req) { n += p.length; if (n > most) throw new Error('too large'); parts.push(p); } return Buffer.concat(parts).toString('utf8'); }

export const looks = (): Plugin => ({
  name: 'looks', apply: 'serve', configureServer(server) {
    const file = path.resolve(server.config.root, 'src/render/post/tuned.json'), weather = path.resolve(server.config.root, 'src/render/weather/tuned.json'), folder = path.resolve(server.config.root, 'public/assets/grade/luts');
    /** Another web page in the same browser could send something here too. */
    const own = (req: any) => { const from = req.headers.origin; return req.method === 'POST' && !!from && new URL(from).host === req.headers.host; }, answer = (res: any) => (status: number, q: unknown) => { res.statusCode = status; res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify(q)); };
    server.middlewares.use('/__weather', async (req: any, res: any) => {
      const say = answer(res); try { if (!own(req)) return say(403, { error: 'only for the game itself' }); const q = JSON.parse(await body(req, 1e5)); if (!goodWeather(q)) return say(400, { error: 'numbers' }); fs.writeFileSync(weather, JSON.stringify(q, null, 2) + '\n'); say(200, { ok: true }); } catch (e) { say(400, { error: String(e instanceof Error ? e.message : e) }); }
    });
    server.middlewares.use('/__tuned', async (req: any, res: any) => {
      const say = answer(res), url = new URL(req.url ?? '/', 'http://x');
      try {
        if (req.method === 'GET') return say(200, { luts: fs.existsSync(folder) ? fs.readdirSync(folder).filter(goodName) : [] });
        if (!own(req)) return say(403, { error: 'only for the game itself' });
        if (url.pathname === '/lut') { const name = url.searchParams.get('name'); if (!goodName(name)) return say(400, { error: 'name' }); const text = await body(req, 64e6); parseCube(text); fs.mkdirSync(folder, { recursive: true }); fs.writeFileSync(path.join(folder, name), text); return say(200, { name }); }
        const q = JSON.parse(await body(req, 1e6)); if (!goodNumbers(q)) return say(400, { error: 'numbers' }); fs.writeFileSync(file, JSON.stringify(q, null, 2) + '\n'); say(200, { ok: true });
      } catch (e) { say(400, { error: String(e instanceof Error ? e.message : e) }); }
    });
  },
});
