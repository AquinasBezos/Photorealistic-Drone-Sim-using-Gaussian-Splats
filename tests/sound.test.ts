import { describe, expect, it } from 'vitest';
import { knock, levels } from '../src/audio/sound.ts';
import { AUDIO_DEFAULT, SOUND } from '../src/config/audio.ts';
import { cleanSettings, defaults, fpsOf } from '../src/config/settings.ts';
import { Pacer } from '../src/render/pacer.ts';

/** drawn frames per second on a screen of `hz`, and the uneven spacing in ms */
function run(hz: number, limit: number, late = (_: number): number => 0): { fps: number; spread: number } {
  const p = new Pacer(), at: number[] = []; for (let i = 0; i < hz * 4; i++) { const t = (i * 1000) / hz + late(i); if (p.due(t, limit) && i > hz) at.push(t); }
  const gaps = at.slice(1).map((t, i) => t - at[i]); return { fps: (1000 * gaps.length) / (at.at(-1)! - at[0]), spread: Math.max(...gaps) - Math.min(...gaps) };
}
describe('frame rate limit', () => {
  it('lands on an even rate at or above the limit', () => { for (const [hz, limit, want] of [[60, 60, 60], [59.94, 60, 59.94], [120, 60, 60], [360, 60, 60], [144, 60, 72], [165, 60, 82.5], [360, 120, 120], [60, 120, 60], [144, 0, 144]]) { const r = run(hz, limit); expect(r.fps, `${hz} Hz, limit ${limit}`).toBeCloseTo(want, 0); expect(r.spread).toBeLessThan(0.01); } });
  it('copes with an unsteady clock', () => { let s = 7; const r = run(360, 60, () => { s = (s * 16807) % 2147483647; return (s % 1000) / 2000; }); expect(r.fps).toBeGreaterThan(55); expect(r.fps).toBeLessThan(66); });
  it('carries on at once after a pause', () => { const p = new Pacer(); for (let i = 0; i < 100; i++) p.due(i * 2.78, 60); expect(p.due(60000, 60)).toBe(true); expect(p.due(60002.78, 60)).toBe(false); });
  it('is kept and checked like the other settings', () => { expect(fpsOf(defaults().fps)).toBe(60); expect(cleanSettings({ fps: 'max' }).fps).toBe('max'); expect(cleanSettings({ fps: 9 }).fps).toBe('60'); expect(cleanSettings({ audio: { volume: 900, motors: 'x', on: false } }).audio).toEqual({ ...AUDIO_DEFAULT, volume: 100, on: false }); });
});
describe('sound levels', () => {
  const at = (rev: number, more = {}): ReturnType<typeof levels> => levels({ motor: Array(4).fill(rev * 2 * Math.PI), wash: 0, noise: 0, ...more }, AUDIO_DEFAULT);
  it('takes the pitch from the motors and is silent when they stand still', () => { expect(at(300).rev[0]).toBeCloseTo(300); expect(at(0).motor).toEqual([0, 0, 0, 0]); expect(at(0).wash).toBe(0); expect(at(600).motor[0]).toBeGreaterThan(at(300).motor[0] * 2); });
  it('hisses with the video noise only', () => { expect(at(300).hiss).toBe(0); expect(at(0, { noise: 0.8 }).hiss).toBeGreaterThan(at(0, { noise: 0.3 }).hiss); });
  it('stays finite and bounded for odd input', () => { const l = levels({ motor: [1e9, -5, 0, 0], wash: 9, noise: 9 }, AUDIO_DEFAULT); for (const v of [...l.motor, l.wash, l.washHz, l.hiss]) { expect(Number.isFinite(v)).toBe(true); } expect(l.motor[0]).toBeLessThan(0.2); expect(l.hiss).toBeLessThanOrEqual(SOUND.hiss); });
  it('can be switched off', () => expect(levels({ motor: [1, 1, 1, 1], wash: 0, noise: 1 }, { ...AUDIO_DEFAULT, on: false }).master).toBe(0));
  it('ignores a drone resting on the floor, and gets louder with speed', () => { expect(knock(0.2)).toBe(0); expect(knock(1)).toBeGreaterThan(0); expect(knock(4)).toBe(1); expect(knock(50)).toBe(1); });
});
