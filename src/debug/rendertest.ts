// Draws fixed views with chosen Spark settings so tools/render_accuracy.mjs can compare them with the training renderer.
import * as THREE from 'three';
import { SparkRenderer, SplatMesh } from '@sparkjsdev/spark';
import { makeSplatRenderer } from '../render/splatRenderer';
const q = new URLSearchParams(location.search), on = (k: string) => q.get(k) === '1', S = 7.530774800868936;
const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true }); renderer.setPixelRatio(1); renderer.setSize(960, 540); document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(80, 960 / 540, 0.03, 200); cam.rotation.order = 'YXZ';
const spark = on('patched') ? makeSplatRenderer(renderer, S, { accumExtSplats: q.get('ext') !== '0', ...(q.has('clip') ? { clipXY: +q.get('clip')! } : {}) }) : new SparkRenderer({ renderer, accumExtSplats: on('ext'), blurAmount: +(q.get('blur') ?? 0), preBlurAmount: +(q.get('pre') ?? 0), sortRadial: !on('zsort'), focalAdjustment: +(q.get('fa') ?? 2), clipXY: +(q.get('clip') ?? 1.4), maxStdDev: Math.sqrt(+(q.get('sd') ?? 8)), maxPixelRadius: +(q.get('mpr') ?? 512), minAlpha: +(q.get('amin') ?? 0.5 / 255), enableLod: !on('nolod') });
scene.add(spark);
if (on('pos')) { const k = spark.material as THREE.ShaderMaterial, f = k.fragmentShader.replace(/if \(encodeLinear\)/, 'rgba.rgb = max(rgba.rgb, vec3(0.0));\n    if (encodeLinear)'); if (f === k.fragmentShader) throw new Error('shader patch failed'); k.fragmentShader = f; k.needsUpdate = true; }
 const m = new SplatMesh({ url: q.get('f') ?? 'assets/dyson.sog', extSplats: on('ext') }); const world = on('world'); if (!world) { m.quaternion.set(1, 0, 0, 0); m.scale.setScalar(S); } scene.add(m); // world=1: splat untouched, camera moved instead
const rt = new THREE.WebGLRenderTarget(960, 540, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: true });
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { t: { value: rt.texture } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'varying vec2 u;uniform sampler2D t;void main(){gl_FragColor=vec4(texture2D(t,u).rgb,1.);}', depthTest: false })), qs = new THREE.Scene(); qs.add(quad); const qc = new THREE.Camera();
function draw() {
  if (!on('hf')) { renderer.setRenderTarget(null); renderer.render(scene, cam); return; }
  const w = THREE.ColorManagement.workingColorSpace; THREE.ColorManagement.workingColorSpace = THREE.SRGBColorSpace; // blend in display space, as in training
  renderer.setRenderTarget(rt); renderer.setClearColor(0, 1); renderer.clear(); renderer.render(scene, cam); THREE.ColorManagement.workingColorSpace = w; renderer.setRenderTarget(null); renderer.render(qs, qc);
}
await m.initialized; renderer.setAnimationLoop(draw);
(window as unknown as { rt: unknown }).rt = { ready: true, view: (v: number[]) => { cam.position.set(v[0], v[1], v[2]); cam.rotation.set(v[4] * Math.PI / 180, v[3] * Math.PI / 180, 0); if (world) { cam.position.set(v[0] / S, -v[1] / S, -v[2] / S); cam.quaternion.premultiply(new THREE.Quaternion(1, 0, 0, 0)); cam.near = 0.01; cam.updateProjectionMatrix(); } } };
