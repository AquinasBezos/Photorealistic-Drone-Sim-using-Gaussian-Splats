/**
 * Meteor75 Pro (2026, analog) constants. Every number has a source, or is marked:
 *   DERIVED  = calculated from sourced numbers
 *   ESTIMATE = no source found; a reasoned guess or a fit. Listed in the final report.
 * Notes for each are in docs/research/.
 */
export const G = 9.81;
export const RHO = 1.225; // kg/m^3, from the brief

export interface BatterySpec { name: string; massKg: number; capacityMah: number; sizeM: [number, number, number]; resistanceOhm: number }

// Resistance, all packs: DERIVED from the same reviewer's full-throttle sag to 3.1-3.2 V (gives 41-47 mOhm with plug and wiring).
// https://oscarliang.com/betafpv-meteor75-pro-ii-analog/
export const BATTERIES: Record<'lava550' | 'lava580', BatterySpec> = {
  // 14 g, 68 x 15.5 x 6.7 mm: https://www.rotorama.com/product/betafpv-lava-550mah-1s-75c-4ks
  lava550: { name: 'LAVA 1S 550 mAh', massKg: 0.0140, capacityMah: 550, sizeM: [0.0155, 0.0067, 0.068], resistanceOhm: 0.045 },
  // 14.1 g, 70 mm long (seen in a search listing only): https://betafpv.com/collections/2024-prime-day/products/lava-ii-1s-battery
  lava580: { name: 'LAVA II 1S 580 mAh', massKg: 0.0141, capacityMah: 580, sizeM: [0.0155, 0.0067, 0.070], resistanceOhm: 0.045 },
};
export type BatteryId = keyof typeof BATTERIES;

export const AIRFRAME = {
  dryMassKg: 0.0305,    // https://betafpv.com/products/meteor75-pro-brushless-whoop-quadcopter
  wheelbaseM: 0.0808,   // motor to motor across the diagonal, same page
  motorMassKg: 0.00285, // https://betafpv.com/collections/1102-1104-motors/products/1102-brushless-motors-2026
  propMassKg: 0.00032,  // https://betafpv.com/products/gemfan-1811-3-blade-propellers-1-5mm-shaft
  propDiameterM: 0.045, // same page
  ductMassKg: 0.001,    // ESTIMATE, per duct
  ductRadiusM: 0.0245,  // ESTIMATE: prop radius + 1 mm gap + 1 mm wall
  stackSizeM: 0.030,    // ESTIMATE: flight controller, video transmitter, camera and canopy as a 30 mm cube
  batteryDropM: 0.012,  // ESTIMATE: battery centre below the centre of mass
  stackRiseM: 0.010,    // ESTIMATE: electronics above it
  cameraTiltDeg: 25,    // adjustable 20 or 30 on the real one (BetaFPV product page); 25 is a choice
  cameraFovDeg: 160,    // ESTIMATE: C03 camera, from a search listing only
} as const;

/**
 * Bench table for this motor with the Gemfan 1811-3 prop, one motor, read off BetaFPV's own chart (checked against the image):
 * https://betafpv.com/collections/1102-1104-motors/products/1102-brushless-motors-2026
 */
export const BENCH = {
  throttle: [0.30, 0.40, 0.50, 0.60, 0.70, 0.80, 0.90, 1.00],
  thrustG: [9.6, 16.7, 24.8, 34.1, 42.4, 50.2, 58.5, 66.6],
  amps: [0.80, 1.54, 2.52, 3.57, 4.73, 6.01, 7.41, 9.18],
  rpm: [16081, 21132, 25443, 29730, 33111, 36309, 39179, 41913],
  volts: [3.92, 3.91, 3.90, 3.88, 3.87, 3.85, 3.83, 3.81],
} as const;

export const PROPULSION = {
  kT: 3.41e-8,            // N/(rad/s)^2, DERIVED: fits all eight bench rows within 0.6 g
  torquePerThrustM: 0.0046, // ESTIMATE: 0.10 x diameter, by analogy with 5 and 9 inch three-blade props (docs/research/prop_windtunnel.md)
  motorTauS: 0.020,       // ESTIMATE: the brief's range is 15-30 ms, no bench data found
  rotorInertia: 9e-8,     // ESTIMATE, kg m^2: prop mass x R^2/3 plus a 1.1 g bell at 6.3 mm. Gives yaw its quick first response
  pitchM: 0.0457,         // 1.8 in, the maker's listing for this prop; other pages say 1.5 and the "1811" code suggests 1.1. Only kappa x pitch matters
  kappa: 1.05,            // zero-thrust advance ratio / pitch ratio. Three-blade props 0.98-1.09: https://m-selig.ae.illinois.edu/props/volume-2/propDB-volume-2.html
  maxInflowGain: 1.3,     // ESTIMATE: cap on the thrust gained when air comes from below
  ductGain: 1.0,          // ESTIMATE: the bench table probably has none of the duct effect, so no bonus is claimed
  reverseThrust: 0.6,     // ESTIMATE: thrust kept when a curved prop runs backwards at the same speed (turtle mode)
  propsOut: true,         // ESTIMATE: a forum dump for this quad has yaw_motors_reversed = ON
  groundEffectGain: 0.15, groundEffectHeightM: 0.1, // from the brief, tunable
  avionicsAmps: 0.4,      // ESTIMATE: video transmitter, camera and flight controller
} as const;

export const AERO = {
  topSpeedTarget: 22.2,   // m/s = 80 km/h. Best evidence is a timed 70 m run on the Pro II: https://oscarliang.com/betafpv-meteor75-pro-dji-o4-wide/
  cdaForward: 0.00113,    // m^2, fitted by tools/fit_drag.ts so that full-throttle level flight reaches topSpeedTarget. ESTIMATE (about a third of the frontal box, so it also absorbs whatever the thrust model misses)
  cdaVerticalRatio: 2.0,  // ESTIMATE: broadside drag over edge-on drag
  angularLinear: 2.0e-6,  // N m s, ESTIMATE
  angularQuadratic: 1.5e-8, // N m s^2, ESTIMATE
  washStart: 1.5, washFull: 6.0, // m/s of descent through the downwash, ESTIMATE
  washThrust: 0.5,        // ESTIMATE: random thrust change per motor (1 sigma, as a share) when sinking fast; tuned to give a few degrees of wobble
  washHz: 10,             // ESTIMATE
} as const;

/** Open-circuit voltage against charge left, LiHV. ESTIMATE: shape is a guess pinned to 4.35 V full and 3.8 V nominal. */
export const OCV = { soc: [0, 0.03, 0.08, 0.2, 0.4, 0.6, 0.8, 0.92, 1], volts: [3.0, 3.3, 3.55, 3.68, 3.78, 3.89, 4.06, 4.2, 4.35] } as const;
export const BATTERY_WARN_V = 3.5;  // brief; applied to the sag-compensated voltage, because under load 3.5 V trips on every punch-out
export const BATTERY_SAG_V = 3.3;   // brief: heavy sag below this, under load

export interface AxisPid { P: number; I: number; D: number; F: number; Dmin: number }
export interface Rates { center: number; max: number; expo: number }
/** hover: stick position that hovers, 0..1 as the flight display shows it. soft: 0..0.8, how much gentler the stick is around it */
export interface ThrottleShape { hover: number; soft: number }
/** ESTIMATE, by feel. The maker's thrust table alone hovers at about 28 %, lower than pilots of real whoops expect. */
export const THROTTLE_DEFAULT: ThrottleShape = { hover: 0.45, soft: 0.3 };
export interface Tune {
  name: string; roll: AxisPid; pitch: AxisPid; yaw: AxisPid; rates: { roll: Rates; pitch: Rates; yaw: Rates };
  angleLimitDeg: number; levelP: number; levelF: number; idle: number; tpaRate: number;
  dtermDynHz: [number, number]; dtermLpf2Hz: number; gyroDynHz: [number, number] | null; ffSmooth: number; ffJitter: number; /** without it the stick goes straight to the mixer */ throttle?: ThrottleShape;
}
const actual: Rates = { center: 70, max: 670, expo: 0 }; // controlrate_profile.c:44-57
/** Betaflight 4.5.5 defaults. https://github.com/betaflight/betaflight/blob/4adbd3ef7cb546947600e5f747bd5453c9573063/src/main/flight/pid.c#L121-L230 */
export const TUNE_DEFAULT: Tune = {
  name: 'Betaflight 4.5 defaults',
  roll: { P: 45, I: 80, D: 40, F: 120, Dmin: 30 }, pitch: { P: 47, I: 84, D: 46, F: 125, Dmin: 34 }, yaw: { P: 45, I: 80, D: 0, F: 120, Dmin: 0 },
  rates: { roll: actual, pitch: actual, yaw: actual }, angleLimitDeg: 60, levelP: 50, levelF: 50, idle: 0.055, tpaRate: 0.65,
  dtermDynHz: [75, 150], dtermLpf2Hz: 150, gyroDynHz: [250, 500], ffSmooth: 25, ffJitter: 7,
};
/** UNOFFICIAL: an anonymous forum dump for this quad (IntoFPV thread 29899, 4.5.3). Its rate values are left out, since the dump does not say which rate type they use. */
export const TUNE_FORUM: Tune = {
  ...TUNE_DEFAULT, name: 'Forum tune (unofficial)',
  roll: { P: 60, I: 102, D: 49, F: 48, Dmin: 44 }, pitch: { P: 60, I: 102, D: 65, F: 48, Dmin: 58 }, yaw: { P: 60, I: 102, D: 0, F: 48, Dmin: 0 },
  idle: 0.05, tpaRate: 0.8, dtermDynHz: [82, 165], dtermLpf2Hz: 165, gyroDynHz: null, ffSmooth: 60, ffJitter: 10,
};

export const CONTACT = { restitution: 0.3, friction: 0.4, restitutionMinSpeed: 0.3, crashSpeed: 9 } as const; // first two from the brief; crash speed ESTIMATE, m/s

export interface Inertia { pitch: number; yaw: number; roll: number }
/** Component estimate (brief 3.1). Cross-check: a 27 g Crazyflie has about 1.4e-5 / 2.2e-5 (https://arxiv.org/pdf/1608.05786, search text only). ESTIMATE */
export function inertia(b: BatterySpec): Inertia {
  const a = AIRFRAME, arm = a.wheelbaseM / 2, off = arm / Math.SQRT2, m = a.motorMassKg + a.propMassKg, d = a.ductMassKg, r2 = a.ductRadiusM ** 2;
  const stack = a.dryMassKg - 4 * (m + d), box = (stack / 12) * 2 * a.stackSizeM ** 2, [bx, by, bz] = b.sizeM, bm = b.massKg / 12, lift = b.massKg * a.batteryDropM ** 2 + stack * a.stackRiseM ** 2;
  const tilt = 4 * m * off ** 2 + 4 * d * (off ** 2 + r2 / 2) + box + lift;
  return { pitch: tilt + bm * (by * by + bz * bz), roll: tilt + bm * (bx * bx + by * by), yaw: 4 * m * arm ** 2 + 4 * d * (arm ** 2 + r2) + box + bm * (bx * bx + bz * bz) };
}
export const totalMass = (b: BatterySpec): number => AIRFRAME.dryMassKg + b.massKg;
