// A real sky for a light set (src/world/lights.ts): an HDR photo of nothing but sky -> public/assets/sky/NAME.pack and NAME.avif.
//   node --experimental-strip-types pipeline/light/sky_photo.mjs PHOTO.hdr NAME [sun=4.1,3.85,3.4] [tint=1,1,1] [q=85] [from=page of the photo]
// The photo: equirectangular, Radiance .hdr, true brightness (the sun not cut off), for example the "pure skies" of polyhaven.com in 8k. It is read once and stays out of the repository.
// Two pictures come out of it. The .pack has the true brightness, 2048 all round (as fine as the closed sky): for the bake, for everything that mirrors the sky, and as the ground of what the eye sees. The .avif is as fine as the photo and
// only says by how much every pixel is brighter or darker than the first one there, so 8 bits are enough: for the eye alone. Together they take a third of the room of one fine picture with true brightness.
//   * only the upper half, row 0 = overhead, last row = horizon; the sun stands in the middle column, so the light set may turn it wherever it wants, only the height is that of the photo (meta.elevation).
//   * without the disc of the sun: the game draws its own, and its light is `sun` in the light set. The glow around it stays, bent down softly above KNEE.
//   * its colours: as if the sun of the photo had the colour sun=, so that clouds in the sun and the road in the sun are lit by the same lamp; tint= on top of that, until the clouds in the sun are white.
//   * the lowest HAZE degrees go over into their own mean over a wide angle. There the makers of a pure sky have painted out hills and houses, and on a mountain we look down on that last row: every patch in it would become a tall box.
//   * meta.ratio: light of the sun / light of the sky on a level plate, as it was that day. A light set with other numbers is a choice, this is the truth.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { execFileSync } from 'node:child_process'; import { ASSETS, clamp, log, mix, sst, writePack } from '../builder/lib.mjs'; import { pack9, unpack9 } from '../builder/wood.mjs';
const [file, name, ...more] = process.argv.slice(2), o = Object.fromEntries(more.map(a => a.split(/=(.*)/s))); if (!file || !/^[a-z][a-z0-9_]*$/.test(name ?? '')) { console.log('sky_photo.mjs PHOTO.hdr NAME [sun=r,g,b] [tint=r,g,b] [q=85] [from=address]'); process.exit(1); }
/** STOPS: the fine picture reaches from 2^-STOPS to 2^STOPS, SKY_STOPS in ambient.wgsl. */
const W = 2048, H = W / 4, STOPS = 1.5, SUN = (o.sun ?? '4.1,3.85,3.4').split(',').map(Number), TINT = (o.tint ?? '1,1,1').split(',').map(Number), KNEE = 2, TOP = 7, HAZE = [1.6, 5.5], WIDE = 14, RAD = Math.PI / 180;

/** Radiance .hdr with run lengths, three floats per pixel. */
function readHdr(f) {
  const b = fs.readFileSync(f); let i = 0; const line = () => { const e = b.indexOf(10, i), t = b.toString('latin1', i, e); i = e + 1; return t; }; let l; if (!line().startsWith('#?')) throw new Error('no Radiance picture'); while ((l = line()) !== '') if (/^FORMAT=(?!32-bit_rle_rgbe)/.test(l)) throw new Error(l);
  const m = line().match(/^-Y (\d+) \+X (\d+)$/); if (!m) throw new Error('rows in an unknown order'); const h = +m[1], w = +m[2], a = new Float32Array(w * h * 3), row = new Uint8Array(w * 4);
  for (let y = 0; y < h; y++) {
    if (b[i] !== 2 || b[i + 1] !== 2 || (b[i + 2] << 8 | b[i + 3]) !== w) throw new Error('row without run lengths'); i += 4;
    for (let c = 0; c < 4; c++) for (let x = 0; x < w;) { let n = b[i++]; if (n > 128) { n -= 128; const v = b[i++]; while (n--) row[c * w + x++] = v; } else while (n--) row[c * w + x++] = b[i++]; }
    for (let x = 0; x < w; x++) { const e = row[3 * w + x], k = e ? 2 ** (e - 136) : 0, q = 3 * (y * w + x); a[q] = row[x] * k; a[q + 1] = row[w + x] * k; a[q + 2] = row[2 * w + x] * k; }
  }
  return { w, h, a };
}
const P = readHdr(file), { w, h, a } = P, lum = i => a[i] * .2126 + a[i + 1] * .7152 + a[i + 2] * .0722; if (w !== 2 * h || w % W || w < 2 * W) throw new Error(`${w} x ${h}: the photo has to be ${2 * W} or ${4 * W} wide`); log(path.basename(file), w, 'x', h);

// ---------------------------------------------------------------- where the sun stands, what it gives
let best = 0, at = 0; for (let i = 0; i < w * h / 2; i++) { const v = lum(3 * i); if (v > best) { best = v; at = i; } }
const dir = (x, y) => { const p = (x + .5) / w * 2 * Math.PI, e = (.5 - (y + .5) / h) * Math.PI, c = Math.cos(e); return [c * Math.cos(p), c * Math.sin(p), Math.sin(e)]; }, size = y => 2 * Math.PI / w * Math.PI / h * Math.cos((.5 - (y + .5) / h) * Math.PI);
/** The middle of everything that shines like the disc. */
let mid = [0, 0, 0]; { const x0 = at % w, y0 = Math.floor(at / w), r = Math.ceil(w / 180); for (let y = Math.max(0, y0 - r); y <= Math.min(h / 2 - 1, y0 + r); y++) for (let k = -r; k <= r; k++) { const x = (x0 + k + w) % w, v = lum(3 * (y * w + x)); if (v < best / 4) continue; const d = dir(x, y); mid = mid.map((q, c) => q + d[c] * v * size(y)); } const l = Math.hypot(...mid); mid = mid.map(q => q / l); }
const elevation = Math.asin(mid[2]) / RAD, turn = Math.round(Math.atan2(mid[1], mid[0]) / (2 * Math.PI) * w), away = (x, y) => { const d = dir(x, y); return Math.acos(Math.min(1, d[0] * mid[0] + d[1] * mid[1] + d[2] * mid[2])) / RAD; };
const disc = [0, 0, 0], round = [0, 0, 0]; let n = 0; const near = []; for (let y = 0; y < h / 2; y++) { if (Math.abs((.5 - (y + .5) / h) * 180 - elevation) > 5) continue; for (let x = 0; x < w; x++) { const g = away(x, y); if (g < 5) near.push([x, y, g]); if (g >= 3 && g < 5) { n++; for (let c = 0; c < 3; c++) round[c] += a[3 * (y * w + x) + c]; } } }
for (const [x, y, g] of near) if (g < 3) for (let c = 0; c < 3; c++) disc[c] += Math.max(a[3 * (y * w + x) + c] - round[c] / n, 0) * size(y);
/** Colours: the sun of the photo becomes SUN, as bright as before. */
const L = v => v[0] * .2126 + v[1] * .7152 + v[2] * .0722, white = SUN.map((v, c) => v / L(SUN) / (disc[c] / L(disc)) * TINT[c]); log(`the sun stands ${elevation.toFixed(2)}° high; its light / pi ${disc.map(v => (v / Math.PI).toFixed(2)).join(' ')}; colours times ${white.map(v => v.toFixed(3)).join(' ')}`);

// ---------------------------------------------------------------- without the disc, turned (by whole pixels, the sun into the middle column), in its new colours
const bend = v => v <= KNEE ? 1 : (KNEE + (TOP - KNEE) * (1 - Math.exp(-(v - KNEE) / (TOP - KNEE)))) / v, h2 = h / 2, fine = new Float32Array(w * h2 * 3);
for (let y = 0; y < h2; y++) for (let x = 0; x < w; x++) { const t = 3 * (y * w + ((x - w / 2 + turn) % w + w) % w), f = bend(lum(t)), q = 3 * (y * w + x); for (let c = 0; c < 3; c++) fine[q + c] = a[t + c] * f * white[c]; }
/** Haze: every row near the horizon against its mean over about WIDE degrees to both sides (a running mean, twice). */
for (let y = Math.floor(h2 * (1 - HAZE[1] / 90)); y < h2; y++) { const s = 1 - sst(...HAZE, (1 - (y + .5) / h2) * 90), r = Math.round(WIDE / 360 * w), o = 3 * y * w; for (let c = 0; c < 3; c++) {
  let row = Float64Array.from({ length: w }, (_, x) => fine[o + 3 * x + c]); for (let t = 0; t < 2; t++) { const m = new Float64Array(w); let v = 0; for (let x = -r; x <= r; x++) v += row[(x + w) % w]; for (let x = 0; x < w; x++) { m[x] = v / (2 * r + 1); v += row[(x + r + 1) % w] - row[(x - r + w) % w]; } row = m; }
  for (let x = 0; x < w; x++) fine[o + 3 * x + c] = mix(fine[o + 3 * x + c], row[x], s);
} }

// ---------------------------------------------------------------- the first picture: true brightness
const k = w / W, out = new Uint32Array(W * H), base = new Float32Array(W * H * 3), up = [0, 0, 0], low = [0, 0, 0], rows = Math.round(5 / 90 * H), v3 = [0, 0, 0];
for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
  const s = [0, 0, 0]; for (let q = 0; q < k; q++) for (let p = 0; p < k; p++) { const t = 3 * ((j * k + q) * w + i * k + p); for (let c = 0; c < 3; c++) s[c] += fine[t + c] / (k * k); }
  const u = j * W + i; out[u] = pack9(s[0], s[1], s[2]); unpack9(out[u], v3); base.set(v3, 3 * u);
  const e = (1 - (j + .5) / H) * Math.PI / 2, g = Math.sin(e) * Math.cos(e) * (2 / W) * (Math.PI / 2 / H); for (let c = 0; c < 3; c++) { up[c] += s[c] * g; if (j >= H - rows) low[c] += s[c] / W / rows; }
}
const ratio = L(disc) / Math.PI * Math.sin(elevation * RAD) / L(up), four = v => +v.toFixed(4); log(`a level plate gets from the sky ${up.map(v => v.toFixed(3)).join(' ')}; sun : sky ${ratio.toFixed(2)}; lowest 5° ${low.map(v => v.toFixed(3)).join(' ')}`);
const to = path.join(ASSETS, 'sky', name); writePack(to + '.pack.tmp', { photo: o.from ?? path.basename(file), layout: 'upper half of the sky, row 0 = overhead, last row = horizon; u = .5 + (angle clockwise from the sun) / 2 pi, v = 1 - height / 90 degrees. Radiance, times `strength` of the light set = film units. Without the disc of the sun', elevation: four(elevation), up: up.map(four), low: low.map(four), sun: disc.map((v, c) => four(v / Math.PI * white[c])), ratio: four(ratio), stops: STOPS }, { rgb9e5: [out, [H, W]] }); fs.renameSync(to + '.pack.tmp', to + '.pack');

// ---------------------------------------------------------------- the second one: the photo against the first picture as the graphics card reads it (bilinear)
const rgb = Buffer.alloc(w * h2 * 3); let cut = 0;
for (let y = 0; y < h2; y++) {
  const fy = clamp((y + .5) / k - .5, 0, H - 1), j = Math.min(Math.floor(fy), H - 2), g = fy - j; for (let x = 0; x < w; x++) {
    const fx = (x + .5) / k - .5, x0 = Math.floor(fx), e = fx - x0, p = 3 * (j * W + (x0 + W) % W), q = 3 * (j * W + (x0 + 1) % W), D = 3 * W, t = 3 * (y * w + x);
    for (let c = 0; c < 3; c++) { const b = (base[p + c] * (1 - e) + base[q + c] * e) * (1 - g) + (base[p + D + c] * (1 - e) + base[q + D + c] * e) * g, r = .5 + Math.log2(Math.max(fine[t + c], 1e-5) / Math.max(b, 1e-5)) / (2 * STOPS); if (r < 0 || r > 1) cut++; rgb[t + c] = Math.round(255 * clamp(r, 0, 1)); }
  }
}
const raw = path.join(os.tmpdir(), `sky_${name}_${process.pid}.rgb`); fs.writeFileSync(raw, rgb); try { execFileSync('py', ['-I', path.join(import.meta.dirname, '..', 'builder', 'picture.py'), raw, String(w), String(h2), to + '.avif', o.q ?? '85', '444'], { stdio: 'inherit' }); } finally { fs.rmSync(raw, { force: true }); }
log(`${name}.avif ${w} x ${h2}, ${(fs.statSync(to + '.avif').size / 1e6).toFixed(2)} MB; ${(100 * cut / rgb.length).toFixed(3)} % of it is beyond ${STOPS} stops`);
