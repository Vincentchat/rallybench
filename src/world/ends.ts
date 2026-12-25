/** The stage has two ends, the world has none: behind the start and behind the finish it goes on as its own mirror image. The mirrors are upright planes across the road, at s = 0 and at s = LENGTH.
 *
 *  A reflection keeps every height, every distance and the side of the road: the place (s, d) with s < 0 is the image of (-s, d), the place with s > LENGTH the image of (2 LENGTH - s, d).
 *  So everything that is known about the stage (ground, water, light, sun, fog) is known behind its ends too: look it up at the folded place. The same functions for shaders: src/render/wgsl/ends.wgsl.
 *  Nothing of the stage reaches over the planes. At both of them the road is level and straight, so there is no edge to be seen. */
import { LIGHT_ROWS } from './lights.ts';
import type { Stage } from './stages.ts';

export const LENGTH = 1604;
/** metres of world behind each end */
export const REACH = 300;
export type End = 0 | 1 | 2;
interface Plane { x: number; y: number; /** unit vector that points away from the stage */ tx: number; ty: number }
/** [1] behind the start, [2] behind the finish */
export const PLANES: readonly [null, Plane, Plane] = [null, { x: 0, y: 0, tx: 0, ty: -1 }, { x: -777.021627, y: 907.321729, tx: -.9495666026, ty: -.3135654114 }];

/** Distance along the stage of the original of s. */
export const foldS = (s: number) => (s < 0 ? -s : s > LENGTH ? 2 * LENGTH - s : s);
/** On which side of the stage a place of the world lies: 0 = beside the stage itself, 1 = behind the start, 2 = behind the finish. */
export const endAt = (x: number, y: number): End => (y < 0 ? 1 : (x - PLANES[2].x) * PLANES[2].tx + (y - PLANES[2].y) * PLANES[2].ty > 0 ? 2 : 0);
/** Image of a place, or original of an image (that is the same). */
export function reflect<T extends { x: number; y: number }>(end: End, p: T): T {
  const q = PLANES[end]; if (q) { const e = 2 * ((p.x - q.x) * q.tx + (p.y - q.y) * q.ty); p.x -= e * q.tx; p.y -= e * q.ty; } return p;
}
/** The same for directions and normals. */
export function reflectDir<T extends { x: number; y: number }>(end: End, n: T): T { const q = PLANES[end]; if (q) { const e = 2 * (n.x * q.tx + n.y * q.ty); n.x -= e * q.tx; n.y -= e * q.ty; } return n; }
/** The same for a heading (0 = +Y, clockwise): the image of a road that is driven on in the same sense. */
export const reflectHeading = (end: End, h: number, headingAtEnd: number) => (end ? 2 * headingAtEnd - h : h);

/** Numbers in AmbientParams (ambient.wgsl): eleven rows for the light, three for the ends of the stage, and what its bright light is like (lightRows() in lights.ts). */
export const ENDS = 44, BRIGHT = 56, AMBIENT = BRIGHT + 4 * LIGHT_ROWS;
/** The last three rows: what lies behind the ends of the stage and how the light of a place is found (ends.wgsl). */
export function endRows(q: Pick<Stage, 'map' | 'length' | 'mirror' | 'steep' | 'wide' | 'laps' | 'width'>): number[] {
  const p = PLANES[2], m = q.map; return [p.x, p.y, p.tx, p.ty, m ? m.x0 : 0, m ? (m.y0 + m.y1) / 2 : 0, (m ? m.x1 - m.x0 : q.length) - .01, q.length, q.mirror ? 1 : q.laps ? 2 : 0, m ? 1 : 0, +q.steep, q.wide ? 1 : q.width ? 2 : 0];
}
