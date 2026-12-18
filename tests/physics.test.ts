import { writeFileSync } from 'node:fs';
import { afterAll, describe, expect, it } from 'vitest';
import { AERO, TUNE_DEFAULT, TUNE_FORUM, type Tune } from '../src/config/quad.ts';
import { Simulator } from '../src/sim/simulator.ts';
import { topSpeed } from '../src/sim/performance.ts';
import { floor, FRAME, hall, holdHeight, open, report, still } from './helpers.ts';

const fly = (world = open, tune: Tune = TUNE_DEFAULT, o = {}): Simulator => { const s = new Simulator(world, tune, o); s.drone.place(0, 2, 0); s.arm(0); return s; };
afterAll(() => writeFileSync('docs/physics_report.json', JSON.stringify(report, null, 2) + '\n'));

describe('flight', () => {
  it('hovers at a realistic throttle (28-40 %)', () => {
    const s = fly(), st = { i: 0 }; s.drone.mah = 110; let sum = 0, amps = 0, n = 0, drift = 0;
    for (let f = 0; f < 600; f++) { const t = holdHeight(s, 2, st); s.advance(FRAME, { ...still, throttle: t }); if (f > 360) { sum += t; amps += s.drone.amps; n++; drift = Math.max(drift, Math.abs(s.drone.pos[1] - 2)); } }
    const motor = s.fc.tune.idle + (1 - s.fc.tune.idle) * sum / n; report.hover = `stick ${(100 * sum / n).toFixed(1)} %, motor ${(100 * motor).toFixed(1)} %, ${(amps / n).toFixed(1)} A, height error ${(drift * 100).toFixed(1)} cm`;
    expect(sum / n).toBeGreaterThan(0.26); expect(motor).toBeGreaterThan(0.28); expect(motor).toBeLessThan(0.40); expect(drift).toBeLessThan(0.1);
  });
  it('reaches the researched top speed within 15 %', () => {
    const s = fly(open, { ...TUNE_DEFAULT, angleLimitDeg: 80 }); s.drone.mah = 90; s.drone.place(0, 2, 0, 0, false); let tilt = 35, v = 0, y0 = 0;
    for (let f = 0; f < 600; f++) { const climb = s.drone.vel[1]; tilt = Math.max(0, Math.min(75, tilt + climb * FRAME * 8)); const k = (tilt + climb * 3) / 80, stick = solveStick(k); s.advance(FRAME, { ...still, pitch: stick, throttle: Math.min(1, f / 60) }); if (f === 480) y0 = s.drone.pos[1]; if (f >= 480) v += Math.hypot(s.drone.vel[0], s.drone.vel[2]) / 120; }
    const climb = (s.drone.pos[1] - y0) / 2; report.topSpeed = `${(v * 3.6).toFixed(1)} km/h flown, ${(topSpeed().speed * 3.6).toFixed(1)} from the force balance, target ${(AERO.topSpeedTarget * 3.6).toFixed(0)}; tilt ${s.drone.pitchDeg.toFixed(0)} deg, climb ${climb.toFixed(2)} m/s`;
    expect(Math.abs(climb)).toBeLessThan(0.5); expect(v).toBeGreaterThan(AERO.topSpeedTarget * 0.85); expect(v).toBeLessThan(AERO.topSpeedTarget * 1.15);
  });
  for (const tune of [TUNE_DEFAULT, TUNE_FORUM]) for (const axis of ['roll', 'pitch', 'yaw'] as const) it(`${tune.name}: full-stick ${axis} reaches the set rate and settles`, () => {
    const s = fly(open, tune), k = { roll: 0, pitch: 1, yaw: 2 }[axis], max = tune.rates[axis].max, log: number[] = [], rel: number[] = []; s.fc.mode = 'acro'; s.drone.mah = 110;
    const rate = (): number => -[s.drone.w[2], s.drone.w[0], s.drone.w[1]][k] * 180 / Math.PI;
    for (let f = 0; f < 30; f++) s.advance(FRAME, { ...still, throttle: 0.35 });
    for (let f = 0; f < 240; f++) { s.advance(1 / 240, { ...still, throttle: 0.4, [axis]: 1 }); log.push(rate()); }
    for (let f = 0; f < 120; f++) { s.advance(1 / 240, { ...still, throttle: 0.4 }); rel.push(rate()); }
    const peak = Math.max(...log), end = log.slice(160), mean = end.reduce((a, b) => a + b) / end.length, sd = Math.sqrt(end.reduce((a, b) => a + (b - mean) ** 2, 0) / end.length), rise = log.findIndex(x => x > 0.9 * max) / 240 * 1000, under = Math.min(...rel), quiet = Math.max(...rel.slice(80).map(Math.abs));
    report[`${tune.name}, ${axis} step`] = `${mean.toFixed(0)} of ${max} deg/s, 90 % after ${rise.toFixed(0)} ms, overshoot ${(100 * (peak / max - 1)).toFixed(1)} %, ripple ${sd.toFixed(1)} deg/s; after release: rebound ${(-100 * under / max).toFixed(1)} %, left over ${quiet.toFixed(1)} deg/s`;
    expect(mean / max).toBeGreaterThan(0.95); expect(peak / max).toBeLessThan(1.15); expect(sd / max).toBeLessThan(0.03); expect(-under / max).toBeLessThan(0.2); expect(quiet / max).toBeLessThan(0.05);
  });
  it('angle mode levels from 45 degrees in about half a second', () => {
    const s = fly(); s.drone.q.set([0, 0, -Math.sin(Math.PI / 8), Math.cos(Math.PI / 8)]); let t = -1, worst = 0; // 45 deg of roll
    for (let f = 0; f < 120; f++) { s.advance(1 / 120, { ...still, throttle: 0.35 }); const a = Math.abs(s.drone.rollDeg); if (a < 5 && t < 0) t = (f + 1) / 120; if (a >= 5) t = -1; if (s.drone.rollDeg < worst) worst = s.drone.rollDeg; }
    report.level = `within 5 deg after ${(t * 1000).toFixed(0)} ms, overshoot ${(-worst).toFixed(1)} deg, ${Math.abs(s.drone.rollDeg).toFixed(1)} deg after 1 s`;
    expect(t).toBeGreaterThan(0); expect(t).toBeLessThan(0.6); expect(-worst).toBeLessThan(7);
  });
  it('wobbles in its own prop wash but stays in control', () => {
    const s = fly(), run = (thr: number, n: number): number => { let m = 0; for (let f = 0; f < n; f++) { s.advance(FRAME, { ...still, throttle: thr }); if (f > 30) m = Math.max(m, Math.hypot(s.drone.rollDeg, s.drone.pitchDeg)); } return m; };
    const calm = run(0.3, 120); s.drone.vel[1] = 0; const sink = run(0.16, 150); report.propWash = `largest tilt ${calm.toFixed(1)} deg hovering, ${sink.toFixed(1)} deg sinking at ${(-s.drone.vel[1]).toFixed(1)} m/s`; expect(sink).toBeGreaterThan(calm); expect(sink).toBeLessThan(15);
  });
  it('full battery sags, recovers and empties', () => {
    const s = fly(); for (let f = 0; f < 60; f++) s.advance(FRAME, { ...still, throttle: 1 }); const low = s.drone.volts; s.disarm(); for (let f = 0; f < 30; f++) s.advance(FRAME, still);
    report.battery = `full throttle from full: ${low.toFixed(2)} V, recovers to ${s.drone.volts.toFixed(2)} V`; expect(low).toBeGreaterThan(2.9); expect(low).toBeLessThan(3.35); expect(s.drone.volts).toBeGreaterThan(4.2);
  });
  it('refuses to arm above low throttle', () => { const s = new Simulator(open); expect(s.arm(0.3)).toBe('THROTTLE'); expect(s.fc.armed).toBe(false); expect(s.arm(0)).toBeNull(); });
});

describe('rigid body', () => {
  it('keeps angular momentum through a 600 rad/s tumble', () => {
    const s = new Simulator(open, TUNE_DEFAULT, { gyroNoise: false }), d = s.drone, L = (): number[] => { const b = [d.I.pitch * d.w[0], d.I.yaw * d.w[1], d.I.roll * d.w[2]], R = d.R; return [0, 3, 6].map(i => R[i] * b[0] + R[i + 1] * b[1] + R[i + 2] * b[2]); };
    d.w.set([400, 60, 440]); s.advance(FRAME / 4, still); const a = L(), m = Math.hypot(...a); for (let f = 0; f < 60; f++) s.advance(FRAME / 4, still); const b = L(), ratio = Math.hypot(...b) / m, turn = Math.acos(Math.min(1, (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (m * Math.hypot(...b)))) * 180 / Math.PI;
    report.tumble = `600 rad/s tumble, 0.25 s: momentum ${(ratio * 100).toFixed(1)} % left (drag takes the rest), axis drifted ${turn.toFixed(1)} deg`; expect(ratio).toBeLessThanOrEqual(1); expect(ratio).toBeGreaterThan(0.5); expect(turn).toBeLessThan(10);
  });
});

describe('contact', () => {
  it('drops, bounces and comes to rest on the floor', () => {
    const s = new Simulator(floor); s.drone.place(0, 1, 0); let impact = 0; for (let f = 0; f < 240; f++) for (const c of s.advance(FRAME, still)) impact = Math.max(impact, c.speed);
    report.drop = `1 m drop hits at ${impact.toFixed(1)} m/s, rests ${(s.drone.pos[1] * 1000).toFixed(1)} mm up, moving ${(Math.hypot(...s.drone.vel) * 1000).toFixed(1)} mm/s`;
    expect(impact).toBeGreaterThan(3.5); expect(s.drone.pos[1]).toBeGreaterThan(0.02); expect(s.drone.pos[1]).toBeLessThan(0.03); expect(Math.hypot(...s.drone.vel)).toBeLessThan(0.02);
  });
  it('never passes through the hall at 30 m/s', async () => {
    const w = await hall(), s = new Simulator(w), h = w.head, r = ((a: number) => () => (a = (a * 16807) % 2147483647) / 2147483647)(7); let deepest = 1, n = 0, bad = 0;
    while (n < 400) { const x = h.origin[0] + r() * h.dims[0] * h.voxel, y = h.origin[1] + r() * h.dims[1] * h.voxel, z = h.origin[2] + r() * h.dims[2] * h.voxel; if (w.sample(x, y, z) < 0.15) continue; n++; s.drone.place(x, y, z); const a = r() * 6.283, b = Math.asin(2 * r() - 1); s.drone.vel.set([30 * Math.cos(a) * Math.cos(b), 30 * Math.sin(b), 30 * Math.sin(a) * Math.cos(b)]); for (let f = 0; f < 20; f++) { s.advance(FRAME, still); if (!Number.isFinite(s.drone.pos[0] + s.drone.w[0])) bad++; deepest = Math.min(deepest, w.sample(s.drone.pos[0], s.drone.pos[1], s.drone.pos[2])); } }
    report.tunnel = `400 launches at 30 m/s: centre never closer than ${(deepest * 100).toFixed(1)} cm to a surface, ${bad} bad states`; expect(bad).toBe(0); expect(deepest).toBeGreaterThan(-0.02);
  }, 60000);
  it('survives 10 minutes of random input in the hall, and repeats exactly', async () => {
    const w = await hall(), run = (seconds: number, seed: number): { hash: string; bad: number; deepest: number; ms: number; hits: number; top: number } => {
      const s = new Simulator(w, TUNE_DEFAULT, { seed }); const [x, y, z] = w.head.spawn, r = ((a: number) => () => (a = (a * 16807) % 2147483647) / 2147483647)(seed + 11); s.drone.place(x, y, z); let bad = 0, deepest = 1, hits = 0, top = 0, st = { ...still }; const t0 = performance.now();
      for (let f = 0; f < seconds * 60; f++) {
        if (f % 12 === 0) st = { roll: 2 * r() - 1, pitch: 2 * r() - 1, yaw: 2 * r() - 1, throttle: r() }; if (f % 600 === 0) { s.fc.mode = s.fc.mode === 'angle' ? 'acro' : 'angle'; if (s.drone.restVolts < 3.6) s.drone.place(x, y, z); } if (f % 600 === 300) { let p: number[]; do p = [0, 1, 2].map(i => w.head.origin[i] + r() * w.head.dims[i] * w.head.voxel); while (w.sample(p[0], p[1], p[2]) < 0.2); s.drone.place(p[0], p[1], p[2], r() * 6, false); } if (!s.fc.armed) s.arm(0);
        hits += s.advance(FRAME, st).length; const d = s.drone, all = [...d.pos, ...d.vel, ...d.q, ...d.w, ...d.motor, d.volts]; if (!all.every(Number.isFinite)) bad++; deepest = Math.min(deepest, w.sample(d.pos[0], d.pos[1], d.pos[2])); top = Math.max(top, Math.hypot(...d.vel));
      }
      return { hash: [...s.drone.pos, ...s.drone.q].join(), bad, deepest, ms: performance.now() - t0, hits, top };
    };
    const a = run(600, 1), b = run(30, 2), c = run(30, 2); report.fuzz = `10 min: ${a.bad} bad states, ${a.hits} impacts, fastest ${(a.top * 3.6).toFixed(0)} km/h, centre never closer than ${(a.deepest * 100).toFixed(1)} cm; ${(a.ms / 600 / 10).toFixed(1)} % of one core in real time`;
    expect(a.bad).toBe(0); expect(a.deepest).toBeGreaterThan(-0.02); expect(b.hash).toBe(c.hash);
  }, 120000);
});
/** stick that gives `x` (-1..1) of the maximum rate, for the default rates */
function solveStick(x: number): number { let lo = -1, hi = 1; for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if ((m * 70 + 600 * Math.abs(m) * m) / 670 < x) lo = m; else hi = m; } return lo; }
