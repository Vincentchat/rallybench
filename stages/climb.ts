/** Special stage 8: up the mountain above the first stage, eight hairpins, 126 m higher at the top. */
import type { Recipe } from './recipe.ts';

export default {
  id: 'climb', no: 8, name: 'Trollkleiva', about: 'Up the mountain, 8 hairpins, 121 m of climb',

  // The mountain rises to the east; the legs fan apart so that there is forest between them.
  road: {
    head: 30, height: 2.6,
    plan: [
    [92], [150, 6], [34], [105, 40], [46], [120, 14], [40],
    [13.2, 168, 'h1'], [46], [130, 183], [110, 165], [34],
    [11.2, 8, 'h2'], [48], [95, -7], [90, 13], [46],
    [14.6, 169, 'h3'], [62],
    [11.4, 9, 'h4'], [62], [260, 21], [58],
    [10.2, 177, 'h5'], [40], [150, 160], [160, 173], [26],
    [13.4, 16, 'h6'], [44], [115, 34], [42],
    [12.0, 186, 'h7'], [50], [170, 171], [28],
    [12.2, 24, 'h8'], [64], [210, 42], [56], [160, 20], [84],
    ],
    // flat in the valley, 8 to 10 % on the legs, less in the hairpins, nearly level at the top
    slope: { start: .022, legs: .092, hairpin: .052, end: .034 },
    finish: ['h8', 206], splits: [.26, .5, .75],
  },

  // The valley floor in the west, a second, lower ridge behind it.
  mountain: { rise: [
    [-1500, 74], [-1150, 92], [-800, 66], [-520, 22], [-330, 4], [-200, -1], [-80, 0], [0, 2], [70, 6], [130, 12], [190, 24], [270, 43],
    [365, 70], [440, 91], [510, 107], [580, 117], [640, 123], [720, 132], [820, 146], [960, 160], [1200, 172], [2000, 176],
  ], top: 126, margin: 190 },

  // From them one looks down on the road that one came up and over the valley, and through them the evening sun reaches the road.
  clearings: [
    [640, -13, 13], [704, -15, 17], [905, -20, 17], [945, -19, 21], [985, -21, 22], [1030, -19, 18], [1120, 15, 14], [1165, 18, 21], [1205, 17, 17], [1290, -17, 15], [1330, -20, 21], [1370, -18, 19],
    [1462, 15, 15], [1496, 20, 23], [1532, 19, 18], [1612, -20, 20], [1645, -23, 26], [1680, -25, 28], [1716, -25, 30], [1752, -26, 32], [1790, -25, 32], [1830, -24, 28], [1870, -22, 22], [1700, 12, 11],
    [1790, 14, 14],
  ],
  open: [
    [0, .30], [120, .22], [330, .15], [400, .42], [470, .25], [580, .45], [680, .3], [775, .5], [875, .5], [960, .3], [1078, .55], [1160, .35],
    [1257, .6], [1340, .45], [1414, .62], [1500, .5], [1568, .7], [1680, .8], [1800, .9], [1916, .85],
  ],

  things: {
    signs: [['moose', 236, 1], ['pass', 512, 1], ['moose', 1322, 1], ['pass', 1150, 1]],
    tape: [['h2', -22, 7, 2.9], ['h5', -24, 7, 2.9], ['h7', -24, 7, 2.9]],
    piles: [[300, 1], [930, -1], [1190, 1], [1345, -1], [1655, -1], [1745, 1]],
  },

  // Out of the rain and the mist of the valley; the clouds open on the way up, the evening sun comes over the ridge on the other side.
  weather: {
    sun: [[0, 0], [880, 0], [960, .75], [1060, .85], [1130, .15], [1200, .2], [1300, 1], [1915, 1]],
    rain: [[0, .82], [250, .90], [430, .75], [620, .62], [800, .40], [950, .15], [1040, 0], [1915, 0]],
    fog: [[0, 1.35], [300, 1.25], [600, 1.05], [900, 1], [1915, .9]], sky: [[0, 1], [1915, 1]],
  },
  menu: { s: 1636, d: 0, steer: 0 },

  // Every hairpin from another side: from its outer edge, out of its middle or from above.
  shots: [
    { name: 'start', kind: 'stand', from: -99, to: 98, s: 53.4, d: 3.0, h: .62, fov: 24, fov2: 54, near: 9 },
    { name: 'chase', kind: 'ride', from: 98, to: 188, lead: -7.6, x: -.5, z: .95, fov: 46 },
    { name: 'bend', kind: 'stand', from: 188, to: 286, s: 262, d: -3.5, h: 1.2, fov: 22, fov2: 44, near: 12 },
    { name: 'cabin', kind: 'cockpit', from: 286, to: 346, fov: 66 },
    { name: 'hairpin 1', kind: 'stand', from: 346, to: 450, s: 420, d: -8.6, h: 1.7, fov: 27, fov2: 44, near: 10 },
    { name: 'front', kind: 'ride', from: 450, to: 540, lead: 12.6, lead2: 9, x: 1.4, y: -1.6, z: .85, fov: 30, aim: [0, 1.6, .74] },
    { name: 'hairpin 2', kind: 'stand', from: 540, to: 626, s: 590, d: 8.4, h: 2, fov: 29, fov2: 44, near: 9 },
    { name: 'side', kind: 'track', from: 626, to: 712, lead: 1.8, lead2: -1.2, d: -4.7, h: .8, fov: 50, aim: [-.5, .4, .62] },
    { name: 'hairpin 3', kind: 'drone', from: 712, to: 822, lead: -13, lead2: -22, h: 8, h2: 15, fov: 58 },
    { name: 'hairpin 4', kind: 'stand', from: 822, to: 908, s: 880, d: 8.4, h: 1.9, fov: 28, fov2: 44, near: 10 },
    { name: 'wheel', kind: 'clamp', from: 908, to: 972, x: 1.66, y: .02, z: .56, fov: 62, aim: [.86, 1.34, .33] },
    { name: 'rear', kind: 'ride', from: 972, to: 1032, lead: -8.2, lead2: -7.3, x: .6, y: 2, z: .95, fov: 42, aim: [.1, -1.5, .8] },
    { name: 'hairpin 5', kind: 'stand', from: 1032, to: 1118, s: 1084, d: -8.4, h: 1.5, fov: 29, fov2: 46, near: 9 },
    { name: 'cabin', kind: 'cockpit', from: 1118, to: 1204, fov: 66 },
    { name: 'hairpin 6', kind: 'stand', from: 1204, to: 1304, s: 1257, d: -11, h: 2.6, fov: 40, fov2: 52, near: 11 },
    { name: 'side', kind: 'track', from: 1304, to: 1366, lead: 2.6, lead2: -2.6, d: -4.6, h: .9, fov: 46, aim: [-.3, .2, .62] },
    { name: 'hairpin 7', kind: 'stand', from: 1366, to: 1462, s: 1414, d: -8.6, h: 6, fov: 32, fov2: 48, near: 10 },
    { name: 'front', kind: 'ride', from: 1462, to: 1518, lead: 11, lead2: 9.5, x: -1.2, y: -1.6, z: .85, fov: 32, aim: [0, 1.6, .74] },
    { name: 'hairpin 8', kind: 'stand', from: 1518, to: 1606, s: 1574, d: 8.8, h: 1.6, fov: 28, fov2: 44, near: 10 },
    { name: 'final', kind: 'stand', from: 1606, to: 1688, s: 1686, d: -3.6, h: .8, fov: 30, fov2: 42, near: 9 },
    { name: 'drone', kind: 'drone', from: 1688, to: 1766, lead: -12.5, lead2: -34, h: 6.5, h2: 19, fov: 58 },
    { name: 'finish', kind: 'stand', from: 1766, to: 1828, s: 1839, d: -3.3, h: 1.5, fov: 20, fov2: 42, near: 14 },
  ],

  fine: { haze: [700, 1300], probe: [[372, 0, 20], [1180, .5, 24]], probeArcade: [548, 0, 22], warm: [70, 560, 1010, 1340, 1500, 110], sun: [335, -536, 731, -208] },
} satisfies Recipe;
