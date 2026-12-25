// Makes a stage out of its recipe. docs/stages.md explains the whole.
//   npm run stage NAME                everything, three to four minutes for 2 km: plan, data, entry in the game, photo, test drive
//   npm run stage NAME plan           only looks at the recipe and draws a map, some seconds
//   npm run stage NAME STEP STEP …    only these steps, in this order
//   npm run stage NAME day            a light set of src/world/lights.ts, a minute and a half; needs the land and the forest of the last run in build/NAME
import fs from 'node:fs'; import path from 'node:path'; import { spawn } from 'node:child_process'; import { ROOT, buildOf, outOf, recipeOf } from './lib.mjs'; import { litFrom, madeFrom } from './entry.mjs'; import { LIGHTS } from '../../src/world/lights.ts';

const [id, ...asked] = process.argv.slice(2), HERE = import.meta.dirname, NODE = ['--experimental-strip-types', '--no-warnings'];
const STEPS = {
  plan: 'looks at the recipe, draws build/NAME/plan.png', terrain: 'the land with the road cut into it', scatter: 'forest, plants, stones', props: 'signs, posts, tape, timber', track: 'the road for the physics', logs: 'the logs of the stacks, pushed apart', roadmesh: 'the road as a mesh', land: 'the land as a mesh',
  meadow: 'the meadow of the summer, if the recipe has one', light: 'light of the closed sky and of the evening', sun: 'what the low sun reaches', entry: 'the entry in the game, src/world/made.ts', lines: 'the small drawing for the page of stages', photo: 'the picture behind the menu', check: 'the computer drives it in every car',
};
/** Every light set is a step too: sun and soft light. */
const SETS = Object.fromEntries(Object.entries(LIGHTS).map(([k, v]) => [k, `the light set ${v.name}: its sun and its soft light`]));
const die = t => { console.log(t); process.exit(1); };
if (!id || id.startsWith('-') || asked.some(q => !STEPS[q] && !SETS[q])) die(`npm run stage NAME [step …]      NAME = a file in stages/\n\nWithout steps everything is made. The steps:\n${Object.entries({ ...STEPS, ...SETS }).map(([k, v]) => `  ${k.padEnd(10)} ${v}`).join('\n')}`);
const R = await recipeOf(id).catch(e => die(e.message)), logs = path.join(buildOf(id), 'log'), T0 = Date.now(); fs.mkdirSync(logs, { recursive: true });

/** Runs one step in a process of its own. What it says goes to build/NAME/log/STEP.txt; of plan and check, and when something fails, also here. */
const run = (step, light = '') => new Promise((ok, no) => {
  const t0 = Date.now(), name = light ? `${light} ${step}` : step, file = path.join(logs, name.replace(' ', '_') + '.txt'), loud = step === 'plan' || step === 'check', args = step === 'check' ? [path.join(ROOT, 'test/made.test.ts'), id] : [path.join(HERE, step + '.mjs')], p = spawn(process.execPath, [...NODE, ...args], { cwd: ROOT, env: { ...process.env, STAGE: id, LIGHT_SET: light } }); let text = ''; const hear = d => { text += d; if (loud) process.stdout.write(d); }; p.stdout.on('data', hear); p.stderr.on('data', hear);
  p.on('error', no); p.on('close', code => { fs.writeFileSync(file, text); if (code) { if (!loud) console.log(text.split('\n').slice(-25).join('\n')); no(new Error(`${name} did not work, all it said: ${file}`)); } else { console.log(`${name.padEnd(10)} ${((Date.now() - t0) / 1000).toFixed(0).padStart(4)} s   ${light ? SETS[light] : STEPS[step]}`); ok(); } });
});
/** One after the other: each of them uses all processors. */
const set = async light => { await run('sun', light); await run('light', light); fs.writeFileSync(path.join(outOf(id), light, 'made.txt'), litFrom(R, light) + '\n'); };
const stamp = () => fs.writeFileSync(path.join(outOf(id), 'made.txt'), madeFrom(R) + '\n');
try {
  if (asked.length) { for (const q of asked) await (SETS[q] ? set(q) : run(q)); if (asked.some(q => q === 'props' || q === 'track') && !asked.includes('logs')) await run('logs'); if (R.meadow && asked.includes('scatter') && !asked.includes('meadow')) await run('meadow'); }
  else {
    // the mesh of the land is one long calculation, so everything on the way to the light runs beside it
    await run('plan'); await run('terrain'); await Promise.all([run('land'), (async () => { await run('scatter'); await run('props'); await run('track'); await run('logs'); await run('roadmesh'); })()]); await run('light'); await run('sun'); for (const q of R.lights ?? []) await set(q); if (R.meadow) await run('meadow'); stamp();
    if (!process.env.OUT_DIR) { await run('entry'); await run('lines'); await run('photo'); await run('check'); }
    const size = d => fs.readdirSync(d, { withFileTypes: true }).reduce((a, e) => a + (e.isDirectory() ? size(path.join(d, e.name)) : fs.statSync(path.join(d, e.name)).size), 0); console.log(`\n${R.name} is ready: ${((Date.now() - T0) / 1000).toFixed(0)} s, ${(size(outOf(id)) / 1e6).toFixed(0)} MB. In the game: ?stage=${id}, or the page Stage of the menu.`);
  }
} catch (e) { die('\n' + e.message); }
