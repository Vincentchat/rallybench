/** What a stage is made from. One file in this folder per stage, one command that makes everything else out of it:
 *
 *    npm run stage NAME            docs/stages.md explains the whole
 *
 *  Only plain data, no functions. s = metres along the road from its beginning, d = metres to the right of its middle (- = left). World: x east, y north, z up. */
import type { Shot } from '../src/game/cameras.ts';
import type { LightId } from '../src/world/lights.ts';

/** [s, value] in the order of the road; straight lines in between. */
export type Curve = [s: number, value: number][];
/** [metres] = straight on. [radius, compass direction at the end of the bend, name] = a bend: it turns right when the direction grows, left when it falls. Every bend under 20 m of radius is a hairpin and needs a name (h1, h2, …): it gets wider, flatter, and signs. */
export type Piece = [metres: number] | [radius: number, to: number] | [radius: number, to: number, name: string];

export interface Recipe {
  /** Same as the name of the file, small letters: also the folder in public/assets/ and ?stage=… in the address. */
  id: string;
  /** number of the special stage, no two may have the same */
  no: number; name: string;
  /** one line for the page on which one chooses */
  about: string;

  road: {
    /** compass direction of the first metres: 0 = north, 90 = east */
    head: number;
    /** The road from piece to piece. It has to fit into 760 x 760 m, may be 3000 m long, and two legs need 24 m between them. `npm run stage NAME plan` checks it and draws a map. */
    plan: Piece[];
    /** Metres of tarmac from edge to edge; missing = 4.9, the road of the first stage. A road for races is wide enough by itself, so nothing is moved for them (src/world/wide.ts). */
    width?: number;
    /** A closed circuit of four laps. The plan has to turn by 360 degrees in all and to come back about to where it began: the builder makes its straights a little longer or shorter until the end meets the beginning, and the lap a multiple of 240 m.
     *  `start` is the line of every lap, a finish is not needed, and of the slopes only what is left after the lap is as high as it began. Weather is the same all the way round. */
    loop?: true;
    /** height of the beginning, m */
    height: number;
    /** Slopes, .10 = 10 %, + uphill, - downhill: at the start, on the legs, in the hairpins, behind the last one. */
    slope: { start: number; legs: number; hairpin: number; end: number };
    /** where the slope of the legs begins and ends; missing = from the first hairpin to the last one */
    legs?: [from: number, to: number];
    /** Humps in the road: place of the top, height, length, all in metres. .5 m on 30 m lifts a fast car, a negative height is a dip. */
    crests?: [s: number, height: number, length: number][];
    /** Place of the car at the start; missing = 60. */
    start?: number;
    /** Where the clock stops: metres, or [name of a hairpin, metres behind its end]. The road goes on for at least 120 m, or nobody could stop. */
    finish?: number | [behind: string, metres: number];
    /** split times, shares of the whole length; missing = .25 .5 .75 */
    splits?: [number, number, number];
  };

  mountain: {
    /** Height of the land by x, from far in the west to far in the east. The builder bends it to the road and says by how much: under 15 m looks natural. */
    rise: [x: number, height: number][];
    /** height at which the high forest begins to thin out: pines and birches instead of spruces */
    top: number;
    /** only for stages from before the builder: metres of fine ground around the road */
    margin?: number;
  };

  /** Where no trees stand: place, distance to the side, radius. For views, and so that the low sun (from the west-north-west) reaches the road. Between the legs of a hairpin and in front of the cameras it is free anyway. */
  clearings: [s: number, d: number, radius: number][];
  /** how much sky there is, 0 = dense wood, 1 = open land, for sound and rain; missing = follows from the clearings */
  open?: Curve;

  things?: {
    /** side: 1 = right, -1 = left */
    signs?: [what: 'moose' | 'pass', s: number, side: 1 | -1][];
    /** tape for spectators outside of a hairpin: its name, first post behind its beginning (- = before), how many posts, metres from the edge */
    tape?: [hairpin: string, from: number, posts: number, out: number][];
    /** piles of timber, near this place if there is room */
    piles?: [s: number, side: 1 | -1][];
  };

  /** sun: 0 = closed sky, 1 = the low evening sun; also decides how much of the evening's light there is. rain 0 … 1, fog 1 = the mist of the first stage, sky = brightness. */
  weather: { sun: Curve; rain: Curve; fog: Curve; sky: Curve };
  /** Other times of the day than the evening, by their names in src/world/lights.ts. Each is baked for the whole road and adds some megabytes. */
  lights?: LightId[];
  /** true: in every light that is green (summer) a meadow of five grasses and clovers stands on the verges and in the clearings. A step of its own: npm run stage NAME meadow */
  meadow?: boolean;

  /** where the car stands behind the menu: best in front of a view */
  menu: { s: number; d: number; steer: number };

  /** Where the photo of the stage is taken: place of the car, degrees around it (0 = from in front, 180 = from behind), metres from it, metres above the road. Missing = from behind, at the place of the menu. */
  photo?: { s?: number; out?: number; dist?: number; up?: number };

  /** Cameras of the replay from start to finish; missing = the builder places them (pipeline/builder/shots.mjs). A list that is given here is taken as it is. */
  shots?: Shot[];

  /** All that follows from the rest and hardly ever needs a word. See the interface Stage in src/world/stages.ts. */
  fine?: {
    shortcut?: number; haze?: [number, number]; probe?: [s: number, d: number, speed: number][]; probeArcade?: [s: number, d: number, speed: number]; warm?: [number, number, number, number, number, number];
    /** the sharp part of the sun: u0, a0, u1, a1 (docs/sun.md); missing = wherever the sun shines on the road */
    sun?: [number, number, number, number];
  };
}
