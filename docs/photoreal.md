# Photorealism: plan and hand-over

**Steps 1 to 4 are built** (25 December 2026). Steps 5 to 11 are next: **[nature.md](nature.md)** (repairs, a second theme, where models come from) and **[weather.md](weather.md)** (wind, rain, storm).

Numbers marked **measured** come from one PC: RTX 2070 8 GB, driver 560.94, 1920 x 1080 at 60 Hz. Everything else names its source.

![Before and after, by day and in the evening](pictures/photoreal-steps.jpg)

## What is built

| # | Step | Result | More |
| --- | --- | --- | --- |
| 1 | Fixed cameras | one command takes the same places by day and in the evening, with the time of every pass | [Yardsticks](#yardsticks) |
| 2 | Contact shadows and ambient occlusion | nothing gets dark twice, leaves still glow against the light, own strengths for day and evening | [near.md](near.md) |
| 3 | Resolution, 200 %, settings page | Native or smaller, render scale 50 to 200 %, five levels for every part, seven checkboxes | [ui.md](ui.md), [app.md](app.md) |
| 4 | Anti-aliasing | thin things stay whole more often, far less flicker | [film.md](film.md#anti-aliasing-of-the-world) |

The small black star-shaped plant on the bank is repaired too.

### What it costs

**Measured**, whole picture at 1920 x 1080 and 100 %, day / evening, milliseconds:

| | From behind | Cockpit | Pictures a second that are wanted |
| --- | --- | --- | --- |
| Low | 12.1 / 11.0 | 14.5 / 15.3 | 60 |
| Medium | 12.1 / 13.2 | 15.3 / 15.4 | 60 |
| High | 13.5 / 13.4 | 16.3 / 16.2 | 60 |
| Very high | 18.7 / 19.1 | 22.3 / 23.0 | 40 |
| Ultra | 29.7 / 27.2 | 28.6 / 28.6 | 24 |
| Ultra at 200 % | 58.5 / 55.2 | 64.5 / 64.2 | about 15 come out |

* These are the targets for this PC, and looks come first: Very high and Ultra may be slow here. Fine tuning for speed waits until the effects of the later steps are in.
* The table is older than two changes: depth of field came in, and the ground is now drawn after the plants, which saves 2 to 4 ms per picture. Measured afterwards on Granlia, on the graphics card alone: cockpit by day 23.9 ms at Ultra and 11.3 at Low, from behind in the evening 23.9 and 7.5.
* With render scale on Auto, Low to High draw the world a little coarser where a place is heavy, so that 60 holds.

### What is not as good as planned

* **Specks at 200 %.** The plan said: no more of them than at 100 %. A still has *more* fine bright points at 200 % (from behind by day 930 instead of 527). They are leaves and blades that 100 % cannot show, and they stand still: what flickers falls from .63 to .02 of 10,000 pixels.
* **Cost of the two shadows.** The goal of 1.5 ms holds up to High (.8 ms). At Very high and Ultra occlusion runs at full size and the two take up to 4.7 ms, on purpose.
* **The aerial of the car** still breaks up at its upper end while driving fast, seen from behind.

## What gives the game away now

By day, on Granlia. The evening and the rain look more real than a clear day.

| What | Why | Step |
| --- | --- | --- |
| Leaves of trees and bushes are single-coloured polygons, spruce needles look like blades | colour and light are per vertex. Ferns and fallen leaves have textures since step 5 | 8 |
| Pale, blurry ground between single tufts | the bank has little relief and little litter | 5, 8 |
| Grass too bright and too yellow-green | colours of the day set | 6, 7 |
| ~~Granite posts look like plaster, and all the same~~ | repaired in step 5 | done |
| Driver and cabin blue behind the windscreen | not examined yet | 8e |
| Plain sky | a formula, no photo | 8e |

## Next steps

| # | Step | Done when |
| --- | --- | --- |
| 5 | **Four repairs** in today's look: stones, logs, leaves on the ground, ferns. **Built**, and log stacks and bark too: [what and how](nature.md#what-was-built), old and new in F10, *Models* | each holds beside a photo, nothing else has changed |
| 6 | **Wind**, natural and adjustable in F10 | no beat to be seen, today's wind still the default |
| 7 | **Rain** up to pouring, adjustable in F10 | drizzle, rain and pouring differ in a still picture, today's rain still the default |
| 8 | **A second theme, summer**: new plants, dense meadow, sky from a photo; with a reference in Cycles | 50 m of Granlia hold beside a photo at 1920 x 1080 |
| 9 | **Storm** | dark sky, lightning and thunder |
| 10 | **Wide view**: forest on far hills | a stage with an open valley, nothing pops |
| 11 | **Everywhere**: the theme on all stages, then softer changes of the trees ([below](#trees-far-away-step-11)) | all stages pass their tests and the frame times are known |

Order, reasons and done-lists: [nature.md](nature.md#order-of-work). Steps 5 and 8 are done on the first PC, 6 and 7 on the other one: [who does what](nature.md#which-computer-does-what).

Step 8 is by far the largest. Every step ends with its rows on the settings page, a sheet of the fixed cameras by day **and** evening, and new times.

### Tuning the final picture (done)

Everything below is in F10, *Post effects*, also beside the free camera, and is saved for each light and view: [film.md](film.md#tuning-it-by-eye). The table shows how it was before.

Our picture has no standard tone curve. It has a model of a film: three layers with an exposure of their own, coupled with each other, in a table that was fitted to the film of the first stage ([film.md](film.md)). Every light set can change its numbers. What is missing is a way to turn them while looking at the picture.

| | RallyBench | DreamP | Warcry |
| --- | --- | --- | --- |
| Tone curve | the film model | choice of AgX, AgX punchy, Khronos Neutral, Uchimura | that of Unreal 4.27 |
| White balance, contrast, saturation | yes, in the code | yes | yes |
| Shadows, middle, highlights apart from each other | no | no | yes: saturation, contrast, gamma, gain, offset |
| Table of colours from another program (LUT) | no | yes | not used |
| Exposure by itself, and by region | both | both | fixed by hand |
| Changed while the game runs | no | by code | yes, with zones that fade into each other |

What we did: the film model stays, the shadows, middle and highlights of Warcry work in front of it, and the curves of DreamP are a choice to compare with. The looks themselves are not tuned yet.

### Workflow

* **Photos set the target.** Five to eight stills, each for one problem. Best are our own RAW photos with a grey card in one of them; then the colours can be trusted.
* **Cycles checks the result.** A photo never shows our scene, so nobody can subtract the two. A render of our scene from the same camera can be subtracted.
* **Video is for motion only:** shake, blur, exposure, spray, dust.
* **One place first.** What does not convince on 50 m will not convince on 2 km.

`tools/compare.py` compares the game with frames of the film for the first stage. The film project and those frames are not on this PC, and the stages of our builder never had any. Step 8 closes this gap. No tool brings a stage of the builder into Blender yet.

### Trees far away (step 11)

[SmartImposter](https://github.com/SamG-Coder/SmartImposter) draws a forest of millions of trees in Rust and Vulkan. Every tree is traced by the ray tracing units of the card, which WebGPU does not have, so the code cannot run here. Its ideas can. We already do its main trick: choose one stored view per pixel by noise and let the anti-aliasing mix them.

| Idea | Today | Gain | Where to read |
| --- | --- | --- | --- |
| Fade between shape and picture, pixel by pixel | hard change, spread by 7 % of the distance | less popping | `impostor.rint`, `plantState` |
| Depth stored in the picture | a flat card | right parallax, contact shadows and fog on far trees | `impostor.rint`, `marchFrame` |
| More views, also from above | 8 views from the side | better replays and shots from the air | `bake.rgen`, `atlas.rs` |
| How spread the leaves in a pixel are | not stored | calmer light on far trees | `impostor.rchit` |

The four files and their licence (MIT) lie in [reference/smartimposter](reference/smartimposter), only for reading.

## For the other computer

1. The project as it is now, with `public/assets` (one plant pack has changed).
2. Node 22 or newer and Chrome or Edge, as for every other work on the game.
3. Blender with Cycles for steps 5, 7 and 8, Python with Pillow for every bake of a stage, NumPy and SciPy for new plants. What is on the first PC, and what else to take along: [nature.md](nature.md#for-the-other-computer).
4. New sheets to compare with: `node tools/cameras.mjs before` first of all. Times from another graphics card say nothing about this one.

## Yardsticks

The dev server has to run, and nobody else may use the graphics card.

```sh
node tools/cameras.mjs before                      # first of all
node tools/cameras.mjs after against=before        # after a change: one sheet by day, one in the evening
node tools/sets.mjs car,grass                      # the five levels at one place
node tools/steady.mjs behind,cockpit levels=low,high,ultra    # broken lines and flicker, in numbers
```

## Settings

One rule: **a level says how fine, a checkbox says whether.** *Graphics* sets all rows; whoever changes one sees "Custom".

| Row | Low | Medium | High | Very high | Ultra |
| --- | --- | --- | --- | --- | --- |
| Forest: how early plants get coarser | 1.8 | 1.3 | 1 | .62 | .4 |
| Shadows of the cars | 1024, simple shape | 1536, simple | 2048, fine | 2048, two rivals sharp | 3072, two sharp |
| Contact shadows, pixels | off (63) | 63 | 127 | 191 | 319 |
| Ambient occlusion | off (half size, 2 x 3) | half, 2 x 3 | half, 2 x 5 | full, 3 x 6 | full, 4 x 8 |
| Reflections: size, plants | .35, 2.2 | .42, 1.8 | .5, 1.5 | .75, 1 | 1, .6 |
| Light beams, steps | 7 | 9 | 12 | 22 | 36 |
| Anti-aliasing: positions, memory for thin things | 8, none | 16, half | 16, full | 16, full, sharper | 32, full, sharpest |
| Rain and spray | 40 % | 65 % | 100 % | 100 %, more rivals | 100 %, more rivals |
| Lens and film | cheap | full | full | full | full |
| Depth of field, samples | 36 | 36 | 60 | 90 | 126 |

"off (…)": the level switches the effect off, the value counts for those who switch it on.

* **Checkboxes:** contact shadows, ambient occlusion, light beams, depth of field, bloom and glare, lens flare, colour fringes, vignette.
* Motion blur and grain keep their sliders, whose 0 % already says "Off".
* A row *Rain* comes with step 7, *Ground and plants close by* with step 8.

## Where the methods come from

* **[Godot 4.8 contact shadows](https://github.com/godotengine/godot/pull/118045)**, seen in [this post](https://x.com/wrobot123/status/2125700052584661096): Bend Studio's method, simplified. It was the best find. The author measured .2 to .4 ms for one sun at 1920 x 1080 on an RTX 2070 SUPER. The scene in the post does not live from this one effect: it runs at 200 %, with global illumination, fog, glow and a low sun, and its ground is covered in layers of litter, leaves, grass and flowers. Our bank has gaps there. (Only the screenshot and the text were checked, not the video.)
* **[three.js 35804](https://github.com/mrdoob/three.js/pull/35804)**: a short ray per light inside the material. On an Apple M3 .49 ms, against .16 ms for a pass of its own, so we made a pass of its own.
* **DreamP / It's Poo Time**: occlusion takes light of the sky only. Its own method was replaced by a [visibility bitmask](https://arxiv.org/abs/2301.11376), which is made for thin things such as grass.

## Not now

* **Light bounced in screen space:** the bake has the bounce already.
* **Reflections in screen space:** the wet road has a real mirror.
* **Ray tracing:** nothing dependable in WebGPU.
