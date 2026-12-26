// meadow.pack: where the plants of the summer meadow stand (docs/nature.md 8c). One for every light set in which the stage is green; the evening and the autumn day do not know it.
//   npm run stage NAME meadow      after scatter.mjs; needs the land and the forest of the last run in build/NAME, public/assets/meadow/plants.pack (pipeline/veg/meadow.mjs) and pipeline/veg/means.json (means.mjs)
// Flowers stand among the grasses in patches of their own: buttercups everywhere, daisies, campion and thrift at the edge of the road, white clover where the clover is, cow parsley, lupins and goldenrod behind them.
// Dense where light falls: on the verge and in the clearings, thin under spruces. Low plants at the road, tall ones behind them, none in front of the cameras of the replay. Every kind grows in patches of its own, 3 to 10 m wide.
import path from 'node:path'; import { LIGHTS } from '../../src/world/lights.ts'; import { clearing, inside, seen } from './clearings.mjs';
import { OUT, RECIPE, clamp, fbm, hil, load, loadJson, log, mix, noise, pack, random, sst, writePack } from './lib.mjs'; import { MORE, ROAD, nearest, xy } from './road.mjs'; import { swardMap } from './sward.mjs'; import { GRID, edgeAt, ground, slope } from './terrain.mjs';
const SETS = (RECIPE.lights ?? []).filter(l => LIGHTS[l].green); if (!RECIPE.meadow || !SETS.length) { log(RECIPE.meadow ? 'no light set of this stage is green' : 'this recipe has no meadow'); process.exit(0); }

const SHAPES = pack('meadow/plants.pack').meta.variants, names = Object.keys(SHAPES), old = pack('scatter.pack', OUT), TAU = Math.PI * 2, VERGE = 15, REACH = 58;
/** New kinds go to the end, so that the others stay where they are. per m² at full strength; metres it keeps from the edge of the road; how much of it is left in the shade; patches: width in metres, noise at which they begin and are closed; share between the patches; size from … to; shapes and how often; with: grows in the patches of that kind */
const KINDS = [
  { name: 'wild', dens: 4.2, off: .10, shade: .30, patch: [7, -.6, .1], rest: .40, size: [1.1, 2.0], shapes: { a: .7, b: 3, c: 3, f: 2, g: 1.6 } },
  { name: 'velvet', dens: 4.8, off: .35, shade: .22, patch: [6, -.05, .35], rest: .20, size: [.85, 1.4], shapes: { c: 1.2, d: 1.2, e: 1.5, f: 1.5, h: 1.6 } },
  { name: 'clover', dens: 6, off: .5, shade: .15, patch: [5, .15, .4], rest: .02, size: [.65, 1.05], shapes: { a: .5, b: 2, c: 1.3 } },
  { name: 'tall', dens: 1.7, off: 1.1, shade: .15, patch: [10, -.15, .3], rest: .15, size: [.7, 1.1], shapes: { a: 1.4, b: 1, c: 1 }, high: true },
  { name: 'cocksfoot', dens: 1.5, off: 1.3, shade: .05, patch: [8, .0, .4], rest: .13, size: [.55, .9], shapes: { a: 1, b: .8, c: 1.3, d: 1.6 }, high: true },
  { name: 'buttercup', dens: 2.1, off: .25, shade: .35, patch: [6, -.05, .4], rest: .08, size: [.75, 1.2], shapes: { a: 1, b: 1.3, c: .8 } },
  { name: 'daisy', dens: 2.0, off: .12, shade: .08, patch: [5, .12, .5], rest: .03, size: [.75, 1.15], shapes: { a: 1, b: 1.2, c: .8 } },
  { name: 'parsley', dens: .60, off: .8, shade: .55, patch: [9, .05, .5], rest: .05, size: [.7, 1.1], shapes: { a: 1, b: .8, c: 1.2 }, high: true },
  { name: 'heads', dens: 2.6, off: .3, shade: .05, with: 'clover', rest: .01, size: [.8, 1.2], shapes: { a: 1.2, b: 1 } },
  { name: 'lupin', dens: 1.3, off: .9, shade: .20, patch: [9, .34, .6], rest: 0, size: [.6, .95], shapes: { a: 1, b: 1.2, c: 1 }, high: true },
  { name: 'goldenrod', dens: 1.0, off: 1.2, shade: .15, patch: [7, .30, .6], rest: .004, size: [.5, .75], shapes: { a: .8, b: 1.1, d: 1.3 }, high: true },
  { name: 'thrift', dens: 2.0, off: .12, shade: .05, patch: [5, .28, .55], rest: .006, size: [1.4, 2.1], shapes: { a: 1, c: 1, e: 1.4 } },
  { name: 'campion', dens: 1.4, off: .15, shade: .20, patch: [5, .20, .55], rest: .02, size: [1.2, 1.75], shapes: { a: 1, d: 1.2, g: 1 } },
];

// ---------------------------------------------------------------- how much light and room there is
const T = load('trees.f32'), CELL = 6, trees = new Map(), stands = pack('stage/scatter.pack').meta.variants, key = (x, y) => Math.floor(x / CELL) * 65536 + Math.floor(y / CELL); for (let i = 0; i < T.length; i += 6) { const k = key(T[i], T[i + 1]), l = trees.get(k), q = [T[i], T[i + 1], /^spruce/.test(stands[T[i + 3]]) ? 1 : .42]; if (l) l.push(q); else trees.set(k, [q]); }
const shade = (x, y) => { let s = 0; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const [p, q, w] of trees.get(key(x + a * CELL, y + b * CELL)) ?? []) s += w * Math.max(0, 1 - Math.hypot(x - p, y - q) / CELL); return clamp(s / 1.5, 0, 1); };
const solid = new Map(); for (const [x, y, r, , kind] of loadJson('solids_veg.json')) { if (kind === 'bush') continue; const k = key(x, y), l = solid.get(k); if (l) l.push([x, y, r]); else solid.set(k, [[x, y, r]]); }
const blocked = (x, y) => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const [p, q, r] of solid.get(key(x + a * CELL, y + b * CELL)) ?? []) if (Math.hypot(x - p, y - q) < r * .85) return true; return false; };
/** [strength 0 … 1, metres from the edge of the road, shade], or null where nothing grows */
function room(x, y) {
  const at = nearest(x, y, REACH + MORE); if (!at) return null; const e = at[2] - edgeAt(at[0], at[1] < 0 ? -1 : 1); if (e < .05) return null; const open = Math.max(clearing(x, y), inside(x, y)), K = shade(x, y), ragged = 1.6 * noise(x / 6, y / 6, 301);
  const verge = sst(VERGE + 4 * ragged, 3.5 + ragged, e), field = open * sst(REACH, REACH * .72, at[2]), m = sst(.02, .55, e) * Math.max(verge * (1 - .5 * K), field); return m > .02 ? [m, e, K, at] : null;
}

/** How much of a kind belongs here, 0 … 1: every kind has patches of its own. */
const patchOf = (i, x, y) => { if (KINDS[i].with) return patchOf(KINDS.findIndex(k => k.name === KINDS[i].with), x, y); const [wide, from, full] = KINDS[i].patch; return sst(from, full, fbm(x / wide, y / wide, 311 + i * 7, 2) * 1.7); };

// ---------------------------------------------------------------- the plants
const rnd = random(626), out = new Map(KINDS.map(k => [k.name, []])), TILT = .07, CREEPS = new Set(['clover', 'heads']), X1 = GRID.x0 + (GRID.w - 1) * GRID.step - 2, Y1 = GRID.y0 + (GRID.h - 1) * GRID.step - 2;
KINDS.forEach((K, i) => {
  const all = Object.values(K.shapes).reduce((a, b) => a + b), pick = r => { r *= all; for (const [v, n] of Object.entries(K.shapes)) if ((r -= n) <= 0) return names.indexOf(`meadow_${K.name}_${v}`); return names.indexOf(`meadow_${K.name}_${Object.keys(K.shapes)[0]}`); }, st = Math.sqrt(1 / K.dens) * .92, l = out.get(K.name), r = random(700 + i);
  // coarse steps first: most of the world is out of reach
  for (let by = GRID.y0 + 2; by < Y1; by += 8) for (let bx = GRID.x0 + 2; bx < X1; bx += 8) {
    const c = nearest(bx + 4, by + 4, REACH + MORE + 8); if (!c) continue; if (c[2] > VERGE + MORE + 16 && !clearing(bx + 4, by + 4) && !clearing(bx, by) && !clearing(bx + 8, by) && !clearing(bx, by + 8) && !clearing(bx + 8, by + 8)) continue;
    for (let gy = by; gy < by + 8; gy += st) for (let gx = bx; gx < bx + 8; gx += st) {
      const x = gx + r() * st, y = gy + r() * st, p = r(), q = r(), u = r(), w = r(), R = room(x, y); if (!R || R[1] < K.off) continue; const patch = mix(K.rest, 1, patchOf(i, x, y)); if (p > K.dens * st * st * R[0] * patch * mix(1, K.shade, R[2])) continue;
      if (K.high && seen(x, y)) continue; if (blocked(x, y)) continue; const [a, b] = slope(x, y, .3), n = 1 / Math.hypot(a, b, 1), steep = Math.hypot(a, b); if (steep > 1.1 || (K.high || CREEPS.has(K.name)) && steep > .8) continue;
      // on the verge the plants are lower: gravel, and somebody mows it once a year
      const turn = Math.round(q * 256) & 255, t = turn / 256 * TAU, co = Math.cos(t), si = Math.sin(t), nx = -a * n * co - b * n * si, ny = a * n * si - b * n * co, tilt = v => clamp(Math.round(v / TILT), -8, 7) + 8, follow = CREEPS.has(K.name) ? 1 : .6, size = clamp(Math.round(100 * mix(...K.size, u) * mix(.72, 1, sst(.1, 2.4, R[1]))), 5, 255);
      l.push([x, y, ground(x, y, R[3]) - .012, (turn | size << 8 | tilt(-Math.asin(clamp(ny * follow, -1, 1))) << 16 | tilt(Math.atan2(nx * follow, n)) << 20 | pick(w) << 24) >>> 0]);
    }
  } log(K.name.padEnd(10), l.length);
});

// ---------------------------------------------------------------- our own grass gives way, one bit for every thing in scatter.pack: nearly all of it over clover, half in a patch of velvet grass; elsewhere most of it stays as the fine floor between the new tufts
const GIVE = [.12, .30, .50];                                                 // everywhere, more among velvet grass, more over clover
const bytes = await old.bytes('inst'), F = new Float32Array(bytes.buffer, bytes.byteOffset), of = old.shape('inst')[0], hide = new Uint8Array(Math.ceil(of / 8)); let gone = 0, grass = 0;
for (const c of old.meta.classes) if (/^grass_/.test(c.name)) for (let i = c.first; i < c.first + c.count; i++) { grass++; const R = room(F[4 * i], F[4 * i + 1]); if (R && rnd() < (GIVE[0] + GIVE[1] * patchOf(1, F[4 * i], F[4 * i + 1]) + GIVE[2] * patchOf(2, F[4 * i], F[4 * i + 1])) * sst(.05, .5, R[0] * (1 - .6 * R[2]))) { hide[i >> 3] |= 1 << (i & 7); gone++; } } log('of our own grass', gone, 'of', grass, 'give way');

// ---------------------------------------------------------------- order, lists: as in scatter.mjs
const total = [...out.values()].reduce((a, l) => a + l.length, 0), I = new ArrayBuffer(total * 16), IU = new Uint32Array(I), IF = new Float32Array(I), classes = []; let first = 0;
for (const K of KINDS) { const l = out.get(K.name), k = l.map(q => hil(Math.floor((q[0] - GRID.x0) / 12), Math.floor((q[1] - GRID.y0) / 12))), order = l.map((_, i) => i).sort((a, b) => k[a] - k[b] || a - b), cell = [first]; order.forEach((i, j) => { const q = l[i]; IF.set(q.slice(0, 3), (first + j) * 4); IU[(first + j) * 4 + 3] = q[3]; if (j && k[i] !== k[order[j - 1]]) cell.push(first + j); }); cell.push(first + l.length); classes.push({ name: 'meadow_' + K.name, first, count: l.length, cell: l.length ? cell : [first, first] }); first += l.length; }
const SQ = 12, near = names.map((n, v) => { const m = new Map(), R = SHAPES[n].far; let most = 0; for (let i = 0; i < total; i++) if (IU[4 * i + 3] >>> 24 === v) { const k = Math.floor(IF[4 * i] / SQ) * 4096 + Math.floor(IF[4 * i + 1] / SQ); m.set(k, (m.get(k) ?? 0) + 1); } for (let s = 0; s <= ROAD.length; s += 12) { const [x, y] = xy(s); let c = 0; for (const [k, h] of m) { const j = ((k % 4096) + 4096 + 2048) % 4096 - 2048, i = (k - j) / 4096; if (Math.hypot((i + .5) * SQ - x, (j + .5) * SQ - y) < R + 20) c += h; } most = Math.max(most, c); } return most; });
const sward = swardMap([{ inst: new Uint32Array(bytes.buffer, bytes.byteOffset, of * 4), names: old.meta.variants, own: true, skip: i => hide[i >> 3] >> (i & 7) & 1 }, { inst: IU, names }]);
for (const l of SETS) writePack(path.join(OUT, l, 'meadow.pack'), { variants: names, tilt: names.map(() => TILT), classes, near, of }, { inst: [new Uint32Array(I), [total, 4], 'vertex'], hide: [hide, [hide.length]], sward: [sward.data, [2, sward.h, sward.w, 4]] }); log(total, 'plants for', SETS.join(' '), '| lists of one view', (near.reduce((a, n) => a + n * 5 * 4, 0) / 1e6).toFixed(1), 'MB');
