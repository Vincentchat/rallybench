# The land beside the road: what to do

Written on 25 December 2026. Two computers work on it, see [who does what](#which-computer-does-what). This is the detailed part of the [photorealism plan](photoreal.md). **Built so far: step 5**, the four repairs, the new wind of step 6 (Vincent said yes on 25 December 2026), the new rain of step 7 (yes on 26 December 2026) and the thunderstorm of step 9, which waits for Vincent's eye. New wind and new rain are the default since 26 December 2026, the old ones stay in F10; the storm is a weather of its own in the menu. Of step 8, the summer, the [colours](#8d-one-palette), the [shade inside the grass](#8b-shade-inside-the-grass), the [meadow](#8c-dense-meadow) and the [sky](#8e-sky-and-daylight) stand on Granlia. Everything else is a plan. Wind, rain and storm have a page of their own: **[weather.md](weather.md)**. **Since 26 December 2026 both lines of work are together in `main`**: [what summer and weather do to each other](weather.md#in-summer).

**Start here:** on the other computer [what it needs and how we work](#for-the-other-computer), then wind and rain in [weather.md](weather.md), with a [prompt to start with](weather.md#prompt-to-start-with).

## Decided

1. **Today's look stays.** The autumn of the film is not rebuilt. Only four things in it are repaired, because they are plainly bad: stones, logs, leaves on the ground, ferns.
2. **New plants make a new theme**, a second world beside the autumn. Whatever changes the whole look (green, dense meadow, new sky) happens there.
3. **The new wind and the new rain are the default** (Vincent, 26 December 2026). The old ones stay beside them, F10 compares.
4. **Few models, but good ones.** Only the side of the road has to look great.
5. Looks before speed. The target pictures are those of [Toni Macaroni's forest](https://www.youtube.com/watch?v=uR5EvBWxN14).
6. **The project becomes closed source**, so Megascans may be used, in the repairs too. What that needs first: [Megascans](#megascans).

### Which computer does what

| | Steps | Why |
| --- | --- | --- |
| **First PC** (Fab library, Unreal 5.9, Blender 5.3) | 5 repairs (**done**), 8 summer, later 10 and 11 | needs models from Fab |
| **Other computer** | 6 wind, 7 rain, 9 thunderstorm: all three are built | needs no Megascans, only shaders and one small simulation in Blender |

**When both work at the same time:** the first PC on `main`, the other computer on a branch of its own that starts from `main`. The branch `weather` (steps 6, 7, 9) came into `main` on 26 December 2026. Step 8b had waited for it.

## Order of work

| # | Step | Needs | Done when |
| --- | --- | --- | --- |
| 5 | **Four repairs** in today's look: stones, logs, leaves, ferns. **Built**, see [below](#what-was-built) | free scans (CC0), a leaf material with textures | each of the four holds beside a photo in the free camera; nothing else has changed |
| 6 | **Wind**, and the page *Weather* in F10. **Built** | shader | [weather.md](weather.md#6-wind) |
| 7 | **Rain**, up to a cloudburst. **Built** | shader (without Blender) | [weather.md](weather.md#7-rain) |
| 8 | **A second theme: summer** | | |
| 8a | 50 m of Granlia with new models, a reference in Cycles | Blender, Unreal for some trees | game, Cycles and difference on one sheet |
| 8b | Shade inside the grass (**built** on Granlia) | shader, one small map per stage | it was: bright to dark in near grass at least 50 : 1 in the sun (his 79). At 65 : 1 Vincent found it much too strong; now 26 : 1 by eye |
| 8c | Dense meadow, and ground that looks like grass from afar (both **built** on Granlia) | builder, shader | no bare ground up to 60 m in the camera `grass`, no visible edge behind that |
| 8d | One palette for all plants (**built** for today's plants) | shader, a bake | grass has a hue of 70 to 90° (today 48 to 56°) |
| 8e | Sky from a photo (**built**, on Granlia), daylight, tone | a sky, a bake | the day looks as real as the evening |
| 9 | **Thunderstorm**, the top level: huge dark sky, lightning, thunder. **Built**, waits for Vincent's eye | 6, 7, a sky of its own | [weather.md](weather.md#9-storm) |
| 10 | **Wide view**: forest on far hills | builder, shader | a stage with an open valley, nothing pops |
| 11 | **Everywhere**: the theme on all stages, softer changes of the trees | time for bakes | all stages pass their tests |

* 5 comes first because it builds the tool for 8: plants with cut-out photo textures. 6 and 7 depend on nothing and may be swapped.
* Every step ends as always: a sheet of the fixed cameras by day **and** evening, new times, its rows on the settings page.

## 5. Four repairs

### What was built

Built on 25 December 2026. The first models are still in the game: F10, *Post effects*, **Models** switches between old and new, all together or one by one: stones, fallen wood, log stacks, leaves, ferns, bark of trees, and in summer the [meadow and its flowers](#8c-dense-meadow) and the lighter [spruces and pines](#8d-one-palette). New is the default; *Save to game* keeps another choice. In the address: `&models=old`.

| | Made of |
| --- | --- |
| Stones at the edge | nine shapes by formula, rounded and bitten, with four pictures of hewn granite projected on them, moss at the foot. When one is knocked over, soil shows on the part that was in the ground, and it is closed underneath |
| Boulders, small stones | the seven rocks of one scan, brought into the box of the old model; from near they get the grain of a second scan |
| Logs, stumps, sticks | five scans; moss grows on them in patches |
| Log stacks | the old logs, measured one by one in `props.pack`: same length, thickness and light. Five grown shapes of about 1,000 triangles (216, 64 and 24 farther away) with swellings, hollows and stubs of branches; the shader bends, flattens and turns every log a little differently, and each sticks up to 11 cm out of the stack. So that none lies in another one they were pushed apart, by 17 cm at most (the old ones lay up to 10 cm in each other); worked out once and saved, `logs.bin`. Bark from a scan, four drawn saw cuts with cracks. The cuts reflect no more than about 22 % of the red light: paler wood turned plain white in the evening sun. The beams under the stack were a plain brown tile; now they are thin logs with bark |
| Bark of trees | same trunks, same colours. New are roughness and hollows for every pixel, from the scans the bark was made of; birch and the upper pine were drawn, so theirs come from their own relief |
| Leaves on the ground | photos of leaves on curled cards of 48, 8 and 2 triangles, front and back |
| Ferns, bracken | drawn fronds (green, yellow, brown) on bent cards; light shines through |

* **Files:** `public/assets/veg/near.pack`, `near_base.avif`, `near_nrm.avif`, 18 MB together. Eight layers of 2048 x 2048: rocks, posts, trunks, stumps (with the four saw cuts), green, moss, grain, bark. For the bark of the trees `bark_pbr_base.avif` and `bark_pbr_nrm.avif`, 8 MB; the old `bark_base.avif` and `bark_nrm.avif` stay for the switch.
* **Making them again:** `node pipeline/veg/fetch.mjs` (scans, once), then `node pipeline/veg/near.mjs`, about a minute and a half. `near.mjs green` makes only the leaves and ferns again; the other parts are `rocks wood posts timber bark`. The drawn pictures lie in `pipeline/veg/fronds` and `pipeline/veg/faces`. The four saw cuts are `end_a.jpg` to `end_d.jpg` there: change one in any paint program, keep its name, then `node pipeline/veg/near.mjs wood`, a good minute.
* **In the program:** `nearby.ts` loads them, `scatter.ts`, `stones.ts` and `timber.ts` draw them; `timber.read.ts` finds the old logs in the pack and pushes the new ones apart, `pipeline/builder/logs.mjs` saves the result; `timber.wgsl`; `near_skin.wgsl` (rock, wood, moss), `scatter_near.wgsl` (leaves, ferns), `stones.wgsl`. Not to be mixed up with `near.ts` and `near.wgsl`, the contact shadows.
* **Looking at them:** `node tools/closeup.mjs all pair=1 light=evening` takes every one from near, old and new. `node tools/cameras.mjs both "off=&models=old"` compares whole pictures. `node test/stones.test.ts`: the new stones stand where the old ones stood, as large as they were. `node test/timber.test.ts`: the same for the logs.

**Cost** on the graphics card, old and new in turns, Granlia by day at 1920 x 1080 on an RTX 2070:

| | Low | High | Ultra |
| --- | --- | --- | --- |
| From behind, bracken on the bank | 7.4 → 8.2 ms | 10.1 → 10.1 | 23.9 → 24.0 |
| Among ferns | 5.8 → 6.3 | 8.5 → 9.0 | 22.4 → 23.0 |
| From behind, row of stones | 6.7 → 6.8 | 9.2 → 9.6 | 21.8 → 22.1 |

Log stacks and bark, measured later in the same way. The differences are smaller than the spread of the single runs, so they cost nothing that can be measured:

| | High | Ultra |
| --- | --- | --- |
| Stack beside the road | 12.3 → 12.1 ms | 25.2 → 24.6 |
| Two stacks across the road | 12.8 → 13.0 | 27.2 → 26.4 |
| Forest | 9.6 → 9.8 | 21.1 → 21.0 |
| Pines | 10.2 → 10.3 | 22.8 → 22.0 |

**What is not perfect:** the moss repeats every 45 cm. The trees next to them still have plain leaves, and beside the new ferns one sees it more than before. The boulders have no picture for the distance; their last level has 16 to 28 triangles instead.

### What was planned

**Rule:** same names, same places, same sizes. Then trunks, stones and logs stop the car where they did, best times stay, and no stage needs a new bake.

| | What is wrong today | Repair |
| --- | --- | --- |
| **Stones at the edge of the road** | nine shapes from one recipe, and all share one patch of the props texture: the smooth **concrete end of a culvert**, stretched. They look like plaster. Look at the bumps too: the picture runs back and forth around the stone, the tangent does not, so half of each stone may be lit the wrong way round (read in the code, not checked in the picture) | real granite: hewn faces, chipped edges, drill marks, lichen on top, moss at the foot, another patch on every stone, some leaning. `stone(k)` in `pipeline/builder/props.mjs`; keep height (.56 to .78 m) and width |
| **Boulders** (up to 2.8 m) | smooth lumps, one texture | five scans, brought to about 5,000 / 1,200 / 300 triangles like today's. Their pictures for the distance are made anew (`pipeline/veg/impostor.py`) |
| **Logs, stumps, sticks** | round pipes with bark | scans with broken ends, moss, loose bark |
| **Leaves on the ground** | you are right: a leaf is up to 54 triangles in one plain colour, a patch 54 to 276 | single leaves: curled cards of 2 to 8 triangles with a photo. Patches: cut-out pictures of fallen leaves that lie on the ground, in several sizes |
| **Ferns** | 3,800 triangles, yet each leaflet is one flat, too yellow colour; bracken is up to 2 m wide | 10 to 18 fronds as bent cards with a photo of a frond: green, yellow, brown, some broken. Light shines through |

**The new part in the program: a leaf material.** Today plants have two: plain colour per corner, and bark with textures (`scatter_shade.wgsl`, `scatter.ts`). The third one gets colour with a cut-out edge, normal, and how much light passes through.

* **Smaller levels of a cut-out picture lose their leaves**, ferns get thin far away. While packing, every level is scaled so that it covers as much as the first one.
* **Memory:** pictures are compressed on the graphics card while they load (BC7 for colour, BC5 for normals, `src/core/textures.ts`), so 2048 x 2048 with all its levels takes 5.6 MB, 11 MB with normals. Ten of them are about 110 MB. Only the data pictures of the ground stay uncompressed.
* **Cost:** overlapping cards are drawn several times. Measure ferns at Low and Ultra before and after.

**Models and pictures for it.** This list is free for everybody (CC0). Where Fab has something better, take that; it stays in the [closed part](#megascans).

| For | From |
| --- | --- |
| Boulders, stones | Poly Haven [rock_moss_set_01](https://polyhaven.com/a/rock_moss_set_01), [rock_moss_set_02](https://polyhaven.com/a/rock_moss_set_02): 14 stones, grey and mossy |
| Logs, sticks, bark | [dead_tree_trunk](https://polyhaven.com/a/dead_tree_trunk), [dead_tree_trunk_02](https://polyhaven.com/a/dead_tree_trunk_02), [dry_branches_medium_01](https://polyhaven.com/a/dry_branches_medium_01), [bark_debris_01](https://polyhaven.com/a/bark_debris_01) |
| Stumps | [tree_stump_01](https://polyhaven.com/a/tree_stump_01), [tree_stump_02](https://polyhaven.com/a/tree_stump_02) |
| Single leaves | ambientCG LeafSet007 and 008 (yellow), 015 (red), 027 and 028 (maple), 012 (brown oak) |
| Patches of leaves | ambientCG ScatteredLeaves001, 006, 007, 008 |
| Granite | a rock of [ambientCG](https://ambientcg.com/list?q=rock), to be chosen by eye |
| Ferns | [fern_02](https://polyhaven.com/a/fern_02) is good, but a green, small one. The yellow bracken of the autumn: fronds [made as a picture](#generated-pictures) |

### What is real PBR today

The light is physically based almost everywhere: GGX, Fresnel and split sum in `brdf.wgsl`. The surfaces are not all as good as that. Read from the code on 25 December 2026, with the new models of step 5.

| | Colour | Normal | Roughness | What is missing |
| --- | --- | --- | --- | --- |
| Car, cabin, driver | picture | picture | picture, metal too | nothing |
| Signs, posts, poles, timber | picture | picture | picture, metal and occlusion too | mirrors only a very coarse surrounding, so metal looks dull |
| Stones at the edge | picture of granite | baked from the shape | picture | nothing |
| Road | picture | picture | worked out per pixel: water, dirt, repairs | nothing important |
| Forest floor, verge | scan | from the height of the scan | noise | roughness of the scans |
| Boulders, logs, log stacks, stumps, sticks, moss | picture | picture | picture | nothing |
| Bark of the trees | picture | from the height of the scan | picture, and hollows | nothing on spruce, lower pine and rock. Birch and the upper pine were drawn, so their roughness is worked out, not measured |
| Ferns, leaves on the ground | picture | picture | picture, and how much light passes through | nothing |
| Leaves of the trees, grass, berries | **one colour per corner** | none | one number per corner | everything: the leaf material is there now, step 8 uses it |
| Trees far away | picture | picture | picture | shine of the sun |

* **Roughness of the ground is cheap.** The Poly Haven scans of the ground come with it, our pack leaves it out (`pipeline/road/textures.py`), and the normal picture of the ground has a free channel. It changes the shine of the ground a little, so give it a switch in F10 like the bark.
* **Bark before:** birch and pine had roughness .40, spruce .59, one number for the whole trunk. That was the plastic stripe of light. The scans say .71 to .80.
* **For a night race:** the own lamps light road, land and leaves, but not bark, stones, signs and far trees (`solid_fragment` and `props_surface` never ask for them).

## What he does, and what we do

Everything in the middle column is his own description: the texts and answers under [the first video](https://www.youtube.com/watch?v=uR5EvBWxN14), the FAQ pinned under [the second one](https://www.youtube.com/watch?v=VC_NUxbeA0E), and the older videos on [shadows](https://www.youtube.com/watch?v=CMWszy3fl9E) and [bounced light](https://www.youtube.com/watch?v=8v5MoWP-pzc).

| | His engine (C++, Direct3D 12, mesh shaders) | RallyBench | Worth taking |
| --- | --- | --- | --- |
| Grass | cards with cut-out photo textures; close up real meshes, further out voxels like the trees; behind that the ground imitates the shading of grass | every blade is geometry, one colour per corner, 12 to 5,800 triangles per tuft | the ground that imitates grass: **yes** (8c) |
| Large shadows | fine virtual shadow maps | baked from the trees; only the car is live | no, ours cost nothing |
| Small shadows | in screen space, mixed with the angle of the light and the occlusion. In his older version they were the *only* shadows of the ground plants | contact shadows after the same method ([near.md](near.md)) | we have it |
| Occlusion | visibility bitmask | the same method | we have it |
| Bounced light | near: the same bitmask also collects light from the last picture; far: cones through a voxel grid | baked with the sky and the sun | later, see [Not now](#not-now) |
| Colours | all textures are made neutral grey and get their colour from one shared palette | colours of the film, a tint per kind | **yes** (8d) |
| Plants | his own scans from the Polish Carpathians, a few from packs, no Quixel; rocks are computed | plants of the film, by formula | scans: 5 and 8a |
| Forest far away | whole patches of forest become one voxel thing | pictures of single trees up to 400 m, then none | the idea, simpler (10) |
| Tone curve | AgX, more contrast, colours of bright leaves kept | model of a film; AgX can be chosen in F10 | try it by day (8e) |
| Sharpness | sharpens where things move, chooses finer levels of the grass texture | memory for thin things ([film.md](film.md#anti-aliasing-of-the-world)) | look at it in 5 |
| Speed | about 100 pictures a second at 2560 x 1440 on an RTX 3080 | 37 to 48 at Ultra, 1920 x 1080, RTX 2070, on the graphics card alone | |

He builds everything live because his player can walk anywhere. Our car stays on a road. So we may bake what he has to compute, and spend the time on more plants.

### In numbers

**Measured** in the three pictures of his video and in our fixed cameras at Ultra by day. Dark and bright are the 5th and the 95th percentile of the light on the screen.

| | Mean colour (sRGB) | Hue | Dark | Bright : dark |
| --- | --- | --- | --- | --- |
| His meadow, near, sun | 96 104 49 | 69° | .004 | 79 |
| His grass, near, cloudy | 74 89 38 | 77° | .020 | 11 |
| His field, far, sun | 90 113 71 | 92° | .055 | 3 |
| His forest, about 1 km | 34 54 46 | 155° | .008 | 10 |
| His forest, far hills | 73 107 122 | 198° | .077 | 3 |
| His sky, high / low | 85 147 190 / 127 170 198 | 205° | | |
| Our grass at the road, sun | 114 110 48 | 56° | .024 | 21 |
| Our bank, sun | 119 107 48 | 50° | .015 | 39 |
| Our trees, sun | 102 91 48 | 48° | .027 | 12 |
| Our sky, low | 205 217 228 | 208° | | |

Two things to read from it: our grass lacks the dark, not the bright; and his distance turns blue and pale quickly, which makes the land look large.

## 8. A second theme: summer

**A Nordic summer** (decided by Vincent on 25 December 2026): our birches, rowans, spruces and pines stay and turn green, no new tree models. Order: the sky, the green, the meadow; all three are built on Granlia.

**What a theme is:** plants, their mixture, ground, colours, light and sky. The road, the land, the trunks and the stage stay. The autumn is the first theme and does not change.

* `src/world/themes.ts`: name, plant pack, mixture (`FLOOR` of `scatter.mjs` per theme), textures of the ground, palette, its light sets.
* Files of a stage: `public/assets/STAGE/THEME/`. Plants and light are baked per theme, about 8 MB and 2 to 3 minutes for each stage and light.
* Menu: one more line in Single race. A stage without the theme does not offer it.
* **The same trunks at the same places.** Trees, bushes, stumps, boulders and logs stop the car (`solids` in `scatter.mjs`). A theme may exchange the tree, but not its place or how thick it is at the bottom. Otherwise best times and ghosts belong to one theme only.

### The target of the summer

![The game today by day, the green test with the same plants, two targets](pictures/summer/sheet.jpg)

Four places of Granlia by day: `open`, `valley`, `grass`, `cockpit`, in 1920 x 1080 in [pictures/summer](pictures/summer). Each as `now` (the game), `green` (the test below), `sun` and `soft` (targets). The targets were painted over `now` by an image generator (gpt-image-2.6-sunburst); pictures of [Toni Macaroni's forest](https://www.youtube.com/watch?v=uR5EvBWxN14) went along as the reference for greens, depth of the grass and light, not for the place. Road, car, trunks and posts are the same, so they can be laid over each other.

The same cameras in the game. For `grass` it is `s=960 views=walk:-30:-9:1.5:-2.2`, for `cockpit` `s=600 views=cockpit`:

```sh
node tools/look.mjs places out=shots/summer/new s=520 "views=chase,walk:-20:-5:1.5:-2.2" w=1920 h=1080 quality=ultra scale=1 browsers=1 "more=&stage=granlia&light=day&sun=1&rain=0&fog=.85"
```

**Measured.** Hue and saturation of the mean colour; middle = light, linear, 1 = white.

| | Today | Green test | Target, sun | Target, soft |
| --- | --- | --- | --- | --- |
| Bank in `grass` | 50°, .60, .147 | 71°, .57, .119 | 80°, .64, .078 | 77°, .58, .090 |
| Trees in `grass` | 47°, .61, .056 | 71°, .53, .052 | 76°, .54, .062 | 78°, .50, .046 |
| Trees in `open` | 51°, .34, .067 | 98°, .29, .060 | 83°, .35, .101 | 82°, .33, .088 |
| Plants in `valley` | 49°, .57, .028 | 79°, .52, .025 | 78°, .51, .073 | 78°, .60, .077 |
| Far hill in `valley` | 206°, .22, .198 | 206°, .22, .200 | 207°, .40, .178 | 203°, .29, .220 |

What one can read from it:

* **The trees stay** (decided). Birch, rowan, spruce and pine in fresh green are a Nordic summer, and that is what the generator painted. So the meadow is the big work, not the trees.
* **The meadow is missing.** In the target grass stands everywhere, 30 to 80 cm high, up to the edge of the road; clover, seed heads, a few yellow and white flowers. Today there is bare gravel, 1 m wide, and between the bushes a bare, light green patch of ground. (Built since then: [meadow and flowers](#8c-dense-meadow).)
* **The plants below the road in `valley` have to become three times as bright.** They stand in the shade of the bake there, and little light goes through the leaves.
* **The far hill** is a forest of its own with clearings, blue but not grey.
* **Shadows of trees on the road** are what makes the sun in the targets. Ours are baked and may fall elsewhere: compare the place, do not copy it.

**Do not copy:** the generator is softer than his engine. Bright : dark on the bank is 15 there; his meadow has [71 to 79](#in-numbers). For the dark between the blades his numbers count (8b). It also dried the puddles and painted the road darker; that is a matter of the light set, not of the plants.

### The green test

Today's plants, only their colours changed, in a test page. No file of the game was touched. **It gets the hue right in one go, but not the look:** blueberries and lingonberries are flat, cut-out paper leaves in one colour, and in green one sees it at once; moss shines out as a bare patch; the light that leaves and ground throw back is still that of the autumn. Bracken on the bank is smeared in the distance, in the autumn too.

The formula of that test; what the game has now stands in [8d](#8d-one-palette). It keeps the light of a colour and moves warm colours to green; trunks stay as they are, because no light comes through them:

```wgsl
fn summer(c: vec3f, trans: f32, height: f32, id: u32) -> vec3f {   // colour, light that comes through, height of the plant, its number
  let L = dot(c, vec3f(.2126, .7152, .0722)); let hi = max(c.r, max(c.g, c.b)); let strong = (hi - min(c.r, min(c.g, c.b))) / max(hi, 1e-4);
  let warm = clamp((c.r / max(c.g, 1e-4) - .80) / .7, 0.0, 1.0); let q = hash1(id * 5u + 1u);
  var leafy = smoothstep(.02, .10, trans) * smoothstep(.12, .35, strong); if (height < 1.3 && hash1(id * 7u + 3u) > .94) { leafy *= .35; }   // a few stay dry
  let t = select(mix(vec3f(1.0, 1.06, .30), vec3f(.80, 1.13, .30), q), mix(vec3f(.98, 1.07, .26), vec3f(.80, 1.13, .25), q), height < 1.3);
  return mix(c, mix(t * L * mix(1.0, select(.9, .6, height < 1.3), warm), c, (1 - warm) * .5), leafy);
}
fn summer_ground(c: vec3f, bare: f32) -> vec3f {                    // bare = share of gravel and mud
  let L = dot(c, vec3f(.2126, .7152, .0722)); let warm = clamp((c.r / max(c.g, 1e-4) - .80) / .7, 0.0, 1.0);
  return mix(c, vec3f(.88, 1.10, .30) * L * mix(1.0, .8, warm), (1 - bare) * mix(.4, .72, warm));
}
```

It went into `leaf_vertex` and `imp_fragment` (`scatter_shade.wgsl`), `card_fragment` (`scatter_near.wgsl`), `land_ground` and `land_color` (`land.wgsl`). Nine of ten fallen leaves were left out in `card_vertex` (`T.height < .1`).

### 8a. First 50 m

One place of Granlia, one light, few models. Same place in Cycles as a yardstick: it shows how dark a meadow really is between its blades.

#### What to take

About fifteen models are enough. The first two rows are not needed any more, since our own trees stay:

| | Which | Where from |
| --- | --- | --- |
| ~~Trees (2 or 3)~~ | [European Hornbeam](https://www.fab.com/listings/c6f917b6-ffcb-4b86-9d9f-5274ba7f6a8e) (10 forest trees, 4 field trees, 8 saplings, 5 seedlings), European Beech; Black Alder beside water | Vincent's Fab library, Unreal only |
| ~~Bush at the edge (1)~~ | Common Hazel | the same |
| Ferns (2) | [Lady Fern](https://www.fab.com/listings/3eead001-af7f-4b65-afcc-89c368f089bc), [Bracken Fern](https://www.fab.com/listings/b4bf4ef7-f341-48ee-b851-c3297909485d) | Fab |
| Grass (3 or 4) | [Tall Grass](https://www.fab.com/listings/d0e4e978-f881-4cc0-865e-faeb15ec70b9), [Cock's-foot Grass](https://www.fab.com/listings/237bfa58-1039-4835-8970-be9505d47e07), [Velvet Grass](https://www.fab.com/listings/19845a7b-bc09-4a34-8837-666f4d5f3e15), [Wild Grass](https://www.fab.com/listings/50d9a417-73ed-4132-9421-6be3d4f7432e), [Clover Varieties](https://www.fab.com/listings/8747f1bc-1309-45f1-bf82-8d82338e9e61) | Fab, **on the first PC** in `private/fab/` |
| Flowers, weeds (3) | [dandelion_01](https://polyhaven.com/a/dandelion_01), [nettle_plant](https://polyhaven.com/a/nettle_plant), [celandine_01](https://polyhaven.com/a/celandine_01) | Poly Haven, CC0 |
| Mushrooms (2) | [Bolete Mushrooms](https://www.fab.com/listings/83c5683b-19c3-483f-bf9e-1e2c35de1ba8), one Gilled Mushroom | Fab |
| Rocks (3 or 4) | [Cluster Rock Small](https://www.fab.com/listings/f186c225-178a-482b-a122-5508a318a4f0), [Rock Medium](https://www.fab.com/listings/b826d7ef-30e3-4cd4-831c-f548e8aa3288), [Rock Large](https://www.fab.com/listings/58697649-903a-484b-b6a7-90ea78b0c131), [Ledge Rock](https://www.fab.com/listings/034fcd08-2e37-407f-9e32-26291a8d18a3), all *Nordic Forest* | Fab |
| Logs, trunks, debris | the *Nordic Forest* logs, trunks and Tree Debris | Vincent's Fab library |

The *Nordic Forest* series belongs together, so nothing looks collected.

**Turning a model into one of ours** (`pipeline/veg/import.py`, new, runs in Blender without a window): metres and z upwards, foot at 0 → 4 or 5 levels (first one at most 5,000 triangles for small plants, 70,000 for a tree, like today) → flexibility and branch per corner → own shade and light through the leaves (`trace.py`) → pictures for the distance (`impostor.py`) → pack.

#### Out of Unreal

Tried on 26 December 2026: the tree packs load in Unreal **5.9**, although their page names 5.6 at most. Vincent chose five: Norway Maple, Common Hazel, European Beech, European Hornbeam, European Black Alder. They are source material. None of them is in the game, and nothing is decided about that.

![All large shapes of the five packs in light levels, the orange figure is 1.8 m tall](pictures/summer/trees.jpg)

| Pack | Large trees | Young ones | Height | Triangles, finest | Size |
| --- | --- | --- | --- | --- | --- |
| Common Hazel | 7 | 8 | .3 to 9.8 m | 1.8 million | 2.0 GB |
| European Beech | 9 | 8 | .2 to 48.5 m | 3.0 million | 5.2 GB |
| European Hornbeam | 14 | 13 | .2 to 16.7 m | 3.0 million | 4.1 GB |
| European Black Alder | 14 | 8 | .4 to 20.9 m | .6 million | 2.6 GB |
| Norway Maple | 10 | 5 | .3 to 25.3 m | 4.8 million | 3.4 GB |

Together 96 shapes in 537 models. All are checked: whole files, the right number of triangles, no corner missing.

They lie on the first computer in a small project of their own, outside the repository:

| Folder in `L:\RallyTrees` | What |
| --- | --- |
| `Content` | the packs as Unreal stores them |
| `Export\PACK\meshes` | one `.glb` per shape and level, in metres, y upwards |
| `Export\PACK\textures` | bark, leaves, trunks as `.png`; points to turn around as `.exr` and `.png` |
| `Export\PACK\pack.json` | triangles per level, sizes, which material belongs where, all numbers of the materials |
| `Scripts` | `run.ps1` exports one pack, `all.ps1` all five, `big.ps1` the largest shapes, `parts.mjs` and `check.mjs` look through the result, `look.py` draws it in Blender |

```powershell
& L:\RallyTrees\Scripts\run.ps1 -pack CommonHazel -limit 3000
```

What to know before doing it again:

1. **Loading.** The Fab plugin of the editor puts free packs straight into a project. They need not be in the library, but somebody has to be signed in. **Never export while a pack is loading:** all packs share the folder `MSPresets`, the export keeps its files open, and the installer gives up (`MF02-32`). The plugin says "completed" all the same; the truth is in the line `ProcessSuccess` of the editor's log.
2. **Script.** Start the editor without a window with `-ExecutePythonScript`. With `-run=pythonscript` a part is missing which the script needs.
3. **Finest level.** The shapes are made for Nanite, and Unreal hands out only a coarse stand-in for the finest level. `r.Nanite.Builder.FallbackTriangleThreshold=100000000` in `DefaultEngine.ini` gives the full one. Where a pack still asks for a stand-in, the script lifts that in memory.
4. **Last level.** It is a few flat cards for the pictures of the distance. The exporter loses their corners, unless it is told to take the source model.
5. **Memory.** One large tree takes about 10 GB while it is built. One pack at a time, the largest shapes last, with the editor closed.
6. **Two kinds of wind.** Each shape is there twice, with points to turn around (`PivotPainter`) and without (`SimpleWind`). Shape, colours and texture coordinates are the same in both (compared on one shape), so only the first is exported.
7. **Points to turn around.** They lie in two small textures per shape: `PosParent` (place and parent of a branch) and `DirLen` (direction and length). The second set of texture coordinates (`TEXCOORD_1`) says which point a corner belongs to: it hits the middle of one pixel of these textures. Stored per corner, they let branches move properly ([weather.md](weather.md#6-wind)).
8. **Colour of the leaves.** Four packs store it as usual, about (54, 65, 21). The summer leaves of the hazel, (9, 13, 1), look black: these numbers are light already, although the file says sRGB. Read as linear light they fit the other four. Its winter twigs are the same. In `pack.json` of the hazel both pictures have `linear: true`.
9. **Mask of the leaves.** Red cuts the leaf out, green is the gloss, blue the light through the leaf (wood is dark).
10. **Which material on which part.** In 63 of 394 coarse levels the packs name trunk, bark and decoration in the wrong order; Unreal does not show it, because Nanite never draws them. `parts.mjs` recognises each part by its height and texture coordinates and writes `parts` into `pack.json`. Use that, not `slots`.
11. **Empty folders** in the project vanish whenever a download is finished: Epic's installer clears them. Files are safe.

**Not exported:** Unreal's own pictures for the distance (186 pictures of 4096 or 8192 pixels, for its own material; our game draws its own) and the shapes without points to turn around.

For the game the middle levels matter: 43 of the 54 large shapes have one between 40,000 and 110,000 triangles, ours for a tree has about 70,000.

### 8b. Shade inside the grass

![Left without the shade, right with it](pictures/summer/depth.jpg)

#### What was built

Built on 26 December 2026, for the light set `summer` of Granlia. Evening and autumn day have no such map and look as before. F10, *Post effects*, *Models*, **Shade inside the grass**: Old, New, and *How dark*, 0 to 100 %, usually **20 %**. In the address: `&grass=shade:0` to `shade:1`.

* **How strong:** 100 % is what the formula says. Vincent saw it on 26 December 2026: "way too strong", try 20 %. The number of his meadow is no goal for ours, the eye decides. In the camera `grass`:

  | *How dark* | bright to dark | mean light of the bank |
  | --- | --- | --- |
  | Old | 21 : 1 | .159 |
  | **20 %** | 26 : 1 | .141 |
  | 40 % | 35 : 1 | .128 |
  | 100 % | 66 : 1 | .108 |
  | his meadow | 79 : 1 | |

* It costs .0 to .8 ms at Ultra.
* **One map for plants and ground** (`pipeline/builder/sward.mjs`, made together with the meadow by `npm run stage granlia meadow`): 1 m per texel, over the same part of the world as the light. It holds the height of the small plants, how many m² of leaf stand over a m² of ground (all, and our own alone, for *Meadow: Old*), their colour from above, and how much light comes through their leaves. It is made from the plants that really stand there. What one plant of each shape brings to it stands in `pipeline/veg/means.json` (`means.mjs`, some seconds; run it again after changing a small plant or the greens in `ambient.wgsl`).
* **The shader** (`src/render/wgsl/sward.wgsl`): the leaf over a point grows with the square of its depth, because a carpet is dense below and thin above. Sun, sky and the light through a leaf each fall in their own way. Every plant below 2.5 m reads the map once per corner; the ground lies at the bottom.
* **What had to be found by eye:** worked out strictly the bank became black (122 : 1), because the map knows the mean height only. A plant that stays lower than its neighbours stands in a gap, or it would not have grown there: so only 30 % of what is above its own top counts (`SWARD_LOWER`), for the ground 55 % (`SWARD_FLOOR`).
* **Moss** has a colour in the map but shades nothing: it lies on the ground.
* **Whoever measures again:** `node tools/grass.mjs "sets=old:depth=0;new:"` takes both pictures from one page load.

**Why it was flat**

* The bake of the sun knows trees, shrubs, saplings and boulders. Everything without a picture for the distance is left out: grass, ferns, berries, heather, moss, stones, stumps (`pipeline/builder/sun.mjs`, `if (!n || n.impostor === undefined …) continue`).
* Each plant knows the shade that it throws on **itself**, worked out alone on open ground (`trace.py`, [vegetation.md](vegetation.md)). It does not know its neighbours, apart from one factor per kind.
* The contact shadows help within some centimetres only.

**The idea it began with:** a meadow is a layer that swallows light. How much arrives depends on how deep a point lies below the tips, and that is a formula, not a shadow map.

```
depth = max(height of the plants around − height of this point above the ground, 0)
sky   = exp(−k · density · depth)
sun   = exp(−k · density · depth / max(sunDir.z, .15))
```

**Still open:** `SWARD_HIDES` (how much a m² of leaf hides) is an estimate; the reference in Cycles (8a) would give the real number. In the evening the sun is 7 to 9° high, there the formula gets dark quickly: whoever gives the autumn a map has to compare with the film.

### 8c. Dense meadow

#### The meadow that was built

![Left our own grass, right with the meadow](pictures/summer/meadow.jpg)

Five plants from Fab stand along Granlia, only in the light set `summer`. Evening and autumn day load none of their files and have the same plants as before. F10, *Post effects*, *Models*, **Meadow** and **Flowers** switch them: *Old* is our own grass alone, and no flowers.

| | Plants | Grows | Height in the game |
| --- | --- | --- | --- |
| Wild Grass | 140,417 | nearly everywhere, fills | 10 to 70 cm |
| Velvet Grass | 107,233 | patches of 6 m | 15 to 75 cm |
| Clover | 77,751 | patches of 5 m, there our grass makes room | 8 to 15 cm |
| Tall Grass | 31,966 | from 1.1 m beside the road | 60 cm to 1.1 m |
| Cock's-foot | 21,443 | from 1.3 m, only in the light | 60 cm to 1.3 m |

**Flowers**, eight kinds, 168,222 in all:

![Left the meadow without flowers, right with them](pictures/summer/flowers.jpg)

| | Colour | Plants | Grows | Height in the game | From |
| --- | --- | --- | --- | --- | --- |
| Buttercup | yellow | 41,034 | nearly everywhere, thicker in patches of 6 m | 40 to 75 cm | ours |
| Clover heads | white to pink | 34,521 | where clover grows | 15 to 23 cm | ours |
| Daisy | white and yellow | 26,315 | patches of 5 m in the sun | 35 to 60 cm | ours |
| Sea Thrift | pink | 21,182 | patches of 5 m in the sun, up to the road | 20 to 45 cm | Fab |
| Sea Campion | white, reddish cups | 18,409 | patches of 5 m | 30 to 50 cm | Fab |
| Blue Lupin | blue | 9,361 | only in patches of 9 m, from .9 m | 65 cm to 1.4 m | Fab |
| Cow parsley | white | 9,318 | from .8 m, in half shade too | 60 cm to 1.1 m | ours |
| Goldenrod | strong yellow | 8,082 | patches of 7 m, from 1.2 m | 45 cm to 1.3 m | Fab |

* **More or fewer:** the table `KINDS` in `pipeline/builder/meadow.mjs` has one line for each kind: `dens` = plants per m² in a patch, `patch` = width of the patches and how rare they are, `rest` = how many stand between them. Then `npm run stage granlia meadow`. New kinds go to the end of the table, then all others stay where they are.
* **Our own flowers** (`pipeline/veg/near/flowers.py`): bent stems and cards with [generated pictures](#generated-pictures) of petals and leaves (`pipeline/veg/fronds`, texts in `briefs.json`). 156 to 956 triangles up close.
* **The four from Fab:** *mid* made lighter, never *low*: there the cups of the campion turn into cardboard boxes. The spikes of the lupin are 1.6 times wider than in the scan, like the garden lupins gone wild at our roads. Its stems were lime and its leaves nearly black, so both come together (`CALM`). In the flat pictures for afar the petals are a few pixels bigger (`SWELL`), or the colour gets lost.

**How it works:**

* **Where** (`pipeline/builder/meadow.mjs`, `npm run stage granlia meadow`, 45 seconds): dense on the verge up to 15 m and in the clearings up to 58 m, thin under spruces, nothing tall in front of the replay cameras. A quarter of our own grass gives way (76,862 of 307,422 tufts); the rest stays as the fine floor. Without it the meadow looked poorer than before: bare ground between single tufts.
* **Plants** (`pipeline/veg/meadow.mjs`, a minute): five steps. For the grasses: First step *mid* up to 5 m, then the two steps of *low* up to about 25 m, then the flat picture of the plant, crossed. The first step has 700 to 7,000 triangles, the last 6 to 18.
* **Colour.** The scans have yellow stalks. Setting only the mean colour made the blades blue-green, so each picture is first pulled to one hue (`EVEN`). Normals turned halfway up and lighter feet make a tuft take light as a whole.
* **In the game:** `src/render/meadow.ts` puts the plants behind those of the stage; they are drawn by the shader of the ferns. `meadow: true` in a recipe gives a stage one.
* **Cost** in ms per picture at 1920 x 1080, first PC: Ultra + 2.4 to 3.7 (24 to 29 in all), High + 1.0 to 2.1 (12 to 16), Low + .7 to 1.3 (8 to 13). The flowers on top of that: Ultra + .8 to 1.2, High + .5 to .8, Low + .3 to .6. 12.1 MB more to load with the flowers, only in summer.
* **Whoever changes `scatter.pack`** has to make the meadow again: it knows by number which tufts give way. The builder does it by itself, the test `stages meadow` says so if not.

#### Grass from afar

![Above the ground as it was, below it looks like grass](pictures/summer/afar.jpg)

Built on 26 December 2026, step 4 of the plan below. Behind the last plants of the meadow the ground was pale and smooth. Now it goes on in the colour of the plants that stand there, with their shade, the light through their leaves, and tufts of half a metre with dark gaps (`land_afar()` in `land.wgsl`). It reads the [map of the shade](#8b-shade-inside-the-grass). It begins at 45 % of the reach, so there is no edge. Where the builder has put no plants because nobody comes there (34 m from the road, in clearings 58 m), the map goes on with their mean.

* **F10**, *Post effects*, *Models*: **Grass from afar** Old, New, and *How much*. **Plants up to** sets how far the plants themselves are drawn, 20 to 120 m, usually 62; the high ones go half as far again. In the address: `&grass=reach:30,afar:0`.
* **Measured** on an open patch about 45 m away: real plants have hue 89°, mean light .101; the painted ground (*Plants up to* 20 m) hue 92°, .093. The bare ground is paler and has no texture. It costs up to 1.2 ms at Ultra.
* **To test it hard:** `node tools/grass.mjs "at=570:walk:-40:-14:9:-2.5" "sets=plants:;painted:reach=20;bare:reach=20,afar=0"`. The painted ground has no flowers, so up close it shows; at 62 m it does not.
* From the road one sees little of it: on Granlia the wood hides the ground after 40 to 60 m. It will matter for the wide view (step 10).

**Still open:** step 2 of the plan below, filling on the graphics card for wide meadows, and the reach on the settings page of the players (it is only in F10). Wild and Velvet Grass end at 62 m, clover at 34 m; behind that stands our own grass. Lupins, goldenrod and cow parsley reach 95 m, the small flowers 62 m. The baked light still counts our own grass only.

#### The plan

**Before the meadow**, plants per m² by the distance from the middle of the road (`FLOOR` in `scatter.mjs`; in a clearing 1.5 times the grass):

| | 9 m | 13 m | 20 m | 27 m | 34 m |
| --- | --- | --- | --- | --- | --- |
| short grass | 3.2 | 1.5 | .25 | 0 | 0 |
| tall grass | .8 | .72 | .5 | .1 | 0 |
| all small plants together | 7.5 | 5.9 | 4.5 | 2.9 | 0 |

Granlia has 1,148,453 things in 12 MB; 224,722 of them are short grass. Making the lists four times longer would work, but not for wide meadows.

1. **Say where there is meadow.** A recipe already has `clearings`. The builder writes a map of density and mixture from it, together with the map of 8b.
2. **Fill it on the graphics card.** A compute pass walks a fixed grid around the camera, reads the map, and adds tufts to the lists that `cull` makes already. The seed comes from the cell, so every blade stays where it was, in the mirror and in the replay too. This is how the grass of DreamP works (`packages/world/scatter/three/grass.ts`: thinner with the distance, the rest wider, nothing below a pixel). Take the *method* from there, not the blades: they are single, plain and only 80 per m².
3. **Mix it.** Not one kind of grass: short, tall and dry stalks, clover, flowers, in patches of 2 to 10 m. His meadows live from that. New small plants: from the [list](#what-to-take).
4. **Let the ground be grass.** From about 60 m on `land.wgsl` shows the mean colour of the tufts, their soft light from behind and the shade of 8b, taken from the **same** numbers as the plants. He says himself that the border shows as soon as the two differ. Under the near tufts the ground gets the same colour, only darker, so gaps do not matter.
5. **Row on the settings page:** *Ground and plants close by* = how far the dense meadow reaches: 20 / 30 / 45 / 60 / 80 m.

**The five grasses and clovers from Fab** (raw and low of each, of Wild Grass also high and mid). Triangles of the heaviest variant, first step:

| | raw | high | mid | low |
| --- | --- | --- | --- | --- |
| Wild Grass, 11 to 40 cm | 104,155 | 11,966 | 6,240 | 2,328 |
| Tall Grass, 1 m, a group of tufts | 53,729 | | | 3,050 |
| Cock's-foot Grass, up to 1.5 m | 62,560 | | | 4,188 |
| Velvet Grass, 20 to 55 cm | 5,047 | | | 312 |
| Clover Varieties, 15 cm | 65,087 | | | 1,961 |

Our own `grass_tall_a` has 5,260 up to 6 m, then 1,262, 237 and 58. Rendered side by side, raw, high and mid of Wild Grass look alike; low has flat blades, and in Tall Grass kinked stalks. So: raw never goes into the game, mid is for the first metres (for the other four made out of raw), low from there on.

**Watch out:** the pictures are limited by triangles at Low. The tufts of level 0 have 5,800 triangles and are used up to 6 m; more of them than now need a lighter level 0. The physics does not know the grass, so nothing changes for best times.

### 8d. One palette

#### What was built

![Autumn day, summer in the game, painted target](pictures/summer/green.jpg)

The light set `summer` has `green: 1`: our own plants in green, near and far, in sun and rain, with fallen leaves gone and the light baked anew. How it works: [light.md](light.md#green-plants). Autumn by day and in the evening is as it was.

**Spruces and pines** (26 December 2026) were too dark for June. Vincent's photo of conifers on a slope in the sun was the measure:

![Left the needles of autumn, right those of the summer](pictures/summer/needles.jpg)

| | Hue | Middle brightness |
| --- | --- | --- |
| Photo, trees in the sun | 77 to 93° | .066 to .073 |
| Photo, one tree against the light | 121° | .022 |
| Wood behind the road in `open`, before → now | 121° → 114° | .042 → .063 |
| Big spruce in `open`, before → now | 106° → 103° | .027 → .047 |
| Spruce up close, against the light, before → now | 92° → 90° | .022 → .039 |

Pines stay a little darker than spruces, as in nature. F10, *Models*, **Spruces and pines** switches back.

| | Autumn day | Summer now | Target, sun |
| --- | --- | --- | --- |
| Bank in `grass` | 50°, .60, .147 | 78°, .54, .142 | 80°, .64, .078 |
| Trees in `open` | 51°, .34, .067 | 93°, .36, .099 | 83°, .35, .101 |
| Plants in `valley` | mean light .028 | 86°, .52, .035 | 78°, .51, .074 |

Hue, saturation, mean light. Measured before the [meadow](#8c-dense-meadow). **What is still missing:** better leaves on blueberries and lingonberries, and the trees below the road in `valley` are half as bright as in the target. The painted bank in `grass` lies in the shade, ours in the sun; that explains its number.

#### The plan for new plants

The most important trick of his engine is a cheap one: all plants take their colour from one family.

1. While packing, the colours of a plant or picture are divided by their mean. What is left is grey light and dark.
2. A table *kind → colour* for the theme (`src/world/themes.ts`) gives the colour back, with small differences from plant to plant. Greens within 70 to 100°, little saturation. Bright yellow is for flowers.
3. What leaves throw back is part of the soft light (`throwBack` in `pipeline/builder/light.mjs`), so the palette is baked with the theme.

### 8e. Sky and daylight

#### What was built

![Left the day with its painted sky, right the summer light under a real one](pictures/summer/sky.jpg)

A light set of its own, `summer`, beside `day`: `?stage=granlia&light=summer&sun=1&rain=0&fog=.85`, in the menu under *Time*. Evening, day and rain are as they were. How it works: [light.md](light.md#a-real-sky).

* **Photo:** [kloofendal_48d_partly_cloudy_puresky](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky) (CC0): scattered clouds, the sun in a gap, 48° high, as in Norway in June. It was slightly purple, so its green is raised by 6 % and its red lowered by 4 %.
* **Sky against sun.** In four real skies the sun gives a level plate 1.2 to 3.4 times as much light as the sky, in our `day` 6.4 times: one reason why its shade is so dark. `summer` has 2.8. The plants below the road in `valley` went from .028 to .037 (target .073): the rest has to come from leaves that let light through (8d).
* **Haze:** thicker and bluer. The far hill in `valley` now has 207°, .37, .182; the target 207°, .40, .178.
* **Still open:** Elgring (`lights: ['day', 'summer']` in its recipe, then `npm run stage elgring summer entry`), and the tone, step 4 below. The meadow stands now on Granlia; its plants are not in the bake.

#### What we have

Before the summer there were three skies, described in [light.md](light.md#sky-and-fog):

| | Made of |
| --- | --- |
| Closed sky, rain, fog | a photo (Poly Haven, `sky.pack`, 2048 x 1024), mixed with the fog |
| Evening | the clouds are a picture of their cover, all colour and glow is a formula (`evening_sky`) |
| Day | a formula only. Its clouds are the *gaps* of the evening picture, read the other way round (`set_sky`) |

So the day has the weakest sky, and it shows.

#### May we use the sky of DreamP?

**Not live.** Three reasons:

* Our light is baked for one sky. When sky and sun move on, the light on road and trees no longer fits.
* It is made for three.js. We would have to bring the library or write some 1,500 lines of shaders again.
* It costs time in every picture: by its own notes 1.0 to 1.6 ms for the clouds and .5 ms for the air at Ultra, on an RTX 3060 for laptops.

**As a painter: yes**, at High. Its Ultra level is broken at the moment. It renders one large picture of its sky for the sun that we want. We store it, and bake and draw with the same picture. In the game that costs nothing, maybe less than the formula.

| | Photo (Poly Haven, CC0) | Painted by DreamP |
| --- | --- | --- |
| Looks real | best | clouds good, a little like wool |
| Sun where we want it | only by turning, the height is fixed | exactly |
| Storm | a few dark ones | yes |

**So:** a photo for the day, DreamP for the storm and for every sun that no photo has.

**No paid pictures for the sky.** A generated picture knows no real brightness: a cloud beside the sun is as bright as paper, and we need the true values for the light. Its edges and its top do not close to a ball either. Poly Haven has more than 50 pure skies with true brightness, free, 16,000 to 24,000 pixels wide. Our sun stands 42° high by day. First to look at, by their names and tags: [kloofendal_38d_partly_cloudy_puresky](https://polyhaven.com/a/kloofendal_38d_partly_cloudy_puresky), [kloofendal_43d_clear_puresky](https://polyhaven.com/a/kloofendal_43d_clear_puresky), [kloofendal_48d_partly_cloudy_puresky](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky), [sunflowers_puresky](https://polyhaven.com/a/sunflowers_puresky).

#### Steps

1. **Done. Sky from a picture.** The light set of the theme gets `sky: { picture: 'sky/day.pack' }`. The game reads it in `set_sky`, the bake in `setSky` (`pipeline/builder/wood.mjs`). `closedSky()` beside it shows how a picture is read there. The two have to stay twins.
2. **Done. The photo for the day:** scattered clouds, sun 35 to 45° high, name ending in *puresky* (nothing but sky). The sun itself is painted out, ours stands there (`face`, `sun`). Azimuth and elevation of the set follow the photo. Exposure: like the present sky on average, or every other number has to change.
3. **Done. Haze:** thinner nearby, bluer far away (see [the numbers](#in-numbers)). `haze` in `lights.ts`, may be changed without a bake.
4. **Tone:** try AgX in F10 by day against our film, with more contrast. Then *Save to game*.
5. **Painter:** a small page in the DreamP project draws `captureLink` of the sky and of the clouds (`packages/world/sky`, `packages/world/clouds`) into 4096 x 2048 instead of its small cube, without the disc of the sun, and saves it. `npm run` in RallyBench turns that into a `.pack`.
6. Blue cabin behind the windscreen: look at it after step 2, it may come from the formula.

Slowly drifting clouds are possible later: the picture shifts, the mean of the light stays the same.

## 10. Wide view

His pictures are half landscape: three rows of hills, each paler than the one before. Our trees end at 400 m, so an open valley would show bare hills.

1. **Patches instead of trees.** Pictures of a group of about 20 trees, 25 x 25 m, seen from eight sides and from above at a slant, made like the pictures of single trees (`pipeline/veg/impostor.py`). From 300 m to 3 km they need about a twentieth of the cards.
2. **Coarse land out to 4 km**, with the colour of the tree tops where the forest closes.
3. **Haze** does the rest, see 8e.
4. A recipe with a long clearing on one side, to try it on. The land of a recipe (`mountain.rise`) is already described out to 2 km.

## Where models and pictures come from

| | What for | Where it lies |
| --- | --- | --- |
| [Poly Haven](https://polyhaven.com), [ambientCG](https://ambientcg.com) | stones, logs, leaves, ground, skies | anywhere, CC0 |
| Generated pictures (OpenAI) | fronds, leaves, dirt, masks | anywhere, like the pictures of our menus |
| Fab, Quixel Megascans | the summer theme, and repairs where it has the better model | only in the closed project, see below |

### Megascans

**Decided on 25 December 2026:** the project becomes closed source, so they may be used. Read in the [licence of Fab](https://www.fab.com/eula); this is how I understand it, I am no lawyer.

* **Allowed:** any engine, not only Unreal. Changing the models. Selling a game with them. Sharing them with people who work on the game, in a private repository. The two pages I opened, European Hornbeam and Cluster Rock Small, are free today, have the *Standard License* and allow use with AI. Look at each of the others before taking it.
* **Not allowed** (sections 4 to 6): passing the models on by themselves; players must be kept from taking them out; third parties may not build them into works of their own.

**Before the first model goes into git:**

1. **Close the repository. Done:** Vincent says it is private (25 December 2026). The copy on GitHub (`Vincentchat/rallybench`) has to be private before anything from Fab is pushed. What was pushed once stays in the history. If it is a fork, GitHub does not let it become private by itself: then make a new private repository and push there. Until then the models lie in `private/`, which git ignores.
2. **Keep the credits.** What we have from Trollvei 84 stays MIT (code) and CC BY 4.0 (models, textures, sound), also in a closed game: the notice, "Trollvei 84 by @matthewabides", the link and what we changed. `CREDITS.md` then says which files are not CC BY.
3. **Pack the models in our own format**, as the plants are today. No loose glTF or FBX files in the finished game.

**Later:** mods may not contain these plants. Whether a mod may *use* them inside our game is not clear from the text; ask Epic before the Workshop opens. In a web version everybody could load the pack directly, so I would leave them out there.

### Generated pictures

* The key is there on the first computer, as `OPENAI_API_KEY` for this user. The other computer needs it, too. It never goes into a file of the project.
* The image tool of Codex is free with the account and made the pictures of the menus. Enough for single leaves and fronds. Use the paid one only when its pictures are too small; [gpt-image-2.5-sunburst](https://developers.openai.com/api/docs/models/gpt-image-2.5-sunburst) costs 30 dollars per million tokens of picture, half of that in a batch.
* **Ask for:** one frond, flat, seen straight from above, even light without shadow, plain background in a colour that no leaf has. Several in one style, then on one sheet.
* **What it cannot give:** matching normals, light through the leaf, brightness beyond white. The first two can be made from the picture (veins and midrib as height, thickness from brightness).

## For the other computer

It does wind and rain ([weather.md](weather.md)). Unreal and Fab are not needed there, and neither are the scans or the key for pictures.

**Take along**

* This project, from GitHub (`Vincentchat/rallybench`, branch `main`). Everything the game needs is in it, `public/assets` too; about 270 MB to load. Only pictures for looking at (`shots/`), the installed packages and finished builds are left out.
* DreamP, from GitHub too (`Racer-Game`, branch `main`), in a folder beside this one: numbers for wind and rain in `packages/world` and `packages/rendering`, later skies for 8e.
* For step 8 only, if it is ever done there: the three pictures of his forest as a target (they belong to him, so they are not in this project), and the key for pictures, see [above](#generated-pictures).

**Programs**

| | For |
| --- | --- |
| Node 22.18 or newer, Chrome or Edge | everything |
| Python 3 with Pillow | `npm run stage` (shapes of the trees for the sun); not for wind and rain |
| Blender 5.2 or newer | the splashes of the rain (7). The wind does not need it |
| NumPy, SciPy | new plants (8), if some are made there (`py -m pip install numpy scipy`) |

On the first computer Python 3.14 with Pillow, Blender 5.3 and Unreal 5.9 are there, NumPy and SciPy are not. The film project (`FILM_DIR`) is not there either. `pipeline/veg` reads plant tables from it, so new models need the import of 8a, not the old way.

**First of all**

```sh
npm install
npm run dev
node tools/cameras.mjs before
```

The last one makes the pictures that every later step is compared with. Times from another graphics card say nothing about the first PC (RTX 2070): there, compare before and after only, and measure again on the first PC at the end.

### How we work

* **Vincent decides by eye.** Show full HD pictures, old against new, same place, by day **and** in the evening. Say where to look in the game. Then wait, before the next big part begins.
* **The old stays.** Everything new gets a switch in F10, old against new. Nothing else in the picture may change.
* **F8 and F10 show what the game shows.** They never change the picture by themselves. What does nothing at a place is grey and says why.
* **Looks before speed.** Goal on the first PC at 1920 x 1080: High 60, Very high 40, Ultra 20 to 25 pictures a second.
* **Quick checks while we try things:** compiler, the tests of what was changed (`node tools/tests.mjs NAME types=1`), a few pictures. No runs of the whole game (`tools/drive.mjs`). Say what was not checked.
* **Work out once what can be worked out once:** a script in `pipeline/` writes a file, the game only reads it, like `logs.bin`.
* **Vincent does git.** Nothing is committed or pushed without a clear yes.
* **Documents in simple words**, kept up to date with every step. Text in the game too.
* **Never into the project:** keys, passwords, names of computers.

## Not now

* **Live global light, virtual shadow maps, voxels, mesh shaders.** The first two are baked here, WebGPU has no mesh shaders, and voxels for trees would be a new renderer.
* **Bounced light in screen space.** Our occlusion already uses the right method, so it could be added there. But occlusion is the most expensive of our effects (3 to 4 ms at Ultra), and shade in the grass brings far more.
* **Millions of triangles per tree.** At 100 km/h nobody counts leaves.

## What is known and what is not

* His description of the grass is short. How many cards per m² he draws, and what they cost, he has not said; he has announced more videos.
* The formula of 8b and the filling of 8c on the graphics card are ideas that fit our code. Neither has been tried.
* From Fab only the five grasses of 8c are here; some of the rest I know by name only. Step 5 did without it.
* The five tree packs are exported, but no shape has been through the import of 8a yet.
* DreamP's times come from its own notes and were not measured again.
