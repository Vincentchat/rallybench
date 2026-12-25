/** How many pixels a picture gets. The renderer (src/app/scene.ts) and the settings page ask the same functions, so the page shows what is really drawn.
 *
 *    window → output(): never more pixels than it has, fewer when the setting says so → drawn(): the render scale. Below 100 % only the world is coarser and the anti-aliasing brings it to the size of the output;
 *    above 100 % everything is drawn finer, cabin and glass too, and shrunk at the end */
export type Size = readonly [w: number, h: number];

/** Longer sides that can be chosen below the size of the window. */
export const SMALLER = [3840, 2560, 1920, 1600, 1280] as const;
/** Above 100 % a pixel needs about 180 bytes on the graphics card: this many pixels are 2.6 GB. No side may be longer than what every graphics card can do. */
const MOST = 5120 * 2880, SIDE = 8192;

/** Size of the finished picture. most = longest side, 0 = that of the window. */
export function output([w, h]: Size, most: number, side = SIDE): Size { const k = Math.min(1, (most || Infinity) / Math.max(w, h), side / Math.max(w, h)); return [w * k, h * k]; }
/** Above 100 %: how much finer than the output everything is drawn, as far as the memory allows. */
export const finer = ([w, h]: Size, scale: number, side = SIDE) => Math.max(1, Math.min(scale, Math.sqrt(MOST / (w * h)), side / Math.max(w, h)));
/** Size of the picture of the world. */
export function drawn(o: Size, scale: number, side = SIDE): Size { const k = scale > 1 ? finer(o, scale, side) : scale; return [even(o[0] * k), even(o[1] * k)]; }
export const even = (x: number) => Math.round(x / 2) * 2;

/** Pixels of the window, and the longer side of the whole screen. */
export const windowSize = (): Size => [Math.max(1, Math.round(innerWidth * (devicePixelRatio || 1))), Math.max(1, Math.round(innerHeight * (devicePixelRatio || 1)))];
export const screenSide = () => Math.round(Math.max(screen.width, screen.height) * (devicePixelRatio || 1));
