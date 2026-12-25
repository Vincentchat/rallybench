/** Which triangles of the things beside the road belong to the first stones (stones.ts) and to the first logs of the stacks (timber.ts). Plain numbers, no graphics card: test/stones.test.ts, test/timber.test.ts */

interface Range { first: number; count: number; /** neither stones nor logs: these come first */ rest?: number; /** after them the logs, at the end the stones */ logs?: number }
/** Puts the triangles of the first logs and then those of the first stones at the end of every range, so that they can be left out, and says which stones a stretch of the road has. vb, at, ib = data of props.ts (vertices of 20 and 8 bytes). */
export function sortStones(vb: Uint8Array, at: Uint8Array, ib: Uint32Array, nodes: readonly { draws: Range[] }[], stone: readonly boolean[], isLog: (v: number) => boolean = () => false) {
  const V = new Uint16Array(vb.buffer, vb.byteOffset, vb.byteLength >> 1), W = new Int16Array(at.buffer, at.byteOffset, at.byteLength >> 1), of = nodes.map(() => new Set<number>()), light = new Map<number, [number, number]>();
  nodes.forEach((n, k) => { for (const q of n.draws) {
    const end = q.first + q.count, other: number[] = [], timber: number[] = [], own: number[] = []; for (let i = q.first; i < end; i += 3) { const v = ib[i], id = (V[v * 10 + 3] >> 6) - 1, mine = id >= 0 && stone[id]; (mine ? own : isLog(v) ? timber : other).push(ib[i], ib[i + 1], ib[i + 2]); if (mine) { of[k].add(id); if (!light.has(id)) light.set(id, [W[v * 4] * .05, W[v * 4 + 1] * .005]); } }
    q.rest = other.length; q.logs = timber.length; if (own.length || timber.length) { ib.set(other, q.first); ib.set(timber, q.first + other.length); ib.set(own, q.first + other.length + timber.length); }
  } }); return { of: of.map(s => [...s]), light };
}
