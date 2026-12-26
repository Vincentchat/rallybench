/** Everything about having several stages, for whatever stands in src/world/stages.ts and made.ts: a new stage needs no change here, it is simply tested too.
 *
 *    node test/stages.test.ts            everything, a few seconds
 *    node test/stages.test.ts wish       only the parts whose names begin like that
 *
 *  Parts: data names files meadow progress wish.      In a real browser: tools/check_stages.mjs */
// @ts-nocheck – runs in Node, and the project does without the types of Node
import fs from 'node:fs'; import path from 'node:path';
import { FIRST, STAGES, forRace, inLight, isWide, linesOf, needs, ownerOf, stageOf } from '../src/world/stages.ts'; import { LIGHTS, LIGHT_ROWS, lightId, lightOf, lightRows, skyFiles, useful } from '../src/world/lights.ts'; import { season } from '../src/world/season.ts'; import { ROADS } from '../src/ui/roads.ts'; import { shotsOf, stopOf } from '../src/game/cameras.ts';
import { parsePack } from '../src/core/pack.ts'; import { Files } from '../src/app/files.ts'; import { FIRST_PLAN, Loading, NEXT_PLAN } from '../src/app/loading.ts'; import { Stager } from '../src/app/stager.ts'; import { LENGTH } from '../src/world/ends.ts';

const only = process.argv.slice(2), root = path.join(import.meta.dirname, '..'), assets = path.join(root, 'public/assets'), list = Object.values(STAGES), sleep = (ms: number) => new Promise(r => setTimeout(r, ms)); let bad = 0, count = 0;
const ok = (name: string, good: boolean, info: any = '') => { count++; if (!good) bad++; console.log(`${good ? '  ok  ' : ' FAIL '} ${name.padEnd(76)} ${info}`); };
const part = async (name: string, what: string, fn: () => void | Promise<void>) => { if (only.length && !only.some(o => name.startsWith(o))) return; console.log(`\n${name}: ${what}`); await fn(); };
const walk = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : e.name.startsWith('.') ? [] : [path.relative(assets, path.join(d, e.name)).replaceAll('\\', '/')]), here = walk(assets).filter(f => !/^manifest\.json$|\.(md|txt)$/.test(f));

// ------------------------------------------------------------------------------------------------------------------------
await part('data', 'every stage is complete', async () => {
  for (const [id, q] of Object.entries(STAGES)) {
    const need = ['track.pack', 'road.pack', 'land.pack', 'light.pack', 'ground_light.avif', 'scatter.pack', 'props.pack', ...(q.film ? ['run.pack'] : [])].map(f => q.dir + f), gone = need.filter(f => !here.includes(f)), L = q.length, inside = (s: number) => s >= 0 && s <= L;
    ok(`${q.name}: its files are there`, q.id === id && !gone.length && here.some(f => f.startsWith(q.sun)), gone.join(' ')); ok('  its photo is there', here.includes('ui/' + q.photo), q.photo);
    const wild = need.filter(f => ownerOf(f) !== q), idle = q.own.filter(k => !here.some(f => f.startsWith(k))); ok('  they belong to it, and every rule for that finds a file', !wild.length && !idle.length && ownerOf(q.sun + 'sun.pack') === q, [...wild, ...idle].join(' '));
    const m = parsePack(new Uint8Array(fs.readFileSync(path.join(assets, q.dir, 'track.pack'))), id).meta; ok('  its track knows whose it is and is as long as it says', stageOf(m.stage) === q && Math.abs(m.length - L) < .5, `${m.length} m`);
    const at = linesOf(q); ok('  start, splits and finish in order', at.every((s, i) => (q.laps ? s >= 0 && s <= q.start + q.laps * L : inside(s)) && (!i || s > at[i - 1])), at.map(s => s.toFixed(0)).join(' ')); if (q.laps) ok('  a circuit: every lap ends where it began', at.length === q.laps + 1 && at.every((s, i) => Math.abs(s - q.start - i * L) < 1e-6)); ok('  places for the menu, the test pictures and the fingerprint are on it', [q.menu.s, ...q.warm, ...q.probe.map(p => p[0]), q.probeArcade[0]].every(inside));
    for (const l of q.lights ?? []) {
      const d = inLight(q, l), set = ['sun.pack', 'volume.avif', 'ground.avif', 'light.pack'].map(f => d.sun + f), gone = set.filter(f => !here.includes(f)), M = gone.length ? null : parsePack(new Uint8Array(fs.readFileSync(path.join(assets, d.sun, 'sun.pack'))), l).meta, S = M?.suns[0];
      ok(`  its light set ${LIGHTS[l].name} is there and belongs to it`, !gone.length && set.every(f => ownerOf(f) === q), gone.join(' ')); ok('    baked for the sun that the game shows', S?.name === l && S.azimuth === LIGHTS[l].azimuth && S.elevation === LIGHTS[l].elevation && M.disc === LIGHTS[l].disc, S && `${S.azimuth}°, ${S.elevation}° high`);
      ok('    the same stage for times and tables, another one for whoever loads it', d !== q && d === inLight(d, l) && d.id === q.id && d.key === q.key && inLight(d, null) === q); if (q.width) ok('    built wide: races are driven on the same road, in the same light', forRace(d) === d && forRace(q) === q && isWide(d) && isWide(q)); else { const w = forRace(d), n = forRace(q); ok('    the wide road for races: again another one for whoever loads it, with the same files, and the way back', w !== d && n !== q && w === forRace(d) && w === forRace(w) && w.wide && w.light === l && w.id === q.id && w.sun === d.sun && inLight(w, w.light) === d && inLight(n, n.light) === q && !d.wide && !q.wide && needs(w, d.sun + 'sun.pack') && !needs(w, q.sun + 'sun.pack')); } ok('    it needs its own sun and not that of the evening', needs(d, d.sun + 'sun.pack') && !needs(d, q.sun + 'sun.pack') && !needs(q, d.sun + 'sun.pack') && needs(q, q.sun + 'sun.pack') && needs(d, q.dir + 'light.pack'));
    }
    ok('  a world that is mirrored at its ends only where the mirrors stand', !q.mirror || L === LENGTH);
    ok('  weather in the order of the road', Object.values(q.weather).every(c => c.length && c.every((p, i) => !i || p[0] >= c[i - 1][0])));
    const S = shotsOf(q); ok('  cameras for the replay from start to finish', S.length > 5 && S.every((x, i) => x.to > x.from && (!i || x.from <= S[i - 1].to)) && S[0].from <= q.start && S.at(-1).to >= q.finish - 60 && !!stopOf(q), `${S.length}, ${S[0].from} … ${S.at(-1).to} m`); ok('  the drawing of its road', ROADS[id]?.d.startsWith('M'));
  }
  const twice = (k: string) => list.length - new Set(list.map(q => q[k])).size; ok('no two have the same name, number, folder, photo or place for best times', !['id', 'name', 'no', 'dir', 'sun', 'photo', 'key'].some(twice)); ok('a light that a stage does not have is the evening, and so is nonsense', inLight(FIRST, 'moon') === FIRST && lightId('moon') === null && lightId('toString') === null && lightOf(null) === null); { const kinds = Object.fromEntries([...fs.readFileSync(path.join(root, 'src/render/wgsl/ambient.wgsl'), 'utf8').matchAll(/const ([A-Z]+) = (\d+)u;/g)].map(m => [m[1], +m[2]])), want: Record<string, string> = { birch_a: 'BIRCH', small_birch_b: 'BIRCH', shrub_c: 'BIRCH', rowan_a: 'ROWAN', sapling_a: 'ROWAN', blueberry_a: 'BLUEBERRY', lingonberry_c: 'LINGONBERRY', fern_d: 'FERN', bracken_a: 'FERN', grass_tall_a: 'GRASS', grass_short_d: 'GRASS', heather_b: 'HEATHER', sprout_3: 'SPROUT', leaf_a: 'FALLEN', leaf_00: 'FALLEN', leaf_back_14: 'FALLEN', leaves_d: 'FALLEN' }, wrong = Object.keys(want).filter(k => !kinds[want[k]] || season(k) !== kinds[want[k]]); ok('in summer every plant gets its own green', !wrong.length, wrong.join(' ')); ok('  spruces, pines, moss, stones and wood stay as they are', !['spruce_edge_a', 'young_spruce_b', 'pine_a', 'moss_a', 'moss_0', 'stick_b', 'spray_1', 'twig_0', 'stump_a', 'log_a', 'boulder_c', 'stone_a', 'root_plate_a'].some(season)); }
ok('every light fills its rows of the shader', [null, ...Object.values(LIGHTS)].every(q => { const r = lightRows(q); return r.length === 4 * LIGHT_ROWS && r.every(Number.isFinite); }));
  ok('whoever has not chosen gets the first one, and so does nonsense', stageOf(undefined) === FIRST && stageOf('moon') === FIRST && list[0] === FIRST);
});

await part('names', 'no other file knows a stage by its name', () => {
  const code = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? code(path.join(d, e.name)) : /\.(ts|wgsl|css)$/.test(e.name) ? [path.join(d, e.name)] : []), may = ['world/stages.ts', 'world/made.ts', 'world/cups.ts', 'ui/roads.ts'], who = new RegExp(`['"\`](${Object.keys(STAGES).join('|')})['"\`/]|\\b(${Object.keys(STAGES).map(k => k.toUpperCase()).join('|')})\\b`), found: string[] = [];
  for (const f of code(path.join(root, 'src'))) { const n = path.relative(path.join(root, 'src'), f).replaceAll('\\', '/'); if (may.includes(n)) continue; fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\/|(^|\s)\/\/.*$/gm, '').split('\n').forEach(l => { if (who.test(l)) found.push(`${n}: ${l.match(who)[0]}`); }); }
  ok(`apart from ${may.join(', ')}`, !found.length, found.join('  '));
});

// ------------------------------------------------------------------------------------------------------------------------
await part('files', 'only what the wanted stage needs comes over the network', async () => {
  // a small world: two shared files and three of every stage, sent in slices
  const size = 4000, names = ['car/a.pack', 'veg/b.pack', ...list.flatMap(q => ['track.pack', 'land.pack', 'light.pack'].map(f => q.dir + f))], asked: string[] = [], other = list.find(q => q !== FIRST) ?? FIRST; let slow = 0, broken = '';
  globalThis.fetch = async (url: string) => {
    const f = String(url).replace(/^assets\//, '').replace(/\?.*/, ''); if (f === 'manifest.json') return new Response(JSON.stringify({ part: 1 << 20, files: names.map(p => ({ path: p, bytes: size, hash: 'h' + p.length })) })); asked.push(f); if (broken && f.startsWith(broken)) return new Response('', { status: 404 });
    return new Response(new ReadableStream({ async start(c) { for (let k = 0; k < 4; k++) { if (slow) await sleep(slow); c.enqueue(new Uint8Array(size / 4).fill(k)); } c.close(); } }));
  };
  const make = async (made: any = null) => { asked.length = 0; const F = new Files('assets/'), told: number[] = []; F.onProgress = x => told.push(x); await F.init(made); return { F, told }; }, of = (q: any) => asked.filter(f => ownerOf(f) === q).length, shared = () => asked.filter(f => !ownerOf(f)).length, up = (l: number[]) => l.every((x, i) => !i || x >= l[i - 1]);
  { const { F, told } = await make(); F.want(FIRST); await sleep(60); ok('the first stage: its files and the shared ones', of(FIRST) === 3 && shared() === 2 && asked.length === 5, asked.join(' ')); ok('  the progress only grows and ends at 1', up(told) && told.at(-1) === 1, `${told.length} steps`); const a = await F.bytes('car/a.pack'), n = asked.length; ok('  whoever needs one gets the bytes that are here', a.length === size && a[size - 1] === 3 && n === 5);
    told.length = 0; F.want(other); await sleep(60); ok('another stage: only its own files', list.length < 2 || of(other) === 3 && shared() === 2 && asked.length === 8, asked.slice(5).join(' ')); ok('  the progress starts again', list.length < 2 || told[0] < .5 && up(told) && told.at(-1) === 1); }
  { const { F } = await make(); slow = 5; F.want(FIRST); await sleep(8); F.want(other); await sleep(120); slow = 0; const n = asked.length; ok('a change of mind while it loads: nothing is fetched twice', new Set(asked).size === n, `${n} requests`); await F.bytes(other.dir + 'land.pack'); ok('  and the new one is complete', asked.length === n); }
  const lit = list.find(q => q.lights?.length); if (lit) {
    const day = inLight(lit, lit.lights[0]), more = [lit.sun + 'sun.pack', day.sun + 'sun.pack', day.sun + 'light.pack']; names.push(...more); const { F } = await make(); F.want(day); await sleep(60); ok('a stage in another light: the files of that light, not the evening sun', asked.length === 7 && asked.includes(more[1]) && asked.includes(more[2]) && !asked.includes(more[0]), asked.slice(2).join(' '));
    F.want(lit); await sleep(60); ok('  back in the evening: only its sun is fetched', asked.length === 8 && asked[7] === more[0], asked.slice(7).join(' ')); names.length -= more.length;
    const real = lit.lights.find(l => skyFiles(lightOf(l)).length); if (real) {
      const sky = skyFiles(lightOf(real)), q = inLight(lit, real); ok('the photo of a real sky is there', sky.length === 2 && sky.every(f => here.includes(f)), sky.join(' ')); names.push(...sky); const { F } = await make(); F.want(lit); await sleep(60); ok('  nobody fetches it who does not see it', !asked.some(f => sky.includes(f)) && !useful(null, sky[0]) && useful(real, sky[0]) && useful(null, 'sky/sky.pack'), asked.join(' '));
      F.want(q); await sleep(60); ok('  whoever drives under it does', sky.every(f => asked.includes(f))); names.length -= sky.length;
    }
  }
  { const { F } = await make({ has: (p: string) => p === 'veg/b.pack' }); F.want(FIRST); await sleep(60); ok('a file whose picture was unpacked on an earlier visit is not fetched', !asked.includes('veg/b.pack') && asked.length === 4); }
  { const { F } = await make(); const e = await F.bytes('moon/track.pack').catch(String); ok('a file that is not in the list does not exist, nobody asks for it', /404/.test(e) && !asked.length); }
  { const { F } = await make(); F.want(FIRST); await sleep(60); broken = other.dir; F.want(other); await sleep(60); const e = await F.bytes(other.dir + 'track.pack').catch(String); broken = ''; const b = await F.bytes(other.dir + 'track.pack'); ok('a file that did not arrive can be asked for again', /404/.test(e) && b.length === size);
  const c = await F.bytes(other.dir + 'land.pack').catch(String); ok('  and so can the others that were fetched ahead with it', c.length === size && typeof c !== 'string', String(c).slice(0, 60)); }
});

await part('meadow', 'the plants of the summer', async () => {
  const read = async (f: string) => parsePack(new Uint8Array(fs.readFileSync(path.join(root, 'public/assets', f))), f), with_ = list.filter(q => q.meadow); ok('a stage has one', with_.length > 0); const plants = await read('meadow/plants.pack'), shapes = plants.meta.variants;
  const kinds = (flower: boolean) => new Set(Object.values(shapes).filter((m: any) => !!m.flower === flower).map((m: any) => m.kind)).size;
  ok('five grasses and clovers, eight flowers, each shape in five steps, the coarser the lighter', kinds(false) === 5 && kinds(true) === 8 && Object.values(shapes).every((m: any) => m.lods.length === 5 && m.lods.every((l: any, i: number) => l.tris > 0 && (!i || l.tris <= m.lods[i - 1].tris && l.until > m.lods[i - 1].until))));
  for (const q of with_) for (const l of [null, ...q.lights ?? []]) {
    const s = inLight(q, l), f = s.sun + 'meadow.pack', green = !!lightOf(l)?.green; if (!green) { ok(`${q.name}, ${l ?? 'evening'}: nothing of it is there, and nothing is fetched`, !here.includes(f) && !useful(l, 'meadow/plants.pack') && !useful(l, 'meadow/base.avif') && !list.some(o => o.lights?.some(m => lightOf(m)?.green && needs(s, o.dir + m + '/meadow.pack')))); continue; }
    const m = await read(f), own = await read(q.dir + 'scatter.pack'), n = own.shape('inst')[0], I = await m.bytes('inst'), W = new Uint32Array(I.buffer, I.byteOffset, I.byteLength / 4), H = await m.bytes('hide'); ok(`${q.name}, ${l}: it is there and is fetched`, needs(s, f) && ['plants.pack', 'base.avif', 'nrm.avif'].every(k => useful(l, 'meadow/' + k) && here.includes('meadow/' + k)));
    ok('  made for the plants that stand there now', m.meta.of === n && H.length === Math.ceil(n / 8), `${m.meta.of} of ${n}: npm run stage ${q.id} meadow`); ok('  its shapes are known, and one byte is enough for all', m.meta.variants.every((k: string) => shapes[k]) && own.meta.variants.length + m.meta.variants.length <= 256);
    let bad = 0; for (let i = 3; i < W.length; i += 4) if (W[i] >>> 24 >= m.meta.variants.length || !(W[i] >>> 8 & 255)) bad++; ok('  every plant has a shape and a size', !bad && m.meta.classes.reduce((a: number, c: any) => a + c.count, 0) === W.length / 4, `${bad} of ${W.length / 4}`);
    const grass = own.meta.classes.filter((c: any) => /^grass_/.test(c.name)), may = (i: number) => grass.some((c: any) => i >= c.first && i < c.first + c.count); let gone = 0, wrong = 0; for (let i = 0; i < n; i++) if (H[i >> 3] >> (i & 7) & 1) { gone++; if (!may(i)) wrong++; } ok('  only grass gives way to it', gone > 0 && !wrong, `${gone}, wrong ${wrong}`);
  }
});

await part('progress', 'one number for everything', async () => {
  for (const [name, plan] of [['a visit', FIRST_PLAN], ['another stage', NEXT_PLAN]]) {
    const told: number[] = [], words = new Set(), L = new Loading(plan, (x, step) => { told.push(x); words.add(step); }, () => '', () => true); let share = 0; for (const k of Object.keys(plan)) { await L.run(k, async () => { L.part(k, .5); L.arrived(share = Math.min(1, share + .4), 'car/x.pack'); }); }
    ok(`${name}: never backwards, and nearly at the end`, told.every((x, i) => !i || x >= told[i - 1]) && told.at(-1) > .98 && told.at(-1) < 1, `${told.length} steps, ${[...words].join(', ')}`);
  }
  const L = new Loading(NEXT_PLAN, () => {}); let e = ''; await L.run('stage', async () => { throw new Error('no'); }).catch(x => { e = String(x); }); ok('a job that fails says so', e === 'Error: no');
});

// ------------------------------------------------------------------------------------------------------------------------
await part('wish', 'which stage is shown: the last wish counts', async () => {
  // stages that arrive when the test says so
  const [A, B, C] = ['a', 'b', 'c'].map(id => ({ id })) as any[], make = (showing = 0) => {
    const log: string[] = [], way = new Map<any, any[]>(), living = new Set<number>(); let n = 0, S: any; const bring = (q: any) => { log.push('+' + q.id); return new Promise((yes, no) => { const all = way.get(q) ?? []; all.push({ come: () => { const id = ++n; living.add(id); yes({ stage: q, track: {}, set: { show() {}, free() { living.delete(id); log.push('-' + q.id); } } }); }, fail: () => no(new Error('no ' + q.id)) }); way.set(q, all); }); };
    S = new Stager(bring, async l => { log.push('!' + l.stage.id); if (showing) await sleep(showing); }); return { S, log, living, come: async (q: any) => { way.get(q)!.shift().come(); await sleep(1); }, fail: async (q: any) => { way.get(q)!.shift().fail(); await sleep(1); } };
  };
  { const t = make(), p = t.S.want(A); await t.come(A); await p; ok('one wish', t.S.shown.stage === A && t.log.join(' ') === '+a !a'); const q = t.S.want(B); await sleep(1); ok('  the old one is shown until the new one is here', t.S.shown.stage === A && t.living.size === 1); await t.come(B); await q; ok('  then it gives its memory back', t.S.shown.stage === B && t.log.join(' ') === '+a !a +b !b -a' && t.living.size === 1, t.log.join(' ')); await t.S.want(B); ok('  the same once more: nothing happens', t.log.length === 5); }
  { const t = make(), p = t.S.want(A); t.S.want(B); const q = t.S.want(C); await sleep(1); await t.come(A); await t.come(C); await Promise.all([p, q]); ok('three wishes at once: only the last one is shown', t.S.shown.stage === C && !t.log.includes('!a') && !t.log.includes('!b'), t.log.join(' ')); ok('  what came for nothing is thrown away', t.living.size === 1); }
  { const t = make(), p = t.S.want(A); await sleep(1); t.S.want(B); await sleep(1); t.S.want(A); await sleep(1); await t.come(A); await p; await t.come(B); ok('there and back while it loads: it is not brought twice', t.S.shown.stage === A && t.log.filter(x => x === '+a').length === 1 && t.living.size === 1, t.log.join(' ')); }
  { const t = make(); const p = t.S.want(A); await t.come(A); await p; const q = t.S.want(B); await sleep(1); await t.S.want(A); await q; ok('back to the one that is shown: at once', t.S.shown.stage === A); await t.come(B); ok('  and the other one is thrown away when it comes', t.living.size === 1 && t.log.at(-1) === '-b'); }
  { const t = make(); const p = t.S.want(A); await t.come(A); await p; let e = ''; const q = t.S.want(B).catch(x => { e = String(x); }); await sleep(1); await t.fail(B); await q; ok('one that cannot be brought: the one before stays', e === 'Error: no b' && t.S.shown.stage === A && t.S.wanted === A); const r = t.S.want(B); await sleep(1); await t.come(B); await r; ok('  and the next try works', t.S.shown.stage === B && t.living.size === 1); }
  { const t = make(); const p = t.S.want(A); await sleep(1); const q = t.S.want(B); await sleep(1); await t.fail(A); await t.come(B); await Promise.all([p, q]); ok('one that nobody wants any more may fail', t.S.shown.stage === B); }
  { const t = make(20); const p = t.S.want(A); await sleep(1); await t.come(A); t.S.want(B); await sleep(30); await t.come(B); await p; ok('a wish while the other one is being shown', t.S.shown.stage === B && t.living.size === 1, t.log.join(' ')); }
  // anything in any order: at the end the last wish is shown and nothing is left over
  let seed = 7, wrong = 0; const rnd = (n: number) => (seed = seed * 48271 % 2147483647) % n; for (let run = 0; run < 60; run++) { const way: any[] = [], living = new Set(); let last: any = null, fails = 0; const S = new Stager(q => new Promise((yes, no) => way.push(() => { if (rnd(6) === 0) { fails++; no(new Error('x')); } else { const k = {}; living.add(k); yes({ stage: q, track: {}, set: { show() {}, free() { living.delete(k); } } } as any); } })), async () => { if (rnd(2)) await sleep(0); }); for (let k = 0; k < 14; k++) { if (rnd(2) || !way.length) { last = [A, B, C][rnd(3)]; S.want(last).catch(() => {}); } else way.splice(rnd(way.length), 1)[0](); if (rnd(3)) await sleep(0); } S.want(last).catch(() => {}); for (let k = 0; k < 40; k++) { while (way.length) way.shift()(); await sleep(0); if (S.shown?.stage !== last && !way.length) S.want(last).catch(() => {}); if (S.shown?.stage === last && !way.length && k > 3) break; } if (S.shown?.stage !== last || living.size !== 1) wrong++; } ok('sixty wild players: the last wish is shown, nothing is left over', !wrong, wrong || '');
});

console.log(`\n${bad ? `${bad} of ${count} wrong` : `all ${count} in order`}`); process.exit(bad ? 1 : 0);
