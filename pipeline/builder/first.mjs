// The first stage, which lends all others its surface, its plants and its things.
import { Track } from '../../src/world/track.ts'; import { pack } from './lib.mjs';
export const OLD = await Track.from(pack('stage/track.pack')), OLDC = (() => { const c = OLD.sample(0); return s => OLD.sample(s, c); })();
/** Half width of its tarmac, which all widths go back to. */
export const EDGE = 2.45;
