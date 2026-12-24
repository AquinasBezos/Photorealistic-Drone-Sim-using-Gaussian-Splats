import { initializeApp, type FirebaseOptions } from 'firebase/app';
import { getAuth, signInAnonymously } from 'firebase/auth';
import { get, getDatabase, goOffline, goOnline, onDisconnect, onValue, ref, serverTimestamp, set, type Database } from 'firebase/database';
import type { BatteryId } from '../config/quad.ts';
import type { Backend, LobbyData, Watcher } from './lobby.ts';

/** The SDK waits for ever when it cannot reach the database, so everything that someone is waiting for gets a limit. */
const soon = <T>(p: Promise<T>, what: string): Promise<T> => Promise.race([p, new Promise<never>((_, no) => setTimeout(() => no(new Error(`No answer while ${what}. Check your connection.`)), 12000))]);
const refused = (e: unknown): boolean => /permission.denied/i.test(`${(e as { code?: string }).code} ${(e as Error).message}`);

/** Lobbies in a Firebase Realtime Database. Everyone signs in anonymously, which gives this browser an id that the database rules can check. */
export class FirebaseBackend implements Backend {
  readonly local = false; private readonly db: Database; private readonly auth; private me = '';
  constructor(o: FirebaseOptions) { const app = initializeApp(o); this.auth = getAuth(app); this.db = getDatabase(app); goOffline(this.db); }
  private at(...p: string[]) { return ref(this.db, `lobbies/${p.join('/')}`); }
  async uid(): Promise<string> {
    if (!this.me) { await this.auth.authStateReady(); try { this.me = (this.auth.currentUser ?? (await soon(signInAnonymously(this.auth), 'signing in')).user).uid; } catch (e) { console.warn(e); const c = String((e as { code?: string }).code); throw new Error(/operation-not-allowed|configuration-not-found|admin-restricted/.test(c) ? 'Anonymous sign-in is switched off in the Firebase project.' : 'Could not sign in to the lobby server. Check your connection.'); } }
    goOnline(this.db); return this.me;
  }
  async create(code: string, meta: LobbyData['meta'], name: string): Promise<boolean> {
    try { await soon(set(this.at(code), { meta: { ...meta, created: serverTimestamp() }, players: { [this.me]: { name, on: true } } }), 'making the lobby'); return true; }
    catch (e) { if (!refused(e)) throw e; if ((await this.meta(code)) !== null) return false; /* the code was taken */ throw new Error('The database refused the lobby. Its rules may not be published yet.'); }
  }
  async meta(code: string): Promise<LobbyData['meta'] | null> { try { return (await soon(get(this.at(code, 'meta')), 'looking for the lobby')).val() as LobbyData['meta'] | null; } catch (e) { if (refused(e)) throw new Error('The database refused to look. Its rules may not be published yet.'); throw e; } }
  join(code: string, name: string): Promise<void> { return soon(set(this.at(code, 'players', this.me), { name, on: true }), 'joining'); }
  watch(code: string, w: Watcher): () => void {
    const on = this.at(code, 'players', this.me, 'on'), a = onValue(this.at(code), s => w.data(s.val() as LobbyData | null), w.error);
    const b = onValue(ref(this.db, '.info/connected'), s => { const up = s.val() === true; w.online(up); if (up) onDisconnect(on).set(false).then(() => set(on, true)).catch(w.error); }); return () => { a(); b(); };
  }
  battery(code: string, b: BatteryId): Promise<void> { return set(this.at(code, 'meta', 'battery'), b); }
  time(code: string, b: BatteryId, ms: number): Promise<void> { return set(this.at(code, 'times', b, this.me), { ms, at: serverTimestamp() }); }
  /** Also closes the connection: the free plan allows 100 at once. */
  async leave(code: string): Promise<void> { const on = this.at(code, 'players', this.me, 'on'); try { await onDisconnect(on).cancel(); await soon(set(on, false), 'leaving'); } finally { goOffline(this.db); } }
}
