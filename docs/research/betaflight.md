# Betaflight internals (4.5 reference for the whoop-sim FC)

## Source pinned

- Repo: https://github.com/betaflight/betaflight
- Tag used: **4.5.5** (commit `4adbd3ef7cb546947600e5f747bd5453c9573063`). Latest 4.5.x tag at time of research. The 4.5-maintenance branch head was `7dcc85177c7fbcc9c23163487f1950e60720caa8` and was not used.
- Raw base: `https://raw.githubusercontent.com/betaflight/betaflight/4adbd3ef7cb546947600e5f747bd5453c9573063/`
- Line numbers below refer to the files at that tag. Files: `src/main/flight/pid.h`, `src/main/flight/pid.c`, `src/main/flight/pid_init.c`, `src/main/flight/mixer.c`, `src/main/flight/mixer_init.c`, `src/main/fc/rc.c`, `src/main/fc/controlrate_profile.c`, `src/main/pg/motor.c`, `src/main/sensors/gyro.h`, `src/main/sensors/gyro.c`.

## 1. PID scale factors and sum units (pid.h)

| Symbol | Value | Line |
|---|---|---|
| PID_MIXER_SCALING | 1000.0 | pid.h:32 |
| PIDSUM_LIMIT (roll/pitch) | 500 | pid.h:34 (default in pid.c:131) |
| PIDSUM_LIMIT_YAW | 400 | pid.h:35 (default pid.c:132) |
| PIDSUM_LIMIT_MIN / MAX | 100 / 1000 | pid.h:36-37 |
| PTERM_SCALE | 0.032029 | pid.h:44 |
| ITERM_SCALE | 0.244381 | pid.h:45 |
| DTERM_SCALE | 0.000529 | pid.h:46 |
| FEEDFORWARD_SCALE | 0.013754 | pid.h:50 |
| ITERM_RELAX_SETPOINT_THRESHOLD | 40.0 deg/s | pid.h:53 |
| ITERM_RELAX_CUTOFF_DEFAULT | 15 Hz | pid.h:54 |

Coefficient setup (pid_init.c:274-277):
- Kp = PTERM_SCALE * P
- Ki = ITERM_SCALE * I
- Kd = DTERM_SCALE * D
- Kf = FEEDFORWARD_SCALE * (F * 0.01)

Units: the PID sum is in the internal "PID units" (roughly deg/s-equivalent error times gain). The mixer divides the clipped sum by PID_MIXER_SCALING (1000) (mixer.c:622-637). Roll and pitch are clipped at pidSumLimit (500), yaw at pidSumLimitYaw (400), unless yaw spin recovery raises it to PIDSUM_LIMIT_MAX (1000).

## 2. Default PID profile (pid.c resetPidProfile, lines 121-230)

Per-axis gains as `{P, I, D, F}` (pid.h:62-64):
- Roll: P 45, I 80, D 40, F 120 (`PID_ROLL_DEFAULT`)
- Pitch: P 47, I 84, D 46, F 125 (`PID_PITCH_DEFAULT`)
- Yaw: P 45, I 80, D 0, F 120 (`PID_YAW_DEFAULT`)
- Level (angle): `{50, 75, 75, 50}` (pid.c:126). Angle gain = PID_LEVEL.P / 10 = 5.0. Angle FF gain = PID_LEVEL.F / 100 = 0.5 (pid_init.c:285-286).
- D_min: `{30, 34, 0}` (pid.h:65). d_min_gain 37, d_min_advance 20 (pid.c:195-196 region).

Other defaults (pid.c):
- angle_limit 60 deg (pid.c:138)
- horizon_limit_degrees 135 (pid.c:151), horizon_delay_ms 500 (pid.c:226)
- itermLimit 400 (pid.c:~147). itermWindupPointPercent 85.
- iterm_relax = ITERM_RELAX_RP (pid.c:158), iterm_relax_type = ITERM_RELAX_SETPOINT (pid.c:160), iterm_relax_cutoff = 15 (pid.c:159)
- anti_gravity_gain 80 (pid.c:~143), anti_gravity_cutoff_hz 5 and anti_gravity_p_gain 100 (pid.c:219-220)
- D-term LPF1: type PT1, static 75 Hz, dynamic min 75 Hz, max 150 Hz, dyn expo 5 (pid.c:169, 175, 177-178, 205; pid.h:67-68)
- D-term LPF2: PT1, 150 Hz (pid.c:174, 176; pid.h:69)
- Gyro LPF1: PT1, static = dyn min 250 Hz, dyn max 500 Hz, dyn expo 5. Gyro LPF2 static 500 Hz (gyro.h:43-45; gyro.c:110-131).
- TPA: tpa_mode = TPA_MODE_D (pid.c:221), tpa_rate 65 % (pid.c ~ line 222 is tpa_rate; grep-verified value 65), tpa_breakpoint 1350 (pid.c:223). tpa_low_* defaults: rate 20, breakpoint 1050, always 0 (pid.c:227-229 region).
- Feedforward: feedforward_transition 0 (pid.c:139), averaging OFF (pid.c:200), max_rate_limit 90 (pid.c:201), smooth_factor 25 (pid.c:202), jitter_factor 7 (pid.c:203), boost 15 (pid.c:204).
- angle_feedforward_smoothing_ms 80 (pid.c:224). Derived cutoff ~2 Hz (pid_init.c:242).
- Attitude (angle) filter: 3rd-order PT3 at ATTITUDE_CUTOFF_HZ = 50 Hz (pid_init.c:57, 241, 252-253).
- angle_earth_ref 100 (pid.c:225)
- Throttle boost 5 with cutoff 15 Hz (pid.c near 180s; `.throttle_boost = 5`, `.throttle_boost_cutoff = 15`).
- motor_output_limit 100 (pid.c ~ line 209), dyn_idle values (min rpm 0, P/I/D 50, max increase 150, start increase 50).
- thrustLinearization 0.
- Yaw lowpass 100 Hz (pid.c:~128 `.yaw_lowpass_hz = 100`).
- Dterm notch: off (pid.c ~129).
- Anti-gravity PD: see above.
- Crash recovery OFF by default (pid.c:150).
- Feedforward is ON in the default profile (F values above).
- Note: `#ifndef USE_D_MIN` fallback sets D roll 30, pitch 32 (pid.c:245-248); not used in normal builds.

## 3. How each term is computed (pid.c core loop)

Pseudocode (own wording, per axis, per PID loop tick):

```
err      = setpoint - gyro
# iterm relax (setpoint mode): if the high-passed setpoint is big,
# scale down the I-term error so the integrator does not wind on fast moves
P        = Kp * err * tpaFactor            # (pid.c:973)
I        = clamp(I_prev + (Ki + accel) * dynCi * dT * iErr, -itermLimit, +itermLimit)   # (pid.c:992-993)
dGyro    = LPF_dterm2( LPF_dterm1( gyro ) )  # D is on gyro, not error
dRate    = -(dGyro - dGyro_prev) * pidFrequency   # derivative (pid.c:1026)
D        = Kd * dRate * dMinFactor * tpaFactor   # (pid.c:1027-1057)
F        = Kf * setpointDelta              # setpointDelta = feedforward from rc.c (pid.c:1080-1081)
sum      = P + I + D + F                   # (pid.c:1134)
```

Notes:
- D is computed on the gyro measurement with its filters (LPF1 dynamic, LPF2 static). Sign is negated so that D opposes rate change.
- Feedforward is the smoothed setpoint derivative from rc.c `getFeedforward` (jitter attenuation, averaging, smoothing controlled by the feedforward_* settings). I did not fully read the smoothing code path; details UNVERIFIED beyond the parameter names.
- Yaw P is passed through a yaw P lowpass (`ptermYawLowpass`, pid.c:975).
- Anti-gravity boosts P during throttle changes (pid.c ~1116-1122).

## 4. Angle mode (pidLevel, pid.c:373-430)

Pseudocode:

```
rate_norm   = stick_setpoint_rate / maxRate(axis)          # Actual-rate normalised to ±1
angleTarget = angle_limit * rate_norm                      # degrees, angle_limit = 60
angleFF     = angle_limit * FF_gain_axis * angleFFgain * (1/maxRate)  # FF_gain = F of the axis, angleFFgain = PID_LEVEL.F/100
angleFF     = PT3(angleFF, cutoff from angle_feedforward_smoothing_ms)  # pid.c:384-387, pid_init.c:242
currentAng  = (attitude - trim) / 10                       # degrees
errAngle    = angleTarget - currentAng
angleRate   = errAngle * (PID_LEVEL.P / 10) + angleFF      # angleGain = P/10 = 5.0 at default
# earth-reference yaw compensation
angleRate  += yawSetpoint * sin(other axis angle) * angle_earth_ref
angleRate   = PT3(angleRate, 50 Hz)                        # attitudeFilter, pid.c:~ 406-408 region
setpoint    = angleRate  (ANGLE mode)  or  crossfade acro->angle by horizonStrength (HORIZON mode)
```

Horizon strength (pid.c:346-365): 1 at level, falling to 0 at horizon_limit_degrees (135). Sticks can reduce it (horizon_limit_sticks, horizon_ignore_sticks). It is smoothed by a 1-pole filter with time constant horizon_delay_ms (500 ms) on increases. Horizon gain applied in pid.c:359.

## 5. Mixer (mixer.c, mixer_init.c)

- Per-motor output (mixer.c ~286-330): `motorOutputNormalised = signPitch*pitch + signRoll*roll + signYaw*yaw` from the motor mix table, with throttle added later. Negative values clip to 0 unless crashflip_motor_percent > 0.
- PID sum to mixer (mixer.c:622-637): sums are clipped to pidSumLimit and divided by PID_MIXER_SCALING (1000).
- Throttle: rc throttle goes through throttle limit (`throttle_limit_percent`, applyThrottleLimit), then antigravity/TPA updates, dynamic LPF updates, then throttle boost (mixer.c:661-663: throttle += boost * HPF(throttle), constrained 0-1).
- Air mode / linear mixer normalisation (mixer.c:472-500): when airmode is off and throttle < 0.5, mix authority is scaled from 0.5 at 0 throttle to 1.0 at 0.5 throttle (`airmodeTransitionPercent`). The mix is normalised by motorMixRange when range > 1.
- Final motor output (mixer.c:395-420): `motorOutput = motorOutputMin + motorOutputRange * (mix + throttle*throttleWeight)`, constrained to [motorRangeMin, motorRangeMax]. Failsafe clamps to disarm value.
- Motor endpoints: motorOutputMin/Range from `motorInitEndpoints` (mixer_init.c:323) with motor_output_limit scaling (mixer.c:320-321).
- Dynamic idle (mixer.c:222-236): P/I/D controller on minimum motor RPS to a dyn_idle_min_rpm target, capped by dyn_idle_max_increase / start_increase.
- Digital idle: `mixerRuntime.idleThrottleOffset = getDigitalIdleOffset(motorConfig())` (mixer_init.c:478). Default `digitalIdleOffsetValue = 550` (pg/motor.c:77). The conversion from raw value to percent is UNVERIFIED (I did not locate `getDigitalIdleOffset`).
- Thrust linearisation (mixer.c ~399): applied when USE_THRUST_LINEARIZATION is set; default thrustLinearization = 0 (off).
- Quad X table (mixer_init.c:72-77), motor order and (throttle, roll, pitch, yaw) per motor:

  ```
  REAR_R : (1, -1,  1, -1)
  FRONT_R: (1, -1, -1,  1)
  REAR_L : (1,  1,  1,  1)
  FRONT_L: (1,  1, -1, -1)
  ```

  Struct field order confirmed in mixer.h:78-83 (throttle, roll, pitch, yaw).
- Alternate QuadX1234 order at mixer_init.c:232-238.
- yaw_motors_reversed default false (mixer_init.c:55). When true, the yaw sign in mixer.c flips (mixer.c:286 and ~640-641). This is the "props out" style reversal.
- PID_MIXER_SCALING details: see section 1.

## 6. Actual rates (rc.c applyActualRates, lines 209-219)

Formula (own pseudocode, verified from source):

```
x       = rcCommand / 500              # stick in [-1, 1]  (rc.c:650-652 divider 500)
e       = rcExpo / 100
expo_f  = |x| * (x^5 * e + x * (1 - e))
center  = rcRates * 10                 # deg/s at small stick
maxRate = rates * 10                   # deg/s at full stick
stickMv = max(0, maxRate - center)
rate    = x * center + stickMv * expo_f   # deg/s
```

Defaults (controlrate_profile.c:44-57):
- rates_type = RATES_TYPE_ACTUAL (line 48). Enum: BETAFLIGHT 0, RACEFLIGHT 1, KISS 2, ACTUAL 3, QUICK 4 (controlrate_profile.h:28-33).
- rcRates roll/pitch/yaw = 7 (center sensitivity 70 deg/s)
- rates roll/pitch/yaw = 67 (max rate 670 deg/s)
- rcExpo = 0
- Limits for Actual type: rcRates max 200, rates max 200, expo max 100 (controlrate_profile.c:73)

## 7. BetaFPV stock values for Meteor75 Pro

No BetaFPV-published CLI dump or stock PID/rate table was found. The searches found only community forum dumps (IntoFPV), which are not BetaFPV stock values. The Oscar Liang Pro II page says he shares custom tune settings on Patreon, and his Meteor75 (non-Pro) article says the stock tune is close. Neither gives numbers in the public text.

Community dump A (IntoFPV thread 29899, Meteor75 Pro P1 Whoop, firmware line `Betaflight / STM32G47X (SG47) 4.5.3`, commit 0e533ba, MSP API 1.46). Community-posted, not BetaFPV stock. Values:
- PID: roll P 60 I 102 D 49 F 48; pitch P 60 I 102 D 65 F 48; yaw P 60 I 102 F 48; d_min roll 44, pitch 58
- Rates: rc_rate 5 (roll/pitch/yaw), expo 45 (roll/pitch), 45 (yaw), srate roll/pitch 72, yaw 54
- Filters: gyro_lpf1_static_hz 0, gyro_lpf1_dyn_min_hz 0; dterm_lpf1 static 82, dyn min 82, dyn max 165; dterm_lpf2 static 165
- dshot_idle_value 500
- feedforward_averaging 2_POINT, feedforward_smooth_factor 60, feedforward_jitter_factor 10
- dyn_idle_min_rpm 30; tpa_rate 80
- vbat_max_cell_voltage 440, vbat_warning_cell_voltage 345
- Not present in dump: motor_output_limit, throttle_limit, yaw_motors_reversed, mixer

Community dump B (IntoFPV thread 23432, Meteor75 Pro analog, firmware 4.4.0 from 2023, not 4.5). Older, shown for reference only:
- PID: P pitch 50, I pitch 99, D pitch 62; P roll 48, I roll 95, D roll 54; I yaw 70; d_min roll 52, pitch 59; F pitch 157, roll 151, yaw 140
- dshot_idle_value 600; yaw_motors_reversed ON; vbat_max_cell_voltage 435; vbat_sag_compensation 100
- gyro_lpf1 275 Hz, gyro_lpf2 550 Hz; tpa_rate 75

Important: dump A uses the 4.5 `p_/i_/d_/f_` naming and the rc/expo/srate naming, so it fits this tag. Its provenance is an anonymous forum post and must be treated as UNVERIFIED for BetaFPV stock.

## Gaps

- Did not fully read getFeedforward (rc.c ~500-600) and the feedforward smoothing/averaging paths.
- Did not locate getDigitalIdleOffset and the dshot_idle_value to percent conversion.
- Did not read the full anti-gravity code (pid.c ~290-320), the TPA function body, or the dyn LPF update body beyond the summary lines above.
- Exact line numbers for some defaults (itermLimit, anti_gravity_gain, throttle_boost, motor_output_limit, yaw_lowpass_hz) are approximate; confirm against pid.c:121-230 before use.
- BetaFPV stock CLI dump for Meteor75 Pro: not found on support.betafpv.com or Oscar Liang's pages in search results. UNVERIFIED.
- Whether the Meteor75 Pro dump rates use RATES_TYPE_BETAFLIGHT or ACTUAL is UNVERIFIED (CLI does not show rates_type in the excerpt).
- Did not check 4.5.5 vs 4.5.0 differences; the tag used is 4.5.5.
