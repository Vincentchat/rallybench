// Runs every test that needs no browser (test/*.test.ts), several at the same time, and says in one line each how it went.
//   node tools/tests.mjs                 everything
//   node tools/tests.mjs duel race       only the files whose names begin like that
//   node tools/tests.mjs at=4 out=DIR    so many at once (6); keep what each of them has said in DIR
//   node tools/tests.mjs types=1         and the compiler beside them (npm run typecheck)
// Slow files are split into parts that do not need each other. A part that is not named here runs with "the rest", so none is ever forgotten.
import fs from 'node:fs'; import path from 'node:path'; import { spawn } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), args = process.argv.slice(2), opt = Object.fromEntries(args.filter(a => a.includes('=')).map(a => a.split('='))), only = args.filter(a => !a.includes('=')), at = +(opt.at ?? 6), t0 = performance.now();
/** Which parts of a file run together. */
const SPLIT = {
  duel: [['drive'], ['hits'], ['cars', 'same'], ['agree', 'gaps']],
  field: [['copies', 'hits'], ['road', 'places'], ['people'], ['valley', 'climb', 'granlia'], ['crowd-1'], ['crowd-2'], ['crowd-3'], ['crowd-4'], ['crowd-valley', 'levels'], ['crowd-climb'], ['crowd-granlia']],
  referee: [['alone'], ['far', 'drive'], ['hits60'], ['hits120'], ['hits200'], ['hard60'], ['hard120'], ['hard200'], ['bots'], ['back'], ['late', 'hole'], ['left'], ['stall', 'after']],
  eight: [['race']],
};
/** Parts that only print something for the docs. */
const PRINTS = ['table'];
/** These measure how much time something needs: when they fail among the others they are asked once more, alone, and that answer counts. Both are printed. */
const TIMED = ['bangs', 'voice', 'leaks', 'crash', 'eight race', 'rooms'];
/** Seconds that a run has needed, the longest first: so nobody waits for a long one at the end. Only the order depends on it. */
const LONG = { arcade: 84, crash: 64, made: 37, duel: 36, body: 35, handling: 31, 'duel agree gaps': 31, physics: 30, climb: 27, bangs: 25, 'duel drive': 22, 'duel hits': 19, 'duel cars same': 18, rooms: 17, damage: 15, scores: 13, stages: 11 };

const runs = opt.types ? [{ name: 'typecheck', long: 100, call: [path.join('node_modules', 'typescript', 'bin', 'tsc'), '--noEmit'] }] : []; for (const f of fs.readdirSync(path.join(root, 'test')).filter(f => f.endsWith('.test.ts')).sort()) {
  const name = f.slice(0, -8); if (only.length && !only.some(o => name.startsWith(o))) continue; if (!SPLIT[name]) { runs.push({ name, file: f, parts: [] }); continue; }
  const all = [...fs.readFileSync(path.join(root, 'test', f), 'utf8').matchAll(/^\s*await part\('([^']+)'/gm)].map(m => m[1]), named = SPLIT[name].flat(), rest = all.filter(p => !named.includes(p) && !PRINTS.includes(p)); for (const p of named) if (!all.includes(p)) { console.log(`WRONG ${f} has no part "${p}"`); process.exitCode = 1; }
  for (const parts of SPLIT[name]) runs.push({ name: `${name} ${parts.join(' ')}`, file: f, parts }); if (rest.length) runs.push({ name: `${name} (${rest.join(' ')})`, file: f, parts: rest, long: LONG[name] });
}
const one = r => new Promise(done => {
  const t = performance.now(), c = spawn(process.execPath, r.call ?? [path.join('test', r.file), ...r.parts], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, NODE_OPTIONS: r.call ? '' : '--experimental-strip-types --no-warnings' } }); let text = ''; c.stdout.on('data', d => { text += d; }); c.stderr.on('data', d => { text += d; });
  c.on('close', code => { const L = text.split(/\r?\n/), good = L.filter(l => /^\s*ok\s/.test(l)).length, bad = L.filter(l => /^\s*(FAIL|WRONG|BAD)\s/.test(l)); if (opt.out) { fs.mkdirSync(opt.out, { recursive: true }); fs.writeFileSync(path.join(opt.out, r.name.replace(/[^\w]+/g, '_') + '.txt'), text); } done({ r, code, good, bad, tail: L.filter(Boolean).slice(-6), sec: (performance.now() - t) / 1000 }); });
});
let good = 0, bad = 0, files = 0; const again = [];
const say = q => { const { r, code, bad: B, sec } = q, fine = code === 0 && !B.length; console.log(`${fine ? 'ok   ' : 'WRONG'} ${r.name.padEnd(44)} ${String(q.good).padStart(4)} checks ${sec.toFixed(1).padStart(6)} s`); if (fine) return; for (const l of B) console.log('        ' + l.trim().slice(0, 400)); if (!B.length) for (const l of q.tail) console.log('        ' + l.slice(0, 400)); };
const count = q => { files++; good += q.good; if (q.code !== 0 || q.bad.length) bad += Math.max(1, q.bad.length); };
const order = r => r.long ?? LONG[r.name] ?? 0, list = runs.sort((a, b) => order(b) - order(a)); let k = 0; await Promise.all(Array.from({ length: at }, async () => { while (k < list.length) { const r = list[k++], q = await one(r); say(q); if ((q.code !== 0 || q.bad.length) && TIMED.includes(r.name)) again.push(r); else count(q); } }));
for (const r of again) { console.log(`      ${r.name} once more, alone:`); const q = await one(r); say(q); count(q); }
console.log(`\n${bad ? `${bad} BAD of ${good + bad}` : `all ${good} checks fine`} in ${files} runs, ${((performance.now() - t0) / 1000).toFixed(0)} s`); if (bad) process.exitCode = 1;
