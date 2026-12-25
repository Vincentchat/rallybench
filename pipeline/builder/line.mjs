// The road of a stage as a line, out of its recipe: bends, height, width, banking. Nothing here depends on files, so it also serves whoever needs several stages at once (entry.mjs).
import { clamp, mix, sst } from './lib.mjs';
const RAD = Math.PI / 180;
/** metres from point to point */
export const DS = .25;

/** The first stage is this wide from the middle to the edge; whole laps of a circuit; its length is a multiple of this, so that pieces of the mesh (9.6 m) and stretches of borrowed tarmac (40 m) come out even. */
export const NARROW = 2.45, LAPS = 4, EVEN = 240;

/** recipe → { length, n, x, y, z, head, k, bank: one number every DS metres; pins: the hairpins; start, finish; box: around the line } */
export function roadOf(R) {
  if (R.road.loop) return circuitOf(R);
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

/** The same for a circuit: the last point is the first one again (only `head` has turned by 360 degrees), and every mean along the road goes over the seam. fit = metres that each straight has won. */
function circuitOf(R) {
  const Q = R.road, HEAD = Q.head, fine = .05, plan = Q.plan.map(q => [...q]), turnOf = (() => { let h = HEAD; return plan.map(([, to]) => { if (to === undefined) return 0; const t = to - h; h = to; return t; }); })(), all = turnOf.reduce((a, t) => a + t, 0); if (Math.abs(Math.abs(all) - 360) > 1e-6) throw new Error(`a circuit has to turn by 360 degrees in all, this one turns by ${all}: the last bend has to end at ${HEAD + 360 * Math.sign(all || 1)}`);
  const heads = (() => { let h = HEAD; return plan.map((_, i) => (h += turnOf[i]) * RAD); })(), long = () => plan.reduce((a, q, i) => a + (turnOf[i] ? q[0] * Math.abs(turnOf[i]) * RAD : q[0]), 0), L = Math.max(1, Math.round(long() / EVEN)) * EVEN, N = Math.round(L / fine), n = N + 1, first = plan.map(q => q[0]);
  const around = (a, w) => { const h = Math.round(w / fine / 2), c = new Float64Array(N + 1), o = new Float64Array(n); for (let i = 0; i < N; i++) c[i + 1] = c[i] + a[i]; const sum = i => i < 0 ? c[i + N] - c[N] : i > N ? c[i - N] + c[N] : c[i]; for (let i = 0; i < N; i++) o[i] = (sum(i + h + 1) - sum(i - h)) / (2 * h + 1); o[N] = o[0]; return o; };
  let k, X, Y, H, pins;
  /** The line of the plan as it stands, and how far its end is from its beginning. */
  const lay = () => {
    const at = []; pins = []; let s = 0; plan.forEach(([r, , name], i) => { const l = turnOf[i] ? r * Math.abs(turnOf[i]) * RAD : r; at.push([s, s + l, turnOf[i] ? Math.sign(turnOf[i]) / r : 0]); if (name) pins.push({ name, s0: s, s1: s + l, r: r * Math.sign(turnOf[i]) }); s += l; });
    // the bend of every point is the mean over its 5 cm, so the whole turns by exactly 360 degrees wherever a bend begins
    const tight = new Float64Array(n), wide = new Float64Array(n); for (const [a, b, c] of at) if (c) { const to = Math.abs(c) > 1 / 20 ? tight : wide; for (let i = Math.floor(a / fine - .5); i <= Math.ceil(b / fine + .5); i++) { const part = Math.min(b, (i + .5) * fine) - Math.max(a, (i - .5) * fine); if (part > 0) to[((i % N) + N) % N] += c * part / fine; } }
    const a = around(around(tight, 6.5), 5), b = around(around(wide, 15), 12); k = a.map((v, i) => v + b[i]); X = new Float64Array(n); Y = new Float64Array(n); H = new Float64Array(n); H[0] = HEAD * RAD; for (let i = 1; i < n; i++) { H[i] = H[i - 1] + (k[i - 1] + k[i]) / 2 * fine; const h = (H[i] + H[i - 1]) / 2; X[i] = X[i - 1] + Math.sin(h) * fine; Y[i] = Y[i - 1] + Math.cos(h) * fine; } return [-X[N], -Y[N], L - long()];
  };
  // all straights share what is missing, the long ones most of it: the smallest change that brings the end to the beginning and the length to L
  const free = plan.map((_, i) => i).filter(i => !turnOf[i]); if (free.length < 3) throw new Error('a circuit needs three straights at least, in different directions'); let gap = lay();
  for (let turn = 0; turn < 12 && Math.hypot(...gap) > 1e-9; turn++) {
    const A = free.map(i => [Math.sin(heads[i]), Math.cos(heads[i]), 1]), w = free.map(i => Math.max(plan[i][0], 5)), M = [0, 1, 2].map(p => [0, 1, 2].map(q => A.reduce((s, a, i) => s + w[i] * a[p] * a[q], 0))), v = [...gap];
    for (let p = 0; p < 3; p++) { let b = p; for (let q = p + 1; q < 3; q++) if (Math.abs(M[q][p]) > Math.abs(M[b][p])) b = q; [M[p], M[b]] = [M[b], M[p]]; [v[p], v[b]] = [v[b], v[p]]; for (let q = p + 1; q < 3; q++) { const f = M[q][p] / M[p][p]; for (let c = p; c < 3; c++) M[q][c] -= f * M[p][c]; v[q] -= f * v[p]; } } for (let p = 2; p >= 0; p--) { for (let c = p + 1; c < 3; c++) v[p] -= M[p][c] * v[c]; v[p] /= M[p][p]; }
    free.forEach((i, j) => { plan[i][0] += w[j] * (A[j][0] * v[0] + A[j][1] * v[1] + v[2]); if (plan[i][0] < 0) throw new Error(`the circuit does not close: straight number ${i + 1} of the plan would have to be ${plan[i][0].toFixed(0)} m long`); }); gap = lay();
  }
  if (Math.hypot(...gap) > 1e-6) throw new Error(`the circuit does not close, ${Math.hypot(...gap).toFixed(3)} m are left`);
  const G = Q.slope, near = x => { let m = 0; for (const p of pins) m = Math.max(m, sst(16, 2, Math.max(p.s0 - x, x - p.s1, 0))); return m; }; let g = new Float64Array(n); for (let i = 0; i < n; i++) g[i] = mix(G.legs, G.hairpin, near(i * fine)); g = around(around(g, 18), 14); let rest = 0; for (let i = 0; i < N; i++) rest += g[i] / N;
  const Z = new Float64Array(n); Z[0] = Q.height; for (let i = 1; i < n; i++) Z[i] = Z[i - 1] + ((g[i] + g[i - 1]) / 2 - rest) * fine; Z[N] = Z[0]; for (const [top, height, wide] of Q.crests ?? []) for (let i = 0; i < n; i++) { let e = Math.abs(i * fine - top); e = Math.min(e, L - e); if (e < wide / 2) Z[i] += height * (1 + Math.cos(2 * Math.PI * e / wide)) / 2; }
  const st = Math.round(DS / fine), pick = v => Float64Array.from({ length: N / st + 1 }, (_, i) => v[i * st]), K = pick(k), m = K.length - 1, bank = K.map((_, i) => { let q = 0; for (let j = -24; j <= 24; j++) q += K[((i + j) % m + m) % m]; return clamp(q / 49 * .62, -.062, .062); });
  const start = Q.start ?? 60, o = { length: L, n: m + 1, x: pick(X), y: pick(Y), z: pick(Z), head: pick(H), k: K, bank, pins, start, finish: start + LAPS * L, loop: true, fit: free.map(i => plan[i][0] - first[i]) }, box = o.box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (let i = 0; i <= m; i++) { box.x0 = Math.min(box.x0, o.x[i]); box.x1 = Math.max(box.x1, o.x[i]); box.y0 = Math.min(box.y0, o.y[i]); box.y1 = Math.max(box.y1, o.y[i]); } return o;
}

/** The part of the world whose light is kept, 60 m around the road: also `map` of the stage in the game. */
export const mapOf = road => { const r = x => Math.round(x / 4) * 4 + 0, b = road.box; return { x0: r(b.x0 - 60), y0: r(b.y0 - 60), x1: r(b.x1 + 60), y1: r(b.y1 + 60) }; };
