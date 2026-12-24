# Night plan: up to eight cars, alone and online

Written for one Claude session that works through the night without anybody to ask. The first three sections are for the owner of the game, the rest is for the builder. The global plan stays in [PLAN.md](../PLAN.md); this file covers its steps 5 and 7.

## What is there in the morning

| | Step | Done when |
| --- | --- | --- |
| 0 | Safe start | all tests pass before anything is changed, and one command runs them |
| 1 | **One bot** you can see and hit | Single race with one rival on the wide road, from the start line to the result |
| 2 | **Rallycross track** `elgring` | a closed circuit, about 1 km, 13 m wide, 4 laps, in the menu like every other stage |
| 3 | **Up to eight cars** | Single race and Rally cup with 1 to 7 bots, places, laps, results |
| 4 | **Online for two** from the menu | create a room, choose the stage, invite a friend, race; also in the release |
| 5 | **Online for eight** | one referee decides for all; bots in the empty seats, come back after a lost connection |
| 6 | Close | all tests, release build, docs, morning report |

Every step leaves a game that works. If the night is too short, the later steps are missing, but nothing is half done.

Not tonight: finding strangers, voice chat, new cars, night light, Steam, putting anything on the internet.

## Choices already made

Change them here before the night starts, if you see it differently.

1. **Single race and Rally cup are driven together on the road**, with 1 to 7 rivals. The rivals that were only a time on the clock go away there.
2. **Only Time attack counts** for best times and the world table. It keeps the original narrow road and stays exactly as it is.
3. **The test track is all tarmac.** Real rallycross has gravel parts too; we have no gravel yet.
4. **4 laps.** The game knows three split times and a finish, so each lap ends at one of them.
5. **On the rally stages the grid is two by two**, because the wide road there has 6.6 m. On Elgring it is two rows of four.
6. **In a room the one who opened it decides**: stage, time of day, weather, contact, bots and their level.
7. **Everybody drives Arcade**, and bots get no hidden help when they fall behind.
8. **Online races have a referee.** Players send only their controls, one program drives all cars and tells everybody. No cheating with places or times, no argument about hits, and the race goes on whoever leaves. The price: public races need a rented server. Tonight it runs on this PC only.
9. New pages use the menu parts we have (The Big Word, small text). Results show the running game, never a generated picture.

## Before you go to bed

1. Close the old dev server on port 5199. It was started before the merge and has no race rooms.
2. Keep the PC on and awake, with the Claude app open.
3. Give the new session a permission mode that does not stop to ask.

---

# For the builder

## Rules of the night

- **Nobody answers.** Never ask a question and never wait. Where the plan leaves something open, choose the simpler way and write it in the log.
- **Log:** keep `docs/night-log.md`. After every step: what works, numbers, what was decided, what is open. After every summary of the conversation, read this plan and the log again before going on.
- **Git belongs to the owner.** Read only: no commit, no branch, no stash, no reset. Before each step, copy the files that it will change into your scratch folder (`night/step-N/`), so that a step can be taken back alone.
- **No installs, no downloads, no publishing, no accounts.** Do not touch anything outside this folder, except your scratch folder.
- **Delete nothing that you did not make.** Stop only servers and programs that you started.
- **Own server:** port 5212, as an entry of its own in `.claude/launch.json`. If Vite says that another one runs for this folder, pass `--bypass-lock`. A running server does not pick up changes in `tools/*.ts`: start your own again after those.
- **One tool on the graphics card at a time.** Node tests may run six at once.
- **Same input, same result.** Nothing in the physics may use `Math.random`, `Math.sin` and the like (use `num.ts`), the clock or the frame rate. Time attack must give the same fingerprints and the same recorded runs as before. The stages that exist must keep their files byte for byte.
- **Three tries.** If a gate has failed in three really different ways, take the fallback of that step, write it down and go on. Never weaken a test to make it pass; if a test describes the old behaviour that this plan changes, change it and say so in the log.
- `tools/check_release.mjs` refuses names of people and folders of this computer: keep them out of code, docs and the log.
- Match the style of the code around you. Every new file starts with a comment that says what it is for. Comments, docs and menus in plain English.

**Tools on this machine:** Windows 10, PowerShell 5.1, Node 22. TypeScript files run with `$env:NODE_OPTIONS='--experimental-strip-types --no-warnings'`; clear it again for Vite and plain `.mjs`. Python only as `py -I`. No ffmpeg. Useful: `npm run typecheck`, `tools/duel.mjs` (two real pages against each other), `tools/drive.mjs` (menus), `tools/crash.mjs`, `tools/shot.mjs`, `tools/check_stages.mjs`, `tools/bench.mjs`, `tools/cost.mjs`.

**Read first:** `docs/ARCHITECTURE.md`, `docs/physics.md`, `docs/race.md`, `docs/stages.md`, `docs/ui.md`.

## What the code looks like today

Everything about "the other car" is made for exactly one.

| Part | Files | Made for two because |
| --- | --- | --- |
| Rules and clock | `game/game.ts` (`rules()`, `Mate`), `game/online.ts` | the rules of a race sit in the class of the picture; one `mate`, sides 0 and 1, `lane` ±1.65 m |
| The other car | `game/rival.ts` | one copy, driven on from its last word (580 bytes) |
| Contact | `physics/meet.ts`, `physics/collide.ts` | `other: Body \| null`, damage numbers for one car |
| Computer driver | `physics/ai.ts` | sees no other cars; `aside` works in `step()`, but `wild()`, which Arcade uses, ignores it |
| Picture | `render/two.ts`, `render/rival.ts`, `renderer.ts` (`his`, `two()`), `sun.ts`, `probes.ts`, `bits.ts`, `spray.ts`, `flames2`, `outside_tracks.ts`, `hurt.ts`, `windscreen.ts`, `taa.wgsl` | shader text is copied once with `_2`; one second set of uniforms |
| Paint | `render/paint.ts` | makes one more 4096 × 4096 picture for number 17 |
| Sound | `audio/pair.ts` | one more synthesiser, 3 to 4 % of a core |
| Rooms | `tools/rooms.ts`, `net/link.ts`, `app/room.ts` | two seats, one line to one person |
| Pages | `ui/menus/room.ts`, `ui/duel.ts`, `ui/hud.ts` | two names, one gap |

Four facts that decide the design:

- **The physics is the same everywhere**, to the last digit, in Node and in the browser. The server of the world table already drives every sent run again before it counts (`checkRun`). That is what makes a referee possible.
- **Physics is cheap.** Eight complete cars with their computer drivers take 0.5 ms per picture on this PC (measured on Trollvei, 480 steps a second, without contact). So every bot is a complete car; no simple version is needed.
- **Paint is dear.** One more picture per car would cost about 90 MB of graphics memory each, 600 MB for seven.
- **`WIDE` is decided when the page loads** (`world/wide.ts`, `?race=`, off in a release). Single race starts from the menu without loading the page again, so this has to change in step 1.

## Step 0: safe start

1. `git status` is clean. If not, write down what is changed and leave it alone.
2. Write `tools/tests.mjs`: runs every `test/*.test.ts`, six at a time, `duel.test.ts` split into its parts (`drive` / `hits` / `cars same` / `agree gaps` / the rest). Prints one line per run and the bad checks. Expect 31 runs, about 1455 checks, under three minutes.
3. Run it, plus `npm run typecheck` and `tools/duel.mjs` on Trollvei and Granlia. Write the numbers into the log. Note: the load check in `bangs.test.ts` can fail while everything runs at once; then run it alone.
4. Measure the picture with one and with two cars (`tools/bench.mjs` or `cost.mjs`, same place, same size, High). These are the numbers to compare with later.

## Step 1: one bot you can see and hit

**Width belongs to the stage, not to the page.** Split `WIDE` into two questions:

- *Can this page draw other cars?* Always yes. The shaders get the code for others everywhere.
- *Is this stage loaded wide?* Decided when a stage is loaded, the way `inLight()` makes a variant of a stage and `Stager` loads it. Time attack loads narrow; Single race, Cup and rooms load wide. Changing from one to the other in the menu loads only the stage.

Fallback: a word in the address that Single race opens the page with, as `?race=` does.

**A race that needs no picture.** This is the foundation for everything after it: in step 5 the same code is the referee of an online race. Three new files, in this order:

1. `src/game/racer.ts`, **`Racer`: one who takes part.** Car, driver, damage, clock, splits, penalties, lost and stuck, back on the road, finish. Today all of that sits in `Game` (`rules()`, `back()`, `fine()`, `finish()`), mixed with camera, tape and display. Move it, do not copy it: `Game` then has one `Racer` and keeps picture, camera, tape, records and menu. Do this alone first and run all tests: Time attack must not change by a single bit. The online race for two (`online.ts`, through `Mate`) must go on working as well.
2. `src/game/field.ts`, **`Field`: the race.** A *list* of `Racer`s from the first day, one list of fallen posts for all, start, places, end of the race. In a race against bots `Game` puts its own `Racer` into the field; a referee makes all of them itself.
3. `src/game/bot.ts`, **`Bot`: the head of a computer driver.** It only decides where he wants to be: metres beside the line and how fast at most. How to steer there stays in `ai.ts`. So bots can become cleverer later without anybody touching the driving.

Rules for `Field`, and a test for each of them:

- Nothing from `render/`, `audio/`, `ui/`, `app/`, no page, no keys, no clock of the computer. It runs in Node.
- Controls come in with the step at which they count, the same way for people, bots and records. Bots think at fixed steps (24 times a second), never once per picture.
- `save()` and `load()` for the whole race, exact to the last bit (64 bit numbers; the words of `carry()` have 32 and are only for sending). A race that is saved and loaded goes on exactly like the one that was not.
- Order in every step: first copy the state of all cars, then move each car against those copies. That is what online does already, so both sides of a push agree (`self`, `drift`, `end` in `collide.ts`).

Fallback, if Time attack does not stay the same after three tries: put `Game` back as it was and let the field hold one `Game` without a picture for each car. That runs in Node today (`checkRun` does it), it only carries more than it needs.

Then:

- `Body.other` becomes `others: Body[]`. Damage numbers get the car as part of the id.
- `wild()` learns `aside`, held inside the edges of the road, and a speed factor for the level.
- Single race no longer counts for best times or the world table.

**Bot, first version:** follows the racing line, leaves room when a car is beside him, brakes behind a slower one, is put back on the road when he stands still for 3 s or lies upside down (only where nobody is).

**Gate**

- New `test/field.test.ts`: the rules above; the same seed gives the same race bit for bit, at 30, 60 and 144 pictures a second; ten races on each stage, the bot reaches the finish in all of them; two cars never stand more than 10 cm inside each other for longer than 0.2 s; a hit from behind pushes both.
- Time attack: fingerprints and recorded runs as before. Picture cost without other cars at most 3 % above step 0.
- In the running game: Single race with 1 rival on all three stages, by keyboard, start to result. Look at pictures of the start, a hit, the replay and the result.

## Step 2: the rallycross track

**The track.** `stages/elgring.ts`, name *Elgring*. A clearing in the forest, 900 to 1100 m round, 13 m of tarmac, at least 100 m straight before the first bend. One hairpin, one fast bend, one left-right, one small crest. Slopes under 5 %. Few trees near the road, so that one sees across. Signs, tape and posts stand outside the 13 m. Evening and Day.

**Laps by a road that goes on.** On a circuit, `s` keeps growing: lap 2 is `s + length`. Only the tables of the track look things up at `s` modulo length. Then the race rules, splits, bots, weather and online words work without knowing about laps: the finish is `start + 4 × length`, the three splits are the ends of laps 1 to 3.

- `Track` has one place for this already: `fold()` and the branches for `s < 0` and `s > length` (mirrored ends, straight ends). A closed circuit is the third kind. `project()` with a hint has to find across the seam and return the `s` nearest to the hint.
- Then go through everything that uses `track.length`, `finish` or `start`: `cameras.ts`, `director.ts`, `game.ts`, `online.ts`, `ai.ts`, `map.ts`, `hud.ts`, `probes.ts`, `bits.ts`, `sun.ts`, `scene.ts`, `rain.ts`, `synth.ts`.
- A lap counts only if the car went round. Whoever cuts through the middle is put back where he left the road.

**The builder** (`pipeline/builder/`): two new words in the recipe, `width` and `loop`.

- *Width:* `widen()` in `road.mjs` is the one factor that terrain, edges and mesh already use. Things that are fixed for a narrow road: the fine height grid (±4 m in `track.mjs`) and its blend at 3.4 to 3.95 m (`BLEND0`, `BLEND1` in `track.ts`) → both into the track's own data, old values as default; packing of the road mesh (a point may be at most 7.99 m from the middle of its piece); 24 m between two parts of the road → measured from edge to edge; painted lines; the wide version (`wide.ts`) must leave a stage alone that is wide already.
- *Loop:* solve two straight lengths and one angle so that place and direction close exactly, and spread the rest of the height over the lap. Then wrap every smoothing window (bank, heights, racing line), the 40 m blocks of borrowed tarmac, road mesh, land and light. No 120 m of road behind the finish.
- Start with `npm run stage elgring plan` (seconds) until the shape is good; only then the full build (minutes).
- The photo step (`photo.mjs`) looks for a server on port 5199, else it starts one. Let it take the address of your server.

**Gate**

- The changed builder still makes `climb` and `granlia` byte for byte. Build them into your scratch folder (`OUT_DIR`, `BUILD_DIR`) and compare; never over the real files.
- New `test/loop.test.ts`: over the seam, place, height, slope and surface change no more than between any other two steps; `project(toWorld(s, d))` gives `s` and `d` back everywhere, over all laps; a bot drives four laps, and laps 2 to 4 are within 3 % of each other.
- `made.test.ts elgring` and `tools/check_stages.mjs` pass.
- Look at pictures: from above, the seam from the driver's seat, the hairpin with the full width, day and evening, the tile and the map in the menu.

**Fallbacks:** (a) the closed circuit does not pass → the same 13 m as an open sprint of about 1.5 km, `loop` stays for another day; (b) the width does not pass either → go on with Granlia in its wide version. Step 3 must never wait for this step.

## Step 3: up to eight cars

**Start.** Grid from the width of the road: Elgring two rows of four, 2.9 m apart; other stages two by two, rows 8 m apart, staggered. The player starts in the last row in the first race; in a cup, in the order of the standings. Check that there is road behind the start line on every stage (Trollvei starts at metre 10 and has its mirrored world behind it).

**Bots that race** (all of it in `bot.ts`, the numbers of the levels as data in one place).

- Each has his own line (up to ±1.5 m beside the ideal one, inside the edges), pace and reaction, from the seed of the race. Levels: Easy, Medium, Hard, Expert, as shares of the plan like today (`LEVELS` in `game/race.ts`).
- He looks about 1.5 s ahead: a slower car there → go to the side with more room, otherwise brake. A car beside him → keep to his half. First bend → more distance.
- Put back on the road as in step 1.

**Picture.** One list of other cars instead of one more copy of the shader text for each.

- World shaders: an array of up to 7 others in the frame data (place, axes, lamps, flame) and a loop with an early way out by distance. `two.ts` goes away or shrinks to that loop.
- Drawing: one set of uniforms per visible car. The effects that exist once for "his" become short lists.
- Detail by distance from the camera:

| | Nearest 2 | Next ones up to 60 m | Farther away |
| --- | --- | --- | --- |
| Shape | full, dents, glass | full or coarse as today (`NEAR` 14 m), dents | coarse |
| Shadow | own sharp map | soft patch under the car | soft patch |
| Lamps on the road | yes | yes | only the lamps themselves |
| Spray, dust, flames | full | small | none |
| Tyre tracks, bits | yes | tracks | none |

  On Low and Medium one car less in the first column. Changing over must not pop: fade over about half a second.
- Smoothing over time (`taa.wgsl`) knows the movement of one other car by its tag 0.875. Give the cars tags between 0.75 and 0.87 with a table of their movements.
- **Paint:** no picture per car. Mask of what is paint once, colours and start number per car as numbers in its uniforms, figures from one small sheet. Eight liveries in one data file: 84 as today, 17 as today, and 5, 23, 38, 46, 61, 90 in colours that are easy to tell apart. Fallback: 2048 × 2048 copies.

**Sound.** The two nearest cars have a synthesiser, with a soft change when another one comes nearer. Never more than two.

**Screen.** Place (3 / 8), lap (2 / 4) on circuits, gap to the car in front and behind, all cars on the map. The result shows all cars; those still driving are filled in as they arrive behind the page. Going on before that gives them a time worked out from how far they are.

**Menus.** Rivals 1, 3, 5, 7 in Single race and Rally cup, 7 as default on Elgring, 3 on the other stages. The Nordic cup stays a sum of times.

**Replay** shows all cars.

**Gate**

- `field.test.ts` with 8 cars: 20 races on Elgring and 5 on each other stage. At least 95 of 100 bots arrive without being put back more than once; nobody stands still for longer than 5 s; Expert is faster than Hard, and so on; the same seed gives the same result.
- Cost with 8 cars on the grid, High, 1920 × 1080, on this PC: under 16 ms per picture, and not more than 250 MB of additional graphics memory. If not, fewer cars in the first column of the table, then in the second.
- In the running game: a whole race with 7 bots on Elgring, one on Granlia, one cup, at Low and at Ultra. Look at pictures of the grid, the first bend, a pile of cars, the replay and the result.

**Fallback:** if eight do not pass and four do, the menu offers up to 3 rivals, and rooms in step 5 hold four. Write down what is in the way.

## Step 4: online for two from the menu

This step puts today's race for two behind real pages. Doors, pages, stage choice and release stay for step 5; only the way the race itself is decided changes there. So the room page draws a *list* of drivers, and the messages of the room (who is here, stage, ready) are kept apart from those of the race.

- **Page *Online*:** *Create room* and *Join with a code* (six letters, also by gamepad). World times stay reachable.
- **Room:** stage, time of day, weather, contact. Only the one who opened it can change them; the other one sees it at once and loads the stage. *Ready* is off until both have the same stage. Code and *Copy link* as now.
- The link still opens the room directly. Leaving leads back to the menu.
- **Release:** the switch in `world/wide.ts` that keeps races out of a release goes away. Of all the parameters in the address, a release listens only to `race`, with a valid code. `tools/drive.mjs release` expects the opposite today: change that check, and keep all others (no F10, no other cars, nothing for tests).
- Without a server for rooms (or offline) the page says so in one line, and everything else works.
- `docs/hosting.md`: what the server needs for rooms. Do not put anything online.

**Gate:** `duel`, `rooms` and `online` tests pass. `tools/duel.mjs` learns the way through the menus: page A creates a room and chooses Elgring by day, page B opens the link, both race with contact to the result and once more, one leaves. The same on the finished release (`npm run release`, served by `tools/serve.ts`).

## Step 5: online for eight, with a referee

**The idea.** One program decides about the whole race: the referee. Players send only what they do with wheel and pedals. The referee drives all cars, people and bots, and tells everybody where they are. The own car still answers at once, because the own computer works out the same steps in advance. Nobody has to agree with anybody about a hit, nobody can lie about a place or a time, and it does not matter who leaves.

The referee is the `Field` of step 1 with lines to the players instead of a picture. There is no second set of rules.

**New files**

| File | What |
| --- | --- |
| `src/net/referee.ts` | `Referee`: a `Field`, a clock, up to eight seats with a `Line` each. No browser, no Node in it: it only gets messages and the time |
| `src/net/player.ts` | `Player implements Mate`: the other end, on the page of the player. Own car in advance, the others from the referee's words |
| `tools/referees.ts` | worker threads that run the races of `tools/serve.ts` and of the dev server. `rooms.ts` stays the door: code, seats, waiting line |

**Up: what a player sends.** Changes of the controls with the step at which they count, as in the record of a run (`record.ts`: already rounded, a few bytes each). Every message repeats the last ten changes, so a lost one does no harm. Up to 60 messages a second, aim under 10 kB/s.

**Down: what the referee sends.** To each player the words of the cars (`carry`, 580 bytes): cars within 40 m 30 times a second, up to 150 m 10 times, farther away 5 times, the own car 10 times. With them the controls that each car had. Aim under 100 kB/s. What must arrive goes the sure way: start, dents, fallen posts, penalties, laps, places, results.

**Time.** The player's own car is ahead of the referee by the way there plus a small cushion (start with 30 ms, let it follow the measured delay), so that the controls arrive before they are needed. Controls that come too late count from now on. The referee waits for nobody.

**The own car.** The page keeps its own controls and exact saves of its car for the last second (`Past` shows how). When the referee's word for step T differs from the save of step T by more than a little (start with 2 cm, 0.3°, 0.1 m/s), take the referee's car, drive it again with the own controls up to now, and let the picture pass over within a tenth of a second (`off` and `tilt` in `rival.ts` do that already). While nobody touches anybody there must be nothing to correct.

**The other cars.** As in `rival.ts` today: start from the last word and drive the missing steps with the last known controls, so that they are seen and hit where they are now.

**Seats**

- 8 per room; the waiting line stays. Empty seats get as many bots as the opener wants. For the players there is no difference between a bot and a person, except the name.
- No controls for 2 s, or the line is cut: the referee lets a bot take the wheel. The seat is kept for 45 s. Whoever comes back with his key gets the car where it is now. After 45 s the bot drives on to the finish. (It's Poo Time keeps seats in a similar way; take the idea, not the code.)
- The opener may leave like anybody else; the next seat gets his rights in the room.
- Contact is a switch of the room, on or off. *Auto* is not needed any more: hits no longer depend on two computers agreeing.
- Room page with eight lines: number, name, state. Results and *Again* for all.

**Where it runs.** Tonight in our own server program on this PC. The same class can later run in a worker on the page of the opener, for friends without a rented server, or behind Steam's network. So `referee.ts` must not know what kind of line it has. The worker on the page of the opener is extra work, only if everything else is finished.

**A limit to know about.** Without a new package Node offers only WebSocket, an ordered line: one lost packet holds up all that come after it. Test both kinds of line (`race.lib.ts` can already do that: `direct`), and write down how large the difference is. A line without that waiting is a decision for another day, not for tonight.

**In this order**

1. `Referee` and `Player` in one Node program, two players, perfect line.
2. Bad lines, then bots, then eight players.
3. Real pages through `tools/serve.ts` and the dev server.
4. The room page for eight.

**Gate**

- New `test/referee.test.ts`, with the simulated network of `race.lib.ts` widened to one referee and many players. 2, 5 and 8 players; round trips of 60, 120 and 200 ms; 2 % lost; both kinds of line:
  - Whoever touches nobody is never corrected over a whole race on the line that may lose messages (the repeated changes and the cushion cover it). On the ordered line a lost packet makes the controls late, so corrections happen there: less than 10 cm in 95 of 100 cases.
  - At the end every page has the same list of results as the referee.
  - At 120 ms a hit moves the own car in the picture by less than 30 cm in 95 of 100 hits. Write the table for all three delays into `docs/race.md`.
  - The other cars are where they are said to be, as well as in the table of `docs/race.md` for the same delay.
  - One leaves. One is cut off for 20 s and comes back. The opener leaves. The race goes on each time.
  - One sends nonsense, far too much, or controls for steps long gone or far ahead: nobody else notices.
- The checks of `duel.test.ts` that still have a meaning (`start`, `drive`, `hits`, `gaps`, `news`, `talk`, `back`, `once`) pass with the referee and two players. **Only then** the menu uses the referee for two as well, and there is one system. Do not delete the old one (`online.ts`, `rival.ts`, the straight way in `link.ts`) tonight; say in the report that it can go.
- `rooms.test.ts` for eight seats.
- Cost of the server on this PC: 1, 4 and 8 races with eight cars at the same time, with contact. From paper alone one core would carry about 30; the real number goes into the log.
- Real pages: two pages with 6 bots, four pages at Low. Close one in the middle of a race and open it again.

**Fallbacks**

- Good up to four players but not eight: rooms of four.
- Hits do not feel right at 120 ms after three tries: from that delay on, a car only pushes softly (`gentle` in `meet.ts`).
- The referee does not pass at all: the menu keeps the online race for two from step 4, untouched. The referee stays in the code with its tests, without a button, and the log says what is missing.

## Step 6: close

1. Read the whole change once more as a stranger would, or have it reviewed. Fix what is wrong.
2. `npm run typecheck`, `tools/tests.mjs`, all groups of `tools/drive.mjs`, `tools/duel.mjs`, `tools/check_stages.mjs`, `npm run release` and its check.
3. Compare with step 0: tests, cost of the picture, size of the download.
4. Docs: `docs/race.md` (eight cars, bots, rooms, the referee and who decides what), `docs/stages.md` (`width`, `loop`), `docs/ui.md`, `docs/README.md`, `PLAN.md` steps 5 and 7.
5. Stop your server. Leave everything uncommitted.

**The morning report** (last entry in `docs/night-log.md`, and as the answer in the chat), short and in plain words:

- What works and how to try it in two minutes, click by click.
- What was not reached or took a fallback, and why.
- Numbers: cost with 1, 2 and 8 cars; kB/s; how far a hit moves the own car at 60, 120 and 200 ms; races per core of the server; tests.
- Decisions made during the night that the owner may want to change.
- What only a person can judge: how the bots feel, how hard the levels are, how hits feel, whether the track is fun, a race between two homes.
- A proposal for the commit message.
