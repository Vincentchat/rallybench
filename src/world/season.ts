/** Which green a plant gets in summer: the numbers of summer() in src/render/wgsl/ambient.wgsl, by the name of its model. 0 = it looks the same all the year: moss, stones, wood. The green comes with a light set (green in lights.ts).
 *
 *  Plain TypeScript: the tests read it in Node. */
const KINDS: readonly (readonly [RegExp, number])[] = [[/^(small_)?birch_|^shrub_/, 1], [/^(rowan|sapling)_/, 2], [/^blueberry_/, 3], [/^lingonberry_/, 4], [/^(fern|bracken)_/, 5], [/^grass_/, 6], [/^heather_/, 7], [/^sprout_/, 8], [/^(leaf|leaves)_/, 9], [/^(young_)?spruce_/, 10], [/^pine_/, 11]];
/** needles: spruces and pines get lighter too; without it they stay as dark as in autumn (F10, page Models). */
export const season = (name: string, needles = true): number => { const k = KINDS.find(q => q[0].test(name))?.[1] ?? 0; return k > 9 && !needles ? 0 : k; };
