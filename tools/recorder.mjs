// Films of the game: runs in the page after install() of studio.mjs. rain.mjs uses it (wind.mjs still has a recorder of its own); mp4.mjs makes the file out of what comes back.
export const recorder = () => {
  const A = window.__app, S = A.scene, L = window.__look, d = A.gpu.device, W = S.width, H = S.height;
  const b64 = a => { let s = ''; for (let i = 0; i < a.length; i += 0x6000) s += String.fromCharCode.apply(null, a.subarray(i, i + 0x6000)); return btoa(s); };
  /** n pictures at 60 a second through the encoder of the browser. drive: the car drives. each(k): before the picture k; seen(k): after it. */
  L.film = async (view, { n = 600, drive = false, rate = 24e6, each, seen } = {}) => {
    const all = []; let setup = null, bad = null; const E = new VideoEncoder({ output: (c, m) => { if (m?.decoderConfig?.description) setup = new Uint8Array(m.decoderConfig.description instanceof ArrayBuffer ? m.decoderConfig.description : m.decoderConfig.description.buffer); const data = new Uint8Array(c.byteLength); c.copyTo(data); all.push({ data, key: c.type === 'key' }); }, error: e => { bad = e; } }); E.configure({ codec: 'avc1.640033', width: W, height: H, bitrate: rate, framerate: 60, avc: { format: 'avc' } });
    const canvas = new OffscreenCanvas(W, H), screen = canvas.getContext('webgpu'); screen.configure({ device: d, format: A.gpu.canvasFormat, usage: 2 | 16, alphaMode: 'opaque' });
    for (let k = 0; k < n && !bad; k++) {
      each?.(k); L.draw(view, 1 / 60, !drive); const e = d.createCommandEncoder(); e.copyTextureToTexture({ texture: S.context.getCurrentTexture() }, { texture: screen.getCurrentTexture() }, [W, H]); d.queue.submit([e.finish()]); const f = new VideoFrame(canvas, { timestamp: Math.round(k * 1e6 / 60), duration: 16667 }); E.encode(f, { keyFrame: k % 60 === 0 }); f.close();
      if (k % 4 === 3) await L.done(); while (E.encodeQueueSize > 8) await new Promise(r => setTimeout(r, 2)); await seen?.(k);
    }
    await E.flush(); E.close(); if (bad) throw bad; const join = new Uint8Array(all.reduce((s, f) => s + f.data.length, 0)); let at = 0; for (const f of all) { join.set(f.data, at); at += f.data.length; }
    return { film: b64(join), setup: b64(setup), sizes: all.map(f => f.data.length), keys: all.map(f => f.key) };
  };
};
