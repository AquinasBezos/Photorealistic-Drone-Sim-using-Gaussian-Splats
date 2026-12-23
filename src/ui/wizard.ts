import { HoldDetector, RestRecorder, SweepDetector, SwitchDetector, takenMap, toAxis, toSwitch, type SweepState, type SwitchState } from '../input/detect.ts';
import { KeyboardInput, TouchInput } from '../input/fallback.ts';
import { PadSource, type LivePad } from '../input/pads.ts';
import { CONTROLS, ControlReader, centred, newUid, padName, shape, sourceName, throttle, type AxisMap, type Control, type Controls, type ModeChoice, type Profile, type ProfileStore, type RawPad, type Source, type StickMode, type SwitchMap } from '../input/profile.ts';
import { Chrome, frame, frameOrbs, frameScale } from './chrome.ts';
import { h, say } from './dom.ts';
import { ChannelMeters, CurveFigure, StickFigure, type Demo } from './figures.ts';
import type { MiniQuad } from './miniQuad.ts';

type StepId = 'radio' | 'rest' | Control | 'arm' | 'mode' | 'reset' | 'feel' | 'test';
const STEPS: readonly [StepId, string][] = [['radio', 'Radio'], ['rest', 'Centre'], ['throttle', 'Throttle'], ['yaw', 'Yaw'], ['pitch', 'Pitch'], ['roll', 'Roll'], ['arm', 'Arm switch'], ['mode', 'Mode switch'], ['reset', 'Reset switch'], ['feel', 'Stick feel'], ['test', 'Try and save']];
const MOVE: Record<Control, { sweep: string; push: string }> = {
  throttle: { sweep: 'fully up and down, twice', push: 'up' }, yaw: { sweep: 'fully left and right, twice', push: 'right' },
  pitch: { sweep: 'fully forward and back, twice', push: 'forward' }, roll: { sweep: 'fully left and right, twice', push: 'right' },
};
const SHORT: Record<Control, string> = { throttle: 'THR', yaw: 'YAW', pitch: 'PIT', roll: 'ROL' };
const ANGLE = 'Angle (levels itself)', ACRO = 'Acro (no levelling)', TURTLE = 'Turtle (flips over after a crash)';
type Draft = Omit<Profile, 'v' | 'axes'> & { axes: Partial<Record<Control, AxisMap>> };
interface Action { label: string; run: () => void; main?: boolean; ready?: () => boolean }
interface View {
  title: string; text: string; body?: (Node | null)[]; actions: Action[]; demo?: Demo; leave?: () => void; /** works without the radio */ free?: boolean; /** no radio involved: hide the channel meters */ bare?: boolean;
  tick?: (pad: RawPad | null, now: number, dt: number) => void;
}
export interface WizardOptions { store: ProfileStore; onClose?: () => void; onFly?: () => void }

export class RadioWizard {
  readonly el: HTMLElement;
  private readonly store: ProfileStore; private readonly pads = new PadSource(); private readonly onClose: (() => void) | undefined; private readonly onFly: (() => void) | undefined;
  private view: View | null = null; private step: StepId | 'home' = 'home'; private draft: Draft | null = null; private rest: number[] = []; private slot = -1; private editing = false;
  private readonly title = h('h1'); private readonly text = h('p.lead'); private readonly body = h('div.body'); private readonly foot = h('div.keys'); private readonly rail = h('ol.rail'); private readonly nav = h('nav', { 'aria-label': 'Steps' }, this.rail);
  private readonly strip = h('span.lcd-name'); private readonly lost = h('div.lost', { role: 'alert', hidden: true }); private readonly status = h('p.status', { role: 'status', 'aria-live': 'polite' });
  private readonly figure = new StickFigure(2); private readonly meters = new ChannelMeters(h('div.eq'));
  private hot = -1; private raf = 0; private last = 0; private actions: { el: HTMLButtonElement; a: Action }[] = [];

  constructor(host: HTMLElement, o: WizardOptions) {
    this.store = o.store; this.onClose = o.onClose; this.onFly = o.onFly; const chassis = 
      h('div.chassis', {},
      h('header.crown', {}, h('span.plate', {}, 'Radio setup'), h('div.lcd', {}, this.strip), this.onClose ? this.small('Close', () => this.onClose?.()) : null),
      h('div.deck', {}, this.nav,
        h('div.bezel', {}, h('section.screen', {}, h('div.screen-in', {}, this.title, this.text, this.figure.el, this.body, this.status), this.lost)),
        h('aside', { 'aria-label': 'Live channels' }, h('h2', {}, 'Channels'), this.meters.el)),
      this.foot);
    this.el = h('main.y2k', {}, chassis); this.chrome = [new Chrome(chassis, (w, hh) => frame(w, hh, frameScale(w, hh))), new Chrome(chassis, (w, hh) => frameOrbs(w, hh, frameScale(w, hh)), true)];
    host.append(this.el); this.home(); this.raf = requestAnimationFrame(this.loop);
  }
  private readonly chrome: Chrome[];
  dispose(): void { for (const c of this.chrome) c.dispose(); cancelAnimationFrame(this.raf); this.view?.leave?.(); this.el.remove(); }
  /** for tests */
  get state(): { step: string; draft: Draft | null } { return { step: this.step, draft: this.draft }; }

  // ---------- frame loop ----------
  private readonly loop = (now: number): void => {
    this.raf = requestAnimationFrame(this.loop); const dt = Math.min(0.1, (now - this.last) / 1000 || 0); this.last = now;
    const d = this.draft, newest = (): LivePad | null => this.pads.list(now).sort((a, b) => b.changed - a.changed)[0] ?? null, pad: LivePad | null = d ? this.pads.find(d.padId, now, this.slot) : newest();
    if (d && pad) this.slot = pad.slot;
    const gone = !!d && !pad && !this.view?.free; if (this.lost.hidden === gone) this.lost.hidden = !gone;
    if (gone) say(this.lost, `${padName(d.padId)} is disconnected. Plug it back in, then move a stick to carry on.`);
    this.hot = -1; if (!gone) this.view?.tick?.(pad, now, dt);
    this.drawMeters(pad);
    if (this.view?.demo) {
      const live: Partial<Record<Control, number>> = {}, D = this.draft;
      if (D && pad) for (const c of CONTROLS) { const a = D.axes[c]; if (a) live[c] = c === 'throttle' ? 2 * throttle(a, pad.axes[a.index] ?? a.min) - 1 : centred(a, pad.axes[a.index] ?? a.center); }
      this.figure.draw(now, live);
    }
    for (const { el, a } of this.actions) { const off = !!a.ready && !a.ready(); if (el.disabled !== off) el.disabled = off; }
  };
  private drawMeters(pad: LivePad | null): void {
    const d = this.draft, tags = new Map<number, string>(), lit = new Set<number>(), tag = (s: Source | undefined, t: string): void => { if (s?.kind === 'axis') tags.set(s.index, t); else s?.indices.forEach(i => lit.add(i)); };
    if (d) { for (const c of CONTROLS) { const a = d.axes[c]; if (a) tags.set(a.index, SHORT[c]); } tag(d.arm?.source, 'ARM'); tag(d.mode?.source, 'MOD'); tag(d.reset?.source, 'RST'); }
    this.meters.draw(pad?.axes ?? [0, 0, 0, 0, 0, 0, 0, 0], pad?.buttons ?? [], tags, lit, this.hot); this.el.classList.toggle('idle', !pad);
  }
  private show(v: View): void {
    this.view?.leave?.(); this.view = v; say(this.title, v.title); say(this.text, v.text); this.text.hidden = !v.text; this.note('');
    this.body.replaceChildren(...(v.body ?? []).filter((x): x is Node => !!x));
    this.figure.el.style.display = v.demo ? '' : 'none'; if (v.demo) this.figure.demo = v.demo; if (this.draft) this.figure.layout = this.draft.stickMode;
    this.actions = v.actions.map(a => ({ a, el: h<HTMLButtonElement>(`button.pill${a.main ? '.main' : ''}`, { type: 'button', onclick: () => a.run() }, a.label) })); this.foot.replaceChildren(...this.actions.map(x => x.el));
    const at = STEPS.findIndex(([id]) => id === this.step); this.nav.hidden = this.step === 'home'; this.el.dataset.step = this.step; this.el.classList.toggle('bare', !!v.bare);
    this.rail.replaceChildren(...STEPS.map(([, label], i) => h(`li${i === at ? '.now' : i < at ? '.done' : ''}`, i === at ? { 'aria-current': 'step' } : {}, label)));
    const n = this.store.all().length; say(this.strip, this.draft ? this.draft.name : n ? `${n} radio${n === 1 ? '' : 's'} saved` : 'No radio set up');
    const now = this.rail.children[at] as HTMLElement | undefined; if (now) this.rail.scrollLeft = now.offsetLeft - this.rail.clientWidth / 2 + now.offsetWidth / 2;
  }
  private note(t: string, kind: '' | 'good' | 'bad' = ''): void { say(this.status, t); const c = `status ${kind}`.trim(); if (this.status.className !== c) this.status.className = c; }
  private small(label: string, run: () => void): HTMLButtonElement { return h<HTMLButtonElement>('button.pill.small', { type: 'button', onclick: run }, label); }
  private go(id: StepId): void {
    this.step = id;
    if (id === 'radio') this.radioStep(); else if (id === 'rest') this.restStep(); else if (id === 'arm' || id === 'reset') this.switchStep(id); else if (id === 'mode') this.modeStep(); else if (id === 'feel') this.feelStep(); else if (id === 'test') this.testStep(); else this.stickStep(id);
  }
  private move(by: number): void { const i = STEPS.findIndex(([id]) => id === this.step) + by; if (i < 0 || (this.editing && by < 0 && this.step === 'feel')) this.home(); else this.go(STEPS[i][0]); }
  private readonly back: Action = { label: 'Back', run: () => this.move(-1) };

  // ---------- home: saved profiles and the fallbacks ----------
  private home(message = ''): void {
    this.step = 'home'; this.draft = null; this.editing = false; this.slot = -1;
    const file = h<HTMLInputElement>('input', { type: 'file', accept: '.json,application/json', hidden: true, 'aria-label': 'Profile file', onchange: () => void this.importFile(file) }), rows = this.store.all().map(p => this.profileRow(p));
    const other = (name: string, hint: string, kind: 'keyboard' | 'touch'): HTMLElement => h('div.row', {}, h('div', {}, h('b', {}, name), h('small', {}, hint)), h('div.row-keys', {}, this.small('Try it', () => this.testFallback(kind))));
    this.show({
      title: rows.length ? 'Your controls' : 'Set up your radio', text: rows.length ? '' : 'Plug your radio in by USB and choose joystick mode on it.', free: true,
      body: [...rows, other('Keyboard', 'W and S for height, A and D to turn, arrows to tilt', 'keyboard'), other('Touch sticks', 'Two sticks on the screen, for phones and tablets', 'touch'), file],
      actions: [{ label: 'Import a profile', run: () => file.click() }, { label: 'Set up a radio', main: !rows.length, run: () => this.go('radio') }, ...(this.onFly ? [{ label: 'Fly', main: rows.length > 0, run: () => this.onFly?.() }] : [])],
    });
    if (message) this.note(message, 'good'); if (!this.store.persistent) this.note('This browser is not letting the page save. Export your profile to keep it.', 'bad');
  }
  private profileRow(p: Profile): HTMLElement {
    let sure = false; const many = this.store.forPad(p.padId).length > 1, active = this.store.active(p.padId)?.uid === p.uid;
    const del = this.small('Delete', () => { if (sure) { this.store.remove(p.uid); this.home(`Deleted ${p.name}.`); return; } sure = true; del.textContent = 'Really delete?'; setTimeout(() => { sure = false; del.textContent = 'Delete'; }, 3000); });
    return h('div.row', {}, h('div', {}, h('b', {}, p.name), h('small', {}, `${padName(p.padId)}${many ? (active ? ', in use' : ', not in use') : ''}`)),
      h('div.row-keys', {}, many && !active ? this.small('Use', () => { this.store.use(p); this.home(`Using ${p.name}.`); }) : null, this.small('Adjust', () => { this.draft = structuredClone(p); this.editing = true; this.go('feel'); }), this.small('Export', () => this.exportFile(p)), del));
  }
  private exportFile(p: Profile): void {
    const u = URL.createObjectURL(new Blob([JSON.stringify(p, null, 1)], { type: 'application/json' })), a = h<HTMLAnchorElement>('a', { href: u, download: `${p.name.replace(/[^\w-]+/g, '_') || 'radio'}.json` }); a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000);
  }
  private async importFile(f: HTMLInputElement): Promise<void> {
    const x = f.files?.[0]; if (!x) return;
    try { if (x.size > 100_000) throw new Error('It is too big to be a radio profile'); const p = this.store.import(await x.text()); this.home(`Imported ${p.name}.`); } catch (e) { this.note(`Could not import that file. ${(e as Error).message}.`, 'bad'); }
    f.value = '';
  }

  // ---------- 1: which radio ----------
  private radioStep(): void {
    this.draft = null; this.slot = -1; let pick: LivePad | null = null, chosen = false, mode: StickMode = 2, key = '';
    const list = h('div.list', { role: 'group', 'aria-label': 'Connected radios' }), layouts: [StickMode, string][] = [[2, 'Left stick (mode 2, the usual one)'], [1, 'Right stick (mode 1)'], [4, 'Left stick, with roll (mode 4)'], [3, 'Right stick, with yaw (mode 3)']];
    const layout = h<HTMLSelectElement>('select', { id: 'layout', onchange: () => { mode = Number(layout.value) as StickMode; } }, ...layouts.map(([v, t]) => h('option', { value: v }, t)));
    const start = (): void => {
      if (!pick) return; this.slot = pick.slot; const base = padName(pick.id).slice(0, 36), names = new Set(this.store.all().map(p => p.name)); let name = base; for (let i = 2; names.has(name); i++) name = `${base} ${i}`;
      this.draft = { uid: newUid(), padId: pick.id.slice(0, 200), name, axes: {}, arm: null, mode: null, reset: null, fixedMode: 'angle', deadband: 0.01, expo: 0, stickMode: mode }; this.move(1);
    };
    this.show({
      title: 'Move any stick', text: 'Your browser hides a radio until it sends something. Move a stick or press a switch.', free: true,
      body: [list, h('label.field', { for: 'layout' }, 'Throttle is on the', layout), h('details', {}, h('summary', {}, 'Nothing shows up?'), h('p', {}, 'EdgeTX and OpenTX radios ask what USB is for when you plug them in. Choose USB Joystick. For a BetaFPV LiteRadio, turn it off, plug it in, then turn it on.'))],
      actions: [{ label: 'Back', run: () => this.home() }, { label: 'Use this radio', main: true, ready: () => !!pick, run: start }],
      tick: (_, now) => {
        if (!PadSource.supported) { this.note('This browser cannot read game controllers. Try Chrome, Edge or Firefox.', 'bad'); return; }
        const all = this.pads.list(now), same = all.find(p => p.slot === pick?.slot && p.id === pick.id); if (!same) chosen = false;
        pick = chosen && same ? same : [...all].sort((a, b) => b.changed - a.changed)[0] ?? null; // follow whichever radio is being moved until one is clicked
        const k = `${pick?.slot}|${all.map(p => `${p.slot}:${p.id}`).join('|')}`;
        if (k !== key) { key = k; list.replaceChildren(...all.map(p => h(`button.item${p.slot === pick?.slot ? '.on' : ''}`, { type: 'button', 'aria-pressed': String(p.slot === pick?.slot), onclick: () => { pick = p; chosen = true; } }, h('i.led'), h('span', {}, padName(p.id)), h('small', {}, `${p.axes.length} channels, ${p.buttons.length} buttons`)))); }
        all.forEach((p, i) => list.children[i]?.firstElementChild?.classList.toggle('on', now - p.changed < 250)); this.note(all.length ? '' : 'Waiting for a radio');
      },
    });
  }

  // ---------- 2: resting positions ----------
  private restStep(): void {
    const r = new RestRecorder(); let ready = false; this.draft!.axes = {};
    this.show({
      title: 'Let go of the sticks', text: 'Leave them centred, with the throttle all the way down. Then press Next.', demo: { kind: 'rest' },
      actions: [this.back, { label: 'Next', main: true, ready: () => ready, run: () => this.move(1) }],
      tick: (p, now) => { if (!p) return; const q = r.feed(p.axes, now); this.rest = q.rest; ready = true; this.hot = q.moving; if (q.still) this.note('Steady', 'good'); else if (q.moving >= 0) this.note(`Channel ${q.moving + 1} is still moving`); },
    });
  }

  // ---------- 3: one stick at a time ----------
  private stickStep(c: Control): void {
    const d = this.draft!, N = c.toUpperCase(); for (const x of CONTROLS.slice(CONTROLS.indexOf(c))) delete d.axes[x];
    const sweep = new SweepDetector(takenMap(d.axes)), lights = [0, 1, 2, 3].map(() => h('i.led.big')), row = h('div.lights', { 'aria-hidden': 'true' }, ...lights), fill = h('i'), hold = h('div.hold', { hidden: true, 'aria-hidden': 'true' }, fill);
    let phase: 'sweep' | 'hold' | 'done' | 'stop' = 'sweep', holding: HoldDetector | null = null, got: SweepState | null = null, t0 = -1, leaveAt = 0;
    const springy = (rest: number, q: SweepState): boolean => Math.abs(rest - (q.min + q.max) / 2) < 0.2 * (q.max - q.min);
    const found = (q: SweepState): void => {
      const rest = this.rest[q.index] ?? 0;
      if (c !== 'throttle' && !springy(rest, q)) { phase = 'stop'; this.note(`${N} was not centred in the Centre step, so its middle is unknown.`, 'bad'); const b = this.actions[1]; b.el.textContent = 'Centre again'; b.a.run = () => this.go('rest'); return; }
      got = q; holding = new HoldDetector(rest, q.min, q.max); phase = 'hold'; row.hidden = true; hold.hidden = false;
      say(this.title, `Push ${N} ${MOVE[c].push} and hold`); say(this.text, c === 'throttle' ? 'Bring it all the way down first.' : 'Let it centre first.'); this.figure.demo = { kind: 'hold', control: c }; this.note(`Found it on channel ${q.index + 1}`, 'good');
    };
    const sweeping = (p: RawPad, now: number): void => {
      const q = sweep.feed(p.axes), bad = q.problem; this.hot = q.index; lights.forEach((l, i) => l.classList.toggle('on', q.progress * 4 > i + 0.5));
      if (q.kind === 'done') found(q);
      else if (q.kind === 'short') this.note('That stick only went part of the way. Push it right to both ends.', 'bad');
      else if (bad?.type === 'taken') this.note(`That was channel ${bad.index + 1}, which is already your ${bad.by.toUpperCase()}. Move only ${N}.`, 'bad');
      else if (bad?.type === 'two') this.note(`Two sticks moved together (channels ${bad.a + 1} and ${bad.b + 1}). Move only ${N}.`, 'bad');
      else if (q.kind === 'moving') this.note(`Channel ${q.index + 1} is moving`);
      else this.note(now - t0 > 12000 ? 'Nothing has moved yet. Check that the radio is on and in joystick mode.' : 'Waiting for a stick to move');
    };
    this.show({
      title: `Move only ${N}`, text: `Move it ${MOVE[c].sweep}.`, demo: { kind: 'sweep', control: c }, body: [row, hold], actions: [this.back, { label: 'Start again', run: () => this.go(c) }],
      tick: (p, now) => {
        if (!p) return; if (t0 < 0) t0 = now;
        if (phase === 'sweep') sweeping(p, now);
        else if (phase === 'hold' && holding && got) {
          this.hot = got.index; const sign = holding.feed(p.axes[got.index] ?? 0, now), rest = this.rest[got.index] ?? 0; fill.style.transform = `scaleX(${holding.held})`; if (!sign) return;
          d.axes[c] = toAxis(got.index, got.min, got.max, rest, sign); phase = 'done'; const spring = c === 'throttle' && springy(rest, got); leaveAt = now + (spring ? 3500 : 900);
          this.note(`${N} is set${sign < 0 ? ' (reversed)' : ''}.${spring ? ' It springs to half throttle, so pull it down before you arm.' : ''}`, 'good');
        } else if (phase === 'done' && now > leaveAt) { phase = 'stop'; this.move(1); }
      },
    });
  }

  // ---------- 4: switches ----------
  private used(except: string): { name: string; source: Source }[] { const d = this.draft!; return ([['ARM', d.arm], ['MODE', d.mode], ['RESET', d.reset]] as const).flatMap(([name, m]) => (m && name !== except ? [{ name, source: m.source }] : [])); }
  private switchStep(id: 'arm' | 'reset'): void {
    const d = this.draft!, N = id.toUpperCase(), arm = id === 'arm', lamp = h('div.lamp', { hidden: true }); d[id] = null; let det: SwitchDetector | null = null, map: SwitchMap | null = null, swapped = false;
    const swap = this.small('It is the other way round', () => { swapped = !swapped; }); swap.hidden = true;
    this.show({
      title: `Flip your ${N} switch`, text: arm ? 'Start with it off, then flip it to armed and leave it there.' : 'This one is optional. It puts the drone back at the start after a crash.', body: [lamp, swap],
      actions: [this.back, { label: 'Start again', run: () => this.go(id) }, { label: arm ? 'No arm switch' : 'No reset switch', run: () => { d[id] = null; this.move(1); } }, { label: 'Next', main: true, ready: () => !!map, run: () => { d[id] = map; this.move(1); } }],
      tick: (p, now) => {
        if (!p) return; det ??= new SwitchDetector(p, takenMap(d.axes), this.used(N)); const q = det.feed(p, now), m = toSwitch(q); if (q.source?.kind === 'axis') this.hot = q.source.index;
        map = m && swapped && !m.momentary ? { ...m, on: m.off, off: m.on } : m; if (!q.source) { this.note(q.problem ?? 'Waiting for a switch', q.problem ? 'bad' : ''); return; } if (!map) return;
        const on = Math.abs(q.value - map.on) < Math.abs(q.value - map.off); lamp.hidden = false; swap.hidden = map.momentary || !arm; lamp.classList.toggle('on', on);
        say(lamp, !arm ? (on ? 'Reset' : 'Ready') : map.momentary ? 'Push button: press to arm, press again to disarm' : on ? 'Armed' : 'Disarmed'); this.note(`Found it on ${sourceName(map.source)}`, 'good');
      },
    });
  }
  private modeStep(): void {
    const d = this.draft!, list = h('div.list'), pick = new Map<number, ModeChoice>(); d.mode = null; let det: SwitchDetector | null = null, st: SwitchState | null = null, key = ''; let rows: { v: number; el: HTMLElement }[] = [];
    const order = (): number[] => { const p = [...(st?.positions ?? [])]; return st?.momentary ? p : p.sort((a, b) => a - b); };
    const choice = (v: number, i: number, all: number[]): ModeChoice => pick.get(v) ?? (i === 0 ? 'angle' : i === 1 ? 'acro' : i === 2 ? 'turtle' : 'unused');
    const option = (v: number, i: number, all: number[]): { v: number; el: HTMLElement } => {
      const sel = h<HTMLSelectElement>('select', { 'aria-label': `Mode for position ${i + 1}`, onchange: () => pick.set(v, sel.value as ModeChoice) }, ...([['angle', ANGLE], ['acro', ACRO], ['turtle', TURTLE], ['unused', 'Not used']] as const).map(([x, t]) => h('option', { value: x }, t))); sel.value = choice(v, i, all);
      return { v, el: h('div.item', {}, h('i.led'), h('span', {}, `${st!.momentary ? 'Press' : 'Position'} ${i + 1}`), sel) };
    };
    this.show({
      title: 'Flip your MODE switch', text: 'Put it in every position, and pause for a moment in each one.', body: [list],
      actions: [this.back, { label: 'Start again', run: () => this.go('mode') }, { label: 'No mode switch', run: () => { d.mode = null; this.move(1); } },
        { label: 'Next', main: true, ready: () => rows.length >= 2 && order().some((v, i, a) => ['angle', 'acro'].includes(choice(v, i, a))), run: () => { if (st?.source) { d.mode = { source: st.source, momentary: st.momentary, positions: order().map((v, i, a) => ({ value: v, mode: choice(v, i, a) })) }; this.move(1); } } }],
      tick: (p, now) => {
        if (!p) return; det ??= new SwitchDetector(p, takenMap(d.axes), this.used('MODE')); st = det.feed(p, now); if (!st.source) { this.note(st.problem ?? 'Waiting for a switch', st.problem ? 'bad' : ''); return; } if (st.source.kind === 'axis') this.hot = st.source.index;
        const all = order(), k = `${all.join()}|${st.momentary}`; if (k !== key) { key = k; rows = all.map(option); list.replaceChildren(...rows.map(r => r.el)); }
        const near = rows.reduce((a, r) => (Math.abs(r.v - st!.value) < Math.abs(a - st!.value) ? r.v : a), Infinity); for (const r of rows) r.el.firstElementChild!.classList.toggle('on', r.v === near);
        this.note(`Found it on ${sourceName(st.source)}: ${all.length} position${all.length === 1 ? '' : 's'} so far`, all.length > 1 ? 'good' : '');
      },
    });
  }

  // ---------- 5: deadband and expo ----------
  private feelStep(): void {
    const d = this.draft!, curve = new CurveFigure(), put = (): void => curve.set(x => shape(x, d.deadband, d.expo)); put();
    const slider = (id: 'deadband' | 'expo', label: string, hint: string, max: number, step: number): HTMLElement => {
      const value = (): string => `${(d[id] * 100).toFixed(id === 'deadband' ? 1 : 0)} %`, out = h('output', { for: id }, value()), inp = h<HTMLInputElement>('input', { type: 'range', id, min: 0, max, step, value: d[id], oninput: () => { d[id] = Number(inp.value); out.textContent = value(); put(); } });
      return h('div.slide', {}, h('label', { for: id }, label, out), inp, h('small', {}, hint));
    };
    const fixed = h<HTMLSelectElement>('select', { id: 'fixed', onchange: () => { d.fixedMode = fixed.value === 'acro' ? 'acro' : 'angle'; } }, h('option', { value: 'angle' }, ANGLE), h('option', { value: 'acro' }, ACRO)); fixed.value = d.fixedMode;
    this.show({
      title: 'Stick feel', text: 'The defaults suit most radios. Move ROLL to see it on the curve.', free: true,
      body: [h('div.feel', {}, h('div', {}, slider('deadband', 'Deadband', 'Raise it if the drone drifts with the sticks centred', 0.1, 0.005), slider('expo', 'Extra expo', 'Softer around the middle, the same at full stick', 1, 0.05), d.mode ? null : h('label.field', { for: 'fixed' }, 'Flight mode', fixed)), curve.el)],
      actions: [this.back, { label: 'Next', main: true, run: () => this.move(1) }],
      tick: p => { const a = d.axes.roll, x = p && a ? centred(a, p.axes[a.index] ?? a.center) : 0; curve.live(x, shape(x, d.deadband, d.expo)); },
    });
  }

  // ---------- 6: test screen ----------
  private tester(): { body: HTMLElement; show: (c: Controls, dt: number) => void; leave: () => void } {
    const bar = (label: string): { el: HTMLElement; fill: HTMLElement; num: HTMLElement } => { const fill = h('i'), num = h('span.num'); return { el: h('div.bar', {}, h('span', {}, label), h('div.bar-track', {}, fill), num), fill, num }; };
    const B: Record<Control, ReturnType<typeof bar>> = { throttle: bar('Throttle'), yaw: bar('Yaw'), pitch: bar('Pitch'), roll: bar('Roll') }, arm = h('div.lamp'), mode = h('div.lamp.blue.on'), stage = h('div.stage'); let quad: MiniQuad | null = null, gone = false, flash = 0;
    import('./miniQuad.ts').then(m => { if (gone) return; quad = new m.MiniQuad(); (window as unknown as { __quad?: MiniQuad }).__quad = quad; stage.append(quad.canvas); }).catch(() => { stage.textContent = 'The 3D view could not start here. The bars still work.'; });
    const show = (c: Controls, dt: number): void => {
      for (const k of CONTROLS) { const v = c.sticks[k], f = B[k].fill.style; if (k === 'throttle') { f.left = '0'; f.width = `${v * 100}%`; } else { f.left = `${50 + Math.min(0, v) * 50}%`; f.width = `${Math.abs(v) * 50}%`; } say(B[k].num, String(Math.round(v * 100) + 0)); }
      if (c.reset) flash = 0.6; flash -= dt; arm.classList.toggle('on', c.arm === true); say(arm, flash > 0 ? 'Reset' : c.arm === null ? 'No arm switch' : c.arm ? 'Armed' : 'Disarmed'); say(mode, { angle: 'Angle', acro: 'Acro', turtle: 'Turtle' }[c.mode]); quad?.update(c, dt);
    };
    return { body: h('div.test', {}, h('div.bars', {}, ...CONTROLS.map(c => B[c].el), h('div.lamps', {}, arm, mode)), stage), show, leave: () => { gone = true; quad?.dispose(); } };
  }
  private testStep(): void {
    const d = this.draft!, t = this.tester(), make = (): Profile => ({ v: 1, ...d, axes: d.axes as Record<Control, AxisMap> }), reader = new ControlReader(make());
    const name = h<HTMLInputElement>('input', { id: 'pname', maxlength: 40, value: d.name, autocomplete: 'off', oninput: () => { d.name = name.value; } }), save = (): void => { d.name = name.value.trim(); this.store.save(make()); this.home(`Saved ${d.name}.`); };
    this.show({
      title: 'Try it', text: 'Push each stick. The drone should move the way you expect. Its green side is the front.', body: [t.body, h('label.field', { for: 'pname' }, 'Profile name', name)], leave: t.leave,
      actions: [this.back, ...(this.editing ? [] : [{ label: 'Start over', run: () => this.go('rest') }]), { label: 'Save', main: true, ready: () => name.value.trim() !== '', run: save }], tick: (p, _, dt) => { if (p) t.show(reader.read(p), dt); },
    });
  }
  private testFallback(kind: 'keyboard' | 'touch'): void {
    const t = this.tester(), zone = h('div'), keys = kind === 'keyboard'; let read: (dt: number) => Controls, stop: () => void;
    if (keys) {
      const k = new KeyboardInput(), on = (e: KeyboardEvent): void => { if (!e.ctrlKey && !e.metaKey && !e.altKey && k.key(e.code, e.type === 'keydown', e.repeat)) e.preventDefault(); }, off = (): void => k.release();
      window.addEventListener('keydown', on); window.addEventListener('keyup', on); window.addEventListener('blur', off); read = dt => k.read(dt); stop = () => { window.removeEventListener('keydown', on); window.removeEventListener('keyup', on); window.removeEventListener('blur', off); };
    } else { const u = new TouchInput(zone); read = () => u.read(); stop = () => u.dispose(); }
    this.show({
      title: keys ? 'Keyboard' : 'Touch sticks', text: keys ? 'Space arms, then W lifts off. Let go of W and it returns to hover. M changes mode, T is turtle mode, R resets.' : 'Pull the left stick down, then press Arm. The throttle stays where you leave it.', body: [t.body, zone], free: true, bare: true,
      leave: () => { stop(); t.leave(); }, actions: [{ label: 'Done', main: true, run: () => this.home() }], tick: (_, __, dt) => t.show(read(dt), dt),
    });
    (document.activeElement as HTMLElement | null)?.blur?.();
  }
}
