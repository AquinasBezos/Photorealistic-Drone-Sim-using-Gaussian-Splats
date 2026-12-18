import { LINK, type VideoSettings } from '../config/video.ts';
import type { Contact, World } from './drone.ts';
import { clamp } from './filters.ts';
import type { QualityField } from './quality.ts';

export const smoothstep = (a: number, b: number, x: number): number => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** Metres of solid on the straight line between two points. Steps by the distance field in the open and 4 cm at a time inside things. */
export function solidBetween(w: World, a: ArrayLike<number>, b: ArrayLike<number>): number {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], len = Math.hypot(dx, dy, dz); if (!(len > 1e-6)) return 0;
  let s = 0, solid = 0;
  for (let guard = 0; s < len && guard < 4000; guard++) { const t = s / len, d = w.sample(a[0] + dx * t, a[1] + dy * t, a[2] + dz * t), step = Math.min(d > 0 ? Math.max(d, 0.04) : 0.04, len - s); if (d <= 0) solid += step; s += step; }
  return solid;
}

/** Numbers for the flight display. ESTIMATE: a 100 mW 2.4 GHz link in free space is about -20 dBm at 1 m and loses 20 dB for every ten times the distance; 8 dB per metre of solid, at most 30, is a guess. A real control link would stay near 100 % in here, so the percentage follows the video noise instead, to show the same trouble. */
export function linkNumbers(distanceM: number, solidM: number, noise: number): { rssiDbm: number; lq: number } { return { rssiDbm: -20 - 20 * Math.log10(Math.max(0.3, distanceM)) - Math.min(30, 8 * solidM), lq: 100 - 55 * smoothstep(0.35, 0.95, noise) }; }

/** Each part of the noise, 0..1. They combine like independent losses, so the total cannot pass 1. */
export interface NoiseTerms { quality: number; path: number; impact: number; battery: number; floor: number; total: number }

/** How bad the video is right now. Plain numbers in and out, so it can be tested without a screen. */
export class SignalModel {
  readonly terms: NoiseTerms = { quality: 0, path: 0, impact: 0, battery: 0, floor: 0, total: 0 };
  /** latest raw readings, for the debug panel */
  score = 0; solidM = 0; distanceM = 0;
  pilot: [number, number, number];
  private readonly field: QualityField | null; private readonly world: World; private slow = 1; private spike = 0;
  constructor(field: QualityField | null, world: World, pad: readonly number[]) {
    this.field = field; this.world = world; this.pilot = [0, 0, 0]; this.moveTo(pad);
  }
  /** The pilot stands at the start pad, eyes at head height unless something is in the way there. */
  moveTo(pad: readonly number[]): void { this.pilot = this.world.sample(pad[0], LINK.pilotEyeM, pad[2]) > 0 ? [pad[0], LINK.pilotEyeM, pad[2]] : [pad[0], pad[1], pad[2]]; }
  /** Nearest probe of the quality field, for the debug panel. */
  probe(): number[] | null { const f = this.field; if (!f) return null; const o = f.head.origin, v = f.head.voxel; return this.at.map((x, i) => Math.round((x - o[i]) / v)); }
  private readonly at = [0, 0, 0];
  /** Start again without a burst of noise from the last place. */
  reset(): void { this.slow = -1; this.spike = 0; }
  /** `R` is the camera's row-major rotation; half angles in radians. */
  update(dt: number, at: ArrayLike<number>, R: ArrayLike<number>, halfX: number, halfY: number, cellVolts: number, hits: readonly Contact[], v: VideoSettings): NoiseTerms {
    const t = this.terms; for (let i = 0; i < 3; i++) this.at[i] = at[i];
    this.score = this.field ? this.field.view(at[0], at[1], at[2], R, halfX, halfY) : v.good;
    t.quality = v.most * smoothstep(v.good, v.bad, this.score);
    this.solidM = solidBetween(this.world, this.pilot, at); this.distanceM = Math.hypot(at[0] - this.pilot[0], at[1] - this.pilot[1], at[2] - this.pilot[2]);
    t.path = 1 - (1 - LINK.solidMost * (1 - Math.exp(-this.solidM / LINK.solidM))) * (1 - LINK.farMost * smoothstep(LINK.near, LINK.far, this.distanceM));
    t.battery = LINK.batteryMost * smoothstep(LINK.lowVolts, LINK.emptyVolts, cellVolts); t.floor = v.floor;
    const goal = 1 - (1 - t.quality) * (1 - t.path) * (1 - t.battery);
    this.slow = this.slow < 0 ? goal : goal + (this.slow - goal) * Math.exp(-dt / (goal > this.slow ? LINK.riseS : LINK.fallS));
    this.spike *= Math.exp(-dt / LINK.impactFadeS); for (const h of hits) this.spike = Math.max(this.spike, LINK.impactMost * clamp(h.speed / LINK.impactSpeed, 0, 1));
    t.impact = this.spike; t.total = clamp(1 - (1 - this.slow) * (1 - t.impact) * (1 - t.floor), 0, 1); return t;
  }
}
