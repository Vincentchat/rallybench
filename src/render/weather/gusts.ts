/** The picture of the gusts on the graphics card (gusts.wgsl). Made for every picture of the game while the new wind blows; with the wind of now it is never touched. */
import type { Gpu } from '../../core/gpu';
import { shader } from '../../core/gpu';
import type { Timer } from '../../core/gpu';
import { HDR, layoutOf } from '../layouts';
import { GUST_CONSTANTS, type Air } from './wind';
import code from './gusts.wgsl?raw';

/** One number for every 4 m. */
const SIZE = 128;

export class Gusts {
  readonly field: GPUTexture; private layout: GPUBindGroupLayout; private group: GPUBindGroup; private numbers: GPUBuffer; private pipe: GPUComputePipeline | null = null;
  constructor(private gpu: Gpu) {
    const d = gpu.device; this.field = d.createTexture({ size: [SIZE, SIZE], format: HDR, usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING, label: 'gusts' }); this.numbers = d.createBuffer({ size: 128, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST, label: 'gusts' });
    this.layout = layoutOf(gpu, 'gusts', [{ binding: 0, visibility: 4, buffer: { type: 'uniform' } }, { binding: 1, visibility: 4, storageTexture: { access: 'write-only', format: HDR } }]); this.group = d.createBindGroup({ layout: this.layout, entries: [{ binding: 0, resource: { buffer: this.numbers } }, { binding: 1, resource: this.field.createView() }] });
  }
  async build() { const d = this.gpu.device, module = await this.gpu.flow.alone(() => shader(d, GUST_CONSTANTS + code, 'gusts')); this.pipe = await d.createComputePipelineAsync({ label: 'gusts', layout: d.createPipelineLayout({ bindGroupLayouts: [this.layout] }), compute: { module, entryPoint: 'blow' } }); }
  encode(enc: GPUCommandEncoder, air: Air, timer: Timer) { if (!this.pipe) return; this.gpu.queue.writeBuffer(this.numbers, 0, air.field as BufferSource); const p = enc.beginComputePass({ label: 'gusts', timestampWrites: timer.pass('gusts') }); p.setPipeline(this.pipe); p.setBindGroup(0, this.group); p.dispatchWorkgroups(SIZE / 8, SIZE / 8); p.end(); }
}
