// Fetches the free scans (CC0) that the stones, logs and leaves are made of, into build/scans/ (ignored by git). About 200 MB.
//   node pipeline/veg/fetch.mjs
// Models: https://polyhaven.com (CC0), leaves and grain of rock: https://ambientcg.com (CC0). What is there already is not fetched again; the sizes and MD5 sums of Poly Haven are checked.
import fs from 'node:fs'; import path from 'node:path'; import { createHash } from 'node:crypto'; import { execFileSync } from 'node:child_process';
const OUT = path.resolve('build/scans'), HEAD = { headers: { 'User-Agent': 'asset-fetch/1.0' } };
const MODELS = { rock_moss_set_02: '4k', dead_tree_trunk: '2k', dead_tree_trunk_02: '2k', tree_stump_01: '2k', tree_stump_02: '2k', dry_branches_medium_01: '2k' }, SETS = ['LeafSet007', 'LeafSet008', 'LeafSet015', 'Rock046S'], BARK = ['pine_bark', 'knotted_pine_bark', 'mossy_rock'];
const get = async url => { const r = await fetch(url, HEAD); if (!r.ok) throw new Error(`${r.status} ${url}`); return Buffer.from(await r.arrayBuffer()); }; let sum = 0;
async function save(file, { url, size, md5 }) {
  if (fs.existsSync(file) && fs.statSync(file).size === size) return; const b = await get(url); if (md5 && createHash('md5').update(b).digest('hex') !== md5) throw new Error('damaged: ' + url); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, b); sum += b.length; console.log(path.relative(OUT, file), (b.length / 1e6).toFixed(1) + ' MB');
}
for (const [id, size] of Object.entries(MODELS)) { const q = JSON.parse(await get(`https://api.polyhaven.com/files/${id}`)).gltf[size].gltf; await save(path.join(OUT, id, id + '.gltf'), q); await Promise.all(Object.entries(q.include).map(([f, e]) => save(path.join(OUT, id, f), e))); }
for (const id of BARK) { const q = JSON.parse(await get(`https://api.polyhaven.com/files/${id}`)); await Promise.all(['Diffuse', 'Rough', 'AO', 'Displacement', 'nor_gl'].map(k => save(path.join(OUT, id, `${id}_${k.toLowerCase()}_2k.jpg`), q[k]['2k'].jpg))); }
for (const id of SETS) { const dir = path.join(OUT, id), zip = path.join(OUT, id + '.zip'); if (fs.existsSync(dir) && fs.readdirSync(dir).length) continue; const b = await get(`https://ambientcg.com/get?file=${id}_2K-JPG.zip`); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(zip, b); sum += b.length; execFileSync('tar', ['-xf', zip, '-C', dir]); fs.rmSync(zip); console.log(id, (b.length / 1e6).toFixed(1) + ' MB', fs.readdirSync(dir).join(' ')); }
console.log((sum / 1e6).toFixed(0) + ' MB fetched into ' + OUT);