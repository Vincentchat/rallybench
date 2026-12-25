/** Contact shadows: the lines towards the sun that cover a picture (near.ts draws along them, test/near.test.ts counts the pixels). Plain numbers, no graphics card. */

/** pixels of a line that one group works on, as in near.wgsl */
export const WAVE = 64;
export interface Dispatch { groups: [number, number, number]; offset: [number, number] }

/**
 * Which groups of lines cover the picture: four quarters around the sun, each cut in two where its diagonal does not meet the corner. x, y = the sun in pixels, W, H = the picture.
 * After BuildDispatchList of bend_sss_cpu.h (Bend Studio, © 2023 Sony Interactive Entertainment, Apache License 2.0).
 */
export function lines(x: number, y: number, W: number, H: number): Dispatch[] {
  const lx = Math.trunc(x + .5), ly = Math.trunc(y + .5), B = [-lx, -(H - ly), W - lx, ly], out: Dispatch[] = [], div = (v: number) => Math.trunc(v / WAVE), most = (v: number) => Math.max(0, v);
  for (let q = 0; q < 4; q++) {
    const up = q === 0 || q === 3, b = [div(most(q & 1 ? B[0] : -B[2])), div(most(q & 2 ? B[1] : -B[3])), div(most((q & 1 ? B[2] : -B[0]) + WAVE * (up ? 1 : 2) - 1)), div(most((q & 2 ? B[3] : -B[1]) + WAVE * (up ? 2 : 1) - 1))], w = b[2] - b[0], h = b[3] - b[1]; if (w <= 0 || h <= 0) continue;
    const one = { w, h, x: (q & 1 ? b[0] : -b[2]) + (q >= 2 ? 1 : 0), y: (q & 2 ? -b[3] : b[1]) + (q & 1 ? 1 : 0) }, two = { ...one }, cut = div([B[0] - B[1], B[2] + B[1], -B[0] - B[3], -B[2] + B[3]][q] + WAVE - 1), all = [one];
    if (cut > 0) {
      if (up) { two.h = Math.min(h, cut); one.h -= two.h; two.w++; if (q) one.y += two.h; else { two.y = one.y + one.h; two.x--; } } else { two.w = Math.min(w, cut); one.w -= two.w; two.h++; if (q === 1) two.x = one.x + one.w; else { one.x += two.w; two.y--; } } all.push(two);
    }
    for (const d of all) if (d.w > 0 && d.h > 0) out.push({ groups: [WAVE, d.w, d.h], offset: [d.x * WAVE, d.y * WAVE] });
  }
  return out;
}
/** The sun in a picture, as Ray.light in near.wgsl wants it: pixels, depth, 1 = in front of the camera, -1 = behind it. m = matrix of the view, dir = direction to the sun. */
export function sunInPicture(m: ArrayLike<number>, dir: ArrayLike<number>, W: number, H: number): [number, number, number, number] {
  const at = (k: number) => m[k] * dir[0] + m[4 + k] * dir[1] + m[8 + k] * dir[2], w = at(3), least = 2e-6 * WAVE, q = Math.abs(w) < least ? w < 0 ? -least : least : w; return [(at(0) / q * .5 + .5) * W, (at(1) / q * -.5 + .5) * H, w ? at(2) / w : 0, w > 0 ? 1 : -1];
}
