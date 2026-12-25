/** What a player and the referee of an online race (referee.ts, player.ts) say to each other many times a second, as bytes. Everything here may get lost, come late or twice; what must arrive goes another way, as text.
 *
 * Up: what the player does with wheel, pedals and buttons, every change with the step at which it counts. A message repeats the last ten changes, so one that is lost does no harm. 16 bytes, and 8 for each change.
 * Down: the whole state of one car, as in the race for two (game/rival.ts), without the numbers that are zero: the parts of the other drivers' cars that this one does not have.
 * Several of these may travel together (bundle). The first byte says what it is. 0: a row of numbers with 32 bits, the questions about the time (game/clock.ts). Nothing that comes from outside is believed: what makes no sense is null. */
import { DRIVINGS, type DriveInput } from '../types.ts';
import type { DriverMode } from '../physics/driver.ts';
import type { Change } from '../game/field.ts';
import type { Racer } from '../game/racer.ts';
import { FLAG, H, KIND, sound } from '../game/rival.ts';

export const KEYS = 4, CAR = 5, SOME = 6;
/** Bytes that go through the internet in one piece for sure. */
const PIECE = 1200;
/** So many changes are told again and again. */
export const AGAIN = 10;
const MANUAL = 1, STICK = 2, PEDALS = 4, RIM = 8, NITRO = 16, UP = 32, DOWN = 64, BACK = 128, ONCE = UP | DOWN | BACK, HEAD = 16, ROW = 8;

/** What somebody does from a step on, in the whole numbers in which it is driven (record.ts rounds in the same way). */
export interface Press { tick: number; steer: number; gas: number; brake: number; hand: number; help: number; flags: number }
export const pressOf = (tick: number, i: DriveInput, m: DriverMode, back = false): Press => ({ tick, steer: Math.round(i.steer * 127), gas: Math.round(i.throttle * 255), brake: Math.round(i.brake * 255), hand: Math.round(i.handbrake * 255), help: Math.round(m.help * 100),
  flags: (m.gearbox === 'manual' ? MANUAL : 0) | (m.analogSteer ? STICK : 0) | (m.analogPedals ? PEDALS : 0) | (m.rim ? RIM : 0) | (i.nitro > .5 ? NITRO : 0) | (i.shiftUp ? UP : 0) | (i.shiftDown ? DOWN : 0) | (back ? BACK : 0) });
/** b says nothing that a has not said. */
export const goesOn = (a: Press, b: Press) => a.steer === b.steer && a.gas === b.gas && a.brake === b.brake && a.hand === b.hand && a.help === b.help && (a.flags & ~ONCE) === b.flags;
/** What the hands hold, without the buttons that count only once. */
export const holds = (p: Press): Press => ({ ...p, flags: p.flags & ~ONCE });
/** … as the field wants to have it. */
export const changeOf = (p: Press, tick = p.tick): Change => ({ tick, inp: { steer: p.steer / 127, throttle: p.gas / 255, brake: p.brake / 255, handbrake: p.hand / 255, nitro: p.flags & NITRO ? 1 : 0, ...(p.flags & UP ? { shiftUp: true } : {}), ...(p.flags & DOWN ? { shiftDown: true } : {}) },
  mode: { help: p.help / 100, gearbox: p.flags & MANUAL ? 'manual' : 'auto', analogSteer: !!(p.flags & STICK), analogPedals: !!(p.flags & PEDALS), rim: !!(p.flags & RIM) }, ...(p.flags & BACK ? { back: true } : {}) });

/** number: of the message, one more every time; from: the first step that this message has news about, to: steps that the page has made; serial: of the last change, one more for every change. */
export interface Keys { race: number; number: number; from: number; to: number; serial: number; list: Press[] }
export function packKeys(q: Keys): Uint8Array {
  const L = q.list.slice(-AGAIN), a = new Uint8Array(HEAD + ROW * L.length), v = new DataView(a.buffer); a[0] = KEYS; a[1] = q.race; a[2] = q.number; a[3] = L.length; v.setUint16(4, q.serial & 65535, true); v.setUint32(8, q.from, true); v.setUint32(12, q.to, true);
  L.forEach((p, i) => { const o = HEAD + ROW * i; v.setUint16(o, Math.min(65535, q.to - p.tick), true); v.setInt8(o + 2, p.steer); a[o + 3] = p.gas; a[o + 4] = p.brake; a[o + 5] = p.hand; a[o + 6] = p.help; a[o + 7] = p.flags; }); return a;
}
export function readKeys(a: Uint8Array): Keys | null {
  if (a.length < HEAD || a[0] !== KEYS || a[3] > AGAIN || a.length !== HEAD + ROW * a[3]) return null; const v = new DataView(a.buffer, a.byteOffset, a.length), to = v.getUint32(12, true), from = v.getUint32(8, true), list: Press[] = []; if (from > to || to > 1e7) return null;
  for (let i = 0; i < a[3]; i++) { const o = HEAD + ROW * i, tick = to - v.getUint16(o, true), steer = v.getInt8(o + 2); if (tick < 0 || steer < -127 || a[o + 6] > 100 || (list.length && tick < list[list.length - 1].tick)) return null; list.push({ tick, steer, gas: a[o + 3], brake: a[o + 4], hand: a[o + 5], help: a[o + 6], flags: a[o + 7] }); }
  return { race: a[1], number: a[2], serial: v.getUint16(4, true), from, to, list };
}

/** 32 bits may round a number up. At rest the computer holds the brake at exactly .1, and anything above that is the wish to go backwards (driver.ts): then all cars that stand behind the finish would drive away in reverse on every page. */
const under = (x: number) => Math.fround(x) > x ? x - 1e-8 : x;
/** Everything about a car that somebody else needs to go on with it; m has the size of a word (wordSize). Of a computer driver of the two arcade modes also what he does with stick and pedals, so that he can be driven on like a person. */
export function wordOf(r: Racer, m: Float32Array, loose: boolean) {
  const q = r.mode, wild = q.arcade || q.ultra, by = r.computer, still = by && !wild, i = by && wild ? r.ai.inp : r.inp, [x, y] = r.hurt.lean(r.tick / 480); if (still) Object.assign(r.driver.out, r.ai.out);
  m[H.kind] = KIND; m[H.race] = 0; m[H.tick] = r.tick; m[H.flags] = (still ? FLAG.computer : 0) + (!by && q.gearbox === 'manual' ? FLAG.manual : 0) + (by || q.analogSteer ? FLAG.steer : 0) + (by || q.analogPedals ? FLAG.pedals : 0) + (loose ? FLAG.loose : 0) + (r.state === 'over' ? FLAG.done : 0) + (!by && q.rim ? FLAG.rim : 0) + FLAG.car * DRIVINGS.indexOf(r.driving); m[H.jumps] = r.jumps;
  m[H.steer] = i.steer; m[H.throttle] = i.throttle; m[H.brake] = under(i.brake); m[H.handbrake] = i.handbrake; m[H.nitro] = i.nitro; m[H.help] = by ? 0 : q.help * 100; m[H.leanX] = x; m[H.leanY] = y; m[H.fines] = r.pen; m[H.headYaw] = r.helmet.yaw; m[H.headPitch] = r.helmet.pitch; m[H.headRoll] = r.helmet.roll; r.driver.carry(m, r.body.carry(m, H.size, false), false);
}

/** seat: whose car; margin: steps that the controls of the player who gets this came before they were needed, the worst since the last time, < 0 = too late; guest: the computer has the wheel of somebody who is not there. */
export interface Word { race: number; seat: number; margin: number; guest: boolean; m: Float32Array }
export function packCar(q: Word): Uint8Array {
  const m = q.m, n = m.length, bytes = new Uint8Array(m.buffer, m.byteOffset, n * 4), head = 6 + Math.ceil(n / 8), a = new Uint8Array(head + n * 4); a[0] = CAR; a[1] = q.race; a[2] = q.seat; a[3] = q.guest ? 1 : 0; new DataView(a.buffer).setInt16(4, Math.max(-32000, Math.min(32000, q.margin)), true); let o = head;
  for (let i = 0; i < n; i++) if (m[i] !== 0) { a[6 + (i >> 3)] |= 1 << (i & 7); a.set(bytes.subarray(i * 4, i * 4 + 4), o); o += 4; } return a.slice(0, o);
}
export function readCar(a: Uint8Array, size: number): Word | null {
  const head = 6 + Math.ceil(size / 8); if (a.length < head || a[0] !== CAR || a[2] > 7) return null; const m = new Float32Array(size), bytes = new Uint8Array(m.buffer); let o = head;
  for (let i = 0; i < size; i++) if (a[6 + (i >> 3)] & 1 << (i & 7)) { if (o + 4 > a.length) return null; bytes.set(a.subarray(o, o + 4), i * 4); o += 4; }
  return o === a.length && sound(m, size) ? { race: a[1], seat: a[2], guest: a[3] === 1, margin: new DataView(a.buffer, a.byteOffset).getInt16(4, true), m } : null;
}
/** Several words in as few pieces as possible: one packet that gets lost holds up all others on an ordered line, so few are better than many. */
export function bundle(L: readonly Uint8Array[]): Uint8Array[] {
  const out: Uint8Array[] = []; for (let i = 0; i < L.length;) { let n = 1, k = i; for (; k < L.length && (k === i || n + 2 + L[k].length <= PIECE); k++) n += 2 + L[k].length; if (k === i + 1) { out.push(L[i++]); continue; } const a = new Uint8Array(n), v = new DataView(a.buffer); a[0] = SOME; let o = 1; for (; i < k; i++) { v.setUint16(o, L[i].length, true); a.set(L[i], o + 2); o += 2 + L[i].length; } out.push(a); } return out;
}
/** … and one by one again. */
export function* loosen(a: Uint8Array): Generator<Uint8Array> { if (a[0] !== SOME) { yield a; return; } const v = new DataView(a.buffer, a.byteOffset, a.length); for (let o = 1; o + 2 < a.length;) { const n = v.getUint16(o, true); o += 2; if (!n || o + n > a.length) return; yield a.subarray(o, o + n); o += n; } }
/** A row of numbers with 32 bits, or null when it is something else. */
export const numbersOf = (a: Uint8Array): Float32Array | null => a.length && a[0] === 0 && a.length % 4 === 0 ? new Float32Array(a.slice().buffer) : null;
export const bytesOf = (m: Float32Array): Uint8Array => new Uint8Array(m.buffer, m.byteOffset, m.byteLength);
