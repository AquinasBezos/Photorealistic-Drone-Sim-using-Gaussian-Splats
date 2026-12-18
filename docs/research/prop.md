# Prop aerodynamics research: BetaFPV Meteor75 Pro (45 mm, 3-blade)

Status key: VERIFIED = number read on a page I opened (or a page summary that I cross-checked against the search snippet); SNIPPET = seen only in search-result text, page not opened or not readable; UNVERIFIED = could not confirm from an opened page, do not use as a sourced value.

Note on sources: several PDFs (Brandt & Selig 2011, Deters et al. 2018, Brandt thesis, Notre Dame low-Re notes, arXiv 2404.07837 PDF) returned compressed binary through WebFetch and could not be read. The BetaFPV product page and some others returned HTTP 429 (rate limit) and were not read. Values below are therefore thinner than the brief asked for.

## 1. Quantities

| quantity | value | unit | status | source URL | conditions |
|---|---|---|---|---|---|
| Prop family | Gemfan 45 mm 2-blade and 3-blade, 1.5 mm shaft, PC | - | SNIPPET | https://betafpv.com/products/gemfan-45mm-2-blade-3-blade-propellers-1-5mm-shaft-4pcs | Search-result text for the BetaFPV listing; page itself returned 429 |
| Diameter | 45 | mm | SNIPPET | same as above; also https://www.myfpvstore.com/?p=115994 | - |
| Blade count | 3 | - | SNIPPET | same as above | 3-blade variant of the 45 mm family |
| Pitch, 45 mm listing | 1.5 | in | SNIPPET (conflict) | https://betafpv.com/products/gemfan-45mm-2-blade-3-blade-propellers-1-5mm-shaft-4pcs | Maker's own listing, per search text; MyFPVStore also lists 1.5 in |
| Pitch, Gemfan 1811-3 listing | 1.8 | in | SNIPPET (conflict) | https://betafpv.com/collections/bfcm2026/products/gemfan-1811-3-blade-propellers-1-5mm-shaft | Maker listing for the 1811-3 code; Rotorama (https://www.rotorama.com/product/gemfan-1811-45mm-3-1-5mm-12ks) also gives 1.8 in |
| Pitch as stated by maker | not settled | in | UNVERIFIED | - | The two maker listings disagree (1.5 vs 1.8 in). Any pitch value is an inference from the model code (the code is read as diameter and pitch in tenths of inches, which is unconfirmed) unless the maker datasheet is opened |
| Hub / centre thickness | 4.4 | mm | SNIPPET | search text citing BetaFPV spec (page not opened) | Per search summary only |
| Max blade width | 8.7 | mm | SNIPPET | as above | - |
| Centre hole ID | 1.0 / 1.2 / 1.5 | mm | SNIPPET (conflict) | https://rcdrone.top/products/src-591747-gemfan-1811-3-mirco-drone-prop-for-betafpv-meteor75-pro | Sources disagree |
| Weight | 1.69 per set (3-blade) | g | SNIPPET (conflict) | BetaFPV 45 mm listing (search text) | Per set of 4 props; the 1811-3 listing gives about 0.32 g per prop. Treat as 0.3 to 0.4 g per prop until checked |
| Max takeoff weight (guide) | 100 | g | SNIPPET | https://www.rotorama.com/product/gemfan-1811-45mm-3-1-5mm-12ks | Retailer guide |
| UIUC small-prop data: Crazyflie 1.85 in (47 mm) | static data only | - | VERIFIED | https://m-selig.ae.illinois.edu/props/volume-2/propDB-volume-2.html | Static CT0/CP0 plot and file exist; numbers not on page |
| UIUC small-prop data: Plantraco 57 x 20 mm | wind-tunnel data, about 12,000-24,000 RPM | RPM | VERIFIED | same | Page summary |
| UIUC small-prop data: Plantraco Tri-Turbofan 2.55 in (about 65 mm) | wind-tunnel data, about 10,000-20,000 RPM | RPM | VERIFIED | same | Page summary |
| Static CT0 at J = 0 for small props | not obtained | - | UNVERIFIED | - | Numeric values sit in linked UIUC data files; not opened |
| J at zero thrust (windmill point) | not obtained | - | UNVERIFIED | https://m-selig.web.engr.illinois.edu/pubs/BrandtSelig-2011-AIAA-2011-1255-LRN-Propellers.pdf | PDF unreadable through WebFetch |
| Power coefficient, small props | not obtained | - | UNVERIFIED | - | - |
| Torque-to-thrust ratio kQ/kT (m) | not obtained | m | UNVERIFIED | - | See derivation note below |
| Definition: CQ = CP / (2 pi) | identity | - | VERIFIED (definition) | https://www.nd.edu/~ame40462/Low_Re_Propeller.pdf (only search text, page redirect not read) | Standard definitions; efficiency eta = J CT / CP |
| Derived: kQ/kT in m | (CQ/CT) x D | m | derivation | - | From T = CT rho n^2 D^4 and Q = CQ rho n^2 D^5; not a measured number |
| Ground effect threshold, small quad | height about 3 R (about 1.5 D) | - | SNIPPET | search text citing Japanese JSME study (https://www.jstage.jst.go.jp/article/jsmermd/2017/0/2017_1P2-F02/_article/-char/en) | Not opened |
| Ground effect, negligible beyond | 1 D | - | SNIPPET | search text (https://par.nsf.gov/servlets/purl/10181219) | Not opened |
| Ceiling/ground gain, 23 mm prop (46 mm dia) | thrust 0.18 to 0.45 N at gap 1 mm (delta = R/D = 23) | N | VERIFIED (via page summary) | https://arxiv.org/html/1905.04632 | Static, fixed-voltage drive; no RPM values printed; the "1.0 mm" gap is as summarised, check units in the paper |
| Ceiling gain, 50 mm prop (100 mm dia) | 3.7 to 5.6 N at gap 2 mm | N | VERIFIED (via page summary) | same | Gain about 51 percent; this is much bigger rotor than the whoop |
| Ceiling thrust coefficient, 23 mm prop, open | cT = 29.0e-9 | N s^2 rad^-2 | VERIFIED (via page summary) | same | Table I, no ceiling (delta = 0) |
| Duct / shroud gain, MAV scale, max | up to 94 percent at equal power | % | SNIPPET | https://api.drum.lib.umd.edu/server/api/core/bitstreams/4e419f48-25c5-427c-b024-677f7afc42ff/content | Maryland dissertation; not opened; conditions unknown |
| Duct gain, small quadrotor shroud | 17.2 and 9.0 | % | SNIPPET | https://collections.lib.utah.edu/ark:/87278/s6pp4w6k | Utah honours thesis; shroud mass took most of the gain |
| Shroud thrust coefficient | up to about 50 percent higher | % | SNIPPET | arXiv 2023 shrouded rotor paper (not identified in search text) | Coefficient, not thrust; depends on expansion ratio and tip clearance |
| Ground effect, microrotor, 12.5 cm radius | peak thrust gain about 75 percent | % | SNIPPET | search text citing Conyers et al. | Not opened |
| Crazyflie 2.1 mass | 27 | g | VERIFIED (via page summary) | https://arxiv.org/html/2404.07837v1 | Identified platform: Crazyflie 2.1 |
| Crazyflie 2.1 Izz | 2.005e-5 | kg m^2 | VERIFIED (via page summary) | same | Derived from Ixx and Iyy by a literature scaling, not measured |
| Crazyflie 2.1 Ixx, Iyy | not given numerically | kg m^2 | UNVERIFIED | same | Only in a figure (Fig. 7) |
| Crazyflie 2.1 torque coefficient K_tau | 4.665e-3 | (paper units not stated) | VERIFIED (via page summary) | same | From yaw dynamics |
| Crazyflie 2.1 motor time constant | 0.072 | s | VERIFIED (via page summary) | same | Line-search fit |
| Crazyflie drag coefficient | not identified | - | VERIFIED (absent) | same | Paper does not estimate drag |
| Crazyflie thrust polynomial | K_i0 = 0.0213, K_i1 = -0.0112, K_i2 = 0.1201 | (paper units) | VERIFIED (via page summary) | same | Thrust-curve fit |
| Crazyflie 2.0 Ixx, Iyy, Izz | about 1.4e-5, 1.4e-5, 2.2e-5 | kg m^2 | SNIPPET | https://arxiv.org/pdf/1608.05786 | Search text only; the abstract page does not contain them; 2.0 not 2.1 |
| Crazyflie 2.1 Izz (other paper) | 3.23e-5 | kg m^2 | SNIPPET | https://arxiv.org/abs/2303.15871 | Search text only, not opened |

## What this means for the simulator

- Pitch of the 45 mm 3-blade is not settled. The maker listings conflict (1.5 in vs 1.8 in). The simulator should carry pitch as a tunable parameter with a 1.5 to 1.8 in range until the Gemfan datasheet is read. The "1811" code is a marketing and dimension code, not a confirmed pitch statement.
- Thrust falloff with forward speed for small props is not quantified here. The UIUC small-prop data (CT vs J for the Plantraco and Crazyflie-size props) is the right source. Until it is read, use a generic linear or quadratic CT(J) with CT0 and J0 as fitted parameters, and label them as assumptions.
- Torque-to-thrust ratio: no measured value found. Use the derived form kQ/kT = (CQ/CT) D, and fit CQ/CT from a bench test or the UIUC static files.
- Ducts: the one solid number is the Utah shroud result (about 9 to 17 percent on a small quad, mass-limited). The 94 percent figure is a best-case dissertation value and should not be used as a default. For the whoop, assume the duct gain is near zero to modest and is partly offset by its mass; this is a modelling choice, not a sourced number.
- Ground effect: the 23 mm ceiling data shows large effects only within about 1 to 2 rotor radii of the surface, with a much stronger effect for very small gaps. For a 45 mm whoop, the simulator should only turn on ground/ceiling gain below about 1 diameter (about 45 mm). The size of the gain is uncertain (sources range from about 15 to 150 percent depending on rotor size and gap); use a conservative parameter.
- Inertia cross-check: the Crazyflie 2.1 mass (27 g) and motor time constant (0.072 s) are useful bounds for a 25 to 50 g quad, but the Crazyflie is a much smaller frame than a 75 mm whoop (frame size not sourced here), so do not use its inertia directly without scaling.

## Gaps

1. Gemfan 45 mm 3-blade datasheet: pitch, weight, hub. Maker pages returned 429 and the pitch conflicts. Next: open the BetaFPV listing again after a pause, or the Gemfan site.
2. Numeric CT(J) and CT0 for 40 to 80 mm props: UIUC volume 2 static and advance-ratio data files, not yet opened (the page links them). Brandt and Selig 2011 and Deters et al. 2018 PDFs were unreadable through WebFetch.
3. kQ/kT and CP for small props at low Re: not obtained.
4. Ground effect and duct numbers at whoop scale: only snippets or a summary of 1905.04632 (larger rotors). Need the Maryland and Utah theses and the Crazyflie shroud arXiv paper opened.
5. Crazyflie 2.1 Ixx and Iyy: only in a figure in 2404.07837. Need the figure or a table in a paper that prints the values (for example, the 2.1 Brushless arXiv 2603.05944, which returned 404 on the HTML URL; try the PDF).
6. All SNIPPET values need checking before use in code.
