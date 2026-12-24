/** WGSL text that every shader of the world starts with: uniforms, soft light, sky and fog, materials, sun. */
import frame from './wgsl/frame.wgsl?raw';
import mirrors from './wgsl/ends.wgsl?raw';
import noMirrors from './wgsl/ends_map.wgsl?raw';
import ambient from './wgsl/ambient.wgsl?raw';
import brdf from './wgsl/brdf.wgsl?raw';
import surface from './wgsl/surface.wgsl?raw';
import sun from './wgsl/sun.wgsl?raw';
import light from './wgsl/light.wgsl?raw';
import around from './wgsl/around.wgsl?raw';
import beside from './wgsl/outside_light.wgsl?raw';
import { stageHere } from '../world/stages';

/** What lies behind the ends of the stage, and where its light is found. The page shows one stage as long as it lives. */
const { map } = stageHere(), ends = map ? `const MAP_AT = vec2f(${map.x0.toFixed(3)}, ${((map.y0 + map.y1) / 2).toFixed(3)});\nconst LIGHT_END: f32 = ${(map.x1 - map.x0 - .01).toFixed(3)};\n` + noMirrors : mirrors;

export const SHARED = [frame, ends, ambient, brdf, surface, sun, light, beside].join('\n');
/** For road, ditch water, props: uses group 1. */
export const SHARED_GROUND = SHARED + '\n' + around;
