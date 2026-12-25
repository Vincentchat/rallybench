/** What somebody has chosen on the race pages, and which stages are switched on. Both stay in this browser. */
import { LEVELS, type Level } from '../../game/race';
import { SKIES, type Sky } from '../../game/stage';
import { choiceOf, type Choice } from '../../net/room';
import { lightId, type LightId } from '../../world/lights';
import { STAGES, type Stage } from '../../world/stages';

const KEY = 'openrally.plan', MODS = 'openrally.mods';
const read = (key: string): any => { try { return JSON.parse(localStorage.getItem(key) ?? '{}') ?? {}; } catch { return {}; } }, write = (key: string, o: unknown) => { try { localStorage.setItem(key, JSON.stringify(o)); } catch { /* private window: for this visit */ } };

export interface Plan { /** rivals in a cup */ cup: number; /** rivals in a single race, null = as many as suit the stage */ single: number | null; level: Level; sky: Sky; /** time of the day, null = evening. Stages that do not have it are driven in the evening */ light: LightId | null; /** the same two for the time attack, which remembers its own */ attackSky: Sky; attackLight: LightId | null; /** id of the stage on the pages Single race and Time attack; null = the one that is loaded */ stage: string | null }
/** The choice of rivals: the grid is full, or somebody stands alone in the last row. */
export const RIVALS = [1, 3, 5, 7];
const skyOf = (n: unknown): Sky => Object.hasOwn(SKIES, String(n)) ? n as Sky : 'stage';
const some = (n: unknown) => RIVALS.includes(n as number) ? n as number : null;
let plan: Plan | null = null;
export function planned(): Plan {
  if (plan) return plan; const o = read(KEY);
  return plan = { cup: some(o.cup) ?? 3, single: some(o.single), level: Object.hasOwn(LEVELS, String(o.level)) ? o.level : 'medium', sky: skyOf(o.sky), light: lightId(o.light), attackSky: skyOf(o.attackSky), attackLight: lightId(o.attackLight), stage: typeof o.stage === 'string' ? o.stage : null };
}
export function decide(p: Partial<Plan>) { write(KEY, Object.assign(planned(), p)); }
/** Rivals in a single race on this stage. A road that was built wide has room for all of them. */
export const rivalsOn = (q: Stage) => planned().single ?? (q.width ? 7 : 3);

/** A new room begins with what was chosen for the last single race. */
export const roomPlan = (now: Stage): Choice => { const p = planned(); return choiceOf({ stage: stageOfPlan(now).id, light: p.light, sky: p.sky, level: p.level }); };

// ------------------------------------------------------------------ stages that are switched off
let off: Set<string> | null = null;
const none = () => off ??= new Set((Array.isArray(read(MODS).off) ? read(MODS).off as unknown[] : []).filter((s): s is string => typeof s === 'string' && Object.hasOwn(STAGES, s)));
export const isOn = (q: Stage) => !none().has(q.id);
/** All that can be driven, in their order; never nothing. */
export const stagesOn = (): Stage[] => { const a = Object.values(STAGES).filter(isOn); return a.length ? a : Object.values(STAGES).slice(0, 1); };
/** false = it is the last one and stays on. */
export function switchStage(q: Stage, on: boolean): boolean { const s = none(); if (on) s.delete(q.id); else if (stagesOn().length < 2) return false; else s.add(q.id); write(MODS, { ...read(MODS), off: [...s] }); return true; }
/** The stage that the pages show first. */
export function stageOfPlan(now: Stage): Stage { const a = stagesOn(), id = planned().stage; return a.find(q => q.id === id) ?? a.find(q => q.id === now.id) ?? a[0]; }
