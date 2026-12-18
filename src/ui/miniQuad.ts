import { BufferGeometry, CylinderGeometry, EdgesGeometry, Group, Line, LineBasicMaterial, LineLoop, LineSegments, Mesh, MeshBasicMaterial, PerspectiveCamera, Quaternion, Scene, TorusGeometry, Vector3, WebGLRenderer, BoxGeometry } from 'three';
import { TUNE_DEFAULT } from '../config/quad.ts';
import { actualRate } from '../sim/fc.ts';
import type { Controls } from '../input/profile.ts';
const LIME = 0xb8f52a, BLUE = 0x56b4ff, DARK = 0x0c1405, RAD = Math.PI / 180;
/** Wireframe whoop, nose along -z, about 2.3 units across. */
export function quadModel(): { body: Group; props: Line[] } {
    const body = new Group(), props: Line[] = [];
    const lime = new LineBasicMaterial({ color: LIME }), blue = new LineBasicMaterial({ color: BLUE }), fill = new MeshBasicMaterial({ color: DARK, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
    const solid = (g: BufferGeometry, m: LineBasicMaterial, x: number, y: number, z: number, angle = 20): void => { const a = new Mesh(g, fill), b = new LineSegments(new EdgesGeometry(g, angle), m); a.position.set(x, y, z); b.position.copy(a.position); body.add(a, b); };
    const ring = (rad: number, y: number, m: LineBasicMaterial, x: number, z: number): void => { const p = Array.from({ length: 28 }, (_, i) => new Vector3(Math.cos(i / 14 * Math.PI) * rad, 0, Math.sin(i / 14 * Math.PI) * rad)), l = new LineLoop(new BufferGeometry().setFromPoints(p), m); l.position.set(x, y, z); body.add(l); };
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) { const m = z < 0 ? lime : blue, X = x * 0.62, Z = z * 0.62; const g = new CylinderGeometry(0.55, 0.5, 0.3, 14, 1, true), duct = new Mesh(g, fill); duct.position.set(X, 0, Z); body.add(duct); ring(0.55, 0.15, m, X, Z); ring(0.5, -0.15, m, X, Z);
      const arm = new Line(new BufferGeometry().setFromPoints([new Vector3(x * 0.16, 0, z * 0.2), new Vector3(X, 0, Z)]), m); body.add(arm); const prop = new LineSegments(new BufferGeometry().setFromPoints([0, 1, 2].flatMap(i => [new Vector3(), new Vector3(Math.cos(i * 2.094) * 0.44, 0, Math.sin(i * 2.094) * 0.44)])), m); prop.position.set(X, 0.04, Z); prop.userData.dir = x * z; props.push(prop); body.add(prop); }
    solid(new BoxGeometry(0.34, 0.16, 0.7), blue, 0, -0.06, 0); solid(new CylinderGeometry(0.1, 0.22, 0.3, 8), lime, 0, 0.18, -0.04); const lens = new Mesh(new TorusGeometry(0.07, 0.02, 6, 12), new MeshBasicMaterial({ color: LIME })); lens.position.set(0, 0.16, -0.26); body.add(lens); return { body, props };
}
/** Small wireframe whoop that follows the sticks, seen from behind. Not the real physics: it only shows that the directions are right. */
export class MiniQuad {
  readonly canvas: HTMLCanvasElement; private readonly r: WebGLRenderer; private readonly scene = new Scene(); private readonly cam = new PerspectiveCamera(32, 4 / 3, 0.1, 50); private readonly body: Group; private readonly props: Line[]; private readonly q = new Quaternion(); private heading = 0; private w = 0; private h = 0;
  constructor() {
    this.r = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' }); this.canvas = this.r.domElement; this.canvas.setAttribute('role', 'img'); this.canvas.setAttribute('aria-label', 'A small drone that tilts with your sticks'); this.cam.position.set(0, 3.1, 3.7); this.cam.lookAt(0, 0, 0);
    const m = quadModel(); this.body = m.body; this.props = m.props; this.scene.add(this.body);
  }
  level(): void { this.q.identity(); this.heading = 0; }
  update(c: Controls, dt: number): void {
    const k = c.sticks, T = TUNE_DEFAULT, turn = (x: number, y: number, z: number): Quaternion => { const a = Math.hypot(x, y, z); return a < 1e-9 ? new Quaternion() : new Quaternion().setFromAxisAngle(new Vector3(x / a, y / a, z / a), a); }, yaw = -actualRate(k.yaw, T.rates.yaw) * RAD * dt; if (c.reset) this.level();
    if (c.mode === 'acro') { this.q.multiply(turn(-actualRate(k.pitch, T.rates.pitch) * RAD * dt, yaw, -actualRate(k.roll, T.rates.roll) * RAD * dt)).normalize(); const f = new Vector3(0, 0, -1).applyQuaternion(this.q); this.heading = Math.atan2(-f.x, -f.z); }
    else { this.heading += yaw; const want = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), this.heading).multiply(turn(-k.pitch * T.angleLimitDeg * RAD, 0, -k.roll * T.angleLimitDeg * RAD)); this.q.slerp(want, 1 - Math.exp(-dt / 0.06)); }
    this.body.quaternion.copy(this.q); for (const p of this.props) p.rotation.y += p.userData.dir * (c.arm === false ? 0 : 4 + 40 * k.throttle) * dt;
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight; if (w && h && (w !== this.w || h !== this.h)) { this.w = w; this.h = h; this.r.setPixelRatio(Math.min(devicePixelRatio, 2)); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); } this.r.render(this.scene, this.cam);
  }
  /** which way the nose and the right side point, for tests */ axes(): { nose: number[]; right: number[] } { return { nose: new Vector3(0, 0, -1).applyQuaternion(this.q).toArray(), right: new Vector3(1, 0, 0).applyQuaternion(this.q).toArray() }; }
  dispose(): void { this.scene.traverse(o => { const m = o as Mesh; m.geometry?.dispose(); }); this.r.dispose(); this.r.forceContextLoss(); this.canvas.remove(); }
}
