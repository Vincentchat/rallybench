/** For the test pages: a renderer with some parts of the picture, on the first stage, in the order of the game (src/app/scene.ts): load everything side by side, bring the stage, show it, hook the parts in. Whether a part is drawn as a piece of the world (`R.parts`) is up to the page. */
import type { Loader } from '../src/core/loader';
import type { Piece } from '../src/render/parts';
import type { Renderer } from '../src/render/renderer';
import { FIRST, type Stage } from '../src/world/stages';
import { Track } from '../src/world/track';

/** The road of a stage, as src/app/app.ts makes it. */
export async function road(loader: Loader, q: Stage = FIRST) { const [a, b] = await Promise.all([loader.pack<any>(q.dir + 'track.pack'), q.film ? loader.pack<any>(q.dir + 'run.pack') : undefined]); return Track.from(a, b, q.light); }

export async function lay(R: Renderer, loader: Loader, parts: Piece[] = [], q: Stage = FIRST) {
  await Promise.all([R.load(loader), ...parts.map(p => p.load(loader))]); R.staged.push(...parts.filter(p => p.stage)); (await R.stage(q, loader, await road(loader, q))).show(); for (const p of parts) p.attach?.();
}
