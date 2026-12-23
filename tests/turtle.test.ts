import { afterAll, describe, expect, it } from 'vitest';
import type { Sticks } from '../src/sim/fc.ts';
import { STARTS } from '../src/config/flight.ts';
import { KeyboardInput } from '../src/input/fallback.ts';
import { Simulator } from '../src/sim/simulator.ts';
import { floor, FRAME, hall, open, still } from './helpers.ts';

/** Upside down on the floor, at rest. */
const onItsBack = (yaw = 0): Simulator => { const s = new Simulator(floor); s.place(0, 0.06, 0, yaw); s.drone.q.set([Math.sin(yaw / 2), 0, Math.cos(yaw / 2), 0]); for (let i = 0; i < 120; i++) s.advance(FRAME, still); return s; };
const push: [string, Partial<Sticks>][] = [['roll right', { roll: 1 }], ['roll left', { roll: -1 }], ['pitch forward', { pitch: 1 }], ['pitch back', { pitch: -1 }]];
const times: string[] = []; afterAll(() => console.log(`turtle: ${times.join('; ')}`));

describe('turtle mode', () => {
  it('will not arm upside down without it', () => { const s = onItsBack(); expect(s.drone.R[4]).toBeLessThan(-0.95); expect(s.arm(0)).toBe('ANGLE'); s.fc.select('turtle'); expect(s.arm(0.5)).toBe('THROTTLE'); expect(s.arm(0)).toBeNull(); expect(s.fc.flipping).toBe(true); });
  for (const [name, stick] of push) for (const yaw of [0, 2]) it(`${name} flips it over, heading ${yaw}`, () => {
    const s = onItsBack(yaw); s.fc.select('turtle'); s.arm(0); let t = 0, top = 0;
    for (; t < 2 && s.drone.R[4] < 0; t += FRAME) { s.advance(FRAME, { ...still, ...stick }); top = Math.max(top, s.drone.pos[1]); } // a pilot lets go once it is past halfway
    const half = t; for (let i = 0; i < 180; i++) { s.advance(FRAME, still); top = Math.max(top, s.drone.pos[1]); }
    times.push(`${name} ${half.toFixed(2)} s, ${top.toFixed(2)} m high, ends ${s.drone.upright ? 'upright' : `at ${s.drone.R[4].toFixed(2)}`}`);
    expect(half).toBeLessThan(1); expect(s.drone.upright).toBe(true); s.disarm(); s.fc.select('angle'); expect(s.arm(0)).toBeNull(); expect(s.fc.flipping).toBe(false);
  });
  it('turns the way the stick points, on every axis', () => { for (const [i, stick] of [[0, { roll: 1 }], [1, { pitch: 1 }], [2, { yaw: 1 }]] as const) for (const k of [1, -1]) { const s = new Simulator(open, undefined, { gyroNoise: false }); s.place(0, 2, 0); s.fc.select('turtle'); s.arm(0); for (let f = 0; f < 6; f++) s.advance(FRAME, { ...still, roll: 0, ...Object.fromEntries(Object.entries(stick).map(([a, v]) => [a, v * k])) }); const g = [...s.drone.gyro]; expect(Math.sign(g[i]), `axis ${i}`).toBe(k); expect(s.drone.motor.filter(m => m < -50).length).toBe(2); expect(s.drone.motor.every(m => m <= 0)).toBe(true); } });
  it('held keys leave it upright on the hall floor, with a full and a nearly empty battery', async () => {
    const w = await hall(), bad: string[] = []; for (const used of [0, 440]) for (const p of STARTS.slice(0, 4)) for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']) for (const hold of [used ? 0.5 : 0.35, 1]) { // a tired battery needs the key a little longer
      const s = new Simulator(w), k = new KeyboardInput(), a = (p.yawDeg * Math.PI) / 360; let y = 1.2; while (y > 0 && w.sample(p.x, y, p.z) > 0.02) y -= 0.01; s.place(p.x, y + 0.1, p.z); s.drone.mah = used; s.drone.q.set([Math.sin(a), 0, Math.cos(a), 0]); for (let i = 0; i < 60; i++) s.advance(FRAME, still);
      k.setCharge(1 - used / 550); k.key('KeyT', true); k.key('Space', true); s.fc.select('turtle'); s.arm(0); k.key(key, true); for (let t = 0; t < hold + 1.2; t += FRAME) { if (t >= hold) k.key(key, false); s.advance(FRAME, k.read(FRAME).sticks); } if (!s.drone.upright) bad.push(`${p.id} ${key} ${hold} s, ${used} mAh used`);
    } expect(bad).toEqual([]);
  });
  it('ignores the throttle and small stick movements', () => { const s = onItsBack(); s.fc.select('turtle'); s.arm(0); for (let i = 0; i < 30; i++) s.advance(FRAME, { ...still, throttle: 1, roll: 0.14 }); expect([...s.fc.motors]).toEqual([0, 0, 0, 0]); });
  it('is latched at arming, both ways', () => {
    const s = new Simulator(open); s.place(0, 2, 0); s.fc.select('acro'); s.arm(0); s.fc.select('turtle'); s.advance(FRAME, { ...still, throttle: 0.5 }); expect(s.fc.flipping).toBe(false); expect(s.fc.mode).toBe('acro'); expect(s.drone.motor.every(m => m > 0)).toBe(true);
    const u = onItsBack(); u.fc.select('turtle'); u.arm(0); u.fc.select('acro'); for (let i = 0; i < 6; i++) u.advance(FRAME, { ...still, roll: 1 }); expect(u.fc.flipping).toBe(true); expect(Math.min(...u.drone.motor)).toBeLessThan(0);
  });
});
