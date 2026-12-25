/** What is agreed upon in a room before an online race, and what an address may say in a release: nothing that comes from outside may bring the page into a state that does not exist. No browser: node --experimental-strip-types --no-warnings test/room.test.ts */
import { forPlayers } from '../src/app/params.ts';
import { newCode } from '../src/net/code.ts';
import { FIRST_CHOICE, choiceOf, keyOf, roadOf, type Choice } from '../src/net/room.ts';
import { STAGES, inLight, isWide, stageOf } from '../src/world/stages.ts';
declare const process: { exit(code: number): never };
let bad = 0; const ok = (what: string, good: boolean, more: unknown = '') => { if (!good) bad++; console.log(good ? 'ok   ' : 'WRONG', what, typeof more === 'string' ? more : JSON.stringify(more)); }, same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

// ---- what the host has chosen
const was: Choice = { stage: 'granlia', light: 'day', sky: 'clear', contact: 'off', bots: 5, level: 'hard' };
ok('a choice arrives as it was sent', same(choiceOf(JSON.parse(JSON.stringify(was))), was), choiceOf(was)); ok('nothing at all: the first stage as it is', same(choiceOf(undefined), FIRST_CHOICE)); ok('only one thing changes, the rest stays', same(choiceOf({ level: 'easy' }, was), { ...was, level: 'easy' }));
const junk: unknown[] = [null, 7, 'granlia', [], { stage: 'moon' }, { stage: '__proto__' }, { stage: 'constructor' }, { stage: { toString: () => 'climb' } }, { sky: 'toString', level: 'hasOwnProperty' }, { bots: 8 }, { bots: -1 }, { bots: 1.5 }, { bots: '3' }, { bots: NaN }, { bots: Infinity }, { level: 'god' }, { sky: 3 }];
ok('nonsense changes nothing', junk.every(x => same(choiceOf(x, was), was)), junk.filter(x => !same(choiceOf(x, was), was))); ok('a word for contact that nobody knows is Auto', choiceOf({ contact: 'maybe' }, was).contact === 'auto');
ok('a light that the stage does not have: the evening', Object.values(STAGES).every(q => choiceOf({ stage: q.id, light: 'moonlight' }).light === null)); ok('null is the evening, nothing is no change', choiceOf({ light: null }, was).light === null && choiceOf({}, was).light === 'day');
ok('to a stage without this light: its evening', Object.values(STAGES).every(q => { const c = choiceOf({ stage: q.id }, was); return c.light === (inLight(q, 'day').light ?? null); }));

// ---- the road for it
const all = Object.keys(STAGES).flatMap(stage => [null, 'day' as const].map(light => choiceOf({ stage, light }))); ok('every road of a room has room for several cars', all.every(c => isWide(roadOf(c)))); ok('the same choice is the same road, so it is not loaded twice', all.every(c => roadOf(c) === roadOf({ ...c, sky: 'clear', contact: 'on', bots: 3 })));
ok('the same road has the same name on both pages, another one another name', new Set(all.map(c => keyOf(roadOf(c)))).size === new Set(all.map(roadOf)).size, [...new Set(all.map(c => keyOf(roadOf(c))))].join(', ')); ok('it is the stage that was chosen', all.every(c => roadOf(c).id === c.stage && stageOf(c.stage).name.length > 0));

// ---- the address in a release
const code = newCode(); ok('a release listens to a room with a valid code', forPlayers(`?race=${code}`) === `?race=${code}` && forPlayers('?race=ab-c%20234') === '?race=ABC234'); ok('… and to no other', ['?race=', '?race', '?race=ABC', '?race=ABC10O', '?race=ABC2345', '?race=test', '?race=<b>'].every(s => forPlayers(s) === ''), forPlayers('?race=ABC10O'));
ok('nothing for tests gets through', forPlayers(`?drive=ultra&quality=low&s=300&auto=1&test=1&stats=1&cam=chase&contact=off&way=served&no=props&dmg=front:12&race=${code}`) === `?race=${code}`); ok('stage and light as before', forPlayers('?stage=climb&light=day') === '?stage=climb&light=day' && forPlayers('?light=day') === '' && forPlayers('') === ''); ok('a link of a room has all three', forPlayers(`?race=${code}&stage=elgring&light=day`) === `?race=${code}&stage=elgring&light=day`);
console.log(bad ? `${bad} WRONG` : 'all fine'); if (bad) process.exit(1);
