# Interface

`src/ui/`: menus, loading page, settings, instruments, pause, results, error pages, the pages of an [online race](#online-races), the page for phones and the display on the steering wheel. DOM + CSS on top of the canvas, no framework, nothing from the network except the table of the world ([scores.md](scores.md)) and the number of people online ([below](#how-many-are-online)). The pictures of the menus are 1.3 MB in `public/assets/ui/menu`.

## Use

```ts
import { UI, DashDisplay, loadSettings } from './ui';
const ui = new UI(document.body, loadSettings(), stage, { start, restart, resume, menu, replay, settings, fullscreen, stage, board, par }, { test });   // test: nobody plays, see below
ui.setTrack(x, y, z, length);                  // centre line of the stage in metres, any number of samples: all maps are drawn from it
ui.loading(.4, 'Forest', '48 of 190 MB');      // the third argument is optional
ui.ready();                                    // the stage can be seen: its photo fades out, and whoever waits for the start may drive
ui.setStage(other);                            // another stage: its photo, name and map; then setTrack, loading, ready again
ui.sorry('Trollkleiva did not arrive.');       // a line at the edge of the menu for nine seconds
// every frame
game.input.enabled = !ui.modal; ui.update(game.hud, game.playRate);      // ui.opaque = a menu picture covers everything, the game need not be drawn
if (dash.draw(car, hud)) upload(dash.canvas);
```

* `start(sky)` begins the drive with this weather; `stage(q)` asks for another stage, the interface shows it already; `board(q, driving)` says which table of the world belongs to a stage and a car; `par(driving)` is what the computer driver needs on the present stage, the rivals are measured by it (`src/game/race.ts`).
* The menu can be used at once, before `ready()` and before there is a `hud`. A race is chosen first and only then its stage is loaded: meanwhile there is the loading page with the map, and the drive begins by itself; *back* leads to the menu again.
* The pages follow `hud.phase`. `ui.modal` = a page is open: the interface reads keyboard, mouse and gamepad itself, keeps the keys away from the game, and also the release of a key that closed a page.
* After the finish the instruments stand still for 1.6 s, as long as the game shows the car from inside; then the results come, over the running game. Back from the replay they come at once.
* The second argument of `update()` only names the speed of the replay (`4×`, `Slow motion`, `Held`).
* `F` (full screen) is handled here, in every phase. The keys for driving are in `src/game/keys.ts` and can be changed under Settings, Controls.
* `ui.setSettings(s)`: settings that were changed somewhere else. The interface stores its own changes (`localStorage`: `openrally.plan` (rivals, level, time and weather, stage of the race pages; the time attack keeps its own time and weather there, `attackLight` and `attackSky`), `openrally.mods` (stages that are switched off), `trollvei84.keys`, `trollvei84.settings`, `trollvei84.times`, `trollvei84.times.sim`, `trollvei84.times.arcade3`, `trollvei84.times.arcade3b` (with the exit boost), `trollvei84.times.arcade` (Ultra arcade), `trollvei84.driver`, `trollvei84.world`) and reports them through `settings(s)`. Graphics and sharpness are stored only after somebody has chosen them; until then they follow from the measurement at the start.
* `ui.unsupported(reason)`, `ui.deviceLost(reason)`, `ui.fatal(title, text)` end everything with a page. `ui.slowGpu(name)`: menu and pause say how to give the browser the faster graphics card.
* `hud: false` hides all instruments, also the start clock; the time at the finish and the results still come. `pedals: false` hides only throttle and brake above the revs. They show what the person presses (`hud.throttle`, `hud.brake`), before the steering help or the gearbox changes anything; after the finish and in a demo what the computer presses.
* Runs of the computer (`result.driver`) get into no list. With `test: true`, or in a browser that is steered by a program, nobody is asked for a name and nothing is sent. The same goes for sending when *World times* is off (`settings.share`).
* Penalties are explained when `hud.penalties` grows: "Back on the road" when the car stands, "Corner cut" below the clock when it drives on.
* `result.time` contains the penalties, `hud.time` and `splits[].time` do not.

## A race on the road

*Single race* is driven together with its rivals, on the wide variant of the stage ([stage.md](stage.md)). `start(sky, against)` says who drives against us (`Versus`: names, level, seed), null for somebody alone; the rules stand in `src/game/field.ts`, what the computer drivers have in mind in `bot.ts`.

* Below the clock: the place and the gap to the next car (`place.ts`). On the map every rival is a light dot.
* The result comes as soon as the own car is there. Rivals who still drive are filled in when they arrive; the list says *on the way* until then.
* No best time, no ghost, nothing for the world table: these belong to the time attack alone, on the narrow road. Its boxes *Time* and *Weather* change only what one sees and hears, so all its times stand in one table.
* *Again* starts another race with the same rivals. The replay shows all cars.

## Online races

*Online* in the menu has three tiles: *Create room*, *Join with a code* and *World times*. Where no server knows rooms the first two are dark and a line says why. An address with `?race=CODE` leads into the room directly ([race.md](race.md)): then `new UI(…, { room })` gets it from the beginning, else `ui.join(room)` puts its page where the main menu was, and `ui.join(null)` leads back. `RoomDesk` (`menus/room.ts`) is all that it knows of the race: the eight seats with names and how far each one is, the table of the race, and what can be asked for (`ready`, `choose`, `lobby`, `back`, `leave`). `src/app/room.ts` answers it.

| Page | |
| --- | --- |
| code | six boxes, the same field as for the name (`letters.ts`, `Kind`): only signs that a code can have, also with the wheel of a gamepad. A whole link can be pasted |
| room | instead of the main menu, over the live stage. Left what has to be done now and a list of up to eight drivers with number, name and state, bots among them; right stage, time, weather, contact, bots, their level and the code. Only the host has arrows there. *Leave*, *Settings*, *Copy link*, *Ready*. The first *Ready* asks for a name |
| drive | as against bots: place, gap to the one in front and to the one behind, lap, everybody on the map (`place.ts`). As soon as the first one is at the finish, a line below that counts the seconds that are left (`hud.race.left`); a split then stands one line lower, in a window that is higher than wide beside it. When the referee cannot be heard "No signal" stands there |
| `Esc` | *Still racing*, with the place and how far it is to the finish: the small menu in the middle, but the race does not wait, so the instruments stay |
| result | the place behind the name of the stage, everybody with his time; those who still drive are "on the way" and get theirs while one looks. *Again* tells the others; when all who are there have said yes it starts |

Own things are yellow. An online race never gets into the best times and is not sent to the world table. Contact is *On* or *Off*, bots are *None* to 7 (as many as there are empty seats): the host chooses both in the room.

The original has more pages for this in its own look: the search for an opponent with the lights of all drivers on a big map, and voice chat. What they need below the surface is here and tested (`src/net/seek.ts`, `src/net/voice.ts`, `src/audio/radio.ts`), but nothing on the screen leads to it yet.

## How many are online

The main menu and the page Online say how many have the game open right now. `src/net/online.ts` tells the server every 30 s that this page can still be seen and gets the number back; a page that is hidden or closed says goodbye, and after 75 s without a sign the server forgets it. What is sent is a random number of this one visit, nothing else. `tools/online.ts` counts, in memory: in `npm run dev`, `npm run preview` and `tools/serve.ts`, not at Cloudflare Pages. Without an answer there is no line, and after a 404 nobody asks again. Tests and browsers that are steered by a program are not counted. Test: `node test/online.test.ts`.

## The first start, and phones

* The first start of a race asks for a name (2 to 16 Latin letters or figures, an empty field takes "Driver 4821"). It is never asked again; the name can be changed under Settings, Game.
* On the form all letters go into the name, none reaches the game. A gamepad turns a wheel of letters: up and down, A next, X delete, B done.
* `index.html` asks `device.ts` first: phones and tablets get `handheld.ts` (30 kB with the letters, 97 kB for the picture) and nothing of the game. Laptops with a touch screen, Chromebooks and Macs get the game; `?pc=1` does it everywhere. Browsers without `navigator.gpu` get `nogpu.ts`: the interface with the page of `ui.unsupported()`, without the game, whose modules cannot even be loaded there.

## Files

| File | Content |
| --- | --- |
| `ui.ts` | class `UI`: which page is open, keyboard, gamepad, scale, the race that is under way |
| `menus/kit.ts` | the building blocks of all menus: page, tile, box, row, slider, switch, tabs, icons; where the arrow keys lead |
| `menus/race.ts` | main menu, rally cup, single race, time attack |
| `menus/more.ts` | garage, online, mods, credits |
| `menus/settings.ts`, `settings.ts` | the settings page; its rows as data, what is stored, valid ranges |
| `gamepad.ts`, `wheel.ts` | setting up a gamepad and a steering wheel |
| `menus/end.ts` | pause and results |
| `menus/room.ts` | online races: the room, the menu during the race, the result |
| `menus/plan.ts` | what was chosen on the race pages, stages that are switched off |
| `menus/menu.css`, `menus/face.css`, `fonts/` | all styles of the menus; Poppins, cut down by `tools/font.mjs` |
| `entry.ts`, `letters.ts`, `driver.ts` | the name of the driver |
| `times.ts`, `results.ts` | place in the world table; best times of this computer |
| `stages.ts`, `roads.ts` | picture and road of a stage (`roads.ts` is written by the stage builder) |
| `handheld.ts`, `handheld.css`, `device.ts` | the page for phones and tablets, and who gets it |
| `nogpu.ts` | the page for browsers without WebGPU. On Linux it names the graphics cards for which Chrome switches WebGPU on by itself, and the two addresses for all others |
| `pages.ts`, `widgets.ts` | loading page and error pages; key caps and gamepad buttons |
| `hud.ts`, `digits.ts`, `clock.ts` | instruments, rolling figures, start clock |
| `arcade.ts`, `arcade.css` | grip of brake and throttle, exit boost of the [arcade mode](arcade.md) |
| `ultra.ts`, `ultra.css` | tank, drift and points of [Ultra arcade](ultra.md) |
| `map.ts` | drawing of the stage, finds the corners in the centre line; start, finish and splits come from `src/game/stage.ts` |
| `drawings.ts` | arrows and boards |
| `dash.ts`, `dashfont.ts` | display on the steering wheel |
| `ui.css`, `typeface.css` | instruments, loading page, errors; their letters |
| `build/` | scripts that made the letters and the still (below) |

## Design

* **Menus: The Big Word** ([mockups](mockups/menus/README.md)). Photo tiles on one grid, one gigantic word behind the car. The big word is part of a picture, every other text is real. Four text sizes (60, 28, 23, 18 of 1080), the same everywhere; title, icons and button hints stand in the same place on every page.
* Yellow means chosen, or the main action. White means that the cursor is there.
* Generated pictures stand behind the menus only. Settings, pause and results show the running game: a picture cannot show what a setting changes, and the finish belongs to the race that was driven.
* What does not exist yet is not shown as if it did: an empty place says what will stand there.
* The picture stays free: instruments sit in the corners and along the upper edge, where the cockpit has its roof. The pace note waits until the start clock is gone. Texts on the picture have a tight dark shadow instead of a box, checked on the brightest frames of the film.
* `1rem` = 100 px of a layout of 1920 x 1080, in steps of 1/24, so that lines and figures stay sharp in the usual windows. A window is never less than 18rem wide: below 900 px, half of a laptop's screen for example, everything gets smaller instead of lying on something else. Classes for other shapes: `low` (a small laptop with the bars of its browser) and `short` (lower still), `slim` and `tight` (less wide), `narrow` (upright like a phone: paper above, list below).
* The hints name keys or gamepad buttons, whichever was used last (`data-input` on `.ui`). There are no touch controls.
* `prefers-reduced-motion` switches the animations of the pages off.

## A new page or row

* **A setting** is a field in `Settings` (`src/types.ts`) and one line in `ROWS` (`src/ui/settings.ts`) with tab, group, name and help. The page draws itself from that, stores it and can reset it. A field without a line is neither stored nor read: `driving`, `exitBoost` and `steeringHelp` belong to the F10 menu and are back at their defaults after a reload. Rows of the controls that mean nothing to the present car (nitro, steering speed) are left out (`hasNitro`, `hasHands` in `src/types.ts`).
* **A part of the picture** (`kind: 'level'`) has the five levels and follows Graphics until somebody chooses something else (`null` in `Settings` = as Graphics says; then the page shows *Custom*). With `on` it has a switch in front as well: Enter switches, left and right choose the level. A level says how fine, a switch says whether. Only Low leaves something out by itself, contact shadows and ambient occlusion; matters of taste (glare, flare, fringes, vignette, grain, motion blur) are never touched by a level.
* **Resolution** is Native (the default) or smaller, never larger than the window; to the right it gets more. **Render scale** goes from 50 to 200 %, 100 % is the default. There is no *Auto* any more (26 December 2026): the game never makes the picture coarser by itself. Settings from before are taken over: *Auto* becomes 100 %, and 2560, the old default, becomes Native. The line at the bottom says how many pixels that is.
* **A page** is a function that returns a `Menu`:

```ts
export function jukebox(d: Desk): Page {
  const m = new Menu(d, 'jukebox', { title: 'Jukebox', art: 'calm' }); m.icons();
  m.main.append(tiles('body', m.spot(tile('Rain', art('tile-paint')), { ok: () => play('rain') })), bar(m.box('Loop', pick([[true, 'On'], [false, 'Off']], () => loop, v => { loop = v; })), m.spot(go('Play'), { ok: start })));
  m.tips(); return m;
}
```

`d.open(jukebox(d))` shows it. `m.spot()` makes a place that can be chosen; the way of the arrow keys and the gamepad follows from where it stands on the screen. The mouse chooses with a click only: there is no hover anywhere in the menus. Its styles go under `.menu`, because the instruments use some of the same short names.
* **A cup** is one line in `src/world/cups.ts`. A new stage stands on all race pages by itself.
* **A picture** for the menus: `tools/mockup.mjs` draws it, `tools/menu_art.py` makes the small file.

## Speed

`update()` writes only what has changed: figures are strips that are moved with `transform`, texts are text nodes. Mean 0.003 ms, at most 0.4 ms. During a drive the browser needs about 0.05 ms per frame for style and layout.

## Dash display

A canvas of 1024 x 518 = the visible opening of the bezel, 88 x 44.5 mm. The renderer uses it as emission: sRGB to linear, times `DASH_EMISSION` (1.3, film units). Positions, sizes, colours and characters come from the film's `steering_wheel.py`; laid over a render of the wheel they coincide.

* While driving it shows what the film shows: gear, water and oil temperature. At the start line the two fields show revs and boost, after a split and at the finish time and difference.
* The car has no thermometers: the temperatures follow load and speed with some delay around the 89 and 103 °C of the film.
* The film has no rev bar, speed or oil pressure on this screen, so neither has the game. Revs are shown by the ten lamps above it, which are part of the car model: `ledColor(i)` and `ledsOn(rpm)` give the film's values.
* `draw()` returns true at most 30 times a second, while driving only when the gear or a temperature changes.

## How the assets are made

```
export FILM_DIR=... BUILD_DIR=...              # film project, folder for intermediate files; needs numpy and pillow with AVIF
blender -b --factory-startup --python src/ui/build/dash_outlines.py                          # characters and layout of the display -> BUILD_DIR/ui/dash_outlines.json
python src/ui/build/dash_font.py $BUILD_DIR/ui/dash_outlines.json src/ui/dashfont.ts
python src/ui/build/typeface.py src/ui/typeface.css [folder for .ttf files]                  # draws, spaces, kerns and embeds the typeface; no input
python src/ui/build/still.py FRAME.png public/assets/ui/still.avif 50                        # a graded frame of the film, 1920 x 1080
```

* The typeface "Trollvei" (500 and 700) is drawn by program for this game: straight lines and arcs with one pen in the manner of road signs, all figures equally wide. `glyphs.py` holds the letters, `outline.py` the geometry, `typeface.py` writes TrueType without other libraries.
* The characters of the dash are outlines of Blender's built-in font (`Bfont Regular`), which the film's scene uses. Blender's list of third-party licences does not name this font separately.

## Test

* `test/ui.html?screen=menu` shows every page with invented data, without the game; the parameters are listed in the file. `&bg=` puts any picture behind it. It keeps its data in the session storage, away from the best times of the game.
* `node test/ui_keys.ts [folder for pictures]` goes through all pages with the keyboard only, then with a pretended gamepad and with the mouse, and checks 167 steps: a whole cup, settings, keys, the name, world times. `BASE=http://localhost:5212` in front: another dev server. Both need the dev server.
* `node test/race.test.ts`: rivals, places, cups and the keys that can be changed, without a browser.
* `node tools/duel.mjs`: a whole online race between two to eight real pages, with pictures, see [race.md](race.md#tests).
* `node test/scores.test.ts`: the leaderboard, without a browser.
