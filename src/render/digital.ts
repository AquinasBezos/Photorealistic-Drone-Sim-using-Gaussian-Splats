import * as THREE from 'three';

/**
 * A digital link running out of bitrate, as a block codec shows it. Look: the user's reference of DJI goggles beside the camera's own recording.
 * The picture is cut into 32 pixel blocks. Each is replaced by a flat or sloping patch if that is close enough, else split into 16, then 8, and only then drawn in full.
 * Less bitrate means a looser "close enough", so grass, walls and floor melt into squares first while hard edges stay. Lost blocks keep the old picture. Strengths by eye (ESTIMATE).
 *   n      strength 0..1          frame  counts sent pictures          held   0 when there is no earlier picture to keep
 */
const CODEC = /* glsl */`
precision highp int;
in vec2 u; out vec4 o; uniform sampler2D t, old; uniform vec2 res; uniform float n, held; uniform int frame;
uvec3 pcg(uvec3 v) { v = v * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return v; }
vec3 rnd(ivec2 p, int s) { return vec3(pcg(uvec3(p.x + 4096, p.y + 4096, s + 65536))) * (1. / 4294967296.); }
const vec3 LUM = vec3(.299, .587, .114);
vec3 tap(vec2 p, float lod) { return textureLod(t, vec2(p.x, res.y - p.y) / res, lod).rgb; }
/** best sloping patch for the block of size s around p; gives back how far off it is */
float patchOf(vec2 p, float s, float limit, out vec3 c) {
  vec2 from = floor(p / s) * s, in01 = (p - from) / s - .5; vec3 m = vec3(0.), gx = m, gy = m, v[16]; float lod = max(log2(s) - 3., 0.);
  for (int i = 0; i < 16; i++) { vec2 q = (vec2(i & 3, i >> 2) - 1.5) * .25; v[i] = tap(from + (q + .5) * s, lod); m += v[i]; gx += v[i] * q.x; gy += v[i] * q.y; }
  m /= 16.; gx /= 1.25; gy /= 1.25; float e = 0.;
  for (int i = 0; i < 16; i++) { vec2 q = (vec2(i & 3, i >> 2) - 1.5) * .25; float d = dot(v[i] - m - gx * q.x - gy * q.y, LUM); e += d * d; }
  float need = limit * .9; gx *= step(need, abs(dot(gx, LUM))); gy *= step(need, abs(dot(gy, LUM)));   // faint slopes are not worth sending: flat squares
  float q = limit * .35 + 1e-4; m = floor(m / q + .5) * q; c = m + gx * in01.x + gy * in01.y; return sqrt(e / 16.);
}
void main() {
  vec2 p = vec2(u.x, 1. - u.y) * res; ivec2 big = ivec2(p / 32.); vec3 full = tap(p, 0.), c = full;
  float k = clamp(n * mix(.75, 1.4, rnd(big / 2, frame / 12).x), 0., 1.), limit = .06 * pow(max(k - .07, 0.) / .93, 1.1); // some areas get fewer bits
  if (limit > 0.) {
    vec3 a; if (patchOf(p, 32., limit, a) < limit * .4) c = a; else if (patchOf(p, 16., limit, a) < limit) c = a; else { float e = patchOf(p, 8., limit, a); c = e < limit ? a : mix(full, a, .9 * smoothstep(.3, .9, k)); }
  }
  // lost pieces: runs of blocks that keep what was there before
  float run = 2. + floor(rnd(ivec2(0, big.y), 3).x * 5.); vec3 r = rnd(ivec2(floor(float(big.x) / run), big.y), 40 + frame / 7);
  if (held > .5 && r.x < .45 * smoothstep(.45, 1., k)) c = textureLod(old, u, 0.).rgb;
  o = vec4(clamp(c, 0., 1.), 1.);
}`;
/** The goggles draw the flight display themselves on a digital link, so it stays sharp. */
const GOGGLES = /* glsl */`
in vec2 u; out vec4 o; uniform sampler2D t, osd; uniform float show;
void main() { vec2 x = textureLod(osd, vec2(u.x, 1. - u.y), 0.).rg * show; o = vec4(textureLod(t, u, 0.).rgb * (1. - x.g) + x.r * .96, 1.); }`;

export class DigitalLink {
  /** the camera picture goes in here */ readonly input: THREE.WebGLRenderTarget; private readonly codec: THREE.ShaderMaterial; private readonly goggles: THREE.ShaderMaterial; private readonly shown: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget]; private at = 0; private last = -1;
  constructor(vertexShader: string, w: number, h: number) {
    const mat = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>): THREE.ShaderMaterial => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader, fragmentShader, uniforms, depthTest: false, depthWrite: false });
    this.input = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapNearestFilter });
    this.shown = [new THREE.WebGLRenderTarget(w, h, { depthBuffer: false }), new THREE.WebGLRenderTarget(w, h, { depthBuffer: false })];
    this.codec = mat(CODEC, { t: { value: this.input.texture }, old: { value: null }, res: { value: new THREE.Vector2(w, h) }, n: { value: 0 }, held: { value: 0 }, frame: { value: 0 } }); this.goggles = mat(GOGGLES, { t: { value: null }, osd: { value: null }, show: { value: 0 } });
  }
  /** seconds: running clock. A gap means the link was off, so the kept picture is stale. */
  render(pass: (m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) => void, n: number, seconds: number, osd: THREE.Texture | null): void {
    const C = this.codec.uniforms, G = this.goggles.uniforms, old = this.shown[this.at], now = this.shown[this.at ^= 1]; C.old.value = old.texture; C.n.value = n; C.frame.value = Math.floor(seconds * 60) % 100000; C.held.value = this.last >= 0 && seconds - this.last < 0.25 ? 1 : 0; this.last = seconds;
    pass(this.codec, now); G.t.value = now.texture; G.osd.value = osd; G.show.value = osd ? 1 : 0; pass(this.goggles, null);
  }
  dispose(): void { this.input.dispose(); for (const s of this.shown) s.dispose(); this.codec.dispose(); this.goggles.dispose(); }
}
