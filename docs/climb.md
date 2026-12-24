# The second stage: Trollkleiva

Special stage 8, up the mountain: 1.73 km, 121 m of climb, eight hairpins of 10 to 15 m radius, at most 10 % steep. The same forest, the same wet tarmac, the same car. Closed sky and rain at the bottom, low sun near the top.
It is not from the film. The stage builder makes it out of `stages/climb.ts` and the parts of the first stage ([stages.md](stages.md)), so neither Blender nor the film is needed.

## How the game knows several stages

* `src/world/stages.ts` holds the first stage and says what is different between stages: folder, files, photo, length, start, finish, splits, sun, haze, cameras, place of the car behind the menu. `made.ts` beside it holds all others; the builder writes it. No other file knows a stage by its name. Whatever needs it gets it as `track.stage` or as an argument; there is no "present stage", because one may be loaded while another one is shown.
* The choice (menu, *Stage*) changes the stage in the same page and is kept in the browser and in the address (`?stage=climb`). Tests and the film always get the first stage unless the address says otherwise. How the change works: [app.md](app.md), "Another stage".
* Only the files of the chosen stage are loaded: the climb costs 50 MB the first time, nothing later (`own` in `stages.ts`, `src/app/files.ts`).
* Best times and ghosts have the name of the stage in their key. The tables of the world are separate by themselves, because the road is part of the fingerprint ([scores.md](scores.md)); a run also says which stage it belongs to, and the server drives it again on that road.
* The road of the first stage has not changed by a digit: its fingerprints, records and ghosts stay valid.

## How it is made

`npm run stage climb` makes it again, byte for byte. [stages.md](stages.md) explains the steps and how to make another one. Only here:

* Its replay cameras are placed by hand (`shots` in `stages/climb.ts`), every hairpin from another side.
* It is older than the builder and keeps its own size of the fine ground (`mountain.margin`), so that its data stay the same.
* One looks down on the plants here. Bracken and fern keep their finer shapes longer (`longer` in `scatter.pack`), the coarse ones look like leaves of a maple from above.
* The forest has 20,000 cells instead of 7,000. `src/render/cells.ts` asks them in groups of twelve; without that the processor needed 11 ms for a picture instead of 3.

## Driving it

Driven by the computer: 96 s with the normal car, 94 s in the simulation, 70 s in Arcade, 54 s in Ultra arcade.

In Arcade a short pull of the handbrake (0.3 to 0.5 s, beginning 20 to 30 m before the slowest place, while the brakes are released) turns the car into a hairpin and saves 0.55 to 1.1 s in each, compared with the best line on brakes alone. All other bends have more than 90 m radius and are taken without it.

## Proof

`node test/made.test.ts climb` checks what every stage has to have, `node test/climb.test.ts [road stand people pull replay apart server]` what is special here: what the road is like, a car that stands still on the slope, people with every car, the handbrake, every picture of the replay, separate times, runs checked by the server. `node test/cells.test.ts`: the same plants with and without groups, on both stages.
