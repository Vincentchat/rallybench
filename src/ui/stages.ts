/** How the menus show a stage: its picture and its road. */
import type { Stage } from '../world/stages';
import { markup } from './dom';
import { ROADS } from './roads';

/** Picture of a stage; the same one stands behind the loading page. */
export const pictureOf = (q: Stage) => 'assets/ui/' + q.photo;
/** The road as a white line that fills its box. */
export function roadOf(q: Stage): SVGSVGElement { const r = ROADS[q.id]; return markup(r ? `<svg class="road" viewBox="0 0 ${r.w} ${r.h}" preserveAspectRatio="xMidYMid meet" aria-hidden="true"><path d="${r.d}"/></svg>` : '<svg class="road"></svg>'); }
