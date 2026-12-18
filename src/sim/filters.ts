/** Betaflight's PTn low-pass family: n identical first-order stages with the cut-off corrected so the whole chain is -3 dB at f. */
const CORR = [0, 1, 1 / Math.sqrt(Math.SQRT2 - 1), 1 / Math.sqrt(Math.cbrt(2) - 1)];
export class PT {
  private readonly s: Float64Array; private k = 1; private hz = 0;
  private readonly dt: number;
  constructor(order: 1 | 2 | 3, hz: number, dt: number) { this.s = new Float64Array(order); this.dt = dt; this.setCutoff(hz); }
  setCutoff(hz: number): void { if (hz === this.hz) return; this.hz = hz; const w = 2 * Math.PI * hz * CORR[this.s.length] * this.dt; this.k = w / (w + 1); }
  apply(x: number): number { const s = this.s; for (let i = 0; i < s.length; i++) { s[i] += this.k * (x - s[i]); x = s[i]; } return x; }
  reset(v = 0): void { this.s.fill(v); }
}
export const clamp = (x: number, a: number, b: number): number => (x < a ? a : x > b ? b : x);

/** Monotone cubic (Fritsch-Carlson). Clamps outside the table. */
export class MonotoneCubic {
  private readonly x: number[]; private readonly y: number[]; private readonly m: number[];
  constructor(x: readonly number[], y: readonly number[]) {
    this.x = [...x]; this.y = [...y]; const n = x.length, d: number[] = [];
    for (let i = 0; i < n - 1; i++) d.push((y[i + 1] - y[i]) / (x[i + 1] - x[i]));
    const m = [d[0]]; for (let i = 1; i < n - 1; i++) m.push(d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2); m.push(d[n - 2]);
    for (let i = 0; i < n - 1; i++) { if (d[i] === 0) { m[i] = m[i + 1] = 0; continue; } const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b; if (s > 9) { const t = 3 / Math.sqrt(s); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; } }
    this.m = m;
  }
  at(v: number): number {
    const { x, y, m } = this, n = x.length; if (v <= x[0]) return y[0]; if (v >= x[n - 1]) return y[n - 1];
    let i = 0; while (v > x[i + 1]) i++;
    const h = x[i + 1] - x[i], t = (v - x[i]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * y[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * y[i + 1] + (t3 - t2) * h * m[i + 1];
  }
}
/** Small seeded generator, so a given input stream always gives the same flight. */
export class Rng {
  private s: number;
  constructor(seed = 1) { this.s = seed >>> 0 || 1; }
  next(): number { let s = this.s; s ^= s << 13; s ^= s >>> 17; s ^= s << 5; this.s = s >>> 0; return this.s / 4294967296; }
  /** roughly normal, unit variance */
  normal(): number { return (this.next() + this.next() + this.next() + this.next() + this.next() + this.next() - 3) * Math.SQRT2; }
}
