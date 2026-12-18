import { Chrome, frame, frameOrbs } from './chrome.ts';
import { h } from './dom.ts';
export interface PauseChoices { resume: () => void; restart: () => void; settings: () => void; radio: () => void; menu: () => void }
/** Small chrome panel over the frozen picture. */
export class PausePanel {
  readonly el: HTMLElement; private readonly chrome: Chrome[]; private readonly count = h('div.count', { hidden: true, role: 'status' }); private readonly box: HTMLElement; private timer = 0;
  constructor(host: HTMLElement, c: PauseChoices) {
    const b = (label: string, run: () => void, main = false): HTMLElement => h(`button.pill${main ? '.main' : ''}`, { type: 'button', onclick: run }, label);
    this.box = h('div.pause-box', { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Paused' }, h('h2', {}, 'Paused'), h('div.pause-keys', {}, b('Resume', c.resume, true), b('Back to the start', c.restart), b('Settings', c.settings), b('Radio setup', c.radio), b('Main menu', c.menu)));
    this.el = h('div.pause', { hidden: true, onkeydown: ((e: KeyboardEvent) => this.key(e)) as EventListener }, this.box, this.count); this.chrome = [new Chrome(this.box, (w, hh) => frame(w, hh, 0.56)), new Chrome(this.box, (w, hh) => frameOrbs(w, hh, 0.56), true)]; host.append(this.el);
  }
  private get keys(): HTMLElement[] { return [...this.box.querySelectorAll('button')]; }
  private key(e: KeyboardEvent): void { const step = e.key === 'ArrowDown' || (e.key === 'Tab' && !e.shiftKey) ? 1 : e.key === 'ArrowUp' || (e.key === 'Tab' && e.shiftKey) ? -1 : 0; if (!step) return; e.preventDefault(); const k = this.keys, i = k.indexOf(document.activeElement as HTMLElement); k[(i + step + k.length) % k.length].focus(); }
  show(): void { clearInterval(this.timer); this.el.hidden = false; this.box.hidden = false; this.count.hidden = true; this.keys[0].focus({ preventScroll: true }); }
  /** Counts 3, 2, 1 over the frozen picture, so hands are back on the sticks before anything moves. */
  countdown(done: () => void): void { let n = 3; this.box.hidden = true; this.count.hidden = false; this.count.textContent = '3'; clearInterval(this.timer); this.timer = window.setInterval(() => { if (--n > 0) { this.count.textContent = String(n); return; } this.hide(); done(); }, 600); }
  get counting(): boolean { return !this.count.hidden && !this.el.hidden; }
  hide(): void { clearInterval(this.timer); this.el.hidden = true; }
  dispose(): void { clearInterval(this.timer); for (const c of this.chrome) c.dispose(); this.el.remove(); }
}
