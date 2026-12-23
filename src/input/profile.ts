import { clamp } from '../sim/filters.ts';
import type { FlightMode, Mode, Sticks } from '../sim/fc.ts';

/** A snapshot of one game controller. Bind by index: radios report no standard layout. */
export interface RawPad { id: string; axes: readonly number[]; buttons: readonly boolean[] }
export type Control = 'throttle' | 'yaw' | 'pitch' | 'roll';
export const CONTROLS: readonly Control[] = ['throttle', 'yaw', 'pitch', 'roll'];
export interface AxisMap { index: number; min: number; max: number; center: number; invert: boolean }
/** One axis, or a group of buttons whose value is the lowest pressed index (-1 when none is). */
export type Source = { kind: 'axis'; index: number } | { kind: 'buttons'; indices: number[] };
/** momentary: a push button, so each press flips the state */
export interface SwitchMap { source: Source; off: number; on: number; momentary: boolean }
export type ModeChoice = Mode | 'unused';
export interface ModeMap { source: Source; positions: { value: number; mode: ModeChoice }[]; momentary: boolean }
export interface Profile {
  v: 1; uid: string; padId: string; name: string; axes: Record<Control, AxisMap>; arm: SwitchMap | null; mode: ModeMap | null; reset: SwitchMap | null;
  /** used when there is no mode switch */ fixedMode: FlightMode; deadband: number; expo: number; stickMode: StickMode;
}
export type StickMode = 1 | 2 | 3 | 4;
/** What each gimbal does: [left vertical, left horizontal, right vertical, right horizontal] */
export const STICK_LAYOUT: Record<StickMode, [Control, Control, Control, Control]> = { 1: ['pitch', 'yaw', 'throttle', 'roll'], 2: ['throttle', 'yaw', 'pitch', 'roll'], 3: ['pitch', 'roll', 'throttle', 'yaw'], 4: ['throttle', 'roll', 'pitch', 'yaw'] };

/** An axis that reads beyond 1 is a hat switch at rest (Chrome keeps that value on purpose). */
export const isHat = (v: number): boolean => Math.abs(v) > 1.05;
export const readSource = (s: Source, p: RawPad): number => { if (s.kind === 'axis') return p.axes[s.index] ?? 0; for (const i of [...s.indices].sort((a, b) => a - b)) if (p.buttons[i]) return i; return -1; };
export const sameSource = (a: Source, b: Source): boolean => a.kind === 'axis' ? b.kind === 'axis' && a.index === b.index : b.kind === 'buttons' && a.indices.some(i => b.indices.includes(i));
export const sourceName = (s: Source): string => s.kind === 'axis' ? `channel ${s.index + 1}` : `button ${s.indices.map(i => i + 1).join(', ')}`;

const SLOP = 0.01; // full stick counts as reached 1 % early, so a worn gimbal still gets there
/** -1..1 for a centred stick */
export function centred(a: AxisMap, v: number): number { const up = Math.max(a.max - a.center, 0.05), dn = Math.max(a.center - a.min, 0.05), x = clamp((v >= a.center ? (v - a.center) / up : (v - a.center) / dn) * (1 + SLOP), -1, 1); return a.invert ? -x : x; }
/** 0..1 for the throttle */
export function throttle(a: AxisMap, v: number): number { const x = clamp(((v - a.min) / Math.max(a.max - a.min, 0.05)) * (1 + 2 * SLOP) - SLOP, 0, 1); return a.invert ? 1 - x : x; }
/** deadband, rescaled so there is no step at its edge, then extra expo */
export function shape(x: number, deadband: number, expo: number): number { const a = Math.max(0, Math.abs(x) - deadband) / (1 - deadband); return Math.sign(x) * (a * (1 - expo) + a ** 3 * expo); }
export function sticksFrom(p: Pick<Profile, 'axes' | 'deadband' | 'expo'>, pad: RawPad): Sticks {
  const at = (c: Control): number => { const v = pad.axes[p.axes[c].index]; return Number.isFinite(v) ? v : p.axes[c].center; }, s = (c: Control): number => shape(centred(p.axes[c], at(c)), p.deadband, p.expo);
  return { roll: s('roll'), pitch: s('pitch'), yaw: s('yaw'), throttle: throttle(p.axes.throttle, at('throttle')) };
}

export interface Controls { sticks: Sticks; /** null: no arm switch, use the key or button */ arm: boolean | null; mode: Mode; /** true for one read */ reset: boolean }
/** Turns raw snapshots into controls. Remembers push-button states between reads. */
export class ControlReader {
  readonly profile: Profile; private armHeld = false; private armOn = false; private modeHeld = false; private modeIdx = 0; private resetWas = true; private last: Mode;
  constructor(p: Profile) { this.profile = p; this.last = p.mode?.positions.find(x => x.mode !== 'unused')?.mode as Mode ?? p.fixedMode; }
  private active(s: SwitchMap, pad: RawPad): boolean { const v = readSource(s.source, pad); return Math.abs(v - s.on) < Math.abs(v - s.off); }
  read(pad: RawPad): Controls {
    const p = this.profile; let arm: boolean | null = null, reset = false;
    if (p.arm) { const a = this.active(p.arm, pad); if (p.arm.momentary) { if (a && !this.armHeld) this.armOn = !this.armOn; this.armHeld = a; arm = this.armOn; } else arm = a; }
    if (p.mode && p.mode.positions.length > 0) {
      const P = p.mode.positions, v = readSource(p.mode.source, pad);
      if (p.mode.momentary) { const held = v !== P[0].value; if (held && !this.modeHeld) this.modeIdx = (this.modeIdx + 1) % P.length; this.modeHeld = held; }
      else { let d = Infinity; P.forEach((q, i) => { const e = Math.abs(q.value - v); if (e < d) { d = e; this.modeIdx = i; } }); }
      const m = P[this.modeIdx].mode; if (m !== 'unused') this.last = m;
    } else this.last = p.fixedMode;
    if (p.reset) { const r = this.active(p.reset, pad); reset = r && !this.resetWas; this.resetWas = r; }
    return { sticks: sticksFrom(p, pad), arm, mode: this.last, reset };
  }
  /** Forget a push-button arm, for example after a crash. */
  forceDisarm(): void { this.armOn = false; }
}

// ---- checking imported files: nothing from outside is trusted ----
const num = (v: unknown, lo: number, hi: number, what: string): number => { if (typeof v !== 'number' || !Number.isFinite(v) || v < lo || v > hi) throw new Error(`${what} is missing or out of range`); return v; };
const int = (v: unknown, lo: number, hi: number, what: string): number => { const n = num(v, lo, hi, what); if (!Number.isInteger(n)) throw new Error(`${what} must be a whole number`); return n; };
const rec = (v: unknown, what: string): Record<string, unknown> => { if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new Error(`${what} is missing`); return v as Record<string, unknown>; };
const text = (v: unknown, what: string, max: number): string => { if (typeof v !== 'string' || v.trim() === '') throw new Error(`${what} is missing`); return v.slice(0, max); };
const source = (v: unknown, what: string): Source => { const s = rec(v, what); if (s.kind === 'axis') return { kind: 'axis', index: int(s.index, 0, 63, what) }; if (s.kind === 'buttons' && Array.isArray(s.indices) && s.indices.length > 0 && s.indices.length <= 16) return { kind: 'buttons', indices: s.indices.map(i => int(i, 0, 127, what)) }; throw new Error(`${what} is not valid`); };
const sw = (v: unknown, what: string): SwitchMap | null => { if (v === null || v === undefined) return null; const s = rec(v, what); return { source: source(s.source, what), off: num(s.off, -2, 128, what), on: num(s.on, -2, 128, what), momentary: s.momentary === true }; };
/** Builds a clean profile from untrusted JSON, or throws with a readable reason. */
export function parseProfile(raw: unknown): Profile {
  const p = rec(raw, 'The profile'); if (p.v !== 1) throw new Error('This file is not a radio profile from this simulator'); const ax = rec(p.axes, 'The stick list'), axes = {} as Record<Control, AxisMap>;
  for (const c of CONTROLS) { const a = rec(ax[c], `The ${c} stick`), min = num(a.min, -2, 2, `${c} minimum`), max = num(a.max, -2, 2, `${c} maximum`); if (max - min < 0.1) throw new Error(`The ${c} range is too small`); axes[c] = { index: int(a.index, 0, 63, `${c} channel`), min, max, center: num(a.center, min, max, `${c} centre`), invert: a.invert === true }; }
  if (new Set(CONTROLS.map(c => axes[c].index)).size < 4) throw new Error('Two sticks share one channel');
  let mode: ModeMap | null = null;
  if (p.mode !== null && p.mode !== undefined) { const m = rec(p.mode, 'The mode switch'); if (!Array.isArray(m.positions) || m.positions.length < 1 || m.positions.length > 8) throw new Error('The mode switch has no positions'); mode = { source: source(m.source, 'The mode switch'), momentary: m.momentary === true, positions: m.positions.map(q => { const r = rec(q, 'A mode position'); return { value: num(r.value, -2, 128, 'A mode position'), mode: r.mode === 'acro' || r.mode === 'angle' || r.mode === 'turtle' ? r.mode : 'unused' }; }) }; }
  return { v: 1, uid: typeof p.uid === 'string' && /^[\w-]{4,40}$/.test(p.uid) ? p.uid : newUid(), padId: text(p.padId, 'The radio name', 200), name: text(p.name, 'The profile name', 40), axes, arm: sw(p.arm, 'The arm switch'), mode, reset: sw(p.reset, 'The reset switch'), fixedMode: p.fixedMode === 'acro' ? 'acro' : 'angle', deadband: num(p.deadband, 0, 0.2, 'Deadband'), expo: num(p.expo, 0, 1, 'Expo'), stickMode: ([1, 2, 3, 4] as const).find(m => m === p.stickMode) ?? 2 };
}
export const newUid = (): string => Array.from(crypto.getRandomValues(new Uint8Array(8)), b => b.toString(16).padStart(2, '0')).join('');

/** Short readable name from a browser's controller id. Chrome: "Name (Vendor: 1209 Product: 4f54)". Firefox: "1209-4f54-Name". */
export const padName = (id: string): string => (id.replace(/\s*\((?:STANDARD GAMEPAD )?Vendor:.*\)\s*$/i, '').replace(/^[0-9a-f]{1,4}-[0-9a-f]{1,4}-/i, '').trim() || 'Unnamed controller').slice(0, 60);

// ---- saved profiles ----
const KEY = 'whoop.radio.v1';
export interface Saved { profiles: Profile[]; /** controller id -> profile uid */ active: Record<string, string> }
export interface KeyValue { getItem(k: string): string | null; setItem(k: string, v: string): void }
export class ProfileStore {
  private data: Saved = { profiles: [], active: {} }; private readonly kv: KeyValue | null; /** false when the browser refuses to store anything */ persistent = true;
  constructor(kv: KeyValue | null) { this.kv = kv; this.load(); }
  private load(): void { try { const r = JSON.parse(this.kv?.getItem(KEY) ?? 'null') as Saved | null; if (!r) return; for (const p of Array.isArray(r.profiles) ? r.profiles : []) try { this.data.profiles.push(parseProfile(p)); } catch { /* skip a damaged entry, keep the rest */ } for (const [k, v] of Object.entries(r.active ?? {})) if (this.data.profiles.some(p => p.uid === v)) this.data.active[k] = v; } catch { /* unreadable storage: start empty */ } }
  private write(): void { try { if (!this.kv) throw new Error('no storage'); this.kv.setItem(KEY, JSON.stringify(this.data)); this.persistent = true; } catch { this.persistent = false; } }
  all(): readonly Profile[] { return this.data.profiles; }
  forPad(id: string): Profile[] { return this.data.profiles.filter(p => p.padId === id); }
  active(id: string): Profile | null { const own = this.forPad(id); return own.find(p => p.uid === this.data.active[id]) ?? own[0] ?? null; }
  save(p: Profile): void { const i = this.data.profiles.findIndex(q => q.uid === p.uid); if (i >= 0) this.data.profiles[i] = p; else this.data.profiles.push(p); this.data.active[p.padId] = p.uid; this.write(); }
  use(p: Profile): void { this.data.active[p.padId] = p.uid; this.write(); }
  remove(uid: string): void { this.data.profiles = this.data.profiles.filter(p => p.uid !== uid); for (const k of Object.keys(this.data.active)) if (this.data.active[k] === uid) delete this.data.active[k]; this.write(); }
  import(json: string): Profile { let raw: unknown; try { raw = JSON.parse(json); } catch { throw new Error('This file is not valid JSON'); } const p = parseProfile(raw); if (this.data.profiles.some(q => q.uid === p.uid)) p.uid = newUid(); this.save(p); return p; }
}
