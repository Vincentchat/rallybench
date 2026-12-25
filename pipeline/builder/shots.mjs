// The cameras of the replay: those of the recipe, or placed along the road by the rules with which the ones of the first two stages were found by hand.
/** Cameras on a car, one after the other where the road is straight. */
const MOVES = [
  { name: 'chase', kind: 'ride', lead: -7.6, x: -.5, z: .95, fov: 46 },
  { name: 'cabin', kind: 'cockpit', fov: 66 },
  { name: 'front', kind: 'ride', lead: 12.6, lead2: 9, x: 1.4, y: -1.6, z: .85, fov: 30, aim: [0, 1.6, .74] },
  { name: 'side', kind: 'track', lead: 1.8, lead2: -1.2, d: -4.7, h: .8, fov: 50, aim: [-.5, .4, .62] },
  { name: 'drone', kind: 'drone', lead: -12.5, lead2: -34, h: 6.5, h2: 19, fov: 58 },
  { name: 'wheel', kind: 'clamp', x: 1.66, y: .02, z: .56, fov: 62, aim: [.86, 1.34, .33] },
  { name: 'rear', kind: 'ride', lead: -8.2, lead2: -7.3, x: .6, y: 2, z: .95, fov: 42, aim: [.1, -1.5, .8] },
];
/** Tripods outside of a bend. */
const STANDS = [{ h: 1.2, fov: 22, fov2: 44, near: 12 }, { h: 1.6, fov: 24, fov2: 46, near: 12 }, { h: .9, fov: 26, fov2: 48, near: 11 }];

export function shotsOf(R, road) {
  if (R.shots) return R.shots; const S = road.start, F = Math.round(road.finish), L = road.length, N = road.n - 1, kAt = road.loop ? s => road.k[((Math.round(s * 4) % N) + N) % N] : s => road.k[Math.min(road.n - 1, Math.max(0, Math.round(s * 4)))], hard = [], out = []; let move = 0, stand = 0;
  // a wide road pushes the cameras that stand beside it outwards; on a circuit the laps lie one behind the other, and each of them gets cameras of its own
  const more = R.road.width ? R.road.width / 2 - 2.45 : 0, beside = q => more && q.d !== undefined ? { ...q, d: Math.round((q.d + Math.sign(q.d) * more) * 100) / 100 } : q;
  hard.push(beside({ name: 'start', kind: 'stand', from: -99, to: S + 38, s: S - 6.6, d: 3, h: .62, fov: 24, fov2: 54, near: 9 }));
  for (let lap = 0; lap <= (road.loop ? 4 : 0); lap++) road.pins.forEach((p, i) => { const m = Math.round((p.s0 + p.s1) / 2) + lap * L; if (road.loop && m < hard.at(-1).to + 10) return; const from = Math.max(m - 60, hard.at(-1).to); if (m + 40 < F - 24) hard.push(beside({ name: `hairpin ${i + 1}`, kind: 'stand', from, to: m + 40, s: m + 8, d: -Math.sign(p.r) * 8.5, h: [1.7, 2.6, 1.5][(i + lap) % 3], fov: 28, fov2: 44, near: 10 })); });
  hard.push(beside({ name: 'finish', kind: 'stand', from: F - 24, to: F + 38, s: F + 49, d: -3.3, h: 1.5, fov: 20, fov2: 42, near: 14 }));
  // what lies between them in pieces of some 85 m: a tripod where the road bends, but never two after each other, else a camera that drives along
  hard.forEach((q, i) => {
    const b = q.from, a = i ? out.at(-1).to : b; if (b - a < 34) { if (i) out.at(-1).to = b; out.push({ ...q }); return; }
    const n = Math.max(1, Math.round((b - a) / 85)), at = k => Math.round(a + (b - a) * k / n);
    for (let j = 0; j < n; j++) {
      const from = at(j), to = at(j + 1); let top = 0; for (let s = from + 25; s < to; s += 2) if (Math.abs(kAt(s)) > Math.abs(top)) top = kAt(s);
      if (Math.abs(top) > 1 / 280 && out.at(-1).kind !== 'stand' && j < n - 1) out.push(beside({ name: 'bend', from, to, kind: 'stand', s: to - 20, d: -Math.sign(top) * 3.6, ...STANDS[stand++ % STANDS.length] })); else out.push(beside({ ...MOVES[move++ % MOVES.length], from, to }));
    } out.push({ ...q });
  }); return out;
}
/** The car comes to rest in front of this one. */
export const stopOf = (R, road) => ({ name: 'stop', kind: 'stand', from: shotsOf(R, road).at(-1).to, to: 9999, s: Math.round(road.finish) + 92, d: 2.7 + (R.road.width ? R.road.width / 2 - 2.45 : 0), h: .85, fov: 20, fov2: 34, near: 12 });
