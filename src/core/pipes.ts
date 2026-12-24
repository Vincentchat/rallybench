/**
 * The shader programs of a part of the picture, by name.
 *
 * The graphics driver needs up to a second for one of them, and those that are asked for in the middle of a picture are built one after the other, while everything waits. So a part says in its load() which ones its pictures will need, for all views of the world (Renderer.worlds):
 * they are built side by side then, behind the menu.
 *
 *   await Promise.all(R.worlds.map(v => pipes.ahead(nameFor(v), () => descriptorFor(v))))     in load()
 *   pass.setPipeline(pipes.get(nameFor(v), () => descriptorFor(v)))                            in a picture
 *
 * One that was forgotten is built when it is needed. The picture is right then too, but it comes late; `late` remembers its name, and tools/check_stages.mjs complains about it.
 */
export class Pipes {
  /** built in the middle of a picture, for all parts */
  static readonly late: string[] = [];
  private device: GPUDevice; private made = new Map<string, GPURenderPipeline>(); private coming = new Map<string, Promise<void>>();

  constructor(device: GPUDevice) { this.device = device; }

  /** Several views may ask for the same one. */
  ahead(name: string, describe: () => GPURenderPipelineDescriptor): Promise<void> {
    if (this.made.has(name)) return Promise.resolve(); let p = this.coming.get(name); if (!p) this.coming.set(name, p = this.device.createRenderPipelineAsync(describe()).then(q => { if (!this.made.has(name)) this.made.set(name, q); })); return p;
  }
  get(name: string, describe: () => GPURenderPipelineDescriptor): GPURenderPipeline {
    let p = this.made.get(name); if (!p) { const q = describe(); Pipes.late.push(q.label ?? name); this.made.set(name, p = this.device.createRenderPipeline(q)); } return p;
  }
}
