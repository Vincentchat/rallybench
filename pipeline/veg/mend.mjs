// Repairs plants of veg.pack whose vertices have lost their colour (a level that build.py could not fit comes out black).
//   node --experimental-strip-types pipeline/veg/mend.mjs            says what is wrong
//   node --experimental-strip-types pipeline/veg/mend.mjs write      and writes the pack anew
// Each of them gets colour, gloss and light of the four nearest good vertices of the same plant, first of its own level, else of the finest one.
import fs from 'fs'; import path from 'path'; import os from 'os'; import { execFileSync } from 'child_process'; import { ASSETS, pack } from '../builder/lib.mjs';
const file = path.join(ASSETS, 'veg/veg.pack'), P = pack('veg/veg.pack'), vb = await P.bytes('vb'), ib = await P.get('ib'), u16 = new Uint16Array(vb.buffer, vb.byteOffset, vb.byteLength / 2), black = v => !vb[v * 20 + 12] && !vb[v * 20 + 13] && !vb[v * 20 + 14]; let mended = 0;
for (const [name, m] of Object.entries(P.meta.variants)) {
  const levels = m.lods.map(l => { const S = new Set(); for (const q of l.parts) if (q.mat === 'leaf') for (let j = q.first; j < q.first + q.count; j++) S.add(ib[j]); return [...S]; }), good = levels.map(L => L.filter(v => !black(v))), whole = good.find(L => L.length > 50) ?? [];
  levels.forEach((L, k) => {
    const bad = L.filter(black), from = good[k].length > L.length / 2 ? good[k] : whole; if (!bad.length) return; console.log(`${name}, level ${k}: ${bad.length} of ${L.length} vertices are black`); if (!from.length) return;
    for (const v of bad) {
      const at = q => [0, 1, 2].map(i => u16[q * 10 + i] / 65535 * m.size[i]), p = at(v), near = []; for (const q of from) { const a = at(q), d = (a[0] - p[0]) ** 2 + (a[1] - p[1]) ** 2 + (a[2] - p[2]) ** 2; if (near.length < 4 || d < near[3][0]) { near.push([d, q]); near.sort((x, y) => x[0] - y[0]); near.length = Math.min(near.length, 4); } }
      const w = near.map(([d]) => 1 / (Math.sqrt(d) + .003)), sum = w.reduce((a, b) => a + b); for (const b of [10, 11, 12, 13, 14, 15]) vb[v * 20 + b] = Math.round(near.reduce((s, [, q], i) => s + vb[q * 20 + b] * w[i], 0) / sum); mended++;
    }
  });
}
if (!mended) console.log('every plant has its colours'); else if (process.argv[2] === 'write') {
  // a plain pack, then the last step of every asset
  const raw = path.join(os.tmpdir(), 'veg_raw.pack'), out = path.join(os.tmpdir(), 'veg_mended.pack'), arrays = {}, blobs = []; let off = 0; for (const [k, a, hint] of [['vb', vb, 'vertex'], ['ib', new Uint8Array(ib.buffer, ib.byteOffset, ib.byteLength), 'index']]) { arrays[k] = { dtype: P.entries[k].dtype, shape: P.entries[k].shape, offset: off, bytes: a.byteLength, rawBytes: a.byteLength, codec: 'raw', hint }; const pad = Buffer.alloc((8 - a.byteLength % 8) % 8); blobs.push(Buffer.from(a.buffer, a.byteOffset, a.byteLength), pad); off += a.byteLength + pad.length; }
  let j = Buffer.from(JSON.stringify({ meta: P.meta, arrays })); j = Buffer.concat([j, Buffer.alloc((8 - (8 + j.length) % 8) % 8, 32)]); const head = Buffer.alloc(8); head.write('VPK1', 'latin1'); head.writeUInt32LE(j.length, 4); fs.writeFileSync(raw, Buffer.concat([head, j, ...blobs]));
  execFileSync(process.execPath, [path.join(import.meta.dirname, '../lib/squeeze.mjs'), raw, out], { stdio: 'inherit' }); fs.copyFileSync(out, file); fs.rmSync(raw); fs.rmSync(out); console.log(`${mended} vertices mended → ${file}`);
} else console.log(`${mended} vertices can be mended: add the word "write"`);
