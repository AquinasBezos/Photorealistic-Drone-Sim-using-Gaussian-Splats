import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { STARTS } from '../src/config/flight.ts';
import { THROTTLE_DEFAULT, TUNE_DEFAULT, TUNE_FORUM } from '../src/config/quad.ts';
import { RANGES, SettingsStore, cleanSettings, defaults, tuneFrom } from '../src/config/settings.ts';
import { blade } from '../src/ui/chrome.ts';
import { COLS, OSD_W, OsdPicture, ROWS, SYM, layout, warning, type OsdState } from '../src/render/osd.ts';
import { linkNumbers } from '../src/sim/signal.ts';
import { FlightController } from '../src/sim/fc.ts';
import { hall } from './helpers.ts';

const kv = (): Storage => { const m = new Map<string, string>(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) } as Storage; };
describe('settings', () => {
  it('survives anything that may be stored', () => { for (const bad of [null, 5, 'x', [], { video: 7, rates: null, pid: { roll: 'no' } }, { start: 'moon', battery: 'nuclear', tier: 3, tune: 'x' }]) expect(cleanSettings(bad)).toEqual(defaults()); });
  it('keeps numbers inside their limits', () => {
    const s = cleanSettings({ angleLimitDeg: 9999, rates: { roll: { center: 1e9, max: -5, expo: NaN } }, pid: { yaw: { P: -3 } }, video: { good: 8, bad: 16, manual: 0.7, noise: false } });
    expect(s.angleLimitDeg).toBe(RANGES.angleLimitDeg.max); expect(s.rates.roll.max).toBeGreaterThanOrEqual(s.rates.roll.center); expect(s.rates.roll.expo).toBe(0); expect(s.pid.yaw.P).toBe(RANGES.P.min); expect(s.video.bad).toBeLessThan(s.video.good); expect(s.video.manual).toBeNull(); expect(s.video.noise).toBe(false);
  });
  it('comes back after saving, and says so when it cannot save', () => { const k = kv(), a = new SettingsStore(k); a.now.start = 'doors'; a.now.rates.yaw.max = 500; a.save(); expect(new SettingsStore(k).now).toEqual(a.now); const b = new SettingsStore(null); b.save(); expect(b.persistent).toBe(false); });
  it('changes only the throttle curve of the tested tune by default', () => { const throttle = THROTTLE_DEFAULT; expect(tuneFrom(defaults())).toEqual({ ...TUNE_DEFAULT, throttle }); const f = cleanSettings({ tune: 'forum' }); expect(tuneFrom(f)).toEqual({ ...TUNE_FORUM, throttle }); expect(new FlightController(tuneFrom(f), 1 / 2000)).toBeTruthy(); });
  it('starts on the analog link and keeps a chosen digital one', () => { expect(defaults().video.link).toBe('analog'); expect(cleanSettings({ video: { link: 'digital' } }).video.link).toBe('digital'); expect(cleanSettings({ video: { link: 'smoke' } }).video.link).toBe('analog'); });
  it('scales D min with D', () => { const s = defaults(); s.pid.roll.D = 20; expect(tuneFrom(s).roll.Dmin).toBe(15); });
});
describe('start points', () => {
  it('all have floor underneath, room above and open space ahead', async () => { const w = await hall(); for (const p of STARTS) { let y = 1.2; while (y > 0 && w.sample(p.x, y, p.z) > 0.02) y -= 0.01; expect(y, p.name).toBeLessThan(0.17); for (let h = y + 0.5; h < 2; h += 0.2) expect(w.sample(p.x, h, p.z), p.name).toBeGreaterThan(0.35); const a = (p.yawDeg * Math.PI) / 180; for (let d = 0; d < 4; d += 0.2) expect(w.sample(p.x - Math.sin(a) * d, 1.2, p.z - Math.cos(a) * d), p.name).toBeGreaterThan(0.1); } });
  it('has the outline the menu draws', () => expect(existsSync('public/assets/hall.json')).toBe(true));
});
describe('flight display', () => {
  const s: OsdState = { rssiDbm: -42.3, lq: 97.6, amps: 0.944, throttle: 0.32, armed: true, crashed: false, mode: 'angle', turtle: 'off', mah: 19, capacityMah: 550, volts: 3.652, restVolts: 3.9, flightS: 83, speedMs: 5, altitudeM: 1.44, rollDeg: 0, pitchDeg: 0, armedFor: 1 }, all = { on: true, speed: true, altitude: true, crosshair: true, horizon: true, strip: true }, few = { ...all, speed: false, altitude: false, crosshair: false, horizon: false };
  it('is always 16 lines of 30 characters, whatever the numbers', () => { for (const t of [s, { ...s, amps: 123.4, mah: 99999, flightS: 1e5, speedMs: 400, altitudeM: 1e4, rollDeg: 180, pitchDeg: -90, rssiDbm: -130 }]) { const l = layout(t, all, true); expect(l).toHaveLength(ROWS); for (const r of l) expect(r).toHaveLength(COLS); } });
  it('puts the numbers where the reference has them', () => { const l = layout(s, few, true); expect(l[1]).toContain(`${SYM.rssi}-42`); expect(l[2]).toContain('2:98'); expect(l[1]).toContain(`0.94${SYM.amp}`); expect(l[2].trimEnd()).toMatch(/32$/); expect(l[11]).toContain(`19${SYM.mah}`); expect(l[12]).toContain('3.65'); expect(l[13]).toContain('01:23'); expect(l[13]).toContain('ANGL'); expect(l[9].trim()).toBe('BATT < FULL'); });
  it('warns about the worst thing first', () => { expect(warning({ ...s, crashed: true, armed: false }, true)).toBe('CRASH'); expect(warning({ ...s, armed: false }, true)).toBe('DISARMED'); expect(warning({ ...s, restVolts: 3.2 }, true)).toBe('LAND NOW'); expect(warning({ ...s, restVolts: 3.45 }, true)).toBe('LOW BATTERY'); expect(warning({ ...s, volts: 3.1 }, true)).toBe('BATT < FULL'); expect(warning({ ...s, armedFor: 9 }, true)).toBe(''); expect(warning({ ...s, restVolts: 4.3 }, true)).toBe(''); });
  it('draws ten horizon pieces without gaps, tilting the right way', () => {
    const o = { ...few, horizon: true }, cells = (roll: number, pitch: number): number[] => { const l = layout({ ...s, armedFor: 9, rollDeg: roll, pitchDeg: pitch }, o, true), y: number[] = []; for (let c = 10; c < 20; c++) for (let r = 4; r < 12; r++) { const i = l[r].charCodeAt(c) - 0x80; if (i >= 0 && i <= 8) y.push(r * 9 + i); } return y; };
    for (const r of [0, 0.5, -0.5, 10, -20]) for (const p of [0, 3, -7]) expect(cells(r, p), `${r} ${p}`).toHaveLength(10); const right = cells(15, 0); expect(right[9]).toBeLessThan(right[0]); expect(cells(0, 10)[0]).toBeLessThan(cells(0, 0)[0]); // rolling right lifts the right end; nose down lifts the line
    const pic = new OsdPicture(); pic.draw(layout({ ...s, armedFor: 9 }, o, true)); for (let x = 10 * 12; x < 20 * 12; x++) { let lit = false; for (let y = 4 * 18; y < 12 * 18 && !lit; y++) lit = pic.data[(y * OSD_W + x) * 2] > 0; expect(lit, `column ${x}`).toBe(true); }
  });
  it('redraws only when something changed', () => { const p = new OsdPicture(), l = layout(s, few, true); expect(p.draw(l)).toBe(true); expect(p.draw(l)).toBe(false); expect(p.draw(layout({ ...s, mah: 20 }, few, true))).toBe(true); });
  it('loses signal with distance, walls and noise', () => { const near = linkNumbers(1, 0, 0), far = linkNumbers(30, 2, 0.8); expect(near.rssiDbm).toBeCloseTo(-20); expect(near.lq).toBe(100); expect(far.rssiDbm).toBeLessThan(-60); expect(far.lq).toBeLessThan(70); expect(linkNumbers(1, 99, 1).lq).toBeGreaterThanOrEqual(45); });
});
describe('chrome', () => { it('draws finite outlines even for a blade of no width', () => { for (const d of [blade([[0, 0, 0], [10, 0, 5], [20, 5, 0]]), blade([[5, 5, 0], [5, 5, 0]]), blade([[0, 0, 4], [50, 9, 2]], 0.4, 0.1, 0.8, 0.2)]) expect(d).not.toMatch(/NaN|Infinity/); }); });
