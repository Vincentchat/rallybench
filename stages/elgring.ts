/** The rallycross track: a closed circuit of four laps in a clearing in the wood, wide enough for eight cars at once. */
import type { Recipe } from './recipe.ts';

export default {
  id: 'elgring', no: 10, name: 'Elgring', about: 'Rallycross: four laps round a clearing, wide enough for eight',

  // Down the long straight into the first bend, to the hairpin at the far end, back through a left and a right, and round the fast bend onto the straight again.
  road: {
    width: 13, loop: true,
    head: 90, height: 14, start: 90,
    plan: [
      [252], [34, 205], [112],
      [17, 380, 'h1'], [18], [30, 255], [24],
      [56, 295], [6], [46, 240], [44],
      [62, 450],
    ],
    slope: { start: 0, legs: 0, hairpin: 0, end: 0 },
    // the far end lies 3 m higher; the short one is the crest before the fast bend
    crests: [[450, 3, 520], [712, .4, 34]],
  },
  // A flat basin with wood rising all around it.
  mountain: { rise: [[-2000, 90], [-1100, 62], [-650, 40], [-400, 24], [-250, 16], [-60, 13], [150, 13], [340, 16], [560, 27], [900, 48], [2000, 90]], top: 150 },

  // The whole infield is open, and there is a strip of grass around the outside: from every bend one sees the others across the clearing.
  clearings: [
    [20, 46, 42], [80, 46, 42], [140, 46, 42], [200, 44, 40], [250, 42, 38], [345, 32, 28], [390, 30, 26], [545, -26, 24], [800, 55, 50], [880, 55, 50],
    [30, -22, 20], [80, -23, 21], [130, -23, 21], [180, -23, 21], [230, -22, 20], [300, -24, 21], [360, -21, 18], [415, -20, 17], [475, -24, 20], [620, -20, 17], [670, 22, 20], [710, -21, 19], [770, -23, 21], [830, -24, 22], [890, -24, 22], [940, -22, 20],
    // round the camera at the hairpin
    [482, -13, 8],
  ],

  things: { tape: [['h1', -26, 9, 2.9]] },

  weather: { sun: [[0, 1]], rain: [[0, 0]], fog: [[0, .9]], sky: [[0, 1]] },
  lights: ['day'],
  menu: { s: 60, d: 2.2, steer: 0 },
} satisfies Recipe;
