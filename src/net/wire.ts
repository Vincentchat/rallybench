/** The line of a page to a room with a referee (tools/eight.ts on the server, referee.ts behind it).
 *
 * Two WebSockets. The first one carries as text what has to arrive: the room, the start, dents, results. The controls and the states of the cars are bytes and take both in turns. A WebSocket keeps its order, so one packet that gets lost holds up everything behind it for a fifth of a second or longer; on two lines that hits only every second message.
 * When the first line is cut it is opened again by itself, with the same key: that gives the same seat back, and the referee says all that has happened meanwhile. No DOM in here: the test drives it in Node (test/eight.test.ts). */
import type { Line } from './referee.ts';

/** ms: first pause before another try, and the longest one; until the second line is opened again. Bytes that may wait on a line before controls are left out: newer ones are on their way already. */
const AGAIN = 500, SELDOM = 6000, SECOND = 1500, JAM = 6000;

/** opening: no answer yet · seated · full: all seats are taken, this page waits in line · busy: the server has as many rooms as it can carry, or as many lines from this address · off: no connection to the server, it tries again · away: the seat has been given up, only back() leads in again */
export type WireState = 'opening' | 'seated' | 'full' | 'busy' | 'off' | 'away';
export interface Hears {
  state(s: WireState): void; /** You sit on this seat, and everything can be said. fresh = nobody was in this room before */ linked(line: Line, seat: number, fresh: boolean): void; cut(): void; /** bytes */ heard(a: Uint8Array): void; /** a message that has to arrive */ told(o: any): void;
}

export class Wire implements Line {
  state: WireState = 'opening'; seat = -1; /** who sits in there, whether they race, and how many wait in front of this page */ full: { names: string[]; racing: boolean; ahead: number } | null = null; /** so many wait for a seat here */ waiting = 0; /** round trips are measured by the race itself (Clock) */ readonly code: string; readonly key: string;
  private at: string; private to: Hears; private one: WebSocket | null = null; private two: WebSocket | null = null; private turn = false; private over = false; private wait = AGAIN; private timer: ReturnType<typeof setTimeout> | undefined; private second: ReturnType<typeof setTimeout> | undefined; private self = { name: '', seen: true }; private said = '';

  /** address = ws://…/api/race */
  constructor(address: string, code: string, key: string, to: Hears) { this.at = address; this.code = code; this.key = key; this.to = to; this.open(); }
  private socket(more: string): WebSocket | null { try { const w = new WebSocket(`${this.at}?room=${this.code}&key=${this.key}&seats=8${more}`); w.binaryType = 'arraybuffer'; return w; } catch { return null; } }
  private open() {
    if (this.over) return; const w = this.one = this.socket('&wait=1'); if (!w) return this.later();
    w.onopen = () => { if (w === this.one) { this.said = ''; this.tells(); } }; w.onmessage = e => { if (w === this.one) this.read(e.data); };
    w.onclose = e => { if (w !== this.one) return; this.one = null; this.full = null; this.waiting = 0; this.unseat(); if (e.code === 4008 || e.code === 4006) { this.set('away'); return; } this.set(e.code === 4001 ? 'full' : e.code === 4002 ? 'busy' : 'off'); this.later(e.code === 4001 ? 4000 : undefined); };
  }
  private later(ms = this.wait) { if (this.over) return; clearTimeout(this.timer); this.timer = setTimeout(() => this.open(), ms); this.wait = Math.min(this.wait * 1.7, SELDOM); }
  private unseat() { const w = this.two, sat = this.seat >= 0; this.two = null; this.seat = -1; clearTimeout(this.second); w?.close(); if (sat) this.to.cut(); }
  private other() {
    if (this.over || this.seat < 0 || this.two) return; const w = this.two = this.socket('&twin=1'); if (!w) return; w.onmessage = e => { if (w === this.two && typeof e.data !== 'string') this.read(e.data); };
    w.onclose = () => { if (w !== this.two) return; this.two = null; this.second = setTimeout(() => this.other(), SECOND); };
  }
  private read(m: string | ArrayBuffer) {
    if (typeof m !== 'string') { if (this.seat >= 0) this.to.heard(new Uint8Array(m)); return; } let o: any; const door = m[0] === '!'; try { o = JSON.parse(door ? m.slice(1) : m); } catch { return; } if (typeof o !== 'object' || !o) return; if (!door) { if (this.seat >= 0) this.to.told(o); return; }
    if (o.k === 'seat') { this.wait = AGAIN; this.full = null; this.seat = Number(o.seat) || 0; this.set('seated'); this.to.linked(this, this.seat, o.fresh === true); this.other(); }
    else if (o.k === 'full') { this.wait = AGAIN; this.full = { names: Array.isArray(o.names) ? o.names.slice(0, 8).map(String) : [], racing: o.racing === true, ahead: Number(o.ahead) || 0 }; this.set('full'); } else if (o.k === 'line') this.waiting = Number(o.n) || 0;
  }
  private set(s: WireState) { if (s === this.state) return; this.state = s; this.to.state(s); }

  // ---------------------------------------------------------------- Line
  get kind(): 'twin' | undefined { return this.two?.readyState === 1 ? 'twin' : undefined; }
  fast(a: Uint8Array) { const L = [this.one, this.two].filter((w): w is WebSocket => w?.readyState === 1 && w.bufferedAmount < JAM); if (!L.length) return; this.turn = !this.turn; L[this.turn ? L.length - 1 : 0].send(a as Uint8Array<ArrayBuffer>); }
  sure(o: object) { if (this.one?.readyState === 1) this.one.send(JSON.stringify(o)); }

  /** Who sits here, for those who wait in front of the room, and whether anybody looks at the page: one that is forgotten gives its seat up when somebody else wants to drive. */
  is(name: string, seen: boolean) { this.self.name = name; this.self.seen = seen; this.tells(); }
  private tells() { const t = '!' + JSON.stringify({ k: 'me', ...this.self }); if (this.one?.readyState !== 1 || t === this.said) return; this.said = t; this.one.send(t); }
  /** Takes a seat again, or a place in the line. */
  back() { if (this.state !== 'away') return; this.wait = AGAIN; this.set('opening'); this.open(); }
  dispose() { if (this.over) return; this.over = true; clearTimeout(this.timer); clearTimeout(this.second); for (const w of [this.one, this.two]) w?.close(); this.one = this.two = null; this.seat = -1; }
}
