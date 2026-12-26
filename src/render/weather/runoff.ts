/** Where the rain goes that the road does not keep (docs/weather.md, "Water beside the road"): the part of the processor.
 *
 *  Road and slopes give their water to the ditch beside them. In the ditch it runs downhill and gets more and more, deep where it is flat, shallow and fast where it is steep; where the bottom has a hollow it stands until it runs over. Where there is no ditch, because the ground just falls away, it runs off into the wood and is gone.
 *  All of this follows from the heights that the wheels feel (track.ts), so it is right on every stage, and nothing has to be downloaded. It is worked out once for a stage, for a cloudburst; how much of it is there in lighter rain is one number per picture, and the shaders do the rest (src/rain/runoff.wgsl).
 *  Hollows in the ground of the wood get puddles in the same way, on a grid. Plain TypeScript, no DOM. */
import type { Track } from '../../world/track';

/** Metres from row to row along the road; numbers for one side in one row; metres of the grid of the hollows, how far from the middle of the road it goes. */
export const STEP = .5, WIDE = 8, ACROSS = .25, REACH = 11;
/** Rain of 100 mm in an hour, m/s; metres after which half of what runs in a ditch has seeped away or gone through a pipe below the road; roughness of a ditch full of grass (Manning): low water has to find its way between the blades, so it is slow and stands high. */
const RAIN = 100 / 3.6e6, SEEPS = 230, ROUGH = .20;
/** Hollows are kept in steps of so many metres, 255 of them. */
export const UNIT = .001;
/** A pond in a ditch does not get deeper than this, m: on flat land it would stand up to the brim everywhere, and really there are pipes below the road. */
const POND = .17;

export interface Runoff {
  /** rows along the road */ n: number;
  /** for every row, left and right: height of the bottom as the water feels it, m; depth of running water in a cloudburst, m (< 0 = there is no ditch); outer and inner end of the ditch, metres from the middle of the road;
   *  a pond: height of its lowest place, height at which it runs over (the same = there is none); speed of the water, m/s, + = towards larger s; left: heading of the road, radians, right: how steep the road goes downhill towards larger s */ ditch: Float32Array;
  /** cells across the road, both sides together; how deep water can stand in every cell, in UNITs */ across: number; hollows: Uint8Array;
}
/** What of a cloudburst runs in the ditches when it rains mm in an hour: the first drops stay in moss and gravel. */
export const share = (mm: number) => Math.max(mm - 3, 0) / 97;

const clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x;
/** Mean over a few rows on both sides. */
function smooth(a: Float32Array, r: number, loop: boolean): Float32Array { const n = a.length, o = new Float32Array(n); for (let i = 0; i < n; i++) { let s = 0, w = 0; for (let k = -r; k <= r; k++) { let j = i + k; if (loop) j = (j + n) % n; else if (j < 0 || j >= n) continue; const v = r + 1 - Math.abs(k); s += a[j] * v; w += v; } o[i] = s / w; } return o; }

/** place(d): where something d metres from the middle stands on this road, if it was made wider (src/world/wide.ts). */
export function runoff(track: Track, place: (d: number) => number = d => d): Runoff {
  const n = Math.floor(track.length / STEP) + 1, ditch = new Float32Array(n * 2 * WIDE), loop = track.loop, at = track.sample(0);
  for (const side of [0, 1]) {
    const sign = side ? 1 : -1, bottom = new Float32Array(n), there = new Float32Array(n), rim = new Float32Array(n), out = new Float32Array(n), inner = new Float32Array(n), gets = new Float32Array(n), H = new Float32Array(80);
    for (let i = 0; i < n; i++) {
      const s = i * STEP; track.sample(s, at); const edge = side ? at.edgeR : at.edgeL; for (let k = 0; k < 80; k++) H[k] = track.height(s, place(sign * (edge + k * .125)));
      // the first place beyond the edge from which it goes up again; from there up to the first crest
      let low = 0, k = 1; for (; k < 34; k++) { if (H[k] < H[low]) low = k; else if (H[k] > H[low] + .04) break; } let top = low; for (let j = low; j < Math.min(low + 28, 80); j++) { if (H[j] > H[top]) top = j; else if (H[j] < H[top] - .05) break; }
      bottom[i] = H[low]; rim[i] = Math.min(H[top], H[0] - .05); there[i] = k < 34 && low > 1 ? clamp((rim[i] - H[low]) / .10, 0, 1) : 0; out[i] = edge + top * .125; inner[i] = edge;
      // its share of the road, which leans to one side in a bend, and of the slope beyond it
      const slope = clamp((H[79] - H[top]) / 1.2, 0, 1); gets[i] = (edge + .6) * 2 * clamp(.5 + sign * at.bank * 14, .08, .92) + 1.5 + 6 * slope;
    }
    // how high it has to stand to get away: along the ditch, or over its rim. Two walks are enough, for it is a line
    const bed = smooth(bottom, 4, loop), full = new Float32Array(n), ends = !loop; for (let i = 0; i < n; i++) full[i] = there[i] > 0 ? Math.max(rim[i], bed[i]) : bed[i]; if (ends) { full[0] = bed[0]; full[n - 1] = bed[n - 1]; }
    for (let turn = 0; turn < (loop ? 2 : 1); turn++) { for (let i = 0; i < n; i++) { const p = i ? i - 1 : loop ? n - 1 : 0; full[i] = Math.min(full[i], Math.max(full[p], bed[i])); } for (let i = n - 1; i >= 0; i--) { const p = i < n - 1 ? i + 1 : loop ? 0 : n - 1; full[i] = Math.min(full[i], Math.max(full[p], bed[i])); } }
    // from the highest place to the lowest one: everybody gives to the lower neighbour what does not seep away
    const amount = new Float32Array(n), order = Array.from({ length: n }, (_, i) => i).sort((a, b) => full[b] - full[a] || bed[b] - bed[a]), done = new Uint8Array(n), stays = Math.exp(-STEP * Math.LN2 / SEEPS), way = new Float32Array(n);
    for (const i of order) { done[i] = 1; amount[i] += gets[i] * STEP * (.35 + .65 * there[i]); const a = i ? i - 1 : loop ? n - 1 : -1, b = i < n - 1 ? i + 1 : loop ? 0 : -1, fa = a >= 0 && !done[a] ? full[a] : 1e9, fb = b >= 0 && !done[b] ? full[b] : 1e9; if (fa > 1e8 && fb > 1e8) continue; const to = fa < fb ? a : b; way[i] = to === b ? 1 : -1; amount[to] += amount[i] * stays * (.55 + .45 * there[i]); }
    const falls = smooth(full, 10, loop), level = smooth(full, 1, loop), much = smooth(amount, 4, loop), is = smooth(there, 2, loop);
    // the lowest place of every pond: it fills from there
    const least = new Float32Array(n); for (let i = 0; i < n;) { if (full[i] - bed[i] < .004) { least[i] = full[i]; i++; continue; } let j = i, m = 1e9; while (j < n && full[j] - bed[j] >= .004) m = Math.min(m, bed[j++]); for (; i < j; i++) least[i] = m; }
    for (let i = 0; i < n; i++) {
      const p = loop ? (i + n - 3) % n : Math.max(i - 3, 0), q = loop ? (i + 3) % n : Math.min(i + 3, n - 1), g = (falls[q] - falls[p]) / (6 * STEP), S = Math.max(Math.abs(g), .004), Q = much[i] * RAIN; let y = .05, w = .3; for (let t = 0; t < 6; t++) { w = .28 + 3.2 * y; y = (ROUGH * Q / w / Math.sqrt(S)) ** .6; }
      const o = (i * 2 + side) * WIDE, room = Math.max(rim[i] - bed[i], .02); y = Math.min(y * 1.35 * (1 + .40 * ripple(i * STEP / 2.6, side * 9 + .5)), room * .72); /* grass and stones make it wide here and narrow there */ ditch[o] = bed[i]; ditch[o + 1] = is[i] > .02 ? y * is[i] - .06 * (1 - is[i]) : -.06; ditch[o + 2] = out[i]; ditch[o + 3] = inner[i]; ditch[o + 4] = least[i]; ditch[o + 5] = Math.min(level[i], least[i] + POND); ditch[o + 6] = -Math.sign(g || -way[i]) * (full[i] - bed[i] > .03 ? .05 : clamp(2.6 * Q / Math.max(w * y, .01), .05, 1.6)); /* on top, between the blades, it is much faster than the mean of all of it */ ditch[o + 7] = side ? (track.height(Math.max(i * STEP - 3, 0), 0) - track.height(Math.min(i * STEP + 3, track.length), 0)) / (Math.min(i * STEP + 3, track.length) - Math.max(i * STEP - 3, 0)) : track.sample(i * STEP, at).heading; if (is[i] <= .02) ditch[o + 4] = ditch[o + 5] = bed[i] - .08;
    }
  }
  return { n, ditch, ...puddles(track, place, n) };
}

/** Which vertices belong to which chunk of land.pack: first and last one of each. */
export function landRows(index: Uint32Array, chunks: Float32Array): Uint32Array { const n = chunks.length / 20, o = new Uint32Array(n * 2); for (let c = 0; c < n; c++) { let lo = 4294967295, hi = 0; for (let l = 10; l < 16; l += 2) { const a = chunks[c * 20 + l], b = a + chunks[c * 20 + l + 1]; for (let k = a; k < b; k++) { const v = index[k]; if (v < lo) lo = v; if (v > hi) hi = v; } } o[c * 2] = lo; o[c * 2 + 1] = hi; } return o; }
/** The land of the built stages does not know where along the road it lies, for its light is found on a map. The water has to know: here every vertex near the road gets its metres along the road and beside it, in the form in which the land of the valley has them (docs/ASSETS.md). vb = rows of 20 bytes, rows = landRows(); both vb and chunks are changed. */
export function placeLand(vb: Uint8Array, rows: Uint32Array, chunks: Float32Array, track: Track) {
  const V = new DataView(vb.buffer, vb.byteOffset, vb.byteLength), n = chunks.length / 20, c = track.sample(0), P = { s: 0, d: 0 }, road: number[] = [], L = track.length, S = new Float64Array(65536), D = new Float64Array(65536); for (let s = 0; s <= L; s += 6) { track.sample(s, c); road.push(c.x, c.y); }
  for (let i = 0; i < n; i++) {
    const r = chunks.subarray(i * 20, i * 20 + 20), a = rows[i * 2], m = rows[i * 2 + 1] - a + 1; let near = false; for (let k = 0; k < road.length && !near; k += 2) near = road[k] > r[4] - 16 && road[k] < r[7] + 16 && road[k + 1] > r[5] - 16 && road[k + 1] < r[8] + 16;
    if (!near || m <= 0 || m > 65536) { for (let k = 0; k < m; k++) V.setInt16((a + k) * 20 + 18, 32767, true); continue; }
    let hint = NaN, s0 = 1e9, s1 = -1e9; for (let k = 0; k < m; k++) {
      const q = (a + k) * 20; track.project(V.getInt16(q, true) / 32767 * r[3] + r[0], V.getInt16(q + 2, true) / 32767 * r[3] + r[1], NaN, P); let s = P.s; if (track.loop) { if (hint !== hint) hint = s; s -= L * Math.round((s - hint) / L); } S[k] = s; D[k] = P.d; if (Math.abs(P.d) < 24) { if (s < s0) s0 = s; if (s > s1) s1 = s; }
    }
    if (s1 <= s0) { s0 = 0; s1 = 1; } r[16] = s0; r[17] = s1; for (let k = 0; k < m; k++) { const q = (a + k) * 20; V.setUint16(q + 16, Math.round(clamp((S[k] - s0) / (s1 - s0), 0, 1) * 65535), true); V.setInt16(q + 18, Math.round(clamp(D[k] / 160, -1, 1) * 32767), true); }
  }
}

/** Smooth noise, -1 … 1: small unevenness that the grid of the land is too coarse for. On level ground it makes hollows, on a slope none. */
function ripple(x: number, y: number): number { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), h = (p: number, q: number) => { let k = (Math.imul(p, 374761393) + Math.imul(q, 668265263)) | 0; k = Math.imul(k ^ (k >>> 13), 1274126177); return ((k ^ (k >>> 16)) >>> 0) / 2147483648 - 1; }; return (h(i, j) * (1 - a) + h(i + 1, j) * a) * (1 - b) + (h(i, j + 1) * (1 - a) + h(i + 1, j + 1) * a) * b; }
/** Hollows of the ground on both sides: every cell is filled up to the height at which the water finds a way out (Planchon and Darboux: begin with a flood, let it run off in walks from corner to corner). */
function puddles(track: Track, place: (d: number) => number, n: number) {
  const rough = (s: number, d: number) => .022 * ripple(s / 1.55, d / 1.55) + .011 * ripple(s / .7 + 31.7, d / .7 - 5.3); const half = Math.round(REACH / ACROSS), across = 2 * half + 1, H = new Float32Array(n * across), W = new Float32Array(n * across), hollows = new Uint8Array(n * across), TINY = .00005;
  for (let i = 0; i < n; i++) for (let j = 0; j < across; j++) { const d = (j - half) * ACROSS, k = i * across + j; H[k] = track.height(i * STEP, place(d)) + rough(i * STEP, d); W[k] = i === 0 || i === n - 1 || j === 0 || j === across - 1 || Math.abs(d) < 1.8 ? H[k] : 1e9; }
  for (let turn = 0; turn < 8; turn++) {
    let moved = 0; const down = turn & 1, right = turn & 2; for (let a = 1; a < n - 1; a++) { const i = down ? n - 1 - a : a; for (let b = 1; b < across - 1; b++) { const j = right ? across - 1 - b : b, k = i * across + j, h = H[k]; let w = W[k]; if (w <= h) continue; for (const q of [k - 1, k + 1, k - across, k + across]) { const v = W[q] + TINY; if (h >= v) { w = h; break; } if (w > v) w = v; } if (w < W[k]) { W[k] = w; moved++; } } } if (!moved) break;
  }
  for (let k = 0; k < H.length; k++) hollows[k] = clamp(Math.round((W[k] - H[k]) / UNIT), 0, 255); return { across, hollows };
}
