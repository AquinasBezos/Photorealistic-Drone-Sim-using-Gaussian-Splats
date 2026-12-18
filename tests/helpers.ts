import { readFileSync } from 'node:fs';
import type { World } from '../src/sim/drone.ts';
import { DistanceField, parseGrid } from '../src/sim/grid.ts';
import { Simulator } from '../src/sim/simulator.ts';
import type { Sticks } from '../src/sim/fc.ts';
export const open: World = { sample: (_x, _y, _z, n) => { if (n) { n[0] = 0; n[1] = 1; n[2] = 0; } return 0.5; } };
export const floor: World = { sample: (_x, y, _z, n) => { if (n) { n[0] = 0; n[1] = 1; n[2] = 0; } return Math.min(0.5, y); } };
export async function hall(): Promise<DistanceField> { const b = readFileSync('public/assets/collision.bin'), g = await parseGrid(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer); return new DistanceField(g.head, g.data); }
export const still: Sticks = { roll: 0, pitch: 0, yaw: 0, throttle: 0 };
export const FRAME = 1 / 60;
/** Throttle stick that holds a height: a simple pilot. */
export function holdHeight(s: Simulator, y: number, state: { i: number }): number {
  const e = y - s.drone.pos[1]; state.i = Math.max(-0.4, Math.min(0.6, state.i + e * FRAME * 0.25)); return Math.max(0, Math.min(1, 0.3 + 0.5 * e - 0.25 * s.drone.vel[1] + state.i));
}
export const report: Record<string, string> = {};
