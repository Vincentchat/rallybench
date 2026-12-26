/** What the new rain and the new wind do on the ground, part by part. F10 → Weather → Parts can switch each one off, to see which of them makes what. Never saved.
 *  Each has one bit; pour.ts sends them in the last number of its first row (F.pour.w = 1 + 2 x bits), frame.wgsl reads them with without(OFF_…). The order there has to be the same, test/tuned.test.ts looks after that. */
export const PARTS = ['waves', 'foam', 'dull', 'rings', 'flicks', 'mist', 'ripples', 'fronts', 'patches', 'drag', 'lean', 'beside'] as const;
export type PartName = typeof PARTS[number];
export const bitOf = (k: PartName) => 1 << PARTS.indexOf(k);
