import type { Tune } from '../config/quad.ts';
import { TUNE_DEFAULT } from '../config/quad.ts';
import { Drone, type Contact, type DroneOptions, type World } from './drone.ts';
import { FlightController, type Sticks } from './fc.ts';

export const STEP = 1 / 2000; // physics and flight controller both run at 2 kHz
const MAX_FRAME = 0.1;        // a longer stall is dropped instead of being caught up

/** Fixed-step loop. The result depends only on the sequence of advance() calls, never on the clock. */
export class Simulator {
  readonly drone: Drone; readonly fc: FlightController; private left = 0; steps = 0; /** told about every step: where the drone was, where it is, the time and the step length in seconds */ watch: ((from: Float64Array, to: Float64Array, t: number, dt: number) => void) | null = null;
  /** position and attitude between the last two steps, for drawing */
  readonly viewPos = new Float64Array(3); readonly viewQ = new Float64Array(4); private readonly lastPos = new Float64Array(3); private readonly lastQ = new Float64Array(4);
  constructor(world: World, tune: Tune = TUNE_DEFAULT, o: DroneOptions = {}) { this.drone = new Drone(world, STEP, o); this.fc = new FlightController(tune, STEP); this.lastQ.set(this.drone.q); this.viewQ.set(this.drone.q); }
  /** Put the drone somewhere. The view jumps with it instead of gliding over from the last place. */
  place(x: number, y: number, z: number, yaw = 0, refill = true): void { const d = this.drone; d.place(x, y, z, yaw, refill); this.left = 0; this.lastPos.set(d.pos); this.lastQ.set(d.q); this.viewPos.set(d.pos); this.viewQ.set(d.q); }
  /** Returns a reason when arming is refused. */
  arm(throttle: number): string | null { if (this.fc.armed) return null; if (throttle > 0.05) return 'THROTTLE'; if (!this.drone.upright && !this.fc.turtle) return 'ANGLE'; this.fc.reset(); this.fc.flipping = this.fc.turtle; this.drone.crashed = false; this.fc.armed = true; return null; }
  disarm(): void { this.fc.armed = this.fc.flipping = false; }
  /** Advance by one drawn frame. The sticks count as one radio packet. Returns impacts since the last call. */
  advance(dt: number, sticks: Sticks): Contact[] {
    const d = this.drone; this.left += Math.min(Math.max(dt, 0), MAX_FRAME); this.fc.onPacket(sticks, dt);
    while (this.left >= STEP) { this.lastPos.set(d.pos); this.lastQ.set(d.q); d.step(this.fc); this.left -= STEP; this.steps++; this.watch?.(this.lastPos, d.pos, this.steps * STEP, STEP); }
    const a = this.left / STEP, s = this.lastQ[0] * d.q[0] + this.lastQ[1] * d.q[1] + this.lastQ[2] * d.q[2] + this.lastQ[3] * d.q[3] < 0 ? -1 : 1; let l = 0;
    for (let i = 0; i < 3; i++) this.viewPos[i] = this.lastPos[i] + (d.pos[i] - this.lastPos[i]) * a;
    for (let i = 0; i < 4; i++) { this.viewQ[i] = this.lastQ[i] * s * (1 - a) + d.q[i] * a; l += this.viewQ[i] ** 2; } l = 1 / Math.sqrt(l); for (let i = 0; i < 4; i++) this.viewQ[i] *= l;
    const hits = d.contacts; d.contacts = []; return hits;
  }
}
