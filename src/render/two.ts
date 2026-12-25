/** Several cars in one picture.
 *
 *  The shaders of the world ask a handful of functions what the car does around it: how much sky it hides from the ground, what its lamps light up. Those that work it out for one of the other cars of a race (F.others[J]) are made here
 *  out of the text of the shaders, so there is only one place where such a function is written. They draw the maps of crowd.ts, and under the old names stands: the own car, and what the maps say (wgsl/crowd_read.wgsl). Who drives alone pays one question per function.
 *  The shadows of the cars are in sun.wgsl.
 *
 *  While another car itself is drawn, a set of frame uniforms of its own is bound in which it is "the car" and the own one stands in its place in the list (others.ts): so every shader of the car serves all of them. */

/** The text of one function. No braces in its comments. */
function textOf(code: string, name: string): string {
  const from = code.indexOf(`fn ${name}(`); if (from < 0) throw new Error(`no function ${name}`); let deep = 0; for (let k = code.indexOf('{', from); k < code.length; k++) if (code[k] === '{') deep++; else if (code[k] === '}' && !--deep) return code.slice(from, k + 1); throw new Error(`no end of ${name}`);
}
/** `names` once more as name_2, with other words in them; those in `both` become name_1, and the caller writes what stands under the old name. */
function twice(code: string, names: string[], words: [RegExp, string][], both: string[]): string {
  const second = names.map(n => { let t = textOf(code, n); for (const [a, b] of words) t = t.replace(a, b); return t.replace(/\b[a-z]\w*(?=\()/g, w => names.includes(w) ? w + '_2' : w); }).join('\n'); for (const n of both) code = code.replace(`fn ${n}(`, `fn ${n}_1(`); return `${code}\n// the same for one of the other cars (src/render/two.ts)\n${second}\n`;
}
const O = 'F.others[J]';

/** outside_light.wgsl for all cars of a race; read = crowd_read.wgsl. */
export function besideAll(code: string, read: string): string {
  code = code.replace(textOf(code, 'beside_other'), ''); return twice(code, ['beside', 'beside_beam', 'beside_tail', 'beside_burns', 'beside_reach', 'beside_flame', 'beside_lamps'], [[/\bF\.carPos\b/g, `${O}.pos`], [/\bF\.carX\b/g, `${O}.x`], [/\bF\.carY\b/g, `${O}.y`], [/\bF\.carZ\b/g, `${O}.z`], [/\bF\.lamps\b/g, `${O}.lamps`], [/\bF\.burns\b/g, `${O}.burns`], [/\bF\.flame\.x\b/g, `${O}.flame`], [/\bF\.flame\.y\b/g, `${O}.place`], [/\bF\.flame\b/g, `vec2f(${O}.flame, ${O}.place)`]], ['beside_sky', 'beside_lamps_ground', 'beside_lamps']) + read;
}
