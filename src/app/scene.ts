/**
 * The picture side of the game: canvas, renderer and everything that hangs on it. The game and the still pictures of the film both draw through here.
 *
 *   await S.load(…)                     once: what all stages share, all parts side by side. The menu is open meanwhile
 *   const set = await S.stage(q, …)     the data of a stage, while another one may be on the screen
 *   S.show(track, set)                  from the next picture on it is this one
 *   await S.attach(game, …)             once, with the first stage: hooks the parts in and looks whether the picture is right
 */
import type { HudState, Settings } from '../types';
import { DEFAULT_SETTINGS } from '../types';
import { nextFrame } from '../core/flow';
import { even, finer, output } from '../core/size';
import type { Gpu } from '../core/gpu';
import type { Loader } from '../core/loader';
import { Renderer } from '../render/renderer';
import type { FrameInput, Piece, StageSet, WorldPart } from '../render/parts';
import type { Game } from '../game/game';
import { DashDisplay } from '../ui';
import type { Stage } from '../world/stages';
import type { Track } from '../world/track';
import { FrameBuilder, type Moment, type Overrides } from './frame';
import { brief, remember, tryOut } from './guard';
import type { Loading } from './loading';
import type { Preset } from './pace';

/** The parts of the picture (Piece, src/render/parts.ts) in the order in which they are hooked in. */
interface Part { name: string; load: () => Promise<any>; cls: string }
const PARTS: Part[] = [
  { name: 'ground', load: () => import('../render/ground'), cls: 'Ground' },
  { name: 'props', load: () => import('../render/props'), cls: 'Props' },
  { name: 'sun', load: () => import('../render/sun'), cls: 'Sun' },
  { name: 'outside', load: () => import('../render/outside'), cls: 'Outside' },
  { name: 'bits', load: () => import('../render/bits'), cls: 'Bits' },
  { name: 'probes', load: () => import('../render/probes'), cls: 'Probes' },
  { name: 'rain', load: () => import('../render/windscreen'), cls: 'Windscreen' },
  { name: 'fx', load: () => import('../render/fx'), cls: 'Effects' },
  { name: 'ghost', load: () => import('../render/ghost'), cls: 'Ghost' },
];
/** The core of the picture, which the renderer loads by itself: whichever is broken goes. */
const CORE = ['film', 'plants', 'car'];
/** textures of a visit, for the progress of the longest job */
const TEXTURES = 40;

export class Scene {
  readonly R: Renderer; readonly frame: FrameBuilder; readonly dash = new DashDisplay(); private context: GPUCanvasContext;
  /** pixels of the canvas; shape of the window */
  width = 0; height = 0; aspect = 16 / 9; private wantW = 0; private wantH = 0; private wantAt = 0; private box: ResizeObserver | null = null; private device = [0, 0];
  /** the parts by name; parts that were taken out because they are broken or missing */
  readonly parts = new Map<string, any>();
  readonly missing: string[] = [];
  /** the display has to be drawn again */
  private stale = true;

  constructor(readonly gpu: Gpu, readonly canvas: HTMLCanvasElement, over: Overrides, private fixed: { w: number | null; h: number | null }) {
    this.context = canvas.getContext('webgpu')!; this.context.configure({ device: gpu.device, format: gpu.canvasFormat, alphaMode: 'opaque' }); this.R = new Renderer(gpu); this.frame = new FrameBuilder(null, over);
    // the exact number of pixels that the canvas covers on the screen, also with a zoomed page
    try { this.box = new ResizeObserver(e => { const b = e[0].devicePixelContentBoxSize?.[0]; if (b) { this.device[0] = b.inlineSize; this.device[1] = b.blockSize; } }); this.box.observe(canvas, { box: 'device-pixel-content-box' }); } catch { this.box = null; }
  }

  // ---------------------------------------------------------------- parts
  /** What all stages share. Everything is loaded side by side and nothing is hooked in yet; a part that cannot be loaded stays out. */
  async load(loader: Loader, loading: Loading, without: string[]) {
    const R = this.R, lose = (name: string, e: unknown) => { this.parts.delete(name); this.missing.push(name); if (/^Error: 404/.test(String(e))) console.warn(`${name}: not there yet: ${brief(String(e))}`); else console.error(`${name} is broken and stays out: ${brief(String(e))}`); };
    // all of them exist before the first one loads, always in the same order: then every part knows all views of the world, and builds its programs for them ahead
    const code = await Promise.all(PARTS.map(q => without.includes(q.name) ? null : q.load().catch(e => { lose(q.name, e); return null; }))); for (const [k, q] of PARTS.entries()) if (code[k]) { try { this.parts.set(q.name, new code[k][q.cls](R)); } catch (e) { lose(q.name, e); } await R.gpu.flow.rest(); /* it has just read a lot of shader code */ }
    let n = 0; R.textures.arrived = () => loading.part('core', ++n / TEXTURES); const jobs = [loading.run('core', () => R.load(loader))]; jobs[0].catch(() => { /* heard below */ });
    // one begins after the other, because each of them begins with its shader texts; then they go on side by side
    for (const [name, p] of [...this.parts]) { await R.gpu.flow.rest(); jobs.push(loading.run(name, () => p.load(loader).catch((e: unknown) => lose(name, e)))); } await Promise.all(jobs);
    for (const p of this.parts.values()) if (p.stage) R.staged.push(p);
  }
  /** Brings the data of a stage onto the graphics card; nobody sees it before show(). */
  stage(q: Stage, loader: Loader, track: Track): Promise<StageSet> { return this.R.stage(q, loader, track); }
  show(track: Track, set: StageSet) { set.show(); this.frame.use(track); }

  /** Hooks all parts in and takes small pictures behind the menu. If the graphics card complains about anything, they come in one at a time instead, and whoever is broken stays out. Needs a stage that is shown, and its game. */
  async attach(G: Game, without: string[]) {
    const R = this.R, all = PARTS.filter(q => this.parts.has(q.name)).map(q => q.name); this.canvas.width = 320; this.canvas.height = 180; R.resize({ width: 320, height: 180, scale: 1 }); this.width = this.height = this.wantW = this.wantH = 0;
    for (const n of without) this.drop[n]?.(); const undo = remember(R, R.main, R.car); let why = await tryOut(this.gpu.device, () => { for (const n of all) this.hook(n); }) || await this.test(G); if (!why) return;
    undo(); await this.checkCore(G, why); for (const n of all) { const back = remember(R, R.main, R.car); why = await tryOut(this.gpu.device, () => this.hook(n)) || await this.test(G); if (!why) continue; back(); this.parts.delete(n); this.missing.push(n); console.error(`${n} is broken and stays out: ${brief(why)}`); }
  }
  private hook(name: string) { const p = this.parts.get(name) as Piece & Partial<WorldPart>; p.attach?.(); if (typeof p.draw === 'function') this.R.parts.unshift(p as WorldPart); }
  /** Small pictures from the seat and from outside, without sun and with it. Returns what the graphics card complains about. */
  private async test(G: Game): Promise<string> {
    const w = G.stage.warm; for (const s of [w[1], w[4]]) for (const mode of ['cockpit', 'trackside'] as const) { const why = await tryOut(this.gpu.device, () => { G.demo(s); G.camera = mode; for (let k = 0; k < 2; k++) { G.update(1 / 60); this.draw(G, G.hud, DEFAULT_SETTINGS, k / 60, 1 / 60, true); } }); if (why) return why; await nextFrame(); } return '';
  }
  private drop: Record<string, () => void> = { film: () => { this.R.useFilm = false; }, plants: () => { const P = this.R.parts, k = P.findIndex(p => p.name === 'plants'); if (k >= 0) P.splice(k, 1); }, car: () => { this.R.car.car.sets.clear(); this.R.car.options.hull = false; } };
  private async checkCore(G: Game, first: string) {
    const R = this.R; let why = await this.test(G); if (!why) return; for (const n of CORE) { const undo = remember(R, R.main, R.car), sets = new Map(R.car.car.sets); this.drop[n](); const now = await this.test(G); if (!now) { this.missing.push(n); console.error(`${n} is broken and stays out: ${brief(why)}`); return; } undo(); R.car.options.hull = true; for (const [k, v] of sets) R.car.car.sets.set(k, v); }
    console.error('the picture is broken: ' + brief(why || first, 800));
  }

  // ---------------------------------------------------------------- picture
  private lod = 1;
  /** How fine everything is that does not belong to the size of the picture. */
  quality(q: Preset) {
    this.lod = q.lod; const p = this.parts.get('probes')?.options, b = this.parts.get('sun')?.beams, w = this.parts.get('fx')?.options, R = this.R, car = R.car.options, near = R.near.options; if (p) { p.mirrorScale = q.mirror; p.lod = q.mirrorLod; } if (b) { b.steps = q.beams || b.steps; b.strength = q.beams ? 1 : 0; } if (w) { w.drops = q.drops; w.others = q.sprays; w.rain = q.rain; }
    car.shadowLod = q.shadowLod; car.sharp = q.sharp; R.car.mapSize(q.shadowSize); near.contact = q.contact; near.ao = q.ao; R.smooth = q.smooth; R.focus.rings = q.focus; R.lens(q.film);
  }
  /** The picture follows the size of the window; maxPixels: longest side, 0 = as it is; size and scale: see pace.ts. A scale above 1 means everything, below it only the world (src/core/size.ts). While somebody pulls at the window the old one is stretched. Returns true when the size has changed. */
  fit(maxPixels: number, size: number, scale: number, now: number): boolean {
    const c = this.canvas, cw = c.clientWidth || 1, ch = c.clientHeight || 1, dpr = devicePixelRatio || 1; this.aspect = this.fixed.w && this.fixed.h ? this.fixed.w / this.fixed.h : cw / ch;
    let w = this.fixed.w ?? (this.device[0] && Math.abs(this.device[0] - cw * dpr) < 2 ? this.device[0] : Math.round(cw * dpr)), h = this.fixed.h ?? (this.device[1] && Math.abs(this.device[1] - ch * dpr) < 2 ? this.device[1] : Math.round(ch * dpr));
    const side = this.gpu.device.limits.maxTextureDimension2D; if (!this.fixed.w) [w, h] = output([w, h], maxPixels, side);
    if (Math.abs(w - this.wantW) > .5 || Math.abs(h - this.wantH) > .5) { this.wantAt = this.wantW ? now + 140 : now; this.wantW = w; this.wantH = h; } if (now < this.wantAt) return false;
    w = Math.max(16, Math.round(w * size)); h = Math.max(16, Math.round(h * size)); const changed = w !== this.width || h !== this.height; if (changed) { this.width = c.width = w; this.height = c.height = h; } const k = scale > 1 ? finer([w, h], scale, side) : 1, W = k > 1 ? even(w * k) : w, H = k > 1 ? even(h * k) : h, less = Math.min(scale, 1), o = this.R.opt; if (changed || o.scale !== less || o.width !== W || o.height !== H) this.R.resize({ width: W, height: H, scale: less, out: [w, h] }); return changed;
  }

  /** One picture. */
  draw(g: Moment, hud: HudState, st: Settings, time: number, dt: number, calm = false): FrameInput {
    if (this.dash.draw(g.car, hud) || this.stale) { this.R.car.setScreen(this.dash.canvas); this.stale = false; }
    const i = this.frame.build(g, st, time, dt, this.aspect, this.lod, calm); this.R.render(i, this.context.getCurrentTexture().createView()); return i;
  }
  /** A new run or a jump of the car: the glass is as wet as it has to be there, the air behind the car is clear. */
  restart(g: Moment) { this.parts.get('rain')?.restart?.(g.weather.rain, g.car.speed); this.parts.get('fx')?.reset?.(); }
  get wiperPhase(): number | undefined { return this.parts.get('rain')?.wiperPhase; }
  /** Everything that was sent to the graphics card is done. */
  done() { return this.gpu.queue.onSubmittedWorkDone(); }
}
