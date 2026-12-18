# Dyson Centre FPV Sim: project brief for Claude Code

Put this file in the project folder as `CLAUDE.md` (suggested folder: `C:\gs\whoop-sim`). Read it fully before starting. Work through the phases in order. Each phase ends with acceptance checks; run them and report before moving on.

---

## 0. What we're building

A browser FPV simulator of a **BetaFPV Meteor75 Pro** (1S, 75 mm brushless tiny whoop) flying inside a Gaussian-splat scan of the **Dyson Centre** (CUED, Cambridge). Requirements:

1. **Physics with a real flight controller:** a 6-DOF rigid body, a motor and propeller model built from looked-up static-thrust data, thrust loss at speed, a drag coefficient fitted to the real top speed, and a Betaflight-style PID loop with **Angle** and **Acro** modes.
2. **A radio setup wizard** that calibrates a USB radio or gamepad in-game, one axis at a time.
3. **Voxel collision** built from the splat, with floaters removed from the flyable space.
4. **Analog video noise** that deliberately hides the parts of the splat that look bad. Its strength comes from a baked voxel grid of view-quality scores, interpolated in position and rotation.
5. **Two UI styles:**
   - The main menu is **Y2K futurism** (chrome, glossy, Winamp-skin style).
   - Once flying, the UI is a faithful **FPV onboard OSD/HUD**: a Betaflight analog OSD plus a goggles status strip.

The splat is already trained and is mediocre in places. **Don't retrain it.** Hiding its weak spots is the point of the noise system.

### Machine and existing files
- Laptop: Windows, RTX 3070 Laptop GPU with 8 GB VRAM. A desktop with an RTX 3060 (12 GB) is available if the laptop runs out of memory.
- Splat project (made earlier with COLMAP + gsplat): `C:\gs\dyson\`
  - `undistorted\` holds the training images and the COLMAP model (camera poses, PINHOLE intrinsics).
  - `train\` holds the gsplat results: checkpoint(s) and PLY. Find the final PLY and the `.ckpt` that matches it.
  - `dyson.sog` and `dyson_mobile.sog` are the compressed splats, if they were made. Rebuild them from the cleaned PLY in phase 2.
- Python venv with torch + gsplat: `C:\gs\venv`. Reuse it for the offline bake tools.
- If any of these paths differ, search `C:\gs` and tell me what you found.

### Reference images
I'll put three reference images in `reference/`. Look at them before designing anything visual:
- `analog_noise.png`: real analog FPV breakup. Rainbow chroma speckle, smeared colour, horizontal tearing and line jitter, washed-out highlights. This is the target look for the noise shader.
- `y2k_menu.png`: Winamp/Xbox-era skins. Brushed chrome and gunmetal bevels, glossy lime-green and electric-blue accents, pill buttons, blobby organic bezels, LCD readouts, EQ bars, small pixel fonts. This is the target look for the main menu.
- `fpv_hud.png`: a real Betaflight analog OSD (blocky MAX7456 character font, white with a dark outline) plus the DJI goggles status strip along the bottom. This is the target look for the in-flight HUD. Don't reproduce the third-party watermark that appears in that screenshot.

---

## 1. How to work

### Subagents
**Use Haiku subagents wherever the work is lookup, summarising or mechanical.** Run independent ones in parallel. Keep the main model for physics, PID, shaders, the bake pipeline and integration.

| Give to Haiku subagents | Keep on the main model |
|---|---|
| Looking up specs: weight, motor KV, prop size and pitch, battery weights, thrust tables, top-speed claims | Rigid-body dynamics, motor model, PID and mixer |
| Finding Betaflight defaults, scale factors and rate formulas in the firmware source | Fitting drag and thrust loss from the researched numbers |
| Reading library docs (Spark, three.js, Gamepad API, splat formats) and summarising the APIs | Voxelisation, floater removal, SDF |
| Collecting font options and licences (OSD-style pixel fonts, Y2K display fonts) | The view-quality bake and its maths |
| Writing boilerplate, test fixtures and simple unit tests from a spec you give them | Shaders: analog noise, HUD, compositing |
| Proof-reading UI copy, checking file and asset licences | Architecture, integration, performance work |

Every research subagent must return **numbers with source URLs**. It must label anything it couldn't confirm as UNVERIFIED, and must not fill gaps from memory as if sourced. Save research to `docs/research/*.md`. Put the final constants in `src/config/quad.ts`, with a comment giving the source URL for each value.

### General rules
- **Language and build:** TypeScript + Vite. A static site I can host on GitHub Pages. Rust→WASM is allowed for the physics if JS turns out too slow, but start in TS.
- **Rendering:** three.js with **Spark** (`@sparkjsdev/spark`, https://github.com/sparkjsdev/spark, MIT) for the splat. Spark 2.x needs **three ≥ r179** (its package.json asks for 0.180+), so pin compatible versions. WebGPU and PlayCanvas are acceptable alternatives only if Spark blocks something essential; ask me before switching.
- **Offline tools** go in `tools/` as Python scripts, using torch + gsplat on the GPU. Their outputs are compact binary files the browser loads.
- **Commands:** `npm run dev`, `npm run build`, `npm test`, plus a `README.md` that explains how to re-run the bake tools.
- **Tests:** add a headless test (Playwright) that loads the game, flies a scripted input sequence, and checks for no console errors, a finite state and a frame time under budget.
- **Long jobs:** ask me before anything that runs for more than about 30 minutes on the GPU, and show me the estimate first.
- **Measure, don't guess:** when a number is a guess or a fit, say so in a code comment.

### Suggested layout
```
whoop-sim/
  CLAUDE.md, README.md, package.json, vite.config.ts
  reference/                 (my images)
  docs/research/             (subagent findings with sources)
  tools/                     (Python: voxelise, clean, bake quality, export)
  public/assets/             (dyson.sog, collision.bin, quality.bin, fonts)
  src/
    main.ts
    config/quad.ts           (all physical constants with sources)
    sim/  rigidbody.ts motors.ts battery.ts aero.ts pid.ts mixer.ts fc.ts collision.ts
    input/ gamepad.ts wizard.ts keyboard.ts touch.ts
    render/ splat.ts postfx/analogNoise.ts camera.ts
    quality/ qualityField.ts
    ui/ menu/ (Y2K)  hud/ (OSD)
  tests/
```

---

## 2. Phase 1: research (Haiku subagents, in parallel)

Spawn these Haiku subagents at the same time. Each writes `docs/research/<topic>.md`.

1. **Airframe.** Meteor75 Pro (and Pro II for comparison) from BetaFPV's product page and reviews (e.g. Oscar Liang): dry weight, weight with each recommended battery, wheelbase, motor model and KV, prop model (diameter, pitch, blade count), FC, stock camera FOV and uptilt.
   Earlier research found these; re-verify:
   - BetaFPV page: 30.5 g dry, 1102 motors at 21000 KV (previously 22000 KV), Gemfan 45 mm 3-blade props, LAVA 1S 550/580 mAh, 80.8 mm wheelbase.
   - Oscar Liang's Pro II review: 28.2 g dry and 40.9 g with a 1S 480 mAh pack; a top speed "around 85 km/h", which is probably a claim.
2. **Static thrust.** Thrust tables for the 1102 motor at that KV on 1S with the matching 45 mm prop: throttle %, thrust (g), current (A), RPM if listed. Check BetaFPV's motor page, Gemfan, and community bench tests (e.g. the Miniquad Test Bench archive). If none exists for that exact combination, find the closest motor/prop combinations and say how they differ.
3. **Prop aerodynamics.** The 45 mm prop's pitch (from its model number, e.g. a "1811" or "1210"-style code means diameter/pitch) and any data on thrust drop with forward speed or inflow for small props.
4. **Speed and drag.** Measured top speeds for 65–75 mm whoops (GPS logs, timed runs), as opposed to marketing claims. Also any drag or frontal-area data for ducted whoops.
5. **Betaflight internals** from `betaflight/betaflight` source (GPL):
   - the PID scale factors in `pid.h` (P, I, D, feedforward);
   - the PID loop (I-term relax, anti-windup, D on measurement, D-term low-pass filter, feedforward);
   - air mode and the motor mixer with throttle/PID headroom;
   - Angle mode as of 4.4/4.5 (angle_limit, level strength, angle feedforward);
   - "Actual" rates and their defaults;
   - BetaFPV's published CLI dump or stock PIDs and rates for the Meteor75 Pro, if available.
6. **Battery.** LAVA 1S 550/580 mAh: mass, LiHV voltages, internal resistance (or a typical value for a 1S whoop pack), and a voltage-under-load curve.
7. **Gamepad API with RC radios.** Axis ranges, non-standard mappings, Firefox's need for input before exposing a device, Chrome vs Firefox differences, and how EdgeTX/OpenTX joystick mode and ELRS USB HID report channels and switches.
8. **Fonts and assets.**
   - An OSD font in the MAX7456/Betaflight style. Betaflight's own OSD fonts are in the configurator repo, so check their licence. Otherwise find a freely licensed blocky pixel font, or draw a bitmap font.
   - A goggles-HUD font (clean sans).
   - Y2K display fonts (e.g. Orbitron, Michroma, Audiowide on Google Fonts) and an LCD-style font (e.g. VT323 or Share Tech Mono).
   - Give licences for each.

When they're done, write `docs/research/SUMMARY.md` with the chosen constants, the source for each, and a list of gaps.

---

## 3. Phase 2: offline voxel pipeline (Python, `tools/`)

All grids share one world frame. That frame is the splat's frame after the levelling transform stored in `tools/scene_transform.json`: rotation + translation + **metric scale**.

### 2.1 Level and scale the scene
- Find the floor plane: RANSAC on low, opaque Gaussian centres, or on the COLMAP sparse points. Rotate so the floor is y = 0 with y up.
- Align the long window wall with +x. RANSAC a large vertical plane, or use the dominant horizontal direction of the points.
- **Metric scale:** COLMAP's scale is arbitrary. Ask me for one known real distance, e.g. the spacing between two of the orange columns, which I can measure or estimate. Until then, use a placeholder that makes the hall about 40 m long, and flag it.
- Save the transform. Apply it to the PLY, the camera poses and everything downstream.

### 2.2 Voxelise the splat (occupancy)
- Voxel size: 4 cm by default (configurable); the drone's collision radius is about 4 cm.
- Splat each Gaussian into the grid as density: weight by opacity, footprint from its 3D covariance, truncated at about 2σ. Ignore Gaussians with opacity below about 0.1 and very large or very thin outliers (log those counts).
- Threshold the density to get occupancy, then fill small holes in walls with a closing (dilate, then erode).

### 2.3 Remove floaters from the cavity
Floaters are small, semi-transparent clusters hanging in mid-air. Remove them from the collision grid **and** from the rendered splat:
1. **Space carving with the training cameras.** For each training camera, render depth with gsplat; a median or expected depth from the alpha-weighted render works. Any voxel that many cameras see clearly past (the ray passes through it with low accumulated alpha and lands on a surface further away) is free space. Mark it empty, and mark the Gaussians centred there as floaters.
2. **Connected components** on the occupied voxels. Keep large components and anything touching the room shell (floor, walls, ceiling). Delete small isolated components (under about 0.002 m³, configurable) that sit in free space.
3. **Flood fill the flyable space** from the spawn point through empty voxels. The connected free region is the flyable area. Report its volume and bounding box.
4. Write a **cleaned PLY** without the floater Gaussians, then compress it to SOG with splat-transform:
   - `dyson.sog`: about 1–1.5 M splats.
   - `dyson_mobile.sog`: about 400 k splats.

**Outputs:**
- `collision.bin`: a header (origin, voxel size, dimensions, transform) plus occupancy bits, or a compact signed distance field (SDF) as Int8 or Float16 over the flyable bounding box. An SDF is preferred: it gives smooth contact normals.
- `flyable.bin`: the flood-filled free mask, at a coarser resolution is fine.
- A **debug viewer page** that draws the occupancy as instanced cubes over the splat, toggled with a key, so I can check alignment and floater removal.

### 2.4 Bake the view-quality field (drives the noise)

**PSNR needs a ground-truth image, and the probe views are exactly where none exists.** So bake a **quality score in dB** that stands in for PSNR:

**A. Reprojection PSNR** (main term). For each probe view:
1. Render it with gsplat at low resolution (e.g. 128×128, 90° FOV, one cube face).
2. Pick the K nearest training cameras (K = 4) whose view frustums overlap it, weighted by viewing-angle similarity.
3. Using the probe's rendered depth, reproject each training photo into the probe view. Mask out pixels that are occluded (depth test against the training camera's own rendered depth) or outside the frame.
4. Compute PSNR between the probe render and the reprojected photos over valid pixels only, in linear-light RGB.

**B. Coverage penalty.**
- Let `c` be the fraction of probe pixels with at least one valid reprojected photo.
- Let `a` be the angle between the probe's direction and the nearest training camera's direction.
- Final score: `Q = PSNR_valid − α·(1 − c) − β·max(0, a − 15°)/45°`. Start with α = 12 dB and β = 8 dB, and tune them by eye.
- If `c` is below 0.15, the view is effectively unseen: set Q to a floor (e.g. 12 dB).

**C. Optional cross-check.** Use a no-reference image-quality metric (e.g. NIQE, or BRISQUE via `pyiqa`) on the probe render. Only blend it in if it agrees with A and B on a few probes I look at.

**Probe grid**
- Use a coarse grid (0.5 m default, configurable) over the **flyable** region only. Put probes at voxel centres. If a centre is occupied, move the probe to the nearest free point, or mark it invalid.
- At each probe, render the **6 axis-aligned faces** (+x −x +y −y +z −z), each a 90° FOV view, and store Q for each.
- **Cost estimate:** a 40 × 16 × 5 m hall at 0.5 m is about 25k probes, 150k renders at 128² plus reprojection. Benchmark 1,000 probes first and report the projected total time before running the full bake.
- **Output** `quality.bin`: a header plus `[nz][ny][nx][6]` Uint8 values, each Q quantised in 0.25 dB steps from 0 dB (0–63.75 dB), and a validity mask.
- **Debug view:** a heat-map slice viewer (one horizontal plane at a chosen height, colour by the minimum or mean of the 6 faces), and a mode that tints the splat by the local Q.

---

## 4. Phase 3: flight physics and flight controller

Fixed-step simulation: **physics at 2 kHz, PID at 2 kHz** (or 1 kHz if profiling demands it), decoupled from the render rate with an accumulator. The step must be deterministic for a given input stream.

### 3.1 Rigid body
- State: position, velocity, orientation quaternion, body angular velocity, motor speeds.
- **Mass:** dry weight plus the selected battery (from research). Expose a battery choice in the menu.
- **Inertia:** estimate from the components.
  - Motors are point masses at the arm radius (wheelbase/2).
  - The battery, FC and canopy are a central box.
  - The ducts are a thin ring around each motor.
  - Document the estimate. If research finds measured inertia for a similar whoop, use that instead.
- Integrate with semi-implicit Euler or RK2 at 2 kHz. Renormalise the quaternion each step.

### 3.2 Motors and props
- **Motor speed:** first-order response to the commanded duty, `τ_motor` ≈ 15–30 ms. Use research if available, or fit spin-up time from bench data.
- **Static thrust:** `T_static(ω) = k_T·ω²`, with `k_T` fitted from the thrust table. Or interpolate the table directly as a function of throttle, using a monotone cubic spline. Include the measured voltage dependence where available.
- **Thrust loss with axial inflow:** let `V_a` be the airspeed along the motor axis (positive when air flows down through the prop), and `V_pitch = pitch_m · rpm/60`.
  - Thrust: `T = T_static · max(0, 1 − V_a / (κ·V_pitch))`, with κ ≈ 1.0–1.3.
  - Fit κ together with the drag fit in 3.3, so the top speed comes out right.
  - Duct bonus: make it a tunable multiplier, default 1.0. Note it as a guess unless research finds data.
- **Reaction torque:** `Q = k_Q·ω²`, with `k_Q/k_T` from a typical small-prop torque ratio. Give a source or flag it as a guess. Motor spin directions are props-in or props-out to match the stock setup; get this from research.
- **Current draw:** interpolate it from the thrust table, then feed it into the battery model.

### 3.3 Aerodynamics
- **Body drag:** `F = −½ρ·CdA·|v|·v` in the body frame, with separate `CdA` values for the x, y and z axes; the ducts make vertical drag much larger. ρ = 1.225 kg/m³.
- **Fitting the drag:** solve for the horizontal `CdA` (and κ) so that sustained level flight at full throttle and the best tilt angle reaches the researched **measured** top speed. Use claims only as an upper bound. Write the fit as a small script with its result and assumptions. Check the vertical terminal fall speed for plausibility.
- **Rotational damping:** a small linear and quadratic term.
- **Ground effect:** thrust × (1 + 0.15·(1 − h/0.1)) when height h < 0.1 m; tunable.
- **Prop wash:** when descending through your own downwash (`V_a` strongly negative at low throttle), add band-limited noise to thrust and torque, plus a loss of I-term authority. Make it tunable and modest.

### 3.4 Battery
- 1S LiHV: open-circuit voltage from state of charge (a table), internal resistance R, and `V = OCV − I·R`.
- Motor speed scales with V. Track mAh used.
- Warnings at about 3.5 V under load; heavy sag below 3.3 V.

### 3.5 Flight controller (Betaflight-style)
- **Gyro:** body rates plus small noise. Add vibration noise that scales with motor speed (optional), and a gyro low-pass filter.
- **Rate setpoint:** Betaflight "Actual" rates, using the exact formula from research. Default to BetaFPV's stock rates if found, otherwise Betaflight's defaults.
- **PID per axis, in Betaflight units and scaling:**
  - P on error;
  - I with **I-term relax** and anti-windup;
  - D on measurement (gyro), with a PT1 or PT2 low-pass filter;
  - feedforward from the setpoint derivative, smoothed.
  - Use BetaFPV's stock PIDs if found, otherwise Betaflight 4.5 defaults.
- **Mixer:** quad X with **air mode** and Betaflight-style throttle headroom.
  - Scale the PID sum into motor commands like Betaflight: PIDs are clamped by available authority, and air mode raises or lowers throttle to keep authority at zero or full throttle.
  - Motor idle (dynamic idle optional).
  - Motor output goes through `throttle_limit`, if used.
- **Angle mode:** an outer loop from the attitude error to a rate setpoint, matching Betaflight 4.4/4.5: angle_limit (default 60° or from research), level strength and angle feedforward. Yaw stays in rate mode.
- **Arming:** arm or disarm on the arm switch. Refuse to arm above low throttle. Crash detection is optional (a big impact and a high gyro rate trigger disarm, configurable).
- **Turtle mode:** optional, behind a switch.

### 3.6 Collision
- Treat the drone as a sphere of radius ≈ duct outer radius, or a small capsule.
- Each physics step, sample the SDF at the drone's centre. When `SDF < r`, push out along the SDF gradient, apply restitution (about 0.3) and Coulomb friction to the contact velocity, and add an angular impulse from the off-centre contact.
- Resolve tunnelling at high speed with substeps or a swept test along the step's motion.
- Report contact events to the noise system (impact flash) and the HUD.

### 3.7 Physics acceptance checks (automated tests)
- **Hover throttle:** report it and compare with real Meteor75 hover (from research if found); expect about 35–55%.
- **Top speed:** within ±15% of the researched measured top speed.
- **Full-stick roll:** reaches the configured max rate. The step response settles without sustained oscillation, with overshoot under about 15%.
- **Angle mode:** levels within about 0.5 s from 45° of tilt with sticks centred.
- **No NaNs** after 10 minutes of random input fuzzing with collisions.

---

## 5. Phase 4: radio setup wizard

A full-screen wizard in the Y2K style, reachable from the menu. It uses the Gamepad API, with keyboard and touch as fallbacks.

1. **Detect.** "Move any stick or press a switch on your radio": Firefox only exposes a device after input. List the devices and let me pick one.
2. **Centre.** "Leave all sticks centred and the throttle low, then press Next." Record resting values for every axis.
3. **One control at a time.** For each of **Throttle, Yaw, Pitch, Roll**:
   - Prompt: "Move only THROTTLE fully up and down twice."
   - Detect the axis with the largest range change that isn't already assigned, and show the live bar.
   - Record min, max and centre (for yaw, pitch and roll, take the centre from step 2).
   - Then prompt for a direction, e.g. "Push THROTTLE up / YAW right / PITCH forward / ROLL right and hold." Set the invert flag from the sign.
   - If no axis moved clearly, or one moved that's already assigned, warn me and let me retry.
4. **Switches.**
   - "Flip your ARM switch": detect a button press or an axis jump, and record the armed state.
   - "Flip your MODE switch through each position": map the positions to Angle and Acro (a third position can be Horizon or unused).
   - "Flip your RESET switch" is optional; it resets the drone to the start.
5. **Deadband and expo.** Sliders for the stick deadband (default 0.01) and an optional extra expo, with live curves.
6. **Test screen.** Live bars for all channels after mapping, a 3D mini-quad that rotates with the sticks, and the arm and mode state.
7. Save the profile to `localStorage`, keyed by the gamepad id. Support several profiles, plus export and import as JSON.

Keyboard and touch fallbacks:
- **Keyboard:** Angle mode by default. Throttle springs back to hover; arrows and WASD.
- **Touch:** two virtual sticks. The left one keeps its throttle position.

---

## 6. Phase 5: rendering, analog noise and quality-driven breakup

### 6.1 Camera and render path
- **FPV camera:** uptilt and FOV from research (expose both). Optional barrel distortion in post to match the stock analog camera.
- **Render path:** draw the splat at an **analog-like internal resolution** (default 720×540, 4:3), then run the analog post shader and upscale to the screen. This looks right and costs far less GPU.
- **Spark settings:** `maxStdDev` around √5–√8, and a splat budget per quality tier.
- **Fog/haze:** match the splat's apparent fog with the 3D debug overlays.

### 6.2 Analog noise shader (full-screen post pass)
Match `reference/analog_noise.png`. Layers, each scaled by a global `noise` value from 0 to 1:
- **Luma noise:** grainy, changing every frame.
- **Chroma noise:** the rainbow speckle in the reference, as random hue/saturation per small horizontal run.
- **Chroma smear:** horizontal blur of the colour channels relative to luma, with an offset (NTSC/PAL colour bleed).
- **Line jitter:** each scanline shifted horizontally by noise that grows with `noise`, plus occasional tear bands where whole blocks of lines shift.
- **Sync loss:** at high noise, a rolling bar or vertical hold slip, and brief frames of pure static.
- **Interlace and scanlines:** subtle by default.
- **Loss of detail:** desaturation and lifted blacks as noise rises; whites bloom and clip.
- **Dropout:** at noise ≈ 1, mostly static with only ghosts of the image.

Keep everything in one or two shader passes. It must run at 60 fps on integrated GPUs at the internal resolution.

### 6.3 Noise strength from the quality field
At runtime, each frame:
1. **Position:** trilinear-interpolate Q from the 8 surrounding probes. Skip invalid probes and renormalise the weights.
2. **Direction:** rotation interpolation. The view isn't one direction, so sample several directions across the camera frustum: the centre ray plus 4–8 rays toward the frustum edges.
   - For each ray direction `d`, weight the 6 faces by `w_f = max(0, d·n_f)^p` (p ≈ 2–4), normalised, and blend their Q values. Use the trilinearly interpolated per-face values from step 1.
   - Combine the rays with the centre weighted most. Use a soft minimum (e.g. log-sum-exp toward the worse values), so one bad region in view still raises the noise.
3. **Map to noise:** `n_quality = smoothstep(Q_good, Q_bad, Q)`, with defaults Q_good = 26 dB and Q_bad = 16 dB; expose both as sliders in a debug panel.
4. **Smooth over time:** an asymmetric low-pass, fast to rise (≈ 80 ms) and slower to fall (≈ 300 ms), to avoid flicker.
5. **Other noise sources**, added with a soft clamp at 1:
   - **Range and obstruction from the pilot:** pick a pilot position (the start pad by default). Ray-march the collision grid from the pilot to the drone, and add attenuation per occupied voxel crossed plus a distance term. This gives realistic breakup behind walls and benches.
   - **Impacts:** a short spike on collisions.
   - **Battery:** low voltage adds slight noise.
   - **A floor value** (about 0.05) so the image always looks analog.

### 6.4 Debug overlay (F3)
Show the current Q, each noise term and the probe cell. Add a toggle that disables the noise entirely, so I can compare.

---

## 7. Phase 6: UI

### 7.1 Main menu: Y2K futurism (before flying)
Match `reference/y2k_menu.png`:
- **Look:**
  - Brushed chrome and gunmetal panels with heavy bevels, gradients and specular highlights.
  - Organic, blobby bezel shapes around a central "screen".
  - Glossy lime-green and electric-blue accents.
  - Pill and capsule buttons with an inner glow.
  - LCD/segment readouts, EQ-style bars, small pixel and techno fonts.
- **Build:** CSS, SVG and canvas only, with no copyrighted skin assets. A spinning low-poly wireframe of the drone or the Dyson Centre in the central screen. Subtle animated scanlines and a "boot-up" intro.
- **Screens:**
  - Fly: pick the start point and the battery, then start.
  - Radio setup: the wizard.
  - Settings: rates, PIDs (advanced), camera FOV and uptilt, noise thresholds, graphics quality and splat tier, audio.
  - Controls help.
  - Credits: list the sources and licences used.

### 7.2 In-flight HUD: FPV onboard OSD
Match `reference/fpv_hud.png`. The whole HUD is drawn **into the video frame before the analog noise pass**, the way a real MAX7456 OSD is inserted into the analog signal. That way it breaks up and jitters with the video, slightly less than the picture (real OSD text stays more legible).
- **Betaflight OSD elements**, in a blocky character font on a 30×16 character grid (PAL), white with a black outline. Defaults:
  - RSSI/LQ top-left;
  - current (A) and throttle % top-right;
  - centred warnings (BATT < FULL at arm, LOW BATTERY, CRASH, DISARMED, ANGLE/ACRO);
  - mAh drawn, cell voltage and pack voltage bottom-left;
  - flight time bottom-right.
  - Optional: speed, altitude, a crosshair and an artificial horizon.
  - A layout editor is a stretch goal.
- **Goggles status strip:** a crisp, non-analog layer along the bottom edge, drawn after the noise like a goggles UI. Show the signal icon with "CH1", the voltage with a triangle icon, the recording timer and the latency/bitrate text.
- Units and values all come from the sim: battery, current, mAh, timer, link-quality model.
- **Pause menu:** a compact Y2K panel over the frozen frame.

---

## 8. Phase 7: audio, polish and performance

- **Motor audio:** one oscillator stack per motor, pitch from motor speed, with filtered noise for prop wash. Impact sounds. Analog static hiss that scales with `noise`.
- **Performance budget:** 60 fps on a laptop RTX 3070 at 1080p, with the splat at the internal analog resolution. Report frame time with the noise on and off, and at each splat tier.
- **Mobile:** use the 400k splat tier, touch sticks and a lower internal resolution.
- **Persist:** radio profiles, settings and the chosen start point.

---

## 9. Order of work and check-ins

1. Phase 1: research (Haiku, parallel). **Check in** with `SUMMARY.md` and the open gaps.
2. Phase 2: levelling and scale (**check in**: I give you a real measurement), then voxelise, floaters, flood fill, then the debug viewer. **Check in** with screenshots.
3. Phase 2.4: benchmark the bake on 1,000 probes. **Check in** with the time estimate, then run the full bake.
4. Phase 3: physics + FC, with tests passing. **Check in** with the test report (hover, top speed, step response).
5. Phases 4–7.
6. **Final report:** what's done, the measured numbers, the known gaps, and how to rebuild every asset.

Be honest about uncertainty throughout. If a number couldn't be sourced, use a reasonable estimate, mark it `// ESTIMATE` in code, and list it in the final report.
