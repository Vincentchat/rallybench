/** One number for everything that happens before a stage can be driven: bytes that have arrived and work that is done, with the name of what is still missing. */

/** Name of the part that a file belongs to, for the loading screen. */
const PARTS: [RegExp, string][] = [[/^(car|audio|rain|grade)\//, ''], [/\/(road|tex|litter)/, 'Road'], [/\/(land|props)/, 'Land'], [/\/scatter|^veg\//, 'Forest'], [/\/(light|ground)|^sky\//, 'Light'], [/\/?sun\//, 'Sun']], FOLDERS: Record<string, string> = { car: 'Car', audio: 'Sound', rain: 'Rain', grade: 'Film' };
export const partOf = (file: string) => PARTS.find(p => p[0].test(file))?.[1] || FOLDERS[file.split('/')[0]] || 'Stage';

/** Everything that has to be done, with its name and the time that it takes in comparison. It is known from the beginning, so that the figure moves evenly and does not stand at 99 % while the longest work is still to come. */
export type Plan = Record<string, [title: string, weight: number]>;
/** the first stage of a visit, with everything that the stages share */
export const FIRST_PLAN: Plan = { track: ['Stage', .3], core: ['Car', 5], ground: ['Road', 3], props: ['Land', 1], sun: ['Sun', 1], outside: ['Car', 1], bits: ['Water and smoke', 1.5], probes: ['Reflections', 1], rain: ['Rain', 1], fx: ['Water and smoke', 2.5], ghost: ['Car', .5], sound: ['Sound', .3], stage: ['Stage', 1.5], try: ['Shaders', 2], warm: ['Shaders', 3] };
/** another stage */
export const NEXT_PLAN: Plan = { track: ['Stage', .5], stage: ['Stage', 3], warm: ['Shaders', 1.5] };

interface Job { title: string; weight: number; /** 0 … 1 */ done: number; running: boolean }

export class Loading {
  private jobs = new Map<string, Job>(); private bytes = 0; private shown = 0; private file = '';
  /** Milliseconds from the start until each job was finished. */
  readonly times: Record<string, number> = {}; private t0 = performance.now(); private show: (progress: number, step: string, detail: string) => void; private note: () => string; private wire: () => boolean;
  /** note = second line for the time of the download, for example "48 of 190 MB"; wire = do the files come over the network, or were they here already? */
  constructor(plan: Plan, show: (progress: number, step: string, detail: string) => void, note: () => string = () => '', wire: () => boolean = () => false) { this.show = show; this.note = note; this.wire = wire; for (const [k, [title, weight]] of Object.entries(plan)) this.jobs.set(k, { title, weight, done: 0, running: false }); }

  /** Share of the bytes that have arrived, name of the last file (for Loader.onProgress). */
  arrived = (share: number, file: string) => { this.bytes = share; this.file = file; this.tell(); };

  /** Runs work and counts it; work that is not in the plan is only measured. */
  async run<T>(name: string, work: () => Promise<T> | T): Promise<T> {
    const j = this.jobs.get(name); if (j) j.running = true; this.tell(); try { return await work(); } finally { if (j) { j.done = 1; j.running = false; } this.times[name] = Math.round(performance.now() - this.t0); this.tell(); }
  }
  /** The same for a part without which the game can still be played: a failure is written to the console. */
  async tryRun<T>(name: string, work: () => Promise<T> | T): Promise<T | null> { try { return await this.run(name, work); } catch (e) { console.warn(`${name}: not there:`, String(e)); return null; } }
  /** How far long work is, 0 … 1. */
  part(name: string, done: number) { const j = this.jobs.get(name); if (j?.running) { j.done = Math.max(j.done, Math.min(.98, done)); this.tell(); } }

  private tell() {
    let all = 0, done = 0, now = ''; for (const j of this.jobs.values()) { all += j.weight; done += j.weight * j.done; if (j.running) now ||= j.title; }
    // over the network the download is the longer part, out of the browser's store it takes a moment; never backwards
    const load = this.wire() ? .66 : .1, work = done / all; this.shown = Math.max(this.shown, Math.min(.995, this.bytes > 0 ? load * this.bytes + (1 - load) * work : work)); this.show(this.shown, this.wire() && this.bytes < 1 && partOf(this.file) || now, this.note());
  }
}
