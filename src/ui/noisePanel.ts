import { VIDEO_DEFAULT, type LinkKind, type Tier, type VideoSettings } from '../config/video.ts';
import type { NoiseTerms, SignalModel } from '../sim/signal.ts';
import { h, say } from './dom.ts';

interface Source { readonly tier: Tier; readonly video: VideoSettings; readonly signal: SignalModel; readonly frameMs: number; readonly sim: { readonly viewPos: ArrayLike<number> } }
type Num = 'good' | 'bad' | 'most' | 'floor' | 'fovDeg' | 'tiltDeg' | 'fisheye';
const TERMS: [keyof NoiseTerms, string][] = [['quality', 'Weak scan'], ['path', 'Distance and walls'], ['impact', 'Impact'], ['battery', 'Low battery'], ['floor', 'Always on'], ['total', 'Total']];
const SLIDERS: [Num, string, number, number, number, string][] = [['good', 'Clean at', 8, 26, 0.5, ' dB'], ['bad', 'Worst at', 5, 18, 0.5, ' dB'], ['most', 'Most from scan', 0, 1, 0.05, ''], ['floor', 'Always on', 0, 0.3, 0.01, ''], ['fovDeg', 'Field of view', 80, 150, 1, '°'], ['fisheye', 'Fisheye', 0, 1, 0.05, ''], ['tiltDeg', 'Camera tilt', 0, 50, 1, '°']];

/** F3: what the noise is made of right now, and sliders to change it. */
export class NoisePanel {
  readonly el: HTMLElement; private readonly src: Source; private readonly bars = new Map<keyof NoiseTerms, { fill: HTMLElement; num: HTMLElement }>(); private readonly info = h('p.np-info'); private readonly inputs: { key: Num | 'manual'; el: HTMLInputElement; out: HTMLElement; unit: string }[] = []; private readonly on = h<HTMLInputElement>('input', { type: 'checkbox', id: 'np-on' }); private readonly fixed = h<HTMLInputElement>('input', { type: 'checkbox', id: 'np-fixed' }); private readonly link = h<HTMLSelectElement>('select', { id: 'np-link' }, h('option', { value: 'analog' }, 'Analog static'), h('option', { value: 'digital' }, 'Digital blocks')); private tick = 0;
  constructor(src: Source) {
    this.src = src; const v = src.video; this.link.addEventListener('change', () => { v.link = this.link.value as LinkKind; }); this.on.addEventListener('change', () => { v.noise = this.on.checked; }); this.fixed.addEventListener('change', () => { v.manual = this.fixed.checked ? src.signal.terms.total : null; this.sync(); });
    const rows = TERMS.map(([k, label]) => { const fill = h('i'), num = h('span'); this.bars.set(k, { fill, num }); return h(`div.np-row${k === 'total' ? '.np-total' : ''}`, {}, h('span', {}, label), h('div.np-bar', {}, fill), num); });
    const slider = (key: Num | 'manual', label: string, min: number, max: number, step: number, unit: string): HTMLElement => { const id = `np-${key}`, out = h('output', { for: id }), el = h<HTMLInputElement>('input', { type: 'range', id, min, max, step, oninput: () => { v[key] = Number(el.value); this.sync(); } }); this.inputs.push({ key, el, out, unit }); return h('div.np-row', {}, h('label', { for: id }, label), el, out); };
    const reset = h('button', { type: 'button', onclick: () => { Object.assign(v, VIDEO_DEFAULT); this.sync(); } }, 'Defaults');
    this.el = h('section.np', { hidden: true, 'aria-label': 'Video noise' }, h('h2', {}, 'Video noise'), this.info, ...rows, h('label.np-check', { for: 'np-on' }, this.on, 'Video noise (N)'), h('div.np-row', {}, h('label', { for: 'np-link' }, 'Video link'), this.link), h('label.np-check', { for: 'np-fixed' }, this.fixed, 'Fixed strength'), slider('manual', 'Strength', 0, 1, 0.01, ''), ...SLIDERS.map(s => slider(...s)), reset); this.sync();
  }
  toggle(): void { this.el.hidden = !this.el.hidden; this.sync(); }
  sync(): void { const v = this.src.video; this.on.checked = v.noise; this.link.value = v.link; this.fixed.checked = v.manual !== null; for (const { key, el, out, unit } of this.inputs) { const x = v[key] ?? 0; if (document.activeElement !== el) el.value = String(x); say(out, `${Number(x.toFixed(2))}${unit}`); if (key === 'manual') el.disabled = v.manual === null; } }
  update(): void {
    if (this.el.hidden || this.tick++ % 6) return; const { signal: s, frameMs } = this.src, q = s.probe(); for (const [k, b] of this.bars) { b.fill.style.width = `${100 * s.terms[k]}%`; say(b.num, s.terms[k].toFixed(2)); }
    say(this.info, `Score ${s.score.toFixed(1)} dB, probe ${q ? q.join(' ') : 'none'}. ${s.distanceM.toFixed(1)} m from you, ${s.solidM.toFixed(1)} m of it through things. ${(1000 / frameMs).toFixed(0)} fps, ${this.src.tier.name} scan`);
  }
}
