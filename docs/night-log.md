# Night log

What was done in the night of [the night plan](night-plan.md), step by step: what works, numbers, decisions, what is open. The newest entry is at the end.

## Step 0: safe start

**State before anything was changed:** `git status` clean, nothing listens on port 5199.

**Tests.** `node tools/tests.mjs` is the one command: 31 runs, six at a time, `types=1` adds the compiler. 100 to 107 s on this PC.

| | |
| --- | --- |
| checks | 1456, all fine (see the two notes) |
| `npm run typecheck` | fine, 2 s |
| `tools/duel.mjs`, Trollvei | 18 checks, all fine, 129 s |
| `tools/duel.mjs`, Granlia | 18 checks, all fine, 119 s |

Two notes about the first runs:

- `online` and `rooms` start `tools/serve.ts` themselves. Node here is 22.14, older than the 22.18 that `package.json` asks for, so it reads TypeScript only with `NODE_OPTIONS=--experimental-strip-types`. The tool sets that for every test.
- One check of `voice.test.ts` ("no straight way yet") failed about every second time. It allowed 30 ms for two pauses of 3 ms, and a pause of 3 ms takes 16 ms on Windows. The two limits are now 100 and 130 ms; what is checked is the same.

**Cost of the picture before any change.** Trollvei at metre 300, High, 1920 × 1080, scale 1, best of six, ms per picture:

| | from behind | cockpit |
| --- | --- | --- |
| narrow road, alone | 11.24 | 13.87 |
| wide road, alone | 10.85 | 14.22 |
| wide road, second car 9 m ahead | 12.80 | 16.50 |
| wide road, second car 40 m ahead | 11.52 | 14.90 |

**Decisions**

- `bangs` and `voice` measure time. When one of them fails among the others, the tool asks it once more alone and prints both answers.
- Own server: entry `night` in `.claude/launch.json`, port 5212.

## Step 1: one bot you can see and hit

**Works.** *Single race* is driven against one rival on the wide road of all three stages: both stand side by side at the start, he can be hit and has dents from it, place and gap stand below the clock, he is a dot on the map, in the result and in the replay. *Again* starts another race. *Time attack* loads the narrow road again.

- **Width belongs to the stage:** `forRace(stage)` is its wide variant. From the menu to a wide stage 4.6 to 5.4 s, back to the narrow one about 5 s, without loading the page again.
- **A race without a picture:** `src/game/racer.ts` (one who takes part), `field.ts` (the race), `bot.ts` (the head of a computer driver), `keep.ts` (saves exact to the last bit), `other.ts` (another car in the picture). `Game` has one `Racer` and puts it into the field. The race for two goes on over `Mate` as before.
- Bots reach the finish in all ten races on every stage. Times of *Medium*: Trollvei 44.9 to 53.4 s, Trollkleiva 76.2 to 91.0, Granlia 78.3 to 92.8. *Expert*: 42.0 to 47.1, 71.6 to 81.9, 73.0 to 82.1.

**Checks**

| | |
| --- | --- |
| Time attack, 18 sessions in six ways of driving | the same bit for bit as before |
| all tests | 1515 checks in 38 runs, all fine except `loop`, which was written for step 2 and had no circuit yet |
| new `test/field.test.ts` | the rules of the field, saves, 30, 60 and 144 pictures a second, ten races on each stage, contact |
| keyboard walk `test/ui_keys.ts` | 147 checks, all fine |
| `tools/duel.mjs` on Trollvei and Granlia | 18 checks each, all fine |
| `tools/drive.mjs single` (new group) on all three stages | from the menu by keyboard to the result, a hit, the replay, back to the menu: all fine |

**Cost of the picture**, measured as in step 0 (its numbers in brackets), ms:

| | from behind | cockpit |
| --- | --- | --- |
| narrow road, alone | 10.83 (11.24) | 14.00 (13.87) |
| wide road, alone | 10.73 (10.85) | 14.00 (14.22) |
| wide road, second car 9 m ahead | 12.89 (12.80) | 16.41 (16.50) |
| wide road, second car 40 m ahead | 11.61 (11.52) | 14.90 (14.90) |

Eight complete cars with their drivers and with contact take 0.96 to 1.37 ms of the processor per picture.

**Decisions**

- The shaders know a second car on every page now, with an early way out when there is none: see the table.
- Until step 3 the *Rally cup* keeps its rivals on the clock.
- Changed tests, because the plan changes what they described: `ui_keys` (a single race loads the wide road and has its rivals on it), the places in `physics`, `feel` and `duel` that named the one other car.

**Open**

- The graphics driver was reset once (23:47, `DXGI_ERROR_DEVICE_HUNG`) while a page with Trollvei was opening. Two repeats of the same run and everything since were fine, so it looks like chance. If it happens again it will be written here.

Added later: the other groups of `tools/drive.mjs` (stage, keys, sizes, tabs, pad, panel, pages) are fine too, 71 checks.

## Step 2: the rallycross track

**Works.** *Elgring* stands in the menu like every other stage: 960 m round, 13 m of tarmac, 4 laps (3.84 km), a hairpin with 17 m radius, a fast bend, a left-right, a crest, evening and day. Time attack and Single race, start to result and replay. No fallback was needed.

- **Laps:** `s` goes on growing, only the tables are looked up modulo the length. Finish = start + 4 × length, the splits are the ends of laps 1 to 3. Whoever cuts through the middle is put back where he left the road.
- **The builder** has the two words `width` and `loop`. A full build takes 156 s, the stage is a download of 27 MB.
- Bots (*Hard*) need 34.9 s for a lap, 37.6 s for the first one, 142 s for the race; *Medium* 150 s.

**Checks**

| | |
| --- | --- |
| Changed builder, old stages | `climb` 11 files and `granlia` 16 files the same byte for byte; all 182 old files in `public/assets` unchanged |
| new `test/loop.test.ts` | 32 checks: the seam, there and back over all laps, four laps of a bot, cutting through |
| `made.test.ts elgring` | 46 of 46 |
| `tools/check_stages.mjs` | all four stages load and change cleanly; Elgring uses 1408 MB of the graphics card, the others 1474 to 1530 |
| `test/field.test.ts` | ten races on Elgring as well, all fine |
| Time attack, 18 sessions | the same bit for bit |
| all tests | 1613 checks in 38 runs; one was wrong, see the first note |
| the running game | from the menu by keyboard to the result, a hit, the replay, Time attack: fine |

Notes:

- The one wrong check was "everything at once stays far below one core" in `crash.test.ts`. It measures how much of the processor the sound needs, while five other tests and a page were running. Alone it is fine (25 checks). `tools/tests.mjs` now treats it like `bangs`, `voice` and `leaks`: whatever fails there is asked once more alone, and both answers are printed.
- Changed tests, because they described only open roads that were built narrow: two descriptions in `stages.test.ts` (with a new check that every lap ends where it began), the limits of the test drivers follow the stage, three checks of `drive.mjs single` measure against the width of the stage.
- Found by looking at the menu: the tile of Elgring showed no line, because start and finish are the same place. Mended in `pipeline/builder/lines.mjs`.

**Found, and left alone: a decision for the owner.** In `Trollkleiva` and `Granlia` all signs, posts and tape have no place in the world (a wrong word in the old builder: `.head` instead of `.heading`). They cannot be seen, but one can still drive into them. The mistake is mended for new stages. The two old ones must keep their files, so the builder still makes them as before (`AS_BEFORE` in `pipeline/builder/props.mjs`). To mend them: take the two names out of that list, then `npm run stage climb` and `npm run stage granlia`. Some piles and culverts then become solid, so best times there would have to begin anew.

## Step 3: up to eight cars

**Works.** *Single race* and *Rally cup* have 1, 3, 5 or 7 rivals who are really on the road: grid, places, gaps, laps on the circuit, all cars on the map, dents, posts, the result with everybody, the replay with all cars. Elgring begins with 7 rivals, the other stages with 3. The Nordic cup is still a sum of times, the grid follows the standings.

- **Bots** (`bot.ts`): each has his own line, pace and reaction from the seed of the race, looks 1.5 s ahead, goes past or brakes, keeps to his half beside another one. *Easy*, *Medium*, *Hard*, *Expert* are data in one place.
- **Picture:** one list of others in the frame data (`others.ts`) instead of a second copy of the shader text, `two.ts` is gone. Paint is one mask and a few numbers per car: eight liveries in `liveries.ts`, no picture of its own for each car.
- **Sound:** two synthesisers, for the two nearest cars, with a soft change.

**Checks**

| | |
| --- | --- |
| all tests and the compiler | 1646 checks in 45 runs, all fine, 168 s |
| races of eight bots: 20 on Elgring, 5 on each other stage | every car arrived, none was put back, the levels come in the right order, the same seed gives the same race |
| Time attack, 18 sessions | the same bit for bit |
| keyboard walk `ui_keys` | all fine |
| the running game | whole races with 7 rivals on Elgring (Low, Medium) and Granlia (Medium, Ultra), Trollvei with 3, one cup at Low: from the menu to the result and the replay |

**Cost of the picture in Time attack and with one other car**, as in step 0 (its numbers in brackets), ms: narrow road 11.22 (11.24) from behind, 14.16 (13.87) in the cockpit · wide road 10.82 (10.85), 14.13 (14.22) · second car at 9 m 11.71 (12.80), 15.45 (16.50) · at 40 m 11.44 (11.52), 14.85 (14.90). All within the 3 % that the plan allows, two cars are cheaper than before.

**Not reached: under 16 ms with eight cars.** On the grid, High, 1920 × 1080, scale 1, ms per picture:

| Rivals | 0 | 1 | 3 | 5 | 7 |
| --- | --- | --- | --- | --- | --- |
| Trollvei | 10.7 | | | | **14.3** |
| Trollkleiva | 12.8 | 14.2 | 15.0 | 15.8 | 16.3 |
| Granlia | 14.0 | 15.9 | 17.4 | 17.9 | 18.5 |
| Elgring | 14.5 | 16.6 | 17.8 | 18.8 | 19.4 |

- Elgring began at 31.5 ms. Three ways were tried: a map from above that tells the ground where cars stand, instead of a loop over all cars (the large step); less for each car (one sharp shadow instead of two, no insides in the mirrors); coarser plants near the road when there are rivals. The rest is mostly the wet, 13 m wide road, which costs 5 ms with nobody on it.
- The fallback of the plan (four instead of eight) would not help: on Elgring even two cars do not pass. So eight stay. In a real race the game makes the inside of the picture smaller, as it always did: with 7 rivals 55 to 58 pictures a second on Elgring at High and Ultra (inner size 0.60 to 0.75), 59.5 at Low, 55 to 59 on Granlia.
- Memory of the graphics card: 218 MB more with seven others, the maps add about 6 (limit 250).
- One picture of about half a second when the first race with seven others begins, during the countdown. Later races: none longer than 50 ms.

**Decisions**

- 3 rivals as default in the cup, 7 on Elgring only.
- One sharp shadow up to High, plants a little coarser with rivals.
- Changed tests, because the plan changes what they described: rivals on the clock in `race.test.ts` are now levels and the grid; `ui.ts` and `ui_keys.ts` know the new choices and the second row of stage tiles; the checks of a hit and of the start in `drive.mjs` measure against the place on the grid.

**Open: the graphics driver.** It was reset two more times (01:25 and 01:38, both on Elgring at Low with 7 rivals; the first one was at 23:47 in step 1). Since then the same race and all others ran from start to end. The event list of Windows shows such resets on this PC in October too, before this project existed, and in the days before this night. No cause was found; it is not proven that the game has nothing to do with it.

## Step 4: online for two from the menu

**Works.** *Online* in the menu: *Create room*, *Copy link* or *Join with a code*, the host chooses stage, time, weather and contact, the other page loads the stage without being loaded again, *Ready*, race, result, *Again*, *Leave*. The link leads straight into the room. A release has all of it and listens to nothing in the address but the room, the stage and its light. No fallback was needed.

**Checks**

| | |
| --- | --- |
| `duel`, `rooms`, `online`, and the new `room` | 266 checks, all fine |
| `tools/duel.mjs`, two real pages from the menu to the end, dev server | all steps fine; one line in the console, see the notes |
| the same with the finished release, served by `tools/serve.ts` | 34 checks, all fine |
| `tools/drive.mjs release` | all fine |

Notes:

- Found by the walk: on Elgring the gap to the other one read "+NaN". Its table was too short for four laps. Mended in `src/game/online.ts`, and the walk now looks for such words.
- The line in the console of the dev server was a 503 of the table of times: Node here is older than `package.json` asks for and cannot read that TypeScript file without an extra word on the command line. With it (release) the message is gone.
- Changed test, as the plan says: `tools/drive.mjs release` expected that a release knows no rooms. It now expects a room with a valid code, and still nothing for tests.
- The finished release was served on port 5212, the one port that was allowed, while the dev server was stopped.
- The old contents of `dist` were built before the night and have been replaced by the new release.

## Step 5: online for eight, with a referee

**Works.** *Online* leads into a room with eight seats: people, and bots in as many of the empty seats as the host wants. One program on the server drives all cars; the pages send only their controls. Whoever closes his page in the middle of a race or loses his line gets his car back within 45 s, until then the computer drives it. *Leave race* leads back into the room while the others go on. Places, gaps, dents, posts and results come from the referee. The menu uses him for two people as well, so there is one system.

- **Referee** (`src/net/referee.ts`): the `Field` of step 1 with lines instead of a picture. **Player** (`player.ts`): the own car in advance, the others driven on from his words. **Wire** (`wire.ts`) and **door** (`tools/eight.ts`): seats, keys, who waits. **Threads** (`tools/referees.ts`) drive the races.
- **The line.** Node offers only WebSockets, which hold up everything behind a lost packet. One such line did not pass at 120 and 200 ms at first; two that are used in turns come close to a line that may lose messages. That is what the pages use.

**Checks**

| | |
| --- | --- |
| new `test/referee.test.ts` | 103 checks in 13 runs: two, five and eight players, 60, 120 and 200 ms, three kinds of line, hits, gaps, leaving, coming back, coming too late, nonsense, a server that is held up |
| new `test/eight.test.ts` | 42 checks: seats, waiting line, limits, what a stranger can do to the memory, a race over real WebSockets, a thread that is held up |
| `room`, `rooms`, `online`, `duel` | as in step 4, all fine |
| `tools/duel.mjs`, two real pages and six bots | 47 checks, all fine, 317 s: menu, room, race, *Esc*, one closes his page and comes back, a second race to the finish, the same result on both pages, once more, leave |
| the same with four real pages and four bots at Low | menu, room, both races, comeback, the same result on all four, once more, leave, alone afterwards: 46 of 47 checks fine in each of three walks. In the first one the race alone at the end ran out of time while three others still raced; it was fine later. In the two others the own cars were moved too far, by 6.8 m and 1.7 m at the worst (1.5 m in the first one): four games on one graphics card stand still for .1 to .3 s every few seconds, see step 6 |

**Hits: how far one moves the own car in the picture**, 95 of 100 below:

| Round trip | may lose messages | two lines in turns (the game) | one line |
| --- | --- | --- | --- |
| 60 ms | 5.1 cm | 3.1 cm | 6.1 cm |
| 120 ms | 16.6 cm | 12.3 cm | 33.5 cm |
| 200 ms | 45.1 cm | 79.7 cm | 145.7 cm |

The plan asked for less than 30 cm at 120 ms. Whoever touches nobody is never corrected on a line that may lose messages; on two lines in turns the corrections are 3 to 10 cm in 95 of 100 cases.

**Lines:** up 3 to 7 kB a second (the plan: under 10), down 95 to 113 with eight cars close together (the plan: under 100, so a little over it at the worst).

**Server:** a race with eight cars and contact takes 8.0 % of one core of this PC, four together 34 %, eight together 58 %. So one core carries about 13 races, not the 30 of the paper. The difference is contact, packing the words for eight pages, and telling them.

**Real pages:** 73 to 83 pictures a second on each of two pages side by side, none longer than 39 ms; corrections of the own car mostly below 3 mm, the worst 8.4 cm.

Notes:

- Four pages of the game on one computer: the first two tries did not get past the loading of the fourth page. The test browsers kept all unpacked pictures in memory (four times), and pages that only waited took the whole graphics card. Both was the tool and not the game: now it switches that store off and lets waiting pages draw slowly.
- Found while looking at the numbers: a page that began the race a moment late took that for a slow line and drove 150 ms ahead of the referee for the first 20 seconds, instead of 33. The others were guessed too far ahead in the first bends. Mended in `player.ts`.
- The comeback failed in the first walk. The mistake was in the tool: the helper that opens a page empties the store of the browser each time, so the person came back as somebody else.
- `tools/duel.mjs` was rewritten for the referee: nobody can be put shortly before the finish any more, so the computer driver holds the wheel of every page and the race to the finish is on Trollvei. `test/duel.test.ts` still tests the race for two without a referee.

**Decisions**

- Everybody who is in the room has to say *Ready*. One who does not holds up the others; the host cannot start without him.
- Contact is *On* or *Off*, on at first. *Auto* is gone.
- A room begins without bots.
- After the first one has arrived the others have 120 s; then they are "not there" in the result.
- The race for two without a referee (`online.ts`, `link.ts`, `ui/duel.ts` and more, see [race.md](race.md#the-race-for-two-without-a-referee)) stays in the code with its tests. No page leads there; it can go when the voice chat and the search for strangers have been moved.
- The own server for friends without a rented one (the referee in the browser of the host) was left out, as the plan allows.

## Step 6: close

**The whole change was read once more**, the online part by a second reader who had not written it. That and the last walks found 14 real mistakes, all in the online part, all mended. The new tests for them failed on the old code and pass on the new one; the three marked with ° live in the page itself and were tried there.

- *Leave* on the result page left the car under the rules of the referee: a race alone after that never ended.
- Whoever was more than two minutes behind the first one never got an end. Now the result comes, with *Not there*; and his car stops, instead of being driven on by the computer.
- 14 seconds after the end all parked cars drove away in reverse on every result page. At rest the computer holds the brake at exactly 0.1, and more means reverse; sent with 32 bits 0.1 becomes 0.10000000149.
- **Held up for .2 to 1 s** (the computer has something else to do), the thread of the referee drove on first and read the messages of the players afterwards. So all their controls came too late at once, and every own car jumped. Now it reads first, and every message carries the time at which it came. In the new test the old order gave jumps of up to 3.5 m, the new one 5 cm at most.
- Held up for longer, the server lost all players of a race for good. Now the race is put off by that time and all go on.
- A stranger could fill the memory of the server with empty pieces of messages or unanswered signs of life; one address could take all rooms, one after the other.
- One person in line threw out all pages that nobody looked at, not just one.
- A short cut of the line behind the own finish lost the rest of the result.
- One press on *back on the road* could count twice when the line was silent for two seconds.
- Whoever sat down on the seat of somebody who had finished was shown as *Finished*.
- *Leave race* while the line was cut was forgotten.° Loading the page twice in a row lost the car.° A full server said "No connection".°

**Checks with the finished code**

| | |
| --- | --- |
| all tests and the compiler | 1808 checks in 61 runs, all fine, 358 s |
| Time attack, 18 sessions | the same bit for bit as before the night |
| `tools/drive.mjs` single, cup, pages, stage | all fine; the first try of the cup ended with a reset of the graphics driver, see below |
| `tools/check_stages.mjs` | all four stages load and change cleanly |
| `npm run release`, its check, `tools/drive.mjs release` | nothing private found, all fine |
| `tools/duel.mjs` with the release, two pages and six bots | 47 checks, all fine, 385 s; own cars moved by 1.4 and 11.8 cm at the worst. One message in the console: the browser of the test had no room to keep the unpacked pictures |
| one page: line cut, loaded twice, not there in time, alone afterwards | 12 checks, all fine |

Run before the last mendings and not again: the groups keys, sizes, tabs, pad, panel and memory of `tools/drive.mjs`, and `test/ui_keys.ts` (152 checks), all fine then. The mendings after that are in the online part and in `bot.ts`.

**Open: four pages on one computer.** The own car still jumps there now and then, by 5 m at the worst in the last measurement. Each of the four pages stands still for .1 to .3 s every few seconds, because they share one graphics card; its controls are late by just that much, and that is much in a crowd of cars. Taking pictures is not the reason, it happens without as well. The check in `tools/duel.mjs` (95 of 100 corrections below 40 cm) stays as it is and can fail with four pages. With two pages it never did.

**The graphics driver was reset a fourth time**, at 06:22:52, while a page was opening. The repeat ran to the end.

**Against step 0**

| | step 0 | now |
| --- | --- | --- |
| checks | 1456 in 31 runs | 1808 in 61 runs |
| narrow road, alone: from behind, cockpit | 11.24, 13.87 ms | 10.93, 13.93 ms |
| wide road, alone | 10.85, 14.22 | 10.76, 14.07 |
| second car at 9 m | 12.80, 16.50 | 11.57, 15.35 |
| second car at 40 m | 11.52, 14.90 | 11.39, 14.73 |
| Elgring with 0, 1, 3, 7 rivals, from behind | | 14.3, 15.8, 17.1, 18.2 |
| release | 173 files, 278 MB | 234 files, 380 MB |

The release that lay in `dist` was older than the project: about 75 of the 102 MB more are Granlia and other things that were there before the night. The night itself added Elgring, 27.5 MB, and a little code. No file that existed in `public` has changed.

Notes:

- `tools/duel.mjs` with four pages: when loading beside three racing pages takes so long that the others are at the finish already, two checks (he sees that they still drive, the computer has his car) cannot be made. The tool then says *LEFT OUT*. With two pages it never happened.
- How the three marked with ° were tried: a real page whose lines a script closes or refuses. A server that is really full, and a race that is really lost by two minutes, have only been driven in the tests without a picture.

## Morning report

**All six steps are done.** The game has up to eight cars, alone and online, and a rallycross circuit. Nothing is committed, my server is stopped.

**Try it in two minutes**

1. `npm run dev` in the project folder, then open http://localhost:5199/ (close an old server on that port first).
2. *Single race* → *Elgring* → Rivals 7 → *Start race*. Four laps against seven bots, about two and a half minutes. *Esc* leaves earlier.
3. *Online* → *Create room* → Bots 6 → *Copy link*. Open the link in a second window and put both side by side: a window that is covered gets no pictures. *Ready* in both. During the race close one window and open the link again: the car is still yours.

**What works**

- Single race and Rally cup against 1, 3, 5 or 7 bots who are really on the road, in four levels. They can be hit and get dents; places, gaps, laps, result and replay show everybody.
- *Elgring*: 960 m round, 13 m wide, four laps, evening and day.
- Online rooms for eight, people and bots, from the menu, by link or by code, in the release as well. A referee on the server drives all cars. Whoever loses his line has 45 s to come back.
- Time attack is the same bit for bit, and so are the files of the three old stages.

**Not reached, or different from the plan**

- **Under 16 ms with eight cars** at High in full size: 14.3 ms on Trollvei, 16.3 on Trollkleiva, 18.5 on Granlia, 18.2 on Elgring. Elgring takes 15.8 with a single rival already, so fewer cars would not help. The game makes the inside of the picture smaller instead and holds 55 to 59 pictures a second.
- **Races per core: about 13**, not 30.
- **Down up to 113 kB/s** with eight cars close together, the plan said under 100.
- **Four games on one PC** still make the own car jump now and then, see step 6.
- No fallback was used. Left out: the referee in the browser of the host, for friends without a server.

**Numbers**

| | |
| --- | --- |
| cost of a picture from behind, Elgring, High: alone, 2 cars, 8 cars | 14.3, 15.8, 18.2 ms; 218 MB more on the graphics card |
| line of one player | up 3 to 7 kB/s, down 95 to 113 kB/s |
| how far a hit moves the own car, 95 of 100 below, at 60, 120, 200 ms | 3, 12, 80 cm (worst 11, 32, 249 cm) |
| server | 8 % of a core for one full race |
| tests | 1808 checks, all fine, 6 minutes: `node tools/tests.mjs types=1` |
| release | 380 MB in 234 files |

**Look at this**

- **The graphics driver was reset four times** (23:47, 01:25, 01:38, 06:22). The event list of Windows shows such resets before this night as well. No cause was found, and the game is not ruled out.
- **Signs, posts and tape of Trollkleiva and Granlia cannot be seen**, but one can drive into them. An old mistake in the builder. To mend it, both stages have to be made again, and best times there begin anew (see step 2). (Done in the morning, see the end.)
- `dist` was replaced by the new release.
- Node on this PC is 22.14, the project asks for 22.18. With `npm run dev` everything works except the world times.

**Decisions that you may want to change**

- Everybody in a room has to say *Ready*; one who does not holds up all others.
- Contact is *On* at first, bots *None*.
- Two minutes after the first one the race is over; whoever is still on the way is *not there*. (Changed to 30 s in the morning.)
- 7 rivals as default on Elgring, 3 on the other stages and in the cup.
- At most 16 rooms for each thread, that is 64 on this PC.
- The old race for two without a referee can go (`online.ts`, `link.ts`, `ui/duel.ts` and more, listed in [race.md](race.md#the-race-for-two-without-a-referee)). The voice chat and the search for strangers have to move first.

**What only a person can judge:** how the bots feel, how hard the four levels are, how hits feel, whether Elgring is fun, and a race between two homes. That last one needs the server at an address with HTTPS; tonight everything ran on this PC.

**Proposal for the commit message**

```
Races with up to eight cars, alone and online

- Single race and Rally cup against 1 to 7 bots on the road, four levels
- Elgring: a rallycross circuit, 960 m, 13 m wide, four laps
- Rooms for eight with a referee on the server, bots in empty seats,
  coming back after a lost line; in the release as well
- The race itself (src/game/field.ts) runs without a picture
- Builder: width and loop; tools/tests.mjs runs all tests
```

## The morning after: signs, and a roadside like a wall

What was found, in the order of how much it did:

1. **An invisible wall.** On Granlia 421 of 422 granite stones at the edge of the road could not be seen, on Trollkleiva all 329, and each of them stopped a car. The cause is the one of the missing signs: they had no direction, their places became "not a number", and one such place takes every other thing within 50 m out of the picture. The timber and the culverts of both stages lay in one heap at metre 0.
2. **The soft wall braked.** On all stages something leans the car back to the road when it leaves it. It pushed with its full force 10 cm after the edge, and took 1.1 times that push from the speed: 3.2 g at 130 km/h and 14°, with nothing there to be seen.
3. **Culverts in the lane of Elgring.** Four of them stood 4.3 m from the middle, right for a road of 5 m, but that one is 13 m wide.

What was done:

- `props.mjs`: direction for all things on all stages; the builder stops when a place is not a number; culverts move out with the edge.
- The granite stones fall over like posts (type `stone`, 30 kg in the physics). Eight of them in a row cost 3 to 13 km/h. In the picture heavy things tumble low to the side and never fly over the bonnet (`heavy` in `render/props.ts`).
- `arcade.ts`, `params.ts`: the push begins gently (`ease` .6 m), `rub` 1.1 → .2, `guide` 8 → 10. Table in [arcade.md](arcade.md).
- Granlia, Trollkleiva and Elgring built anew: only `props.pack` and `track.pack` are different, all other files are the same to the byte. Trollvei keeps its files. The menu photos were taken again; `photo.mjs` now lets time pass in even steps, because the car without a driver had rolled into the grass on Granlia while a slow page was drawing.
- New checks: `made.test.ts road` (everything has a place in the picture, nothing stands in the lane from edge to edge, also on the wide road) and `arcade.test.ts edge` (what the edge may cost). Both fail with the old game.
- Three old checks met the changes. `climb.test.ts`: the timber that closes the road at both ends really lies there now, so the check asks for it there and for nothing anywhere else. `referee.test.ts drive`: at home 99 of 100 pictures of a rival were below 12 cm, now 15, because the two drivers of the test spend more time beside the road. The limit of 12 cm holds for the road now (measured: 7), and one of 18 cm for everything. `made.test.ts replay`: a clumsy driver who rolled through the stones at hairpin 3 of Trollkleiva was out of the picture of the replay for 3 s. The drone (`cameras.ts`) now looks less far ahead when that would lose the car; on Trollkleiva the car is out of the picture less often now, on the other stages as often as before.
- All tests: 1860 checks in 62 runs, all fine (`crash` needed its second try, alone, as it measures time). A whole race in the real page and the change between all four stages are fine, too. The things that can be seen again cost about .2 ms a picture.
- `dist` is older than this: `npm run release` makes a new one.
- The car drives differently beside the road, so best times, ghosts and world tables of the arcade car begin anew on all four stages. The old best times stay in the browser under their old names (`.arcade2`), nobody reads them any more.
