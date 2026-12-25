/** The lens of the depth of field as formulas (focus.ts, focus.wgsl). No graphics card: test/tuned.test.ts */

/** Height of the film in the camera, m: 36 mm wide at 16 : 9. A lens of 28 mm sees 66 degrees then. */
export const SENSOR = .02025;

/** Radius of the blur as a part of the picture height, for something at z while the lens is focused on `at` (metres, thin lens); positive = behind the focus. The shader does the same. */
export function blurOf(z: number, at: number, stop: number, tanY: number): number { const f = SENSOR / 2 / tanY; return f * f / stop / (1 - f / at) * (1 / at - 1 / z) / SENSOR / 2; }

/** Places in the opening of the lens: rings of 6, 12, 18 … samples, each stands for the same area. blades < 5 = round; oval > 1 = the tall discs of a cinema scope lens. */
export function opening(rings: number, blades: number, oval: number): Float32Array {
  const out: number[] = [], n = Math.round(blades), part = 2 * Math.PI / n;
  for (let k = 1; k <= rings; k++) for (let j = 0; j < 6 * k; j++) { const r = k / rings, a = (j + (k & 1) * .5) / (6 * k) * 2 * Math.PI, m = ((a % part) + part) % part, q = n >= 5 ? Math.cos(part / 2) / Math.cos(m - part / 2) : 1; out.push(Math.cos(a) * r * q / oval, Math.sin(a) * r * q, r, 0); }
  return new Float32Array(out);
}
