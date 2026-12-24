// Where no trees stand: clearings with a view, the space between the two legs of a hairpin, the sight of the cameras. The forest, the ground and the light all ask here.
import { RECIPE, noise, sst } from './lib.mjs'; import { shotsOf } from './shots.mjs'; import { ROAD, headAt, xy } from './road.mjs';

/** Place in the world and radius. */
export const OPEN = RECIPE.clearings.map(([s, d, r]) => [...xy(s, d), r]);
const PINS = ROAD.pins.map(p => { const m = (p.s0 + p.s1) / 2, h = headAt(m) + Math.sign(p.r) * Math.PI / 2, [x, y] = xy(m, p.r); return { x, y, r: Math.abs(p.r), bx: x + Math.sin(h) * 9, by: y + Math.cos(h) * 9 }; });
/** 0 = wood … 1 = middle of a clearing */
export const clearing = (x, y) => { let c = 0; for (const [a, b, r] of OPEN) { const q = Math.hypot(x - a, y - b); if (q > r + 4) continue; const e = q + 3.5 * noise(x / 7, y / 7, 51); if (e < r) c = Math.max(c, sst(r, r * .62, e)); } return c; };
/** 1 between the two legs of a hairpin: one sees the way out from the way in */
export const inside = (x, y) => { let c = 0; for (const p of PINS) c = Math.max(c, sst(p.r + 5, p.r + 1, Math.hypot(x - p.x, y - p.y)), sst(p.r + 6, p.r, Math.hypot(x - p.bx, y - p.by))); return c; };
const VIEWS = shotsOf(RECIPE, ROAD).filter(q => q.kind === 'stand').map(q => { const [x, y] = xy(q.s, q.d), to = []; for (let s = Math.max(q.from, ROAD.start - 30); s <= Math.min(q.to, Math.round(ROAD.finish) + 60); s += 3) to.push(xy(s)); return { x, y, to }; });
/** Does a place lie between a camera of the replay and the piece of road that it films? */
export const seen = (x, y) => { for (const v of VIEWS) { const dx = x - v.x, dy = y - v.y, l = Math.hypot(dx, dy); if (l < 3.6) return true; if (l > 60) continue; for (const [a, b] of v.to) { const ex = a - v.x, ey = b - v.y, L = Math.hypot(ex, ey), t = (dx * ex + dy * ey) / L; if (t > 0 && t < L && Math.abs(dx * ey - dy * ex) / L < .9 + .035 * t) return true; } } return false; };
