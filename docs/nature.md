# The land beside the road: what to do

Written on 25 December 2026. Two computers work on it, see [who does what](#which-computer-does-what). This is the detailed part of the [photorealism plan](photoreal.md). **Built so far: step 5**, the four repairs, the new wind of step 6 (Vincent said yes on 25 December 2026), the new rain of step 7 (yes on 26 December 2026) and the thunderstorm of step 9, which waits for Vincent's eye. New wind and new rain are off until they are made the default; the storm is a weather of its own in the menu. Everything else is a plan. Wind, rain and storm have a page of their own: **[weather.md](weather.md)**.

**Start here:** on the other computer [what it needs and how we work](#for-the-other-computer), then wind and rain in [weather.md](weather.md), with a [prompt to start with](weather.md#prompt-to-start-with).

## Decided

1. **Today's look stays.** The autumn of the film is not rebuilt. Only four things in it are repaired, because they are plainly bad: stones, logs, leaves on the ground, ferns.
2. **New plants make a new theme**, a second world beside the autumn. Whatever changes the whole look (green, dense meadow, new sky) happens there.
3. **Today's wind and rain stay the default.** New ones stand beside them, F10 compares.
4. **Few models, but good ones.** Only the side of the road has to look great.
5. Looks before speed. The target pictures are those of [Toni Macaroni's forest](https://www.youtube.com/watch?v=uR5EvBWxN14).
6. **The project becomes closed source**, so Megascans may be used, in the repairs too. What that needs first: [Megascans](#megascans).

### Which computer does what

| | Steps | Why |
| --- | --- | --- |
| **First PC** (Fab library, Unreal 5.9, Blender 5.3) | 5 repairs (**done**), 8 summer, later 10 and 11 | needs models from Fab |
| **Other computer** | 6 wind, 7 rain, 9 thunderstorm: all three are built | needs no Megascans, only shaders and one small simulation in Blender |

Step 5 is in `main`, so the other computer begins there. Steps 6 and 8b both change `place()` in `scatter.wgsl`. If both computers work at the same time, each gets a branch of its own, and the first one that is done goes into `main` before the other goes on.

## Order of work

| # | Step | Needs | Done when |
| --- | --- | --- | --- |
| 5 | **Four repairs** in today's look: stones, logs, leaves, ferns. **Built**, see [below](#what-was-built) | free scans (CC0), a leaf material with textures | each of the four holds beside a photo in the free camera; nothing else has changed |
| 6 | **Wind**, and the page *Weather* in F10 | shader | [weather.md](weather.md#6-wind) |
| 7 | **Rain**, up to a cloudburst | shader (built without Blender) | [weather.md](weather.md#7-rain) |
| 8 | **A second theme: summer** | | |
| 8a | 50 m of Granlia with new models, a reference in Cycles | Blender, Unreal for some trees | game, Cycles and difference on one sheet |
| 8b | Shade inside the grass | shader, one small map per stage | bright to dark in near grass at least 50 : 1 in the sun (today 21, his 79) |
| 8c | Dense meadow, and ground that looks like grass from afar | builder, shader | no bare ground up to 60 m in the camera `grass`, no visible edge behind that |
| 8d | One palette for all plants | data, a bake | grass has a hue of 70 to 90° (today 48 to 56°) |
| 8e | Sky from a photo, daylight, tone | a sky, a bake | the day looks as real as the evening |
| 9 | **Thunderstorm**, the top level: huge dark sky, lightning, thunder. **Built**, waits for Vincent's eye | 6, 7, a sky of its own | [weather.md](weather.md#9-storm) |
| 10 | **Wide view**: forest on far hills | builder, shader | a stage with an open valley, nothing pops |
| 11 | **Everywhere**: the theme on all stages, softer changes of the trees | time for bakes | all stages pass their tests |

* 5 comes first because it builds the tool for 8: plants with cut-out photo textures. 6 and 7 depend on nothing and may be swapped.
* Every step ends as always: a sheet of the fixed cameras by day **and** evening, new times, its rows on the settings page.

## 5. Four repairs

### What was built

Built on 25 December 2026. The first models are still in the game: F10, *Post effects*, **Models** switches between old and new, all together or one by one: stones, fallen wood, log stacks, leaves, ferns, bark of trees. New is the default; *Save to game* keeps another choice. In the address: `&models=old`.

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

**What a theme is:** plants, their mixture, ground, colours, light and sky. The road, the land, the trunks and the stage stay. The autumn is the first theme and does not change.

* `src/world/themes.ts`: name, plant pack, mixture (`FLOOR` of `scatter.mjs` per theme), textures of the ground, palette, its light sets.
* Files of a stage: `public/assets/STAGE/THEME/`. Plants and light are baked per theme, about 8 MB and 2 to 3 minutes for each stage and light.
* Menu: one more line in Single race. A stage without the theme does not offer it.
* **The same trunks at the same places.** Trees, bushes, stumps, boulders and logs stop the car (`solids` in `scatter.mjs`). A theme may exchange the tree, but not its place or how thick it is at the bottom. Otherwise best times and ghosts belong to one theme only.

### 8a. First 50 m

One place of Granlia, one light, few models. Same place in Cycles as a yardstick: it shows how dark a meadow really is between its blades.

#### What to take

About twenty models are enough:

| | Which | Where from |
| --- | --- | --- |
| Trees (2 or 3) | [European Hornbeam](https://www.fab.com/listings/c6f917b6-ffcb-4b86-9d9f-5274ba7f6a8e) (10 forest trees, 4 field trees, 8 saplings, 5 seedlings), European Beech; Black Alder beside water | Vincent's Fab library, Unreal only |
| Bush at the edge (1) | Common Hazel | the same |
| Ferns (2) | [Lady Fern](https://www.fab.com/listings/3eead001-af7f-4b65-afcc-89c368f089bc), [Bracken Fern](https://www.fab.com/listings/b4bf4ef7-f341-48ee-b851-c3297909485d) | Fab |
| Grass (3 or 4) | three of the ten [Wild Grass](https://www.fab.com/sellers/Quixel%20Megascans?q=wild%20grass) sets: short, tall, dry | Fab |
| Flowers, weeds (3) | [dandelion_01](https://polyhaven.com/a/dandelion_01), [nettle_plant](https://polyhaven.com/a/nettle_plant), [celandine_01](https://polyhaven.com/a/celandine_01) | Poly Haven, CC0 |
| Mushrooms (2) | [Bolete Mushrooms](https://www.fab.com/listings/83c5683b-19c3-483f-bf9e-1e2c35de1ba8), one Gilled Mushroom | Fab |
| Rocks (3 or 4) | [Cluster Rock Small](https://www.fab.com/listings/f186c225-178a-482b-a122-5508a318a4f0), [Rock Medium](https://www.fab.com/listings/b826d7ef-30e3-4cd4-831c-f548e8aa3288), [Rock Large](https://www.fab.com/listings/58697649-903a-484b-b6a7-90ea78b0c131), [Ledge Rock](https://www.fab.com/listings/034fcd08-2e37-407f-9e32-26291a8d18a3), all *Nordic Forest* | Fab |
| Logs, trunks, debris | the *Nordic Forest* logs, trunks and Tree Debris | Vincent's Fab library |

The *Nordic Forest* series belongs together, so nothing looks collected.

**Turning a model into one of ours** (`pipeline/veg/import.py`, new, runs in Blender without a window): metres and z upwards, foot at 0 → 4 or 5 levels (first one at most 5,000 triangles for small plants, 70,000 for a tree, like today) → flexibility and branch per corner → own shade and light through the leaves (`trace.py`) → pictures for the distance (`impostor.py`) → pack.

#### Out of Unreal

The tree packs exist for Unreal only, and they bring levels, seasons and pivots for the wind (Pivot Painter).

1. The page names Unreal 4.25 to 4.27 and 5.0 to 5.6. The first computer has **5.9**. Try it there; if the pack does not load, install 5.6.
2. Add the pack to an empty project. Drive C and G have less than 60 GB left, L has 2.4 TB: put project and packs on L.
3. A Python script in the editor exports meshes with all levels, and the textures. The glTF exporter and Python are part of the installed 5.9.
4. Pivots lie in extra texture coordinates or textures. Read them out and store them per corner, then branches move properly ([weather.md](weather.md#6-wind)).

Best done **on the first computer, before moving**: Unreal and the library are there, and only the exported files have to travel.

### 8b. Shade inside the grass

**Why it is flat today**

* The bake of the sun knows trees, shrubs, saplings and boulders. Everything without a picture for the distance is left out: grass, ferns, berries, heather, moss, stones, stumps (`pipeline/builder/sun.mjs`, `if (!n || n.impostor === undefined …) continue`).
* Each plant knows the shade that it throws on **itself**, worked out alone on open ground (`trace.py`, [vegetation.md](vegetation.md)). It does not know its neighbours, apart from one factor per kind.
* The contact shadows help within some centimetres only.

**The idea** (not tried yet): a meadow is a layer that swallows light. How much arrives depends on how deep a point lies below the tips, and that is a formula, not a shadow map.

```
depth = max(height of the plants around − height of this point above the ground, 0)
sky   = exp(−k · density · depth)
sun   = exp(−k · density · depth / max(sunDir.z, .15))
```

1. `pipeline/builder/scatter.mjs` writes a small map with it: height and density of the small plants, 1 m per texel, smoothed over about 1.5 m. One picture per stage.
2. `src/render/wgsl/scatter.wgsl`, `place()`: small plants (`T.height < 1.6`) read the map once per corner and hand on `sky` and `sun`.
3. `scatter_shade.wgsl`, `leaf_light()`: `own` is multiplied by `sky`, `let sun = sun_visible_vertex(rel) * F.sun * vis` by `sun`. The light that shines *through* a leaf should fall more slowly than the direct one.
4. `land.wgsl`: the ground itself lies at the full depth. The soft light on the ground already has round spots below plants (`shade` in `light.mjs`), so there only the sun is added.
5. `k` is fitted to the meadow in Cycles (8a).

**Watch out:** a plant must not be darkened by itself twice, so subtract its own share of the density. The car must still flatten and shade as before. In the evening the sun is 7 to 9° high: the formula gets dark quickly there, compare with the film.

**Cost:** one texture read per corner. Nothing new per pixel.

### 8c. Dense meadow

**Today**, plants per m² by the distance from the middle of the road (`FLOOR` in `scatter.mjs`; in a clearing 1.5 times the grass):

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

**Watch out:** the pictures are limited by triangles at Low. The tufts of level 0 have 5,800 triangles and are used up to 6 m; dense meadow needs a lighter level 0 for the filling. The physics does not know the grass, so nothing changes for best times.

### 8d. One palette

The most important trick of his engine is a cheap one: all plants take their colour from one family.

1. While packing, the colours of a plant or picture are divided by their mean. What is left is grey light and dark.
2. A table *kind → colour* for the theme (`src/world/themes.ts`) gives the colour back, with small differences from plant to plant. Greens within 70 to 100°, little saturation. Bright yellow is for flowers.
3. What leaves throw back is part of the soft light (`throwBack` in `pipeline/builder/light.mjs`), so the palette is baked with the theme.

**A quick try before any new model:** today's plants with a green table. It shows what the green alone does.

### 8e. Sky and daylight

#### What we have

Three skies, described in [light.md](light.md#sky-and-fog):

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

1. **Sky from a picture.** The light set of the theme gets `sky: { picture: 'sky/day.pack' }`. The game reads it in `set_sky`, the bake in `setSky` (`pipeline/builder/wood.mjs`). `closedSky()` beside it shows how a picture is read there. The two have to stay twins.
2. **The photo for the day:** scattered clouds, sun 35 to 45° high, name ending in *puresky* (nothing but sky). The sun itself is painted out, ours stands there (`face`, `sun`). Azimuth and elevation of the set follow the photo. Exposure: like the present sky on average, or every other number has to change.
3. **Haze:** thinner nearby, bluer far away (see [the numbers](#in-numbers)). `haze` in `lights.ts`, may be changed without a bake.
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

1. **Close the repository.** The copy on GitHub (`Vincentchat/rallybench`) has to be private before anything from Fab is pushed. What was pushed once stays in the history. If it is a fork, GitHub does not let it become private by itself: then make a new private repository and push there. Until then the models lie in `private/`, which git ignores.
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
* The formula of 8b and the filling of 8c are ideas that fit our code. Neither has been tried.
* Nothing from Fab was downloaded yet, and I know some of it by name only. Step 5 did without it.
* Whether the tree packs load in Unreal 5.9 has not been tried.
* DreamP's times come from its own notes and were not measured again.
