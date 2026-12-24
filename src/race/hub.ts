import { FIREBASE } from '../config/firebase.ts';
import type { StartPad } from '../config/flight.ts';
import type { BatteryId } from '../config/quad.ts';
import type { SettingsStore } from '../config/settings.ts';
import { Lobby, type Backend, type Row } from './lobby.ts';
import { cleanTrack, trackKey, type Track } from './track.ts';

/** Tracks in the game: every file in src/race/tracks. The first by file name is the one that is raced. */
export const TRACKS: readonly Track[] = Object.entries(import.meta.glob<{ default: unknown }>('./tracks/*.json', { eager: true })).sort(([a], [b]) => (a < b ? -1 : 1)).map(([, m]) => cleanTrack(m.default));

/** What a flight needs to know about a race. */
export interface Race { track: Track; key: string; pad: StartPad; readonly battery: BatteryId; readonly title: string; /** null when flying alone */ readonly rows: Row[] | null; lap(ms: number): void; /** set by the flight */ onRows: (() => void) | null; onBest: ((name: string, ms: number, me: boolean) => void) | null; onNote: ((text: string) => void) | null }
export type Mode = 'online' | 'local' | 'none';
const mode = (): Mode => (new URLSearchParams(location.search).get('lobby') === 'local' ? 'local' : FIREBASE ? 'online' : import.meta.env.DEV ? 'local' : 'none');

/** Keeps the lobby while menus and flights come and go. */
export class RaceHub {
  readonly mode = mode(); readonly track = TRACKS[0]; lobby: Lobby | null = null; busy = false; problem = ''; onChange: (() => void) | null = null; private backend: Backend | null = null; private readonly settings: SettingsStore; private race: Race | null = null;
  constructor(s: SettingsStore) { this.settings = s; }
  private async link(): Promise<Backend> { return this.backend ??= this.mode === 'local' ? new (await import('./localBackend.ts')).LocalBackend() : new (await import('./firebaseBackend.ts')).FirebaseBackend(FIREBASE!); }
  private async enter(f: (b: Backend) => Promise<Lobby>): Promise<void> {
    if (this.busy || this.lobby) return; this.busy = true; this.problem = ''; this.onChange?.();
    try { const l = await f(await this.link()); this.lobby = l; l.onChange = () => { this.onChange?.(); this.race?.onRows?.(); }; l.onBest = (n, ms, me) => this.race?.onBest?.(n, ms, me); l.onError = t => { this.problem = t; this.race?.onNote?.(t); this.onChange?.(); }; this.settings.now.race.code = l.code; this.settings.save(); }
    catch (e) { this.problem = (e as Error).message; } this.busy = false; this.onChange?.();
  }
  create(battery: BatteryId): Promise<void> { return this.enter(b => Lobby.create(b, this.settings.now.race.name, battery, trackKey(this.track))); }
  join(code: string): Promise<void> { return this.enter(b => Lobby.join(b, code, this.settings.now.race.name, trackKey(this.track))); }
  leave(): void { this.lobby?.leave(); this.lobby = null; this.problem = ''; this.onChange?.(); }
  /** The race to fly: the lobby's, or alone on the same track. */
  start(track = this.track): Race {
    const hub = this, s = track.start; return this.race = { track, key: trackKey(track), pad: { id: 'race', name: track.name, about: '', x: s.x, z: s.z, yawDeg: s.yaw, score: 0 }, onRows: null, onBest: null, onNote: null,
      get battery() { return hub.lobby?.battery ?? hub.settings.now.battery; }, get title() { return hub.lobby ? `Lobby ${hub.lobby.code}` : track.name; }, get rows() { return hub.lobby?.rows ?? null; }, lap(ms) { hub.lobby?.submit(ms, this.battery); } };
  }
}
