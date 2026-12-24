# Whoop sim: BetaFPV Meteor75 Pro in the Dyson Centre

A browser FPV simulator that flies through a Gaussian-splat scan of the Dyson Centre. It is a static site (Vite + TypeScript, three.js, Spark).

| Phase | State |
|---|---|
| 1 Research | done, `docs/research/SUMMARY.md` |
| 2 Collision grid, cleaned scan, view-quality field | done |
| 3 Flight physics and flight controller | done, results in `docs/physics_report.json` |
| 4 Radio setup wizard, keyboard and touch controls | done, not yet tried with a real radio |
| 5 Analog video noise driven by scan quality, flyable hall | done, numbers in `docs/NOTES.md` |
| 6 Main menu, settings, flight display, goggles strip, pause | done |
| 7 Audio, polish, performance, phones | sound and frame rate limit done; phone check and final report to do |

## Run it

```
npm install
npm run dev      # http://localhost:5199/ is the menu, /#radio the radio setup, /#fly the hall, /debug.html the debug viewer
npm run test:e2e # runs the radio setup in Chrome with a simulated radio (30 s)
npm run test:menu   # every menu page and setting in Chrome, on a laptop and on phone sizes (30 s)
npm run test:race   # track editor and a two player race in Chrome (1 min); add -- race, -- phone or -- editor for one part
npm run test:flight # builds the site and flies it in Chrome: keyboard, simulated radio, phone (30 s)
npm test         # physics acceptance tests; rewrites docs/physics_report.json
npm run build    # static site in dist/
```

Flying: **Space** arm, **W / S** throttle, **A / D** yaw, **arrows** pitch and roll, **M** angle, acro or turtle, **T** turtle mode on or off, **R** back to the pad, **N** noise on or off, **F3** noise panel, **Esc** pause. Settings, start point and battery are kept in the browser. A radio with a saved profile takes over by itself.

Turtle mode works as in Betaflight: after a crash, disarm, choose it (a radio's mode switch can have it too), arm, and ease roll or pitch to one side (about two thirds) until the drone flips over; full stick tends to roll it right round onto its back again. Then disarm, go back to angle or acro, and arm. The drone does not arm normally when it is tipped more than 25 degrees. `?tier=full` or `?tier=light` forces the graphics tier.

Checking the video (dev server running): `node tools/shoot_noise.mjs` takes pictures at fixed strengths, `tools/noise_stats.py` compares them with the reference, `node tools/frame_cost.mjs` times the GPU. `node tools/page_cost.mjs` shows what each screen costs. `node tools/snap.mjs "#fly" out.png 1280 800 6000` photographs any page.

Menu drawing of the hall: `node tools/hall_lines.ts` rebuilds `public/assets/hall.json` from the collision grid. Run it after a new `collision.bin`, then `node tools/find_start.ts` to check the start points in `src/config/flight.ts`.

Debug viewer keys: **V** collision cubes, **B** scan, **N** distance slice, **[ ]** slice height, **H** quality map, **J** worst direction, **T** tint the scan by quality, **1-6** views, WASD + QE to move.

## Multiplayer and tracks

Everyone in a lobby flies the same track and sends their best lap to a Firebase Realtime Database. Setting that up: `docs/FIREBASE.md`. Without it the website offers practice only, and the dev server keeps trial lobbies in the browser (one player per tab; `?lobby=local` forces this).

- **Track editor:** `npm run dev`, then http://localhost:5199/editor.html. It is not part of the website. **Save** writes to `tracks/`. To put a track in the game, copy the file into `src/race/tracks/`; the first by file name is the one that is raced. `npm test` checks that its gates are clear of the hall.
- **Timing** runs on the physics clock (`src/race/timer.ts`), so the frame rate makes no difference. A pause or a return to the pad drops the lap.
- **Rules** of the database: `firebase/database.rules.json`. Paste them into the console again after changing them.

## Put it online

`.github/workflows/pages.yml` builds the site on every push to `main` and hands it to GitHub Pages. It needs one setting, once: **Settings > Pages > Source: GitHub Actions**. The address is then `https://aquinasbezos.github.io/Photorealistic-Drone-Sim-using-Gaussian-Splats/`.

`npm run test:pages` opens the built site under that path on this computer. Give it an address to check the live one: `npm run test:pages -- https://...`.

Not in the repository: `tools/cache/` (gigabytes of working files) and `reference/` (pictures made by other people, only used to compare the look against; `tools/noise_stats.py` needs them).

## Re-run the offline tools

They need the Python environment in `C:\gs\venv` (torch, gsplat), the training folder `C:\gs\dyson` and an NVIDIA GPU. Run them from `tools/` in this order. Intermediate files go to `tools/cache/`.

| Step | Command | Time | Result |
|---|---|---|---|
| Level and scale | `python level_scene.py --columns 5.2 --estimated` | seconds | `scene_transform.json` |
| Known points, to check against | `python truth.py` | 10 s | `cache/truth.npz` |
| Splat density | `python voxelise.py` | 30 s | 4 cm grid |
| Fuse depth from all cameras | `python fuse.py` | 5 min | surfaces and free space |
| Solid grid, flyable space | `python solidify.py` | 10 s | `collision.bin`, `flyable.bin` |
| Remove floaters | `python floaters.py score`, then `floaters.py write 0.2 0.15` | 1 min | `cache/clean.ply` |
| Compress | `bash export_sog.sh` | 2 min | `dyson.sog`, `dyson_mobile.sog` |
| Prepare photos | `python bake_quality.py prep` | 5 min | photos and their depth |
| Check the score, time it | `python bake_quality.py check`, `bench 1000` | 1 min each | printed |
| Full bake | `python bake_quality.py full` (`full resume` continues after a stop) | about 22 min | `cache/quality_full.npz` |
| Export | `python bake_quality.py export` | seconds | `quality.bin` |

- **New scale** (a real measurement of the column spacing): run `level_scene.py --columns <metres>` without `--estimated`, then everything from `voxelise.py` on.
- **New score formula:** edit `q_of` in `bake_quality.py` and run `export`. No new bake is needed, because the bake stores the separate terms.
- **Drag fit:** `node tools/fit_drag.ts` prints the drag area for each published prop pitch. The value in use is in `src/config/quad.ts`.
- **After a Spark upgrade:** start the dev server, then run `compare_views.py`, `render_accuracy.mjs` and `acc_score.py` to confirm that the scan still matches the training renderer. SOG files must be version 2.

Every constant in `src/config/quad.ts` has a source link or is marked ESTIMATE. Differences from the original brief are in `docs/NOTES.md`.
