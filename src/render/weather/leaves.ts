/** Every leaf flutters for itself (flap() in bend.wgsl). For that each corner has to know which leaf it belongs to and how far it is from the stalk. The models do not say so, but every leaf is a piece of its own, and leaves use no picture: the two numbers for a place in it are free. Here they are filled in once, when the shapes are loaded: a number of the leaf above 0 up to 1, and metres from its stalk. 0, 0 = no leaf, a stem.
 *  Plain TypeScript, no DOM. */

interface Part { mat: string; first: number; count: number }
interface Shape { kind: string; lo: number[]; size: number[]; lods: { parts: Part[] }[] }
/** Grass, ferns and moss are not here: their blades and fronds move as a whole. */
const LEAFY = new Set(['spruce_edge', 'spruce_deep', 'young_spruce', 'pine', 'birch', 'small_birch', 'rowan', 'shrub', 'sapling', 'heather', 'blueberry', 'lingonberry']);
/** Bytes of a vertex; light comes through leaves, not through stems (0 ... 255); longer than this, m, is a bough drawn with a few triangles. */
const STRIDE = 20, THIN = 8, LONGEST = .35;

/** A number from 0 to 1 with 16 bits, as the graphics card reads it. */
export function half(x: number): number { if (x < 2 ** -14) return Math.round(x * 2 ** 24); const e = Math.min(Math.floor(Math.log2(x)), 15); return (e + 15) * 1024 + Math.round((x / 2 ** e - 1) * 1024); }

/** Fills in the free numbers of all leaves. → how many leaves there are */
export async function stalks(vb: Uint8Array, ib: Uint32Array, shapes: Shape[], breathe: () => Promise<unknown> = async () => {}): Promise<number> {
  const n = vb.byteLength / STRIDE, word = new Uint16Array(vb.buffer, vb.byteOffset, vb.byteLength >> 1), up = new Int32Array(n), next = new Int32Array(n), W = STRIDE / 2, find = (x: number) => { while (up[x] !== x) x = up[x] = up[up[x]]; return x; }; let leaves = 0;
  for (const m of shapes) { if (!LEAFY.has(m.kind)) continue; await breathe();
    const [sx, sy, sz] = m.size.map(s => s / 65535), [lx, ly] = m.lo; for (const l of m.lods) for (const p of l.parts) { if (p.mat !== 'leaf') continue; const end = p.first + p.count;
      for (let i = p.first; i < end; i++) up[ib[i]] = -1; const corners: number[] = []; for (let i = p.first; i < end; i++) { const v = ib[i]; if (up[v] < 0) { up[v] = v; next[v] = -1; corners.push(v); } }
      for (let i = p.first; i < end; i += 3) { const a = find(ib[i]), b = find(ib[i + 1]); if (a !== b) up[b] = a; const c = find(ib[i + 2]); if (a !== c) up[c] = a; }
      const heads: number[] = []; for (const v of corners) { const r = find(v); if (r === v) heads.push(v); else { next[v] = next[r]; next[r] = v; } }
      for (const r of heads) {
        // the two corners farthest from each other are stalk and tip; the stalk is the one nearer to the trunk, or the upper one, for twigs hang
        const all: number[] = []; for (let v = r; v >= 0; v = next[v]) all.push(v); let far = 0, a = r, b = r; if (all.length <= 24 && vb[r * STRIDE + 11] >= THIN) for (let i = 0; i < all.length; i++) for (let k = i + 1; k < all.length; k++) { const u = all[i] * W, v = all[k] * W, x = (word[u] - word[v]) * sx, y = (word[u + 1] - word[v + 1]) * sy, z = (word[u + 2] - word[v + 2]) * sz, q = x * x + y * y + z * z; if (q > far) { far = q; a = all[i]; b = all[k]; } }
        const long = Math.sqrt(far), leaf = long > 0 && long <= LONGEST; if (!leaf) { for (const v of all) word[v * W + 8] = word[v * W + 9] = 0; continue; }
        const out = (v: number) => Math.hypot(lx + word[v * W] * sx, ly + word[v * W + 1] * sy) - .5 * word[v * W + 2] * sz; if (out(b) < out(a)) [a, b] = [b, a]; const own = half((1 + (Math.imul(++leaves, 0x9E3779B1) >>> 22)) / 1024), A = a * W, B = b * W, ax = (word[B] - word[A]) * sx, ay = (word[B + 1] - word[A + 1]) * sy, az = (word[B + 2] - word[A + 2]) * sz;
        for (const v of all) { const k = v * W, d = ((word[k] - word[A]) * sx * ax + (word[k + 1] - word[A + 1]) * sy * ay + (word[k + 2] - word[A + 2]) * sz * az) / long; word[k + 8] = own; word[k + 9] = half(Math.max(d, 0)); }
      }
    }
  }
  return leaves;
}
