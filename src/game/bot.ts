/** The head of a computer driver in a race: it looks at the road and at the others, and decides where he wants to be: metres beside the line of the plan, and how fast at most. How to steer there is the business of physics/ai.ts.
 *
 * It thinks 24 times a second at fixed steps, never once per picture, and the only chance in it comes from the seed of the race: the same race always gives the same drive. Whoever reaches the finish gets such a head as well: it brings his car to a stand behind the others.
 * What makes a driver good or bad stands in LEVELS (race.ts) and SKILL, nowhere else. */
import type { Racer } from './racer.ts';
import { LEVELS, roll, type Level } from './race.ts';
import { centrePoint } from '../world/track.ts';
import { ROOM } from '../physics/ai.ts';
import { DT } from '../physics/params.ts';
import { clamp } from './mat.ts';

/** Steps between two thoughts. */
export const THINK = 20;
const TICK = THINK * DT;
/** LEVELS says how much longer than the plan somebody needs. The computer driver at its full speed is faster than that plan, which thinks of the tyres alone: with this share of the speed he needs as long as it says. */
const PAR = .915;
/** How the drivers of one field differ: farthest from the ideal line, as a share of the room that the road leaves and in metres at most, and seconds until they have seen that the race has begun. */
const SKILL = { line: .18, most: 1.5, react: [.06, .32] };
/** Distances in metres. long: from middle to middle, two cars that are nearer than this drive side by side; side: from middle to middle with room between the doors, and how near it may get before he brakes; gap: that he leaves to a car in front of him. */
const NEAR = { long: 4.7, side: 2.15, touch: 1.95, gap: 1.2 };
/** Seconds that he looks ahead; m/s² that he counts on when he has to brake for somebody; m/s to the side; seconds for which he stays with a side once he has chosen it; seconds that he waits behind somebody who stands; m/s to the side behind the finish, where he has only 80 m for it. */
const EYES = { ahead: 1.6, brake: 7, move: 3.2, mind: .8, wait: 5, home: 4.6 };
/** Where the cars come to a stand behind the finish: metres to the left and to the right of the middle; on a road that was built wide so far from its edge, because others may still be racing there. */
const PARK = 1.65, KERB = 2.2;
/** Until so many seconds after the start they are all together, on their way into the first bend: more metres to the car in front, and brakes that are used earlier (m/s²). */
const EARLY = { until: 12, gap: 2.6, brake: 5 };

export interface Skill { /** share of the speed of the plan */ pace: number; /** which side of its line he likes, and how much: −1 … 1 */ line: number; /** s */ react: number }
/** The driver number i of n: the first one is the best of them. */
export function skillOf(level: Level, seed: number, i: number, n: number): Skill {
  const L = LEVELS[level], k = n > 1 ? i / (n - 1) : .3, luck = (q: number) => roll(seed, i, q, 11) - .5; return { pace: PAR / (L.best + (L.last - L.best) * k + luck(1) * .012), line: luck(2) * 2, react: SKILL.react[0] + (SKILL.react[1] - SKILL.react[0]) * (luck(3) + .5) };
}
/** Somebody whose race is over, or whose place the computer takes: he is no opponent any more. */
export const CALM: Skill = { pace: 1, line: 0, react: 0 };

/** What he knows of the others. */
export interface Seen { readonly racer: Racer; /** nobody can touch this car at the moment: it was just put back on the road */ readonly loose: boolean }

export class Bot {
  readonly me: Racer; skill: Skill;
  private aside = 0; private jumps = -1; /** the car that he wants to pass, on which side, and for how long he stays with it */ private whom = -1; private way = 0; private mind = 0; private waits = 0; private rude = 0; private P = centrePoint();
  constructor(me: Racer, skill: Skill = CALM) { this.me = me; this.skill = skill; }

  /** all: everybody in the race, i = the own place in that list; stop = how many are already behind the finish. */
  think(all: readonly Seen[], i: number, stop: number) {
    const me = this.me, ai = me.ai, B = me.body, L = ai.plan, T = me.track, v = Math.max(B.speed, 0), s = B.s, d = B.d, over = me.state === 'over', at = s + clamp(5 + v * .38, 6, 32), line = L.offset(at), P = T.sample(at, this.P);
    if (this.jumps !== me.jumps) { this.jumps = me.jumps; this.aside = d - line; this.whom = -1; this.waits = this.rude = 0; } this.mind -= TICK; this.rude -= TICK;
    let lo = ROOM - P.edgeL, hi = P.edgeR - ROOM, want = line + this.skill.line * Math.min(SKILL.most, SKILL.line * Math.max(0, hi - lo)), limit = Infinity; const left = lo, right = hi, early = me.clock < EARLY.until, leave = early ? EARLY.gap : NEAR.gap, brake = early ? EARLY.brake : EYES.brake; if (over) want = (stop & 1 ? 1 : -1) * Math.max(PARK, P.edgeR - KERB); /* the race has ended while he was still on the way: he stops here */ if (over && s < T.stage.finish) limit = 0;
    for (let k = 0; k < all.length; k++) {
      if (k === i || all[k].loose) continue; const o = all[k].racer.body, ds = T.apart(o.s - s), dd = o.d - d; if (ds < -NEAR.long || ds > 14 + v * EYES.ahead) continue; const u = Math.max(0, o.speed);
      if (ds < NEAR.long) { if (dd > 0) hi = Math.min(hi, o.d - NEAR.side); else lo = Math.max(lo, o.d + NEAR.side); if (ds > 0 && Math.abs(dd) < NEAR.touch * .8 && this.rude <= 0) limit = Math.min(limit, Math.max(0, u - .5)); continue; }
      const gap = ds - NEAR.long + .5, fast = v - u; if (gap > 4 + Math.max(0, fast) * EYES.ahead) continue;
      // a slower car in front: past it on the side with more room, the nearer one if there is room on both
      if (!over) {
        const a = o.d - NEAR.side - .1, b = o.d + NEAR.side + .1, canL = a > left, canR = b < right; if (this.whom !== k || this.mind <= 0) { this.way = canL && (!canR || Math.abs(a - d) < Math.abs(b - d)) ? -1 : canR ? 1 : 0; this.whom = k; this.mind = EYES.mind; }
        if (this.way < 0) hi = Math.min(hi, Math.max(a, left)); else if (this.way > 0) lo = Math.max(lo, Math.min(b, right));
      }
      if (Math.abs(dd) < NEAR.touch && this.rude <= 0) limit = Math.min(limit, Math.sqrt(u * u + 2 * brake * Math.max(0, gap - leave)));
    }
    // no room between two others, or between one and the edge: a little slower, then there is
    if (lo > hi) { want = lo > right ? right : hi < left ? left : (lo + hi) / 2; limit = Math.min(limit, Math.max(3, v - 1)); } else want = clamp(want, lo, hi);
    // somebody stands there and does not go on: after a while he is pushed
    if (limit < 2 && v < 1 && !over) { this.waits += TICK; if (this.waits > EYES.wait) { this.waits = 0; this.rude = 3; } } else this.waits = Math.max(0, this.waits - TICK);
    const most = (over ? EYES.home : EYES.move) * TICK; this.aside += clamp(want - line - this.aside, -most, most);
    // nearer to the inside of a bend than the plan: a tighter bend, so slower
    const bend = T.sample(s + v * .7, this.P).curvature, in_ = Math.max(0, this.aside * Math.sign(bend)), out = Math.max(0, me.clock < this.skill.react && me.state === 'race' ? 1 : 0);
    ai.aside = this.aside; ai.pace = (over ? 1 : this.skill.pace) * Math.sqrt(Math.max(.4, 1 - Math.abs(bend) * in_ * 1.3)); ai.limit = out ? 0 : limit;
  }
}
