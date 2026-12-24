/** For the test pages: a renderer with some parts of the picture, on the first stage, in the order of the game (src/app/scene.ts): load everything side by side, bring the stage, show it, hook the parts in. Whether a part is drawn as a piece of the world (`R.parts`) is up to the page. */
import type { Loader } from '../src/core/loader';
import type { Piece } from '../src/render/parts';
import type { Renderer } from '../src/render/renderer';
import { FIRST, type Stage } from '../src/world/stages';

export async function lay(R: Renderer, loader: Loader, parts: Piece[] = [], q: Stage = FIRST) {
  await Promise.all([R.load(loader), ...parts.map(p => p.load(loader))]); R.staged.push(...parts.filter(p => p.stage)); (await R.stage(q, loader)).show(); for (const p of parts) p.attach?.();
}
