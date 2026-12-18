# Static thrust research: BetaFPV 1102 motor, Meteor75 Pro class (1S)

Scope: static thrust, throttle, voltage, current, RPM, power and efficiency for the BetaFPV 1102 motor at about 21000-22000 KV on 1S, with a 45 mm 3-blade prop.

Result in one line: no dataset exists for the exact 21000 KV + 45 mm 3-blade combination. The closest is the manufacturer's 1102 21000 KV load-performance chart, which uses the GF 1811-3 prop (a 3-blade prop that the same BetaFPV page also recommends alongside the 45 mm 3-blade).

---

## Dataset A (best match): BetaFPV 1102 Freestyle 21000KV, GF 1811-3 prop

Source: BetaFPV product page https://betafpv.com/collections/1102-1104-motors/products/1102-brushless-motors-2026 (page opened). The table is an image embedded in the page: https://cdn.shopify.com/s/files/1/1778/6615/files/1102_Brushless_Motors_2026_load_performance.jpg?v=1782984849 . **Transcribed from the image** (downloaded to a temp folder and read visually). Remark on the chart: "The above data represents the test samples only." No test conditions (air temperature, battery, thrust stand, prop-to-motor distance) are stated on the chart.

- Motor: BetaFPV 1102 Brushless Motors (2026), chart label "Freestyle 1102 - 21000KV"
- KV: 21000
- Prop: GF 1811-3
- Voltage column: 3.92 V to 3.81 V across the sweep (battery sag under load)

| Voltage (V) | Throttle (%) | Current (A) | Speed (RPM) | Thrust (g) | Efficiency (g/W) | Input (W) |
|---|---|---|---|---|---|---|
| 3.92 | 30 | 0.80 | 16081 | 9.6 | 3.05 | 3.1 |
| 3.91 | 40 | 1.54 | 21132 | 16.7 | 2.77 | 6.0 |
| 3.90 | 50 | 2.52 | 25443 | 24.8 | 2.53 | 9.8 |
| 3.88 | 60 | 3.57 | 29730 | 34.1 | 2.46 | 13.9 |
| 3.87 | 70 | 4.73 | 33111 | 42.4 | 2.31 | 18.3 |
| 3.85 | 80 | 6.01 | 36309 | 50.2 | 2.17 | 23.1 |
| 3.83 | 90 | 7.41 | 39179 | 58.5 | 2.06 | 28.4 |
| 3.81 | 100 | 9.18 | 41913 | 66.6 | 1.91 | 35.0 |

Sanity checks (done by hand on the transcribed numbers):
- Thrust rises monotonically with throttle: yes.
- Efficiency equals thrust / input in every row (for example 66.6 / 35.0 = 1.90, listed 1.91; 9.6 / 3.1 = 3.10, listed 3.05). Differences are rounding.
- Voltage x current equals input power in every row (for example 3.81 x 9.18 = 35.0 W). Consistent.
- Input W at 100% (35.0 W) and current at 100% (9.18 A) match the page's listed Maximum Power 35 W and Maximum Current 9.2 A.
- **Flag:** efficiency at 80%, 90% and 100% throttle (2.17, 2.06, 1.91 g/W) is slightly below the 2-6 g/W band you asked me to expect. At full throttle the motor is working hard and this is typical for a small motor near its power limit, so I have kept the rows as printed, but treat the top-throttle efficiency as the manufacturer's figure only.
- Speed sanity: 41913 RPM at 3.81 V is about 52% of the no-load figure (21000 x 3.81 = 80,010 RPM). Plausible under load.

Motor mass for this motor (BetaFPV page, opened): 2.85 g per motor. Max power 35 W, max current 9.2 A, rated 1S (4.2 V), shaft 1.5 mm, 5 mm long. Source: same product page.

---

## Dataset B (older motor, thrust summary only, no table): BetaFPV 1102 22000KV (2022 version), GF-1635-3B prop

Source: https://betafpv.com/products/1102-13500kv-brushless-motors.json (BetaFPV product data, opened; the same page appears as https://betafpv.com/products/1102-13500kv-brushless-motors, which returned HTTP 429 to WebFetch). Figures are from the spec block on the page; no throttle, voltage, current or RPM data is given.

| Motor | KV | Prop (as tested) | Voltage | Throttle | Thrust (g) | Efficiency (g/W) | Weight (g) |
|---|---|---|---|---|---|---|---|
| BetaFPV 1102 (22000KV, 2022) | 22000 | GF-1635-3B | 1S (not stated numerically) | not stated | 46.3 | 1.90 | 2.79 |
| BetaFPV 1102 (18000KV, 2022) | 18000 | GF-1635-3B | 1S (not stated numerically) | not stated | 40.6 | 2.11 | 2.95 |

Differences from the target: 1635 is a 1.6 inch class prop (about 40 mm; the page itself lists "40mm 3-Blade Props" as recommended parts, which I have not verified against the GF-1635-3B spec). The test operating voltage is not given. Efficiency 1.90 g/W at the 22000 KV version is the same class as Dataset A's full-throttle value (1.91 g/W).

---

## Dataset C (excluded, different prop class): Oscar Liang 31 mm prop shootout

Source: https://oscarliang.com/tiny-whoop-prop (page opened). Table of max thrust and efficiency only. Props: HQProp 31MMX3, 31MMX4, Micro Whoop 1.2X1.3X4, Gemfan 1219X3, Gemfan 1220X4, HB31, Kingkong 4-Blade. Thrust 17.7-20.0 g, efficiency 1.59-1.78 g/W. Motor not named in the article; a comment says "0802 20000kv". Not usable for a 45 mm prop. Charts are images, not transcribed.

---

## Which one to use and why

Use **Dataset A** (BetaFPV 1102 21000KV load-performance chart). It is the only dataset I found with a full throttle sweep, current, RPM, thrust, efficiency and power for the matching motor KV, and it is the same motor family that the Meteor75 Pro uses. The props differ: it used the GF 1811-3, not the 45 mm 3-blade. The product page recommends both the GF 1811 3-Blade and the GF 45 mm 3-Blade props for this motor, and the 1811 name suggests a roughly 1.8 inch (about 46 mm) diameter, so it is probably close to a 45 mm class prop. **UNVERIFIED:** the pitch and diameter of GF 1811-3 were not confirmed on a page I opened. A rcdrone listing I could not open (403) and another search snippet disagree on pitch (1.5 in vs 1.8 in), so do not rely on the name for geometry.

How it differs from the real quad (Meteor75 Pro, 45 mm 3-blade on 1102 21000 KV):
- Prop: GF 1811-3 used in the test, not a 45 mm 3-blade. Diameter/pitch uncertain (see above).
- Test conditions: not stated (thrust stand type, air, distance from ground, battery).
- Voltage: sweep runs from 3.92 V to 3.81 V, so the data is for a fresh-to-near-empty 1S range, not a fixed 3.7 V.
- The chart is manufacturer data, not an independent test.
- The quad's motor mass in the sim should be the 2.85 g above.

Dataset B is only a sanity cross-check for the 22000 KV version with a 1635 prop. It does not give throttle curves.

---

## Gaps

- **Internal resistance (ohm):** not found on any page opened. UNVERIFIED / not available.
- **No-load current (A):** not found on any page opened. UNVERIFIED / not available.
- **Spin-up or response time (ms):** not found. The 22000 KV page says "faster response" and "more punch at less throttle", a qualitative claim only. No numbers.
- **45 mm 3-blade prop thrust data (Gemfan 45 mm):** not found. The rcdrone.top 1811-3 page (https://rcdrone.top/products/src-591747-gemfan-1811-3-mirco-drone-prop-for-betafpv-meteor75-pro) returned HTTP 403. The MyFPVStore 45 mm page (https://www.myfpvstore.com/?p=115994) has no thrust data (pitch 1.5 in, 3 blades, 45 mm, recommended motor 1102, no KV).
- **Independent bench test of 1102 21000 KV:** none found. Oscar Liang's shootout does not cover it.
- **Voltage at 3.7 V nominal:** the chart starts at 3.92 V. No data at 3.7 V.
- **Mass cross-check:** the 2026 page lists 2.85 g; the 2022 page lists 2.79 g (22000 KV) and 2.95 g (18000 KV). These are different motor revisions.
- **BetaFPV 1102 page fetch:** the HTML page returned HTTP 429 to WebFetch; the data above came from the product's public Shopify JSON and the embedded image, both opened directly.
- **Retailer listing (getfpv.com):** HTTP 403, not read.
- **Possible KV change:** a search snippet said the Meteor75 Pro motor moved from 22000 KV to 21000 KV in July 2026. UNVERIFIED (not on a page I opened).
