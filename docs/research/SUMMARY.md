# Phase 1 summary: chosen constants, sources and gaps (2026-12-18)

Status: **SOURCED** = read on the cited page or file. **DERIVED** = calculated here from sourced numbers. **ESTIMATE** = no source found; tagged `// ESTIMATE` in code.
"Checked" = the main model re-read the original itself, not only the subagent's note.

## Airframe (details: airframe.md)
| Constant | Value | Status | Source |
|---|---|---|---|
| Dry weight, Meteor75 Pro analog | 30.5 g | SOURCED (31.0-31.1 g for 2023 units) | https://betafpv.com/products/meteor75-pro-brushless-whoop-quadcopter |
| Batteries | LAVA 550 14.0 g; LAVA II 580 14.1 g; 480 about 12.7 g (Pro II, 40.9 - 28.2) | SOURCED / search listing / DERIVED | battery.md |
| All-up with 550 mAh | 44.5 g (Oscar Liang weighed 45.3 g) | DERIVED, agrees within 2 % | airframe.md |
| Wheelbase | 80.8 mm | SOURCED | BetaFPV product page |
| Motor | 1102, 21000 KV, 2.85 g each | SOURCED | https://betafpv.com/collections/1102-1104-motors/products/1102-brushless-motors-2026 |
| Prop | 45 mm, 3 blades, 0.32 g | SOURCED | https://betafpv.com/products/gemfan-1811-3-blade-propellers-1-5mm-shaft |
| Camera uptilt | 30 or 20 degrees; default 25 in the sim | SOURCED / choice | BetaFPV product page |
| Camera FOV (C03) | 160 degrees | search listing only, treat as ESTIMATE | airframe.md |
| Inertia | component estimate, cross-check Crazyflie 27 g: Izz 2.0e-5 kg m2 | ESTIMATE | https://arxiv.org/abs/2404.07837 |

## Thrust (thrust.md) - checked against the original chart
BetaFPV's bench table for this motor with the Gemfan 1811-3 prop: 9.6 g at 30 % (0.80 A, 16,081 rpm) up to 66.6 g at 100 % (9.18 A, 41,913 rpm, 3.81 V).
- k_T = 3.41e-8 N/(rad/s)^2 fits all eight rows within 0.6 g. DERIVED.
- Hover at 44.5 g: **32 % throttle, 3.8 A**. Reviewers report 28-35 % on the Pro II and 31-33 % on the Air75. The brief expected 35-55 %, so the test should accept about 28-40 %.
- Thrust to weight: 6.0 on the bench supply, about 4.1 once a real pack sags to 3.1-3.2 V.

## Prop at speed (prop_windtunnel.md) - read directly from UIUC wind-tunnel files
- Three-blade props lose all thrust at 0.98-1.09 times pitch speed (all props tested: 0.88-1.24). Start at kappa = 1.05.
- k_Q/k_T = 0.10 x diameter = 0.0046 m, by analogy with 5 and 9 inch three-blade props. ESTIMATE.
- **Pitch is unsettled**: BetaFPV's pages say 1.5 in and 1.8 in, and the "1811" code suggests 1.1 in. Only the product kappa x pitch matters, and it is fitted to the top speed, so this does not block anything.
- Ducts: multiplier 1.0 (ESTIMATE); the bench data may already include none of the duct effect.

## Top speed and drag (speed_drag.md)
- Target **80 km/h (22 m/s)**, accepted band 68-92. The only timed run found is for the Pro II with the DJI O4 camera, quoted in a comment: 70 m in a little over 3 s. No measurement exists for the original Pro. Reviewer estimates: 80-85 km/h.
- No drag figure for any whoop was found. CdA will be fitted to the target speed. ESTIMATE.

## Battery (battery.md)
- LiHV, 4.35 V full, 3.8 V nominal, 75C. SOURCED.
- Resistance 45 mOhm including plug and wiring. DERIVED from a reviewer's full-throttle sag to 3.1-3.2 V (gives 41-47).
- No voltage-versus-charge table for LiHV was found. The curve will be an ESTIMATE pinned to 4.35 V full and 3.8 V nominal.
- Warnings: the same reviewer uses 3.25 V warning and 3.1 V minimum. The brief says 3.5 V, which would trip on every punch-out, so 3.5 V will be applied to the sag-compensated voltage.

## Flight controller (betaflight.md) - PID scales, default PIDs and mixer table checked against the 4.5.5 source
- Scales P 0.032029, I 0.244381, D 0.000529, F 0.013754; sum / 1000; limits 500 and 400 (yaw).
- Defaults P/I/D/F: roll 45/80/40/120, pitch 47/84/46/125, yaw 45/80/0/120; D min 30/34/0; angle limit 60 degrees; level strength 50; Actual rates 70 centre, 670 max, 0 expo.
- BetaFPV publishes no stock tune that we could find. A forum dump for this quad (4.5.3: roll 60/102/49/48, pitch 60/102/65/48, yaw 60/102/-/48) will be offered as a second preset, marked unofficial. Betaflight defaults are the default, as the brief asks.
- Spin direction: not found officially. A 4.4 forum dump has `yaw_motors_reversed = ON` (props out); the sim uses props out. ESTIMATE.

## Radio and renderer (gamepad.md, spark.md)
- Axes run -1 to 1; RC radios show mapping "", so bind by index; a hat axis can read above 1; browsers show nothing until the first input. Chrome allows 16 axes and 32 buttons.
- EdgeTX classic mode: channels 1-8 are axes, 9 and up are buttons. Default channel order UNVERIFIED, which the one-control-at-a-time wizard makes irrelevant.
- Pin `@sparkjsdev/spark` 2.4.0 with `three` 0.180.0. Spark reads `.sog` directly.

## Fonts (fonts.md)
- Betaflight's OSD fonts are GPL-3, so they will not be copied. The OSD font will be our own 12x18 pixel set.
- Barlow (goggles strip), Orbitron (menu), VT323 (LCD readouts): all OFL, free to bundle.

## Open gaps
1. Real distance in the room (sets the scale of everything).
2. Measured top speed of the original Meteor75 Pro; any drag figure.
3. Prop pitch, spin direction, camera FOV, stock PIDs and rates.
4. LiHV discharge curve and pack resistance.
