import { KeyboardInput, TouchInput } from '../input/fallback.ts';
import { PadSource } from '../input/pads.ts';
import { ControlReader, type Controls, type ProfileStore } from '../input/profile.ts';

export type InputKind = 'radio' | 'keyboard' | 'touch';
/** One set of controls from whatever is there: a radio with a saved profile first, then touch on touch screens, then the keyboard. Space, T and R always work. */
export class PilotInput {
  kind: InputKind = 'keyboard'; /** radio profile in use */ name = '';
  private readonly store: ProfileStore; private readonly host: HTMLElement; private readonly pads = new PadSource(); private readonly keys = new KeyboardInput(); private reader: ControlReader | null = null; private touch: TouchInput | null = null; private active = false;
  constructor(store: ProfileStore, host: HTMLElement) { this.store = store; this.host = host; }
  private readonly onKey = (e: KeyboardEvent): void => { if (e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement | null)?.matches?.('input, select, textarea')) return; if (this.keys.key(e.code, e.type === 'keydown', e.repeat)) e.preventDefault(); };
  private readonly onBlur = (): void => this.keys.release();
  start(fresh = true): void { if (this.active) return; this.active = true; if (fresh) this.reader = null; window.addEventListener('keydown', this.onKey); window.addEventListener('keyup', this.onKey); window.addEventListener('blur', this.onBlur); }
  /** Stops listening but keeps the arming as it is, for a pause. */
  hold(): void { this.active = false; window.removeEventListener('keydown', this.onKey); window.removeEventListener('keyup', this.onKey); window.removeEventListener('blur', this.onBlur); this.keys.release(); }
  stop(): void { this.active = false; window.removeEventListener('keydown', this.onKey); window.removeEventListener('keyup', this.onKey); window.removeEventListener('blur', this.onBlur); this.keys.release(); this.disarm(); this.touch?.dispose(); this.touch = null; }
  /** charge: battery 0..1, so the keyboard keeps hovering as it empties */
  read(now: number, dt: number, charge: number): Controls {
    this.keys.setCharge(charge); const k = this.keys.read(dt), list = this.pads.list(now), pad = list.find(p => this.store.active(p.id)); const profile = pad ? this.store.active(pad.id) : null;
    if (pad && profile) {
      if (this.reader?.profile !== profile) this.reader = new ControlReader(profile); this.kind = 'radio'; this.name = profile.name; this.dropTouch(); const c = this.reader.read(pad); if (c.reset) this.keys.leaveTurtle(); return { ...c, mode: k.mode === 'turtle' ? 'turtle' : c.mode, arm: c.arm ?? k.arm, reset: c.reset || k.reset };
    }
    this.name = ''; if (this.kind === 'radio') this.disarm(); // the radio went away: never hand over an armed drone
    if (matchMedia('(pointer: coarse)').matches) { this.kind = 'touch'; this.touch ??= new TouchInput(this.host); const c = this.touch.read(); return { ...c, reset: c.reset || k.reset }; }
    this.kind = 'keyboard'; this.dropTouch(); return k;
  }
  private dropTouch(): void { if (this.touch) { this.touch.dispose(); this.touch = null; } }
  /** Let go of any push-button style arming. A real switch stays where it is and has to be flipped back. */
  disarm(): void { this.keys.disarm(); this.touch?.disarm(); this.reader?.forceDisarm(); }
}
