# Main menu: mockups

Two rounds: A, B and C first, then the more modern D, E and F after a look at the menus of Forza Horizon 6, Screamer, NFS Unbound, EA Sports WRC and Assetto Corsa Rally. The car is called VARG R4; "VARG 84" in the first round was a mistake.

Made with the image tool of Codex. The references are pictures of the running game: [front](refs/car_front.jpg), [low](refs/car_low.jpg). Every prompt is the common part and one direction.

## Common part

```text
Create ONE finished high-fidelity UI mockup: the MAIN MENU of a PC rally racing game, as a real 16:9 landscape in-game screenshot at 1920x1080, seen straight on, edge to edge. No monitor, no frame, no presentation board.

REFERENCE IMAGES: both show the real in-game car and the real in-game world. Keep this exact car: small boxy 1980s-style white hatchback with wide arches, red and navy livery stripes, number 84 on the door, four round auxiliary lamps between two square headlights, gold wheels, red mirrors. Keep the photographic real-time look of the Nordic autumn forest and narrow old wet tarmac road. The scene must look like it is rendered live by the game behind the menu.

MOOD: epic, modern, arcade. Big energy, huge confident shapes, instantly readable from a sofa. A premium 2026 arcade racer, not a simulator and not a web page.

EXACT TEXT, spelled exactly like this, nothing else written anywhere in the interface:
- Game logo: OPEN RALLY
- Four main buttons, in this order: RALLY CUP / SINGLE RACE / TIME ATTACK / ONLINE
- RALLY CUP is the selected button and is unmistakably highlighted.
- Car card: VARG 84, with a button GARAGE
- One controller hint: a round A button followed by the word Select
- Three small icon-only buttons in the top right corner: trophy, puzzle piece, gear. No labels on them.

INTERFACE RULES: every main button has one bold simple icon: trophy cup, chequered flag, stopwatch, globe. All four buttons are the same size and perfectly aligned. Generous outer margin. The interface never covers the front of the car. Crisp vector-like edges, flat solid colours, strong contrast. It has to be buildable with HTML and CSS on top of a live 3D scene: no baked glows on letters, no glass blur, no neon grid, no purple, no fake small print, no level or XP bar, no currency, no real car makers or real sponsors, no watermark.
```

## A

![A](A.png)

```text
DIRECTION A - FULL ATTACK.
Scene: the car in a wild powerslide out of a bend straight towards the camera, very low camera close to the road, front wheels on opposite lock, a huge fan of water spray and autumn leaves thrown up behind it, low golden evening sun shining through the spray, forest streaking with motion blur, all lamps burning. The car fills the right two thirds and nearly bursts out of the picture.
Interface: logo top left, very large, heavy wide italic sans letters in white leaning into the speed, the word RALLY bigger than OPEN, cut by one clean diagonal slash. Below it the four buttons stacked on the left as wide slanted parallelogram bars. Unselected bars: near-black. Selected bar: solid rally-sign yellow with black text, longer than the others and ending in an arrow point like a rally direction sign. Car card at the bottom right as a slanted near-black plate with a yellow GARAGE button. Colours: near-black, white, rally-sign yellow only.
```

## B

![B](B.png)

```text
DIRECTION B - LIVERY.
The graphic language is the paint of the car itself, blown up to the size of the screen. Enormous diagonal stripes in signal red, deep navy and warm white sweep across the whole screen from bottom left to top right, like a gigantic racing livery. The live scene shows through the wide opening between the stripes: the car leaps over a crest, all four wheels off the ground, seen from the front three-quarter side, bright crisp autumn daylight, valley and forest far below, gravel and leaves flying. The car breaks out of the opening and overlaps the stripes, so it feels three-dimensional.
Interface: logo top left on the warm white stripe area, massive, heavy condensed upright capitals in navy, with RALLY in signal red, tightly stacked in two lines. The four buttons stacked at the left as thick slanted blocks following the exact angle of the stripes: unselected warm white with navy text, selected solid signal red with white text and pushed out to the right. Car card at the bottom right in navy with a red GARAGE button. Colours: warm white, navy, signal red only.
```

## C

![C](C.png)

```text
DIRECTION C - NIGHT STAGE.
Scene: night special stage in heavy rain. The car charges head-on towards the viewer over a crest, centred and slightly above the middle, six lamps blazing with thick white light beams cutting through rain and mist, wet road mirroring the light, dark spruce forest, a line of spectators as black silhouettes holding burning red flares on both sides, red smoke drifting over the road. Monumental, cinematic, symmetrical.
Interface: the logo is centred at the top, very wide, on one line, heavy extended capitals in pure white. The four modes are a row of four tall slanted panels side by side along the lower third of the screen, from margin to margin, separated by thin gaps. Each panel shows its own darkened picture of the game: a podium trophy, two cars side by side, a lone car against the clock, cars of several players from above; the icon and the big mode name sit at the bottom of the panel. The selected panel RALLY CUP is taller than the others, in full colour, with a solid flare-orange base plate and black text. Car card small in the top left corner with an orange GARAGE button. Colours: black, white, flare orange-red only.
```

## D, E, F

The [common part](briefs/_style.txt) forbids italics, slanted bars and stripes. `node tools/mockup.mjs main-menu D` draws one again.

![D](D.png)

[D, The Big Word](briefs/D.txt)

![E](E.png)

[E, Tiles](briefs/E.txt)

![F](F.png)

[F, Cinema](briefs/F.txt)
