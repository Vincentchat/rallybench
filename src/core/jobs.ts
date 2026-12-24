/** Work that needs no graphics card and nothing of the page. It is done by the helpers of hands.ts, or on the spot where there are none (Node). Whatever a new stage has to calculate for long can become another job here: bytes in, bytes out. */
import { MeshoptDecoder } from 'meshoptimizer/decoder';

export const AS_IT_IS: ImageBitmapOptions = { colorSpaceConversion: 'none', premultiplyAlpha: 'none', imageOrientation: 'none' };
/** an array of a data file (pack.ts) as it lies in the file */
export interface Packed { codec: 'gz' | 'mvgz' | 'migz'; count: number; stride: number; bytes: Uint8Array }

const gunzip = async (b: Uint8Array) => new Uint8Array(await new Response(new Blob([b as BlobPart]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());

export const JOBS = {
  /** AVIF, WebP, PNG, JPEG to pixels; the values stay as they are in the file */
  picture: (bytes: Uint8Array): Promise<ImageBitmap> => createImageBitmap(new Blob([bytes as BlobPart]), AS_IT_IS),
  unpack: async ({ codec, count, stride, bytes }: Packed): Promise<Uint8Array> => {
    const z = await gunzip(bytes); if (codec === 'gz') return z; await MeshoptDecoder.ready; const out = new Uint8Array(count * stride);
    if (codec === 'mvgz') MeshoptDecoder.decodeVertexBuffer(out, count, stride, z); else MeshoptDecoder.decodeIndexBuffer(out, count, stride, z); return out;
  },
};
export type Jobs = typeof JOBS; export type Job = keyof Jobs;
