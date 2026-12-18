import { isHat, type RawPad } from './profile.ts';
/** Reads the browser's controllers. They appear only after the first input, and the list is a snapshot, so it is read again every frame. */
export interface LivePad extends RawPad { slot: number; /** when an input last changed, ms */ changed: number }
export class PadSource {
  private readonly seen = new Map<number, { sum: string; t: number }>();
  static get supported(): boolean { return typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function'; }
  list(now: number): LivePad[] {
    const out: LivePad[] = []; let raw: readonly (Gamepad | null)[] = []; try { raw = navigator.getGamepads?.() ?? []; } catch { /* blocked by a permissions policy */ }
    raw.forEach((g, slot) => {
      if (!g || !g.connected) { this.seen.delete(slot); return; } const axes = [...g.axes], buttons = g.buttons.map(b => b.pressed || b.value > 0.5), sum = axes.map(a => (isHat(a) ? 9 : Math.round(a * 20))).join() + buttons.map(Number).join(''), s = this.seen.get(slot);
      if (!s) this.seen.set(slot, { sum, t: now }); else if (s.sum !== sum) { s.sum = sum; s.t = now; } out.push({ id: g.id, slot, axes, buttons, changed: this.seen.get(slot)!.t });
    }); return out;
  }
  /** The same radio again, even if it came back in another slot. */
  find(id: string, now: number, slot = -1): LivePad | null { const l = this.list(now).filter(p => p.id === id); return l.find(p => p.slot === slot) ?? l[0] ?? null; }
}
