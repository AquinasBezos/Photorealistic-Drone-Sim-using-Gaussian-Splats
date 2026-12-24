import * as THREE from 'three';
import type { SplatMesh, SparkRenderer } from '@sparkjsdev/spark';
import { FlightSound } from '../audio/sound.ts';
import { CRASH_DISARM, STARTS, type StartPad } from '../config/flight.ts';
import { fpsOf, tuneFrom, type Settings, type SettingsStore } from '../config/settings.ts';
import { CAMERA_AT, FRAME_H, FRAME_W, pickTier, TIERS, type Tier, type VideoSettings } from '../config/video.ts';
import type { ProfileStore } from '../input/profile.ts';
import { AnalogVideo, flatHalf } from '../render/analog.ts';
import { OsdPicture, layout } from '../render/osd.ts';
import { Pacer } from '../render/pacer.ts';
import { loadScan, rowMajor } from '../render/scan.ts';
import { makeSplatRenderer, ScenePass } from '../render/splatRenderer.ts';
import type { Contact } from '../sim/drone.ts';
import { DistanceField, loadGrid } from '../sim/grid.ts';
import { QualityField } from '../sim/quality.ts';
import { linkNumbers, SignalModel } from '../sim/signal.ts';
import { floorAt } from '../race/track.ts';
import { Simulator } from '../sim/simulator.ts';
import { shownThrottle } from '../sim/throttle.ts';
import { h, say } from '../ui/dom.ts';
import { GogglesStrip } from '../ui/goggles.ts';
import { NoisePanel } from '../ui/noisePanel.ts';
import { PausePanel } from '../ui/pause.ts';
import { PilotInput } from './pilotInput.ts';
import { GateWorld } from '../race/gateWorld.ts';
import type { Race } from '../race/hub.ts';
import { clock, LapTimer } from '../race/timer.ts';
import { GateView, seenFrom } from '../render/gates.ts';
import { RaceHud } from '../ui/raceHud.ts';

export interface FlightOptions { store: ProfileStore; settings: SettingsStore; onMenu: () => void; onSettings: () => void; onRadio: () => void }
const REFUSED: Record<string, string> = { THROTTLE: 'Throttle is up. Pull it down, then arm again.', ANGLE: 'Not level, so it will not arm. Use turtle mode to flip over, or go back to the start.' };

/** The graphics chip the browser draws with, or '' if it will not say. */
function chipName(): string { const gl = document.createElement('canvas').getContext('webgl2', { powerPreference: 'high-performance' }), x = gl?.getExtension('WEBGL_debug_renderer_info'), name = gl && x ? String(gl.getParameter(x.UNMASKED_RENDERER_WEBGL)) : ''; gl?.getExtension('WEBGL_lose_context')?.loseContext(); return name; }

/** The address wins, then the setting, then a guess from the device. */
let chip: string | null = null; const tierFor = (s: Settings): Tier => (/[?&](tier=|mobile)/.test(location.search) || s.tier === 'auto' ? pickTier(location.search, matchMedia('(pointer: coarse)').matches, chip ??= chipName()) : TIERS[s.tier]);

/** The hall, the drone and its video link. */
export class Flight {
  readonly el: HTMLElement; sim: Simulator; readonly signal: SignalModel; readonly world: DistanceField; readonly video: VideoSettings; readonly input: PilotInput; readonly tier: Tier;
  /** for tests and screenshots: holds the camera at x, y, z, yaw, pitch (degrees) and stops the physics */ pose: [number, number, number, number, number] | null = null;
  frameMs = 16; private readonly o: FlightOptions; private readonly renderer: THREE.WebGLRenderer; private readonly scene = new THREE.Scene(); private readonly cam = new THREE.PerspectiveCamera(90, FRAME_W / FRAME_H, 0.01, 120); private readonly flat: ScenePass; private readonly analog = new AnalogVideo(); private readonly spark: SparkRenderer;
  private readonly panel: NoisePanel; private readonly hint = h('p.fly-hint', { role: 'status', 'aria-live': 'polite' }); private wanted = true; private message = ''; private messageUntil = 0; private last = 0; private running = false; private readonly tilt = new THREE.Quaternion();

  static async load(host: HTMLElement, o: FlightOptions, progress: (f: number) => void): Promise<Flight> {
    const tier = tierFor(o.settings.now);
    const grid = await loadGrid('assets/collision.bin'), [quality, scan] = await Promise.all([loadGrid('assets/quality.bin').then(g => new QualityField(g.head, g.data)), loadScan(tier.scan, grid.head.transform, progress)]);
    return new Flight(host, o, new DistanceField(grid.head, grid.data), quality, scan, tier);
  }
  private constructor(host: HTMLElement, o: FlightOptions, world: DistanceField, quality: QualityField, scan: SplatMesh, tier: Tier) {
    this.o = o; this.hud = new RaceHud(o.settings); this.tier = tier; this.world = world; this.video = o.settings.now.video; this.sim = this.build(); this.signal = new SignalModel(quality, world, [this.pad.x, 1, this.pad.z]);
    this.renderer = new THREE.WebGLRenderer({ antialias: false, depth: false, powerPreference: 'high-performance', preserveDrawingBuffer: true }); this.renderer.setPixelRatio(1); this.renderer.setSize(FRAME_W, FRAME_H, false); this.renderer.domElement.className = 'fly-video';
    this.flat = new ScenePass(this.renderer, tier.w, tier.h); this.scene.background = new THREE.Color(0x0b0d10); this.spark = makeSplatRenderer(this.renderer, world.head.transform.scale, { maxStdDev: tier.reach }); this.scene.add(this.spark, scan, this.gates.group); this.scan = scan;
    this.panel = new NoisePanel(this); const touch = h('div.fly-touch'); this.input = new PilotInput(o.store, touch);
    this.el = h('main.fly', { 'aria-label': 'Flying the Dyson Centre' }, h('div.fly-stage', {}, this.renderer.domElement, this.strip.el, this.hud.el), this.hint, touch, this.panel.el, h('button.fly-exit', { type: 'button', onclick: () => this.pause() }, 'Pause')); host.append(this.el);
    this.paused = new PausePanel(this.el, { resume: () => this.resume(), restart: () => { this.respawn(); this.resume(); }, settings: () => this.o.onSettings(), radio: () => this.o.onRadio(), menu: () => this.o.onMenu() }); this.respawn();
  }
  /** start pad in use */ pad: StartPad = STARTS[0]; private scan!: SplatMesh; private setup = '';
  /** A drone with the battery and tune from the settings. */
  private build(): Simulator {
    const s = this.o.settings.now, r = this.race, battery = r?.battery ?? s.battery; this.setup = this.wants(); const sim = new Simulator(r ? new GateWorld(this.world, r.track.gates) : this.world, tuneFrom(s), { battery, crashDisarm: CRASH_DISARM });
    if (r) { const t = this.timer = new LapTimer(r.track); sim.watch = t.step; t.onLap = ms => { this.tell(`${clock(ms)}${ms === t.bestMs && t.laps > 1 ? ', your best yet' : ''}`, 2.5); r.lap(ms); }; } else this.timer = null; return sim;
  }
  /** Everything that needs a new drone when it changes. */ private wants(): string { const s = this.o.settings.now; return JSON.stringify([this.race?.battery ?? s.battery, this.race?.key, s.tune, s.rates, s.pid, s.angleLimitDeg, s.throttle]); }
  /** The race being flown, or null for free flight. Set it before start(). */ race: Race | null = null; timer: LapTimer | null = null; private readonly gates = new GateView(); private readonly hud: RaceHud;
  setRace(r: Race | null): void {
    if (this.race) this.race.onRows = this.race.onBest = this.race.onNote = null; this.race = r; this.gates.set(r?.track.gates ?? []); this.gates.next(null, undefined); this.hud.set(r); if (!r) return;
    r.onRows = () => { this.hud.rows(); if (this.open && this.wants() !== this.setup) { this.apply(); this.tell('The leader changed the battery', 4); } }; r.onBest = (name, ms, me) => this.hud.flash(me ? `You set the best time: ${clock(ms)}` : `${name} set the best time: ${clock(ms)}`); r.onNote = t => this.hud.flash(t);
  }
  /** Takes over changed settings. A new battery or tune means a new drone on the pad. */
  private apply(): void {
    const s = this.o.settings.now, pad = this.race?.pad ?? STARTS.find(p => p.id === s.start) ?? STARTS[0], old = this.setup, moved = pad !== this.pad; this.pad = pad; if (moved) this.signal.moveTo([pad.x, 1, pad.z]);
    const now = this.wants(); if (now !== old) this.sim = this.build(); if (moved || now !== old) this.respawn();
  }
  /** False when the settings ask for the other version of the scan. */
  fits(s: Settings): boolean { return tierFor(s) === this.tier; }
  dispose(): void { this.stop(); this.audio.dispose(); this.paused.dispose(); this.osd.dispose(); this.scan.dispose(); this.gates.dispose(); this.hud.dispose(); this.analog.dispose(); this.flat.target.dispose(); this.renderer.dispose(); this.renderer.forceContextLoss(); this.el.remove(); }
  respawn(): void { const p = this.pad; this.sim.disarm(); this.timer?.reset(); const y = floorAt(this.world, p.x, p.z); this.sim.place(p.x, y + 0.02, p.z, (p.yawDeg * Math.PI) / 180); this.signal.reset(); this.flightS = this.recordS = this.armedFor = 0; this.analog.faults.reset(); this.input.disarm(); }
  /** display */ readonly osd = new OsdPicture(); private readonly strip = new GogglesStrip(); private readonly paused: PausePanel; private flightS = 0; private recordS = 0; private armedFor = 0; private clock = 0; private open = false;
  readonly audio = new FlightSound(); private readonly pacer = new Pacer(); private lock: WakeLockSentinel | null = null;
  get isPaused(): boolean { return this.open && !this.running; }
  private readonly onKey = (e: KeyboardEvent): void => {
    if (e.code === 'F3') { e.preventDefault(); this.panel.toggle(); } else if (e.code === 'Escape') { if (this.running) this.pause(); else if (!this.paused.counting) this.resume(); else this.paused.show(); } else if (e.code === 'KeyL' && !e.repeat) this.hud.toggle(); else if (e.code === 'KeyN' && !e.repeat && !(e.target as HTMLElement | null)?.matches?.('input')) { this.video.noise = !this.video.noise; this.panel.sync(); }
  };
  private readonly onHide = (): void => { if (document.hidden) this.pause(); };
  /** Freezes the last picture and everything behind it. */
  pause(): void { if (!this.running) return; this.running = false; if (this.timer?.running) { this.timer.reset(); this.tell('Paused, so that lap does not count', 5); } this.renderer.setAnimationLoop(null); this.input.hold(); this.audio.play(false); this.awake(false); this.paused.show(); }
  private resume(): void { const go = (): void => { this.paused.hide(); this.running = true; this.input.start(false); this.awake(true); this.last = performance.now(); this.renderer.setAnimationLoop(this.frame); }; if (this.sim.fc.armed) this.paused.countdown(go); else go(); }
  start(): void { if (this.open) return; this.open = this.running = true; document.addEventListener('visibilitychange', this.onHide); this.paused.hide(); this.el.hidden = false; this.wanted = true; this.apply(); this.input.start(); this.awake(true); window.addEventListener('keydown', this.onKey); this.last = performance.now(); this.renderer.setAnimationLoop(this.frame); }
  stop(): void { if (!this.open) return; this.open = this.running = false; document.removeEventListener('visibilitychange', this.onHide); this.paused.hide(); this.renderer.setAnimationLoop(null); window.removeEventListener('keydown', this.onKey); this.sim.disarm(); this.input.stop(); this.audio.play(false); this.awake(false); this.el.hidden = true; }

  /** Resolves once the scan is really on screen: the first sort runs in a worker and can take a second on a busy computer. */
  async drawn(timeoutMs = 8000): Promise<void> { for (const t0 = performance.now(); this.spark.activeSplats === 0 && performance.now() - t0 < timeoutMs;) await new Promise(r => setTimeout(r, 50)); await new Promise(r => setTimeout(r, 100)); }
  private tell(t: string, seconds = 3): void { this.message = t; this.messageUntil = performance.now() + seconds * 1000; }
  private readonly frame = (now: number): void => {
    if (!this.pacer.due(now, fpsOf(this.o.settings.now.fps))) return; const dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000)); this.last = now; this.frameMs += (dt * 1000 - this.frameMs) * 0.05;
    const d = this.sim.drone, hits = this.pose ? [] : this.fly(now, dt); this.look(); const half = flatHalf(this.video.fovDeg), p = this.cam.position;
    this.signal.update(dt, [p.x, p.y, p.z], rowMajor(this.cam), Math.atan(half.x), Math.atan(half.y), d.volts, hits, this.video); this.hear(hits);
    this.clock += dt; this.recordS += dt; if (this.sim.fc.armed) { if (!this.sim.fc.flipping) this.flightS += dt; this.armedFor += dt; } else this.armedFor = 0; this.letters(); this.guide(half); this.draw(dt); this.panel.update(); const idle = !this.sim.fc.armed && !this.pose; say(this.hint, now < this.messageUntil ? this.message : idle ? this.waiting() : this.sim.fc.flipping ? this.turning() : ''); this.hint.hidden = !this.hint.textContent;
  };
  /** hint while armed in turtle mode */
  private turning(): string { const k = this.input.kind, up = this.sim.drone.upright; return up ? (k === 'keyboard' ? 'Right way up. Space to disarm' : 'Right way up. Disarm') : k === 'keyboard' ? 'Hold an arrow key until it flips over' : 'Ease the roll or pitch stick to one side until it flips over'; }
  private waiting(): string {
    const k = this.input.kind, d = this.sim.drone, crash = d.crashed ? 'Crashed. ' : '';
    if (this.sim.fc.turtle) return d.upright ? (k === 'keyboard' ? 'Press T to leave turtle mode, then Space to arm' : 'Leave turtle mode, then arm') : k === 'keyboard' ? 'Turtle mode: Space to arm, then hold an arrow key' : 'Turtle mode: arm, then ease the roll or pitch stick to one side';
    if (!d.upright) return crash + (k === 'touch' ? 'Press Reset, or choose Turtle to flip over' : 'Press R to start again, or T for turtle mode');
    if (d.crashed) return k === 'touch' ? 'Crashed. Press Reset.' : 'Crashed. Press R, or your reset switch.'; return this.input.kind === 'radio' ? `${this.input.name}: flip your arm switch, or press Space` : this.input.kind === 'touch' ? 'Press Arm, then push the left stick up' : 'Space to arm, W to lift off'; }
  private fly(now: number, dt: number): Contact[] {
    const s = this.sim, d = s.drone, c = this.input.read(now, dt, 1 - d.mah / d.spec.capacityMah); s.fc.select(c.mode); if (c.reset) { this.respawn(); this.wanted = c.arm === true; return []; }
    if (c.arm && !this.wanted) { const no = s.arm(c.sticks.throttle); if (no) { this.tell(REFUSED[no] ?? no); this.input.disarm(); } else this.messageUntil = 0; } else if (!c.arm) s.disarm();
    if (this.input.kind === 'keyboard' && s.fc.curve) c.sticks.throttle = s.fc.curve.toStick(c.sticks.throttle); /* keys aim at a throttle, not at a stick position */
    this.wanted = c.arm === true; const was = s.fc.armed, hits = s.advance(dt, c.sticks); if (was && !s.fc.armed) this.input.disarm(); return hits;
  }
  /** Camera from the drone, or from the fixed pose. */
  private look(): void {
    const c = this.cam, v = this.video, half = flatHalf(v.fovDeg); c.fov = (Math.atan(half.y) * 360) / Math.PI; c.updateProjectionMatrix();
    if (this.pose) { const [x, y, z, yaw, pitch] = this.pose; c.position.set(x, y, z); c.rotation.set((pitch * Math.PI) / 180, (yaw * Math.PI) / 180, 0, 'YXZ'); c.updateMatrixWorld(); return; }
    const p = this.sim.viewPos, q = this.sim.viewQ; c.quaternion.set(q[0], q[1], q[2], q[3]); c.position.set(CAMERA_AT[0], CAMERA_AT[1], CAMERA_AT[2]).applyQuaternion(c.quaternion); c.position.x += p[0]; c.position.y += p[1]; c.position.z += p[2];
    c.quaternion.multiply(this.tilt.setFromAxisAngle(new THREE.Vector3(1, 0, 0), (v.tiltDeg * Math.PI) / 180)); c.updateMatrixWorld();
  }
  private hear(hits: readonly Contact[]): void {
    const a = this.o.settings.now.audio, s = this.audio.sound, v = this.video; this.audio.play(a.on); if (!s || !a.on) return; s.update({ motor: this.sim.drone.motor, wash: this.sim.drone.wash, noise: v.link === 'analog' ? this.noise ?? 0 : 0 /* only analog hisses */ }, a); let hard = 0; for (const h of hits) hard = Math.max(hard, h.speed); s.hit(hard);
  }
  /** Keeps the screen on while flying: moving a radio's sticks does not count as using the computer. */
  private awake(on: boolean): void { if (!on) { void this.lock?.release(); this.lock = null; } else void navigator.wakeLock?.request('screen').then(l => { if (this.running) this.lock = l; else void l.release(); }, () => { /* not allowed: the screen may dim */ }); }
  /** Fills in the flight display and the goggles strip. */
  private letters(): void {
    const s = this.sim, d = s.drone, g = this.signal, n = this.noise ?? 0, o = this.o.settings.now.osd, link = linkNumbers(g.distanceM, g.solidM, n), p = d.pos;
    this.osd.draw(layout({ ...link, amps: d.amps, throttle: shownThrottle(s.fc.stick), armed: s.fc.armed, crashed: d.crashed, mode: s.fc.mode, turtle: s.fc.flipping ? 'active' : s.fc.turtle ? 'ready' : 'off', mah: d.mah, capacityMah: d.spec.capacityMah, volts: d.volts, restVolts: d.restVolts, flightS: this.flightS, speedMs: Math.hypot(d.vel[0], d.vel[1], d.vel[2]), altitudeM: p[1], rollDeg: d.rollDeg, pitchDeg: d.pitchDeg, armedFor: this.armedFor }, o, this.clock % 0.6 < 0.4));
    const strip = o.strip && this.video.link === 'digital'; this.strip.el.hidden = !strip; if (strip) this.strip.draw({ noise: n, volts: d.volts, recordS: this.recordS, frameMs: this.frameMs });
  }
  /** how broken the picture is, 0..1, or null for the clean picture */ private get noise(): number | null { const v = this.video; return v.noise ? v.manual ?? this.signal.terms.total : null; }
  /** Marks the next gate and points to it when it is out of sight. */
  private guide(half: { x: number; y: number }): void { const t = this.timer, r = this.race; if (!t || !r) return; const s = r.track.route[t.next], g = r.track.gates.find(x => x.id === s?.gate); this.gates.next(r.track, s); this.cam.matrixWorldInverse.copy(this.cam.matrixWorld).invert(); this.hud.update(t, g ? seenFrom(this.cam, g) : null, Math.atan(half.x), Math.atan(half.y)); }
  private draw(dt: number): void { const v = this.video, noise = this.noise; this.analog.render(this.renderer, this.flat.render(this.scene, this.cam), noise, dt, v.fovDeg, v.fisheye, this.osd.texture, v.link); }
}
