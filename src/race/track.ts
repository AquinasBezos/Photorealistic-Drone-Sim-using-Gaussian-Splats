import type { World } from '../sim/drone.ts';

/** A soft square race gate: 850 mm outside, 600 mm inside, as in the reference picture. The corner radii and the thickness are ESTIMATE, by eye. All metres, at size 1. */
export const GATE = { outer: 0.425, inner: 0.3, outerR: 0.25, innerR: 0.125, thick: 0.016 } as const;
/** x, y, z: middle of the opening, metres. `yaw` as for a start pad: 0 means the drone flies through along -z, 270 along +x. `tilt`: 90 is flown straight up through, -90 straight down. */
export interface Gate { id: number; x: number; y: number; z: number; yaw: number; tilt: number; size: number }
/** One pass through a gate. A gate may be used more than once, either way round. */
export interface Stop { gate: number; back: boolean }
export interface Track { name: string; /** true: laps, timed from gate 1 to gate 1. false: one run, first gate to last */ loop: boolean; start: { x: number; z: number; yaw: number }; gates: Gate[]; route: Stop[] }

export const LIMITS = { gates: 40, stops: 80, size: [0.6, 2.5], x: [-30, 45], y: [0.1, 12], z: [-15, 12] } as const;
type V3 = [number, number, number];
export interface Axes { right: V3; up: V3; ahead: V3 }
/** The same as three.js Euler(tilt, yaw, 0, 'YXZ') looking along -z. */
export function axes(g: Gate): Axes {
  const a = (g.yaw * Math.PI) / 180, t = (g.tilt * Math.PI) / 180, sa = Math.sin(a), ca = Math.cos(a), st = Math.sin(t), ct = Math.cos(t);
  return { right: [ca, 0, -sa], up: [sa * st, ct, ca * st], ahead: [-sa * ct, st, -ca * ct] };
}
/** Distance to the edge of a rounded square of half width `half`, negative inside. */
export function square(u: number, v: number, half: number, r: number): number { const x = Math.abs(u) - half + r, y = Math.abs(v) - half + r; return Math.min(Math.max(x, y), 0) + Math.hypot(Math.max(x, 0), Math.max(y, 0)) - r; }

type Loose = Record<string, unknown>; const obj = (v: unknown): Loose => (v && typeof v === 'object' && !Array.isArray(v) ? v as Loose : {}), list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const num = (v: unknown, lo: number, hi: number, d: number, digits = 3): number => (typeof v === 'number' && Number.isFinite(v) ? Number(Math.min(hi, Math.max(lo, v)).toFixed(digits)) : d), turn = (v: unknown): number => { const n = num(v, -1e6, 1e6, 0, 1); return ((n % 360) + 360) % 360; };
export const emptyTrack = (): Track => ({ name: 'New track', loop: true, start: { x: -5.5, z: -1, yaw: 270 }, gates: [], route: [] });
/** Turns anything into a usable track. Passes through gates that do not exist are dropped. */
export function cleanTrack(raw: unknown): Track {
  const r = obj(raw), s = obj(r.start), e = emptyTrack(), seen = new Set<number>(), gates: Gate[] = [];
  for (const o of list(r.gates).slice(0, LIMITS.gates).map(obj)) { const id = num(o.id, 1, 9999, 0, 0); if (!id || seen.has(id)) continue; seen.add(id); gates.push({ id, x: num(o.x, ...LIMITS.x, 0), y: num(o.y, ...LIMITS.y, 1), z: num(o.z, ...LIMITS.z, 0), yaw: turn(o.yaw), tilt: num(o.tilt, -90, 90, 0, 1), size: num(o.size, ...LIMITS.size, 1, 2) }); }
  const route = list(r.route).map(obj).map(o => ({ gate: Number(o.gate), back: o.back === true })).filter(o => seen.has(o.gate)).slice(0, LIMITS.stops);
  return { name: (typeof r.name === 'string' ? r.name.trim().slice(0, 40) : '') || e.name, loop: r.loop !== false, start: { x: num(s.x, ...LIMITS.x, e.start.x), z: num(s.z, ...LIMITS.z, e.start.z), yaw: s.yaw === undefined ? e.start.yaw : turn(s.yaw) }, gates, route };
}
/** Short code for the layout. Two people can only compare times when this matches; the name does not count. */
export function trackKey(t: Track): string { let a = 0x811c9dc5; for (const c of JSON.stringify([t.loop, t.start, t.gates, t.route])) { a ^= c.charCodeAt(0); a = Math.imul(a, 0x01000193); } return (a >>> 0).toString(16).padStart(8, '0'); }
export const raceable = (t: Track): boolean => t.route.length >= 2;

/** Height of the floor (or whatever is underneath), looking down from `from`. */
export function floorAt(w: World, x: number, z: number, from = 1.2): number { let y = from; while (y > 0 && w.sample(x, y, z) > 0.02) y -= 0.01; return y; }
/** What is wrong with a gate where it stands: the frame inside something, or the way through it blocked. Empty when it is fine. */
export function gateFaults(w: World, g: Gate): string[] {
  const { right: r, up: u, ahead: f } = axes(g), at = (a: number, b: number, c: number): number => w.sample(g.x + r[0] * a + u[0] * b + f[0] * c, g.y + r[1] * a + u[1] * b + f[1] * c, g.z + r[2] * a + u[2] * b + f[2] * c), out: string[] = [], mid = (GATE.outer + GATE.inner) / 2 * g.size;
  let frame = 0; for (let i = 0; i < 48; i++) { const a = (i / 48) * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a), k = mid / Math.max(Math.abs(c), Math.abs(s)) * (1 - 0.12 * Math.min(1, 2 * Math.abs(c * s))); if (at(c * k, s * k, 0) < 0.005) frame++; }
  if (frame > 2) out.push('frame is inside something'); let shut = 0, n = 0; const span = GATE.inner * g.size * 0.6; for (const c of [-0.5, -0.25, 0, 0.25, 0.5]) for (const a of [-span, 0, span]) for (const b of [-span, 0, span]) { n++; if (at(a, b, c) < 0.05) shut++; }
  if (shut > n * 0.12) out.push('way through is blocked'); return out;
}
