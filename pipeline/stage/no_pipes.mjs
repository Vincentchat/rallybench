// Takes the pipe ends (culverts) out of the first stage: their mesh out of props.pack, their solids out of track.pack. The other stages: pipeline/builder/props.mjs puts none up.
//   node --experimental-strip-types pipeline/stage/no_pipes.mjs      after make_props.py and solids.py; a second time it finds nothing. Then pipeline/builder/logs.mjs stage
import path from 'node:path'; import { ASSETS, log, pack, writePack } from '../builder/lib.mjs';
const DIR = path.join(ASSETS, 'stage'), T = pack('stage/track.pack'), P = pack('stage/props.pack'), all = async p => { const o = {}; for (const k of Object.keys(p.entries)) o[k] = [await p.get(k), p.shape(k), p.entry(k).hint ?? (k === 'ib' ? 'index' : ['vb', 'wh', 'pieces'].includes(k) ? 'vertex' : undefined)]; return o; };
const track = await all(T), props = await all(P), S = track.solids[0], CULVERT = T.meta.solidTypes.indexOf('culvert'), n = S.length / 5;

// where they stand: seven solids in a row are one end
const ends = []; for (let i = 0; i < n; i++) if (S[i * 5 + 4] === CULVERT) { const x = S[i * 5], y = S[i * 5 + 1], e = ends.find(q => Math.hypot(q.x / q.n - x, q.y / q.n - y) < 2); if (e) { e.x += x; e.y += y; e.n++; } else ends.push({ x, y, n: 1, tris: 0 }); }
if (!ends.length) { log('no pipe ends here any more'); process.exit(0); } for (const e of ends) { e.x /= e.n; e.y /= e.n; }

// triangles near one of them that belong to nothing that can be knocked over
const vb = props.vb[0], V = new DataView(vb.buffer, vb.byteOffset, vb.byteLength), ib = props.ib[0], out = [], lods = [0, 0];
for (const N of P.meta.nodes) {
  const near = v => { const x = N.lo[0] + V.getUint16(v * 20, true) / 65535 * N.size[0], y = N.lo[1] + V.getUint16(v * 20 + 2, true) / 65535 * N.size[1]; return V.getUint16(v * 20 + 6, true) >> 6 ? null : ends.find(e => Math.hypot(e.x - x, e.y - y) < 1.05); };
  for (const D of N.draws) { const first = out.length; for (let j = D.first; j < D.first + D.count; j += 3) { const e = near(ib[j]); if (e && near(ib[j + 1]) === e && near(ib[j + 2]) === e) { e.tris++; lods[D.lod]++; } else out.push(ib[j], ib[j + 1], ib[j + 2]); } D.first = first; D.count = out.length - first; }
  N.draws = N.draws.filter(D => D.count);
}
if (ends.some(e => !e.tris)) throw new Error('a pipe end without triangles');
const nv = vb.length / 20, used = new Uint8Array(nv), to = new Uint32Array(nv); for (const v of out) used[v] = 1; let kept = 0; for (let v = 0; v < nv; v++) if (used[v]) to[v] = kept++; const keep = (a, w) => { const b = new a.constructor(kept * w); for (let v = 0; v < nv; v++) if (used[v]) b.set(a.subarray(v * w, v * w + w), to[v] * w); return b; };
props.vb = [keep(vb, 20), [kept, 20], 'vertex']; props.wh = [keep(props.wh[0], 4), [kept, 4], 'vertex']; props.ib = [Uint32Array.from(out, v => to[v]), [out.length], 'index']; if (P.meta.triangles) P.meta.triangles = P.meta.triangles.map((q, i) => q - lods[i]);

// the things that fall know their solid by its number
const now = new Int32Array(n).fill(-1), left = []; for (let i = 0; i < n; i++) if (S[i * 5 + 4] !== CULVERT) { now[i] = left.length / 5; left.push(...S.subarray(i * 5, i * 5 + 5)); }
const pc = props.pieces[0]; for (let i = 0; i < pc.length; i += 12) { pc[i + 3] = now[Math.round(pc[i + 3])]; if (pc[i + 3] < 0) throw new Error('a thing that falls was a pipe end'); } track.solids = [Float32Array.from(left), [left.length / 5, 5]];
writePack(path.join(DIR, 'props.pack'), P.meta, props); writePack(path.join(DIR, 'track.pack'), T.meta, track); log(`${ends.length} pipe ends gone, triangles each: ${ends.map(e => e.tris).join(' ')}; ${nv - kept} vertices less, ${kept} left`);
