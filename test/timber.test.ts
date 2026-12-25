// @ts-nocheck – runs in Node
/** The logs of the stacks: every old one is found, with the same ends, thickness and light, and can be left out without anything else going missing.  node --experimental-strip-types --no-warnings test/timber.test.ts */
import fs from 'node:fs';
import { parsePack } from '../src/core/pack.ts';
import { logsOf } from '../pipeline/builder/logs.mjs';
import { RING, SHAPES, depths, findLay, keyOf, readLogs, settle, sides, timberOf } from '../src/render/timber.read.ts';
import { sortStones } from '../src/render/stones.sort.ts';

let bad = 0, n = 0; const check = (what: string, ok: boolean, more: unknown = '') => { n++; if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${ok ? '' : ' ' + JSON.stringify(more)}`); };
type V3 = [number, number, number]; const minus = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], size = (a: V3) => Math.sqrt(dot(a, a)), cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// ---- directions round a log: along, side, up must be a right-handed frame, or the new logs are inside out
for (const d of [[1, 0, 0], [0, 1, 0], [-.6, .8, 0], [.7, -.7, .14]] as V3[]) { const l = size(d), u = d.map(x => x / l) as V3, [a, b] = sides(u); check(`frame along ${d}`, Math.abs(dot(cross(u, a), b) - 1) < 1e-6 && b[2] > .9, [a, b]); }

const near = parsePack(new Uint8Array(fs.readFileSync('public/assets/veg/near.pack'))).meta as any, wgsl = fs.readFileSync('src/render/wgsl/timber.wgsl', 'utf8'), vec = (name: string) => wgsl.match(new RegExp(`${name} = vec3f\\(([^)]+)\\)`))![1].split(',').map(Number);
const shapes = Object.entries(near.variants).filter(([, s]: any) => s.group === 'timber') as [string, any][]; check('five shapes of logs', shapes.length === 5 && SHAPES === 5, shapes.map(q => q[0])); check('no more triangles than before', shapes.every(([, s]) => s.lods.every((l: any, i: number) => l.tris <= [1150, 280, 80, 30][i])), shapes.map(([, s]) => s.lods.map((l: any) => l.tris))); for (const [k, s] of shapes) check(`${k}: box of the shader`, vec('LOG_LO').every((x, i) => Math.abs(x - s.lo[i]) < 1e-4) && vec('LOG_SIZE').every((x, i) => Math.abs(x - s.size[i]) < 1e-4) && s.lods.length === 4, [s.lo, s.size]);
check('eight layers, bark last', near.layers.length === 8 && near.layers[7] === 'bark' && near.layers[3] === 'stumps', near.layers);

// ---- the stacks of all stages
for (const [dir, want] of [['stage', 79], ['granlia', 375], ['climb', 362], ['elgring', 0]] as const) {
  const p = parsePack(new Uint8Array(fs.readFileSync(`public/assets/${dir}/props.pack`))), m = p.meta as any, [vb, at, raw, pc] = await Promise.all([p.bytes('vb'), p.bytes('wh'), p.bytes('ib'), p.get<Float32Array>('pieces')]), ib = new Uint32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)), V = new DataView(vb.buffer, vb.byteOffset, vb.byteLength), kind = timberOf(vb);
  const logs = readLogs(vb, at, ib, m.nodes), all = logs.flat(), trunks = all.filter(l => !l.bearer), stacks = Math.round(trunks.length / 40);
  check(`${dir}: ${want} logs`, trunks.length === want, trunks.length); check(`${dir}: carriers under them`, all.length - trunks.length === stacks * 2, all.length - trunks.length); if (!want) continue;
  const len = all.map(l => size(minus(l.b, l.a))), r = trunks.flatMap(l => [l.ra, l.rb]); check(`${dir}: lengths and thickness`, Math.min(...len) > 3.4 && Math.max(...len) < 4.7 && Math.min(...r) > .07 && Math.max(...r) < .20, [Math.min(...len), Math.max(...len), Math.min(...r), Math.max(...r)]);
  // every corner of the old bark lies as far from the axis of its log as the log is thick
  let worst = 0, corners = 0; m.nodes.forEach((N: any, k: number) => { for (const q of N.draws) if (!q.lod) for (let i = q.first; i < q.first + q.count; i += 7) { const v = ib[i]; if (kind(v) !== 'bark') continue; const P = [0, 1, 2].map(e => N.lo[e] + V.getUint16(v * 20 + 2 * e, true) / 65535 * N.size[e]) as V3; let best = 1; for (const l of logs[k]) { if (l.bearer) continue; const d = minus(l.b, l.a), L = size(d), t = dot(minus(P, l.a), d) / (L * L); if (t < -.02 || t > 1.02) continue; const b = 4 * t * (1 - t), c = [0, 1, 2].map(e => l.a[e] + d[e] * t + l.bend[e] * b) as V3; best = Math.min(best, Math.abs(size(minus(P, c)) - (l.ra + (l.rb - l.ra) * t))); } worst = Math.max(worst, best); corners++; } });
  check(`${dir}: ${corners} old corners lie on the new logs`, worst < .03, worst);
  check(`${dir}: light of the logs`, all.every(l => l.sky.length === RING * 4) && all.some(l => Math.min(...l.sky) < 60) && trunks.some(l => Math.max(...l.sky) > 200) && all.every(l => l.place.every(Number.isFinite) && Math.abs(l.ground - Math.min(l.a[2], l.b[2])) < 2.6), all.map(l => l.ground - l.a[2]).sort((a, b) => a - b).filter((_, i, q) => !i || i === q.length - 1));
  // the new ones: in the order of timber.ts, then pushed apart
  const order = logs.flatMap(l => [0, 1, 2, 3, 4].flatMap(w => l.filter((_, i) => i % 5 === w))), t0 = performance.now(), lie = settle(order), ms = performance.now() - t0, before_ = depths(order), after = depths(lie), moved_ = lie.map((l, i) => { const d = minus(order[i].b, order[i].a), u = d.map(x => x / size(d)) as V3, m = minus(l.a, order[i].a), t = dot(m, u); return size(minus(m, u.map(x => x * t) as V3)); }), thin = lie.map((l, i) => (l.ra + l.rb) / (order[i].ra + order[i].rb)), cm = (x: number) => (x * 100).toFixed(1);
  console.log(`     ${dir}: deepest ${cm(Math.max(...before_))} -> ${cm(Math.max(...after))} cm, moved ${cm(Math.max(...moved_))} cm at most, thinnest ${(Math.min(...thin) * 100).toFixed(0)} %, mean ${(thin.reduce((a, b) => a + b, 0) / thin.length * 100).toFixed(0)} %, ${ms.toFixed(0)} ms`);
  check(`${dir}: no log lies in another one`, Math.max(...after) < .02, after.sort((a, b) => b - a).slice(0, 5)); check(`${dir}: they stay where they were, and none sinks`, Math.max(...moved_) < .20 && lie.every((l, i) => l.a[2] > order[i].a[2] - .03 && l.b[2] > order[i].b[2] - .03), Math.max(...moved_)); check(`${dir}: and as thick`, Math.min(...thin) > .7 && thin.reduce((a, b) => a + b, 0) / thin.length > .95, Math.min(...thin));
  const file = `public/assets/${dir}/logs.bin`, saved = fs.existsSync(file) ? new Uint8Array(fs.readFileSync(file)) : null, found = findLay(saved, keyOf(vb)); check(`${dir}: logs.bin fits (else: node --experimental-strip-types pipeline/builder/logs.mjs)`, !!found && found.data.length === all.length * 32 && Buffer.compare(Buffer.from(saved!), Buffer.from(await logsOf(`public/assets/${dir}`))) === 0, saved?.length);
  // left out: what stays, the logs, the stones, each in its own part of the range, and no triangle lost
  const before = [...ib].reduce((s, x) => (s + x) % 1e9, 0), stone = Array.from({ length: pc.length / 12 }, (_, i) => m.pieceTypes[pc[i * 12 + 4]] === 'stone'); sortStones(vb, at, ib, m.nodes, stone, v => kind(v) !== ''); let ok = true, moved = 0;
  for (const N of m.nodes) for (const q of N.draws) for (let i = 0; i < q.count; i += 3) { const v = ib[q.first + i], id = V.getUint16(v * 20 + 6, true) >> 6, what = id && stone[id - 1] ? 2 : kind(v) ? 1 : 0, part = i < q.rest ? 0 : i < q.rest + q.logs ? 1 : 2; if (what !== part) ok = false; if (part === 1) moved++; }
  check(`${dir}: ranges in three parts (${moved} old triangles of timber)`, ok && moved > 0 && [...ib].reduce((s, x) => (s + x) % 1e9, 0) === before);
}
console.log(bad ? `${bad} of ${n} WRONG` : `all ${n} fine`); process.exit(bad ? 1 : 0);
