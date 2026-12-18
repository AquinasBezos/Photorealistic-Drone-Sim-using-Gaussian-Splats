# Battery research: BetaFPV LAVA 1S packs (Meteor75 Pro sim)

Status key: **OPENED** = page fetched and read. **SNIPPET** = seen only in search results, page not opened. **MAKER** = manufacturer claim. **MEAS** = measured by a reviewer. **UNVERIFIED** = could not confirm on an opened page. **CONFLICT** = sources disagree.

Note: BetaFPV product pages returned HTTP 429 during this run, so official BetaFPV specs below are from search snippets (SNIPPET) unless a reseller page was opened.

## Main table

| quantity | value | unit | status | source URL | note |
|---|---|---|---|---|---|
| LAVA 1S 550 mAh capacity | 550 | mAh | OPENED (reseller) / SNIPPET (BetaFPV) | https://www.rotorama.com/product/betafpv-lava-550mah-1s-75c-4ks ; https://betafpv.com/products/lava-1s-550mah-75c-battery-4pcs | Listed as "Discontinued" on Rotorama. Sold as 4-pack. |
| 550 mAh mass | 14 | g | MAKER / CONFLICT | https://betafpv.com/products/lava-1s-550mah-75c-battery-4pcs (SNIPPET); https://www.rotorama.com/product/betafpv-lava-550mah-1s-75c-4ks (OPENED, "14g") | Rotorama does not say whether the plug is included. BetaFPV LAVA II comparison table gives 14.3 g for the original 550 (SNIPPET, same BetaFPV site). |
| 550 mAh plug/connector mass | UNVERIFIED | g | UNVERIFIED | none | Connector is a BT2.0 plug; no separate mass found. |
| 550 mAh dimensions | 68 x 15.5 x 6.7 | mm | OPENED (Rotorama) | https://www.rotorama.com/product/betafpv-lava-550mah-1s-75c-4ks | BetaFPV comparison table lists 67.5 x 15 x 7 mm (SNIPPET). CONFLICT, minor. |
| 550 mAh energy | 2.09 | Wh | MAKER | https://betafpv.com/products/lava-1s-550mah-75c-battery-4pcs (SNIPPET) | Consistent with 550 mAh x 3.8 V. |
| Chemistry | LiHV (4.35 V max) | - | OPENED (Rotorama: "compact LiHV battery", max 4.35 V) | https://www.rotorama.com/product/betafpv-lava-550mah-1s-75c-4ks | |
| Nominal voltage | 3.8 | V | OPENED (Rotorama: "3.8V (HV)") | https://www.rotorama.com/product/betafpv-lava-550mah-1s-75c-4ks | |
| Full (max) voltage | 4.35 | V per cell | OPENED (Rotorama) | https://www.rotorama.com/product/betafpv-lava-550mah-1s-75c-4ks | |
| Cut-off voltage | UNVERIFIED | V | UNVERIFIED | none | No manufacturer cut-off found. See Low-voltage section. |
| Storage voltage | 3.85 | V per cell | SNIPPET (LAVA II 580 listing) | https://betafpv.com/collections/2024-prime-day/products/lava-ii-1s-battery | Search snippet says "3.85V storage voltage" for the LAVA II 580. Not opened. |
| Continuous discharge (C rating) | 75 | C | OPENED (Rotorama) / MAKER | https://www.rotorama.com/product/betafpv-lava-550mah-1s-75c-4ks | Maker rating only. No burst rating given. |
| Charge rate | 1-3 | C | OPENED (Rotorama) | https://www.rotorama.com/product/betafpv-lava-550mah-1s-75c-4ks | |
| Connector | BT2.0 (no cable) | - | OPENED (Rotorama) | https://www.rotorama.com/product/betafpv-lava-550mah-1s-75c-4ks | Not A30. |
| LAVA 1S 450 mAh capacity | 450 | mAh | SNIPPET | https://betafpv.com/collections/components/products/lava-1s-450mah-75c-battery-4pcs | Product page not opened (429). |
| 450 mAh dimensions | 61 x 15.5 x 6.7 | mm | SNIPPET | https://betafpv.com/collections/components/products/lava-1s-450mah-75c-battery-4pcs | Spec sheet via search snippet. |
| 450 mAh mass | 12.2 | g | SNIPPET / CONFLICT | https://betafpv.com/collections/components/products/lava-1s-450mah-75c-battery-4pcs | Probably per pack; set of 4 not confirmed. |
| 450 mAh energy | 1.71 | Wh | SNIPPET | same as above | Consistent with 450 mAh x 3.8 V. |
| 450 mAh C rating | 75 | C | SNIPPET | same as above | MAKER. |
| LAVA 1S 580 mAh | UNVERIFIED | - | CONFLICT | https://betafpv.com/collections/2024-prime-day/products/lava-ii-1s-battery (search) | Search returned LAVA II 580 mAh 95C (2.20 Wh, 70 x 15 x 6.5 mm, 14.1 g) and no LAVA 1S 580 mAh page. The 580 in the sim may be the LAVA II product. Not confirmed. |
| LAVA II 580 mAh C rating | 95 | C | SNIPPET | https://www.fpvfaster.com.au/products/betafpv-lava-ii-1s-580mah-95c-lihv-battery-bt2-0-4pcs-dg | Page not opened (429). |
| LAVA II 580 mAh internal resistance | UNVERIFIED | mOhm | UNVERIFIED | none | BetaFPV only says "low internal resistance" and a "0.2V higher voltage under load" (SNIPPET, LAVA II). No number. |
| Flight time, 580 mAh (LAVA II) | ~5 | min | MEAS (author, aggressive flying) | https://oscarliang.com/betafpv-meteor75-pro-ii-analog/ | Author's measurement, not hover. Manufacturer claim 10:30 (MAKER). |
| Flight time, 480 mAh (LAVA II) | ~4 | min | MEAS | https://oscarliang.com/betafpv-meteor75-pro-ii-analog/ | Same test. |
| Flight time, 680 mAh (LAVA II) | ~6 | min | MEAS | https://oscarliang.com/betafpv-meteor75-pro-ii-analog/ | Same test. |
| Pack mass with 480 mAh in Meteor75 Pro II | 40.9 | g | MEAS (author) | https://oscarliang.com/betafpv-meteor75-pro-ii-analog/ | Quad without battery 28.2 g. |
| Flight time, 550 mAh on a 1.6 in toothpick | 4-5 | min | MEAS/anecdotal | https://oscarliang.com/hglrc-drashark-1-6-inch-toothpick/ (SNIPPET) | Different frame. Not Meteor75. |
| Hover current | UNVERIFIED | A | UNVERIFIED | none | No hover current for any LAVA 1S pack found. |
| Discharge test current (BT2.0 550 mAh, other BetaFPV pack) | 13.5 | A | MAKER (SNIPPET) | https://betafpv.com/collections/parts-spares/products/bt2-0-550mah-1s-battery-4pcs | Bench comparison graph, not a flight test. Page returned 429 on fetch. |
| Internal resistance, any LAVA 1S | UNVERIFIED | mOhm | UNVERIFIED | none | Only marketing language found. No reviewer IR measurement located. |

## OCV versus state of charge (LiHV, about 4.35 V full)

No sourced LiHV OCV-vs-SoC table was found. batterydesign.net has the curves only as images, with no LiHV or LiCoO2 values (OPENED: https://www.batterydesign.net/electrical/open-circuit-voltage/). The ProLogium 4.35 V datasheet PDF had no extractable chart text (OPENED: https://prologium.com/wp-content/uploads/2026/01/2026-CES-ProLogium-Next-Gen-Lithium-Ceramic-Battery-AP-System.pdf). The Preprints link returned only a page footer.

Sourced endpoints only:

| SoC | voltage per cell | status | source |
|---|---|---|---|
| 100% (full) | 4.35 V | OPENED (Rotorama max) | https://www.rotorama.com/product/betafpv-lava-550mah-1s-75c-4ks |
| 100% (standard LiPo, 4.20 V) | 4.20 V | SNIPPET, standard LiPo not LiHV | hobby retailer guide, https://hobbyking.com/blog/lipo-battery-voltage-chart-per-cell-what-3-7v-4-2v-3-5v-means (not opened) |
| storage | 3.8-3.85 V | SNIPPET, standard LiPo | same retailer guide (not opened) |
| practical stop / rest | 3.2-3.3 V | SNIPPET, forum/retailer | same guide and https://discuss.ardupilot.org/t/help-explain-battery-percentage/50065 (not opened) |
| absolute floor | ~3.0 V | SNIPPET | same as above |
| 0% | UNVERIFIED | V | none |

The 4.35 V full-to-percent mapping (all points between 0% and 100%) is UNVERIFIED.

## Under-load data

| condition | value | status | source |
|---|---|---|---|
| Full-throttle punch-outs, LAVA II packs | sag to ~3.1-3.2 V or lower, even at start of pack | MEAS (qualitative, author) | https://oscarliang.com/betafpv-meteor75-pro-ii-analog/ |
| LiHV sag after takeoff | ~3.5 V then ~3.3 V after a few seconds | anecdotal forum | https://intofpv.com/t-1s-battery-settings-in-osd?pid=209453 (SNIPPET, not opened) |
| BetaFPV claim, LAVA II | "0.2 V higher voltage under load" vs wound cells | MAKER | SNIPPET, https://betafpv.com/collections/2024-prime-day/products/lava-ii-1s-battery |
| Discharge curves | not found as data | UNVERIFIED | BetaFPV chart captions only (SNIPPET) |

## Low-voltage warnings used on 1S whoops (forum, not a standard)

- Meteor75 Pro II author (Betaflight): minimum 3.1 V, warning 3.25 V. Source: https://oscarliang.com/betafpv-meteor75-pro-ii-analog/ (OPENED).
- Forum pilots: warn 3.2 V / min 3.1 V, or min 3.3 V on toothpicks (SNIPPET, https://intofpv.com/archive/index.php/thread-24809.html, not opened).
- A flat 3.5 V cut-off is common advice but is considered too high for LiHV under load. Source: forum snippets only.
- Check the rebound voltage after disarm (about 3.5-3.7 V healthy in one report, anecdotal).

## Gaps

- LAVA 1S 580 mAh product page not found. Search returned LAVA II 580 mAh (95C) only. The sim should confirm which pack it means.
- BetaFPV official pages for 550, 450 and LAVA II 580 returned HTTP 429. Their specs are from snippets. Re-fetch when rate limits clear.
- No LiHV OCV-vs-SoC table from a credible source. Closest sourced material is standard LiPo (4.20 V full).
- No internal resistance measurement for any LAVA 1S/II pack.
- No hover current for any 1S 550/580 pack. Only one author's flight times (Meteor75 Pro II, LAVA II).
- Cut-off voltage for LAVA packs is not a manufacturer figure.
- Plug mass and whether 14 g includes the plug are unresolved.
- Discharge curve data points not available as text. BetaFPV publishes charts as images.
- ProLogium 4.35 V datasheet charts were not extractable.
