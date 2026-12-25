/** Special stage 9: down the other side, fast. Low sun in the eyes at the top, mist and rain in the valley. */
import type { Recipe } from './recipe.ts';

export default {
  id: 'granlia', no: 9, name: 'Granlia', about: 'Fast downhill, out of the evening sun into the rain',

  // Long legs across the slope, joined by wide fast turns; only two hairpins.
  road: {
    head: 196, height: 165,
    plan: [
      [100], [220, 180], [70], [150, 202], [50],
      [46, 342], [50], [190, 358], [80], [130, 334], [60],
      [13.5, 176, 'h1'], [60], [160, 198], [100], [120, 180], [50],
      [44, 336], [60], [220, 356], [100], [140, 340], [30],
      [36, 178], [70], [170, 200], [110], [110, 174], [40],
      [12.5, 350, 'h2'], [80], [170, 332], [100], [200, 350], [150],
    ],
    slope: { start: -.03, legs: -.078, hairpin: -.05, end: -.02 }, legs: [230, 1950],
    crests: [[965, .5, 36]],
    finish: ['h2', 300],
  },
  // The land falls to the west, towards the sun: 160 m down to the valley floor, then a low ridge on the other side.
  mountain: { rise: [
    [-2000, 92], [-1600, 84], [-1250, 60], [-1000, 22], [-840, 6], [-720, 9], [-660, 12], [-600, 18], [-540, 33], [-480, 50], [-420, 64], [-360, 78],
    [-300, 92], [-240, 108], [-180, 125], [-120, 139], [-60, 152], [0, 162], [90, 172], [220, 184], [420, 198], [1200, 214],
  ], top: 150 },

  // Down to 1100 m the slope is open towards the west: the evening sun reaches the road and one looks over the valley. Below that the forest closes, with two gaps in it and the meadow at the finish.
  clearings: [
    [90, 20, 22], [140, 24, 27], [200, 26, 30], [250, 24, 27], [300, 20, 22], [480, -20, 22], [540, -24, 28], [600, -26, 30], [650, -22, 25], [700, -19, 20],
    [830, 20, 22], [880, 24, 28], [940, 24, 28], [1000, 20, 22], [1050, 17, 17], [1330, -16, 15], [1860, 16, 15], [2210, -18, 18], [2260, -22, 24], [2310, -20, 22], [2300, 17, 17],
  ],

  things: {
    signs: [['pass', 160, 1], ['moose', 1010, 1], ['moose', 1760, 1]],
    tape: [['h1', -22, 7, 2.9], ['h2', -24, 7, 2.9]],
    piles: [[250, -1], [620, 1], [1350, 1], [1700, -1], [2130, 1]],
  },

  // The clouds close over the third leg; from there on it is the weather of the valley.
  weather: {
    sun: [[0, 1], [900, 1], [1300, 0]],
    rain: [[0, 0], [1000, 0], [1700, .85]],
    fog: [[0, .9], [1200, 1], [1900, 1.4]], sky: [[0, 1]],
  },
  lights: ['day', 'summer'], meadow: true,
  menu: { s: 330, d: 0, steer: 0 },
} satisfies Recipe;
