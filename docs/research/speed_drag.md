# Speed and drag research: BetaFPV Meteor75 Pro class (75 mm ducted 1S whoop)

Scope: measured top speed, marketing claims, drag data, hover and flight-time cross-checks.
Method: WebSearch (standard) plus WebFetch on pages actually opened. Anything taken only from a search snippet or not opened is marked UNVERIFIED.
Naming: the original Meteor75 Pro was not found as a page with speed data. Most data below is for its successors, the Meteor75 Pro II (analog and DJI O4 Wide variants). Treat these as near-proxies, not the same vehicle.

## 1. Measured top speeds (MEASURED)

| Vehicle / config | Speed | How obtained | Battery / props | Source |
|---|---|---|---|---|
| Meteor75 Pro II (DJI O4 Wide variant) | about 80 to 84 km/h (derived: 70 m in "a little over 3 s", about 23 m/s) | Reader-thread comment by the reviewer: timed run on Google Maps distance, 100% throttle. Single run, not GPS-logged, not radar. Author's wording: "over 80km/h". | Not stated | https://oscarliang.com/betafpv-meteor75-pro-dji-o4-wide/ (comment section) |

Only one measured figure exists for a 75 mm whoop in the sources checked. It is a single timed run quoted in a comment, so treat it as a sanity check, not a spec.

No measured top speed was found for: Meteor75 Pro (original), Air75 / Air75 II, Mobula7 1S (Oscar's review gives only a qualitative "faster than Mobula6"), Emax Tinyhawk Aero, or other 1102/1103 75 mm whoops.

## 2. Marketing and unsourced speed claims (CLAIM / ESTIMATE, not measured)

| Vehicle | Claimed or estimated speed | Who says so and how | Source |
|---|---|---|---|
| Meteor75 Pro II (analog) | "around 85 km/h" | Reviewer estimate, method not stated, no GPS (CLAIM / ESTIMATE) | https://oscarliang.com/betafpv-meteor75-pro-ii-analog/ |
| Meteor75 Pro II (O4 Wide) | "around 80km/h (50mph)" | Reviewer estimate; the author says the quad has no GPS | https://oscarliang.com/betafpv-meteor75-pro-dji-o4-wide/ |
| Meteor75 Pro II (O4 Wide) | about 90 to 95 km/h "pitch speed" | Reader calculation (1811 props, 21000 KV motors), not a test | https://oscarliang.com/betafpv-meteor75-pro-dji-o4-wide/ (comment) |
| Meteor75 Pro II (O4 Wide) | "explosive power", "snappy" | Qualitative marketing-style wording | https://oscarliang.com/betafpv-meteor75-pro-dji-o4-wide/ |
| Air75 | "zooms around like a rocket" indoors | Qualitative, no number | https://oscarliang.com/betafpv-air75/ |

## 3. Drag data

| Source | Object / config | Coefficient | Reference area | Speed range | Method | Status |
|---|---|---|---|---|---|---|
| Hattenberger, Bronz, Condomines, IMAV 2022, "Evaluation of drag coefficient for a quadrotor model" | Quadrotor (size and mass not confirmed) | Not read | Not read | Not read | Wind generator + motion capture (from search snippet) | UNVERIFIED. PDF is binary; WebFetch could not decode it. https://www.imavs.org/papers/2022/4.pdf |
| CEAS Aeronautical Journal 2024, s13272-023-00702-w | Small multirotor UAS, free-fall drag vs subsonic wind tunnel | Not read | Circle through rotor axes (per search snippet; must be checked) | Not read | Free-fall estimate checked against wind tunnel | UNVERIFIED. Springer page redirected to login. https://link.springer.com/article/10.1007/s13272-023-00702-w |
| Morris and Pretty, Univ. of Canterbury (IDETC) | Cross-geometry quadrotor airframe, pitch and yaw sweep | Lumped drag-area coefficients (values not read) | Not read | Not read | Wind tunnel, Fourier fit (R2 0.976 / 0.932 pitch; 0.733 / 0.508 yaw) | UNVERIFIED. Only a search snippet was read. https://idetc.secure-platform.com/a/solicitations/203/sessiongallery/14364/application/114020 |
| Crazyflie rotor drag thesis (arXiv 2604.00343) | Crazyflie, induced drag k_d | Snippet: k_d about 5.09e-6, thrust coeff about 4.26e-8 (Table 6.2) | n/a | Bench/linear fit; wind 0 to 8 m/s per other snippet | Bench test at 90 deg pitch | UNVERIFIED. Abstract page opened, numbers not in it. The PDF was not readable. https://arxiv.org/abs/2604.00343 |
| NASA Ames multicopter wind tunnel tests | Consumer multicopters, modified for testing | Not read | Not read | Not read | 7x10 ft tunnel | UNVERIFIED. PDF not readable. https://rotorcraft.arc.nasa.gov/Publications/files/72-2016-374.pdf |

Result: no CdA or frontal-area value was confirmed from a page opened for a ducted or ring-guarded 75 mm whoop, or for any small quad. Multirotor reference-area definitions are not standardised, so any CdA must be compared with its own reference-area definition.

## 4. Hover throttle and flight time (MEASURED by reviewers unless marked)

| Vehicle | Hover throttle | Flight time | Battery / conditions | Source |
|---|---|---|---|---|
| Meteor75 Pro II (O4 Wide) | about 28% (author); reader reports about 35% on 580 mAh stock tune | Author: 480 mAh 3:00 to 3:30; 580 mAh 4:00 to 4:30; 680 mAh 4:30 to 5:00. Aggressive flying: 3 to 4 min per pack. Claimed: 5:00 (580), 6:00 (680) | LAVA II 1S 480/580/680 mAh; battery not stated for hover figure | https://oscarliang.com/betafpv-meteor75-pro-dji-o4-wide/ |
| Meteor75 Pro II (analog) | not given ("very low", subjective) | Reviewer: about 4 min (480), 5 min (580), 6 min (680), aggressive style. Claimed: 10:30 (580), 11:30 (680) | LAVA II 1S, Gemfan 1811 3-blade, Freestyle 1102 | https://oscarliang.com/betafpv-meteor75-pro-ii-analog/ |
| Air75 | 31% on 450 mAh (fully charged); 33% on 550 mAh; about 50-55% indoors | 450 mAh: 5:30 to 6:00; 550 mAh: about 7:00 | 1S 450 mAh 75C / 550 mAh, 40 mm 2-blade props, 0802SE 23000KV | https://oscarliang.com/betafpv-air75/ |
| Mobula7 1S | not given | Author: over 5 to 6 min on 450 mAh (informal) | 1S 450 mAh, 40 mm props, RS0802 20000KV | https://oscarliang.com/mobula7-1s-whoop/ |

Weights (for the mass input):
- Meteor75 Pro II analog: 28.2 g without battery, 40.9 g with 480 mAh (spec and reviewer).
- Meteor75 Pro II O4 Wide: 42.2 g without battery per spec, but the comparison table lists 41.5 g; measured with battery: 54.9 g (480), 56.3 g (580), 58.5 g (680).
- Air75: 21 g airframe; 33.5 g with 450 mAh; 35.2 g with 550 mAh.
- Mobula7 1S: 36.9 g with 450 mAh (spec).

Note: the O4 variant is about 14 g heavier than the analog at the same battery. The brief's 40 to 45 g fits the analog variant, not the O4 variant.

No thrust, static-thrust, or thrust-to-weight data was found for any 75 mm whoop. Motor power and hover current are not reported in these sources.

## Recommended target top speed and why

Target: about 80 km/h (about 22 m/s) at full 1S charge, full throttle, level flight. Allow a band of 75 to 85 km/h.

Why:
- The only measured figure (about 80 to 84 km/h, timed over 70 m, reader comment) sits in this band.
- Two reviewer estimates (85 and 80 km/h) sit in the same band. They are not measurements.
- The 90 to 95 km/h pitch-speed figure is a calculation from prop pitch and KV. It is an upper bound, not a practical top speed.
- Speed should be capped by drag and thrust, not forced. The sim should reach about 80 km/h only with a well-tuned drag model, and the O4 variant should be set heavier than the analog.

Caveat: this is one timed run plus estimates. Do not present it as a measured spec. Confirm with a GPS-logged or timed run if you can get one.

## Gaps

- No measured (GPS, radar, or timed) top speed for the original Meteor75 Pro. The only figure is one comment on the O4 variant.
- No measured top speed for Air75, Air75 II, Mobula7 1S, Emax Tinyhawk Aero, or other 75 mm ducted 1S whoops.
- No confirmed CdA or frontal-area number for a ducted or ring-guarded micro quad. The IMAV 2022, CEAS 2024, Canterbury, Crazyflie thesis, and NASA sources could not be read (PDF or paywall). Re-check them by hand.
- No thrust, static-thrust, or hover-current data for a 75 mm whoop.
- Hover throttle is reported as a percentage of stick or PWM output, not as thrust or current. It cannot be converted to hover current without a motor and ESC model.
- Battery and props for the one timed run are not stated.
