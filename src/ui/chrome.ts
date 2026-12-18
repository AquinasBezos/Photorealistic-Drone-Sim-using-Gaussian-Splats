import { s } from './dom.ts';

/**
 * Organic chrome, drawn as SVG from a few curves: tapered blades, blobs, ribbed tubes and orbs in toothed collars. All shapes are our own, no skin images.
 * The metal look comes from one lighting filter, so it is worked out once per resize and costs nothing while the page is still.
 */
export type Spine = readonly (readonly [x: number, y: number, half: number])[];
const n1 = (v: number): string => v.toFixed(1);

/** Smooth points along a spine (Catmull-Rom), `half` is half the width there. */
function along(p: Spine, per = 14): [number, number, number][] {
  const out: [number, number, number][] = [], at = (i: number): readonly [number, number, number] => p[Math.max(0, Math.min(p.length - 1, i))];
  for (let i = 0; i < p.length - 1; i++) for (let k = 0; k < per || (i === p.length - 2 && k === per); k++) {
    const t = k / per, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]; out.push([0, 1, 2].map(j => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t)) as [number, number, number]);
  }
  for (const q of out) q[2] = Math.max(0, q[2]); return out;
}
/** Outline of a tapered blade. `from`..`to` keeps a part of its length, `scale` thins it, `shift` slides it sideways by a share of the width. */
export function blade(p: Spine, scale = 1, from = 0, to = 1, shift = 0): string {
  const a = along(p), n = a.length - 1, i0 = Math.round(from * n), i1 = Math.round(to * n), L: string[] = [], R: string[] = [];
  for (let i = i0; i <= i1; i++) {
    const [x0, y0] = a[Math.max(0, i - 1)], [x1, y1] = a[Math.min(n, i + 1)], l = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / l, ny = (x1 - x0) / l, u = (i - i0) / Math.max(1, i1 - i0), round = scale === 1 && from === 0 && to === 1 ? 1 : Math.sqrt(Math.max(0, 1 - (2 * u - 1) ** 6)), w = a[i][2] * scale * round, off = a[i][2] * shift;
    L.push(`${n1(a[i][0] + nx * (off + w))} ${n1(a[i][1] + ny * (off + w))}`); R.push(`${n1(a[i][0] + nx * (off - w))} ${n1(a[i][1] + ny * (off - w))}`);
  }
  return `M${L.join('L')}L${R.reverse().join('L')}Z`;
}
/** Closed smooth outline through points. */
export function blob(p: readonly (readonly [number, number])[], k = 1): string {
  const n = p.length, at = (i: number): readonly [number, number] => p[(i + n) % n]; let d = `M${n1(p[0][0])} ${n1(p[0][1])}`;
  for (let i = 0; i < n; i++) { const [a, b, c, e] = [at(i - 1), at(i), at(i + 1), at(i + 2)]; d += `C${n1(b[0] + (c[0] - a[0]) * k / 6)} ${n1(b[1] + (c[1] - a[1]) * k / 6)} ${n1(c[0] - (e[0] - b[0]) * k / 6)} ${n1(c[1] - (e[1] - b[1]) * k / 6)} ${n1(c[0])} ${n1(c[1])}`; } return `${d}Z`;
}
const arc = (x: number, y: number, r: number, a0: number, a1: number): string => { const f = (a: number): string => `${n1(x + r * Math.cos(a))} ${n1(y + r * Math.sin(a))}`; return `M${f(a0)}A${r} ${r} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${f(a1)}`; };

/** Gradients, the metal filter and the mesh. Put into the page once. */
export function chromeDefs(): void {
  if (document.getElementById('c-defs')) return;
  const stops = (...v: [number, string][]): SVGElement[] => v.map(([o, c]) => s('stop', { offset: o, 'stop-color': c }));
  const lin = (id: string, ...v: [number, string][]): SVGElement => s('linearGradient', { id, x1: 0, y1: 0, x2: 0, y2: 1 }, ...stops(...v)), rad = (id: string, cx: number, cy: number, r: number, ...v: [number, string][]): SVGElement => s('radialGradient', { id, cx, cy, r }, ...stops(...v));
  const metal = (id: string, blur: number, height: number): SVGElement => s('filter', { id, x: '-4%', y: '-8%', width: '108%', height: '116%', 'color-interpolation-filters': 'sRGB' },
    s('feGaussianBlur', { in: 'SourceAlpha', stdDeviation: blur, result: 'b' }), s('feTurbulence', { type: 'fractalNoise', baseFrequency: '0.012 0.7', numOctaves: 2, seed: 4, result: 't' }), s('feColorMatrix', { in: 't', type: 'matrix', values: '0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  .30 0 0 0 -.07', result: 'grain' }),
    s('feDiffuseLighting', { in: 'b', surfaceScale: height, diffuseConstant: 1.15, 'lighting-color': '#fff', result: 'd' }, s('feDistantLight', { azimuth: 248, elevation: 46 })), s('feComposite', { in: 'd', in2: 'SourceGraphic', operator: 'arithmetic', k1: 1.22, k2: 0, k3: 0.06, k4: 0, result: 'lit' }),
    s('feSpecularLighting', { in: 'b', surfaceScale: height * 1.2, specularConstant: 1.05, specularExponent: 24, 'lighting-color': '#f4fbff', result: 'sp' }, s('feDistantLight', { azimuth: 248, elevation: 38 })), s('feComposite', { in: 'grain', in2: 'SourceAlpha', operator: 'in', result: 'g2' }),
    s('feMerge', { result: 'm' }, s('feMergeNode', { in: 'lit' }), s('feMergeNode', { in: 'g2' }), s('feMergeNode', { in: 'sp' })), s('feComposite', { in: 'm', in2: 'SourceAlpha', operator: 'in' }));
  document.body.prepend(s('svg', { id: 'c-defs', width: 0, height: 0, style: 'position:absolute', 'aria-hidden': 'true' }, s('defs', {},
    lin('c-steel', [0, '#c8d0d4'], [0.2, '#99a2a7'], [0.46, '#697277'], [0.56, '#474f54'], [0.8, '#697277'], [1, '#33393d']), lin('c-dark', [0, '#6d767b'], [0.4, '#41494d'], [0.6, '#2a3033'], [1, '#3d4549']), lin('c-lime', [0, '#f3ffc4'], [0.3, '#c5f53f'], [0.52, '#94cf08'], [0.56, '#74ab00'], [1, '#b9ee35']),
    rad('c-orb', 0.5, 0.42, 0.62, [0, '#e8ff8f'], [0.28, '#b8f52a'], [0.62, '#5f9600'], [0.86, '#213700'], [1, '#0a1200']), rad('c-orb-blue', 0.5, 0.42, 0.62, [0, '#d6efff'], [0.28, '#56b4ff'], [0.62, '#0d58a3'], [0.86, '#04233f'], [1, '#010a14']), rad('c-orb-off', 0.5, 0.42, 0.62, [0, '#b9c79a'], [0.3, '#7d8f55'], [0.65, '#38441c'], [1, '#0b0f05']),
    s('linearGradient', { id: 'c-gloss', x1: 0, y1: 0, x2: 0, y2: 1 }, s('stop', { offset: 0, 'stop-color': '#fff', 'stop-opacity': 0.92 }), s('stop', { offset: 1, 'stop-color': '#fff', 'stop-opacity': 0.04 })),
    s('pattern', { id: 'c-mesh', width: 9, height: 15.6, patternUnits: 'userSpaceOnUse' }, s('rect', { width: 9, height: 15.6, fill: '#14181a' }), s('path', { d: 'M4.5 0L9 2.6V7.8L4.5 10.4L0 7.8V2.6ZM4.5 10.4V15.6M0 7.8', fill: 'none', stroke: '#59636866', 'stroke-width': 1.3 }), s('path', { d: 'M4.5 1L8 3', stroke: '#9fabb077', 'stroke-width': 1 })),
    metal('c-metal', 4.5, 7), metal('c-metal-s', 2, 3.4))));
}

const g = (cls: string, ...k: (SVGElement | null)[]): SVGElement => s('g', { class: cls }, ...k);
/** A piece of metal with a dark seam round it. */
export const metal = (d: string, tone: 'steel' | 'dark' | 'lime' = 'steel', fine = false): SVGElement => g('c-part', s('path', { d, fill: '#07090a', stroke: '#050607', 'stroke-width': fine ? 3 : 5, 'stroke-linejoin': 'round' }), s('path', { d, fill: `url(#c-${tone})`, filter: `url(#c-metal${fine ? '-s' : ''})` }));
/** A sunken strip of mesh. */
export const inlay = (d: string): SVGElement => g('c-inlay', s('path', { d, fill: 'url(#c-mesh)', stroke: '#050607', 'stroke-width': 2.5 }), s('path', { d, fill: 'none', stroke: '#e8f0f455', 'stroke-width': 0.8, transform: 'translate(0 1.6)' }));
/** Blade with a mesh strip let into it and a seam near the cutting edge. */
export const claw = (p: Spine, tone: 'steel' | 'dark' = 'steel', mesh: readonly [number, number] | null = [0.12, 0.7]): SVGElement => g('c-claw', metal(blade(p), tone), mesh && inlay(blade(p, 0.42, mesh[0], mesh[1], 0.12)), s('path', { d: blade(p, 0.035, 0.05, 0.9, -0.62), fill: '#050708cc' }));
/** Ribbed cable. */
export const tube = (d: string, r: number): SVGElement => g('c-tube', ...([['#050607', 2 * r + 5, ''], ['#262c2f', 2 * r, ''], ['#8b959a', 2 * r * 0.94, `${n1(r * 0.42)} ${n1(r * 0.5)}`], ['#f2f8fb88', r * 0.42, `${n1(r * 0.42)} ${n1(r * 0.5)}`]] as const).map(([stroke, w, dash]) => s('path', { d, fill: 'none', stroke, 'stroke-width': w, 'stroke-dasharray': dash || null })));
export const rivet = (x: number, y: number, r = 4): SVGElement => g('c-rivet', s('circle', { cx: x, cy: y, r: r + 1.5, fill: '#060809' }), s('circle', { cx: x, cy: y, r, fill: 'url(#c-steel)' }), s('path', { d: `M${x - r * 0.6} ${y + r * 0.4}L${x + r * 0.6} ${y - r * 0.4}`, stroke: '#0a0c0d', 'stroke-width': 1.2 }));
/** Toothed collar round a round thing of radius r, with claws gripping it at the given angles (degrees). */
export function collar(x: number, y: number, r: number, grips: readonly number[] = []): SVGElement {
  const R = r * 1.3, ring = (q: number, stroke: string, w: number, dash: string | null = null): SVGElement => s('circle', { cx: x, cy: y, r: q, fill: 'none', stroke, 'stroke-width': w, 'stroke-dasharray': dash }), teeth = Math.max(18, Math.round(r / 3.2)) * 2, c = (2 * Math.PI * r * 1.17) / teeth;
  return g('c-collar', metal(`${arc(x, y, R, 0, Math.PI)}${arc(x, y, R, Math.PI, 2 * Math.PI).replace('M', 'L')}Z`), ring(r * 1.17, '#060809', r * 0.15), ring(r * 1.17, '#7d878c', r * 0.115, `${n1(c * 0.55)} ${n1(c * 0.45)}`), ring(r * 1.195, '#e9f1f455', r * 0.03, `${n1(c * 0.55 * 1.0214)} ${n1(c * 0.45 * 1.0214)}`), ring(r * 1.07, '#050607', r * 0.07), ring(r * 1.045, '#aeb8bd', Math.max(1.2, r * 0.018)),
    ...grips.map(a => { const q = (a * Math.PI) / 180, at = (rr: number, da: number): [number, number] => [x + rr * Math.cos(q + da), y + rr * Math.sin(q + da)]; return metal(blade([[...at(r * 1.62, -0.3), 0], [...at(r * 1.5, -0.14), r * 0.085], [...at(r * 1.31, 0.01), r * 0.125], [...at(r * 1.1, 0.16), r * 0.075], [...at(r * 0.93, 0.3), 0]]), 'steel', r < 70); }));
}
/** Glossy ball. */
export const orb = (x: number, y: number, r: number, tone: 'orb' | 'orb-blue' | 'orb-off' = 'orb'): SVGElement => g(`c-orb c-${tone}`, s('circle', { cx: x, cy: y, r: r * 1.02, fill: '#040503' }), s('circle', { cx: x, cy: y, r, fill: `url(#c-${tone})` }), s('ellipse', { cx: x, cy: y + r * 0.62, rx: r * 0.55, ry: r * 0.26, fill: '#f4ffc9', opacity: 0.28 }), s('ellipse', { cx: x, cy: y - r * 0.46, rx: r * 0.66, ry: r * 0.42, fill: 'url(#c-gloss)', opacity: 0.8 }));

/** Draws again whenever the box changes size, in real pixels, so nothing is ever stretched. */
export class Chrome {
  readonly el: SVGElement; private readonly watch: ResizeObserver; private w = 0; private h = 0;
  constructor(box: HTMLElement, draw: (w: number, h: number) => (SVGElement | null)[], over = false) {
    chromeDefs(); this.el = s('svg', { class: over ? 'chrome over' : 'chrome', 'aria-hidden': 'true', focusable: 'false' });
    this.watch = new ResizeObserver(() => { const w = box.clientWidth, h = box.clientHeight; if (!w || !h || (Math.abs(w - this.w) < 1 && Math.abs(h - this.h) < 1)) return; this.w = w; this.h = h; this.el.setAttribute('viewBox', `0 0 ${w} ${h}`); this.el.setAttribute('width', String(w)); this.el.setAttribute('height', String(h)); this.el.replaceChildren(...draw(w, h).filter(e => e !== null)); });
    this.watch.observe(box); if (over) box.append(this.el); else box.prepend(this.el);
  }
  dispose(): void { this.watch.disconnect(); this.el.remove(); }
}

/** The frame round a page: a waisted body, an orb at the top left whose blades sweep along the top, claws at the other corners. `k` scales the thickness, 1 for a full page. Needs about 78k px free at the sides, 96k above and 78k below. */
export function frame(w: number, h: number, k = 1): (SVGElement | null)[] {
  const ox = 74 * k, oy = 70 * k, X = (v: number): number => w - v * k, Y = (v: number): number => h - v * k, big = w > 640;
  const body = blob([[30 * k, 150 * k], [34 * k, h * 0.36], [50 * k, h * 0.52], [30 * k, h * 0.7], [26 * k, Y(96)], [78 * k, Y(34)], [w * 0.24, Y(22)], [w * 0.37, Y(40)], [w * 0.5, Y(16)], [w * 0.63, Y(40)], [w * 0.76, Y(22)], [X(78), Y(34)], [X(26), Y(96)], [X(30), h * 0.7], [X(50), h * 0.52], [X(32), h * 0.34], [X(28), 130 * k], [X(84), 56 * k], [w * 0.74, 46 * k], [w * 0.6, 58 * k], [w * 0.5, 44 * k], [w * 0.36, 58 * k], [ox + 60 * k, 44 * k], [52 * k, 70 * k]]);
  const sweep: Spine = [[ox + 10 * k, oy - 26 * k, 26 * k], [ox + w * 0.12, 34 * k, 25 * k], [w * 0.36, 40 * k, 17 * k], [w * 0.54, 24 * k, 9 * k], [w * 0.66, 5 * k, 0]], under: Spine = [[ox - 22 * k, oy + 22 * k, 24 * k], [30 * k, oy + 84 * k, 20 * k], [22 * k, h * 0.4, 12 * k], [40 * k, h * 0.56, 0]];
  const horn: Spine = [[X(44), 236 * k, 0], [X(40), 170 * k, 17 * k], [X(26), 106 * k, 25 * k], [X(36), 50 * k, 17 * k], [X(-4), -4 * k, 0]], spur: Spine = [[X(60), 92 * k, 0], [X(112), 46 * k, 13 * k], [X(186), 34 * k, 10 * k], [X(250), 12 * k, 0]], tail: Spine = [[w * 0.46, Y(24), 0], [w * 0.64, Y(28), 19 * k], [X(120), Y(22), 27 * k], [X(34), Y(62), 19 * k], [X(8), Y(150), 0]], hook: Spine = [[w * 0.3, Y(24), 0], [w * 0.17, Y(18), 14 * k], [74 * k, Y(34), 24 * k], [26 * k, Y(92), 15 * k], [10 * k, Y(176), 0]];
  return [
    tube(`M${X(40)} ${110 * k}C${X(2)} ${h * 0.3} ${X(8)} ${h * 0.42} ${X(38)} ${h * 0.52}S${X(6)} ${h * 0.7} ${X(40)} ${Y(86)}`, 8 * k), tube(`M${44 * k} ${h * 0.42}C${4 * k} ${h * 0.54} ${8 * k} ${h * 0.66} ${46 * k} ${Y(70)}`, 8 * k), metal(body, 'dark'), claw(under), big ? claw(spur, 'steel', null) : null, claw(horn, 'steel', [0.24, 0.72]), claw(hook, 'steel', [0.25, 0.78]), claw(tail, 'steel', [0.22, 0.8]), claw(sweep, 'steel', [0.2, 0.82]),
    rivet(w * 0.5, 47 * k, 4 * k), rivet(w * 0.5, Y(32), 4 * k), rivet(X(46), h * 0.4, 4 * k), rivet(46 * k, h * 0.7, 4 * k),
  ];
}
/** The parts of the frame that sit in front of the page: the two orbs. */
export function frameOrbs(w: number, h: number, k = 1): (SVGElement | null)[] { const big = w > 640, x = w - 82 * k, y = h - 58 * k; return [collar(74 * k, 70 * k, 44 * k, [200, 320, 80]), orb(74 * k, 70 * k, 44 * k), collar(x, y, 17 * k, big ? [250, 60] : []), orb(x, y, 17 * k, 'orb-blue')]; }
/** How thick the frame is for a box of this size. */
export const frameScale = (w: number, h: number): number => (w < 640 ? 0.5 : w < 1000 || h < 560 ? 0.72 : 1);
