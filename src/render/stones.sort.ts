/** Which triangles of the things beside the road belong to the first stones (stones.ts). Plain numbers, no graphics card: test/stones.test.ts */

interface Range { first: number; count: number; /** without the first stones */ rest?: number }
/** Puts the triangles of the first stones at the end of every range, so that they can be left out, and says which stones a stretch of the road has. vb, at, ib = data of props.ts (vertices of 20 and 8 bytes). */
export function sortStones(vb: Uint8Array, at: Uint8Array, ib: Uint32Array, nodes: readonly { draws: Range[] }[], stone: readonly boolean[]) {
  const V = new Uint16Array(vb.buffer, vb.byteOffset, vb.byteLength >> 1), W = new Int16Array(at.buffer, at.byteOffset, at.byteLength >> 1), of = nodes.map(() => new Set<number>()), light = new Map<number, [number, number]>();
  nodes.forEach((n, k) => { for (const q of n.draws) {
    const end = q.first + q.count, other: number[] = [], own: number[] = []; for (let i = q.first; i < end; i += 3) { const v = ib[i], id = (V[v * 10 + 3] >> 6) - 1, mine = id >= 0 && stone[id]; (mine ? own : other).push(ib[i], ib[i + 1], ib[i + 2]); if (mine) { of[k].add(id); if (!light.has(id)) light.set(id, [W[v * 4] * .05, W[v * 4 + 1] * .005]); } }
    q.rest = other.length; if (own.length) { ib.set(other, q.first); ib.set(own, q.first + other.length); }
  } }); return { of: of.map(s => [...s]), light };
}
