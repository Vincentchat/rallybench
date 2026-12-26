/** Between the game and src/audio: where the listener is, when to beep, when to be quiet. */
import type { HudState, Phase, Settings } from '../types';
import { Ears, GameAudio } from '../audio/index';
import type { Loader } from '../core/loader';
import type { Moment, Opponent } from './frame';
import type { Track } from '../world/track';
import type { Thunder } from '../render/weather/storm';

/** A moment of the game; its track knows what the car has run into. */
type Heard = Moment & { track?: Track };

/** The drive behind the menu and behind the results is heard from farther away. */
const BEHIND: Partial<Record<Phase, number>> = { menu: .4, finish: .6 };
/** So far engine and road go back while somebody speaks: about 5 dB. */
const BACK = .25;

export class Sound {
  private audio: GameAudio | null = null; private started = false; /** somebody has pressed a key before the sound was here */ private asked = false; private ears = new Ears(); /** ears for the other cars by their numbers */ private far: Ears[] = []; private stopped = false; private hidden = false; private count = 0; private splits = 0; private phase: Phase | '' = ''; private volumes = [.8, 1, 1]; private back = 0;

  /** race: the nearest other cars are heard, too */
  async load(loader: Loader, race = false) { const a = new GameAudio(); const [crash, bang] = ['crash', 'bang'].map(n => { const p = loader.bytes(`audio/${n}.pack`); p.catch(() => { }); return p; }); await a.load(loader.base, undefined, await loader.bytes('audio/audio.pack'), crash, bang, race); this.audio = a; this.volume(); if (this.asked) this.unlock(); }
  /** Browsers allow sound only after a key or a click. */
  unlock() { this.asked = true; if (!this.audio || this.started) return; this.started = true; this.audio.start().catch(e => { this.started = false; console.warn('sound:', String(e)); }); }
  settings(s: Settings) { this.volumes = [s.volume, s.engineVolume, s.effectsVolume]; this.volume(); }
  private volume() { const [a, b, c] = this.volumes; const q = 1 - BACK * this.back; this.audio?.setVolumes(a * (this.phase && BEHIND[this.phase] || 1), b * q, c * q); }
  /** The other one speaks (voice chat), 0 … 1: engine and road step back for him. */
  talk(x: number) { if (Math.abs(x - this.back) < .02 && (x || !this.back)) return; this.back = x; this.volume(); }
  /** the page cannot be seen */
  hide(hidden: boolean) { this.hidden = hidden; this.audio?.setPaused(this.stopped || hidden); }

  /** Nothing is played until the next update(): another stage is on its way. */
  rest() { this.stopped = true; this.phase = ''; this.audio?.setPaused(true); }

  /** Once per picture, after the game. held = the replay stands still. */
  /** Thunder that arrives now (src/render/weather/storm.ts); before update(). m = camera to world. */
  thunder(q: Thunder, loud: number, m: ArrayLike<number>) { if (!this.stopped) this.audio?.thunder(q.power * loud, Math.sin(q.az - Math.atan2(-m[8], -m[9])), q.far); }
  update(g: Heard, hud: HudState, dt: number, held: boolean, wiperPhase?: number, others: readonly Opponent[] = [], wind = 0, pour?: number, storm = 0) {
    const A = this.audio, old = this.phase, ph = hud.phase; if (!A) return; if (ph !== old) { this.phase = ph; this.volume(); } const stop = ph === 'pause' || held; if (stop !== this.stopped) { this.stopped = stop; A.setPaused(stop || this.hidden); } if (stop) return;
    const v = g.view, mode = v.mode === 'trackside' && v.shot === 'cabin' ? 'cockpit' : v.mode; if (v.cut) this.ears.look(mode, v.matrix, g.car, 0); A.setSolids(g.track?.solids ?? null); A.setRoad(g.track && !g.track.stage.film ? g.track : null); A.update(g.car, g.events, g.weather, this.ears.look(mode, v.matrix, g.car, dt, wiperPhase, wind, pour, storm), dt, g.damage);
    A.others(others.filter(o => !o.quiet).map(o => { const ears = this.far[o.id] ??= new Ears(); if (v.cut) ears.look('free', v.matrix, o.car, 0); return { id: o.id, car: o.car, events: o.events, damage: o.damage, view: ears.look('free', v.matrix, o.car, dt, 0) }; }), dt, v.cut);
    // ---- the clock: five seconds, go, splits, finish
    if (ph === 'countdown') { const n = Math.max(0, Math.ceil(hud.countdown)); if (old === 'countdown' && n !== this.count) A.beep(n ? 'count' : 'go'); else if (old !== 'countdown' && old !== 'pause') A.beep('count'); this.count = n; }
    else if (ph === 'drive') { if (old === 'countdown' && this.count > 0) A.beep('go'); this.count = 0; if (hud.splits.length > this.splits) A.beep('split'); } else if (ph === 'finish' && old === 'drive') A.beep('finish'); this.splits = hud.splits.length;
  }
  dispose() { this.audio?.dispose(); this.audio = null; }
}
