/**
 * Contact shadows: the groups of lines (src/render/near.lines.ts) have to reach every pixel of the picture, wherever the sun stands, and hardly any of them more often than once. The arithmetic here is that of contact() in near.wgsl.
 *   node test/near.test.ts
 */
// @ts-nocheck – runs in Node, and the project does without the types of Node
import { lines, sunInPicture, WAVE } from '../src/render/near.lines.ts';

let bad = 0; const check = (ok: boolean, what: string, more = '') => { if (!ok) bad++; console.log(ok ? 'ok   ' : 'WRONG', what, more); }, floor = Math.floor;
function covered(x: number, y: number, w: number, W: number, H: number) {
  const seen = new Uint8Array(W * H), list = lines(x, y, W, H), mx = floor(x) + .5, my = floor(y) + .5, px = x - mx, py = y - my;
  for (const { groups, offset } of list) for (let gz = 0; gz < groups[2]; gz++) for (let gy = 0; gy < groups[1]; gy++) for (let gx = 0; gx < groups[0]; gx++) {
    let qx = gy * WAVE + offset[0], qy = gz * WAVE + offset[1]; const sx = Math.sign(qx), sy = Math.sign(qy), flat = Math.abs(qx + sy) < Math.abs(qy - sx); if (flat) qx += sy * gx; else qy -= sx * gx;
    const wide = Math.abs(qx) > Math.abs(qy), main = wide ? qx : qy, frac = (wide ? px : py) * (main > 0 ? -1 : 1), from = Math.abs(main), ax = qx + mx, ay = qy + my, k = (from - WAVE + frac) / (from + frac), bx = x + (ax - x) * k, by = y + (ay - y) * k;
    for (let t = 0; t < WAVE; t++) { const n = (w > 0 ? t : 63 - t) / WAVE, X = floor(ax + (bx - ax) * n), Y = floor(ay + (by - ay) * n); if (X >= 0 && Y >= 0 && X < W && Y < H) seen[Y * W + X]++; }
  }
  return { list, never: seen.reduce((n, v) => n + +(v === 0), 0), more: seen.reduce((n, v) => n + Math.max(v - 1, 0), 0) / (W * H) };
}

const W = 960, H = 540;
for (const [name, x, y] of [['in the picture', 400.3, 190.7], ['in a corner', 3.2, 2.6], ['above it', 520.4, -600.2], ['far to the left', -4800.6, 40.1], ['far to the right and up', 6100.2, -1700.4], ['below it', 200.8, 1800.3], ['nearly at a right angle to the view', 90000.5, -60000.25]] as const)
  for (const w of [1, -1]) { const q = covered(x, y, w, W, H); check(q.list.length > 0 && q.list.length <= 8 && q.never <= 1 /* the sun itself */ && q.more < .2, `the sun ${name}, ${w > 0 ? 'in front of' : 'behind'} the camera`, `${q.list.length} dispatches, ${q.never} pixels never reached, ${(q.more * 100).toFixed(1)} % of the work done twice`); }

// a camera that looks north without a turn: x right, y forward, z up, reversed depth without an end
const near = .08, tan = 1, m = [1 / tan, 0, 0, 0, 0, 0, 0, 1, 0, 1 / tan, 0, 0, 0, 0, near, 0], at = (x: number, y: number, z: number) => sunInPicture(m, [x, y, z], 100, 100).map(v => +v.toFixed(3)).join(' ');
check(at(0, 1, 0) === '50 50 0 1', 'the sun straight ahead stands in the middle', at(0, 1, 0)); check(at(.5, 1, .5) === '75 25 0 1', 'to the right and up', at(.5, 1, .5)); check(at(0, -1, 0).endsWith('-1'), 'behind the camera', at(0, -1, 0));
console.log(bad ? `${bad} wrong` : 'all right'); process.exitCode = bad ? 1 : 0;
