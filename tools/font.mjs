// Makes the small typeface files of the menus: only the letters that the game writes, packed as WOFF. A full Poppins file has 150 kB, most of it for Hindi.
//   node tools/font.mjs [folder with the .ttf files]      writes src/ui/fonts/poppins-600.woff, -700, -800
// Without a folder it takes the typefaces that are installed for the user of this computer. Poppins: SIL Open Font License 1.1, see public/licences.txt.
import fs from 'fs'; import path from 'path'; import zlib from 'zlib'; import { fileURLToPath } from 'url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), from = process.argv[2] ?? path.join(process.env.LOCALAPPDATA ?? '', 'Microsoft/Windows/Fonts'), to = path.join(root, 'src/ui/fonts');
const FILES = { 600: 'Poppins-SemiBold.ttf', 700: 'Poppins-Bold.ttf', 800: 'Poppins-ExtraBold.ttf' };
/** Latin with its marks, dashes, quotes, bullet, dots, minus, arrows if there are any */
const RANGES = [[0x20, 0x7e], [0xa0, 0x17f], [0x218, 0x21b], [0x2013, 0x2014], [0x2018, 0x201e], [0x2022, 0x2022], [0x2026, 0x2026], [0x20ac, 0x20ac], [0x2122, 0x2122], [0x2190, 0x2193], [0x2212, 0x2212], [0xb1, 0xb1]];
const KEEP = ['OS/2', 'cmap', 'cvt ', 'fpgm', 'gasp', 'glyf', 'head', 'hhea', 'hmtx', 'loca', 'maxp', 'name', 'post', 'prep', 'GPOS', 'GDEF'];

function subset(file) {
  const b = fs.readFileSync(file), T = {}; for (let i = 0; i < b.readUInt16BE(4); i++) { const p = 12 + i * 16; T[b.toString('latin1', p, p + 4)] = b.subarray(b.readUInt32BE(p + 8), b.readUInt32BE(p + 8) + b.readUInt32BE(p + 12)); }
  // which glyph is which letter: format 4 of the Windows table
  const c = T.cmap; let at = 0; for (let i = 0; i < c.readUInt16BE(2); i++) { const o = c.readUInt32BE(4 + i * 8 + 4); if (c.readUInt16BE(o) === 4) at = o; } if (!at) throw new Error('no table of letters in ' + file);
  const n = c.readUInt16BE(at + 6) / 2, e = at + 14, s = e + 2 * n + 2, d = s + 2 * n, r = d + 2 * n, glyph = u => { for (let i = 0; i < n; i++) if (u <= c.readUInt16BE(e + 2 * i)) { const a = c.readUInt16BE(s + 2 * i); if (u < a) return 0; const o = c.readUInt16BE(r + 2 * i), k = c.readUInt16BE(d + 2 * i); if (!o) return (u + k) & 65535; const g = c.readUInt16BE(r + 2 * i + o + 2 * (u - a)); return g ? (g + k) & 65535 : 0; } return 0; };
  const map = []; for (const [a, z] of RANGES) for (let u = a; u <= z; u++) { const g = glyph(u); if (g && !map.some(m => m[0] === u)) map.push([u, g]); } map.sort((x, y) => x[0] - y[0]);
  // the outlines of these glyphs and of the parts that they are made of; all others become empty and keep their number
  const long = T.head.readInt16BE(50) === 1, count = T.maxp.readUInt16BE(4), off = i => long ? T.loca.readUInt32BE(4 * i) : 2 * T.loca.readUInt16BE(2 * i), keep = new Set([0]), take = g => { if (keep.has(g)) return; keep.add(g); const q = T.glyf.subarray(off(g), off(g + 1)); if (q.length < 10 || q.readInt16BE(0) >= 0) return; for (let p = 10, f = 32; f & 32;) { f = q.readUInt16BE(p); take(q.readUInt16BE(p + 2)); p += 4 + (f & 1 ? 4 : 2) + (f & 8 ? 2 : f & 64 ? 4 : f & 128 ? 8 : 0); } };
  for (const [, g] of map) take(g); const loca = Buffer.alloc(4 * (count + 1)), parts = []; let size = 0; for (let g = 0; g < count; g++) { loca.writeUInt32BE(size, 4 * g); if (!keep.has(g)) continue; let q = T.glyf.subarray(off(g), off(g + 1)); if (q.length % 4) q = Buffer.concat([q, Buffer.alloc(4 - q.length % 4)]); parts.push(q); size += q.length; } loca.writeUInt32BE(size, 4 * count);
  const head = Buffer.from(T.head); head.writeInt16BE(1, 50); T.head = head; T.loca = loca; T.glyf = Buffer.concat(parts);
  // names of the glyphs are not needed
  const post = Buffer.from(T.post.subarray(0, 32)); post.writeUInt32BE(0x00030000, 0); T.post = post;
  // letters → glyphs once more, one segment for every run
  const seg = []; for (const [u, g] of map) { const l = seg.at(-1); if (l && u === l.b + 1 && g - u === l.k) l.b = u; else seg.push({ a: u, b: u, k: g - u }); } seg.push({ a: 65535, b: 65535, k: 1 });
  const m = seg.length, log = Math.floor(Math.log2(m)), t = Buffer.alloc(12 + 16 + 8 * m); let p = 0; const w = v => { t.writeUInt16BE(v & 65535, p); p += 2; }; w(0); w(1); w(3); w(1); t.writeUInt32BE(12, p); p += 4; w(4); w(16 + 8 * m); w(0); w(2 * m); w(2 ** log * 2); w(log); w(2 * m - 2 ** log * 2); for (const q of seg) w(q.b); w(0); for (const q of seg) w(q.a); for (const q of seg) w(q.k); for (const _ of seg) w(0); T.cmap = t;
  return { tables: KEEP.filter(k => T[k]).sort().map(k => [k, T[k]]), letters: map.length };
}
const sum = b => { let s = 0; for (let i = 0; i < b.length; i += 4) s = (s + (((b[i] << 24) | ((b[i + 1] ?? 0) << 16) | ((b[i + 2] ?? 0) << 8) | (b[i + 3] ?? 0)) >>> 0)) >>> 0; return s; };
/** The sum over the whole file stands in 'head'. */
function woff(tables) {
  const n = tables.length, log = Math.floor(Math.log2(n)); let sfnt = 12 + 16 * n; const dir = Buffer.alloc(sfnt); dir.writeUInt32BE(0x00010000, 0); dir.writeUInt16BE(n, 4); dir.writeUInt16BE(2 ** log * 16, 6); dir.writeUInt16BE(log, 8); dir.writeUInt16BE(n * 16 - 2 ** log * 16, 10);
  const head = tables.find(t => t[0] === 'head')[1]; head.writeUInt32BE(0, 8); tables.forEach(([k, b], i) => { const p = 12 + 16 * i; dir.write(k, p, 'latin1'); dir.writeUInt32BE(sum(b), p + 4); dir.writeUInt32BE(sfnt, p + 8); dir.writeUInt32BE(b.length, p + 12); sfnt += (b.length + 3) & ~3; });
  const sums = tables.map(t => sum(t[1])); head.writeUInt32BE((0xb1b0afba - sums.reduce((a, b) => (a + b) >>> 0, sum(dir))) >>> 0, 8);
  const top = Buffer.alloc(44 + 20 * n), body = []; let at = top.length; tables.forEach(([k, b], i) => { let z = zlib.deflateSync(b, { level: 9 }); if (z.length >= b.length) z = b; const p = 44 + 20 * i; top.write(k, p, 'latin1'); top.writeUInt32BE(at, p + 4); top.writeUInt32BE(z.length, p + 8); top.writeUInt32BE(b.length, p + 12); top.writeUInt32BE(sums[i], p + 16); const q = Buffer.concat([z, Buffer.alloc((4 - z.length % 4) % 4)]); body.push(q); at += q.length; });
  top.write('wOFF', 0, 'latin1'); top.writeUInt32BE(0x00010000, 4); top.writeUInt32BE(at, 8); top.writeUInt16BE(n, 12); top.writeUInt32BE(sfnt, 16); top.writeUInt16BE(1, 20); return Buffer.concat([top, ...body]);
}
fs.mkdirSync(to, { recursive: true }); for (const [weight, file] of Object.entries(FILES)) { const { tables, letters } = subset(path.join(from, file)), out = woff(tables), f = path.join(to, `poppins-${weight}.woff`); fs.writeFileSync(f, out); console.log(`${path.relative(root, f)}  ${letters} letters  ${(out.length / 1000).toFixed(0)} kB  (${tables.map(t => t[0].trim() + ' ' + t[1].length).join(', ')})`); }
