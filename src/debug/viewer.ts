import * as THREE from 'three';
import { RgbaArray, SplatMesh } from '@sparkjsdev/spark';
import { placeScan, rowMajor } from '../render/scan';
import { CopyPass, makeSplatRenderer, ScenePass } from '../render/splatRenderer';
import { DistanceField, loadGrid } from '../sim/grid';
import { QualityField } from '../sim/quality';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const q = new URLSearchParams(location.search);
const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(1); document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0b0d10);
const cam = new THREE.PerspectiveCamera(80, 1, 0.03, 120); cam.rotation.order = 'YXZ';
const pass = new ScenePass(renderer, innerWidth, innerHeight), copy = new CopyPass();
const resize = () => { renderer.setSize(innerWidth, innerHeight); pass.setSize(innerWidth, innerHeight); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); }; addEventListener('resize', resize); resize();

const grid = await loadGrid('assets/collision.bin'), sdf = new DistanceField(grid.head, grid.data), T = grid.head.transform;
scene.add(makeSplatRenderer(renderer, T.scale));
const splat = new SplatMesh({ url: q.has('mobile') ? 'assets/dyson_mobile.sog' : 'assets/dyson.sog' });
placeScan(splat, T); scene.add(splat);

/** one cube per solid voxel that touches free space */
function cubes(): THREE.InstancedMesh {
  const { nx, ny, nz } = sdf, at: number[] = [], h = grid.head;
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++)
    if (sdf.raw(i, j, k) <= 0 && (sdf.raw(i + 1, j, k) > 0 || sdf.raw(i - 1, j, k) > 0 || sdf.raw(i, j + 1, k) > 0 || sdf.raw(i, j - 1, k) > 0 || sdf.raw(i, j, k + 1) > 0 || sdf.raw(i, j, k - 1) > 0)) at.push(i, j, k);
  const n = at.length / 3, g = new THREE.BoxGeometry(h.voxel * 0.94, h.voxel * 0.94, h.voxel * 0.94);
  const m = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.45 }), n), M = new THREE.Matrix4(), c = new THREE.Color();
  for (let a = 0; a < n; a++) {
    const y = h.origin[1] + at[3 * a + 1] * h.voxel; M.makeTranslation(h.origin[0] + at[3 * a] * h.voxel, y, h.origin[2] + at[3 * a + 2] * h.voxel); m.setMatrixAt(a, M);
    m.setColorAt(a, c.setHSL((0.62 - 0.62 * Math.min(1, y / 4) + 1) % 1, 0.9, 0.55));
  }
  m.renderOrder = 10; m.frustumCulled = false; return m;
}
const vox = cubes(); scene.add(vox, new THREE.HemisphereLight(0xffffff, 0x334455, 2.2)); const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(2, 5, 3); scene.add(sun);

// horizontal slice of the distance field: green = free, red = solid
const cv = document.createElement('canvas'); cv.width = sdf.nx; cv.height = sdf.nz; const tex = new THREE.CanvasTexture(cv); tex.magFilter = THREE.NearestFilter;
const slice = new THREE.Mesh(new THREE.PlaneGeometry(sdf.nx * grid.head.voxel, sdf.nz * grid.head.voxel), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false }));
slice.rotation.x = -Math.PI / 2; slice.renderOrder = 11; scene.add(slice);
function drawSlice(y: number) {
  const j = Math.max(0, Math.min(sdf.ny - 1, Math.round((y - grid.head.origin[1]) / grid.head.voxel))), g = cv.getContext('2d')!, im = g.createImageData(sdf.nx, sdf.nz);
  for (let k = 0; k < sdf.nz; k++) for (let i = 0; i < sdf.nx; i++) { const d = sdf.raw(i, j, k), p = 4 * (k * sdf.nx + i); im.data[p] = d <= 0 ? 255 : 0; im.data[p + 1] = d > 0 ? 80 + 350 * d : 0; im.data[p + 2] = d > 0 && d < 0.04 ? 255 : 0; im.data[p + 3] = 255; }
  g.putImageData(im, 0, 0); tex.needsUpdate = true; slice.position.set(grid.head.origin[0] + (sdf.nx - 1) / 2 * grid.head.voxel, y, grid.head.origin[2] + (sdf.nz - 1) / 2 * grid.head.voxel);
}

// view-quality field (tools/bake_quality.py): a heat-map slice, and a mode that tints the scan by its local score
const qField = await loadGrid('assets/quality.bin').then(g => new QualityField(g.head, g.data)).catch(() => null), Q_LO = 6, Q_HI = 20;
const VIRIDIS = [[68, 1, 84], [59, 82, 139], [33, 145, 140], [94, 201, 98], [253, 231, 37]], six = new Float64Array(6);
const ramp = (q: number): number[] => { const t = Math.max(0, Math.min(3.999, (q - Q_LO) / (Q_HI - Q_LO) * 4)), i = Math.floor(t); return VIRIDIS[i].map((v, c) => v + (VIRIDIS[i + 1][c] - v) * (t - i)); };
const mean = (worst = false): number => worst ? Math.min(...six) : (six[0] + six[1] + six[4] + six[5]) / 4; // horizontal directions, or the worst of all six
const qcv = document.createElement('canvas'), qTex = new THREE.CanvasTexture(qcv); qTex.magFilter = THREE.NearestFilter; let qMesh: THREE.Mesh | null = null;
if (qField) { const h = qField.head; qcv.width = h.dims[0]; qcv.height = h.dims[2]; qMesh = new THREE.Mesh(new THREE.PlaneGeometry(h.dims[0] * h.voxel, h.dims[2] * h.voxel), new THREE.MeshBasicMaterial({ map: qTex, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false })); qMesh.rotation.x = -Math.PI / 2; qMesh.renderOrder = 12; scene.add(qMesh); }
function drawQuality(y: number, worst: boolean) {
  if (!qField || !qMesh) return; const h = qField.head, g = qcv.getContext('2d')!, im = g.createImageData(h.dims[0], h.dims[2]), j = Math.max(0, Math.min(h.dims[1] - 1, Math.round((y - h.origin[1]) / h.voxel)));
  for (let k = 0; k < h.dims[2]; k++) for (let i = 0; i < h.dims[0]; i++) { const p = 4 * (k * h.dims[0] + i); if (!qField.valid(i, j, k)) continue; for (let f = 0; f < 6; f++) six[f] = qField.raw(i, j, k, f); const c = ramp(mean(worst)); im.data[p] = c[0]; im.data[p + 1] = c[1]; im.data[p + 2] = c[2]; im.data[p + 3] = 255; }
  g.putImageData(im, 0, 0); qTex.needsUpdate = true; qMesh.position.set(h.origin[0] + (h.dims[0] - 1) / 2 * h.voxel, y, h.origin[2] + (h.dims[2] - 1) / 2 * h.voxel);
}
let tint: RgbaArray | null = null;
function tintScan(): RgbaArray | null {
  if (!qField) return null; const n = splat.numSplats, a = new RgbaArray({ capacity: n }), px = a.ensureCapacity(n), p = new THREE.Vector3();
  splat.updateMatrixWorld(); splat.forEachSplat((i, c, _s, _q, o, col) => { p.copy(c).applyMatrix4(splat.matrixWorld); qField.faces(p.x, p.y, p.z, six); const r = ramp(mean()), l = 0.35 + 0.9 * (0.3 * col.r + 0.6 * col.g + 0.1 * col.b); for (let k = 0; k < 3; k++) px[4 * i + k] = Math.min(255, r[k] * l); px[4 * i + 3] = Math.round(255 * Math.min(1, o)); });
  a.count = n; a.needsUpdate = true; return a;
}
const state = { splat: true, vox: false, slice: false, y: 1.2, heat: false, worst: false, tint: false };
const apply = () => { splat.visible = state.splat; vox.visible = state.vox; slice.visible = state.slice; (vox.material as THREE.MeshLambertMaterial).opacity = state.splat ? 0.45 : 1; drawSlice(state.y); if (qMesh) { qMesh.visible = state.heat; if (state.heat) drawQuality(state.y, state.worst); } const want = state.tint ? (tint ??= tintScan()) : null; if (splat.splatRgba !== want) { splat.splatRgba = want; splat.updateGenerator(); } };
const views: [number, number, number, number, number][] = [[6, 1.2, 2.4, -90, 0], [20, 1.6, 2.4, -90, -5], [31, 2, 2, -70, -5], [-6, 2, -1, 90, -5], [16, 2.4, -5, 160, -20], [8, 30, -2, 0, -90]]; // x y z yaw pitch
let yaw = 0, pitch = 0; const go = (n: number) => { const v = views[n]; cam.position.set(v[0], v[1], v[2]); yaw = v[3] * Math.PI / 180; pitch = v[4] * Math.PI / 180; };
go(0); const keys = new Set<string>();
addEventListener('keydown', e => { keys.add(e.code); if (e.code === 'KeyV') state.vox = !state.vox; if (e.code === 'KeyB') state.splat = !state.splat; if (e.code === 'KeyN') state.slice = !state.slice; if (e.code === 'KeyH') state.heat = !state.heat; if (e.code === 'KeyJ') state.worst = !state.worst; if (e.code === 'KeyT') state.tint = !state.tint; if (e.code === 'BracketLeft') state.y -= 0.1; if (e.code === 'BracketRight') state.y += 0.1; if (/^Digit[1-6]$/.test(e.code)) go(+e.code[5] - 1); apply(); });
addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => keys.clear());
renderer.domElement.addEventListener('mousemove', e => { if (e.buttons & 1) { yaw -= e.movementX * 0.003; pitch = Math.max(-1.57, Math.min(1.57, pitch - e.movementY * 0.003)); } });
apply(); await splat.initialized;
let last = performance.now(), fps = 60; const d = new THREE.Vector3();
renderer.setAnimationLoop(now => {
  const dt = Math.min(0.1, (now - last) / 1000); last = now; fps += (1 / Math.max(dt, 1e-3) - fps) * 0.05;
  d.set(+keys.has('KeyD') - +keys.has('KeyA'), +keys.has('KeyE') - +keys.has('KeyQ'), +keys.has('KeyS') - +keys.has('KeyW')).applyEuler(cam.rotation).multiplyScalar(dt * (keys.has('ShiftLeft') ? 8 : 2.5)); cam.position.add(d); cam.rotation.set(pitch, yaw, 0);
  copy.render(renderer, pass.render(scene, cam)); const p = cam.position;
  $('info').textContent = `${fps.toFixed(0)} fps   x ${p.x.toFixed(2)}  height ${p.y.toFixed(2)}  z ${p.z.toFixed(2)} m   nearest solid ${sdf.sample(p.x, p.y, p.z).toFixed(2)} m${qField ? `   quality ${(cam.updateMatrixWorld(), qField.view(p.x, p.y, p.z, rowMajor(cam), Math.atan(Math.tan(cam.fov * Math.PI / 360) * cam.aspect), cam.fov * Math.PI / 360)).toFixed(1)} dB` : ''}`;
});
(window as unknown as { dbg: unknown }).dbg = { state, apply, go, sdf, cam, ready: true, set: (x: number, y: number, z: number, yw: number, pt: number) => { cam.position.set(x, y, z); yaw = yw * Math.PI / 180; pitch = pt * Math.PI / 180; } };
if (T.scale_is_placeholder) $('warn').textContent = `Scale is an estimate (${T.scale_source}).`;
