import { h, s, say } from './dom.ts';
export interface GogglesState { noise: number; volts: number; recordS: number; frameMs: number }
/** The clear line the goggles themselves draw along the bottom, on top of the received picture. */
export class GogglesStrip {
  readonly el: HTMLElement; private readonly bars: SVGElement[] = []; private readonly volts = h('span'); private readonly rec = h('span'); private readonly delay = h('span'); private readonly rate = h('span'); private tick = 0;
  constructor() {
    const icon = (d: string, cls = ''): SVGElement => s('svg', { viewBox: '0 0 20 20', class: `gi ${cls}`, 'aria-hidden': 'true' }, s('path', { d })); for (let i = 0; i < 5; i++) this.bars.push(s('rect', { x: i * 5, y: 14 - i * 3, width: 3.4, height: 6 + i * 3 }));
    this.el = h('div.goggles', { 'aria-hidden': 'true' }, h('span.g-sig', {}, s('svg', { viewBox: '0 0 24 20', class: 'gi' }, ...this.bars), 'CH1'), h('span.g-right', {}, this.delay, this.rate, h('span', {}, icon('M10 2L18 18L10 14L2 18Z'), this.volts), h('span', {}, icon('M10 2a8 8 0 1 0 .01 0ZM9 5h2v6H9z', 'rec'), this.rec)));
  }
  /** Delay is the time one picture takes here. The data rate is ESTIMATE: 25 Mbit/s with a clean picture, falling with the noise; an analog link has none, it copies the look of the reference. */
  draw(g: GogglesState): void {
    if (this.tick++ % 8) return; const lit = Math.max(1, Math.round(5 * (1 - g.noise))); this.bars.forEach((b, i) => b.classList.toggle('off', i >= lit)); say(this.volts, `${g.volts.toFixed(1)}V`);
    say(this.rec, `${String(Math.floor(g.recordS / 60)).padStart(2, '0')}'${String(Math.floor(g.recordS % 60)).padStart(2, '0')}"`); say(this.delay, `${Math.round(g.frameMs)}ms`); say(this.rate, `${(25.4 * (1 - 0.8 * g.noise)).toFixed(1)}Mbps`);
  }
}
