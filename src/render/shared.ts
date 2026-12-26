/** WGSL text that every shader of the world starts with: uniforms, soft light, sky and fog, materials, sun. */
import frame from './wgsl/frame.wgsl?raw';
import ends from './wgsl/ends.wgsl?raw';
import veil from './weather/veil.wgsl?raw';
import dome from './weather/dome.wgsl?raw';
import storm from './weather/storm.wgsl?raw';
import ambient from './wgsl/ambient.wgsl?raw';
import brdf from './wgsl/brdf.wgsl?raw';
import surface from './wgsl/surface.wgsl?raw';
import sun from './wgsl/sun.wgsl?raw';
import light from './wgsl/light.wgsl?raw';
import sward from './wgsl/sward.wgsl?raw';
import around from './wgsl/around.wgsl?raw';
import beside from './wgsl/outside_light.wgsl?raw';
import read from './wgsl/crowd_read.wgsl?raw';
import { besideAll } from './two';

/** No number of a stage may stand in here: compiling the shaders is the longest work of the start, so all stages share them. What is different comes with the uniforms of the light (AmbientParams, ambient.ts). They know the other cars of a race (two.ts). */
export const SHARED = [frame, ends, veil, dome, storm, ambient, brdf, surface, sun, light, sward, besideAll(beside, read)].join('\n');
/** For road, ditch water, props: uses group 1. */
export const SHARED_GROUND = SHARED + '\n' + around;
