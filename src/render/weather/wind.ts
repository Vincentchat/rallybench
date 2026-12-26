/** The new wind (docs/weather.md, step 6), the part of the processor: how far the air has come, how strong it blows at a place.
 *
 *  Gusts are places, not a beat. A pattern of strong and weak air lies over the land and moves on with the wind; plants, rain, dust and sound read the same one. The graphics card gets it as a picture of 512 x 512 m that repeats itself (gusts.wgsl, made anew for every picture), the processor works out single places with the same formulas (at()).
 *  The way of the wind is added up here, picture by picture. Speed times time would jump whenever the speed changes.
 *
 *  Numbers for the strength of gusts are those of DreamP (packages/world/wind). Plain TypeScript, no DOM. */
import type { Wind } from './tuned';

/** Metres until the pattern begins anew. */
export const TILE = 512;
/** Mean speed -> strongest gust as a multiple of it, and unrest of the air between the gusts. */
const MEASURED = [[0, 1.8, .3], [1, 1.8, .3], [5, 1.4, .16], [10, 1.5, .18], [22, 1.75, .24], [30, 1.8, .26]] as const;
/** Things go down with a gust at once and get up slowly: the strongest of the air now and a few moments ago, each a little weaker. Seconds, weights. */
export const PAST = [0, .3, .7, 1.2, 1.9] as const, LEFT = [1, .86, .66, .44, .22] as const;
/** Trees are too heavy to follow at once: the mean of some moments. Seconds, shares. */
const SLOW = [0, .6, 1.2, 1.8, 2.5, 3.2] as const, HEAVY = [.08, .20, .27, .23, .14, .08] as const;
/** The pattern changes its shape while it travels: seconds for a new one. The small unrest: cells over the tile, seconds. */
const LIFE = 11, SMALL = 24, SHORT = 2.1;
/** How much of the wind above the trees arrives where the car, rain and dust are. */
export const BELOW = .55;
/** Seconds until "One gust now" arrives, its share above the usual gusts. */
const ARRIVES = 1.2, STRONGER = 1.12;

const hash = (x: number, y: number, z: number) => { let h = (x + Math.imul(y, 0x9E3779B1) + Math.imul(z, 0x85EBCA6B)) | 0; h = Math.imul(h ^ (h >>> 16), 0x21F0AAAD); h = Math.imul(h ^ (h >>> 15), 0x735A2D97); return ((h ^ (h >>> 15)) >>> 0) / 4294967295; };
const ease = (x: number) => x * x * (3 - 2 * x), mod = (x: number, n: number) => ((x % n) + n) % n, step = (a: number, b: number, x: number) => ease(Math.min(Math.max((x - a) / (b - a), 0), 1));
/** Smooth noise 0 … 1 that repeats after n cells in x and y. The same as cells() in gusts.wgsl. */
export function cells(x: number, y: number, z: number, n: number, seed: number): number {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), u = ease(x - X), v = ease(y - Y), w = ease(z - Z), x0 = mod(X, n), x1 = mod(X + 1, n), y0 = mod(Y, n) + seed * 64, y1 = mod(Y + 1, n) + seed * 64;
  const flat = (q: number) => { const a = hash(x0, y0, q), b = hash(x1, y0, q), c = hash(x0, y1, q), d = hash(x1, y1, q); return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v; }; return flat(Z) * (1 - w) + flat(Z + 1) * w;
}
/** How often the noise of the gusts lies above a number: 41 steps from always to never. Counted once. */
let levels: number[] | null = null;
function above(share: number): number {
  if (!levels) { const v: number[] = []; for (let i = 0; i < 5000; i++) v.push(pattern(hash(i, 1, 9) * 64, hash(i, 2, 9) * 64, hash(i, 3, 9) * 64, 32)); v.sort((a, b) => b - a); levels = Array.from({ length: 41 }, (_, k) => v[Math.min(v.length - 1, Math.round(k / 40 * v.length))]); }
  const x = Math.min(Math.max(share, 0), 1) * 40, i = Math.min(39, Math.floor(x)); return levels[i] + (levels[i + 1] - levels[i]) * (x - i);
}
const pattern = (x: number, y: number, z: number, n: number) => .62 * cells(x, y, z, n, 1) + .38 * cells(x * 2.5, y * 2.5, z * 1.7, Math.round(n * 2.5), 2);

/** What the wind does in one picture, ready for the graphics card. */
export interface Air {
  /** the last four rows of the uniforms of the frame (frame.wgsl): air, gale, beat, fell */ readonly frame: Float32Array;
  /** the numbers of gusts.wgsl */ readonly field: Float32Array;
  /** what it does to the water on the ground, 1 = as made (src/rain/windy.wgsl) */ readonly water: number;
}

export class Gale implements Air {
  readonly frame = new Float32Array(16); readonly field = new Float32Array(32);
  /** unit vector of the wind; its speed at the camera, m/s, near the ground, and the share that a gust has in it, 0 … 1 */ dx = 1; dy = 0; here = 0; gust = 0; water = 1;
  /** how far the air has come, inside of the tile; the same for rain, which has no tile */ private way = [0, 0]; private fell = [0, 0]; private last = NaN;
  /** two clocks: whole trees and branches have a beat of their own whatever the wind does, leaves and blades tremble faster in more wind; a third one for the shape of the gusts */ private swing = 0; private flutter = 0; private shape = 0;
  /** "One gust now": seconds since the button, and where the camera was */ private called = -1; private from = [0, 0];
  private asked = false;

  /** A gust that arrives at the camera in a moment. */
  blow() { this.asked = true; }

  /** A new picture at `time` seconds, seen from x, y. Nothing moves when no time has gone by. */
  step(time: number, w: Wind, x: number, y: number): this {
    const dt = Math.min(Math.max(time - this.last, 0), .1) || 0, V = w.speed, a = w.to * Math.PI / 180, f = this.field, o = this.frame; this.last = time; this.water = w.water; this.dx = Math.sin(a); this.dy = Math.cos(a);
    let k = 1; while (k < MEASURED.length - 1 && MEASURED[k][0] < V) k++; const lo = MEASURED[k - 1], hi = MEASURED[k], t = Math.min(Math.max((V - lo[0]) / (hi[0] - lo[0]), 0), 1), G = 1 + (lo[1] + (hi[1] - lo[1]) * t - 1) * 1.2 * w.gusts, rough = (lo[2] + (hi[2] - lo[2]) * t) * Math.min(w.gusts, 1.5);
    // a gust and the pause behind it are two cells of the pattern; the share of the gusts in it follows. The air between the gusts is weaker, or the mean would be higher than the slider says; a good deal weaker than that needs, for between two gusts a wood comes to rest. In a gale gusts are longer
    const long = w.length * Math.max(1, V / 13), pause = Math.max(V, 1) * w.pause, n = Math.min(Math.max(2 * Math.round(TILE / (long + pause)), 4), 24) /* even: the finer part has 2.5 times as many, and only whole cells meet at the end of the tile */, share = Math.min(Math.max(long / (long + pause), .12), .6), lull = Math.min(Math.max(1 - 1.6 * (1 - (1 - G * share) / (1 - share)), .2), 1), edge = above(share);
    f.set([this.way[0], this.way[1], this.shape, this.called], 4);
    this.way[0] = mod(this.way[0] + this.dx * V * dt, TILE); this.way[1] = mod(this.way[1] + this.dy * V * dt, TILE); this.shape += dt; o[9] = this.swing; o[11] = this.flutter; this.swing += dt; this.flutter += dt * (.6 + .045 * Math.min(V, 24));
    if (this.asked) { this.asked = false; this.called = 0; this.from = [x, y]; f[7] = -1; } else if (this.called >= 0) { this.called += dt; if (this.called * Math.max(V, 5) > long + TILE) this.called = -1; }
    f.set([this.way[0], this.way[1], this.shape, this.called], 0); f.set([this.dx, this.dy, V, n, G, lull, edge, rough, this.from[0], this.from[1], long, ARRIVES, x, y, STRONGER, 0], 8);
    const v = this.at(x, y); this.here = v * BELOW; this.gust = Math.min(Math.max((v / Math.max(V, .1) - lull) / Math.max(G - lull, .05), 0), 1); this.fell[0] = (this.fell[0] + this.dx * this.here * dt) % 4096; this.fell[1] = (this.fell[1] + this.dy * this.here * dt) % 4096;
    o[0] = this.dx; o[1] = this.dy; o[2] = V; o[3] = 1; o[4] = w.lean; o[5] = w.trees; o[6] = w.branches; o[7] = w.leaves; o[8] = this.swing; o[10] = this.flutter; o[12] = this.fell[0]; o[13] = this.fell[1]; o[14] = this.here; o[15] = this.gust; return this;
  }

  /** Speed above the plants at a place, m/s, as light things feel it: gusts() in gusts.wgsl. */
  at(x: number, y: number): number {
    const f = this.field, V = f[10], n = f[11], G = f[12], lull = f[13], edge = f[14], k = n / TILE; let g = 0;
    for (let i = 0; i < PAST.length; i++) { const b = V * PAST[i], p = pattern((x - f[0] + this.dx * b) * k, (y - f[1] + this.dy * b) * k, (f[2] - PAST[i]) / LIFE, n); g = Math.max(g, LEFT[i] * step(edge - .07, edge + .07, p)); }
    const small = cells((x - f[0]) * SMALL / TILE, (y - f[1]) * SMALL / TILE, f[2] / SHORT, SMALL, 3) - .5; let q = lull + (G - lull) * g + f[15] * 2.2 * small;
    if (f[3] >= 0) { const s = (x - f[16]) * this.dx + (y - f[17]) * this.dy, v = Math.max(V, 5), head = (f[3] - ARRIVES) * v; q = Math.max(q, G * STRONGER * (1 - step(head - 5, head, s)) * step(head - f[18] - 14, head - f[18], s)); }
    return V * Math.max(q, .05);
  }
}
/** How much a wind lifts and carries away, 0 … 1; v = its speed at this moment, m/s, 10 m above the ground. Up to 4 nothing, 8 m/s .09, 12 m/s .25, 16 m/s .46, a gust of a gale (24) everything: after the scale of Beaufort, where loose leaves begin to fly at 5 to 8 m/s and twigs break from 17 on. */
export const lifts = (v: number) => Math.min(Math.max((v - 4) / 20, 0), 1) ** 1.5;
/** Numbers that gusts.wgsl shares with this file. */
export const GUST_CONSTANTS = `const TILE = ${TILE}.0; const LIFE = ${LIFE}.0; const SMALL = ${SMALL}; const SHORT = ${SHORT}; const PAST = array<f32, 5>(${PAST.join(', ')}); const LEFT = array<f32, 5>(${LEFT.join(', ')}); const SLOW = array<f32, 6>(${SLOW.join(', ')}); const HEAVY = array<f32, 6>(${HEAVY.join(', ')});\n`;
