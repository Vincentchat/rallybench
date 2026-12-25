/**
 * The online races with a referee (src/net/referee.ts), for tools/serve.ts and the dev server: worker threads that drive them, so that nobody who only wants a file has to wait for a race.
 * A thread begins with the first room that needs one, and carries as many rooms as come; a new room goes to the one with the fewest. Who may sit where is the business of the door (eight.ts): here a room is a number, a seat is a number, and messages go to and fro.
 * When a thread dies, its rooms are gone and their doors are told; the next room gets a new one.
 */
// @ts-nocheck – runs in Node, and the project does without the types of Node
import fs from 'node:fs';
import { availableParallelism } from 'node:os';
import path from 'node:path';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

/** ms between two looks at the clock; a message from a player is another reason to look, when the last look was so long ago. */
const BEAT = 8, SOON = 4;
/** ms without a look after which the thread was held up, because the computer had something else to do; and ms that it then only listens. What the players have sent meanwhile lies in front of the door, and must be read before the race goes on: else all their controls came too late at once. */
const HELD = 40, LISTEN = 12;
/** ms on the one clock that all threads have in common: the door writes on every message when it came. */
const clock = () => Number(process.hrtime.bigint() / 1000n) / 1000;

/** Rooms on some threads. folder = where assets/ lies; most = so many threads, else as many as the machine has to spare. */
export class Referees {
  crew = []; n = 0; folder; most; closed = false;
  constructor(folder, most = Math.min(4, Math.max(1, availableParallelism() - 2))) { this.folder = folder; this.most = most; }
  hire() {
    // older versions of Node read TypeScript only when they are asked to
    const w = new Worker(new URL('./referees.ts', import.meta.url), { workerData: { referees: this.folder }, execArgv: ['--experimental-strip-types', '--no-warnings'], resourceLimits: { maxOldGenerationSizeMb: 768 } }), c = { w, rooms: new Map() }; this.crew.push(c); w.unref();
    w.on('message', ([id, list, racing]) => { const to = c.rooms.get(id); if (!to) return; if (racing !== undefined) to.races(racing); for (const [seat, m] of list) if (typeof m === 'string') to.sure(seat, m); else to.fast(seat, m); }); w.on('error', e => console.error('referee:', e)); w.on('exit', () => { this.crew = this.crew.filter(q => q !== c); for (const to of c.rooms.values()) to.gone(); c.rooms.clear(); }); return c;
  }
  /** A new room. to = { fast(seat, bytes), sure(seat, text), races(boolean), gone() }; the answer says things to it: say('sit' | 'cut' | 'free' | 'fast' | 'told', seat, data). */
  open(to) {
    let c = this.crew.reduce((a, b) => !a || b.rooms.size < a.rooms.size ? b : a, null); if (!c || (c.rooms.size && this.crew.length < this.most)) c = this.hire(); const id = ++this.n; c.rooms.set(id, to); c.w.postMessage([id, 'open', 1 + Math.floor(Math.random() * 1e9)]);
    return { say: (what, seat, data) => c.w.postMessage([id, what, seat, data, clock()]), close: () => { if (c.rooms.delete(id)) c.w.postMessage([id, 'close']); } };
  }
  close() { this.closed = true; for (const c of this.crew) { c.rooms.clear(); void c.w.terminate(); } }
}

/** A thread: the roads of the stages, each once for all rooms, and a referee for every room. */
async function work(folder) {
  const [{ Referee }, { Track, WideTrack }, { parsePack }, { STAGES, forRace }, { keyOf }, { fingerprint }] = await Promise.all(['net/referee.ts', 'world/track.ts', 'core/pack.ts', 'world/stages.ts', 'net/room.ts', 'game/record.ts'].map(f => import(new URL('../src/' + f, import.meta.url).href)));
  const roads = new Map(), rooms = new Map(), pack = f => parsePack(new Uint8Array(fs.readFileSync(path.join(folder, 'assets', f))), f); let looked = 0;
  /** The road of a stage; null = it is on its way. The number of its physics is worked out at once, that takes a moment, too. */
  const road = q => {
    const k = keyOf(q), t = roads.get(k); if (t !== undefined) return t; roads.set(k, null); const fails = e => { console.error('referee:', q.name, e); setTimeout(() => roads.delete(k), 5000); };
    try { (q.wide ? WideTrack : Track).from(pack(q.dir + 'track.pack'), q.film ? pack(q.dir + 'run.pack') : undefined, q.light).then(T => { fingerprint(T, 'arcade'); roads.set(k, T); for (const r of rooms.values()) r.ref.road(); }).catch(fails); } catch (e) { fails(e); } return null;
  };
  const send = (id, r) => { const racing = r.ref.racing, news = racing !== r.racing; if (!r.out.length && !news) return; r.racing = racing; parentPort.postMessage(news ? [id, r.out, racing] : [id, r.out]); r.out = []; }, now = clock;
  /** One room with a mistake in it must not take the others along. */
  const safe = (id, r, f) => { try { f(); send(id, r); } catch (e) { console.error('referee: room', id, e); rooms.delete(id); parentPort.postMessage([id, r.out.concat([[-1, 'end']])]); } };
  let listens = false; const drive = () => { listens = false; looked = now(); for (const [id, r] of rooms) safe(id, r, () => r.ref.tick(looked)); }, look = () => { if (listens) return; if (now() - looked > HELD) { listens = true; setTimeout(drive, LISTEN); } else drive(); };
  parentPort.on('message', ([id, what, seat, data, came]) => {
    if (what === 'open') { const r = { ref: new Referee(road, seat), out: [], racing: false }; rooms.set(id, r); return; } const r = rooms.get(id); if (!r) return; if (what === 'close') { rooms.delete(id); return; } if (what === 'hold') { for (const t = now(); now() - t < data;); return; } // only the test says that: the thread gets no time for so many ms
    safe(id, r, () => { const R = r.ref; if (what === 'fast') R.heard(seat, data, now(), came); else if (what === 'told') { let o; try { o = JSON.parse(data); } catch { return; } R.told(seat, o); } else if (what === 'sit') R.sit(seat, { fast: a => { r.out.push([seat, a]); }, sure: o => { r.out.push([seat, JSON.stringify(o)]); } }); else if (what === 'cut') R.cut(seat); else if (what === 'free') R.free(seat); }); if (now() - looked > SOON) look();
  });
  setInterval(look, BEAT); for (const q of Object.values(STAGES)) { road(forRace(q)); await new Promise(r => setTimeout(r, 30)); }                     // all roads are there before the first race: one that is read while others drive would hold them up
}
if (!isMainThread && workerData?.referees) await work(workerData.referees);
