/**
 * Which stage does this page show? Has to be known before anything of the renderer is loaded, because its shaders are written for the stage (src/render/shared.ts): so src/main.ts imports this file first.
 *
 * ?stage=climb asks for one. Else it is the one that was chosen in the menu, but tests and the film always get the first stage: what they see must not depend on what somebody chose before.
 */
import { showStage, stageOf, type StageId } from '../world/stages';
import { readParams } from './params';

const KEY = 'trollvei84.stage';
const kept = () => { try { return localStorage.getItem(KEY); } catch { return null; } };

export const params = readParams();
showStage(stageOf(params.film !== null ? 'valley' : params.stage ?? (params.test ? 'valley' : kept())));

/** Another stage: the page starts again with it. */
export function changeStage(id: StageId) {
  const u = new URL(location.href); let stored = false; try { localStorage.setItem(KEY, id); stored = localStorage.getItem(KEY) === id; } catch { /* private window: then the address has to say it */ }
  if (stored) u.searchParams.delete('stage'); else u.searchParams.set('stage', id); if (u.href === location.href) location.reload(); else location.replace(u);
}
