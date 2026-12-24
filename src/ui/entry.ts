/**
 * The name of the driver: asked for in front of the first start, later changed in the settings. Every letter goes into the name, whatever has the cursor; Enter always means the yellow button. With a gamepad the letters turn like a wheel (letters.ts).
 */
import { cleanName } from '../net/name';
import { h } from './dom';
import { Letters } from './letters';
import { Menu, go, note, type Desk } from './menus/kit';
import { hint, type Nav } from './widgets';

const TURN = [hint('', 'Letter', 'Stick'), hint('', 'Next', 'A'), hint('', 'Delete', 'X'), hint('', 'Done', 'B')];

export class EntryForm extends Menu {
  readonly field: Letters; private rule = h('p', 'rule', h('span', '', '2 to 16 letters or figures'), h('span', '')); private yes: HTMLButtonElement; private shown = -1e4; private bad = false;

  /** first = in front of the first start; done = the name is kept, go on */
  constructor(desk: Desk, first: boolean, private done: () => void) {
    super(desk, 'entry', { title: 'Your name', art: 'calm', cls: 'shaded' }); const d = desk.driver;
    this.field = new Letters(d.entered ? d.name : '', d.name, () => this.check()); this.field.refused = () => { this.rule.classList.remove('bad'); void this.rule.offsetWidth; this.rule.classList.add('bad'); this.shown = performance.now(); };
    this.rule.lastElementChild!.textContent = desk.settings.share ? 'Name and best runs go to the world times' : ''; this.yes = go(first ? 'Start' : 'Save'); this.spot(this.field.el, { ok: () => this.write() }); this.spot(this.yes, { ok: () => this.enter() }); this.first = this.yes;
    this.main.append(h('div', 'form', this.field.el, this.rule, this.yes, first ? note('You can change it in the settings, and switch the world times off there.') : null)); this.tips({ ok: first ? 'Start' : 'Save' }); const turn = h('footer', 'hints turning', ...TURN); this.el.append(turn);
    this.key = e => this.typed(e);
  }
  /** The name that counts: what is written, or the neutral one when nothing is. '' = not finished */
  private get result() { return this.field.value.trim() ? cleanName(this.field.value) : this.desk.driver.name; }
  private check() { if (!this.field) return; this.el.classList.toggle('letters-turn', this.field.turning); this.rule.classList.toggle('bad', performance.now() - this.shown < 600 || (!!this.field.value && !this.result && !this.field.turning && this.bad)); if (this.result) this.bad = false; }
  private enter() { const n = this.result; if (!n) { this.bad = true; this.check(); this.write(); return; } this.desk.saveName(n); this.done(); }
  /** A letter came while something else had the cursor: it belongs to the name. */
  private write() { if (document.activeElement !== this.field.input) { this.field.input.focus({ preventScroll: true }); this.field.go(99); } }
  private typed(e: KeyboardEvent): boolean {
    if (e.isComposing || e.keyCode === 229) return true;                                                 // the keyboard of another language is choosing a letter
    if (['Enter', 'NumpadEnter', 'Escape', 'ArrowUp', 'ArrowDown'].includes(e.code)) return false;
    if (!(e.metaKey || (e.ctrlKey && !e.altKey)) && (e.key.length === 1 || e.code === 'Backspace')) this.write(); return true;
  }
  override open() { super.open(); if (this.desk.driver.entered) this.write(); }
  override nav(n: Nav, pad = false): boolean {
    if (this.field.turning) { if (!this.field.nav(n)) this.focus(this.yes); return true; }
    if (n === 'ok' && this.at?.el === this.field.el) { if (pad) this.field.turn(true); else this.enter(); return true; }
    return super.nav(n);
  }
}
