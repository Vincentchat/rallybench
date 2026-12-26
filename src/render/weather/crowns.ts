/** The picture book of the splashes: what a drop of rain throws up where it hits, from its first moment to its last, worked out once. No two of them alike: from a full crown – a thin wall of water that opens like a cup, with threads on its rim that let go of pearls – to a mere flick of three droplets.
 *
 *  One page is TILE x TILE pixels and shows 1.5 x 1.5 lengths of a crown, the place of the hit in the middle, .32 above its lower edge. To the right the age, downwards the kinds, and all kinds once more for every height from which one looks. red = how much water covers, green = that times its light. Plain TypeScript, no DOM. */
export const TILE = 96, AGES = 16, KINDS = 8, /** degrees above the ground */ LOOKS = [9, 32, 62] as const;
export const WIDTH = TILE * AGES, HEIGHT = TILE * KINDS * LOOKS.length, SPAN = 1.5, FOOT = .32;

/** One thread of water: its angle round the crown, how fast its tip goes outwards and up, when it starts; thickness; a pearl at the tip, a second one that has torn off. The unit is the length of a crown, the time runs from 0 to 1. */
interface Thread { a: number; out: number; up: number; t: number; r: number; pearl: number; loose: number }
/** One droplet of the fine spray. */
interface Drop { u: number; v: number; w: number; t: number; end: number; r: number; l: number }

function dice(seed: number) { let s = seed; return () => { s = Math.imul(s ^ (s >>> 15), 2246822519) + 3266489917 | 0; return ((s ^ (s >>> 13)) >>> 0) / 4294967296; }; }
const PULL = 5.2, TURN = Math.PI * 2;
/** How full the kinds are: the first ones are crowns, the last ones flicks. downpour.wgsl gives the first ones to the large drops. */
const FULL = [1, .85, .65, .45, .25, 0, 0, 0], THREADS = [12, 10, 9, 7, 5, 3, 2, 1];

/** All pages, red and green for every pixel. */
export function crowns(): Uint8Array {
  const out = new Uint8Array(WIDTH * HEIGHT * 2), cover = new Float32Array(TILE * TILE), light = new Float32Array(TILE * TILE), px = TILE / SPAN;
  for (let kind = 0; kind < KINDS; kind++) {
    const rnd = dice(977 * kind + 31), full = FULL[kind], n = THREADS[kind], turn = rnd() * 7, lean = [(rnd() - .5) * (.9 - .7 * full), (rnd() - .5) * (.9 - .7 * full)], threads: Thread[] = [], drops: Drop[] = [];
    for (let j = 0; j < n; j++) threads.push({ a: turn + (j + (rnd() - .5) * .8) / n * TURN, out: full > 0 ? .80 + .55 * rnd() : .15 + .95 * rnd(), up: (full > 0 ? 1.35 + .35 * full : 1.3) + 1.0 * rnd() * rnd() + .35 * rnd(), t: rnd() * .07, r: .009 + .006 * rnd(), pearl: rnd() < .6 ? .013 + .010 * rnd() : 0, loose: rnd() < .4 ? .010 + .010 * rnd() : 0 });
    for (let j = 0; j < 5 + 13 * (1 - full); j++) { const a = rnd() * TURN, o = .5 + rnd() * 1.7; drops.push({ u: Math.cos(a) * o + lean[0], v: Math.sin(a) * o + lean[1], w: .8 + rnd() * 2.0, t: rnd() * .06, end: .4 + rnd() * .5, r: .007 + rnd() * .007, l: .8 + rnd() * .4 }); }
    const wavy = rnd() * 7;
    LOOKS.forEach((deg, look) => {
      const se = Math.sin(deg * Math.PI / 180), ce = Math.cos(deg * Math.PI / 180);
      /** a soft disc of water; everything is seen from the side y = -1 */
      const dab = (x: number, y: number, z: number, r: number, a: number, l: number) => { const X = (x + SPAN / 2) * px, Y = TILE - (FOOT + z * ce + y * se) * px, R = Math.max(r * px, .55), k = a * Math.min(1, (r * px / R) ** 2 * 1.5); if (k <= .003) return; for (let j = Math.max(0, Math.floor(Y - R - 1)); j <= Math.min(TILE - 1, Y + R + 1); j++) for (let i = Math.max(0, Math.floor(X - R - 1)); i <= Math.min(TILE - 1, X + R + 1); i++) { const d = Math.hypot(i + .5 - X, j + .5 - Y), c = Math.min(Math.max(R + .5 - d, 0), 1) * k; if (c <= 0) continue; const m = j * TILE + i, w = c * (1 - cover[m]); cover[m] += w; light[m] += w * l * (1 + .3 * Math.min(Math.max((Y - j) / R, -1), 1)); } };
      for (let age = 0; age < AGES; age++) {
        cover.fill(0); light.fill(0); const t0 = age / AGES, t = (age + .5) / AGES, foot = .07 + .21 * Math.sqrt(Math.min(1, t * 1.35)), rise = Math.sin(Math.min(t / .66, 1) * Math.PI), wall = .22 * full * rise, fade = 1 - .75 * t;
        /** a place on the rim of the wall: it opens towards the top and is not as high everywhere */
        const high = (a: number) => wall * (.72 + .28 * Math.sin(a * 3 + wavy) * Math.cos(a * 2 - wavy * 2)), rim = (a: number, q: number) => { const r = foot * (1 + .50 * q * q); return [Math.cos(a) * r + lean[0] * .10 * q, Math.sin(a) * r + lean[1] * .10 * q, high(a) * q] as const; };
        if (full > 0 && t < .8) {
          // the wall: clear as glass, one sees it by its rim and by the ring at its foot
          const N = Math.round(foot * TURN * px * 1.3), ring = full * (t < .66 ? 1 : (.8 - t) / .14);
          for (let j = 0; j < N; j++) { const a = j / N * TURN, uneven = .55 + .45 * Math.sin(a * 5 + wavy * 3) * Math.sin(a * 2 + wavy); for (let s = 1; s < 5; s++) { const [x, y, z] = rim(a, s / 5); dab(x, y, z, .016, .10 * ring * uneven, .72); } const e = rim(a, 1), f = rim(a, 0); if (rise > .05) dab(e[0], e[1], e[2], .010, .42 * ring * uneven, 1.05); dab(f[0], f[1], f[2], .011, .20 * ring * (1.4 - uneven), .80); }
        }
        for (const q of threads) {
          const age_ = t - q.t; if (age_ <= 0) continue; const base = full > 0 ? rim(q.a, 1) : [lean[0] * .05, lean[1] * .05, 0] as const, r1 = (full > 0 ? .10 : .02) + q.out * age_, z1 = q.up * age_ - PULL / 2 * age_ * age_, x1 = Math.cos(q.a) * r1 + lean[0] * age_ * .55, y1 = Math.sin(q.a) * r1 + lean[1] * age_ * .55;
          // from the rim to its tip, thinner and thinner; later it tears off below and only its upper end flies on
          if (z1 > 0) { const torn = Math.max(0, (t - .42) / .5), b0 = Math.min(.95, torn * 1.3); for (let s = 0; s < 22; s++) { const k = b0 + (1 - b0) * s / 21, bow = 4 * k * (1 - k) * .03; dab(base[0] + (x1 - base[0]) * k, base[1] + (y1 - base[1]) * k, Math.max(base[2] + (z1 - base[2]) * k + bow, 0), q.r * (1.25 - .7 * k), .62 * fade, .85 + .3 * k); } if (q.pearl) dab(x1, y1, z1, q.pearl, .85 * fade, 1.15); }
          if (q.loose && age_ > .12) { const c = age_ * 1.05, z = q.up * 1.13 * c - PULL / 2 * c * c; if (z > 0) dab(Math.cos(q.a) * ((full > 0 ? .10 : .02) + q.out * 1.15 * c) + lean[0] * c * .55, Math.sin(q.a) * ((full > 0 ? .10 : .02) + q.out * 1.15 * c) + lean[1] * c * .55, z, q.loose, .85 * fade, 1.2); }
        }
        for (const q of drops) { if (t < q.t || t > q.end) continue; for (let s = 0; s < 4; s++) { const c = t0 + (s + .5) / 4 / AGES - q.t; if (c < 0) continue; const z = q.w * c - PULL / 2 * c * c; if (z > 0) dab(q.u * c, q.v * c, z, q.r, .5, q.l); } }
        // the jet that shoots up in the middle at last, with a pearl on top
        if (full > .9 && t > .42) { const c = t - .42, z = 1.9 * c - PULL / 2 * c * c; if (z > 0) { for (let s = 0; s < 12; s++) dab(lean[0] * .05, lean[1] * .05, z * s / 11, .020 - .008 * s / 11, .55, .9); dab(lean[0] * .05, lean[1] * .05, z, .028, .9, 1.2); } }
        // the first white moment
        if (age < 2) for (let j = 0; j < 14; j++) { const a = j * 2.4, r = Math.sqrt(j / 14) * .10; dab(Math.cos(a) * r, Math.sin(a) * r, .04 * (age + 1), .030, .15, 1); }
        const X = age * TILE, Y = (look * KINDS + kind) * TILE; for (let j = 0; j < TILE; j++) for (let i = 0; i < TILE; i++) { const m = j * TILE + i, edge = i === 0 || j === 0 || i === TILE - 1 || j === TILE - 1 ? 0 : 1, at = ((Y + j) * WIDTH + X + i) * 2; out[at] = Math.min(255, cover[m] * 255 * edge); out[at + 1] = Math.min(255, light[m] * 170 * edge); }
      }
    });
  } return out;
}
