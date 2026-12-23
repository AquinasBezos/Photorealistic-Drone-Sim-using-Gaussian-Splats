import { AERO, AIRFRAME, BATTERIES, BENCH, CONTACT, G, inertia, OCV, PROPULSION as PR, RHO, totalMass, type BatteryId, type BatterySpec, type Inertia } from '../config/quad.ts';
import { clamp, MonotoneCubic, PT, Rng } from './filters.ts';
import type { FlightController } from './fc.ts';

/**
 * Rigid-body whoop. World: metres, y up. Body: x right, y up, z backwards (the camera looks along -z), so Betaflight's
 * roll, pitch and yaw rates are -(wz, wx, wy).
 */
export interface World { /** distance to the nearest solid, metres; fills n with the direction away from it */ sample(x: number, y: number, z: number, n?: Float64Array | number[]): number }
export interface Contact { speed: number; x: number; y: number; z: number }

const DEG = 180 / Math.PI, OFF = AIRFRAME.wheelbaseM / 2 / Math.SQRT2;
/** rear right, front right, rear left, front left */
const MX = [OFF, OFF, -OFF, -OFF], MZ = [OFF, -OFF, OFF, -OFF];
/** +1 = turns anticlockwise seen from above (props in: front right and rear left) */
const SPIN = [-1, 1, 1, -1].map(s => (PR.propsOut ? -s : s));
/** contact spheres: four ducts and the canopy. Unlike the brief's single sphere, these tip the drone when it clips something. [x, y, z, radius] */
const HULL = [...MX.map((x, i) => [x, 0, MZ[i], AIRFRAME.ductRadiusM]), [0, 0.008, 0, 0.022]];

class Lut {
  private readonly v: Float64Array; private readonly k: number; private readonly n: number;
  constructor(f: (x: number) => number, max: number, n = 1024) { this.n = n; this.k = n / max; this.v = Float64Array.from({ length: n + 2 }, (_, i) => f(i / this.k)); }
  at(x: number): number { const a = clamp(x * this.k, 0, this.n), i = Math.floor(a); return this.v[i] + (this.v[i + 1] - this.v[i]) * (a - i); }
}
const RPM = 2 * Math.PI / 60;
// Below 30 % throttle the bench has no data: the curves run to zero at zero throttle (ESTIMATE). Speed is stored per volt, so it follows the battery.
export const speedPerVolt = new Lut((c => (x: number) => c.at(x))(new MonotoneCubic([0, ...BENCH.throttle], [0, ...BENCH.rpm.map((r, i) => r * RPM / BENCH.volts[i])])), 1);
export const powerAt = new Lut((c => (x: number) => c.at(x))(new MonotoneCubic([0, ...BENCH.rpm.map(r => r * RPM)], [0, ...BENCH.amps.map((a, i) => a * BENCH.volts[i])])), BENCH.rpm[7] * RPM * 1.2);
export const ocv = new Lut((c => (x: number) => c.at(x))(new MonotoneCubic(OCV.soc, OCV.volts)), 1);

export interface DroneOptions { battery?: BatteryId; seed?: number; gyroNoise?: boolean; cdaForward?: number; kappaPitch?: number; crashDisarm?: boolean }

export class Drone {
  readonly pos = new Float64Array(3); readonly vel = new Float64Array(3); readonly q = new Float64Array([0, 0, 0, 1]); /** body rates, rad/s */ readonly w = new Float64Array(3);
  readonly motor = new Float64Array(4); readonly thrust = new Float64Array(4); readonly gyro = new Float64Array(3); readonly R = new Float64Array(9);
  readonly spec: BatterySpec; readonly mass: number; readonly I: Inertia;
  rollDeg = 0; pitchDeg = 0; volts = 4.35; restVolts = 4.35; amps = 0; mah = 0; wash = 0; contacts: Contact[] = []; crashed = false; readonly world: World;
  private readonly dt: number; private readonly rng: Rng; private readonly noisy: boolean; private readonly washLpf: PT[]; private readonly washNorm: number; private readonly decay: number;
  private readonly cdx: number; private readonly cdy: number; private readonly kp: number; private readonly n = new Float64Array(3); private readonly crashDisarm: boolean;
  constructor(world: World, dt: number, o: DroneOptions = {}) {
    this.world = world; this.dt = dt; this.spec = BATTERIES[o.battery ?? 'lava550']; this.mass = totalMass(this.spec); this.I = inertia(this.spec); this.rng = new Rng(o.seed ?? 1); this.noisy = o.gyroNoise ?? true; this.crashDisarm = o.crashDisarm ?? false;
    this.cdx = o.cdaForward ?? AERO.cdaForward; this.cdy = this.cdx * AERO.cdaVerticalRatio; this.kp = o.kappaPitch ?? PR.kappa * PR.pitchM; this.washLpf = [0, 1, 2, 3].map(() => new PT(1, AERO.washHz, dt));
    const k = 2 * Math.PI * AERO.washHz * dt, g = k / (k + 1); this.washNorm = Math.sqrt((2 - g) / g); this.decay = 1 - Math.exp(-dt / PR.motorTauS); this.updateAttitude();
  }
  /** Put the drone somewhere, at rest, facing `yaw` (radians, 0 looks along -z). Battery is refilled unless told otherwise. */
  place(x: number, y: number, z: number, yaw = 0, refill = true): void {
    this.pos.set([x, y, z]); this.vel.fill(0); this.w.fill(0); this.motor.fill(0); this.q.set([0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)]); this.contacts = []; this.crashed = false; if (refill) { this.mah = 0; this.volts = this.restVolts = 4.35; } this.updateAttitude();
  }
  private updateAttitude(): void {
    const [x, y, z, w] = this.q, R = this.R; R[0] = 1 - 2 * (y * y + z * z); R[1] = 2 * (x * y - z * w); R[2] = 2 * (x * z + y * w); R[3] = 2 * (x * y + z * w); R[4] = 1 - 2 * (x * x + z * z); R[5] = 2 * (y * z - x * w); R[6] = 2 * (x * z - y * w); R[7] = 2 * (y * z + x * w); R[8] = 1 - 2 * (x * x + y * y);
    this.rollDeg = Math.atan2(-R[3], R[4]) * DEG; this.pitchDeg = Math.asin(clamp(R[5], -1, 1)) * DEG; // row 1 of R is world-up seen from the body
  }
  /** Betaflight only arms within 25 degrees of level (small_angle), except in turtle mode. */ get upright(): boolean { return this.R[4] > Math.cos(25 / DEG); }
  step(fc: FlightController): void {
    const { pos, vel, w, R, motor, dt, I, n } = this, rng = this.rng;
    // gyro: 0.5 deg/s rms plus vibration that grows with motor speed (ESTIMATE)
    const nz = this.noisy ? 0.5 + 1.5 * (Math.abs(motor[0]) + Math.abs(motor[1]) + Math.abs(motor[2]) + Math.abs(motor[3])) / 16000 : 0, g = this.gyro;
    g[0] = -w[2] * DEG; g[1] = -w[0] * DEG; g[2] = -w[1] * DEG; if (nz > 0) { g[0] += nz * rng.normal(); g[1] += nz * rng.normal(); g[2] += nz * rng.normal(); }
    fc.step(g, this.rollDeg, this.pitchDeg, 1 - 0.5 * this.wash);

    // air velocity in the body frame (no wind)
    const ax = R[0] * vel[0] + R[3] * vel[1] + R[6] * vel[2], ay = R[1] * vel[0] + R[4] * vel[1] + R[7] * vel[2], az = R[2] * vel[0] + R[5] * vel[1] + R[8] * vel[2], speed = Math.hypot(ax, ay, az);
    // prop wash: sinking through the drone's own downwash, weaker when moving sideways out of it
    const side = Math.hypot(ax, az), sink = clamp((-ay - AERO.washStart) / (AERO.washFull - AERO.washStart), 0, 1) * clamp(1 - side / 8, 0, 1); this.wash = fc.armed && !fc.flipping ? sink : 0; const turn = fc.flipping ? -1 : 1;
    const h = this.world.sample(pos[0], pos[1], pos[2], n), ge = n[1] > 0.7 && h < PR.groundEffectHeightM ? 1 + PR.groundEffectGain * (1 - Math.max(0, h) / PR.groundEffectHeightM) : 1;
    let fy = 0, tx = 0, ty = 0, tz = 0, watts = 0, hr = 0;
    for (let m = 0; m < 4; m++) {
      const cmd = fc.armed ? fc.motors[m] : 0, goal = turn * speedPerVolt.at(cmd) * this.volts, dw = (goal - motor[m]) * this.decay; motor[m] += dw; const o = motor[m], way = o < 0 ? -1 : 1, oo = o * o * way; // negative: running backwards, pushing the other way
      const inflow = way * (ay + (w[2] * MX[m] - w[0] * MZ[m])), pitchSpeed = this.kp * Math.abs(o) / (2 * Math.PI);
      let T = PR.kT * PR.ductGain * (way < 0 ? PR.reverseThrust : 1) * oo * clamp(1 - inflow / Math.max(pitchSpeed, 0.5), 0, PR.maxInflowGain) * ge;
      if (this.wash > 0) T *= 1 + AERO.washThrust * this.wash * clamp(this.washLpf[m].apply(rng.normal()) * this.washNorm, -2.5, 2.5);
      this.thrust[m] = T; fy += T; tx -= MZ[m] * T; tz += MX[m] * T; ty -= SPIN[m] * (PR.torquePerThrustM * PR.kT * oo + PR.rotorInertia * dw / dt); hr += SPIN[m] * o;
      watts += powerAt.at(Math.min(Math.abs(o), Math.abs(goal))) + Math.max(0, PR.rotorInertia * o * dw / dt);
    }
    // battery: resistance and charge used
    this.amps = watts / Math.max(this.volts, 1.5) + PR.avionicsAmps; this.mah += this.amps * dt / 3.6; this.restVolts = ocv.at(clamp(1 - this.mah / this.spec.capacityMah, 0, 1));
    this.volts += (Math.max(this.restVolts - this.amps * this.spec.resistanceOhm, 1.5) - this.volts) * Math.min(1, dt / 0.002); // 2 ms lag keeps the loop stable

    // drag, body axes
    const kd = -0.5 * RHO * speed, fx = kd * this.cdx * ax, fz = kd * this.cdx * az; fy += kd * this.cdy * ay;
    // rotation: damping, rotor and body gyroscopic terms
    const ws = AERO.angularLinear + AERO.angularQuadratic * Math.hypot(w[0], w[1], w[2]), H = PR.rotorInertia * hr; // rotor momentum lies along body y
    // momentum form: L = I w is updated by the torques, then carried into the turned body frame below. Unlike adding w x Iw directly, a very fast spin cannot gain energy.
    const lx = I.pitch * w[0] + dt * (tx - ws * w[0] + w[2] * H), ly = I.yaw * w[1] + dt * (ty - ws * w[1]), lz = I.roll * w[2] + dt * (tz - ws * w[2] - w[0] * H);
    w[0] = lx / I.pitch; w[1] = ly / I.yaw; w[2] = lz / I.roll;
    vel[0] += dt * (R[0] * fx + R[1] * fy + R[2] * fz) / this.mass; vel[1] += dt * ((R[3] * fx + R[4] * fy + R[5] * fz) / this.mass - G); vel[2] += dt * (R[6] * fx + R[7] * fy + R[8] * fz) / this.mass;
    pos[0] += dt * vel[0]; pos[1] += dt * vel[1]; pos[2] += dt * vel[2];
    const a = Math.hypot(w[0], w[1], w[2]) * dt / 2, s = a > 1e-9 ? Math.sin(a) / a * dt / 2 : dt / 2, c = Math.cos(a), px = w[0] * s, py = w[1] * s, pz = w[2] * s, q = this.q, [qx, qy, qz, qw] = q;
    q[0] = qw * px + qx * c + qy * pz - qz * py; q[1] = qw * py - qx * pz + qy * c + qz * px; q[2] = qw * pz + qx * py - qy * px + qz * c; q[3] = qw * c - qx * px - qy * py - qz * pz;
    const ux = 2 * (ly * pz - lz * py), uy = 2 * (lz * px - lx * pz), uz = 2 * (lx * py - ly * px); // L turned by the inverse of this step's rotation
    w[0] = (lx + c * ux + (uy * pz - uz * py)) / I.pitch; w[1] = (ly + c * uy + (uz * px - ux * pz)) / I.yaw; w[2] = (lz + c * uz + (ux * py - uy * px)) / I.roll;
    const l = 1 / Math.hypot(q[0], q[1], q[2], q[3]); q[0] *= l; q[1] *= l; q[2] *= l; q[3] *= l; this.updateAttitude();
    if (h < 0.12) this.collide(fc);
  }
  /** Push the hull spheres out of solids and apply bounce and friction. At 2 kHz even 30 m/s moves 1.5 cm a step, less than a hull sphere, so nothing can tunnel. */
  private collide(fc: FlightController): void {
    const { pos, vel, w, R, I, n } = this, im = 1 / this.mass;
    for (const [hx, hy, hz, r] of HULL) {
      const rx = R[0] * hx + R[1] * hy + R[2] * hz, ry = R[3] * hx + R[4] * hy + R[5] * hz, rz = R[6] * hx + R[7] * hy + R[8] * hz, pen = r - this.world.sample(pos[0] + rx, pos[1] + ry, pos[2] + rz, n);
      if (pen <= 0) continue;
      const nx = n[0], ny = n[1], nz = n[2]; pos[0] += nx * pen; pos[1] += ny * pen; pos[2] += nz * pen;
      const cx = rx - nx * r, cy = ry - ny * r, cz = rz - nz * r; // contact point from the centre of mass, world axes
      const push = (jx: number, jy: number, jz: number): void => { // impulse at the contact
        vel[0] += jx * im; vel[1] += jy * im; vel[2] += jz * im; const tx = cy * jz - cz * jy, ty = cz * jx - cx * jz, tz = cx * jy - cy * jx;
        w[0] += (R[0] * tx + R[3] * ty + R[6] * tz) / I.pitch; w[1] += (R[1] * tx + R[4] * ty + R[7] * tz) / I.yaw; w[2] += (R[2] * tx + R[5] * ty + R[8] * tz) / I.roll;
      };
      const soft = (dx: number, dy: number, dz: number): number => { // inverse effective mass along d
        const tx = cy * dz - cz * dy, ty = cz * dx - cx * dz, tz = cx * dy - cy * dx, bx = R[0] * tx + R[3] * ty + R[6] * tz, by = R[1] * tx + R[4] * ty + R[7] * tz, bz = R[2] * tx + R[5] * ty + R[8] * tz; return im + bx * bx / I.pitch + by * by / I.yaw + bz * bz / I.roll;
      };
      const at = (): [number, number, number] => { const ox = R[0] * w[0] + R[1] * w[1] + R[2] * w[2], oy = R[3] * w[0] + R[4] * w[1] + R[5] * w[2], oz = R[6] * w[0] + R[7] * w[1] + R[8] * w[2]; return [vel[0] + oy * cz - oz * cy, vel[1] + oz * cx - ox * cz, vel[2] + ox * cy - oy * cx]; };
      let [ux, uy, uz] = at(); const vn = ux * nx + uy * ny + uz * nz; if (vn >= 0) continue;
      const j = -(1 + (vn < -CONTACT.restitutionMinSpeed ? CONTACT.restitution : 0)) * vn / soft(nx, ny, nz); push(j * nx, j * ny, j * nz);
      [ux, uy, uz] = at(); const un = ux * nx + uy * ny + uz * nz; let sx = ux - un * nx, sy = uy - un * ny, sz = uz - un * nz; const sl = Math.hypot(sx, sy, sz);
      if (sl > 1e-6) { sx /= sl; sy /= sl; sz /= sl; const f = Math.min(CONTACT.friction * j, sl / soft(sx, sy, sz)); push(-f * sx, -f * sy, -f * sz); }
      if (vn < -0.5) { this.contacts.push({ speed: -vn, x: pos[0] + cx, y: pos[1] + cy, z: pos[2] + cz }); if (this.contacts.length > 64) this.contacts.shift(); }
      if (vn < -CONTACT.crashSpeed && this.crashDisarm) { fc.armed = fc.flipping = false; this.crashed = true; }
    }
  }
}
