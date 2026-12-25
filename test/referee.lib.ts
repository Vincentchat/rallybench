/** A referee and up to eight pages in one program, with a bad line to each of them: time is made by the test, so a race takes a few seconds (as in race.lib.ts for the race of two). */
// @ts-nocheck – looks into private parts of the game, runs in Node
import { Game } from '../src/game/game.ts';
import { Player } from '../src/net/player.ts';
import { Referee } from '../src/net/referee.ts';
import { keyOf, roadOf } from '../src/net/room.ts';
import { DEFAULT_SETTINGS } from '../src/types.ts';
import { Field } from '../src/game/field.ts';
import { ARCADE_STYLES, keys, planFor, STYLES } from './physics.drivers.ts';
import { Plan, WILD } from '../src/physics/ai.ts';

/** ms one way; so much more now and then; share of the messages that get lost; ordered: so many lines (WebSockets), used in turns, on each of them a lost message holds up all behind it */
export interface Net { way: number; shake: number; lost: number; ordered?: 0 | 1 | 2; hole?: number }
export class World {
  now = 0; private post: { at: number; f: () => void }[] = []; private seed = 7; readonly pages: Page[] = []; readonly ref: Referee; readonly track: any; beat = 8; private next = 1; net: Net; /** ms that the referee has worked */ work = 0;
  constructor(track: any, net: Net, people: number, o: { choice?: object; fps?: number[]; seed?: number; driving?: string } = {}) { this.track = track; this.net = net; this.seed = 7 + 1000 * (o.seed ?? 0); this.ref = new Referee(() => track, 1 + (o.seed ?? 0), { stage: track.stage.id, light: track.stage.light ?? null, contact: 'on', ...o.choice }); for (let k = 0; k < people; k++) this.pages.push(new Page(this, k, o.fps?.[k % o.fps.length] ?? 60, o.driving ?? 'arcade')); }
  /** Somebody loads his page again: a new game that knows nothing. */
  renew(k: number, style: string, pace: number) { const p = this.pages[k] = new Page(this, k, 60, 'arcade'); p.next = this.now + 5; p.person(style, pace); return p; }
  rnd() { this.seed = (this.seed * 48271) % 2147483647; return this.seed / 2147483647; }
  /** A message on its way: page k and the referee; up = to him. */
  send(p: Page, up: boolean, sure: boolean, f: () => void, bytes: number) {
    const N = { ...this.net, ...p.net }, late = N.way + (this.rnd() < .2 ? N.shake * this.rnd() : N.shake * .15 * this.rnd()), hole = this.now < (N.hole ?? 0), lost = this.rnd() < N.lost || hole, w = up ? 0 : 1; p.bytes[w] += bytes; p.sent[w]++; if (lost && !sure && !N.ordered) return;
    let at = Math.max(this.now, hole ? N.hole! : 0) + late + (lost ? 2 * N.way + 50 : 0); if (sure || N.ordered) { const k = w + 2 * (sure ? 0 : (p.turn[w] = (p.turn[w] + 1) % (N.ordered || 1))); at = p.after[k] = Math.max(at, p.after[k] + .01); } const line = p.lines; this.post.push({ at, f: () => { if (p.open && p.lines === line) f(); } });
  }
  /** ms of the world */
  run(ms: number, each: () => void = () => {}) {
    const end = this.now + ms; while (this.now < end) {
      let next = Math.min(end, this.next); for (const s of this.pages) if (s.awake) next = Math.min(next, s.next); for (const q of this.post) if (q.at < next) next = q.at; this.now = Math.max(next, this.now); const due = this.post.filter(q => q.at <= this.now); if (due.length) { this.post = this.post.filter(q => q.at > this.now); due.sort((a, b) => a.at - b.at).forEach(q => q.f()); }
      if (this.next <= this.now) { const t = performance.now(); this.ref.tick(this.now + 5e5); this.work += performance.now() - t; this.next = this.now + this.beat * (.7 + .6 * this.rnd()); } let drawn = false; for (const s of this.pages) if (s.awake && s.next <= this.now) { s.picture(); drawn = true; } if (drawn) each();
    }
  }
  /** Runs until something is true, ms that it took. */
  till(f: () => boolean, ms: number, each?: () => void) { const t = this.now; while (!f() && this.now - t < ms) this.run(20, each); return f() ? this.now - t : NaN; }
  /** All sit down and want to start. */
  race(style = 'arcade, pad', pace: number | number[] = 1) { this.pages.forEach((p, k) => { p.sit(); p.person(style, Array.isArray(pace) ? pace[k % pace.length] : pace); }); this.run(1500); for (const p of this.pages) p.ready(true); return this; }
}
export class Page {
  readonly game: any; readonly me: Player; readonly k: number; next: number; awake = true; open = false; net: Partial<Net> = {}; bytes = [0, 0]; sent = [0, 0]; after = [0, 0, 0, 0]; turn = [0, 0]; lines = 0; room: any = null; frames = 0; /** ms that this page has worked */ work = 0; private last = 0; private W: World; private fps: number;
  constructor(W: World, k: number, fps: number, driving: string) {
    this.W = W; this.k = k; this.fps = fps; const g: any = this.game = new Game(W.track, null, { ...DEFAULT_SETTINGS, driving, exitBoost: false }), clock = 81234.5 * k; g.counts = false; this.me = new Player(g, () => W.now + clock); this.next = 3 + 2 * k; g.input.poll = () => { const I = g.input; I.actions.clear(); I.analogSteer = I.analogPedals = !!this.stick; this.drive(I.drive, g); };
  }
  /** He sits down, or comes back. */
  sit() { const W = this.W; this.open = true; this.lines++; this.after.fill(0); const R = W.ref; R.sit(this.k, { fast: a => { const b = a.slice(); W.send(this, false, false, () => this.me.heard(b), b.length); }, sure: o => { const t = JSON.stringify(o); W.send(this, false, true, () => { const q = JSON.parse(t); if (q.k === 'room') this.room = q; else this.me.told(q); }, t.length); } }); this.me.linked({ kind: ['loose', undefined, 'twin'][W.net.ordered ?? 0] as 'loose', fast: a => { const b = a.slice(); W.send(this, true, false, () => R.heard(this.k, b, W.now + 5e5), b.length); }, sure: o => this.say(o) }); this.say({ k: 'me', name: 'Page ' + this.k, driving: this.game.driving, at: keyOf(roadOf(W.ref.choice)), far: 1, board: this.me.board }); }
  say(o: object) { const t = JSON.stringify(o); this.W.send(this, true, true, () => this.W.ref.told(this.k, JSON.parse(t)), t.length); }
  ready(on: boolean) { this.say({ k: 'me', ready: on }); }
  /** The line is cut, and nobody has said goodbye. */
  cut() { this.open = false; this.me.cut(); this.W.ref.cut(this.k); }
  gone() { this.cut(); this.W.ref.free(this.k); }
  drive: (i: any, g: any) => void = () => {}; stick = false;
  /** Who sits there. lane = keeps this far to the right of the middle. */
  person(name: string, pace = 1, lane: number | null = null) { const g = this.game, st = { ...[...ARCADE_STYLES, ...STYLES].find(q => q.name === name)!, pace }, way = name.startsWith('arcade') ? new Plan(g.track, WILD) : planFor(g.track), f = keys(g.body, lane === null ? way : { offset: () => lane, speed: (s: number) => way.speed(s) }, st); this.stick = !!st.stick; this.drive = (i, g) => { let q: any; for (let n = 0; n < Math.max(1, Math.round(60 / this.fps)); n++) q = f(); Object.assign(i, { steer: q.steer, throttle: q.throttle, brake: q.brake, handbrake: q.handbrake }); if (f.back) { f.back = false; g.reset(); } }; }
  picture() { const dt = (this.W.now - this.last) / 1000; this.last = this.W.now; this.frames++; const t = performance.now(); this.me.update(Math.min(dt, .1)); this.work += performance.now() - t; this.next = this.W.now + 1000 / this.fps * (1 + .3 * (this.W.rnd() - .5)); }
}
export { Field };
