// @ts-nocheck – runs in Node
/** The first stones at the edge of the road can be left out, and nothing else changes (src/render/stones.sort.ts): node test/stones.test.ts. Reads the finished stages. */
import fs from 'node:fs'; import path from 'node:path';
import { parsePack } from '../src/core/pack.ts';
import { sortStones } from '../src/render/stones.sort.ts';
let bad = 0, n = 0; const check = (name, ok, got) => { n++; if (!ok) { bad++; console.log(`NO  ${name}${got === undefined ? '' : '   ' + JSON.stringify(got)}`); } };
const root = 'public/assets', near = parsePack(new Uint8Array(fs.readFileSync(path.join(root, 'veg/near.pack')))).meta.variants, posts = Object.values(near).filter(s => s.group === 'posts'); check('nine stones', posts.length === 9, posts.length);

for (const dir of fs.readdirSync(root)) {
  const file = path.join(root, dir, 'props.pack'); if (!fs.existsSync(file)) continue;
  const p = parsePack(new Uint8Array(fs.readFileSync(file))), m = p.meta, [vb, wh, raw, pc] = await Promise.all([p.bytes('vb'), p.bytes('wh'), p.bytes('ib'), p.get('pieces')]), ib = new Uint32Array(raw.slice().buffer), was = ib.slice(), stone = Array.from({ length: pc.length / 12 }, (_, i) => m.pieceTypes[pc[i * 12 + 4]] === 'stone'), V = new Uint16Array(vb.buffer, vb.byteOffset, vb.byteLength >> 1), id = v => (V[v * 10 + 3] >> 6) - 1;
  const { of, light } = sortStones(vb, wh, ib, m.nodes, stone), many = stone.filter(Boolean).length; console.log(dir.padEnd(10), many, 'stones,', m.nodes.length, 'stretches');
  let mixed = 0, lost = 0; for (const node of m.nodes) for (const q of node.draws) {
    for (let i = 0; i < q.count; i++) { const v = id(ib[q.first + i]), s = v >= 0 && stone[v]; if (s !== i >= q.rest) mixed++; }
    const key = a => { const o = []; for (let i = q.first; i < q.first + q.count; i += 3) o.push(`${a[i]} ${a[i + 1]} ${a[i + 2]}`); return o.sort().join('|'); }; if (key(was) !== key(ib)) lost++;
  }
  check(`${dir}: only stones stand at the end of a range`, mixed === 0, mixed); check(`${dir}: the same triangles as before`, lost === 0, lost); check(`${dir}: every stone has a place for its light`, light.size === many, [light.size, many]); check(`${dir}: every stone belongs to a stretch`, new Set(of.flat()).size === many);
  // the second model is chosen by the relation of height and width, and scaled to the height: then its width has to be that of the first one
  let worst = 0; stone.forEach((s, i) => { if (!s) return; const q = pc.subarray(i * 12, i * 12 + 12), h = Math.hypot(q[6], q[7], q[8]), k = h / q[5], x = posts.reduce((a, b) => Math.abs(b.height / b.half - k) < Math.abs(a.height / a.half - k) ? b : a); worst = Math.max(worst, Math.abs(x.half * h / x.height / q[5] - 1)); }); check(`${dir}: every new stone is as wide as the old one, within 1.5 %`, worst < .015, worst);
}
console.log(`${n} checks, ${bad ? bad + ' WRONG' : 'all fine'}`); process.exit(bad ? 1 : 0);
