/**
 * Pages on which something is written: the name of the driver, asked for in front of the first start and later changed in the settings, and the code of a room. Every letter goes into the field, whatever has the cursor; Enter always means the yellow button. With a gamepad the letters turn like a wheel (letters.ts).
 */
import { cleanCode } from '../net/code';
import { cleanName } from '../net/name';
import { h } from './dom';
import { CODE, Letters, NAME, type Kind } from './letters';
import { Menu, go, note, type Desk } from './menus/kit';
import { hint, type Nav } from './widgets';

const TURN = [hint('', 'Letter', 'Stick'), hint('', 'Next', 'A'), hint('', 'Delete', 'X'), hint('', 'Done', 'B')];

abstract class LetterForm extends Menu {
  readonly field: Letters; private yes: HTMLButtonElement; private shown = -1e4; private bad = false; private rule = h('p', 'rule', h('span'), h('span'));

  /** rule = what can be written, aside = a remark at the other end of that line, more = a text below the button */
  constructor(desk: Desk, name: string, title: string, o: { kind: Kind; value: string; neutral: string; rule: string; aside?: string; button: string; more?: string }) {
    super(desk, name, { title, art: 'calm', cls: 'shaded' });
    this.field = new Letters(o.value, o.neutral, () => this.check(), o.kind); this.field.refused = () => { this.rule.classList.remove('bad'); void this.rule.offsetWidth; this.rule.classList.add('bad'); this.shown = performance.now(); };
    this.rule.firstElementChild!.textContent = o.rule; this.rule.lastElementChild!.textContent = o.aside ?? ''; this.yes = go(o.button); this.spot(this.field.el, { ok: () => this.write() }); this.spot(this.yes, { ok: () => this.enter() }); this.first = this.yes;
    this.main.append(h('div', 'form', this.field.el, this.rule, this.yes, o.more ? note(o.more) : null)); this.tips({ ok: o.button }); const turn = h('footer', 'hints turning', ...TURN); this.el.append(turn);
    this.key = e => this.typed(e);
  }
  /** What counts now; '' = not finished */
  protected abstract get result(): string;
  /** It is finished. */
  protected abstract take(text: string): void;
  private check() { if (!this.field) return; this.el.classList.toggle('letters-turn', this.field.turning); this.rule.classList.toggle('bad', performance.now() - this.shown < 600 || (!!this.field.value && !this.result && !this.field.turning && this.bad)); if (this.result) this.bad = false; }
  private enter() { const n = this.result; if (!n) { this.bad = true; this.check(); this.write(); return; } this.take(n); }
  /** A letter came while something else had the cursor: it belongs into the field. */
  protected write() { if (document.activeElement !== this.field.input) { this.field.input.focus({ preventScroll: true }); this.field.go(99); } }
  private typed(e: KeyboardEvent): boolean {
    if (e.isComposing || e.keyCode === 229) return true;                                                 // the keyboard of another language is choosing a letter
    if (['Enter', 'NumpadEnter', 'Escape', 'ArrowUp', 'ArrowDown'].includes(e.code)) return false;
    if (!(e.metaKey || (e.ctrlKey && !e.altKey)) && (e.key.length === 1 || e.code === 'Backspace') || (e.ctrlKey && e.code === 'KeyV')) this.write(); return true;
  }
  override nav(n: Nav, pad = false): boolean {
    if (this.field.turning) { if (!this.field.nav(n)) this.focus(this.yes); return true; }
    if (n === 'ok' && this.at?.el === this.field.el) { if (pad) this.field.turn(true); else this.enter(); return true; }
    return super.nav(n);
  }
}

export class EntryForm extends LetterForm {
  /** first = in front of the first start; done = the name is kept, go on */
  constructor(desk: Desk, first: boolean, private done: () => void) {
    const d = desk.driver; super(desk, 'entry', 'Your name', { kind: NAME, value: d.entered ? d.name : '', neutral: d.name, rule: '2 to 16 letters or figures', aside: desk.settings.share ? 'Name and best runs go to the world times' : '', button: first ? 'Start' : 'Save', more: first ? 'You can change it in the settings, and switch the world times off there.' : undefined });
  }
  /** What is written, or the neutral name when nothing is. */
  protected get result() { return this.field.value.trim() ? cleanName(this.field.value) : this.desk.driver.name; }
  protected take(name: string) { this.desk.saveName(name); this.done(); }
  override open() { super.open(); if (this.desk.driver.entered) this.write(); }
}

/** The code that a friend has read out. A whole link can be pasted, too. */
export class CodeForm extends LetterForm {
  constructor(desk: Desk, private done: (code: string) => void) { super(desk, 'entry', 'Join with a code', { kind: CODE, value: '', neutral: '', rule: 'Six letters or figures, or the whole link', button: 'Join' }); this.first = this.field.el; this.el.classList.add('code'); }
  protected get result() { return cleanCode(this.field.value); }
  protected take(code: string) { this.done(code); }
}
