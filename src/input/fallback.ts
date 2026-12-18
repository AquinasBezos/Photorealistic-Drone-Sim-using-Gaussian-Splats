import { TUNE_DEFAULT } from '../config/quad.ts';
import { hoverCommand } from '../sim/performance.ts';
import { clamp } from '../sim/filters.ts';
import type { Mode, Sticks } from '../sim/fc.ts';
import type { Controls } from './profile.ts';

/** Keyboard: W lifts off, then W/S climb and descend (springs back to hover), A/D yaw, arrows pitch and roll. Space arms, M changes mode, R resets. */
export class KeyboardInput {
  private readonly down = new Set<string>(); private sticks: Sticks = { roll: 0, pitch: 0, yaw: 0, throttle: 0 }; private armed = false; private mode: Mode = 'angle'; private resetNow = false; private flying = false; private justArmed = false; /** stick position that hovers; falls as the battery sags, so the game updates it */ hover = 0.3;
  /** how far a held key pushes: gentle, because keys are all or nothing. ESTIMATE, by feel */ gain = { roll: 0.45, pitch: 0.45, yaw: 0.4, climb: 0.18 };
  static readonly KEYS: ReadonlySet<string> = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'KeyM', 'KeyR']);
  constructor(charge = 1) { this.setCharge(charge); }
  setCharge(charge: number): void { const idle = TUNE_DEFAULT.idle; this.hover = clamp((hoverCommand(charge) - idle) / (1 - idle), 0.1, 0.7); /* motor command to stick position: the idle offset sits below zero throttle */ }
  key(code: string, down: boolean, repeat = false): boolean { if (!KeyboardInput.KEYS.has(code)) return false; if (down) { if (!repeat) { if (code === 'Space') { this.armed = !this.armed; this.flying = false; this.justArmed = this.armed; } if (code === 'KeyW') this.flying = this.armed; if (code === 'KeyM') this.mode = this.mode === 'angle' ? 'acro' : 'angle'; if (code === 'KeyR') this.resetNow = true; } this.down.add(code); } else this.down.delete(code); return true; }
  /** window lost focus: let go of everything */ release(): void { this.down.clear(); }
  disarm(): void { this.armed = false; this.flying = false; }
  get used(): boolean { return this.armed || this.down.size > 0; }
  read(dt: number): Controls {
    const k = (c: string): number => (this.down.has(c) ? 1 : 0), g = this.gain, s = this.sticks, ease = (a: number, b: number, tau: number): number => a + (b - a) * (1 - Math.exp(-dt / tau));
    s.roll = ease(s.roll, (k('ArrowRight') - k('ArrowLeft')) * g.roll, 0.07); s.pitch = ease(s.pitch, (k('ArrowUp') - k('ArrowDown')) * g.pitch, 0.07); s.yaw = ease(s.yaw, (k('KeyD') - k('KeyA')) * g.yaw, 0.07);
    s.throttle = this.armed && this.flying && !this.justArmed ? clamp(ease(s.throttle, this.hover + (k('KeyW') - k('KeyS')) * g.climb, 0.1), 0, 1) : 0; this.justArmed = false; /* Space and W can land in one frame: the flight controller must see the throttle down once, or it refuses to arm */ const reset = this.resetNow; this.resetNow = false; return { sticks: { ...s }, arm: this.armed, mode: this.mode, reset };
  }
}
/** Two on-screen sticks. Left: throttle (stays where you leave it) and yaw. Right: pitch and roll (spring back). */
export class TouchInput {
  readonly el: HTMLElement; private readonly v = { lx: 0, ly: -1, rx: 0, ry: 0 }; private armed = false; private mode: Mode = 'angle'; private resetNow = false; private readonly buttons: Record<'arm' | 'mode' | 'reset', HTMLButtonElement>;
  constructor(host: HTMLElement) {
    this.el = document.createElement('div'); this.el.className = 'touch'; const pad = (side: 'l' | 'r'): HTMLElement => {
      const p = document.createElement('div'); p.className = `touch-pad touch-${side}`; p.setAttribute('role', 'application'); p.setAttribute('aria-label', side === 'l' ? 'Left stick: throttle and yaw' : 'Right stick: pitch and roll'); const k = document.createElement('i'); p.append(k); let id = -1;
      const draw = (): void => { const x = side === 'l' ? this.v.lx : this.v.rx, y = side === 'l' ? this.v.ly : this.v.ry; k.style.transform = `translate(${x * 100}%, ${-y * 100}%)`; };
      const move = (e: PointerEvent): void => { const r = p.getBoundingClientRect(), k2 = 0.38, x = clamp((e.clientX - r.left - r.width / 2) / (r.width * k2), -1, 1), y = clamp(-(e.clientY - r.top - r.height / 2) / (r.height * k2), -1, 1); if (side === 'l') { this.v.lx = x; this.v.ly = y; } else { this.v.rx = x; this.v.ry = y; } draw(); };
      const end = (e: PointerEvent): void => { if (e.pointerId !== id) return; id = -1; if (side === 'l') this.v.lx = 0; else { this.v.rx = 0; this.v.ry = 0; } draw(); };
      p.addEventListener('pointerdown', e => { if (id !== -1) return; id = e.pointerId; try { p.setPointerCapture(id); } catch { /* pointer already gone */ } move(e); e.preventDefault(); }); p.addEventListener('pointermove', e => { if (e.pointerId === id) move(e); }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) p.addEventListener(n, end); draw(); return p;
    };
    const b = (label: string, f: () => void): HTMLButtonElement => { const x = document.createElement('button'); x.type = 'button'; x.textContent = label; x.addEventListener('click', () => { f(); this.label(); }); return x; };
    this.buttons = { arm: b('Arm', () => { if (!this.armed && this.v.ly > -0.9) return; this.armed = !this.armed; }), mode: b('Angle', () => { this.mode = this.mode === 'angle' ? 'acro' : 'angle'; }), reset: b('Reset', () => { this.resetNow = true; }) };
    const mid = document.createElement('div'); mid.className = 'touch-mid'; mid.append(this.buttons.arm, this.buttons.mode, this.buttons.reset); this.el.append(pad('l'), mid, pad('r')); host.append(this.el); this.label();
  }
  private label(): void { this.buttons.arm.textContent = this.armed ? 'Disarm' : 'Arm'; this.buttons.arm.classList.toggle('on', this.armed); this.buttons.mode.textContent = this.mode === 'angle' ? 'Angle' : 'Acro'; }
  disarm(): void { this.armed = false; this.label(); }
  get isArmed(): boolean { return this.armed; }
  read(): Controls { const reset = this.resetNow; this.resetNow = false; return { sticks: { throttle: (this.v.ly + 1) / 2, yaw: this.v.lx, pitch: this.v.ry, roll: this.v.rx }, arm: this.armed, mode: this.mode, reset }; }
  dispose(): void { this.el.remove(); }
}
