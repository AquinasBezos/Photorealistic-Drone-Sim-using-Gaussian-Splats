import { expect, test } from 'vitest';
import { GateWorld } from '../src/race/gateWorld.ts';
import { clock, LapTimer } from '../src/race/timer.ts';
import { axes, cleanTrack, GATE, gateFaults, square, trackKey, type Gate, type Track } from '../src/race/track.ts';
import { Simulator } from '../src/sim/simulator.ts';
import { TRACKS } from '../src/race/hub.ts';
import { floorAt, raceable } from '../src/race/track.ts';
import { floor, hall, open, still } from './helpers.ts';

const gate = (id: number, x: number, z: number, yaw = 0, more: Partial<Gate> = {}): Gate => ({ id, x, y: 1, z, yaw, tilt: 0, size: 1, ...more });
const track = (loop: boolean, gates: Gate[], route = gates.map(g => ({ gate: g.id, back: false }))): Track => ({ name: 't', loop, start: { x: 0, z: 0, yaw: 0 }, gates, route });
/** Flies straight lines between points at 5 m/s. */
function run(t: LapTimer, path: [number, number, number][], dt = 0.0005): void { let now = 0, a = path[0]; for (const goal of path.slice(1)) { const from = a, n = Math.ceil(Math.hypot(...goal.map((v, i) => v - from[i])) / 5 / dt); for (let i = 1; i <= n; i++) { const b = from.map((v, k) => v + ((goal[k] - v) * i) / n) as [number, number, number]; now += dt; t.step(a, b, now, dt); a = b; } } }

test('gate axes are square to each other and follow the start pad convention', () => {
  const close = (a: readonly number[], b: number[]): void => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 9)); close(axes(gate(1, 0, 0)).ahead, [0, 0, -1]); close(axes(gate(1, 0, 0, 270)).ahead, [1, 0, 0]); close(axes(gate(1, 0, 0, 0, { tilt: 90 })).ahead, [0, 1, 0]);
  const { right: r, up: u, ahead: f } = axes(gate(1, 0, 0, 37, { tilt: 25 })); close([r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]], u);
});
test('a run is timed from the first gate to the last', () => {
  const t = new LapTimer(track(false, [gate(1, 0, -1), gate(2, 0, -6), gate(3, 0, -11)])), laps: number[] = []; t.onLap = ms => laps.push(ms); run(t, [[0, 1, 0], [0, 1, -13]]); expect(laps).toEqual([2000]); expect(t.running).toBe(false); expect(t.next).toBe(0);
});
test('laps run from gate 1 to gate 1, one after the other', () => {
  const t = new LapTimer(track(true, [gate(1, 0, -5), gate(2, 4, -5, 180)])), laps: number[] = [], lap: [number, number, number][] = [[0, 1, -10], [4, 1, -10], [4, 1, 0], [0, 1, 0]]; t.onLap = ms => laps.push(ms); run(t, [[0, 1, 0], ...lap, ...lap, [0, 1, -6]]); expect(laps).toEqual([5600, 5600]); expect(t.running).toBe(true); expect(t.bestMs).toBe(5600);
});
test('missed gates, the wrong way and flying past do not count', () => {
  const make = (): LapTimer => new LapTimer(track(false, [gate(1, 0, -1), gate(2, 0, -4)])); let t = make(); run(t, [[0, 1, -3], [0, 1, 1]]); expect(t.running).toBe(false); t = make(); run(t, [[0.36, 1, 0], [0.36, 1, -3]]); expect(t.running).toBe(false); /* the frame, not the opening */
  t = make(); run(t, [[0, 1, 0], [0, 1, -2], [2, 1, -2], [2, 1, -6], [0, 1, -6], [0, 1, -3]]); expect(t.next).toBe(1); expect(t.lastMs).toBeNull();
});
test('one gate can be flown twice, there and back', () => {
  const t = new LapTimer(track(false, [gate(1, 0, -5)], [{ gate: 1, back: false }, { gate: 1, back: true }])); run(t, [[0, 1, 0], [0, 1, -6], [0, 1, 0]]); expect(t.lastMs).toBe(400);
});
test('the time does not depend on the frame rate', () => {
  const time = (fps: number): number => { const s = new Simulator(open), t = new LapTimer(track(false, [gate(1, 0, -2), gate(2, 0, -5)])); s.watch = t.step; s.place(0, 1, 0); s.drone.vel[2] = -12; s.drone.vel[1] = 1.5; for (let i = 0; i < fps && t.lastMs === null; i++) s.advance(1 / fps, still); return t.lastMs!; }; const ms = time(60); expect(ms).toBeGreaterThan(200); for (const f of [20, 37, 144]) expect(Math.abs(time(f) - ms)).toBeLessThanOrEqual(1);
});
test('the frame is solid and the opening is not', () => {
  const g = gate(1, 0, 0), w = new GateWorld(open, [g]), n = [0, 0, 0]; expect(w.sample(0, 1, 0, n)).toBeCloseTo(GATE.inner, 6); expect(w.sample(0.36, 1, 0)).toBeLessThan(0); expect(w.sample(0.36, 1, 0.1, n)).toBeCloseTo(0.1 - GATE.thick / 2, 6); expect(n[2]).toBeCloseTo(1, 6); expect(w.sample(3, 1, 0)).toBe(0.5);
  w.sample(0.27, 1, 0, n); expect(n[0]).toBeCloseTo(-1, 6); w.sample(0.5, 1, 0, n); expect(n[0]).toBeCloseTo(1, 6);
  // the direction must point the way the distance grows, all around a turned gate
  const t = new GateWorld(open, [gate(1, 0, 0, 33, { tilt: 20, size: 1.4 })]); let seed = 1; const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647; let bad = 0, tried = 0;
  for (let i = 0; i < 3000; i++) { const p = [rnd() * 1.6 - 0.8, 1 + rnd() * 1.6 - 0.8, rnd() * 1.6 - 0.8], d = t.sample(p[0], p[1], p[2], n); if (d >= 0.45) continue; tried++; const e = 1e-4, ahead = t.sample(p[0] + n[0] * e, p[1] + n[1] * e, p[2] + n[2] * e); if (Math.abs((ahead - d) / e - 1) > 0.02) bad++; } expect(tried).toBeGreaterThan(500); expect(bad / tried).toBeLessThan(0.01);
});
test('the drone flies through the opening and bounces off the frame', () => {
  const shoot = (x: number, speed: number): Simulator => { const s = new Simulator(new GateWorld(floor, [gate(1, 0, -1)]), undefined, { crashDisarm: true }); s.place(x, 1.05, 0); s.drone.vel[2] = -speed; for (let i = 0; i < 20; i++) s.advance(1 / 60, still); return s; };
  const through = shoot(0, 8), hit = shoot(0.36, 11), tap = shoot(0.36, 5); expect(through.drone.pos[2]).toBeLessThan(-2); expect(through.drone.crashed).toBe(false); expect(hit.drone.pos[2]).toBeGreaterThan(-1); expect(hit.drone.crashed).toBe(true); expect(tap.drone.pos[2]).toBeGreaterThan(-1); expect(tap.drone.crashed).toBe(false);
});
test('damaged track files are repaired, and the key follows the layout only', () => {
  const t = cleanTrack({ name: ' My track ', gates: [{ id: 1, x: 'a', y: 1, z: 2, yaw: -90 }, { id: 1 }, { id: 3, x: 1e9, y: 1, z: 1 }, null], route: [{ gate: 1 }, { gate: 7 }, { gate: 3, back: true }, 4] }); expect(t.name).toBe('My track'); expect(t.gates.map(g => g.id)).toEqual([1, 3]); expect(t.gates[0]).toMatchObject({ x: 0, yaw: 270, size: 1 }); expect(t.route).toEqual([{ gate: 1, back: false }, { gate: 3, back: true }]); expect(cleanTrack(null).gates).toEqual([]); expect(cleanTrack(JSON.parse(JSON.stringify(t)))).toEqual(t);
  expect(trackKey({ ...t, name: 'other' })).toBe(trackKey(t)); expect(trackKey({ ...t, loop: !t.loop })).not.toBe(trackKey(t));
});
test('a badly placed gate is noticed', () => { expect(gateFaults(floor, gate(1, 0, 0))).toEqual([]); expect(gateFaults(floor, gate(1, 0, 0, 0, { y: 0.1 })).length).toBeGreaterThan(0); });
test('times read well', () => { expect(clock(9071)).toBe('9.071'); expect(clock(83456)).toBe('1:23.456'); expect(square(0, 0, 0.3, 0.1)).toBeCloseTo(-0.3); });
test('every track in the game can be flown: gates clear of the hall, start pad on the floor', async () => {
  const w = await hall(); expect(TRACKS.length).toBeGreaterThan(0); for (const t of TRACKS) { expect(raceable(t), t.name).toBe(true); for (const g of t.gates) expect(gateFaults(w, g), `${t.name}, gate ${g.id}`).toEqual([]); const y = floorAt(w, t.start.x, t.start.z); expect(y).toBeLessThan(0.12); expect(new GateWorld(w, t.gates).sample(t.start.x, y + 0.15, t.start.z)).toBeGreaterThan(0.1); }
});
