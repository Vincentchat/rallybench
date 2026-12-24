/**
 * How the game loads while somebody looks at a menu.
 *
 * One process of the browser feeds the graphics card, for the game and for the menu alike. Whoever gives it a hundred megabytes at once, all shader texts in one go, or forty programs to build side by side, stops every picture until it is through with them. So nothing large is handed
 * over directly; it takes its turn here:
 *
 *   await gpu.flow.send(bytes, () => queue.writeTexture(…))     an upload, a few megabytes at most: waits until the card has taken most of what is on its way already
 *   await gpu.flow.alone(() => shader(d, code, 'fx move'))      a piece of work that cannot be divided: one at a time, and the menu gets a picture after each of them
 *   await gpu.flow.rest()                                       the same pause between two pieces of one's own
 *   await breathe()                                             before every step of a long calculation: goes on at once as long as this picture of the menu has time left, else after it
 *
 * Shader programs need no care: createRenderPipelineAsync() and createComputePipelineAsync() of the device go through build() by themselves (gpu.ts), only a few at the same time. Pictures and data files neither, as long as they come through src/core/textures.ts and src/core/loader.ts.
 * What is left for a new stage or a new part of the picture: never createRenderPipeline() without Async while loading, several shader texts one by one with alone(), and breathe() in loops that take longer than a few milliseconds.
 */
/** Bytes that may be on their way at the same time. Larger pieces go alone. */
const MOST = 12e6;
/** Milliseconds that loading may calculate per picture of the menu. */
const SLICE = 8;
/** Programs that are built at the same time: they use whole processor cores, and the browser needs some for itself. */
export const builders = (cores: number) => Math.max(2, Math.min(6, Math.floor(cores / 2) - 1));

type Device = Pick<GPUDevice, 'pushErrorScope' | 'popErrorScope'> & { queue: Pick<GPUQueue, 'onSubmittedWorkDone'> };

/** Wait until the browser has shown something. A page that nobody sees shows nothing, and its clocks nearly stand still: there it goes on at once. */
export const nextFrame = () => new Promise<void>(ok => {
  if (typeof document === 'undefined') { setTimeout(ok); return; } if (document.hidden) { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); ok(); }; c.port2.postMessage(0); return; }
  let done = false; const go = () => { if (!done) { done = true; ok(); } }; requestAnimationFrame(() => setTimeout(go, 0)); setTimeout(go, 120);
});

const waiting: (() => void)[] = []; let busy = false, used = 0, end = 0;
/** All loading shares the time that a picture of the menu leaves: whoever calculates for long asks here before every step, and only goes on when it is its turn. */
export function breathe(): Promise<void> { return new Promise(go => { waiting.push(go); if (!busy) void turns(); }); }
async function turns() {
  busy = true; while (waiting.length) {
    const now = performance.now(); if (now - end > 16) used = 0; else if (used > SLICE) { await nextFrame(); used = 0; }
    const t = performance.now(); waiting.shift()!(); await null; end = performance.now(); used += end - t;      // the step itself runs before this line goes on
  } busy = false;
}

export class Flow {
  private device: Device; private slots: number; private frame: () => Promise<void>; private way = 0; private line: { bytes: number; go: () => void }[] = []; private building = 0; private orders: (() => void)[] = []; private last: Promise<unknown> = Promise.resolve();
  constructor(device: Device, slots = 4, frame = nextFrame) { this.device = device; this.slots = slots; this.frame = frame; }

  /** Does the upload as soon as there is room for it, in the order of the calls. */
  async send<X>(bytes: number, upload: () => X): Promise<X> {
    await new Promise<void>(go => { this.line.push({ bytes, go }); this.next(); }); await breathe(); const free = () => { this.way -= bytes; this.next(); };
    try { return upload(); } finally { this.device.queue.onSubmittedWorkDone().then(free, free); }
  }
  private next() { while (this.line.length && (this.way === 0 || this.way + this.line[0].bytes <= MOST)) { const q = this.line.shift()!; this.way += q.bytes; q.go(); } }

  /** Builds a program when one of the places is free, in the order of the calls. */
  async build<X>(make: () => Promise<X>): Promise<X> {
    if (this.building >= this.slots) await new Promise<void>(go => { this.orders.push(go); }); else this.building++;
    try { return await make(); } finally { const go = this.orders.shift(); if (go) go(); else this.building--; }      // the place goes straight to the next one
  }

  /** One after the other, each with a pause behind it. */
  alone<X>(work: () => X | Promise<X>): Promise<X> { const mine = this.last.then(work), rest = () => this.rest(); this.last = mine.then(rest, rest); return mine; }

  /** The process that feeds the card has taken everything so far, and the browser has shown a picture. */
  async rest() { try { this.device.pushErrorScope('internal'); await this.device.popErrorScope(); } catch { /* the card is gone, others say so */ } await this.frame(); }
}
