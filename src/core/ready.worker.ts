/** The hands of ready.ts: read and write whole files in the private folder of the page, away from the thread that draws. Only a worker may use the quick way (createSyncAccessHandle), which is four times as fast as any other. */
import type { Answer, Order } from './ready';

/** A file that is open; `mode` lets several pages read the same one, browsers that do not know it open it alone. */
interface Access { read(to: ArrayBuffer | Uint8Array, o?: { at: number }): number; write(from: ArrayBuffer | Uint8Array, o?: { at: number }): number; truncate(n: number): void; flush(): void; close(): void; getSize(): number }
const access = (f: FileSystemFileHandle, mode?: string) => (f as unknown as { createSyncAccessHandle(o?: { mode: string }): Promise<Access> }).createSyncAccessHandle(mode ? { mode } : undefined);

let folder: Promise<FileSystemDirectoryHandle> | null = null, open: Access | null = null;
const scope = self as unknown as { onmessage: ((e: MessageEvent<Order>) => void) | null; postMessage(a: Answer, transfer?: Transferable[]): void };

async function work(q: Order): Promise<ArrayBuffer | undefined> {
  const dir = await (folder ??= navigator.storage.getDirectory().then(d => d.getDirectoryHandle(q.folder, { create: true })));
  if (q.do === 'read') {
    const a = await access(await dir.getFileHandle(q.file), 'read-only'); try { if (a.getSize() !== q.bytes) throw new Error(`${a.getSize()} of ${q.bytes} bytes`); const b = new ArrayBuffer(q.bytes); if (a.read(b, { at: 0 }) !== q.bytes) throw new Error('cut short'); return b; } finally { a.close(); }
  }
  if (q.do === 'begin') { open?.close(); open = null; open = await access(await dir.getFileHandle(q.file, { create: true })); open.truncate(q.bytes); }
  if (q.do === 'write' && (!open || open.write(q.data!, { at: q.at! }) !== q.data!.byteLength)) throw new Error('the disk is full');
  if (q.do === 'end') { open?.flush(); open?.close(); open = null; }
  if (q.do === 'drop') { open?.close(); open = null; await dir.removeEntry(q.file).catch(() => { /* it was not there */ }); }
  return undefined;
}

// one order after the other, in the order in which they come
let last: Promise<void> = Promise.resolve();
scope.onmessage = e => { const q = e.data; last = last.then(async () => { try { const b = await work(q); scope.postMessage({ id: q.id, data: b }, b ? [b] : []); } catch (x) { scope.postMessage({ id: q.id, error: String(x) }); } }); };
