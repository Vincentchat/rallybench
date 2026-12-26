# Wind, rain, storm: what to do

Steps 6, 7 and 9 of [nature.md](nature.md#order-of-work). Written on 25 December 2026. **New wind and new rain are the default since 26 December 2026 (Vincent); the old ones stay in F10 as *Old*.** **Built since then: the page *Weather*, the [new wind](#what-was-built) and the [new rain](#what-was-built-1) (Vincent has looked at both and said yes, the rain on 26 December 2026) and the [thunderstorm](#what-was-built-2), which waits for Vincent's eye.** This is the work for the **other computer**: it needs no Megascans ([who does what](nature.md#which-computer-does-what)). What that computer needs, and how we work: [nature.md](nature.md#for-the-other-computer). The places in the code were checked again the same evening, after step 5.

**Order:** the page *Weather* in F10, then wind. Vincent looks at it. Then rain. Then the thunderstorm, the top level; it gets a sky of its own and does not wait for step 8.

**What it should look like:** wind after [real videos](#videos-of-real-wind), rain after [pictures of our own places in pouring rain](#the-target) and [real videos](#videos-of-real-rain), the storm after [its own pictures](#the-target-of-the-storm). DreamP gives numbers and formulas only; its wind and rain are not the target.

**The rule for all of it:** the old wind and the old rain stay as they are, F10 switches between old and new. Vincent has made the new ones the default. The weather *Thunderstorm* keeps its own gale and its own cloudburst, unless somebody moves wind or rain in F10 or names them in the address.

**Weather is for eyes and ears only.** Wind does not push the car, more rain does not make the road slower. So best times, ghosts and online races stay comparable.

## The page *Weather* in F10

**Built** (`src/dev/weather.ts`), how to use it: [app.md](app.md#the-f10-menu). *Wind* is complete, with *Gale* (18 m/s) among the ready-made ones, and so is *Rain*, with *Heavy* (25 mm/h) between rain and pouring, a switch that lets it rain on a dry stage, and one that shows one layer alone. *Storm* is complete too: ten sliders, *One flash now*, and the ready-made weather *Thunderstorm*, which sets wind, rain and storm together. The key to compare is F9.

It comes first, because everything else is judged with it. A third tab beside *Driving* and *Post effects* (`src/dev/weather.ts`, built from the parts in `kit.ts`; one more entry in `pages` of `panel.ts`). F10 stops a drive; beside the free camera (F8) the page has to show wind and rain **moving**, although the game stands still.

| Group | Controls |
| --- | --- |
| Ready-made | Now · Breeze · Windy · Drizzle · Rain · Pouring · Cloudburst · Thunderstorm |
| Wind | **Style: old / new** · speed 0 to 30 m/s · direction 0 to 360° · strength of gusts · length of gusts 10 to 80 m · pause between gusts · how far grass lies down · swing of trees · branches · flutter of leaves · water on the ground · button *One gust now* |
| Rain | **Style: old / new** · amount 0 to 100 mm/h (50 = pouring, 100 = cloudburst, the strongest there is) · size of drops · near drops · sheets of rain · veil far away · splashes: number, size, life · rings in puddles · water on the road · water beside the road · drips from trees · spray of the cars |
| Storm | darkness of the sky · speed of the low clouds · shafts of rain · gap at the horizon · flashes a minute · strength of a flash · how many show a bolt · loudness of the thunder · leaves in the air · white spray over the road: none / faint, and how much of it · button *One flash now* |
| Look at one part | every line of the rain can be shown alone; and on the tab *Parts* each effect can be switched off by itself: five of the wind on the water, six of the water on the road, the water beside it, five layers in the air (`src/render/weather/parts.ts`). Never saved, but it stays while one drives |
| Compare | hold a key: old style, let go: new style, at the same place and moment |
| Files | *Copy*, *Reset*, *Save to game* → `src/render/weather/tuned.json`, as with the post effects |

* **Copy the way of *Models*** (`effects.ts`, `src/render/post/tuned.ts`): it already has old and new side by side, *Hold: as saved*, *Undo to saved* and a word in the address (`models=old`, `src/app/params.ts`). Weather gets one too, `wind=now|new` and `downpour=now|new`: then `node tools/cameras.mjs wind against=before "more=&wind=new"` puts both on one sheet. `rain=` is taken, it is the amount.
* **Saving:** `tools/looks_server.ts` writes one file only and refuses every name it does not know (`goodNumbers`). The weather has an address of its own there, `/__weather`, with the same checks (`goodWeather`). A new number of the rain has to be added to `WEATHER_NAMES`, `test/tuned.test.ts` says so when it is forgotten. Restart the dev server after changing it.
* **The page never changes the picture by itself.** What does nothing at this place is grey and says why.

**Done when** with everything on *Old* the fixed cameras give the same pictures as before. For such a comparison: `"more=&wind=now&downpour=now"`.

## 6. Wind

### What we have

One wind for all stages, 1.5 m/s with small gusts (`WIND` and `i.wind` in `src/app/frame.ts`; in the still pictures of the film it is 0, and has to stay so). Plants, rain, dust, steam and smoke follow it. Every corner of a plant knows how flexible it is, one number from 0 to 1. It does not know which branch it belongs to. Trees farther than 45 m are pictures and stand perfectly still.

**New since step 5:** ferns and fallen leaves are cards with photos (`scatter_near.wgsl`), stones, logs and stumps are scans. All of them still go through `place()` in `scatter.wgsl`, so one change there moves everything. In `near.pack` the fronds of the ferns can bend, fallen leaves, stones and logs have 0 and lie still. The log stacks (`timber.wgsl`) and the stones at the edge (`stones.wgsl`) do not go through `place()` and never move.

### What was built

Files: `src/render/weather`. `wind.ts` how strong it blows (processor), `gusts.wgsl` the same for the graphics card, `bend.wgsl` how plants give way, `leaves.ts` which corner belongs to which leaf, `tuned.ts` what was chosen. With *Now* none of it runs: the old lines in `place()` are untouched, and the fixed cameras differ from before by no more than two runs of the same code differ from each other.

| Rule [below](#what-makes-it-natural) | How |
| --- | --- |
| 1 Gusts are places | a pattern of 512 x 512 m that moves with the wind and slowly changes its shape. Plants, rain, dust, steam and the sound of the wood read the same one |
| 2 Fast down, slowly up | the strongest of now and four moments up to 1.9 s ago, each weaker. Trees are too heavy to follow at once, they get the mean of the last 3 s. Above 13 m/s gusts are longer than the slider says, in step with the speed |
| 3 Branches | the place inside of the tree gives phase and beat, both change slowly from place to place, so nothing tears. A branch wanders between two beats in the course of some seconds. In a gale all twigs stream away from the wind, and the crown is pressed in on its side |
| 4 Way of the wind | added up in `Gale.step()`, so a new speed never jumps |
| 5 Far trees | lean and sway in `imp_bent()` with the formulas of the near ones; no branches |
| 6 Anti-aliasing | plants write how far they have moved into a second picture, `taa.wgsl` takes it off. What the wind has blown away is forgotten there at once, or dots trail behind needles |
| 7 Baked shadows | stand still, as before |

* **How easily a plant gives way** is one number for each kind, `GIVE` in `scatter.ts`: tall grass 1, fern .72, bracken .66, heather .34, spruce .7 to .95, birch 1.1 to 1.4. Stones, logs, mushrooms and fallen leaves lie still.
* **Small plants** are carried along as if every point stood on a blade of its own: a wide frond of bracken moves as a whole, its cards neither tear nor fold. In a gale grass lies down from the root, up to about 70°.
* **Measured in the first video** (forest, by laying single rows of the picture under each other): far spruces wobble by a few pixels about once a second, near branches sweep for 1.5 to 2 s with a smaller tremble on top, trunks hardly move, and all of it comes in groups of some seconds. `node tools/wind.mjs slits` makes the same picture of the game.
* **Cost at High** (1080p, RTX 3060 Laptop, 8 m/s): plants .8 to 1.0 ms more, everything together 1.0 to 1.4 ms, measured again with the leaves that flutter for themselves. Before them about half of it is the bending, a quarter the second bend for the anti-aliasing, a quarter the second picture. At Ultra the plants cost about 4 ms more.
* **Sound:** beside the standing car a strong gust makes the wood about 8 dB louder; under a driven engine it is hardly heard. Measured, not listened to.
* **Small trees and bushes have a rule of their own** (`young()` in `bend.wgsl`: up to 6 m fully, from 17 m on not at all). They bend as a whole from the root, all stems together, and their feet stand still. At first they had the rule of the tall ones, where every layer of branches swings for itself: one and a half waves climbed a birch of 3.6 m, and it looked like a belly dance. Vincent saw it at once in motion; the judges, who only had pictures, did not.
* **Every leaf flutters for itself** (`flap()` in `bend.wgsl`, `leaves.ts`). At first the beat of a leaf came from its place in the tree, like that of the branches. So neighbours moved one just after the other, and waves ran through every crown, 4 to 5 times a second. Vincent saw it, the films below show it. Now each of the 618,000 leaves of our models has a number of its own, and with it its own pace, two beats and short rests. A broad leaf swings on its stalk and twig, about 15° in a breeze and up to 40° in a gale; needles only tremble. The numbers are worked out in .7 s when the new wind blows for the first time; with *now* nothing is done.
* **Films:** `node tools/wind.mjs video` makes ten seconds at 60 pictures a second with a gust after two, and a sheet that shows which way every point moves. Judge movement with these, not with single pictures.
* **Trees have to tell the anti-aliasing how far they moved at every distance**, or they get horizontal stripes in a gale. Small plants may stop at 26 m.
* **Marks of the judges** (agents that only saw pictures, three rounds, 0 to 10): stills at 8 m/s 6 → 7, at 18 m/s 4 → 6; steps between the speeds 4 → 6; size of the movement 4 → 7; abrupt jumps 8 → 6 → 8, uneven beat 4 → 6.
* **Known limits:** at 18 m/s a lull can last 8 to 13 s, that is long; *Pause* makes it shorter. Low plants still go down within .3 s. Thin stalks in front of a fern sparkle a little in a gale. The shadows on the ground do not move. Leaves fly only in the [storm](#what-was-built-2).

### Tried out

**Measured** on Granlia in rain: our plants in today's wind (1.5 m/s), the same plants at 18 m/s, and with a trial formula that lived in a test page only.

![Today's wind, a storm with the plants as they are, a storm with the trial bend](pictures/storm-trial.jpg)

* **As they are, a storm is not visible.** The tip of a tuft moves by a few centimetres.
* **With the trial bend** grass, ferns and bushes lie down, gusts run through them, near and far trees lean. No plant had to be made again.
* **The rain** slants by itself, it follows the same wind.
* **It also showed:** fast leaves smear, because the anti-aliasing thinks that plants stand still.
* **Not tried:** the new ferns and bracken. The trial is older than they are. Bracken is up to 2 m wide: look whether its cards tear or fold when it lies down.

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

### Videos of real wind

The first two are from Vincent. I chose the others by title, description and still pictures and have not seen them move: look before you trust one. Only to look at and to measure, nothing of them goes into the game.

| Video | Good for |
| --- | --- |
| [Forest on a windy autumn day, light rain](https://www.youtube.com/watch?v=kkB_Vuq8EBM) (Vincent) | **the main one.** One camera that never moves, for an hour: broadleaf trees left and right, spruces in the middle, a branch close to the camera. How different trees answer the same gust |
| [Pines in the wind, 8 hours](https://www.youtube.com/watch?v=uUPTys5CO8g) (Vincent) | four places that come again and again: tops of pines against the sky (0:00, 0:48), undergrowth between trunks (0:12, 1:00), pines beside a broadleaf tree (0:24, 0:36), an old trunk with grass and leaves near the ground (1:12, 2:12). Hours and minutes; the same moment for near and far |
| [Spruces in a storm](https://www.youtube.com/watch?v=sT5f1jBJHng) | how far a spruce leans and how slowly it comes back. Gusts up to 130 km/h, says the author |
| [Tall grass in strong wind](https://www.youtube.com/watch?v=fWzMIzgPqk4) | 16 seconds from near: grass that lies down, and gets up again |
| [Wind over forest meadows](https://www.youtube.com/watch?v=I33Y4Ajwdp8) | gusts that run over a meadow, trees behind it |
| [Waving ferns](https://www.youtube.com/watch?v=DjlmS4YUGSo), [Ferns in the wind](https://www.youtube.com/watch?v=lm-GvKld8yo) | our weak point: does a frond bend as a whole, or do its leaflets tremble |
| [Falling leaves in an autumn forest](https://www.youtube.com/watch?v=fhr_vYshXP4) | leaves in the air, for the storm |

**How to use them:** take one place of the video, one tree. Note for 60 seconds how often it swings, how far the top moves in heights of the tree, how long a gust lasts and how long the pause is. The same numbers from the game, same distance, are the comparison. The speed of the wind is only a guess in all of them; best would be own clips with a measured wind (phone on something solid, 20 seconds, 60 pictures a second).

**Not from generated videos:** they look right at first, but leaves melt into each other and gusts do not travel.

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

**Numbers to begin with** are in DreamP: `packages/world/wind/presets` (calm 1, breeze 5, windy 10, storm 22 m/s; strongest gust 1.8, 1.4, 1.5 and 1.75 times the mean) and `packages/world/scatter/sway.ts` (grass leans at most 52°, flutters by .06 rad and .018 more for every m/s).

**Done when** nobody sees a beat within 20 seconds of the free camera at 3, 8 and 18 m/s, nothing smears, and the time of the plants grows by less than 1 ms at High.

## 7. Rain

### What was built

One number, millimetres in an hour, moves everything (`Pour` in `src/render/weather/pour.ts`): drops, veil, light of the sky, splashes, water on road, car and glass, spray, sound. *Now* leaves all of it out.

| Layer [below](#layers-of-the-new-rain) | How it was done |
| --- | --- |
| 1 Splashes | `downpour.wgsl`: places are drawn by lot in the finished picture, so every square metre that can be seen gets its share, also stones and the car (`car_top.json`, its height map from above). Each opens and collapses out of a picture book that is worked out when it is first needed (`crowns.ts`; no Blender). Most are only a flick. They are gone after .2 s, so replays need not repeat them drop by drop |
| 2 Veil | `veil.wgsl`, in the fog: hides more the harder it rains, wanders in curtains with the wind |
| 3 Road | `boil.wgsl`: film with small waves that run down the real slope of the place, the steeper the faster, more rings, white flicks, foam where currents meet, mist just above it. The tracks of the wheels stay darker |
| 3b [Beside the road](#water-beside-the-road) | `runoff.ts`, `runoff.wgsl`: water runs off over the shoulders, flows or stands in the ditches, puddles in hollows |
| 4, 5 Drops and sheets | up to 40,000 single drops at High, 84,000 at Ultra; behind them 3 to 6 layers of streaks on cylinders around the way of the rain, so they tilt towards a fast car as real rain does |
| 6 Drips | large slow drops below dense crowns, and from the edges of the car |
| 7 Glass and car | the windscreen of now takes more drops, and a running sheet lies over it that the blade wipes away; the paint gets beads and runs (`wet_car.wgsl`) |
| 8 Spray | fewer needles, more mist |
| 9 Lamps | light the drops, stand as a glow in front of the car, and the wet road mirrors them in broken, upright streaks |
| 10 Sound | roof, glass, road and wood follow the amount, on top of the sound of now |

* **Try it:** F10 → *Weather* → *Rain*, or `downpour=50` in the address. Pictures and films: `node tools/rain.mjs pics|video|cost|parts`.
* **Settings:** *Quality* → *New rain*, five levels (drops, splashes, layers).
* **Cost at High** (1080p, RTX 3060 Laptop), more than the rain of now: pouring 1.7 ms from outside and 1.7 from the seat, cloudburst 1.8 and 2.2. A third of it is the wet road, a third the drops and streaks in the air, from the seat another third the water on the windscreen. Small drops on the glass are the most expensive thing there: 2.6 instead of 1.7 as the number for the strongest rain (`glass` in `pour.ts`) cost .5 to 1.3 ms more. Ultra was only looked at, its cost was not measured.
* **Marks of the judges** (two agents that saw sheets out of films, three rounds, 0 to 10): from outside pouring 5.5 → 7 → 7.5, cloudburst 4.5 → 5.5 → 5.5, dusk 4 → 4.5 → 5, driving in pouring rain 5 → 6 → 7, at dusk 4 → 5 → 6. From the seat pouring 5.5 → 7 → 7.5, cloudburst 4.5 → 5 → 6, dusk 3.5 → 5.5 → 7, driving in a cloudburst 5 → 5.5 → 6.5, at dusk 4 → 5 → 6. What they said last was put right afterwards and not judged again: patches of foam, specks on the road, streaks right in front of the camera, water that runs on the glass, broken light of the lamps in the road.
* **Beside the target**, both measured by `node tools/rain.mjs pics` in the same places of the picture (`behind`; pouring, cloudburst, dusk). **Met:** the sky (.56, .36, .16; painted .54, .37, .17), and by day the near trees. **Not met:** the road is darker (middle .05, .05, .01; painted .12, .19, .04), because flecks bright enough for it looked like gravel; the far hill has a little less contrast by day (1.5 : 1 and 1.2 : 1; painted 1.7 and 1.5); the painted air is a touch bluer by day (colour .10 and .14, ours .05 and .04). These numbers leave out the darkest and the brightest tenth, the table [below](#the-target) only a twentieth, so the two cannot be compared. Helmet and cabin stay dry, as decided above.
* **Sound in the seat**, the rain alone: now -39 dB, drizzle -48, rain -44, heavy -36, pouring -30, cloudburst -26. Measured, not listened to. How loud it is from outside is not known: there the engine cannot be taken away.
* **With *Now*** the fixed cameras and today's rain (`node tools/rain.mjs pics levels=now`) differ from before by no more than two runs of the same code differ from each other. Compare only pictures of the same quality: `pics` takes Ultra when nothing else is said. Not tried: Firefox, stages other than Granlia, Low to Medium.
* **Still to do some day:** the marker stones at the edge (`stones.wgsl`) get no light from the headlamps, in the rain of now neither, so they stand black in lit grass.
* **Traps:** `pow()` of a negative number is no number on the graphics card, it made black dots in the heads of the drops. The windscreen may bend the light only as far as the world is drawn: behind the frame it is black. And a comment in the middle of one of our long lines swallows the rest of it without any error.

### Water beside the road

Asked for on 26 December 2026: only the road held water, its edge was a hard cut, the ditches were dry.

![Pouring rain without the water beside the road, and a cloudburst with it](pictures/rain-beside.jpg)

* **Where it goes** is worked out from the heights that the wheels feel, so it is right on every stage and nothing is downloaded (`src/render/weather/runoff.ts`). Road and slope give their water to the ditch. There it runs downhill and gets more and more; where the bottom has a hollow it stands until it runs over, 17 cm deep at most. Where the ground just falls away there is no ditch, and the water is gone. Grass slows it down: a ditch full of grass (Manning's number .20) holds two to three times as much as a bare one.
* **How it looks** (`src/rain/runoff.wgsl`): on the shoulder a film with holes, then runnels, with the same waves, foam and flicks as on the road. In the ditch brown water with streaks that go with the current. The ditch water that Trollvei always had looks the same as soon as the new rain falls.
* **Which way it runs** (`boil_flow` in `boil.wgsl`, put right on 26 December 2026): on road and shoulder it follows the slope of the place, along and across together. Before, it knew only four diagonals and drifted along the edge of the road instead of down the shoulder. Two pictures of the waves take turns, so every place can have its own direction and speed. The threads on the shoulder lean the same way. Measured from straight above, without falling drops, in seven places of Granlia and the climb: on the road the water runs within 10 degrees of the steepest way down, on the shoulder within 4 to 23. In the seventh place grass covers the shoulder, there it could not be measured; six metres before and after it was 32 and 10.
* **How much:** 10 mm/h wet shoulders and a narrow stream, 25 a stream one can see, 50 and 100 a wide one and water all over the shoulder. A drizzle does next to nothing. F10 → *Rain* → *Water beside the road*, 0 to 200 %; *Look at one part* shows it alone.
* **When it is made:** with the first picture of the new rain on a stage, once, in .1 to .2 s. The land of the three built stages did not know where along the road it lies; it learns it in the same moment (`placeLand`). The numbers lie behind the rows of the land in its buffer, because a shader may not have many more.
* **Cost at High** (1080p, RTX 3060 Laptop): .4 to .5 ms from behind, 1.1 to 1.3 ms when verge and ditch fill the picture. With the water that follows the slope all of the new rain together costs 2.1 ms (pouring) and 2.2 ms (cloudburst) from behind, 2.3 and 2.5 ms close to the verge; that is no more than before.
* **Checked:** `node test/runoff.test.ts` (never higher than the road, more rain more water, places right to a centimetre); one or two places on every stage by eye. With *Now* the fixed cameras differ by about as much as two runs of the same code. **Not checked:** Firefox, the wide road of the races, a long drive.
* **Not done:** the wheels do not feel it, as with all weather. In the mirrors of the car and in the reflections of the road the ditches have the colour of dry land. Puddles in the wood are rare on Granlia and on the climb, because nothing is level there.
* **Films and pictures:** `node tools/rain.mjs pics only=above,verge,stream,ditch "more=&stage=granlia"`.

### Wind on the water

**Built** on 26 December 2026. Before, a gust bent the wood and drove the drops, but the water on the ground did not know about it; a white haze above the road had to show it instead. Now there is no white: one sees a gust in what the water mirrors. It needs the new wind and the new rain together. F10 → *Weather* → *Wind* → *Water on the ground*, 0 to 250 %. Files: `src/rain/windy.wgsl` (`push_at`), used by road, shoulder and ditch.

| What the gust does | How |
| --- | --- |
| Ripples | fine crests across the wind in patches that run with it, at half and three quarters of its speed. They read the same gusts as the plants, so grass and water move together |
| Low waves | .6 m from one to the next, 1.5 m/s, bent and torn. One sees them by their dark troughs; a crest gets only a little lighter, or it looks like the white of before |
| The film | is dragged along with the wind, on top of the way it runs down the slope |
| Rings, foam, mist | rings break and foam gets thinner under a gust, most of the mist above the ground is blown away |
| Splashes | lean over and drift a little. Their foot stays nearly where the drop fell: when the whole splash flew along, it was pressed flat |

* **Only close to the camera:** waves, ripples, patches and holes in the mist are there up to about 8 m and gone at 14. Farther away a gust only makes the mist thinner, evenly, and the water a little rougher.
* **Dark bars across the road** (Vincent saw them, put right on 26 December 2026): from 10 m on they lay there like a bad texture. It was neither the waves nor the ripples but the mist. The gust tore holes into it, from a picture that began anew every 4 m; at a flat angle one looks through a lot of mist, so every hole became a bar. Found by switching off one part after the other in a frozen moment. Lesson: nothing that has a pattern may change the mist far away.
* **From 4 m/s on**, fully at 23 m/s (gusts, 10 m above the ground). In a breeze nothing is seen of it.
* **Cost at High** (1080p, RTX 3060 Laptop): .2 ms from behind, .2 to .5 ms when road and verge fill the picture.
* **Tuned in three rounds** with films of the same gust with and without it. The first version was hardly seen under all the drops, the second had bright curls near the camera.
* **Not checked:** Firefox, a long drive, the wide road of the races. With *Now* nothing of it runs (`F.pushes` is 0); the fixed cameras were not compared again.

### White spray over the road

The second version, for comparing: the same water, and above it faint white wisps that run over the tarmac in a gust. F10 → *Weather* → *Storm* → *White spray over the road* → *Faint*, below it how much of it; or `storm=white` in the address. **It is off unless somebody chooses it.**

* **Painted, not computed:** three pictures were made with an image generator (white wisps of fine droplets on black, torn, curled, drawn out from left to right, 70 % of the picture black): like spindrift over ice, like sand that streams over a beach, like mist torn off black water. The first and the third are used. `tools/spray_texture.mjs` makes them repeat without a seam, .5 MB together. They are fetched only when the spray is switched on.
* **In the game** (`gust_fragment` in `flying.wgsl`): two layers 7 cm above the tarmac, the thin threads a little faster than the veils, both bent by slow whirls so they change their shape on the way. Only within 26 m, only over the road, only in a gust.
* **Cost at High:** .1 to .3 ms more.

### What we have, and why it cannot pour

| | Today | Where |
| --- | --- | --- |
| Drops in the air | at most 9,000 streaks. Three of four lie within 6 m of the camera, the rest within 14 m. Behind that there is no rain, only fog | `src/fx/rain.wgsl`, `RAIN` in `src/render/fx.ts` |
| More rain | the number stops growing at .8 of the scale, the opacity at .63. *Rain* in the menu is .95: **it is already at the end** | number: `this.rain =` in `src/render/fx.ts`; opacity: last line of `rain_vertex` in `src/fx/rain.wgsl` |
| Drops on the road | rings in puddles. **No splashes at all** | `src/rain/rings.wgsl` |
| Windscreen | very good: drops as particles, wiper, wind | `src/rain/rain.ts` |
| Trees | drops are heard, not seen | `src/audio/road.ts` |

**In numbers.** Drops wider than 1 mm in a cubic metre of air, worked out with the usual law for the sizes of raindrops (Marshall and Palmer, it is in DreamP's `precipitation.ts`):

| | 1 mm/h, drizzle | 5, rain | 20, heavy | 50, pouring | 100, cloudburst |
| --- | --- | --- | --- | --- | --- |
| Real | 32 | 147 | 411 | 731 | 1,080 |
| Ours, near the camera, at most | 35 | | | | |

So our rain has the drops of a drizzle, drawn a little too strongly. Pouring rain needs twenty times as many, a cloudburst thirty times, and nobody can draw them one by one up to the horizon. Hence layers.

### The target

![The game today, pouring, cloudburst, pouring at dusk](pictures/rain/sheet.jpg)

**Decided by Vincent on 25 December 2026: *cloudburst* is the strongest rain in the game**, about 100 mm/h. *Pouring*, about 50 mm/h, is the level below it. Above both stands the [thunderstorm](#9-storm): a cloudburst with a gale, a huge sky and lightning.

Three places of Granlia, first as the game draws them today at full rain, then painted over by an image generator (gpt-image-2.6-sunburst). Camera, road, trees and car are the same, so they can be laid over each other. All in 1920 x 1080 in [pictures/rain](pictures/rain): `behind`, `cockpit`, `forest`, each as `now`, `pouring`, `cloudburst`, `dusk`. Dusk is pouring rain in the last light, with the lamps on.

The same cameras in the game:

```sh
node tools/look.mjs places out=shots/rain/new s=600 "views=chase,cockpit,walk:-20:-5:1.5:-2.2" w=1920 h=1080 quality=ultra scale=1 browsers=1 "more=&stage=granlia&rain=1&sun=0&fog=1"
```

**Measured** in these pictures. Light is linear, 1 = white. Dark and bright are the 5th and the 95th percentile, colour is the mean saturation.

| `behind` | Today | Pouring | Cloudburst | Dusk |
| --- | --- | --- | --- | --- |
| Sky, brightest part of the far hill | .84 | .50 | .33 | .14 |
| Far hill, bright : dark | 12 | 3.2 | 2.0 | 5.0 |
| Far hill, colour | .22 | .05 | .07 | .32 |
| Trees near by, middle | .040 | .042 | .039 | .012 |
| Trees near by, colour | .47 | .30 | .19 | .24 |
| Road, bright : dark | 10.4 | 3.8 | 5.0 | 7.1 |

What one can read from it:

* **The sky has to get darker**, by almost half when it pours, by more in a cloudburst. Today's rain falls from a white sky.
* **The veil takes contrast and colour from the distance**, not light from the near trees. Those stay as bright as today and only lose colour.
* **The road is no mirror any more.** Splashes break it up; today it has hard, clean reflections.

**Do not copy:** the crowns of the splashes are too large, too few and all alike; real ones are smaller, far more, and most are only a flick of water ([videos](#videos-of-real-rain)). The water that runs beside the road needs new shapes of the ground, leave it for later. Helmet and wall inside the car look wet in `cockpit`; they stay dry.

### Videos of real rain

Chosen like the ones for the wind: by title, description and still pictures, not seen in motion.

| Video | Good for |
| --- | --- |
| [Rain on a street at night](https://www.youtube.com/watch?v=e1MDhsOuHPU) | **splashes.** Lit from one side against black, so every single one is seen: how many, how large, how long |
| [Raindrops on the ground](https://www.youtube.com/watch?v=6iSwOHAFYmg) | the same by day: rings and flicks on a thin film of water |
| [Raindrops in super slow motion](https://www.youtube.com/watch?v=t4v1TlYnL2I) | the shape of a crown from beginning to end, for the picture book |
| [Loeb, Rally Japan 2008, stage 28](https://www.youtube.com/watch?v=BZMdkD2_aks) | from the car in a forest: water in the ruts, spray, wiper. The worst puddles from 7:40 on |
| [Cork 20 Rally 2024](https://www.youtube.com/watch?v=GFGwSIeQhJ4), [Killarney Historic Rally](https://www.youtube.com/watch?v=KimQ4i4FS4Q) | rally cars on soaked tarmac: the cloud behind the wheels |
| [Rovanperä, Killarney 2024](https://www.youtube.com/watch?v=RpbvYNXX8oM), [MR2 in the rain](https://www.youtube.com/watch?v=wkn6p4x9kUs) | the view from inside; the second one with a helmet at the left of the picture, almost our cockpit |
| [Motorbike in a dark, wet forest](https://www.youtube.com/watch?v=k-ul133sPLA) | rain in the light of one's own lamp, for the dusk |
| [Rain in a dark spruce forest](https://www.youtube.com/watch?v=kjIkrAuxVU8) | how trunks fade behind each other |

Left out on purpose, though a search finds them: *4K Rain on Forest Road* (rain laid over what looks like a photo), *Wind Gusts over Grassland* (its clouds stand still), and several rally videos that are games.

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

The code of today is not touched: the new rain has files of its own ([what was built](#what-was-built-1)), and `Style: now` runs the old ones.

**The picture book of the crowns:** 4 x 4 pictures of a drop that hits water. Best made in Blender (a small liquid simulation gives picture *and* normals); its script goes into `pipeline/`, like everything else that makes data. A generated picture has no matching normals.

**DreamP** has a careful rain of its own, `packages/rendering/vfx/precipitation.ts`: sizes, speeds, two boxes and a soft way for drops to enter and leave. Take its formulas, not its look. It is made for three.js, so the shader has to be written for us.

**Rows on the settings page:** *Rain* with five levels: number of near drops, reach of the splashes, number of sheets.

**Done when** one can tell drizzle, rain, heavy, pouring and cloudburst apart in a still picture, by day and in the dusk, from outside and from the seat; and pouring rain costs less than 2.5 ms at High on the RTX 2070. Beside the [target](#the-target), from the same camera, the numbers of the table are met and Vincent says yes.

## 9. Storm

**The top level of all weathers: a thunderstorm.** Cloudburst, gale, a huge torn sky, lightning, thunder. Vincent wants the most epic thing here.

### The target of the storm

![The game today beside the thunderstorm, four places](pictures/rain/storm.jpg)

Made like the [pictures of the rain](#the-target), in [pictures/rain](pictures/rain): `open`, `valley`, `behind`, `cockpit`, each as `now` and `thunder`. `open` and `valley` stand at 520 m, where one sees a lot of sky:

```sh
node tools/look.mjs places out=shots/rain/storm s=520 "views=chase,walk:-20:-5:1.5:-2.2" w=1920 h=1080 quality=ultra scale=1 browsers=1 "more=&stage=granlia&rain=1&sun=0&fog=1"
```

**Measured**, in the moment of a flash:

| Light, middle value | Today | Thunderstorm |
| --- | --- | --- |
| Sky, upper left in `valley` | .63 | .022 |
| Whole picture `valley` | .076 | .029 |
| Whole picture `open` | .064 | .029 |
| Trees near by in `behind` | .040 | .016 |

* **The sky is darker than the road.** That turns the picture around: light comes from flashes, from a gap at the horizon and from our own lamps.
* **The clouds have depth**: a layered ceiling, lobes on its underside, torn shreds below it, grey shafts of rain in the distance.
* **A flash is cold white-violet** and draws a thin edge on wet leaves, trunks, road and drops.

**Do not copy:** the trees are bent like brooms, all the same way. Real ones lean less, and they swing ([spruces in a storm](#videos-of-real-wind)). In `behind` and `cockpit` the generator took away the hill behind the road to show more sky, so these two cannot be laid over the game. In our woods one often sees little sky: the storm has to live from its light on road, trees and rain as well.

### What was built

![The valley: between two flashes, with a bolt, and the target](pictures/storm-built.jpg)

**Try it:** menu, weather *Thunderstorm*; or F10 → *Weather* → *Storm*; or `storm=new` in the address. The weather *Thunderstorm* always brings the new wind (17 m/s) and the new rain (100 mm/h) with it, because it is a new weather and has no old look. Every other weather stays as it was.

| Layer | How it is done | Where |
| --- | --- | --- |
| Clouds | Worked out, no picture was downloaded or painted: a march through two layers of cloud, with folds that hang down to 350 m. Too dear for every picture, so the whole sky is made anew every 2 s, some rows with each picture; one sees a mix of the last two, moved with the wind | `storm_make.wgsl`, `storm_sky.ts`, `dome.wgsl` |
| Torn clouds, far rain, the gap | worked out for every pixel over it | `storm.wgsl` |
| Flash | two or three beats, then a glow. It lights the clouds around it, wood, road, drops, car and cabin, from its own direction. The exposure stands still meanwhile | `storm.ts`, `storm.wgsl` |
| Bolt | a crooked line with branches, another one each time; every second flash shows one, the others stay inside the clouds | `storm_make.wgsl` |
| Wet road | a trail of light under the bolt | `flash_streak` in `storm.wgsl` |
| Thunder | made while it is heard: one clap for every 40 m of the bolt, each as late as it is far away. Near a crack, far a rumble of up to 19 s | `src/audio/thunder.ts` |
| In the air | leaves and twigs, as many as the wind of this moment can carry (`lifts` in `wind.ts`): up to 4 m/s a few that fall from the trees, 8 m/s a tenth, 16 m/s half, a gust of a gale all of them; twigs only in strong gusts; a faint [white spray over the road](#white-spray-over-the-road) for those who want it | `src/render/flying.ts`, `src/fx/flying.wgsl` |

* **When it flashes** follows from the clock of the drive alone. So a replay shows the same flashes in the same places (`test/storm.test.ts`). In a countdown or in F10 this clock stands still, there other flashes follow the clock of the pictures. For the sake of the eyes a flash that would begin less than a second after another one is left out; so right after the start, or after a jump in a replay, one flash can be missing.
* **Settings → Effects → Lightning:** *Full*, *Soft* (a slow glow, no bolt, no beats), *Off* (no light at all, only thunder). In *Full* there are never more than three beats in one second. The test checks all three.
* **The light below it** is an estimate, as planned: the light of the sky is made darker and colder, and what is baked goes down with it. In the cabin only the cabin is made darker; when the whole picture was, one could not see the road any more.
* **Beside the target**, middle brightness in the moment of a bolt, `node tools/storm.mjs pics`: whole picture `valley` .046 (painted .029), `open` .036 (.029); sky upper left in `valley` .032 (.022); trees in `behind` .024 (.016). So the game is a little brighter than the painting. That was chosen: one has to see where one drives.
* **Not met:** the painted clouds have sharper lobes than ours. In `behind` and `cockpit` one sees far less sky, because the hill and the wood are really there.
* **Marks of the judges** (agents that saw pictures and films, two rounds, 0 to 10): `valley` 6 → 6.5, `open` 4 → 5.5, `behind` 3 → 6, `cockpit` 3 → 5; films of a drive from behind 7 and 8, from the seat 6.5 and 5.5. After the second round clouds, bolt, road and flying water were changed once more; nobody has judged that state yet.
* **Cost at High** (1920 × 1080, RTX 3060 Laptop), on top of the new wind and the new rain: from behind 2.4 ms between flashes and 2.9 ms with a near bolt (9.4 → 11.8 and 12.2 ms), from the seat 1.7 and 2.4 ms (12.7 → 14.4 and 15.1 ms). The sound takes 6 to 7 % of one processor core. Nothing of it is made before the first storm is chosen.
* **With *Now*** the fixed cameras differ from before by no more than two runs of the same code differ from each other.
* **Sound:** measured, not listened to. Thunder at 600 m is 3 to 4 dB louder than the car for a moment, then engine, road and rain step back for it.
* **Put right on 26 December 2026:** white streaks hung in the air over verge and bushes. That was the water that gusts tear off the road. On stages whose light lies on a map it did not know how far the road was, and its level went on over ditches and slopes. Now it knows the course of the road around the camera (`over_road` in `flying.wgsl`) and stays above the tarmac. The mist of the wheels, which the gale carries over the bushes, stood there as white clumps in a flash: it now takes as little of a flash as the drops do (`less_flash` in `move.wgsl`).
* **Made faint on the same day:** the blown water had bright streamers, and from low above the road they became straight white lines. They are gone. What is left is one soft layer 10 cm above the tarmac, without lines, never more than a third opaque, only within 22 m and only where one looks down on it (`gust_fragment`). Even that was too white and too thick, see the next two parts: it is off now, and the gusts move the water itself.
* **Leaves follow the real wind** (put right on 26 December 2026): Vincent saw the air full of leaves at 2 m/s. Their number came from how strong a gust was against the mean, so a breath of wind carried as many as a gale. Now only the speed of this moment counts, and in a gust of a gale there are about a third fewer than before. The white spray follows the same number. Looked at with 2, 5, 8, 10 and 17 m/s.
* **Lessons:** a pattern of clouds on a flat ceiling is squeezed to streaks at the horizon, it has to hang in a round vault. Drops and mud that fly near the camera must not take the full light of a flash, or they become white dashes. The line of a bolt has to go out between two beats, or it hangs there like a neon sign.
* **Films:** `node tools/storm.mjs video only=drive from=97.6 seconds=7` begins one second before a near bolt.

### Building the sky

These were the ideas before it was built. What became of them: [What was built](#what-was-built-2). The storm gets a sky of its own, drawn in `sky_color` (`src/render/wgsl/ambient.wgsl`). Mirrors read the same function, so the wet road shows clouds and flashes too.

| | Layer | How |
| --- | --- | --- |
| 1 | **Ceiling** | one large, dark picture of a thundercloud with a second channel for its thickness. Painted by DreamP ([how](nature.md#8e-sky-and-daylight), step 5 there), or a photo with true brightness from Poly Haven: [quarry_cloudy](https://polyhaven.com/a/quarry_cloudy), [cedar_bridge](https://polyhaven.com/a/cedar_bridge), [seal_point_rocks](https://polyhaven.com/a/seal_point_rocks) carry the tag *storm*. None of them is a pure sky, their land has to vanish behind forest and rain; the last one also has a sun in it |
| 2 | **Torn clouds below it** | a second, half transparent layer that runs with the wind, faster than the ceiling. The cover of the clouds in `sky/evening.pack` may do for a start |
| 3 | **Shafts of rain** | soft grey stripes from the ceiling down to the horizon, slanting with the wind |
| 4 | **The gap** | a narrow yellow-green band low at the horizon, on one side only |
| 5 | **Light inside the clouds** | a flash has a direction. Near it the cloud glows, thin places more than thick ones: that is what the second channel is for |
| 6 | **The bolt** | a line with branches, grown from a number, drawn into the sky behind the trees. Three of four flashes stay inside the cloud and show none |

The pictures of the generator are a target only. They know no true brightness and do not close to a ball, so they cannot be the sky itself.

**The light below it.** What is baked belongs to an even, grey sky. For the storm it is made darker and colder as a whole; that is an estimate and has to be judged by eye.

### Lightning

* **Rhythm:** two or three beats within .2 to .5 s, the first one or the second the strongest, then a glow that fades. Four to eight flashes a minute, uneven, sometimes a pause of 30 s.
* **Light:** `F.sky` scales the whole light of the sky, so a flash raises it for a moment. To this comes light from the direction of the flash, with the short shadows that are worked out on the screen. The baked shadows cannot follow.
* **The exposure must not follow**, or the flash turns grey and the wood goes black after it.
* **When and where** follows from the time of the stage, so nothing is stored and replays agree.
* **Safety:** flashing light can cause seizures. Never more than three beats in one second, and a row in the settings: *Lightning: full, soft, off*. Soft is one slow glow without beats.

### What else it needs

The list from before, all of it is built now; thunder is made by the game itself, so no recordings were needed.

| | What | Where | State |
| --- | --- | --- | --- |
| 1 | Weather *Thunderstorm*: 100 mm/h, no sun, thick fog, 20 m/s | `SKIES` in `src/game/stage.ts`, new field `wind` in `Weather` (`src/types.ts`); recipes get a curve `wind` | small |
| 2 | Sky and lightning | above | large |
| 3 | Thunder, later by the distance / 343 m/s: about 3 s for each kilometre. Near a crack, far a long rumble | `src/audio`; CC0 recordings, listed in [sounds.md](sounds.md) | sounds are missing |
| 4 | Wind in the trees, in the rhythm of the gusts | `breeze` in `src/audio/road.ts` exists, very quiet | small |
| 5 | Leaves and twigs in the air | `src/fx`, with the new leaves of step 5 | medium |
| 6 | Sheets of water that the gusts blow over the road | layers 1 and 3 of the [rain](#layers-of-the-new-rain), with the gusts of the wind | medium |

DreamP's storm has 18 m/s and five flashes a minute (`packages/world/weather/presets/storm.ts`).

### Videos of real storms

Chosen like the others: by title and still pictures, not seen in motion. Most are time lapses, so take the shapes and the light from them, not the speed.

| Video | Good for |
| --- | --- |
| [Vigorous lightning and thunder](https://www.youtube.com/watch?v=hBrcjmbJq0k) | clouds that glow from inside, with trees as dark shapes in front |
| [Supercell time lapse](https://www.youtube.com/watch?v=MQEtR15cTjE) | towers of cloud, the flash behind their edges |
| [Texas supercell](https://www.youtube.com/watch?v=PhDujrOMk7o) | the build of such a cloud by day: ceiling, underside, bright gap at the horizon |
| [Lightning at 6,000 pictures a second](https://www.youtube.com/watch?v=O1yWryv9SxY) | how a bolt grows, how its branches die, how bright the sky gets |
| [Lightning in Darwin, slow motion](https://www.youtube.com/watch?v=FuSl5LTxRgQ) | a bolt beside its cloud, and the light it throws on it |
| [Lightning over trees, slow motion](https://www.youtube.com/watch?v=t9_aT4BlbhY) | how little one sees between two beats |

**Done when** the four places stand beside the target and Vincent says yes, thunder comes later than its flash, nothing flickers with *Lightning: off*, and a replay shows the same flashes again.

## In summer

Weather was built in autumn, the [summer](nature.md#8c-dense-meadow) at the same time on the other computer. Both came together on 26 December 2026. What one does to the other:

![Granlia in summer: today's wind, 8 m/s, gale, thunderstorm](pictures/summer/weather.jpg)

| | What | Where |
| --- | --- | --- |
| Meadow | its 13 kinds of plants bend like our own small ones. Grasses 1, wild meadow .95, buttercup .9, daisy .85, cow parsley .7; stiffer stems: goldenrod .65, lupin, campion and thrift .6; clover .5, it is a carpet | `GIVE` in `scatter.ts` |
| Leaves in the air | green instead of golden, and half as many: in June hardly one falls by itself | `flying.wgsl` |
| Sky | the fine picture of the summer sky belongs to its photo. Below a thunderstorm it is left out, behind the new rain it fades | `sky_seen()` in `ambient.wgsl` |
| Sun | the new rain and the storm put it out, as in autumn. Then the light is that of the grey sky, and the plants stay green | `frame.ts` |

**Numbers that both had taken** (a trap for whoever adds the next one): a plant now has `season` (which green) and `give` (how easily it bends), 40 numbers instead of 36; picture 18 of the frame is the field of gusts, the fine sky is 19.

## What is known and what is not

* The new wind was looked at in pictures and in strips of pictures, on Granlia, by day and in the evening. Nobody has driven through it for long yet, and the other stages were not looked at.
* In Firefox on the graphics chip of an AMD processor the small plants were missing and a giant bundle of bark stood beside the road (Granlia, by day). In Chrome on the RTX it does not happen. Whether the new wind has to do with it is not known.
* All numbers of today's rain are read from the code. How many near drops and splashes a picture can carry has not been tried.
* About the Blade Runner scene we know its captions and pictures, not its code.
* The storm was judged in pictures and films of Granlia, in the evening. By day, and on the second stage (`climb`), there is one picture each. What nobody has done yet: driven through it for long, a race in it, Firefox, other graphics cards.

## Prompt to start with

For a new session on the other computer, opened in the folder of this project.

```text
We continue the rally game Open Rally (RallyBench, this folder). This is my second PC. The first one has finished step 5, the repairs of stones, logs, leaves and ferns. Here we do step 6, wind, then step 7, rain, and then step 9, the thunderstorm.

Read first: docs/weather.md (your work, all of it), docs/nature.md ("Decided", "Which computer does what", "For the other computer" with the rules of how we work), docs/ARCHITECTURE.md, and "The F10 menu" in docs/app.md.

Then check this PC and tell me what is missing: Node 22.18 or newer, Chrome or Edge, the graphics card, Blender 5.2 or newer (only for the rain), and the folder of my engine DreamP (repository Racer-Game, branch main). Ask me where it is if you do not find it. We take numbers and formulas from it, not its look and not its three.js code.

The look comes from the lists of videos in docs/weather.md and, for the rain, from the pictures in docs/pictures/rain: "cloudburst" is the strongest rain, and the thunderstorm (storm.jpg) is the top level, the most epic thing we can do. Look at them before you begin. The first two videos of the wind are mine.

Now do, in this order:
1. npm install, start the dev server, and take the pictures and times to compare with: node tools/cameras.mjs before
2. The page "Weather" in F10, with today's wind and rain as "now". With everything on "now" the game must look exactly as before.
3. The new wind, from the trial and the rules in docs/weather.md. Look at the new ferns and bracken too, the trial is older than they are.
4. Show me full HD pictures, now against new, by day and in the evening, at 3, 8 and 18 m/s, and tell me where to look in the game. Then stop. I look at it before you begin with the rain.

New wind and new rain are the default, the old ones stay in F10. Looks before speed. Quick checks only, no long runs of the whole game. I do git myself.
```
