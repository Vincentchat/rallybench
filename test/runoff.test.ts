// @ts-nocheck – runs in Node, and the project does without the types of Node
// Water beside the road in the new rain (src/render/weather/runoff.ts): it lies in the ditches and not on the road, it grows with the rain, and the land of the built stages knows where along the road it lies.
//   node --experimental-strip-types test/runoff.test.ts
import fs from 'node:fs';
import path from 'node:path';
import { parsePack } from '../src/core/pack.ts';
import { STEP, WIDE, landRows, placeLand, runoff, share } from '../src/render/weather/runoff.ts';
import { Pour } from '../src/render/weather/pour.ts';
import { RAIN } from '../src/render/weather/tuned.ts';
import { loadTrack } from './physics.lib.ts';

let fine = 0, bad = 0; const check = (what: string, ok: boolean, seen: unknown = '') => { if (ok) fine++; else { bad++; console.log('✗', what, seen); } };
for (const id of ['valley', 'climb', 'granlia', 'elgring']) {
  const t = await loadTrack(id), r = runoff(t), D = r.ditch; let broken = 0, high = 0, wet = 0, deep = 0;
  for (let i = 0; i < r.n; i++) for (const side of [0, 1]) {
    const o = (i * 2 + side) * WIDE, level = Math.max(D[o] + D[o + 1], D[o + 5]), edge = t.height(i * STEP, (side ? 1 : -1) * D[o + 3]); for (let k = 0; k < 8; k++) if (!Number.isFinite(D[o + k])) broken++; if (D[o + 1] > .01) { wet++; if (level > edge + .02) high++; } deep = Math.max(deep, D[o + 5] - D[o + 4]);
  }
  check(id + ': every number is one', broken === 0, broken); check(id + ': nowhere does the water stand higher than the road', high === 0, high); check(id + ': there is water in the ditches', wet > r.n * .8, wet); check(id + ': no pond is deeper than it may be', deep < .171, deep);
}
for (const [id, dir] of [['granlia', 'granlia'], ['elgring', 'elgring']]) {
  const t = await loadTrack(id), p = parsePack(new Uint8Array(fs.readFileSync(path.join(import.meta.dirname, '../public/assets', dir, 'land.pack')))), vb = await p.bytes('vb'), chunks = await p.get('chunks'), rows = landRows(await p.get('ib'), chunks), was = vb.slice(); placeLand(vb, rows, chunks, t);
  const V = new DataView(vb.buffer, vb.byteOffset); let off = 0, moved = 0; for (let i = 0; i < rows.length / 2; i++) { const c = chunks.subarray(i * 20, i * 20 + 20); for (let v = rows[i * 2]; v <= rows[i * 2 + 1]; v += 11) { const q = v * 20, d = V.getInt16(q + 18, true) / 32767 * 160; for (let k = 0; k < 16; k++) if (vb[q + k] !== was[q + k]) moved++; if (Math.abs(d) > 11) continue; const w = t.toWorld(c[16] + (c[17] - c[16]) * V.getUint16(q + 16, true) / 65535, d, { x: 0, y: 0, z: 0 }); off = Math.max(off, Math.hypot(w.x - V.getInt16(q, true) / 32767 * c[3] - c[0], w.y - V.getInt16(q + 2, true) / 32767 * c[3] - c[1])); } }
  check(id + ': the land near the road knows its place to a centimetre', off < .01, off); check(id + ': nothing else of it is changed', moved === 0, moved);
}
const soak = (amount: number, beside = 1) => { const p = new Pour(); p.step(0, { ...RAIN, style: 'new', amount, beside }, 1, [0, 0, 0], [0, 0, 0], new Float32Array(16), .02); return [...p.soak]; }, all = [2, 10, 25, 50, 100].map(a => soak(a));
check('more rain, more water', all.every((q, i) => !i || [0, 1, 2].every(k => q[k] > all[i - 1][k])), all); check('hardly any in a drizzle', all[0][0] === 0 && all[0][2] < .1, all[0]); check('the slider takes it away', soak(100, 0).every(x => x === 0), soak(100, 0)); check('the first drops stay in the moss', share(2) === 0 && share(100) === 1);
console.log(`${fine} of ${fine + bad} fine`); process.exit(bad ? 1 : 0);
