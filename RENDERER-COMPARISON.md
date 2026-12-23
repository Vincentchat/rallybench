# Renderer comparison: RallyBench, Afterlight, Racer-Game

Date: 2026-12-23

## Summary

| | RallyBench | Afterlight | Racer-Game |
| --- | --- | --- | --- |
| Strongest at | Realism in one outdoor scene, lots of vegetation | Materials, reflections and water in an interior | Breadth of features and reuse across games |
| Lighting | Mostly baked (Blender Cycles) | Baked (own baker), plus reflection probes | Computed live |
| Flexibility | Low: one stage, one car, one weather | Looks low: built for one scene | High: tracks and weather change without rebaking |

There is no single winner. The three were built for different problems, and none of them was benchmarked.

## How this was checked

| Project | Source of the findings | Not done |
| --- | --- | --- |
| RallyBench | README, `docs/ARCHITECTURE.md`, `package.json`, file list; started and loaded to the main menu | Not profiled, claims not checked line by line in the code |
| [Afterlight](https://afterlight-piscine-des-ormes.openai.chatgpt.site/) | Loading screen and menus, plus its shipped (minified) JavaScript | Not played by me, no frame-rate measurement |
| Racer-Game (`C:\Users\Vincent\Documents\Claude\Racer-Game`) | `games/racer/ARCHITECTURE.md`, `packages/README.md`, post-processing settings | Not run |

## Side by side

| Area | RallyBench | Afterlight | Racer-Game |
| --- | --- | --- | --- |
| Graphics base | Raw WebGPU | Own WebGPU context and custom shaders, partly Three.js r185 | Three.js r187 `WebGPURenderer` with DreamP modules |
| Shader language | WGSL | GLSL, translated to WGSL in the browser (glslang, naga) | TSL (Three.js shading language) |
| Build | Vite | Bundled, build tool not identified | No build step |
| Shadows | Sun shadow cascades | Shadow maps (sun or moon) | Sun cascades |
| Reflections | Live cube map, flat mirror on the road | Probes fitted to the room, blurred by surface roughness | Screen-space reflections (medium tier and up) |
| Indirect light | Baked light map, light volume, cabin light for 24 directions | Baked, with a "Bounced light" switch | Ambient occlusion (medium and up), screen-space bounce light (high and up) |
| Fog and shafts | Height fog with light shafts | Ray-marched light shafts | Sky haze and clouds; volumetric fog module not wired into the racer |
| Water and effects | GPU windscreen water, wiper, spray, mud, smoke | Caustics, ripples, droplets | Particles and speed effects |
| Geometry | A compute pass picks plants and detail levels | No indirect draw calls found | GPU-culled scatter exists as a module; not a racer dependency |
| Anti-aliasing | Temporal with upscaling | Temporal, hybrid, "advanced", FXAA | TAA with upscaling (medium and up), FXAA on low |
| Post-processing | Bloom, flare, halation, film curve, grain | Sharpening, HDR output option | Bloom, motion blur, lens flare, AgX tonemapping |
| Quality settings | Picture size chosen by measuring the machine | Five presets and feature switches | Five tiers |

## Strengths and limits

### RallyBench
- **Strengths:** separate world and cockpit layers, each with its own anti-aliasing and motion blur; path-traced quality baked light; 494,000 plants with detail levels.
- **Limits:** changing the scene, weather or car means baking again. About 215 MB of assets.

### Afterlight
- **Strengths:** reflection probes that follow surface roughness; detailed hand-written material shaders; water and caustics.
- **Limits:** baked for its scene. Shader translation in the browser adds work at load time.
- **Safety note:** Avast WebShield blocked this address as `URL:Phishing`. It loaded after Avast was removed. I saw a game menu and no sign-in form, which does not prove the warning was wrong. Do not enter personal details there.

### Racer-Game
- **Strengths:** reusable engine modules, live sky, weather and clouds, quality tiers, many screen-space effects.
- **Limits:** live lighting is unlikely to match baked light in a fixed scene at the same frame cost. Much of the base comes from Three.js.

## Ideas worth borrowing

1. **From Afterlight:** roughness-aware reflection probes, for wet paint and puddles.
2. **From Afterlight:** in-game switches for individual effects.
3. **From RallyBench, for Racer-Game:** a separate cockpit layer, if the first-person view matters.

## Next step if you want numbers

Run all three on the same machine at the same resolution and record GPU time per frame. That would replace the judgements above on cost with measurements.
