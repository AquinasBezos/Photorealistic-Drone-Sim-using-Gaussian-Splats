import * as THREE from 'three';
import { SparkRenderer, type SparkRendererOptions } from '@sparkjsdev/spark';

/** gsplat drops splats closer than 0.01 scan units; in metres that is 0.01 * scale. */
export const NEAR_SCAN_UNITS = 0.01;

/**
 * SparkRenderer set up to draw the scan the way it was trained (gsplat, antialiased mode). Spark 2.4's defaults differ in ways that
 * show on this scan; tools/render_accuracy.mjs measures each one:
 *  - 0.3 px^2 blur with opacity compensation (training used it, Spark's default is none)
 *  - Z-depth sort, 3 sigma cut-off, no 512 px size cap
 *  - splats centred off screen: gsplat limits the angle used for the size calculation to 1.3 x the half view and draws anything that
 *    reaches the image. Spark drops centres beyond 1.4 x and does not limit the angle, so its shader is patched here.
 */
export function makeSplatRenderer(renderer: THREE.WebGLRenderer, metresPerUnit: number, extra: Partial<SparkRendererOptions> = {}): SparkRenderer {
  const spark = new SparkRenderer({ renderer, accumExtSplats: true, blurAmount: 0.3, maxStdDev: 3, maxPixelRadius: 4096, minAlpha: 0.0002, sortRadial: false, clipXY: 1000, ...extra });
  const m = spark.material as THREE.ShaderMaterial;
  const swap = (src: string, from: string | RegExp, to: string): string => {
    const out = src.replace(from, to);
    if (out === src) throw new Error(`Spark's shader changed, cannot patch: ${from}`);
    return out;
  };
  let v = m.vertexShader;
  v = swap(v, 'if (viewCenter.z >= 0.0)', `if (viewCenter.z >= -${(NEAR_SCAN_UNITS * metresPerUnit).toFixed(5)})`);
  v = swap(v, 'vec2 J2 = -(J1 * viewCenter.xy) * invZ;', 'vec2 lim = 1.3 / vec2(projectionMatrix[0][0], projectionMatrix[1][1]);\n        vec2 J2 = -J1 * clamp(viewCenter.xy * invZ, -lim, lim);');
  m.vertexShader = v;
  m.fragmentShader = swap(m.fragmentShader, /if \(encodeLinear\)/, 'rgba.rgb = max(rgba.rgb, vec3(0.0));\n    if (encodeLinear)');
  m.needsUpdate = true;
  return spark;
}

/** Draws the scene into a half-float target without colour conversion, so splats blend in display space exactly as in training. */
export class ScenePass {
  readonly target: THREE.WebGLRenderTarget;
  constructor(private readonly renderer: THREE.WebGLRenderer, w: number, h: number) {
    this.target = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: true });
  }
  setSize(w: number, h: number): void { this.target.setSize(w, h); }
  render(scene: THREE.Scene, camera: THREE.Camera): THREE.Texture {
    const cm = THREE.ColorManagement, keep = cm.workingColorSpace;
    cm.workingColorSpace = THREE.SRGBColorSpace; // tells Spark not to linearise
    try {
      this.renderer.setRenderTarget(this.target); this.renderer.clear(); this.renderer.render(scene, camera);
    } finally { cm.workingColorSpace = keep; this.renderer.setRenderTarget(null); }
    return this.target.texture;
  }
}
/** Full-screen copy of a display-space texture to the canvas. */
export class CopyPass {
  private readonly scene = new THREE.Scene(); private readonly cam = new THREE.Camera(); private readonly mat: THREE.ShaderMaterial;
  constructor() {
    this.mat = new THREE.ShaderMaterial({ uniforms: { t: { value: null } }, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'varying vec2 u; uniform sampler2D t; void main() { gl_FragColor = vec4(texture2D(t, u).rgb, 1.); }' });
    const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat); q.frustumCulled = false; this.scene.add(q);
  }
  render(renderer: THREE.WebGLRenderer, t: THREE.Texture): void { this.mat.uniforms.t.value = t; renderer.render(this.scene, this.cam); }
}
