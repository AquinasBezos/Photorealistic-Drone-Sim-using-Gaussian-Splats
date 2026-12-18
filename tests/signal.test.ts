import { describe, expect, it } from 'vitest';
import { LINK, VIDEO_DEFAULT } from '../src/config/video.ts';
import { SyncFaults } from '../src/render/analog.ts';
import type { World } from '../src/sim/drone.ts';
import type { QualityField } from '../src/sim/quality.ts';
import { SignalModel, smoothstep, solidBetween } from '../src/sim/signal.ts';
import { Simulator } from '../src/sim/simulator.ts';
import { hall } from './helpers.ts';
const I = [1, 0, 0, 0, 1, 0, 0, 0, 1], DT = 1 / 60, V = { ...VIDEO_DEFAULT };
/** solid for 4 < x < 5, open elsewhere */
const wall: World = { sample: (x, _y, _z, n) => { if (n) { n[0] = 1; n[1] = 0; n[2] = 0; } return Math.max(-0.5, Math.min(0.5, Math.abs(x - 4.5) - 0.5)); } };
const field = (q: { v: number }): QualityField => ({ view: () => q.v, head: { origin: [0, 0, 0], voxel: 0.5 } }) as unknown as QualityField;
const make = (score = 30): { m: SignalModel; q: { v: number }; go: (s: number, x?: number, volts?: number) => number } => { const q = { v: score }, m = new SignalModel(field(q), wall, [0, 1, 0]); m.reset(); return { m, q, go: (s, x = 1, volts = 4) => { for (let t = 0; t < s; t += DT) m.update(DT, [x, 1.6, 0], I, 0.8, 0.6, volts, [], V); return m.terms.total; } }; };
describe('video noise strength', () => {
  it('only the floor on a clean view, most on a bad one, smooth between', () => { const { m, q, go } = make(); expect(go(2)).toBeCloseTo(V.floor, 2); q.v = 0; go(3); expect(m.terms.quality).toBeCloseTo(V.most, 5); let last = 2; for (let s = V.bad; s <= V.good; s += 0.25) { q.v = s; go(DT); expect(m.terms.quality).toBeLessThanOrEqual(last); last = m.terms.quality; } });
  it('rises fast and falls slowly', () => { const { q, go } = make(); go(1); q.v = 0; const up = go(LINK.riseS); go(2); const top = go(1); q.v = 30; const down = go(LINK.riseS); expect(up).toBeGreaterThan(0.55 * top); expect(down).toBeGreaterThan(0.7 * top); });
  it('measures solid in the way', () => { expect(solidBetween(wall, [0, 0, 0], [10, 0, 0])).toBeCloseTo(1, 1); expect(solidBetween(wall, [0, 0, 0], [3, 0, 0])).toBe(0); expect(solidBetween(wall, [1, 1, 1], [1, 1, 1])).toBe(0); const { go } = make(), near = go(2, 3), behind = go(2, 6); expect(behind).toBeGreaterThan(near + 0.1); });
  it('hits give a short spike, low volts a little noise', () => { const { m, go } = make(); go(1); m.update(DT, [1, 1.6, 0], I, 0.8, 0.6, 4, [{ speed: 5, x: 0, y: 0, z: 0 }], V); expect(m.terms.total).toBeGreaterThan(0.7); expect(go(1)).toBeLessThan(0.07); expect(go(2, 1, 2.8)).toBeGreaterThan(0.1); });
  it('never leaves 0..1 and never goes bad', () => { const { m } = make(0), nan = [1, 1.6, 0]; for (let i = 0; i < 200; i++) { m.update(i % 7 ? DT : 0, nan, I, 0.8, 0.6, 0, [{ speed: 99, x: 0, y: 0, z: 0 }], V); for (const x of Object.values(m.terms)) { expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThanOrEqual(1); } } expect(smoothstep(15, 7, 11)).toBeCloseTo(0.5, 9); });
  it('is cheap enough for every frame in the real hall', async () => { const w = await hall(), p = [w.head.spawn[0], 1.6, w.head.spawn[2]], t0 = performance.now(); let s = 0; for (let i = 0; i < 500; i++) s += solidBetween(w, p, [-15 + i * 0.09, 1 + (i % 5) * 0.5, -5 + (i % 9)]); const ms = (performance.now() - t0) / 500; expect(Number.isFinite(s)).toBe(true); expect(ms).toBeLessThan(0.5); });
});
describe('sync faults', () => {
  it('stay away on a good signal, happen on a bad one, settle again', () => { const f = new SyncFaults(), run = (n: number, s: number): { roll: number; cut: number } => { let roll = 0, cut = 0; for (let t = 0; t < s; t += DT) { f.update(DT, n); roll += +(f.roll !== 0); cut += +(f.cut > 0); } return { roll: roll * DT / s, cut: cut * DT / s }; }; expect(run(0.15, 60)).toEqual({ roll: 0, cut: 0 }); const bad = run(0.95, 120); expect(bad.roll).toBeGreaterThan(0.05); expect(bad.roll).toBeLessThan(0.6); expect(bad.cut).toBeGreaterThan(0.01); expect(bad.cut).toBeLessThan(0.15); run(0, 3); expect(f.roll).toBe(0); });
});
describe('placing the drone', () => {
  it('gives a valid view at once, also when no time has passed', () => { const s = new Simulator(wall), still = { roll: 0, pitch: 0, yaw: 0, throttle: 0 }; s.advance(0, still); expect([...s.viewQ]).toEqual([0, 0, 0, 1]); for (let i = 0; i < 30; i++) s.advance(DT, still); s.place(1, 2, 3, 1); expect([...s.viewPos]).toEqual([1, 2, 3]); s.advance(0, still); expect([...s.viewPos]).toEqual([1, 2, 3]); expect(Math.hypot(...s.viewQ)).toBeCloseTo(1, 12); });
});

describe('graphics tier', () => {
  it('goes light on touch screens and built-in Intel graphics, full elsewhere, and can be overridden', async () => {
    const { pickTier } = await import('../src/config/video.ts'), t = (q: string, touch: boolean, chip: string): string => pickTier(q, touch, chip).name;
    expect([t('', false, 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3070 Laptop GPU)'), t('', false, ''), t('', false, 'ANGLE (Intel, Intel(R) Arc(TM) A770)')]).toEqual(['full', 'full', 'full']);
    expect([t('', false, 'ANGLE (Intel, Intel(R) UHD Graphics)'), t('', true, ''), t('?mobile', false, ''), t('?tier=light', false, 'NVIDIA')]).toEqual(['light', 'light', 'light', 'light']); expect(t('?tier=full', true, 'Intel')).toBe('full');
  });
});
