/**
 * What was unpacked once stays unpacked.
 *
 * The pictures of the game come as AVIF files, because they are small on the way. Unpacking them and pressing them into the blocks of the graphics card is a good part of the start, and it is the same work on every visit. So the finished blocks are kept in the private folder
 * of the page (OPFS), one file per texture: the next start reads them from the disk and hands them to the graphics card, and the AVIF files are not even opened.
 *
 *   const store = await Ready.open(device);          null where a browser has no such folder: then everything is as it was
 *   await store.get(name)                            the texture, or null
 *   store.keep(name, plan, texture)                  save this one when there is time
 *   await store.save(() => nobodyIsDriving)          … now
 *
 * index.json says what is there. A texture is entered only after its file is complete, so a page that was closed in the middle leaves nothing behind that could be taken for whole. The name of a texture contains its files, their fingerprints, what was asked for and the code of the
 * compressor (textures.ts): when one of them changes, it is another texture, and tidy() throws the old one away. Everything here may fail; then the picture is unpacked again.
 */
import type { Gpu } from './gpu';

const FOLDER = 'trollvei-84-ready', INDEX = 'index.json', READERS = 4, /** bytes that are fetched from the graphics card at once while saving */ CHUNK = 12e6, /** and that go there at once */ PORTION = 4e6;

export interface Order { id: number; folder: string; do: 'read' | 'begin' | 'write' | 'end' | 'drop'; file: string; bytes: number; at?: number; data?: ArrayBuffer }
export interface Answer { id: number; data?: ArrayBuffer; error?: string }

/** Everything that is needed to make the texture again. */
export interface Plan { /** the files that it was made of: path?fingerprint */ from: string[]; format: GPUTextureFormat; w: number; h: number; layers: number; mips: number; label?: string }
interface Entry extends Plan { bytes: number }
interface Job { name: string; plan: Plan; texture: GPUTexture }

/** Block of a format: pixels on a side, bytes. */
const block = (f: GPUTextureFormat): [number, number] => f.startsWith('bc4') ? [4, 8] : f.startsWith('bc') ? [4, 16] : [1, 4];
/** The levels of one layer, one behind the other as they lie in the file: blocks across and down, bytes per row, place in the layer. */
export function levels(p: Pick<Plan, 'format' | 'w' | 'h' | 'mips'>) {
  const [side, size] = block(p.format); let at = 0; const list = Array.from({ length: p.mips }, (_, m) => { const across = Math.ceil(Math.max(1, p.w >> m) / side), down = Math.ceil(Math.max(1, p.h >> m) / side), q = { m, across, down, row: across * size, at, w: across * side, h: down * side }; at += q.row * down; return q; }); return { list, bytes: at };
}
/** 53 bits out of a text, as a short word (cyrb53, public domain). */
export function word(s: string): string { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909); return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36); }

class Hand {
  private w: Worker; private n = 0; private open = new Map<number, { ok(b?: ArrayBuffer): void; no(e: unknown): void }>(); busy = 0;
  constructor() {
    this.w = new Worker(new URL('./ready.worker.ts', import.meta.url), { type: 'module', name: 'ready' }); this.w.onmessage = (e: MessageEvent<Answer>) => { const q = this.open.get(e.data.id); this.open.delete(e.data.id); this.busy--; if (e.data.error) q?.no(new Error(e.data.error)); else q?.ok(e.data.data); };
    this.w.onerror = e => { for (const q of this.open.values()) q.no(new Error(e.message || 'no worker')); this.open.clear(); this.busy = 0; };
  }
  ask(o: Omit<Order, 'id' | 'folder'>): Promise<ArrayBuffer | undefined> { const id = ++this.n; this.busy++; return new Promise((ok, no) => { this.open.set(id, { ok, no }); this.w.postMessage({ ...o, id, folder: FOLDER }, o.data ? [o.data] : []); }); }
  end() { this.w.terminate(); }
}

export class Ready {
  private entries: Record<string, Entry> = {}; private files = new Set<string>(); private hands: Hand[] = []; private jobs: Job[] = []; private saving: Promise<void> | null = null; private full = false;
  /** textures that came out of the store, and those that were not there */ found = 0; missed = 0;

  private constructor(private gpu: Gpu, private dir: FileSystemDirectoryHandle) {}

  static async open(gpu: Gpu): Promise<Ready | null> {
    // without the blocks of the graphics card the textures would be four times as large
    if (!gpu.bc || !navigator.storage?.getDirectory || typeof Worker === 'undefined') return null;
    try { const r = new Ready(gpu, await (await navigator.storage.getDirectory()).getDirectoryHandle(FOLDER, { create: true })); await r.read(); return r; } catch { return null; }
  }
  private async read() {
    try { const o = JSON.parse(await (await (await this.dir.getFileHandle(INDEX)).getFile()).text()); this.entries = o && typeof o === 'object' ? o : {}; } catch { this.entries = {}; } this.files = new Set(Object.values(this.entries).flatMap(e => e.from));
  }
  /** This file has been unpacked already, nobody needs to fetch it. */
  has(path: string, hash: string) { return this.files.has(`${path}?${hash}`); }
  get size() { return Object.values(this.entries).reduce((n, e) => n + e.bytes, 0); }

  // ---------------------------------------------------------------- out of the store
  async get(name: string): Promise<GPUTexture | null> {
    const e = this.entries[name]; if (!e) { this.missed++; return null; }
    try {
      while (this.hands.length < READERS && !this.hands.some(h => !h.busy)) this.hands.push(new Hand()); const hand = this.hands.reduce((a, b) => b.busy < a.busy ? b : a), data = await hand.ask({ do: 'read', file: name, bytes: e.bytes }), d = this.gpu.device, U = GPUTextureUsage, { list, bytes } = levels(e);
      const t = d.createTexture({ size: [e.w, e.h, e.layers], format: e.format, mipLevelCount: e.mips, usage: U.TEXTURE_BINDING | U.COPY_DST, label: e.label });
      // a large level goes in strips, small ones together
      for (let layer = 0; layer < e.layers; layer++) for (let k = 0; k < list.length;) {
        const q = list[k], side = q.h / q.down; if (q.row * q.down > PORTION) { const step = Math.max(1, Math.floor(PORTION / q.row)); for (let y = 0; y < q.down; y += step) { const n = Math.min(step, q.down - y); await this.gpu.flow.send(q.row * n, () => d.queue.writeTexture({ texture: t, mipLevel: q.m, origin: [0, y * side, layer] }, data!, { offset: layer * bytes + q.at + y * q.row, bytesPerRow: q.row, rowsPerImage: n }, [q.w, n * side])); } k++; continue; }
        const from = k; let n = 0; do n += list[k].row * list[k++].down; while (k < list.length && n < PORTION);
        await this.gpu.flow.send(n, () => { for (const q of list.slice(from, k)) d.queue.writeTexture({ texture: t, mipLevel: q.m, origin: [0, 0, layer] }, data!, { offset: layer * bytes + q.at, bytesPerRow: q.row, rowsPerImage: q.down }, [q.w, q.h]); });
      }
      this.found++; return t;
    } catch (x) { console.warn(`${name} has to be unpacked again:`, String(x)); delete this.entries[name]; this.missed++; return null; }
  }
  /** The start is over: the readers may go. */
  rest() { for (const h of this.hands.splice(0)) if (!h.busy) h.end(); else this.hands.push(h); }

  // ---------------------------------------------------------------- into the store
  keep(name: string, plan: Plan, texture: GPUTexture) { if (!this.full && !this.jobs.some(j => j.name === name)) this.jobs.push({ name, plan, texture }); }
  get waiting() { return this.jobs.length; }

  /** Saves what is waiting, a little at a time, as long as `may` says so; goes on at the next call. */
  save(may: () => boolean): Promise<void> { return this.saving ??= this.work(may).catch(e => { console.warn('unpacked pictures are not kept:', String(e)); }).finally(() => { this.saving = null; }); }
  private async work(may: () => boolean) {
    if (!this.jobs.length) return; const need = this.jobs.reduce((n, j) => n + levels(j.plan).bytes * j.plan.layers, 0), e = await navigator.storage.estimate?.().catch(() => null); if (e?.quota && e.quota - (e.usage ?? 0) < need * 1.5) { this.full = true; this.jobs.length = 0; return; }
    const hand = new Hand(); let news: Record<string, Entry> = {}; const enter = async () => { const n = news; news = {}; if (Object.keys(n).length) await this.enter(n); };
    try {
      while (this.jobs.length && may()) {
        const j = this.jobs[0], { list, bytes } = levels(j.plan), all = bytes * j.plan.layers; await hand.ask({ do: 'begin', file: j.name, bytes: all }); let whole = true;
        // several small levels go in one piece, a large level in several
        for (let layer = 0; layer < j.plan.layers && whole; layer++) for (const q of list) {
          const step = Math.max(1, Math.floor(CHUNK / q.row)); for (let y = 0; y < q.down && whole; y += step) { while (!may() && whole) await new Promise(r => setTimeout(r, 500)); const n = Math.min(step, q.down - y), b = await this.fetch(j.texture, j.plan.format, q, layer, y, n); if (!b) whole = false; else await hand.ask({ do: 'write', file: j.name, bytes: all, at: layer * bytes + q.at + y * q.row, data: b }); } if (!whole) break;
        }
        this.jobs.shift(); await hand.ask({ do: whole ? 'end' : 'drop', file: j.name, bytes: all }); if (whole) { news[j.name] = { ...j.plan, bytes: all }; if (Object.keys(news).length >= 12) await enter(); }
      }
    } catch (x) { this.full = true; this.jobs.length = 0; throw x; } finally { await enter().catch(() => {}); hand.end(); }
  }
  /** Rows of blocks from the graphics card; null = the texture is gone. */
  private async fetch(texture: GPUTexture, format: GPUTextureFormat, q: { m: number; across: number; down: number; row: number }, layer: number, y: number, n: number): Promise<ArrayBuffer | null> {
    const d = this.gpu.device, [side] = block(format), wide = Math.ceil(q.row / 256) * 256, b = d.createBuffer({ size: wide * n, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ, label: 'to the store' });
    d.pushErrorScope('validation'); const enc = d.createCommandEncoder(); enc.copyTextureToBuffer({ texture, mipLevel: q.m, origin: [0, y * side, layer] }, { buffer: b, bytesPerRow: wide, rowsPerImage: n }, [q.across * side, n * side]); d.queue.submit([enc.finish()]); const bad = d.popErrorScope();      // no other scope can get between these two
    if (await bad) { b.destroy(); return null; } await b.mapAsync(GPUMapMode.READ); const from = new Uint8Array(b.getMappedRange()), out = new Uint8Array(q.row * n); if (wide === q.row) out.set(from); else for (let r = 0; r < n; r++) out.set(from.subarray(r * wide, r * wide + q.row), r * q.row); b.unmap(); b.destroy(); return out.buffer;
  }

  // ---------------------------------------------------------------- the index
  /** Several pages may be open: whoever changes the index reads it again first. */
  private async change(f: () => void | Promise<void>) {
    const go = async () => { await this.read(); await f(); const w = await (await this.dir.getFileHandle(INDEX, { create: true })).createWritable(); await w.write(JSON.stringify(this.entries)); await w.close(); this.files = new Set(Object.values(this.entries).flatMap(e => e.from)); };
    if (navigator.locks) await navigator.locks.request(FOLDER, go); else await go();
  }
  private enter(news: Record<string, Entry>) { return this.change(() => { Object.assign(this.entries, news); }); }
  /** Throws away what is not needed any more: textures of files that have changed, and files that no index knows. good: is this (path?fingerprint) still a file of the game? */
  async tidy(good: ((from: string) => boolean) | null) {
    if (this.saving || this.jobs.length) return; try {
      const old = good ? Object.entries(this.entries).filter(([, e]) => !e.from.every(good)).map(([k]) => k) : this.older(), lost: string[] = []; for await (const k of (this.dir as unknown as { keys(): AsyncIterable<string> }).keys()) if (k !== INDEX && !this.entries[k]) lost.push(k);
      if (old.length) await this.change(() => { for (const k of old) delete this.entries[k]; }); for (const k of [...old, ...lost]) await this.dir.removeEntry(k).catch(() => { /* another page has it open */ });
    } catch { /* next time */ }
  }
  /** Without a list of the files: of several textures out of the same paths only the one that was entered last is good. */
  private older(): string[] { const last = new Map<string, string>(), old: string[] = []; for (const [k, e] of Object.entries(this.entries)) { const paths = e.from.map(f => f.split('?')[0]).join(' '), was = last.get(paths); if (was) old.push(was); last.set(paths, k); } return old; }
}
