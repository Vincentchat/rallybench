/** The sound of the game. Everything is synthesised live in the audio thread (synth.ts); this class loads the data, starts the audio thread and tells it once per picture what the car does.
 *
 *   const audio = new GameAudio(); await audio.load('assets/');            before the first click: the audio thread prepares itself; the recordings of crashes and backfires follow by themselves
 *   button: audio.start();                                                 browsers allow sound only after a click or a key
 *   once: audio.setSolids(track.solids);                                   what the car can run into: wood, stone, metal
 *   every picture: audio.update(car, events, weather, view, dt, damage);   no call for a third of a second = silence
 *
 *   a race: load(…, true), then every picture after update(): audio.others([{ id, car, events, damage, view }, …], dt); the two nearest are heard
 *
 * A replay needs nothing more: the clock of the car (car.t) tells when it is held, when it winds (both silent) and when it runs in slow motion (everything gets slower and deeper together). */
import type { CarEvent, CarState, Weather } from '../types.ts';
import type { DamageNow } from '../damage/types.ts';
import { loadPack, parsePack } from '../core/pack.ts';
import { type Clips, unpackClips } from './clips.ts';
import { BEEPS, C as COL, Controls, EV, type AudioView, type Road } from './controls.ts';
import { SR } from './dsp.ts';
import type { SoundArrays, SoundData, SoundMeta } from './kit.ts';
import { reach, share } from './pair.ts';
import type { ToWorklet } from './worklet.ts';
import workletUrl from './worklet.ts?worker&url';

export { Ears, type AudioView } from './controls.ts';
export type BeepKind = keyof typeof BEEPS;

/** Reads audio.pack into plain arrays. */
export async function loadSound(url: string, onProgress?: (part: number) => void, bytes?: Uint8Array): Promise<SoundData> {
  const p = bytes ? parsePack<SoundMeta>(bytes, url) : await loadPack<SoundMeta>(url, onProgress ? (n, all) => onProgress(all ? n / all : 0) : undefined), arrays: SoundArrays = {}; await Promise.all(Object.keys(p.entries).map(async k => { arrays[k] = { shape: p.shape(k), data: await p.get(k) as Float32Array }; })); return { meta: p.meta, arrays };
}
/** Reads crash.pack or bang.pack. The browser decodes Opus without a click, too. */
export const loadClips = (bytes: Uint8Array): Promise<Clips> => unpackClips(bytes, async ogg => (await new OfflineAudioContext(1, 1, SR).decodeAudioData(ogg.slice().buffer as ArrayBuffer)).getChannelData(0));
/** Adds the synthesiser to an audio context (also to an OfflineAudioContext). Resolves when it is ready to play. */
export async function addSynth(ctx: BaseAudioContext, data: SoundData, others = 0): Promise<{ node: AudioWorkletNode; ready: Promise<void> }> {
  await ctx.audioWorklet.addModule(workletUrl); const node = new AudioWorkletNode(ctx, 'rally-synth', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2] }), ready = new Promise<void>((ok, bad) => { node.port.onmessage = e => { if (e.data.ready) ok(); else if (e.data.error) bad(new Error(e.data.error)); }; }); node.port.postMessage({ data, others } satisfies ToWorklet); return { node, ready };
}

/** Another car of a race; id = its number as long as it drives, view as for the own car, but with the way to this one. */
export interface Neighbour { id: number; car: CarState; events: readonly CarEvent[]; damage: DamageNow | null; view: AudioView }
/** A place for one of them: who has it (−1 = nobody), and how much of him is heard while places change hands, 0 … 1. */
interface Place { id: number; much: number; controls: Controls; hush: boolean }
/** So many of the others are heard at most; seconds until one of them is there or gone; who is heard keeps his place until somebody else is clearly nearer. */
const PLACES = 2, FADE = .4, KEEPS = .85;

/** The rain falls on the own car only. */
const DRY: Weather = { rain: 0, sun: 0, sunAzimuth: 0, sunElevation: 0, fog: 1, sky: 1 };

export class GameAudio {
  /** null until load(); state of the browser's audio */ context: AudioContext | null = null;
  /** the synthesiser in it (to connect a meter) */ get output(): AudioNode | null { return this.node; }
  private data: SoundData | null = null; private later: Promise<ToWorklet | null>[] = []; private node: AudioWorkletNode | null = null; private making: Promise<void> | null = null; private controls = new Controls(); private time = 0; private paused = false; private sleep = 0; private wanted = false; private held = false; private places: Place[] = [];

  /** base = folder of the assets ("assets/"). `bytes`, `crash`, `bang` = content of audio/audio.pack, audio/crash.pack and audio/bang.pack when somebody else loads them. race: other cars are heard, too. */
  async load(base: string, onProgress?: (part: number) => void, bytes?: Uint8Array, crash?: Promise<Uint8Array>, bang?: Promise<Uint8Array>, race = false): Promise<void> {
    const later = (name: string, own: Promise<Uint8Array> | undefined, m: (c: Clips) => ToWorklet) => (own ?? fetch(`${base}audio/${name}.pack`).then(async r => new Uint8Array(await r.arrayBuffer()))).then(loadClips).then(m).catch(e => { console.warn(`no recordings from ${name}.pack:`, String(e)); return null; });
    this.later = [later('crash', crash, clips => ({ clips })), later('bang', bang, bangs => ({ bangs }))];
    const d = this.data = await loadSound(base + 'audio/audio.pack', onProgress, bytes), C = this.controls; C.open = d.arrays.open.data as Float32Array; C.openStep = d.meta.openStep; C.patch = d.arrays.patch.data as Uint8Array;
    if (race) this.places = Array.from({ length: PLACES }, () => { const H = new Controls(); H.other = true; H.open = C.open; H.openStep = C.openStep; H.patch = C.patch; return { id: -1, much: 0, controls: H, hush: true }; });
    // an audio context may exist before the first click, it only has to wait; the synthesiser is built meanwhile (half a second in the audio thread)
    try { await this.make(); } catch { this.context = null; this.making = null; /* start() tries again */ }
  }
  private make() {
    return this.making ??= (async () => { const c = this.context = new AudioContext({ sampleRate: SR, latencyHint: 'interactive' }), { node, ready } = await addSynth(c, this.data!, this.places.length); this.node = node; ready.catch(e => console.warn('sound:', e.message)); node.connect(c.destination); if (this.paused) this.send({ pause: true }); for (const p of this.later) p.then(m => { if (m) this.send(m); }); this.later = []; })();
  }
  private send(m: ToWorklet) { this.node?.port.postMessage(m); }

  /** Call it from a click or a key. */
  async start(): Promise<void> { if (!this.data) return; this.wanted = true; const resume = this.context?.resume(); await this.make(); await (resume ?? this.context!.resume()); if (this.paused) this.setPaused(true); }

  /** The things beside the road (Track.solids): a tree sounds different from a stone. */
  setSolids(solids: ArrayLike<{ type: string }> | null) { this.controls.solids = solids; }
  /** The road of a stage that audio.pack does not know; null = the first stage. */
  setRoad(road: Road | null) { this.controls.road = road; }
  /** Once per picture. dt = seconds since the last picture, on the clock of the game. */
  update(car: CarState, events: readonly CarEvent[], weather: Weather, view: AudioView, dt: number, damage: DamageNow | null = null) {
    const C = this.controls; if (!this.wanted || this.paused || dt <= 0 || this.context?.state !== 'running') { C.reset(); C.events.length = 0; return; }
    C.update(car, events, weather, view, dt, damage); this.time += Math.min(dt, .25) * C.rate;
    // a replay that is held or winds is silent: no engine that hums the same note for ever
    if (C.still !== this.held) { this.held = C.still; this.send({ pause: this.held }); } if (this.held) { C.events.length = 0; return; }
    this.send({ row: C.row.slice(), events: C.events.length ? Float32Array.from(C.events) : null, time: this.time }); C.events.length = 0;
  }

  /** Thunder that arrives now; call it before update(). strength 0 … 1, side −1 left … 1 right of the ears, metres to the flash. */
  thunder(strength: number, side: number, far: number) { this.controls.events.push(EV.thunder, strength, side, far); }

  /** The other cars, after update(). The nearest are heard; who is no longer among them fades out, then the next one gets the place. cut: the camera has jumped. */
  others(list: readonly Neighbour[], dt: number, cut = false) {
    const own = this.controls, x = own.row, P = this.places, stands = x[COL.still] > .5, on = this.wanted && !this.paused && !this.held && dt > 0 && this.context?.state === 'running', closed = x[COL.inside] * Math.max(0, 1 - .4 * (x[COL.holeL] + x[COL.holeR]));
    const near = (o: Neighbour) => o.view.distance * (P.some(p => p.id === o.id) ? KEEPS : 1), L = on ? list.filter(o => o.view.distance < reach(stands)).sort((a, b) => near(a) - near(b)).slice(0, P.length) : [];
    for (const p of P) if (p.id >= 0) { const stays = L.some(o => o.id === p.id); p.much = stays ? Math.min(1, p.much + dt / FADE) : p.much - dt / FADE; if (!stays && (p.much <= 0 || cut || !on || !list.some(o => o.id === p.id))) { p.id = -1; p.controls.reset(); } }
    for (const o of L) if (!P.some(p => p.id === o.id)) { const p = P.find(p => p.id < 0); if (!p) break; p.id = o.id; p.much = cut ? 1 : 0; }
    P.forEach((p, place) => {
      const H = p.controls, o = p.id < 0 ? null : list.find(o => o.id === p.id)!; if (o) { H.solids = own.solids; H.volumes = own.volumes; H.update(o.car, o.events, DRY, o.view, dt, o.damage); }
      const hush = !o || H.still; if (hush !== p.hush) { p.hush = hush; this.send({ place, hush }); } if (o && !hush) this.send({ place, his: H.row.slice(), events: H.events.length ? Float32Array.from(H.events) : null, time: this.time, closed, gain: share(o.view.distance, stands) * p.much }); H.events.length = 0;
    });
  }

  /** 0 … 1 each. master .8 = loudness of the film; 0 = silent. */
  setVolumes(master: number, engine: number, effects: number) { this.controls.volumes = [master, engine, effects]; }
  /** Fades out in 30 ms and lets the audio thread sleep. */
  setPaused(paused: boolean) {
    this.paused = paused; clearTimeout(this.sleep); this.send({ pause: paused || this.held }); const c = this.context; if (!c || !this.wanted) return; if (paused) this.sleep = setTimeout(() => { if (this.paused) c.suspend().catch(() => {}); }, 250) as unknown as number; else c.resume().catch(() => {});
  }
  /** Signals of the time keeper. */
  beep(kind: BeepKind) { if (this.wanted) this.send({ beep: BEEPS[kind] }); }
  dispose() { clearTimeout(this.sleep); this.wanted = false; this.send({ end: true }); this.node?.disconnect(); this.context?.close().catch(() => {}); this.node = null; this.context = null; this.making = null; }
}
