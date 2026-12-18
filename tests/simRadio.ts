import type { Control, RawPad } from '../src/input/profile.ts';
import { Rng } from '../src/sim/filters.ts';
/** A pretend RC transmitter seen through the Gamepad API. */
export interface RadioSpec { order: Control[]; reversed?: Control[]; travel?: number; offset?: number; jitter?: number; channels?: number; hat?: number; buttons?: number; id?: string }
export class SimRadio {
  readonly spec: RadioSpec; stick: Record<Control, number> = { throttle: -1, yaw: 0, pitch: 0, roll: 0 }; aux: Record<number, number> = {}; buttons: boolean[]; private rng = new Rng(7);
  constructor(spec: RadioSpec) { this.spec = spec; this.buttons = Array(spec.buttons ?? 24).fill(false); }
  pad(): RawPad {
    const s = this.spec, n = s.channels ?? 8, t = s.travel ?? 1, axes = Array.from({ length: n }, (_, i) => this.aux[i] ?? -1);
    s.order.forEach((c, i) => { axes[i] = (s.reversed?.includes(c) ? -1 : 1) * this.stick[c] * t + (s.offset ?? 0); });
    for (let i = 0; i < n; i++) axes[i] = Math.round((Math.max(-1, Math.min(1, axes[i] + (this.rng.next() - 0.5) * 2 * (s.jitter ?? 0.002))) + 1) * 1023.5) / 1023.5 - 1; // 11-bit, as EdgeTX sends
    if (s.hat !== undefined) axes[s.hat] = 1.2857; // how Chrome reports a hat switch at rest
    return { id: s.id ?? 'EdgeTX Radiomaster Pocket Joystick (Vendor: 1209 Product: 4f54)', axes, buttons: [...this.buttons] };
  }
}
