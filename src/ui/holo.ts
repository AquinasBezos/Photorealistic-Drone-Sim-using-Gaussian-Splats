import { AdditiveBlending, BufferGeometry, Color, Float32BufferAttribute, Group, Line, LineBasicMaterial, LineSegments, Mesh, PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import type { Hall } from './hall.ts';
import { quadModel } from './miniQuad.ts';

/** The round screen of the menu: the drone turning above a hologram of the real hall. */
export class Holo {
  readonly canvas: HTMLCanvasElement; private readonly r: WebGLRenderer; private readonly scene = new Scene(); private readonly cam = new PerspectiveCamera(34, 1, 0.1, 60); private readonly table = new Group(); private readonly body: Group; private readonly props: Line[]; private w = 0; private t = 0; private readonly calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  constructor() {
    this.r = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' }); this.canvas = this.r.domElement; this.canvas.setAttribute('role', 'img'); this.canvas.setAttribute('aria-label', 'The drone turning above an outline of the hall');
    this.cam.position.set(0, 5.4, 8.6); this.cam.lookAt(0, -0.3, 0); const m = quadModel(); this.body = m.body; this.props = m.props; this.body.scale.setScalar(1.18); this.body.position.y = 0.95; this.scene.add(this.body, this.table); this.table.position.y = -1.55;
  }
  setHall(h: Hall): void {
    const k = 6.7 / 6070, cx = 495, cz = -200, lo = new Color(0x86c91a), hi = new Color(0x3aa0ff); // 60.7 m of hall across 6.7 units, centred
    h.y.forEach((y, level) => { const v: number[] = []; for (const l of h.lines) { if (l[0] !== level) continue; let x = l[1], z = l[2]; for (let i = 3; i < l.length; i += 2) { v.push((x - cx) * k, y * k * 1.6, (z - cz) * k); x += l[i]; z += l[i + 1]; v.push((x - cx) * k, y * k * 1.6, (z - cz) * k); } }
      const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(v, 3)); this.table.add(new LineSegments(g, new LineBasicMaterial({ color: lo.clone().lerp(hi, level / (h.y.length - 1)), transparent: true, opacity: 0.62 - 0.07 * level, blending: AdditiveBlending, depthWrite: false }))); });
  }
  draw(dt: number): void {
    if (!this.calm || this.t === 0) this.t += Math.min(dt, 0.1); const t = this.t; this.body.rotation.set(0.12 * Math.sin(t * 0.9), t * 0.55, 0.1 * Math.sin(t * 0.7), 'YXZ'); this.body.position.y = 0.95 + 0.08 * Math.sin(t * 1.4); for (const p of this.props) p.rotation.y += p.userData.dir * 9 * dt; this.table.rotation.y = -0.35 - t * 0.12;
    const w = this.canvas.clientWidth; if (w && w !== this.w) { this.w = w; this.r.setPixelRatio(Math.min(devicePixelRatio, 2)); this.r.setSize(w, w, false); } this.r.render(this.scene, this.cam);
  }
  dispose(): void { this.scene.traverse(o => (o as Mesh).geometry?.dispose()); this.r.dispose(); this.r.forceContextLoss(); this.canvas.remove(); }
}
