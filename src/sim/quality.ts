import type { GridHeader } from './grid.ts';
import { clamp } from './filters.ts';

/** View-quality field baked by tools/bake_quality.py: a score in dB per probe and cube face (+x -x +y -y +z -z), stored in 0.25 dB steps. */
export class QualityField {
  readonly head: GridHeader; readonly nx: number; readonly ny: number; readonly nz: number; readonly floor: number; private readonly q: Uint8Array; private readonly ok: Uint8Array; private readonly inv: number;
  constructor(head: GridHeader, data: Uint8Array) {
    this.head = head; [this.nx, this.ny, this.nz] = head.dims; const n = this.nx * this.ny * this.nz; if (data.length !== 6 * n + Math.ceil(n / 8)) throw new Error('quality field has the wrong size');
    this.q = data.subarray(0, 6 * n); this.ok = data.subarray(6 * n); this.inv = 1 / head.voxel; this.floor = head.floor_db as number;
  }
  valid(i: number, j: number, k: number): boolean { if (i < 0 || j < 0 || k < 0 || i >= this.nx || j >= this.ny || k >= this.nz) return false; const p = (k * this.ny + j) * this.nx + i; return (this.ok[p >> 3] >> (p & 7) & 1) === 1; }
  raw(i: number, j: number, k: number, face: number): number { return this.q[6 * ((k * this.ny + j) * this.nx + i) + face] * 0.25; }
  /** Trilinear blend of the six faces at a point, skipping invalid probes. Returns false, with the floor value, when no probe is near. */
  faces(x: number, y: number, z: number, out: Float64Array): boolean {
    const o = this.head.origin, fx = (x - o[0]) * this.inv, fy = (y - o[1]) * this.inv, fz = (z - o[2]) * this.inv, i = Math.floor(fx), j = Math.floor(fy), k = Math.floor(fz); let sum = 0; out.fill(0);
    for (let c = 0; c < 8; c++) {
      const a = c & 1, b = c >> 1 & 1, d = c >> 2; if (!this.valid(i + a, j + b, k + d)) continue;
      const w = (a ? fx - i : 1 - fx + i) * (b ? fy - j : 1 - fy + j) * (d ? fz - k : 1 - fz + k); sum += w; for (let f = 0; f < 6; f++) out[f] += w * this.raw(i + a, j + b, k + d, f);
    }
    if (sum < 1e-6) { out.fill(this.floor); return false; } for (let f = 0; f < 6; f++) out[f] /= sum; return true;
  }
  private readonly buf = new Float64Array(6);
  /** Quality of a whole view: the centre ray and eight rays towards the edges, combined so that one bad region still counts. `R` is the camera's row-major rotation (looks along -z). */
  view(x: number, y: number, z: number, R: ArrayLike<number>, halfX: number, halfY: number, soft = 3, power = 3): number {
    const F = this.buf; this.faces(x, y, z, F); let acc = 0, tot = 0; const tx = Math.tan(clamp(halfX, 0.1, 1.2)) * 0.7, ty = Math.tan(clamp(halfY, 0.1, 1.2)) * 0.7;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const cx = a * tx, cy = b * ty, l = Math.hypot(cx, cy, 1), d = [(R[0] * cx + R[1] * cy - R[2]) / l, (R[3] * cx + R[4] * cy - R[5]) / l, (R[6] * cx + R[7] * cy - R[8]) / l]; let q = 0, s = 0;
      for (let f = 0; f < 3; f++) { const w = Math.abs(d[f]) ** power; q += w * F[2 * f + (d[f] < 0 ? 1 : 0)]; s += w; }
      const w = a === 0 && b === 0 ? 4 : a === 0 || b === 0 ? 1 : 0.5; acc += w * Math.exp(-q / s / soft); tot += w;
    }
    return -soft * Math.log(acc / tot);
  }
}
