/**
 * One session: the car in the wood behind the menu, the start, the stage against the clock, the finish, the replay.
 *
 *   const game = new Game(track, null, settings); game.input.attach(window, canvas);
 *   every frame: game.input.enabled = !ui.modal; game.update(seconds since the last frame); then draw game.car from game.view.matrix, play game.events, ui.update(game.hud)
 *
 * The car, its driver and the rules for them are the `Racer` (racer.ts); here is what a person sees and hears of him: camera, tape, instruments, best times, menu.
 * No DOM in here: everything also runs in Node, much faster than real time.
 */
import type { CameraMode, CarEvent, CarState, DriveInput, Driving, HudState, Phase, RunResult, Settings, Weather } from '../types.ts';
import { DEFAULT_SETTINGS, DRIVINGS, carFor, marksOf } from '../types.ts';
import type { Track } from '../world/track.ts';
import type { Car } from '../physics/car.ts';
import type { Driver, DriverMode } from '../physics/driver.ts';
import type { Ai } from '../physics/ai.ts';
import { lerpCar, newCarState } from '../physics/state.ts';
import { DT, G, SIM } from '../physics/params.ts';
import { Cameras, reach, lowest, GRID, LINE, PAIR, POSTER, ROOM, STOP, stopFor, stopOf, type Shot, type View } from './cameras.ts';
import { Director } from './director.ts';
import { Input } from './input.ts';
import { newWeather, paceNotes, SKIES, weatherAt, type Note, type Sky } from './stage.ts';
import type { Stage } from '../world/stages.ts';
import { carOf, fingerprint, NITRO, Recorder, round, type Recorded } from './record.ts';
import { Ghost, loadBest, saveBest, Tape, TAPE_HZ, type Best } from './tape.ts';
import { clamp, sst } from './mat.ts';
import type { Damage } from '../damage/model.ts';
import type { DamageNow } from '../damage/types.ts';
import { cos, hypot, sin } from '../physics/num.ts';
import { FLAG, H, KIND } from './rival.ts';
import { Field } from './field.ts';
import { Other } from './other.ts';
import type { Level } from './race.ts';
import { Racer } from './racer.ts';

/** Seconds of the countdown, the first time and when somebody tries again. */
const COUNT = 5, AGAIN = 3;
const CYCLE: CameraMode[] = ['cockpit', 'bonnet', 'chase'], WATCH: CameraMode[] = ['trackside', 'cockpit', 'chase', 'free'];

/** The opponent of an online race (online.ts), as the own drive sees him: his car makes every step of the physics together with the own one. */
export interface Mate {
  /** where the own car waits at the start line, metres to the right of the middle */
  readonly lane: number;
  /** a row of n steps begins; around each of them; then the picture between the last two */
  begin(tick: number, n: number): void; before(): void; after(tick: number, last: boolean): void; show(k: number, dt: number): void;
  /** 60 times a second: his state for the replay, and the replay at the time t */
  stamp(): void; play(t: number, was: number): void;
  /** the own car was put somewhere else; it is behind the finish */
  moved(): void; finished(r: RunResult): void;
  /** Only with a referee (net/player.ts), who decides about the own car as well: where it stands at the start; the player wants to be put back on the road; what the picture still adds to the car while it passes over to what the referee has said; the places. */
  readonly place?: { s: number; d: number }; back?(): void; adds?(c: CarState): void; places?(h: HudState): void;
}

/** A race on the road against bots: how many, how good, and the seed that decides who they are. order: who stands in front at the start, as numbers of the seats, 0 = the player; missing = he is the last one. contact: the cars can touch each other. */
export interface Versus { rivals: number; level: Level; seed: number; order?: readonly number[]; contact?: boolean }

export class Game {
  readonly track: Track; readonly stage: Stage; settings: Settings; readonly input: Input;
  /** state of the car for this picture */
  readonly car: CarState = newCarState();
  /** the one at this computer: his car, his driver, and the rules for him */
  readonly me: Racer;
  /** what happened since the last picture */
  readonly events: CarEvent[];
  readonly hud: HudState; readonly weather: Weather = newWeather(); readonly view: View; readonly notes: Note[];
  /** car of the best run at this moment, or null */
  ghost: CarState | null = null;
  /** how clearly the ghost may be seen, 0 … 1: nothing while it is as near as the own car */
  ghostShow = 0;
  /** posts, signs and tape that lie on the ground: 1 per index of track.solids */
  readonly broken: Uint8Array;
  /** what is bent and broken since the start, and the moment of it that belongs to this picture; only to be looked at, the car drives as before */
  readonly damage: DamageNow; private readonly hurt: Damage;
  /** camera that the player has chosen; camera behind the menu; both may be set */
  camera: CameraMode = 'cockpit'; menuCamera: CameraMode = 'trackside';
  /** the simulation behind `car`, all of it part of `me` */
  readonly body: Car; readonly driver: Driver; readonly ai: Ai;
  private now: Phase = 'menu';
  /** What the player is doing. The rules for his car follow it: none behind the menu, others behind the finish. */
  get phase(): Phase { return this.now; }
  set phase(p: Phase) { this.now = p; if (p !== 'pause' && p !== 'replay') this.me.state = p === 'finish' ? 'over' : p === 'countdown' || p === 'drive' ? 'race' : 'rest'; }
  /** the weather that somebody has chosen for this race */
  sky: Sky = 'stage';
  /** the computer drives, also during a stage (tests, pictures) */
  get auto() { return this.me.auto; }
  set auto(on: boolean) { this.me.auto = on; }
  /** somebody drives against us; then the race never waits: a pause only takes the hands off the wheel (`held`) */
  mate: Mate | null = null; held = false;
  /** a race against bots: all who take part, the player has the seat 0; and the bots as one sees and hears them. null = he drives alone against the clock */
  field: Field | null = null; readonly others: Other[] = []; private against: Versus | null = null;
  /** The next start is a race against bots; null = against the clock. Such a race has no best times, no ghost and no record: the others are in the way, and the road is another one. */
  versus(v: Versus | null) {
    this.field?.close(); this.field = null; this.others.length = 0; this.against = v; this.ai.aside = 0; if (!v) return; const F = this.field = new Field(this.track, { seed: v.seed, contact: v.contact ?? true }); F.add(this.me); F.bots(v.rivals, v.level); for (const q of F.seats) if (q.id) this.others.push(new Other(q));
  }
  /** What the others need for the stage, in the order of their seats; who is still on the way (there = false) gets what he will need if he goes on like this. */
  standings(): { time: number; there: boolean }[] { const F = this.field; return F ? this.others.map(o => ({ time: F.total(o.seat.id), there: o.racer.state === 'over' })) : []; }
  /** Do the times count? false = nothing is read from the browser or kept there, no ghost (tests). */
  get counts() { return this.keep; }
  set counts(v: boolean) { this.keep = v; this.best = this.mine(); this.hud.best = this.best?.time ?? null; if (!v) this.ghost = null; }
  /** The car or the hands have other numbers than params.ts (src/dev): a run that was driven with them, even for a moment, does not count and is not recorded. */
  get tuned() { return this.changed; }
  set tuned(v: boolean) { this.changed = v; if (v) this.other = true; }
  private changed = false; private other = false;
  /** Which of the cars stands there. The setting counts from the next start on; behind the menu at once. */
  get driving(): Driving { return this.me.driving; }
  /** The best run of this computer. The wide road of the races has none. */
  private mine(car = this.driving): Best | null { return this.keep && !this.stage.wide ? loadBest(car, this.stage) : null; }
  /** Another car, with a best run of its own. */
  private equip(to = carFor(this.settings)) {
    if (to === this.driving) return; this.me.equip(to); this.changed = this.other = false; this.best = this.mine(to); this.hud.best = this.best?.time ?? null;
  }
  /** seconds of the replay; speed of the replay, 0 = stands */
  playT = 0; playRate = 1;

  private keep = true; private cams: Cameras; private director: Director; /** the slow look at the car before the first start */ private intro = false; /** the camera in front of which the car stops */ private last: Shot = STOP; private a = newCarState(); private b = newCarState(); private left = 0; /** 60 states of the car a second, from the countdown to the stop behind the finish */ readonly tape = new Tape(); private record = new Recorder(); private best: Best | null; private ghostCar = newCarState(); /** hands and feet of `me` */ private readonly mode: DriverMode; private readonly inp: DriveInput;
  private before: Phase = 'drive'; /** second of the tape at which the clock began */ private t0 = 0; private watch: CameraMode = 'trackside'; private noteAt = 0; private fps = 60; private evAt = 0; private brAt = 0;

  /** `run` is not needed any more (the track knows the run of the film) and may be null. input = that of the game on the stage before, so that keys and gamepad stay connected. */
  constructor(track: Track, run: unknown = null, settings: Settings = DEFAULT_SETTINGS, input = new Input()) {
    void run; this.input = input; this.track = track; const { start: START, finish: FINISH } = this.stage = track.stage; this.settings = { ...settings }; const me = this.me = new Racer(track); this.events = me.events; this.body = me.body; this.driver = me.driver; this.ai = me.ai; this.mode = me.mode; this.inp = me.inp; this.hurt = me.hurt; this.damage = { state: me.hurt, t: 0 }; this.broken = me.body.body.broken; me.watcher = { go: () => { this.t0 = this.tape.seconds; }, split: i => this.passed(i), placed: () => this.placed(), finished: () => this.arrived() }; this.cams = new Cameras(track); this.director = new Director(track); this.view = this.cams.view; this.notes = paceNotes(track); this.best = this.mine('normal');
    this.hud = { phase: 'menu', countdown: COUNT, time: 0, speed: 0, gear: 1, rpm: 0, throttle: 0, brake: 0, progress: 0, toGo: FINISH - START, splits: [], best: this.best?.time ?? null, note: null, wrongWay: false, offRoad: false, arcade: null, ultra: null, result: null, fps: 60, penalties: 0, held: false }; this.toMenu(); this.update(0);
  }

  // ---------------------------------------------------------------- commands
  /** Go to the start line; the clock begins to count down. */
  start() { this.auto = false; this.line(COUNT); this.intro = true; }
  /** Once more, with a shorter countdown. */
  restart() { this.line(AGAIN); }
  /** The start of a race against somebody else: `mate` is there already. */
  race() { this.auto = false; this.line(COUNT); this.intro = true; }
  /** Seconds since the car stands at the start line. A race that has fallen behind makes up the missing ones without a picture. */
  get time() { return this.me.tick * DT + this.left; }
  skip(sec: number) { for (; sec > 0; sec -= .1) this.simulate(Math.min(sec, .1)); this.events.length = 0; }
  /** Everything that another computer needs to go on with this car: see rival.ts. */
  word(m: Float32Array, race: number, jumps: number, loose: boolean) {
    const i = this.inp, q = this.mode, computer = this.phase === 'finish' || this.auto, me = this.me, [x, y] = this.hurt.lean(me.tick / 480); if (computer && !q.arcade && !q.ultra) Object.assign(this.driver.out, this.ai.out);
    m[H.kind] = KIND; m[H.race] = race; m[H.tick] = me.tick; m[H.flags] = (computer ? FLAG.computer : 0) + (q.gearbox === 'manual' ? FLAG.manual : 0) + (q.analogSteer ? FLAG.steer : 0) + (q.analogPedals ? FLAG.pedals : 0) + (loose ? FLAG.loose : 0) + (this.phase === 'finish' ? FLAG.done : 0) + (q.rim ? FLAG.rim : 0) + FLAG.car * DRIVINGS.indexOf(this.driving); m[H.jumps] = jumps;
    m[H.steer] = i.steer; m[H.throttle] = i.throttle; m[H.brake] = i.brake; m[H.handbrake] = i.handbrake; m[H.nitro] = i.nitro; m[H.help] = q.help * 100; m[H.leanX] = x; m[H.leanY] = y; m[H.fines] = me.pen; m[H.headYaw] = me.helmet.yaw; m[H.headPitch] = me.helmet.pitch; m[H.headRoll] = me.helmet.roll; this.driver.carry(m, this.body.carry(m, H.size, false), false);
  }
  /** The computer drives the stage with clock and instruments, from the place `s` at full speed or from the start line. */
  demo(s = this.stage.start) { this.line(COUNT); this.auto = true; if (s > this.stage.start) { this.phase = 'drive'; this.put(s, this.ai.plan.offset(s), this.ai.plan.speed(s)); this.me.from(s); } this.update(0); }
  /** The car stands in the wood behind the menu. */
  toMenu() { this.versus(null); this.phase = 'menu'; this.auto = this.held = false; this.ghost = null; this.equip(); this.clear(); this.body.body.mend(); this.me.count = 0; this.put(this.stage.menu.s, this.mate ? ROOM.d : this.stage.menu.d, 0); }
  pause() { if (this.mate) { this.held = this.phase === 'drive' || this.phase === 'countdown'; this.input.clear(); return; } if (this.phase === 'drive' || this.phase === 'countdown') { this.before = this.phase; this.phase = 'pause'; this.input.clear(); } }
  resume() { this.held = false; if (this.phase === 'pause') { this.phase = this.before; this.input.clear(); } }
  /** Watch the last run. */
  replay() { if (this.tape.n < 30) return; this.director.plan(this.tape, this.t0, this.last); this.phase = 'replay'; this.playT = this.director.first; this.playRate = 1; this.evAt = this.brAt = 0; this.broken.fill(0); this.watch = 'trackside'; this.ghost = null; this.cams.jump(); this.input.clear(); }
  /** Back to the results. */
  endReplay() { if (this.phase !== 'replay') return; this.phase = 'finish'; for (const q of this.tape.broken) this.broken[q.index] = 1; this.cams.jump(); }
  /** Tests and pictures: blows without a drive, see Damage.strike(). The next picture tells of them, so they are heard as well. */
  strike(text: string) { const n = this.events.length; this.hurt.strike(text, this.me.tick / 480, this.body); this.struck.push(...this.events.splice(n)); }
  private struck: CarEvent[] = [];
  setSettings(s: Settings) { this.settings = { ...s }; if (this.phase === 'menu' && carFor(s) !== this.driving) this.toMenu(); }
  /** Put the car back on the road (key R): where it left the road, not where it came to rest. Costs five seconds. */
  reset() { if (this.mate?.back) { this.mate.back(); return; } if (this.me.running) this.record.back(); this.me.back(); }
  /** Drive a written run again, as fast as the machine can; afterwards the game stands in front of its results, or in the drive when the run never came to the finish. See check.ts. */
  again(r: Recorded) {
    this.auto = false; this.line(r.countdown * DT > (COUNT + AGAIN) / 2 ? COUNT : AGAIN, carOf(r)); const i = this.inp, m = this.mode, set = (help: number, flags: number) => { m.help = help / 100; m.gearbox = flags & 1 ? 'manual' : 'auto'; m.analogSteer = !!(flags & 2); m.analogPedals = !!(flags & 4); m.rim = !!(flags & 16); i.nitro = flags & NITRO ? 1 : 0; }; Object.assign(m, r.mode); i.steer = i.throttle = i.brake = i.handbrake = i.nitro = 0; i.shiftUp = i.shiftDown = false;
    for (const c of r.changes) { for (let n = c.after; n > 0 && this.phase !== 'finish'; n -= 8) { this.events.length = 0; this.steps(Math.min(n, 8), false); } if (this.phase === 'finish') break; if (c.back && this.me.running) this.me.back(); i.steer = c.steer / 127; i.throttle = c.gas / 255; i.brake = c.brake / 255; i.handbrake = c.hand / 255; i.shiftUp = c.up; i.shiftDown = c.down; set(c.help, c.flags); }
    this.events.length = 0; this.input.clear(); this.show();
  }
  /** Tangent of half the height of the picture, told by whoever draws it: the view out of the cockpit may go down only as far as there is a floor. */
  set open(x: number) { this.cams.open = x; }
  /** How fast the world runs: 1, less in the slow motion of the replay, 0 while it is held. Rain, wind and spray should follow. */
  get flow() { return this.phase === 'replay' ? Math.min(1, Math.abs(this.playRate)) : 1; }

  private clear() { this.me.fresh(); this.other = this.changed; this.tape.clear(); this.noteAt = 0; const h = this.hud; h.splits = []; h.result = null; h.wrongWay = h.offRoad = false; h.note = null; h.penalties = 0; h.time = 0; }
  private line(count: number, driving?: Driving) { this.equip(driving); this.phase = 'countdown'; this.me.count = count; this.intro = this.held = false; this.clear(); this.body.body.mend(); if (this.field) this.grid(count); else this.put(this.mate?.place?.s ?? this.stage.start, this.mate?.lane ?? 0, 0); this.cams.jump(); this.input.clear(); this.inp.shiftUp = this.inp.shiftDown = false; this.listen(); this.record.start(Math.round(count / DT), this.mode, fingerprint(this.track, this.driving)); this.best = this.field || this.mate ? null : this.best ?? this.mine(); this.hud.best = this.best?.time ?? null; }
  /** Everybody to the start line, all with the same car. */
  private grid(count: number) { const F = this.field!, n = F.seats.length; for (const q of F.seats) { if (q.id) { q.racer.equip(this.driving); q.racer.mode.gearbox = 'auto'; } } F.line(count, this.against?.order ?? [...Array(n - 1).keys()].map(k => k + 1).concat(0)); for (const o of this.others) o.fresh(); }
  private put(s: number, d: number, v: number) { this.me.put(s, d, v); }
  /** The own car stands somewhere else, whoever has put it there. */
  private placed() { this.body.write(this.a); this.body.write(this.b); this.left = 0; this.tape.jump(); this.cams.jump(); this.mate?.moved(); }

  // ---------------------------------------------------------------- one picture
  update(realDt: number) {
    const dt = clamp(realDt, 0, .1), I = this.input; this.events.length = 0; this.events.push(...this.struck.splice(0)); if (realDt > 0) this.fps += (1 / Math.max(realDt, 1e-3) - this.fps) * .05; const G = this.car; I.moving = this.phase !== 'countdown' && Math.hypot(G.vx, G.vy) > 1.6; I.reach = reach(this.view.mode); I.low = lowest(this.view.mode, this.cams.open); I.manual = this.settings.gearbox === 'manual'; const sim = this.driving === 'simulation'; I.firm = sim ? SIM.firm : 1; I.travel = !this.auto && !this.mode.ultra && !this.mode.arcade && (this.phase === 'drive' || this.phase === 'countdown') ? this.driver.travel(sim) : null; I.poll(dt); this.commands();
    if (this.phase === 'replay') this.play(dt); else if (this.phase !== 'pause') this.simulate(dt);
    const c = this.car; weatherAt(c.s, this.weather, this.stage); if (SKIES[this.sky].is) Object.assign(this.weather, SKIES[this.sky].is); const ph = this.phase, film = ph === 'replay', line = this.intro && ph === 'countdown' && this.me.count > COUNT - 2, watch = film ? this.watch : ph === 'menu' ? this.menuCamera : line || (ph === 'finish' && this.me.endT > 1.6) ? 'trackside' : this.camera, V = this.cams; V.shot = ph === 'menu' ? (this.mate ? PAIR : POSTER) : line ? (this.mate ? GRID[this.mate.lane < 0 ? 0 : 1] : this.field ? GRID[c.d < 0 ? 0 : 1] : LINE) : film ? this.director.at(this.playT).shot : ph === 'finish' && c.s > stopOf(this.stage).from ? this.last : this.director.shotAt(c.s); V.side = ph === 'menu' ? (this.mate ? ROOM.side : -.3) : ph === 'finish' ? -.14 : 0; V.outside = ph === 'menu'; I.keep = watch === 'free'; V.jerks = this.hurt.jerks; V.now = film ? this.playT : this.me.tick / 480;
    if (this.phase !== 'pause' || realDt === 0) this.cams.update(c, watch, this.settings, I.look, dt, this.phase === 'pause', film ? this.playRate : 1); this.show(); if (this.phase === 'drive' || this.phase === 'countdown') this.shake(dt);
  }

  private commands() {
    const A = this.input.actions, ph = this.phase; if (!A.size) return;
    if (A.has('away')) this.pause(); if (A.has('pause')) { if (ph === 'replay') this.endReplay(); else if (ph === 'pause' || this.held) this.resume(); else this.pause(); }
    if (A.has('camera')) { if (ph === 'replay') this.watch = WATCH[(WATCH.indexOf(this.watch) + 1) % WATCH.length]; else if (ph === 'drive' || ph === 'countdown') { this.intro = false; if (this.camera === 'chase' && !this.cams.far) this.cams.far = true; else { this.cams.far = false; this.camera = CYCLE[(CYCLE.indexOf(this.camera) + 1) % CYCLE.length]; } } }
    if (A.has('restart') && !this.mate && (ph === 'drive' || ph === 'countdown')) this.restart(); else if (A.has('reset') && ph === 'drive') this.reset();
  }

  /** What the person does and how it is to be understood, rounded like in the record. */
  private listen() {
    const I = this.input, m = this.mode, i = this.inp, k = I.drive; m.analogSteer = I.analogSteer; m.analogPedals = I.analogPedals; m.rim = !!m.sim && I.rim; m.help = this.driving === 'normal' ? this.settings.steeringHelp : 0; m.gearbox = this.settings.gearbox; i.steer = k.steer; i.throttle = k.throttle; i.brake = k.brake; /* Ultra arcade has no use for a handbrake: both buttons are nitro there */ i.handbrake = m.ultra ? Math.max(k.handbrake, k.nitro) : k.handbrake; i.nitro = m.boost ? k.nitro : 0; i.shiftUp ||= k.shiftUp; i.shiftDown ||= k.shiftDown; round(i, m);
  }

  private simulate(dt: number) {
    const computer = this.phase === 'menu' || this.phase === 'finish' || this.auto, T = this.tape; this.listen();
    this.left += dt; const n = Math.floor(this.left / DT + 1e-6); this.left = Math.max(0, this.left - n * DT); if (!computer) this.record.add(n, this.inp, this.mode);
    const rec = this.steps(n, computer); if (n > 0) this.save(this.b); const k = clamp(this.left / DT, 0, 1); lerpCar(this.a, this.b, k, this.car); this.lean(this.me.tick / 480); this.mate?.adds?.(this.car); this.mate?.show(k, dt); for (const o of this.others) o.show(k, dt, this.view); if (!rec) return; const t = T.seconds, L = this.body.body.brokenList; for (const e of this.events) T.events.push({ t, e }); while (T.broken.length < L.length) T.broken.push({ t, index: L[T.broken.length] });
  }

  /** The car of the picture goes on until its bent metal touches what it has hit. */
  private lean(t: number) { const c = this.car, [x, y] = this.hurt.lean(t), sn = sin(c.yaw), cs = cos(c.yaw); c.x += x * cs + y * sn; c.y += y * cs - x * sn; }

  /** n steps of the physics with the input as it stands. Returns whether they are on the tape. */
  private steps(n: number, computer: boolean): boolean {
    const me = this.me, M = this.mate, F = this.phase === 'menu' ? null : this.field; M?.begin(me.tick, n); if (!F) this.ai.aside = M && computer ? M.lane * clamp((this.body.s - this.stage.finish) / 50, 0, 1) : 0;
    // the tape runs until the car stands behind the finish
    const T = this.tape, rec = this.phase !== 'menu' && !(this.phase === 'finish' && (me.endT > 16 || me.rest > 2));
    for (let i = 0; i < n; i++) {
      const tick = me.tick, last = i === n - 1, tape = tick % (480 / TAPE_HZ) === 0 && rec; if (last) this.save(this.a);
      if (F) { if (last) for (const o of this.others) o.before(); F.step(); if (last || tape) for (const o of this.others) o.after(tape); }
      else { M?.before(); me.drive(computer); M?.after(tick, last); me.settle(); }
      if (tape) { this.save(this.b); M?.adds?.(this.b); T.add(this.b); M?.stamp(); }
    }
    return rec;
  }
  private save(o: CarState) { this.me.write(o); }

  /** A split: the clock, and how far ahead of the best run or behind it. */
  private passed(i: number) { const me = this.me, old = this.best?.splits[i]; this.hud.splits.push({ at: this.stage.splits[i], time: me.clock, delta: old ? me.totals[i] - old : null }); }

  /** The own car is behind the finish line: time card, best run, record. */
  private arrived() {
    const me = this.me, total = me.total, person = !this.auto && this.keep, player = person && !this.other && !this.field && !this.mate && !this.stage.wide, old = player ? this.best : null, best = player && (!old || total < old.time); this.phase = 'finish'; this.last = stopFor(this.body.speed, this.track, this.driving); this.hud.result = { time: total, splits: this.hud.splits.map(q => q.time), penalties: me.pen, best, previousBest: old?.time ?? null, topSpeed: me.top, driver: player || this.mate || (this.field && person) ? 'player' : person ? 'tuned' : 'computer', ...marksOf(this.driving), ...(this.mode.ultra ? { points: this.driver.ultra.total } : {}) }; this.record.stop(); if (this.mate) this.mate.finished(this.hud.result); else if (!this.auto && !this.other && !this.field) this.hud.result.record = this.record.text();
    if (best) { this.best = { time: total, splits: [...me.totals], ghost: Ghost.from(this.tape, this.t0, this.tape.seconds) }; saveBest(this.best, this.driving, this.stage); }
  }

  private play(dt: number) {
    const T = this.tape, D = this.director, k = this.input.drive, old = this.playT, rate = k.steer > .3 ? 4 : k.steer < -.3 ? -4 : k.handbrake > .5 ? 0 : this.watch === 'trackside' ? D.rate(old) : 1, want = clamp(old + dt * rate, D.first, D.end), t = this.playT = clamp(D.skip(want, rate < 0), D.first, D.end); this.playRate = rate; T.at(t, this.car); this.lean(t); this.mate?.play(t, old); for (const o of this.others) o.play(t, old, this.view); if (t !== want || T.jumped(old, t)) this.cams.jump(); if (rate < 0) { while (this.evAt > 0 && T.events[this.evAt - 1].t > this.playT) this.evAt--; while (this.brAt > 0 && T.broken[this.brAt - 1].t > this.playT) this.broken[T.broken[--this.brAt].index] = 0; }
    while (this.evAt < T.events.length && T.events[this.evAt].t <= this.playT) { const q = T.events[this.evAt++]; if (rate > 0 && rate <= 1 && q.t > t - .1) this.events.push(q.e); } while (this.brAt < T.broken.length && T.broken[this.brAt].t <= this.playT) this.broken[T.broken[this.brAt++].index] = 1;
    if (t >= D.end && rate > 0) this.endReplay();
  }

  // ---------------------------------------------------------------- interface
  private show() {
    const me = this.me; this.damage.t = this.phase === 'replay' ? this.playT : me.tick / 480; const h = this.hud, c = this.car, replay = this.phase === 'replay'; if (this.phase === 'countdown' && me.count <= 0 && h.countdown <= 0) this.phase = 'drive'; h.phase = this.phase; h.held = this.held; this.places(h); h.countdown = me.count; h.time = replay ? clamp(this.playT - this.t0, 0, me.clock) : me.clock; h.wrongWay = me.astray; h.offRoad = me.off; h.speed = Math.abs(c.speed); h.gear = c.gear; h.rpm = c.rpm; const foot = this.auto || this.phase === 'finish' ? this.ai.out : this.inp; h.throttle = foot.throttle; h.brake = foot.brake; h.progress = this.track.part(c.s); h.toGo = Math.max(0, this.stage.finish - c.s); if (this.stage.laps) { const l = h.lap ??= { now: 1, of: this.stage.laps }; l.now = clamp(l.of - Math.ceil(h.toGo / this.track.length - 1e-6) + 1, 1, l.of); } h.penalties = me.pen; h.fps = this.fps; this.weight(h); this.wild(h); this.note(c, h);
    const at = this.phase === 'pause' ? this.before : this.phase; if ((at === 'drive' || (at === 'countdown' && me.count <= 0)) && this.best?.ghost && !this.auto) { this.ghost = me.clock < this.best.ghost.seconds ? this.ghostCar : null; if (this.ghost) { this.best.ghost.at(me.clock, this.ghost); this.ghostShow = sst(4.5, 11, hypot(this.ghost.x - c.x, this.ghost.y - c.y)); } } else this.ghost = null;
  }

  /** Place, gaps, and how far the others are. */
  private places(h: HudState) {
    const F = this.field; if (!F) { if (this.mate?.places) this.mate.places(h); else if (h.race) h.race = null; return; } const r = h.race ??= { place: 0, of: 0, ahead: null, behind: null, at: [], cars: [] }, n = F.seats.length, o = F.order(), k = o.indexOf(0); r.of = n; r.place = k + 1; r.ahead = k > 0 ? F.gap(0, o[k - 1]) : null; r.behind = k < n - 1 ? F.gap(o[k + 1], 0) : null; r.at.length = r.cars.length = this.others.length; this.others.forEach((q, i) => { r.at[i] = this.track.part(q.car.s); r.cars[i] = q.seat.id; });
  }

  /** Arcade: where the weight is, for the instruments. */
  private weight(h: HudState) {
    if (!this.mode.arcade) { h.arcade = null; return; } const w = this.driver.arcade, a = h.arcade ??= { nose: 0, dig: 0, wide: 0, dirt: 0, whip: 0, grip: 1, boost: null };
    a.nose = w.nose; a.dig = w.dig; a.wide = w.wide; a.dirt = w.dirt; a.whip = w.whip; a.grip = w.full / (w.a.corner * G); if (!this.mode.boost) a.boost = null; else { const b = a.boost ??= { charge: 0, kick: 0, n: 0 }; b.charge = w.charge; b.kick = w.kick; b.n = w.kicks; }
  }

  /** Drift, nitro and points for the instruments. */
  private wild(h: HudState) {
    if (!this.mode.ultra) { h.ultra = null; return; } const w = this.driver.ultra, a = h.ultra ??= { tank: 0, fire: 0, points: 0, angle: 0, combo: 1, total: 0, call: { n: 0, text: '', points: 0, time: 0 } }, B = this.body;
    a.tank = w.tank; a.fire = w.glow; a.points = w.points; a.angle = w.dir ? Math.atan2(-B.sideSpeed, Math.max(B.speed, 1)) : 0; a.combo = w.combo; a.total = h.result?.points ?? w.total; a.call.n = w.call.n; a.call.text = w.call.text; a.call.points = w.call.points; a.call.time = w.call.time;
  }

  /** The co-driver reads the corner that comes next; a corner stays until its second half. */
  private note(c: CarState, h: HudState) {
    const L = this.notes; while (this.noteAt > 0 && c.s < L[this.noteAt - 1].s0 - 5) this.noteAt--; while (this.noteAt < L.length && c.s > L[this.noteAt].s0 + (L[this.noteAt].s1 - L[this.noteAt].s0) * .55) this.noteAt++;
    const n = L[this.noteAt], far = n ? n.s0 - c.s : 1e9; if (!n || far > clamp(Math.abs(c.speed) * 5.5, 90, 170)) { h.note = null; return; } if (!h.note) h.note = { distance: 0, grade: 0, side: 0, text: '' }; h.note.distance = Math.max(0, far); h.note.grade = n.grade; h.note.side = n.side; h.note.text = n.text;
  }

  private shake(dt: number) {
    let strong = 0, weak = 0; for (const e of this.events) { if (e.type === 'hit' || e.type === 'crunch' || e.type === 'land') strong = Math.max(strong, .25 + .75 * e.strength); if (e.type === 'bang') strong = Math.max(strong, .5 * e.strength); if (e.type === 'splash') weak = Math.max(weak, .6 * e.strength); if (e.type === 'scrape') weak = Math.max(weak, .8 * e.strength); }
    const c = this.car, w = c.wheels, v = Math.abs(c.speed); let slip = 0, soft = 0; for (let i = 0; i < 4; i++) { if (w[i].contact) slip = Math.max(slip, hypot(w[i].slipLong, w[i].slipLat)); soft = Math.max(soft, w[i].soft); } weak = Math.max(weak, clamp((slip - 1.5) / 10, 0, .4), soft * clamp(v / 25, 0, .5), c.limiter ? .25 : 0, c.boost > 1 ? .55 * (c.boost - 1) : 0); this.input.rumble(strong, weak, dt);
  }
}
