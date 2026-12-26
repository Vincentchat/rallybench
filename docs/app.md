# Application

`src/app/`, `src/main.ts`: start, loading, change of the stage, the loop, speed control, test parameters. One loop does everything:

`input → Game.update(dt) → cameras, weather → FrameInput → Renderer.render → interface → sound`

| File | What it does |
|---|---|
| `app.ts` | life of the page: menu, load, warm up, measure, drive, pause, finish, replay, faults |
| `stager.ts` | which stage is wanted, which one is coming, which one is shown; one change at a time, the last wish counts |
| `choice.ts` | the stage that was chosen and its light, in the address and in the browser |
| `room.ts` | the room of an [online race](race.md): line to the server, what is agreed upon, the race, and what the interface needs of them |
| `scene.ts` | canvas, renderer and the parts that hook into it (`PARTS`); size of the picture |
| `frame.ts` | state of the game → `FrameInput`: lens, sun, haze, wind, shutter, look, plane of the road |
| `pace.ts` | how often a picture is drawn and how fine |
| `files.ts` | downloads with real progress, lasting store of the browser |
| `../core/flow.ts` | the way on which everything reaches the graphics card while a menu is open: uploads in portions, few shader programs at a time, long calculations in steps |
| `../core/hands.ts` `jobs.ts` | helpers beside the page: decode pictures, unpack data |
| `../core/textures.ts` `ready.ts` | pictures to compressed textures; what was unpacked once is kept and comes from there on the next visit |
| `../core/pipes.ts` | shader programs of a part by name, built ahead |
| `guard.ts` | tries every part out before it stays |
| `film.ts` | camera, car and weather of a frame of the film |
| `loading.ts` `sound.ts` `machine.ts` `robot.ts` `params.ts` `stats.ts` `regions.ts` | progress, adapter for the audio, built-in graphics units, scripted keys, address, numbers, regions for `compare.py` |

## Start

The menu comes first, after about half a second. Everything else happens behind it. Whoever starts a race earlier, or one on another stage, waits on the loading page for the rest. Behind menus with a picture of their own the game is not drawn at all (`ui.opaque`).

1. WebGPU first, then the download. Without WebGPU, without a graphics card, with a missing file or a lost driver a page of the interface says so in plain words.
2. What all stages share (`Scene.load`) and the chosen stage (`App.bring`) come side by side, 8 files at a time, first what is needed first. A line at the edge of the menu tells how far it is.
3. The stage is shown (`App.put`). At the first one every part of the picture draws two small test pictures inside of error scopes. A broken part is taken out again with everything that it has hooked in, one line in the console names it (`<name> is broken and stays out`), the game goes on without it.
4. Seven places of the stage are drawn behind the photo, so that no shader and no texture arrives while somebody drives. Until the measurement is over the picture has at most 1920 x 1080 pixels: the targets of a full Retina window would come on top of the peak of memory while loading.
5. `App.calibrate()` measures three sizes of the picture and `Pace` learns the cost of this machine. As long as nobody has chosen graphics or sharpness, the preset follows from that too, anew at every visit.

### Another stage

The page is never loaded again. `Stager` keeps three things apart: the stage that is wanted, those that are on their way and the one that is shown. A change frees the data of the old stage on the graphics card and brings only the files of the new one; car, plants, shaders and film stay. It takes about 2 s. When the files do not arrive, the stage before stays, a line says why, and the next try fetches them again.

What belongs to a stage is a `StageSet` with `show()` and `free()`; every part of the picture makes its own in `stage(q, loader)`. Nothing asks for "the present stage": it comes as `track.stage` or as an argument.

### Why the menu stays smooth

One process of the browser feeds the graphics card and draws the menu. So loading hands nothing large over directly:

* **Uploads** go through `gpu.flow.send()`: pieces of 4 MB, at most 12 MB on the way. `Textures` and `Ready` do that for all pictures.
* **Shader programs** are built with `create…PipelineAsync`, at most six at a time (`builders`); the device sees to it by itself (`gpu.ts`). A program that is built in the middle of a picture is written down in `Pipes.late`.
* **Shader texts** and other pieces that cannot be divided go one by one through `gpu.flow.alone()`, with a picture of the menu after each.
* **Pictures and data files** are unpacked by helpers beside the page (`hand()`); what has to be calculated on the page itself asks `breathe()` before every step and gets 8 ms per picture of the menu.

Measured on an RTX 2070 in the finished build at later visits: 15 to 25 short hitches, the longest .2 to .4 s and mostly at the very start or end, together 1.6 to 2.6 s of the 8 to 17 s until the live picture. Before it was 7 to 15 s together and up to five seconds at once.

### Unpacked pictures

The pictures come as AVIF, because that is small on the way: ready for the graphics card they would be three times as large. So they are unpacked at the first visit and kept in the private folder of the page (OPFS, `trollvei-84-ready`, about 670 MB for both stages). The next visit reads them from there and does not even open the AVIF files. They are saved while the game stands in the menu, a little at a time. The name of a texture contains the fingerprints of its files and the code that made it, so a new version of the game never uses an old texture; what nobody needs any more is thrown away. When the disk is full, in a browser without that folder or when a file in it is damaged, the picture is unpacked again.

## The loop

* **Pictures in flight are limited to two** (three on displays above 80 Hz) with `queue.onSubmittedWorkDone()`. Without the limit Chrome lets a page queue more than a hundred pictures, answers late to the wheel and then stands still for half a second.
* The physics has its own fixed step inside of the game. `Pace.smooth()` turns the trembling clock of the browser into whole refreshes and gives the difference back slowly.
* In the pause the picture stays; it is drawn again only when something has changed. A hidden tab and a window without focus pause the drive.
* Nothing is allocated per picture in `src/app/`.

## Speed control (`pace.ts`)

Time of a picture = `fixed + output · size² + world · (size · scale)²`. `size` is the size of the output / pixels of the window (chosen before the first live picture; during a drive it changes only when nothing else helps, or when it is much too coarse), `scale` the size of the world in front of the anti-aliasing (moves while driving, in steps of .05). `load` = measured / expected time: how heavy the place is and how busy the machine is.

**Since 26 December 2026 the picture is as fine as the settings say** (`held`): render scale 100 % and all pixels of the window when nothing else is chosen. Scale and size stay. What is left to decide here is the level at the first start, which is now chosen for all pixels, and how often there is a picture: every refresh, or every second or third when the machine cannot do more. It begins with what the start measurement hopes for, goes down when pictures really take 8 % longer than there is time for two and a half seconds, and tries again after 20 seconds. So a weak machine gets a lower level or fewer pictures, never a coarser one. The next four points, as far as they speak of scale and size, hold only without `held`; nothing in the game does that now, only `test/pace.test.ts`.

* The start measurement stands at the start line. The heaviest places (low sun) cost up to 1.3 times as much, so `size` is chosen for them with the smallest scale; the scale then uses what is left in the lighter places.
* Too slow for .1–.35 s: the scale goes down to what fits. Enough room for 1.5–8 s: it goes up, large steps sooner than small ones. When the smallest scale is still too slow, `size` goes down, and only when the smallest size is too slow as well, every second refresh is used. 12 % of the time stay free.
* The machine may have been busy with something else while it was measured. So the three times are kept to shares that a graphics card can have (`shares`). When pictures out of the seat cost less than .8 of the expected time for two seconds, the costs are corrected (`relearn`) and a finer preset may follow, never a coarser one. With room for .1 more, `size` grows during a drive, by .25 at most at once; when a growth has to be taken back, the next one waits longer.
* Seat, outside and replay have a `load` each: from outside the cabin is missing and everything is cheaper, which says nothing about the next drive.
* How many pictures a second are enough depends on the level (`rate` in `PRESETS`): 60 up to High, **40 at Very high, 24 at Ultra**. These two are for the eye, so they give up pictures before they get coarser. On a display with 60 Hz that is one picture after one and after two refreshes in turn (`every` = 1.5), or after two and three (2.5). A faster card gets 60 at these levels too.
* `scale=` in the address switches all this off, every refresh gets a picture. Above 100 % (`src/core/size.ts`) everything is drawn finer than the screen, the cabin too, and shrunk at the end. The limit is 5120 x 2880 pixels, about 2.6 GB on the graphics card.
* Displays above 60 Hz: more than 60 pictures a second only when that costs hardly any sharpness.
* Presets: `PRESETS` holds the limits of scale and size, coarseness of the plants, size of the mirror picture in the road, steps through the sun beams, size of the shadow maps and shape of the car in them, levels of contact shadows, ambient occlusion and anti-aliasing, share of the drops, cheap or full film. `presetOf(settings)` puts in the parts that somebody wants finer or coarser than the level.
* Six seconds of slow pictures at the coarsest size on Windows with a graphics unit inside of the processor: a hint how to choose the real card.

## Address of the page

| Parameter | Meaning |
|---|---|
| `race=CODE` | into the room of an [online race](race.md) with this code, as the menu does it: wide stage, up to eight cars. `race=` makes a new room. `race=test&test=1` gives the wide stage without a connection, for tests |
| `race=CODE&contact=off` | whoever opens a new room says whether the cars can hit each other: `on` (as without this word) or `off` |
| `film=1…560` | frame of the main shot: camera and car of the film, time stands still, 40 pictures, then `window.__ready` |
| `shot=NAME&f=N` | the other shots: `front side wheel rear hairpin jump drone final` |
| `dof=1` | depth of field in every picture (0 = never) |
| `mb=1` | motion blur; with `film=` the drive runs up to that frame |
| `stage=climb` | another stage, by the name of its file in `stages/` ([stages.md](stages.md)); without it the one chosen in the menu, for tests and the film always the first. A choice in the menu changes the address, not the page |
| `light=day` | with `stage=`: the stage in a light set, if it has it ([light.md](light.md)) |
| `drive=ultra` | another car than Arcade: `normal simulation arcade boost ultra` |
| `s=300` | car standing on the road at 300 m; `cam=cockpit bonnet chase trackside free` |
| `ghost=12` | with `s=`: the car of a best run stands 12 m ahead |
| `auto=1` | the computer drives, starts at once (with `s=` from there) |
| `keys=ArrowUp:0-9,KeyC:4` | scripted keys, seconds after the start |
| `out=215&dist=6&up=1.6` | camera around the car: degrees, distance, height |
| `w= h= scale= quality=` | fixed size, fixed scale (up to 2), `low medium high very ultra` |
| `sun= rain= fog= lod= grain=` | instead of the values of the stage |
| `shadows= ao=` | strength of contact shadows and ambient occlusion, 0 … 1, instead of that of the light ([near.md](near.md)) |
| `models=old` | first models of stones, logs, log stacks, leaves and ferns and the first bark, `new` = the second ones, whatever F10 says ([nature.md](nature.md#what-was-built)) |
| `grass=shade:0` | the grass of the summer, whatever F10 says: `shade` = how dark it gets inside (0 not at all, .2 as usual, 1 very), `reach` = metres up to which its plants are drawn, `afar:0` = the ground behind them stays bare. Several: `grass=shade:.5,reach:30` ([nature.md](nature.md#8b-shade-inside-the-grass)) |
| `wind=now` | the old wind, whatever F10 says; `new` = the new one with the numbers of F10, `wind=8` = the new one with 8 m/s ([weather.md](weather.md#what-was-built)) |
| `downpour=now` | the old rain, whatever F10 says; `new` = the new one with the numbers of F10, `downpour=50` = the new one with 50 mm in an hour (2 drizzle, 10 rain, 25 heavy, 50 pouring, 100 cloudburst), on dry stages too ([weather.md](weather.md#what-was-built-1)) |
| `storm=now` | no thunderstorm, whatever F10 says; `new` = a thunderstorm above the rain with the numbers of F10, `white` = the same with a faint white spray over the road, `storm=8` = the same with 8 flashes a minute (0 to 12) ([weather.md](weather.md#what-was-built-2)) |
| `lights=1` | lamps of the own car on (0 = off); without it as the light of the stage wants it, frames of the film always with lamps |
| `ui=0 audio=0 stats=1` | without interface, without sound, small table of times |
| `frames= live=1 step=60 hz=60` | pictures until ready; goes on afterwards; fixed time per picture; refresh rate of a display that does not exist |
| `no=ground,props,sun,outside,probes,rain,fx,ghost,plants,car,film` | leaves parts out |
| `car=FOLDER` | other data of the car |
| `store=0` | unpacked pictures are neither kept nor used |

For tests: `__ready`, `__fail`, `__stats`, `__frames` (times of every picture), `__dump('world' | 'frame')` (linear picture, rgba16float as base64), `__regions(w)`, `__app`, `__R`. Pages with test parameters neither read nor write settings and best times. A [release](#release) has none of all this.

## Tools

Unless it says otherwise, they need the development server (or `BASE=` address of a build) and use `tools/browser.mjs`.

* `node tools/bench.mjs [on=local] [hz=60] [s=10] [w= h= dpr=] [quality=] [scale=1]`: the computer drives, prints rate, 1 % low, late and longest pictures with their place, time of every pass. `hz=0` = as fast as possible. Times are only worth something when nobody else uses the graphics card. On Apple the passes overlap, there only `(gpu)` counts.
* `node tools/cameras.mjs NAME [against=OTHER]`: eight fixed cameras by day and in the evening, with the time of every pass; two runs side by side on a sheet. The yardstick for every change of the picture.
* `node tools/closeup.mjs all|stones|logs|timber|leaves|ferns|bark|meadow|flowers|NAME [pair=1] [light=evening]`: single plants, stones and logs from near, with `pair=1` old and new from the same place. `meadow` and `flowers` need `light=summer`.
* `node tools/wind.mjs pairs|slits|strip|sharp|video [only=bracken,shade,bank,tops,rowan,bush] [speeds=now,3,8,18]`: the wind in the middle of a gust. *pairs*: full HD, now and new side by side. *slits*: how things swing in the course of 17 seconds, to lay beside a video. *strip*: twelve pictures of a detail, .15 s apart. *sharp*: does the movement smear, in numbers. *video*: a film of ten seconds (`shots/wind/video`, mp4) of a rowan and a bush.
* `node tools/storm.mjs pics|video|cost`: the thunderstorm beside its target, films of it, what it costs. Options stand at the top of the file.
* `node tools/sets.mjs car,grass ["sets=NAME:key=value,…|…"]`: one place with several settings, pictures and times. Without `sets` the five levels.
* `node tools/steady.mjs behind,cockpit levels=low,high,ultra`: how whole the picture is while driving, how calm while standing. For the anti-aliasing.
* `node test/pace.test.ts` (no server, no browser): the speed control with a pretended graphics card, heavy places and other programs that take their share.
* `node tools/drive.mjs [stage keys sizes tabs pad panel pages memory]`: a robot with real key events plays from the menu to the finish and back, tries wild keys, sizes of the window, other tabs, a gamepad that is pulled out, other cars in the F10 menu, missing WebGPU, missing files, a lost driver, five restarts. Pictures in `shots/app/`, exit code 1 when a check fails. `skip=1250` shortens the stage; `slow=6 "more=&step=40"` for a computer that draws only a few pictures a second. `node tools/drive.mjs release base=http://localhost:8484/` looks at a finished release, see below.
* `node tools/check_stages.mjs [address]`: chooses all stages of `src/world/stages.ts` one after the other like a player. Right stage everywhere, nothing in the console, no part missing, no late shader program, the same memory on the graphics card as the first time, a download that fails. A new stage needs no change here.
* `node tools/check_store.mjs [address]`: three visits; the second one must find every unpacked picture, the third one repairs two damaged files.
* `node test/tuned.test.ts` (no server, no browser): what the F10 menu saves, `.cube` files, the lens of the depth of field, the strength of the new wind. `node test/storm.test.ts`: the flashes of the thunderstorm are the same in a replay, thunder comes later, *Lightning* Soft and Off do not flicker, never more than three beats in one second. `node test/runoff.test.ts`: the water beside the road never stands higher than the road, and more rain makes more of it. `node test/stones.test.ts`: old and new stones at the edge of the road stand at the same places in the same sizes. `node test/timber.test.ts`: the same for every log of the stacks, that none lies in another one, and that `logs.bin` fits.
* `node test/stages.test.ts`, `node test/flow.test.ts` (no server, no browser): data and files of all stages, changes of mind, the portions for the graphics card.
* `BUILD_DIR=… python tools/compare.py world 150 270`: film | game | difference with the same exposure and numbers per region.
* `node tools/crash.mjs out=shots/crash what=cut,side net=100 look=own,chase`: accidents of two cars as contact sheets, `node tools/duel.mjs`: a whole race between two pages, see [race.md](race.md#tests).
* `node tools/manifest.mjs dist/assets`: part of the build, see below.

One browser with WebGPU runs at a time on a computer, whoever comes later waits (`tools/browser.mjs`). Tests of pages without WebGPU ask for a `light` one and do not wait for it.

## Build

`npm run build` → `dist/`, works from any folder of a web server; what players get is made by `npm run release`, see below. `manifest.mjs` writes the list of the data files (size, fingerprint), cuts files above 20 MB into pieces of 16 MB (many hosts refuse more than 25 MB) and drops test data; `check_release.mjs` looks for things that must not be published. The page asks for `file?v=fingerprint` and keeps the files in the Cache API (`trollvei-84`): the second visit loads nothing but the list, old versions are removed. `npm run preview` shows the result.

## Release

`build-settings.json` holds one switch, `"release": false`. `vite.config.ts` turns it into `import.meta.env.RELEASE`.

| | `npm run dev`, `npm run build` | `npm run release`, or `"release": true` |
|---|---|---|
| [F10 menu](#the-f10-menu) (`src/dev`): other cars, numbers of the car, steering help, tuning of the picture, weather | yes | not even in the files. What was saved with it counts |
| F8, the [free camera](#the-free-camera) (`src/dev/fly.ts`) | yes | not even in the files |
| parameters in the address | all | `?race=` with a valid code, `?stage=` and `&light=`, which the menu itself writes, and `?pc=1` |
| `__app`, `__stats` … for tests and tools | yes | no |
| online race | yes | yes, with a server that knows rooms |

`npm run release` always makes a release and leaves the file alone. `"release": true` does it for the dev server and `npm run build` too; start the server again after a change. The robots of `tools/` need the tools in the page, so they run with the switch at `false`, all but one:

```sh
npm run release
node tools/serve.ts --dir dist --port 8484 --data .scores/try.db
node tools/drive.mjs release base=http://localhost:8484/
```

Something new that players must not see goes behind `if (!import.meta.env.RELEASE)`, in files that only run in a browser: the tests in Node do not know `import.meta.env`. A larger piece belongs into `src/dev` and comes with `import()` behind that line; then a release does not contain it.

## The F10 menu

Everything that can be turned while the game runs (`src/dev/panel.ts`). It stops a drive and lets it go on from the same place. Beside the free camera it leaves the picture alone: drag to look, letters to fly. F8 in the menu brings the free camera, too.

* **Driving** (`driving.ts`): which car, and its numbers ([handling.md](handling.md#turning-them-while-driving-f10)).
* **Post effects** (`effects.ts`): Film, Colour, Lens, Focus, Shadows, Models, Quality ([film.md](film.md#tuning-it-by-eye)). *Models*: old and new stones, fallen wood, log stacks, leaves, ferns, bark, meadow, flowers, lighter spruces and pines in summer ([nature.md](nature.md#what-was-built)), the shade inside the grass and the grass from afar, with how dark, how much and how far. Sliders belong to the look and are kept by *Save to game*. Switches and levels are those of the settings page and are kept on this computer, like there.
  * The page never changes the picture by itself: what F10 and F8 show is what the game shows. Rows that do nothing at this place are grey and say why (no depth of field while driving, no contact shadows without sun).
  * *Hold: as saved* shows the picture without what was changed since the last save; with nothing changed, without any tuning.
  * *Undo to saved* takes everything back, *Reset …* only this page for this light and view. ↺ puts one slider back.
  * Saving needs the dev server (`tools/looks_server.ts`); a server that was started before this file existed has to be started again. Without it *Copy JSON* gives the text for `src/render/post/tuned.json`.
* **Weather** (`weather.ts`): wind, rain and storm ([weather.md](weather.md)). Wind and rain have two styles, *Old* and *New* (the default); the storm is *None* or *Storm*.
  * While this page is open the air moves although the game stands still, beside the free camera too. On the other pages, and with F10 closed, a stopped game stands still as before.
  * *Ready-made wind*: Now, Breeze, Windy, Gale. *One gust now*: a strong one, it arrives in about a second.
  * *Ready-made rain*: Now, Drizzle, Rain, Heavy, Pouring, Cloudburst. On a dry stage they also turn on *Here and now*, so that it rains there; the light stays that of the stage. *Look at one part* shows one layer of the rain alone, until the page is closed.
  * *Ready-made weather* on the tab *Storm*: Now, Thunderstorm. It sets wind, rain and storm together, on dry stages too. *One flash now*: its thunder follows after some seconds, as far as it is away. Sliders for the clouds, the far rain, the gap at the horizon, flashes, thunder and leaves. *White spray over the road*: *None* or *Faint*, and how much of it. What the gusts do to the water itself is on the tab *Wind*, *Water on the ground*.
  * The tab *Parts* switches single effects of the new rain and of the wind on the water off and on, to find out which one makes what one sees. It works with the weather *Thunderstorm* of the menu, too, and stays while you drive. Never saved: *Reset Parts* or a reload brings all of them back.
  * Hold F9 (or the button): the old wind and the old rain at the same place and moment; let go: the new ones. The storm goes away and comes back with them.
  * *Save to game* writes `src/render/weather/tuned.json`. **Every player gets what is saved with the next build**, also the old style. The same goes for the storm: it then stands above every rain. A word `wind=`, `downpour=` or `storm=` in the address wins over the page; then its rows are grey.
  * The dev server has to be started again once after this page has come into the project.

A new page is one more call of `page(…)` in `effects.ts` or `weather.ts`; a new setting with a line in `ROWS` appears in *Quality* by itself.

## The free camera

F8 takes the camera out of the car, at any moment: menu, drive, pause, results, replay. Only an online race does not wait, so there it is refused. The game stands still and goes on exactly where it was with F8 or Esc.

* Mouse to look, W A S D or the arrows to fly, Q and E down and up, Shift faster (39 m/s), Space slower (1.2 m/s), wheel to zoom. T looks down from above, Home goes back to the beginning, L switches the lamps, P saves the picture as a PNG without the guide, H hides the guide.
* The guide shows the place on the road, *Granlia s 267.1 d 2.1*. That is enough to tell somebody where something is wrong: `?stage=granlia&s=267` puts the car there.
* No time passes in the world (`dt` = 0), so rain and spray hang in the air and there is no motion blur. Only the exposure goes on (`FrameInput.eye`), because the camera comes into other light. The plane of the mirror in the road follows the camera (`view.s`), not the car.

## Good to know

* `SHUTTER` keeps the blur of the film per second of movement: 1/60 s in the car, 1/100 s outside, × setting, × slow motion.
* Lens: 66° at 16 : 9 as in the film. The height stays, wide windows show more on both sides (up to 113°), tall ones more above and below.
* Outside, the colours go from the shot in the air to the last shot of the film with the second sun; the exposure follows the metered light on one curve, for up to 4 stops.
* Runs of the computer and of tests never count: `game.counts = false`, nothing is read from or written to the best times.
* A new part of the picture is a class that is a `Piece` (`src/render/parts.ts`) and one line in `PARTS`: `load(loader)` for what all stages share, `stage(q, loader)` for what belongs to one, `attach()` hooks it into the renderer, `bare()` is what it shows on a stage without its data. While loading: `…PipelineAsync` or `Pipes.ahead()`, pictures through `textures.file()`, several shader texts with `flow.alone()`.
