/** The pages that do not need the running game: loading page, and the page for browsers that cannot show the stage. */
import type { Stage } from '../world/stages';
import { Txt, h, markup } from './dom';
import { FINISH_BOARD, START_BOARD } from './drawings';
import { driveHints } from './hud';
import type { Place, StageMap } from './map';
import { pictureOf } from './stages';

const rem = (px: number) => (px / 100).toFixed(4) + 'rem';
const p = (cls: string, ...t: (string | Node)[]) => h('p', cls, ...t);

/** Picture of a stage as background; stays away when the file is missing. */
export function still(q: Stage): HTMLElement { const e = h('div', 'still'), img = new Image(); img.alt = ''; img.onload = () => { e.append(img); requestAnimationFrame(() => e.classList.add('on')); }; img.src = pictureOf(q); return e; }

// ------------------------------------------------------------------ loading
export interface LoadPage { el: HTMLElement; set(progress: number, step: string, detail?: string): void; setMap(m: StageMap): void; tick(): void }

const MAP_W = 1440, MAP_H = 560, EDGE = 30, PTS = 320;

/** The way to the start, drawn as far as everything is loaded. Lies over the picture of the stage. */
export function loadPage(q: Stage): LoadPage {
  const step = new Txt(), detail = new Txt(), pct = new Txt(), name = h('b', 'step'), more = h('span', 'detail'), num = h('b', 'pct'), box = h('div', 'bigmap'); name.append(step.node); more.append(detail.node); num.append(pct.node, h('small', '', '%'));
  const el = h('section', 'load', h('header', '', h('h1', '', q.name), p('sub', q.about)), box, h('div', 'state', num, h('div', '', name, more)),
    h('footer', 'hints', ...driveHints()));
  // the drawing: a straight road until the stage is known, then it bends into the real one
  const svg = markup(`<svg viewBox="0 0 ${MAP_W} ${MAP_H}" style="width:${rem(MAP_W)};height:${rem(MAP_H)}"><path class="case"/><path class="out"/><path class="road"/><path class="done"/><g class="marks"></g><g class="head"><circle class="ring" r="10"/><circle r="10"/></g></svg>`); box.append(svg);
  const [edge, out, road, done] = ['case', 'out', 'road', 'done'].map(c => svg.querySelector<SVGPathElement>('.' + c)!), marks = svg.querySelector<SVGGElement>('.marks')!, head = svg.querySelector<SVGGElement>('.head')!, pos: Place = { x: 0, y: 0, a: 0 };
  const X = new Float32Array(PTS), Y = new Float32Array(PTS), L = new Float32Array(PTS); let map: StageMap | null = null, scale = 1, oy = 0, curve = 0, target = 0, shown = 0, last = performance.now(), dirty = true, end = PTS - 1;                                          // end = the point that is the finish
  const shape = () => {
    const e = curve < .5 ? 4 * curve ** 3 : 1 - (2 - 2 * curve) ** 3 / 2, d: string[] = [], path = (a: number, b: number) => 'M' + d.slice(a, b + 1).join('L');
    for (let i = 0; i < PTS; i++) { const f = i / (PTS - 1); let x = EDGE + f * (MAP_W - 2 * EDGE), y = MAP_H / 2; if (map) { map.at(map.from + f * map.length, pos); x += (EDGE + pos.x * scale - x) * e; y += (oy + pos.y * scale - y) * e; } X[i] = x; Y[i] = y; L[i] = i ? L[i - 1] + Math.hypot(x - X[i - 1], y - Y[i - 1]) : 0; d.push(x.toFixed(1) + ' ' + y.toFixed(1)); }
    edge.setAttribute('d', path(0, PTS - 1)); road.setAttribute('d', path(0, end)); done.setAttribute('d', path(0, end)); out.setAttribute('d', path(end, PTS - 1)); done.style.strokeDasharray = `${L[end]} ${L[end] + 9}`;
  };
  shape();
  return {
    el,
    set(f, s, more) { target = Math.max(target, Math.min(1, f)); if (s) step.set(s); if (more !== undefined) detail.set(more); },
    setMap(m) {
      map = m; end = Math.round((m.finish - m.from) / m.length * (PTS - 1)); scale = (MAP_W - 2 * EDGE) / m.w; oy = (MAP_H - m.h * scale) / 2; const n = (v: number) => v.toFixed(1); let t = '';
      /** page coordinates beside the road: `off` to the right of the driving direction, `on` ahead */
      const at = (s: number, off: number, on = 0) => { m.at(s, pos); return [EDGE + pos.x * scale - Math.sin(pos.a) * off + Math.cos(pos.a) * on, oy + pos.y * scale + Math.cos(pos.a) * off + Math.sin(pos.a) * on]; };
      const label = (s: number, off: number, text: string) => { const [x, y] = at(s, off), side = Math.sin(pos.a) * -Math.sign(off); t += `<text x="${n(x)}" y="${n(y)}" class="${side > .45 ? 'start' : side < -.45 ? 'end' : ''}">${text}</text>`; };
      // where one hairpin follows the other only they are named, by their number
      const tight = m.corners.filter(c => c.grade === 1); if (tight.length > 3) tight.forEach((c, i) => label(c.apex, -c.side * 30, String(i + 1)));
      else for (const c of m.corners) if (c.s0 < m.finish - 40) label(c.apex, -c.side * 30, c.grade === 1 ? 'hairpin' : String(c.grade)); if (m.jump) label(m.jump, 30, 'jump');
      for (const s of [...m.splits, m.finish]) { const a = at(s, -14), b = at(s, 14); t += `<path class="split" d="M${n(a[0])} ${n(a[1])}L${n(b[0])} ${n(b[1])}"/>`; }
      const b = (s: number, off: number, on: number, d: string) => { const [x, y] = at(s, off, on); t += `<g class="post" transform="translate(${n(x)} ${n(y)})">${d}</g>`; }; if (!m.from) b(0, 0, -46, START_BOARD); b(m.finish, 44, 0, FINISH_BOARD);
      marks.innerHTML = t; svg.classList.add('known'); dirty = true;
    },
    tick() {
      const now = performance.now(), dt = Math.min(.1, (now - last) / 1000); last = now; if (map && curve < 1) { curve = Math.min(1, curve + dt / 1.2); dirty = true; } if (dirty) { shape(); dirty = false; }
      shown += (target - shown) * (1 - Math.exp(-dt * 5)); if (target - shown < 5e-4) shown = target; const i = shown * end, k = Math.min(PTS - 2, Math.floor(i)), f = i - k;
      done.style.strokeDashoffset = String(L[end] - (L[k] + (L[k + 1] - L[k]) * f)); head.style.transform = `translate(${(X[k] + (X[k + 1] - X[k]) * f).toFixed(2)}px,${(Y[k] + (Y[k + 1] - Y[k]) * f).toFixed(2)}px)`; pct.set(String(Math.floor(shown * 100 + 1e-6)));
    },
  };
}

// ------------------------------------------------------------------ the browser draws with the slow one of two graphics cards
/** Chrome on Windows does not follow the wish for the fast card (crbug.com/369219127); only the settings of Windows help. */
export function slowGpuNote(name: string): HTMLElement {
  const way = h('span', 'path'); for (const w of ['Windows Settings', 'System', 'Display', 'Graphics']) way.append(h('span', '', w)); const card = name.replace(/\s*\((TM|R|C)\)/gi, '').trim();
  return h('aside', 'gpu', p('', `Your browser uses ${card || 'the built-in graphics chip'}. If you have a faster graphics card:`), way, p('', 'Add your browser there, choose High performance, then restart the browser.'));
}

// ------------------------------------------------------------------ cannot run
/** Who has WebGPU, and from which version on. State of December 2026, kept at github.com/gpuweb/gpuweb/wiki/Implementation-Status */
const HAVE = [['Chrome, Edge', '113 or newer on Windows and Mac'], ['Safari', '26 or newer on Mac'], ['Firefox', '141 or newer on Windows, 147 on Macs with an Apple chip'], ['Linux', 'Chrome 144 or newer, not with every graphics card']];
/** On Linux it depends on the graphics card. */
const LINUX = [['Intel', 'Chrome 144 or newer, from the 11th Core generation on'], ['NVIDIA', 'Chrome 147 or newer on Wayland, driver 535 or newer'], ['Firefox', 'only the Nightly version']];
/** With every other card there Chrome can do it, but does not dare to by itself. No page may open such an address, so it stands there to be copied. */
const SWITCHES = ['chrome://flags/#enable-unsafe-webgpu', 'chrome://flags/#enable-vulkan'];
const onLinux = () => /Linux/.test(navigator.userAgent) && !/Android/.test(navigator.userAgent);

export function fatalPage(q: Stage, title: string, text: string[], reason = ''): HTMLElement {
  const again = h('button', 'again', 'Try again'); again.type = 'button'; again.addEventListener('click', () => location.reload()); const body = h('div', 'words', h('h1', '', title || 'This browser cannot show the stage'));
  if (title) for (const t of text) { if (t) body.append(p('', t)); }
  else {
    const linux = onLinux(), t = h('div', 'table'); for (const [b, v] of linux ? LINUX : HAVE) t.append(h('b', '', b), h('span', '', v));
    body.append(p('', `It is drawn with WebGPU. ${linux ? 'On Linux these have it:' : 'These browsers have it:'}`), t);
    if (linux) { const s = h('div', 'switches'); for (const a of SWITCHES) s.append(h('code', '', a)); body.append(p('', 'With any other card, AMD too, it has to be switched on. Open both addresses in Chrome, choose Enabled, then restart it:'), s); }
    body.append(p('small', 'Is yours on the list? Then turn on hardware acceleration in its settings and update the graphics driver.'));
  }
  if (reason) body.append(p('small', reason)); body.append(again); return h('section', 'fatal', still(q), body);
}
