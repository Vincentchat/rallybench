// What the small plants are like on average: how much leaf they have, how high it sits, which colour they show from above. The stage builder makes the map of the grass out of it (pipeline/builder/sward.mjs, docs/nature.md 8b).
//   node --experimental-strip-types pipeline/veg/means.mjs      public/assets/{veg,meadow} -> pipeline/veg/means.json; some seconds. Again whenever a plant or its picture has changed, then npm run stage NAME meadow
// Needs Python with Pillow 11.3 or newer: PYTHON=path, else py.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
import { pack } from '../builder/lib.mjs'; import { season } from '../../src/world/season.ts';
const ROOT = path.join(import.meta.dirname, '../..'), PYTHON = process.env.PYTHON ?? (process.platform === 'win32' ? 'py' : 'python3'), lin = c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4, sst = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); }, clamp01 = x => Math.min(Math.max(x, 0), 1);
/** Small plants only: what is higher than this does not belong to a carpet. */
const MOST = 1.8, LOW = /^(blueberry|lingonberry|bracken|fern|grass_|heather|moss_|meadow_)/;

// ---------------------------------------------------------------- the pictures of the meadow, small
const SIDE = 1024, layers = pack('meadow/plants.pack').meta.layers.length, tmp = path.join(os.tmpdir(), `means-${process.pid}.raw`);
/** One of them as plain bytes; every channel is made small by itself, or the holes would lose their colour. */
const picture = name => { execFileSync(PYTHON, ['-I', '-c', 'import sys\nfrom PIL import Image\nim = Image.open(sys.argv[1]).convert("RGBA")\nsize = (int(sys.argv[3]), int(sys.argv[3]) * int(sys.argv[4]))\nim = Image.merge("RGBA", [c.resize(size, Image.BOX) for c in im.split()])\nopen(sys.argv[2], "wb").write(im.tobytes())', path.join(ROOT, 'public/assets/meadow', name), tmp, String(SIDE), String(layers)], { stdio: 'inherit' }); const b = fs.readFileSync(tmp); fs.rmSync(tmp); return b; };
const BASE = picture('base.avif'), NRM = picture('nrm.avif');
/** Colour, cover and the light that comes through (card_color() in scatter_near.wgsl). */
const look = (u, v, layer) => { const x = Math.min(SIDE - 1, Math.max(0, Math.floor(u * SIDE))), y = Math.min(SIDE - 1, Math.max(0, Math.floor(v * SIDE))), o = ((layer * SIDE + y) * SIDE + x) * 4; return [lin(BASE[o] / 255), lin(BASE[o + 1] / 255), lin(BASE[o + 2] / 255), BASE[o + 3] / 255, NRM[o + 3] / 255]; };

// ---------------------------------------------------------------- the green of our own plants: summer() of ambient.wgsl, with its own numbers
const wgsl = fs.readFileSync(path.join(ROOT, 'src/render/wgsl/ambient.wgsl'), 'utf8'), GREENS = [...wgsl.match(/const GREENS = array<vec4f, 12>\((.*)\);/)[1].matchAll(/vec4f\(([^)]*)\)/g)].map(m => { const q = m[1].split(',').map(Number); return q.length === 4 ? q : [1, 1, 1, 1]; });
const summer = (c, kind, trans) => { if (!kind) return c; const L = Math.max(.2126 * c[0] + .7152 * c[1] + .0722 * c[2], 1e-5), warm = clamp01((c[0] / Math.max(c[1], 1e-5) - .8) / .9), G = GREENS[kind], g = [G[0] * (1 + .14 * (warm - .5)), G[1], G[2]], l = L * (G[3] / L) ** .6, k = sst(.02, .10, trans); return c.map((q, m) => { let o = g[m] * l; if (kind === 6) o += (q - o) * .22 * warm; return q + (o - q) * k; }); };

const out = {};
for (const file of ['veg/veg.pack', 'meadow/plants.pack']) {
  const p = pack(file), vb = await p.bytes('vb'), ibytes = await p.bytes('ib'), ib = new Uint32Array(ibytes.buffer, ibytes.byteOffset, ibytes.byteLength / 4), D = new DataView(vb.buffer, vb.byteOffset, vb.byteLength), cards = file.startsWith('meadow');
  for (const [name, m] of Object.entries(p.meta.variants)) {
    if (!LOW.test(name) || m.height > MOST) continue; const kind = season(name), tint = [0, 1, 2].map(k => m.vary ? (m.vary.tint0[k] + m.vary.tint1[k]) / 2 * (m.vary.bright[0] + m.vary.bright[1]) / 2 : 1); let area = 0, up = 0, w = 0, through = 0, sky = 0; const c = [0, 0, 0];
    for (const part of m.lods[0].parts) for (let i = part.first; i < part.first + part.count; i += 3) {
      const P = [0, 1, 2].map(k => { const o = ib[i + k] * 20; return { x: m.lo[0] + m.size[0] * D.getUint16(o, true) / 65535, y: m.lo[1] + m.size[1] * D.getUint16(o + 2, true) / 65535, z: m.lo[2] + m.size[2] * D.getUint16(o + 4, true) / 65535, vis: vb[o + 10] / 255, b: vb[o + 11], col: [lin(vb[o + 12] / 255), lin(vb[o + 13] / 255), lin(vb[o + 14] / 255)], u: D.getUint16(o + 16, true) / 65535, v: D.getUint16(o + 18, true) / 65535 }; }), [a, b, q] = P;
      const ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z, vx = q.x - a.x, vy = q.y - a.y, vz = q.z - a.z, A = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2, vis = (a.vis + b.vis + q.vis) / 3, mean = [0, 1, 2].map(k => (a.col[k] + b.col[k] + q.col[k]) / 3); let cover = 1, col, trans;
      if (cards) { // where the picture is cut out there is no leaf: seven places in each triangle
        let n = 0, l = 0; const t = [0, 0, 0]; for (const [f, g] of [[1 / 3, 1 / 3], [.6, .2], [.2, .6], [.2, .2], [.45, .1], [.1, .45], [.45, .45]]) { const s = look(a.u * (1 - f - g) + b.u * f + q.u * g, a.v * (1 - f - g) + b.v * f + q.v * g, a.b & 7); n += s[3]; l += s[4] * s[3]; for (let k = 0; k < 3; k++) t[k] += s[k] * s[3]; }
        if (n < .02) continue; cover = n / 7; col = t.map((x, k) => x / n * mean[k] * 2 * tint[k]); trans = l / n * (a.b >> 3) / 31;
      } else { trans = (a.b + b.b + q.b) / 765; col = summer(mean, kind, trans); }
      const z = (a.z + b.z + q.z) / 3, s = A * cover, seen = s * Math.max(.15, z / m.height); area += s; up += s * Math.max(z, 0); w += seen; through += seen * trans; sky += seen * vis; for (let k = 0; k < 3; k++) c[k] += seen * col[k];
    }
    const short = x => Number(x.toPrecision(4)); out[name] = { area: short(area), up: short(up / area), color: c.map(x => short(x / w)), through: short(through / w), sky: short(sky / w), wide: short(m.radius), height: short(m.height) };
  }
}
fs.writeFileSync(path.join(import.meta.dirname, 'means.json'), `{\n${Object.entries(out).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n')}\n}\n`);
for (const [k, v] of Object.entries(out)) if (/_[ab]$/.test(k)) console.log(k.padEnd(22), 'leaf', v.area.toFixed(3).padStart(7), 'm²  at', v.up.toFixed(2), 'm of', v.height.toFixed(2), ' colour', v.color.map(x => x.toFixed(3)).join(' '), ' through', v.through.toFixed(2), ' sky', v.sky.toFixed(2));
