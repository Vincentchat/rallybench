# Open Rally: the global plan

Working title. RallyBench is the base; we bring in only what we need, in small pieces.

## What we are making

- An **arcade** rally game: easy to pick up, hard to master.
- **Open**: anyone can add a stage, a car or a game mode by asking their Claude.
- **Steam first.** A simpler phone version may follow.
- Solo, against bots, and online.

## Rules we keep

1. **Light.** No engine, no big shared framework. A new library needs a good reason.
2. **Baked.** Light and stages are computed ahead of time. A rebuild has to stay a matter of minutes.
3. **Data before code.** Stages, cars, cups and modes are small files. The game never knows one of them by its name.
4. **One command, one check.** Whatever a file describes is built by one command and tested by one command. That is what makes it easy for a Claude, ours or a modder's.
5. **Same input, same result.** The physics stays exact, because ghosts, the world table and online play depend on it.

## Order of work

| # | Step | Done when | State |
| --- | --- | --- | --- |
| 1 | **Stage builder** | one file and one command make a stage | done |
| 2 | **Settings and menu** | the layout below, five graphics levels | done |
| 3 | **Light sets** | a race can pick clear day, overcast, dusk or night | clear day works on Granlia and Elgring |
| 4 | **Open Rally identity** | new name, Matthew in the credits, arcade by default | done, the final name is still open |
| 5 | **Modes and bots** | time attack, single race, cup; bots in levels | done: up to seven bots on the road, with contact, in Single race and in the cup, and a rallycross circuit ([night log](docs/night-log.md)); open: how they feel to a person |
| 6 | **Cars as mods** | a second car, made with a documented path | |
| 7 | **Online** | live races for two, then up to eight, from our menus | done on this PC: rooms for eight with a referee and bots, from the menu and in the release; open: a rented server, and a race between two homes |
| 8 | **Steam** | Windows app, achievements, Workshop for mods | |
| 9 | **Phone** | a light version, if step 8 goes well | |

### 1. Stage builder

A file in `stages/` says what the stage is: its bends, slopes, clearings, weather. `npm run stage NAME` makes everything else: ground, road, forest, signs, light, replay cameras, map and photo. A computer driver then drives it. See [docs/stages.md](docs/stages.md).

Proven twice: it makes stage 2 again byte for byte, and it made a third stage, `granlia` (2.2 km, downhill, evening sun into rain), in under four minutes. The page of stages now scrolls, so it can hold any number.

Known limits, to lift later:

- The road has to fit into 760 × 760 m and may be 3 km long.
- Every stage uses the forest and the tarmac of the first one. A new landscape needs new plants and ground.
- The evening sun always stands low in the west-north-west. Other suns come as light sets (step 3).

### 2. Settings and menu

**What the other two projects do better**

| | RallyBench today | It's Poo Time | Racer-Game |
| --- | --- | --- | --- |
| Settings | one list of 17 rows | 3 tabs: Controls, Graphics, Audio | 4 tabs: General, Controls, Video, Sound |
| Graphics | 4 levels and a pixel limit | level, resolution, full screen, render scale with the real pixel size | level, then one row per category, then effects; "Custom" once you change one |
| Keys | gamepad and wheel can be set, the keyboard cannot | keyboard and gamepad editors | keyboard and controller tabs, warns when a key is used twice |
| Help | one line per row | short and visual, with icons | a description per row |
| Safety | changes at once | changes at once | Apply, Back, Reset |
| Main menu | actions of one stage | by activity | by mode: Cup, Single Race, Time Attack |

**The look, chosen:** The Big Word ([all menus](docs/mockups/menus/README.md)). Photo tiles, a yellow strip for whatever is selected, one gigantic word behind the car. The pictures are made with the image tool; text, buttons and tables on top are real, in only four sizes that are the same in every menu. Pause is a simple centred menu over the frozen race. Results show the running game, not a picture.

**Built:** all menus work in the game with keyboard, gamepad and mouse ([docs/ui.md](docs/ui.md)). Cup, single race and time attack are playable: rivals are on the road, in four levels. Still open, because later steps bring them: day and night on every stage (3), more cars and paints (6), mods from a folder (6, 8), music and co-driver.

**What we take:** the few, clear tabs of It's Poo Time, and the way Racer-Game sorts graphics. Changes show at once, as today, and each tab has a Reset.

```
Main menu            Settings
  Play                 Game       help, gearbox, units, ghost, instruments, camera shake
    Rally cup          Controls   Keyboard | Gamepad | Wheel, every key can be changed
    Single race        Graphics   Level: Low, Medium, High, Very high, Ultra, Custom
    Time attack                     Display   full screen, resolution, render scale, show FPS
  Online                            Quality   forest, sun and shadows, reflections, rain, distance
  Garage                            Effects   motion blur, grain, light beams, field of view
  Mods                 Sound      Master, engine, road and rain, co-driver, music
  Settings
  Credits
```

The picture itself has a plan of its own, with contact shadows, 200 % render scale and five levels for every part already built: [docs/photoreal.md](docs/photoreal.md). What comes next: [docs/nature.md](docs/nature.md) (repairs, a summer theme, licences of models) and [docs/weather.md](docs/weather.md) (wind, rain, storm).

The help for the steering moved to F10 together with the normal car, the only one that has it.

How: `src/ui/settings.ts` already describes every row as data. Rows get a tab and a section, and the page draws itself from that. A mod can add rows in the same way.

### 3. Light sets

A set is a sky, a sun and the light they bake into a stage. Every stage has two that are used together: closed sky and evening. A set takes the place of the evening, so every weather goes with it ([docs/light.md](docs/light.md)).

**Clear day: done on Granlia and Elgring.** The sun script now takes a sun of any height. In Single race the box Time offers Evening and Day there. A storm is planned as a weather, not as a light set. It costs 8.1 MB per stage and a minute and a half of baking; a set is one entry in `src/world/lights.ts` and one word in the recipe.

**Open:** clear day on the other stages. The first stage comes from the film and not from the builder, so it needs a way of its own. Night: headlights already light the road and the trees; they throw no tree shadows yet.

Borrowed from Afterlight, as an idea only: every bake carries a fingerprint of what it was made from, so stale light is noticed. The builder does this from the start.

### 4. Open Rally identity

Name, title sign, icons, texts. Decided on 25 December 2026: the game becomes closed source ([what that needs](docs/nature.md#megascans)). What comes from Trollvei 84 stays MIT (code) and CC BY 4.0 (assets) all the same: the credits page and `CREDITS.md` keep "Trollvei 84 by @matthewabides", the link and a note of what we changed.

**Built:** everybody drives Arcade. The other four cars (Arcade with exit boost, Ultra arcade, Normal, Simulation) moved out of the garage into the F10 menu, for trying things out.

**The release switch**, as in It's Poo Time: `build-settings.json` says `"release": false` while we work. Set to `true`, or with `npm run release`, the game has no F10 menu, no other cars, no parameters in the address and nothing for tests ([docs/app.md](docs/app.md#release)).

### 5. Modes and bots

- Rules of races, cups and points come from Racer-Game (`race-rules`): modes as data.
- Bots use the driver we already have, with levels. One car costs about 0.07 ms per frame.
- The road is under 5 m wide, too little for two. The race for two brought the answer: a wide version of every stage (at least 6.6 m of tarmac), worked out while loading, without a new bake, and cars that really hit each other.

**Built (December 2026):** up to eight cars in Single race and Rally cup, with places, laps, dents and a replay of all; the rallycross circuit *Elgring*, 960 m round and 13 m wide; bots in four levels who look ahead, overtake and leave room. The race itself needs no picture (`src/game/field.ts`): the same code drives it in the game, in the tests and on the server. How it was planned and what came of it: [night plan](docs/night-plan.md), [night log](docs/night-log.md).

**Open:** with seven rivals a picture takes 14 to 19 ms at High in full size, so the game makes the inside of the picture smaller.

### 6. Cars as mods

The physics of a car is already a list of numbers. The body is the hard part: the light in it is baked in Blender from Matthew's public scenes. We need a simple path (a plain model with simple light) next to the full one.

### 7. Online

**Built (December 2026):** races for up to eight over the network, on every stage, with contact and with bots in the empty seats ([docs/race.md](docs/race.md)). The host creates a room, chooses the stage, and sends a link or a code. A referee on the server drives all cars; players send only their controls, and the own car still answers at once. Whoever loses his line or closes the page gets his car back within 45 s. It works in the release, too. The race for two from the original, without a referee, is still in the code but has no page any more: it can go as soon as the search for strangers and the voice chat have found their place beside the referee.

**Still open, in this order:**

1. A race between two homes, and then a rented server: one core carries about 13 full races.
2. A line that does not wait for lost packets (WebRTC or WebTransport on the server). Today two WebSockets are used in turns, which is nearly as good up to 120 ms.
3. The search for a stranger, and voice chat. Both came along below the surface and are tested; their pages did not, because they have the look of the original.
4. Ghosts of other players: the runs are already small and can be checked.

### 8. Steam, 9. Phone

- The Windows wrapper comes from It's Poo Time (Electron). To test early: the Steam overlay, and Workshop uploads.
- CC BY 4.0 forbids locking the assets, so no Steam DRM on them. A written OK from Matthew is worth asking for.
- Phone: low level only, smaller files, touch controls.

## Open questions

- The final name.
- Do mods run code, or only data? Data is safe; code needs a sandbox. Proposal: data first.
- A server for live races: with the referee, public races run on it (`tools/serve.ts`), so it has to be rented. Open is where. Between friends the PC of one player could be the referee, and on Steam its own network could carry the messages.
