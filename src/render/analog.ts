import * as THREE from 'three';
import { FIELD_HZ, FRAME_H, FRAME_W, type LinkKind } from '../config/video.ts';
import { Rng, clamp } from '../sim/filters.ts';
import { DigitalLink } from './digital.ts';

const VERT = 'out vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0., 1.); }';

/** Camera lens and sensor: bends the flat render into the fisheye picture, then clips the highlights like a small CMOS camera. */
const LENS = /* glsl */`
in vec2 u; out vec4 o; uniform sampler2D t, osd; uniform vec2 corner; uniform float halfAngle, fisheye, show, keep;
void main() {
  vec2 p = (u * 2. - 1.) * corner;                                  // 1 at the corner of the picture
  float r = length(p), s = mix(1., tan(r * halfAngle) / (max(r, 1e-4) * tan(halfAngle)), fisheye);
  vec3 c = textureLod(t, p * s / corner * .5 + .5, 0.).rgb;
  c = mix(c, c * c * (3. - 2. * c), .45); float g = dot(c, vec3(.299, .587, .114)); c = max(g + (c - g) * 1.18, 0.) * 1.06; // small cameras add contrast and colour; amounts by eye
  c = mix(c, 1. - exp(-(c - .8) * 5.) * .2, step(.8, c)); // soft knee above 0.8
  c *= 1. - .22 * r * r * r;                                         // a little darker in the corners
  vec2 txt = textureLod(osd, vec2(u.x, 1. - u.y), 0.).rg * show;       // the flight display goes in here, before the link, as the real chip does
  o = vec4(c * (1. - txt.g) + txt.r * .96, mix(1., txt.g, keep));          // alpha tells the next pass where the letters are
}`;

/**
 * The analog link. One pass at signal resolution, working in luma and colour difference (Y, I, Q) because that is where the real damage happens:
 * colour rides on a high-frequency carrier, so it is the first to go and it smears sideways. All strengths are set by eye against reference/analog_noise.png.
 *   n      strength 0..1          field  counts interlaced fields
 *   roll   vertical hold slip, fraction of a frame
 *   tear   first line, height and sideways push of a torn band
 *   cut    0..1, short drop to pure static
 */
const SIGNAL = /* glsl */`
precision highp int;
in vec2 u; out vec4 o; uniform sampler2D t; uniform vec2 res; uniform float n, roll, cut; uniform vec3 tear; uniform int field;

uvec3 pcg(uvec3 v) { v = v * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return v; }
vec3 rnd(int x, int y, int s) { return vec3(pcg(uvec3(x + 4096, y + 4096, s + 65536))) * (1. / 4294967296.); }
/** smooth random along a line: cells of w pixels */
vec3 along(float x, float w, int line, int s) { float a = x / w; int i = int(floor(a)); float f = a - float(i); f = f * f * (3. - 2. * f); return mix(rnd(i, line, s), rnd(i + 1, line, s), f); }
/** smooth random patches, wide and flat */
float patches(vec2 p, int s) { vec2 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); ivec2 k = ivec2(i); return mix(mix(rnd(k.x, k.y, s).x, rnd(k.x + 1, k.y, s).x, f.x), mix(rnd(k.x, k.y + 1, s).x, rnd(k.x + 1, k.y + 1, s).x, f.x), f.y); }
const mat3 YIQ = mat3(.299, .596, .211, .587, -.274, -.523, .114, -.322, .312), RGB = mat3(1., 1., 1., .956, -.272, -1.106, .621, -.647, 1.703);
vec3 tap(float x, float y) { return YIQ * textureLod(t, vec2(clamp(x, .5, res.x - .5) / res.x, 1. - y / res.y), 0.).rgb; }

void main() {
  float X = floor(u.x * res.x), L = floor((1. - u.y) * res.y); int line = int(L), x = int(X);
  int row = (line + (field & 1)) / 2, f = field;                     // noise comes one line of a half-height field at a time, and the two fields sit one line apart
  // ---- how bad is it here: drifting wide patches, so the damage clumps ----
  float clump = patches(vec2(X / 150. + float(field) * .013, L / 17.), field / 5) * .6 + patches(vec2(X / 46., L / 4.), f) * .4;
  float k = clamp(n * mix(1., mix(.35, 1.7, smoothstep(.3, .72, clump)), smoothstep(.08, .4, n)), 0., 1.); // calm patches next to torn ones
  // ---- sync: where this line starts ----
  vec3 a = rnd(row, 7, f), b = rnd(row / 3, 11, f / 3), a2 = rnd(row + 1, 7, f);
  float n2 = n * n, off = (a.x + a.y - 1.) * (.5 * n + 9. * n2 * n) + sin(L * .045 + float(field) * .35) * 1.8 * n2;
  if (b.x < .16 * n2) off += (b.y - .5) * 70. * n;                   // blocks of lines slip together
  float inTear = L - tear.x; if (inTear >= 0. && inTear < tear.y) off += tear.z * exp(-inTear / (tear.y * .45));
  float tall = res.y * 1.07, y = mod(L + roll * tall, tall), px = X + .5 + off; bool blank = y >= res.y; y = min(y, res.y - 1.) + .5;
  // ---- luma: a soft line with the small overshoot these cameras add ----
  vec3 m = tap(px, y); float back = tap(px - 2.2, y).x, Y = m.x + (m.x - back) * .28;
  // ---- colour: low bandwidth, late, and pulled along the line ----
  vec2 c = vec2(0.); float w = 0., glow = 0., span = 1.6 + 2.6 * k;
  for (int i = -1; i < 6; i++) { float g = exp(-.16 * float(i * i)); vec3 q = tap(px - 1. - float(i) * span, y); c += q.yz * g; w += g; glow += max(q.x - .78, 0.) * g; }
  c = c / w * 1.12; glow /= w;
  if (blank) { Y = -.02; c = vec2(0.); }
  // ---- noise. Streak sizes follow tools/noise_stats.py on the reference: luma about 2 x 2 pixels, colour about 5 x 3 ----
  float ink = textureLod(t, vec2(px / res.x, 1. - y / res.y), 0.).a; if (blank) ink = 0.; // letters are the strongest part of the signal, so they last a little longer
  float lit = .75 + .5 * clamp(Y, 0., 1.); k *= 1. - .5 * ink; k = clamp(k * mix(.6, 1.25, smoothstep(.12, .7, Y)), 0., 1.); float k2 = k * k; // bright parts break first, dark parts hold
  vec3 g1 = along(X, 3.6, row, f + 31), g2 = along(X, 1.7, row, f + 33), g3 = along(X, 3.6, row + 1, f + 31);
  float grain = (g1.x - .5) * 1.1 + (g3.x - .5) * .7 + (g2.x - .5) * .8;
  Y += grain * (.04 + .26 * k + .16 * k2) * lit + (a.y - .5) * .2 * n2;                // whole lines also sit a little too bright or dark
  vec3 c1 = along(X + a.z * 9., 12., row, f + 57), c2 = along(X, 6., row, f + 83), c3 = along(X + a2.z * 9., 12., row + 1, f + 57); // the decoder averages two lines of colour
  vec3 c4 = along(X + 4., 12., row + 2, f + 59); vec2 hue = (c1.xy - .5) * .85 + (c3.xy - .5) * .8 + (c4.xy - .5) * .45 + (c2.xy - .5) * .5, tint = (rnd(row / 5, 17, f / 4).xy - .5) * .14 * n + (along(X, 120., row, f + 91).xy - .5) * (.05 * n + .30 * n * k); // long streaks
  c += hue * (.03 + .27 * k + .30 * k2) * lit + tint;
  // rainbow dashes: short runs where the colour carrier is lost completely
  float run = 6. + 12. * a.y, q = (X + a.x * 40.) / run; vec3 d = rnd(int(floor(q)), row, f + 5), e = rnd(int(floor(q)), row, f + 9); float edge = fract(q), soft = smoothstep(0., .18, edge) * (1. - smoothstep(.6, 1., edge));
  float hit = step(d.x, .06 * k + .55 * k2) * smoothstep(.12, .32, k) * soft; float an = d.y * 6.2832; c = mix(c, vec2(cos(an), sin(an)) * (.20 + .28 * e.x), hit * .9); Y += hit * (d.z - .42) * .5;
  // sparks: bright or dark clicks with a tail, what an FM receiver does near its limit
  float cell = 46., at = X / cell; vec3 s = rnd(int(at), row, f + 13); float from = (fract(at) - s.y * .7) * cell;
  if (s.x < .20 * k2 && from > 0.) Y += (s.z > .42 ? 1. : -.8) * exp(-from / (2.5 + 8. * s.y)) * .8;
  // ---- fading: greyer, milkier, highlights swell and clip ----
  c *= 1. - .55 * smoothstep(.45, 1., k); c = c * mat2(cos(a.z * n2 * 1.4), -sin(a.z * n2 * 1.4), sin(a.z * n2 * 1.4), cos(a.z * n2 * 1.4));
  Y = mix(Y, .13 + Y * .82, smoothstep(.1, .9, n)); Y += glow * (.35 + 1.6 * n);
  // ---- dropout: static with only a ghost of the picture ----
  float gone = max(cut, smoothstep(.74, 1.08, k * .45 + n * .6) * .9) * (1. - .3 * ink); float snow = .42 + grain * .75 + (g2.z - .5) * .4;
  Y = mix(Y, snow, gone); c = mix(c, hue * .42, gone);
  Y *= 1. - (.035 + .03 * n) * float(line & 1);                      // faint scanlines
  o = vec4(clamp(RGB * vec3(Y, c), 0., 1.), 1.);
}`;

/** Slow events that no single pixel can decide: rolling, torn bands, short cuts to static. Seeded, so a run can be repeated. */
export class SyncFaults {
  roll = 0; cut = 0; readonly tear = new THREE.Vector3(0, 0, 0);
  private rollSpeed = 0; private rollLeft = 0; private cutLeft = 0; private tearLeft = 0; private tearSpeed = 0; private readonly rng: Rng;
  constructor(seed = 5) { this.rng = new Rng(seed); }
  /** Chance per second, as a chance for this step. */
  private now(perSecond: number, dt: number): boolean { return this.rng.next() < 1 - Math.exp(-perSecond * dt); }
  update(dt: number, n: number): void {
    const r = this.rng, hard = clamp((n - 0.55) / 0.45, 0, 1), mid = clamp((n - 0.2) / 0.6, 0, 1);
    if (this.rollLeft <= 0 && this.now(0.9 * hard * hard, dt)) { this.rollLeft = 0.25 + 0.7 * r.next(); this.rollSpeed = (r.next() < 0.5 ? -1 : 1) * (0.5 + 1.4 * r.next()); }
    if (this.rollLeft > 0) { this.rollLeft -= dt; this.roll += this.rollSpeed * dt; } else { const goal = Math.round(this.roll); this.roll = goal + (this.roll - goal) * Math.exp(-dt / 0.05); if (Math.abs(this.roll - goal) < 0.002) this.roll = 0; } // the hold circuit pulls it back
    if (this.cutLeft <= 0 && this.now(1.1 * hard * hard, dt)) this.cutLeft = 0.03 + 0.09 * r.next(); this.cutLeft -= dt; this.cut = this.cutLeft > 0 ? 0.92 : 0;
    if (this.tearLeft <= 0 && this.now(2.2 * mid, dt)) { this.tearLeft = 0.05 + 0.3 * r.next(); this.tear.set(r.next() * FRAME_H, 12 + 70 * r.next(), (r.next() - 0.5) * (20 + 150 * mid)); this.tearSpeed = (r.next() - 0.3) * 420; }
    if (this.tearLeft > 0) { this.tearLeft -= dt; this.tear.x += this.tearSpeed * dt; } else this.tear.y = 0;
  }
  reset(): void { this.roll = this.cut = this.rollLeft = this.cutLeft = this.tearLeft = 0; this.tear.set(0, 0, 0); }
}

/** Half the width and height of the flat render at distance 1, for a lens with this diagonal field of view. */
export function flatHalf(fovDeg: number): { x: number; y: number } { const t = Math.tan((clamp(fovDeg, 40, 160) * Math.PI) / 360), d = Math.hypot(FRAME_W, FRAME_H); return { x: (t * FRAME_W) / d, y: (t * FRAME_H) / d }; }

/** Takes the flat render and puts the finished picture on the canvas: through the lens, then over the analog or the digital link. */
export class AnalogVideo {
  readonly faults = new SyncFaults(); private clock = 0; private digital: DigitalLink | null = null;
  private readonly quad: THREE.Mesh; private readonly scene = new THREE.Scene(); private readonly cam = new THREE.Camera(); private readonly lens: THREE.ShaderMaterial; private readonly signal: THREE.ShaderMaterial; private readonly mid: THREE.WebGLRenderTarget;
  constructor() {
    const d = Math.hypot(FRAME_W, FRAME_H), mat = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>): THREE.ShaderMaterial => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false });
    this.lens = mat(LENS, { t: { value: null }, corner: { value: new THREE.Vector2(FRAME_W / d, FRAME_H / d) }, halfAngle: { value: 1 }, fisheye: { value: 1 }, osd: { value: null }, show: { value: 0 }, keep: { value: 1 } });
    this.mid = new THREE.WebGLRenderTarget(FRAME_W, FRAME_H, { depthBuffer: false });
    this.signal = mat(SIGNAL, { t: { value: this.mid.texture }, res: { value: new THREE.Vector2(FRAME_W, FRAME_H) }, n: { value: 0 }, roll: { value: 0 }, cut: { value: 0 }, tear: { value: this.faults.tear }, field: { value: 0 } });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.lens); this.quad.frustumCulled = false; this.scene.add(this.quad);
  }
  /** noise: 0..1, or null for the clean camera picture */
  render(r: THREE.WebGLRenderer, flat: THREE.Texture, noise: number | null, dt: number, fovDeg: number, fisheye: number, osd: THREE.Texture | null = null, link: LinkKind = 'analog'): void {
    this.clock += dt; const L = this.lens.uniforms, S = this.signal.uniforms; L.t.value = flat; L.halfAngle.value = (clamp(fovDeg, 40, 160) * Math.PI) / 360; L.fisheye.value = fisheye; L.osd.value = osd; L.show.value = osd ? 1 : 0; L.keep.value = noise === null ? 0 : 1;
    if (noise !== null && link === 'digital') {
      const d = this.digital ??= new DigitalLink(VERT, FRAME_W, FRAME_H), pass = (m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null): void => { this.quad.material = m; r.setRenderTarget(to); r.render(this.scene, this.cam); }; L.show.value = 0; // the goggles add the letters after the link
      pass(this.lens, d.input); d.render(pass, noise, this.clock, osd); return;
    }
    this.quad.material = this.lens; r.setRenderTarget(noise === null ? null : this.mid); r.render(this.scene, this.cam); r.setRenderTarget(null); if (noise === null) return;
    this.faults.update(dt, noise); S.n.value = noise; S.roll.value = this.faults.roll; S.cut.value = this.faults.cut; S.field.value = Math.floor(this.clock * FIELD_HZ) % 100000;
    this.quad.material = this.signal; r.render(this.scene, this.cam);
  }
  dispose(): void { this.lens.dispose(); this.signal.dispose(); this.mid.dispose(); this.digital?.dispose(); this.quad.geometry.dispose(); }
}
