/** What is agreed upon in the room of an online race before the start: what the host has chosen for everybody, and who sits there. The same rules in the browser and on the server; nothing that comes from outside is believed.
 *  The messages of the race itself are another matter (src/net/referee.ts). */
import { LEVELS, type Level } from '../game/race.ts';
import { SKIES, skyOn, type Sky } from '../game/stage.ts';
import { lightId, type LightId } from '../world/lights.ts';
import { STAGES, forRace, inLight, stageOf, type Stage, type StageId } from '../world/stages.ts';
import { contactOf, type Contact } from './contact.ts';

/** Only the host changes it: whoever has opened the room, or the next one when he has left. */
export interface Choice { stage: StageId; /** null = evening */ light: LightId | null; sky: Sky; /** may the cars touch each other */ contact: Contact; /** computer drivers in the empty seats, at most */ bots: number; level: Level }
export const FIRST_CHOICE: Readonly<Choice> = { stage: Object.keys(STAGES)[0], light: null, sky: 'stage', contact: 'on', bots: 0, level: 'medium' };
/** What came from outside; whatever is missing or makes no sense stays as it was. */
export function choiceOf(x: any, was: Readonly<Choice> = FIRST_CHOICE): Choice {
  const o = typeof x === 'object' && x ? x : {}, has = (all: object, k: unknown) => typeof k === 'string' && Object.hasOwn(all, k), stage = has(STAGES, o.stage) ? o.stage as StageId : was.stage, light = o.light === undefined ? was.light : lightId(o.light), road = inLight(stageOf(stage), light);
  return { stage, light: road.light ?? null, sky: skyOn(has(SKIES, o.sky) ? o.sky as Sky : was.sky, road), contact: o.contact === undefined ? was.contact : contactOf(o.contact), bots: Number.isInteger(o.bots) && o.bots >= 0 && o.bots <= 7 ? o.bots : was.bots, level: has(LEVELS, o.level) ? o.level as Level : was.level };
}
/** The road that this choice is driven on, always one with room for several cars. */
export const roadOf = (c: Readonly<Choice>): Stage => forRace(inLight(stageOf(c.stage), c.light));
/** The same stage in the same light has the same name on every page. */
export const keyOf = (q: Stage) => q.id + (q.light ? ' ' + q.light : '');

/** Somebody in the room, as its page shows him. */
export interface Seat {
  /** his car and number (src/game/liveries.ts) */ id: number; name: string; /** the player of this page */ me: boolean; /** chooses the stage and everything else */ host: boolean; /** the computer drives */ bot?: boolean;
  /** his page still loads · he looks at the room · wants to start · drives · is behind the finish · his line is cut, the seat is kept · his game is another version than the one on the server */ state: 'loads' | 'here' | 'ready' | 'races' | 'over' | 'away' | 'other'; /** how far his page has loaded, 0 … 1 */ far: number;
}
