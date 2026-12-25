/**
 * The data files of the finished game. tools/manifest.mjs writes a list of them (path, size, fingerprint, pieces of the large ones). With that list everything that the wanted stage needs is downloaded side by side from the first moment on,
 * is counted for the progress, and stays in the browser: the next visit reads it from there, only files whose fingerprint has changed are loaded again. Which file belongs to which stage is said in src/world/stages.ts and nowhere else.
 *
 * Without a list (development) this is the plain Loader: a file is fetched when somebody asks for it.
 */
import { Loader } from '../core/loader.ts';
import { useful } from '../world/lights.ts';
import { needs, ownerOf, type Stage } from '../world/stages.ts';

interface Item { path: string; bytes: number; hash: string; /** cut into so many pieces: path.0, path.1 … */ parts?: number }
interface List { /** size of a piece */ part: number; files: Item[] }
/** What was made out of a file on an earlier visit, so that the file itself is not needed (src/core/ready.ts). */
export interface Made { has(path: string, hash: string): boolean }

const STORE = 'trollvei-84', LANES = 8;
/** The film look, the rain and the pages of the interface fetch their few files by themselves. */
const OWN = /^(grade|rain|ui)\//;
/** The road first, for the drawing in the menu; then the longest work. */
const ORDER = [/\/(track|run)\./, /^car\//, /^veg\//, /./], rank = (p: string) => ORDER.findIndex(r => r.test(p));
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));

export class Files extends Loader {
  /** files of the wanted stages that nobody has asked for */
  get unused() { return this.items.filter(q => this.complete.has(q.path) && !this.asked.has(q.path)).map(q => q.path); }
  /** bytes that came over the network and out of the browser's store */
  network = 0; stored = 0;
  /** everything in the list, for all stages */ private items: Item[] = []; private byPath = new Map<string, Item>(); private part = 0; private made: Made | null = null;
  /** what is still to be fetched ahead; what was fetched ahead and nobody has asked for yet */ private queue: Item[] = []; private here = new Map<string, Promise<Uint8Array>>(); private lanes = 0; private asked = new Set<string>(); private busy = new Set<string>(); private complete = new Set<string>(); private store: Cache | null = null; private keep = false;
  /** bytes of every file that have arrived; the files that count for the progress */ private got = new Map<string, number>(); private counted = new Set<string>(); private sum = 0; private all = 0; private wire = false;

  override async init(made: Made | null = null) {
    this.made = made; let list: List; try { const r = await fetch(this.base + 'manifest.json', { cache: 'no-cache' }); if (!r.ok) { void r.body?.cancel(); return; } list = await r.json() as List; } catch { return; }
    this.part = list.part; this.items = list.files.filter(q => !OWN.test(q.path)); for (const q of this.items) this.byPath.set(q.path, q); await this.open();
  }
  override hash(path: string) { return this.byPath.get(path)?.hash ?? null; }
  override get total() { return this.all; }
  /** "48 of 190 MB" while something comes over the network */
  get note() { const mb = (n: number) => (n / 1e6).toFixed(0); return this.wire && this.sum < this.all ? `${mb(this.sum)} of ${mb(this.all)} MB` : ''; }
  /** Does anything come over the network? */
  get online() { return this.wire; }

  /** Fetches ahead what all stages share and what this one needs, as far as it is not here yet. Files of another stage that nobody has started to fetch are forgotten. The progress counts from here. */
  want(stage: Stage) {
    const list = this.items.filter(q => { const o = ownerOf(q.path); return (o ? needs(stage, q.path) : !this.complete.has(q.path) && useful(stage.light, q.path)) && !this.made?.has(q.path, q.hash); }), coming = (q: Item) => this.here.has(q.path) || this.busy.has(q.path);
    this.counted = new Set(list.map(q => q.path)); this.sum = list.reduce((n, q) => n + (coming(q) ? this.got.get(q.path) ?? 0 : 0), 0); this.wire &&= this.busy.size > 0; this.all = list.reduce((n, q) => n + q.bytes, 0); this.queue = list.filter(q => !coming(q)).sort((a, b) => rank(a.path) - rank(b.path)); while (this.lanes < LANES && this.queue.length) this.next();
  }

  override bytes(path: string): Promise<Uint8Array> {
    // not in the list: it does not exist. Asking would be wrong, some web hosts answer with the start page
    const q = this.byPath.get(path); if (!q) return this.items.length && !OWN.test(path) ? Promise.reject(new Error(`404 ${this.base}${path}`)) : super.bytes(path);
    // whoever has the bytes keeps them, not this list; a second question reads the file from the store again
    this.asked.add(path); const p = this.here.get(path); if (p) { this.here.delete(path); return p; } this.queue = this.queue.filter(x => x !== q); return this.load(q);
  }
  /** Everything is loaded: forget the bytes that nobody has asked for. */
  release() { this.here.clear(); this.queue.length = 0; }
  /** Is this (path?fingerprint) a file of the game? null = there is no list. */
  get known(): ((from: string) => boolean) | null { return this.items.length ? from => { const [path, hash] = from.split('?'); return this.byPath.get(path)?.hash === hash; } : null; }
  /** Some time after the start: throw old versions out of the store. */
  async tidy() {
    const s = this.store; if (!s) return; const good = new Set(this.items.map(q => this.key(q))), root = new URL(this.base, location.href).href;
    try { for (const r of await s.keys()) if (r.url.startsWith(root) && !good.has(r.url)) await s.delete(r); } catch { /* next time */ }
  }

  private next() { const q = this.queue.shift(); if (!q) return; this.lanes++; const p = this.load(q), on = () => { this.lanes--; this.next(); }; this.here.set(q.path, p); p.then(on, () => { if (this.here.get(q.path) === p) this.here.delete(q.path); on(); }); }      // what did not arrive is fetched again when somebody asks for it

  // ---------------------------------------------------------------- one file
  private key(q: Item) { return new URL(`${this.base}${q.path}?h=${q.hash}`, location.href).href; }
  private count(q: Item, n: number) { const was = this.got.get(q.path) ?? 0; this.got.set(q.path, n); if (!this.counted.has(q.path)) return; this.sum = Math.min(this.all, this.sum + n - was); this.onProgress(this.sum / this.all, q.path); }
  private async load(q: Item): Promise<Uint8Array> {
    this.got.set(q.path, 0); this.busy.add(q.path); try { const b = await this.get(q); this.complete.add(q.path); return b; } finally { this.busy.delete(q.path); }
  }
  private async get(q: Item): Promise<Uint8Array> {
    if (this.store) try { const r = await this.store.match(this.key(q)); if (r) { const b = new Uint8Array(await r.arrayBuffer()); if (b.length === q.bytes) { this.stored += b.length; this.count(q, b.length); return b; } } } catch { /* then from the network */ }
    this.wire = true; const out = new Uint8Array(q.bytes), n = q.parts ?? 1, got = new Array(n).fill(0), url = (i: number) => `${this.base}${q.path}${q.parts ? '.' + i : ''}?v=${q.hash}`;
    await Promise.all(got.map((_, i) => this.piece(url(i), out.subarray(i * this.part * +(n > 1), n > 1 ? Math.min((i + 1) * this.part, q.bytes) : q.bytes), k => { got[i] = k; this.count(q, got.reduce((a, b) => a + b)); })));
    this.network += q.bytes; if (this.store && this.keep) this.store.put(this.key(q), new Response(out as BlobPart as Blob, { headers: { 'content-length': String(q.bytes) } })).catch(() => { this.keep = false; }); return out;
  }
  /** Fills `out` from an address; tries again when the connection breaks. */
  private async piece(url: string, out: Uint8Array, tell: (n: number) => void) {
    let why: unknown; for (let k = 0; k < 4; k++) try {
      const r = await fetch(url, { cache: k ? 'reload' : this.keep ? 'no-store' : 'default' }); if (!r.ok) throw new Error(`${r.status} ${url}`); let n = 0; const add = (b: Uint8Array) => { if (n + b.length > out.length) throw new Error(`more than ${out.length} bytes: ${url}`); out.set(b, n); n += b.length; tell(n); };
      if (r.body) { const s = r.body.getReader(); try { for (;;) { const { done, value } = await s.read(); if (done) break; add(value); } } catch (e) { s.cancel().catch(() => {}); throw e; } } else add(new Uint8Array(await r.arrayBuffer()));
      if (n !== out.length) throw new Error(`${n} of ${out.length} bytes: ${url}`); return;
    } catch (e) { why = e; tell(0); if (/^Error: 4\d\d /.test(String(e))) break; await wait(500 * (k + 1)); }
    throw why;
  }

  /** The store of the browser: large and lasting. When the disk is full, or in a private window, the ordinary cache has to do. */
  private async open() {
    try {
      if (!('caches' in self)) return; const s = await caches.open(STORE), have = new Set((await s.keys()).map(r => r.url)); let missing = 0; for (const q of this.items) if (!have.has(this.key(q))) missing += q.bytes; this.store = s;
      const e = await navigator.storage?.estimate?.().catch(() => null); this.keep = !e?.quota || e.quota - (e.usage ?? 0) > missing * 1.2;
    } catch { this.store = null; this.keep = false; }
  }
}
