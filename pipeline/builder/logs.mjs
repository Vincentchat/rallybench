// logs.bin: the logs of the stacks, pushed apart until none lies in another one, ready for the graphics card (src/render/timber.read.ts). For the road as it is, and for the wide road of the races.
//   node --experimental-strip-types pipeline/builder/logs.mjs [stage granlia climb ...]      folders in public/assets; without names all of them. Again after every change of props.pack or track.pack; npm run stage does it by itself
import fs from 'node:fs'; import path from 'node:path'; import { ASSETS, OUT, pack } from './lib.mjs'; import { WideTrack } from '../../src/world/track.ts'; import { wideProps } from '../../src/render/wide.ts'; import { keyOf, lay, packLays, readLogs } from '../../src/render/timber.read.ts';

/** What belongs into the file of a folder. */
export async function logsOf(dir) {
  const all = []; for (const wide of [false, true]) {
    const p = pack('props.pack', dir), [vb, wh, raw, pc] = await Promise.all([p.bytes('vb'), p.bytes('wh'), p.bytes('ib'), p.get('pieces')]), ib = new Uint32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)); if (wide) wideProps(vb, ib, pc, p.meta.nodes, await WideTrack.from(pack('track.pack', dir)));
    const key = keyOf(vb); if (!all.some(q => q.key === key)) all.push({ key, lay: lay(readLogs(vb, wh, ib, p.meta.nodes)) }); if (!all[0].lay.data.length) break;
  } return packLays(all);
}
if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) {
  const names = process.argv.slice(2), dirs = names.length ? names.map(n => path.join(ASSETS, n)) : OUT ? [OUT] : fs.readdirSync(ASSETS).map(n => path.join(ASSETS, n)).filter(d => fs.existsSync(path.join(d, 'props.pack')));
  for (const d of dirs) { const t0 = performance.now(), b = await logsOf(d); fs.writeFileSync(path.join(d, 'logs.bin'), b); console.log(path.basename(d).padEnd(10), (b.length / 1024).toFixed(0).padStart(4), 'KB', (performance.now() - t0).toFixed(0).padStart(5), 'ms'); }
}
