/** Finds the logs of the stacks among the triangles of the things beside the road (props.ts), so that new ones can lie exactly where the old ones do. Plain numbers, no graphics card: test/timber.test.ts */

/** Pictures of the old timber in the atlas of props.pack, pixels: x, y, width, height ("islands" of pipeline/stage/make_props.py). */
const ATLAS = 2048, BARK = [8, 8, 288, 1012], BEARER = [2012, 1364, 16, 16], ENDS = [[936, 1860, 160, 160], [1112, 1860, 160, 160], [1288, 1860, 160, 160], [1744, 1876, 160, 160]];
type V3 = [number, number, number];
export interface Log {
  /** middles of its ends, and how thick it is there */ a: V3; b: V3; ra: number; rb: number; /** how far its middle lies beside the straight line */ bend: V3; /** a carrier under the stack: thin, plain brown in the old picture */ bearer: boolean;
  /** where its light is looked up: s, d of both ends; height of the ground */ place: [number, number, number, number]; ground: number;
  /** how much of the sky it sees, 0 .. 255: three rings (first end, middle, second end) of RING directions, then both cuts with RING / 2 each. Direction 0 = side(), then over the top */ sky: Uint8Array;
}
export const RING = 16;
interface Node { lo: readonly number[]; size: readonly number[]; draws: readonly { lod: number; first: number; count: number }[] }

/** What a corner of a thing belongs to: a log, or nothing of the timber. vb = 20 bytes per corner. */
export function timberOf(vb: Uint8Array): (v: number) => '' | 'bark' | 'bearer' | 'end' {
  const V = new Uint16Array(vb.buffer, vb.byteOffset, vb.byteLength >> 1), k = ATLAS / 65535, inside = (x: number, y: number, r: readonly number[]) => x > r[0] - 1 && x < r[0] + r[2] + 1 && y > r[1] - 1 && y < r[1] + r[3] + 1;
  return v => { const x = V[v * 10 + 8] * k, y = V[v * 10 + 9] * k; return V[v * 10 + 3] >> 6 ? '' : inside(x, y, BARK) ? 'bark' : inside(x, y, BEARER) ? 'bearer' : ENDS.some(r => inside(x, y, r)) ? 'end' : ''; };
}
const minus = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], size = (a: V3) => Math.sqrt(dot(a, a)), over = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
/** The two directions square to a log that lies along d: to its side, and up. The same in wgsl/timber.wgsl. */
export function sides(d: V3): [V3, V3] { const l = Math.hypot(d[0], d[1]) || 1, e: V3 = [-d[1] / l, d[0] / l, 0]; return [e, [-d[2] * e[1], d[2] * e[0], d[0] * e[1] - d[1] * e[0]]]; }

/** What is its own in the log with this number: how it is turned (0), its cut (1) and tone (2); then how it is bent, and how flat it is. The same in wgsl/timber.wgsl. */
export function ownNumbers(id: number): { h: V3; w: V3 } { const f = (x: number) => x - Math.floor(x), h: V3 = [f(id * .61803), f(id * .75488 + .3), f(id * .56984 + .7)]; return { h, w: [f(h[1] * 7.13 + .21), f(h[2] * 7.13 + .21), f(h[0] * 7.13 + .21)] }; }
/** How far its axis is off the line at x, to the side and up: log_crook in wgsl/timber.wgsl. */
export function crook(x: number, w: V3): [number, number] { const a = w[0] * 2 * Math.PI, k = 4 * x * (1 - x), p = (.012 + .030 * w[1]) * Math.sin(x * (4.2 + 3.6 * w[2])) * k, q = .010 * Math.sin(x * 11 + w[2] * 6) * k; return [Math.cos(a) * p - Math.sin(a) * q, Math.sin(a) * p + Math.cos(a) * q]; }
/** The crook of every log at STEPS + 1 places, as steps in the world: worked out once, it does not change while they are pushed. */
const STEPS = 40;
function crooks(logs: Log[]): Float64Array[] { return logs.map((l, i) => { const d = minus(l.b, l.a), [e1, e2] = sides(over(d, 1 / size(d))), { w } = ownNumbers(i), o = new Float64Array(STEPS * 3 + 3); for (let k = 0; k <= STEPS; k++) { const c = crook(k / STEPS, w); for (let e = 0; e < 3; e++) o[k * 3 + e] = e1[e] * c[0] + e2[e] * c[1]; } return o; }); }
/** Place of the axis at x, with its bend and crook. */
function axisAt(l: Log, x: number, c: Float64Array): V3 { const k = 4 * x * (1 - x), s = Math.min(Math.floor(x * STEPS), STEPS - 1), f = x * STEPS - s, q = s * 3, at = (i: number) => l.a[i] + (l.b[i] - l.a[i]) * x + l.bend[i] * k + c[q + i] * (1 - f) + c[q + 3 + i] * f; return [at(0), at(1), at(2)]; }

/** Pairs of trunks that can touch, and how deep they are in each other at some places along them (metres, below 0 = room between them). */
function pairsOf(logs: Log[]) { const mid = logs.map(l => over([l.a[0] + l.b[0], l.a[1] + l.b[1], l.a[2] + l.b[2]], .5)), out: [number, number][] = []; for (let i = 0; i < logs.length; i++) for (let j = i + 1; j < logs.length; j++) if (!logs[i].bearer && !logs[j].bearer && size(minus(mid[i], mid[j])) < .62) out.push([i, j]); return out; }
const PLACES = 11;
function touch(logs: Log[], own: Float64Array[], i: number, j: number, k: number) {
  const A = logs[i], B = logs[j], x = k / (PLACES - 1), p = axisAt(A, x, own[i]), d = minus(B.b, B.a), t = dot(minus(p, B.a), d) / dot(d, d); if (t < 0 || t > 1) return null; const n = minus(p, axisAt(B, t, own[j])), l = size(n) || 1e-6; return { x, t, n: over(n, 1 / l), deep: A.ra + (A.rb - A.ra) * x + B.ra + (B.rb - B.ra) * t - l };
}
/** How deep logs are in each other, one number for every pair that touches: for the test. */
export function depths(logs: Log[]): number[] { const own = crooks(logs); return pairsOf(logs).map(([i, j]) => { let m = -1; for (let k = 0; k < PLACES; k++) m = Math.max(m, touch(logs, own, i, j, k)?.deep ?? -1, touch(logs, own, j, i, k)?.deep ?? -1); return m; }).filter(m => m > -.05); }

/** Logs as they grow: each sticks out of the stack a little more or less and gets thinner to one end. Then they push each other to the side, up, or straighter until none lies in another one; what is left is taken off their thickness. The place in the list is the number of a log. The first models already lay up to 10 cm in each other. */
export function settle(from: Log[]): Log[] {
  const logs = from.map((l, i): Log => { if (l.bearer) return { ...l }; const d = minus(l.b, l.a), k = (ownNumbers(i).w[0] - .5) * .22 / size(d), s = over(d, k), t = l.rb > l.ra ? .035 : -.035; return { ...l, a: [l.a[0] + s[0], l.a[1] + s[1], l.a[2] + s[2]], b: [l.b[0] + s[0], l.b[1] + s[1], l.b[2] + s[2]], bend: [...l.bend], ra: l.ra * (1 - t), rb: l.rb * (1 + t) }; });
  const own = crooks(logs), low = logs.map(l => [l.a[2], l.b[2], l.bend[2] - .01]), pairs = pairsOf(logs);
  const push = (q: number, x: number, n: V3, much: number) => { const l = logs[q], m = 4 * x * (1 - x); for (let i = 0; i < 3; i++) { const v = n[i] * much; l.a[i] += v * (1 - x); l.b[i] += v * x; l.bend[i] += v * m * .5; } l.a[2] = Math.max(l.a[2], low[q][0]); l.b[2] = Math.max(l.b[2], low[q][1]); l.bend[2] = Math.max(l.bend[2], low[q][2]); };
  // from both logs of a pair, because the ends do not lie side by side; pairs with room between them are looked at again only every sixth round
  const both = pairs.flatMap(([i, j]) => [[i, j], [j, i]]), rest = new Uint8Array(both.length), f = (x: number) => (1 - x) ** 2 + x ** 2 + (4 * x * (1 - x)) ** 2 * .5;
  for (let round = 0; round < 60; round++) { let deep = 0; both.forEach(([i, j], p) => { if (rest[p]) { rest[p]--; return; } let m = -1; for (let k = 0; k < PLACES; k++) { const c = touch(logs, own, i, j, k); if (!c) continue; m = Math.max(m, c.deep); if (c.deep < .002) continue; push(i, c.x, c.n, c.deep * .5 / f(c.x)); push(j, c.t, c.n, -c.deep * .5 / f(c.t)); } deep = Math.max(deep, m); if (m < -.03) rest[p] = 5; }); if (deep < .006) break; }
  for (let round = 0; round < 6; round++) for (const [i, j] of both) for (let k = 0; k < PLACES; k++) { const c = touch(logs, own, i, j, k); if (!c || c.deep < .008) continue; for (const q of [i, j]) { const l = logs[q], s = Math.max(1 - c.deep * .5 / Math.min(l.ra, l.rb), .9); l.ra = Math.max(l.ra * s, from[q].ra * .72); l.rb = Math.max(l.rb * s, from[q].rb * .72); } }
  return logs;
}

/** All logs, by stretch of the road. at = 8 bytes per corner: s, d, height. */
export function readLogs(vb: Uint8Array, at: Uint8Array, ib: Uint32Array, nodes: readonly Node[]): Log[][] {
  const V = new Uint16Array(vb.buffer, vb.byteOffset, vb.byteLength >> 1), W = new Int16Array(at.buffer, at.byteOffset, at.byteLength >> 1), kind = timberOf(vb);
  return nodes.map(N => {
    // what hangs together: a bark, a carrier, or a cut
    const up = new Map<number, number>(), root = (x: number) => { while (up.get(x) !== x) { const y = up.get(x)!; up.set(x, up.get(y)!); x = y; } return x; };
    for (const q of N.draws) if (!q.lod) for (let i = q.first; i < q.first + q.count; i += 3) { if (!kind(ib[i])) continue; for (let e = 0; e < 3; e++) if (!up.has(ib[i + e])) up.set(ib[i + e], ib[i + e]); const a = root(ib[i]); up.set(root(ib[i + 1]), a); up.set(root(ib[i + 2]), a); }
    const groups = new Map<number, number[]>(); for (const v of up.keys()) { const r = root(v), g = groups.get(r); if (g) g.push(v); else groups.set(r, [v]); }
    const spot = (v: number): V3 => [0, 1, 2].map(k => N.lo[k] + V[v * 10 + k] / 65535 * N.size[k]) as V3, mean = (l: number[]): V3 => { const s: V3 = [0, 0, 0]; for (const v of l) { const p = spot(v); s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; } return over(s, 1 / l.length); }, light = (v: number) => (V[v * 10 + 3] & 63) / 63 * 255;
    const logs: Log[] = [], cuts: { mid: V3; of: number[] }[] = [];
    for (const g of groups.values()) {
      // along it: from the corner farthest from any other to the one farthest from that
      const P = g.map(spot), far = (from: V3) => P.reduce((b, p) => size(minus(p, from)) > size(minus(b, from)) ? p : b, P[0]), p0 = far(P[0]), p1 = far(p0); let d = minus(p1, p0); const l = size(d); if (l < 1) { cuts.push({ mid: mean(g), of: g }); continue; } d = over(d, 1 / l);
      const along = P.map(p => dot(minus(p, p0), d) / l), row = (lo: number, hi: number) => g.filter((_, i) => along[i] >= lo && along[i] <= hi), A = row(-1, .25), M = row(.25, .75), B = row(.75, 2), a = mean(A), b = mean(B), axis = over(minus(b, a), 1 / size(minus(b, a))), thick = (r: number[], c: V3) => { let s = 0; for (const v of r) { const o = minus(spot(v), c); s += size(minus(o, over(axis, dot(o, axis)))); } return s / r.length; };
      const [e1, e2] = sides(axis), sky = new Uint8Array(RING * 4), round = (r: number[], c: V3, n: number, o: number) => { const s = new Float32Array(n), w = new Float32Array(n); for (const v of r) { const q = minus(spot(v), c), x = dot(q, e1), y = dot(q, e2); if (x * x + y * y < 1e-4) continue; const t = ((Math.atan2(y, x) / (2 * Math.PI) + 1) * n) % n, i = Math.floor(t), f = t - i, m = light(v); s[i % n] += m * (1 - f); w[i % n] += 1 - f; s[(i + 1) % n] += m * f; w[(i + 1) % n] += f; } const all = r.reduce((q, v) => q + light(v), 0) / Math.max(r.length, 1); for (let i = 0; i < n; i++) sky[o + i] = w[i] > .05 ? s[i] / w[i] : all; };
      const middle = M.length ? mean(M) : over([a[0] + b[0], a[1] + b[1], a[2] + b[2]], .5), sd = (r: number[]) => { let s = 0, q = 0, z = 0; for (const v of r) { s += W[v * 4] * .05; q += W[v * 4 + 1] * .005; z += spot(v)[2] - W[v * 4 + 2] * .01; } return [s / r.length, q / r.length, z / r.length]; }, pa = sd(A), pb = sd(B);
      round(A, a, RING, 0); round(M.length ? M : [...A, ...B], middle, RING, RING); round(B, b, RING, RING * 2); if (!M.length) for (let i = 0; i < RING; i++) sky[RING + i] = (sky[i] + sky[RING * 2 + i]) / 2;
      logs.push({ a, b, ra: thick(A, a), rb: thick(B, b), bend: M.length ? minus(middle, over([a[0] + b[0], a[1] + b[1], a[2] + b[2]], .5)) : [0, 0, 0], bearer: kind(g[0]) === 'bearer', place: [pa[0], pa[1], pb[0], pb[1]], ground: (pa[2] + pb[2]) / 2, sky });
    }
    // every cut to the end of a log it lies at
    for (const c of cuts) {
      let best = 1e9, who: Log | null = null, end = 0; for (const l of logs) for (const e of [0, 1]) { const d = size(minus(c.mid, e ? l.b : l.a)); if (d < best) { best = d; who = l; end = e; } } if (!who || best > .1) continue;
      const m = who, c0 = end ? m.b : m.a, [e1, e2] = sides(over(minus(m.b, m.a), 1 / size(minus(m.b, m.a)))), n = RING / 2, s = new Float32Array(n), w = new Float32Array(n); let sum = 0; for (const v of c.of) { const q = minus(spot(v), c0), x = dot(q, e1), y = dot(q, e2); sum += light(v); if (x * x + y * y < 1e-4) continue; const t = ((Math.atan2(y, x) / (2 * Math.PI) + 1) * n) % n, i = Math.round(t) % n; s[i] += light(v); w[i]++; } for (let i = 0; i < n; i++) m.sky[RING * 3 + end * n + i] = w[i] ? s[i] / w[i] : sum / c.of.length;
    }
    return logs;
  });
}

/** The logs of a stage as the graphics card gets them: FLOATS numbers for each (struct Log in wgsl/timber.wgsl), stretch by stretch, and in a stretch shape by shape. counts = how many a stretch has. */
export interface Lay { counts: number[]; data: Float32Array }
export const FLOATS = 32, /** shapes of logs in near.pack */ SHAPES = 5;
export function lay(nodes: Log[][]): Lay {
  const all = settle(nodes.flatMap(logs => Array.from({ length: SHAPES }, (_, w) => logs.filter((_, i) => i % SHAPES === w)).flat())), data = new Float32Array(all.length * FLOATS), bytes = new Uint8Array(data.buffer);
  all.forEach((l, i) => { data.set([...l.a, l.ra, ...l.b, l.rb, ...l.bend, l.ground, ...l.place], i * FLOATS); bytes.set(l.sky, (i * FLOATS + 16) * 4); }); return { counts: nodes.map(l => l.length), data };
}

// ---- logs.bin: all this is worked out once (pipeline/builder/logs.mjs), for the road as it is and for the wide road of the races. Another VERSION when something above changes; a file that does not fit is not used
const MAGIC = 0x53474f4c, VERSION = 1;
/** Fingerprint of the triangles the logs were read from. */
export function keyOf(vb: Uint8Array): number { const w = new Uint32Array(vb.buffer, vb.byteOffset, vb.byteLength >> 2); let h = 2166136261; for (let i = 0; i < w.length; i++) h = Math.imul(h ^ w[i], 16777619); return (h ^ vb.byteLength) >>> 0; }
export function packLays(all: { key: number; lay: Lay }[]): Uint8Array {
  const out: Uint8Array[] = [new Uint8Array(new Uint32Array([MAGIC, VERSION, all.length]).buffer)]; for (const { key, lay: l } of all) out.push(new Uint8Array(new Uint32Array([key, l.counts.length, l.data.length, ...l.counts]).buffer), new Uint8Array(l.data.buffer as ArrayBuffer, l.data.byteOffset, l.data.byteLength));
  const b = new Uint8Array(out.reduce((n, x) => n + x.length, 0)); let o = 0; for (const x of out) { b.set(x, o); o += x.length; } return b;
}
export function findLay(file: Uint8Array | null, key: number): Lay | null {
  if (!file || file.length < 12 || file.length % 4) return null; const b = file.slice().buffer as ArrayBuffer, u = new Uint32Array(b); if (u[0] !== MAGIC || u[1] !== VERSION) return null;
  for (let k = 0, o = 3; k < u[2]; k++) { const nodes = u[o + 1], n = u[o + 2]; if (u[o] === key) return { counts: [...u.subarray(o + 3, o + 3 + nodes)], data: new Float32Array(b, (o + 3 + nodes) * 4, n) }; o += 3 + nodes + n; } return null;
}
