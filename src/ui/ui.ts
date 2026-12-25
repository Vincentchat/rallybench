/**
 * The interface of the game: menus, loading page, instruments, results. DOM and CSS on top of the canvas, no framework.
 *
 *   const ui = new UI(document.body, loadSettings(), stage, { start, restart, resume, menu, replay, settings, fullscreen, stage, board, others });
 *   ui.setTrack(x, y, z, length); ui.loading(.1, 'Road'); … ui.ready();
 *   every frame: game.input.enabled = !ui.modal; ui.update(game.hud, game.playRate);
 *
 * The menu is there at once and works before anything else is loaded. A race is chosen first, then the stage it needs is asked for (on.stage), and as soon as that is there the drive begins by itself.
 *
 * The pages follow hud.phase; they are built out of the parts in menus/kit.ts. While one is open (ui.modal) the interface reads keyboard and gamepad itself and keeps the keys away from the game.
 */
import './typeface.css';
import './ui.css';
import './menus/menu.css';
import { carFor, drivingOf, type Driving, type HudState, type Phase, type Settings } from '../types';
import type { Versus } from '../game/game';
import { finish as writeDown, gridOf, newRace, type Race } from '../game/race';
import type { Sky } from '../game/stage';
import { isCube, standardPad } from '../game/pad';
import { loadBest } from '../game/tape';
import { isWheel } from '../game/wheel';
import { Online } from '../net/online';
import { Scores, server, type Table } from '../net/scores';
import type { Choice } from '../net/room';
import type { Stage } from '../world/stages';
import { isHandheld } from './device';
import { h } from './dom';
import { loadDriver, saveDriver, type Driver } from './driver';
import { EntryForm } from './entry';
import { Hud } from './hud';
import { StageMap } from './map';
import { pausePage, resultsPage } from './menus/end';
import { Menu, type Desk, type Page, type Shortcut } from './menus/kit';
import { garagePage, modsPage, onlinePage } from './menus/more';
import { attackPage, cupPage, mainMenu, singlePage } from './menus/race';
import { heldPage, overPage, roomPage, type RoomDesk } from './menus/room';
import { roomPlan } from './menus/plan';
import { settingsPage } from './menus/settings';
import { fatalPage, loadPage, still, type LoadPage } from './pages';
import { addEntry, type Entry } from './results';
import { saveSettings } from './settings';
import { relabel, type Nav } from './widgets';

export interface UIEvents {
  /** against: the bots that drive on the same road, null = he drives alone */ start(sky: Sky, against: Versus | null): void; restart(): void; resume(): void; menu(): void; replay(): void; settings(s: Settings): void; fullscreen(): void; /** a race on another stage was chosen, the interface shows it already */ stage(q: Stage): void;
  /** Number of the physics and the stage, fingerprint() of src/game/record.ts: which table of the world belongs to this car there, −1 = nobody knows. */ board?(q: Stage, driving: Driving): Promise<number>;
  /** Somebody is about to choose a race: the cars of the others are wanted soon. */ expect?(): void;
  /** Into a room of an online race: the one with this code, '' = a new one, for which this is chosen. The page answers with join(). */ room?(code: string, c: Choice): void;
  /** What the bots on the road need, in the order of their numbers; there = he is at the finish, else it is a guess. */ others?(): { time: number; there: boolean }[];
}
/** test: nobody plays. The name is not asked for, no time is kept. Missing = the browser decides: one without a window or steered by a program belongs to a test. */
export interface UIOptions { test?: boolean; /** a drive begins by itself: the loading page comes first, not the menu */ direct?: boolean; /** table of the world, only for tests of the interface */ table?: Table; /** this page is an online race: a room instead of the menu */ room?: RoomDesk | null }

const KEYS: Record<string, Nav> = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Enter: 'ok', NumpadEnter: 'ok', Space: 'ok', Escape: 'back', Backspace: 'back', KeyQ: 'prev', PageUp: 'prev', KeyE: 'next', PageDown: 'next', KeyR: 'reset', Delete: 'del' };
const PAD: Record<number, Nav> = { 12: 'up', 13: 'down', 14: 'left', 15: 'right', 0: 'ok', 1: 'back', 2: 'del', 3: 'reset', 4: 'prev', 5: 'next', 9: 'ok' };
/** These do not repeat while they are held. */
const ONCE: ReadonlySet<Nav> = new Set<Nav>(['ok', 'back', 'del', 'reset', 'prev', 'next']);
/** Milliseconds between the finish line and the results: the instruments stand still, the game shows the car from inside for as long. */
const STAND = 1600;

const robot = () => navigator.webdriver || /Headless/.test(navigator.userAgent);
export class UI implements Desk {
  readonly el = h('div', 'ui');
  private hud = new Hud(); private load!: LoadPage; private pages: Page[] = []; private s: Settings; private phase: Phase | '' = ''; private dead = false;
  /** the stage of the race; can it be seen behind the interface? its picture until then; how far it is */ stage!: Stage; private live = false; private back: HTMLElement | null = null; private far = h('span'); private arriving = h('div', 'arriving', this.far, h('i')); /** somebody waits for the start */ private wish: Page | null = null; private now: HudState | null = null;
  private map: StageMap | null = null; private raf = 0;
  /** what is driven, and the weather for it */ private race: Race | null = null; private sky: Sky = 'stage';
  private crowd: Online | null = null; online = 0; rooms: boolean | null = null; gpu: string | null = null; private entry: Entry | null = null;                     // the last run, as it stands in the list of best times
  private mine = new Set<string>(); private held = new Set<Nav>(); private repeatAt = 0; private guard = 0; private moved = 0; private cursor = true; private due = 0; driver: Driver = loadDriver(); readonly test: boolean; readonly scores: Scores; private world: Promise<unknown> | null = null;
  private room: RoomDesk | null; /** the menu lies over an online race, which goes on */ private hold = false;
  private fps = h('div', 'fps'); private frames = 0; private countedAt = 0;

  constructor(readonly root: HTMLElement, settings: Settings, stage: Stage, private on: UIEvents, o: UIOptions = {}) {
    this.test = o.test ?? robot(); this.scores = new Scores(o.table ?? server); this.s = { ...settings }; this.room = o.room ?? null; this.room?.called(this.driver.name); if (isHandheld()) this.el.dataset.input = 'touch'; this.el.append(this.hud.el, this.fps, this.arriving); root.append(this.el); this.apply();
    if (!this.test) this.crowd = new Online((n, rooms) => { this.online = n ?? 0; this.rooms = rooms; const top = this.pages.at(-1); if (top instanceof Menu) top.paint(); });
    this.resize(); addEventListener('resize', this.resize); addEventListener('keydown', this.keydown, true); addEventListener('keyup', this.keyup, true); addEventListener('pointermove', this.pointer, true); addEventListener('gamepadconnected', this.plugged);
    this.setStage(stage); this.el.dataset.phase = 'menu'; if (o.direct || this.room) { this.el.append(this.load.el); this.show('loading'); } else { this.phase = 'menu'; this.open(this.menuPage()); }
  }

  /** Another stage: maps and pictures are its own from now on, and its picture covers the canvas until ready(). */
  setStage(q: Stage) {
    if (this.wish && this.pages.at(-1) === this.wish) this.close(); this.stage = q; this.live = false; this.el.dataset.live = 'no'; this.map = null; this.now = null; this.entry = null; this.world = null; this.wish = null; this.due = 0; this.arriving.classList.remove('sorry'); this.far.textContent = 'Loading'; this.arriving.style.setProperty('--done', '0%');
    const old = this.back; this.back = h('div', 'backdrop', still(q)); this.el.prepend(this.back); if (old) setTimeout(() => old.remove(), 900); this.load?.el.remove(); this.load = loadPage(q);
    if (!this.raf) { const tick = () => { if (this.live || this.dead) { this.raf = 0; return; } this.raf = requestAnimationFrame(tick); this.load.tick(); this.hands(); }; tick(); }
  }

  /** The handling menu (src/dev) lies over the page: keys and buttons belong to it. */
  covered = false;
  /** A page is open: the game must not react to keys, buttons and the mouse. */
  get modal() { return this.covered || !this.live || this.pages.length > 0 || this.dead; }
  /** Nothing of the game can be seen. */
  get opaque() { return !this.dead && !!this.pages.at(-1)?.opaque; }

  /** Centre line of the stage in world metres (any number of samples), for all maps. */
  setTrack(x: ArrayLike<number>, y: ArrayLike<number>, z: ArrayLike<number>, length: number) { this.map = new StageMap(this.stage, x, y, z, length); this.load.setMap(this.map); this.hud.setMap(this.map); }
  /** Settings that were changed somewhere else. With another car (F10) these two pages have other lines, so they are made anew. */
  setSettings(s: Settings) { const other = carFor(s) !== carFor(this.s), top = this.pages.at(-1); this.s = { ...s }; this.apply(); if (other && this.phase === 'menu' && (top?.name === 'attack' || top?.name === 'settings')) this.go(top.name); else if (top instanceof Menu) top.paint(); }
  /** The browser seems to draw with the built-in graphics chip: menu and pause say how to change that. May be called at any time, name = adapter.info.description. */
  slowGpu(name: string) { if (this.gpu !== null) return; this.gpu = name; const p = this.pages[0]; if (p instanceof Menu && p.name === 'menu') p.paint(); }
  /** progress 0…1, step = what is being loaded or built, for example "Trees"; detail = a second line, for example "48 of 190 MB" */
  loading(progress: number, step: string, detail?: string) { this.load.set(progress, step, detail); this.room?.loads(progress); if (this.live || this.arriving.classList.contains('sorry')) return; this.far.textContent = `Loading ${Math.floor(progress * 100)} %${detail ? ', ' + detail : ''}`; this.arriving.style.setProperty('--done', progress * 100 + '%'); }
  /** The stage can be seen: its picture goes away, and whoever has pressed Start already may drive. */
  ready() {
    if (this.live || this.dead) return; this.load.set(1, ''); this.room?.loads(1); this.live = true; this.el.dataset.live = 'yes'; const b = this.back; this.back = null; b?.classList.add('gone'); setTimeout(() => b?.remove(), 950);
    if (this.wish && this.pages.at(-1) === this.wish) this.begin(); this.wish = null;
  }
  /** Something went wrong that does not keep anybody from driving. */
  sorry(text: string) { this.far.textContent = text; this.arriving.classList.add('sorry'); setTimeout(() => this.arriving.classList.remove('sorry'), 9000); }

  /** Every frame. rate = speed of the replay (game.playRate), only to name it. */
  update(s: HudState, rate = 1) {
    if (this.dead || !this.live) return; this.now = s; if (this.s.fps) this.count();
    if (s.phase !== this.phase || !!s.held !== this.hold) this.enter(s.phase, s); if (this.due && performance.now() > this.due) this.finish(s); this.hands(); if (this.hold || (!this.covered && !this.pages.length)) this.hud.update(s, rate);
  }
  private count() { this.frames++; const t = performance.now(); if (t - this.countedAt < 500) return; if (t - this.countedAt < 1500) this.fps.textContent = Math.round(this.frames * 1000 / (t - this.countedAt)) + ' FPS'; this.frames = 0; this.countedAt = t; }
  /** Gamepad and mouse on the pages, with and without a stage. */
  private hands() {
    if (this.covered) this.held = this.buttons(); else if (this.pages.length) this.pad(); const cursor = this.covered || this.pages.length > 0 || performance.now() - this.moved < 1500; if (cursor !== this.cursor) { this.cursor = cursor; document.documentElement.style.cursor = cursor ? '' : 'none'; }
  }

  /** Something that cannot be repaired. */
  fatal(title: string, text: string) { this.stop(fatalPage(this.stage, title, [text])); }
  /** The browser has no WebGPU or no usable graphics card. */
  unsupported(reason = '') { this.stop(fatalPage(this.stage, '', [], reason)); }
  deviceLost(reason = '') { this.stop(fatalPage(this.stage, 'The graphics\u00a0card has stopped', ['The driver was restarted, or the browser took the card away.', 'Your best times are safe. If it happens again, choose a lower level under Settings, Graphics.'], reason)); }
  private stop(el: HTMLElement) { this.dead = true; this.crowd?.dispose(); this.pages = []; this.el.replaceChildren(el); this.show('fatal'); document.documentElement.style.cursor = ''; el.querySelector('button')?.focus(); }

  dispose() { cancelAnimationFrame(this.raf); this.crowd?.dispose(); this.dead = true; removeEventListener('resize', this.resize); removeEventListener('keydown', this.keydown, true); removeEventListener('keyup', this.keyup, true); removeEventListener('pointermove', this.pointer, true); removeEventListener('gamepadconnected', this.plugged); this.el.remove(); document.documentElement.style.fontSize = document.documentElement.style.cursor = ''; }

  // ------------------------------------------------------------------ pages
  private show(name: string) { this.el.dataset.page = name; }
  private clear(keep?: HTMLElement) { for (const q of this.pages) if (q.el !== keep) q.el.remove(); this.pages = []; }
  private enter(p: Phase, s: HudState) {
    const held = !!s.held, stays = held && this.hold && p === 'drive'; this.phase = p; this.hold = held; this.due = 0; this.el.dataset.phase = p; if (stays) return; const l = this.load.el; if (l.isConnected && !l.classList.contains('gone')) { l.classList.add('gone'); setTimeout(() => l.remove(), 900); } this.clear(l);
    if (held && this.room) return this.open(heldPage(this, this.room, s, { resume: () => this.on.resume(), settings: () => this.open(settingsPage(this, this.el, true)) }));
    if (p === 'menu') this.open(this.menuPage()); else if (p === 'pause') this.open(pausePage(this, this.racing, { resume: () => this.on.resume(), settings: () => this.open(settingsPage(this, this.el, true)), restart: () => this.on.restart(), menu: () => this.on.menu() }));
    else if (p === 'finish' && this.known(s)) this.finish(s); else { this.show('drive'); (document.activeElement as HTMLElement | null)?.blur?.(); this.hud.touch(); if (p === 'finish') { this.due = performance.now() + STAND; this.send(s); } }
  }
  open(p: Page) { this.pages.at(-1)?.el.classList.add('under'); this.pages.push(p); this.el.append(p.el); this.show(p.name); this.held = this.buttons(); p.open(); }
  close() { if (this.pages.length < 2) return; this.pages.pop()!.el.remove(); const top = this.pages.at(-1)!; top.el.classList.remove('under'); this.show(top.name); top.open(); }
  go(to: Shortcut) { while (this.pages.length > 1) this.pages.pop()!.el.remove(); this.open(to === 'attack' ? attackPage(this) : to === 'mods' ? modsPage(this) : settingsPage(this, this.el)); }
  private menuPage(): Page { if (this.room) return roomPage(this, this.room, () => this.open(settingsPage(this, this.el, true))); return mainMenu(this, { cup: () => cupPage(this), single: () => singlePage(this), attack: () => attackPage(this), online: () => onlinePage(this), garage: () => garagePage(this) }); }

  // ---- what the pages ask for (Desk)
  get settings() { return this.s; }
  private apply() { this.hud.units = this.s.units; this.hud.el.classList.toggle('off', !this.s.hud); this.el.classList.toggle('bare', !this.s.hud); this.el.classList.toggle('with-pedals', this.s.pedals); this.fps.hidden = !this.s.fps; }
  /** measured = the graphics are left to the measurement again */
  change(s: Settings, measured = false) { saveSettings(s, this.s, measured); this.s = s; this.apply(); this.on.settings({ ...s }); }
  fullscreen() { this.on.fullscreen(); }
  saveName(name: string) { this.driver = { ...this.driver, name, entered: true }; if (!this.test) saveDriver(this.driver); this.room?.called(name); }
  best(q: Stage) { return this.test ? null : loadBest(carFor(this.s), q)?.time ?? null; }
  async table(q: Stage) { this.scores.use(await this.on.board?.(q, carFor(this.s)) ?? -1); }
  drive(r: Race, sky: Sky) {
    if (!this.test && !this.driver.entered) { this.guard = performance.now() + 500; return this.open(new EntryForm(this, true, () => { this.close(); this.drive(r, sky); })); }                    // a second, impatient Enter must not close the form
    this.race = r; this.sky = sky; const q = r.stages[r.at]; if (q !== this.stage) { this.setStage(q); this.on.stage(q); } if (this.live) return this.begin();
    this.open(this.wish = { name: 'loading', el: this.load.el, open() { /* it moves by itself */ }, nav: n => { if (n === 'back') { this.wish = null; if (this.phase === 'finish') this.home(); else this.close(); } return true; } });
  }
  private begin() { const r = this.racing; this.on.start(this.sky, r.mode === 'time' ? null : { rivals: r.rivals, level: r.level, seed: r.seed, order: gridOf(r) }); }

  // ---- the race
  /** Somebody who drives without a race (tests, the computer) drives against the clock. */
  private get racing(): Race { return this.race?.stages[this.race.at] === this.stage ? this.race : this.race = newRace('time', this.stage.name, [this.stage]); }
  expect() { this.on.expect?.(); }
  visit(code: string) { this.on.room?.(code, roomPlan(this.stage)); }
  /** Into a room, or out of it: its page stands where the main menu was. */
  join(r: RoomDesk | null) { this.room = r; r?.called(this.driver.name); this.race = null; this.hold = false; this.guard = performance.now() + 400; this.home(); }
  /** Out of the results while the next stage is on its way: the game that they belong to is gone. */
  private home() { this.phase = 'menu'; this.el.dataset.phase = 'menu'; this.clear(); this.open(this.menuPage()); }
  /** The run goes to the table of the world while the instruments still stand, so that the place is there with the results. Runs of the computer and of tests stay here. */
  private send(s: HudState) { const r = s.result; this.world = null; if (!r || r.driver === 'computer' || r.driver === 'tuned' || this.test || this.room || s.race || !this.s.share) return; this.world = this.scores.send(r, this.stage, this.driver.id, this.driver.name, this.s.gearbox, drivingOf(r) === 'normal' ? this.s.steeringHelp : 0); }
  /** The results of this run were open before: somebody comes back from the replay. */
  private known(s: HudState) { const r = s.result, e = this.entry; return !!r && !!e && r.time === e.time && r.topSpeed === e.topSpeed; }
  private finish(s: HudState) {
    const r = s.result, race = this.racing, again = this.known(s), m = this.map; this.due = 0;
    // the others may still be on the way: the table is written again whenever one of them arrives
    let there = -1; const write = (l: { time: number; there: boolean }[]) => writeDown(race, r!.time, l.map(q => ({ time: q.time, away: !q.there }))), arrived = r && race.mode !== 'time' && this.on.others ? () => { const l = this.on.others!(), n = l.filter(q => q.there).length; if (n === there) return false; there = n; write(l); return true; } : null; arrived?.();
    if (r && !again) { this.entry = { time: r.time, splits: [...r.splits], penalties: r.penalties, topSpeed: r.topSpeed, gearbox: this.s.gearbox, date: Date.now(), name: this.driver.name, help: drivingOf(r) === 'normal' ? this.s.steeringHelp : 0 }; if (r.driver !== 'computer' && r.driver !== 'tuned' && !this.room && !s.race) addEntry(this.stage, this.entry, drivingOf(r)); }   // runs of the computer, of tests, of a tuned car and those among others do not count
    const page = this.room && r ? overPage(this, this.room, s, { replay: () => this.on.replay() }) : resultsPage(this, race, s, { way: this.stage.finish - this.stage.start, world: this.world, arrived }, { again: () => this.on.restart(), replay: () => this.on.replay(), menu: () => this.on.menu(), next: () => { /* who is still on the way gets the time that he will need */ if (arrived) write(this.on.others!()); race.at++; this.drive(race, this.sky); } });
    page.el.classList.toggle('fresh', !again); if (!again) this.guard = performance.now() + 800; this.open(page);   // a hand still on the handbrake must not start the stage again
  }

  // ------------------------------------------------------------------ input
  /** The hints name keys or buttons, depending on what was used last. */
  private device(pad: boolean) { const n = pad ? 'pad' : 'keys'; if (this.el.dataset.input !== n) { this.el.dataset.input = n; this.hud.pad = pad; } }
  /** With a GameCube controller the hints name its buttons. */
  private plugged = (e: Event) => { const g = (e as GamepadEvent).gamepad; if (g && isCube(g)) relabel(this.el, 'cube'); this.device(true); };
  private keydown = (e: KeyboardEvent) => {
    if (this.covered) return; this.device(false); this.hud.touch(); const top = this.pages.at(-1), n = KEYS[e.code], own = this.mine.has(e.code), stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if (top?.name === 'wheel') { if (e.code === 'Escape') { stop(); if (!e.repeat) this.close(); } else if (e.repeat && (e.key === 'Enter' || e.code === 'Space')) stop(); return; }       // real controls: the browser moves between them
    if (top?.key && performance.now() > this.guard && top.key(e)) { this.mine.add(e.code); e.stopImmediatePropagation(); return; }
    if (e.repeat && own && !top) return stop();                                                         // the key that closed a page is still down
    if (e.metaKey || e.altKey || (e.ctrlKey && top)) return;
    if (!e.repeat && !this.dead) { if (e.code === 'KeyF') { stop(); this.mine.add(e.code); this.on.fullscreen(); return; } }
    if (!top || !n) return; stop(); if (e.repeat && (!own || ONCE.has(n))) return;                      // held down since the drive, or a key that must not repeat
    this.mine.add(e.code); if (performance.now() > this.guard) top.nav(n);
  };
  private keyup = (e: KeyboardEvent) => { if (this.mine.delete(e.code)) { e.preventDefault(); e.stopImmediatePropagation(); } };
  private pointer = () => { this.moved = performance.now(); this.hud.touch(); };

  private buttons(): Set<Nav> {
    const down = new Set<Nav>(); for (const raw of navigator.getGamepads?.() ?? []) { const g = raw && isWheel(raw) ? raw : standardPad(raw, 'menu'); if (!g) continue; for (const i in PAD) if (g.buttons[+i]?.pressed) down.add(PAD[i]); if (isWheel(g)) continue; const x = g.axes[0] ?? 0, y = g.axes[1] ?? 0; if (Math.abs(y) > .6 && Math.abs(y) > Math.abs(x)) down.add(y < 0 ? 'up' : 'down'); else if (Math.abs(x) > .6) down.add(x < 0 ? 'left' : 'right'); } return down;
  }
  /** Gamepad: buttons and left stick, directions repeat. */
  private pad() {
    const page = this.pages.at(-1); if (page?.update) { page.update(); return; }
    const now = performance.now(), down = this.buttons(), before = this.held; this.held = down; if (down.size) this.device(true);
    if (page?.tick?.()) { this.repeatAt = Infinity; return; }                                            // its buttons are being chosen
    for (const n of down) { const first = !before.has(n); if (first || (now > this.repeatAt && !ONCE.has(n))) { this.repeatAt = now + (first ? 400 : 110); if (now > this.guard) this.pages.at(-1)?.nav(n, true); return; } }
  }

  /** 1 rem = 100 px of the 1920 × 1080 layout, in steps of 1/24, so that lines and figures stay sharp in the usual windows. At least half the size, as long as the instruments fit beside each other. */
  private resize = () => { const w = innerWidth, narrow = w < 760 && innerHeight > w * .8, k = Math.min(w / 1920, innerHeight / 1080), u = narrow ? w / 760 : Math.max(Math.min(12, w / 1060 * 24), Math.round(k * 24)) / 24; document.documentElement.style.fontSize = 100 * u + 'px'; this.el.classList.toggle('narrow', narrow); this.el.classList.toggle('tight', w / u < 1420); this.el.classList.toggle('slim', w / u < 1915); this.el.classList.toggle('high', innerHeight / u > 1230); this.el.classList.toggle('short', !narrow && innerHeight / u < 940); };
}
