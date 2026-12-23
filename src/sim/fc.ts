import { PROPULSION, type AxisPid, type Rates, type Tune } from '../config/quad.ts';
import { clamp, PT } from './filters.ts';
import { ThrottleCurve } from './throttle.ts';

/**
 * Flight controller modelled on Betaflight 4.5.5 (formulas and constants read from the source, code written for this project).
 * https://github.com/betaflight/betaflight/tree/4adbd3ef7cb546947600e5f747bd5453c9573063/src/main : flight/pid.c, pid.h, pid_init.c, mixer.c, fc/rc.c
 * Signs follow Betaflight: roll right, nose DOWN and yaw right are positive. Rates are deg/s.
 */
export type FlightMode = 'angle' | 'acro';
/** What the mode switch asks for. Turtle is Betaflight's "flip over after crash": it only takes effect when the drone is armed with it on. */
export type Mode = FlightMode | 'turtle';
/** roll, pitch, yaw in -1..1 (right, forward, right positive), throttle 0..1 */
export interface Sticks { roll: number; pitch: number; yaw: number; throttle: number }

const P_SCALE = 0.032029, I_SCALE = 0.244381, D_SCALE = 0.000529, F_SCALE = 0.013754, SUM = 1000; // pid.h:32-50
const LIMIT = [500, 500, 400], I_LIMIT = 400, RELAX_HZ = 15, RELAX_DPS = 40;   // pid.h:34-54
const D_RANGE_HZ = 85, D_LOW_HZ = 35, D_GAIN = 0.00008 * 37 / D_LOW_HZ, D_ADV = 0.00008 * 37 * 0.2 / D_LOW_HZ; // pid_init.c:51-54, 405-406
const AG_GAIN = 80, AG_KI = 0.34, AG_KP = 0.0034, WINDUP = 1 / (1 - 0.85);     // pid.h:57-58, pid_init.c:303
const TPA_BREAK = 0.35, BOOST = 5, BOOST_HZ = 15, FF_BOOST = 1.5, FF_LIMIT = 90;

/** "Actual" rates, rc.c:209-219 */
export function actualRate(x: number, r: Rates): number {
  const a = Math.abs(x), e = a * (x ** 5 * r.expo + x * (1 - r.expo));
  return x * r.center + Math.max(0, r.max - r.center) * e;
}

class Axis {
  readonly kp: number; readonly ki: number; readonly kd: number; readonly kf: number; readonly dMin: number; readonly rates: Rates;
  i = 0; setpoint = 0; ff = 0; p = 0; d = 0; f = 0; sum = 0; prevD = 0;
  // feedforward history, one entry per radio packet
  prevStick = 0; prevAbs = 0; prevSet = 0; prevSpeed = 0; prevAcc = 0; dup = false; rawSet = 0; rawFf = 0;
  readonly gyro1: PT | null; readonly gyro2: PT; readonly d1: PT; readonly d2: PT; readonly relax: PT; readonly range: PT; readonly low: PT;
  readonly setLpf: PT; readonly ffLpf: PT; readonly angFf: PT; readonly att: PT; readonly all: (PT | null)[];
  constructor(g: AxisPid, r: Rates, t: Tune, dt: number) {
    this.kp = P_SCALE * g.P; this.ki = I_SCALE * g.I; this.kd = D_SCALE * g.D; this.kf = F_SCALE * g.F / 100; this.rates = r; this.dMin = g.Dmin > 0 && g.Dmin < g.D ? g.Dmin / g.D : 0;
    this.gyro1 = t.gyroDynHz ? new PT(1, t.gyroDynHz[0], dt) : null; this.gyro2 = new PT(1, 500, dt); this.d1 = new PT(1, t.dtermDynHz[0], dt); this.d2 = new PT(1, t.dtermLpf2Hz, dt);
    this.relax = new PT(1, RELAX_HZ, dt); this.range = new PT(2, D_RANGE_HZ, dt); this.low = new PT(2, D_LOW_HZ, dt); this.setLpf = new PT(3, 30, dt); this.ffLpf = new PT(3, 30, dt);
    this.angFf = new PT(3, 1000 / (2 * Math.PI * 80), dt); this.att = new PT(3, 50, dt); // pid_init.c:57, 242
    this.all = [this.gyro1, this.gyro2, this.d1, this.d2, this.relax, this.range, this.low, this.setLpf, this.ffLpf, this.angFf, this.att];
  }
  reset(): void { for (const f of this.all) f?.reset(); this.i = this.setpoint = this.ff = this.p = this.d = this.f = this.sum = this.prevD = this.prevStick = this.prevAbs = this.prevSet = this.prevSpeed = this.prevAcc = this.rawSet = this.rawFf = 0; this.dup = false; }
}

/** (roll, pitch, yaw) share of each motor: rear right, front right, rear left, front left. mixer_init.c:72-77 */
const YS = PROPULSION.propsOut ? -1 : 1; // yaw_motors_reversed
const MIX = [[-1, 1, -YS], [-1, -1, YS], [1, 1, YS], [1, -1, -YS]];

const RAW_YAW = [-1, 1, 1, -1]; // mixer_init.c:72-77, before yaw_motors_reversed
/** crashflip_expo 35 (pg/motor.c:57); stick dead zone and motor dead band from mixer.c:269-270, the band as a share of the 2000 DShot steps */
const FLIP = { linear: 0.65, stickMin: 0.15, band: 20 / 2000 };
const flipCurve = (x: number): number => FLIP.linear * x + x ** 3 * (1 - FLIP.linear);

export class FlightController {
  readonly tune: Tune; readonly axes: Axis[]; readonly motors = new Float64Array(4); readonly motorMix = new Float64Array(4);
  armed = false; mode: FlightMode = 'angle'; /** the switch asks for turtle mode */ turtle = false; /** armed in turtle mode: the motors run backwards until the drone is disarmed */ flipping = false; airmode = true; mixRange = 0; throttle = 0; private thrRaw = 0; readonly curve: ThrottleCurve | null; /** raw throttle stick, 0..1 */ stick = 0;
  private readonly dt: number; private readonly thrLpf: PT; private readonly boostLpf: PT; private readonly agLpf: PT; private agPrev = 0;
  private yawSet = 0; private readonly target = [0, 0]; private lpfTick = 0;
  constructor(tune: Tune, dt: number) {
    this.tune = tune; this.dt = dt; this.curve = tune.throttle ? new ThrottleCurve(tune.throttle) : null; this.axes = [new Axis(tune.roll, tune.rates.roll, tune, dt), new Axis(tune.pitch, tune.rates.pitch, tune, dt), new Axis(tune.yaw, tune.rates.yaw, tune, dt)];
    this.thrLpf = new PT(3, 30, dt); this.boostLpf = new PT(1, BOOST_HZ, dt); this.agLpf = new PT(2, 5, dt);
  }
  reset(): void { for (const a of this.axes) a.reset(); this.thrLpf.reset(); this.boostLpf.reset(); this.agLpf.reset(); this.motors.fill(0); this.thrRaw = this.throttle = this.agPrev = this.mixRange = this.yawSet = 0; this.target[0] = this.target[1] = 0; }

  /** The mode switch. Turtle leaves the flight mode alone, so touching it in the air changes nothing. */
  select(m: Mode): void { this.turtle = m === 'turtle'; if (m !== 'turtle') this.mode = m; }

  /** Turtle mode: no stabilising and no throttle. The stick picks the one or two motors on the side to roll towards. mixer.c applyFlipOverAfterCrashModeToMotors */
  private flip(): void {
    const [r, p, y] = this.axes.map(a => a.prevStick), ar = Math.abs(r), ap = Math.abs(p), ay = Math.abs(y), sign = (x: number): number => (x < 0 ? 1 : -1);
    let sr = sign(r), sp = sign(p), sy = 0, len = Math.hypot(ap, ar), power = Math.hypot(flipCurve(ap), flipCurve(ar));
    if (ay > Math.max(ap, ar)) { len = ay; power = flipCurve(ay); sr = sp = 0; sy = sign(-y) * (PROPULSION.propsOut ? 1 : -1); } // Betaflight counts yaw to the left as positive
    const diagonal = len > 0 ? (ap + ar) / (Math.SQRT2 * len) : 0; if (diagonal < Math.sqrt(3) / 2) { if (ar > ap) sp = 0; else sr = 0; }
    const min = flipCurve(FLIP.stickMin), idle = this.tune.idle; power = Math.max(0, power - min) / (1 - min);
    for (let m = 0; m < 4; m++) { const out = Math.min(1, power * Math.max(0, sp * MIX[m][1] + sr * MIX[m][0] + sy * RAW_YAW[m])) * (1 - idle); this.motors[m] = out < FLIP.band ? 0 : idle + out - FLIP.band; }
  }

  /** One radio packet. `interval` is the time since the last one, s. Feedforward as in rc.c calculateFeedforward. */
  onPacket(s: Sticks, interval: number): void {
    const rate = 1 / clamp(interval, 0.001, 0.1), v = [clamp(s.roll, -1, 1), clamp(s.pitch, -1, 1), clamp(s.yaw, -1, 1)], smooth = 1 - this.tune.ffSmooth / 100;
    this.stick = clamp(s.throttle, 0, 1); this.thrRaw = this.curve ? this.curve.fromStick(this.stick) : this.stick;
    const cut = Math.max(15, rate * 1.5 / (1 + 30 / 10)); this.thrLpf.setCutoff(cut); // rc.c:303-310, 384
    for (let i = 0; i < 3; i++) {
      const a = this.axes[i], x = Number.isFinite(v[i]) ? v[i] : 0, set = actualRate(x, a.rates), abs = Math.abs(x - a.prevStick) * 500; a.prevStick = x;
      let speed = set - a.prevSet; a.prevSet = set; let jitter = 1, accOn = 1;
      if (this.tune.ffJitter > 0 && abs < this.tune.ffJitter) { const q = Math.max(1 - (abs + a.prevAbs) / (2 * this.tune.ffJitter), 0); jitter = 1 - q * q; }
      a.prevAbs = abs;
      if (abs > 0) { speed *= a.dup ? rate / 2 : rate; if (a.dup) accOn = 0; a.dup = false; }
      else { if (!a.dup) speed = a.prevSpeed + (Math.abs(set) < 0.95 * a.rates.max ? a.prevAcc : 0); else { speed = 0; a.prevSpeed = 0; } accOn = 0; a.dup = true; }
      speed = a.prevSpeed + smooth * (speed - a.prevSpeed); let acc = (speed - a.prevSpeed) * rate * 0.01; a.prevSpeed = speed; acc = a.prevAcc + smooth * (acc - a.prevAcc); a.prevAcc = acc * accOn;
      let ff = (speed + acc * FF_BOOST * jitter * accOn) * jitter;
      if (i < 2 && ff * set > 0) { const lim = (a.rates.max - Math.abs(set)) * FF_LIMIT; ff = lim > 0 ? clamp(ff, -lim, lim) : 0; }
      a.rawFf = ff; a.rawSet = set; a.setLpf.setCutoff(cut); a.ffLpf.setCutoff(cut);
    }
  }

  /** One control step. gyro in deg/s, attitude in degrees, all [roll, pitch, yaw] in Betaflight signs. Fills `motors` with 0..1 commands. `iScale` weakens the I-term (prop wash). */
  step(gyro: ArrayLike<number>, rollDeg: number, pitchDeg: number, iScale = 1): void {
    const t = this.tune, dt = this.dt, A = this.axes;
    if (!this.armed) { this.reset(); return; }
    if (this.flipping) { this.flip(); return; }
    // throttle, throttle boost, TPA and anti-gravity
    let thr = this.thrLpf.apply(this.thrRaw); const stickThr = thr;
    thr = clamp(thr + BOOST * (thr - this.boostLpf.apply(thr)), 0, 1);
    const tpaD = 1 - t.tpaRate / (1 - TPA_BREAK) * Math.max(stickThr - TPA_BREAK, 0), inv = 1 - stickThr; // D only
    let ag = Math.abs(stickThr - this.agPrev) / dt * inv * inv; if (stickThr > this.agPrev) ag *= inv * 0.5; this.agPrev = stickThr; ag = this.agLpf.apply(ag) * AG_GAIN;
    if (this.lpfTick++ % 8 === 0) { // dynamic low-pass cut-offs rise with throttle, pid.c:1223
      const c = stickThr * (1 - stickThr) * 0.5 + stickThr; for (const a of A) { a.d1.setCutoff((t.dtermDynHz[1] - t.dtermDynHz[0]) * c + t.dtermDynHz[0]); if (t.gyroDynHz) a.gyro1!.setCutoff((t.gyroDynHz[1] - t.gyroDynHz[0]) * c + t.gyroDynHz[0]); }
    }
    const windup = clamp((1 - this.mixRange) * WINDUP, 0, 1), angle = this.mode === 'angle', sum = [0, 0, 0];
    for (let i = 0; i < 3; i++) {
      const a = A[i]; let set = a.setLpf.apply(a.rawSet), ff = a.ffLpf.apply(a.rawFf);
      if (angle) {
        if (i < 2) { // pidLevel, pid.c:373-430
          const k = t.angleLimitDeg / a.rates.max, tgt = k * set, aff = a.angFf.apply(k * ff * t.levelF / 100);
          set = (tgt - (i === 0 ? rollDeg : pitchDeg)) * t.levelP / 10 + aff + this.yawSet * Math.sin(this.target[1 - i] * Math.PI / 180) * (i === 0 ? -1 : 1);
          this.target[i] = tgt; set = a.att.apply(set); ff = 0;
        } else { this.yawSet = set; set *= Math.cos(Math.max(Math.abs(this.target[0]), Math.abs(this.target[1])) * Math.PI / 180); }
      }
      let g = a.gyro2.apply(gyro[i]); if (a.gyro1) g = a.gyro1.apply(g);
      const err = set - g; a.setpoint = set; a.p = a.kp * err;
      // I-term relax on the setpoint (roll and pitch), pid.c:682-718
      let ie = err; if (i < 2) { const hp = Math.abs(set - a.relax.apply(set)); ie *= Math.max(0, 1 - hp / (angle ? RELAX_DPS * 0.2 : RELAX_DPS)); }
      a.i = clamp(a.i + (a.ki + ag * AG_KI) * windup * iScale * dt * ie, -I_LIMIT, I_LIMIT);
      const df = a.d2.apply(a.d1.apply(g)), rate = -(df - a.prevD) / dt; a.prevD = df;
      if (a.kd > 0) {
        let m = 1; if (a.dMin > 0) { m = Math.max(Math.abs(a.range.apply(rate)) * D_GAIN, Math.abs(ff) * D_ADV); m = Math.min(a.low.apply(a.dMin + (1 - a.dMin) * m), 1); }
        a.d = a.kd * rate * m * tpaD;
      }
      a.f = a.kf * ff; if (i < 2) a.p *= 1 + ag / Math.max(Math.abs(set) / 50, 1) * AG_KP;
      a.sum = a.p + a.i + a.d + a.f; sum[i] = clamp(a.sum, -LIMIT[i], LIMIT[i]) / SUM;
    }
    // mixer, mixer.c:571-637
    const mix = this.motorMix; let lo = Infinity, hi = -Infinity;
    for (let m = 0; m < 4; m++) { mix[m] = MIX[m][0] * sum[0] + MIX[m][1] * sum[1] + MIX[m][2] * sum[2]; lo = Math.min(lo, mix[m]); hi = Math.max(hi, mix[m]); }
    this.mixRange = hi - lo; const air = !this.airmode && thr < 0.5 ? 0.5 + thr : 1, norm = this.mixRange > 1 ? air / this.mixRange : air; thr = clamp(thr, -lo * norm, 1 - hi * norm); this.throttle = thr;
    for (let m = 0; m < 4; m++) this.motors[m] = t.idle + (1 - t.idle) * clamp(mix[m] * norm + thr, 0, 1);
  }
}
