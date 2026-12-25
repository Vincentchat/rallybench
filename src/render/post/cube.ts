/** Colour tables of other programs (.cube: DaVinci Resolve, Photoshop, Lightroom …). They work on the finished colours of the screen, sRGB in and out. The files lie in public/assets/grade/luts; the F10 menu puts them there. */

export interface Cube { size: number; /** red runs fastest; red, green, blue, 1 as 16 bit floats */ data: Uint16Array }

/** Throws a sentence for people when the file is something else. */
export function parseCube(text: string): Cube {
  let size = 0, lo = [0, 0, 0], hi = [1, 1, 1], n = 0, all: Float32Array | null = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim(); if (!line || line[0] === '#') continue;
    if (/^[A-Z_]/i.test(line)) {
      const [key, ...v] = line.split(/\s+/); if (key === 'LUT_1D_SIZE') throw new Error('This is a 1D table. The game needs a 3D one.');
      if (key === 'LUT_3D_SIZE') { size = Number(v[0]); if (!Number.isInteger(size) || size < 2 || size > 129) throw new Error('The size of the table is not right.'); all = new Float32Array(size ** 3 * 3); } else if (key === 'DOMAIN_MIN') lo = v.map(Number); else if (key === 'DOMAIN_MAX') hi = v.map(Number); continue;
    }
    if (!all) throw new Error('This is not a .cube file with a 3D table.'); const v = line.split(/\s+/).map(Number); if (v.length < 3 || !v.slice(0, 3).every(Number.isFinite)) throw new Error('A line of the table cannot be read.'); if (n < all.length) for (let k = 0; k < 3; k++) all[n + k] = v[k]; n += 3;
  }
  if (!all) throw new Error('This is not a .cube file with a 3D table.'); if (n !== all.length) throw new Error(`The table has ${n / 3} colours instead of ${size ** 3}.`); if ([...lo, ...hi].some((x, i) => Math.abs(x - (i < 3 ? 0 : 1)) > 1e-3)) throw new Error('This table is not made for colours of the screen (its domain is not 0 to 1).');
  const data = new Uint16Array(size ** 3 * 4); for (let i = 0; i < size ** 3; i++) { for (let k = 0; k < 3; k++) data[i * 4 + k] = half(all[i * 3 + k]); data[i * 4 + 3] = 0x3C00; } return { size, data };
}

const F = new Float32Array(1), U = new Uint32Array(F.buffer);
/** 16 bit float; what is smaller than its smallest normal number becomes 0. */
export function half(x: number): number { F[0] = Math.min(65504, Math.max(-65504, x)); const b = U[0], s = b >>> 16 & 0x8000, e = (b >>> 23 & 255) - 112; if (e <= 0) return s; const m = (b & 0x7FFFFF) + 0x1000; return s | (e << 10) + (m >>> 13); }

/** By name: here, on its way, or not to be had. */
const known = new Map<string, Cube | 'wait' | null>();
export const addCube = (name: string, q: Cube) => { known.set(name, q); };
/** The table, or null while it is not there. */
export function cubeOf(name: string, base: string): Cube | null {
  const q = known.get(name); if (q !== undefined) return q === 'wait' ? null : q; known.set(name, 'wait');
  fetch(`${base.replace(/\/$/, '')}/grade/luts/${encodeURIComponent(name)}`).then(r => { if (!r.ok) throw new Error(String(r.status)); return r.text(); }).then(t => { if (known.get(name) === 'wait') known.set(name, parseCube(t)); }).catch(e => { if (known.get(name) === 'wait') known.set(name, null); console.warn(`colour table ${name}:`, String(e)); });
  return null;
}
