/** A race: everybody who drives in it, what they do to each other, who is in front, and when it is over.
 *
 * It needs no picture, no page, no keys and no clock of the computer. In a race against bots the game puts the car of the player into it (game.ts); a referee makes all of them itself. There is one set of rules, and this is it.
 *
 * One step: first the state of all cars is copied, then every car makes its step against those copies. So it does not matter who comes first, and both sides of a push see the same. Then dents and rules for everybody. Bots think at fixed steps. What somebody does with wheel and pedals counts from a step on (`at`), whoever he is:
 * the same inputs at the same steps give the same race, to the last bit, here and on another computer. */
import type { DriveInput, Driving } from '../types.ts';
import { centrePoint, type Track } from '../world/track.ts';
import type { DriverMode } from '../physics/driver.ts';
import { NOBODY } from '../physics/collide.ts';
import { copyBody, depth, newBody, type Body } from '../physics/meet.ts';
import { DT } from '../physics/params.ts';
import { Bot, CALM, skillOf, THINK, type Seen, type Skill } from './bot.ts';
import { Keeper, type Kept } from './keep.ts';
import { clamp } from './mat.ts';
import type { Level } from './race.ts';
import { Racer } from './racer.ts';

/** Steps in which nobody can touch a car that was put back on the road; it takes longer while it still stands in somebody. */
const LOOSE = 2 / DT;
/** Metres between two times that are kept to tell who is in front, and by how much. */
const EVERY = 4;
/** The start: metres between two rows, between two cars of a row, and how far the right one stands behind the left one. A road that is wide enough has four in a row. */
export const GRID = { row: 8, side: 3.3, close: 2.9, behind: 2.5, wide: 12 };
/** Back on the road: metres to the next car, seconds that nobody may be away behind that place; how far back a place is looked for (m), and how long: first without anybody who comes, then without anybody who stands there (s). */
const FREE = { long: 6.5, side: 2.2, coming: 2, step: 6, back: 30, calm: 3, most: 8 };
/** Metres behind the start line after which the cars drive as fast as they always do. */
const ROLLING = 100;
/** Seconds after the first one until the race is over for those who are still on the way. Only the referee of online races asks for it. */
export const LAST = 30;

export interface Options { /** cars that can touch each other */ contact?: boolean; seed?: number; level?: Level; driving?: Driving }
/** One of them. */
export interface Seat extends Seen { readonly id: number; readonly racer: Racer; readonly bot: Bot; loose: boolean }
/** What somebody does from a step on. */
export interface Change { tick: number; inp?: Partial<DriveInput>; mode?: Partial<DriverMode>; /** back on the road */ back?: boolean }
export interface Saved { tick: number; first: number; seats: { it: Kept; hurt: unknown; next: Change[] }[]; broken: Uint8Array; list: number[] }

class Place implements Seat {
  readonly id: number; readonly racer: Racer; readonly bot: Bot;
  loose = false; /** he can be touched again from this step on */ until = 0; jumps = 0;
  /** times at every EVERY metres, seconds without the penalties */ marks: Float64Array; passed = 0; /** he waits for a free place on the road, s */ waits = 0;
  readonly ahead: Body = newBody(); readonly near: Body[] = []; next: Change[] = [];
  constructor(id: number, racer: Racer, skill: Skill, marks: number) { this.id = id; this.racer = racer; this.bot = new Bot(racer, skill); this.marks = new Float64Array(marks); this.ahead.id = id; }
}

export class Field {
  readonly track: Track; readonly contact: boolean; readonly seed: number;
  /** steps since the start of the countdown */ tick = 0;
  /** step in which the first one was behind the finish, −1 = nobody yet */ first = -1;
  private list: Place[] = []; private keepers: Keeper[] = []; private P = centrePoint(); private stands: number;

  constructor(track: Track, o: Options = {}) { this.track = track; this.contact = o.contact ?? true; this.seed = o.seed ?? 1; this.stands = Math.ceil((track.stage.finish - track.stage.start) / EVERY) + 1; }
  /** Everybody, in the order in which they came. */
  get seats(): readonly Seat[] { return this.list; }

  /** One more who drives: somebody who is there already (the player with his car), or a new one. skill = the computer drives, and how well; null = somebody will. */
  add(racer: Racer | null = null, skill: Skill | null = null): Seat {
    const L = this.list, me = racer ?? new Racer(this.track), q = new Place(L.length, me, skill ?? CALM, this.stands); me.auto = skill !== null; if (L.length) me.body.body.share(L[0].racer.body.body); me.room = (s, d) => this.free(q, s, d); L.push(q);
    const c = me.body, D = me.driver; this.keepers.push(new Keeper({ q, me, bot: q.bot }, [c.p, D.hands, D.ultra.a, D.arcade.a, me.hurt, q.next, q.near, c.body.broken, c.body.brokenList])); return q;
  }
  /** n bots of a level; the seed decides who they are. */
  bots(n: number, level: Level) { for (let i = 0; i < n; i++) this.add(null, skillOf(level, this.seed, i, n)); }
  /** He leaves: his car goes on without him. */
  leave(id: number) { this.list[id].racer.auto = true; }
  /** The player takes his car with him: nobody looks for a free place for it any more. */
  close() { for (const { racer: me } of this.list) { me.room = null; me.body.body.others = NOBODY; me.ai.aside = 0; me.ai.pace = 1; me.ai.limit = Infinity; } }

  /** Where the k-th one stands at the start; the first ones are in front. */
  place(k: number): { s: number; d: number } {
    const { start } = this.track.stage, P = this.track.sample(start, this.P), wide = P.edgeL + P.edgeR >= GRID.wide, n = wide ? 4 : 2, c = k % n, side = wide ? GRID.close : GRID.side; return { s: start - Math.floor(k / n) * GRID.row - (c & 1) * GRID.behind, d: (P.edgeR - P.edgeL) / 2 + (c - (n - 1) / 2) * side };
  }

  /** Everybody to the start line. order: who stands in front, as numbers of the seats; the countdown in seconds. */
  line(count: number, order: readonly number[] = this.list.map(q => q.id)) {
    this.tick = 0; this.first = -1; this.list[0]?.racer.body.body.mend();
    for (const [k, id] of order.entries()) { const q = this.list[id], me = q.racer, at = this.place(k); me.state = 'race'; me.fresh(); me.count = count; me.put(at.s, at.d); me.events.length = 0; q.loose = false; q.until = q.passed = q.waits = 0; q.jumps = me.jumps; q.next.length = 0; }
  }

  // ---------------------------------------------------------------- one step
  /** From this step on he does something else. What comes too late counts from now on. */
  at(id: number, c: Change) { const N = this.list[id].next; let k = N.length; while (k > 0 && N[k - 1].tick > c.tick) k--; N.splice(k, 0, c); }

  /** What was to count later is forgotten. */
  forget(id: number) { this.list[id].next.length = 0; }

  step() {
    const L = this.list, tick = this.tick, n = L.length;
    for (const q of L) while (q.next.length && q.next[0].tick <= tick) { const c = q.next.shift()!, me = q.racer; Object.assign(me.inp, c.inp); Object.assign(me.mode, c.mode); if (c.back && me.running) me.back(); }
    // ---- where everybody is now
    for (const q of L) { const c = q.racer.body, o = q.ahead, u = c.body.drift; copyBody(c, o); if (Math.abs(u[0]) + Math.abs(u[1]) < .2) { o.vel[0] += u[0]; o.vel[1] += u[1]; } if (q.jumps !== q.racer.jumps) { q.jumps = q.racer.jumps; q.until = tick + LOOSE; q.loose = true; } }
    if (this.contact) {
      for (const q of L) if (q.loose && tick >= q.until) { q.loose = false; for (const o of L) if (o !== q && this.close_(q, o, 25) && depth(q.ahead, o.ahead) > .03) { q.loose = true; break; } }
      for (let i = 0; i < n; i++) { const q = L[i], N = q.near; N.length = 0; if (!q.loose) for (let j = 0; j < n; j++) if (j !== i && !L[j].loose && this.close_(q, L[j], 64)) N.push(L[j].ahead); q.racer.body.body.others = N.length ? N : NOBODY; }
    }
    // ---- everybody against those copies
    if (tick % THINK === 0) { let over = 0; for (let i = 0; i < n; i++) { const q = L[i]; if (q.racer.computer) q.bot.think(L, i, q.racer.state === 'over' ? this.before(q) : over); } }
    for (const q of L) q.racer.drive();
    for (const q of L) { const me = q.racer; me.settle(); this.pass(q); if (me.state === 'over' && this.first < 0) this.first = tick; }
    this.tick++;
  }
  private close_(a: Place, b: Place, most: number) { const x = a.ahead.pos[0] - b.ahead.pos[0], y = a.ahead.pos[1] - b.ahead.pos[1]; return x * x + y * y < most; }
  /** How many came to the finish before him. */
  private before(q: Place) { let n = 0; for (const o of this.list) if (o !== q && o.racer.state === 'over' && (o.racer.endT > q.racer.endT || (o.racer.endT === q.racer.endT && o.id < q.id))) n++; return n; }

  /** Somebody has to go back on the road: a place where nobody is and nobody comes, or null = not yet. */
  private free(q: Place, s: number, d: number): { s: number; d: number } | null {
    q.waits += DT; if (Math.round(q.waits / DT) % THINK !== 1) return null; const P = this.track.sample(s, this.P), w = GRID.side / 2, lanes = [d, clamp(d - 2 * w, 1.1 - P.edgeL, P.edgeR - 1.1), clamp(d + 2 * w, 1.1 - P.edgeL, P.edgeR - 1.1)], { start } = this.track.stage;
    for (let back = 0; back <= FREE.back; back += FREE.step) for (const x of lanes) { const at = Math.max(Math.min(s, start), s - back); if (this.list.every(o => { if (o === q) return true; const B = o.racer.body, ds = this.track.apart(B.s - at), dd = Math.abs(B.d - x); return !(Math.abs(ds) < FREE.long && dd < FREE.side) && !(q.waits < FREE.calm && ds < 0 && -ds < Math.max(0, B.speed) * FREE.coming + FREE.long); })) { q.waits = 0; return { s: at, d: x }; } }
    if (q.waits < FREE.most) return null; q.waits = 0; return { s, d };
  }

  // ---------------------------------------------------------------- who is in front
  private pass(q: Place) { const me = q.racer, { start, finish } = this.track.stage; if (me.state !== 'race' || me.count > 0) return; const s = Math.min(me.body.s, finish); while (q.passed < q.marks.length && start + q.passed * EVERY <= s) q.marks[q.passed++] = me.clock; }
  /** Seconds, with all penalties, that b is ahead of a; both are timed at the last place that both have passed. null = there is none yet. Whoever is behind and slow, or stands, loses more with every second. */
  gap(a: number, b: number): number | null {
    const p = this.list[a], q = this.list[b], x = p.racer, y = q.racer, fines = x.pen - y.pen; if (x.state === 'over' && y.state === 'over') return x.total - y.total; const k = Math.min(p.passed, q.passed) - 1; if (k < 0) return null; const g = p.marks[k] - q.marks[k];
    return (p.passed < q.passed ? Math.max(g, x.clock - q.marks[k + 1]) : p.passed > q.passed ? Math.min(g, p.marks[k + 1] - y.clock) : g) + fines;
  }
  /** Numbers of the seats, the leader first. */
  order(): number[] { const L = this.list; return L.map(q => q.id).sort((a, b) => { const g = this.gap(a, b); return (g === null || g === 0 ? L[b].racer.body.s - L[a].racer.body.s : g) || a - b; }); }
  /** 1 = in front. */
  placeOf(id: number) { return this.order().indexOf(id) + 1; }
  /** Everybody is behind the finish, or has had time enough. */
  get over() { return this.list.every(q => q.racer.state === 'over') || (this.first >= 0 && (this.tick - this.first) * DT > LAST); }
  /** Seconds at the finish with all penalties; for somebody who is still on the way: what he will need, if he goes on as he did so far. */
  total(id: number): number {
    const q = this.list[id], me = q.racer; if (me.state === 'over') return me.total; const L = me.ai.plan, { start, finish } = this.track.stage, time = (a: number, b: number) => { let t = 0; for (let s = a; s < b; s += 2) t += Math.min(2, b - s) / Math.max(L.speed(s), 4); return t; };
    // how he drives, without the way that everybody needs to get going
    const s = clamp(me.body.s, start, finish), from = Math.ceil(ROLLING / EVERY), k = q.passed > 2 * from ? clamp((me.clock - q.marks[from]) / time(start + from * EVERY, s), .9, 3) : 1.15; return me.total + time(s, finish) * k + (q.passed > from ? 0 : 3);
  }

  // ---------------------------------------------------------------- exact copies
  save(): Saved { const b = this.list[0].racer.body.body; return { tick: this.tick, first: this.first, seats: this.list.map((q, i) => ({ it: this.keepers[i].save(), hurt: q.racer.hurt.copy(), next: q.next.map(c => ({ ...c })) })), broken: b.broken.slice(), list: b.brokenList.slice() }; }
  load(o: Saved) {
    this.first = o.first; this.tick = o.tick; const b = this.list[0].racer.body.body; b.broken.set(o.broken); b.brokenList.length = 0; b.brokenList.push(...o.list);
    this.list.forEach((q, i) => { const w = o.seats[i]; this.keepers[i].load(w.it); q.racer.hurt.restore(w.hurt); q.next.length = 0; q.next.push(...w.next.map(c => ({ ...c }))); });
  }
}
