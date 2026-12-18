// Fits the drag area so that full-throttle level flight matches the researched top speed.  run: node tools/fit_drag.ts
// Assumptions: 80 % charge, kappa 1.05, broadside drag = cdaVerticalRatio x edge-on drag. Pitch is unsettled, so all three published values are shown.
import { AERO, AIRFRAME, PROPULSION as PR } from '../src/config/quad.ts';
import { fallSpeed, hoverCommand, steadyMotors, topSpeed } from '../src/sim/performance.ts';
const full = steadyMotors(1, 0.8), hover = hoverCommand(0.8), h = steadyMotors(hover, 0.8);
console.log(`full throttle at 80 % charge: ${full.volts.toFixed(2)} V, ${full.amps.toFixed(1)} A, ${(4 * PR.kT * full.omega ** 2 / 9.81 * 1000).toFixed(0)} g thrust (static)`);
console.log(`hover: motor command ${(hover * 100).toFixed(1)} %, ${h.amps.toFixed(1)} A, ${h.volts.toFixed(2)} V`);
for (const inch of [1.1, 1.5, 1.8]) {
  const kp = PR.kappa * inch * 0.0254; let lo = 1e-5, hi = 0.02; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (topSpeed(m, kp).speed > AERO.topSpeedTarget) lo = m; else hi = m; }
  const r = topSpeed(lo, kp), none = topSpeed(1e-6, kp); console.log(`pitch ${inch} in: CdA ${(lo * 1e4).toFixed(1)} cm2 -> ${(r.speed * 3.6).toFixed(0)} km/h at ${r.tiltDeg.toFixed(0)} deg tilt; flat fall ${(fallSpeed(lo) * 3.6).toFixed(0)} km/h; without any drag ${(none.speed * 3.6).toFixed(0)} km/h`);
}
console.log(`in use: CdA ${(AERO.cdaForward * 1e4).toFixed(1)} cm2 -> ${(topSpeed().speed * 3.6).toFixed(1)} km/h; edge-on frontal box of the frame is about ${((AIRFRAME.wheelbaseM / Math.SQRT2 + 2 * AIRFRAME.ductRadiusM) * 0.035 * 1e4).toFixed(0)} cm2`);
