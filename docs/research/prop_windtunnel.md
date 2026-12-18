# Small-prop wind-tunnel data (read directly, main model, 2026-12-18)

Source: UIUC Propeller Database volume 2, https://m-selig.ae.illinois.edu/props/volume-2/propDB-volume-2.html (text files under `/props/volume-2/data/`). Fit script: `tools/uiuc_fit.py`.
J = V/(n D). J0 = advance ratio where thrust reaches zero (line through the last five points). kQ/kT = CP / (2 pi CT) x D. Static values are at the highest RPM tested.

| prop (D x pitch) | blades | P/D | CT static | CP static | kQ/kT | J0 | J0 / (P/D) |
|---|---|---|---|---|---|---|---|
| Crazyflie 45 mm, four samples, about 20,000 rpm | 2 | ? | 0.149-0.165 | 0.095-0.104 | 0.093-0.105 D | not tested | - |
| DA4022 5x3.75 | 3 | 0.75 | 0.212 | 0.133 | 0.100 D | 0.818 | 1.09 |
| DA4052 5x3.75 | 3 | 0.75 | 0.149 | 0.095 | 0.101 D | 0.735 | 0.98 |
| DA4022 9x6.75 | 3 | 0.75 | 0.207 | 0.115 | 0.088 D | 0.783 | 1.04 |
| mi 3.2x2.2, 20,051 rpm | ? | 0.69 | not parsed | - | - | 0.608 | 0.88 |
| ef 130x70 | 2 | 0.54 | 0.112 | 0.047 | 0.066 D | 0.642 | 1.19 |
| APC SP 4.2x2 | 2 | 0.48 | 0.090 | 0.042 | 0.074 D | 0.592 | 1.24 |

Use in the sim
- kappa (zero-thrust inflow / pitch speed): measured range 0.88-1.24, three-blade props 0.98-1.09. The brief's 1.0-1.3 is reasonable; start at 1.05 and fit with the drag.
- kQ/kT = 0.10 D = 0.0046 m for a 46 mm three-blade prop. These props are larger and turn slower (or have two blades), so this is an ESTIMATE by analogy.
- Cross-check: BetaFPV's own chart (66.6 g at 41,913 rpm, D about 45.7 mm) gives CT = 0.25, above the 0.21 of the closest three-blade props. Plausible for a wide-blade whoop prop, but it is a maker's number.
