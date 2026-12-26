/**
 * The application: menu, loading behind it, one loop, settings, pause, end. docs/app.md describes the whole.
 *
 *   menu at once → what all stages share + the chosen stage → test pictures, measurement → the stage shows itself behind the menu
 *   another stage in the menu: only its own part is loaded, everything else stays (stager.ts)
 *
 *   input → Game.update(dt) → cameras, weather → FrameInput → Renderer.render → interface → sound
 */
import type { CarState, Driving, HudState, Phase, Settings } from '../types';
import { DEFAULT_SETTINGS, askFor } from '../types';
import { initGpu, Unsupported, type Gpu } from '../core/gpu';
import { mat4 } from '../core/math';
import { Pipes } from '../core/pipes';
import { Ready } from '../core/ready';
import { Game } from '../game/game';
import { Input } from '../game/input';
import { STATE_SIZE, loadCar, newCarState, storeCar } from '../physics/state';
import { fingerprint } from '../game/record';
import { FINISH, START } from '../game/stage';
import { UI, chosen, loadSettings, saveSettings } from '../ui';
import { forRace, inLight, isWide, type Stage } from '../world/stages';
import { Track, WideTrack } from '../world/track';
import { chosenStage, keepStage } from './choice';
import { Files } from './files';
import { FilmMoment } from './film';
import type { Moment, Opponent } from './frame';
import type { Fly } from '../dev/fly';
import type { Panel } from '../dev/panel';
import { nextFrame } from '../core/flow';
import { output } from '../core/size';
import { LIVERIES } from '../game/liveries';
import { BRISK, PACE, Plan as Drive, WILD } from '../physics/ai';
import { FIRST_PLAN, Loading, NEXT_PLAN, type Plan } from './loading';
import { builtIn, onWindows } from './machine';
import { Pace, PRESETS, presetOf, shares } from './pace';
import type { Params } from './params';
import { Robot } from './robot';
import { choiceOf, roadOf, type Choice } from '../net/room';
import { Room, type Host } from './room';
import { Scene } from './scene';
import { Sound } from './sound';
import { Stager, type Loaded } from './stager';
import { Stats } from './stats';

declare global { interface Window { __ready?: boolean; __fail?: string; __stats?: any; __frames?: any; __dump?: (which?: string) => Promise<{ w: number; h: number; data: string }>; __regions?: (w?: number) => Promise<{ w: number; h: number; names: string[]; data: string }>; __R?: any; __app?: any } }

/** pixels of the output while the page loads */
const MODERATE = 1920 * 1080;
/** pictures that are drawn when something has changed while the game stands still: the anti-aliasing needs some to settle */
const SETTLE = 24;

export class App {
  settings: Settings; readonly pace = new Pace(); readonly sound = new Sound(); ui: UI | null = null; gpu!: Gpu; scene!: Scene; /** of the stage that is shown */ track!: Track; stats!: Stats; /** every stage has its own */ game: Game | null = null; /** this page sits in the room of an online race */ room: Room | null = null; readonly input = new Input(); readonly stages = new Stager(q => this.bring(q), s => this.put(s)); /** pictures that were unpacked on an earlier visit */ store: Ready | null = null; film: FilmMoment | null = null; times: Record<string, number> = {}; readonly files = new Files('assets/');
  /** the stage that was chosen last */ private wish: Stage; /** graphics card and list of files are there */ private opened = false; /** the stage can be seen and driven; false while one is on its way */ private live = false; private fresh = true; /** the interface knows its road */ private introduced: Track | null = null; private shared: Promise<unknown> = Promise.resolve(); private loading!: Loading; private panel: Panel | null = null; /** F8 was pressed in the F10 menu: it comes back beside the picture */ private again = false; /** the free camera */ private fly: Fly | null = null;
  private robot: Robot | null = null; private raf = 0; private last = 0; private lastDraw = 0; private time = 0; private since = 0; private pictures = 0; private settle = SETTLE; private dead = false; private faults = 0; private phase: Phase | '' = ''; private idleMouse = 0; private wake: WakeLockSentinel | null = null; private outside = mat4.create(); /** the look of the damaged car has arrived */ private damaged: Promise<void> = Promise.resolve();

  /** What a room may ask for. */
  private readonly host: Host = { go: f => this.go(f), wear: k => { this.scene.R.car.expect(LIVERIES.length); this.scene.R.car.wear(k); }, stage: q => this.move(q), leave: () => this.leave() };

  constructor(readonly canvas: HTMLCanvasElement, readonly p: Params) {
    this.settings = p.ui && !p.test ? loadSettings() : { ...DEFAULT_SETTINGS }; if (p.quality) this.settings.quality = p.quality; if (p.drive) Object.assign(this.settings, askFor(p.drive)); if (p.grain !== null) this.settings.grain = p.grain;
    canvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;display:block;touch-action:none;outline:none';
    this.wish = chosenStage(p); if (p.race !== null) { const q = this.wish = forRace(this.wish); this.room = new Room(p, p.race, choiceOf({ stage: q.id, light: q.light ?? null, contact: p.contact === 'off' ? 'off' : 'on' }), this.host, q); } if (p.ui) this.ui = new UI(document.body, this.settings, this.wish, { start: (sky, against) => this.go(() => { const G = this.game; if (G) { G.sky = sky; G.versus(against); G.start(); } }), others: () => this.game?.standings() ?? [], restart: () => this.go(() => this.game?.restart()), resume: () => this.go(() => this.game?.resume()), menu: () => this.game?.toMenu(), replay: () => this.game?.replay(), settings: s => this.use(s), fullscreen: () => this.fullscreen(), stage: q => void this.choose(q), board: (q, d) => this.boardOf(q, d), expect: () => this.scene?.R.car.expect(LIVERIES.length), room: (code, c) => this.visit(code, c) }, { test: p.test || undefined, direct: p.test || p.film !== null || p.auto || p.s !== null || !!p.keys, room: p.test ? null : this.room });
  }

  // ---------------------------------------------------------------- start
  async start() {
    try { await this.open(); this.opened = true; await this.stages.want(this.wish); this.reveal(); } catch (e) { this.fail(e); }
  }
  private fail(e: unknown) {
    if (this.dead) return; console.error(e); window.__fail = e instanceof Unsupported ? e.message : e instanceof Error ? e.stack || e.message : String(e); this.stop();
    if (e instanceof Unsupported) this.ui?.unsupported(e.message); else this.ui?.fatal('The game could not be started', /^Error: \d{3} /.test(String(e)) ? 'A part of the game did not arrive. Check the connection and load the page again.' : String(e instanceof Error ? e.message : e));
  }
  private lost(reason: string) { if (this.dead) return; window.__fail = 'device lost: ' + reason; this.stop(); this.ui?.deviceLost(reason); }
  private stop() { this.dead = true; cancelAnimationFrame(this.raf); this.sound.hide(true); this.room?.dispose(); }

  private plan(plan: Plan) { const L: Loading = this.loading = new Loading(plan, (x, step, detail) => { if (this.loading === L) this.ui?.loading(x, step, detail); }, () => this.files.note, () => this.files.online); this.times = L.times; this.files.onProgress = L.arrived; return L; }

  /** The graphics card, the list of files, and the beginning of everything that the stages share. */
  private async open() {
    const p = this.p, L = this.plan(FIRST_PLAN); if (!navigator.gpu) throw new Unsupported('This browser has no WebGPU.'); this.listen();
    const gpu = this.gpu = await initGpu(r => this.lost(r)), S = this.scene = new Scene(gpu, this.canvas, p, { w: p.w, h: p.h }); if (p.car) S.R.car.car.folder = p.car; this.stats = new Stats(S.R, this.pace); this.hooks();
    this.store = S.R.textures.ready = p.store ? await Ready.open(gpu) : null; await this.files.init(this.store);
    this.shared = Promise.all([S.load(this.files, L, p.no), p.audio ? L.tryRun('sound', () => this.sound.load(this.files, true)) : null]); this.shared.catch(() => { /* bring() hears of it */ });
  }

  /** A stage with everything that belongs to it. Another one may be on the screen meanwhile. */
  private async bring(stage: Stage): Promise<Loaded> {
    const files = this.files, L = this.loading; files.want(stage);
    const track = await L.run('track', async () => {
      const [a, b] = await Promise.all([files.pack(stage.dir + 'track.pack'), stage.film ? files.pack(stage.dir + 'run.pack') : undefined]), T = await (stage.wide ? WideTrack : Track).from(a, b, stage.light); if (this.stages.wanted === stage) this.introduce(T); return T;
    });
    await this.shared; if (this.stages.wanted !== stage) throw new Error('nobody wants it any more'); const set = await L.run('stage', () => this.scene.stage(stage, files, track)); return { stage, track, set };
  }

  /** For the maps and tables of the interface. */
  private introduce(T: Track) { const ui = this.ui; if (!ui || this.introduced === T) return; this.introduced = T; if (!T.stage.wide) this.roads.set(T.stage, Promise.resolve(T)); const { x, y, z } = T.points; ui.setTrack(x, y, z, T.length); }

  /** Roads of the stages, as far as somebody has asked for them. */
  private roads = new Map<Stage, Promise<Track>>();
  /** Number of the physics on a stage, for the table of the world: it takes the road, not the whole stage. */
  private async boardOf(q: Stage, d: Driving): Promise<number> {
    q = inLight(q, q.light); let road = this.roads.get(q); if (!road) { road = (async () => { while (!this.opened) { await new Promise(r => setTimeout(r, 100)); if (this.dead) throw new Error('stopped'); } const [a, b] = await Promise.all([this.files.pack(q.dir + 'track.pack'), q.film ? this.files.pack(q.dir + 'run.pack') : undefined]); return Track.from(a, b); })(); this.roads.set(q, road); }
    try { return fingerprint(await road, d); } catch { this.roads.delete(q); return -1; }
  }

  /** The stage takes the place of the one before: a game of its own, and everything is drawn once behind the picture that still covers it. */
  private async put({ track, set }: Loaded) {
    const S = this.scene, p = this.p, L = this.loading, first = !this.track; this.track = track; S.show(track, set); S.frame.lit = p.lights ?? (p.film !== null || null);
    const G = new Game(track, null, this.settings, this.input); G.counts = !p.test && !this.room; if (first) await L.run('try', () => S.attach(G, p.no)); if (this.dead) return;
    if (p.film !== null) { this.film = new FilmMoment(track, p.shot); await this.settleSize(); return; }
    this.game = G; if (S.R.car.body) S.R.car.body.car = G.body.p; if (p.cam) G.camera = G.menuCamera = p.cam; await L.run('warm', () => this.warmUp(first, x => L.part('warm', x))); if (this.dead) return; this.use(this.settings); this.panel?.follow(); this.files.release();
  }

  /** Chosen in the menu. The page stays, and so does everything that the stages share. */
  private async choose(stage: Stage) {
    this.wish = stage; this.introduced = null; keepStage(stage, this.p); if (!this.opened) return;      // start() brings it
    this.pause(); if (this.track) this.plan(NEXT_PLAN);
    try { await this.stages.want(stage); } catch (e) {
      if (this.wish !== stage || this.dead) return; const back = this.stages.shown?.stage; if (!back || back === stage) return this.fail(e);
      console.error(e); this.wish = back; this.room?.failed(); keepStage(back, this.p); this.introduced = null; this.ui?.setStage(back); this.ui?.sorry(`${stage.name} did not arrive. Check the connection and choose it again.`);
    }
    this.reveal();
  }
  // ---- rooms of an online race
  /** The menu wants to go into a room. In a new one the race is driven on the stage that was chosen here, else the host says it. */
  private visit(code: string, c: Choice) { this.room?.dispose(); const R = this.room = new Room(this.p, code, c, this.host, code ? null : roadOf(c)); this.ui?.join(R); if (R.road) this.move(R.road); }
  /** The race is driven on this stage. */
  private move(q: Stage) { if (q !== this.wish) { this.ui?.setStage(q); void this.choose(q); } else if (this.live) this.greet(); }
  /** The room gets the game of the stage that it waits for. */
  private greet() { const R = this.room, G = this.game; if (R && G && !R.race && R.road === this.track.stage) { G.counts = false; R.meet(G); } }
  /** Back to the game for one. */
  private leave() {
    const R = this.room, G = this.game; this.room = null; R?.dispose(); if (G) { G.mate = null; G.sky = 'stage'; G.counts = !this.p.test; G.toMenu(); this.scene.R.car.wear(0); } this.ui?.join(null);
    const u = new URL(location.href); u.searchParams.delete('race'); if (u.href !== location.href) history.replaceState(null, '', u);
  }
  /** Nothing is drawn while a stage is on its way: the graphics card has enough to do, and the picture of the stage covers the canvas. */
  private pause() { this.live = false; cancelAnimationFrame(this.raf); this.sound.rest(); this.phase = ''; }

  /** Everything that will be drawn is drawn once behind the loading screen: shaders are compiled, textures arrive, buffers get their size. */
  private async warmUp(first: boolean, tell: (done: number) => void) {
    const G = this.game!, S = this.scene, st = this.settings, w = this.track.stage.warm; if (first) await this.settleSize(); const size = first ? this.first : this.pace.size, places: [number, Settings['quality'] | null, typeof G.camera][] = this.p.test ? [[Math.max(this.p.s ?? w[0], this.track.stage.start + 1), null, 'cockpit']] : [[w[0], null, 'cockpit'], [w[1], null, 'cockpit'], [w[2], null, 'chase'], [w[3], null, 'trackside'], [w[4], null, 'cockpit'], [w[4], null, 'trackside'], [w[5], null, 'trackside']];
    let n = 0; const steps = places.length + 4; for (const [s, , cam] of places) { tell(n++ / steps); G.demo(s); G.camera = cam; for (let k = 0; k < 3; k++) { G.update(1 / 60); this.time += 1 / 60; this.pretend(G.car, k ? 1 : .5); S.fit(st.maxPixels, size, this.pace.scale, performance.now()); S.draw(this.moment(G), G.hud, st, this.time, 1 / 60); await S.done(); await nextFrame(); if (this.dead) return; } }
    this.pretended = []; if (first) { await this.calibrate(() => tell(n++ / steps)); if (this.dead) return; this.finest(); this.preset(); } G.camera = this.p.cam ?? 'bonnet'; G.toMenu(); S.restart(G);
    // the pictures in the size that was chosen
    for (let k = 0; k < 3; k++) { G.update(1 / 60); this.time += 1 / 60; S.fit(st.maxPixels, this.pace.size, this.pace.scale, performance.now()); S.draw(G, G.hud, this.settings, this.time, 1 / 60); await S.done(); }
  }
  private async settleSize() {
    this.pace.hz = this.p.hz; this.preset(); await nextFrame(); const S = this.scene, c = S.canvas, k = devicePixelRatio || 1, [w, h] = output([Math.max(1, c.clientWidth) * k, Math.max(1, c.clientHeight) * k], this.settings.maxPixels); this.first = this.film || this.p.w || this.pace.fixed !== null ? 1 : Math.min(1, Math.sqrt(MODERATE / (w * h))); S.fit(this.settings.maxPixels, this.first, this.pace.scale, performance.now());
  }
  /** size of the output while loading: the full size of a large window would need a gigabyte only for the measurement */
  private first = 1;
  /** ?w= &h= ask for exactly this size */
  private preset(gently = false) { const q = presetOf(this.settings); this.pace.fixed = this.p.scale; this.pace.held = this.settings.renderScale; this.pace.use(this.p.w ? { ...q, size: 1 } : q, gently); this.scene.quality(q); }

  /** What does the picture cost on this machine? Three sizes, a third of a second each. The car stands at the start line and the camera sits in it: what the player sees first. */
  private async calibrate(tell: () => void) {
    const P = this.pace, G = this.game!, S = this.scene, T = S.R.timer, st = this.settings, lo = .6; if (this.p.scale !== null) return; G.restart(); G.camera = 'cockpit'; S.restart(G);
    // the quarter of the quickest pictures: other programs can only make them slower
    const time = async (size: number, scale: number) => {
      tell();
      const one = () => { G.update(1 / 60); this.time += 1 / 60; S.fit(st.maxPixels, size, scale, performance.now()); S.draw(G, G.hud, st, this.time, 1 / 60); return S.done(); }, list: number[] = [], t0 = performance.now(); for (let k = 0; k < 4; k++) await one();
      for (let n = 0; n < 20 && (n < 6 || performance.now() - t0 < 350); n++) { delete T.ms['(gpu)']; const t1 = performance.now(); await one(); const wall = performance.now() - t1; if (T.ms['(gpu)'] === undefined) await new Promise(r => setTimeout(r)); list.push(T.ms['(gpu)'] ?? wall); } await nextFrame(); return list.sort((x, y) => x - y)[list.length >> 2];
    };
    // the small size tells what does not depend on the number of pixels
    const Z = this.first, small = Z * .35, a = await time(Z, 1), b = await time(Z, lo), c = this.p.w ? b * .3 : await time(small, lo); if (this.dead) return; P.learn(shares(a, b, c, Z, this.p.w ? 0 : small, lo));
  }
  /** As long as nobody has chosen the graphics: the finest preset that reaches 60 pictures a second with something to spare, all pixels of a large display when that costs little. */
  private finest() {
    if (!this.free) return; const P = this.pace, S = this.scene, side = Math.max(S.canvas.clientWidth, S.canvas.clientHeight) * devicePixelRatio, s = this.settings, grow = Math.max(1, side / Math.min(side, s.maxPixels || side));
    if (P.fits(PRESETS.ultra, .9, 2.4, grow)) { s.quality = 'ultra'; s.maxPixels = 0; } else s.quality = P.fits(PRESETS.very, .75, 1.6) ? 'very' : P.fits(PRESETS.high, .55) ? 'high' : P.fits(PRESETS.medium, .5, .85) ? 'medium' : 'low'; this.ui?.setSettings(s);
  }
  private get free() { return !(this.p.test || this.p.quality || this.pace.fixed !== null || chosen()); }
  /** During a drive: the machine was busy when it was measured and can do more now. Only ever a finer preset. */
  private finer() {
    const P = this.pace, all = ['low', 'medium', 'high', 'very', 'ultra'] as const, fits = [() => true, () => P.fits(PRESETS.medium, .5, .85), () => P.fits(PRESETS.high, .55), () => P.fits(PRESETS.very, .75, 1.6), () => P.fits(PRESETS.ultra, .9, 2.4)], now = all.indexOf(this.settings.quality); if (!this.free) return;
    for (let k = 4; k > now; k--) if (fits[k]()) { this.settings.quality = all[k]; this.ui?.setSettings(this.settings); this.preset(true); return; }
  }

  /** The stage that is wanted is there: it drives behind the menu, or begins at once for whoever has pressed Start already. */
  private reveal() {
    const p = this.p, G = this.game; if (this.dead || this.live) return; this.greet(); this.live = true; this.last = this.lastDraw = 0; this.settle = SETTLE;
    if (this.fresh) {
      this.fresh = false; if (G) {
        if (this.ui) void this.tools(this.ui);
        if (p.auto) G.demo(p.s ?? undefined); else if (p.s !== null) { G.demo(p.s); G.auto = false; if (p.ghost) { this.stand(p.s + p.ghost); const c = new Float32Array(STATE_SIZE); storeCar(G.car, c, 0); loadCar(c, 0, this.parked = newCarState()); } this.stand(p.s); if (p.dmg) G.strike(p.dmg); } else if (p.keys) G.start(); if (p.keys) this.robot = new Robot(p.keys);
        this.damaged = this.scene.R.car.loadDamage(this.files).catch(e => console.warn('damage will not be seen:', String(e)));
      }
      setTimeout(() => { void this.files.tidy(); void this.keep(); }, 3000);
    }
    this.introduce(this.track); this.ui?.ready(); this.raf = requestAnimationFrame(this.tick);
  }
  /** Keys, gamepad, mouse and window: from the first moment on, whichever stage is shown. */
  private listen() {
    this.input.attach(window, this.canvas); const unlock = () => this.sound.unlock(); for (const e of ['keydown', 'pointerdown', 'touchend']) addEventListener(e, unlock, true); if (this.p.test) unlock();
    addEventListener('keydown', e => { if (e.code === 'KeyF' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !this.ui?.modal) this.fullscreen(); }); document.addEventListener('visibilitychange', () => { this.sound.hide(document.hidden); this.pace.fresh(); this.last = 0; this.keepAwake(); }); addEventListener('blur', () => { if (!this.p.test && !this.input.analogSteer && !this.input.analogPedals && !this.fly?.on) this.game?.pause(); }); addEventListener('pointermove', () => { this.idleMouse = 0; });
  }
  /** Pictures that were unpacked on this visit are kept for the next one, while nobody drives. */
  private async keep() {
    const s = this.store; if (!s || this.dead) return; await s.save(() => this.live && !this.dead && (this.phase === 'menu' || this.phase === 'pause' || this.phase === 'finish')); if (!s.waiting) { s.rest(); if (!this.tidied) { this.tidied = true; void s.tidy(this.files.known); } }
  }
  private tidied = false; /** F10, page Weather: the air moves although the game stands still */ private breathing = false;
  /** Not in a release. F10: which car is driven and its numbers, and everything of the picture, while the game runs. F8: the camera leaves the car. */
  private async tools(ui: UI) {
    if (import.meta.env.RELEASE) return;                                                                // here, so that a release does not even contain the file
    const [{ createPanel }, { Fly }] = await Promise.all([import('../dev/panel'), import('../dev/fly')]);
    this.fly = new Fly({ canvas: this.canvas, game: () => this.game!, refuse: () => { const P = this.panel; this.again = !!P?.isOpen; if (this.again) P!.hide(); return !this.live || this.dead || this.film || ui.covered ? null : this.room ? 'No free camera in an online race' : ''; }, beside: () => this.panel?.isOpen ? this.panel.el : null, hold: on => this.hold(ui, on), lights: () => this.lights(), fullscreen: () => this.fullscreen() });
    this.panel = createPanel({ game: () => this.game!, allowed: () => this.live && !this.dead, flying: () => !!this.fly?.on, cover: on => { ui.covered = on || !!this.fly?.on; if (on) this.fly?.release(); else this.canvas.focus?.(); }, settings: () => this.settings, change: (s, keep) => { const before = this.settings; this.use(s); ui.setSettings(s); if (keep && !this.p.test) saveSettings(s, before); }, frame: () => this.scene.frame, renderer: () => this.scene.R, redraw: () => { this.settle = SETTLE * 3; }, breathe: on => { this.breathing = on; this.settle = SETTLE; } });
  }
  /** The game stands still for the free camera, or goes on where it was. */
  private hold(ui: UI, on: boolean) {
    const S = this.scene, I = this.game!.input; if (!on) this.panel?.hide(); ui.covered = on; ui.el.style.display = on ? 'none' : ''; I.clear(); I.enabled = !on; if (on) { this.sound.rest(); if (this.hidden) { this.hidden = false; S.restart(this.game!); } }
    else { S.frame.eye = null; S.frame.jump = true; this.settle = SETTLE; this.last = 0; this.canvas.focus?.(); } this.lastDraw = 0; this.pace.fresh(); if (on && this.again) this.panel?.open(); this.again = false;
  }
  /** The lamps of the own car, on and off. */
  private lights() { const F = this.scene.frame; F.lit = !(F.lit ?? F.dark); this.settle = SETTLE; }
  /** The car stands on the road at s, engine running, nobody drives. */
  private stand(s: number) { const G = this.game!, P = this.track.sample(s); G.body.place(s, P.lineD, 0, 0); for (let k = 0; k < 90; k++) G.update(1 / 60); }

  // ---------------------------------------------------------------- the loop
  /** pictures that were sent to the graphics card and are not finished */
  private flying = 0; private landed = () => { this.flying--; };
  private sent() { this.flying++; this.gpu.queue.onSubmittedWorkDone().then(this.landed, this.landed); }
  private tick = (now: number) => {
    if (this.dead || !this.live) return; this.raf = requestAnimationFrame(this.tick); if (!this.pace.refresh(now, this.flying)) return;
    try { if (this.film) this.drawFilm(now); else this.drawGame(now); this.faults = 0; } catch (e) { if (++this.faults === 1) console.error(e); if (this.faults > 20) this.fail(e); }
  };

  private drawGame(now: number) {
    const G = this.game!, S = this.scene, p = this.p, t0 = performance.now(), real = this.last ? now - this.last : 1000 / 60; this.last = now; const dt = p.step ? 1 / p.step : Math.min(this.pace.smooth(real), 100) / 1000; this.since += dt; this.robot?.update(this.since);
    if (this.fly?.on) return this.drawFree(this.fly, now, dt, real, t0);
    G.input.enabled = !this.ui?.modal; const hudKey = G.input.actions; if (this.room?.race) this.room.update(dt); else G.update(dt); if (hudKey.has('hud')) this.toggleHud(); if (hudKey.has('lights')) this.lights(); const h: HudState = G.hud; if (h.phase !== this.phase) this.enter(h.phase); this.ui?.update(h, G.playRate); if (this.ui?.modal) G.input.enabled = false; /* a page has just opened: the next key is for it, even if it comes before the next picture */ if (p.audio) { const T = S.frame.storm; for (const q of T.thunder.splice(0)) this.sound.thunder(q, T.numbers.thunder, G.view.matrix); this.sound.update(G, h, dt, G.flow === 0, S.wiperPhase, this.opponents(), S.frame.input.air ? S.frame.gale.here : 0, S.frame.input.pour?.force, S.frame.input.storm?.frame[0] ?? 0); } this.mouse(dt);
    // a menu with a picture of its own lies over everything: nothing is drawn behind it
    if (this.ui?.opaque) { this.hidden = true; this.lastDraw = 0; if (++this.pictures === p.frames) this.ready(); return; } if (this.hidden) { this.hidden = false; S.restart(G); this.pace.fresh(); this.settle = SETTLE; }
    const sized = S.fit(this.settings.maxPixels, this.pace.size, this.pace.scale, now); if (sized) this.settle = SETTLE;
    // in the pause the picture stays as it is; it is drawn again only when something has changed
    const paused = h.phase === 'pause', air = paused && this.breathing; if (paused && !air && this.settle <= 0) { this.lastDraw = 0; if (p.stats) this.stats.show(now); return; } if (paused) this.settle--; const step = paused ? 0 : dt * G.flow; this.time += air ? dt : step; S.frame.flow = G.flow; S.frame.eye = paused && this.panel?.isOpen ? dt : null; /* exposure and focus go on while somebody turns them */
    G.open = S.draw(this.moment(G), h, this.settings, this.time, step).tanY; this.sent(); const cpu = performance.now() - t0, ms = this.lastDraw ? now - this.lastDraw : real; this.lastDraw = now; const T = S.R.timer.ms, gpu = T['(gpu)'] ?? 0; this.stats.add(ms, cpu, gpu, G.car.s);
    if (!paused) { this.pace.step(gpu, ms, now, h.phase === 'menu' || h.phase === 'finish' || h.phase === 'countdown' || G.view.cut, h.phase === 'replay' ? 'replay' : G.view.mode === 'cockpit' ? 'seat' : 'outside'); if (this.pace.relearn()) this.finer(); this.slow(ms); } if (p.stats) this.stats.show(now, `${h.phase} s ${G.car.s.toFixed(1)}  d ${G.car.d.toFixed(2)}  ${(G.car.speed * 3.6).toFixed(0)} km/h`); if (++this.pictures === p.frames) this.ready();
  }

  /** F8: only the camera moves. No time passes in the world, not even for the rain (but see `breathing`); only the exposure goes on, because the camera comes into other light. */
  private drawFree(fly: Fly, now: number, dt: number, real: number, t0: number) {
    const G = this.game!, S = this.scene, F = S.frame; S.fit(this.settings.maxPixels, this.pace.size, this.pace.scale, now); fly.step(dt); if (this.breathing) this.time += dt; F.flow = 0; F.eye = dt; S.draw(this.moment(G, fly.view), G.hud, this.settings, this.time, 0); fly.drawn(); this.sent();
    const ms = this.lastDraw ? now - this.lastDraw : real, gpu = S.R.timer.ms['(gpu)'] ?? 0; this.lastDraw = now; this.stats.add(ms, performance.now() - t0, gpu, G.car.s); this.pace.step(gpu, ms, now, false, 'outside'); if (this.p.stats) this.stats.show(now, 'free camera');
  }

  private hidden = false;
  /** ?ghost=12: it stands there and does not move. On the wide road of a race it is another car, as solid as the own one. */
  private parked: CarState | null = null; /** tests put other cars here */ pretended: Opponent[] = []; private his: Opponent[] = []; private race: Opponent[] = [];
  /** Behind the loading screen another car stands in front of the own one, so that everything for it is ready before the first one comes. */
  private pretend(own: CarState, show: number) { const c = new Float32Array(STATE_SIZE); storeCar(own, c, 0); const h = this.pretended[0]?.car ?? newCarState(); loadCar(c, 0, h); h.x += Math.sin(own.yaw) * 6; h.y += Math.cos(own.yaw) * 6; this.pretended = [{ id: 0, livery: 1, car: h, events: [], damage: null, show, cuts: 0 }]; }
  /** The other cars that can be seen and heard: bots, or everybody else in an online race. */
  private opponents(): readonly Opponent[] {
    if (this.pretended.length) return this.pretended; const R = this.room?.race, L = this.race; L.length = 0; const seat = (id: number) => this.his[id] ??= { id, livery: id + 1, car: null as unknown as CarState, events: [], damage: null, show: 1, cuts: 0 };
    if (this.parked && isWide(this.track.stage)) { const h = seat(0); h.car = this.parked; L.push(h); return L; }
    this.game?.others.forEach((o, k) => { const h = seat(k); h.livery = o.seat.id; h.car = o.car; h.events = o.events; h.damage = o.damage; h.show = o.seen; h.cuts = o.cuts; h.quiet = false; h.tape = o.tape; L.push(h); }); if (L.length || !R?.on) return L;
    R.foes.forEach((f, k) => { const h = seat(k); h.livery = f.id; h.car = f.car; h.events = f.events; h.damage = f.damage; h.show = f.seen; h.cuts = f.rival.cuts; h.quiet = f.quiet; h.tape = f.tape; L.push(h); }); return L;
  }
  /** ?out=200&dist=6&up=1.6: another camera, degrees around the car (0 = in front of it); view = that of the free camera: nothing happens to the car then */
  private moment(g: Moment, view: Moment['view'] | null = null): Moment {
    const p = this.p, rivals = this.opponents(); if (!view && p.out === null && !rivals.length && !this.parked) return g; const m: Moment = { car: g.car, events: view ? [] : g.events, weather: g.weather, damage: g.damage, tape: g.tape, ghost: this.parked ?? g.ghost, ghostShow: this.parked ? 1 : g.ghostShow, rivals, view: view ?? g.view, phase: g.phase }; if (view || p.out === null) return m;
    const c = g.car, a = p.out * Math.PI / 180 + c.yaw, x = c.x + Math.sin(a) * p.dist, y = c.y + Math.cos(a) * p.dist, z = c.z + p.up; mat4.lookAlong(this.outside, [x, y, z], [c.x - x, c.y - y, c.z + .6 - z], [0, 0, 1]); m.view = { mode: 'free', matrix: this.outside, fov: g.view.fov, inCar: null, car: g.view.car, cut: g.view.cut }; return m;
  }

  /** A frame of the film: with motion blur the drive runs up to it, else everything stands still. After `frames` pictures the last one stays. */
  private drawFilm(now: number) {
    const p = this.p, F = this.film!, S = this.scene, moving = (p.mb ?? 0) > 0, n = this.pictures; if (S.fit(1e5, 1, this.pace.scale, now) && n >= p.frames) this.settle = SETTLE; if (n >= p.frames && !p.live && (moving || --this.settle < 0)) return;
    const dt = 1 / 60, left = Math.max(0, p.frames - 1 - n), f = p.film! - (moving ? left * F.shot.fps * dt : 0); F.set(f); F.view.cut = n === 0; this.time = F.car.t; const t0 = performance.now(); S.draw(this.moment(F), F.hud, this.settings, this.time + (moving ? 0 : n * dt), dt, true); this.sent(); this.stats.add(this.lastDraw ? now - this.lastDraw : 0, performance.now() - t0, S.R.timer.ms['(gpu)'] ?? 0, F.car.s); this.lastDraw = now;
    if (p.stats) this.stats.show(now, `${F.name} ${f.toFixed(1)}  s ${F.car.s.toFixed(1)}`); if (++this.pictures === p.frames) this.ready();
  }
  private ready() { this.damaged.then(() => this.scene.done()).then(nextFrame).then(() => { window.__ready = true; }); }

  // ---------------------------------------------------------------- changes
  private go(f: () => void) { f(); this.canvas.focus?.(); this.sound.unlock(); this.keepAwake(); }
  private enter(ph: Phase) { const old = this.phase; this.phase = ph; if (ph === 'pause') this.settle = 0; if (old === 'pause') { this.pace.fresh(); this.lastDraw = 0; } else if (ph === 'countdown' || ph === 'replay' || ph === 'menu') this.scene.restart(this.game!); this.keepAwake(); if (this.store?.waiting) void this.keep(); }
  /** New settings, also while driving. */
  use(s: Settings) { this.settings = { ...s }; if (this.p.grain !== null) this.settings.grain = this.p.grain; if (this.scene) this.preset(); this.game?.setSettings(this.settings); this.sound.settings(this.settings); this.settle = SETTLE; }
  private toggleHud() { const s = { ...this.settings, hud: !this.settings.hud }; this.settings = s; this.ui?.setSettings(s); saveSettings(s); this.game?.setSettings(s); }
  private fullscreen() { const d = document, nav = navigator as any; if (d.fullscreenElement) { nav.keyboard?.unlock?.(); d.exitFullscreen().catch(() => {}); } else d.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).then(() => nav.keyboard?.lock?.(['Escape'])).catch(() => {}); }
  /** The mouse pointer goes away while driving. */
  private mouse(dt: number) { const hide = !this.ui?.modal && (this.idleMouse += dt) > 1.5; const c = hide ? 'none' : ''; if (this.canvas.style.cursor !== c) this.canvas.style.cursor = c; }
  /** The screen must not go dark while somebody drives with a gamepad. */
  private keepAwake() { const want = !document.hidden && (this.phase === 'drive' || this.phase === 'countdown' || this.phase === 'replay'); if (want && !this.wake) navigator.wakeLock?.request('screen').then(w => { this.wake = w; w.addEventListener('release', () => { this.wake = null; }); }).catch(() => {}); else if (!want && this.wake) { this.wake.release().catch(() => {}); this.wake = null; } }

  /** Six seconds of slow pictures with the coarsest picture: perhaps the wrong graphics card is at work. Told once. */
  private slow(ms: number) { const P = this.pace; if (this.told || !P.live) return; this.slowFor = P.struggling ? this.slowFor + ms : Math.max(0, this.slowFor - ms); if (this.slowFor < 6000) return; this.told = true; const name = onWindows() ? builtIn(this.gpu) : null; if (name) this.ui?.slowGpu(name); }
  private told = false; private slowFor = 0;

  /** Shader programs that were built in the middle of a picture (src/core/pipes.ts): none, when all is well. */
  get late() { return Pipes.late; }
  /** For tests and tools, not in a release. */
  private hooks() { if (import.meta.env.RELEASE) return; Object.defineProperty(window, '__stats', { configurable: true, get: () => this.stats.summary }); Object.defineProperty(window, '__frames', { configurable: true, get: () => this.stats.last }); window.__dump = which => this.stats.dump(which); window.__regions = async w => (await import('./regions')).regions(this.scene.R, this.track, w); window.__R = this.scene.R; window.__app = this; }
}
