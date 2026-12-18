import { CONTROLS, isHat, readSource, sameSource, type AxisMap, type Control, type RawPad, type Source, type SwitchMap } from './profile.ts';

/** Finds which control is being moved. No DOM here, so tests can drive it with simulated radios. Thresholds were chosen by hand and tried on those. */
const MOVED = 0.5, FULL = 0.8, RIVAL = 0.6;
export interface SweepState {
  kind: 'waiting' | 'moving' | 'short' | 'done'; index: number; min: number; max: number; /** 0..1 */ progress: number;
  /** set after a mistake; detection has already started again */ problem: null | { type: 'taken'; index: number; by: Control } | { type: 'two'; a: number; b: number };
}
/** "Move only this control fully, both ways, twice." */
export class SweepDetector {
  private lo: number[] = []; private hi: number[] = []; private end: number[] = []; private highs: number[] = []; private lows: number[] = []; private readonly hats = new Set<number>(); private readonly taken: ReadonlyMap<number, Control>; private problem: SweepState['problem'] = null;
  constructor(taken: ReadonlyMap<number, Control>) { this.taken = taken; }
  restart(): void { this.lo = []; this.hi = []; this.end = []; this.highs = []; this.lows = []; }
  feed(axes: readonly number[]): SweepState {
    if (this.lo.length !== axes.length) { this.restart(); this.lo = [...axes]; this.hi = [...axes]; this.end = axes.map(() => 0); this.highs = axes.map(() => 0); this.lows = axes.map(() => 0); }
    let best = -1, rival = -1; const range = (i: number): number => this.hi[i] - this.lo[i];
    axes.forEach((v, i) => {
      if (isHat(v)) this.hats.add(i); if (this.hats.has(i) || !Number.isFinite(v)) return; this.lo[i] = Math.min(this.lo[i], v); this.hi[i] = Math.max(this.hi[i], v); const r = range(i);
      if (r >= MOVED) { if (v > this.hi[i] - 0.15 * r && this.end[i] !== 1) { this.end[i] = 1; this.highs[i]++; } else if (v < this.lo[i] + 0.15 * r && this.end[i] !== -1) { this.end[i] = -1; this.lows[i]++; } }
      if (best < 0 || r > range(best)) { rival = best; best = i; } else if (rival < 0 || r > range(rival)) rival = i;
    });
    const none: SweepState = { kind: 'waiting', index: -1, min: 0, max: 0, progress: 0, problem: this.problem }; if (best < 0 || range(best) < 0.15) return none;
    const ends = Math.min(this.highs[best], 2) + Math.min(this.lows[best], 2), st: SweepState = { kind: 'moving', index: best, min: this.lo[best], max: this.hi[best], progress: ends / 4, problem: this.problem };
    if (ends < 2) return st; // wait for one full stroke before judging
    const by = this.taken.get(best); if (by) { this.problem = { type: 'taken', index: best, by }; this.restart(); return { ...none, problem: this.problem }; }
    if (ends < 4) { if (ends >= 2) { if (range(best) >= FULL) this.problem = null; st.problem = this.problem; } return st; }
    if (range(best) < FULL) return { ...st, kind: 'short' };
    if (rival >= 0 && !this.taken.has(rival) && range(rival) > RIVAL * range(best) && Math.min(this.highs[rival], this.lows[rival]) >= 1) { this.problem = { type: 'two', a: best, b: rival }; this.restart(); return { ...none, problem: this.problem }; }
    this.problem = null; return { ...st, kind: 'done', problem: null };
  }
}
/** "Push it this way and hold." Gives +1 or -1 once the stick stays well off its rest position. The stick must come back to rest first: a sweep ends at one of its ends, which is not an answer. */
export class HoldDetector {
  private readonly rest: number; private readonly min: number; private readonly max: number; private since = -1; private side = 0; held = 0; /** the stick has been back at rest */ ready = false;
  constructor(rest: number, min: number, max: number) { this.rest = rest; this.min = min; this.max = max; }
  feed(v: number, now: number, needMs = 600): number {
    if (!this.ready) { if (Math.abs(v - this.rest) > 0.12 * (this.max - this.min)) return 0; this.ready = true; }
    const d = v - this.rest, far = d > 0 ? this.max - this.rest : this.rest - this.min, s = far >= 0.3 && Math.abs(d) >= 0.6 * far ? Math.sign(d) : 0;
    if (s === 0 || s !== this.side) { this.side = s; this.since = now; this.held = 0; return 0; } this.held = Math.min(1, (now - this.since) / needMs); return this.held >= 1 ? s : 0;
  }
}
/** Average of a short still period, for the "leave everything centred" step. */
export class RestRecorder {
  private readonly rows: { t: number; a: number[] }[] = [];
  feed(axes: readonly number[], now: number): { still: boolean; rest: number[]; moving: number } {
    this.rows.push({ t: now, a: [...axes] }); while (this.rows.length > 2 && now - this.rows[0].t > 500) this.rows.shift(); let moving = -1, most = 0.03; const rest = axes.map((_, i) => { let lo = Infinity, hi = -Infinity, s = 0; for (const r of this.rows) { const v = r.a[i] ?? 0; lo = Math.min(lo, v); hi = Math.max(hi, v); s += v; } if (hi - lo > most) { most = hi - lo; moving = i; } return s / this.rows.length; });
    return { still: moving < 0 && now - this.rows[0].t >= 400, rest, moving };
  }
}
export interface SwitchState { source: Source | null; value: number; /** distinct resting positions seen, in the order seen */ positions: number[]; momentary: boolean; problem: string | null }
/** Finds a switch: the first unused channel that jumps, or button that changes, then every position it rests in. */
export class SwitchDetector {
  private readonly base: { axes: number[]; buttons: boolean[] }; private readonly sticks: ReadonlyMap<number, Control>; private readonly used: readonly { name: string; source: Source }[]; private readonly stable: { v: number; t: number }[] = [];
  private src: Source | null = null; private positions: number[] = []; private cand = { v: NaN, t: 0 }; private left = -1; private momentary = false; private problem: string | null = null; private problemAt = 0;
  constructor(base: RawPad, sticks: ReadonlyMap<number, Control>, used: readonly { name: string; source: Source }[]) { this.base = { axes: [...base.axes], buttons: [...base.buttons] }; this.sticks = sticks; this.used = used; }
  feed(p: RawPad, now: number): SwitchState {
    if (!this.src) this.find(p, now);
    if (this.src) {
      if (this.src.kind === 'buttons') for (let i = 0; i < p.buttons.length; i++) if (p.buttons[i] !== (this.base.buttons[i] ?? false) && !this.src.indices.includes(i) && !this.used.some(u => sameSource(u.source, { kind: 'buttons', indices: [i] }))) this.src.indices.push(i); // some radios give each position its own button
      const v = readSource(this.src, p), same = this.src.kind === 'axis' ? Math.abs(v - this.cand.v) < 0.1 : v === this.cand.v; if (!same) this.cand = { v, t: now };
      const first = this.positions[0], gap = this.src.kind === 'axis' ? 0.2 : 0.5;
      if (Math.abs(v - first) > gap) { if (this.left < 0) this.left = now; } else if (this.left >= 0) { if (now - this.left < 700 && this.positions.length <= 2 && this.src.kind === 'buttons') this.momentary = true; this.left = -1; }
      const rested = now - this.cand.t >= 150; if (rested && this.left >= 0 && now - this.left >= 700) this.momentary = false;
      if ((rested || (this.src.kind === 'buttons' && this.positions.length < 2)) && this.positions.length < 8 && this.positions.every(q => Math.abs(q - v) > gap)) this.positions.push(v);
      return { source: this.src, value: v, positions: [...this.positions], momentary: this.momentary, problem: null };
    }
    if (this.problem && now - this.problemAt > 3000) this.problem = null; return { source: null, value: 0, positions: [], momentary: false, problem: this.problem };
  }
  private find(p: RawPad, now: number): void {
    const warn = (t: string): void => { this.problem = t; this.problemAt = now; }; // the caller also takes the new position as the base, so only fresh movement warns again
    const name = (s: Source): string | undefined => this.used.find(u => sameSource(u.source, s))?.name;
    for (let i = 0; i < p.buttons.length; i++) if (p.buttons[i] !== (this.base.buttons[i] ?? false)) { const s: Source = { kind: 'buttons', indices: [i] }, n = name(s); if (n) { warn(`That is your ${n} switch. Flip a different one.`); this.base.buttons[i] = p.buttons[i]; continue; } this.src = s; this.positions = [readSource(s, { id: '', ...this.base })]; return; }
    p.axes.forEach((v, i) => {
      const b = this.base.axes[i] ?? 0; if (isHat(v) || isHat(b)) return; const q = this.stable[i]; if (!q || Math.abs(v - q.v) > 0.05) this.stable[i] = { v, t: now }; if (this.src || Math.abs(v - b) < 0.3 || now - this.stable[i].t < 120) return;
      const stick = this.sticks.get(i); if (stick) { warn(`That is the ${stick.toUpperCase()} stick. Leave the sticks alone and flip a switch.`); this.base.axes[i] = v; return; } const s: Source = { kind: 'axis', index: i }, n = name(s); if (n) { warn(`That is your ${n} switch. Flip a different one.`); this.base.axes[i] = v; return; } this.src = s; this.positions = [b];
    });
  }
}
/** Two-way switch from what was seen: the first position is off, the last new one is on. */
export const toSwitch = (s: SwitchState): SwitchMap | null => s.source && s.positions.length >= 2 ? { source: s.source, off: s.positions[0], on: s.positions[s.positions.length - 1], momentary: s.momentary } : null;
/** A finished stick binding. `sign` is the direction the stick went when pushed up, right or forward. */
export const toAxis = (index: number, min: number, max: number, rest: number, sign: number): AxisMap => ({ index, min, max, center: Math.min(max, Math.max(min, rest)), invert: sign < 0 });
export const takenMap = (axes: Partial<Record<Control, AxisMap>>, except?: Control): Map<number, Control> => new Map(CONTROLS.filter(c => c !== except && axes[c]).map(c => [axes[c]!.index, c]));
