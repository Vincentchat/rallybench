/**
 * The door of a room for eight: who sits on which seat, who waits in line, and who may come back. What happens inside, the room and the race, is told by its referee (referees.ts); messages go through here without anybody looking into them.
 * Each page has two lines (WebSockets). What has to arrive goes over the first one as text. The states of the cars and the controls are bytes and use both in turns: on such a line a lost packet holds up everything behind it, so half of them still come through.
 * The key is a random number of the page. Whoever comes with the key of a seat gets that seat, also when nobody has noticed yet that the old line is dead. When a line is cut the seat is kept for a while; the race goes on meanwhile with a computer driver in the car.
 * What the server says itself begins with "!": { k: 'seat', seat, fresh } = you sit here, fresh = the room has just been opened by you; { k: 'full', names, racing, ahead } = you wait in line; { k: 'line', n } = so many wait. A text to the server begins with "!" as well: { k: 'me', name, seen }.
 */
// @ts-nocheck – runs in Node, and the project does without the types of Node
import { cleanName } from '../src/net/name.ts';
import { Referees } from './referees.ts';

/** Seats, people who wait for one room. A page may send so many bytes and messages a second, for some seconds more than that. */
const SEATS = 8, LINE = 8, BYTES = 64e3, TALK = 160, BURST = 4;
/** Bytes that may wait on a line before states of cars are left out: what is newer comes soon, and old ones only make it worse. With so many the line itself is given up. */
const JAM = 24e3, STUCK = 512e3;

export class Eight {
  /** ms: how long a seat is kept for somebody whose line was cut, during a race and otherwise. While somebody waits: between two looks at the seats; how long nobody may look at a page, and at one with a race. */
  static times = { held: 45e3, short: 12e3, look: 1000, away: 20e3, gone: 60e3 };
  /** Rooms for every thread that drives races. One thread carries about 13 races with eight cars (docs/race.md), and never all rooms race at once. */
  static each = 16;
  /** code -> { code, seats, held: who may have a seat back, line: who waits, racing, inside: the way to the referee } */ rooms = new Map(); door; referees; timer;
  /** door = the rooms for two (rooms.ts): they count the lines of an address */
  constructor(door, folder) { this.door = door; this.referees = new Referees(folder); this.timer = setInterval(() => { for (const r of this.rooms.values()) if (r.line.length) this.look(r); }, Eight.times.look); this.timer.unref?.(); }
  get people() { let n = 0; for (const r of this.rooms.values()) n += r.seats.filter(Boolean).length; return n; }
  get races() { let n = 0; for (const r of this.rooms.values()) if (r.racing) n++; return n; }

  enter(S, q, key, who) {
    const gives = why => { this.door.release(who); S.close(...why); }, code = q.get('room'); if (!key) return gives([4003, 'key']); let r = this.rooms.get(code); if (q.has('twin')) return this.twin(S, r, key, who, gives);
    const mine = r ? r.seats.findIndex((s, k) => (s ?? r.held[k])?.key === key) : -1, free = r ? r.seats.findIndex((s, k) => !s && !r.held[k]) : 0, fresh = !r; if (r && mine < 0 && free < 0 && (!q.has('wait') || r.line.length >= LINE)) return gives([4001, 'full']); if (!r && this.rooms.size >= Eight.each * this.referees.most) return gives([4002, 'busy']);
    r ??= this.open(code); const now = Date.now(), p = { S, twin: null, turn: 0, key, who, room: r, seat: -1, since: now, at: now, bytes: BYTES * BURST, talk: TALK * BURST, name: '', /** nobody looks at it since */ hid: 0, told: '', bye: false }; S.onclose = () => this.left(p); S.onmessage = data => this.heard(p, data);
    if (mine >= 0 || free >= 0) return this.sit(p, mine >= 0 ? mine : free, fresh); const at = r.line.findIndex(w => w.key === key), old = r.line[at]; if (old) { r.line[at] = p; old.S.close(4006, 'again'); } else r.line.push(p); this.tell(r); this.look(r);
  }
  open(code) {
    const r = { code, seats: Array(SEATS).fill(null), held: Array(SEATS).fill(null), line: [], racing: false, inside: null }; this.rooms.set(code, r);
    r.inside = this.referees.open({
      sure: (seat, text) => { if (seat < 0) return this.gone(r); const p = r.seats[seat]; if (!p) return; if (p.S.waiting > STUCK) p.S.close(4005, 'slow'); else p.S.send(text); }, races: on => { r.racing = on; if (r.line.length) this.tell(r); }, gone: () => this.gone(r),
      fast: (seat, a) => { const p = r.seats[seat]; if (!p) return; p.turn ^= 1; let L = p.turn && p.twin ? p.twin : p.S; if (L.waiting > JAM) L = L === p.S && p.twin ? p.twin : p.S; if (L.waiting <= JAM) L.send(Buffer.from(a.buffer, a.byteOffset, a.length)); },
    }); return r;
  }
  /** The referee is gone: everybody is sent away and comes back at once, into a new room. */
  gone(r) { if (this.rooms.get(r.code) !== r) return; this.rooms.delete(r.code); r.inside.close(); for (const p of r.held) this.drop(p); for (const p of [...r.seats, ...r.line]) p?.S.close(1011, 'restart'); }
  /** His line does not count for his address any more. That of a seat that is kept still does: else one address could take all rooms, one after the other. */
  drop(p) { if (p?.who) { this.door.release(p.who); p.who = ''; } }
  /** The second line of somebody who sits here already. */
  twin(S, r, key, who, gives) { const p = r?.seats.find(s => s?.key === key); if (!p) return gives([4003, 'seat']); const old = p.twin; p.twin = S; old?.close(4006, 'again'); S.onclose = () => { this.door.release(who); if (p.twin === S) p.twin = null; }; S.onmessage = data => { if (typeof data === 'string') S.close(4003, 'bytes'); else this.heard(p, data); }; }

  sit(p, seat, fresh = false) { const r = p.room, old = r.seats[seat]; this.drop(r.held[seat]); r.seats[seat] = p; r.held[seat] = null; p.seat = seat; p.told = ''; old?.S.close(4006, 'again'); p.S.send('!' + JSON.stringify({ k: 'seat', seat, fresh })); r.inside.say('sit', seat); this.tell(r); }
  /** His line is closed. */
  left(p) {
    p.twin?.close(1000, 'bye'); const r = p.room, w = r.line.indexOf(p), k = p.seat; if (w >= 0) { this.drop(p); r.line.splice(w, 1); return this.tell(r); } if (r.seats[k] !== p || this.rooms.get(r.code) !== r) return this.drop(p); r.seats[k] = null; if (p.bye) { this.drop(p); return this.free(r, k); }
    r.held[k] = p; r.inside.say('cut', k); setTimeout(() => { if (r.held[k] === p) this.free(r, k); }, r.racing ? Eight.times.held : Eight.times.short).unref?.();
  }
  /** Nobody has a right to this seat any more: the first one in line gets it. The room is forgotten with the last one. */
  free(r, k) { this.drop(r.held[k]); r.held[k] = null; r.inside.say('free', k); const next = r.line.shift(); if (next) this.sit(next, k); else if (![...r.seats, ...r.held].some(Boolean) && this.rooms.get(r.code) === r) { this.rooms.delete(r.code); r.inside.close(); } }
  heard(p, data) {
    const now = Date.now(), dt = (now - p.at) / 1000; p.at = now; p.bytes = Math.min(BYTES * BURST, p.bytes + dt * BYTES) - data.length; p.talk = Math.min(TALK * BURST, p.talk + dt * TALK) - 1; if (p.bytes < 0 || p.talk < 0) return p.S.close(4004, 'too much'); if (typeof data === 'string' && data[0] === '!') return this.about(p, data.slice(1));
    if (p.seat >= 0 && p.room.seats[p.seat] === p) p.room.inside.say(typeof data === 'string' ? 'told' : 'fast', p.seat, data);
  }
  /** What a page tells the door: his name for those who wait, and whether anybody looks at it. */
  about(p, text) { let o; try { o = JSON.parse(text); } catch { return; } if (o?.k !== 'me') return; p.name = cleanName(o.name); p.hid = o.seen === false ? p.hid || Date.now() : 0; if (p.room.line.length) { this.tell(p.room); this.look(p.room); } }

  // ---------------------------------------------------------------- the line in front of a room
  tell(r) { const names = r.seats.map((s, k) => s ?? r.held[k]).filter(Boolean).map(s => s.name); r.line.forEach((w, ahead) => this.say(w, { k: 'full', names, racing: r.racing, ahead })); for (const s of r.seats) if (s && (r.line.length || s.told)) this.say(s, { k: 'line', n: r.line.length }); }
  /** Only when it is something new. */
  say(p, o) { const t = '!' + JSON.stringify(o); if (t === p.told) return; p.told = t; p.S.send(t); }
  /** Somebody waits: is there a page that nobody looks at, or somebody who may not come back? */
  look(r) { const now = Date.now(), T = Eight.times; for (const s of r.seats) if (r.line.length && s?.hid && now - s.hid > (r.racing ? T.gone : T.away)) { s.bye = true; s.S.close(4008, 'away'); } if (!r.racing) { const k = r.held.findIndex(Boolean); if (k >= 0 && r.line.length) this.free(r, k); } }
  /** A page says goodbye with a letter besides closing its line: he does not come back. */
  bye(code, key) { const r = this.rooms.get(code); if (!r || key.length !== 16) return; for (const p of [...r.line, ...r.seats]) if (p?.key === key) { p.bye = true; p.S.close(1000, 'bye'); } r.held.forEach((p, k) => { if (p?.key === key) this.free(r, k); }); }

  /** All lines, for the signs of life. */
  all() { return [...this.rooms.values()].flatMap(r => [...r.line, ...r.seats].filter(Boolean).flatMap(p => p.twin ? [p, { S: p.twin, since: p.since }] : [p])); }
  close() { clearInterval(this.timer); this.referees.close(); this.rooms.clear(); }
}
