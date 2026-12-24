/** Do groups of cells (src/render/cells.ts) find the same plants as asking every cell? On every stage, for thousands of views.   node test/cells.test.ts */
// @ts-nocheck – runs in Node, and the project does without the types of Node
import fs from 'node:fs'; import path from 'node:path';
import { parsePack } from '../src/core/pack.ts'; import { Cells } from '../src/render/cells.ts'; import { MADE } from '../src/world/made.ts';

let bad = 0; const test = (what: string, ok: boolean, more: unknown = '') => { if (!ok) bad++; console.log(ok ? 'ok   ' : 'WRONG', what, more); };
let seed = 7; const rnd = () => (seed = seed * 48271 % 2147483647) / 2147483647;

/** One cell after the other, as it was before there were groups. */
function plain(cells: any[], cx: number, cy: number, far: number, cone: any, gap: number) {
  const out: number[] = []; let first = -1, end = -1, hidden = 0; const flush = () => { if (first < 0) return; out.push(first, end); first = -1; };
  for (const q of cells) {
    const dx = q.x - cx, dy = q.y - cy, dist = Math.sqrt(dx * dx + dy * dy); let see = q.count > 0 && dist - q.r < far;
    if (see && cone && dist > q.r) { const a = (dx * cone.x + dy * cone.y) / dist, b = Math.sqrt(Math.max(0, 1 - a * a)), sr = q.r / dist, cr = Math.sqrt(1 - sr * sr), ca = a * cr + b * sr; see = ca >= cone.cos || a >= cr; }
    if (see) { if (first < 0) first = q.first; end = q.first + q.count; hidden = 0; } else if (q.count && (hidden += q.count) > gap) flush();
  } flush(); return out;
}

for (const [name, file] of [['first stage', 'stage'], ...Object.keys(MADE).map(q => [q, q])]) {
  const p = parsePack(new Uint8Array(fs.readFileSync(path.join(import.meta.dirname, `../public/assets/${file}/scatter.pack`)))), raw = await p.get('inst'), P = new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4), gap = p.meta.gap ?? 0;
  // the circles as src/render/scatter.ts makes them
  const classes = p.meta.classes.map((c: any) => c.cell.slice(0, -1).map((first: number, k: number) => { const end = c.cell[k + 1]; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (let i = first; i < end; i++) { const x = P[i * 4], y = P[i * 4 + 1]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } return { first, count: end - first, x: (x0 + x1) / 2, y: (y0 + y1) / 2, r: end > first ? Math.hypot(x1 - x0, y1 - y0) / 2 + 3 : 0 }; })), fast = classes.map((c: any) => new Cells(c));
  let views = 0, wrong = '', stretches = 0, a = 0, b = 0; const n = P.length / 4;
  for (let k = 0; k < 260; k++) {
    const i = Math.floor(rnd() * n) * 4, away = rnd() < .2 ? 300 : 12, cx = P[i] + (rnd() - .5) * away, cy = P[i + 1] + (rnd() - .5) * away, h = rnd() * Math.PI * 2, half = .1 + rnd() * 1.4, cone = rnd() < .25 ? null : { x: Math.cos(h), y: Math.sin(h), cos: Math.cos(half), sin: Math.sin(half) }, far = [14, 40, 90, 220, 700, 1900][Math.floor(rnd() * 6)];
    let t = performance.now(); const want = classes.map((c: any) => plain(c, cx, cy, far, cone, gap)); a += performance.now() - t; t = performance.now(); const got = fast.map((c: any) => { const o: number[] = []; c.seen(cx, cy, far, cone, gap, (f: number, e: number) => o.push(f, e)); return o; }); b += performance.now() - t;
    want.forEach((w: number[], c: number) => { views++; stretches += w.length / 2; if (w.join() !== got[c].join()) wrong ||= `${p.meta.classes[c].name}, view ${k}`; });
  }
  test(`${name}: the same plants in ${views} cases`, !wrong && stretches > 1000, wrong || `${stretches} stretches; ${(a / 260).toFixed(2)} ms before, ${(b / 260).toFixed(2)} ms now for one view`);
}
{ const c = new Cells([]), o: number[] = []; c.seen(0, 0, 100, null, 0, f => o.push(f)); test('a class without plants', !o.length); }
console.log(bad ? `${bad} WRONG` : 'all fine'); process.exit(bad ? 1 : 0);
