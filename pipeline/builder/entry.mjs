// src/world/made.ts: what the game has to know about every stage that the builder has made, out of its recipe. A new name, other weather or another start of the menu need only this step.
//   node --experimental-strip-types pipeline/builder/entry.mjs [check=1]      after track.mjs; check=1 only compares
import crypto from 'node:crypto'; import fs from 'node:fs'; import path from 'node:path'; import { ASSETS, ROOT, STAGES, recipeOf, table } from './lib.mjs'; import { LAPS, mapOf, roadOf } from './line.mjs'; import { shotsOf, stopOf } from './shots.mjs'; import { LIGHTS } from '../../src/world/lights.ts';
const FILE = path.join(ROOT, 'src/world/made.ts'), round = (x, k = 2) => Math.round(x * 10 ** k) / 10 ** k;

/** Between which places the light goes over from the closed sky to the evening, in the order [closed, evening]. */
function haze(sun, L) { const v = s => table(sun, s); let dark = null, bright = null; for (let s = 0; s <= L; s += 5) { const q = v(s); if (q < .1) { if (bright !== null) return [s, bright]; dark = s; } else if (q > .7) { if (dark !== null) return [dark, s]; bright = s; } } return bright !== null ? [-2, -1] : [L + 1, L + 2]; }

/** recipe → what stands in made.ts: the interface Stage of src/world/stages.ts */
export function entryOf(R, road = roadOf(R)) {
  const L = road.length, F = R.fine ?? {}, apex = i => { const p = road.pins[i]; return p && Math.round((p.s0 + p.s1) / 2); }, at = k => Math.round(L * k);
  return {
    id: R.id, dir: R.id + '/', sun: R.id + '/sun/', own: [R.id + '/'], photo: `still_${R.id}.avif`, film: false, no: R.no, name: R.name, about: R.about,
    length: L, start: road.start, finish: Math.round(road.finish), ...(road.loop && { laps: LAPS }), ...(R.road.width && { width: R.road.width }), splits: road.loop ? [1, 2, 3] : R.road.splits ?? [.25, .5, .75], mirror: false, map: mapOf(road), steep: true, sight: { far: 2600, trees: 1900 },
    weather: R.weather, late: 0, ...(R.lights?.length && { lights: R.lights }), ...(R.meadow && { meadow: true }), haze: F.haze ?? haze(R.weather.sun, L), menu: R.menu, shortcut: F.shortcut ?? 30,
    probe: F.probe ?? [[apex(0) !== undefined ? Math.max(apex(0) - 39, 10) : at(.25), 0, 20], [at(.62), .5, 24]], probeArcade: F.probeArcade ?? [Math.max((apex(1) ?? apex(0) ?? at(.4) + 35) - 35, 10), 0, 22],
    warm: F.warm ?? [road.start + 10, at(.3), at(.53), at(.7), at(.785), road.start + 50], key: '.' + R.id, shots: shotsOf(R, road), stop: stopOf(R, road),
  };
}
/** Fingerprint of everything in a recipe that the data of the stage are made from. Another name or other rain does not change it, a bend does. */
export function madeFrom(R) { const { road, mountain, clearings, open, things, fine, weather } = R, { splits, ...line } = road; void splits; return crypto.createHash('sha256').update(JSON.stringify([line, mountain, clearings, open ?? 0, things ?? 0, fine?.sun ?? weather.sun, shotsOf(R, roadOf(R)).filter(q => q.kind === 'stand')])).digest('hex').slice(0, 16); }

/** The same for a light set: its road and trees, and all of its numbers that are baked in (src/world/lights.ts). */
export function litFrom(R, id) { const { azimuth, elevation, disc, sun, sky, green } = LIGHTS[id], photo = 'picture' in sky ? [crypto.createHash('sha256').update(fs.readFileSync(path.join(ASSETS, sky.picture + '.pack'))).digest('hex')] : []; return crypto.createHash('sha256').update(JSON.stringify([madeFrom(R), azimuth, elevation, disc, sun, sky, ...photo, ...(green ? [green] : [])])).digest('hex').slice(0, 16); }

/** All recipes whose data are there, in the order of their numbers. */
export async function recipes() { const all = []; for (const f of fs.readdirSync(STAGES)) { const id = f.slice(0, -3); if (!f.endsWith('.ts') || id === 'recipe' || !fs.existsSync(path.join(ASSETS, id, 'track.pack'))) continue; all.push(await recipeOf(id)); } return all.sort((a, b) => a.no - b.no || (a.id < b.id ? -1 : 1)); }

const text = v => typeof v === 'string' ? `'${v.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'` : typeof v === 'number' ? String(round(v, 3)) : Array.isArray(v) ? `[${v.map(text).join(', ')}]` : v && typeof v === 'object' ? `{ ${Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => `${k}: ${text(x)}`).join(', ')} }` : String(v);
/** One line for the names, one for the road, the weather and every camera on lines of their own. */
function write(e) {
  const rows = [['id', 'dir', 'sun', 'own', 'photo', 'film', 'no'], ['name', 'about'], ['length', 'start', 'finish', 'laps', 'width', 'splits', 'mirror', 'map', 'steep', 'sight'], 'weather', ['late', 'lights', 'meadow', 'haze', 'menu', 'shortcut', 'probe', 'probeArcade', 'warm', 'key'], 'shots', ['stop']], out = [];
  for (const r of rows) if (r === 'weather') out.push('    weather: {', ...Object.entries(e.weather).map(([k, c]) => `      ${k}: ${text(c)},`), '    },'); else if (r === 'shots') out.push('    shots: [', ...e.shots.map(q => `      ${text(q)},`), '    ],'); else out.push('    ' + r.filter(k => e[k] !== undefined).map(k => `${k}: ${text(e[k])},`).join(' '));
  return `  ${e.id}: {\n${out.join('\n')}\n  },\n`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) {
  const list = await recipes(), twice = list.find((q, i) => q.no === 7 || list.some((p, j) => j < i && (p.no === q.no || p.name === q.name))); if (twice) { console.log(`stages/${twice.id}.ts: another stage has the number ${twice.no} or the name ${twice.name}`); process.exit(1); }
  const out = `/** The stages that the builder has made (stages/, docs/stages.md). Written by pipeline/builder/entry.mjs out of the recipes, not by hand. */\nimport type { Stage } from './stages.ts';\n\nexport const MADE: Readonly<Record<string, Stage>> = {\n${list.map(q => write(entryOf(q))).join('')}};\n`, same = fs.existsSync(FILE) && fs.readFileSync(FILE, 'utf8').replace(/\r\n/g, '\n') === out;
  if (process.argv.includes('check=1')) { console.log(same ? 'src/world/made.ts fits' : 'WRONG: src/world/made.ts is older than the recipes, run: npm run stage NAME entry'); process.exit(same ? 0 : 1); }
  if (!same) fs.writeFileSync(FILE, out); console.log(same ? 'nothing new' : 'src/world/made.ts written', '|', list.map(q => q.id).join(' '));
}
