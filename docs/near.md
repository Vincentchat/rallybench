# Contact shadows and ambient occlusion

`src/render/near.ts` with `wgsl/near.wgsl`: the shade between things that stand close together. The baked light is too coarse for it (by day 12.5 cm on the ground, cells of .5 x 1 m above it).

* **Contact shadows** take light of the **sun**: blades of grass, stones, posts, the car on the road.
* **Ambient occlusion** takes light of the **sky**: crevices, the foot of a bush, the space under a leaf.

Both only look at the depth of the finished picture. So only what is on the screen throws a shadow, and nothing has to be baked or loaded.

## Nothing gets dark twice

A shadow may only take away the light that the sun has put there. So every pixel of the main view says how its light is made up, in the alpha of the colour (`with_shares()` in `frame.wgsl`):

| Share | Meaning |
| --- | --- |
| `sun` | sunlight on the lit side. Baked shadow and shadow of the car are already in it |
| `kept` | light that neither effect may touch: what shines **through** a leaf, mirror pictures, lamps |
| the rest | light of the sky |

`fog()` in `passes.wgsl` puts it together, before beams and haze: sun × contact + sky × occlusion + kept. Then the alpha is an ordinary alpha again. A second picture for the sunlight was the first plan; packed in the alpha it costs no memory and no bandwidth.

Leaves go on glowing against the sun. The version in Godot takes that light away too, and testers there called the result "steel sheets".

## Contact shadows

The method of Bend Studio (Days Gone), as Godot 4.8 uses it. Every pixel looks along the line from itself to the sun in the picture. All pixels of one line are worked on together, 64 at a time, and share what they have read: 63 or 319 looks per pixel cost only two to six reads. `near.lines.ts` cuts the picture into these lines.

* The reach is counted in pixels. A picture with more rows gets more reads (with the square root), so a shadow gets a little shorter at 200 %, but does not cost eight times as much.
* `body`: depth of a thing, as a share of its distance. Larger = more shadow, and more wrong shadow behind thin things.
* When the sun is behind the clouds there are none.

## Ambient occlusion

A visibility bitmask (Therrien, Levesque, Gilet 2023). The half ball above a surface is cut into slices of 32 sectors, and everything around hides some of them. Things have a thickness there (`thick`, 22 cm), so light passes behind a blade of grass. The usual methods treat every blade as a wall.

* Radius 1.1 m, at most 90 pixels in a picture of 1080 rows.
* Cars get 35 % of it: their own occlusion is baked.
* Then a filter that respects depth. The rest is done by the anti-aliasing.

## Levels

| | Low | Medium | High | Very high | Ultra |
| --- | --- | --- | --- | --- | --- |
| Contact shadows, looks along the line at 1080 rows | off (63) | 63 | 127 | 191 | 319 |
| Occlusion: slices x looks to each side | off (2 x 3) | 2 x 3 | 2 x 5 | 3 x 6 | 4 x 8 |
| Occlusion: size | half | half | half | full | full |

"off (…)": the level leaves it out; the value counts for those who switch it on. When the world is drawn at more than 1.4 times the screen, occlusion is worked out at half size.

Cost at 1920 x 1080 on an RTX 2070: High about .4 + .4 ms, Ultra .8 to 1.1 ms for the shadows and 3.1 to 3.7 ms for the occlusion.

## Day and evening

The strengths belong to the light, not to the level: `shade: { contact, ao }` in `src/world/lights.ts`.

| Light | Contact shadows | Occlusion | Why |
| --- | --- | --- | --- |
| Day | .7 | .75 | much light from the sky: crevices gain the most |
| Evening | .8 | .4 | the low sun draws long shadows; what lies in the shade is nearly black already |
| Closed sky | 0 | .6 | no sun |

`shadeOf()` goes from one to the other while clouds come and go. F10, *Shadows*, turns the strengths for the light that is shown. Without sun the slider for contact shadows is grey: it shows the strength for the sun, and there are none at this place.

## Trying things out

* In the address: `&shadows=0&ao=0`, or other strengths up to 1.
* `node tools/sets.mjs grass "sets=off:contactsOn=0,occlusionOn=0|on:show=0|sky:show=1|sun:show=2|share:show=3"`: `show` draws one part alone (1 open sky, 2 contact shadows, 3 share of the sun).
* `node tools/cameras.mjs both "off=&shadows=0&ao=0"`: all places without and with, by day and in the evening.
* `node test/near.test.ts`: the lines cover every pixel exactly once, wherever the sun stands.

## Limits

* What is outside the picture throws no shadow: at the edge shadows come and go.
* The mirror in the road and the cabin do without both.

## Licences

The contact shadows follow Bend Studio's code (Apache 2.0, © 2023 Sony Interactive Entertainment) and Godot's changes to it (MIT). The notes stand in `near.wgsl`, in [CREDITS.md](../CREDITS.md) and in `public/licences.txt`.
