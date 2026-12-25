# The low sun

Files: `src/render/sun.ts`, `src/render/wgsl/{sun,shaft}.wgsl`, `public/assets/sun/*`, `pipeline/sun/*`, proof page `test/sun.html`.

The other stages have files of their own in the same format, made by `pipeline/builder/sun.mjs` ([stages.md](stages.md)); the numbers here are those of the first.

**A high sun** (light sets, [light.md](light.md)) uses the same format and the same shaders. What the script does differently then:

* The whole road is in the fine box, not only its sunny part.
* Shadows are as sharp along the sun as across it, so the ground map has square texels, 12.5 cm. The volume has cells of .5 x 1 m.
* The disc is nearly that of the real sun (`disc` in `sun.pack`, half its width in degrees), so the edges stay sharp. The shadow of the car uses the same number.
* Every sheet of a tree crown stands at its own place towards the sun. At a low sun they may all stand in the middle, at a high one the crown would shrink to a line.
* Farther than 26 m from the road the ground map only keeps how bright it is, and the file stays small.

The sun shines in two parts of the stage: s = 395 ... 670 (azimuth -41°, 9° high) and from s = 1085 to the finish (-76.5°, 6.9°).
**Only trees, shrubs, saplings, boulders and props are in the bake of our own stages.** Grass, ferns, berries, stones and stumps throw no shadow there ([nature.md](nature.md#8b-shade-inside-the-grass)).
Trees and sun stand still, so nobody has to draw the wood a second time from the sun: how much of the sun's disc can be seen from every place is baked with the trees of the film.
Only the car throws a shadow that is made in every frame (from the depth map that `CarLayer` draws anyway).

The sun changes its place at `late` = 850 m, in one step. In "Changing" it is behind the clouds there. "Clear" would show the jump, so a cloud passes: `CLOUD` and `weatherUnder()` in `src/game/stage.ts`, gone 10 m before and after, 70 m to fade. **Clear v2** and **Clear v3** keep the first or the late sun all the way; only a stage with two suns offers them. Outside its own fine box each sun has only the coarse shadows of the wide volume.

## What the game loads

Everything lies in a frame that is turned to the sun: `a` = metres towards the sun, `u` = metres to the right of it, `h` = metres above the smoothed ground. Shadows run along `a`, so texels may be long in this direction.

| | texel u x a | what for |
|---|---|---|
| fine volume, 28 layers up to 24 m | .2 x 1 m | trunks, leaves, props, car, beams; only around the two sunny parts |
| wide volume, the same layers | 2 x 4 m | the whole stage and 170 m beside the road, so that the far wood is neither black nor fully lit |
| mean volume | 8 x 8 m | the wide one blurred over 16 m, the beams compare with it |
| ground map | 5 x 25 cm | road, land, water |
| heights | 1 m / 4 m | height of the smoothed ground |

* Layer k lies e^(.12 k) - 1 metres above the ground: 13 cm apart at the bottom, 3 m at the top.
* The files hold square roots (dark places keep their precision). While loading the game squares them and unfolds them into one `r8unorm` 3D texture and one `r8unorm` 2D texture with mip levels.
* The fine box fades into the wide volume over its last 8 m. Two boxes in one texture have copied borders between them.
* Soft edges are in the data: the lamp of the bake has the 1.6° of the film's sun. 5 cm are enough because a trunk 10 m away already has an edge of 28 cm.

## Functions of sun.wgsl (group 0, all shader stages)

* `sun_visible(rel, n, pix)` solid things. Looks 1.2 m towards the sun, because the shadow that a trunk throws on itself is in the volume too. n = 0: without the shadow of the car (the car has its own).
* `sun_visible_vertex(rel)` leaves, needles, grass.
* `sun_visible_ground(rel, n, pix)` road, land, water. Works after a branch: the footprint for the mip levels is computed, not derived.
* `sun_baked(p)`, `sun_baked_mean(p)` the trees alone, p = world.
* Behind start and finish the world is mirrored (`ends.wgsl`): the baked functions read the folded place, the shadow of the car stays where it is.
* `shaft_at(t, uv, dist)` share of the sun in the haze up to `dist` metres, from the half size picture `R.shaft`.

`F.sun` (the hole in the clouds) is not part of any of them. A uniform full of zeros means: sun everywhere, so pages without this part work.

## Shadow of the car

`encodeCar` copies the depth map of `CarLayer` at half the size (the original cannot be bound while it is drawn). Its light camera is repeated in `carMatrix()`: **when the camera in `CarLayer.prepare` changes, change `CAR` in sun.ts too.** The map ends 3 m behind the car, there every texel that is not empty throws a shadow on what lies behind it.

## Beams

`shaft.wgsl`, half size: 7 to 36 steps, by the settings (12 at High), through the volume with noise that changes every frame, weighted like the fog and the ground mist of the evening; two blurs that respect the distance; `shaft_at` picks the neighbours at the right distance.
The film has no shadows in its fog. So a step does not count the light itself but its difference to the mean of the surroundings, and large differences in the picture (open road against dark wood) are weakened: on average the haze stays as bright as in the film, only the beams stand out.
`sun.beams`: `strength` (0 = off, haze of the film), `steps`, `fine` (contrast of the beams), `wide` (contrast of large areas), `far` (metres), `most` (upper limit).

## Making the files

```
blender -b --factory-startup --python pipeline/sun/bake.py -- sun=both spp=16 ground=256 tag=final     # needs FILM_DIR, BUILD_DIR; about 9 minutes per sun on a desktop with a fast graphics card
python3 pipeline/sun/atlas.py tag=final                                                                 # needs BUILD_DIR; numpy, Pillow with AVIF
```

* `bake.py` lays thin white sheets at three heights per layer into the scene of the film and lets Cycles bake the direct light on them. The sheets throw no shadow. Their normals point at the sun (attribute `custom_normal`; a constant normal in the node tree is folded away by Cycles).
* `atlas.py` takes away the noise (Wiener filter with the known number of rays), puts the boxes together and writes `volume.avif`, `ground.avif`, `sun.pack`. It prints what the compression costs.
* Directions, boxes and texel sizes: `frame.py`. When trees move or the direction of a sun changes by more than about 1°, bake again. `Sun.prepare` picks the baked sun that is closest to the sun of the frame, none when it is more than 6° away.

The soft light of the evening under the second sun (`evening.pack`, fifth strip of `ground_light.avif`) is still an estimate. To take in the real one: run both parts of `pipeline/light/bake_evening.py` with nothing else on the graphics card (next to other jobs it stood still), then `python pipeline/light/evening_pack.py part=light,ground`; the shaders and `ambient.ts` need no change.

## Proof page

`/test/sun.html?film=528` or `?s=1400&up=1.3&yaw=20`, with `view=clay | vis | shaft | where | film`, `strip=10` (pictures of a drive), `still=32` (restlessness of a camera that stands still), `bench=40` (milliseconds). All options: head of `test/sun.ts`. The page has no mirror pass, puddles are black there.

## Decisions

* No shadow map of the wood: at 9° one would need several thousand trees with see-through leaves in every frame and a very wide soft filter. The baked data cost two texture reads.
* A part must not have a method called `draw`: the scene takes such parts for things that stand in the world.
* When the pack is missing or a pipeline fails, `load()` throws before anything in the renderer has changed.
