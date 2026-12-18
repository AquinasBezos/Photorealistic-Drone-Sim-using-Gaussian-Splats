# Spark (@sparkjsdev/spark) renderer: research notes

Labels: **[SRC]** = read on a page or file I opened; **[SNIPPET]** = search result only; **UNVERIFIED** = not confirmed on an opened page.

## Versions to pin

- **Latest npm version: 2.4.0.** [SRC] https://registry.npmjs.org/@sparkjsdev/spark/latest (npm web page returned 403; registry JSON used instead)
- **Latest GitHub release: v2.4.0, published 2026-10-19 (release notes).** [SRC] https://api.github.com/repos/sparkjsdev/spark/releases/tags/v2.4.0 ; https://github.com/sparkjsdev/spark/releases/tag/v2.4.0
- **Peer dependency: three >=0.180.0.** [SRC] https://registry.npmjs.org/@sparkjsdev/spark/latest
- **README import map uses three@0.180.0.** [SRC] https://raw.githubusercontent.com/sparkjsdev/spark/main/README.md
- **Extended splat encoding needs r179 or later.** [SRC] https://sparkjs.dev/docs/new-spark-renderer/
- **Latest three on npm: 0.187.0 (checked on the registry).** [SRC] https://registry.npmjs.org/three/latest. Pin three to a version in the peer range that Spark's own examples use (0.180.0 is what the README uses).
- **Install.** `npm install @sparkjsdev/spark`. [SRC] README above. Import: `import { SparkRenderer, SplatMesh } from "@sparkjsdev/spark";`. Create `new THREE.WebGLRenderer()`, then `new SparkRenderer({ renderer })`, `scene.add(spark)`, `new SplatMesh({ url })`, `scene.add(mesh)`. [SRC] README above.
- **Caution.** The README's setup example does not set `antialias: false`, but the SparkRenderer docs recommend it. [SRC] https://sparkjs.dev/docs/spark-renderer/
- **Older name.** A snippet used `@sparkjs-dev/spark`. Use `@sparkjsdev/spark`. [SNIPPET] only.

## File types

- **Supported (README).** .PLY (including compressed), .SPZ, .SPLAT, .KSPLAT, .SOG. [SRC] README above
- **Also (SplatMesh docs).** .zip and .rad. [SRC] https://sparkjs.dev/docs/splat-mesh/
- **Loading.** `new SplatMesh({ url })`. Other sources: `fileBytes` (Uint8Array or ArrayBuffer), `stream` plus `streamLength`, `fileType` override (recommended for .splat and .ksplat), `fileName` hint, `packedSplats`, `maxSplats`, `constructSplats` (procedural). `requestHeader`, `withCredentials` (default false). [SRC] https://sparkjs.dev/docs/splat-mesh/
- **Load promise.** `initialized` (Promise) and `isInitialized`; `onLoad`, `onProgress`. [SRC] same page.

## SplatMesh options and properties that matter

- **Constructor.** `url`, `fileBytes`, `fileType`, `stream`, `packedSplats`, `maxSplats`, `constructSplats`, `editable` (default true), `raycastable` (default true), `minRaycastOpacity` (default 0.2), `onFrame`, `objectModifiers` / `worldModifiers`, `covSplats`, `lod`, `lodAbove`, `nonLod`, `enableLod`, `lodScale` (default 1), `paged`. [SRC] https://sparkjs.dev/docs/splat-mesh/
- **Instance properties.** `recolor` (THREE.Color tint, default white), `opacity` (global multiplier, default 1), `edits` (SplatEdit list), `skinning`, `splatRgba`, `maxSh` (default 3; call `updateGenerator()` after changing). [SRC] https://sparkjs.dev/docs/splat-mesh/
- **`quality` is not an option** on the pages read. UNVERIFIED that it does not exist elsewhere.
- **Modify data.** After editing `packedSplats`, set `packedSplats.needsUpdate = true`; use sparingly (CPU to GPU each time). [SRC] https://sparkjs.dev/docs/splat-mesh/

## SparkRenderer options (defaults from the docs)

- **Required.** `renderer` (WebGLRenderer, created with antialias false). [SRC] https://sparkjs.dev/docs/spark-renderer/
- **Alpha.** `premultipliedAlpha` (default true). `minAlpha` (default 0.5/255). [SRC] same page
- **Gaussian cutoff.** `maxStdDev` (default sqrt(8); sqrt(4) to sqrt(9) acceptable). [SRC] same page
- **Radius.** `minPixelRadius` 0, `maxPixelRadius` 512. [SRC] same page
- **Blur.** `preBlurAmount` (0; about 0.3 for scenes trained without anti-aliasing), `blurAmount` (typically 0.3). [SRC] same page
- **Focal / DoF and falloff.** `focalDistance` 0, `apertureAngle` 0 (disables DoF), `falloff` 1, `focalAdjustment` 1 (2.0 approximates PlayCanvas), `clipXY` 1.4, `enable2DGS` false. [SRC] same page
- **Sort.** `sortRadial` true (radial sort is more stable under fast rotation), `minSortIntervalMs` 0. [SRC] same page
- **Update.** `autoUpdate` true, `preUpdate` true (false under WebXR), `onDirty` callback (can fire several times per frame), `timer`. [SRC] same page
- **Depth and material.** `transparent` true, `depthTest` true, `depthWrite` false (documented as usually undesirable). `vertexShader`, `fragmentShader`, `extraUniforms` replace the defaults. [SRC] same page
- **LoD budget.** `enableLod` true; `lodSplatCount` (target count); `lodSplatScale` (default 1; 2.0 is double); `lodRenderScale` (min on-screen pixels, up to about 5.0); `numLodFetchers` 3; `lodCleanupTimeoutMs` 3000. [SRC] same page
- **Foveation.** `coneFov0` 90, `coneFov` 120, `coneFoveate` 0.4, `behindFoveate` 0.2 (degrees and scale). [SRC] same page
- **Offline target.** `target: { width, height, doubleBuffer (false), superXY (1 to 4) }`. [SRC] same page; see the render-target section below.
- **Conflict on default LoD budgets.** The SparkRenderer page says desktop 2.5M, mobile 1 to 1.5M, WebXR 500K to 750K. The new-renderer page says 1.5M desktop and 500K mobile. UNVERIFIED which is current; check `src/SparkRenderer.ts` before tuning. [SRC] both: https://sparkjs.dev/docs/spark-renderer/ and https://sparkjs.dev/docs/new-spark-renderer/

## Rendering into a lower-resolution WebGLRenderTarget

- The offline target is configured through `SparkRenderer`'s `target` option (width, height, doubleBuffer, superXY). [SRC] https://sparkjs.dev/docs/spark-renderer/ and https://github.com/sparkjsdev/spark/blob/main/src/SparkRenderer.ts (around line 268, the offline target comment)
- `superXY` is supersampling (1 to 4), not down-scaling. For a lower resolution, set `target.width` and `target.height` smaller than the canvas. [SRC] inference from the option list; UNVERIFIED that a plain three.js WebGLRenderTarget can be passed. The documented route is the built-in `target`.
- Target size is capped at 8192 on each side after superXY (the source checks `width * superXY > 8192`). [SRC] https://github.com/sparkjsdev/spark/blob/main/src/SparkRenderer.ts (around line 601)
- Call `SparkRenderer.dispose()` on extra viewpoints to free targets. [SRC] https://sparkjs.dev/docs/new-spark-renderer/

## Linear vs sRGB output

- Spark decides output encoding from the active output colour space. If the render target (or canvas) is not sRGB, it converts splat colour from sRGB to linear in the fragment shader (`encodeLinear`). With the default canvas and `renderer.outputColorSpace` set to sRGB, no conversion happens. [SRC] https://github.com/sparkjsdev/spark/blob/main/src/SparkRenderer.ts (lines 898 to 905) and https://github.com/sparkjsdev/spark/blob/main/src/shaders/splatFragment.glsl (lines 56 to 58)
- With `premultipliedAlpha` true (default), the fragment outputs `rgb * a` and `a`. [SRC] https://github.com/sparkjsdev/spark/blob/main/src/shaders/splatFragment.glsl (lines 60 to 64)
- Practical rule: keep the canvas in sRGB output (the default) and let Spark do its thing. If you render into a linear RenderTarget, expect the encoding flip. UNVERIFIED for mixing with three's own tone mapping.

## Fade, tint, hide per splat

- **Global.** `SplatMesh.opacity` (multiplier) and `SplatMesh.recolor` (tint). [SRC] https://sparkjs.dev/docs/splat-mesh/
- **Procedural splats only.** `forEachSplat` returning `null` skips a splat; returning a number sets opacity. [SRC] https://sparkjs.dev/docs/procedural-splats/ . This works at construction, not on a loaded .ply.
- **SplatEdit (region based).** Signed-distance shapes (`SplatEditSdf` with `type`, `invert`, `opacity`, `color`, `radius`), grouped in `SplatEdits`. Edits go on `SplatMesh.edits` (only if `editable` is true). [SRC] https://github.com/sparkjsdev/spark/blob/main/src/SplatEdit.ts ; https://sparkjs.dev/docs/splat-mesh/ . The exact semantics of opacity 0 as "hide" are UNVERIFIED.
- **dyno graph.** Per-splat GPU graph (`Gsplat` struct with `center`, `scales`, `quaternion`, `rgba`, `index`). Use `objectModifiers` or `worldModifiers` on SplatMesh. [SRC] https://github.com/sparkjsdev/spark/blob/main/docs/docs/dyno-overview.md ; https://sparkjs.dev/docs/splat-mesh/ . The dyno-overview doc names the injection points `objectModifier` / `worldModifier`, while the SplatMesh page names `objectModifiers` / `worldModifiers`. Check the source before use.
- The dyno graph is GLSL under the hood; `dyno.splitGsplat` exposes `opacity` as a `DynoOutput`. [SRC] dyno-overview doc above.

## Mixing with ordinary meshes and depth

- Spark merges with opaque three.js geometry through the Z buffer. [SRC] https://sparkjs.dev/docs/system-design/
- Pipeline: SparkRenderer walks the scene, builds the splat list, a worker bucket-sorts back to front, then one instanced draw call per frame. Sort lags the render by at least one frame. [SRC] same page
- Defaults: `transparent` true, `depthTest` true, `depthWrite` false. Splats will be occluded by opaque meshes but do not occlude later transparent meshes. [SRC] https://sparkjs.dev/docs/spark-renderer/
- `renderOrder` interaction: UNVERIFIED.
- Three.js itself has a `GaussianSplat` class in `three/addons/objects/GaussianSplat.js`, but it is WebGPU-only (WebGLRenderer is not supported). Not a substitute for Spark on WebGL. [SRC] https://threejs.org/docs/pages/GaussianSplat.html

## Known limitations

- The new renderer page is a work in progress and "not fully up-to-date". [SRC] https://sparkjs.dev/docs/new-spark-renderer/
- Continuous LoD is not implemented. Extended splat loading in SplatMesh is planned but not available. Sorting only supports sort32. Splat indices are stored in a texture, capping the renderer at about 67M splats. Paged or streaming LoD is a TODO. `splatRgba` only applies to non-LoD splats. [SRC] same page
- Requires WebGL2 and three r179+ for extended encoding. [SRC] https://sparkjs.dev/docs/new-spark-renderer/ ; README above

## Performance tips

- Create WebGLRenderer with `antialias: false`. [SRC] https://sparkjs.dev/docs/spark-renderer/
- Tune `lodSplatScale`, per-mesh `lodScale`, `lodRenderScale`, and the foveate values. [SRC] https://sparkjs.dev/docs/new-spark-renderer/
- Pre-build LoD offline with the `build-lod` tool and load the SPZ. [SRC] same page
- For intermittent rendering set `autoUpdate: false` and `await SparkRenderer.update()` before reading the target. [SRC] same page
- Release 2.4.0 notes: avoid sort stutter on animation (skips unneeded sorts when LoD or the buffer changes), SPZ v4 read support, faster RAD decode. [SRC] https://api.github.com/repos/sparkjsdev/spark/releases/tags/v2.4.0
- `needsUpdate` on packedSplats re-uploads each time; use sparingly. [SRC] https://sparkjs.dev/docs/splat-mesh/

## Gaps

- npm web page (403); used the registry JSON instead.
- Default LoD budget conflict between two docs pages (above).
- SplatEdit hide and opacity semantics: source only, no doc page read.
- dyno modifier property names: two docs disagree.
- Colour space: derived from source code, not stated in docs. Behaviour with three tone mapping: UNVERIFIED.
- Render-target lower-resolution route: documented only as the `target` option. Passing an arbitrary three.js WebGLRenderTarget: UNVERIFIED.
- `renderOrder` interaction with splats: UNVERIFIED.
- `quality` option: not present on pages read; UNVERIFIED elsewhere.
- Spark's blur and focal defaults for 2.4.0 were taken from the 2.x docs page; not checked against the 2.4.0 source.
