// How high the car is, seen from above: one number for every 4 cm. The splashes of the new rain stand on it (src/render/weather/pour.ts).
//   node tools/car_top.mjs        reads public/assets/car/exterior.pack â†’ src/render/weather/car_top.json. Only needed again when the body has another shape
import fs from 'fs'; import { parsePack } from '../src/core/pack.ts';
const CELL = .04, X0 = -.96, Y0 = -2, W = 48, H = 104, p = parsePack(new Uint8Array(fs.readFileSync('public/assets/car/exterior.pack'))), N = p.meta.nodes[0], vb = await p.bytes('vb'), ib = await p.get('ib'), v = new DataView(vb.buffer, vb.byteOffset, vb.byteLength), top = new Float32Array(W * H).fill(-1);
const at = k => [0, 1, 2].map(a => N.lo[a] + N.size[a] * v.getUint16(k * 20 + a * 2, true) / 65535);
for (const d of N.draws) {
  if (d.lod !== 0 || d.name === 'stickers') continue;
  for (let i = d.first; i < d.first + d.count; i += 3) {
    const [a, b, c] = [at(ib[i]), at(ib[i + 1]), at(ib[i + 2])], det = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]); if (Math.abs(det) < 1e-9) continue; const lo = k => Math.min(a[k], b[k], c[k]), hi = k => Math.max(a[k], b[k], c[k]);
    for (let y = Math.max(0, Math.ceil((lo(1) - Y0) / CELL - .5)); y < Math.min(H, (hi(1) - Y0) / CELL - .5); y++) for (let x = Math.max(0, Math.ceil((lo(0) - X0) / CELL - .5)); x < Math.min(W, (hi(0) - X0) / CELL - .5); x++) {
      const px = X0 + (x + .5) * CELL, py = Y0 + (y + .5) * CELL, u = ((px - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (py - a[1])) / det, w = ((b[0] - a[0]) * (py - a[1]) - (px - a[0]) * (b[1] - a[1])) / det; if (u < -1e-3 || w < -1e-3 || u + w > 1.001) continue; top[y * W + x] = Math.max(top[y * W + x], a[2] + (b[2] - a[2]) * u + (c[2] - a[2]) * w);
    }
  }
}
// millimetres; 0 = nothing of the car is here. Aerials and other thin things would be towers: nothing stands more than 6 cm above the middle of its neighbours
const raw = top.slice(); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const l = []; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (y + j >= 0 && y + j < H && x + i >= 0 && x + i < W) l.push(raw[(y + j) * W + x + i]); l.sort((a, b) => a - b); const m = l[l.length >> 1]; if (raw[y * W + x] > m + .06) top[y * W + x] = m; }
// the windscreen is no part of this file: from the edge of the roof down to the bonnet
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const px = X0 + (x + .5) * CELL, py = Y0 + (y + .5) * CELL; if (py > .24 && py < .82 && Math.abs(px) < .70 && top[y * W + x] < .6) top[y * W + x] = 1.42 - (py - .24) / .56 * .55; }
fs.writeFileSync('src/render/weather/car_top.json', JSON.stringify({ cell: CELL, x: X0, y: Y0, w: W, h: H, mm: Array.from(top, z => z < .3 ? 0 : Math.round(z * 1000)) }) + '\n');
for (let y = H - 1; y >= 0; y -= 4) console.log((Y0 + (y + .5) * CELL).toFixed(2).padStart(6), Array.from({ length: W / 2 }, (_, x) => String(Math.max(0, Math.round(top[y * W + x * 2] * 100))).padStart(4)).join(''));
