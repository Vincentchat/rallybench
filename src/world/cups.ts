/** The cups: several stages in a row, the times are added up. A new cup is one more line here; the menu and the game know none of them by name. */
import { STAGES, type Stage, type StageId } from './stages.ts';

export interface Cup { readonly id: string; readonly name: string; readonly stages: readonly StageId[] }
export const CUPS: readonly Cup[] = [
  { id: 'nordic', name: 'Nordic', stages: ['valley', 'climb', 'granlia'] },
];
/** Its stages, as far as they are there and switched on. */
export const stagesOf = (c: Cup, on: (q: Stage) => boolean = () => true): Stage[] => c.stages.filter(id => Object.hasOwn(STAGES, id)).map(id => STAGES[id]).filter(on);
