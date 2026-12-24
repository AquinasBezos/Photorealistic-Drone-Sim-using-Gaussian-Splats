import * as THREE from 'three';
import { GATE, type Gate, type Stop, type Track } from '../race/track.ts';

/** CUDS blue and green, a little deeper than in the badge so that they hold up on white cloth. */
const BLUE = '#009fce', GREEN = '#4fb887', BLACK = '#0c0f11', PX = 1024, S = PX / (2 * GATE.outer), CORNER = GATE.outer - GATE.outerR;

/** The printed cloth. Everything is drawn over the whole square; the geometry only uses the ring. */
function print(g: CanvasRenderingContext2D, logo: CanvasImageSource | null): void {
  const m = (v: number): number => v * S, box = (x: number, y: number, w: number, h: number, c: string): void => { g.fillStyle = c; g.fillRect(m(x), m(y), m(w), m(h)); }, W = 2 * GATE.outer, band = GATE.outer - GATE.inner; g.fillStyle = '#f2f5f6'; g.fillRect(0, 0, PX, PX);
  box(0, W - band, W, band, BLUE); // solid at the bottom, as on the real ones
  const cell = band / 4; for (let i = 0; i < 9; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2 === 0) for (const x of [0, W - band]) box(x + j * cell, GATE.outer - 4.5 * cell + i * cell, cell, cell, GREEN);
  const stripes = (x: number, y: number, w: number, dir: number, c: string, n: number): void => { g.save(); g.beginPath(); g.rect(m(x), m(y), m(w), m(band)); g.clip(); g.fillStyle = c; for (let i = 0; i < n; i++) { const a = m(x + 0.012 + i * (w / n)), t = m(w / n / 2), k = m(0.05) * dir; g.beginPath(); g.moveTo(a + k, m(y)); g.lineTo(a + t + k, m(y)); g.lineTo(a + t - k, m(y + band)); g.lineTo(a - k, m(y + band)); g.fill(); } g.restore(); };
  stripes(0.13, 0, 0.17, 1, BLUE, 4); stripes(W - 0.3, 0, 0.17, -1, BLUE, 4); stripes(0.13, W - band, 0.14, -1, '#f2f5f6', 3); stripes(W - 0.27, W - band, 0.14, 1, '#f2f5f6', 3);
  if (logo) { g.fillStyle = '#071013'; g.beginPath(); g.arc(PX / 2, m(W - band / 2), m(0.052), 0, 7); g.fill(); const r = m(0.05); g.drawImage(logo, PX / 2 - r, m(W - band / 2) - r, 2 * r, 2 * r); }
  // soft shading, so it reads as cloth and not as paper
  const light = g.createLinearGradient(0, 0, PX * 0.4, PX); light.addColorStop(0, '#0000'); light.addColorStop(1, '#0b182438'); g.fillStyle = light; g.fillRect(0, 0, PX, PX);
  g.strokeStyle = BLACK; for (const [h, r] of [[GATE.outer, GATE.outerR], [GATE.inner, GATE.innerR]]) { g.lineWidth = m(h === GATE.outer ? 0.028 : 0.022); g.beginPath(); g.roundRect(m(GATE.outer - h), m(GATE.outer - h), m(2 * h), m(2 * h), m(r)); g.stroke(); }
}
let cloth: THREE.CanvasTexture | null = null;
function texture(): THREE.CanvasTexture {
  if (cloth) return cloth; const c = document.createElement('canvas'); c.width = c.height = PX; const g = c.getContext('2d')!, t = cloth = new THREE.CanvasTexture(c); print(g, null); t.anisotropy = 8; const im = new Image(); im.onload = () => { print(g, im); t.needsUpdate = true; }; im.src = 'assets/cuds.webp'; return t;
}
/** Points round a rounded square, with the outward direction: [x, y, nx, ny]. Both edges share corner centres, so equal steps line up. */
function outline(r: number, n = 14): number[][] { const p: number[][] = []; for (let q = 0; q < 4; q++) for (let i = 0; i <= n; i++) { const a = (q + i / n) * (Math.PI / 2), c = Math.cos(a), s = Math.sin(a), sx = q === 0 || q === 3 ? 1 : -1, sy = q < 2 ? 1 : -1; p.push([sx * CORNER + c * r, sy * CORNER + s * r, c, s]); } return p; }
function cloths(): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], out = outline(GATE.outerR), inn = outline(GATE.innerR), n = out.length, t = GATE.thick / 2, W = 2 * GATE.outer, dark = 0.004 / W;
  const strip = (a: (i: number) => number[], b: (i: number) => number[]): void => { const s = pos.length / 3; for (let i = 0; i <= n; i++) for (const p of [a(i % n), b(i % n)]) { pos.push(p[0], p[1], p[2]); uv.push(p[3], p[4]); } for (let i = 0; i < n; i++) { const k = s + 2 * i; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } };
  const face = (p: number[], z: number): number[] => [p[0], p[1], z, 0.5 + (z > 0 ? p[0] : -p[0]) / W, 0.5 + p[1] / W], edge = (p: number[], z: number): number[] => [p[0], p[1], z, 0.5, 1 - dark];
  strip(i => face(out[i], t), i => face(inn[i], t)); strip(i => face(inn[i], -t), i => face(out[i], -t)); strip(i => edge(out[i], -t), i => edge(out[i], t)); strip(i => edge(inn[i], t), i => edge(inn[i], -t));
  const r = GATE.outerR; for (const [sx, sy] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) { const d = Math.SQRT1_2, s = pos.length / 3; for (const z of [-0.012, 0.012]) for (const [al, ac] of [[r - 0.02, -0.022], [r + 0.045, -0.022], [r + 0.045, 0.022], [r - 0.02, 0.022]]) { pos.push(sx * (CORNER + d * al) - sy * d * ac, sy * (CORNER + d * al) + sx * d * ac, z); uv.push(0.5, 1 - dark); } idx.push(s, s + 2, s + 1, s, s + 3, s + 2, s + 4, s + 5, s + 6, s + 4, s + 6, s + 7); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; idx.push(s + i, s + j, s + 4 + i, s + j, s + 4 + j, s + 4 + i); } } // straps
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}
/** The lime outline of the gate to fly next, with an arrow over it for the way through. */
function marker(): THREE.Group {
  const lime = new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(0.72, 0.96, 0.16, THREE.LinearSRGBColorSpace) }), g = new THREE.Group();
  for (const [r, w] of [[GATE.outerR + 0.006, 0.013], [GATE.innerR - 0.002, 0.009]]) { const line = new THREE.CatmullRomCurve3(outline(r, 6).map(p => new THREE.Vector3(p[0], p[1], 0)), true, 'centripetal'); g.add(new THREE.Mesh(new THREE.TubeGeometry(line, 120, w, 6, true), lime)); }
  const arrow = new THREE.Shape([[0, 0.11], [0.085, 0], [0.034, 0], [0.034, -0.1], [-0.034, -0.1], [-0.034, 0], [-0.085, 0]].map(([x, y]) => new THREE.Vector2(x, y))), a = new THREE.Mesh(new THREE.ExtrudeGeometry(arrow, { depth: 0.02, bevelEnabled: false }), lime); a.rotation.x = -Math.PI / 2; a.position.y = GATE.outer + 0.09; a.name = 'arrow'; g.add(a); return g;
}
export function placeGate(o: THREE.Object3D, g: Gate): void { o.position.set(g.x, g.y, g.z); o.rotation.set((g.tilt * Math.PI) / 180, (g.yaw * Math.PI) / 180, 0, 'YXZ'); o.scale.setScalar(g.size); o.updateMatrix(); }

/** All gates of a track. One draw for the gates and a few small ones for the marker. */
export class GateView {
  readonly group = new THREE.Group(); private mesh: THREE.InstancedMesh | null = null; private readonly geo = cloths(); private readonly mat = new THREE.MeshBasicMaterial({ map: texture(), side: THREE.DoubleSide }); private readonly mark = marker(); private shown = '';
  constructor() { this.group.add(this.mark); this.mark.visible = false; }
  set(gates: readonly Gate[]): void {
    if (!this.mesh || this.mesh.instanceMatrix.count < gates.length) { if (this.mesh) { this.group.remove(this.mesh); this.mesh.dispose(); } this.mesh = new THREE.InstancedMesh(this.geo, this.mat, Math.max(8, gates.length * 2)); this.mesh.frustumCulled = false; this.group.add(this.mesh); }
    const o = new THREE.Object3D(); gates.forEach((g, i) => { placeGate(o, g); this.mesh!.setMatrixAt(i, o.matrix); }); this.mesh.count = gates.length; this.mesh.instanceMatrix.needsUpdate = true; this.shown = '';
  }
  /** Marks the gate to fly next. */
  next(t: Track | null, s: Stop | undefined): void {
    const g = s && t?.gates.find(x => x.id === s.gate), key = g ? JSON.stringify([g, s.back]) : ''; if (key === this.shown) return; this.shown = key; this.mark.visible = !!g; if (!g) return; placeGate(this.mark, g); const a = this.mark.getObjectByName('arrow')!; a.rotation.set(-Math.PI / 2, 0, s.back ? Math.PI : 0);
  }
  dispose(): void { this.mesh?.dispose(); this.geo.dispose(); this.mat.dispose(); this.mark.traverse(o => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } }); this.group.removeFromParent(); }
}
/** Middle of a gate in a camera's own axes: x right, y up, z behind. */
export function seenFrom(c: THREE.Camera, g: Gate, v = new THREE.Vector3()): THREE.Vector3 { return v.set(g.x, g.y, g.z).applyMatrix4(c.matrixWorldInverse); }
