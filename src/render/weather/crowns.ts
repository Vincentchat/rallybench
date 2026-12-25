/** The picture book of the splashes: what a drop of rain throws up where it hits, from its first moment to its last, worked out once with a few hundred points of water that fly and fall. No two of them alike: from a full crown to a mere flick of three droplets.
 *
 *  One page is TILE x TILE pixels and shows 2.4 x 2.4 lengths of a crown, the place of the hit in the middle, .5 above its lower edge. To the right the age, downwards the kinds, and all kinds once more for every height from which one looks. red = how much water covers, green = that times its light. Plain TypeScript, no DOM. */
export const TILE = 64, AGES = 16, KINDS = 8, /** degrees above the ground */ LOOKS = [9, 32, 62] as const;
export const WIDTH = TILE * AGES, HEIGHT = TILE * KINDS * LOOKS.length, SPAN = 2.4, FOOT = .5;

/** One point of water: where it starts, how fast, when; radius, opacity, light. tail = how long the thread of water is that it draws behind it, 0 = a droplet. The unit is the length of a crown, the time runs from 0 to 1. */
interface Bit { x: number; y: number; z: number; u: number; v: number; w: number; t: number; end: number; r: number; a: number; l: number; tail: number }

function dice(seed: number) { let s = seed; return () => { s = Math.imul(s ^ (s >>> 15), 2246822519) + 3266489917 | 0; return ((s ^ (s >>> 13)) >>> 0) / 4294967296; }; }
const PULL = 5.2;

/** The water of one kind. full: 1 = a crown with a ring at its foot, 0 = a flick. The first kinds are the full ones: downpour.wgsl gives them to the large drops. */
function bits(kind: number): { list: Bit[]; full: number; lean: [number, number]; rnd: () => number } {
  const rnd = dice(977 * kind + 31), full = [1, .8, .55, .3, .15, .1, 0, 0][kind], spikes = [11, 9, 8, 7, 6, 5, 4, 3][kind], turn = rnd() * 7, lean: [number, number] = [(rnd() - .5) * (1.5 - full), (rnd() - .5) * (1.5 - full)], list: Bit[] = [];
  // thin threads that shoot up and lean outwards, no two as high; each lets a pearl go at its tip
  for (let j = 0; j < spikes; j++) { const a = turn + (j + (rnd() - .5) * .95) / spikes * 6.2832, q = rnd(), out = .22 + rnd() * rnd() * 1.2, up = 1.5 + 1.75 * q * (.6 + .4 * rnd()), r0 = .05 + .15 * full, u = Math.cos(a) * out + lean[0] * .5, v = Math.sin(a) * out + lean[1] * .5, t = rnd() * .10, r = .010 + .007 * rnd(), x = Math.cos(a) * r0, y = Math.sin(a) * r0; list.push({ x, y, z: 0, u, v, w: up, t, end: 1, r, a: .62, l: .85 + rnd() * .3, tail: .17 + .17 * rnd() }); if (rnd() < .7) list.push({ x, y, z: 0, u: u * 1.05, v: v * 1.05, w: up * 1.06, t: t - .01, end: 1, r: .014 + .016 * rnd() * rnd(), a: .9, l: 1 + rnd() * .4, tail: 0 }); }
  // fine spray
  for (let j = 0; j < 7 + 9 * (1 - full); j++) { const a = rnd() * 6.2832, out = .4 + rnd() * 2.2; list.push({ x: Math.cos(a) * .08, y: Math.sin(a) * .08, z: .02, u: Math.cos(a) * out + lean[0], v: Math.sin(a) * out + lean[1], w: .7 + rnd() * 2.2, t: rnd() * .08, end: .45 + rnd() * .5, r: .008 + rnd() * .009, a: .75, l: .8 + rnd() * .4, tail: rnd() < .5 ? .05 : 0 }); }
  // the jet that shoots up in the middle at last, with a pearl on top
  if (full > .7) { list.push({ x: lean[0] * .05, y: lean[1] * .05, z: 0, u: lean[0] * .1, v: lean[1] * .1, w: 1.95, t: .40, end: 1, r: .020, a: .7, l: .9, tail: .3 }); list.push({ x: lean[0] * .05, y: lean[1] * .05, z: 0, u: lean[0] * .1, v: lean[1] * .1, w: 2.05, t: .39, end: 1, r: .034, a: .9, l: 1.2, tail: 0 }); }
  return { list, full, lean, rnd };
}

/** All pages, red and green for every pixel. */
export function crowns(): Uint8Array {
  const out = new Uint8Array(WIDTH * HEIGHT * 2), cover = new Float32Array(TILE * TILE), light = new Float32Array(TILE * TILE), px = TILE / SPAN;
  LOOKS.forEach((deg, look) => {
    const se = Math.sin(deg * Math.PI / 180), ce = Math.cos(deg * Math.PI / 180);
    for (let kind = 0; kind < KINDS; kind++) {
      const K = bits(kind);
      for (let age = 0; age < AGES; age++) {
        cover.fill(0); light.fill(0); const t0 = age / AGES, t1 = (age + 1) / AGES;
        /** a soft disc of water; everything is seen from the side y = -1 */
        const dab = (x: number, y: number, z: number, r: number, a: number, l: number) => { const X = (x + SPAN / 2) * px, Y = TILE - (FOOT + z * ce + y * se) * px, R = Math.max(r * px, .55), k = a * Math.min(1, (r * px / R) ** 2 * 1.6); for (let j = Math.max(0, Math.floor(Y - R - 1)); j <= Math.min(TILE - 1, Y + R + 1); j++) for (let i = Math.max(0, Math.floor(X - R - 1)); i <= Math.min(TILE - 1, X + R + 1); i++) { const d = Math.hypot(i + .5 - X, j + .5 - Y), c = Math.min(Math.max(R + .5 - d, 0), 1) * k; if (c <= 0) continue; const n = j * TILE + i, w = c * (1 - cover[n]); cover[n] += w; light[n] += w * l * (1 + .35 * Math.min(Math.max((Y - j) / R, -1), 1)); } };
        for (const b of K.list) { if (t1 <= b.t || t0 >= b.end) continue; const N = b.tail ? 18 : 6; for (let s = 0; s < N; s++) { const q = (s + .5) / N, t = b.tail ? (t0 + t1) / 2 - b.t - b.tail * (1 - q) : t0 + q * (t1 - t0) - b.t; if (t < 0) continue; const z = b.z + b.w * t - PULL * .5 * t * t; if (z < -.01) continue; dab(b.x + b.u * t, b.y + b.v * t, Math.max(z, 0), b.tail ? b.r * (.7 + .5 * q) : b.r, b.a * (b.tail ? (.25 + .75 * q) * (1 - .55 * t0) : .42), b.l); } }
        // the ring at the foot of a full one: thin and pale, higher here than there, open in places
        const t = (t0 + t1) / 2; if (K.full > .2 && t < .7) { const foot = .10 + .34 * Math.sqrt(Math.min(1, t * 1.6)), high = .16 * K.full * Math.sin(Math.min(t / .7, 1) * Math.PI), N = 80; for (let j = 0; j < N; j++) { const a = j / N * 6.2832, here = .5 + .5 * Math.sin(a * 2 + K.lean[0] * 9) * Math.cos(a * 3 + K.lean[1] * 7); if (here < .12) continue; for (let s = 0; s < 3; s++) { const q = s / 2; dab(Math.cos(a) * foot * (1 + .10 * q), Math.sin(a) * foot * (1 + .10 * q), high * q * here * 1.6, .012, .20 * here * (1 - t), .75 + .3 * q); } } }
        // the first white moment
        if (age < 2) for (let j = 0; j < 14; j++) { const a = j * 2.4, r = Math.sqrt(j / 14) * .11; dab(Math.cos(a) * r, Math.sin(a) * r, .05 * (age + 1), .035, .18, 1); }
        const X = age * TILE, Y = (look * KINDS + kind) * TILE; for (let j = 0; j < TILE; j++) for (let i = 0; i < TILE; i++) { const n = j * TILE + i, edge = i === 0 || j === 0 || i === TILE - 1 || j === TILE - 1 ? 0 : 1, at = ((Y + j) * WIDTH + X + i) * 2; out[at] = Math.min(255, cover[n] * 255 * edge); out[at + 1] = Math.min(255, light[n] * 170 * edge); }
      }
    }
  }); return out;
}
