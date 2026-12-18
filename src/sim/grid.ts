/** Binary grids written by tools/solidify.py and tools/bake_quality.py: gzip( "WSIM" | u32 header length | JSON | payload ). */
export interface SceneTransform { R: number[][]; t: number[]; scale: number; scale_is_placeholder: boolean; scale_source: string }
export interface GridHeader {
  kind: string;
  /** world position of sample (0,0,0), metres */
  origin: [number, number, number];
  voxel: number;
  /** nx, ny, nz; x runs fastest */
  dims: [number, number, number];
  metres_per_step: number | null;
  spawn: [number, number, number];
  transform: SceneTransform;
  [k: string]: unknown;
}
export interface RawGrid { head: GridHeader; data: Uint8Array }

export async function parseGrid(buf: ArrayBuffer): Promise<RawGrid> {
  let b = new Uint8Array(buf);
  if (b[0] === 0x1f && b[1] === 0x8b) // some servers already undo the gzip layer
    b = new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  if (String.fromCharCode(b[0], b[1], b[2], b[3]) !== 'WSIM') throw new Error('not a WSIM grid file');
  const n = new DataView(b.buffer, b.byteOffset).getUint32(4, true);
  return { head: JSON.parse(new TextDecoder().decode(b.subarray(8, 8 + n))), data: b.subarray(8 + n) };
}
export async function loadGrid(url: string): Promise<RawGrid> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return parseGrid(await r.arrayBuffer());
}

/** Signed distance to the nearest solid, metres (positive in free space), capped at +-0.5 m. */
export class DistanceField {
  readonly nx: number; readonly ny: number; readonly nz: number;
  private readonly v: Int8Array; private readonly k: number; private readonly inv: number;
  readonly head: GridHeader;
  constructor(head: GridHeader, data: Uint8Array) {
    this.head = head; [this.nx, this.ny, this.nz] = head.dims;
    if (data.length !== this.nx * this.ny * this.nz) throw new Error('distance field has the wrong size');
    this.v = new Int8Array(data.buffer, data.byteOffset, data.length);
    this.k = head.metres_per_step!; this.inv = 1 / head.voxel;
  }
  raw(i: number, j: number, k: number): number { return this.v[(k * this.ny + j) * this.nx + i] * this.k; }
  /** Trilinear sample. Writes the unit outward normal into n when given. Outside the grid counts as solid. */
  sample(x: number, y: number, z: number, n?: Float64Array | number[]): number {
    const o = this.head.origin, fx = (x - o[0]) * this.inv, fy = (y - o[1]) * this.inv, fz = (z - o[2]) * this.inv;
    const i = Math.floor(fx), j = Math.floor(fy), k = Math.floor(fz);
    if (!(i >= 0 && j >= 0 && k >= 0 && i < this.nx - 1 && j < this.ny - 1 && k < this.nz - 1)) { // also catches NaN
      if (n) { // point back towards the middle of the grid
        const c = [o[0] + this.nx * this.head.voxel / 2 - x, o[1] + this.ny * this.head.voxel / 2 - y, o[2] + this.nz * this.head.voxel / 2 - z], l = Math.hypot(c[0], c[1], c[2]) || 1;
        n[0] = c[0] / l; n[1] = c[1] / l; n[2] = c[2] / l;
      }
      return -0.5;
    }
    const a = fx - i, b = fy - j, c = fz - k, v = this.v, p = (k * this.ny + j) * this.nx + i, q = p + this.nx, r = p + this.nx * this.ny, s = r + this.nx;
    const v000 = v[p], v100 = v[p + 1], v010 = v[q], v110 = v[q + 1], v001 = v[r], v101 = v[r + 1], v011 = v[s], v111 = v[s + 1];
    const x00 = v000 + (v100 - v000) * a, x10 = v010 + (v110 - v010) * a, x01 = v001 + (v101 - v001) * a, x11 = v011 + (v111 - v011) * a;
    const y0 = x00 + (x10 - x00) * b, y1 = x01 + (x11 - x01) * b;
    if (n) {
      const gx = ((v100 - v000) * (1 - b) + (v110 - v010) * b) * (1 - c) + ((v101 - v001) * (1 - b) + (v111 - v011) * b) * c;
      const gy = (x10 - x00) * (1 - c) + (x11 - x01) * c, gz = y1 - y0, l = Math.hypot(gx, gy, gz);
      if (l > 1e-9) { n[0] = gx / l; n[1] = gy / l; n[2] = gz / l; } else { n[0] = 0; n[1] = 1; n[2] = 0; }
    }
    return (y0 + (y1 - y0) * c) * this.k;
  }
}
