/**
 * Which stage is on the screen, and which one should be?
 *
 * A stage is brought in while the menu is open, and somebody may change their mind meanwhile. The last wish counts: a stage that nobody wants any more is thrown away when it arrives, one that is wanted again while it is still on its way is not brought twice, and the old one gives its
 * memory back only when the new one is shown.
 * Nothing in here knows what a stage is made of; app.ts says how one is brought and shown.
 */
import type { StageSet } from '../render/parts';
import type { Stage } from '../world/stages';
import type { Track } from '../world/track';

/** A stage with everything that belongs to it, on the graphics card and ready to be shown. */
export interface Loaded { stage: Stage; track: Track; set: StageSet }

export class Stager {
  shown: Loaded | null = null; wanted: Stage | null = null; private work: Promise<void> | null = null; private changed: () => void = () => {}; /** on the way, or here and not shown yet */ private coming = new Map<Stage, Promise<Loaded>>();
  private bring: (q: Stage) => Promise<Loaded>; private show: (s: Loaded) => Promise<void>;

  constructor(bring: (q: Stage) => Promise<Loaded>, show: (s: Loaded) => Promise<void>) { this.bring = bring; this.show = show; }

  /** Resolves when the stage that is wanted then is shown. Rejects when it could not be brought; then the one before is still there, and is the wanted one again. */
  want(q: Stage): Promise<void> {
    if (q !== this.wanted) { this.wanted = q; this.changed(); } if (this.work) return this.work; if (this.shown?.stage === q) return Promise.resolve();
    return this.work = this.run();
  }

  private async run() {
    try { await this.follow(); } finally { /* in the same breath as the last look at the wish: one that comes a moment later starts anew */ this.work = null; this.sweep(); }
  }
  private async follow() {
    while (this.wanted && this.shown?.stage !== this.wanted) {
      const q = this.wanted, other = new Promise<null>(ok => { this.changed = () => ok(null); }); let s: Loaded | null;
      try { s = await Promise.race([this.fetch(q), other]); } catch (e) { if (this.wanted !== q) continue; this.wanted = this.shown?.stage ?? null; throw e; }
      if (!s || this.wanted !== q) continue; this.coming.delete(q); const old = this.shown; this.shown = s; try { await this.show(s); } finally { old?.set.free(); }
    }
  }
  private fetch(q: Stage) { let p = this.coming.get(q); if (!p) { const n = p = (async () => this.bring(q))(); this.coming.set(q, n); n.catch(() => { if (this.coming.get(q) === n) this.coming.delete(q); }); } return p; }
  /** Nobody wants the others any more. */
  private sweep() { for (const p of this.coming.values()) p.then(s => s.set.free(), () => { /* it never came */ }); this.coming.clear(); }
}
