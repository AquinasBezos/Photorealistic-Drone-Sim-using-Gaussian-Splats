import type { BatteryId } from '../config/quad.ts';
import type { Backend, LobbyData, Watcher } from './lobby.ts';
/** Lobbies kept in this browser: several tabs can play against each other. For trying things out and for the tests. Each tab is its own player. */
export class LocalBackend implements Backend {
  readonly local = true; private readonly me: string; private readonly heard = new Set<() => void>();
  constructor() { this.me = sessionStorage.getItem('whoop.tab') ?? `tab-${Math.random().toString(36).slice(2, 10)}`; sessionStorage.setItem('whoop.tab', this.me); }
  private key(c: string): string { return `whoop.lobby.${c}`; }
  private read(c: string): LobbyData | null { return JSON.parse(localStorage.getItem(this.key(c)) ?? 'null'); }
  private change(c: string, f: (d: LobbyData) => void): void { const d = this.read(c); if (!d) throw new Error('no such lobby'); f(d); localStorage.setItem(this.key(c), JSON.stringify(d)); for (const g of this.heard) g(); }
  async uid(): Promise<string> { return this.me; }
  async create(c: string, meta: LobbyData['meta'], name: string): Promise<boolean> { if (this.read(c)) return false; localStorage.setItem(this.key(c), JSON.stringify({ meta, players: { [this.me]: { name, on: true } } })); return true; }
  async meta(c: string): Promise<LobbyData['meta'] | null> { return this.read(c)?.meta ?? null; }
  async join(c: string, name: string): Promise<void> { this.change(c, d => { (d.players ??= {})[this.me] = { name, on: true }; }); }
  watch(c: string, w: Watcher): () => void { const tell = (): void => w.data(this.read(c)), far = (e: StorageEvent): void => { if (e.key === this.key(c)) tell(); }; this.heard.add(tell); addEventListener('storage', far); queueMicrotask(tell); return () => { this.heard.delete(tell); removeEventListener('storage', far); }; }
  async battery(c: string, b: BatteryId): Promise<void> { this.change(c, d => { d.meta.battery = b; }); }
  async time(c: string, b: BatteryId, ms: number): Promise<void> { this.change(c, d => { ((d.times ??= {})[b] ??= {})[this.me] = { ms }; }); }
  async leave(c: string): Promise<void> { this.change(c, d => { if (d.players?.[this.me]) d.players[this.me].on = false; }); }
}
