/**
 * The room of an online race for up to eight: the line to the referee (src/net/wire.ts), what he says about the room, the race itself (src/net/player.ts), and what the interface needs of all that (RoomDesk). The menu leads here (Online: Create room, Join with a code), and so does the address with ?race=ABC234.
 * The referee decides who sits where, who may choose, when it begins and who has won; this page only asks. A room lives longer than a stage: when the host chooses another one, all pages load it and a new race begins on the same line. docs/race.md tells how it all works.
 */
import type { Game } from '../game/game';
import { newCode } from '../net/code';
import { Player } from '../net/player';
import { SEATS, type Done } from '../net/referee';
import { choiceOf, keyOf, roadOf, type Choice, type Seat } from '../net/room';
import { Wire } from '../net/wire';
import type { RoomDesk } from '../ui/menus/room';
import type { Stage } from '../world/stages';
import type { Params } from './params';

/** What the room asks of the application. */
export interface Host {
  /** do something for which the player has pressed a key */ go(f: () => void): void; /** the own car wears this livery (src/game/liveries.ts) */ wear(livery: number): void;
  /** the race is driven here; as soon as this stage is shown, meet() is called */ stage(q: Stage): void; /** the player wants to leave the room */ leave(): void;
}
/** Beside the page of the game, like api/scores; ms between two notes about loading. */
const PLACE = 'api/race', OFTEN = 180;
/** Whoever closes his page in the middle of a race may open it again: his key lies here for as long as the server keeps the seat. A second page of the same browser finds nothing here and is somebody else. */
const LEFT = 'openrally.race', KEPT = 45e3;
const some = () => [...crypto.getRandomValues(new Uint8Array(8))].map(b => b.toString(16).padStart(2, '0')).join('');
/** The key for this room, and whether it is one that was left here. */
function keyFor(code: string): [string, boolean] { try { const o = JSON.parse(localStorage.getItem(LEFT) ?? 'null'); if (o?.code === code && Math.abs(Date.now() - o.at) < KEPT && /^[0-9a-f]{16}$/.test(o.key)) { localStorage.removeItem(LEFT); return [o.key, true]; } } catch { /* a private window */ } return [some(), false]; }

export class Room implements RoomDesk {
  /** as soon as the stage is there */ race: Player | null = null; choice: Choice; /** where the race is driven; null = the host has not said it yet */ road: Stage | null;
  /** tests drive without anybody else */ private wire: Wire | null = null; /** what the referee has said about the room */ private said: { you: number; host: number; racing: boolean; seats: Seat[] } | null = null; private key = '';
  /** the stage that this page shows, '' = it still loads; what the host has chosen while this page looked at its result */ private at = ''; private next: Choice | null = null; /** what this page has chosen as the host, until the referee says the same: whatever he says before that is older */ private asked: { c: string; t: number } | null = null; /** the car that he knows of */ private car = ''; private who = ''; private part = 0; private noted = 0; /** this page has pressed Ready, and the referee may not have said so yet */ private yes = false; /** the referee has a car for this page in a race that goes on; the player wants to be out of it, and the referee may not know that yet */ private runs = false; private quits = false; private ends = new AbortController();

  /** The room is entered at once: the others see that somebody comes while the stage is still loading. code '' = a new room; road = this stage is loaded already or on its way, null = the host says which one. */
  constructor(p: Params, code: string, choice: Choice, private app: Host, road: Stage | null) {
    this.choice = choice; this.road = road; if (p.test) return; const room = code || newCode(), signal = this.ends.signal, u = new URL(PLACE, location.href); u.protocol = u.protocol.replace('http', 'ws'); u.search = u.hash = ''; this.write(room); [this.key, this.runs] = keyFor(room);
    addEventListener('pageshow', e => { if (e.persisted) location.reload(); }, { signal }); addEventListener('pagehide', () => this.closes(), { signal }); document.addEventListener('visibilitychange', () => this.wire?.is(this.who, !document.hidden), { signal });
    // a page that nobody sees gets no pictures, but the race goes on with every word of the referee
    const wake = () => { if (document.hidden) this.race?.wake(); };
    this.wire = new Wire(u.href, room, this.key, {
      state: s => { if (s === 'full' && !this.road) this.move(roadOf(this.choice)); }, cut: () => { this.said = null; this.race?.cut(); },
      linked: (line, seat, fresh) => { if (this.race) { this.app.wear(seat); this.race.linked(line); } if (fresh) this.asks(); this.hello(); if (!this.road && fresh) this.move(roadOf(this.choice)); },
      heard: a => { this.race?.heard(a); wake(); }, told: o => { if (o.k === 'room') this.hears(o); else this.race?.told(o); wake(); },
    });
  }
  /** The code stands in the address, so that the page can be loaded again. */
  private write(code: string) { const u = new URL(location.href), q = u.searchParams; q.set('race', code); if (u.href !== location.href) history.replaceState(null, '', u); }

  // ---------------------------------------------------------------- what is agreed upon
  private tell(o: object) { this.wire?.sure({ k: 'me', ...o }); }
  /** What is chosen here counts for all. */
  private asks() { this.asked = { c: JSON.stringify(this.choice), t: performance.now() }; this.tell({ c: this.choice }); }
  /** All that the referee has to know about this page. */
  private hello() { const G = this.race?.game; this.car = G?.driving ?? ''; this.tell({ name: this.who, at: this.at, far: this.at ? 1 : this.part, ...(G && { driving: G.driving, board: this.race!.board }), ready: false, ...(this.quits && { out: true }) }); this.yes = false; }
  private hears(o: any) {
    this.runs = !!o.on; if (!o.on) this.quits = false;
    const L: Seat[] = (Array.isArray(o.seats) ? o.seats : []).flatMap((q: any): Seat[] => Number.isInteger(q?.id) && q.id >= 0 && q.id < SEATS ? [{ id: q.id, name: typeof q.name === 'string' ? q.name : '', me: q.id === o.you, host: q.id === o.host, state: q.state, far: Number(q.far) || 0 }] : []); this.said = { you: o.you, host: o.host, racing: o.racing === true, seats: L };
    if (L.some(q => q.me && q.state !== 'ready')) this.yes = false; if (this.race?.lost(!!o.on || o.over === true)) this.race.lobby(); const c = choiceOf(o.on ?? o.c, this.choice), a = this.asked;
    if (a && !o.on && o.host === o.you && JSON.stringify(c) !== a.c && performance.now() - a.t < 4000) return; this.asked = null; this.next = c; if (o.on) this.take(c); else this.follow();
  }
  /** The host has chosen. Nobody is taken out of a race for it, nor from his result to another stage. */
  private follow() { const c = this.next, s = this.state; if (!c || s === 'go' || s === 'race') return; if (s === 'over' && roadOf(c) !== this.road) return; this.take(c); }
  private take(c: Choice) { this.next = null; this.choice = c; const q = roadOf(c), R = this.race; if (R) R.game.sky = c.sky; if (q !== this.road) this.move(q); }
  private move(q: Stage) { this.road = q; this.at = ''; this.part = 0; this.race = null; this.tell({ at: '', far: 0, ready: false }); this.app.stage(q); }
  /** The page shows it at once; the referee tells it to all others. */
  choose(p: Partial<Choice>) { if (!this.host || this.state !== 'lobby') return; this.take(choiceOf({ ...this.choice, ...p })); this.asks(); }
  /** The stage did not arrive: the next choice tries again, even the same one. */
  failed() { this.road = null; this.at = ''; this.tell({ at: '', far: 0 }); }
  /** This page shows the stage on which the next race will be. */
  get same() { return !!this.at && !this.next; }

  // ---------------------------------------------------------------- what the interface sees
  get code() { return this.wire?.code ?? ''; }
  get address() { const { stage, light } = this.choice; return `${location.origin}${location.pathname}?${new URLSearchParams({ race: this.code, stage, ...(light && { light }) })}`; }
  get link() { const s = this.wire?.state ?? 'opening'; return s === 'seated' && !this.said ? 'opening' : s; }
  get full() { return this.wire?.full ?? null; }
  get you() { return this.said?.you ?? 0; }
  get host() { return !!this.said && this.said.you === this.said.host; }
  /** Somebody drives in here right now, and this page does not. */
  get racing() { return !!this.said?.racing && !this.race?.on; }
  get state() { return this.race?.state ?? 'lobby'; }
  get ready() { return this.yes || !!this.said?.seats.some(q => q.me && q.state === 'ready'); }
  get silent() { return !!this.race?.silent; }
  get ended() { return !!this.race?.ended; }
  get seats(): Seat[] {
    const L = this.said?.seats ?? [], all: Seat[] = L.map(q => q.me ? { ...q, name: this.who, state: this.at || q.state !== 'loads' ? q.state : 'loads', far: this.at ? 1 : this.part } : q); let n = Math.min(this.choice.bots, SEATS - all.length);
    for (let id = 0; id < SEATS && n > 0; id++) if (!L.some(q => q.id === id)) { all.push({ id, name: '', me: false, host: false, bot: true, state: 'here', far: 1 }); n--; } return all.sort((a, b) => a.id - b.id);
  }
  /** The result: everybody who has taken part, the first one in front; time null = still on the way. */
  get table(): (Done & { name: string; me: boolean })[] { const R = this.race; return R ? R.table().map(d => ({ ...d, name: R.cars.find(q => q.id === d.id)?.name ?? '', me: d.id === R.you })) : []; }
  back() { this.wire?.back(); }
  loads(part: number) { this.part = part; const t = performance.now(); if (this.at || (part < 1 && t - this.noted < OFTEN)) return; this.noted = t; this.tell({ far: part }); }
  called(name: string) { if (name === this.who) return; this.who = name; this.wire?.is(name, !document.hidden); this.tell({ name }); }
  ask(on: boolean) { if (this.same && this.said) this.app.go(() => { this.yes = on; this.tell({ ready: on }); }); }
  /** Out of the race: the computer drives the car to the finish. When the line is cut just now, it is said as soon as it is there again. */
  lobby() { if (this.state === 'go' || this.state === 'race') { this.quits = true; this.tell({ out: true }); } this.race?.lobby(); this.follow(); }
  leave() { this.app.leave(); }

  /** The stage is shown: here is its game. From now on this page can race. */
  meet(G: Game) { const R = this.race = new Player(G); G.toMenu(); G.sky = this.choice.sky; this.at = keyOf(this.road!); const w = this.wire; if (w && w.seat >= 0) { this.app.wear(w.seat); R.linked(w); } this.hello(); }
  /** Once per picture, instead of the game itself. */
  update(dt: number) { const R = this.race!; R.update(dt); if (this.car && R.game.driving !== this.car) this.hello(); this.follow(); }

  /** The page goes away, without a word when it is in a race, or was about to come back into it: then the seat is kept, and the same browser finds the key. */
  private closes() { const s = this.state; if (s === 'go' || s === 'race' || (this.runs && !this.quits)) { try { localStorage.setItem(LEFT, JSON.stringify({ code: this.code, key: this.key, at: Date.now() })); } catch { /* a private window */ } } else this.bye(); }
  /** A letter that still arrives when the page is closing. */
  private bye() { try { navigator.sendBeacon(`${PLACE}?seats=8&room=${this.code}&key=${this.key}`); } catch { /* the server notices it by itself */ } }
  dispose() { this.ends.abort(); if (!this.wire) return; this.bye(); this.wire.dispose(); this.wire = null; this.race?.cut(); this.race?.done(); }
}
