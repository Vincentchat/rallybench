/** Rooms with a referee over a real server: the door for eight (tools/eight.ts), the threads that drive the races (tools/referees.ts), the line of a page (src/net/wire.ts). What the race itself does on bad lines: referee.test.ts.
 *
 *    node test/eight.test.ts            node test/eight.test.ts race       only the parts whose names begin like that
 *
 *  Parts: seats limits door held race */
// @ts-nocheck – runs in Node, and the project does without the types of Node
import http from 'node:http'; import path from 'node:path'; import { Writable } from 'node:stream';
import { Game } from '../src/game/game.ts';
import { Player } from '../src/net/player.ts';
import { keyOf, roadOf, choiceOf } from '../src/net/room.ts';
import { Wire } from '../src/net/wire.ts';
import { DEFAULT_SETTINGS } from '../src/types.ts';
import { Eight } from '../tools/eight.ts'; import { Rooms } from '../tools/rooms.ts'; import { Socket } from '../tools/sockets.ts'; import { newCode } from '../src/net/code.ts';
import { wideTrack } from './race.track.ts';
import { ARCADE_STYLES, keys } from './physics.drivers.ts';
import { Plan, WILD } from '../src/physics/ai.ts';

const only = process.argv.slice(2); let bad = 0, count = 0; const ok = (what: string, good: boolean, more: unknown = '') => { count++; if (!good) bad++; console.log(`${good ? ' ok ' : 'BAD '} ${what}${more === '' ? '' : '   ' + (typeof more === 'string' ? more : JSON.stringify(more)).slice(0, 400)}`); }, part = async (name: string, f: () => Promise<void>) => { if (only.length && !only.some(o => name.startsWith(o))) return; console.log(`\n${name}`); await f(); };
const wait = (ms: number) => new Promise(r => setTimeout(r, ms)), until = async (f: () => unknown, ms = 4000) => { for (const t = performance.now(); !f() && performance.now() - t < ms;) await wait(5); return !!f(); }, key = (n: number) => String(n).padStart(16, '0');
const rooms = new Rooms(null, null, path.join(import.meta.dirname, '../public')), s = http.createServer((_, r) => r.end('page')); let from = 'home'; s.on('upgrade', (q, a, h) => rooms.enter(q, a, h, from)); await new Promise<void>(r => s.listen(0, '127.0.0.1', () => r())); const at = `ws://127.0.0.1:${s.address().port}/api/race`;
/** A page that only listens. */
const page = async (code: string, k: number, name = 'P' + k) => { const q: any = { got: [], bytes: [], states: [], cuts: 0, fresh: null, k }; q.w = new Wire(at, code, key(k), { state: s => { q.states.push(s); }, linked: (line, seat, fresh) => { q.fresh = fresh; line.sure({ k: 'me', name }); }, cut: () => { q.cuts++; }, heard: a => { q.bytes.push(a); }, told: o => { q.got.push(o); if (o.k === 'room') q.room = o; } }); q.w.is(name, true); await until(() => q.w.state === 'seated' || q.w.state === 'full'); return q; };

await part('seats', async () => {
  const P = []; for (let k = 0; k < 8; k++) P.push(await page('EKGHT2', k)); ok('eight people get eight seats', P.map(p => p.w.seat).join() === '0,1,2,3,4,5,6,7' && P[0].fresh && !P[1].fresh, P.map(p => p.w.seat)); ok('each has two lines', await until(() => P.every(p => p.w.kind === 'twin')));
  ok('all hear who is there, and who may choose', await until(() => P.every(p => p.room?.seats.length === 8 && p.room.host === 0 && p.room.seats[7].name === 'P7')), P[3].room); const ninth = await page('EKGHT2', 8); ok('the ninth one waits in line and knows who is inside', ninth.w.state === 'full' && ninth.w.full.names.length === 8 && ninth.w.full.ahead === 0 && await until(() => P[2].w.waiting === 1), ninth.w.full);
  P[0].w.sure({ k: 'me', c: { stage: 'elgring', bots: 3, contact: 'off' } }); ok('the first one chooses for all', await until(() => P.every(p => p.room.c.stage === 'elgring' && p.room.c.bots === 3 && p.room.c.contact === 'off'))); P[1].w.sure({ k: 'me', c: { stage: 'climb' } }); await wait(60); ok('nobody else can', P[4].room.c.stage === 'elgring');
  rooms.eight.bye('EKGHT2', key(0)); P[0].w.dispose(); ok('he says goodbye: the one in line gets the seat, the next one may choose', await until(() => ninth.w.seat === 0 && P[5].room.host === 1), [ninth.w.seat, P[5].room?.host]);
  // the line is cut, and comes again by itself
  const p = P[3], r = rooms.eight.rooms.get('EKGHT2'); r.seats[3].S.stream.destroy(); ok('a line that is cut comes back by itself, on the same seat', await until(() => p.cuts === 1 && p.w.seat === 3 && p.w.kind === 'twin'), [p.cuts, p.w.seat, p.states]); r.seats[4].twin.stream.destroy(); ok('so does the second line alone, without losing the seat', await until(() => P[4].w.kind !== 'twin') && await until(() => P[4].w.kind === 'twin') && P[4].cuts === 0);
  // closed and opened again with the same key: the same seat, although the server knows nothing yet
  const again = await page('EKGHT2', 5); ok('whoever comes with the key of a seat gets it, the old page gives up', again.w.seat === 5 && await until(() => P[5].w.state === 'away'), [again.w.seat, P[5].w.state]);
  const held = Eight.times.short; Eight.times.short = 700; P[6].w.dispose(); ok('the seat of somebody who is cut off is kept', await until(() => ninth.room.seats.find(q => q.id === 6)?.state === 'away'), ninth.room); ok('and free after a while', await until(() => ninth.room.seats.length === 7, 4000), ninth.room.seats.length); Eight.times.short = held;
  for (const q of [...P, ninth, again]) { rooms.bye(`/api/race?seats=8&room=EKGHT2&key=${key(q.k)}`); q.w.dispose(); } ok('an empty room is forgotten, and so are the lines', await until(() => rooms.eight.rooms.size === 0 && rooms.from.size === 0), [rooms.eight.rooms.size, rooms.from.size]);
});

await part('limits', async () => {
  const raw = (q: string) => new Promise<any>(r => { const w = new WebSocket(`${at}?${q}`), o: any = { w, code: 0, got: [] }; w.binaryType = 'arraybuffer'; w.onmessage = e => o.got.push(e.data); w.onclose = e => { o.code = e.code; r(o); }; w.onerror = () => {}; w.onopen = () => setTimeout(() => r(o), 40); });
  ok('without a key nobody gets in', (await raw('room=EKGHT3&seats=8')).code === 4003); ok('nor with a second line alone', (await raw(`room=EKGHT3&seats=8&twin=1&key=${key(1)}`)).code === 4003); ok('nothing is left of them', rooms.eight.rooms.size === 0 && rooms.from.size === 0);
  const a = await page('EKGHT3', 1), b = await page('EKGHT3', 2), c = await raw(`room=EKGHT3&seats=8&key=${key(3)}`); for (const t of ['', '{', '[]', '"x"', '{"k":"me","c":{"stage":{}},"name":{},"far":"x","board":1e99}', '{"k":"go"}', '!{', '!{"k":"me","name":7}']) c.w.send(t); for (const n of [0, 1, 2, 3, 7, 40, 580, 4000]) c.w.send(new Uint8Array(n).fill(n)); await until(() => b.room?.seats.length === 3); await wait(150); ok('nonsense does no harm', c.code === 0 && a.w.state === 'seated' && b.room.seats.length === 3 && rooms.eight.referees.crew.length === 1, [c.code, b.room.seats.length]);
  for (let k = 0; k < 900; k++) c.w.send('x'); ok('who talks without end is cut off, the others are not', await until(() => c.code === 4004) && a.w.state === 'seated' && b.cuts === 0, c.code);
  // the thread dies: everybody comes back into a new room
  rooms.eight.referees.crew[0].w.terminate(); ok('the thread of the race dies: all are cut, and come back into a new room', await until(() => a.cuts === 1 && b.cuts === 1) && await until(() => a.w.state === 'seated' && b.w.state === 'seated' && a.room.seats.length === 2 && b.room.seats.length === 2, 6000), [a.states, b.states]);
  for (const q of [a, b]) { rooms.bye(`/api/race?seats=8&room=EKGHT3&key=${key(q.k)}`); q.w.dispose(); } await until(() => rooms.eight.rooms.size === 0);
});

await part('door', async () => {                                                        // made-up lines, no network and no race: who gets in, who is thrown out, what a stranger can do to the memory
  const world = () => { const R: any = new Rooms(null, null, 'nowhere'); R.eight.referees = { most: 2, open: () => ({ say() {}, close() {} }), close() {} }; return R; }; let n = 100;
  const come = (R: any, address: string, code: string, k = key(++n), more = '') => { const got: Buffer[] = [], S: any = new Writable({ write(b, _e, done) { got.push(b); done(); } }); S.setNoDelay = S.setTimeout = () => {}; R.enter({ method: 'GET', url: `/api/race?room=${code}&key=${k}&seats=8${more}`, headers: { upgrade: 'websocket', 'sec-websocket-key': 'AAAAAAAAAAAAAAAAAAAAAA==', 'sec-websocket-version': '13' } }, S, null, address); return { S, k, text: () => Buffer.concat(got).toString('latin1').split('\r\n\r\n')[1] ?? '' }; };
  { const R = world(), L: any[] = []; let k = 0; for (; k < 60; k++) { const code = newCode(), c = come(R, 'one', code); if (/busy/.test(c.text())) break; c.S.emit('close'); L.push([code, c.k]); } ok('one address cannot take room after room by leaving them', k === 24, `${k} rooms`); ok('others still get in', !/busy/.test(come(R, 'two', newCode()).text())); for (const [code, k] of L) R.eight.bye(code, k); ok('its lines are free again with the seats', R.from.size === 1 && R.eight.rooms.size === 1, [R.from.size, R.eight.rooms.size]);
    for (k = 1; k < 99; k++) if (/busy/.test(come(R, 'n' + k, newCode()).text())) break; ok('no more rooms than the threads can carry', k === 2 * Eight.each, `${k} rooms on 2 threads`); R.eight.close(); }
  { const R = world(), code = newCode(), P = [...Array(8)].map((_, i) => come(R, 'a' + i, code)), r = R.eight.rooms.get(code); r.seats.forEach((s: any, i: number) => { if (i > 0) s.hid = Date.now() - 30e3; }); const w = come(R, 'b', code, key(++n), '&wait=1'); ok('one waits in line, seven look at something else: only one of them has to go', P.filter(p => /away/.test(p.text())).length === 1 && r.seats.every(Boolean) && /"seat"/.test(w.text()), P.filter(p => /away/.test(p.text())).length); R.eight.close(); }
  const deaf = () => { const S: any = new Writable({ write() { /* nobody ever reads */ } }); S.setNoDelay = S.setTimeout = () => {}; const q: any = { S, got: 0, closed: 0, s: new Socket(S, null, 16384) }; q.s.onclose = () => { q.closed++; }; q.s.onmessage = () => { q.got++; }; return q; }, frame = (first: number, n: number) => Buffer.concat([Buffer.from([first, 0x80 | n, 0, 0, 0, 0]), Buffer.alloc(n, 65)]);
  { const q = deaf(); q.S.emit('data', frame(0x01, 5)); for (let k = 0; k < 20; k++) q.S.emit('data', frame(0x00, 5)); q.S.emit('data', frame(0x80, 5)); ok('a message in some pieces arrives', q.got === 1 && !q.closed); q.S.emit('data', frame(0x02, 0)); for (let k = 0; k < 500 && !q.closed; k++) q.S.emit('data', frame(0x00, 0)); ok('one in endless empty pieces does not', q.closed === 1 && q.got === 1 && q.s.parts.length === 0); }
  { const q = deaf(); let k = 0; for (; k < 5000 && !q.closed; k++) q.S.emit('data', frame(0x89, 125)); ok('who asks for signs of life and never listens is cut off', q.closed === 1 && k < 1000, `after ${k}`); }
});

/** Whole pages without a picture in one room: the game, the race, the line; the pictures come 60 times a second in real time. */
const people = async (code: string, choice: object) => {
  const T = await wideTrack('valley'), C = choiceOf(choice), road = keyOf(roadOf(C)), all: any[] = [];
  const drive = (k: number, pace: number) => {
    const g: any = new Game(T, null, { ...DEFAULT_SETTINGS, driving: 'arcade', exitBoost: false }), me = new Player(g), q: any = { k, g, me, room: null, fixes: [] }, i = keys(g.body, new Plan(T, WILD), { ...ARCADE_STYLES.find(x => x.name === 'arcade, pad')!, pace }); g.counts = false; me.onFix = m => { if (me.state === 'race') q.fixes.push(m); };
    g.input.poll = () => { const I = g.input; I.actions.clear(); I.analogSteer = I.analogPedals = true; const d = i(); Object.assign(I.drive, { steer: d.steer, throttle: d.throttle, brake: d.brake, handbrake: d.handbrake }); };
    q.hello = () => q.w.sure({ k: 'me', name: 'Page ' + k, driving: 'arcade', at: road, far: 1, board: me.board }); q.w = new Wire(at, code, key(k), { state() {}, linked: line => { me.linked(line); q.hello(); }, cut: () => me.cut(), heard: a => me.heard(a), told: o => { if (o.k === 'room') q.room = o; else me.told(o); } }); all.push(q); return q;
  };
  let last = performance.now(); const clock = setInterval(() => { const t = performance.now(), dt = Math.min(.1, (t - last) / 1000); last = t; for (const q of all) if (q.on !== false) q.me.update(dt); }, 15); return { C, all, drive, end: () => { clearInterval(clock); for (const q of all) q.w.dispose(); } };
};

await part('held', async () => {                                                        // the thread gets no time for a moment, because the computer is busy: what the players have sent meanwhile must not count as too late. Without contact, so that nothing else can move a car
  const { C, drive, end } = await people('EKGHT5', { stage: 'valley', contact: 'off', bots: 0 }), A = drive(1, .95), B = drive(2, .9); await until(() => A.room && B.room?.seats.length === 2); A.w.sure({ k: 'me', c: C }); await until(() => B.room.c.contact === 'off' && B.room.seats.every(q => q.state === 'here')); A.w.sure({ k: 'me', ready: true }); B.w.sure({ k: 'me', ready: true }); ok('two race', await until(() => A.me.state === 'race' && B.me.state === 'race', 3000) && await until(() => A.g.time > 11, 15000), [A.me.state, B.me.state]);
  for (const ms of [250, 500, 900, 700, 900]) { const a = A.fixes.length, b = B.fixes.length; rooms.eight.rooms.get('EKGHT5').inside.say('hold', 0, ms); await wait(ms + 900); const far = Math.max(0, ...A.fixes.slice(a), ...B.fixes.slice(b)); ok(`the referee gets no time for ${ms} ms: nobody is moved`, far < .1 && !A.me.foes[0].guest && !B.me.foes[0].guest, `${(100 * far).toFixed(1)} cm, ahead by ${A.me.lead.toFixed(0)} and ${B.me.lead.toFixed(0)} ms`); }
  end(); for (const k of [1, 2]) rooms.bye(`/api/race?seats=8&room=EKGHT5&key=${key(k)}`); await until(() => rooms.eight.rooms.size === 0);
});

await part('race', async () => {
  const { C, all, drive, end } = await people('EKGHT4', { stage: 'valley', contact: 'on', bots: 2 }), A = drive(1, .95), B = drive(2, .9); await until(() => A.room && B.room?.seats.length === 2); A.w.sure({ k: 'me', c: C }); await until(() => B.room.c.bots === 2 && B.room.seats.every(q => q.state === 'here')); ok('both sit in the room and show the stage', B.room.seats.every(q => q.state === 'here'), B.room);
  A.w.sure({ k: 'me', ready: true }); B.w.sure({ k: 'me', ready: true }); ok('both are ready: it begins', await until(() => A.me.state === 'race' && B.me.state === 'race', 3000), [A.me.state, B.me.state]); ok('with two computer drivers', A.me.foes.length === 3 && A.me.foes.filter(f => f.bot).length === 2, A.me.foes.map(f => f.name)); ok('the door knows that a race runs', await until(() => rooms.eight.races === 1));
  await until(() => A.g.time > 11, 15000); const where = (q, id) => q === all.find(x => x.me.you === id) ? q.g.body.pos : q.me.foes.find(f => f.id === id)?.rival.body.pos, off = [0, 1, 2, 3].map(id => { const a = where(A, id), b = where(B, id); return a && b ? Math.hypot(a[0] - b[0], a[1] - b[1]) : 99; });
  ok('all four drive, and both pages see them at the same place', A.g.body.speed > 10 && B.g.body.speed > 10 && off.every(x => x < 3), off.map(x => x.toFixed(2) + ' m').join(', ')); ok('next to nothing to correct', A.fixes.filter(m => m > .1).length + B.fixes.filter(m => m > .1).length < 4, `${A.fixes.length + B.fixes.length} corrections, worst ${(100 * Math.max(0, ...A.fixes, ...B.fixes)).toFixed(1)} cm; ahead of the referee by ${A.me.lead.toFixed(0)} ms`);
  // he closes his page, and opens it again
  const s0 = B.g.body.s, id = B.me.you; B.on = false; B.me.cut(); B.w.dispose(); ok('one closes his page: the other one still sees him drive', await until(() => A.me.foes.find(f => f.id === id)?.guest === true, 4000)); await wait(1000); const C2 = drive(2, .9); ok('he opens it again, and has his car where it is now', await until(() => C2.me.state === 'race' && C2.g.body.s > s0 + 20 && C2.me.foes.length === 3, 6000), `${s0.toFixed(0)} m, then ${C2.g.body.s.toFixed(0)} m`); await wait(1500); const seen = A.me.foes.find(f => f.id === id); ok('it is his again', seen.guest === false && Math.hypot(seen.rival.body.pos[0] - C2.g.body.pos[0], seen.rival.body.pos[1] - C2.g.body.pos[1]) < 3, `${Math.hypot(seen.rival.body.pos[0] - C2.g.body.pos[0], seen.rival.body.pos[1] - C2.g.body.pos[1]).toFixed(2)} m`);
  end();
});

rooms.close(); s.close(); console.log(`\n${count - bad} of ${count} fine`); process.exit(bad ? 1 : 0);
