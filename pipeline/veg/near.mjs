// The second models of stones, logs, leaves and ferns, from the scans to the files of the game (docs/nature.md).
//   node pipeline/veg/fetch.mjs                 first: the free scans, into build/scans
//   node pipeline/veg/near.mjs                  everything, side by side: about a minute and a half, with new baked granite two minutes more
//   node pipeline/veg/near.mjs wood green       only these parts again, then the files
//   node pipeline/veg/near.mjs bake             the shapes of the nine granite stones too (else only when they are missing)
// parts: rocks (boulders, small stones), wood (logs, stumps, sticks, moss, grain), green (leaves, ferns), posts (stones at the edge of the road). Blender: BLENDER=path, else the usual folder. Python with Pillow 11.3 or newer: PYTHON=path, else py.
import fs from 'node:fs'; import path from 'node:path'; import { spawn } from 'node:child_process';
const HERE = path.join(import.meta.dirname, 'near'), WORK = path.resolve('build/near'), asked = process.argv.slice(2), bake = asked.includes('bake'), names = asked.filter(a => a !== 'bake'), parts = names.length ? names : bake ? ['posts'] : ['rocks', 'wood', 'green', 'posts'], t0 = Date.now();
const home = 'C:/Program Files/Blender Foundation', BLENDER = process.env.BLENDER ?? (fs.existsSync(home) ? path.join(home, fs.readdirSync(home).sort().at(-1), 'blender.exe') : 'blender'), PYTHON = process.env.PYTHON ?? (process.platform === 'win32' ? 'py' : 'python3');
const run = (label, cmd, args) => new Promise((ok, no) => { const p = spawn(cmd, args); let log = ''; p.stdout.on('data', d => log += d); p.stderr.on('data', d => log += d); p.on('error', no); p.on('close', code => { const bad = code || /^Traceback|^Error: /m.test(log), last = log.split(/\r?\n/).filter(l => l.startsWith('@@') || / MB/.test(l)).slice(-1)[0] ?? ''; console.log(`${bad ? 'FAIL' : 'ok  '} ${label.padEnd(8)} ${((Date.now() - t0) / 1000).toFixed(0).padStart(4)} s  ${last.replace(/^@@\s+[\d.]+ /, '').slice(0, 150)}`); bad ? no(new Error(label + '\n' + log.trim().split(/\r?\n/).slice(-14).join('\n'))) : ok(); }); });
const blender = (label, file, ...more) => run(label, BLENDER, ['-b', '--factory-startup', '--python', path.join(HERE, file + '.py'), ...(more.length ? ['--', ...more] : [])]);
const posts = async () => { const need = [...Array(9).keys()].filter(k => bake || !fs.existsSync(path.join(WORK, `post_${k}.npz`))), three = [0, 1, 2].map(i => need.filter((_, j) => j % 3 === i)).filter(l => l.length); await Promise.all(three.map(l => blender('bake ' + l.join(' '), 'posts', ...l.map(String)))); await blender('posts', 'posts'); };
for (const p of parts) if (!['rocks', 'wood', 'green', 'posts'].includes(p)) { console.error('no such part: ' + p); process.exit(1); }
try {
  fs.mkdirSync(WORK, { recursive: true }); await Promise.all(parts.map(p => p === 'posts' ? posts() : blender(p, p)));
  await Promise.all([blender('pack', 'pack').then(() => run('squeeze', process.execPath, [path.join(import.meta.dirname, '../lib/squeeze.mjs'), path.join(WORK, 'near.raw.pack'), path.resolve('public/assets/veg/near.pack')])), run('pictures', PYTHON, [path.join(HERE, 'pack.py')])]);
} catch (e) { console.error(e.message); process.exit(1); }
