# Online races

Up to eight drive at the same time, on every stage and in every light: people, and computer drivers in as many of the empty seats as the host wants. Everybody can hit everybody. One program decides about the whole race, **the referee**. The players send only what they do with wheel and pedals.

**The way there:** *Online* in the menu, then *Create room*. *Copy link* gives the address for the others; they can also write the six letters of the code under *Join with a code*. A [release](app.md#release) has all of it. It needs a server that knows the rooms (`npm run dev` and `tools/serve.ts` bring them along, see [hosting.md](hosting.md)); without one the page *Online* says so, and everything else works.

**What lies ready without a page:** the first online race of this game, for two and without a referee ([below](#the-race-for-two-without-a-referee)), the search for an opponent and the [voice chat](voice.md). All of them pass their tests.

| File | Content |
| --- | --- |
| `src/net/referee.ts` | `Referee`: the race itself (a `Field`, as against bots), a clock, up to eight seats with a line each. It knows no browser and no Node |
| `src/net/player.ts` | `Player`: the other end, on the page of a player. The own car in advance, the others from the referee's words |
| `src/net/words.ts` | what goes over the line as bytes: controls, states of cars, several of them in one message |
| `src/net/room.ts`, `code.ts` | what the host has chosen, cleaned of everything that makes no sense, and a seat as the pages show it; codes of rooms |
| `src/net/wire.ts` | the line of a page to the server: two WebSockets, opened again by themselves |
| `tools/eight.ts` | the door of a room: who sits where, who waits, who may come back |
| `tools/referees.ts` | the threads of the server that drive the races |
| `src/app/room.ts` | `Room`: what is agreed upon, a new race for every stage, and what the interface asks of all that |
| `src/ui/menus/room.ts`, `src/ui/place.ts` | room, menu during the race, result; the place below the clock |
| `src/game/rival.ts`, `clock.ts` | somebody else's car, driven on from the last word about it; what time it is on the other computer |

## The room

A room has a code of six letters and figures and lives longer than a race. **Who has opened it is the host and chooses** stage, time of day, weather, contact, the number of bots and their level. The others see it at once, their pages load the stage, and *Ready* works as soon as a page has it. When all who are there have said *Ready* the race begins. When the host leaves, whoever sits on the next seat is the host.

The seat is the car: its number and its colours stand in `src/game/liveries.ts`. Bots stand in front on the grid, the best of them first, the people behind them, in every race another one ahead. The address gets `?race=CODE` while one is in a room, so that the page can be loaded again. A race never goes to the world board or to the best times of this computer.

* **Eight are there already.** The next ones wait in line and get a seat as soon as one is free, without loading the page again.
* **Somebody loses his line, or closes his page in the middle of a race.** After two seconds without controls the computer takes the wheel. The seat is kept for 45 s. Whoever comes back has his car where it is now, also with a page that he has loaded again (his key lies in the browser for that long). After 45 s the bot drives on to the finish, and the seat is free.
* **Somebody leaves the race** (*Esc*, *Leave race*): the computer drives his car to the finish, he waits in the room.
* **Somebody is far behind.** 30 s after the first one, bot or not, the race is over for all (`LAST` in `src/game/field.ts`). Until then the seconds that are left stand below the clock of everybody who still drives. The page works them out from the time of the first one; the own clock counts the same steps as the referee's, so who is there before the 0 is in time. Whoever is still on the way gets no time, *not there* stands in the result, and his car stops where it is.
* **A forgotten tab.** When somebody waits in line, a page that nobody has looked at for 20 s gives its seat away, for 60 s during a race. One page for each who waits.
* **The server is started again:** all pages come back by themselves into a new room with the same code and the same choice.

## The referee

It is the race of `src/game/field.ts`, the same code as against bots, with lines instead of a picture. It drives all cars, 480 steps a second, and waits for nobody. So nobody has to agree with anybody about a hit, nobody can lie about a place or a time, and it does not matter who leaves.

**Up** go changes of the controls, each with the step at which it counts, already rounded. Every message repeats the last ten changes, so a lost one does no harm. 3 to 7 kB a second.

**Down** go the words about the cars: 580 bytes with the whole state of a car, down to the bend of the tyres, and what its driver does with wheel and pedals. The nearest four within 40 m come 30 times a second, others up to 150 m 10 times, farther away 5 times. What has to arrive goes as text: start, dents, fallen posts, places, results. About 100 kB a second with eight cars.

**The own car answers at once.** The page works out the same steps in advance, a little ahead of the referee: by the time that the controls need to him, and some hundredths of a second to spare, which follow the line as it is. So he has them before he needs them, and comes to the same numbers, because the physics is the same to the last bit on every computer. Only when he says something else about a step that is over (somebody has pushed the car, controls came too late) the car is put where he says, all steps since then are made again with the own controls, and the picture passes over to it within a tenth of a second. While nobody touches anybody nothing has to be corrected.

**The others** are driven on from his last word with the same physics and the same feet on the pedals, up to the moment at which the own car is. So they are seen, heard and touched where they are now. How far they are from the truth, a whole stage with two cars (`node test/referee.test.ts drive`):

| Round trip | mean | 95 of 100 pictures | 99 of 100 | worst | 99 of 100 on the road |
| --- | --- | --- | --- | --- | --- |
| at home | 2 cm | below 7 cm | 15 cm | 18 cm | 7 cm |
| 50 ms | 3 cm | 8 cm | 15 cm | 32 cm | 10 cm |
| 120 ms | 4 cm | 16 cm | 26 cm | 48 cm | 26 cm |
| 250 ms, one ordered line | 8 cm | 49 cm | 79 cm | 1.3 m | 79 cm |

Beside the road the wheels dig, and what a driver does there is harder to guess.

**A hit** is what the page cannot know in advance: the other one has turned the wheel meanwhile. How far a hit moves the own car in the picture, when the referee says how it really was (four fights of two cars and one of four for each line, 2 % of the messages lost, `node test/referee.test.ts table`):

| Round trip | Line | hits | half of them below | 95 of 100 below | worst |
| --- | --- | --- | --- | --- | --- |
| 60 ms | messages get lost | 245 | 0.2 cm | 5.1 cm | 15.8 cm |
| 60 ms | two ordered lines | 249 | 0.2 cm | 3.1 cm | 10.8 cm |
| 60 ms | one ordered line | 244 | 0.3 cm | 6.1 cm | 31.9 cm |
| 120 ms | messages get lost | 256 | 1.4 cm | 16.6 cm | 73.2 cm |
| 120 ms | two ordered lines | 225 | 0.7 cm | 12.3 cm | 32.0 cm |
| 120 ms | one ordered line | 280 | 1.8 cm | 33.5 cm | 87.5 cm |
| 200 ms | messages get lost | 282 | 4.0 cm | 45.1 cm | 109.8 cm |
| 200 ms | two ordered lines | 234 | 6.0 cm | 79.7 cm | 249.4 cm |
| 200 ms | one ordered line | 292 | 10.8 cm | 145.7 cm | 301.8 cm |

## Contact

A switch of the room, on or off. It no longer depends on the connection: the referee sees every hit once, for all. Seen from above a car is a rectangle with round corners, the one that also meets the trees; `src/physics/meet.ts` finds the pushes at up to twelve points together, with the masses of both cars.

**A late line must not hit anybody.** When words are missing, a car is driven on where nobody has driven. If a new word puts it into the own car, the two are only moved out of each other, without push, noise and dent (`gentle` in `meet.ts`), until the referee says what happened. After .9 s without a word about a car it cannot be touched and begins to fade.

## The line

Without another package Node offers only WebSockets, and they keep the order: one lost packet holds up all that come after it, for a fifth of a second or longer. Three kinds were tried in the test: messages that may get lost (what one would like to have), one ordered line, and **two ordered lines that are used in turns**. The last one comes close to the first, as the table shows, so every page opens two WebSockets. The own car is then ahead of the referee by so much that 92 of 100 messages are in time; to be ahead of the late ones as well would make all others far more uncertain.

`referee.ts` does not know what kind of line it has. It could run in a worker on the page of the host, for friends without a server, or behind another network.

* Limits: 16 rooms for each thread that drives races, eight people in line for each, 24 lines from one address (that of a seat that is kept counts as well), 160 messages and 64 kB a second from one page. When all rooms are taken the page says *The server is full* and tries again.
* **The server is held up**, because its computer has something else to do. Up to about a second nobody notices: the referee first reads what the players have sent meanwhile, then he makes up for the steps that are missing. Longer than that the race is put off by that time, and all pages begin again at the step where the referee is. What was driven in that time is lost. States of cars are left out when more than 24 kB wait on a line, and the line is given up at 512 kB.
* The players do not learn each other's internet address: everything goes over the server.
* Nothing that a page says is believed that makes no sense, and nothing about places or times. A page that sends nonsense, far too much, or controls for steps long gone does no harm to the others.

## What it costs

Races with eight cars and contact at the same time on one thread, measured on a Ryzen 7 2700X on Elgring:

| Races | 1 | 4 | 8 |
| --- | --- | --- | --- |
| of one core | 8.0 % | 34 % | 58 % |

So one core carries about 13 races, a hundred people. To each page go about 110 kB a second, 0.9 MB for a full room; from each come 3 to 7. The threads (four at most, two cores stay free) begin with the first room that needs one. A thread loads the roads of all stages once and shares them among its rooms.

## The other cars in the picture

They are as solid as the own one: mirrors in the road, shadow, lamps, wet tracks, a driver who steers, dents of their own. Meshes and textures are there once; `paint.ts` makes the other liveries out of the first one on the graphics card when a race needs them.

The shaders of the car read "the car" from the frame uniforms. For each of the others a second set is bound in which he is "the car" and the own one stands in the list of the others (`F.others`, `src/render/others.ts`), so every shader serves all of them. What the cars do to the light on the ground is drawn once per picture into two small maps from above (`crowd.ts`): that costs the same for one car as for seven.

A few things are too dear to have seven times. They go to the nearest cars and change over within half a second (`Nearest`): a sharp shadow for one car, for two at the highest levels; water, mist and dust for three, on weak graphics cards for one; the sound of an engine for two. See "Other cars" in [fx.md](fx.md), [outside.md](outside.md) and [audio.md](audio.md).

## The race for two without a referee

The first online race of this game, taken over from the original. It is in the code and passes its tests, but no page leads to it any more: `src/game/online.ts`, `src/net/link.ts`, `seek.ts`, `contact.ts`, `tools/match.ts`, `turn.ts`, the part of `tools/rooms.ts` for two, `src/ui/duel.ts`. The search for a stranger and the voice chat are built on it. When both have found their place beside the referee, the rest can go.

**Each computer decides about the car of its own player only.** Up to 60 times a second it sends a word, the whole state of its car, and the other computer drives that on (`rival.ts`, which the referee's pages use as well). Dents are worked out only where the car belongs. A contact is found twice, by both computers, from the same states and with the same physics; both remember the last second and make their steps again when a word comes late. That works well for two and gets out of hand with eight: every pair would have to agree.

* **Contact** has a third choice there, *Auto*: off when three out of four round trips take longer than 480 ms (`FIT`), on again below 400 ms. How the limit was found: `node test/race.limit.ts`.
* **The connection** goes straight from browser to browser with WebRTC where the networks allow it, else over the server; both ways are measured all the time and the quicker one is taken (`link.ts`). Two pages of one browser talk through a `BroadcastChannel`. `stun.cloudflare.com` tells each browser under which address it is seen from outside, and **the two players learn each other's internet address**. With a key for a server that hands everything on (`tools/turn.ts`, [hosting.md](hosting.md)) they do not.
* **An opponent by chance** (`tools/match.ts`, `src/net/seek.ts`): two people who are both looking are brought together, whoever has waited longest first. Both have to say yes within 15 s. Ten seconds after both are in their room the race starts by itself. While somebody looks he sees everybody who drives right now as a light on the map. Names of strangers go through the same rules as those on the board (`rude.ts`).

## Tests

* `node test/referee.test.ts [part …]`: one referee and two to eight pages in one program, with bad lines between them: nobody is corrected who touches nobody, the same results everywhere, hits, gaps in the line, somebody leaves, comes back, comes too late, sends nonsense, the server is held up. `table` prints the table of the hits above. `test/referee.lib.ts` is the network.
* `node test/eight.test.ts [part …]`: the door of a room with eight seats over real WebSockets: seats, the line in front of it, limits, what a stranger can do to the memory, a race, a thread that gets no time for up to .9 s.
* `node test/room.test.ts`: what is agreed upon in a room, and what the address may say in a release.
* `node test/field.test.ts`: the race itself, with bots, see [ui.md](ui.md) and `src/game/field.ts`.
* `node tools/duel.mjs [people=2] [bots=1] [stage=Elgring] [time=Day] [out=shots/duel]`: the whole way between two to eight real pages of the game, by keyboard from the menu on: create a room, *Copy link*, the others open it, another stage, bots, names, *Ready*, countdown, race, the menu during the race, one closes his page and comes back, finish, results, once more, leave. Pictures of all pages. Needs the dev server. `release=1 base=http://localhost:8484/` does the same with a finished release.
* `node tools/crash.mjs out=shots/crash what=cut,side net=100 look=own,chase,drone`: accidents of two cars picture by picture, needs the dev server. The cases are in `test/crash.page.ts`.
* `node test/audio_race.ts`: how loud another car is against the own one, and what it costs.
* Two windows on one computer: `npm run dev`, open `/?race=`, *Copy link*, open the link in a second window. A window that is covered completely gets no pictures from the browser: put them side by side.
* The race for two without a referee: `node test/duel.test.ts [part …]`, `node test/race.limit.ts [pings]`, `node test/rooms.test.ts`, and `node test/link.ts` with the dev server.
