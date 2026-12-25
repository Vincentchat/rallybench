/** Things beside the road: marker posts, snow poles, tape, arrow boards, signs, fences, culverts, timber. Data: pipeline/stage (docs/stage.md), shader: wgsl/props.wgsl. */
import type { CarEvent, CarState } from '../types';
import type { Loader } from '../core/loader';
import { Pipes } from '../core/pipes';
import { bufferOf, shader } from '../core/gpu';
import { depthState, entry, layoutOf } from './layouts';
import type { Renderer } from './renderer';
import type { FrameInput, Piece as Part, StageSet, WorldPart, WorldView } from './parts';
import { SHARED_GROUND } from './shared';
import type { Track } from '../world/track';
import type { Stage } from '../world/stages';
import { Stones, type Row } from './stones';
import { sortStones } from './stones.sort';
import { Timber, type Yard } from './timber';
import { findLay, keyOf, lay, readLogs, timberOf } from './timber.read';
import { wideProps } from './wide';
import code from './wgsl/props.wgsl?raw';
import skinCode from './wgsl/near_skin.wgsl?raw';
import stoneCode from './wgsl/stones.wgsl?raw';
import timberCode from './wgsl/timber.wgsl?raw';

/** opaque = boards, posts, timber; thin = round sticks; tape = two-sided ribbons; wire = fence wires, only near the camera of the picture */
type Kind = 'opaque' | 'thin' | 'tape' | 'wire';
interface Draw { kind: Kind; lod: number; first: number; count: number; /** stretch of the road, filled in by load */ node: number; /** the first of them are neither logs nor stones; then come the logs of the stacks, at the end the stones */ rest?: number; logs?: number }
interface PropsMeta { nodes: { name: string; lo: number[]; size: number[]; draws: Draw[] }[]; lodDistance: number; wireDistance?: number; pieceTypes: string[]; atlas: number }
/** Something that the car can knock over. */
export interface Piece { /** index in Track.solids */ solid: number; type: string; /** place on the ground and height, metres */ x: number; y: number; z: number; height: number; /** half of its width; upper end seen from the foot; direction of the width */ half: number; top: number[]; side: number[] }

const A = (format: GPUVertexFormat, offset: number, shaderLocation: number): GPUVertexAttribute => ({ format, offset, shaderLocation });
const BUFFERS: GPUVertexBufferLayout[] = [{ arrayStride: 20, attributes: [A('uint16x4', 0, 0), A('snorm16x2', 8, 1), A('snorm8x4', 12, 2), A('unorm16x2', 16, 3)] }, { arrayStride: 8, attributes: [A('sint16x4', 0, 4)] }];
const KINDS: Kind[] = ['opaque', 'thin', 'tape', 'wire'], ROW = 16, PIECE = 12;

// ---------------------------------------------------------------- flight of things that were hit
const HZ = 240, PER = 4, G = 9.81;                                         // steps per second, steps per stored picture
/** Centre of mass (share of the height), corners: across in half widths, up in heights; thickness in metres; braking by the air per metre at right angles to the wind; share of the push that something heavy takes: it tumbles low to the side and never goes over the bonnet. */
interface Body { mid: number; corners: [number, number][]; thick?: number; air: number; heavy?: number }
const BODY: Record<string, Body> = {
  post: { mid: .5, corners: [[-1, -.05], [1, -.05], [-1, 1], [1, 1]], thick: .0175, air: .035 }, board: { mid: .68, corners: [[-.65, -.12], [.65, -.12], [-1, .61], [1, .61], [-1, 1], [1, 1]], thick: .01, air: .045 },
  sign: { mid: .68, corners: [[0, -.06], [-1, .735], [1, .735], [-.5, 1.02], [.5, 1.02]], thick: .03, air: .022 }, pole: { mid: .5, corners: [[0, -.06], [0, 1]], air: .05 }, fence: { mid: .5, corners: [[0, -.09], [0, 1]], air: .018 }, stone: { mid: .42, corners: [[-1, -.25], [1, -.25], [-1, .95], [1, .95]], thick: .12, air: .002, heavy: .45 }, tape: { mid: .5, corners: [[0, -.08], [0, 1]], air: .05 },
};
/** Car seen from the side: place along it and height of its upper edge, from the nose to the tail. */
const HULL = [[2.02, .60], [1.86, .72], [.85, .97], [.15, 1.40], [-1.1, 1.42], [-1.6, 1.06], [-1.95, .95]], WIDE = .86;
type V3 = readonly [number, number, number];
export interface Hit { solid: number; /** time of the hit and velocity of the car just before it */ t: number; v: V3 }
/** Place of the car `age` seconds after the hit; between two pictures it goes straight on. */
export interface CarAt { x: number; y: number; z: number; yaw: number; v: V3; age: number }

/** A rigid body with a few corners: the car throws it, it falls, bounces, comes to rest; the car can push it again. Worked out while the time goes on and kept, so that `at` can go back. */
export class Flight {
  /** foot x y z and turn (quaternion), 60 times a second */
  private f: number[] = []; private n = 0; done = false;
  private c: number[]; private q = [0, 0, 0, 1]; private v = [0, 0, 0]; private w = [0, 0, 0]; private R = [1, 0, 0, 0, 1, 0, 0, 0, 1]; private B: number[][]; private spots: number[][] = []; private axes: number[][]; private inv: number[]; private mid: number[]; private r: number; private air: number; private heavy: number; private reach: number; private step = 0; private still = 0; private hint = NaN; private sd = { s: 0, d: 0 };

  constructor(readonly piece: Piece, readonly hit: Hit, public car: CarAt, private track: Track | null) {
    const p = piece, H = p.height, b = BODY[p.type] ?? BODY.pole, up = p.top.map(x => x / H), s = p.side, W = p.half, spot = (a: number, h: number) => [0, 1, 2].map(k => s[k] * a * W + p.top[k] * (h - b.mid)); this.r = b.thick ?? W; this.air = b.air; this.heavy = b.heavy ?? 0; this.reach = H + 2.6; this.mid = p.top.map(x => x * b.mid); this.c = [p.x + this.mid[0], p.y + this.mid[1], p.z + this.mid[2]];
    this.B = b.corners.map(([a, h]) => spot(a, h)); this.spots = [...this.B, ...[.12, .24, .36, .48, .6, .72, .86].map(h => spot(0, h))]; const n = cross(up, s), wide = W > .1 ? W * W / 3 : 0; this.axes = [s, n, up]; this.inv = [12 / (H * H), 1 / (H * H / 12 + wide), 1 / (wide + .0025)];
    // the push of the body work: at the height of the bumper, away from the nearest point of the car
    const v = hit.v, sy = Math.sin(car.yaw), cy = Math.cos(car.yaw), dx = p.x - car.x, dy = p.y - car.y, lx = dx * cy - dy * sy, ly = dx * sy + dy * cy, ex = lx - clamp(lx, -.42, .42), ey = ly - clamp(ly, -1.45, 1.6), l = len(ex, ey) || 1, speed = len(v[0], v[1]) || 1; let nx = (ex * cy + ey * sy) / l, ny = (-ex * sy + ey * cy) / l;
    if (nx * v[0] + ny * v[1] < .15 * speed) { nx = nx * .5 + v[0] / speed; ny = ny * .5 + v[1] / speed; } const rise = this.heavy ? .03 : .16, m = len(nx, ny, rise), N = [nx / m, ny / m, rise / m], at = [0, 1, 2].map(k => up[k] * (.44 - H * b.mid)); this.push(at, N, Math.max(v[0] * N[0] + v[1] * N[1], 1) * 1.12 * (b.heavy ?? 1)); this.keep();
  }

  /** Change the speed of the body point at (seen from the centre of mass) along n by dv. */
  private push(at: number[], n: number[], dv: number) { const a = this.turn(cross(at, n)), k = 1 + dot(cross(a, at), n), j = dv / k; for (let i = 0; i < 3; i++) { this.v[i] += n[i] * j; this.w[i] += a[i] * j; } return j; }
  /** Effect of a turning force: inverse inertia in the world. */
  private turn(t: number[]) { const o = [0, 0, 0]; for (let i = 0; i < 3; i++) { const a = this.world(this.axes[i]), k = dot(a, t) * this.inv[i]; for (let j = 0; j < 3; j++) o[j] += a[j] * k; } return o; }
  private world(b: readonly number[]) { const R = this.R; return [R[0] * b[0] + R[1] * b[1] + R[2] * b[2], R[3] * b[0] + R[4] * b[1] + R[5] * b[2], R[6] * b[0] + R[7] * b[1] + R[8] * b[2]]; }
  /** Stop the point at against a surface with the normal n that moves with u; rub = friction. */
  private touch(at: number[], n: number[], u: readonly number[], bounce: number, rub: number) {
    const w = this.w, v = this.v, e = cross(w, at), s = [v[0] + e[0] - u[0], v[1] + e[1] - u[1], v[2] + e[2] - u[2]], vn = dot(s, n); if (vn >= 0) return; const j = this.push(at, n, -vn * (1 + (vn < -1.2 ? bounce : 0)));
    const t = [s[0] - vn * n[0], s[1] - vn * n[1], s[2] - vn * n[2]], l = len(t[0], t[1], t[2]); if (l > 1e-3) { const d = t.map(x => -x / l), a = this.turn(cross(at, d)), k = 1 + dot(cross(a, at), d), i = Math.min(l / k, rub * j); for (let q = 0; q < 3; q++) { v[q] += d[q] * i; w[q] += a[q] * i; } }
  }
  private ground(x: number, y: number) { const T = this.track; if (!T) return this.piece.z; T.project(x, y, this.hint, this.sd); this.hint = this.sd.s; return T.height(this.sd.s, this.sd.d); }

  private advance() {
    const dt = 1 / HZ, v = this.v, w = this.w, c = this.c, age = this.step++ * dt, speed = len(v[0], v[1], v[2]), long = this.world(this.axes[2]), across = speed > .1 ? Math.sqrt(Math.max(0, 1 - (dot(long, v) / speed) ** 2)) : 1, air = Math.exp(-(.05 + this.air * speed * (.25 + .75 * across)) * dt), slow = Math.exp(-(.3 + this.air * (speed + .4 * len(w[0], w[1], w[2]))) * dt); v[2] -= G * dt; for (let i = 0; i < 3; i++) { v[i] *= air; w[i] *= slow; c[i] += v[i] * dt; }
    const q = this.q, h = dt / 2, [x, y, z, s] = q; q[0] += h * (w[0] * s + w[1] * z - w[2] * y); q[1] += h * (w[1] * s + w[2] * x - w[0] * z); q[2] += h * (w[2] * s + w[0] * y - w[1] * x); q[3] -= h * (w[0] * x + w[1] * y + w[2] * z); const l = 1 / Math.sqrt(q[0] * q[0] + q[1] * q[1] + q[2] * q[2] + q[3] * q[3]); for (let i = 0; i < 4; i++) q[i] *= l; this.R = matrix(q);
    this.bump(age); if (this.heavy) { v[2] = Math.min(v[2], 1.6); const o = Math.min(1, 9 / Math.max(len(w[0], w[1], w[2]), 1e-6)); for (let i = 0; i < 3; i++) w[i] *= o; } let deep = 0, touch = 0, fast = 0; for (const b of this.B) { const at = this.world(b), g = this.ground(c[0] + at[0], c[1] + at[1]) + this.r - c[2] - at[2]; if (g > 0) { this.touch(at, [0, 0, 1], [0, 0, 0], .28, .6); deep = Math.max(deep, g); touch++; } const e = cross(w, at); fast = Math.max(fast, len(v[0] + e[0], v[1] + e[1], v[2] + e[2])); }
    // lying in the grass it stops soon; as long as it stands on its foot nothing holds it
    const lies = Math.abs(long[2]) < .55; if (touch) { c[2] += Math.min(deep * .5, .08); if (lies) { const a = Math.exp(-(1.5 + age) * dt), o = Math.exp(-(4 + 2 * age) * dt); for (let i = 0; i < 3; i++) { v[i] *= a; w[i] *= o; } } else if (long[2] > .97 && len(w[0], w[1]) < .5) { const u = this.hit.v, k = .6 * dt / Math.max(len(u[0], u[1]), 1); w[0] -= u[1] * k * 4; w[1] += u[0] * k * 4; } }
    this.still = touch && lies && fast < .3 ? this.still + dt : 0; if (this.still > .3) for (let i = 0; i < 3; i++) { v[i] *= .9; w[i] *= .9; } if (this.still > .4 || age > 9) this.done = true;
  }
  /** The car pushes away what lies in its way: over the bonnet and the roof, or to the side. */
  private bump(age: number) {
    const C = this.car, V = C.v, k = age - C.age, x = C.x + V[0] * k, y = C.y + V[1] * k, z = C.z + V[2] * k, c = this.c; if ((c[0] - x) ** 2 + (c[1] - y) ** 2 > this.reach ** 2 || V[0] ** 2 + V[1] ** 2 < .3) return; const sy = Math.sin(C.yaw), cy = Math.cos(C.yaw); let held = false;
    for (const b of this.spots) {
      const at = this.world(b), dx = c[0] + at[0] - x, dy = c[1] + at[1] - y, lx = dx * cy - dy * sy, ly = dx * sy + dy * cy, lz = c[2] + at[2] - z; if (Math.abs(lx) > WIDE || ly >= HULL[0][0] || ly <= HULL[6][0] || lz < .16) continue;
      let i = 0; while (ly < HULL[i + 1][0]) i++; const [a0, h0] = HULL[i], [a1, h1] = HULL[i + 1], slope = (h1 - h0) / (a0 - a1), m = 1 / len(1, slope), over = (h0 + slope * (a0 - ly) + this.r - lz) * m, front = HULL[0][0] - ly, flank = WIDE - Math.abs(lx); if (over <= 0) continue;
      if (this.heavy) { const e = lx < 0 ? -1 : 1, k = this.heavy; this.touch(at, [cy * e, -sy * e, 0], [V[0] * k, V[1] * k, 0], 0, .1); const m = Math.min(flank, .05); c[0] += cy * e * m; c[1] -= sy * e * m; continue; }
      let n: number[], deep: number; if (over < front * 1.5 && over < flank * 1.5) { const a = .3 * lx / WIDE, f = slope * m, u = 1 / len(1, a); n = [(sy * f + cy * a) * u, (cy * f - sy * a) * u, m * u]; deep = over; } else if (front < flank) { n = [sy, cy, 0]; deep = front; } else { const e = lx < 0 ? -1 : 1; n = [cy * e, -sy * e, 0]; deep = flank; } this.touch(at, n, V, .2, .1); held = true; deep = Math.min(deep, .12); for (let j = 0; j < 3; j++) c[j] += n[j] * deep;
    }
    // nothing rides on the car for long: it slides off to the nearer side
    if (held && age > .5) { const o = (c[0] - x) * cy - (c[1] - y) * sy, e = (Math.abs(o) > .08 ? Math.sign(o) : this.piece.solid & 1 ? 1 : -1) * Math.min(age - .5, 2) * 16 / HZ; this.v[0] += cy * e; this.v[1] -= sy * e; }
  }
  private keep() { const m = this.world(this.mid), c = this.c, q = this.q, o = (this.n - 1) * 7, s = this.n && this.f[o + 3] * q[0] + this.f[o + 4] * q[1] + this.f[o + 5] * q[2] + this.f[o + 6] * q[3] < 0 ? -1 : 1; this.f.push(c[0] - m[0], c[1] - m[1], c[2] - m[2], q[0] * s, q[1] * s, q[2] * s, q[3] * s); this.n++; }

  /** Pose `age` seconds after the hit. Returns true while it still moves. */
  at(age: number, m: Float32Array | number[]): boolean {
    const t = Math.max(0, age) * HZ / PER; while (!this.done && this.n < t + 2) { for (let k = 0; k < PER; k++) this.advance(); this.keep(); }
    const x = Math.min(t, this.n - 1), i = Math.min(Math.floor(x), Math.max(0, this.n - 2)), u = Math.min(1, x - i), F = this.f, a = i * 7, b = Math.min(i + 1, this.n - 1) * 7, g = (k: number) => F[a + k] * (1 - u) + F[b + k] * u, q0 = g(3), q1 = g(4), q2 = g(5), q3 = g(6), l = 1 / Math.sqrt(q0 * q0 + q1 * q1 + q2 * q2 + q3 * q3), R = matrix([q0 * l, q1 * l, q2 * l, q3 * l]);
    m[0] = R[0]; m[1] = R[3]; m[2] = R[6]; m[3] = 0; m[4] = R[1]; m[5] = R[4]; m[6] = R[7]; m[7] = 0; m[8] = R[2]; m[9] = R[5]; m[10] = R[8]; m[11] = 0; m[12] = g(0); m[13] = g(1); m[14] = g(2); m[15] = 1; return !(this.done && t >= this.n - 1);
  }
}
/** Length of a vector; Math.hypot leaves rubbish behind for the garbage collector. */
const len = (x: number, y: number, z = 0) => Math.sqrt(x * x + y * y + z * z);
const clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x, dot = (a: readonly number[], b: readonly number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a: readonly number[], b: readonly number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** Quaternion to rows of the turn. */
const matrix = ([x, y, z, w]: number[]) => [1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y), 2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x), 2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)];
interface Thrown { /** who has hit it: number of another car, −1 = the own one */ who: number; solid: number; t0: number; flight: Flight; /** place of the car at that moment */ x: number; y: number; moves: boolean }

/** The things of one stage. */
interface Placed { group: GPUBindGroup; meta: PropsMeta; vb: GPUBuffer; at: GPUBuffer; ib: GPUBuffer; poseBuf: GPUBuffer; poses: Float32Array<ArrayBuffer>; pieces: Piece[]; rows: Map<number, number>; /** the second models of the stones, and of the logs in the stacks */ stones: Row | null; yard: Yard | null }

export class Props implements WorldPart, Part {
  readonly name = 'props'; private module: GPUShaderModule; private layout: GPUBindGroupLayout; private now: Placed | null = null; /** sampler and textures: the first bindings of the group */ private surfaces: GPUBindingResource[] = []; private pipes: Pipes; private lists = new Map<WorldView, Draw[]>(); private sets = new Map<WorldView, { format: WorldView['format']; face: WorldView['frontFace']; of: Partial<Record<Kind, GPURenderPipeline>> }>();
  private from = Infinity; private to = -1; private stones: Stones; private timber: Timber;
  get ready() { return !!this.now; }
  /** everything that can fall */
  get pieces(): readonly Piece[] { return this.now?.pieces ?? []; }
  /** things that lie or fly at the moment; all hits of the last run, so that the replay can be wound to and fro */
  private thrown = new Map<number, Thrown>(); private memory: Thrown[] = []; private clock = 0; private last = NaN; private lx = 0; private ly = 0; private fresh = true; private wound = false; private pose = new Float32Array(16);
  /** stretches of the road from which something has been thrown: their boxes do not hold any more */
  private loose = new Set<number>();
  /** triangles in the last picture, for tests */
  triangles = 0;

  constructor(private R: Renderer) {
    const { tex, smp, sto } = entry, F = 2; this.pipes = new Pipes(R.gpu.device); this.layout = layoutOf(R.gpu, 'props', [{ ...smp(0), visibility: F }, tex(1, 'float', '2d', F), tex(2, 'float', '2d', F), tex(3, 'float', '2d', F), sto(4), sto(5)]); this.module = shader(R.gpu.device, [SHARED_GROUND, code, skinCode, stoneCode, timberCode].join('\n'), 'props'); this.stones = new Stones(R, this.module, this.pipes); this.timber = new Timber(R, this.module, this.pipes);
  }

  /** What all stages share: surfaces and shaders. */
  async load(loader: Loader) {
    const d = this.R.gpu.device, image = (n: string, kind: 'color' | 'data' | 'normal') => this.R.textures.file(loader, `stage/props_${n}.avif`, { kind, label: 'props ' + n }), [base, nrm, orm] = await Promise.all([image('base', 'color'), image('nrm', 'normal'), image('orm', 'data'), this.R.nearby.load(loader, this.R.textures), ...this.R.worlds.flatMap(v => [this.stones.ahead(v), this.timber.ahead(v), ...KINDS.map(k => this.pipes.ahead(this.key(k, v), () => this.descriptor(k, v)))])]) as GPUTexture[];
    this.surfaces = [d.createSampler({ magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear', maxAnisotropy: 8 }), base.createView(), nrm.createView(), orm.createView()];
  }

  /** The things of a stage. */
  async stage(q: Stage, loader: Loader, track: Track): Promise<StageSet> {
    const saved = loader.bytes(q.dir + 'logs.bin').catch(() => null), d = this.R.gpu.device, U = GPUBufferUsage, p = await loader.pack<PropsMeta>(q.dir + 'props.pack'), m = p.meta, [vb, wh, ib, pc] = await Promise.all([p.bytes('vb'), p.bytes('wh'), p.bytes('ib'), p.get<Float32Array>('pieces')]), pieces: Piece[] = [], rows = new Map<number, number>();
    if (q.wide) wideProps(vb, new Uint32Array(ib.buffer, ib.byteOffset, ib.byteLength / 4), pc, m.nodes, track);
    const nodes = new Float32Array(m.nodes.length * 8); m.nodes.forEach((n, i) => { nodes.set(n.lo, i * 8); nodes.set(n.size, i * 8 + 4); for (const q of n.draws) q.node = i; });
    const n = pc.length / PIECE, poses = new Float32Array(Math.max(1, n + 1) * ROW);                       // one row more than pieces: the last one looks for its neighbour
    for (let i = 0; i < n; i++) { const q = pc.subarray(i * PIECE, (i + 1) * PIECE), solid = Math.round(q[3]), top = Array.from(q.subarray(6, 9)); pieces.push({ solid, type: m.pieceTypes[q[4]] ?? '', x: q[0], y: q[1], z: q[2], height: len(top[0], top[1], top[2]), half: q[5], top, side: Array.from(q.subarray(9, 12)) }); rows.set(solid, i); poses.set([q[0], q[1], q[2], 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0], i * ROW); }
    const index = new Uint32Array(ib.buffer, ib.byteOffset, ib.byteLength / 4), kind = timberOf(vb), logs = findLay(await saved, keyOf(vb)) ?? lay(readLogs(vb, wh, index, m.nodes)), sorted = sortStones(vb, wh, index, m.nodes, pieces.map(p => p.type === 'stone'), v => kind(v) !== '');
    const poseBuf = bufferOf(d, poses, U.STORAGE, 'props poses'), nodeBuf = bufferOf(d, nodes, U.STORAGE, 'props nodes'), group = d.createBindGroup({ layout: this.layout, label: 'props', entries: [...this.surfaces, { buffer: nodeBuf }, { buffer: poseBuf }].map((resource, binding) => ({ binding, resource })) });
    const all: Placed = { group, meta: m, vb: bufferOf(d, vb, U.VERTEX, 'props vertices'), at: bufferOf(d, wh, U.VERTEX, 'props places'), ib: bufferOf(d, ib, U.INDEX, 'props indices'), poseBuf, poses, pieces, rows, stones: this.stones.stage(pieces, sorted.of, sorted.light, poseBuf), yard: this.timber.stage(logs) };
    return { show: () => { this.bare(); this.now = all; }, free: () => { for (const b of [nodeBuf, poseBuf, all.vb, all.at, all.ib, all.stones?.buffer, all.yard?.buffer]) b?.destroy(); } };
  }
  bare() { this.now = null; this.lists.clear(); this.stones.bare(); this.timber.bare(); this.memory.length = 0; this.from = Infinity; this.to = -1; this.reset(); }

  /** Move something that was hit. solid = index in Track.solids. m = matrix (column-major, no scaling) from the space of the thing, origin at its foot and axes of the world while it stands, to the world; null puts it back.
      Tape and wires follow their posts and tear when these get too far apart. */
  setPiece(solid: number, m: ArrayLike<number> | null) {
    const N = this.now, i = N?.rows.get(solid); if (!N || i === undefined) return; const p = N.pieces[i], f = N.poses, o = i * ROW;
    if (m && !f[o + 3]) N.meta.nodes.forEach((n, k) => { if (p.x > n.lo[0] - 6 && p.x < n.lo[0] + n.size[0] + 6 && p.y > n.lo[1] - 6 && p.y < n.lo[1] + n.size[1] + 6) this.loose.add(k); });
    f.set(m ? [p.x, p.y, p.z, 1, m[0], m[4], m[8], m[12] - p.x, m[1], m[5], m[9], m[13] - p.y, m[2], m[6], m[10], m[14] - p.z] : [p.x, p.y, p.z, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0], o); this.from = Math.min(this.from, i); this.to = Math.max(this.to, i);
  }
  /** What stands there, or undefined when it is not one of the things that fall. */
  piece(solid: number): Piece | undefined { const N = this.now, i = N?.rows.get(solid); return N && i !== undefined ? N.pieces[i] : undefined; }
  /** Everything back in its place: a new run, or the beginning of the replay. The hits of the last run are kept until a new one happens. */
  reset() { const N = this.now; N?.pieces.forEach((p, i) => { if (N.poses[i * ROW + 3]) this.setPiece(p.solid, null); }); this.thrown.clear(); this.loose.clear(); this.fresh = true; this.wound = false; this.clock = 0; this.last = NaN; }

  /** Hits of this picture, and everything that flies one step on. */
  private fly(i: FrameInput) {
    const c = i.state; if (!c) return; let d = this.last === this.last ? c.t - this.last : 0; const way = len(c.x - this.lx, c.y - this.ly), was = this.clock;
    // the clock of the car starts again when it is put back on the road: ours goes on, unless this is another run
    if (Math.abs(d) > .5) { if (way > 60 || (d < 0 && c.s < 12)) { this.reset(); d = 0; } else d = Math.sign(-d) * i.dt; } else if (d < -1e-4 || d > 2.5 * i.dt + .002) this.wound = true; if (this.last !== this.last) this.clock = c.t; this.last = c.t; this.lx = c.x; this.ly = c.y; this.clock += d; const now = this.clock;
    const of = (who: number) => (who < 0 ? c : this.R.cars[who]?.input.state ?? c); for (const e of i.events ?? []) this.hit(e, c, -1, i.track); for (const o of this.R.others) for (const e of o.input.events) this.hit(e, o.input.state, o.id, i.track);
    // the replay is wound: no events come, but the hits are known
    for (const q of this.memory) { const o = of(q.who); if (now < q.t0) { if (this.thrown.delete(q.solid)) this.setPiece(q.solid, null); } else if (this.wound && !this.thrown.has(q.solid) && was <= q.t0 + .1 && len(o.x - q.x, o.y - q.y) < 3 + 1.5 * Math.abs(now - q.t0) * o.speed) { this.thrown.set(q.solid, q); q.moves = true; } }
    for (const q of this.thrown.values()) if (q.moves || d < 0) { const o = of(q.who); q.flight.car = { x: o.x, y: o.y, z: o.z, yaw: o.yaw, v: [o.vx, o.vy, o.vz], age: now - q.t0 }; q.moves = q.flight.at(now - q.t0, this.pose); this.setPiece(q.solid, this.pose); }
  }
  /** Something falls: c = the car that has hit it. */
  private hit(e: CarEvent, c: CarState, who: number, track: Track | null = null) {
    if (e.type !== 'hit' || e.solid === undefined || !this.piece(e.solid) || this.thrown.has(e.solid)) return; const now = this.clock, age = clamp(c.t - e.t, 0, .2), v: [number, number, number] = [e.vx ?? c.vx, e.vy ?? c.vy, e.vz ?? c.vz], old = this.memory.find(q => q.solid === e.solid && q.flight.hit.t === e.t && q.flight.hit.v[0] === v[0]);
    if (old) { old.t0 = now - age; old.moves = true; this.thrown.set(e.solid, old); return; } if (this.fresh) { this.memory.length = 0; this.fresh = false; }
    const x = c.x - v[0] * age, y = c.y - v[1] * age, q: Thrown = { who, solid: e.solid, t0: now - age, flight: new Flight(this.piece(e.solid)!, { solid: e.solid, t: e.t, v }, { x, y, z: c.z - v[2] * age, yaw: c.yaw - c.yawRate * age, v, age: 0 }, track), x, y, moves: true }; this.memory.push(q); this.thrown.set(e.solid, q);
  }

  prepare(i?: FrameInput) { const N = this.now; if (!N) return; if (i) this.fly(i); if (this.to < this.from) return; const o = this.from * ROW; this.R.gpu.queue.writeBuffer(N.poseBuf, o * 4, N.poses, o, (this.to + 1) * ROW - o); this.from = Infinity; this.to = -1; }

  private key(k: Kind, v: WorldView) { return `${k} ${v.format} ${v.frontFace} ${v.target === 'main'}`; }
  private descriptor(k: Kind, v: WorldView): GPURenderPipelineDescriptor {
    const module = this.module; return { label: `props ${k} ${v.name}`, layout: this.R.gpu.device.createPipelineLayout({ bindGroupLayouts: [this.R.frameLayout, this.R.aroundLayout, this.layout] }), vertex: { module, entryPoint: 'props_vs', buffers: BUFFERS }, primitive: { topology: 'triangle-list', cullMode: k === 'tape' ? 'none' : 'back', frontFace: v.frontFace }, depthStencil: depthState(), ...(v.format ? { fragment: { module, entryPoint: `props${k === 'tape' ? '_tape' : ''}_${v.target === 'main' ? 'fs' : 'far'}`, targets: [{ format: v.format }] } } : {}) };
  }
  private pipe(k: Kind, v: WorldView) { let s = this.sets.get(v); if (!s || s.format !== v.format || s.face !== v.frontFace) this.sets.set(v, s = { format: v.format, face: v.frontFace, of: {} }); return s.of[k] ??= this.pipes.get(this.key(k, v), () => this.descriptor(k, v)); }

  /** Stretches of the road in the view, near ones in full detail. Runs many times per picture: makes no objects. */
  cull(_: GPUCommandEncoder, v: WorldView) {
    const N = this.now; if (!N) return; let L = this.lists.get(v); if (!L) this.lists.set(v, L = []); L.length = 0; const f = v.data.f, at = v.data.pos, cx = at[0], cy = at[1], cz = at[2], main = v.target === 'main', scale = f[91] || 1, m = N.meta, P = 92, S = this.stones, row = S.on(N.stones) ? N.stones : null, B = this.timber, yard = B.on(N.yard) ? N.yard : null; let tris = 0; S.begin(v); B.begin(v);
    for (let node = 0; node < m.nodes.length; node++) {
      const n = m.nodes[node], g = this.loose.has(node) ? 40 : 0, lx = n.lo[0] - cx - g, ly = n.lo[1] - cy - g, lz = n.lo[2] - cz - g * .2, hx = lx + n.size[0] + 2 * g, hy = ly + n.size[1] + 2 * g, hz = lz + n.size[2] + g * .4; let out = false; for (let q = P; q < P + 20; q += 4) if ((f[q] > 0 ? hx : lx) * f[q] + (f[q + 1] > 0 ? hy : ly) * f[q + 1] + (f[q + 2] > 0 ? hz : lz) * f[q + 2] + f[q + 3] < 0) { out = true; break; } if (out) continue;
      const dist = len(lx > 0 ? lx : hx < 0 ? -hx : 0, ly > 0 ? ly : hy < 0 ? -hy : 0, lz > 0 ? lz : hz < 0 ? -hz : 0); if (dist > v.far) continue; const lod = !main || dist * scale > m.lodDistance ? 1 : 0; if (row) S.add(v, row, N.pieces, node, g > 0); if (yard) B.add(v, yard, node);
      for (const draw of n.draws) { if (draw.lod !== lod || (draw.kind === 'wire' && (!main || dist > (m.wireDistance ?? 45)))) continue; const count = draw.count - (row ? draw.count - draw.rest! - draw.logs! : 0) - (yard ? draw.logs! : 0); if (!count) continue; L.push(draw); tris += count / 3; }
    }
    if (main) this.triangles = tris + S.triangles + B.triangles;
  }

  draw(pass: GPURenderPassEncoder, v: WorldView) {
    const L = this.lists.get(v), N = this.now; if (!N || !L) return; const row = this.stones.on(N.stones); if (row) this.stones.draw(pass, v, N.stones!); const yard = this.timber.on(N.yard); if (yard) this.timber.draw(pass, v, N.yard!); if (!L.length) return; pass.setBindGroup(1, v.around); pass.setBindGroup(2, N.group); pass.setVertexBuffer(0, N.vb); pass.setVertexBuffer(1, N.at); pass.setIndexBuffer(N.ib, 'uint32');
    for (const k of KINDS) { let set = false; for (const draw of L) { if (draw.kind !== k) continue; if (!set) { pass.setPipeline(this.pipe(k, v)); set = true; } const rest = draw.rest!, logs = draw.logs!, end = row ? rest + logs : draw.count; if (!yard || !logs) { if (end) pass.drawIndexed(end, 1, draw.first, 0, draw.node); continue; } if (rest) pass.drawIndexed(rest, 1, draw.first, 0, draw.node); if (end > rest + logs) pass.drawIndexed(end - rest - logs, 1, draw.first + rest + logs, 0, draw.node); } }
  }
}
