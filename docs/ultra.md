# Ultra arcade

`settings.driving = 'ultra'` (*F10 → Ultra arcade*, not in a release). It was called Arcade first; that is now a [calmer mode](arcade.md) with weight, and the one that everybody drives. The same road, the same rain, and a car that does what no car can do: it turns with the brake to the floor, drifts at 200 km/h and cannot spin. Chosen on a stage it begins again, behind the menu it counts at once. It has best times, a ghost, points and a world table of its own. The other cars do not notice it: their fingerprints are the same as before.

## Driving

* **Brake and steer.** The tail comes out. From then on the stick sets the angle and the throttle keeps the speed. Let the stick go and the car is straight again after about .7 s.
* **From one side to the other:** brake once more and hold the stick against the drift.
* **Nitro** is `Y` on a GameCube controller, `X` on the keyboard, a click of the left stick on others; the handbrake button does the same, because there is nothing to pull here. Drifts, jumps and trees passed closely fill the tank. The end of a drift gives a kick for nothing.
* **Points:** a drift by its angle, speed and length, "Flick" for changing sides, "Air", "Close". Drifts that follow within 2.2 s count more, up to eight times. The points are for the results, the list is sorted by time.

| | normal | Ultra arcade |
|---|---|---|
| 150 km/h, full brake and full stick for .9 s: the way turns by | 2° | 42° |
| 0–100 km/h | 3.7 s | 2.2 s |
| 100–0 km/h | 43 m | 19 m |
| fastest bend | .85 g | 1.9 g, 2.9 g in a drift |
| top speed | 142 km/h | 264 km/h with nitro |
| the computer drives the stage in | just under a minute | 31 s |

## How it works

`src/physics/ultra.ts`, class `Ultra`, one step of it before every step of the car. Tyres, springs, engine and road are those of the other modes with the numbers of `ULTRA_CAR`. On top comes an invisible hand on the body (`Hand` in `car.ts`), which looks at what the tyres did in the last step and adds what is missing:

* **Path.** The stick is a side acceleration (`corner`), on tarmac and in mud alike. The brake adds a little (`bite`), a drift a lot (`hook`): the drift is the fast way round, so that the fun way is the right one.
* **Angle.** A spring between the nose and the angle that is asked for. It works with the speed of the *car*, not with the forward part of it: that part is small in a wide slow drift, and the tail used to run away to 88° there. The largest angle of the 18 most brutal tries in the test is 51° now.
* **Edge.** Beside the road a soft wall pushes back (`guide`) and takes speed (`rub`). Without `rub` the fastest driver was one who never braked and let the wall steer.
* **Air.** The car stays level with the road below and lands on its wheels.

A change of sides needs the stick held for .11 s (`FLICK`): fingers on keys tap against a drift all the time and do not mean it.

Everything runs with the steps of the physics and with the functions of `num.ts`, so a run can be written down and driven again to the last digit, points included. The steering help and the steering speed of the stick do nothing here.

## Picture and sound

Nitro: a long blue flame (`fx/flame.wgsl`), a wider view and a trembling camera (`rush` in `game/cameras.ts`), blue light and lines at the edges of the picture (`ui/ultra.css`), a roar in the exhaust (`NITRO` in `audio/engine.ts`; 1 to 2 dB on top of the engine). `ui/ultra.ts` draws tank, drift and points from `hud.ultra`, which is null in the other modes.

## Turning the numbers

F10 shows other pages in this mode: Bends, Drift, Nitro, Road, and Grip and Car as usual. *Copy JSON* gives the names of `ULTRA` and `ULTRA_CAR` in `params.ts`. As everywhere, a run that was tuned does not count.

Changed numbers change the fingerprint of this mode, so a new world table begins; the others stay. In the browser its best run and times are still kept under the old name (`trollvei84.best.arcade`, `trollvei84.times.arcade`), so nobody lost any.

`node test/ultra.test.ts` measures all this, tries to make the car spin, presses keys at random, lets people made of code drive the stage, checks their records, and checks that the normal car comes back to the last digit.
