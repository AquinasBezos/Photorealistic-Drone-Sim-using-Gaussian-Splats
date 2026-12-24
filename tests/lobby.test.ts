import { expect, test } from 'vitest';
import type { BatteryId } from '../src/config/quad.ts';
import { cleanName, Lobby, newCode, readCode, type Backend, type LobbyData, type Watcher } from '../src/race/lobby.ts';

/** A database in memory, shared by several players. */
function server(): (uid: string) => Backend & { sent: number } {
  const all = new Map<string, LobbyData>(), eyes = new Map<string, Set<Watcher>>(), tell = (c: string): void => { for (const w of eyes.get(c) ?? []) w.data(structuredClone(all.get(c)!)); };
  return uid => ({ local: true, sent: 0, uid: async () => uid, create: async (c, meta, name) => { if (all.has(c)) return false; all.set(c, { meta, players: { [uid]: { name, on: true } } }); return true; }, meta: async c => all.get(c)?.meta ?? null, join: async (c, name) => { all.get(c)!.players![uid] = { name, on: true }; tell(c); },
    watch: (c, w) => { const s = eyes.get(c) ?? new Set(); eyes.set(c, s.add(w)); w.data(structuredClone(all.get(c)!)); return () => s.delete(w); }, battery: async (c, b) => { all.get(c)!.meta.battery = b; tell(c); }, async time(c, b: BatteryId, ms) { this.sent++; ((all.get(c)!.times ??= {})[b] ??= {})[uid] = { ms }; tell(c); }, leave: async c => { all.get(c)!.players![uid].on = false; tell(c); } });
}
const pair = async () => { const at = server(), a = await Lobby.create(at('a'), 'Ann', 'lava550', 'key'), bb = at('b'), b = await Lobby.join(bb, a.code, 'Bo', 'key'), heard: string[] = []; a.onBest = (n, ms, me) => heard.push(`${n} ${ms} ${me}`); return { a, b, bb, heard, at }; };

test('codes are easy to read out and to type', () => { for (let i = 0; i < 200; i++) { const c = newCode(); expect(readCode(c)).toBe(c); } expect(readCode(' ab-cd3 ')).toBe('ABCD3'); expect(readCode('ABCD')).toBe(''); expect(readCode('ABCD0')).toBe(''); expect(cleanName('  a \n b  ')).toBe('a b'); expect(cleanName('x'.repeat(40))).toHaveLength(16); });
test('the board is sorted, and a new best time is announced once', async () => {
  const { a, b, bb, heard } = await pair(); expect(a.leading).toBe(true); expect(b.leading).toBe(false); b.submit(9000, 'lava550'); a.submit(8000, 'lava550'); b.submit(8500, 'lava550'); b.submit(8700, 'lava550'); expect(bb.sent).toBe(2); expect(b.rows.map(r => `${r.name} ${r.ms}`)).toEqual(['Ann 8000', 'Bo 8500']); expect(heard).toEqual(['Bo 9000 false', 'Ann 8000 true']);
});
test('only the leader changes the battery, and each battery has its own times', async () => {
  const { a, b, heard } = await pair(); b.submit(9000, 'lava550'); b.setBattery('lava580'); expect(a.battery).toBe('lava550'); a.setBattery('lava580'); expect(b.battery).toBe('lava580'); expect(b.rows.every(r => r.ms === null)).toBe(true); b.submit(7000, 'lava550'); /* flown with the old battery */ expect(b.rows.every(r => r.ms === null)).toBe(true); a.setBattery('lava550'); expect(a.rows[0]).toMatchObject({ name: 'Bo', ms: 9000 }); expect(heard).toEqual(['Bo 9000 false']);
});
test('leaving keeps a time on the board, and impossible times are not sent', async () => { const { a, b, bb } = await pair(); b.submit(5, 'lava550'); b.submit(1e9, 'lava550'); expect(bb.sent).toBe(0); b.leave(); await Promise.resolve(); expect(a.rows.map(r => r.name)).toEqual(['Ann']); });
test('wrong codes and other track versions are refused', async () => { const { a, at } = await pair(); await expect(Lobby.join(at('c'), 'ZZZZZ', 'Cy', 'key')).rejects.toThrow(/no lobby/); await expect(Lobby.join(at('c'), a.code, 'Cy', 'other')).rejects.toThrow(/version of the track/); });
