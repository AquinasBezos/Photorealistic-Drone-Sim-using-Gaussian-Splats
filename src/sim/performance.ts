import { AERO, BATTERIES, G, PROPULSION as PR, RHO, totalMass, type BatterySpec } from '../config/quad.ts';
import { clamp } from './filters.ts';
import { ocv, powerAt, speedPerVolt } from './drone.ts';

/** Steady motor speed, battery voltage and current at a fixed motor command. */
export function steadyMotors(cmd: number, soc: number, b: BatterySpec = BATTERIES.lava550): { omega: number; volts: number; amps: number } {
  let v = ocv.at(soc), amps = 0;
  for (let i = 0; i < 200; i++) { amps = 4 * powerAt.at(speedPerVolt.at(cmd) * v) / v + PR.avionicsAmps; v += (ocv.at(soc) - amps * b.resistanceOhm - v) * 0.3; }
  return { omega: speedPerVolt.at(cmd) * v, volts: v, amps };
}
/** Motor command that hovers. */
export function hoverCommand(soc: number, b: BatterySpec = BATTERIES.lava550): number {
  let lo = 0, hi = 1; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2, o = steadyMotors(m, soc, b).omega; if (4 * PR.kT * o * o > totalMass(b) * G) hi = m; else lo = m; } return (lo + hi) / 2;
}
/** Level flight at full throttle: the tilt where lift exactly carries the weight, and the speed there. Same force model the simulator steps. */
export function topSpeed(cda: number = AERO.cdaForward, kappaPitch: number = PR.kappa * PR.pitchM, soc = 0.8, b: BatterySpec = BATTERIES.lava550): { speed: number; tiltDeg: number } {
  const o = steadyMotors(1, soc, b).omega, W = totalMass(b) * G;
  const at = (deg: number): { speed: number; up: number } => {
    const s = Math.sin(deg * Math.PI / 180), c = Math.cos(deg * Math.PI / 180);
    const net = (v: number): [number, number] => { // [forward, up] force at level speed v; drag acts along body up and body forward
      const T = 4 * PR.kT * o * o * clamp(1 - v * s / (kappaPitch * o / (2 * Math.PI)), 0, PR.maxInflowGain), k = 0.5 * RHO * v * v, dUp = k * cda * AERO.cdaVerticalRatio * s, dFwd = k * cda * c;
      return [T * s - dUp * s - dFwd * c, T * c - dUp * c + dFwd * s - W];
    };
    let lo = 0, hi = 120; for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (net(m)[0] > 0) lo = m; else hi = m; }
    return { speed: lo, up: net(lo)[1] };
  };
  let lo = 1, hi = 89; for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (at(m).up > 0) lo = m; else hi = m; } // below this tilt it climbs, above it sinks
  return { speed: at(lo).speed, tiltDeg: lo };
}
/** Speed of a flat, motors-off fall. */
export const fallSpeed = (cda: number = AERO.cdaForward, b: BatterySpec = BATTERIES.lava550): number => Math.sqrt(2 * totalMass(b) * G / (RHO * cda * AERO.cdaVerticalRatio));
