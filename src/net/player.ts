/** The page of a player in an online race with a referee (referee.ts): what goes to him, and what becomes of his words.
 *
 * The own car answers at once. The same physics runs here, a little ahead of the referee: by the way that the controls need to him, and some hundredths of a second to spare. So he has them before he needs them and comes to the same numbers. Only when he says something else about a step that is over (somebody has pushed the car, controls came too late)
 * the car is put where he says it was, all steps since then are made again with the controls of the player, and the picture passes over to it within a tenth of a second.
 * The other cars are driven on from his last word with the feet on the pedals that they had then, as in the race for two (game/rival.ts). So they are seen, heard and touched where they are now.
 * Rules, places, penalties, dents that stay and times are his business; here they are only shown. No DOM in here. */
import { DRIVINGS, type CarEvent, type CarState, type HudState, type RunResult } from '../types.ts';
import { Copied, alike } from '../damage/copy.ts';
import { PARTS, type DamageNow } from '../damage/types.ts';
import { Clock, PONG } from '../game/clock.ts';
import { Field, LAST } from '../game/field.ts';
import type { Game, Mate } from '../game/game.ts';
import { clamp, sst } from '../game/mat.ts';
import { fingerprint } from '../game/record.ts';
import { FLAG, H, Past, pose, Rival, wordSize } from '../game/rival.ts';
import { Tape } from '../game/tape.ts';
import type { Track } from '../world/track.ts';
import { NOBODY } from '../physics/collide.ts';
import { newInput, type DriverMode } from '../physics/driver.ts';
import { copyBody, depth, newBody, overlap, type Body } from '../physics/meet.ts';
import { DT } from '../physics/params.ts';
import { after, fromTurn, newCarState, noTurn, toTurn } from '../physics/state.ts';
import { cleanName } from './name.ts';
import { SEATS, TALK, TOLD, type Done, type Line, type Starter } from './referee.ts';
import { AGAIN, bytesOf, changeOf, goesOn, loosen, numbersOf, packKeys, pressOf, readCar, type Press, type Word } from './words.ts';

/** s of the countdown, and the steps until it is over: one more than 5 / DT, because 5 − 2400 · DT is not quite nothing. */
const COUNT = 5, GO = (() => { let c = COUNT, k = 0; while (c > 0) { c -= DT; k++; } return k; })();
/** ms that the controls shall be there before they are needed: at first, and what is kept when it is known how evenly they arrive. It grows at once when it gets less than `least` and shrinks slowly, `step` ms a second, when it has been more for `memory` ms; never more than `most`.
 * On ordered lines a lost packet holds up everything behind it for a fifth of a second. To be ahead of that all the time would make the others far more uncertain, and every hit with them; controls that come late now and then cost only a few centimetres. So there it covers all but `share` of the messages, and changes by `gently` ms at most.
 * On a line that really loses messages `twice` ms more: when both copies of a change are lost, the next message brings it a picture later. */
const SPARE = { first: 30, least: 9, calm: 14, step: 2, memory: 6000, most: 250, share: .08, gently: 12, twice: 13 };
/** The own car is where the referee has it, as far as so much: m, the sine of half the angle (.3°), m/s. */
const SAME = { way: .02, turn: .0026, speed: .1 };
/** Steps that are remembered; ms between two messages, and on an ordered line when nothing is new; steps of a picture. */
const PAST = 512, SAY = 1000 / 60 - 1.5, STILL = 48, ROW = 8;
/** The picture makes up a correction with this time constant, s; from so many metres on it jumps. */
const EASE = .035, FAR = 6;
/** What a contact has to stand when words are late, as in the race for two (game/online.ts): older than so many steps; so many metres deeper by a new word, or by one step; apart again. ms without a word about a car until nobody can touch it, until it fades. */
const STALE = Math.round(.4 / DT), SPRUNG = .06, LEAP = .2, OUT = .02, QUIET = 900, FADE = 1500;
/** m between two cars from which on nobody has to look whether they touch, and as long as they may touch at once; s that the clock may be behind before the race makes it up at once, and before it leaves out what has been. */
const REACH = 8, BESIDE = 5.5, LATE = .25, ASLEEP = 2;
/** ms without new blows until the own car takes the dents that the referee has seen. */
const SETTLED = 700;
const HERE = newBody(), THERE = newBody(), Q = noTurn(), SEEN = noTurn();

/** Where the own car was after every step of the last second. */
class Trail {
  private a = new Float64Array(PAST * 13); private at = new Int32Array(PAST).fill(-1);
  clear() { this.at.fill(-1); }
  put(tick: number, b: { pos: Float64Array; vel: Float64Array; rot: Float64Array; q: Float64Array }) { const k = tick % PAST, o = k * 13, a = this.a; a.set(b.pos, o); a.set(b.vel, o + 3); a.set(b.rot, o + 6); a.set(b.q, o + 9); this.at[k] = tick; }
  /** Does the word say the same about its step? null = that step is not known here. */
  same(m: Float32Array): boolean | null {
    const t = m[H.tick], k = t % PAST, a = this.a, o = k * 13, p = H.size; if (this.at[k] !== t) return null; const d = (i: number) => a[o + i] - m[p + i]; if (Math.hypot(d(0), d(1), d(2)) > SAME.way || Math.hypot(d(3), d(4), d(5)) > SAME.speed) return false;
    let dot = 0; for (let i = 9; i < 13; i++) dot += a[o + i] * m[p + i]; return 1 - dot * dot < SAME.turn * SAME.turn;
  }
}

interface Post { index: number; tick: number; sure: boolean; own: boolean }

/** Somebody else in the race, as the player sees and hears him. */
export class Foe {
  readonly id: number; name: string; bot: boolean; readonly rival: Rival; readonly copy = new Copied(); readonly damage: DamageNow; readonly tape = new Tape();
  /** how clearly he may be seen, 0 … 1; no word about him for so long that nobody should hear him either */ seen = 1; quiet = false;
  /** can touch the own car now, but without a blow */ armed = false; soft = false; /** the computer has his wheel, because he is not there */ guest = false; heardAt = 0; pending: CarEvent[] = []; /** before news: how deep he stood in the own car; the step from which on he is driven again, −1 = no news */ was = 0; from = -1; private deep = 0; private cuts = 0; private evAt = 0; private taped = newCarState();
  constructor(track: Track, who: Starter) { this.id = who.id; this.name = who.name; this.bot = who.bot; this.rival = new Rival(track); this.damage = { state: this.copy, t: 0 }; }
  get car() { return this.rival.car; } get events() { return this.rival.events; }

  /** The last word was read, he stands in his step again: may he and the own car touch each other? was = how deep they stood in each other before. */
  meet(own: Body, was: number, free: boolean, age: number) {
    const b = this.rival.body; if (!free) { this.armed = this.soft = false; return; } if (!this.armed) { this.armed = true; this.soft = near(own, b, REACH) && overlap(own, b); this.deep = 0; return; }
    const deep = near(own, b, REACH) ? depth(own, b) : 0; if (age > STALE || deep > was + SPRUNG || deep > this.deep + LEAP) this.soft = true; else if (deep < OUT) this.soft = false; this.deep = deep;
  }
  stamp() { const R = this.rival, T = this.tape; if (R.cuts !== this.cuts) { this.cuts = R.cuts; T.jump(); } R.stamp(this.taped); T.add(this.taped); }
  begin(s: number, d: number, driving: Starter['driving'], now: number) { this.rival.place(s, d, GO, driving); this.cuts = this.rival.cuts; this.copy.clear(); this.tape.clear(); this.pending.length = 0; this.armed = this.soft = this.guest = false; this.heardAt = now; this.seen = 1; this.quiet = false; this.evAt = 0; }
  play(t: number, was: number) { const T = this.tape, E = T.events, R = this.rival; if (!T.n) return; T.at(t, R.car); if (T.jumped(was, t)) R.cuts++; if (t < was || t > was + .1) { for (this.evAt = 0; this.evAt < E.length && E[this.evAt].t <= t;) this.evAt++; return; } while (this.evAt < E.length && E[this.evAt].t <= t) R.events.push(E[this.evAt++].e); }
}
const near = (a: Body, b: Body, m: number) => { const x = a.pos[0] - b.pos[0], y = a.pos[1] - b.pos[1]; return x * x + y * y < m * m; };

export class Player implements Mate {
  /** lobby: no race · go: the referee has named the moment · race · over: the own car is at the finish */ state: 'lobby' | 'go' | 'race' | 'over' = 'lobby';
  readonly game: Game; readonly clock = new Clock(); line: Line | null = null;
  /** who takes part, in the order of the grid; the others as they are seen; who is in front (seats), and s behind the one before */ cars: Starter[] = []; readonly foes: Foe[] = []; order: number[] = []; gaps: number[] = []; you = 0;
  /** the result, as the referee has it: who has arrived; for the others at the end what they would have needed */ readonly results = new Map<number, Done>(); readonly rest = new Map<number, number>(); /** the race is over for everybody */ ended = false;
  /** nothing is heard from the referee */ silent = false; /** can the cars touch each other in this race */ contact = true;
  /** for the numbers in the corner and the tests: corrections of the own car, and how far the picture had to go, m */ fixes = 0; miss = 0; onFix: ((m: number) => void) | null = null;
  readonly place = { s: 0, d: 0 };

  private now: () => number; private n = 0; private t0 = 0; private offset = 0; /** ms that the race here is ahead of the referee's */ lead = 0; private size: number; private last = 0; private grid: Field;
  private presses: Press[] = []; private serial = 0; private number = 0; private from = -1; private saidAt = -1e9; private saidSerial = -1; private wish = false;
  private word: Word | null = null; private jumps = 1; private enter = false; /** the beginning of a race and all that came after it, until it is known what time it is at the referee's */ private waits: any[] | null = null; private loose = false; private heardAt = 0; private trail = new Trail(); private past = new Past(); private ahead = newBody(); private touched: Body[] = [];
  private off = new Float64Array(3); private tilt = noTurn(); private a = newCarState(); private inp = newInput(); private mode: DriverMode = { analogSteer: false, analogPedals: false, help: 0, gearbox: 'auto' }; private broken: Uint8Array;
  /** how early the controls came lately, and when the lead was changed */ private early: { t: number; ms: number }[] = []; private moves: { t: number; ms: number }[] = []; private easedAt = 0; /** how far the race here was behind its own clock lately: it makes that up by itself */ private lags: { t: number; ms: number }[] = [];
  /** the own dents as the referee has seen them */ private truth = new Copied(); private truthAt = 0; private hitAt = 0; private checked = -1; private noises: { type: string; t: number }[] = []; private parked = false;

  constructor(game: Game, now: () => number = () => performance.now()) { this.game = game; this.now = now; this.size = wordSize(game.body, game.driver); this.grid = new Field(game.track); this.broken = new Uint8Array(game.track.solids.length); this.lies.broken = new Uint8Array(game.track.solids.length); game.mate = this; }
  /** Is the own car in a race that goes on, and does the referee not know that any more? on = he says that there is a race to go on with. */
  lost(on: boolean) { return !on && !this.ended && (this.state === 'go' || this.state === 'race') && !this.results.has(this.you); }
  /** The number that the referee has to have as well: the same road, the same physics. */
  get board() { return fingerprint(this.game.track, this.game.driving) * 100 + TALK; }
  get lane() { return this.on || this.state === 'go' ? this.place.d : 0; }
  /** The own car takes part in a race, on the stage or behind the finish; `live`: and nobody looks at a replay of it. */
  get on() { return this.state === 'race' || this.state === 'over'; }
  get live() { return this.on && this.game.phase !== 'replay'; }
  /** The moment on the own clock at which the countdown begins. */
  private get start() { return this.t0 - this.offset - this.lead; }

  // ---------------------------------------------------------------- the room
  /** The line to the referee is there, or there again. */
  linked(line: Line) { this.line = line; this.clock.clear(); this.heardAt = this.now(); }
  cut() { this.line = null; this.waits = null; }
  /** Back to the room; the others may still drive. */
  lobby() { this.done(); this.game.toMenu(); }
  /** The game decides about its car by itself again: a race without a referee can follow. */
  done() { this.state = 'lobby'; this.leave(); }
  private leave() { const me = this.game.me; me.judged = false; me.wheel = ''; this.word = null; this.enter = false; this.straight(); this.game.body.body.others = NOBODY; }
  private straight() { this.off.fill(0); this.tilt.set([0, 0, 0, 1]); }

  /** The referee has said that the race begins, or that it runs and the own car is in it. */
  private begins(o: any) {
    if (this.clock.rtt === Infinity) { this.waits = [o]; return; } this.waits = null;
    if (!Array.isArray(o.cars) || !Number.isInteger(o.n) || !Number.isFinite(o.t0)) return; const cars = (o.cars as any[]).flatMap((q): Starter[] => Number.isInteger(q?.id) && q.id >= 0 && q.id < SEATS && DRIVINGS.includes(q.driving) ? [{ id: q.id, name: cleanName(q.name), bot: q.bot === true, driving: q.driving }] : []), T = this.game.track, k = cars.findIndex(q => q.id === o.you); if (k < 0) return; this.n = o.n; this.t0 = o.t0; this.you = o.you; this.cars = cars; this.contact = o.touch === true; this.parked = false;
    this.offset = this.clock.offset; this.lead = this.clock.rtt / 2 + Math.max(0, this.clock.slow - this.clock.rtt) + SPARE.first; this.early.length = this.moves.length = this.lags.length = 0; this.easedAt = this.now(); this.state = 'go'; Object.assign(this.place, this.grid.place(k));
    this.foes.length = 0; for (const [i, q] of cars.entries()) if (i !== k) { const f = new Foe(T, q); f.rival.near = tick => this.around(f, tick); this.foes.push(f); const at = this.grid.place(i); f.begin(at.s, at.d, q.driving, this.now()); } if (o.again) { this.run(); this.jump(this.now()); }
  }
  /** The clock of the race begins. */
  private run() {
    const G = this.game; this.state = 'race'; this.trail.clear(); this.past.clear(); this.presses.length = 0; /* messages and changes are counted on: old ones may still be on their way */ this.from = -1; this.wish = false; this.word = null; this.jumps = 1; this.enter = this.loose = this.ended = this.silent = false; this.straight(); this.results.clear(); this.rest.clear(); this.order = this.cars.map(c => c.id); this.gaps = this.cars.map(() => 0); this.fixes = 0; this.truth.clear(); this.checked = this.truth.version; this.truthAt = this.hitAt = 0; this.noises.length = this.fallen.length = this.known = this.lies.brokenList.length = 0; this.lies.broken.fill(0); const t = this.now(); this.heardAt = t; for (const f of this.foes) f.heardAt = t;
    G.race(); G.me.judged = true; G.me.wheel = '';
  }
  /** The race has gone on without this page: the car is taken where it is now. */
  private jump(t: number) { const me = this.game.me, tick = Math.max(0, Math.floor((t - this.start) / 1000 / DT)); me.tick = tick; me.count = Math.max(0, COUNT - tick * DT); me.clock = Math.max(0, tick * DT - COUNT); this.enter = true; this.trail.clear(); this.past.clear(); this.presses.length = 0; for (const f of this.foes) f.rival.trace.clear(); }

  // ---------------------------------------------------------------- once per picture, instead of game.update
  update(dt: number) {
    const t = this.now(), G = this.game, m = this.line && this.clock.ask(t); this.last = t; if (m) this.line!.fast(bytesOf(m)); for (const f of this.foes) f.events.length = 0; if (this.waits && this.clock.rtt < Infinity) for (const o of this.waits.splice(0)) this.told(o); if (this.state === 'go' && t >= this.start) this.run(); if (this.state === 'lobby' && !this.parked) this.park();
    if (this.live) { const far = (t - this.start) / 1000 - G.time - dt, L = this.lags; let more = far; if (far > ASLEEP) this.jump(t); else if (far > LATE) { G.skip(far); for (const f of this.foes) f.events.length = 0; } else dt += more = clamp(far * .1, -.08 * dt, .08 * dt); L.push({ t, ms: (far - more) * 1000 }); while (L[0].t < t - 1500) L.shift(); }
    G.update(dt); if (this.live) { this.hear(t); this.say(t); } for (const f of this.foes) { f.damage.t = G.damage.t; this.look(f, t, dt); } this.silent = this.on && !this.ended && t - this.heardAt > QUIET;
  }
  /** The page cannot be seen, so no picture asks for an update, but a word has arrived: the race goes on. */
  wake() { const t = this.now(); if (t - this.last > 60) this.update(Math.min((t - this.last) / 1000, .1)); }
  /** In the room nobody else stands beside the own car: who is there says the list. */
  private park() { this.parked = true; this.foes.length = 0; }

  // ---------------------------------------------------------------- the steps of the physics (Mate)
  begin(tick: number, n: number) {
    if (!this.on) return; const G = this.game, me = G.me, own = G.body; if (n > 0) this.press(tick);
    // everybody about whom there is news is put where the referee has seen him; then all of them make their steps again together, as in his field
    let first = tick, mine = Infinity; for (const f of this.foes) { const R = f.rival; f.was = f.armed && near(own, R.body, REACH) ? depth(own, R.body) : 0; R.trace.gentle = f.soft; f.from = R.open(tick, this.lies); if (f.from >= 0) first = Math.min(first, f.from); }
    if (n > 0 && this.word && this.word.m[H.tick] <= tick) { const w = this.word; this.word = null; if (this.judge(w, tick)) first = Math.min(first, mine = w.m[H.tick]); }
    for (let j = first; j < tick; j++) { for (const f of this.foes) if (f.from >= 0 && f.from <= j) f.rival.mark(j); if (mine <= j) { copy(own, this.ahead); this.past.put(j, this.ahead); } for (const f of this.foes) if (f.from >= 0 && f.from <= j) f.rival.again(j, null, tick); if (mine <= j) this.redo(j); }
    this.guess(); for (const f of this.foes) if (f.from >= 0) f.rival.shut(); if (mine <= tick) this.redone();
    for (const f of this.foes) { const R = f.rival; f.meet(own, f.was, this.contact && !this.loose && R.heard >= 0 && !(R.flags & FLAG.loose) && this.last - f.heardAt < QUIET, tick - R.heard); }
    if (me.state === 'over') this.hold();
  }
  before() { if (!this.on) return; const tick = this.game.me.tick; copy(this.game.body, this.ahead); this.past.put(tick, this.ahead); for (const f of this.foes) f.rival.mark(tick); this.game.body.body.others = this.around(null, tick); }
  after(tick: number, last: boolean) { if (!this.on) return; this.trail.put(tick + 1, this.game.body); for (const f of this.foes) f.rival.follow(tick, null, last); this.guess(); }
  /** Everybody whom somebody can touch in a step (null = the own car), where they were before it. */
  private around(who: Foe | null, tick: number): readonly Body[] {
    if (!this.contact) return NOBODY; const L = this.touched, me = who ? who.rival.trace.get(tick) : this.past.get(tick); L.length = 0; if (!me) return NOBODY; if (who) { const b = who.armed ? this.past.get(tick) : null; if (b && near(me, b, REACH)) { b.gentle = who.soft; b.id = this.you; L.push(b); } if (who.rival.flags & FLAG.loose) return NOBODY; }
    for (const f of this.foes) { if (f === who || (who ? (f.rival.flags & FLAG.loose) > 0 : !f.armed)) continue; const b = f.rival.trace.get(tick); if (!b || !near(me, b, REACH)) continue; b.gentle = who ? false : f.soft; b.id = f.id; L.push(b); } return L.length ? L.slice() : NOBODY;
  }
  /** What the hands do from this step on. */
  private press(tick: number) {
    const me = this.game.me, L = this.presses; if (this.from < 0) this.from = tick; if (me.state === 'over') return; const p = pressOf(tick, me.inp, me.mode, this.wish), was = L[L.length - 1]; this.wish = false; if (was && goesOn(was, p)) return; L.push(p); this.serial++;
    while (L.length > AGAIN && L[1].tick < tick - PAST) L.shift();
  }
  back() { if (this.game.me.running) this.wish = true; }
  /** Behind the finish the referee brings the car to a stand: his feet are on the pedals. */
  private hold() { const me = this.game.me; if (me.wheel === 'word') { Object.assign(me.inp, this.inp); Object.assign(me.mode, this.mode); } }

  /** The referee has said where the own car was. When the steps since then have to be made again the car stands there now. */
  private judge(w: Word, tick: number): boolean {
    const G = this.game, me = G.me, B = G.body, m = w.m, over = (m[H.flags] & FLAG.done) > 0, put = m[H.jumps] !== this.jumps || this.enter, T = m[H.tick]; me.pen = m[H.fines]; this.loose = (m[H.flags] & FLAG.loose) > 0; if (T < tick - PAST + 2) { this.enter = true; return false; }
    if (over && me.state === 'over') { const f = m[H.flags], i = this.inp, q = this.mode; me.wheel = f & FLAG.computer ? 'still' : 'word'; i.steer = m[H.steer]; i.throttle = m[H.throttle]; i.brake = m[H.brake]; i.handbrake = m[H.handbrake]; i.nitro = m[H.nitro]; i.shiftUp = i.shiftDown = false; q.help = m[H.help] / 100; q.gearbox = f & FLAG.manual ? 'manual' : 'auto'; q.analogSteer = (f & FLAG.steer) > 0; q.analogPedals = (f & FLAG.pedals) > 0; q.rim = (f & FLAG.rim) > 0; this.hold(); }
    // all as expected, and nobody beside us of whom there is news: nothing to do
    if (!put && this.trail.same(m) === true && !this.foes.some(f => f.armed && f.from >= 0 && near(B, f.rival.body, BESIDE))) return false; const a = this.a, off = this.off, p = this.was; this.placed = put; if (put) { this.jumps = m[H.jumps]; this.enter = false; me.put(B.s, B.d); this.straight(); } else B.write(a);
    p[0] = a.x + off[0]; p[1] = a.y + off[1]; p[2] = a.z + off[2]; after(this.tilt, toTurn(a, Q), this.wasTurn);
    const C = B.body; this.touch = C.onTouch; this.noise = B.events.length; this.real = C.broken; this.laid = C.brokenList.length; C.onTouch = null; me.driver.carry(m, B.carry(m, H.size, true), true); C.drift.fill(0);
    // posts that fell in these steps stand again
    const now = this.broken; now.set(C.broken); this.later.length = 0; for (const q of this.fallen) if (q.tick >= T) { now[q.index] = 0; if (!q.own) this.later.push(q); } C.broken = now; const i = this.i, q = this.q; Object.assign(i, over ? me.inp : newInput()); Object.assign(q, me.mode); this.k = over ? this.presses.length : 0; return true;
  }
  /** What the picture showed before, and what is put back afterwards. */
  private was = new Float64Array(3); private wasTurn = noTurn(); private placed = false; private touch: Game['body']['body']['onTouch'] = null; private noise = 0; private real: Uint8Array = new Uint8Array(0); private laid = 0; private i = newInput(); private q: DriverMode = { ...this.mode }; private k = 0;
  /** One step once more, with the controls that the player had in it and against the others as they are known now. Only the car: rules, dents and noises have had their turn. */
  private redo(j: number) {
    const G = this.game, me = G.me, B = G.body, L = this.presses, i = this.i, q = this.q; while (this.k < L.length && L[this.k].tick <= j) { const p = L[this.k++], c = changeOf(p); Object.assign(i, c.inp); Object.assign(q, c.mode); if (p.tick < j) i.shiftUp = i.shiftDown = false; }
    for (const p of this.later) if (p.tick < j) this.broken[p.index] = 1; B.body.others = this.around(null, j); if (me.wheel === 'still') B.step(me.driver.out); else { const wait = j < GO; i.clutch = wait ? 1 : 0; const c = me.driver.step(i, q); if (wait) c.brake = 1; i.shiftUp = i.shiftDown = false; B.step(c); } this.trail.put(j + 1, B);
  }
  private redone() {
    const B = this.game.body, C = B.body, list = C.brokenList, a = this.a, off = this.off, p = this.was, broken = this.real; C.onTouch = this.touch; B.events.length = this.noise; C.broken = broken; for (const index of list.splice(this.laid)) if (!broken[index]) { broken[index] = 1; list.push(index); } if (this.placed) { this.fixes++; return; }
    B.write(a); const x = p[0] - a.x, y = p[1] - a.y, z = p[2] - a.z, miss = Math.hypot(x - off[0], y - off[1], z - off[2]); off[0] = x; off[1] = y; off[2] = z; after(this.wasTurn, toTurn(a, Q), this.tilt, true); if (miss > FAR) this.straight(); if (miss > 1e-3) { this.miss = miss; this.fixes++; this.onFix?.(miss); }
  }

  // ---------------------------------------------------------------- the picture
  /** What the picture still adds to the own car. */
  adds(c: CarState) { const o = this.off, q = this.tilt; if (!this.on || (Math.abs(o[0]) + Math.abs(o[1]) + Math.abs(o[2]) < 1e-6 && Math.hypot(q[0], q[1], q[2]) < 1e-7)) return; c.x += o[0]; c.y += o[1]; c.z += o[2]; fromTurn(after(q, toTurn(c, Q), SEEN), c); for (const w of c.wheels) { w.x += o[0]; w.y += o[1]; w.z += o[2]; } }
  show(k: number, dt: number) {
    if (!this.on) return; const o = this.off, q = this.tilt, h = Math.exp(-dt / EASE), r = q[3] < 0 ? -h : h; for (let i = 0; i < 3; i++) { o[i] *= h; q[i] *= r; } q[3] = Math.sqrt(Math.max(0, 1 - q[0] * q[0] - q[1] * q[1] - q[2] * q[2])); for (const f of this.foes) { f.rival.show(k, dt); if (f.armed) f.rival.apart(this.game.car); }
  }
  stamp() { if (this.on) for (const f of this.foes) f.stamp(); }
  play(t: number, was: number) { for (const f of this.foes) f.play(t, was); }
  moved() { /* the referee has done it */ }
  finished(_r: RunResult) { void _r; this.state = 'over'; }
  places(h: HudState) {
    if (!this.on || this.cars.length < 2) { if (h.race) h.race = null; return; } const r: NonNullable<HudState['race']> = h.race ??= { place: 0, of: 0, ahead: null, behind: null, at: [], cars: [] }, k = this.order.indexOf(this.you), n = this.order.length; r.of = n; r.place = k + 1; r.silent = this.silent; r.left = this.left; r.ahead = k > 0 ? this.gaps[k] : null; r.behind = k < n - 1 ? this.gaps[k + 1] : null; r.at.length = r.cars.length = this.foes.length; this.foes.forEach((f, i) => { r.at[i] = this.game.track.part(f.car.s); r.cars[i] = f.id; });
  }
  /** Seconds until the race is over for the own car, as soon as the first one is at the finish. The referee has said when that was: his time without the penalties. The own clock counts the same steps as his, so a car that is there before the 0 is in time, however long the way to him is. */
  private get left(): number | null { if (this.state !== 'race' || this.ended || !this.results.size) return null; let first = Infinity; for (const q of this.results.values()) first = Math.min(first, q.time! - q.pen); return clamp(first + LAST - this.game.me.clock, 0, LAST); }
  /** He is as solid as he feels: while the cars cannot touch he fades where one would drive into the other, and where he hides the own car from the camera. */
  private look(f: Foe, t: number, dt: number) {
    const G = this.game, a = G.car, b = f.car, since = this.ended ? 0 : t - f.heardAt; f.quiet = !this.on || (G.phase !== 'replay' && since > FADE); let want = this.on ? 1 : 0, sn = Math.sin(b.yaw), cs = Math.cos(b.yaw);
    if (this.on && G.phase !== 'replay') { if (since > FADE) want = .4; if (!f.armed) { const x = a.x - b.x, y = a.y - b.y; want *= .3 + .7 * sst(.1, 1.5, Math.hypot(Math.max(0, Math.abs(x * cs - y * sn) - 1.8), Math.max(0, Math.abs(x * sn + y * cs) - 3.9))); } } else if (this.on && !this.contact) want = 1 - .7 * sst(.12, .5, depth(pose(a, HERE), pose(b, THERE)));
    if (G.view.mode !== 'cockpit' && G.view.mode !== 'bonnet') { const m = G.view.matrix, x = m[12] - b.x, y = m[13] - b.y; want *= sst(.3, 2.4, Math.hypot(Math.max(0, Math.abs(x * cs - y * sn) - .9), Math.max(0, Math.abs(x * sn + y * cs) - 2), Math.max(0, m[14] - b.z - 1.35))); }
    f.seen = clamp(f.seen + (want - f.seen) * (1 - Math.exp(-dt / .12)), 0, 1); if (Math.abs(want - f.seen) < .004) f.seen = want;
  }

  // ---------------------------------------------------------------- talking
  /** The controls, and as long as nothing changes a sign of life. */
  private say(t: number) { const L = this.line; if (!L || this.from < 0 || t - this.saidAt < (this.serial === this.saidSerial && L.kind !== 'loose' ? STILL : SAY)) return; const to = this.game.me.tick; /* nothing is new: it is as if something had been new in this picture, so the referee can say how early it came */ if (this.serial === this.saidSerial) this.from = Math.max(this.from, to - ROW); this.saidAt = t; const m = packKeys({ race: this.n & 255, number: this.number = (this.number + 1) & 255, from: this.from, to, serial: this.serial, list: this.presses }); this.from = -1; L.fast(m); if (L.kind === 'loose' && this.serial !== this.saidSerial) L.fast(m); this.saidSerial = this.serial; }
  /** Bytes have arrived. */
  heard(a: Uint8Array) { for (const b of loosen(a)) this.one(b); }
  private one(a: Uint8Array) {
    const t = this.now(), m = numbersOf(a); if (m) { if (m[0] === PONG) this.clock.hear(m, t); return; } const w = this.on ? readCar(a, this.size) : null; if (!w || w.race !== (this.n & 255) || w.m[H.tick] > this.game.time / DT + 960) return; this.heardAt = t;
    if (w.seat === this.you) { if (!this.word || w.m[H.tick] > this.word.m[H.tick]) this.word = w; if (w.margin < 32000) this.time(t, w.margin * DT * 1000); return; } const f = this.foes.find(q => q.id === w.seat); if (f) { f.heardAt = t; f.guest = w.guest; f.rival.hear(w.m); }
  }
  /** The controls came so many ms before the referee needed them. */
  private time(t: number, ms: number) {
    // whatever was changed since those controls were sent is not in it yet, and a picture that came late here is not the fault of the line
    const way = (this.clock.rtt === Infinity ? 200 : this.clock.rtt) + 120; for (const q of this.moves) if (q.t > t - way) ms += q.ms; let lag = this.lags[0]?.ms ?? 0; for (const q of this.lags) if (q.t <= t - way) lag = q.ms; else break; ms += lag; const L = this.early, M = this.moves; L.push({ t, ms }); while (L.length && L[0].t < t - SPARE.memory) L.shift(); while (M.length && M[0].t < t - 2000) M.shift(); let least = Infinity; for (const q of L) least = Math.min(least, q.ms); const calm = t - this.easedAt > 1000 && L[0].t < t - SPARE.memory * .7;
    let by = 0; if (this.line?.kind !== 'loose') { if (L.length > 12 && t - this.easedAt > 400) { const low = L.map(q => q.ms).sort((a, b) => a - b)[Math.floor(L.length * SPARE.share)]; if (low < SPARE.least) by = Math.min(SPARE.gently, SPARE.least + 6 - low); else if (calm && low > SPARE.calm) by = -Math.min(3 * SPARE.step, low - SPARE.calm); if (by) this.easedAt = t; } }
    else if (ms < SPARE.least + SPARE.twice) by = Math.min(SPARE.least + SPARE.twice + 6 - ms, 80, SPARE.most + this.clockWay - this.lead); else if (least > SPARE.calm + SPARE.twice && calm) { by = -Math.min(SPARE.step, least - SPARE.calm - SPARE.twice); this.easedAt = t; } if (!by) return; this.lead += by; M.push({ t, ms: by }); for (const q of L) q.ms += by;
  }
  private get clockWay() { return this.clock.rtt === Infinity ? 100 : this.clock.rtt / 2; }

  /** A message has arrived. Messages of the room are not for here. */
  told(o: any) {
    if (typeof o !== 'object' || !o) return; if (o.k === 'go') { this.begins(o); return; } if (this.waits) { this.waits.push(o); return; } if (o.n !== this.n || !this.on) return; this.heardAt = this.now();
    if (o.k === 'news') { if (Array.isArray(o.l)) for (const q of o.l) if (Array.isArray(q)) this.learn(q[0], q[1], q[2]); this.fall(o.b); }
    else if (o.k === 'places') { const same = (L: unknown) => Array.isArray(L) && L.length === this.cars.length && L.every(Number.isFinite); if (same(o.o) && same(o.g)) { this.order = o.o; this.gaps = o.g.map((x: number) => x / 100); } }
    else if (o.k === 'over') { if (!this.cars.some(c => c.id === o.id) || !(o.time > 0) || !(o.pen >= 0) || !Array.isArray(o.splits)) return; this.results.set(o.id, { id: o.id, time: o.time, pen: o.pen, splits: o.splits, top: o.top }); if (o.id === this.you && this.game.me.state === 'race') this.game.me.arrive(o.time, o.pen); }
    else if (o.k === 'end') { if (!Array.isArray(o.l)) return; this.ended = true; for (const q of o.l) if (Array.isArray(q) && q[1] > 0) this.rest.set(q[0], q[1]); /* not there in time: it is over for him as well */ const me = this.game.me; if (me.state === 'race') me.arrive(this.rest.get(this.you) ?? me.total, me.pen); }
    else if (o.k === 'anew') { for (const f of this.foes) f.copy.clear(); this.truth.clear(); }
  }
  /** Everybody's line of the result, the winner first; time null = still on the way. */
  table(): Done[] { const at = (id: number) => { const k = this.order.indexOf(id); return k < 0 ? 99 : k; }; return this.cars.map(c => this.results.get(c.id) ?? { id: c.id, time: null, pen: 0, splits: [], top: 0 }).sort((a, b) => Number(a.time === null) - Number(b.time === null) || (a.time !== null && b.time !== null ? a.time - b.time : 0) || at(a.id) - at(b.id)); }

  // ---------------------------------------------------------------- dents, noises, posts
  private learn(id: number, c: any, e: any) {
    const f = this.foes.find(q => q.id === id), t = this.game.me.tick / 480, L = Array.isArray(e) ? e.flatMap(r => eventOf(r)) : []; if (f) { if (c) f.copy.take(c); f.pending.push(...L); return; } if (id !== this.you) return; if (c) { this.truth.take(c); this.truthAt = t; }
    // a blow that nobody has expected here: it is heard as soon as it is known
    for (const x of L) if (x.type !== 'scrape' && !this.noises.some(q => q.type === x.type && Math.abs(q.t - x.t) < .6)) this.extra.push(x);
  }
  private extra: CarEvent[] = []; /** posts that lie on the ground, and in which step each fell; own = the own car has run over it here; until the referee says the same (sure) it may be a wrong guess */ private fallen: Post[] = []; private later: Post[] = []; private known = 0; /** what the referee has said about them */ private lies = { broken: new Uint8Array(0), brokenList: [] as number[] };
  private fall(b: unknown) {
    const C = this.game.body.body, S = this.lies; if (!Array.isArray(b)) return; for (const p of b) { const [i, tick] = Array.isArray(p) ? p : []; if (!Number.isInteger(i) || !(i >= 0 && i < C.broken.length) || !Number.isInteger(tick)) continue; const q = this.fallen.find(x => x.index === i); if (q) { q.sure = true; q.own = false; q.tick = tick; } else this.fallen.push({ index: i, tick, sure: true, own: false }); if (!S.broken[i]) { S.broken[i] = 1; S.brokenList.push(i); } this.lay(i); }
  }
  /** One more lies on the ground, for the own car and for the picture. */
  private lay(i: number) { const C = this.game.body.body, L = C.brokenList; this.mine(); if (C.broken[i]) return; C.broken[i] = 1; L.push(i); this.known = L.length; }
  /** Those that the own car has run over since the last look. */
  private mine() { const L = this.game.body.body.brokenList; if (L.length < this.known) this.known = 0; for (; this.known < L.length; this.known++) { const index = L[this.known]; if (!this.fallen.some(q => q.index === index)) this.fallen.push({ index, tick: this.game.me.tick, sure: false, own: true }); } }
  /** Those that the others have run over here: the own car finds them on the ground, a moment before the referee says so. */
  private guess() { for (const f of this.foes) { const D = f.rival.down; if (!D.length) continue; for (const p of D) if (!this.fallen.some(q => q.index === p.index)) { this.lay(p.index); this.fallen.push({ index: p.index, tick: p.tick, sure: false, own: false }); } D.length = 0; } }
  private hear(t: number) {
    void t; const G = this.game, me = G.me, C = G.body.body, now = me.tick / 480, at = now - G.body.t, E = G.events; for (const f of this.foes) { f.events.push(...f.pending.splice(0)); for (const e of f.events) f.tape.events.push({ t: f.tape.seconds, e }); }
    for (const e of E) if (TOLD.includes(e.type)) { this.noises.push({ type: e.type, t: at + e.t }); this.hitAt = now; } while (this.noises.length && this.noises[0].t < now - 2) this.noises.shift(); for (const e of this.extra.splice(0)) { this.noises.push({ type: e.type, t: e.t }); E.push(e); }
    // posts: those that fell here, and those that the referee has not seen fall within a second
    const L = C.brokenList; this.mine(); this.fallen = this.fallen.filter(q => { if (q.sure || me.tick - q.tick < 720) return true; C.broken[q.index] = 0; const i = L.indexOf(q.index); if (i >= 0) { L.splice(i, 1); this.known--; } return false; });
    // the own dents: those of the referee count, everybody else sees them
    if (this.checked !== this.truth.version && now - this.truthAt > SETTLED / 1000 && now - this.hitAt > SETTLED / 1000) { this.checked = this.truth.version; if (!alike(me.hurt, this.truth)) me.hurt.adopt(this.truth); }
  }
}
/** Where a car is before a step, and what it is about to do (as in Field.step). */
function copy(c: Game['body'], o: Body) { const u = c.body.drift; copyBody(c, o); if (Math.abs(u[0]) + Math.abs(u[1]) < .2) { o.vel[0] += u[0]; o.vel[1] += u[1]; } }
function eventOf(r: unknown): CarEvent[] {
  if (!Array.isArray(r) || r.length !== 11 || !r.every(x => typeof x === 'number' && Math.abs(x) < 1e7) || !TOLD[r[0]]) return []; const [type, t, strength, side, wheel, solid, part, top, vx, vy, vz] = r;
  return [{ type: TOLD[type], t, strength: clamp(strength, 0, 1), side: clamp(side, -1, 1), wheel: Number.isInteger(wheel) && wheel >= 0 && wheel < 4 ? wheel : -1, ...(Number.isInteger(solid) && solid >= 0 ? { solid } : {}), ...(Number.isInteger(part) && part >= 0 && part < PARTS.length ? { part } : {}), ...(top ? { top: true } : {}), ...(TOLD[type] === 'hit' ? { vx, vy, vz } : {}) }];
}
