// Two painted pictures of blown spray (white wisps on black, wind from left to right) → two pictures for the game that repeat without a seam.
//   node tools/spray_texture.mjs veils.png threads.png        → public/assets/rain/spray_veils.webp, spray_threads.webp, 1024 x 1024, brightness = how much spray there is
// How they were painted: docs/weather.md, "White spray over the road".
import fs from 'node:fs'; import { openBrowser } from './page.mjs';
const [veils, threads] = process.argv.slice(2); if (!threads) { console.log('node tools/spray_texture.mjs veils.png threads.png'); process.exit(1); }
const B = await openBrowser({ w: 400, h: 300, copy: false });
try {
  const page = await B.browser.newPage(), src = [veils, threads].map(f => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64')), r = await page.evaluate(async src => {
    const N = 1024, told = [];
    for (const s of src) {
      const out = new OffscreenCanvas(N, N), o = out.getContext('2d'), im = o.createImageData(N, N);
      const b = await createImageBitmap(await (await fetch(s)).blob()), W = b.width, c = new OffscreenCanvas(W, W), g = c.getContext('2d'); g.drawImage(b, 0, 0); const d = g.getImageData(0, 0, W, W).data, light = (x, y) => (d[(y * W + x) * 4] + d[(y * W + x) * 4 + 1] + d[(y * W + x) * 4 + 2]) / 765, M = W - N; // so much is left over at the right and below: there it goes over into what comes from the other side
      // two different pieces lie on top of each other there; with the roots of their shares the contrast stays the same
      const f = x => { const u = Math.min(x / M, 1); return u * u * (3 - 2 * u); }, v = new Float32Array(N * N); let sum = 0; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const a = f(x), e = f(y); let q = 0, n = 0; for (const [X, wx] of [[x, a], [x + N, 1 - a]]) for (const [Y, wy] of [[y, e], [y + N, 1 - e]]) { const w = wx * wy; if (w > 0) { q += light(X, Y) * w; n += w * w; } } sum += v[y * N + x] = q / Math.sqrt(n) * (.5 + .5 * Math.sqrt(n)); }
      const all = [...v].sort((p, q) => p - q), lo = all[Math.floor(N * N * .30)], hi = all[Math.floor(N * N * .998)]; for (let i = 0; i < N * N; i++) { const q = Math.min(Math.max((v[i] - lo) / (hi - lo), 0), 1) ** .85 * 255, j = i * 4; im.data[j] = im.data[j + 1] = im.data[j + 2] = q; im.data[j + 3] = 255; }
      o.putImageData(im, 0, 0); const a = new Uint8Array(await (await out.convertToBlob({ type: 'image/webp', quality: .72 })).arrayBuffer()); let t = ''; for (let i = 0; i < a.length; i += 0x6000) t += btoa(String.fromCharCode.apply(null, a.subarray(i, i + 0x6000))); told.push({ t, width: W, mean: +(sum / N / N).toFixed(4), lo: +lo.toFixed(3), hi: +hi.toFixed(3) });
    } return told;
  }, src); for (const [k, { t, ...told }] of r.entries()) { const f = `public/assets/rain/spray_${['veils', 'threads'][k]}.webp`; fs.writeFileSync(f, Buffer.from(t, 'base64')); console.log(f, fs.statSync(f).size, 'bytes', JSON.stringify(told)); }
} finally { await B.close(); } process.exit(0);
