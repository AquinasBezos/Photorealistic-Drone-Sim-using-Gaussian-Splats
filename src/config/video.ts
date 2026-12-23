import { AIRFRAME } from './quad.ts';

/** Everything about the picture that can be changed while flying (F3 panel, later the settings menu). */
export type LinkKind = 'analog' | 'digital';
export interface VideoSettings {
  /** what bad signal looks like: static and smeared colour, or blocks as the bitrate drops */ link: LinkKind;
  /** lens field of view across the diagonal, degrees */ fovDeg: number;
  /** 0: flat projection, 1: fisheye (angle proportional to distance from the centre) */ fisheye: number;
  tiltDeg: number;
  /** scan score, dB: at or above `good` the scan adds no noise, at or below `bad` it adds `most` */ good: number; bad: number; most: number;
  /** noise that is always there */ floor: number;
  /** off: the clean picture, to compare */ noise: boolean;
  /** fixed noise strength for tuning, null to use the model */ manual: number | null;
}
export const VIDEO_DEFAULT: Readonly<VideoSettings> = {
  link: 'analog',
  // The C03 camera is listed as 160 degrees (ESTIMATE, search listing only). Drawing that flat spends nearly all pixels on the corners, so 130 is a choice.
  fovDeg: 130, fisheye: 1, tiltDeg: AIRFRAME.cameraTiltDeg,
  // Measured along the real flights by tools/path_quality.ts; the brief's 26 and 16 suit its own score formula, not the one in use. See docs/NOTES.md.
  good: 15, bad: 6,
  most: 0.5, // ESTIMATE, by eye: even the worst-scoring views of the scan are good enough to steer by, so the scan alone never hides them
  floor: 0.05, noise: true, manual: null,
};
/** Picture size the scan is drawn at and the analog signal is made at. 4:3, as the analog standards. */
export const FRAME_W = 720, FRAME_H = 540;
/** How much of the scan is drawn. `reach` is how many standard deviations of each splat are painted: 3 is how it was trained, smaller is quicker and loses soft edges. Measured with tools/frame_cost.mjs, see docs/NOTES.md. */
export interface Tier { name: 'full' | 'light'; scan: string; w: number; h: number; reach: number }
export const TIERS: Readonly<Record<Tier['name'], Tier>> = {
  full: { name: 'full', scan: 'assets/dyson.sog', w: FRAME_W, h: FRAME_H, reach: 3 },
  light: { name: 'light', scan: 'assets/dyson_mobile.sog', w: 540, h: 405, reach: Math.sqrt(5) },
};
/** Light for touch screens and for Intel's built-in graphics, where the full scan is far too slow. `?tier=full` or `?tier=light` overrides it. The chip names are a rule of thumb (ESTIMATE): only Intel UHD was measured. */
export function pickTier(query: string, touch: boolean, chip: string): Tier {
  const q = new URLSearchParams(query), asked = q.get('tier'); if (asked === 'full' || asked === 'light') return TIERS[asked];
  return q.has('mobile') || touch || (/intel/i.test(chip) && !/\barc\b/i.test(chip)) || /swiftshader|basic render/i.test(chip) ? TIERS.light : TIERS.full;
}
/** Bitrate of the digital link, Mbit/s. ESTIMATE: 25 with a clean picture, 2 at the worst. An analog link has none. */
export const mbps = (noise: number): number => 2 + 23 * (1 - Math.min(1, Math.max(0, noise))) ** 2;
/** Interlaced fields per second (NTSC) */
export const FIELD_HZ = 60;
/** Camera position from the centre of mass in body axes, metres. ESTIMATE from photos: front of the canopy. */
export const CAMERA_AT: readonly [number, number, number] = [0, 0.014, -0.022];

/** Noise that does not come from the scan. All ESTIMATE, set by eye: no measurement of this video link indoors was found. */
export const LINK = {
  pilotEyeM: 1.6,
  /** metres of solid that bring the blocked-signal noise to 63 % of its most */ solidM: 1.5, solidMost: 0.5,
  /** open-air loss: none up to `near`, `farMost` at `far`. 400 mW indoors hardly cares about 50 m */ near: 15, far: 60, farMost: 0.12,
  /** impact spike: full at this speed, m/s */ impactSpeed: 4, impactMost: 0.75, impactFadeS: 0.14,
  /** one cell under load, volts */ lowVolts: 3.3, emptyVolts: 2.9, batteryMost: 0.12,
  riseS: 0.08, fallS: 0.3,
} as const;
