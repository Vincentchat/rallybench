# The arcade mode

`settings.driving = 'arcade'`: what everybody drives. The other cars are in the F10 menu, which a release does not have. A car with weight that is easy to drive, and faster the better it is driven. Brakes into the bend and throttle out of it are worth grip; nothing else is. It has best times, a ghost and a world table of its own. The wild mode with drifts and nitro is another one: [Ultra arcade](ultra.md).

## Driving

* **Brake late, and into the bend.** The weight goes on the front wheels, the car turns in sooner and holds over 40 % more. It has to be real braking, about 11 km/h of it: a tap gives next to nothing. Let go, and the grip fades within one to two seconds.
* **Throttle again as soon as the nose points out.** The driven wheels dig in, the car holds almost a fifth more than when it only rolls, and pulls itself out of the bend. What the brakes have left comes on top.
* **Too fast is too fast.** Throttle in a bend that is too tight for the speed pushes the nose wide. The bar at the bottom says so.
* **Handbrake** for the hairpin: brake, turn in, one short pull (a fifth of a second to half a second), throttle. The tail comes round by about 45°, the car holds more and follows the road until the bend opens, so brake less than without it. Let go of it, throttle to the floor at once, and take the stick back a little: while the tail is out, the throttle pulls and pushes the car to where its nose points. "Handbrake turn" at the bottom of the picture says that the pull counted; without these words nothing of this happens. Held longer it is only a brake, and in every other bend of this stage it costs time. The foot brake alone never throws the tail out.
* **The grass** makes the tyres dirty: half the grip out there, less grip and less drive for almost two seconds afterwards. Something soft leans the car back to the road, but it is no wall: over the edge at 130 km/h and 9° costs next to nothing in the first second.

The bar at the bottom of the picture shows both halves, brake and throttle, and what they add to the grip at this moment.

**Exit boost** (*F10 → Arcade + exit boost*, not in a release). The brakes save speed, for about a second. Press the nitro button after the bend (`Y` on a GameCube controller, `X` on the keyboard, a click of the left stick on others) and a part of it comes back as one push, with the nose up and a blue flame. Pressed 15 to 20 m after going back to the throttle it is worth .1 to .2 s and about 10 km/h in a bend; too early it is worth nothing. Runs with it have their own times.

| | normal | arcade | Ultra arcade |
|---|---|---|---|
| 0–100 km/h; top speed | 3.7 s; 142 km/h | 2.9 s; 206 km/h | 2.2 s; 264 km/h with nitro |
| 100–0 km/h | 43 m | 29 m | 19 m |
| side acceleration: rolling / throttle / braked into it | .85 g | 1.31 / 1.55 / 1.89 g | 1.9 g, 2.9 g in a drift |
| full brake and full stick: angle of the car | | 16° | a drift, 30° to 50° |
| the computer drives the stage in | just under a minute | 39.9 s | 31 s |

## Does it pay to drive well?

That was the point, so it is measured. One bend, every technique with the best points for braking and throttle that a search can find (`bend` in the test does one of them):

| bend, slowest place | braked before it | only lifted | never lifted | braked into it | the same with exit boost |
|---|---|---|---|---|---|
| 244 m, 105 km/h | 5.45 s | leaves the road | leaves the road | **4.26 s** | 4.12 s |
| 470 m, 108 km/h | 4.50 s | 5.42 s, 5 m wide | leaves the road | **4.19 s** | 3.98 s |
| 848 m, 85 km/h | 5.30 s | 5.24 s, 5 m wide | leaves the road | **4.23 s** | 4.01 s |

And the whole stage, driven by people made of code who see late and make mistakes; the one in the middle of six (tricks: of three):

| | |
|---|---|
| brakes into the bends, on a pad | 40.1 s |
| the same with keys | 40.9 s |
| brakes before the bends | 41.3 s |
| beginner: slow reactions, misjudges speeds | 42.5 s |
| lifts through every bend | 43.6 s |
| both pedals at once | 48.7 s |
| never brakes, only lifts | 44.4 s |
| flat out, pad; keys | 52.5 s; 44.9 s |
| handbrake instead of the brake | 44.1 s |
| flat out with the handbrake | 55.9 s |
| the first one, with one pull at the hairpin | 39.6 s |
| the first one, with a pull in every bend | 47.3 s |

**The handbrake** in the three tight bends, the best that a search could find (brake and throttle points, moment of the pull, .35 s long; `pull` in the test, another entry speed than in the table above):

| | without | with one pull |
|---|---|---|
| 848 m, radius 43 m, the hairpin | 4.18 s | **3.51 s** |
| 470 m, radius 66 m | **4.09 s** | 4.29 s |
| 244 m, radius 61 m | **4.22 s** | 4.37 s |

In the hairpin the pull saves about .6 s when it begins 50 to 30 m before the slowest place, .2 s from 60 m, .4 s from 20 m, nothing from 10 m. Held for .2 to .6 s it saves .5 to .7 s, for .9 s still .3 s. To brake before the bend and then pull is a good way; to stay on the brake a little into the bend and pull while it is let go is about .2 s quicker still. Throttle already during the pull changes nothing.

The perfect line is one thing, people are another. Eighteen of them through the hairpin, each time a little more daring: with the foot brake they are at their best 10 % faster than usual (6.14 s from 742 to 940 m), and with 20 % more nine of them leave the road. With one pull, and `hook` and `drive` at 0, all of them stay on it even with 25 % more, in 5.9 s. With `drive` at 14.5 and `hook` at 20 they are a little faster (5.8 s), and still all of them stay on it. With `hook` at 40, the default, 8 to 13 of them touch the grass on the inside (5.9 s): they steer as before and do not know that the car now goes to where its nose points. Those who steer less from the start (they expect 21 m/s² instead of 13) do it as quickly as the others, and only one or two of them get there. So 40 is for somebody who takes the stick back in time.

Tricks that used to work, and what stopped them:

* *Weaving on a straight* gave the grip and pull of a bend. The pull is only there where the road itself bends (at first it looked at the way back to the middle of the road, and somebody who weaves always has one); the best weave is worth .01 s now.
* *The soft wall as a brake.* Whoever let it catch him was faster than whoever braked. That is what the dirty tyres are for. For a while the wall itself braked as well, with more than 1 g, and that felt like hitting something; the dirty tyres are enough.
* *Both pedals.* The brake takes the drive away.
* *Stab the brake and boost* on a straight. The boost gives back less than the brakes took; the more often, the slower.

## How it works

`src/physics/arcade.ts`, class `Arcade`, one step of it before every step of the car. Tyres, springs, engine and road do most of the work, with the numbers of `ARCADE_CAR`: 480 hp, and springs soft enough to show where the weight is (5° of roll, the nose goes down by 2.5°). An invisible hand on the body (`Hand` in `car.ts`) adds what is missing. It can do less than the tyres (`most`, 1 g) and it is lazy (`mass`, .13 s; half of that with the weight on the nose), and this is why the car feels heavy.

* **nose**, 0 … 1: speed that braking really took (`need`), fading with `fade`. Side force × 1 + `bite`, a quicker turn-in, a little angle (`trail`).
* **dig**, 0 … 1: throttle in a bend, needs `digIn` to build up. `grab` for the side force, `pull` along the road.
* **wide**, 0 … 1: the road asks for more than the car can hold. Takes `dig` away, and `plough` of the side force under throttle. It looks at the bend of the *road*, not at the stick: full stick on an open piece is no mistake.
* **dirt**, 0 … 1: beside the road. `mud` of the grip and `bog` of the drive are missing until it has come off (`clean`).
* **whip**, 0 … 1: one short pull of the handbrake where the *road* has a radius below `tight` (here, or half a second further on), with the stick into the bend. Needs `throw` seconds to build up, is lost when the pull gets longer than `tug`, fades slowly (`stay`) while the road stays tight and within .35 s where it opens. The next pull counts after a second without. Side force + `whip`, but only near full stick, so that the car does not dart to the inside; and the car takes the bend by itself (`carry`), because everybody steers back for a moment while the tail swings. That moment used to cost more than the pull was worth. Without the handbrake nothing of this runs.
* **hook, drive**, m/s²: while a hairpin pull counts (`whip` runs) and for up to 1.2 s after it, `hook` turns the way of the car towards its nose without making it slower, and `drive` pushes along the nose: 14.5 is one and a half g more than the engine gives, and takes .3 s off the hairpin. Both need the throttle and no brake, and both go with the angle: at 40 the hook gives 2 g at 33°, 1 g at 20° and nothing below 10°, so it is over after about .7 s. A pull longer than `tug` ends `whip`, and the hook fades from then on, even while the lever is still held. Bends in which the handbrake does not count stay as they are to the last digit, because nothing of this runs there. More than 40 brings nothing reliable: 80 is quicker in some lines, slower in others, and hardly stays on the road. F10 → Handbrake → *Slide: grip to the nose*, *Slide: push out*.
* **Angle.** A soft spring between the nose and the angle that is asked for (`hold`, `calm`). It lets go slowly while the stick still holds the bend (`back`): it used to snap back after the handbrake.
* **Help.** With the stick let go the car takes part of the bend by itself (`road`). Where a mistake would lead off the road within half a second, a part of it is taken away (`edge`). Neither can do more than the grip that is there.
* **Beside the road** something leans against the car (`guide`, m/s² per metre and for every m/s to the outside). It begins `verge` metres after the edge, grows to its full force over `ease` metres, and takes only `rub` of its push from the speed. The numbers are measured on a bare road with grass beside it (`edge` in the test), foot down, in the first second after the edge:

| over the edge at | speed lost, before → now | hardest braking in a tenth of a second |
|---|---|---|
| 100 km/h, 9° | gains 3 → gains 9 km/h | .5 → 0 g |
| 130 km/h, 9° | 10 → gains 3 km/h | 1.4 → .1 g |
| 160 km/h, 9° | 23 → 4 km/h | 2.2 → .5 g |
| 130 km/h, 14° | 35 → 7 km/h | 3.2 → .8 g |

* **Exit boost.** `saved` is what the brakes took, `keep` how long it stays; the button turns it into `kick`, one push that fades within `kickTime`. It does not push beyond the top speed.

The rules for the brake and the exit come from a racing game with hovering ships ("brake plant", "boost kick").

Everything runs with the steps of the physics and with the functions of `num.ts`, so a run can be written down and driven again to the last digit. The exit boost is a car of its own for records and tables (`driving` 'boost', `result.arcade` and `result.boost`), so its runs never stand beside those without it. The steering help does nothing here; the steering speed of the stick is for the normal mode and the simulation.

## Turning the numbers

F10 shows Weight, Body, Handbrake, Exit boost (when it is on), Road, and Grip and Car as usual. *Copy JSON* gives the names of `ARCADE` and `ARCADE_CAR` in `params.ts`. As everywhere, a run that was tuned does not count. Changed numbers change the fingerprint, so a new world table begins; those of the other cars stay.

| what you want | slider |
|---|---|
| heavier, lazier | Body → *Laziness* up |
| more reward for braking into the bend | Weight → *Brake: tighter* up |
| the bonus with a shorter stab of the brake | Weight → *Brake: speed it takes* down |
| more pull out of the bend | Weight → *Throttle: more pull* up |
| more slide | Body → *Tail on the brake*, *Tail under power* up |
| more, or less, reward for the handbrake in the hairpin | Handbrake → *More grip* |
| the car darts to the inside after the handbrake | Handbrake → *Slide: grip to the nose* down: 20 is as quick and forgives much more |
| the car pushes itself out of the hairpin harder, or less | Handbrake → *Slide: push out* |
| the edge of the road holds the car more, or less | Road → *Soft wall* |
| leaving the road costs more, or less | Road → *Speed lost at the wall*; above 40 % it feels like hitting something |
| the handbrake helps in wider bends, too | Handbrake → *Tight means* up: the next bends have 61 m and 66 m |
| a bigger jump out of the bend | Exit boost → *Push*, *Nose up* up |

`node test/arcade.test.ts` measures all this: the weight, the angles, one bend with every technique, people and tricks over the whole stage, records, and that the other cars come back to the last digit.
