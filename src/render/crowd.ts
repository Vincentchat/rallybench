/** What the other cars of a race do to the light around them: how much sky they hide from the ground, what their lamps and the flames at their exhausts light up.
 *
 *  The own car is asked for all that in every point of the picture (wgsl/outside_light.wgsl). Seven more of them would cost as much as the whole rest of the world. So they are drawn once per picture into two small maps, seen from above, and the shaders of the world read one place of them:
 *  the same work for one car as for seven, and none at all for somebody who drives alone (F.crowd.w = 0). The drawing is in wgsl/crowd.wgsl, the reading in wgsl/crowd_read.wgsl. */
import { target, type Gpu } from '../core/gpu';
import { HDR } from './layouts';
import type { FrameInput } from './parts';

/** Metres along one side of the map; how far in front of the camera its middle lies; texels of the lamps and of shade and flames; the corner moves in whole steps of so many metres, so that nothing swims. */
const SIZE = 128, AHEAD = 40, LAMPS = 512, SHADE = 1024, STEP = 1, SHADE_FORMAT: GPUTextureFormat = 'rgba8unorm';
/** Where F.crowd stands in the uniforms of the frame, in numbers. */
export const CROWD = 188;

export class Crowd {
  /** front lamps: light on a surface that faces them, on level ground; the same for the tail lamps */ readonly lamps: GPUTexture; /** light of the flames; share of the sky that is left */ readonly shade: GPUTexture;
  private pipes: GPURenderPipeline[] = [];
  constructor(private gpu: Gpu) { this.lamps = target(gpu.device, { w: LAMPS, h: LAMPS, format: HDR, label: 'lamps of the others' }); this.shade = target(gpu.device, { w: SHADE, h: SHADE, format: SHADE_FORMAT, label: 'shade of the others' }); }

  /** m = the shaders of the passes. */
  async build(m: GPUShaderModule, frame: GPUBindGroupLayout) {
    const d = this.gpu.device, layout = d.createPipelineLayout({ bindGroupLayouts: [frame] }), add: GPUBlendComponent = { srcFactor: 'one', dstFactor: 'one' }, pipe = (name: string, format: GPUTextureFormat, alpha: GPUBlendComponent) => d.createRenderPipelineAsync({ label: name, layout, vertex: { module: m, entryPoint: name + '_vertex' }, fragment: { module: m, entryPoint: name, targets: [{ format, blend: { color: add, alpha } }] } });
    this.pipes = await Promise.all([pipe('crowd_lamps', HDR, add), pipe('crowd_shade', SHADE_FORMAT, { srcFactor: 'zero', dstFactor: 'src-alpha' })]);
  }

  /** Which part of the world it shows: into the numbers of the frame. */
  place(i: FrameInput, f: Float32Array, any: boolean) { const m = i.camera, at = (k: number) => Math.round((m[12 + k] - m[8 + k] * AHEAD - SIZE / 2) / STEP) * STEP; f[CROWD] = at(0); f[CROWD + 1] = at(1); f[CROWD + 2] = 1 / SIZE; f[CROWD + 3] = any && this.pipes.length ? 1 : 0; }

  /** group = the frame without these two maps, count = places in F.others. */
  encode(enc: GPUCommandEncoder, group: GPUBindGroup, count: number, stamps: (label: string) => GPURenderPassTimestampWrites | undefined) {
    if (!count || !this.pipes.length) return; const pass = (out: GPUTexture, a: number, pipe: GPURenderPipeline, corners: number, label: string) => { const p = enc.beginRenderPass({ label, colorAttachments: [{ view: out.createView(), loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, a] }], timestampWrites: stamps(label) }); p.setPipeline(pipe); p.setBindGroup(0, group, [0]); p.draw(corners, count); p.end(); };
    pass(this.lamps, 0, this.pipes[0], 12, 'lamps of the others'); pass(this.shade, 1, this.pipes[1], 6, 'shade of the others');
  }
}
