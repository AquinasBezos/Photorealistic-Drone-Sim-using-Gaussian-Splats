import { expect, it } from 'vitest';
import { cleanSettings, defaults, tuneFrom } from '../src/config/settings.ts';
import { TUNE_DEFAULT, type Tune } from '../src/config/quad.ts';
import { Simulator } from '../src/sim/simulator.ts';
import { LINEAR_HOVER, shownThrottle, ThrottleCurve } from '../src/sim/throttle.ts';
import { FRAME, open, still } from './helpers.ts';

it('always rises, starts at nothing and ends at full power, for every setting', () => {
  for (let hover = 0.3; hover <= 0.701; hover += 0.05) for (let soft = 0; soft <= 0.801; soft += 0.1) {
    const c = new ThrottleCurve({ hover, soft }); expect(c.fromStick(0)).toBeCloseTo(0, 9); expect(c.fromStick(1)).toBeCloseTo(1, 9); expect(c.at(c.hover)).toBeCloseTo(LINEAR_HOVER, 9);
    let last = 0; for (let i = 1; i <= 200; i++) { const v = c.at(i / 200); if (!(v > last)) throw new Error(`falls at ${i / 200}, hover ${hover}, soft ${soft}`); last = v; }
    for (const t of [0.05, 0.3, 0.8]) expect(c.fromStick(c.toStick(t))).toBeCloseTo(t, 6); expect(c.toStick(0)).toBe(0);
  }
});
it('is a straight line when hover is left where the drone puts it', () => { const c = new ThrottleCurve({ hover: 0, soft: 0 }); for (const x of [0.1, 0.4, 0.9]) expect(c.at(x)).toBeCloseTo(x, 9); });
it('needs about 45 % on the display to hover, and climbs more gently than before', () => {
  const climb = (tune: Tune, stick: number): number => { const s = new Simulator(open, tune, { gyroNoise: false }); s.drone.mah = 165; s.drone.place(0, 5, 0, 0, false); s.arm(0); for (let f = 0; f < 60; f++) s.advance(FRAME, { ...still, throttle: stick }); const v = s.drone.vel[1]; for (let f = 0; f < 30; f++) s.advance(FRAME, { ...still, throttle: stick }); return s.drone.vel[1] - v; };
  const hover = (tune: Tune): number => { let lo = 0, hi = 1; for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2; if (climb(tune, m) > 0) hi = m; else lo = m; } return hi; };
  const tune = tuneFrom(defaults()), now = hover(tune), before = hover(TUNE_DEFAULT), gain = (t: Tune, x: number): number => climb(t, x + 0.05) - climb(t, x - 0.05);
  console.log(`hover stick ${before.toFixed(3)} -> ${now.toFixed(3)} (display ${shownThrottle(now).toFixed(3)}), response to 10 % of stick: ${gain(TUNE_DEFAULT, before).toFixed(2)} -> ${gain(tune, now).toFixed(2)}`);
  expect(shownThrottle(now)).toBeGreaterThan(0.41); expect(shownThrottle(now)).toBeLessThan(0.49); expect(gain(tune, now)).toBeLessThan(0.8 * gain(TUNE_DEFAULT, before));
});
it('keeps saved throttle settings and repairs bad ones', () => { expect(cleanSettings({}).throttle).toEqual({ hover: 45, soft: 30 }); expect(cleanSettings({ throttle: { hover: 55, soft: 'x' } }).throttle).toEqual({ hover: 55, soft: 30 }); expect(cleanSettings({ throttle: { hover: 500 } }).throttle.hover).toBe(70); });
