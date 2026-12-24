// scatter.pack: the forest, everything that grows and lies there.
//   node --experimental-strip-types pipeline/builder/scatter.mjs stage=NAME      after terrain.mjs; leaves solids_veg.json (trunks, stones) and trees.f32 (for the light) in the build folder
// Up to 9 m from the road the plants and the litter of the first stage stand again, stretch by stretch like the surface of the road (terrain.mjs, BLOCKS). Behind that the wood grows by rules: what stands where depends on the height, on the distance to the road and on the clearings.
import path from 'node:path'; import { clearing, inside, seen } from './clearings.mjs';
import { OUT, RECIPE, clamp, fbm, log, mix, noise, pack, random, save, saveJson, sst, table, writePack } from './lib.mjs';
import { ROAD, headAt, nearest, widen, xy, zAt } from './road.mjs'; import { BLOCKS, EDGE, GRID, OLD, drop, edgeAt, ground, mountain, slope } from './terrain.mjs'; import { NET } from './mountain.mjs';

const old = pack('stage/scatter.pack'), veg = pack('veg/veg.pack').meta.variants, lit = pack('stage/litter.pack').meta.variants, names = old.meta.variants, SHAPE = names.map(v => veg[v] ?? lit[v]), bytes = await old.bytes('inst'), W = new Uint32Array(bytes.buffer, bytes.byteOffset), F = new Float32Array(bytes.buffer, bytes.byteOffset), SD = await old.get('sd');
const classes = old.meta.classes, tilt = old.meta.tilt.slice(), TAU = Math.PI * 2, rnd = random(1984);
// flat things have to follow steeper ground than in the valley
names.forEach((v, i) => { if (/^(moss_[abc]|leaves|stick|log|stump|grass|sedge|fern|bracken|lingon|blueb|heather)/.test(v)) tilt[i] = /^(log|stump|stick|leaves)/.test(v) ? .06 : .07; });
const share = {}; for (const c of classes) { const n = new Map(); for (let i = c.first; i < c.first + c.count; i++) { const v = W[4 * i + 3] >>> 24; n.set(v, (n.get(v) ?? 0) + 1); } let a = 0; share[c.name] = [...n].map(([v, k]) => [v, a += k / c.count]); }
const variant = (name, r = rnd()) => { const l = share[name]; for (const [v, a] of l) if (r <= a) return v; return l[l.length - 1][0]; };

const out = new Map(classes.map(c => [c.name, []])), solids = [], trees = [];
/** Puts one thing into the world: turn in radians counter-clockwise, normal of the ground when it follows it. */
function put(name, v, x, y, z, turn, scale, n = null) {
  const t = ((turn / TAU % 1) + 1) % 1, q = Math.round(t * 256) & 255, a = q / 256 * TAU, k = tilt[v]; let tx = 0, ty = 0; if (n) { const c = Math.cos(a), s = Math.sin(a), nx = n[0] * c + n[1] * s, ny = -n[0] * s + n[1] * c; tx = -Math.asin(clamp(ny, -1, 1)); ty = Math.atan2(nx, n[2]); } else { tx = rnd.normal(0, .02); ty = rnd.normal(0, .02); }
  const e = r => clamp(Math.round(r / k), -8, 7) + 8, sc = clamp(Math.round(scale * 100), 5, 255); out.get(name).push([x, y, z, (q | sc << 8 | e(tx) << 16 | e(ty) << 20 | v << 24) >>> 0]); return [a, sc / 100];
}
const normal = (x, y, e = .35) => { const [a, b] = slope(x, y, e), l = 1 / Math.hypot(a, b, 1); return [-a * l, -b * l, l]; };

// ---------------------------------------------------------------- beside the road: as on the first stage
const SMALL = new Set(['fern', 'bracken', 'berry', 'heather', 'grass_tall', 'sedge', 'grass_short', 'moss', 'stick', 'stone', 'leaf', 'litter_leaf', 'litter_stone', 'litter_crumb', 'litter_mud', 'litter_twig', 'litter_spray', 'litter_sprout', 'litter_moss']), NEAR = 9, bySpot = new Map();
for (const c of classes) if (SMALL.has(c.name)) for (let i = c.first; i < c.first + c.count; i++) { const s = SD[2 * i] / 20, d = SD[2 * i + 1] / 200; if (Math.abs(d) > NEAR || s < 0 || s > 1604) continue; const k = Math.floor(s / 4); let l = bySpot.get(k); if (!l) bySpot.set(k, l = []); l.push([c.name, i, s, d]); }
let moved = 0; BLOCKS.forEach(([s0, o, m], b) => {
  const next = BLOCKS[b + 1], prev = BLOCKS[b - 1], joins = (p, q) => p && q && p[1] + 40 === q[1] && p[2] === q[2], fadeIn = prev && !joins(prev, BLOCKS[b]), fadeOut = next && !joins(BLOCKS[b], next);
  for (let k = Math.floor(o / 4); k <= Math.floor((o + 48) / 4); k++) for (const [name, i, so, d0] of bySpot.get(k) ?? []) {
    const q = so - o; if (q < 0 || q >= (fadeOut ? 48 : 40)) continue; if (fadeIn && q < 8 && rnd() > sst(0, 8, q)) continue; if (q >= 40 && rnd() < sst(0, 8, q - 40)) continue; const s = s0 + q; if (s >= ROAD.length) continue;
    const e = d0 * m, side = e < 0 ? -1 : 1, w = widen(s, side), d = Math.abs(e) <= EDGE ? e * w : e + side * EDGE * (w - 1), litter = name.startsWith('litter'), bend = 1 - d * (headAt(s + .5) - headAt(s - .5)); if (bend < .12 || rnd() > bend) continue;
    const [x, y] = xy(s, d), near = nearest(x, y, 14); if (!near || Math.abs(near[0] - s) > 1.5) continue; const lift = F[4 * i + 2] - OLD.height(so, d0); if (!litter && Math.abs(d) < edgeAt(s, side) + .12 && name !== 'leaf') continue;
    const at = Math.abs(d) < 5.5 ? [s, d, Math.abs(d)] : undefined, z = ground(x, y, at), g = normal(x, y, litter ? .08 : .35), v = W[4 * i + 3] >>> 24, steep = Math.hypot(g[0], g[1]) / g[2]; if (steep > .95 && /grass|heather|berry|bracken/.test(name) && rnd() < .5) continue;
    put(name, v, x, y, z + clamp(lift, -.25, .12), (W[4 * i + 3] & 255) / 256 * TAU * m - (headAt(s) - OLD.sample(so).heading), (W[4 * i + 3] >>> 8 & 255) / 100, g); moved++;
  }
}); log('beside the road', moved);

// ---------------------------------------------------------------- the wood
/** Goes through a box in steps, every place moved a little, in an order that does not depend on anything else. */
function* places(st, seed, x0 = GRID.x0 + 2, y0 = GRID.y0 + 2, x1 = GRID.x0 + (GRID.w - 1) * GRID.step - 2, y1 = GRID.y0 + (GRID.h - 1) * GRID.step - 2) { const r = random(seed); for (let y = y0; y < y1; y += st) for (let x = x0; x < x1; x += st) yield [x + (r() - .5) * st * .86, y + (r() - .5) * st * .86, r(), r(), r]; }
/** Distance to the road every 4 m: most places can be left out without looking for the nearest point. */
const FW = Math.ceil((GRID.w - 1) * GRID.step / 4) + 2, FH = Math.ceil((GRID.h - 1) * GRID.step / 4) + 2, FAR = new Float32Array(FW * FH); for (let j = 0; j < FH; j++) for (let i = 0; i < FW; i++) FAR[j * FW + i] = nearest(GRID.x0 + i * 4, GRID.y0 + j * 4, 190)?.[2] ?? 200;
const roadAt = (x, y) => FAR[Math.round((y - GRID.y0) / 4) * FW + Math.round((x - GRID.x0) / 4)] - 3;
const height01 = z => clamp(z / RECIPE.mountain.top, 0, 1.2), TREE = { spruce_edge: [.166, .096, .144], spruce_deep: 0 }, TRUNK = { 0: .144, 1: .096, 2: .166, 3: .124, 4: .138, 5: .099, 6: .19, 7: .154, 8: .113, 9: .057, 10: .077, 11: .055 }; void TREE;
let count = 0; for (const [x, y, p, q, r] of places(2.7, 7)) {
  const at = nearest(x, y, 175), dist = at ? at[2] : 200, z = ground(x, y, at), h = height01(z), C = clearing(x, y), I = inside(x, y); if (at && dist < 4.7 + (widen(at[0], at[1] < 0 ? -1 : 1) - 1) * EDGE) continue;
  const side = at && at[1] < 0 ? -1 : 1, clump = fbm(x / 34, y / 34, 61, 2), edge = sst(4.9 + .9 * noise(x / 9, y / 9, 62), 7.4 + 1.2 * noise(x / 11, y / 11, 63), dist - (at ? .8 * drop(at[0], side) : 0)), border = Math.max(sst(15, 7, dist), 4 * C * (1 - C)), far = 1 - .45 * sst(95, 165, dist), thick = 1 + .5 * clump;
  const deep = .058 * (1 - .8 * sst(.62, .97, h)) * sst(6, 13, dist) * (1 - .7 * border), eg = .013 + .022 * border * (1 - .4 * h), pine = .005 + .014 * sst(.5, .95, h), birch = (.010 + .018 * border + .014 * sst(.66, 1, h)) * (1 + 1.2 * clamp(fbm(x / 22, y / 22, 64, 2) * 2, -.8, 1)), sum = (deep + eg + pine + birch) * thick * far * edge * (1 - .965 * C) * (1 - I); if (p > sum * 2.7 * 2.7) continue;
  const dense = q * (deep + eg + pine + birch), name = dense < deep ? 'spruce_deep' : dense < deep + eg ? 'spruce_edge' : dense < deep + eg + pine ? 'pine' : 'birch'; if (dist < 45 && seen(x, y)) continue; if (dist < 9 && name === 'spruce_edge' && r() < .5) continue;
  const v = variant(name, r()), [a, sc] = put(name, v, x, y, z - .05, r() * TAU, (.98 - .27 * sst(.6, 1, h)) * (.86 + .3 * r())); trees.push(x, y, z, v, sc, a); count++; if (dist < 32) solids.push([x, y, TRUNK[v] * sc, z + SHAPE[v].height * sc, 'tree']);
} log('trees near', count);
// the slopes on the other side of the valley and the mountain beyond the edge of the fine ground: large trees, far from each other
const X1 = GRID.x0 + (GRID.w - 1) * GRID.step, Y1 = GRID.y0 + (GRID.h - 1) * GRID.step; count = 0; for (const [x, y, p, q, r] of places(8.6, 8, NET.x0 - 1119, NET.y0 - 416, NET.x0 + 1351, NET.y0 + 1614)) { if (x > GRID.x0 && x < X1 && y > GRID.y0 && y < Y1) continue; const n = fbm(x / 60, y / 60, 71, 2); if (p > .93 + .5 * n || n < -.42) continue; const z = mountain(x, y), name = q < .62 ? 'spruce_deep' : q < .8 ? 'spruce_edge' : q < .88 ? 'pine' : 'birch', v = variant(name, r()), [a, sc] = put(name, v, x, y, z - .4, r() * TAU, (1.22 + .4 * r()) * (1 - .2 * height01(z))); trees.push(x, y, z, v, sc, a); count++; } log('trees far', count);

/** Bushes and young trees: at the edge of the wood and in the clearings. */
const BUSH = [['young_spruce', .036, .010], ['small_birch', .022, .004], ['shrub', .030, .003], ['rowan', .003, .0004], ['sapling', .012, .001]], BR = { young_spruce_a: .155, young_spruce_b: .265, young_spruce_c: .36, small_birch_a: .597, small_birch_b: .35, rowan_a: .679, rowan_b: .491, shrub_a: .441, shrub_b: .308, shrub_c: .473 };
BUSH.forEach(([name, near, away], k) => { for (const [x, y, p, , r] of places(3.4, 100 + k)) { if (roadAt(x, y) > 60) continue; const at = nearest(x, y, 60); if (!at) continue; const dist = at[2], ed = edgeAt(at[0], at[1] < 0 ? -1 : 1); if (dist < ed + (name === 'sapling' ? 1.9 : 2.4) + .6 * noise(x / 5, y / 5, 81)) continue; const C = clearing(x, y), I = inside(x, y), low = name === 'sapling' || (name === 'young_spruce' && dist > 8); if (I > .1 && !(low && r() < .3)) continue; const g = mix(near * sst(24, 9, dist) + away, near * .75, C) * (1 + .9 * noise(x / 8, y / 8, 82 + k)); if (p > g * 3.4 * 3.4) continue; if (name !== 'sapling' && seen(x, y)) continue; const z = ground(x, y, at), v = variant(name, I > .1 ? .01 : r()), [, sc] = put(name, v, x, y, z - .03, r() * TAU, .8 + .45 * r()); if (dist < 14 && BR[names[v]]) solids.push([x, y, BR[names[v]] * sc, z + SHAPE[v].height * sc, 'bush']); } });

/** Plants of the ground by the distance to the road, as on the first stage: [per m², …] at 9, 13, 20, 27, 34 m; share that is left in a clearing and on a steep bank. */
const FLOOR = [['moss', [1.2, 1.3, 1.35, 1.3, 0], .55, 1.2], ['berry', [1.05, 1.15, 1.2, .8, 0], .75, .5], ['fern', [.31, .33, .36, .26, 0], .35, 1.1], ['bracken', [.15, .14, .14, .08, 0], .5, .6], ['heather', [.40, .30, .21, .10, 0], 2.4, .8], ['grass_short', [3.2, 1.5, .25, 0, 0], 1.5, .4], ['grass_tall', [.80, .72, .5, .1, 0], 1.7, .5], ['stick', [.36, .42, .46, .30, 0], .5, .6]], AT = [9, 13, 20, 27, 34];
FLOOR.forEach(([name, D, open, bank], k) => { const top = Math.max(...D) * Math.max(1, open) * 1.5, st = Math.max(.34, Math.sqrt(1 / top) * .98), ax = ROAD, T = D.map((v, i) => [AT[i], v]); void ax; for (const [x, y, p, , r] of places(st, 200 + k)) {
  if (roadAt(x, y) > 34) continue; const at = nearest(x, y, 34); if (!at) continue; const dist = at[2], shift = EDGE * (widen(at[0], at[1] < 0 ? -1 : 1) - 1); if (dist < NEAR + shift) continue; const n = 1 + .8 * noise(x / (name === 'berry' || name === 'heather' ? 5 : 3), y / 3.6, 91 + k), base = table(T, dist - shift); if (base <= 0 || p > base * 2.3 * st * st) continue; const C = Math.max(clearing(x, y), inside(x, y) * .7), up = name === 'heather' ? 1 + 1.3 * sst(.6, 1, height01(zAt(at[0]))) : 1; const g = base * n * mix(1, open, C) * up; if (p > g * st * st) continue;
  const N = normal(x, y), steep = Math.hypot(N[0], N[1]) / N[2]; if (steep > .5 && r() > mix(1, bank, sst(.5, .9, steep))) continue; put(name, variant(name, r()), x, y, ground(x, y, at) - .01, r() * TAU, .75 + .45 * r(), N); } });
/** The banks that the road was cut into: grass, berries and ferns hold the earth, or they would be bare walls. */
const BANK = [['grass_short', 1.7], ['grass_tall', .55], ['berry', .75], ['fern', .30], ['heather', .45], ['moss', .7], ['bracken', .06], ['stone', .35]];
BANK.forEach(([name, dens], k) => { const st = Math.sqrt(1 / dens) * .62; for (const [x, y, p, , r] of places(st, 400 + k)) {
  if (roadAt(x, y) > 14) continue; const at = nearest(x, y, 14); if (!at || at[2] < edgeAt(at[0], at[1] < 0 ? -1 : 1) + 1.3) continue; const N = normal(x, y), steep = Math.hypot(N[0], N[1]) / N[2], g = dens * sst(.42, .75, steep) * (1 + .9 * noise(x / 2.6, y / 2.6, 111 + k)) * sst(14, 11, at[2]); if (p > g * st * st) continue;
  put(name, variant(name, r()), x, y, ground(x, y, at) - .015, r() * TAU, (name === 'stone' ? 1 : .7) + .45 * r(), N); } });
log('ground done');
/** Stones, stumps and dead wood. */
const LIE = [['stump', .011, 0], ['log', .0085, 0], ['boulder', .013, 0], ['stone', .45, 0]], LONG = { log_a: 4, log_b: 2.6, log_c: 6.2 }, SR = { stump_a: .247, stump_b: .19, stump_c: .339 }, RR = { boulder_a: .213, boulder_b: .379, boulder_c: .545, boulder_d: .684, boulder_e: .98 };
LIE.forEach(([name, dens], k) => { const st = name === 'stone' ? 1.4 : 5; for (const [x, y, p, , r] of places(st, 300 + k)) {
  if (roadAt(x, y) > (name === 'boulder' ? 120 : 34)) continue; const at = nearest(x, y, name === 'boulder' ? 120 : 34); if (!at) continue; const dist = at[2], side = at[1] < 0 ? -1 : 1, ed = edgeAt(at[0], side), least = ed + { stump: 3.6, log: 5.2, boulder: 2.7, stone: 6 }[name]; if (dist < least) continue; const N = normal(x, y, 1), steep = Math.hypot(N[0], N[1]) / N[2], C = clearing(x, y), I = inside(x, y); let g = dens * (1 + .8 * noise(x / 13, y / 13, 95 + k)); if (name === 'boulder') g *= (1 + 2.2 * sst(.3, .6, steep) + 1.5 * sst(.6, 1, height01(zAt(at[0])))) * (dist > 30 ? .6 : 1); if (name === 'stump') g *= 1 + 5 * C; if (name === 'log' && I > .1) continue; if (name === 'stone') g *= sst(.35, .7, steep) + .15; if (p > g * st * st) continue;
  let v = variant(name, r()); const z = ground(x, y, at), a0 = r() * TAU; if (name === 'boulder') { if (dist < ed + 3.6 && v > 65) v = 64; if (I > .2 && v > 65) v = 65; if (seen(x, y) && v > 64) continue; }
  if (name === 'log') { const L = LONG[names[v]] / 2 + .8, ok = [-1, 1].every(e => { const q = nearest(x + Math.cos(a0) * L * e, y + Math.sin(a0) * L * e, 40); return !q || q[2] > 6.6; }); if (!ok) continue; }
  const [a, sc] = put(name, v, x, y, z - { stump: .04, log: .02, boulder: .10, stone: .01 }[name], a0, name === 'stone' ? 1.1 + .9 * r() : .82 + .4 * r(), name === 'boulder' ? N.map((n, i) => i < 2 ? n * .6 : n) : N);
  if (name === 'stump' && dist < 30) solids.push([x, y, SR[names[v]] * sc, z + SHAPE[v].height * sc, 'stump']); if (name === 'boulder' && dist < 30) solids.push([x, y, RR[names[v]] * sc, z + SHAPE[v].height * sc, 'boulder']);
  if (name === 'log' && dist < 18) { const L = LONG[names[v]] * sc / 2 - .25, n = Math.max(2, Math.round(2 * L / .8) + 1); for (let i = 0; i < n; i++) { const e = -L + 2 * L * i / (n - 1), X = x + Math.cos(a) * e, Y = y + Math.sin(a) * e; solids.push([X, Y, .18 * sc, ground(X, Y) + .34 * sc, 'log']); } }
} });

// ---------------------------------------------------------------- order: cells on a curve that fills the plane, so that neighbours in the list are neighbours in the world
const hil = (x, y, n = 1024) => { let d = 0; for (let s = n / 2; s > 0; s = s >> 1) { const rx = x & s ? 1 : 0, ry = y & s ? 1 : 0; d += s * s * ((3 * rx) ^ ry); if (!ry) { if (rx) { x = n - 1 - x; y = n - 1 - y; } [x, y] = [y, x]; } } return d; };
const BIG = new Set(['spruce_edge', 'spruce_deep', 'pine', 'birch']), total = [...out.values()].reduce((a, l) => a + l.length, 0), I = new ArrayBuffer(total * 16), IU = new Uint32Array(I), IF = new Float32Array(I), list = []; let first = 0;
for (const c of classes) {
  const l = out.get(c.name), size = BIG.has(c.name) ? 48 : 16, key = l.map(q => hil(Math.floor((q[0] - NET.x0 + 1229) / size), Math.floor((q[1] - NET.y0 + 576) / size))), order = l.map((_, i) => i).sort((a, b) => key[a] - key[b] || a - b), cell = [first]; order.forEach((i, k) => { const q = l[i]; IF.set(q.slice(0, 3), (first + k) * 4); IU[(first + k) * 4 + 3] = q[3]; if (k && key[i] !== key[order[k - 1]]) cell.push(first + k); }); cell.push(first + l.length); if (!l.length) cell.length = 1;
  list.push({ name: c.name, first, count: l.length, tilt: c.tilt, variants: c.variants, cell: l.length ? cell : [first, first] }); first += l.length; log(c.name.padEnd(14), l.length, 'cells', cell.length - 1);
}
// how many of each shape can be seen from one place at the most: decides about the memory
const far = v => { const m = SHAPE[v]; return BIG.has(classes.find(c => c.variants?.includes?.(v))?.name) || m.impostor != null ? 1e9 : (m.far ?? m.lods[m.lods.length - 1].until ?? 100) + 12; }, near = names.map(() => 0), SQ = 24, hash = names.map(() => new Map()); for (let i = 0; i < total; i++) { const v = IU[4 * i + 3] >>> 24, k = Math.floor(IF[4 * i] / SQ) * 4096 + Math.floor(IF[4 * i + 1] / SQ), m = hash[v]; m.set(k, (m.get(k) ?? 0) + 1); }
names.forEach((_, v) => { const R = far(v); let all = 0; for (const n of hash[v].values()) all += n; if (R > 1e3) { near[v] = all; return; } for (let s = 0; s <= ROAD.length; s += 20) { const [x, y] = xy(s); let n = 0; for (const [k, m] of hash[v]) { const j = ((k % 4096) + 4096 + 2048) % 4096 - 2048, i = (k - j) / 4096; if (Math.hypot((i + .5) * SQ - x, (j + .5) * SQ - y) < R + SQ * .72) n += m; } near[v] = Math.max(near[v], n); } });
let mem = 0; names.forEach((_, v) => { mem += near[v] * (SHAPE[v].lods.reduce((a, l) => a + l.parts.length, 0) + 1) * 4; }); log(total, 'things; lists of one view', (mem / 1e6).toFixed(1), 'MB');
writePack(path.join(OUT, 'scatter.pack'), { ...old.meta, tilt, classes: list, near, gap: 320, longer: { bracken: 2.4, fern: 1.6 }, far: { spruce_edge: 1900, spruce_deep: 1900, pine: 1900, birch: 1900 }, cellSize: 0, firstCell: 0 }, { inst: [new Uint32Array(I), [total, 4], 'vertex'] });
save('trees.f32', Float32Array.from(trees)); saveJson('solids_veg.json', solids.map(q => q.map(v => typeof v === 'number' ? Math.round(v * 1000) / 1000 : v))); log(solids.length, 'solid things', trees.length / 6, 'trees');
