# Credits

**Open Rally** grew out of **Trollvei 84** ([RallyBench](https://github.com/matthewthedude/rallybench)) by [@matthewabides](https://x.com/matthewabides). What was changed: new menus and their pictures, cups and races against rivals, five graphics levels, keys that can be changed, a stage builder and the stage Granlia made with it, light by day. The race for two, contact between cars, recorded backfires and the floor of the car come from its later version (December 2026).

**Trollvei 84** was made with Claude, the AI model of Anthropic: first a film in Blender, then this game from the film. Code, shapes, textures, light, physics, sound and letters are its work, unless they stand below.
All brands, names, number plates and places are invented; if one of them exists, that is chance.

## Scans and sky: Poly Haven, ambientCG

From [Poly Haven](https://polyhaven.com), public domain ([CC0](https://polyhaven.com/license)). Every page names the people who made the scan. Thank you!

| In the game | Scans |
| --- | --- |
| Sky (`public/assets/sky`) | [mud_road_puresky](https://polyhaven.com/a/mud_road_puresky), summer: [kloofendal_48d_partly_cloudy_puresky](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky) |
| Verge, ditch and forest floor (`public/assets/stage/tex`) | [leaves_forest_ground](https://polyhaven.com/a/leaves_forest_ground), [forrest_ground_01](https://polyhaven.com/a/forrest_ground_01), [forest_leaves_02](https://polyhaven.com/a/forest_leaves_02), [brown_mud_rocks_01](https://polyhaven.com/a/brown_mud_rocks_01), [rocky_gravel](https://polyhaven.com/a/rocky_gravel) |
| Bark, timber, stones (`public/assets/veg`) | [pine_bark](https://polyhaven.com/a/pine_bark), [knotted_pine_bark](https://polyhaven.com/a/knotted_pine_bark), [bark_brown_02](https://polyhaven.com/a/bark_brown_02), [mossy_rock](https://polyhaven.com/a/mossy_rock) |
| Boulders, logs, stumps, sticks (`public/assets/veg/near*`) | [rock_moss_set_02](https://polyhaven.com/a/rock_moss_set_02), [dead_tree_trunk](https://polyhaven.com/a/dead_tree_trunk), [dead_tree_trunk_02](https://polyhaven.com/a/dead_tree_trunk_02), [tree_stump_01](https://polyhaven.com/a/tree_stump_01), [tree_stump_02](https://polyhaven.com/a/tree_stump_02), [dry_branches_medium_01](https://polyhaven.com/a/dry_branches_medium_01) |

From [ambientCG](https://ambientcg.com), public domain ([CC0](https://docs.ambientcg.com/license/)), in the same files: fallen leaves [LeafSet007](https://ambientcg.com/a/LeafSet007), [LeafSet008](https://ambientcg.com/a/LeafSet008), [LeafSet015](https://ambientcg.com/a/LeafSet015), and the grain of the boulders, [Rock046S](https://ambientcg.com/a/Rock046S). Thank you!

They were cropped, mixed, tinted and packed anew. The tarmac, the paint, the mud on the car, the cloth of the suit and everything else were computed.

## Meadow: Fab

Nine plants of the summer meadow (`public/assets/meadow`) are Quixel Megascans from [Fab](https://www.fab.com), made lighter and recoloured: [Wild Grass](https://www.fab.com/listings/50d9a417-73ed-4132-9421-6be3d4f7432e), [Tall Grass](https://www.fab.com/listings/d0e4e978-f881-4cc0-865e-faeb15ec70b9), [Cock's-foot Grass](https://www.fab.com/listings/237bfa58-1039-4835-8970-be9505d47e07), [Velvet Grass](https://www.fab.com/listings/19845a7b-bc09-4a34-8837-666f4d5f3e15), [Clover Varieties](https://www.fab.com/listings/8747f1bc-1309-45f1-bf82-8d82338e9e61), [Blue Lupin](https://www.fab.com/listings/e652a744-2003-407e-abdf-745de209776a), [Sea Thrift](https://www.fab.com/listings/c14a3c67-e240-40c4-b381-0252ef0e4bad), [Goldenrods](https://www.fab.com/listings/d3fd133b-2160-4bbc-93b8-f8a0083e9689), [Sea Campion](https://www.fab.com/listings/ea4f9fd0-1f35-43d9-a6a5-2958007e5b55). Buttercups, daisies, cow parsley and clover heads are our own. They are **not free**: the [licence of Fab](https://www.fab.com/eula) allows them inside a finished game, not as files for others. So this folder must never be in a public repository.

## Crashes and backfires: Freesound

Crashes and backfires sound from recordings by people on [Freesound](https://freesound.org), public domain ([CC0](https://creativecommons.org/publicdomain/zero/1.0/)): [all 69 with their authors](docs/sounds.md). Thank you! Engine, road, rain and everything else is synthesised.

## Letters

* The menus use [Poppins](https://github.com/itfoundry/Poppins), Copyright 2020 The Poppins Project Authors, SIL Open Font License 1.1; cut down to the letters the game needs. Its text is in `public/licences.txt`.
* Instruments and signs use **Trollvei**, a typeface that a program drew for this game (`src/ui/build/`). Licence as the other assets.
* The display on the steering wheel is a text of the Blender scene. Its 54 characters (`src/ui/dashfont.ts`) have the outlines of the font that Blender gives to every new text object; it is part of Blender and carries no licence text of its own.
* Lettering on car, suit and cabin came into the textures as pictures, set with typefaces of macOS. No typeface file is included.
* The simple icons of the menus are [Material Icons](https://github.com/google/material-design-icons) by Google, Apache License 2.0.

## Generated pictures

The pictures in `public/assets/ui/menu` were made for this game with an image generator, after pictures of the game itself. The same goes for the targets for rain and summer in `docs/pictures/rain` and `docs/pictures/summer`, which are not part of the game; for the summer, pictures of Toni Macaroni's forest were given to the generator as a reference for colour and light. So were the fronds of the ferns, the petals and leaves of our own flowers, the granite of the stones at the edge of the road, the saw cuts of the log stacks, and the moss (`pipeline/veg/fronds`, `pipeline/veg/faces`), and the wisps of spray over the road in a storm (`public/assets/rain/spray_*.webp`).

## Code

| | Licence | |
| --- | --- | --- |
| [meshoptimizer](https://github.com/zeux/meshoptimizer), Arseny Kapoulkine | MIT | unpacks triangles and vertices; the only foreign code that is in the game as it is |
| [Screen Space Shadows](https://www.bendstudio.com/blog/inside-bend-screen-space-shadows/), Bend Studio, © 2023 Sony Interactive Entertainment | Apache 2.0 | the contact shadows (`src/render/wgsl/near.wgsl`), rewritten in WGSL and changed |
| [Godot Engine](https://github.com/godotengine/godot/pull/118045), its contributors | MIT | what it changed in these shadows: perspective, reversed depth |
| [SmartImposter](https://github.com/SamG-Coder/SmartImposter), SamG-Coder | MIT | four files to read in `docs/reference/smartimposter`; not part of the game |
| [Vite](https://vite.dev), [TypeScript](https://www.typescriptlang.org), [@webgpu/types](https://github.com/gpuweb/types), [puppeteer-core](https://pptr.dev) | MIT, Apache 2.0, BSD 3-Clause, Apache 2.0 | only to build and to test |
| [Blender](https://www.blender.org) with Cycles, [Python](https://www.python.org), [NumPy](https://numpy.org), [SciPy](https://scipy.org), [Pillow](https://python-pillow.org) | GPL 3, and others | only to make the assets; not included |

The notices of meshoptimizer, Bend Studio, Godot, Poppins and Material Icons travel with every build: `public/licences.txt`.

## Methods

Written for this game, but not invented for it: GGX reflection, ambient cubes, precomputed light transport, temporal anti-aliasing, billboards seen from eight sides, XPBD cloth (in the film), a grip curve over the combined slip, impulse responses, ambient occlusion with a visibility bitmask (Therrien, Levesque, Gilet), a memory for thin and flickering things in the anti-aliasing (idea of TSR in the Unreal Engine). Thanks to everybody who has written about them in the open.

## Licence of what is ours

Code (`src`, `pipeline`, `test`, `tools`, `functions`): MIT, see [LICENSE](LICENSE). Scripts that use Blender's Python interface (`bpy`) may also be used under the [GNU GPL](https://www.gnu.org/licenses/gpl-3.0.html), version 3 or later.
Everything in `public/assets` except the plants from [Fab](#meadow-fab) in `public/assets/meadow`, the pictures in `docs/` and the film: [Creative Commons Attribution 4.0](https://creativecommons.org/licenses/by/4.0/). Name "Trollvei 84 by @matthewabides" and link to this repository.
