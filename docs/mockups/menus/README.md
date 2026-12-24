# The menus: mockups

Style: **The Big Word**. Photo tiles on one grid, a solid yellow strip for whatever is selected, one gigantic word behind the car on the big moments (main menu, garage, results).

![All menus](overview.jpg)

The pictures are made with the image tool of Codex, the text is real. That is how the game does it, and it is the only way to have the same sizes in every menu.

| Screen | Picture | What it is for |
| --- | --- | --- |
| Main menu | [main-menu](main-menu.png) | |
| Rally cup | [rally-cup](rally-cup.png) | three stages in a row, rivals, level |
| Single race | [single-race](single-race.png) | stage, time of day, weather, rivals, level |
| Time attack | [time-attack](time-attack.png) | stage, best times, ghost; the trophy icon opens it too |
| Online | [online](online.png) | a room with a code, up to four players |
| Garage | [garage](garage.png) | the car, its paint, other cars |
| Mods | [mods](mods.png) | cars, stages and modes made by players |
| Settings, Graphics | [settings-graphics](settings-graphics.png) | five levels, then display, quality, effects |
| Settings, Controls | [settings-controls](settings-controls.png) | keyboard, gamepad, wheel; every key can be changed |
| Pause | [pause](pause.png) | simple and centred like in It's Poo Time, the race stands still behind it |
| Results | [results](results.png) | place, time, rivals |

Game and Sound in the settings use the same page as Graphics. Credits is a plain page behind Settings.

## One set of measures

All in [menus.css](screens/menus.css), for a screen of 1920 x 1080. Four text sizes, nothing in between:

| Name | Size | For |
| --- | --- | --- |
| `--title` | 60 | name of the page, time of the race |
| `--name` | 28 | tiles, buttons, tabs |
| `--row` | 23 | rows, values, tables |
| `--note` | 18 | small labels, button hints |

Title, icons and button hints stand in the same place on every page, the main action in the same row.

`node --experimental-strip-types tools/menus.mjs` draws all pages again and says when a text does not fit. The pages themselves are in [screens](screens/index.html).

## Pictures

In [art](../art), each with its brief. `node tools/mockup.mjs art bg-main` draws one again, `python tools/menu_art.py` makes the small files for the pages and cuts the sheets with several photos apart.

Backgrounds: main menu, garage, time attack, calm road. Tiles: four modes, four in the garage, the own car, and those for new cars, stages and modes.

The pictures for the results (1ST) stay in the mockups: in the game the results show the race itself.

The photos of the stages come from the game itself (the stage builder takes them). The simple icons are vectors.

The settings show the live game at the left. A picture cannot show what a graphics setting changes.

## In the game

All pages are built: [docs/ui.md](../../ui.md). Still true:

- A picture has a fixed shape. For very wide screens and for phones the background needs room at the sides, or a second version.
- A picture shows one car in one paint. A new car, also one from a mod, needs its own garage picture; without one, the garage shows the live car and the word as real text.

The first round, drawn completely by the image tool, is in [drawn](drawn), its briefs in [briefs](briefs).
