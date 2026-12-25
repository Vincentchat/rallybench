// @ts-nocheck – runs in Node
/** The numbers behind the page Post effects of F10, the colour tables and the lens: node test/tuned.test.ts */
import { half, parseCube } from '../src/render/post/cube.ts';
import { blurOf, opening } from '../src/render/post/focus_math.ts';
import { BARE, HOOD, LENS, NEUTRAL, PLAIN, SAVED, TUNED, keep, placeOf, putBack, read, tintOf, unsaved, write } from '../src/render/post/tuned.ts';
import { goodName, goodNumbers } from '../tools/looks_server.ts';

let bad = 0, n = 0;
const check = (name: string, ok: boolean, got?: unknown) => { n++; if (!ok) { bad++; console.log(`NO  ${name}${got === undefined ? '' : '   ' + JSON.stringify(got)}`); } }, same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const fails = (f: () => unknown) => { try { f(); return ''; } catch (e) { return (e as Error).message; } };

// ---- what goes into the file, and back
check('nothing tuned is an empty file', same(write(read({})), {}), write(read({})));
check('the saved file is what the game shows at the start', !unsaved() && same(write(TUNED), write(SAVED))); check('it has only good numbers', goodNumbers(write(SAVED)));
const was = structuredClone(write(SAVED)), place = placeOf('day', false); check('a place has light and view', place === 'day outside' && placeOf(null, true) === 'evening cockpit', place); putBack();
TUNED.look[place] = { ev: .123456789 }; TUNED.grade[place] = { ...NEUTRAL, curve: 'agx', dark: { ...PLAIN, x: .2 } }; TUNED.focus = { ...TUNED.focus, stop: 4 }; TUNED.shade.day = { ao: .1 };
const out = write(TUNED) as any; check('only differences are written, short', out.look[place].ev === .1235 && same(out.grade[place], { curve: 'agx', dark: { x: .2 } }) && out.focus.stop === 4, out); check('something is not saved', unsaved());
const again = read(JSON.parse(JSON.stringify(out))); check('read gives everything back', again.grade[place].dark.sat === 1 && again.grade[place].dark.x === .2 && again.grade[place].mid.contrast === 1 && again.focus.blades === LENS.blades); check('and writes the same', same(write(again), out));
keep(); check('saved', !unsaved()); TUNED.look[place] = { ev: 1 }; putBack(); check('back to saved', TUNED.look[place].ev === .1235, TUNED.look); TUNED.look[place].ev = 2; check('the saved numbers are a copy', SAVED.look[place].ev === .1235);
Object.assign(TUNED, read(was)); keep(); check('nothing to compare with stays empty', same(write(BARE), {}));

// ---- old and new models
const old = read({ models: { ferns: false } }); check('the second models are the usual ones', Object.values(read({}).models).every(Boolean) && same(write(read({})), {})); check('only what is old is written, and the server takes it', same(write(old), { models: { ferns: false } }) && old.models.stones && goodNumbers(write(old)), write(old));

// ---- the view over the hood has a lens of its own
const lone = read({ focus: { stop: 8 } }), own = read({ hood: { sharp: true, always: false } }); check('the lens of the other views does not touch it', same(lone.hood, HOOD) && lone.focus.stop === 8); check('nor the other way round', same(own.focus, LENS) && own.hood.sharp && own.hood.stop === HOOD.stop); check('it is written alone', same(write(own), { hood: { always: false, sharp: true } }), write(own)); check('the server takes it', goodNumbers(write(own)));

// ---- colour wheel
const up = tintOf({ ...PLAIN, y: 1 }), right = tintOf({ ...PLAIN, x: 1 }); check('up is red', up[0] === 1 && Math.abs(up[1] + .5) < 1e-9 && Math.abs(up[2] + .5) < 1e-9, up); check('down to the right is green', right[1] > .8 && right[2] < -.8 && right[0] === 0, right); check('a colour does not change the light', Math.abs(up[0] + up[1] + up[2]) < 1e-9 && Math.abs(right[0] + right[1] + right[2]) < 1e-9);

// ---- .cube
const cube = (size: number, more = '', lines = size ** 3) => `# a comment\nTITLE "x"\n${more}LUT_3D_SIZE ${size}\n` + Array.from({ length: lines }, (_, i) => `${(i % size) / (size - 1)} ${Math.floor(i / size) % size / (size - 1)} ${Math.floor(i / size / size) / (size - 1)}`).join('\r\n') + '\n', q = parseCube(cube(3));
check('a table is read, red first', q.size === 3 && q.data.length === 27 * 4 && q.data[4] === half(.5) && q.data[5] === 0 && q.data[7] === 0x3C00, [...q.data.slice(0, 8)]); check('the usual domain is fine', parseCube(cube(2, 'DOMAIN_MIN 0 0 0\nDOMAIN_MAX 1 1 1\n')).size === 2);
check('another domain is refused', /domain/.test(fails(() => parseCube(cube(2, 'DOMAIN_MAX 2 2 2\n'))))); check('a short table is refused', /7 colours instead of 8/.test(fails(() => parseCube(cube(2, '', 7))))); check('a 1D table is refused', /1D/.test(fails(() => parseCube('LUT_1D_SIZE 4\n0 0 0')))); check('another file is refused', /not a .cube/.test(fails(() => parseCube('1 2 3'))) && /not a .cube/.test(fails(() => parseCube('')))); check('letters in it are refused', /cannot be read/.test(fails(() => parseCube('LUT_3D_SIZE 2\n0 0 x!'))));
check('half floats', half(1) === 0x3C00 && half(0) === 0 && half(-2) === 0xC000 && half(.5) === 0x3800 && half(65504) === 0x7BFF && half(1e9) === 0x7BFF && half(1e-9) === 0, [1, .5, 65504].map(half));

// ---- the server writes nowhere else
check('good names', goodName('Kodak 2383 (D65).cube') && goodName('a.CUBE')); check('no folders', !['../x.cube', 'a/b.cube', 'a\\b.cube', '..cube', 'x.json', '', '.cube', 'a..cube', null].some(goodName)); check('no other numbers', !goodNumbers({ x: {} }) && !goodNumbers([]) && !goodNumbers({ look: { a: [1] } }) && !goodNumbers({ look: { a: { ev: null } } }) && !goodNumbers({ look: 1 }));

// ---- the lens
const tan = Math.tan(33 * Math.PI / 180) * 9 / 16, b = (z: number, at: number, stop = 2, t = tan) => blurOf(z, at, stop, t);
check('sharp in the focus', Math.abs(b(8, 8)) < 1e-12); check('behind is plus, before is minus', b(20, 8) > 0 && b(4, 8) < 0); check('half the f-number, twice the blur', Math.abs(b(20, 8, 1) / b(20, 8, 2) - 2) < 1e-9); check('a long lens blurs more', b(60, 20, 2, tan / 4) > 10 * b(60, 20)); check('the sky has an end', Number.isFinite(b(Infinity, 8)) && b(Infinity, 8) > b(100, 8));
for (const [rings, count] of [[3, 36], [4, 60], [5, 90], [6, 126]]) { const p = opening(rings, 0, 1); check(`${rings} rings are ${count} places inside of the circle`, p.length === count * 4 && p.every((_, i) => i % 4 || Math.hypot(p[i], p[i + 1]) < 1.0001), p.length / 4); }
const mid = (blades: number, oval: number) => { const p = opening(6, blades, oval); let x = 0, y = 0, w = 0; for (let i = 0; i < p.length; i += 4) { x += p[i]; y += p[i + 1]; w = Math.max(w, Math.abs(p[i])); } return [x, y, w]; }; check('it does not move the picture', [0, 5, 6, 7, 9].every(k => { const m = mid(k, 1); return Math.hypot(m[0], m[1]) / 126 < .02; }), [0, 5, 6, 7, 9].map(k => mid(k, 1))); check('oval discs are narrower', mid(0, 2)[2] < .51);

console.log(bad ? `${bad} of ${n} wrong` : `${n} checks, all fine`); process.exit(bad ? 1 : 0);
