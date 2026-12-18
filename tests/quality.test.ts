import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseGrid, type GridHeader } from '../src/sim/grid.ts';
import { QualityField } from '../src/sim/quality.ts';
import { hall } from './helpers.ts';
const eye = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const make = (f: (i: number, face: number) => number, bad: number[] = []): QualityField => {
  const n = 27, d = new Uint8Array(6 * n + 4); for (let i = 0; i < n; i++) { for (let k = 0; k < 6; k++) d[6 * i + k] = 4 * f(i, k); if (!bad.includes(i)) d[6 * n + (i >> 3)] |= 1 << (i & 7); }
  return new QualityField({ kind: 'quality', origin: [0, 0, 0], voxel: 0.5, dims: [3, 3, 3], floor_db: 6 } as unknown as GridHeader, d);
};
describe('quality field', () => {
  it('interpolates, and skips invalid probes', () => {
    const out = new Float64Array(6), q = make(i => (i % 3) * 4 + 6); q.faces(0.25, 0.5, 0.5, out); expect(out[0]).toBeCloseTo(8, 5);
    const g = make(i => (i % 3 === 0 ? 60 : 10), [0, 3, 6, 9, 12, 15, 18, 21, 24]); g.faces(0.2, 0.5, 0.5, out); expect(out[3]).toBeCloseTo(10, 5); // the whole x = 0 column is invalid
    expect(q.faces(50, 0, 0, out)).toBe(false); expect(out[0]).toBe(6);
  });
  it('looks the right way', () => { // only the -z face is good
    const q = make((_, f) => (f === 5 ? 24 : 8)), ahead = q.view(0.5, 0.5, 0.5, eye, 0.4, 0.3), behind = q.view(0.5, 0.5, 0.5, [-1, 0, 0, 0, 1, 0, 0, 0, -1], 0.4, 0.3);
    expect(ahead).toBeGreaterThan(20); expect(behind).toBeLessThan(10); const wide = q.view(0.5, 0.5, 0.5, eye, 1.2, 0.9); expect(wide).toBeLessThan(ahead); // a bad region in view drags it down
  });
  it.runIf(existsSync('public/assets/quality.bin'))('covers the flyable space of the real hall', async () => {
    const b = readFileSync('public/assets/quality.bin'), g = await parseGrid(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer), q = new QualityField(g.head, g.data), w = await hall(), out = new Float64Array(6); let free = 0, hit = 0;
    expect(g.head.transform.scale).toBeCloseTo(w.head.transform.scale, 9);
    for (let k = 2; k < w.nz; k += 5) for (let j = 2; j < w.ny; j += 5) for (let i = 2; i < w.nx; i += 5) if (w.raw(i, j, k) > 0.1) { free++; const h = w.head; if (q.faces(h.origin[0] + i * h.voxel, h.origin[1] + j * h.voxel, h.origin[2] + k * h.voxel, out)) hit++; if (!out.every(v => v >= 5.99 && v < 64)) throw new Error('score out of range'); }
    expect(hit / free).toBeGreaterThan(0.99);
  });
});
