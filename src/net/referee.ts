/** The referee of an online race for up to eight: one program that drives all cars, people and computer drivers, and tells everybody where they are.
 *
 * Players send only what they do with wheel and pedals (words.ts). So nobody can lie about a place or a time, two never disagree about a hit, and the race goes on whoever leaves. The race itself is the Field of the game (game/field.ts), there is no second set of rules. The page of a player is the other end: player.ts.
 *
 * It looks after the room in front of the race as well: who sits there, what the host has chosen, who is ready.
 * It knows no browser, no server and no clock: somebody gives it messages and the time (tools/referees.ts, in the tests a bad line inside of one program). It waits for nobody: controls that come too late count from now on, and whoever says nothing for a while gets a computer driver until he is back. */
import type { Track } from '../world/track.ts';
import type { Stage } from '../world/stages.ts';
import { DRIVINGS, type CarEvent, type CarEventType, type Driving } from '../types.ts';
import { DT } from '../physics/params.ts';
import { Telling, type Changes } from '../damage/copy.ts';
import { skillOf } from '../game/bot.ts';
import { PING, Clock } from '../game/clock.ts';
import { Field, type Seat as Place } from '../game/field.ts';
import { roll } from '../game/race.ts';
import { fingerprint } from '../game/record.ts';
import { wordSize } from '../game/rival.ts';
import { cleanName } from './name.ts';
import { choiceOf, FIRST_CHOICE, keyOf, roadOf, type Choice } from './room.ts';
import { bundle, bytesOf, changeOf, holds, numbersOf, packCar, readKeys, wordOf } from './words.ts';

/** The way to one player. What is fast may get lost or overtake each other, what is sure arrives, in order. */
export interface Line { fast(m: Uint8Array): void; sure(m: object): void; /** loose: what is fast may get lost, but never holds up what comes after it; whatever is new is said twice at once, so one of the two gets through · twin: two ordered lines that are used in turns (wire.ts), a lost packet holds up only one of them · otherwise it holds up everything */ readonly kind?: 'loose' | 'twin' }

/** Goes up when pages and referee could not understand each other any more. */
export const TALK = 4;
/** Seats of a room; steps of the countdown; ms from "all are ready" to its beginning: that long the word may be on its way. */
export const SEATS = 8, WAIT = Math.round(5 / DT), LEAD = 700;
/** Steps between two words about a car: the nearest `most` up to so many metres away, all others there, the next ones, all others; the own car, and as long as somebody is near it. */
const NEAR = { m: 40, every: 16, most: 4, rest: 32 }, MIDDLE = { m: 150, every: 48 }, FAR = 96, OWN = 48;
/** ms without controls after which the computer takes the wheel; steps that it makes at once when it was held up, and s that it is behind before the race is put off instead; steps that controls may lie ahead of the step at which the race is, or should be when it was held up. */
const SILENT = 2000, AT_ONCE = 240, BEHIND = 1, AHEAD = 480;
/** How early controls come is measured against the step at which the race is. When it is more steps behind than this, because the referee was held up, the moment counts at which they arrived: else everybody would believe that he is far too early. */
const CALM = 24;
/** ms between two messages with dents and posts, between two about the places; s that everybody goes on behind the end, to come to a stand. */
const NEWS = 50, PLACES = 250, ROLL_OUT = 14;
/** What only the referee knows for certain about the car of somebody else. */
export const TOLD: CarEventType[] = ['hit', 'scrape', 'crunch', 'shatter', 'torn'];
const NAMES = ['Haldor', 'Kaisa', 'Birk', 'Tilda', 'Runa', 'Odd', 'Signe', 'Einar', 'Liv', 'Torvald', 'Maren'];

/** A line of the result: seconds with all penalties, null = still on the way. */
export interface Done { id: number; time: number | null; pen: number; splits: number[]; top: number }
/** Somebody in the race, as the pages hear of him. */
export interface Starter { id: number; name: string; bot: boolean; driving: Driving }

/** Somebody who sits in the room. */
class Chair {
  readonly id: number; line: Line | null = null; name = ''; ready = false; /** the stage that his page shows (keyOf), and how far it has loaded */ at = ''; far = 0; /** number of his game, null = not said yet */ board: number | null = null; driving: Driving = 'arcade';
  constructor(id: number) { this.id = id; }
}
/** Somebody in the race. */
class Runner {
  readonly who: Starter; readonly place: Place; /** nobody there: the computer has his wheel */ guest = false; /** he has left this race for good, whoever sits on his seat now is somebody else */ left = false; /** his page shows the race: it has the stage */ here = false;
  /** the last change of his controls, the last message, ms of it */ serial = -1; number = -1; heard = 0; /** steps that his controls came too early, the worst since he was told */ margin = Infinity;
  readonly telling = new Telling(); events: number[][] = []; done: Done | null = null; readonly sent = new Int32Array(SEATS).fill(-1e6);
  constructor(who: Starter, place: Place) { this.who = who; this.place = place; }
}

export class Referee {
  choice: Choice; /** the seat that may choose, −1 = nobody is there */ host = -1; readonly chairs: (Chair | null)[] = Array(SEATS).fill(null);
  /** the race that runs or has just been driven, and its number */ field: Field | null = null; n = 0; order: number[] = []; /** it is over for everybody */ ended = false;
  private runners: Runner[] = []; private now = 0; private t0 = 0; private changed = true; private newsAt = 0; private placesAt = 0; private posts = 0; /** posts that lie on the ground, and in which step each fell */ private fell: [number, number][] = []; private said = ''; private buf = new Float32Array(420); private size = 0; private idle = 0; private track: (q: Stage) => Track | null; private seed: number;
  /** for tests and the numbers of the server: controls that came too late */ late = 0;

  /** track: the road of a stage, or null as long as it is not there yet. seed: another one for every room. */
  constructor(track: (q: Stage) => Track | null, seed = 1, choice: unknown = null) { this.track = track; this.seed = seed; this.choice = choiceOf(choice, { ...FIRST_CHOICE, contact: 'on' }); }

  // ---------------------------------------------------------------- the room
  /** Somebody takes the seat k; when he was there before, he gets his car back where it is now. */
  sit(k: number, line: Line) { const c = this.chairs[k] ??= new Chair(k); c.line = line; c.ready = false; c.at = ''; c.far = 0; c.board = null; if (this.host < 0) this.host = k; this.changed = true; const r = this.runner(k); if (r) r.here = false; }
  /** His page shows the stage of the race that he was in. When he is at the finish already, or the race is over, only the result and the dents are missing. The others have to hear first what is new, so that the next news fit for both. */
  private back(c: Chair) {
    const r = this.runner(c.id), goes = this.on(r); if (!r || r.here || !c.line || !this.field || c.at !== this.key || !(goes || r.done || this.ended)) return; this.news(true); r.here = true;
    if (goes) { r.serial = r.number = -1; this.begin(r, c.line, true); } else c.line.sure({ k: 'anew', n: this.n }); this.whole(c.line); if (this.end) c.line.sure(this.end);
  }
  /** There is a race for him to go on with. */
  private on(r: Runner | undefined) { return !!r && !!this.field && !this.idle && !this.ended && !r.done; }
  /** His line is cut. His seat is kept until free(). */
  cut(k: number) { const c = this.chairs[k]; if (!c) return; c.line = null; c.ready = false; this.changed = true; const r = this.runner(k); if (r) r.here = false; }
  /** He has left. Whoever has the next seat may choose now. */
  free(k: number) { this.out(k); this.chairs[k] = null; if (this.host === k) this.host = this.chairs.findIndex(c => c?.line); if (this.host < 0) this.host = this.chairs.findIndex(Boolean); this.changed = true; }
  /** He takes no part in this race any more; the computer drives his car to the finish. */
  private out(k: number) { const r = this.runner(k); if (!r) return; this.lead(r); r.left = true; r.here = false; this.changed = true; }
  get empty() { return !this.chairs.some(Boolean); }
  /** A road that was not there yet has arrived. */
  road() { this.changed = true; }
  /** Does somebody still drive? */
  get racing() { return !!this.field && !this.ended && this.runners.some(r => !r.who.bot && !r.done && !r.left && this.chairs[r.who.id]); }
  private runner(id: number): Runner | undefined { return this.runners.find(r => !r.who.bot && !r.left && r.who.id === id); }
  private all(o: object) { for (const c of this.chairs) c?.line?.sure(o); }
  /** Everybody who takes part and is there. */
  private race(o: object) { for (const r of this.runners) if (r.here) this.chairs[r.who.id]?.line?.sure(o); }

  private room() {
    this.changed = false; const seats = this.chairs.flatMap(c => { if (!c) return []; const r = this.runner(c.id), board = this.board(c.driving), other = c.at === keyOf(roadOf(this.choice)) && c.board !== null && board !== null && c.board !== board; return [{ id: c.id, name: c.name, far: Math.round(c.far * 100) / 100, state: !c.line ? 'away' : other ? 'other' : r && !r.done && !this.ended ? 'races' : c.ready ? 'ready' : c.at !== keyOf(roadOf(this.choice)) ? 'loads' : r?.done ? 'over' : 'here' }]; });
    for (const c of this.chairs) c?.line?.sure({ k: 'room', you: c.id, host: this.host, n: this.n, racing: this.racing, c: this.choice, /** the race that he can go on with */ on: this.on(this.runner(c.id)) ? this.raced : null, /** he was in it, and it is over for him: the result follows */ over: this.over(this.runner(c.id)), seats });
  }
  private over(r: Runner | undefined) { return !!r && (!!r.done || this.ended); }
  /** The number that the page of a player has to have as well: the same road, the same physics. */
  private board(d: Driving): number | null { const T = this.track(roadOf(this.choice)); return T ? fingerprint(T, d) * 100 + TALK : null; }
  /** Everybody who is there wants to start, and has the stage. */
  private ready(): boolean { const L = this.chairs.filter(c => c?.line) as Chair[], key = keyOf(roadOf(this.choice)); return L.length > 0 && L.every(c => c.ready && c.at === key && c.board !== null && c.board === this.board(c.driving)); }

  // ---------------------------------------------------------------- the start
  private go() {
    const T = this.track(roadOf(this.choice)); if (!T) return; const people = this.chairs.filter(c => c?.line) as Chair[], c = this.choice, n = ++this.n, seed = 1 + Math.floor(roll(this.seed, n, 3) * 1e9), driving = (this.chairs[this.host] ?? people[0]).driving, names = NAMES.map((name, i) => [roll(seed, i, 7), name] as const).sort((a, b) => a[0] - b[0]).map(q => q[1]);
    const free = [...Array(SEATS).keys()].filter(i => !this.chairs[i]).slice(0, Math.min(c.bots, SEATS - people.length)), F = this.field = new Field(T, { contact: c.contact !== 'off', seed, level: c.level });
    // computer drivers stand in front, the best of them first; behind them the people, every race another one ahead
    const L: Starter[] = free.map((id, i) => ({ id, name: names[i], bot: true, driving })), k = people.length ? (n - 1) % people.length : 0; for (const q of [...people.slice(k), ...people.slice(0, k)]) L.push({ id: q.id, name: q.name || 'Driver', bot: false, driving: q.driving });
    this.runners = L.map((q, i) => { const p = F.add(null, q.bot ? skillOf(c.level, seed, i, free.length) : null); p.racer.equip(q.driving); p.racer.mode.gearbox = 'auto'; return new Runner(q, p); }); F.line(WAIT * DT); this.order = L.map(q => q.id); this.size = wordSize(F.seats[0].racer.body, F.seats[0].racer.driver);
    this.key = keyOf(roadOf(c)); this.raced = { ...c }; this.t0 = this.now + LEAD; this.ended = false; this.end = null; this.idle = this.posts = this.fell.length = 0; this.said = ''; this.late = 0; for (const r of this.runners) { r.heard = this.t0; const R = r.place.racer; R.watcher = { go() {}, split() {}, placed() {}, finished: () => this.arrived(r) }; }
    for (const q of this.chairs) if (q) q.ready = false; for (const r of this.runners) { const line = r.who.bot ? null : this.chairs[r.who.id]?.line; if (line) { r.here = true; this.begin(r, line, false); } } this.changed = true;
  }
  /** What somebody has to know to take part. again: he was there before, and the race runs. */
  private begin(r: Runner, line: Line, again: boolean) { r.sent.fill(-1e6); r.margin = Infinity; line.sure({ k: 'go', n: this.n, you: r.who.id, t0: this.t0, tick: this.field!.tick, again, touch: this.field!.contact, key: this.key, cars: this.runners.map(q => q.who) }); }
  /** All that has happened so far, for somebody who comes back. */
  private whole(line: Line) { for (const r of this.runners) { const T = new Telling(); for (let c: Changes | null; (c = T.changes(r.place.racer.hurt));) line.sure({ k: 'news', n: this.n, l: [[r.who.id, c]] }); if (r.done) line.sure({ k: 'over', n: this.n, ...r.done }); } if (this.fell.length) line.sure({ k: 'news', n: this.n, l: [], b: this.fell }); this.said = ''; }

  // ---------------------------------------------------------------- the race
  private arrived(r: Runner) { if (this.ended) return; const R = r.place.racer; r.done = { id: r.who.id, time: R.total, pen: R.pen, splits: R.splits.slice(), top: R.top }; this.race({ k: 'over', n: this.n, ...r.done }); this.changed = true; }
  /** The computer takes the wheel of somebody who is not there. */
  private lead(r: Runner) { if (r.guest || r.place.racer.state === 'over') return; r.guest = r.place.racer.auto = true; r.place.bot.skill = skillOf(this.choice.level, this.seed, this.runners.indexOf(r), this.runners.length); r.place.racer.inp.throttle = r.place.racer.inp.brake = r.place.racer.inp.handbrake = r.place.racer.inp.steer = 0; }
  /** The result so far: who has arrived, the winner first, then the others in the order in which they are on the road. */
  table(): Done[] { const F = this.field; return F ? F.order().map(i => this.runners[i]).sort((a, b) => Number(!a.done) - Number(!b.done) || (a.done && b.done ? a.done.time! - b.done.time! : 0)).map(r => r.done ?? { id: r.who.id, time: null, pen: r.place.racer.pen, splits: [], top: 0 }) : []; }

  /** The step at which the race should be now. */
  private get due() { return this.step(this.now); }
  private step(t: number) { return Math.floor((t - this.t0) / 1000 / DT); }
  /** Time goes on, ms on any clock; call it a hundred times a second or as often as you can. */
  tick(now: number) {
    this.now = Math.max(now, this.now); const F = this.field; if (this.ready()) { this.go(); this.room(); return; } if (this.changed) this.room(); if (!F || this.idle) return;
    const want = this.due; for (const r of this.runners) if (!r.who.bot && !r.guest && this.now - r.heard > SILENT) this.lead(r);
    for (let n = Math.min(want - F.tick, AT_ONCE); n > 0; n--) { F.step(); const B = F.seats[0].racer.body.body.brokenList; while (this.fell.length < B.length) this.fell.push([B[this.fell.length], F.tick - 1]); if (F.tick % 16 === 0) this.collect(); } if (want - F.tick > BEHIND / DT) this.putOff(); if (F.tick <= 0) return; this.collect();
    if (this.now - this.newsAt >= NEWS) this.news(false); if (this.now - this.placesAt >= PLACES) this.places(); this.words(); if (F.over && !this.ended) this.close();
    if (this.ended && F.tick - this.last > ROLL_OUT / DT) this.idle = 1; if (!this.chairs.some(c => c?.line && this.runner(c.id)) && !this.racing) this.idle = 1;
  }
  /** It is over for everybody. Those who are still on the way get no time; the computer brings their cars to a stand, like those of all others behind the finish. */
  private close() { const F = this.field!; this.ended = true; this.race(this.end = { k: 'end', n: this.n, l: F.seats.flatMap((q, i) => this.runners[i].done ? [] : [[this.runners[i].who.id, Math.round(F.total(q.id) * 100) / 100]]) }); F.seats.forEach((q, i) => { if (!this.runners[i].done) q.racer.arrive(F.total(q.id), q.racer.pen); }); this.changed = true; this.last = F.tick; }
  /** The race was held up for too long to make it up: it is put off. The pages are far ahead of it now, so they begin again at this step, like somebody who comes back. */
  private putOff() { this.t0 = this.now - this.field!.tick * DT * 1000; this.news(true); for (const r of this.runners) { const line = r.who.bot ? null : this.chairs[r.who.id]?.line; if (!line || !r.here || r.done) continue; this.field!.forget(r.place.id); r.heard = this.now; this.begin(r, line, true); this.whole(line); } }
  private last = 0; /** what was said at the end */ private end: object | null = null; /** stage of the race that runs, and all that was chosen for it */ private key = ''; private raced: Choice | null = null;

  /** What everybody is to hear about the car of somebody else. */
  private collect() { for (const r of this.runners) { const R = r.place.racer, E = R.events; if (!E.length) continue; const at = R.tick / 480 - R.body.t; for (const e of E) if (TOLD.includes(e.type) && r.events.length < 24) r.events.push(rowOf(e, at)); E.length = 0; } }
  /** Dents, broken glass, blows that can be heard, posts that lie on the ground. */
  private news(at_once: boolean) {
    const B = this.fell, l: unknown[] = []; for (const r of this.runners) { let c = r.place.racer.state === 'rest' ? null : r.telling.changes(r.place.racer.hurt); do { if (c || r.events.length) l.push([r.who.id, c, r.events.splice(0)]); c = at_once ? r.telling.changes(r.place.racer.hurt) : null; } while (c); }
    if (!l.length && this.posts >= B.length) return; this.newsAt = this.now; const b = B.slice(this.posts); this.posts = B.length; this.race({ k: 'news', n: this.n, l, ...(b.length ? { b } : {}) });
  }
  /** Who is in front, and how far each is behind the one before him, hundredths of a second. */
  private places() { const F = this.field!, o = F.order(), g = o.map((id, i) => i ? Math.round((F.gap(id, o[i - 1]) ?? 0) * 100) : 0), t = o.join() + '/' + g.join(); this.placesAt = this.now; if (t === this.said) return; this.said = t; this.race({ k: 'places', n: this.n, o: o.map(i => this.runners[i].who.id), g }); }
  /** The state of the cars, to each player as often as he needs it. */
  private words() {
    const F = this.field!, tick = F.tick, due = new Map<Runner, { r: Runner; own: boolean }[]>();
    for (const p of this.runners) {
      if (!p.here || !this.chairs[p.who.id]?.line) continue; const a = p.place.racer.body.pos, way = this.runners.map(r => { const b = r.place.racer.body.pos, x = a[0] - b[0], y = a[1] - b[1]; return r === p ? Infinity : x * x + y * y; }); let near = false;
      this.runners.forEach((r, i) => { if (r === p) return; const q = way[i], every = q < NEAR.m * NEAR.m ? way.filter(x => x < q).length < NEAR.most ? NEAR.every : NEAR.rest : q < MIDDLE.m * MIDDLE.m ? MIDDLE.every : FAR; if (q < NEAR.m * NEAR.m) near = true; if (Math.floor(tick / every) > Math.floor(p.sent[i] / every)) { p.sent[i] = tick; (due.get(r) ?? due.set(r, []).get(r)!).push({ r: p, own: false }); } });
      const i = this.runners.indexOf(p); const own = near ? NEAR.every : OWN; if (Math.floor(tick / own) > Math.floor(p.sent[i] / own)) { p.sent[i] = tick; (due.get(p) ?? due.set(p, []).get(p)!).push({ r: p, own: true }); }
    }
    const post = new Map<Runner, Uint8Array[]>(), put = (r: Runner, a: Uint8Array) => { (post.get(r) ?? post.set(r, []).get(r)!).push(a); }; for (const [r, to] of due) { const m = this.buf.subarray(0, this.size); wordOf(r.place.racer, m, r.place.loose); const q = { race: this.n & 255, seat: r.who.id, guest: r.guest, margin: 0, m }, a = packCar(q); for (const t of to) if (!t.own) put(t.r, a); else { put(r, packCar({ ...q, margin: Number.isFinite(r.margin) ? Math.round(r.margin) : 32000 })); r.margin = Infinity; } }
    for (const [r, L] of post) for (const a of bundle(L)) this.chairs[r.who.id]!.line!.fast(a);
  }

  // ---------------------------------------------------------------- what comes in
  /** Bytes from the player on the seat k. came: when they arrived, if nobody had time for them until now. */
  heard(k: number, a: Uint8Array, now: number, came = now) {
    this.now = Math.max(now, this.now); const c = this.chairs[k]; if (!c?.line) return; const m = numbersOf(a); if (m) { if (m[0] === PING && m.length === 4) c.line.fast(bytesOf(CLOCK.answer(m, now, came))); return; }
    const q = readKeys(a), F = this.field, r = this.runner(k); if (!q || !F || !r || this.idle || q.race !== (this.n & 255) || q.to > Math.max(F.tick, this.due) + AHEAD || r.place.racer.state === 'over') return; if (!r.here) return; /* the number goes round after 256 messages: behind a long silence it says nothing */ const news = r.number < 0 || this.now - r.heard > SILENT / 2 ? 1 : (q.number - r.number) & 255; if (news === 0 || news > 128) return;
    const known = r.number >= 0, guest = r.guest; r.number = q.number; r.heard = Math.max(r.heard, this.now); if (guest) r.guest = r.place.racer.auto = false;
    const L = q.list, fresh = r.serial < 0 ? L.length : (q.serial - r.serial) & 65535;
    // the computer had his wheel, and he has done nothing new: it is as his last change says, but the buttons in it have had their turn
    if (guest && !fresh && L.length) F.at(r.place.id, changeOf(holds(L[L.length - 1])));
    // how long before they were needed? The oldest change that is new here says it; when nothing is new, the step that the page names
    if (known && fresh < 32768) r.margin = Math.min(r.margin, (fresh > 0 ? L[Math.max(0, L.length - fresh)].tick : q.from) - (this.due - F.tick <= CALM ? F.tick : Math.max(F.tick, this.step(came)))); if (fresh > 0 && fresh < 32768) { r.serial = q.serial; for (const p of L.slice(-Math.min(fresh, L.length))) { if (p.tick < F.tick) this.late++; F.at(r.place.id, changeOf(p)); } }
  }
  /** A message that always arrives. Nothing in it is believed that is not of the right kind. */
  told(k: number, o: any) {
    const c = this.chairs[k]; if (!c?.line || typeof o !== 'object' || !o || o.k !== 'me') return; if (o.out === true) this.out(k); const was = `${c.name} ${c.ready} ${c.at} ${c.far} ${c.board} ${c.driving}`;
    if (typeof o.name === 'string') c.name = cleanName(o.name); if (DRIVINGS.includes(o.driving)) c.driving = o.driving; if (typeof o.at === 'string') c.at = o.at.slice(0, 40); if (typeof o.far === 'number' && o.far >= 0 && o.far <= 1) c.far = o.far; if (Number.isSafeInteger(o.board)) c.board = o.board; if (typeof o.ready === 'boolean') { const r = this.runner(k); c.ready = o.ready && !(r && !r.done && !this.ended && !r.guest); }
    if (k === this.host && typeof o.c === 'object' && o.c) { const to = choiceOf({ ...o.c, ...(o.c.contact === 'auto' ? { contact: 'on' } : {}) }, this.choice); if (JSON.stringify(to) !== JSON.stringify(this.choice)) { this.choice = to; for (const q of this.chairs) if (q) q.ready = false; this.changed = true; } }
    if (was !== `${c.name} ${c.ready} ${c.at} ${c.far} ${c.board} ${c.driving}`) this.changed = true; this.back(c);
  }
}
const CLOCK = new Clock();
/** An event as a row of numbers; at = what has to be added to its time to get that of the race. */
const rowOf = (e: CarEvent, at: number) => [TOLD.indexOf(e.type), at + e.t, e.strength, e.side, e.wheel, e.solid ?? -1, e.part ?? -1, e.top ? 1 : 0, e.vx ?? 0, e.vy ?? 0, e.vz ?? 0].map(x => Math.round(x * 1e3) / 1e3);
