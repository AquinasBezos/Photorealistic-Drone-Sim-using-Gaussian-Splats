import { BENCH } from './quad.ts';
/** Percent, as on the sliders. */
export interface AudioSettings { on: boolean; volume: number; motors: number; hiss: number }
export const AUDIO_DEFAULT: Readonly<AudioSettings> = { on: true, volume: 60, motors: 100, hiss: 60 };
/** How the drone sounds. The pitch comes from the simulated motor speed; every level here is ESTIMATE, balanced by measuring loudness, because no recording of this drone was used. */
export const SOUND = {
  blades: 3, // Gemfan 1811 three-blade: https://betafpv.com/products/gemfan-1811-3-blade-propellers-1-5mm-shaft
  /** turns per second at full throttle, from the bench table */ fullRev: BENCH.rpm[BENCH.rpm.length - 1] / 60,
  /** strength of each multiple of the shaft speed. The blades pass at 3, 6, 9...; the rest is imbalance */ stack: [0, 0.16, 0.07, 1, 0.06, 0.05, 0.46, 0.03, 0.03, 0.24, 0.02, 0.02, 0.13, 0, 0, 0.07],
  /** loudness grows with speed to this power. Theory for propeller noise is nearer 2.5; less keeps hover audible on small speakers */ power: 1.7,
  motor: 0.13, wash: 0.2, hiss: 0.13, hit: 0.9, /** slowest knock that is heard and the one that is loudest, m/s */ hitFrom: 0.35, hitFull: 4, /** smallest gap between two knocks, s */ hitGap: 0.07,
  /** left to right place of each motor: rear right, front right, rear left, front left */ pan: [0.3, 0.3, -0.3, -0.3],
} as const;
