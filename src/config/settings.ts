import type { KeyValue } from '../input/profile.ts';
import { cleanName, readCode } from '../race/lobby.ts';
import { AUDIO_DEFAULT, type AudioSettings } from './audio.ts';
import { STARTS } from './flight.ts';
import { BATTERIES, THROTTLE_DEFAULT, TUNE_DEFAULT, TUNE_FORUM, type AxisPid, type BatteryId, type Rates, type ThrottleShape, type Tune } from './quad.ts';
import { VIDEO_DEFAULT, type Tier, type VideoSettings } from './video.ts';

export const AXES = ['roll', 'pitch', 'yaw'] as const; export type AxisName = typeof AXES[number];
export type TuneId = 'betaflight' | 'forum';
export const TUNES: Readonly<Record<TuneId, Tune>> = { betaflight: TUNE_DEFAULT, forum: TUNE_FORUM };
export type Gain = 'P' | 'I' | 'D' | 'F'; export const GAINS: readonly Gain[] = ['P', 'I', 'D', 'F'];
export interface OsdSettings { on: boolean; speed: boolean; altitude: boolean; crosshair: boolean; horizon: boolean; strip: boolean }
/** 60 is also what an analog link sends, and it keeps a laptop cool. */ export type FpsLimit = '60' | '120' | 'max'; export const fpsOf = (f: FpsLimit): number => (f === 'max' ? 0 : Number(f));
export interface Settings {
  start: string; battery: BatteryId; tune: TuneId;
  rates: Record<AxisName, Rates>; pid: Record<AxisName, Record<Gain, number>>; angleLimitDeg: number; /** in percent */ throttle: ThrottleShape;
  video: VideoSettings; tier: 'auto' | Tier['name']; /** most pictures per second */ fps: FpsLimit; osd: OsdSettings; audio: AudioSettings; /** multiplayer: your name, the last lobby, and whether the leaderboard is shown */ race: { name: string; code: string; board: boolean };
}

export interface Range { min: number; max: number; step: number; unit: string }
/** One list of limits for the sliders and for checking saved settings. Wider than anyone needs, narrow enough that nothing breaks. */
export const RANGES = {
  center: { min: 20, max: 400, step: 5, unit: '°/s' }, max: { min: 200, max: 1200, step: 10, unit: '°/s' }, expo: { min: 0, max: 0.9, step: 0.01, unit: '' },
  P: { min: 5, max: 120, step: 1, unit: '' }, I: { min: 0, max: 200, step: 1, unit: '' }, D: { min: 0, max: 100, step: 1, unit: '' }, F: { min: 0, max: 250, step: 1, unit: '' }, hover: { min: 30, max: 70, step: 1, unit: ' %' }, soft: { min: 0, max: 80, step: 5, unit: ' %' }, angleLimitDeg: { min: 20, max: 80, step: 1, unit: '°' },
  fovDeg: { min: 80, max: 150, step: 1, unit: '°' }, fisheye: { min: 0, max: 1, step: 0.05, unit: '' }, tiltDeg: { min: 0, max: 50, step: 1, unit: '°' }, good: { min: 8, max: 26, step: 0.5, unit: ' dB' }, bad: { min: 0, max: 16, step: 0.5, unit: ' dB' }, most: { min: 0, max: 1, step: 0.05, unit: '' }, floor: { min: 0, max: 0.3, step: 0.01, unit: '' }, percent: { min: 0, max: 100, step: 5, unit: ' %' },
} as const satisfies Record<string, Range>;

export const pidOf = (t: Tune): Settings['pid'] => Object.fromEntries(AXES.map(a => [a, { P: t[a].P, I: t[a].I, D: t[a].D, F: t[a].F }])) as Settings['pid'];
export function defaults(): Settings {
  return { start: STARTS[0].id, battery: 'lava550', tune: 'betaflight', rates: Object.fromEntries(AXES.map(a => [a, { ...TUNE_DEFAULT.rates[a] }])) as Settings['rates'], pid: pidOf(TUNE_DEFAULT), angleLimitDeg: TUNE_DEFAULT.angleLimitDeg, throttle: { hover: Math.round(THROTTLE_DEFAULT.hover * 100), soft: Math.round(THROTTLE_DEFAULT.soft * 100) }, video: { ...VIDEO_DEFAULT }, tier: 'auto', fps: '60', audio: { ...AUDIO_DEFAULT }, osd: { on: true, speed: false, altitude: false, crosshair: false, horizon: false, strip: true }, race: { name: '', code: '', board: true } };
}
export const shapeOf = (s: Settings): ThrottleShape => ({ hover: s.throttle.hover / 100, soft: s.throttle.soft / 100 });
/** The tune the flight controller gets: the chosen base with the sliders on top. D min keeps its share of D. */
export function tuneFrom(s: Settings): Tune {
  const base = TUNES[s.tune], axis = (a: AxisName): AxisPid => ({ ...s.pid[a], Dmin: base[a].D > 0 ? Math.round((base[a].Dmin * s.pid[a].D) / base[a].D) : 0 });
  return { ...base, roll: axis('roll'), pitch: axis('pitch'), yaw: axis('yaw'), rates: { roll: { ...s.rates.roll }, pitch: { ...s.rates.pitch }, yaw: { ...s.rates.yaw } }, angleLimitDeg: s.angleLimitDeg, throttle: shapeOf(s) };
}

type Loose = Record<string, unknown>; const obj = (v: unknown): Loose => (v && typeof v === 'object' && !Array.isArray(v) ? v as Loose : {});
const num = (v: unknown, r: Range, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(r.max, Math.max(r.min, v)) : d), flag = (v: unknown, d: boolean): boolean => (typeof v === 'boolean' ? v : d), pick = <T extends string>(v: unknown, all: readonly T[], d: T): T => (all.includes(v as T) ? v as T : d);
/** Turns anything into usable settings: unknown or damaged values fall back to the default one by one. */
export function cleanSettings(raw: unknown): Settings {
  const r = obj(raw), s = defaults(), v = obj(r.video), o = obj(r.osd), u = obj(r.audio);
  s.start = pick(r.start, STARTS.map(p => p.id), s.start); s.battery = pick(r.battery, Object.keys(BATTERIES) as BatteryId[], s.battery); s.tune = pick(r.tune, ['betaflight', 'forum'], s.tune); s.tier = pick(r.tier, ['auto', 'full', 'light'], s.tier); s.fps = pick(r.fps, ['60', '120', 'max'], s.fps); s.audio.on = flag(u.on, true); for (const k of ['volume', 'motors', 'hiss'] as const) s.audio[k] = num(u[k], RANGES.percent, s.audio[k]); s.pid = pidOf(TUNES[s.tune]);
  for (const a of AXES) { const ra = obj(obj(r.rates)[a]), pa = obj(obj(r.pid)[a]), t = s.rates[a]; t.center = num(ra.center, RANGES.center, t.center); t.max = Math.max(t.center, num(ra.max, RANGES.max, t.max)); t.expo = num(ra.expo, RANGES.expo, t.expo); for (const g of GAINS) s.pid[a][g] = num(pa[g], RANGES[g], s.pid[a][g]); }
  s.angleLimitDeg = num(r.angleLimitDeg, RANGES.angleLimitDeg, s.angleLimitDeg); const th = obj(r.throttle); for (const k of ['hover', 'soft'] as const) s.throttle[k] = num(th[k], RANGES[k], s.throttle[k]);
  for (const k of ['fovDeg', 'fisheye', 'tiltDeg', 'good', 'bad', 'most', 'floor'] as const) s.video[k] = num(v[k], RANGES[k], s.video[k]); if (s.video.bad > s.video.good - 1) s.video.bad = s.video.good - 1; s.video.noise = flag(v.noise, true); s.video.link = pick(v.link, ['analog', 'digital'], s.video.link); // a fixed strength is for tuning only and is never kept
  for (const k of Object.keys(s.osd) as (keyof OsdSettings)[]) s.osd[k] = flag(o[k], s.osd[k]); const m = obj(r.race); s.race = { name: typeof m.name === 'string' ? cleanName(m.name) : '', code: typeof m.code === 'string' ? readCode(m.code) : '', board: flag(m.board, true) }; return s;
}

const KEY = 'whoop.settings.v1';
/** One settings object for the whole page. Change it in place, then save. */
export class SettingsStore {
  readonly now: Settings; private readonly kv: KeyValue | null; /** false when the browser refuses to store anything */ persistent = true;
  constructor(kv: KeyValue | null) { this.kv = kv; let raw: unknown = null; try { raw = JSON.parse(kv?.getItem(KEY) ?? 'null'); } catch { /* damaged: start from the defaults */ } this.now = cleanSettings(raw); }
  save(): void { try { if (!this.kv) throw new Error('no storage'); this.kv.setItem(KEY, JSON.stringify(this.now)); this.persistent = true; } catch { this.persistent = false; } }
}
