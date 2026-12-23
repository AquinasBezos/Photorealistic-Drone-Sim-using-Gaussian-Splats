import { STICK_LAYOUT, type Control, type StickMode } from '../input/profile.ts';
import { h, s } from './dom.ts';

const R = 62, CX = [100, 280], CY = 80, REACH = 40;
export type Demo = { kind: 'none' } | { kind: 'rest' } | { kind: 'sweep' | 'hold'; control: Control };

/** Two gimbals: the green knob shows what to do, the blue dot shows where a stick you have already set really is. */
export class StickFigure {
  readonly el: SVGElement; demo: Demo = { kind: 'none' }; layout: StickMode;
  private readonly ghost: SVGElement[] = []; private readonly live: SVGElement[] = []; private readonly rim: SVGElement[] = [];
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)');
  constructor(layout: StickMode) {
    this.layout = layout;
    const stop = (offset: number, c: string): SVGElement => s('stop', { offset, 'stop-color': c }), g = s('g');
    for (const i of [0, 1]) {
      const rim = s('circle', { cx: CX[i], cy: CY, r: R, class: 'g-rim' }), live = s('circle', { r: 5, class: 'g-live' });
      const ghost = s('g', { class: 'g-ghost' }, s('circle', { r: 17 }), s('circle', { r: 8, class: 'g-dimple' }));
      g.append(rim, s('circle', { cx: CX[i], cy: CY, r: R - 8, class: 'g-well' }), s('path', { d: `M${CX[i] - 46} ${CY}h92M${CX[i]} ${CY - 46}v92`, class: 'g-cross' }), ghost, live);
      this.rim.push(rim); this.ghost.push(ghost); this.live.push(live);
    }
    this.el = s('svg', { viewBox: '0 0 380 160', class: 'sticks', role: 'img', 'aria-label': 'Which stick to move, and how' },
      s('defs', {},
        s('linearGradient', { id: 'g-chrome', x1: 0, y1: 0, x2: 0, y2: 1 }, stop(0, '#f7fafb'), stop(0.45, '#8a9399'), stop(0.55, '#3d4449'), stop(1, '#aab2b7')),
        s('radialGradient', { id: 'g-orb', cx: 0.4, cy: 0.3, r: 0.8 }, stop(0, '#f6ffd2'), stop(0.35, '#c2f53a'), stop(1, '#4d7a00'))), g);
  }
  /** [gimbal, x, y] for a control value; y grows downwards */
  private spot(c: Control, v: number): [number, number, number] { const k = STICK_LAYOUT[this.layout].indexOf(c), side = k >> 1; return k % 2 === 0 ? [side, 0, -v] : [side, v, 0]; }
  private static wave(now: number, kind: 'sweep' | 'hold', low: boolean, calm: boolean): number {
    const t = now / 1000; if (calm) return 1;
    if (kind === 'sweep') return low ? -Math.cos(t * 3.2) : Math.sin(t * 3.2);
    const e = Math.min(1, ((t % 2.2) / 2.2) / 0.22); return low ? -1 + 2 * e : e;
  }
  /** live: -1..1 for the controls already set (throttle too, -1 at the bottom) */
  draw(now: number, live: Partial<Record<Control, number>>): void {
    const at: [number, number][] = [[0, 0], [0, 0]], d = this.demo, thr = this.spot('throttle', -1); let hot = -1;
    if (d.kind !== 'none') at[thr[0]][1] = 1; // throttle rests at the bottom
    if (d.kind === 'sweep' || d.kind === 'hold') {
      const low = d.control === 'throttle', [side, x, y] = this.spot(d.control, StickFigure.wave(now, d.kind, low, this.calm.matches)); hot = side;
      if (STICK_LAYOUT[this.layout].indexOf(d.control) % 2 === 0) at[side] = [x, y]; else at[side][0] = x;
    }
    this.ghost.forEach((g, i) => { g.setAttribute('transform', `translate(${CX[i] + at[i][0] * REACH} ${CY + at[i][1] * REACH})`); g.classList.toggle('hot', i === hot); this.rim[i].classList.toggle('hot', i === hot); });
    const L: [number, number][] = [[0, 0], [0, 0]], any = [false, false];
    for (const [c, v] of Object.entries(live) as [Control, number][]) { const [side, x, y] = this.spot(c, v); any[side] = true; L[side][0] += x; L[side][1] += y; }
    this.live.forEach((g, i) => { g.setAttribute('transform', `translate(${CX[i] + L[i][0] * REACH} ${CY + L[i][1] * REACH})`); g.classList.toggle('show', any[i]); });
  }
}

/** Stick in, stick out: one line, a straight reference, and a dot where the real stick is. */
export class CurveFigure {
  readonly el: SVGElement; private readonly path = s('path', { class: 'c-line' }); private readonly dot = s('circle', { r: 5, class: 'c-dot' });
  private readonly read = s('text', { x: 173, y: 168, class: 'c-read', 'text-anchor': 'end' });
  constructor(label = 'Stick position against output after deadband and expo') {
    this.el = s('svg', { viewBox: '0 0 190 190', class: 'curve', role: 'img', 'aria-label': label },
      s('path', { d: 'M15 95h160M95 15v160', class: 'c-grid' }), s('path', { d: 'M15 175L175 15', class: 'c-ref' }), this.path, this.dot, this.read,
      s('text', { x: 95, y: 187, class: 'c-label', 'text-anchor': 'middle' }, 'stick'), s('text', { x: 10, y: 95, class: 'c-label', 'text-anchor': 'middle', transform: 'rotate(-90 10 95)' }, 'output'));
  }
  set(f: (x: number) => number): void { let d = ''; for (let i = 0; i <= 160; i++) d += `${i ? 'L' : 'M'}${15 + i} ${(95 - 80 * f(i / 80 - 1)).toFixed(2)}`; this.path.setAttribute('d', d); }
  live(x: number, y: number): void { this.mark(x, y, `${Math.round(x * 100) + 0} in, ${Math.round(y * 100) + 0} out`); }
  /** the dot, with any text */
  mark(x: number, y: number, t: string): void {
    this.dot.setAttribute('cx', String(95 + 80 * x)); this.dot.setAttribute('cy', String(95 - 80 * y));
    if (this.read.textContent !== t) this.read.textContent = t;
  }
}

/** Vertical meters for every raw channel, plus one light per button. */
export class ChannelMeters {
  readonly el: HTMLElement; private bars: { box: HTMLElement; thumb: HTMLElement; tag: HTMLElement }[] = []; private leds: HTMLElement[] = []; private shape = '';
  constructor(el: HTMLElement) { this.el = el; }
  draw(axes: readonly number[], buttons: readonly boolean[], tags: ReadonlyMap<number, string>, buttonTags: ReadonlySet<number>, hot: number): void {
    const shape = `${axes.length}/${buttons.length}`; if (shape !== this.shape) { this.shape = shape; this.build(axes.length, buttons.length); }
    axes.forEach((v, i) => {
      const b = this.bars[i], hat = Math.abs(v) > 1.05, t = tags.get(i) ?? ''; b.thumb.style.top = `${hat ? 50 : 50 - v * 42}%`;
      b.box.classList.toggle('hot', i === hot); b.box.classList.toggle('set', tags.has(i)); if (b.tag.textContent !== t) b.tag.textContent = t;
    });
    buttons.forEach((v, i) => { this.leds[i].classList.toggle('on', v); this.leds[i].classList.toggle('set', buttonTags.has(i)); });
  }
  private build(n: number, m: number): void {
    this.bars = []; this.leds = []; const row = h('div.eq-row'), kids: HTMLElement[] = [row];
    for (let i = 0; i < n; i++) { const thumb = h('div.eq-thumb'), tag = h('div.eq-tag'), box = h('div.eq-ch', {}, tag, h('div.eq-track', {}, thumb), h('div.eq-num', {}, String(i + 1))); row.append(box); this.bars.push({ box, thumb, tag }); }
    if (m) { for (let i = 0; i < m; i++) this.leds.push(h('i.led', { title: `Button ${i + 1}` })); kids.push(h('div.eq-leds', {}, ...this.leds)); }
    this.el.replaceChildren(...kids);
  }
}
