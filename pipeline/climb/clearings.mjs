// Where no trees stand on the climb: clearings with a view, the space between the two legs of a hairpin, the sight of the cameras. The forest, the ground and the light all ask here.
import { CLIMB_SHOTS } from '../../src/game/cameras.ts'; import { noise, sst } from './lib.mjs'; import { ROAD, headAt, xy } from './road.mjs';

/** Place on the road, distance to the side, radius. From them one looks down on the road that one came up and over the valley, and through them the evening sun reaches the road. */
export const OPEN = [[640, -13, 13], [704, -15, 17], [905, -20, 17], [945, -19, 21], [985, -21, 22], [1030, -19, 18], [1120, 15, 14], [1165, 18, 21], [1205, 17, 17], [1290, -17, 15], [1330, -20, 21], [1370, -18, 19], [1462, 15, 15], [1496, 20, 23], [1532, 19, 18], [1612, -20, 20], [1645, -23, 26], [1680, -25, 28], [1716, -25, 30], [1752, -26, 32], [1790, -25, 32], [1830, -24, 28], [1870, -22, 22], [1700, 12, 11], [1790, 14, 14]].map(([s, d, r]) => [...xy(s, d), r]);
const PINS = ROAD.pins.map(p => { const m = (p.s0 + p.s1) / 2, h = headAt(m) + Math.sign(p.r) * Math.PI / 2, [x, y] = xy(m, p.r); return { x, y, r: Math.abs(p.r), bx: x + Math.sin(h) * 9, by: y + Math.cos(h) * 9 }; });
/** 0 = wood … 1 = middle of a clearing */
export const clearing = (x, y) => { let c = 0; for (const [a, b, r] of OPEN) { const q = Math.hypot(x - a, y - b); if (q > r + 4) continue; const e = q + 3.5 * noise(x / 7, y / 7, 51); if (e < r) c = Math.max(c, sst(r, r * .62, e)); } return c; };
/** 1 between the two legs of a hairpin: one sees the way out from the way in */
export const inside = (x, y) => { let c = 0; for (const p of PINS) c = Math.max(c, sst(p.r + 5, p.r + 1, Math.hypot(x - p.x, y - p.y)), sst(p.r + 6, p.r, Math.hypot(x - p.bx, y - p.by))); return c; };
const VIEWS = CLIMB_SHOTS.filter(q => q.kind === 'stand').map(q => { const [x, y] = xy(q.s, q.d), to = []; for (let s = Math.max(q.from, 30); s <= Math.min(q.to, 1850); s += 3) to.push(xy(s)); return { x, y, to }; });
/** Does a place lie between a camera of the replay and the piece of road that it films? */
export const seen = (x, y) => { for (const v of VIEWS) { const dx = x - v.x, dy = y - v.y, l = Math.hypot(dx, dy); if (l < 3.6) return true; if (l > 60) continue; for (const [a, b] of v.to) { const ex = a - v.x, ey = b - v.y, L = Math.hypot(ex, ey), t = (dx * ex + dy * ey) / L; if (t > 0 && t < L && Math.abs(dx * ey - dy * ex) / L < .9 + .035 * t) return true; } } return false; };
