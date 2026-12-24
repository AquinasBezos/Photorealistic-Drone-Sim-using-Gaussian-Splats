import { axes, GATE, square, type Gate, type Track } from './track.ts';
type P3 = ArrayLike<number>;
interface Ring { g: Gate; way: 1 | -1; r: P3; u: P3; f: P3 }
/** Times laps from the drone's path. Runs on simulated time, so a slow computer neither gains nor loses. */
export class LapTimer {
  /** the pass to fly next, counted from 0 */ next = 0; running = false; private began = 0; private now = 0; lastMs: number | null = null; bestMs: number | null = null; laps = 0;
  /** called with the time when a lap or run is complete */ onLap: ((ms: number) => void) | null = null; onPass: ((stop: number) => void) | null = null; private readonly rings: Ring[]; private readonly loop: boolean;
  constructor(t: Track) { this.loop = t.loop; this.rings = t.route.map(s => { const g = t.gates.find(x => x.id === s.gate)!, a = axes(g); return { g, way: s.back ? -1 : 1, r: a.right, u: a.up, f: a.ahead }; }); }
  get count(): number { return this.rings.length; }
  /** the lap being flown, ms */ get ms(): number { return this.running ? (this.now - this.began) * 1000 : 0; }
  /** Drops the lap being flown. Finished times stay. */ reset(): void { this.running = false; this.next = 0; }
  /** The drone went from `a` to `b`, arriving at time `t` after `dt` seconds. */
  step = (a: P3, b: P3, t: number, dt: number): void => {
    this.now = t; const q = this.rings[this.next]; if (!q) return; const { g, way, r, u, f } = q, d = (p: P3, e: P3): number => (p[0] - g.x) * e[0] + (p[1] - g.y) * e[1] + (p[2] - g.z) * e[2], w0 = d(a, f) * way, w1 = d(b, f) * way;
    if (w0 >= 0 || w1 < 0) return; const k = w0 / (w0 - w1), at = (e: P3): number => { const x = d(a, e); return x + (d(b, e) - x) * k; }; if (square(at(r), at(u), GATE.inner * g.size, GATE.innerR * g.size) > 0) return;
    this.pass(t - dt * (1 - k));
  };
  private pass(t: number): void {
    const i = this.next, end = this.loop ? 0 : this.rings.length - 1; this.onPass?.(i);
    if (this.running && i === end) { const ms = Math.round((t - this.began) * 1000); this.lastMs = ms; this.laps++; if (this.bestMs === null || ms < this.bestMs) this.bestMs = ms; this.running = false; this.next = 0; this.onLap?.(ms); if (!this.loop) return; }
    if (i === 0) { this.running = true; this.began = t; } this.next = (i + 1) % this.rings.length;
  }
}
/** 83456 as 1:23.456, and 9071 as 9.071 */
export function clock(ms: number): string { const s = Math.floor(ms / 1000), m = Math.floor(s / 60), f = String(Math.floor(ms % 1000)).padStart(3, '0'); return m ? `${m}:${String(s % 60).padStart(2, '0')}.${f}` : `${s}.${f}`; }
