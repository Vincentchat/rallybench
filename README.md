# Open Rally

**An open arcade rally game: wet forest roads, a cup, races against the clock, and stages that anyone can make by asking Claude.** Where it is going: [PLAN.md](PLAN.md).

It grew out of [RallyBench: Trollvei 84](https://github.com/matthewthedude/rallybench) by [Matthew Abides](https://x.com/matthewabides), one stage in the browser; [CREDITS.md](CREDITS.md) says what was changed.

![From the seat beside the driver: helmet, hands on the wheel, the wiper on its way, puddles on a road through an autumn forest](docs/pictures/cockpit.jpg)

[The original to play](https://rallybenchbymatthewabides.xyz) · [The film it comes from](https://github.com/matthewthedude/rallybench-film) · [How it works](#how-it-works)

## Run it yourself

```sh
npm install
npm run dev        # http://localhost:5199
npm run release    # -> dist/, the game as players get it: plain files for any web server, also in a sub-folder
```

`npm run dev` and `npm run build` contain the tools as well: the F10 menu with the other cars and with sliders for the picture, the free camera on F8, and addresses for tests. `"release": true` in `build-settings.json` switches them off everywhere, and `npm run release` always does. More in [docs/app.md](docs/app.md#release).

Node 22.18 or newer. The finished data lie in `public/assets`, so neither Blender nor the film is needed. The server has two parts, the [board of times](docs/scores.md) (`functions/`) and the rooms of the [race for two](docs/race.md) (`tools/rooms.ts`), and without them the game runs just the same. `npm run dev` brings both along, on your computer only. How to put it online: [docs/hosting.md](docs/hosting.md).

Two addresses to play with: [`/?film=150`](http://localhost:5199/?film=150) shows frame 150 of the film as the game draws it, [`/?auto=1`](http://localhost:5199/?auto=1) lets the computer drive. More in [docs/app.md](docs/app.md).

## How it was made

RallyBench was made by Claude Opus, Anthropic's AI model, working in Claude Code and directed by [Matthew Abides](https://x.com/matthewabides): the film, the renderer, the physics, the sound. The menus, races, cups and the stage builder came later, for Open Rally. There is no game engine behind it.

It began as a film: 45 seconds, modelled in Blender by scripts and rendered with Cycles, about five seconds for one picture on a desktop with a fast graphics card. This is the same car, the same driver, the same 494,000 plants and the same rain, only that every picture now has 16 milliseconds and that you hold the wheel. Scripts and scenes of the film: [rallybench-film](https://github.com/matthewthedude/rallybench-film).

## Licence

Code: [MIT](LICENSE). Models, textures, sound data and pictures: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Scans of bark, stone and forest floor and the sky come from [Poly Haven](https://polyhaven.com) and are free for everybody (CC0): thank you! Everything that comes from others is listed in [CREDITS.md](CREDITS.md).
VARG, KESTREL, NORDLYS and all other brands on the car, the names on its windows and the road itself are invented.

## What to expect

| | |
| --- | --- |
| ![Behind the car, spray from the wheels, the forest rushes past](docs/pictures/chase.jpg) | ![The car on the wet road: white, blue and red, number 84](docs/pictures/car.jpg) |
| ![The last part of the stage: driving into the low sun through mist](docs/pictures/evening.jpg) | ![The same place from the seat, the sun in the drops on the windscreen](docs/pictures/sun.jpg) |

*Pictures of the running game, nothing is retouched.*

Three stages in the same forest: a fast one, one [up the mountain through eight hairpins](docs/climb.md) and a long one down again, out of the evening sun into the rain; that one also [by day](docs/light.md). One car. [One small file makes another stage](docs/stages.md). A cup over all of them, single races and time attack: the rivals start one after the other and the clock decides, as in a real rally, so they are times and not yet cars on the road. A [race for two](docs/race.md) over the network works too, side by side on a wider road and with contact if both want it; so far only an address leads to it, the menu follows. There is a board with the best times of the world, and you can watch your run again from outside. The first visit loads about 220 MB, every other stage some 50 MB more when it is chosen; after that the browser has everything. The menu is there at once and the forest loads behind it. The pictures are unpacked at the first visit and kept that way (about 670 MB on your disk, in the browser's own folder for this page), so later visits start faster. The first start asks for a name.

## What you need

| | |
| --- | --- |
| **A computer** | with a keyboard or a gamepad. Phones and tablets only get a page that says so |
| **Chrome, Edge** 113 or newer | Windows, macOS, ChromeOS. Linux from 144 (Intel) and 147 (NVIDIA, Wayland) |
| **Safari** 26 | macOS 26 |
| **Firefox** 141 (Windows), 147 (Mac with Apple chip) | |
| **Graphics** | The game measures the machine and chooses the size of the picture; *Settings* shows what it took. Made on an Apple M4 Pro and a desktop with a fast graphics card, hardly tried on weaker ones: tell us |

A laptop with two graphics units may give the browser the slow one. If the picture stutters on Windows: *Settings → System → Display → Graphics*, add the browser, choose *High performance*.

## Controls

| | Keyboard | Gamepad |
| --- | --- | --- |
| Throttle | `↑` or `W` | right trigger |
| Brake, reverse | `↓` or `S` | left trigger |
| Steer | `←` `→` or `A` `D` | left stick |
| Handbrake | `Space` | A |
| Nitro, exit boost (only with those cars, see F10) | `X` | click of the left stick |
| Gear up, down | `E` `Q` | bumpers |
| Back to the road (costs 5 s) | `R` | Y |
| Camera | `C` | X |
| Look back | `V` | B |
| Look around, zoom | drag with any mouse button, or `4` `6` `8` `2` of the number pad; wheel; from outside all the way round the car | right stick |
| Lights of the car (off until you want them) | `L` | |
| Instruments, full screen | `H`, `F` | |
| Pause, restart | `Esc`, `Enter` | Menu, View |

An online race does not wait: there `Esc` only opens the menu over it, and there is no restart.

Every key for driving can be changed: *Settings → Controls → Keyboard*. In the menus `Q` and `E` (LB, RB) change the tab and `R` (Y) resets one.

**GameCube controller** on a USB adapter: `A` or `R` throttle, `B` or `L` brake (`R` and `L` by degrees), `X` handbrake, `Y` nitro and exit boost where the car has them, D-pad `→` / `←` gear up / down with the manual gearbox, `Z` camera, D-pad `↓` back to the road, `↑` restart, `Start` pause, C-stick look around and back. In the menus `A` chooses and `B` goes back.

**Gamepad settings** (*Settings → Controls → Gamepad*): how far the stick has to go for full lock (65 % for a GameCube controller, whose stick ends early; 100 % for others), its dead zone, how fast it steers, and which button does what; throttle and brake may have two buttons each. On a GameCube controller every button has a job as delivered; looking back has none, and gets one when you choose it. *Steering speed* is there with the normal car and in the simulation only. It is "at once" at first: the front wheels follow the thumb, about .12 s to full lock at speed. With a number the game turns a steering wheel for you, that many degrees per second; 700°/s are quick hands and take about twice as long. It works for the stick only, and the best times stay the same. Stored in this browser. Above the speed ten bars each show how far you press throttle and brake, in per cent; *Settings → Game → Pedals* hides them.

### The car, and the others in F10

**Arcade** is what everybody drives: 480 hp, a lot of grip, and a car whose weight you feel. Brake into the bend: the weight goes on the front wheels and it turns in sooner and holds more. Let go, throttle: the driven wheels dig in and pull it out. The bar at the bottom shows both. Too fast runs wide, and the grass makes the tyres dirty. Easy to drive, and driving well is faster than any trick. → [arcade](docs/arcade.md)

Four more ways to drive are for trying things out. `F10` chooses them, in the menu or in the middle of a stage, which then begins again. They last until the page is loaded again, and a release does not have them.

**Arcade + exit boost**: speed that the brakes took comes back as a push out of the bend when you press the nitro button.

**Ultra arcade**: slam the brake and steer, and the car drifts. The stick sets the angle, the throttle keeps the speed, and it cannot spin. Drifts, jumps and trees passed closely fill the nitro (`X`, `Y` on a GameCube controller, or the handbrake button). Points for everything. → [Ultra arcade](docs/ultra.md)

**Normal**: a real rally car, with a hand that helps to catch a slide. How much it helps is in F10, too (*Assist*).

**Simulation**: another car and nobody who helps. 500 N m and 367 hp, 185 km/h, firmer springs, the grip of the normal car. The stick sets the angle of the front wheels, less of it the faster you go; let it go and they centre by themselves. There is no ABS: a locked wheel does not steer, so squeeze the trigger, or brake first and turn afterwards. A key or `B` brakes firmly, just short of locking on a straight. The car can stay on its side.

Each of the five has best times, a ghost and a world table of its own.

*Three hints.* Brake late, and into the bend. For the hairpin: brake, turn in, one short pull at the handbrake, throttle. The dark water beside the line is deeper than it looks.

### Steering wheel

From the main menu or pause screen, open **Settings → Controls → Wheel**. Press a wheel button to make it visible to the browser. Pick the device, then follow the prompts. Hold each position and press Enter or click Capture. Use the steering range you want to drive with. The paddles and handbrake are optional. Switch Gearbox to Manual (Settings, Game) for paddle shifts.

Check the live bars before saving. Center the wheel and release the pedals before starting or resuming. Disconnecting an active wheel pauses the stage. Calibration stays in this browser until you replace it or choose Forget wheel.

The browser needs to expose steering and pedals on one Gamepad device. Separate pedal axes, opposite halves of a shared axis and analog buttons are supported. A shared axis cannot report braking and throttle together. There is no motor or force feedback output to the wheel.

## How it works

**A picture in two layers.** In a cockpit the world rushes past while the cabin stands still, and no single anti-aliasing or motion blur can do both. So the world behind the windows gets its own, smaller picture with its own history and shutter; cabin, driver and bonnet come over it in full size. Then lens, halation, film curve and grain, all with the numbers of the film's grade. → [ARCHITECTURE](docs/ARCHITECTURE.md)

**The light is baked where it can be and live where it must.** Cycles computed how the sky shines through the wood, with every one of the 494,000 plants in place, into a volume along the road. The cabin is lit through its windows only: for each of 24 directions Cycles baked what a light from there does to every spot inside, all bounces included, and while you drive a small live picture of the surroundings says how bright each direction is right now. That is why the light flickers over the driver's sleeve when trees go past. → [light](docs/light.md), [sun](docs/sun.md)

**Every leaf is geometry.** 80 plants of the film were taken apart into leaves, needles and twigs and rebuilt in three to five levels that cover the same area and have the same colour at every height. Farther away stand pictures of them. The graphics card decides which of them are seen. → [vegetation](docs/vegetation.md)

**Water.** Drops on the windscreen run, merge, are blown up the glass by the wind and wiped away, in a simulation on the graphics card; the picture of the road breaks in them. The road mirrors the wood by its wetness, puddles carry rings, and wheels throw the water that really lies under them. → [road](docs/road.md), [spray](docs/fx.md), [mirrors](docs/probes.md)

**Driving.** One rigid body, four wheels, 480 steps per second: tyre forces over the combined slip, water that lifts the tyre, turbo, three locking differentials. Weight and slides were tuned with rally games in mind and for fingers on a keyboard. On top of it lies the [arcade mode](docs/arcade.md) that rewards good driving; a normal car, a simulation and [one that drifts](docs/ultra.md) with the brake to the floor share the same physics. The computer needs just under a minute for the stage. → [physics](docs/physics.md)

**Two cars.** In the race every computer drives the car of its own player, so it answers at once. The other one arrives as numbers that are some hundredths of a second old, and because the physics is the same to the last bit everywhere, it is driven on from there to the present moment. That is why you can lean on your friend's door at 100 km/h. Before the start the two of you choose whether that is allowed; otherwise the connection decides, and when it is too slow the cars pass through each other. → [race](docs/race.md)

**The car is not a recording.** Five cylinders fire one after the other, gears whine, stones hit the floor: the sound is computed while you drive, on 3 % of one processor core. Only crashes and backfires are cut from recordings from Freesound, 229 pieces. → [audio](docs/audio.md), [sources](docs/sounds.md)

**The letters** of instruments and signs were drawn by a program for this game. → [ui](docs/ui.md)

## Where is what

| Folder | |
| --- | --- |
| `src/app` | start, loading, loop, control of the picture size |
| `src/render`, `src/core` | WebGPU: passes, shaders (`wgsl/`), textures, packed data |
| `src/rain`, `src/fx` | windscreen, wiper; spray, mud, smoke |
| `src/physics`, `src/game` | car, tyres, computer driver; clock, replay, cameras, the race for two |
| `src/net` | board of times, how many are online, the connection of a race; the search for an opponent and voice chat, not in the menus yet |
| `src/audio` | the synthesiser |
| `src/ui` | menus, instruments, results |
| `src/world` | the road as numbers |
| `functions` | the board of times (Cloudflare Pages) |
| `stages` | the recipes of the stages, one small file each |
| `pipeline` | turns the film scene into `public/assets`; `pipeline/builder` turns the recipes into stages |
| `test` | one small page per part: `/test/road.html`, `/test/rain.html`, …; without a browser `node test/physics.test.ts`, `simulation.test.ts`, `arcade.test.ts`, `ultra.test.ts`, `made.test.ts` (every stage of the builder), `climb.test.ts`, `cells.test.ts`, `gamecube.test.ts`, `track.test.ts`, `stages.test.ts`, `flow.test.ts` (loading), `scores.test.ts`, `race.test.ts` (rivals, cups, keys), `duel.test.ts` (the race for two), `pace.test.ts` (sharpness), `body.test.ts` (the driver's right hand), `wheel.test.ts`, `online.test.ts` (people online), `rooms.test.ts`, `voice.test.ts`, `leaks.test.ts` and `steam.test.ts` (steam of a broken engine), `bangs.test.ts` (backfires), `moments.test.ts` (nothing leaps from one picture to the next) |
| `tools` | pictures, measurements, a robot that plays, the check before a release |

TypeScript and WGSL. The only package inside the game is [meshoptimizer](https://github.com/zeux/meshoptimizer) (it unpacks the triangles).

## From the film to the game

Every file in `public/assets` is made by a script in `pipeline/` from the scene of the film: Blender and Cycles bake the light, Python and C++ reduce the shapes, [docs/ASSETS.md](docs/ASSETS.md) describes each format. To run them you need the [film project](https://github.com/matthewthedude/rallybench-film), Blender 5.2, a graphics card with 12 GB, and two folders:

```sh
export FILM_DIR=/path/to/the/film  BUILD_DIR=/path/for/intermediate/files     # about 20 GB
blender -b --factory-startup --python pipeline/light/bake_ground.py -- …      # each document ends with its commands
```

`tools/compare.py` puts a frame of the film beside the same frame of the game and writes the difference in numbers. It was the yardstick for the whole work.

## Your data

The game has no cookies and no analytics, and alone it loads nothing from other servers. Your settings and your best run stay in your browser. While the page can be seen it says so to the server every half minute, with a random number made up for this one visit, so that the menu can show how many are online. The server forgets it after a minute and writes nothing down. Your best runs go to the world table together with your name, unless you switch *World times* off in the settings.
An online race goes straight from browser to browser where that is possible. So **the two of you learn each other's internet address**, as in every direct connection, also when you do not know each other, and a server of Cloudflare (`stun.cloudflare.com`) is asked under which address you are seen from outside. Send the link only to people you trust. Our server brings the two together, tells each the name of the other one, hands on what they say if there is no direct way, and keeps nothing. Races are not written down anywhere.

When you reach the finish, your best run goes to the board of times, which everybody can read. The server keeps the **nickname** you typed, the **time** with splits, penalties, top speed, gearbox and steering help, the **day**, for the best hundred also a **recording of wheel and pedals** (it proves the time), and a **random number** that your browser made up, so that your next run replaces the last one. Your internet address is not stored: a one-way number made of it and a secret counts how much one address sends, and is deleted soon after the hour. Nothing says who you are, so better do not take your real name. Menu, *Driver*, "Remove my times from the world table" deletes all of it.
