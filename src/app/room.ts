/**
 * The room of an online race for two: the line to the other player, the race itself, and what the interface needs of both (RoomDesk). A page that was opened with ?race=ABC234 is in that room until it is closed; ?race= opens a new one.
 * So far only the address leads here, and never in a release: the menus get their entry with a later step of PLAN.md. docs/race.md tells how it all works.
 */
import { Online, type RaceView } from '../game/online';
import type { Game } from '../game/game';
import { newCode } from '../net/code';
import { contactOf, type Contact } from '../net/contact';
import { Link } from '../net/link';
import type { RoomDesk } from '../ui/menus/room';
import type { Stage } from '../world/stages';
import type { Params } from './params';

/** What the room asks of the application: do something for which the player has pressed a key; the own car is number 17, the other one 84. */
export interface Host { go(f: () => void): void; swap(on: boolean): void }

export class Room implements RoomDesk {
  /** as soon as the stage is there */ race: Online | null = null; /** tests drive without anybody else */ private line: Link | null = null; private who = ''; private part = 0; private terms: Contact;
  private none: RaceView = { there: 'nobody', name: '', ready: false, ping: 0, direct: false, me: false, other: false, no: false, starts: 0, choice: 'auto', touch: true, touchBy: '', fit: true, gap: null, fines: 0, progress: 0, hits: false, silent: false, result: null, left: false, rival: '' };

  /** The room is entered at once: the friend sees that somebody comes while the stage is still loading. */
  constructor(p: Params, private stage: Stage, private host: Host) {
    this.terms = p.contact; if (p.test) return; if (p.way) { Link.ways.near = p.way === 'near'; Link.ways.straight = p.way !== 'served'; }
    this.line = new Link(p.race || newCode()); this.write(); addEventListener('pageshow', e => { if (e.persisted) location.reload(); }); document.addEventListener('visibilitychange', () => this.race?.looked());
  }
  /** The code and what was chosen about contact stand in the address, so that the page can be loaded again. */
  private write() { const u = new URL(location.href), q = u.searchParams; q.set('race', this.code); if (this.terms === 'auto') q.delete('contact'); else q.set('contact', this.terms); if (u.href !== location.href) history.replaceState(null, '', u); }

  get code() { return this.line?.code ?? ''; }
  /** Both have to drive the same stage. */
  get address() { const { id, light } = this.stage; return `${location.origin}${location.pathname}?${new URLSearchParams({ race: this.code, stage: id, ...(light && { light }) })}`; }
  get link() { return this.line?.state ?? 'opening'; }
  get side() { return this.line?.side ?? 0; }
  get state() { return this.race?.state ?? 'lobby'; }
  get far() { return this.line?.far ?? 0; }
  get name() { return this.line?.who ?? ''; }
  get away() { return this.line?.away ?? false; }
  /** While the page loads it knows already what is agreed: from the own choice, or from the other one, who has told it to the race that does not exist yet. */
  get view(): RaceView { if (this.race) return this.race.view; const v = this.none, o = this.line?.unheard('touch'); v.choice = o ? contactOf(o.c) : this.terms; v.fit = o?.fit !== false; v.touch = v.choice === 'auto' ? v.fit : v.choice === 'on'; return v; }
  back() { this.line?.back(); }
  loads(part: number) { this.part = part; this.line?.loads(part, this.who); }
  called(name: string) { this.who = name; this.race?.called(name); this.line?.loads(this.part, name); this.line?.is(name, this.state); }
  ready(on: boolean) { this.host.go(() => this.race?.ready(on)); }
  touch(c: Contact) { this.terms = c; this.race?.choose(c); if (this.line) this.write(); }
  lobby() { this.race?.lobby(); }
  leave() { location.assign(location.pathname); }

  /** The race for two is ready; from now on the other player is heard. */
  meet(G: Game) {
    const R = this.race = new Online(G), L = this.line, dress = () => this.host.swap(this.side === 1); R.eyes = () => !document.hidden; R.called(this.who); G.toMenu(); R.alone(this.terms); dress();
    // a page that nobody sees gets no pictures, but the race goes on with every word from him
    const wake = () => { if (!document.hidden) return; R.wake(); L?.is(this.who, R.state); };
    L?.listen({ state: dress, linked: (line, side) => { dress(); R.arrives(); R.linked(line, side); }, gone: () => R.leaves(), heard: m => { R.heard(m); wake(); }, told: o => { R.told(o); wake(); } });
  }
  /** Once per picture, instead of the game itself. */
  update(dt: number) { this.race!.update(dt); this.line?.is(this.who, this.state); }
  dispose() { this.line?.dispose(); }
}
