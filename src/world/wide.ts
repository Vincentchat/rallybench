/** The stage of the races: the same stage with a road that is wide enough for two cars side by side. Nothing is downloaded for it. While it loads (forRace() in stages.ts), everything that stands or lies beside the centre line moves away from it (src/render/wide.ts, WideTrack in track.ts):
 *  the tarmac gets MORE metres wider on each side and is stretched for it, verge and ditch move outwards as they are, the wood behind them makes room, and from END metres on nothing has moved.
 *  What was baked for the stage (light, water, height) is looked up at the old place: narrow(). The stage of Time attack and of the world table knows nothing of this file. */

/** Metres that each side of the road wins; up to EDGE metres the tarmac is stretched, from there to VERGE everything keeps its shape, between VERGE and END the wood is pressed together. */
export const MORE = 1.1, EDGE = 2.3, VERGE = 3.7, END = 14;

/** Where the place d metres to the right of the centre line has gone. */
export function widen(d: number): number {
  const a = d < 0 ? -d : d; if (a >= END) return d; const w = a < EDGE ? a * ((EDGE + MORE) / EDGE) : a < VERGE ? a + MORE : END - (END - a) * ((END - VERGE - MORE) / (END - VERGE)); return d < 0 ? -w : w;
}
/** Where a place of the wide stage came from. */
export function narrow(d: number): number {
  const a = d < 0 ? -d : d; if (a >= END) return d; const w = a < EDGE + MORE ? a * (EDGE / (EDGE + MORE)) : a < VERGE + MORE ? a - MORE : END - (END - a) * ((END - VERGE) / (END - VERGE - MORE)); return d < 0 ? -w : w;
}
/** The same for shaders, which all stages share: on the narrow road (A.how.w = 0, see endRows() in ends.ts) d stays what it is, and on one that was built wide (2) as well. */
export const WIDE_CODE = `fn baked_d(d: f32) -> f32 {
  if (A.how.w != 1) { return d; } let a = abs(d); var w = a; if (a < ${EDGE + MORE}) { w = a * ${EDGE / (EDGE + MORE)}; } else if (a < ${VERGE + MORE}) { w = a - ${MORE}; } else if (a < ${END}.0) { w = ${END} - (${END} - a) * ${(END - VERGE) / (END - VERGE - MORE)}; } return select(w, -w, d < 0);
}`;
