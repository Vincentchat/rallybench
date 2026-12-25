// A film file out of the pieces that the browser's own encoder (WebCodecs, H.264) hands over: one picture after the other, all equally long. No program besides Chrome is needed.
//   fs.writeFileSync('a.mp4', mp4({ w: 1280, h: 720, fps: 60, setup, frames: [{ data, key }] }))        setup = the description of the encoder (avcC)
const u32 = n => { const b = Buffer.alloc(4); b.writeUInt32BE(n >>> 0); return b; }, u16 = n => { const b = Buffer.alloc(2); b.writeUInt16BE(n); return b; }, zero = n => Buffer.alloc(n), list = (a, f) => Buffer.concat(a.map(f));
const box = (name, ...parts) => { const body = Buffer.concat(parts.map(p => Buffer.isBuffer(p) ? p : Buffer.from(p))); return Buffer.concat([u32(body.length + 8), Buffer.from(name, 'latin1'), body]); }, full = (name, flags, ...parts) => box(name, u32(flags), ...parts);
const MATRIX = Buffer.concat([0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000].map(u32));

export function mp4({ w, h, fps, setup, frames }) {
  const STEP = 1000, SCALE = fps * STEP, long = frames.length * STEP, head = box('ftyp', 'isom', u32(512), 'isomiso2avc1mp41'), keys = frames.flatMap((f, i) => f.key ? [i + 1] : []);
  const film = at => box('moov', full('mvhd', 0, zero(8), u32(SCALE), u32(long), u32(0x10000), u16(0x100), zero(10), MATRIX, zero(24), u32(2)), box('trak', full('tkhd', 3, zero(8), u32(1), zero(4), u32(long), zero(16), MATRIX, u32(w * 65536), u32(h * 65536)),
    box('mdia', full('mdhd', 0, zero(8), u32(SCALE), u32(long), u16(0x55c4), zero(2)), full('hdlr', 0, zero(4), 'vide', zero(12), 'video\0'), box('minf', full('vmhd', 1, zero(8)), box('dinf', full('dref', 0, u32(1), full('url ', 1))), box('stbl',
      full('stsd', 0, u32(1), box('avc1', zero(6), u16(1), zero(16), u16(w), u16(h), u32(0x480000), u32(0x480000), zero(4), u16(1), zero(32), u16(24), u16(0xffff), box('avcC', setup))),
      full('stts', 0, u32(1), u32(frames.length), u32(STEP)), full('stss', 0, u32(keys.length), list(keys, u32)), full('stsc', 0, u32(1), u32(1), u32(frames.length), u32(1)), full('stsz', 0, u32(0), u32(frames.length), list(frames, f => u32(f.data.length))), full('stco', 0, u32(1), u32(at)))))));
  return Buffer.concat([head, film(head.length + film(0).length + 8), box('mdat', ...frames.map(f => f.data))]);
}
