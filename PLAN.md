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
| 3 | **Light sets** | a race can pick clear day, overcast, dusk or night | clear day works on one stage |
| 4 | **Open Rally identity** | new name, Matthew in the credits, arcade by default | done, the final name is still open |
| 5 | **Modes and bots** | time attack, single race, cup; bots in levels | races against the clock done; next: one bot on the road, with contact, then up to eight cars ([night plan](docs/night-plan.md)) |
| 6 | **Cars as mods** | a second car, made with a documented path | |
| 7 | **Online** | live races for two, then up to eight, from our menus | a race for two with contact works, so far by address only |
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

**Built:** all menus work in the game with keyboard, gamepad and mouse ([docs/ui.md](docs/ui.md)). Cup, single race and time attack are playable: rivals are times on the clock, as in a real rally, in four levels. Still open, because later steps bring them: rival cars that can be seen (5), day and night on every stage (3), more cars and paints (6), rooms (7), mods from a folder (6, 8), music and co-driver.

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

The help for the steering moved to F10 together with the normal car, the only one that has it.

How: `src/ui/settings.ts` already describes every row as data. Rows get a tab and a section, and the page draws itself from that. A mod can add rows in the same way.

### 3. Light sets

A set is a sky, a sun and the light they bake into a stage. Every stage has two that are used together: closed sky and evening. A set takes the place of the evening, so every weather goes with it ([docs/light.md](docs/light.md)).

**Clear day: done on Granlia.** The sun script now takes a sun of any height. In Single race the box Time offers Evening and Day there. It costs 8.1 MB per stage and a minute and a half of baking; a set is one entry in `src/world/lights.ts` and one word in the recipe.

**Open:** clear day on the other stages. The first stage comes from the film and not from the builder, so it needs a way of its own. Night: headlights already light the road and the trees; they throw no tree shadows yet.

Borrowed from Afterlight, as an idea only: every bake carries a fingerprint of what it was made from, so stale light is noticed. The builder does this from the start.

### 4. Open Rally identity

Name, title sign, icons, texts. The code is MIT and the assets are CC BY 4.0: the credits page and `CREDITS.md` keep "Trollvei 84 by @matthewabides", the link and a note of what we changed.

**Built:** everybody drives Arcade. The other four cars (Arcade with exit boost, Ultra arcade, Normal, Simulation) moved out of the garage into the F10 menu, for trying things out.

**The release switch**, as in It's Poo Time: `build-settings.json` says `"release": false` while we work. Set to `true`, or with `npm run release`, the game has no F10 menu, no other cars, no parameters in the address and nothing for tests ([docs/app.md](docs/app.md#release)).

### 5. Modes and bots

- Rules of races, cups and points come from Racer-Game (`race-rules`): modes as data.
- Bots use the driver we already have, with levels. One car costs about 0.07 ms per frame.
- The road is under 5 m wide, too little for two. The race for two brought the answer: a wide version of every stage (at least 6.6 m of tarmac), worked out while loading, without a new bake, and cars that really hit each other.

**The order:**

1. One bot that can be seen and touched, on the wide road, in Single race.
2. A rallycross circuit with laps, 13 m wide, as a test track for many cars.
3. Up to eight cars, in Single race and in the cup. The contact and the drawing are made for two today, so this is the largest piece.

How, with checks and fallbacks: [docs/night-plan.md](docs/night-plan.md).

### 6. Cars as mods

The physics of a car is already a list of numbers. The body is the hard part: the light in it is baked in Blender from Matthew's public scenes. We need a simple path (a plain model with simple light) next to the full one.

### 7. Online

**Built, taken over from the new version of the original (December 2026):** a race for two over the network, with contact, on every stage and with every car ([docs/race.md](docs/race.md)). Each computer drives its own car and works out the other one with the same physics, so hits are felt at once. It goes straight from browser to browser, and over our small server where that is not possible. Room, menu during the race and result are in our style.

**Still open, in this order:**

1. An entry in the menu page *Online*, the choice of the stage for a room, and online in the release. Today only the address `/?race=` leads there.
2. Up to eight instead of two, after step 5, with bots in the empty seats and a way back after a lost connection. **Decided: with a referee.** Players send only their controls; one program drives all cars and tells everybody. It is the same race code as against bots, without a picture. It replaces the race for two as soon as it passes the same tests ([night plan](docs/night-plan.md)).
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
