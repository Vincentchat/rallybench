/**
 * Helpers that work beside the page, so that the menu stays smooth while the game loads:   const bytes = await hand('unpack', packed)
 *
 * What they can do is in jobs.ts. They come with the first job and go when there has been nothing to do for a while. Without workers (Node, a very strict browser) the same work is done on the spot.
 */
import { JOBS, type Job, type Jobs } from './jobs.ts';

export interface Task { id: number; job: Job; from: unknown }
export interface Done { id: number; result?: unknown; error?: string }
interface Helper { w: Worker; open: Map<number, Task & { ok(r: unknown): void; no(e: unknown): void }> }

const HELPERS = 3, REST = 5000, team: Helper[] = []; let never = typeof Worker === 'undefined' || typeof document === 'undefined', count = 0, bed: ReturnType<typeof setTimeout> | undefined;
const here = (t: Task) => (JOBS[t.job] as (from: unknown) => Promise<unknown>)(t.from);

function helper(): Helper {
  const idle = team.find(h => !h.open.size); if (idle) return idle; if (team.length >= HELPERS) return team.reduce((a, b) => b.open.size < a.open.size ? b : a);
  const h: Helper = { w: new Worker(new URL('./hands.worker.ts', import.meta.url), { type: 'module', name: 'helper' }), open: new Map() }; team.push(h);
  h.w.onmessage = (e: MessageEvent<Done>) => { const q = h.open.get(e.data.id); h.open.delete(e.data.id); if (e.data.error === undefined) q?.ok(e.data.result); else q?.no(new Error(e.data.error)); clearTimeout(bed); if (team.every(x => !x.open.size)) bed = setTimeout(() => { for (const x of team.splice(0)) x.w.terminate(); }, REST); };
  // no helper, no harm: then the page does it
  h.w.onerror = () => { never = true; h.w.terminate(); team.splice(team.indexOf(h), 1); for (const q of h.open.values()) here(q).then(q.ok, q.no); h.open.clear(); };
  return h;
}

export function hand<J extends Job>(job: J, from: Parameters<Jobs[J]>[0]): Promise<Awaited<ReturnType<Jobs[J]>>> {
  const t: Task = { id: ++count, job, from }; let h: Helper; try { if (never) return here(t) as never; h = helper(); } catch { never = true; return here(t) as never; }
  clearTimeout(bed); return new Promise((ok, no) => { h.open.set(t.id, { ...t, ok: ok as (r: unknown) => void, no }); h.w.postMessage(t); });
}
