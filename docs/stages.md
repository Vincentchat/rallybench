# Making a stage

One small file says what a stage is. One command makes everything else.

```sh
npm run stage NAME plan      # some seconds: checks the file, draws a map
npm run stage NAME           # three to four minutes for 2 km: makes the stage, puts it into the game, drives it
```

It needs Node, Chrome (for the photo) and Python with Pillow 11.3 or newer (for the pictures, called as `py`). Neither Blender nor the film.

## The way to a new stage

1. **Copy** `stages/granlia.ts` to `stages/NAME.ts`. Small letters, no spaces. Change `id` (the same as the file), `no`, `name` and `about`.
2. **Draw the road** in `road.plan`, piece by piece. `[80]` = 80 m straight on. `[150, 40]` = a bend of 150 m radius until the road points to 40° (0 = north, 90 = east). `[12, 170, 'h1']` = a hairpin; every bend under 20 m of radius needs a name.
3. **Look at it**: `npm run stage NAME plan`. It lists what is wrong and draws `build/NAME/plan.png`: the road, the clearings, the cameras, lines of height every 10 m. Repeat until nothing is wrong.
4. **Fit the mountain.** `mountain.rise` is the height of the land from west to east. The plan says how far the road lies above or below it. Under 15 m looks natural. When it is more than 12 m, it prints a table that fits.
5. **Make it**: `npm run stage NAME`. At the end the computer has driven it in every car.
6. **See it**: `npm run dev`, then `?stage=NAME`, or the page *Stage* of the menu.

`stages/recipe.ts` explains every field. The compiler (`npm run typecheck`) finds a wrong one.

## A circuit, a wide road

Two words in `road`, and `stages/elgring.ts` is the example for both.

* **`width: 13`**: the tarmac is 13 m wide instead of 4.6. Terrain, edges, the fine grid of heights and the mesh follow it. Such a stage has only this one road: Time attack is driven on it as well, and `wide.ts` leaves it alone. *Beside the road* means beside its edge: signs, posts and tape stand outside, and a driver may leave the tarmac by as much as on a narrow road. The cameras of the builder (`shots.mjs`) stand at true metres from the middle, and nothing moves them again.
* **`loop: true`**: a closed circuit of four laps. The plan has to turn by 360° in all and to come back about to where it began. The builder then makes the straights longer or shorter until place and direction close exactly and the lap is a multiple of 240 m, and spreads what is left of the height over the lap. `slope` has to be 0: hills are made with `crests`. There is no road behind the finish, for that is the first bend.

On a circuit `s`, the way along the road, **goes on growing**: metre 100 of the second lap of Elgring is 1060. Only the tables of the track are looked up modulo the length (`Track.fold`), and `project()` answers with the `s` that lies nearest to its hint. So the finish is `start + 4 x length`, the three split times are the ends of the laps 1 to 3, and race rules, bots and messages need to know nothing about laps. Whoever cuts across the middle is put back where he left the road.

## What the files are

| Where | What |
| --- | --- |
| `stages/NAME.ts` | the recipe, the only file that is written by hand |
| `public/assets/NAME/` | the data of the stage, 50 to 60 MB for 2 km |
| `public/assets/ui/still_NAME.avif` | its photo |
| `src/world/made.ts`, `src/ui/roads.ts` | its entry in the game and the drawing of its road; written by the builder, never by hand |
| `build/NAME/` | things in between, the map, what every step said (`log/`); not part of the project |

## What has to be made again after a change

| Changed | Command |
| --- | --- |
| name, text, rain, mist, place of the menu, split times | `npm run stage NAME entry lines` |
| the photo | `npm run stage NAME photo` |
| road, mountain, clearings, things, sun, cameras on a tripod | `npm run stage NAME` |
| the upper half of a light set in `src/world/lights.ts`, or a new one in `lights` | `npm run stage NAME entry SET`, for example `npm run stage granlia entry day` |

Nobody has to remember this. The data carry a fingerprint of the recipe they were made from (`made.txt`), and the test says when they are older.

## The limits

| | |
| --- | --- |
| Room for the road | 760 x 760 m. A long stage has to be folded |
| Length | 3000 m, at least 120 m of them behind the finish; a circuit has none |
| Length on the web | `road.pack` grows by some 9.5 kB per metre. A host that takes 25 MiB per file (Cloudflare Pages) ends at about 2700 m; a Windows app does not care |
| Between two legs | 24 m from edge to edge of a narrow road; a wider road needs as much more as it is wider |
| Slope | 15 % |
| Tightest bend | 9 m of radius |
| The evening sun | always from the west-north-west (azimuth -76.5°, 6.9° high). It only reaches the road through clearings on that side. The sun of a light set may stand anywhere |
| Forest, tarmac, signs | those of the first stage |

A new stage has tables of its own for best times by itself: the road is part of the fingerprint of a run ([scores.md](scores.md)). **Whoever changes the road of a published stage makes its old times worthless.**

## The steps

`npm run stage NAME STEP STEP …` runs only some. The scripts are in `pipeline/builder`; each says in its first lines what it needs.

| Step | What comes out |
| --- | --- |
| `plan` | checks the recipe, draws the map |
| `terrain` | the land with the road cut into it (in the build folder) |
| `scatter` | `scatter.pack`: plants, stones, twigs; also lists of trunks and stones for the physics |
| `props` | `props.pack`: signs, posts, poles, tape, timber, granite stones where the road falls away. A car knocks the stones over (`stone` in `track.mjs`): they stand so close to the road that every car touches them that has two wheels in the grass |
| `track` | `track.pack`: the road for the physics |
| `logs` | `logs.bin`: the logs of the stacks, pushed apart so that none lies in another one. Runs by itself after `props` and `track` |
| `roadmesh`, `land` | `road.pack`, `land.pack`: tarmac and ground as meshes |
| `light`, `sun` | light of the closed sky and of the evening; what the low sun reaches |
| `day` | a light set: both of them once more under another sky and sun ([light.md](light.md)). About a minute and a half and 8.1 MB for 2.2 km. `summer` is another one, under [a real sky](light.md#a-real-sky). Without step names all sets of the recipe are made |
| `meadow` | `summer/meadow.pack`: the [meadow](nature.md#8c-dense-meadow) of a stage, with its flowers, with `meadow: true` and a light set that is green. Runs by itself after `scatter` |
| `entry`, `lines` | the entry in the game and the small drawing |
| `photo` | its picture in the menus and behind the loading page |
| `check` | `test/made.test.ts NAME`: road, a car that stands still, the last camera behind the finish, people in every car, every picture of the replay, separate tables, the server |

`BUILD_DIR` and `OUT_DIR` put the results elsewhere, for experiments. The same recipe always gives the same files, byte for byte.

## How it works

* **The surface is borrowed.** Every 40 m of road use the stretch of the first stage that leans the same way (`BLOCKS` in `terrain.mjs`): the same ruts, cracked edges, repairs and puddles, bent around the new line. On a slope most of the water runs off.
* **The forest near the road is borrowed, the rest grows by rules** (`scatter.mjs`): height, distance to the road, clearings.
* **Cameras** of the replay are placed by rules (`shots.mjs`): one at every hairpin, tripods outside of the bends, cameras on the car in between. The forest leaves their view free. A recipe may bring its own list, as `stages/climb.ts` does. The last one, for the car that has stopped behind the finish, is placed by the game (`stopFor` in `src/game/cameras.ts`): 16 m behind the place where this car comes to rest at its speed, but always in front of the piles of timber that close the road.
* **Light** lies on a map of the world, not along the road, because a folded road passes the same trees twice. `check_light.mjs` tries the method on the first stage, where the right answer is known: 5 % off on average.
* **The evening** is mixed by `weather.sun` alone: 0 = closed sky, 1 = low sun. So a stage may drive into the sun or out of it. A light set (`lights: ['day']`) takes the place of the evening and follows the same curve.
