// The land of a stage before there was a road, and how much of the world is made in which detail.
import { RECIPE, fbm, noise, sst, table } from './lib.mjs'; import { BOX } from './road.mjs';

const RISE = RECIPE.mountain.rise, rise = x => { let v = 0; for (let k = -3; k <= 3; k++) v += table(RISE, x + k * 14); return v / 7; };
/** Where a place near the road stands in the table of heights: its x, moved by the folds of the land. */
export const fold = (x, y) => x + 34 * fbm(x / 420 + 3.1, y / 420, 5, 2) * .8;
/** Height by the distance to the east, with folds in it; hills far away from the road. */
export const mountain = (x, y) => { const a = 34 * fbm(x / 420 + 3.1, y / 420, 5, 2), far = sst(120, 420, Math.max(BOX.x0 - x, x - BOX.x1, BOX.y0 - y, y - BOX.y1, 0)); return rise(x + a * .8 + 60 * far * noise(y / 260, 7.7, 9)) + far * 22 * fbm(x / 300, y / 300, 77, 3); };

/** Side of the square that is one net of triangles (land.mjs), and the largest road that fits into it with enough land around. */
export const SIDE = 1024, LARGEST = 760;
/** The fine ground, a height every 50 cm: a little more than the square. The climb is older than this rule and says itself how much it has. */
export const GRID = { step: .5, margin: RECIPE.mountain.margin };
if (GRID.margin) { GRID.x0 = Math.floor(BOX.x0 - GRID.margin); GRID.y0 = Math.floor(BOX.y0 - GRID.margin); GRID.w = Math.ceil((BOX.x1 + GRID.margin - GRID.x0) / GRID.step) + 1; GRID.h = Math.ceil((BOX.y1 + GRID.margin - GRID.y0) / GRID.step) + 1; }
else { GRID.x0 = Math.round((BOX.x0 + BOX.x1) / 2 - SIDE / 2) - 8; GRID.y0 = Math.round((BOX.y0 + BOX.y1) / 2 - SIDE / 2) - 8; GRID.w = GRID.h = (SIDE + 16) / GRID.step + 1; }
/** South-west corner of the square. */
export const NET = { x0: Math.round(GRID.x0 + ((GRID.w - 1) * GRID.step - SIDE) / 2), y0: Math.round(GRID.y0 + ((GRID.h - 1) * GRID.step - SIDE) / 2) };
