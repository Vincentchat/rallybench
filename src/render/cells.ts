/**
 * The cells of one class of plants: circles on the ground, each with a stretch of the list of plants. Which stretches does a view need?
 *
 * There are twenty thousand cells on a mountain and up to twenty views in a picture, so twelve cells that follow each other also have one circle around them all: what does not see that one sees none of the twelve.
 * The answer is the same as if every cell were asked (test/cells.test.ts).
 */
export interface Cell { first: number; count: number; x: number; y: number; r: number }
/** What a view sees, from above: direction (unit vector) and half the angle. */
export interface Cone { x: number; y: number; cos: number; sin: number }

const GROUP = 12;

/** Does anything of a circle at (dx, dy) from the eye, radius r, lie in the cone and nearer than far? No Math.hypot here, it makes garbage. */
function sees(dx: number, dy: number, r: number, far: number, cone: Cone | null): boolean {
  const dist = Math.sqrt(dx * dx + dy * dy); if (dist - r >= far) return false; if (!cone || dist <= r) return true;
  /* angle to the axis - angle of the circle > half cone ? */
  const a = (dx * cone.x + dy * cone.y) / dist, b = Math.sqrt(Math.max(0, 1 - a * a)), sr = r / dist, cr = Math.sqrt(1 - sr * sr); return a * cr + b * sr >= cone.cos || a >= cr;
}

export class Cells {
  /** x, y, radius of every cell, and of every group with a centimetre to spare */
  private at: Float64Array; private around: Float64Array; private first: Uint32Array; private count: Uint32Array; private sum: Uint32Array;

  constructor(list: readonly Cell[]) {
    const n = list.length, G = Math.ceil(n / GROUP); this.at = new Float64Array(n * 3); this.around = new Float64Array(G * 3); this.first = new Uint32Array(n); this.count = new Uint32Array(n); this.sum = new Uint32Array(G);
    list.forEach((q, i) => { this.at.set([q.x, q.y, q.r], i * 3); this.first[i] = q.first; this.count[i] = q.count; this.sum[i / GROUP | 0] += q.count; });
    for (let g = 0; g < G; g++) {
      const some = list.slice(g * GROUP, (g + 1) * GROUP).filter(q => q.count > 0); if (!some.length) continue; const min = (f: (q: Cell) => number) => Math.min(...some.map(f)), max = (f: (q: Cell) => number) => Math.max(...some.map(f));
      const x = (min(q => q.x - q.r) + max(q => q.x + q.r)) / 2, y = (min(q => q.y - q.r) + max(q => q.y + q.r)) / 2; this.around.set([x, y, max(q => Math.hypot(q.x - x, q.y - y) + q.r) + .01], g * 3);
    }
  }

  /** Tells `add` the stretches of the list that a view at (cx, cy) needs. Two of them become one when there are no more than `gap` plants between them. */
  seen(cx: number, cy: number, far: number, cone: Cone | null, gap: number, add: (first: number, end: number) => void) {
    const { at, around, first, count, sum } = this, n = count.length; let from = -1, end = -1, hidden = 0;
    for (let g = 0; g < sum.length; g++) {
      if (!sum[g]) continue;
      if (!sees(around[g * 3] - cx, around[g * 3 + 1] - cy, around[g * 3 + 2], far, cone)) { hidden += sum[g]; if (from >= 0 && hidden > gap) { add(from, end); from = -1; } continue; }
      for (let i = g * GROUP, to = Math.min(n, i + GROUP); i < to; i++) {
        const k = count[i]; if (!k) continue;
        if (sees(at[i * 3] - cx, at[i * 3 + 1] - cy, at[i * 3 + 2], far, cone)) { if (from < 0) from = first[i]; end = first[i] + k; hidden = 0; } else { hidden += k; if (from >= 0 && hidden > gap) { add(from, end); from = -1; } }
      }
    }
    if (from >= 0) add(from, end);
  }
}
