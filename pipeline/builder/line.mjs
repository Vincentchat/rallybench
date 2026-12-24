// The road of a stage as a line, out of its recipe: bends, height, width, banking. Nothing here depends on files, so it also serves whoever needs several stages at once (entry.mjs).
import { clamp, mix, sst } from './lib.mjs';
const RAD = Math.PI / 180;
/** metres from point to point */
export const DS = .25;

/** recipe → { length, n, x, y, z, head, k, bank: one number every DS metres; pins: the hairpins; start, finish; box: around the line } */
export function roadOf(R) {
  const Q = R.road, HEAD = Q.head, SEG = (() => { let h = HEAD; return Q.plan.map(([r, to, name]) => { if (to === undefined) return [r, 0]; const turn = to - h; h = to; return [r * Math.abs(turn) * RAD, r * Math.sign(turn), name]; }); })();
  const fine = .05, L = Math.round(SEG.reduce((a, q) => a + q[0], 0) / DS) * DS, n = Math.round(L / fine) + 1, k0 = new Float64Array(n), at = [], pins = []; let s = 0; for (const [l, r, name] of SEG) { at.push([s, s + l, r, name]); if (name) pins.push({ name, s0: s, s1: s + l, r }); s += l; }
  let q = 0; for (let i = 0; i < n; i++) { const x = i * fine; while (q < at.length - 1 && x >= at[q][1]) q++; k0[i] = at[q][2] ? 1 / at[q][2] : 0; }
  // every bend begins and ends gently: over some 9 m in front of a hairpin, over 20 m elsewhere (two running means each)
  const soft = (a, w) => { const c = new Float64Array(n + 1); for (let i = 0; i < n; i++) c[i + 1] = c[i] + a[i]; const h = Math.round(w / fine / 2), o = new Float64Array(n); for (let i = 0; i < n; i++) { const p = Math.max(0, i - h), r = Math.min(n, i + h + 1); o[i] = (c[r] - c[p]) / (r - p); } return o; };
  const tight = k0.map(v => Math.abs(v) > 1 / 20 ? v : 0), wide = k0.map(v => Math.abs(v) > 1 / 20 ? 0 : v), a = soft(soft(tight, 6.5), 5), b = soft(soft(wide, 15), 12), k = a.map((v, i) => v + b[i]);
  const X = new Float64Array(n), Y = new Float64Array(n), H = new Float64Array(n), Z = new Float64Array(n); H[0] = HEAD * RAD; for (let i = 1; i < n; i++) { H[i] = H[i - 1] + (k[i - 1] + k[i]) / 2 * fine; const h = (H[i] + H[i - 1]) / 2; X[i] = X[i - 1] + Math.sin(h) * fine; Y[i] = Y[i - 1] + Math.cos(h) * fine; }
  const G = Q.slope, near = x => { let m = 0; for (const p of pins) m = Math.max(m, sst(16, 2, Math.max(p.s0 - x, x - p.s1, 0))); return m; }, first = Q.legs?.[0] ?? pins[0]?.s0 ?? L * .2, last = Q.legs?.[1] ?? pins[pins.length - 1]?.s1 ?? L * .75;
  let g = new Float64Array(n); for (let i = 0; i < n; i++) { const x = i * fine, leg = mix(G.legs * (1 + .10 * Math.sin(x / 37 + 1)), G.hairpin, near(x)); g[i] = x < first ? mix(G.start, leg, sst(first - 190, first - 30, x)) : mix(leg, G.end, sst(last + 20, last + 130, x)); }
  g = soft(soft(g, 18), 14); Z[0] = Q.height; for (let i = 1; i < n; i++) Z[i] = Z[i - 1] + (g[i] + g[i - 1]) / 2 * fine;
  for (const [top, height, long] of Q.crests ?? []) for (let i = Math.max(0, Math.ceil((top - long / 2) / fine)); i <= Math.min(n - 1, (top + long / 2) / fine); i++) Z[i] += height * (1 + Math.cos(2 * Math.PI * (i * fine - top) / long)) / 2;
  const N = Math.round(L / DS) + 1, st = Math.round(DS / fine), pick = v => Float64Array.from({ length: N }, (_, i) => v[Math.min(i * st, n - 1)]);
  const K = pick(k), bank = K.map((_, i) => { let m = 0, c = 0; for (let j = Math.max(0, i - 24); j <= Math.min(N - 1, i + 24); j++) { m += K[j]; c++; } return clamp(m / c * .62, -.062, .062); });
  const F = Q.finish, pin = Array.isArray(F) && pins.find(p => p.name === F[0]); if (Array.isArray(F) && !pin) throw new Error(`the finish lies behind "${F[0]}", but no bend has this name`);
  const o = { length: L, n: N, x: pick(X), y: pick(Y), z: pick(Z), head: pick(H), k: K, bank, pins, start: Q.start ?? 60, finish: pin ? pin.s1 + F[1] : F }, box = o.box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (let i = 0; i < N; i++) { box.x0 = Math.min(box.x0, o.x[i]); box.x1 = Math.max(box.x1, o.x[i]); box.y0 = Math.min(box.y0, o.y[i]); box.y1 = Math.max(box.y1, o.y[i]); } return o;
}

/** The part of the world whose light is kept, 60 m around the road: also `map` of the stage in the game. */
export const mapOf = road => { const r = x => Math.round(x / 4) * 4 + 0, b = road.box; return { x0: r(b.x0 - 60), y0: r(b.y0 - 60), x1: r(b.x1 + 60), y1: r(b.y1 + 60) }; };
