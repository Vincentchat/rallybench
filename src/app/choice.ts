/** The stage that was chosen in the menu, from one visit to the next. */
import { lightId } from '../world/lights';
import { FIRST, inLight, stageOf, type Stage } from '../world/stages';
import type { Params } from './params';

const KEY = 'trollvei84.stage';
/** "granlia", or with its light "granlia day" */
const kept = () => { try { return localStorage.getItem(KEY) ?? ''; } catch { return ''; } }, named = (t: string): Stage => { const [id, light] = t.split(' '); return inLight(stageOf(id), lightId(light)); }, nameOf = (q: Stage) => q.light ? q.id + ' ' + q.light : q.id;

/** ?stage=climb asks for one. Else it is the one that was chosen, but tests and the film always get the first stage: what they see must not depend on what somebody chose before. */
export const chosenStage = (p: Params): Stage => p.film !== null ? FIRST : p.stage ? inLight(stageOf(p.stage), p.light) : p.test ? FIRST : named(kept());

/** Remembers a choice. The address says it too where the browser keeps nothing (private window) and in tests. */
export function keepStage(q: Stage, p: Params) {
  const u = new URL(location.href); let stored = false; if (!p.test) try { localStorage.setItem(KEY, nameOf(q)); stored = localStorage.getItem(KEY) === nameOf(q); } catch { /* then the address */ }
  u.searchParams.delete('stage'); u.searchParams.delete('light'); if (!stored) { u.searchParams.set('stage', q.id); if (q.light) u.searchParams.set('light', q.light); } if (u.href !== location.href) try { history.replaceState(history.state, '', u); } catch { /* a page out of a file */ }
}
