# Build notes (differences from the brief, and measured facts)

## Inputs
- The newest splat is round 2: `C:\gs\dyson\train4\ply\point_cloud_2499.ply` with `train4\ckpts\ckpt_2499_rank0.pt`. The brief names `train\`, which is the older round 1 and is very poor at the far end.
- The far end (data x above about 2.2 units) was photographed only by a night flight. Those frames, colour-matched to daylight, are in `C:\gs\dyson\mix\` (104 views). The quality bake must use them as training photos as well as the 640 day photos, or the whole far end would score as "never seen".
- Poses of the far loop (night frames about 550-900) could not be checked against day photos and may be off by tens of centimetres.

## Levelling and scale (tools/level_scene.py, scene_transform.json)
- The splat's own frame is already level with the floor at y = 0: the far doors' feet sit at -0.001 and -0.005 units, bench cabinets end at 0.00, the bench top and steel beam slope under 0.4 degrees along the hall, and the long walls are sharpest at yaw 0.0 degrees. Only the axis flip (y down to y up) is applied. Uncertainty about 0.5 to 1 degree across the hall.
- Scale clues, metres per splat unit: far double doors (if 2.04 m) 7.9; bench top (if 0.85-0.90 m) 7.5; wall clock (if 0.30 m) 6.9. Now 7.531, from the 5.2 m column estimate (see Phase 2 results). The brief's "about 40 m long" would make the doors 1.4 m high, so it was not used. Near end to far doors is about 54 m at 7.5.
- The five orange columns on the window wall are 0.6905 units apart (gaps 0.677-0.706), i.e. 5.18 m at the placeholder scale. One tape measurement between neighbouring columns fixes the scale: `level_scene.py --columns <metres>`.

## Safety of the laptop
- 65 W USB-C charger only: GPU work drains the battery while plugged in. Check `bash C:/gs/tools/scripts/power.sh` before long jobs.

## Phase 2 results (18 Dec 2026)

**Scale.** 5.2 m between neighbouring orange columns (the user's estimate, not a measurement), so 1 scan unit = 7.531 m. This replaces the 7.5 m placeholder. To correct it: `level_scene.py --columns <m>`, then re-run from `voxelise.py`.

**Surfaces (differs from brief 2.2).** Splat density with the 0.1 opacity cut touched only 41 % of known surface points within 4 cm, because the walls are made of many faint layers. The collision grid instead fuses median depth from all 744 cameras, with splat density used only where few cameras looked. Result: 74 % of known points touched within 4 cm, 86 % within 8 cm; no camera position blocked; 15 % of sight lines graze something solid.

**Walls added by hand.** Anything no camera saw counts as solid, and flat limits close the building: floor 0 m, z -8.1 to 4.1 m, x -18.6 to 35.3 m, height 6.6 m (`SHELL` in `solidify.py`, read off the fused grid). The near end (x = -18.6) and parts of the roof are limits, not surfaces that were seen.

**Flyable space.** 1,928 m3, 99.8 % of all open space is one connected region. 98 % of real camera positions are inside it and all are within 8 cm of it.

**Floaters.** 6,748 small components removed from the collision grid. From the splat, 40,453 splats that are over 20 cm from any surface and under 15 cm across (cost: 0.09 dB day, 0.15 dB far end). Removing every floating splat would have cost 1.2 dB, so larger haze stays.

**SOG must be version 2.** Spark 2.4.0 does not know version 3 (splat-transform's default) and draws it as spikes without any error.

**Spark is patched** (`src/render/splatRenderer.ts`). With default settings it matched the training renderer at 18 dB; with version 2 files and the patch, 34 dB. The main cause was splats centred just off screen. Re-check after any Spark upgrade with `tools/render_accuracy.mjs` and `acc_score.py`.

**Quality score (differs from brief 2.4).** PSNR in display space, not linear light, which forgave dark views; minus 2 dB per doubling when closer than 2x to a surface than any photo; unseen views get the lowest score (6), not 12. Surface depth comes from ray tracing the collision grid, which cut the bake from 85 to about 15 minutes and was as accurate. Rank correlation with real PSNR at held-out photos: 0.82 with photos within 0.25 m hidden, 0.46 within 1 m, 0.37 within 2 m. The brief's formula scores the same on that test (0.81, 0.49, 0.39); the changes are judged by eye from `q_bands.jpg`. All weights are ESTIMATES. The bake stores the separate terms, so the formula can be retuned without baking again.

**Noise range.** The brief's 26 dB good / 16 dB bad does not fit this scan: its best views score about 21. First proposal was 18 good, 9 bad; replaced by **15 good, 7 bad** after scoring the real flight path (`node tools/path_quality.ts`): mean noise about 15 % on the day flight as filmed, 29 % on the night flight, 55-70 % when looking back or sideways from the same places (100 degree view). Full bake: 24,416 probes in 16.5 min; 74 % of faces have the lowest score, 35 % were never seen.

## Phase 3: flight physics and controller (18 Dec 2026)

Results of the automated tests are written to `docs/physics_report.json` by `npm test`.

**Differs from the brief**
- *Hover throttle.* Accepted band 28-40 %, not 35-55 %: the maker's thrust table and reviewers' flights both point to about 30 %.
- *Collision hull.* Four duct spheres and a canopy sphere instead of one sphere, so clipping something tips the drone. The floor height at rest is 2.5 cm.
- *Tunnelling.* No swept test: at 2 kHz, 30 m/s moves 1.5 cm a step, less than any hull sphere. 400 launches at 30 m/s into the real grid never got through.
- *Low-battery warning.* The 3.5 V limit is applied to the voltage without sag.
- *Rotation* is integrated in momentum form. The plain form blew up after hard off-centre hits.

**Fits and guesses that affect the feel**
- Drag area 11.3 cm2 edge-on is fitted to 80 km/h, itself the best of several weak sources. It is only about a third of the frame's frontal box, so it also hides whatever the thrust model misses at speed. Full-throttle tilt comes out at about 37 degrees, which looks low for a whoop.
- Motor response 20 ms, rotor inertia, body inertia, prop wash strength and the battery curve have no source. All are marked ESTIMATE in `src/config/quad.ts`.
- The bench table starts at 30 % throttle; below that the thrust curve is extrapolated to zero.

**Not built yet:** turtle mode, throttle limit, dynamic idle and Horizon mode (all optional in the brief).

## Phase 4: radio wizard (18 Dec 2026)

- **Code:** `src/input/` (`profile.ts` mapping and saved profiles, `detect.ts` finding sticks and switches, `pads.ts` Gamepad API, `fallback.ts` keyboard and touch), `src/ui/wizard.ts` (screens), `src/ui/y2k.css` (theme, reused by the menu in phase 6).
- **Tests:** `tests/input.test.ts` (25) and `tests/e2e/radio.mjs` (44 checks in Chrome). Both use simulated radios. **No real radio has been tried.** The controller name and channel layout in the tests are assumptions (see the gaps in `docs/research/gamepad.md`).
- **Detection limits are chosen by hand, ESTIMATE:** 0.8 of the 2.0 range for a full sweep, 0.6 s hold for direction, 150 ms rest for a switch position, 700 ms to tell a push button from a switch.
- **Keyboard feel is an ESTIMATE:** 45 % roll and pitch, 40 % yaw, 18 % throttle around hover.
- **Differences from the brief:** a third mode position can be Angle, Acro or unused, not Horizon, because the flight controller has no Horizon mode. The direction step waits for the stick to return to rest first, because a sweep ends at one side. The keyboard holds zero throttle after arming until W is pressed.
- **Not enforced yet:** arming with the throttle up is refused by the simulator (`Simulator.arm`), not by the wizard's test screen.
- **Rates:** the test screen's small drone uses the Betaflight rates and angle limit but not the flight physics.


## Phase 5: video noise (18 Dec 2026)

- **Picture path:** flat wide render of the scan, then a lens pass (fisheye, contrast, vignette), then one signal pass that does all the noise at 720 x 540. The page scales the result up.
- **Lens:** the camera is listed at 160 degrees (search listing only). Drawing that flat wastes nearly all pixels on the corners, so 130 degrees with full fisheye is a choice. Camera tilt 25 degrees. All three are sliders in the F3 panel.
- **Noise range:** clean at 15 dB, worst at 6 dB, and the scan alone never gives more than 0.5. At the first setting (0.8) most places off the flight path were unflyable, although the clean picture there was good enough to steer by. 0.5 was chosen by eye.
- **Noise along the filmed paths** (10 / 50 / 90 %, `tools/path_quality.ts`): day 0.05 / 0.13 / 0.29, night 0.13 / 0.23 / 0.37, turned 90 degrees 0.14 / 0.38 / 0.51, looking back 0.08 / 0.34 / 0.52.
- **Match with `reference/analog_noise.png`** (`tools/noise_stats.py`, strength 0.35 to 0.5 against the reference): brightness noise 0.063 to 0.083 (0.070), colour noise 0.078 to 0.094 (0.073), colour streak width 3.8 px (5.3), height 1.2 px (2.8). The streaks are still finer than in the reference, mostly in height.
- **GPU time per frame** (`tools/frame_cost.mjs`, GPU timer, four fixed places):

| Chip and tier | Scan | Lens and noise | Frame rate seen |
|---|---|---|---|
| RTX 3070 Laptop, full (1 M splats, 720 x 540, 3 sigma) | 3.7 to 5.4 ms | 0.08 ms | 122 to 179 |
| Intel UHD, 400 k splats, 720 x 540, 3 sigma | 19 to 24 ms | 1.9 ms | 37 to 46 |
| Intel UHD, light (400 k, 540 x 405, root 5 sigma) | 8.7 to 10.9 ms | 1.9 ms | 73 to 87 |

- **Tiers:** light is picked for touch screens and Intel graphics, full otherwise; `?tier=full` or `?tier=light` overrides. Only these two chips were measured. No real phone was tried.
- **Start pad moved** to x -2, z -1, facing down the hall (`tools/find_start.ts`). The old spawn point was above a surface 0.13 m up, in a badly scanned spot.
- **Crash:** a hard hit now stops the motors (`CRASH_DISARM`; the brief leaves it optional).
- **ESTIMATES:** every number in `LINK` (`src/config/video.ts`: walls, distance, impacts, battery, rise and fall times), the 0.5 ceiling, the 130 degree lens, the camera position, the chip names in `pickTier`.
- **Not done:** the fog match with 3D overlays from the brief, because the flight view draws no 3D overlays yet. The light tier uses the quality map of the full scan.

## Phase 6: menu, flight display, pause (18 Dec 2026)

- **Chrome shapes** (`src/ui/chrome.ts`): curved blades, claws, ribbed collars and orbs drawn as SVG from splines, lit by one filter. Menu, settings, radio setup and pause panel all use them. Everything is drawn for this project; the reference pictures were only looked at.
- **Flight display** (`src/render/osd.ts`): 30 x 16 characters of 12 x 18 dots, mixed into the picture before the signal pass, so it tears with the video. The noise is halved where the letters are, so they last longer than the picture. The letters are original, because Betaflight's font files are GPL.
- **Warnings** use the charge left in the battery, not the dip under load; otherwise every punch-out would show LOW BATTERY.
- **Video link** (`video.link`): analog by default. Digital (`src/render/digital.ts`) replaces static with codec blocks: 32, 16, then 8 pixel patches, looser as the bitrate drops, and lost pieces keep the old picture. The flight display stays sharp there because the goggles draw it. No hiss. Strengths are by eye.
- **Goggles strip** (`src/ui/goggles.ts`): only on the digital link, since analog has no bitrate. Delay is the time one frame takes here. The rate, 25 to 2 Mbps, is an estimate that follows the noise.
- **Pause:** Esc, the Pause button or hiding the tab freezes everything. Resuming in the air counts down from 3 first.
- **Settings** are checked and limited when loaded, so damaged stored data falls back to the defaults. A fixed noise strength from the F3 panel is never kept.
- **GPU time:** the display adds nothing measurable (lens and noise still 0.08 ms on the RTX 3070 Laptop).
- **Arming fix:** Space and W pressed within one frame used to be refused as "Throttle is up". It depended on the frame rate, so it showed up on a slow computer. The keyboard now reports zero throttle on the frame it arms.
- **Load on the laptop:** nothing limits the frame rate. With a flight open the RTX 3070 Laptop was seen at 95 %, 54 W and 78 C, slowed to about 800 of 2100 MHz, and the battery fell slowly on the 65 W charger. Frames per second while idle (`tools/page_cost.mjs`): menu 355, settings 360, radio setup 75, flight 127, paused 361. A frame rate limit belongs in phase 7.
- **Tests need a free graphics chip.** With another copy of the sim open, the radio and flight suites fail on timing.
- **ESTIMATES:** signal strength (-20 dBm at 1 m, 8 dB per metre of solid, at most 30) and link quality. A real control link would stay near 100 % in this hall, so the number follows the video noise instead.
- **Not done:** the layout editor (a stretch goal in the brief), and sound settings, which come with phase 7.
- **Before publishing:** the Credits page does not name the makers of the flight videos the scan was built from. They need adding, and their permission checking.

## Phase 7: sound and frame rate, part done (18 Dec 2026)

- **Frame rate limit** (`src/render/pacer.ts`): 60 by default, 120 or the full screen rate in Settings > Graphics. It draws on every n-th screen refresh, so the spacing stays even; on a 144 Hz screen "60" gives 72.
- **Sound** (`src/audio/sound.ts`, `src/config/audio.ts`): made live, no sound files. Motor pitch follows the simulated motor speeds (measured in flight: 864 Hz heard, 855 Hz expected). Prop wash, knocks and static as well. Never clips (`tools/sound_check.mjs`, loudest case 0.81). All loudness values are ESTIMATE, balanced by measurement, not by ear.
- **Screen stays on** while flying, because moving a radio's sticks does not count as using the computer.
- **Left to do:** frame times for the light scan on the RTX chip, a look at the phone layout with the new settings tab on a real phone, the final report.

## New scan: round 4 (19 Dec 2026)

The hall's lighting and furniture had changed, so the scan, collision shapes, quality map, menu outline and start points were all rebuilt from the iPhone walk (`C:\gs\dyson\round4`, 1,880 photos). Everything above that gives numbers for the scan describes the old one.

- **Scale:** still 7.531 m per unit from the estimated 5.2 m column spacing. The new scan was moved into the old axes, so floor and long walls agree within a few cm.
- **Collision:** 90 % of known points within 4 cm (old 74 %), 94 % within 8 cm; 2,243 m3 flyable (old 1,928), because the near end now reaches x = -25.4 m. 99.6 % of photo positions are inside it. Limits by hand as before (`SHELL` in `solidify.py`).
- **Scan files:** `dyson.sog` is 1.5 M splats (23.5 MB), 0.05 dB below the 2 M version. `dyson_mobile.sog` is 400 k (8.1 MB), about 1 dB below. Only 8,168 floating splats removed (-0.03 dB).
- **Speed, RTX 3070 Laptop:** scan 1.9 to 3.0 ms (1.5 M), 0.4 to 0.6 ms (400 k). Match with the training renderer 34.1 dB. Intel graphics and phones not measured again.
- **Photos** are divided by their measured brightness (`photo()` in `common.py`) before any comparison.
- **Quality map:** 27,598 probes. Rank correlation with real PSNR at held-out photos is 0.54 within 0.25 m, 0.54 within 1 m, 0.44 within 2 m: weaker than before close up (0.82, 0.46, 0.37). `q_bands.jpg` still sorts sensibly by eye. Noise along the walk 0.05 / 0.05 / 0.19 (10 / 50 / 90 %), looking back 0.05 / 0.07 / 0.35. The 15 to 6 dB range was left as it was.
- **Memory:** the full bake filled 8 GB with unused cached blocks and slowed to a crawl. It is now capped, and `bake_quality.py full resume` continues after a stop.
- **Start points** moved. The ceiling over Main hall and Open floor is only about 2.5 to 2.7 m, so a long press of W hits it. The flight test starts its forward check from a hover for that reason.
- **Old working files** (`tools/cache/r2`) were moved to the desktop backup, see `C:\gs\dyson\STATUS.md`.

## Round 7 scan (23 Dec 2026)

Everything in `public/assets` now comes from round 7 (`C:\gs\dyson\r7`), same axes and scale as round 4. Round 4's set: `r7\sim\backup_r4`. Round 7 without the new floor: `r7\sim\dyson*.sog`.

**New floor (`tools/floor_tiles.py`, `export_sog.sh`).** Training drew the shiny floor's reflections as splats up to a metre or more wide, 10-60 cm below it. A splat that is wide compared with the camera's height smears over the whole view, so low flight was fog. Tried: deleting them (hole), pressing them flat (`floor_fix.py`, fog got worse, floor 24.65 -> 19.5 dB), 12 cm tiles (still fog at 15 cm). Kept: flat tiles of 2 cm (detail) and 6 cm (plain), coloured by averaging trained photos with a direction-dependent sheen; the scan's own floor splats under 20 cm stay on top for the painted lines. 
- **Then trained (23 Dec, desktop, 25 min, 19,310 steps, floor only: `C:\gs\dyson\shape\floor_tune2.py`)**, because averaged colours left dark patches and streaks. Tiles stay flat and small; everything else is frozen. The first run (`r7\floor\run1`, 22.95 dB) must not be used: overlapping tiles learned colours that only work in one drawing order, some outside 0..1, and Spark sorts differently, so dark spots appeared. gsplat pictures did not show it; always check in the simulator. The second run shuffles the order each step and ties neighbouring colours. That also smoothed painted lines away, so `floor_paint.py` returns the strongly coloured detail (21,772 tiles).
- Scores, 45 held-out photos, floor / edges / whole photo: as trained in round 7 24.65 / 0.624 / 23.06; averaged tiles 21.75 / 0.411 / 22.46; now 22.68 / 0.459 / 22.78. Still lost: clear reflections, grey detail such as the metal trench cover, and some line sharpness.
- The quality map was baked with the averaged floor and not redone.
- **Frame time** passes on a quiet GPU: 6.1 ms worst (limit 16.7), scan 1.59-2.56 ms, the same as with the averaged floor. It failed twice (27.8 and 22.4 ms) while a WebGL page in Chrome kept the laptop GPU busy and hot. Check nvidia-smi is near 0 % and the card is below about 70 C before timing.
- 1.801 M splats, 23.3 MB; phone version 450 k, 7.1 MB. Drawing 1.59-2.66 ms against 1.28-2.43 ms without the new floor (back to back, laptop RTX 3070).
- Low views: `node tools/low_views.mjs <out prefix> [mobile]`. Sheets: `r7\floor_before_after.jpg`, `r7\floor_trained.jpg` (original, averaged, trained).

**Collision.** Flyable 2,087 m3 (round 4: 2,243); the loss is among the roof beams above 3.5 m, below 1.5 m there is slightly more. Points touched within 4 / 8 cm 89 / 93 % (90 / 94), camera spots blocked 0.1 % (0.1), sight lines blocked 10.2 % (9.2), cameras inside flyable space 99.6 % (99.6).

**Quality map.** 22,591 probes, 18.5 min, baked from the scan with the new floor. Q percentiles 6 / 6 / 8.5 / 13.4 / 17.9 (round 4: 6 / 6 / 6 / 11.8 / 16.9), never seen 12 % (25). Rank correlation with real PSNR at 0.25 / 1 / 2 m: 0.47 / 0.26 / 0.32, WEAKER than round 4's 0.54 / 0.54 / 0.44, so away from the filmed path it is only a rough guide. The noise thresholds (15 good, 6 bad) were not retuned; the picture is cleaner overall because the scores are higher.

**Start points** all still clear (at least 0.42 m room); scores in `flight.ts` updated. Types, 78 unit tests, flight and menu tests pass.

## Turtle mode (23 Dec 2026)
- Copied from Betaflight 4.5.5: motor choice, stick curve (`crashflip_expo` 35), 15 % stick dead zone and motor dead band from `mixer.c` lines 269-346; latched at arming and the 25 degree arming limit from `core.c`; warning texts from `osd_warnings.c`. Code: `src/sim/fc.ts` `flip()`.
- ESTIMATE: a prop running backwards keeps 60 % of its thrust (`reverseThrust`). No source was found for this prop.
- Not modelled: props blocked by the ground or by objects. A real drone can fail to flip on carpet or against a wall; this one is limited only by its hull hitting things.
- How far to push, measured on the hall floor (5 start points, 3 headings, both ways, 30 flips each, 1.2 s to settle): up to 50 % never flips it, 60-65 % ends upright 30/30 for any hold from 0.3 to 1 s, full stick mostly rolls it on round to its back again. Keys therefore push 63 %, scaled up as the battery empties; with 80 % used the key has to be held about 0.5 s.
- Tests: `tests/turtle.test.ts` (four directions, two headings) and the flight test.

## Throttle curve (23 Dec 2026)
- Why: 44.5 g on the maker's thrust table hovers at 32 % motor, 28 % stick. A pilot of a real tiny whoop found lift-off far too low. The table is a motor on a stand; losses in the frame and ducts are unknown, so the physics was left alone and the stick changed.
- Betaflight 4.5.5 is a straight line by default (thr_mid 50, thr_expo 0, thrust_linear 0), and its curve cannot move the hover point. `src/sim/throttle.ts` is this project's own: two cubic halves through (hover stick, hover throttle), full stick still full power. Settings > Throttle: Hover at 30-70 % (45, ESTIMATE), softness 0-80 % (30, ESTIMATE).
- Measured at 70 % battery: hover moves from 29.5 % of raw stick to 48.1 % (45 % on the display); 10 % of stick changes climb about 27 % less.
- Also copied: the lowest 5 % of the stick does nothing (min_check 1050, `rc.c` 717) and the display shows the stick, not the mixer output (`core.c` calculateThrottlePercent).
- Keys aim at a throttle value, so W and S feel as before. `TUNE_DEFAULT` has no curve: the physics tests still fly the straight line.
