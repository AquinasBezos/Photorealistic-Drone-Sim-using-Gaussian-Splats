import { describe, expect, it } from 'vitest';
import { HoldDetector, RestRecorder, SweepDetector, SwitchDetector, takenMap, toAxis, toSwitch, type SweepState, type SwitchState } from '../src/input/detect.ts';
import { CONTROLS, ControlReader, ProfileStore, centred, newUid, padName, parseProfile, shape, throttle, type AxisMap, type Control, type KeyValue, type ModeMap, type Profile, type SwitchMap } from '../src/input/profile.ts';
import { KeyboardInput } from '../src/input/fallback.ts';
import { SimRadio, type RadioSpec } from './simRadio.ts';
const DT = 1000 / 60;
class Clock { t = 1000; }
function sweep(r: SimRadio, k: Clock, d: SweepDetector, c: Control, o: { cycles?: number; amp?: number; also?: Control; alsoAmp?: number } = {}): SweepState {
  const start = r.stick[c], n = (o.cycles ?? 2.25) * 72, amp = o.amp ?? 1; let s: SweepState = d.feed(r.pad().axes); const old = s.problem;
  for (let i = 0; i <= n && s.kind !== 'done'; i++) { const w = Math.sin((i / 72) * 2 * Math.PI); r.stick[c] = c === 'throttle' ? -amp * Math.cos((i / 72) * 2 * Math.PI) : amp * w; if (o.also) r.stick[o.also] = (o.alsoAmp ?? 1) * w; k.t += DT; s = d.feed(r.pad().axes); if (s.problem && s.problem !== old) break; }
  r.stick[c] = start; if (o.also) r.stick[o.also] = 0; return s;
}
function hold(r: SimRadio, k: Clock, c: Control, index: number, min: number, max: number, rest: number): number { const h = new HoldDetector(rest, min, max); let s = 0; const back = r.stick[c]; for (let i = 0; i < 120 && s === 0; i++) { r.stick[c] = Math.min(1, back + i / 20); k.t += DT; s = h.feed(r.pad().axes[index], k.t); } r.stick[c] = back; return s; }
function bindSticks(spec: RadioSpec): { r: SimRadio; k: Clock; axes: Record<Control, AxisMap>; rest: number[] } {
  const r = new SimRadio(spec), k = new Clock(), rr = new RestRecorder(); let q = rr.feed(r.pad().axes, k.t); for (let i = 0; i < 60; i++) { k.t += DT; q = rr.feed(r.pad().axes, k.t); } expect(q.still).toBe(true);
  const axes = {} as Record<Control, AxisMap>;
  for (const c of CONTROLS) { const s = sweep(r, k, new SweepDetector(takenMap(axes)), c); expect(s.kind, `${c}: ${JSON.stringify(s)}`).toBe('done'); expect(s.index).toBe(spec.order.indexOf(c)); const sign = hold(r, k, c, s.index, s.min, s.max, q.rest[s.index]); expect(sign).not.toBe(0); axes[c] = toAxis(s.index, s.min, s.max, q.rest[s.index], sign); }
  return { r, k, axes, rest: q.rest };
}
const profile = (axes: Record<Control, AxisMap>, more: Partial<Profile> = {}): Profile => ({ v: 1, uid: newUid(), padId: 'radio', name: 'Test', axes, arm: null, mode: null, reset: null, fixedMode: 'angle', deadband: 0.01, expo: 0, stickMode: 2, ...more });
const RADIOS: [string, RadioSpec][] = [
  ['AETR', { order: ['roll', 'pitch', 'throttle', 'yaw'] }],
  ['TAER with pitch and yaw reversed', { order: ['throttle', 'roll', 'pitch', 'yaw'], reversed: ['pitch', 'yaw'] }],
  ['reversed throttle and 80 % travel', { order: ['yaw', 'throttle', 'roll', 'pitch'], reversed: ['throttle'], travel: 0.8 }],
  ['noisy, off-centre gimbals and a hat switch', { order: ['roll', 'pitch', 'throttle', 'yaw'], travel: 0.9, offset: 0.04, jitter: 0.012, channels: 10, hat: 9 }],
];
describe('finding the sticks', () => {
  it.each(RADIOS)('%s', (_, spec) => {
    const { r, axes } = bindSticks(spec), read = (): ReturnType<ControlReader['read']> => new ControlReader(profile(axes)).read(r.pad());
    let c = read().sticks; expect(c.throttle).toBeLessThan(0.02); for (const x of [c.roll, c.pitch, c.yaw]) expect(Math.abs(x)).toBeLessThan(0.01);
    for (const n of CONTROLS) { const b = r.stick[n]; r.stick[n] = 1; c = read().sticks; expect(c[n], n).toBeGreaterThan(0.98); for (const m of CONTROLS) if (m !== n) expect(Math.abs(c[m])).toBeLessThan(0.02); if (n !== 'throttle') { r.stick[n] = -1; expect(read().sticks[n]).toBeLessThan(-0.98); } r.stick[n] = b; }
  });
  it('complains when the stick is already used, then recovers', () => {
    const { r, k, axes } = bindSticks({ order: ['roll', 'pitch', 'throttle', 'yaw'] }), d = new SweepDetector(new Map([[2, 'throttle' as Control]])); let s = sweep(r, k, d, 'throttle');
    expect(s.problem).toEqual({ type: 'taken', index: 2, by: 'throttle' }); expect(s.kind).not.toBe('done'); for (let i = 0; i < 20; i++) s = d.feed(r.pad().axes); expect(s.problem).not.toBeNull(); s = sweep(r, k, d, 'yaw'); expect(s.kind).toBe('done'); expect(s.index).toBe(axes.yaw.index);
  });
  it('complains when two sticks move together', () => { const r = new SimRadio({ order: ['roll', 'pitch', 'throttle', 'yaw'] }), s = sweep(r, new Clock(), new SweepDetector(new Map()), 'yaw', { also: 'roll' }); expect(s.problem?.type).toBe('two'); });
  it('puts up with a little cross-talk', () => { const r = new SimRadio({ order: ['roll', 'pitch', 'throttle', 'yaw'] }), s = sweep(r, new Clock(), new SweepDetector(new Map()), 'yaw', { also: 'throttle', alsoAmp: 0.15 }); expect(s.kind).toBe('done'); expect(s.index).toBe(3); });
  it('says when the stick did not go far enough, and needs two full strokes', () => { const r = new SimRadio({ order: ['roll', 'pitch', 'throttle', 'yaw'] }); expect(sweep(r, new Clock(), new SweepDetector(new Map()), 'yaw', { amp: 0.35 }).kind).toBe('short'); expect(sweep(r, new Clock(), new SweepDetector(new Map()), 'yaw', { cycles: 1 }).kind).toBe('moving'); });
  it('ignores noise alone', () => { const r = new SimRadio({ order: ['roll', 'pitch', 'throttle', 'yaw'], jitter: 0.02 }), d = new SweepDetector(new Map()); for (let i = 0; i < 1200; i++) expect(d.feed(r.pad().axes).kind).toBe('waiting'); });
});
const run = (r: SimRadio, k: Clock, d: SwitchDetector, ms: number): SwitchState => { let s = d.feed(r.pad(), k.t); for (let t = 0; t < ms; t += DT) { k.t += DT; s = d.feed(r.pad(), k.t); } return s; };
describe('direction', () => {
  it('waits for the stick to come back after a sweep', () => { const h = new HoldDetector(0, -1, 1); let t = 0, s = 0; for (; t < 1500; t += DT) s ||= h.feed(-1, t); expect(s).toBe(0); for (; t < 1700; t += DT) s ||= h.feed(0.02, t); for (; t < 2600; t += DT) s ||= h.feed(0.97, t); expect(s).toBe(1); });
  it('needs a steady push, and works for a throttle resting at one end', () => { const h = new HoldDetector(1, -1, 1); let s = 0; for (let t = 0; t < 3000; t += DT) s ||= h.feed(t % 600 < 300 ? 1 : -1, t); expect(s).toBe(0); for (let t = 3000; t < 4000; t += DT) s ||= h.feed(-0.95, t); expect(s).toBe(-1); });
});
describe('finding the switches', () => {
  const sticks = new Map<number, Control>([[0, 'roll'], [1, 'pitch'], [2, 'throttle'], [3, 'yaw']]), spec: RadioSpec = { order: ['roll', 'pitch', 'throttle', 'yaw'] };
  it('two-way switch on a channel', () => { const r = new SimRadio(spec), k = new Clock(), d = new SwitchDetector(r.pad(), sticks, []); run(r, k, d, 300); r.aux[4] = 1; const m = toSwitch(run(r, k, d, 400))!; expect(m.source).toEqual({ kind: 'axis', index: 4 }); expect(m.momentary).toBe(false); expect(m.off).toBeCloseTo(-1, 1); expect(m.on).toBeCloseTo(1, 1); });
  it('three-way switch on a channel', () => { const r = new SimRadio(spec), k = new Clock(), d = new SwitchDetector(r.pad(), sticks, []); for (const v of [0, 1, 0, -1]) { r.aux[5] = v; run(r, k, d, 400); } const s = run(r, k, d, 100); expect(s.source).toEqual({ kind: 'axis', index: 5 }); expect(s.positions.map(v => Math.round(v) + 0)).toEqual([-1, 0, 1]); });
  it('latching switch and push button as buttons', () => {
    const r = new SimRadio(spec), k = new Clock(); let d = new SwitchDetector(r.pad(), sticks, []); r.buttons[3] = true; let m = toSwitch(run(r, k, d, 1200))!; expect(m).toEqual({ source: { kind: 'buttons', indices: [3] }, off: -1, on: 3, momentary: false });
    d = new SwitchDetector(r.pad(), sticks, [{ name: 'ARM', source: m.source }]); r.buttons[7] = true; run(r, k, d, 150); r.buttons[7] = false; m = toSwitch(run(r, k, d, 400))!; expect(m.source).toEqual({ kind: 'buttons', indices: [7] }); expect(m.momentary).toBe(true);
  });
  it('three positions as separate buttons', () => { const r = new SimRadio(spec), k = new Clock(); r.buttons[10] = true; const d = new SwitchDetector(r.pad(), sticks, []); for (const i of [11, 12]) { r.buttons.fill(false); r.buttons[i] = true; run(r, k, d, 900); } const s = run(r, k, d, 100); expect([...(s.source as { indices: number[] }).indices].sort()).toEqual([10, 11, 12]); expect(s.positions.length).toBe(3); expect(s.momentary).toBe(false); });
  it('refuses sticks and switches already used', () => {
    const r = new SimRadio(spec), k = new Clock(); let d = new SwitchDetector(r.pad(), sticks, []); r.stick.roll = 1; let s = run(r, k, d, 300); expect(s.source).toBeNull(); expect(s.problem).toContain('ROLL'); r.stick.roll = 0; r.aux[4] = 1; s = run(r, k, d, 300); expect(s.source).toEqual({ kind: 'axis', index: 4 });
    d = new SwitchDetector(r.pad(), sticks, [{ name: 'ARM', source: { kind: 'axis', index: 4 } }]); r.aux[4] = -1; s = run(r, k, d, 300); expect(s.source).toBeNull(); expect(s.problem).toContain('ARM'); s = run(r, k, d, 3500); expect(s.problem).toBeNull(); r.aux[4] = 1; s = run(r, k, d, 300); expect(s.problem).toContain('ARM');
  });
});
const A = (index: number): AxisMap => ({ index, min: -1, max: 1, center: 0, invert: false }), AX = { roll: A(0), pitch: A(1), throttle: A(2), yaw: A(3) };
describe('reading controls in flight', () => {
  const pad = (axes: number[], on: number[] = []): { id: string; axes: number[]; buttons: boolean[] } => ({ id: 'radio', axes, buttons: Array.from({ length: 16 }, (_, i) => on.includes(i)) });
  it('arm, mode and reset switches', () => {
    const arm: SwitchMap = { source: { kind: 'axis', index: 4 }, off: -1, on: 1, momentary: false }, mode: ModeMap = { source: { kind: 'axis', index: 5 }, momentary: false, positions: [{ value: -1, mode: 'angle' }, { value: 0, mode: 'unused' }, { value: 1, mode: 'acro' }] }, reset: SwitchMap = { source: { kind: 'buttons', indices: [2] }, off: -1, on: 2, momentary: true };
    const c = new ControlReader(profile(AX, { arm, mode, reset })), base = [0, 0, -1, 0]; let q = c.read(pad([...base, -1, -1])); expect([q.arm, q.mode, q.reset]).toEqual([false, 'angle', false]); q = c.read(pad([...base, 1, 1], [2])); expect([q.arm, q.mode, q.reset]).toEqual([true, 'acro', true]); q = c.read(pad([...base, 1, 0], [2])); expect([q.mode, q.reset]).toEqual(['acro', false]); // an unused position keeps the last mode
  });
  it('a push button toggles arm', () => { const c = new ControlReader(profile(AX, { arm: { source: { kind: 'buttons', indices: [1] }, off: -1, on: 1, momentary: true } })), s = [0, 0, -1, 0], seq = [[], [1], [1], [], [1], []].map(b => c.read(pad(s, b)).arm); expect(seq).toEqual([false, true, true, true, false, false]); });
  it('deadband and expo are continuous and reach full stick', () => { expect(shape(0.01, 0.01, 0)).toBe(0); expect(shape(1, 0.05, 0.5)).toBeCloseTo(1, 9); expect(shape(-1, 0.05, 0.5)).toBeCloseTo(-1, 9); let last = -1.01; for (let x = -1; x <= 1; x += 0.001) { const y = shape(x, 0.05, 0.6); expect(y).toBeGreaterThanOrEqual(last - 1e-12); expect(y - last).toBeLessThan(0.02); last = y; } });
  it('ranges are clamped and survive missing channels', () => { const a: AxisMap = { index: 0, min: -0.5, max: 0.9, center: 0.1, invert: false }; expect(centred(a, 2)).toBe(1); expect(centred(a, -2)).toBe(-1); expect(centred(a, 0.1)).toBe(0); expect(throttle(a, -9)).toBe(0); expect(throttle({ ...a, invert: true }, -9)).toBe(1); const q = new ControlReader(profile(AX)).read({ id: 'radio', axes: [], buttons: [] }); expect(Object.values(q.sticks).every(Number.isFinite)).toBe(true); });
});
class Mem implements KeyValue { m = new Map<string, string>(); getItem(k: string): string | null { return this.m.get(k) ?? null; } setItem(k: string, v: string): void { this.m.set(k, v); } }
describe('saved profiles', () => {
  it('keeps several per radio and remembers the chosen one', () => { const kv = new Mem(), s = new ProfileStore(kv), a = profile(AX, { name: 'A' }), b = profile(AX, { name: 'B' }); s.save(a); s.save(b); s.use(a); const t = new ProfileStore(kv); expect(t.forPad('radio').length).toBe(2); expect(t.active('radio')?.name).toBe('A'); t.remove(a.uid); expect(new ProfileStore(kv).active('radio')?.name).toBe('B'); expect(t.active('other')).toBeNull(); });
  it('exports and imports, and rejects bad files', () => {
    const s = new ProfileStore(new Mem()), a = profile(AX, { arm: { source: { kind: 'buttons', indices: [1] }, off: -1, on: 1, momentary: true } }); s.save(a); const j = JSON.stringify(a), b = s.import(j); expect(b.uid).not.toBe(a.uid); expect({ ...b, uid: '' }).toEqual({ ...a, uid: '' });
    for (const bad of ['{', '[]', '{"v":2}', JSON.stringify({ ...a, axes: { ...AX, yaw: A(0) } }), JSON.stringify({ ...a, axes: { ...AX, yaw: { ...A(3), min: 'x' } } }), JSON.stringify({ ...a, deadband: 5 })]) expect(() => s.import(bad)).toThrow(); expect(s.all().length).toBe(2);
    expect(parseProfile({ ...a, name: '<b>'.repeat(40), extra: { __proto__: 1 } }).name.length).toBeLessThanOrEqual(40);
  });
  it('survives blocked or damaged storage', () => { const no: KeyValue = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } }, s = new ProfileStore(no); s.save(profile(AX)); expect(s.persistent).toBe(false); expect(s.all().length).toBe(1); const kv = new Mem(); kv.setItem('whoop.radio.v1', '{"profiles":[{"v":1},7],"active":{"x":"y"}}'); expect(new ProfileStore(kv).all().length).toBe(0); });
  it('shortens controller names', () => { expect(padName('EdgeTX Radiomaster Pocket Joystick (Vendor: 1209 Product: 4f54)')).toBe('EdgeTX Radiomaster Pocket Joystick'); expect(padName('1209-4f54-EdgeTX Joystick')).toBe('EdgeTX Joystick'); expect(padName('Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 02fd)')).toBe('Xbox Wireless Controller'); });
});
describe('keyboard', () => {
  it('arms without lifting off, climbs, then springs back to hover', () => {
    const k = new KeyboardInput(), run = (s: number): ReturnType<KeyboardInput['read']> => { let c = k.read(1 / 60); for (let t = 0; t < s; t += 1 / 60) c = k.read(1 / 60); return c; };
    expect(run(0.5)).toMatchObject({ arm: false, mode: 'angle', sticks: { throttle: 0 } }); k.key('Space', true); k.key('Space', false); expect(run(1)).toMatchObject({ arm: true, sticks: { throttle: 0 } });
    k.key('KeyW', true); const up = run(1).sticks.throttle; k.key('KeyW', false); const hover = run(1).sticks.throttle; expect(up).toBeGreaterThan(hover + 0.1); expect(hover).toBeCloseTo(k.hover, 2); expect(hover).toBeCloseTo(0.285, 1); k.key('ArrowUp', true); expect(run(1).sticks.pitch).toBeGreaterThan(0.4); k.release(); expect(Math.abs(run(1).sticks.pitch)).toBeLessThan(0.01);
    k.key('KeyM', true); expect(run(0).mode).toBe('acro'); k.key('KeyR', true); expect(k.read(1 / 60).reset).toBe(true); expect(k.read(1 / 60).reset).toBe(false); k.key('Space', true); expect(run(0.1)).toMatchObject({ arm: false, sticks: { throttle: 0 } }); expect(k.key('KeyQ', true)).toBe(false);
  });
});
describe('keyboard arming', () => {
  it('arms even when Space and W arrive in the same frame', () => { for (const dt of [1 / 120, 1 / 60, 1 / 20]) { const k = new KeyboardInput(); k.key('Space', true); k.key('KeyW', true); const first = k.read(dt); expect(first.arm).toBe(true); expect(first.sticks.throttle, `frame of ${dt} s`).toBe(0); expect(k.read(dt).sticks.throttle).toBeGreaterThan(0); } });
});
describe('turtle mode controls', () => {
  it('M goes round all three on the ground and skips turtle in the air; T switches it; R leaves it', () => {
    const k = new KeyboardInput(), tap = (c: string): string => { k.key(c, true); k.key(c, false); return k.read(1 / 60).mode; };
    expect([tap('KeyM'), tap('KeyM'), tap('KeyM')]).toEqual(['acro', 'turtle', 'angle']); expect([tap('KeyM'), tap('KeyT'), tap('KeyT')]).toEqual(['acro', 'turtle', 'acro']); tap('KeyT'); expect(tap('KeyR')).toBe('acro'); tap('Space'); expect([tap('KeyM'), tap('KeyM')]).toEqual(['angle', 'acro']);
  });
  it('keys push further only when armed in turtle mode', () => { const k = new KeyboardInput(), run = (): number => { let r = 0; k.key('ArrowRight', true); for (let i = 0; i < 60; i++) r = k.read(1 / 60).sticks.roll; return r; }; k.key('KeyT', true); expect(run()).toBeLessThan(0.5); k.key('Space', true); expect(run()).toBeCloseTo(0.63, 2); k.disarm(); expect(run()).toBeLessThan(0.5); });
  it('a radio switch can select it, and old profiles still load', () => { const mode: ModeMap = { source: { kind: 'axis', index: 5 }, momentary: false, positions: [{ value: -1, mode: 'angle' }, { value: 0, mode: 'acro' }, { value: 1, mode: 'turtle' }] }, p = parseProfile(JSON.parse(JSON.stringify(profile(AX, { mode })))); expect(p.mode?.positions.map(x => x.mode)).toEqual(['angle', 'acro', 'turtle']); expect(new ControlReader(p).read({ id: 'radio', axes: [0, 0, -1, 0, -1, 1], buttons: [] }).mode).toBe('turtle'); expect(parseProfile({ ...p, fixedMode: 'turtle' }).fixedMode).toBe('angle'); });
});
