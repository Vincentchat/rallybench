# Photorealism: findings and plan

Written on 25 December 2026. Nothing in here is built yet. Numbers marked **measured** come from this PC (RTX 2070 8 GB, driver 560.94, 1920 x 1080 screen); everything else names its source.

## In short

1. The renderer stays. We add small pieces and no engine.
2. **Contact shadows** come first. We port the method of Godot 4.8 (from Bend Studio): cheap on a card like ours, no noise, free licences.
3. **Ambient occlusion** goes on the light of the sky only, never on the sun.
4. **Resolution** ends at native. **Render scale** goes from 50 to 200 %.
5. Every quality setting gets five levels, Low to Ultra. Effects that are a matter of taste get a checkbox.
6. After that, the largest gap is not an effect: it is plants, ground and daylight close to the road.

## Where we stand

**Already strong:** car, tarmac, puddles, the mirror in the wet road, baked light, film look. Evening and rain look more real than clear day.

**What gives it away by day** (stills of Granlia, Ultra, at 330 m and 600 m):

| What | Why |
| --- | --- |
| Grass and ferns look flat, posts seem to float | no small shadows: the baked sun is too coarse for them (by day 12.5 cm on the ground, cells of .5 x 1 m above it), live shadows come only from the cars |
| Leaves are single-coloured polygons, spruce needles look like blades | colour and light are per vertex, there are no leaf textures |
| Pale, blurry ground between single tufts | the bank has little relief and little litter |
| Grass too bright and too yellow-green | colours of the day set |
| Granite posts look like plaster | material |
| Driver and cabin blue behind the windscreen | not examined yet |
| A small black star-shaped plant on the right bank | bug: view from behind at 600 m, at 100 % and at 200 % |

**There is no screen-space effect in the renderer today.** Occlusion is baked, and the car has a computed shade on the ground.

### The test

A throwaway pass, outside the project: contact shadows and AO after the main view. Left the game today, right the test.

![Before and after](pictures/photoreal-test.jpg)

* Grass and ferns get depth, stones stand on the ground. This is worth doing.
* Too dark in places: a second blob inside the shadow of the car, black backs of the posts, dead leaves against the light. The pass had to guess how much of a pixel is sunlight. The plan below removes the guess.
* Both effects together took 4.2 ms at full size, not optimised (measured).

### What 200 % costs

Measured on Granlia by day, Ultra, view from behind, 15 s of driving:

| Render scale | World picture | Graphics card |
| --- | --- | --- |
| 100 % | 1920 x 1080 | 15.6 ms |
| 200 % | 3840 x 2160 | 38.7 ms, about 25 pictures a second |

Grass and leaves get finer, shapes and light stay the same. So 200 % is for strong cards and for stills. The cabin was still at 100 % in this test; its share is not measured.

## The links

| | Useful? | What we take |
| --- | --- | --- |
| [Godot 4.8 contact shadows](https://github.com/godotengine/godot/pull/118045), seen in [this post](https://x.com/wrobot123/status/2125700052584661096) | **Yes, the best find** | the whole method |
| [three.js 35804](https://github.com/mrdoob/three.js/pull/35804) | A little | two details, and a second opinion |
| [SmartImposter](https://github.com/SamG-Coder/SmartImposter) | Later, ideas only | softer change from tree to picture, depth in the pictures of trees |

### Godot 4.8

Merged on 10 September 2026. It is Bend Studio's method, simplified: a compute shader walks along the light in bundles of 64 pixels, so that neighbours share what they read. The result is one number per pixel, combined with the shadow map by `min`.

* **Cost:** the author measured three suns at 1920 x 1080 on an RTX 2070 SUPER, before the merge: .60, .91 and 1.27 ms with 127, 191 and 255 samples. That is about **.2 to .4 ms for one sun**, on a card close to ours.
* **Clean:** it needs little noise, and no anti-aliasing to hide it.
* **Reach is in pixels**, one per sample: 63, 127 or 191 in the merged version. With our lens 127 pixels are about 25 cm at 3 m and 85 cm at 10 m. Right for grass, too short for trees. At 200 % the same shadow needs twice as many.
* **Leaves against the light:** testers complained that plants turned into "steel sheets", because the shadow also removed the light that shines through a leaf. It was left open. Our test had the same fault.
* **Only what is on the screen throws a shadow.** At the edge of the picture shadows come and go.
* **Licences:** Godot is MIT, [Bend's own code](https://www.bendstudio.com/blog/inside-bend-screen-space-shadows/) is Apache 2.0 (read in its header). Both allow the port; the notices go into `CREDITS.md` and the shader.

The alternative is a march in metres with noise (Stachowiak). A tester in the same discussion found that it looks better, but adds 1.28 ms instead of .38 ms (three lights, 3840 x 2160, RTX 5090). We keep it as plan B.

**About the screenshot:** this scene does not live from one effect. It also runs at 200 %, with global illumination, AO, volumetric fog, glow and a low sun. Above all the ground is covered in layers: litter, leaves, grass, ferns, flowers. Our bank has gaps there. (Only the screenshot and the text were checked, not the video.)

### three.js 35804

Still a draft, now planned for r189. It marches a short ray per light inside the material: 10 cm long, 1 cm thick, `min` with the shadow map. On an Apple M3 at 1920 x 1080 it adds .49 ms; their existing full-screen pass adds .16 ms. So a pass of its own is the better way for us too.

Worth copying: start the ray a little above the surface, by half of what the depth changes within a pixel; skip pixels that are dark already.

### SmartImposter

A forest of millions of trees in Rust and Vulkan (MIT). Every tree is traced by the ray tracing units of the card, and WebGPU gives us no ray tracing that we can rely on. Its times (8 to 20 ms) are from an RTX 5080. The code cannot be used here.

We already do its main trick: choose one stored view per pixel by noise and let the anti-aliasing mix them. What we lack:

| Idea | Today | Gain |
| --- | --- | --- |
| Fade between shape and picture, pixel by pixel | hard change, spread by 7 % of the distance | less popping |
| Depth stored in the picture | a flat card | right parallax, contact shadows and fog on far trees |
| More views, also from above | 8 views from the side | better replays and shots from the air |
| How spread the leaves in a pixel are | not stored | calmer light on far trees |

## How we build it

### Contact shadows and AO

1. The main view writes a second picture: **the sunlight alone** (`rg11b10ufloat`, on cards without it `rgba16float`). It already contains the baked shadow and the shadow of the car, so nothing gets dark twice.
2. Leaves put only the light on their lit side in there. Light that shines **through** a leaf stays out: no steel sheets.
3. A compute pass makes the contact shadow from the depth, another one the AO.
4. Before beams and fog: `colour = (all - sun) * ao + sun * contact`.

AO starts from DreamP's version (sky light only, its cost in DreamP .44 ms at half size) with a radius of about 1 m. We compare it with a [visibility bitmask](https://arxiv.org/abs/2301.11376), which is made for thin things such as grass, and keep the winner. The baked light already holds some occlusion, so the strength is checked on road, bank and car one by one. The car gets less.

Goal: **both together under 1.5 ms** at 1920 x 1080.

To know: WebGPU cannot write to an `r8unorm` storage picture without an optional feature, so the port uses `r32float`. The mirror of the road and the cabin stay without the effects at first.

### Resolution and render scale

Your idea is right, and the code agrees: on a 1920 x 1080 screen the entries 2560 x 1440 and 3840 x 2160 do nothing today, because the picture never gets larger than the window (`fit()` in `src/app/scene.ts`).

| Setting | New |
| --- | --- |
| **Resolution** | `Native (1920 x 1080)`, then only smaller ones: 1600 x 900, 1280 x 720. Kept as "native", so it is right on another screen too |
| **Render scale** | Auto, 50 … 200 %, with the real size beside it: `200 % · 3840 x 2160` |

* Auto never goes above 100 %. More is always a choice.
* In a browser window native means the pixels of the window.
* At 200 % cabin and glass are drawn finer too, not only the world.
* Shrinking happens in the anti-aliasing, with a filter sized in **output** pixels as in DreamP. Today it is sized in input pixels: in one still the count of bright specks rose from 466 to 1159 at 200 %.
* A 3840 x 2160 screen at 200 % would be 7680 x 4320. A limit by memory is needed, and the page shows the size that is really used.
* Old saved settings: everything at or above the screen becomes native.

### Settings

One rule: **a level says how fine, a checkbox says whether.** Racer-Game does it the same way.

The level "Graphics" (Low, Medium, High, Very high, Ultra) sets all rows below. Whoever changes one sees "Custom". The values are a start and get fixed by measuring; two neighbouring levels may share a value.

| Row | Low | Medium | High | Very high | Ultra | Today |
| --- | --- | --- | --- | --- | --- | --- |
| Forest | | | | | | has five |
| Reflections | | | | | | has five |
| Light beams | | | | | | has five |
| Shadows of the cars | 512, simple shape | 1024, simple | 1024, fine | 2048, fine | 2048, more rivals sharp | **only Low and High** |
| Contact shadows, pixels at 100 % | off (63) | 63 | 127 | 191 | 255 | new |
| Ambient occlusion | off (half size, 2 x 3) | half, 2 x 3 | half, 3 x 4 | half, 3 x 6 | full, 3 x 8 | new |
| Anti-aliasing | | | | | | new, set in step 4 |
| Rain and spray | 25 % | 50 % | 75 % | 100 % | 100 % | no row; levels change only the spray of rivals |
| Lens and film | cheap mode | full | full | full | full | always full; the cheap mode exists but is unused |
| Ground and plants close by | | | | | | new, set in step 6 |

"off (…)": the level switches the effect off, the value counts for those who switch it on.

**Checkboxes:** contact shadows, ambient occlusion, light beams, bloom and glare, lens flare, colour fringes, vignette.

* Low switches contact shadows and AO off. No level ever touches the matters of taste: glare, flare, fringes, vignette, grain, motion blur.
* Motion blur and grain keep their sliders, whose 0 % already says "Off".
* Sliders and lists that are not about quality have no levels: resolution, render scale, field of view, camera shake.

## Order of work

| # | Step | Done when |
| --- | --- | --- |
| 1 | **Fixed cameras.** Eight places: sunlit grass, forest shade, wet road, evening, car from close, from behind, cockpit, replay | one command makes a before/after sheet with the time of every pass |
| 2 | **Contact shadows and AO**, with the sunlight in a picture of its own | no double shadows, leaves still glow against the light, under 1.5 ms, no flicker while driving |
| 3 | **Resolution, 200 % and the settings page** | everything in the two sections above works, also with old saved settings |
| 4 | **Anti-aliasing**: thin stems, posts, outline of the car | thin lines stay whole while driving; no more specks at 200 % than at 100 % |
| 5 | **A reference for one place**: 50 m of Granlia by day, exported to Blender, rendered in Cycles from the same cameras | game, Cycles and difference on one sheet, with numbers |
| 6 | **Plants and ground of these 50 m**: leaf textures, real needles, litter, relief, granite, calmer green | it holds beside a photo at 1920 x 1080 |
| 7 | **Daylight**: a real photographed sky, new bake, blue cabin | the day looks as real as the evening |
| 8 | **Everywhere**: the new plants and ground on all stages, then softer changes of the trees (SmartImposter ideas) | all stages pass their tests and the frame times are known |

The black plant is a small fix and goes with step 1. Every step ends with its settings rows, the sheet of step 1 and new times. Step 6 is by far the largest.

## Workflow

* **Photos set the target.** Five to eight stills, each for one problem. Best are our own RAW photos with a grey card in one of them; then the colours can be trusted.
* **Cycles checks the result.** A photo never shows our scene, so nobody can subtract the two. A render of our scene from the same camera can be subtracted.
* **Video is for motion only:** shake, blur, exposure, spray, dust.
* **One place first.** What does not convince on 50 m will not convince on 2 km.

**This yardstick does not run here yet.** `tools/compare.py` compares the game with frames of the film for the first stage. The film project and those frames are not on this PC, and the stages of our builder never had any. Step 5 closes this gap.

To take stills like the ones above (the dev server has to run):

```sh
node tools/look.mjs places out=shots/look s=330,600 "views=out:35:5.5:1.0,walk:25:-12:1.5:2.2,chase,cockpit" w=1920 h=1080 quality=ultra scale=1 "more=&stage=granlia&light=day&sun=1&rain=0&fog=.85"
```

## Not now

* **Light bounced in screen space:** the bake has the bounce already.
* **Reflections in screen space:** the wet road has a real mirror.
* **Ray tracing:** nothing dependable in WebGPU.
* **Depth of field:** only for replays and photos, if at all.

## Not known yet

* What cabin and glass cost at 200 %.
* What the second picture (sunlight) costs in the main view.
* How far the short reach of the contact shadows shows at the edge of the picture at speed.
* How to bring a stage of our builder into Blender: no tool does it today.
