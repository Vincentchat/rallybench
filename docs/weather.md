# Wind, rain, storm: what to do

Steps 6, 7 and 9 of [nature.md](nature.md#order-of-work). Written on 25 December 2026, nothing in here is built yet. This is the work for the **other computer**: it needs no Megascans ([who does what](nature.md#which-computer-does-what)).

**The rule for all of it:** today's wind and today's rain stay as they are, and they stay the default. The new ones stand beside them, F10 switches between the two. Only when Vincent says so does a new one become the default, and even then the old one stays in F10.

**Weather is for eyes and ears only.** Wind does not push the car, more rain does not make the road slower. So best times, ghosts and online races stay comparable.

## The page *Weather* in F10

It comes first, because everything else is judged with it. A third tab beside *Driving* and *Post effects* (`src/dev/weather.ts`, built from the parts in `kit.ts`). It works while driving, in the free camera (F8) and while the game stands still.

| Group | Controls |
| --- | --- |
| Ready-made | Now · Breeze · Windy · Drizzle · Rain · Pouring · Storm |
| Wind | **Style: now / new** · speed 0 to 30 m/s · direction 0 to 360° · strength of gusts · length of gusts 10 to 80 m · pause between gusts · how far grass lies down · swing of trees · branches · flutter of leaves · button *One gust now* |
| Rain | **Style: now / new** · amount 0 to 100 mm/h · size of drops · near drops · sheets of rain · veil far away · splashes: number, size, life · rings in puddles · water on the road · drips from trees · spray of the cars |
| Look at one part | every line of the rain can be shown alone |
| Compare | hold a key: old style, let go: new style, at the same place and moment |
| Files | *Copy*, *Reset*, *Save to game* → `src/render/weather/tuned.json`, as with the post effects |

**Done when** with everything on *Now* the fixed cameras give the same pictures as before.

## 6. Wind

### What we have

One wind for all stages, 1.5 m/s with small gusts (`WIND` in `src/app/frame.ts`). Plants, rain, dust, steam and smoke follow it. Every corner of a plant knows how flexible it is, one number from 0 to 1. It does not know which branch it belongs to. Trees farther than 45 m are pictures and stand perfectly still.

### Tried out

**Measured** on Granlia in rain: our plants in today's wind (1.5 m/s), the same plants at 18 m/s, and with a trial formula that lived in a test page only.

![Today's wind, a storm with the plants as they are, a storm with the trial bend](pictures/storm-trial.jpg)

* **As they are, a storm is not visible.** The tip of a tuft moves by a few centimetres.
* **With the trial bend** grass, ferns and bushes lie down, gusts run through them, near and far trees lean. No plant had to be made again.
* **The rain** slants by itself, it follows the same wind.
* **It also showed:** fast leaves smear, because the anti-aliasing thinks that plants stand still.

The trial, to go on from. In `scatter.wgsl` it takes the place of the line `p += vec3f(F.wind.xy * .012 * flex + …)`:

```wgsl
// gusts are waves that run with the wind. xyz: direction, speed at this place; w: 0 lull … 1 gust
fn storm_wind(xy: vec2f) -> vec4f {
  let V = max(length(F.wind.xy), .01); let W = F.wind.xy / V;
  let a = dot(xy, W) - V * F.time; let b = dot(xy, vec2f(-W.y, W.x));
  let g = .5 + .5 * sin(a * .17 + 1.4 * sin(b * .12 + a * .05)); let k = g * g * (3 - 2 * g);
  return vec4f(W, V * (.55 + .9 * k), k);
}

let Q = storm_wind(foot.xy); let hq = hash1(id * 7u + 5u); let lean = 1.05 * (1 - exp(-Q.z / 12));
if (T.height < 1.6) {                                  // grass, ferns, bushes: lie down, keep their length
  let an = clamp((lean + (.04 + .013 * Q.z) * sin(F.time * (4 + 3 * hq) + 6.28 * hq + 2 * v.pos.w)) * v.pos.w, -.3, 1.35);
  let z0 = max(p.z, 0.0); p = vec3f(p.xy + Q.xy * sin(an) * z0, min(p.z, 0.0) + z0 * cos(an));
} else {                                               // trees: lean from the foot, twigs tremble
  let an = lean * .16 * clamp(p.z / (T.height * scale), 0.0, 1.0);
  p = vec3f(p.xy + Q.xy * sin(an) * p.z, p.z * cos(an)) + vec3f(Q.xy * (Q.z * .012 * flex) + sway * (Q.z * .005 * flex), 0);
}
```

In `imp_vertex` (`scatter_shade.wgsl`) the far trees get the same lean: `+ Q.xy * sin(lean * .16 * up) * h * scale` on `p.xy`, with `up = h / T.height`.

### What makes it natural

The trial swings evenly, like a pendulum. Real wind does not. Three movements lie on top of each other, each faster and smaller than the one before; that is how [SpeedTree](https://docs.unity.com/en-us/speedtree-modeler/10/wind-games.md), [Crysis](https://developer.nvidia.com/gpugems/gpugems3/part-iii-rendering/chapter-16-vegetation-procedural-animation-and-shading-crysis) and [GPU Gems 3, chapter 6](https://developer.nvidia.com/gpugems/gpugems3/part-i-geometry/chapter-6-gpu-generated-procedural-wind-animations-trees) do it. The speeds are my numbers to start from, not theirs.

| Movement | Speed | Rules |
| --- | --- | --- |
| The whole tree leans and sways around its lean | .2 to .5 swings a second, tall trees slower | mostly along the wind, a little across. Keeps its length: bend, do not stretch |
| Branches | .5 to 1.5 | neighbours share a beat, no two trees do. On the side facing the wind they are pressed on and calm, on the far side they flap |
| Leaves and blades | 3 to 8 | four waves of unequal length on top of each other, else one sees the repetition (Crysis: 1.975, .793, .375, .193) |

1. **Gusts are places, not a beat.** They run over the land with the wind, 10 to 80 m long, with uneven pauses. Grass, trees, rain, leaves in the air and the sound read the same gust.
2. **Fast down, slowly up.** A gust pushes grass down at once, it rises over one to two seconds. Without a memory: take the gust now and at three moments before, each a little weaker, and use the strongest.
3. **Branches without new data.** The shader makes a branch out of the place in the tree: cells of about 1 m share a beat, and the direction from the trunk tells which side faces the wind. Trees from Unreal packs bring real pivots along ([nature.md](nature.md#out-of-unreal)).
4. **The way of the wind is added up** by the processor and handed over. `V * F.time` as in the trial jumps when the speed changes.
5. **Far trees** lean and sway with the same formula, or the forest splits in two at 45 m.
6. **Movement for the anti-aliasing.** `before()` in `taa.wgsl` knows the camera only. The corner has to be bent twice, for this picture and for the last one, and the difference has to reach the pixel. This is the hardest part. Without it leaves smear from about 8 m/s on.
7. **Baked shadows stand still.** In a storm there is no sun. In sunshine: shift the place where a sun spot is read by the lean of the trees around (idea, not tried).

The [article on Blender](https://80.lv/articles/procedural-wind-blown-trees-set-up-in-blender-with-geometry-nodes) is a short news item and does not say how it is done; its video is good to look at.

**Numbers to begin with** are in DreamP: `packages/world/wind/presets` (calm 1, breeze 5, windy 10, storm 22 m/s) and `packages/world/scatter/sway.ts`.

**Done when** nobody sees a beat within 20 seconds of the free camera at 3, 8 and 18 m/s, nothing smears, and the time of the plants grows by less than 1 ms at High.

## 7. Rain

### What we have, and why it cannot pour

| | Today | Where |
| --- | --- | --- |
| Drops in the air | at most 9,000 streaks. Three of four lie within 6 m of the camera, the rest within 14 m. Behind that there is no rain, only fog | `src/fx/rain.wgsl`, `RAIN` in `fx.ts` |
| More rain | the number stops growing at .8 of the scale, the opacity at .63. *Rain* in the menu is .95: **it is already at the end** | `fx.ts`, last line of `rain_vertex` |
| Drops on the road | rings in puddles. **No splashes at all** | `src/rain/rings.wgsl` |
| Windscreen | very good: drops as particles, wiper, wind | `src/rain` |
| Trees | drops are heard, not seen | `src/audio/road.ts` |

**In numbers.** Drops wider than 1 mm in a cubic metre of air, worked out with the usual law for the sizes of raindrops (Marshall and Palmer, it is in DreamP's `precipitation.ts`):

| | 1 mm/h, drizzle | 5, rain | 20, heavy | 50, pouring | 100, cloudburst |
| --- | --- | --- | --- | --- | --- |
| Real | 32 | 147 | 411 | 731 | 1,080 |
| Ours, near the camera, at most | 35 | | | | |

So our rain has the drops of a drizzle, drawn a little too strongly. Pouring rain needs twenty times as many, and nobody can draw them one by one up to the horizon. Hence layers.

### What the Blade Runner scene does

[The scene](https://x.com/echtzeittokyo/status/2127086575121043602) and its [making-of](https://x.com/echtzeittokyo/status/2127813220690010219), by echtzeittokyo in Unreal 5.8, on an RTX 4090. From the captions and pictures of the film:

* **Splashes carry it.** The whole ground sparkles. Every splash is a small crown, a picture book of 16 frames, **with matching normal maps, so lamps light it**. Size, number and life were tuned shot by shot.
* **One wind** turns rain, splashes, steam and rubbish.
* **Water drips in lines** from the edges of roofs.
* **Light from behind.** Rain is seen in front of lamps and lit fog, against black. The fog in the cone of the headlamps went through 30 versions.
* Its storm is the same rain, denser, with stronger gusts.

**What this means for us:** that look belongs to the night. By day, under a grey sky, streaks hardly show; there pouring rain is a veil that swallows the forest, a road that boils, water that runs, and dark wet colours. So we need the splashes and the veil more than more streaks. In front of the lamps (key L) in a dark wood we get his picture, too.

### Layers of the new rain

| # | Layer | How | Weight |
| --- | --- | --- | --- |
| 1 | **Splashes** | crowns out of a picture book with normals, on road, car roof, bonnet and stones, up to about 25 m. Where and when follows from a grid on the ground and the time, so nothing is stored and replays agree. Farther away a bright, rough film of mist, 10 to 20 cm high, takes over | most |
| 2 | **Veil** | rain far away as thickness of the fog that wanders in curtains with the gusts. Colours lose strength, far hills vanish | much |
| 3 | **Water on the road** | thicker film, larger puddles, small waves that run down the slope and along the ruts, more rings | much |
| 4 | Near drops | as today, but sizes and numbers from the law above: 9,000 (Low) to 60,000 (Ultra) | some |
| 5 | Sheets | three or four layers of ready streaks between 6 and 40 m, each at its own depth and speed, hidden behind what stands in front ([Lagarde](https://seblagarde.wordpress.com/2012/12/27/water-drop-2a-dynamic-rain-and-its-effects/) does it with four) | some |
| 6 | Drips | big slow drops below trees and from the edge of the roof; under dense crowns less rain, but drips, also after the rain | some |
| 7 | Glass and car | the windscreen beyond its present limit (`rate` in `rain.ts` ends at 1.6), wiper on fast, a rim of spray around the car's outline | some |
| 8 | Spray of the wheels | `AMOUNT` in `emit.ts` times the depth of the film | little |
| 9 | Light | beams of the lamps in the rain, streaks and crowns lit by them | much in the dark |
| 10 | Sound | a loud, dense rush outside, drumming on the roof that follows the amount | much |

The code of today is not touched: the new rain gets files of its own (`src/fx/downpour.wgsl`, `splash.wgsl`), and `Style: now` runs the old ones.

**The picture book of the crowns:** 4 x 4 pictures of a drop that hits water. Best made in Blender (a small liquid simulation gives picture *and* normals). A generated picture has no matching normals.

**DreamP** has a careful rain of its own, `packages/rendering/vfx/precipitation.ts`: sizes, speeds, two boxes and a soft way for drops to enter and leave. Take its formulas. It is made for three.js, so the shader has to be written for us.

**Rows on the settings page:** *Rain* with five levels: number of near drops, reach of the splashes, number of sheets.

**Done when** one can tell drizzle, rain, heavy and pouring apart in a still picture, by day and in the dusk, from outside and from the seat; and pouring rain costs less than 2.5 ms at High on the RTX 2070.

## 9. Storm

Wind and pouring rain together, plus what is still missing:

| | What | Where | State |
| --- | --- | --- | --- |
| 1 | Weather *Storm*: 50 mm/h, no sun, thick fog, 18 m/s | `SKIES` in `src/game/stage.ts`, new field `wind` in `Weather`; recipes get a curve `wind` | small |
| 2 | Dark, torn sky | a picture painted by DreamP or a dark photo ([nature.md](nature.md#8e-sky-and-daylight)), chosen by the weather | after 8e |
| 3 | Lightning | `F.sky` scales the whole light of the sky: raise it for .2 s, in two or three beats. The exposure must not follow. A bolt as a picture in the sky | medium |
| 4 | Thunder, later by the distance / 343 m/s | `src/audio`; a CC0 recording, listed in [sounds.md](sounds.md) | a sound is missing |
| 5 | Wind in the trees, in the rhythm of the gusts | `breeze` in `src/audio/road.ts` exists, very quiet | small |
| 6 | Leaves and twigs in the air | `src/fx`, with the new leaves of step 5 | medium |

DreamP's storm has 18 m/s and five flashes a minute (`packages/world/weather/presets/storm.ts`).

## What is known and what is not

* The trial of the bend ran once, on one stage, in rain. Its cost was not measured.
* All numbers of today's rain are read from the code. How many near drops and splashes a picture can carry has not been tried.
* About the Blade Runner scene we know its captions and pictures, not its code.
