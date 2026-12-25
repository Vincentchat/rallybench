/** The eight liveries of a race: start numbers and colours. The first one is the car of the solo game, as it was baked; the others are made of it on the graphics card (src/render/paint.ts).
 *  Whoever has seat k in a race drives livery k. The menus and the map take their colours from here too. */

/** Colours as #rrggbb. body: where the first car is cream, stripes: its red, rear: its navy, roof: the number on the roof, which stands on the colour of the rear. */
export interface Livery { number: number; body: string; stripes: string; rear: string; roof: string }

export const LIVERIES: readonly Livery[] = [
  { number: 84, body: '#e4dccc', stripes: '#9e1418', rear: '#131f4a', roof: '#e4dccc' },
  { number: 17, body: '#0f4a31', stripes: '#e8e2cf', rear: '#d9a51e', roof: '#0f4a31' },
  { number: 5, body: '#e3ab0c', stripes: '#1b1a18', rear: '#1b1a18', roof: '#e3ab0c' },
  { number: 23, body: '#cf4a12', stripes: '#efe9da', rear: '#efe9da', roof: '#1f2a44' },
  { number: 38, body: '#4f97c6', stripes: '#f2ede0', rear: '#12304f', roof: '#f2ede0' },
  { number: 46, body: '#2a2c31', stripes: '#c9d13a', rear: '#b4b8bc', roof: '#1c1d20' },
  { number: 61, body: '#a5151c', stripes: '#efe9da', rear: '#5c0b10', roof: '#efe9da' },
  { number: 90, body: '#6b3a94', stripes: '#e6c23c', rear: '#e6c23c', roof: '#3a1c56' },
];
