import type { World } from '../sim/drone.ts';
import { axes, GATE, square, type Axes, type Gate } from './track.ts';

const FAR = 0.5; // the hall's own distances stop there too
/** The hall with solid gates in it. */
export class GateWorld implements World {
  private readonly hall: World; private readonly gates: { g: Gate; a: Axes; reach2: number }[];
  constructor(hall: World, gates: readonly Gate[]) { this.hall = hall; this.gates = gates.map(g => ({ g, a: axes(g), reach2: (GATE.outer * Math.SQRT2 * g.size + FAR) ** 2 })); }
  sample(x: number, y: number, z: number, n?: Float64Array | number[]): number {
    let d = this.hall.sample(x, y, z, n);
    for (const { g, a, reach2 } of this.gates) {
      const dx = x - g.x, dy = y - g.y, dz = z - g.z; if (dx * dx + dy * dy + dz * dz > reach2) continue;
      const { right: r, up: p, ahead: f } = a, k = g.size, u = dx * r[0] + dy * r[1] + dz * r[2], v = dx * p[0] + dy * p[1] + dz * p[2], w = dx * f[0] + dy * f[1] + dz * f[2];
      const out = square(u, v, GATE.outer * k, GATE.outerR * k), hole = -square(u, v, GATE.inner * k, GATE.innerR * k), ring = Math.max(out, hole), side = Math.abs(w) - GATE.thick / 2; // ring: distance to the band in its own plane
      const e = Math.hypot(Math.max(ring, 0), Math.max(side, 0)) + Math.min(Math.max(ring, side), 0); if (e >= d) continue; d = e; if (!n) continue;
      // which way is out: within the plane (away from the outer edge, or into the opening), across it, or both
      const inner = hole > out, R = (inner ? GATE.innerR : GATE.outerR) * k, H = (inner ? GATE.inner : GATE.outer) * k, qx = Math.abs(u) - H + R, qy = Math.abs(v) - H + R; let gu = 0, gv = 0;
      if (qx > 0 && qy > 0) { const l = Math.hypot(qx, qy) || 1; gu = qx / l; gv = qy / l; } else if (qx > qy) gu = 1; else gv = 1; const s = inner ? -1 : 1; gu *= s * Math.sign(u || 1); gv *= s * Math.sign(v || 1);
      let kr = Math.max(ring, 0), kw = Math.max(side, 0); if (kr === 0 && kw === 0) { if (ring > side) kr = 1; else kw = 1; } const l = Math.hypot(kr, kw); kr /= l; kw = (kw / l) * Math.sign(w || 1);
      for (let i = 0; i < 3; i++) n[i] = kr * (gu * r[i] + gv * p[i]) + kw * f[i];
    }
    return d;
  }
}
