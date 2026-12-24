// src/ui/roads.ts: the roads of all stages as small drawings for the page on which one chooses a stage. That page cannot load the data of a stage that it does not show.
//   node --experimental-strip-types pipeline/builder/lines.mjs [check=1]      after entry.mjs; check=1 only compares
import fs from 'node:fs'; import path from 'node:path'; import { pack } from './lib.mjs'; import { StageMap } from '../../src/ui/map.ts'; import { STAGES } from '../../src/world/stages.ts';
const file = path.join(import.meta.dirname, '../../src/ui/roads.ts'), NEAR = .7;
/** Leaves out the points that lie less than NEAR metres beside the line between their neighbours. */
function thin(p) { const keep = new Uint8Array(p.length), cut = (a, b) => { let far = 0, k = 0; const [x, y] = p[a], dx = p[b][0] - x, dy = p[b][1] - y, l = Math.hypot(dx, dy) || 1; for (let i = a + 1; i < b; i++) { const d = Math.abs((p[i][0] - x) * dy - (p[i][1] - y) * dx) / l; if (d > far) { far = d; k = i; } } if (far > NEAR) { cut(a, k); keep[k] = 1; cut(k, b); } }; keep[0] = keep[p.length - 1] = 1; cut(0, p.length - 1); return p.filter((_, i) => keep[i]); }
let out = `/** The roads from start to finish in metres, right and down, turned like the map of the stage (map.ts). Written by pipeline/builder/lines.mjs, not by hand. */\nexport const ROADS: Readonly<Record<string, { readonly w: number; readonly h: number; readonly d: string }>> = {\n`;
for (const q of Object.values(STAGES)) {
  const t = pack(q.dir + 'track.pack'), [x, y, z] = await Promise.all(['x', 'y', 'z'].map(k => t.get(k))), m = new StageMap(q, x, y, z, t.meta.length), P = { x: 0, y: 0, a: 0 }, all = []; for (let s = m.start; s < m.finish; s += 2) { m.at(s, P); all.push([P.x, P.y]); } m.at(m.finish, P); all.push([P.x, P.y]);
  const x0 = Math.min(...all.map(p => p[0])), y0 = Math.min(...all.map(p => p[1])), l = thin(all.map(([a, b]) => [a - x0, b - y0])), n = v => String(Math.round(v * 10) / 10); out += `  ${q.id}: { w: ${n(Math.max(...l.map(p => p[0])))}, h: ${n(Math.max(...l.map(p => p[1])))}, d: 'M${l.map(p => p.map(n).join(' ')).join('L')}' },\n`; console.log(q.id, l.length, 'points');
}
out += '};\n'; const same = fs.existsSync(file) && fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n') === out;
if (process.argv.includes('check=1')) { console.log(same ? 'src/ui/roads.ts fits' : 'WRONG: src/ui/roads.ts is older than the stages'); process.exit(same ? 0 : 1); } if (!same) fs.writeFileSync(file, out); console.log(same ? 'nothing new' : 'src/ui/roads.ts written');
