import type { BatteryId } from '../config/quad.ts';

/** What is stored for one lobby. Each battery has its own times, so changing it never mixes them up. */
export interface LobbyData { meta: { host: string; battery: BatteryId; track: string }; players?: Record<string, { name: string; on: boolean }>; times?: Partial<Record<BatteryId, Record<string, { ms: number }>>> }
export interface Watcher { data: (d: LobbyData | null) => void; online: (on: boolean) => void; error: (e: Error) => void }
/** Where lobbies are kept: Firebase, or this browser for trying things out. */
export interface Backend {
  readonly local: boolean; /** who this browser is */ uid(): Promise<string>;
  /** false when the code is taken */ create(code: string, meta: LobbyData['meta'], name: string): Promise<boolean>;
  meta(code: string): Promise<LobbyData['meta'] | null>; join(code: string, name: string): Promise<void>; watch(code: string, w: Watcher): () => void;
  battery(code: string, b: BatteryId): Promise<void>; time(code: string, b: BatteryId, ms: number): Promise<void>; leave(code: string): Promise<void>;
}
export interface Row { uid: string; name: string; ms: number | null; me: boolean; host: boolean; on: boolean }

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no I, O, 0 or 1
export const newCode = (): string => Array.from(crypto.getRandomValues(new Uint8Array(5)), b => LETTERS[b % LETTERS.length]).join('');
/** What was typed, as a code; '' when it cannot be one. */ export const readCode = (t: string): string => { const c = t.toUpperCase().replace(/[^A-Z0-9]/g, ''); return /^[A-Z2-9]{5}$/.test(c) ? c : ''; };
export const cleanName = (t: string): string => t.replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, 16).trim();
/** Times outside this are mistakes. The database refuses them as well. */ export const MIN_MS = 1000, MAX_MS = 600000;

/** One lobby, as seen by one player. */
export class Lobby {
  readonly code: string; readonly uid: string; data: LobbyData; online = true; /** a new best time in the lobby */ onBest: ((name: string, ms: number, me: boolean) => void) | null = null; onChange: (() => void) | null = null; onError: ((text: string) => void) | null = null;
  private readonly b: Backend; private readonly stopWatching: () => void; private top: { battery: BatteryId; ms: number } | null = null; private seen = false;
  private constructor(b: Backend, code: string, uid: string, meta: LobbyData['meta']) {
    this.b = b; this.code = code; this.uid = uid; this.data = { meta };
    this.stopWatching = b.watch(code, { data: d => { if (d) this.take(d); }, online: on => { this.online = on; this.onChange?.(); }, error: e => this.fail(e) });
  }
  static async create(b: Backend, name: string, battery: BatteryId, track: string): Promise<Lobby> {
    const host = await b.uid(), meta = { host, battery, track }; for (let i = 0; i < 4; i++) { const code = newCode(); if (await b.create(code, meta, name)) return new Lobby(b, code, host, meta); } throw new Error('No free lobby code was found. Try again.');
  }
  static async join(b: Backend, code: string, name: string, track: string): Promise<Lobby> {
    const uid = await b.uid(), meta = await b.meta(code); if (!meta) throw new Error(`There is no lobby ${code}. Check the code.`); if (meta.track !== track) throw new Error('That lobby uses a different version of the track. Reload the page, or make a new lobby.'); await b.join(code, name); return new Lobby(b, code, uid, meta);
  }
  get battery(): BatteryId { return this.data.meta.battery; } get leading(): boolean { return this.data.meta.host === this.uid; }
  /** Fastest first, then those without a time. People who left stay only if they set one. */
  get rows(): Row[] {
    const t = this.data.times?.[this.battery] ?? {}; return Object.entries(this.data.players ?? {}).map(([uid, p]) => ({ uid, name: p.name, ms: t[uid]?.ms ?? null, me: uid === this.uid, host: uid === this.data.meta.host, on: p.on })).filter(r => r.on || r.ms !== null || r.me).sort((a, b) => (a.ms ?? Infinity) - (b.ms ?? Infinity) || a.name.localeCompare(b.name) || (a.uid < b.uid ? -1 : 1));
  }
  private take(d: LobbyData): void {
    this.data = d; const r = this.rows[0], ms = r?.ms ?? Infinity, was = this.top; this.top = { battery: this.battery, ms }; if (this.seen && was?.battery === this.battery && ms < was.ms) this.onBest?.(r.name, ms, r.me); this.seen = true; this.onChange?.();
  }
  private fail(e: Error): void { console.warn('lobby:', e.message); this.onError?.('The lobby server did not accept that.'); }
  setBattery(b: BatteryId): void { if (this.leading && b !== this.battery) this.b.battery(this.code, b).catch(e => this.fail(e)); }
  /** Sends a lap, if it beats your own best with this battery. */
  submit(ms: number, battery: BatteryId): void { if (battery !== this.battery || ms < MIN_MS || ms > MAX_MS || ms >= (this.data.times?.[battery]?.[this.uid]?.ms ?? Infinity)) return; this.b.time(this.code, battery, ms).catch(e => this.fail(e)); }
  leave(): void { this.stopWatching(); this.onBest = this.onChange = this.onError = null; this.b.leave(this.code).catch(() => { /* gone already */ }); }
}
