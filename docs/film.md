# Lens and film, motion blur of the cabin

The last step of every picture is the grade of the film (`post.py`) in real time: `src/render/post/`. It gets the picture in linear HDR and draws the finished one into the canvas.

```ts
const film = await FilmPost.create(device, 'assets', format, { quality: 1 });
film.resize(w, h, outW, outH);                                   // HDR picture, canvas
film.render(encoder, hdrView, canvasView, { ...HERO, time, frame, dt });
film.cut();                                                      // at every cut: the exposure is right at once
```

| File | |
| --- | --- |
| `film.ts` | the class, its passes and buffers |
| `looks.ts` | `HERO` (cockpit), `OUTSIDE`, `FINAL` (low sun), `mixLooks`, every number explained |
| `light.wgsl` | small picture, exposure meter, local contrast, pyramid for the glare |
| `flare.wgsl` | star, streak, glow and mirror pictures of light spots |
| `picture.wgsl` | the two passes in full size: negative and print |
| `public/assets/grade/film.pack` | 2.95 MB: film table, star, window mask, grain, looks |

## Steps

1. White balance and exposure; broken pixels (not a number, infinite, negative) are caught.
2. Local contrast with a guided filter on a small picture of 360 rows; opens dark areas, leaves the windows of the cockpit alone (mask, scaled with `fov`).
3. Lateral colour, cubic towards the corners.
4. Glare: bloom with a bright heart, veil over the whole picture, halation, and for spots above `flareFrom` star, streak, glow and three mirror pictures. Pass `sunScreen`, `sunRadius` and `sunColor` for the sun: it then flares without flickering behind leaves.
5. Vignette, softer corners, edge effect of the emulsion, grain in stops, 30 times a second.
6. Development: coupling of the three layers and density curve, then hues, then sRGB.

The table has 64³ nodes over log₂ exposure, unevenly spaced and fitted by least squares. Contrast and coupling stay in the shader, so one table serves all looks.

The exposure lives on the graphics card. It follows the metered light like the camera man of the film: `auto` stops per stop, `close` times as much towards bright light, at most `exposureRange` stops.

## How close it is

Raw renders of the film through `post.py` and through this pass, without grain, difference in steps of 1/255 (`test/post.html`, float target, M4 Pro). Wanted were at most 1.0 on average and 5 for 99 % of the pixels.

| Picture | mean | 99 % | 99.9 % | largest |
| --- | --- | --- | --- | --- |
| cockpit, six frames | .15 – .17 | .56 – .75 | .9 – 2.6 | 14 – 22 |
| cockpit at 2560 x 1440, two frames | .16 – .19 | .9 – 1.0 | 1.7 – 2.6 | 17 – 21 |
| finale / from the air / from behind | .13 / .12 / .15 | .81 / .88 / .66 | 2.3 / 1.1 / .8 | 15 / 18 / 2 |
| `quality: 0`, finale / frame 528 | 1.19 / 1.17 | 7.3 / 10.3 | 16 / 24 | 149 / 162 |

A fast graphics card of another maker gives the same within .01 on average. The exposure stays within .15 stop of the film's own track. Light flickering by two stops at 2 Hz or faster moves it by less than .05 stop.

Cost on an M4 Pro: .94 ms at 1920 x 1080, 1.19 ms at 2560 x 1440, `quality: 0` .45 ms. The cheap mode leaves out local contrast, lateral colour and sharpening. The game uses it at Low (row *Lens and film*); `other(quality)` makes the second version from the same data.

Known differences: the veil is about a tenth too weak 130 to 260 pixels away from a light. The water on the front lens of the film is left out, the game has its own rain.

Two pictures with different numbers in one command buffer both get the numbers of the second one: submit in between.

## Looks

`HERO` and `FINAL` are the presets of the film as the final cut used them. `OUTSIDE` serves many cameras, so it is a choice: exposure of the shot from the air, contrast, saturation and tint of the shots beside the road (tint 0), a warmth of .06 between both.

## Make the data again, compare

```sh
export FILM_DIR=<film> BUILD_DIR=<folder>
python pipeline/grade/exposure.py                                # track of the exposure, for the test
python pipeline/grade/build.py                                   # film.pack
node pipeline/lib/squeeze.mjs $BUILD_DIR/grade/film.pack public/assets/grade/film.pack
python pipeline/grade/reference.py test/post_data hero528=<picture.exr>,hero,frame=528
```

Then open `/test/post.html?ref=hero528&view=diff`. All parameters stand at the top of `test/post.ts`.

## Motion blur of hands, wheel and helmet

`src/render/motion_blur.ts` with `wgsl/motion_blur.wgsl` runs after the anti-aliasing of the cabin, with the shutter of the film (180 degrees at 30 pictures a second, so the length does not depend on the frame rate). It takes the way of every pixel (`CarLayer.move`) and the depth.

Tiles of 16 pixels hold the strongest way that crosses them; without one the picture is only copied. Else nine long and five short steps follow the way of the pixel itself, or of something nearer that comes by. Still parts stay sharp and do not bleed into moving ones.

Against a shutter of 32 steps (film frames 200, 275, 285): cabin 1.7 to 2.1 of 255 on average, edges 7.7 to 8.7, most of it from the anti-aliasing before it. Its cost has not been measured.

## Anti-aliasing of the world

`wgsl/taa.wgsl`, numbers in `SMOOTH` (`src/render/renderer.ts`), one line per level. Every picture is drawn with a small shift, and a history in the size of the output collects them.

Things thinner than a pixel are hit by one picture and missed by the next. Two memories per pixel keep them whole (texture `guide`, ideas of TSR in the Unreal Engine):

* **How the brightness goes up and down.** Where it does so again and again, something thin is there, and the history may differ from the picture of this moment by as much as it has learned (`relax`).
* **How near the nearest thing was.** When all samples miss it, its own depth says where it was one picture ago. The wood behind it would lead to the wrong place (`track`). Things on the own car, such as its aerial, stay where they are in the picture instead.

Both fade out when a pixel moves by 2 to 8 pixels per picture: what is fast is new every time, and the shutter blurs it anyway. When something near has moved on, what was learned from it is forgotten, or trunks would leave grey streaks in the sky.

`node tools/steady.mjs behind,cockpit levels=low,high,ultra` compares a picture taken while driving with the same moment after it has settled. From behind, day / evening:

| | Error, of 255 | Pixels far off | Flicker while standing, of 10,000 pixels |
| --- | --- | --- | --- |
| first version (day only) | 8.20 | 2.25 % | 6.7 |
| Low, without the memories | 7.09 / 6.08 | 1.53 / 1.61 % | 8.9 / 9.1 |
| High | 6.95 / 5.73 | 1.38 / 1.34 % | 2.8 / 3.2 |
| Ultra | 6.35 / 5.40 | 1.14 / 1.25 % | 2.1 / 2.5 |

It costs .75 to .85 ms at 1920 x 1080 on an RTX 2070, 3.3 to 3.8 ms at 200 %.

**Known:** the upper end of the aerial still breaks up at speed. Above 100 % the whole picture is drawn finer, smoothed there and then averaged down (`shrink` in `passes.wgsl`), which removes nearly all flicker.
