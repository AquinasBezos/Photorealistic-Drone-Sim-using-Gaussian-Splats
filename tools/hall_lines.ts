// Traces the hall as stacked outlines (like a contour map) from the collision map, for the hologram and the map in the menu.
// run: node tools/hall_lines.ts   writes public/assets/hall.json  { y: heights in cm, lines: [heightIndex, x0, z0, dx, dz, ...] } in centimetres
import { readFileSync, writeFileSync } from 'node:fs'; import { DistanceField, parseGrid } from '../src/sim/grid.ts';
const b = readFileSync(new URL('../public/assets/collision.bin', import.meta.url)), g = await parseGrid(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer), w = new DistanceField(g.head, g.data), o = g.head.origin, vox = g.head.voxel;
const STEP = 0.1, ISO = 0.04, TOL = 0.05, SHORT = 0.9, HEIGHTS = [0.3, 0.8, 1.3, 2.0, 2.7, 3.4], nx = Math.floor((w.nx - 2) * vox / STEP), nz = Math.floor((w.nz - 2) * vox / STEP); // all chosen by eye for size against detail
type P = [number, number];
function trace(y: number): P[][] {
  const at = (i: number, k: number): number => w.sample(o[0] + vox + i * STEP, y, o[2] + vox + k * STEP) - ISO, next = new Map<string, { to: string; p: P; q: P }[]>(), key = (a: number, c: number, s: number): string => `${a},${c},${s}`;
  const pos = (i: number, k: number, s: number): P => { const u = s ? at(i, k) / (at(i, k) - at(i, k + 1)) : at(i, k) / (at(i, k) - at(i + 1, k)); return s ? [i, k + u] : [i + u, k]; }; // s 0: edge along x, 1: edge along z
  for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) {
    const c = (at(i, k) > 0 ? 1 : 0) | (at(i + 1, k) > 0 ? 2 : 0) | (at(i + 1, k + 1) > 0 ? 4 : 0) | (at(i, k + 1) > 0 ? 8 : 0); if (c === 0 || c === 15) continue;
    const T: [number, number, number] = [i, k, 0], R: [number, number, number] = [i + 1, k, 1], B: [number, number, number] = [i, k + 1, 0], L: [number, number, number] = [i, k, 1];
    const seg: Record<number, [number, number, number][][]> = { 1: [[L, T]], 2: [[T, R]], 3: [[L, R]], 4: [[R, B]], 5: [[L, T], [R, B]], 6: [[T, B]], 7: [[L, B]], 8: [[B, L]], 9: [[B, T]], 10: [[T, R], [B, L]], 11: [[B, R]], 12: [[R, L]], 13: [[R, T]], 14: [[T, L]] };
    for (const [a, z] of seg[c]) { const ka = key(...a), kz = key(...z), pa = pos(...a), pz = pos(...z); (next.get(ka) ?? next.set(ka, []).get(ka)!).push({ to: kz, p: pa, q: pz }); (next.get(kz) ?? next.set(kz, []).get(kz)!).push({ to: ka, p: pz, q: pa }); }
  }
  const out: P[][] = [], used = new Set<string>();
  for (const start of next.keys()) { if (used.has(start)) continue; const line: P[] = [next.get(start)![0].p]; let cur = start; used.add(cur);
    for (;;) { const n = next.get(cur)!.find(e => !used.has(e.to)); if (!n) { const close = next.get(cur)!.find(e => e.to === start); if (close && line.length > 2) line.push(close.q); break; } used.add(n.to); line.push(n.q); cur = n.to; } out.push(line); }
  return out.map(l => l.map(([a, c]): P => [o[0] + vox + a * STEP, o[2] + vox + c * STEP]));
}
function simplify(l: P[]): P[] { // Ramer-Douglas-Peucker
  if (l.length < 3) return l; const [a, z] = [l[0], l[l.length - 1]], dx = z[0] - a[0], dz = z[1] - a[1], n = Math.hypot(dx, dz); let far = 0, at = 0;
  for (let i = 1; i < l.length - 1; i++) { const d = n > 1e-6 ? Math.abs((l[i][0] - a[0]) * dz - (l[i][1] - a[1]) * dx) / n : Math.hypot(l[i][0] - a[0], l[i][1] - a[1]); if (d > far) { far = d; at = i; } }
  return far <= TOL ? [a, z] : [...simplify(l.slice(0, at + 1)).slice(0, -1), ...simplify(l.slice(at))];
}
const lines: number[][] = []; let points = 0;
HEIGHTS.forEach((y, yi) => { for (const l of trace(y)) { let len = 0; for (let i = 1; i < l.length; i++) len += Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]); if (len < SHORT) continue; const s = simplify(l).map(p => p.map(v => Math.round(v * 100))); points += s.length; lines.push([yi, ...s.flatMap((p, i) => i ? [p[0] - s[i - 1][0], p[1] - s[i - 1][1]] : p)]); } });
const json = JSON.stringify({ y: HEIGHTS.map(y => Math.round(y * 100)), lines }); writeFileSync(new URL('../public/assets/hall.json', import.meta.url), json); console.log(`${lines.length} outlines, ${points} points, ${(json.length / 1024).toFixed(0)} kB`);
// a quick look from above
const svg = HEIGHTS.map((_, yi) => `<path fill="none" stroke="hsl(${80 + yi * 24} 90% ${35 + yi * 5}%)" stroke-width=".05" d="${lines.filter(l => l[0] === yi).map(l => { let d = `M${l[1] / 100} ${l[2] / 100}`; for (let i = 3; i < l.length; i += 2) d += `l${l[i] / 100} ${l[i + 1] / 100}`; return d; }).join('')}"/>`).join(''); writeFileSync(new URL('cache/hall.svg', import.meta.url), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-19.5 -9 56 14" width="1680" height="420" style="background:#050902">${svg}</svg>`);
