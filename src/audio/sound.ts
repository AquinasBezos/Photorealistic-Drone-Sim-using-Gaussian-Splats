import { SOUND as S, type AudioSettings } from '../config/audio.ts';

export interface SoundState { /** motor speeds, rad/s */ motor: ArrayLike<number>; /** prop wash 0..1 */ wash: number; /** video noise 0..1 */ noise: number }
export interface Levels { rev: number[]; motor: number[]; wash: number; washHz: number; hiss: number; master: number }
const clamp = (x: number, a: number, b: number): number => Math.min(b, Math.max(a, x));
/** Pitches and loudness for one moment. Nothing here touches the sound card, so it can be tested. */
export function levels(s: SoundState, a: AudioSettings): Levels {
  const rev = [0, 1, 2, 3].map(i => Math.max(0, s.motor[i]) / (2 * Math.PI)), part = rev.map(r => clamp(r / S.fullRev, 0, 1.2)), mean = part.reduce((x, y) => x + y, 0) / 4, m = a.motors / 100;
  return { rev, motor: part.map(p => S.motor * m * p ** S.power), wash: S.wash * m * mean ** 2 * (1 + 1.5 * clamp(s.wash, 0, 1)), washHz: 500 + 3200 * mean, hiss: S.hiss * (a.hiss / 100) * clamp(s.noise, 0, 1) ** 1.4, master: a.on ? (a.volume / 100) ** 1.5 : 0 };
}
/** How loud a knock is, 0 for one too soft to hear. */
export const knock = (speed: number): number => clamp((speed - S.hitFrom) / (S.hitFull - S.hitFrom), 0, 1) ** 0.7;

/** Everything is made up live from oscillators and noise; there are no sound files. */
export class Sound {
  readonly ctx: BaseAudioContext; /** the finished mix */ readonly out: GainNode; private readonly motors: { osc: OscillatorNode[]; gain: GainNode }[]; private readonly wash: GainNode; private readonly washBand: BiquadFilterNode; private readonly hiss: GainNode; private readonly hits: GainNode; private readonly noise: AudioBuffer; private lastHit = -1;
  constructor(ctx: BaseAudioContext) {
    this.ctx = ctx; this.out = ctx.createGain(); this.out.gain.value = 0; const limit = ctx.createDynamicsCompressor(); limit.threshold.value = -12; limit.knee.value = 6; limit.ratio.value = 12; limit.attack.value = 0.002; limit.release.value = 0.12; limit.connect(this.out); this.out.connect(ctx.destination);
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const wave = ctx.createPeriodicWave(new Float32Array(S.stack.length), Float32Array.from(S.stack)), gain = (v: number, to: AudioNode): GainNode => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; }, band = (type: BiquadFilterType, hz: number, q: number, to: AudioNode): BiquadFilterNode => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = hz; f.Q.value = q; f.connect(to); return f; };
    this.motors = S.pan.map((pan, i) => { const p = ctx.createStereoPanner(); p.pan.value = pan; p.connect(limit); const g = gain(0, p), osc = [0, 1].map(k => { const o = ctx.createOscillator(); o.setPeriodicWave(wave); o.frequency.value = 1; o.detune.value = (k ? 7 : 0) + i * 3; o.connect(g); o.start(); return o; }); return { osc, gain: g }; }); // two slightly different tones per motor beat against each other, as real ones do
    this.wash = gain(0, limit); this.washBand = band('bandpass', 1500, 0.6, this.wash); this.hiss = gain(0, limit); const top = band('lowpass', 9000, 0.5, this.hiss), low = band('highpass', 1100, 0.5, top); this.hits = gain(S.hit, limit); for (const to of [this.washBand, low]) { const n = this.source(); n.loop = true; n.connect(to); n.start(0, Math.random() * 2); }
  }
  private source(): AudioBufferSourceNode { const n = this.ctx.createBufferSource(); n.buffer = this.noise; return n; }
  update(s: SoundState, a: AudioSettings, at = this.ctx.currentTime): void {
    const l = levels(s, a), to = (p: AudioParam, v: number, tau = 0.015): void => { p.setTargetAtTime(v, at, tau); };
    this.motors.forEach((m, i) => { for (const o of m.osc) to(o.frequency, Math.max(1, l.rev[i])); to(m.gain.gain, l.motor[i]); }); to(this.wash.gain, l.wash * (1 + s.wash * (Math.random() - 0.5))); to(this.washBand.frequency, l.washHz); to(this.hiss.gain, l.hiss, 0.03); to(this.out.gain, l.master, 0.03);
  }
  /** A knock: a dull thud from the frame and a short plastic rattle. */
  hit(speed: number, at = this.ctx.currentTime): void {
    const v = knock(speed); if (v <= 0 || at - this.lastHit < S.hitGap) return; this.lastHit = at; const c = this.ctx, fade = (peak: number, t: number): GainNode => { const g = c.createGain(); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(peak, at + 0.002); g.gain.exponentialRampToValueAtTime(0.0005, at + t); g.connect(this.hits); return g; };
    const o = c.createOscillator(), end = 0.09 + 0.07 * v; o.type = 'triangle'; o.frequency.setValueAtTime(260, at); o.frequency.exponentialRampToValueAtTime(95, at + end); o.connect(fade(0.75 * v, end)); o.start(at); o.stop(at + end);
    const n = this.source(), f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1500 + 1800 * v; f.Q.value = 0.9; n.connect(f); f.connect(fade(0.9 * v, 0.05 + 0.05 * v)); n.start(at, Math.random()); n.stop(at + 0.12);
  }
}

/** Switches the sound card on and off with the flight. A browser only allows sound after a click, touch or key, so it keeps trying until then. */
export class FlightSound {
  sound: Sound | null = null; private ctx: AudioContext | null = null; private wanted = false;
  private readonly poke = (): void => { if (this.wanted && this.ctx?.state === 'suspended') void this.ctx.resume().catch(() => { /* not allowed yet */ }); };
  constructor() { for (const e of ['pointerdown', 'keydown'] as const) window.addEventListener(e, this.poke); }
  /** Sound on (flying) or off (paused, menu, switched off). */
  play(on: boolean): void {
    if (on === this.wanted && (this.ctx || !on)) return; this.wanted = on;
    if (on && !this.ctx) { try { this.ctx = new AudioContext({ latencyHint: 'interactive' }); this.sound = new Sound(this.ctx); } catch { this.ctx = null; return; /* no sound card: fly on in silence */ } }
    if (on) this.poke(); else void this.ctx?.suspend().catch(() => { /* already closed */ });
  }
  dispose(): void { this.wanted = false; for (const e of ['pointerdown', 'keydown'] as const) window.removeEventListener(e, this.poke); void this.ctx?.close().catch(() => { /* already closed */ }); this.ctx = this.sound = null; }
}
