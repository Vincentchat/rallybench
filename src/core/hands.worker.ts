/** One of the helpers of hands.ts. */
import type { Done, Task } from './hands.ts';
import { JOBS } from './jobs.ts';

const scope = self as unknown as { onmessage: ((e: MessageEvent<Task>) => void) | null; postMessage(a: Done, transfer?: Transferable[]): void };
scope.onmessage = async e => {
  const { id, job, from } = e.data; try { const result = await (JOBS[job] as (from: unknown) => Promise<unknown>)(from); scope.postMessage({ id, result }, [result instanceof Uint8Array ? result.buffer as ArrayBuffer : result as ImageBitmap]); } catch (x) { scope.postMessage({ id, error: x instanceof Error ? x.message : String(x) }); }
};
