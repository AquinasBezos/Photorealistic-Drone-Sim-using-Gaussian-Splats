import { TUNE_DEFAULT, type ThrottleShape } from '../config/quad.ts';
import { clamp } from './filters.ts';
import { hoverCommand } from './performance.ts';

/** Betaflight ignores the lowest 5 % of the stick (min_check 1050 of 1000..2000, pg/rx.c:91, fc/rc.c:717). */
const MIN_CHECK = 0.05;
/** Stick position as Betaflight's display shows it, 0..1. fc/core.c calculateThrottlePercent */
export const shownThrottle = (stick: number): number => clamp((stick - MIN_CHECK) / (1 - MIN_CHECK), 0, 1);
/** Straight-line throttle that hovers with the battery at 70 %. One fixed point, so a sagging battery is still felt. */
export const LINEAR_HOVER = (hoverCommand(0.7) - TUNE_DEFAULT.idle) / (1 - TUNE_DEFAULT.idle);

/**
 * Stick to throttle. Betaflight's own curve (thr_mid, thr_expo) flattens around one point on the straight line, so it cannot move the hover point.
 * This one goes through (hover stick, throttle that hovers) in two cubic halves. Full stick always stays full power.
 */
export class ThrottleCurve {
  readonly hover: number; private readonly slope: number;
  constructor(t: ThrottleShape) {
    this.hover = clamp(t.hover, LINEAR_HOVER, 0.9); const a = LINEAR_HOVER / this.hover, b = (1 - LINEAR_HOVER) / (1 - this.hover);
    this.slope = (2 * a * b) / (a + b) * (1 - clamp(t.soft, 0, 0.8)); // harmonic mean of the two halves: never bends backwards
  }
  /** x and the result are 0..1, x as shown on the display */
  at(x: number): number {
    const H = this.hover, L = LINEAR_HOVER, low = x < H, w = low ? H : 1 - H, rise = low ? L : 1 - L, u = clamp((low ? H - x : x - H) / w, 0, 1), m = this.slope * w; // u: 0 at hover, 1 at the end of the stick
    const g = m * u + 1.5 * (rise - m) * u * u - 0.5 * (rise - m) * u * u * u; return low ? L - g : L + g; // no curvature at the ends
  }
  /** throttle for a raw stick position */
  fromStick(stick: number): number { return clamp(this.at(shownThrottle(stick)), 0, 1); }
  /** the raw stick position that gives this throttle */
  toStick(throttle: number): number { if (!(throttle > 0)) return 0; let lo = MIN_CHECK, hi = 1; for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (this.fromStick(m) < throttle) lo = m; else hi = m; } return (lo + hi) / 2; }
}
