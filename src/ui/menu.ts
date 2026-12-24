import { Pacer } from '../render/pacer.ts';
import { STARTS, type StartPad } from '../config/flight.ts';
import { BATTERIES, type BatteryId, type Rates } from '../config/quad.ts';
import { AXES, GAINS, RANGES, TUNES, defaults, pidOf, shapeOf, type AxisName, type Range, type SettingsStore, type TuneId } from '../config/settings.ts';
import { PadSource } from '../input/pads.ts';
import type { ProfileStore } from '../input/profile.ts';
import { actualRate } from '../sim/fc.ts';
import { LINEAR_HOVER, ThrottleCurve } from '../sim/throttle.ts';
import { Chrome, blade, claw, collar, frame, frameOrbs, frameScale, metal, orb, tube, type Spine } from './chrome.ts';
import { h, s, say } from './dom.ts';
import { CurveFigure } from './figures.ts';
import { hallPath, loadHall } from './hall.ts';
import { Holo } from './holo.ts';
import type { RaceHub } from '../race/hub.ts';
import { RacePage } from './racePage.ts';

export type Page = 'home' | 'fly' | 'race' | 'settings' | 'controls' | 'credits';
export interface MenuOptions { settings: SettingsStore; profiles: ProfileStore; race: RaceHub; onFly: () => void; /** fly the race track */ onRace: () => void; /** carry on with the paused flight */ onBack: () => void; onRadio: () => void; page?: Page; /** opened from a paused flight: offer the way back */ flying?: boolean; /** play the switch-on sequence */ boot?: boolean }
/** The society's site. A full address, so it also works from the copy on GitHub Pages. */ const CUDS_HOME = 'https://cuds.soc.srcf.net/';
const TITLES: Record<Exclude<Page, 'home'>, string> = { fly: 'Fly', race: 'Multiplayer', settings: 'Settings', controls: 'Controls', credits: 'Credits' };

/** Where everything on the home screen goes. The chrome and the buttons use the same numbers, so they always meet. */
function plan(w: number, h: number): { cx: number; cy: number; R: number; wide: boolean; bw: number; bh: number; at: [number, number][] } {
  const wide = w > 700 && w > h * 1.15, n = 6;
  if (wide) {
    const R = Math.min(h * 0.29, w * 0.165), cx = w * 0.37, cy = h * 0.485, bw = Math.min(560, w * 0.336, h * 0.122 * 440 / 84), bh = bw * 84 / 440, gap = bh * 1.04;
    return { cx, cy, R, wide, bw, bh, at: Array.from({ length: n }, (_, i) => { const y = (i - (n - 1) / 2) * gap; return [cx + Math.sqrt(Math.max(0, (R * 1.72) ** 2 - y * y)) - bh * 0.1, cy + y - bh / 2]; }) };
  }
  const R = Math.min(w * 0.27, h * 0.16), cx = w / 2, cy = R * 1.35 + 96, bh = Math.min(64, (h - cy - R * 1.4 - 76) / n), bw = Math.min(330, w * 0.84); return { cx, cy, R, wide, bw, bh, at: Array.from({ length: n }, (_, i) => [cx - bw / 2 + 8, cy + R * 1.5 + i * bh]) };
}
function hero(w: number, h: number): (SVGElement | null)[] {
  const { cx, cy, R, wide, bh, at } = plan(w, h), P = (...p: [number, number, number][]): Spine => p.map(([x, y, v]) => [cx + x * R, cy + y * R, v * R]);
  const crown = P([-0.4, -0.95, 0.2], [0.02, -1.36, 0.25], [0.46, -1.6, 0.16], [0.98, -2.0, 0]), chin = P([0.5, 0.95, 0.2], [0.1, 1.36, 0.26], [-0.45, 1.6, 0.16], [-1.0, 1.92, 0]);
  const left = P([-0.85, -0.55, 0.24], [-1.4, -0.98, 0.23], [-1.86, -0.82, 0.13], [-2.08, -0.2, 0.05], [-2.0, 0.35, 0]), leftLow = P([-0.95, 0.5, 0.2], [-1.45, 0.72, 0.17], [-1.84, 0.5, 0.08], [-1.98, 0.1, 0]);
  if (!wide) return [tube(`M${cx - R * 1.1} ${cy + R * 0.5}C${cx - R * 2} ${cy + R * 1.6} ${cx - R * 1.9} ${h * 0.75} ${cx - R * 1.5} ${h - 70}`, 6), tube(`M${cx + R * 1.1} ${cy + R * 0.5}C${cx + R * 2} ${cy + R * 1.6} ${cx + R * 1.9} ${h * 0.75} ${cx + R * 1.5} ${h - 70}`, 6), claw(left), claw(P([0.85, -0.55, 0.24], [1.45, -0.98, 0.23], [2.0, -0.82, 0.13], [2.26, -0.2, 0.05], [2.2, 0.35, 0])), collar(cx, cy, R * 0.98, [35, 145, 270])];
  const ax = at[0][0], ay = at[0][1] + bh / 2, [lx, ly] = at[at.length - 1], bx = lx, by = ly + bh / 2, reach = Math.min(w * 1.02, cx + R * 4.3);
  const top: Spine = [[cx + R * 0.7, cy - R * 0.85, R * 0.22], [cx + R * 1.35, cy - R * 1.5, R * 0.25], [cx + R * 2.3, cy - R * 1.58, R * 0.17], [reach - R * 0.6, cy - R * 1.42, R * 0.07], [reach, cy - R * 1.78, 0]], low: Spine = [[cx + R * 0.7, cy + R * 0.85, R * 0.22], [cx + R * 1.35, cy + R * 1.5, R * 0.25], [cx + R * 2.3, cy + R * 1.58, R * 0.17], [reach - R * 0.6, cy + R * 1.42, R * 0.07], [reach, cy + R * 1.74, 0]];
  return [
    tube(`M${ax + bh / 2} ${ay}Q${cx + R * 2.02} ${cy} ${bx + bh / 2} ${by}`, R * 0.055), tube(`M${cx - R * 0.9} ${cy - R * 0.9}C${cx - R * 1.6} ${cy - R * 0.4} ${cx - R * 1.7} ${cy + R * 0.2} ${cx - R * 0.9} ${cy + R * 0.8}`, R * 0.06), tube(`M${cx - R * 1.1} ${cy + R * 0.7}C${cx - R * 1.5} ${cy + R * 1.1} ${cx - R * 0.9} ${cy + R * 1.5} ${cx - R * 1.15} ${h + 10}`, R * 0.05),
    claw(leftLow, 'dark', null), claw(left, 'steel', [0.14, 0.62]), claw(top, 'steel', [0.16, 0.7]), claw(low, 'steel', [0.16, 0.7]), claw(crown, 'steel', [0.16, 0.6]), claw(chin, 'steel', [0.16, 0.6]), collar(cx, cy, R * 0.98, [8, 62, 118, 172, 242, 298]),
    ...([[-1.56, -0.92, 0.1], [-1.47, 0.67, 0.075]] as const).flatMap(([x, y, r]) => [collar(cx + x * R, cy + y * R, r * R), orb(cx + x * R, cy + y * R, r * R, y < 0 ? 'orb-blue' : 'orb')]),
  ];
}
/** A menu button: an orb in a collar with a blade growing out of it. */
function fang(label: string, hint: string, main: boolean, onclick: () => void): HTMLButtonElement {
  const p: Spine = [[30, 42, 18], [70, 41, 33], [190, 39, 37], [320, 37, 26], [404, 26, 9], [440, 10, 0]], v = blade(p, 0.74, 0.13, 0.88);
  return h<HTMLButtonElement>(`button.fang${main ? '.main' : ''}`, { type: 'button', onclick }, s('svg', { viewBox: '0 0 440 84', 'aria-hidden': 'true' }, metal(blade(p), 'steel', true), s('path', { d: v, class: 'fang-strip' }), s('path', { d: blade(p, 0.16, 0.17, 0.82, -0.48), class: 'fang-gloss' }), collar(38, 42, 20), orb(38, 42, 20, main ? 'orb' : 'orb-off')), h('span', {}, label), h('small', {}, hint));
}

export class MainMenu {
  readonly el: HTMLElement; page: Page = 'home';
  private readonly o: MenuOptions; private readonly pads = new PadSource(); private readonly holo = new Holo(); private readonly eye: HTMLElement; private readonly home: HTMLElement; private readonly sheet: HTMLElement; private readonly title = h('h2'); private readonly strip = h('div.lcd', { role: 'status' }); private readonly well = h('div.well'); private readonly foot = h('footer.sheet-foot');
  private readonly ticker = h('p.lcd', { role: 'status' }); private readonly eqBars: HTMLElement[] = []; private readonly eqNote = h('small'); private readonly buttons: HTMLButtonElement[]; private readonly chrome: Chrome[]; private raf = 0; private readonly pacer = new Pacer(); private last = 0; private booting = 0; private tab = 'rates'; private readonly resize: ResizeObserver;

  constructor(host: HTMLElement, o: MenuOptions) {
    this.o = o; const go = (p: Page) => () => this.open(p);
    this.buttons = [fang('Fly', 'Start point and battery', true, go('fly')), fang('Multiplayer', 'Race for the best time', false, go('race')), fang('Radio setup', 'Connect your transmitter', false, () => o.onRadio()), fang('Settings', 'Rates, camera, noise', false, go('settings')), fang('Controls', 'Keys and switches', false, go('controls')), fang('Credits', 'Sources and licences', false, go('credits'))];
    this.eye = h('div.eye', {}, this.holo.canvas); for (let i = 0; i < 8; i++) this.eqBars.push(h('i'));
    this.home = h('section.home', {}, h('header.brand', {}, h('a.brand-logo', { href: CUDS_HOME, title: 'CUDS home page', 'aria-label': 'CUDS home page' }, h('img', { src: 'assets/cuds.webp', alt: '', width: 256, height: 256 })), h('div', {}, h('h1', {}, 'Dyson Centre FPV'), h('p', {}, 'Meteor75 Pro simulator'))), this.eye, h('nav.fangs', { 'aria-label': 'Main menu' }, ...this.buttons), h('div.eqs', { 'aria-hidden': 'true' }, h('div', {}, ...this.eqBars), this.eqNote), this.ticker);
    this.sheet = h('section.sheet', { hidden: true }, h('header', {}, this.title, this.strip), this.well, this.foot);
    this.el = h('main.menu', { 'data-page': 'home', onpointerdown: () => this.skipBoot() }, this.home, this.sheet); host.append(this.el); window.addEventListener('keydown', this.key);
    this.chrome = [new Chrome(this.home, hero), new Chrome(this.sheet, (w, hh) => frame(w, hh, frameScale(w, hh))), new Chrome(this.sheet, (w, hh) => frameOrbs(w, hh, frameScale(w, hh)), true)];
    this.resize = new ResizeObserver(() => this.place()); this.resize.observe(this.home); this.place(); loadHall().then(x => this.holo.setHall(x), () => { /* the drone alone is fine */ });
    if (o.boot && !matchMedia('(prefers-reduced-motion: reduce)').matches) { this.el.classList.add('boot'); this.booting = performance.now(); } if (o.page && o.page !== 'home') this.open(o.page); this.raf = requestAnimationFrame(this.loop);
  }
  dispose(): void { this.racing?.dispose(); window.removeEventListener('keydown', this.key); cancelAnimationFrame(this.raf); this.resize.disconnect(); for (const c of this.chrome) c.dispose(); this.holo.dispose(); this.el.remove(); }
  private skipBoot(): void { this.booting = 0; this.el.classList.remove('boot'); }
  private place(): void {
    const w = this.home.clientWidth, hh = this.home.clientHeight; if (!w || !hh) return; const p = plan(w, hh), r = p.R * 0.98; this.el.classList.toggle('tall', !p.wide); this.el.classList.toggle('short', p.bh < 62); this.el.style.setProperty('--fs', `${Math.max(14, p.bh * 0.225)}px`);
    Object.assign(this.eye.style, { left: `${p.cx - r}px`, top: `${p.cy - r}px`, width: `${2 * r}px`, height: `${2 * r}px` }); this.buttons.forEach((b, i) => Object.assign(b.style, { left: `${p.at[i][0]}px`, top: `${p.at[i][1]}px`, width: `${p.bw}px`, height: `${p.bh}px`})); this.buttons.forEach((b, i) => b.style.setProperty('--i', String(i)));
  }
  private readonly key = (e: KeyboardEvent): void => {
    this.skipBoot(); if (e.key === 'Escape' && this.page !== 'home') { this.open('home'); return; } if (this.page !== 'home' || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) return;
    e.preventDefault(); const i = this.buttons.indexOf(document.activeElement as HTMLButtonElement), n = this.buttons.length; this.buttons[i < 0 ? 0 : (i + (e.key === 'ArrowDown' ? 1 : n - 1)) % n].focus();
  };
  private readonly loop = (now: number): void => {
    this.raf = requestAnimationFrame(this.loop); if (!this.pacer.due(now, 60)) return; const dt = Math.min(0.1, (now - this.last) / 1000 || 0); this.last = now; if (this.page !== 'home') return; this.holo.draw(dt);
    const pad = this.pads.list(now)[0], saved = pad && this.o.profiles.active(pad.id); // real channels when a radio is there, otherwise a slow idle wave
    this.eqBars.forEach((b, i) => { const a = pad?.axes[i], v = a === undefined ? (pad ? 0 : 0.2 + 0.14 * Math.sin(now / 620 + i * 0.8)) : Math.min(1, Math.max(0, (a + 1) / 2)); b.style.setProperty('--v', String(Math.round(v * 12) / 12)); }); say(this.eqNote, pad ? 'Radio channels' : 'No radio');
    if (this.booting) { const t = now - this.booting, steps = ['Power on', 'Loading scan map', '24,416 view probes', 'Link ready']; if (t > 1900) this.skipBoot(); else { say(this.ticker, steps[Math.min(3, Math.floor(t / 450))]); return; } }
    const st = this.o.settings.now, pads = STARTS.find(p => p.id === st.start)!; say(this.ticker, `${pads.name}, ${BATTERIES[st.battery].name}, ${saved ? saved.name : pad ? 'radio not set up yet' : matchMedia('(pointer: coarse)').matches ? 'touch sticks' : 'keyboard'}`);
  };
  /** Changes a setting and keeps it. */
  private set(f: () => void): void { f(); this.o.settings.save(); say(this.strip, this.o.settings.persistent ? 'Saved' : 'This browser will not keep settings after you close it'); }

  private racing: RacePage | null = null;
  open(p: Page): void {
    this.racing?.dispose(); this.racing = null; this.skipBoot(); const from = this.page; this.page = p; this.el.dataset.page = p; this.home.hidden = p !== 'home'; this.sheet.hidden = p === 'home';
    if (p === 'home') { this.place(); const i = { fly: 0, race: 1, settings: 3, controls: 4, credits: 5, home: 0 }[from]; if (from !== 'home') this.buttons[i].focus({ preventScroll: true }); return; }
    say(this.title, TITLES[p]); say(this.strip, { fly: 'Choose where to take off', race: '', settings: 'Kept as you change them', controls: 'Keyboard, radio or touch', credits: 'Thanks to all of these' }[p]); const back = h('button.pill', { type: 'button', onclick: () => this.open('home') }, 'Back');
    if (p === 'fly') { this.well.replaceChildren(this.flyPage()); this.foot.replaceChildren(back, h('button.pill.main', { type: 'button', onclick: () => this.o.onFly() }, 'Start')); }
    else if (p === 'race') { this.racing = new RacePage(this.o.race, this.o.settings, { fly: () => this.o.onRace(), foot: (...k) => this.foot.replaceChildren(back, ...k), status: t => say(this.strip, t) }); this.well.replaceChildren(this.racing.el); }
    else { this.well.replaceChildren(p === 'settings' ? this.settingsPage() : p === 'controls' ? this.controlsPage() : this.creditsPage()); this.foot.replaceChildren(back, ...(this.o.flying && p === 'settings' ? [h('button.pill.main', { type: 'button', onclick: () => this.o.onBack() }, 'Back to flying')] : [])); }
    this.well.scrollTop = 0; (this.foot.lastElementChild as HTMLElement).focus({ preventScroll: true });
  }

  // ---------- Fly ----------
  private flyPage(): HTMLElement {
    const st = this.o.settings.now, about = h('p.lead'), lines = s('g', { class: 'map-lines' }), marks = new Map<string, SVGElement>(), map = s('svg', { viewBox: '-26.2 -9.3 62.4 14.6', class: 'map', 'aria-hidden': 'true' }, lines);
    loadHall().then(x => [0, 2, 4].forEach(l => lines.append(s('path', { d: hallPath(x, l), class: `map-${l}` }))), () => { /* the list still works */ });
    const choose = (p: StartPad): void => { for (const [id, m] of marks) m.classList.toggle('on', id === p.id); say(about, p.about); };
    for (const p of STARTS) { const m = s('g', { class: 'map-pad', transform: `translate(${p.x} ${p.z}) rotate(${-p.yawDeg})`, onclick: () => { const r = radios.querySelector<HTMLInputElement>(`input[value='${p.id}']`)!; r.checked = true; r.dispatchEvent(new Event('change', { bubbles: true })); } }, s('circle', { r: 1.5, class: 'map-hit' }), s('path', { d: 'M0 -1.5L.85 .75L0 .3L-.85 .75Z' })); marks.set(p.id, m); map.append(m); }
    const radio = (name: string, value: string, on: boolean, pick: () => void, ...kids: (Node | string)[]): HTMLElement => h('label.leaf', {}, h('input', { type: 'radio', name, value, checked: on, onchange: pick }), ...kids);
    const radios = h('div.leaves', { role: 'radiogroup', 'aria-label': 'Start point' }, ...STARTS.map(p => radio('start', p.id, p.id === st.start, () => { this.set(() => { st.start = p.id; }); choose(p); }, h('b', {}, p.name))));
    const packs = h('div.leaves.packs', { role: 'radiogroup', 'aria-label': 'Battery' }, ...(Object.keys(BATTERIES) as BatteryId[]).map(b => radio('battery', b, b === st.battery, () => this.set(() => { st.battery = b; }), h('b', {}, BATTERIES[b].name), h('small', {}, `${(BATTERIES[b].massKg * 1000).toFixed(1)} g`)))); choose(STARTS.find(p => p.id === st.start)!);
    return h('div.flypage', {}, h('div.glass', {}, map), h('div.headline', {}, h('h3', {}, 'Start point'), about), radios, h('div.headline', {}, h('h3', {}, 'Battery')), packs);
  }

  // ---------- Settings ----------
  private slider(label: string, r: Range, get: () => number, put: (v: number) => void, after?: () => void): HTMLElement {
    const id = `s-${label.replace(/\W+/g, '-').toLowerCase()}-${Math.random().toString(36).slice(2, 7)}`, digits = r.step < 0.1 ? 2 : r.step < 1 ? 1 : 0, show = (v: number): string => `${v.toFixed(digits)}${r.unit}`, out = h('output', { for: id }, show(get()));
    const el = h<HTMLInputElement>('input', { type: 'range', id, min: r.min, max: r.max, step: r.step, value: get(), oninput: () => { this.set(() => put(Number(el.value))); after?.(); const v = get(); say(out, show(v)); if (Number(el.value) !== v) el.value = String(v); } }); return h('div.slide', {}, h('label', { for: id }, h('span', {}, label), out), el);
  }
  private check(label: string, hint: string, get: () => boolean, put: (v: boolean) => void): HTMLElement { const el = h<HTMLInputElement>('input', { type: 'checkbox', checked: get(), onchange: () => this.set(() => put(el.checked)) }); return h('label.tick', {}, el, h('span', {}, label, h('small', {}, hint))); }
  private settingsPage(): HTMLElement {
    const st = this.o.settings.now, d = defaults(), V = st.video, body = h('div.tab-body', { role: 'tabpanel' }), redo = (f: () => void): HTMLElement => h('button.pill.small', { type: 'button', onclick: () => { this.set(f); show(this.tab); } }, 'Back to defaults');
    const name = (a: AxisName): string => a[0].toUpperCase() + a.slice(1), vid = (label: string, k: 'fovDeg' | 'fisheye' | 'tiltDeg' | 'good' | 'bad' | 'most' | 'floor'): HTMLElement => this.slider(label, RANGES[k], () => V[k], v => { V[k] = k === 'bad' ? Math.min(v, V.good - 1) : k === 'good' ? Math.max(v, V.bad + 1) : v; });
    const tabs: Record<string, [string, () => (Node | null)[]]> = {
      rates: ['Rates', () => [h('p.lead', {}, 'How fast the drone turns for a given stick. Used in acro; in angle mode only yaw uses its rate directly.'), h('div.cols', {}, ...AXES.map(a => {
        const r: Rates = st.rates[a], fig = new CurveFigure(`${name(a)} stick against turn rate`), draw = (): void => fig.set(x => actualRate(x, r) / Math.max(r.max, 1)); draw();
        return h('div', {}, h('h3', {}, name(a)), fig.el, this.slider('Centre', RANGES.center, () => r.center, v => { r.center = Math.min(v, r.max); }, draw), this.slider('Full stick', RANGES.max, () => r.max, v => { r.max = Math.max(v, r.center); }, draw), this.slider('Expo', RANGES.expo, () => r.expo, v => { r.expo = v; }, draw)); })), redo(() => { for (const a of AXES) Object.assign(st.rates[a], d.rates[a]); })]],
      throttle: ['Throttle', () => {
        const T = st.throttle, fig = new CurveFigure('Throttle stick against motor power'), draw = (): void => { const c = new ThrottleCurve(shapeOf(st)); fig.set(x => 2 * c.at((x + 1) / 2) - 1); fig.mark(2 * c.hover - 1, 2 * LINEAR_HOVER - 1, `hover ${Math.round(c.hover * 100)} %`); }; draw();
        return [h('p.lead', {}, 'To match your own drone, hover it and read the throttle number in your goggles. Set Hover at to that. 30 % is almost the straight line Betaflight starts with. Full stick is always full power.'),
          h('div.cols', {}, h('div', {}, fig.el, this.slider('Hover at', RANGES.hover, () => T.hover, v => { T.hover = v; }, draw), this.slider('Softness around hover', RANGES.soft, () => T.soft, v => { T.soft = v; }, draw))), redo(() => { Object.assign(T, d.throttle); })];
      }],
      pid: ['PIDs', () => [h('p.lead', {}, 'Advanced. Too much P or D shakes, too little wanders.'), h('label.field', {}, 'Starting tune', this.choice<TuneId>([['betaflight', TUNES.betaflight.name], ['forum', TUNES.forum.name]], () => st.tune, v => { st.tune = v; const p = pidOf(TUNES[v]); for (const a of AXES) Object.assign(st.pid[a], p[a]); show('pid'); })),
        h('div.cols', {}, ...AXES.map(a => h('div', {}, h('h3', {}, name(a)), ...GAINS.map(g => this.slider({ P: 'P', I: 'I', D: 'D', F: 'Feedforward' }[g], RANGES[g], () => st.pid[a][g], v => { st.pid[a][g] = v; }))))), this.slider('Angle mode limit', RANGES.angleLimitDeg, () => st.angleLimitDeg, v => { st.angleLimitDeg = v; }), redo(() => { st.tune = 'betaflight'; for (const a of AXES) Object.assign(st.pid[a], d.pid[a]); st.angleLimitDeg = d.angleLimitDeg; })]],
      camera: ['Camera', () => [h('p.lead', {}, 'More tilt suits faster flying. The real drone has 20 and 30 degree mounts.'), vid('Camera tilt', 'tiltDeg'), vid('Field of view', 'fovDeg'), vid('Fisheye', 'fisheye'), redo(() => { V.tiltDeg = d.video.tiltDeg; V.fovDeg = d.video.fovDeg; V.fisheye = d.video.fisheye; })]],
      noise: ['Video noise', () => [h('p.lead', {}, 'The picture breaks up where the scan is weak. These set when it starts and how bad it gets.'), h('label.field', {}, 'Video link', this.choice([['analog', 'Analog: static and smeared colour'], ['digital', 'Digital: blocks at low bitrate']], () => V.link, v => { V.link = v; })), this.check('Video noise', 'Off shows the clean camera picture', () => V.noise, v => { V.noise = v; }), vid('Clean above', 'good'), vid('Worst below', 'bad'), vid('Most noise from the scan', 'most'), vid('Always present', 'floor'), redo(() => { for (const k of ['good', 'bad', 'most', 'floor', 'noise', 'link'] as const) Object.assign(V, { [k]: d.video[k] }); })]],
      graphics: ['Graphics', () => [h('p.lead', {}, 'Full draws 1 million splats. Light draws 400,000 at a smaller size, for phones and built-in graphics.'), h('label.field', {}, 'Scan quality', this.choice([['auto', 'Choose for me'], ['full', 'Full'], ['light', 'Light']], () => st.tier, v => { st.tier = v; })), h('label.field', {}, 'Frame rate limit', this.choice([['60', '60 a second'], ['120', '120 a second'], ['max', 'As fast as the screen']], () => st.fps, v => { st.fps = v; })), h('p.lead', {}, '60 is what an analog video link sends. It keeps a laptop cooler and the battery going longer.')]],
      sound: ['Sound', () => [h('p.lead', {}, 'Motors follow the real motor speeds. Static follows the video noise.'), this.check('Sound', 'Motors, knocks and static', () => st.audio.on, v => { st.audio.on = v; }), this.slider('Volume', RANGES.percent, () => st.audio.volume, v => { st.audio.volume = v; }), this.slider('Motors', RANGES.percent, () => st.audio.motors, v => { st.audio.motors = v; }), this.slider('Static', RANGES.percent, () => st.audio.hiss, v => { st.audio.hiss = v; }), redo(() => { Object.assign(st.audio, d.audio); })]],
      display: ['Flight display', () => [h('p.lead', {}, 'What is written over the video, as a Betaflight display would.'), this.check('Flight display', 'Battery, current, timer, warnings', () => st.osd.on, v => { st.osd.on = v; }), this.check('Speed', 'In km/h', () => st.osd.speed, v => { st.osd.speed = v; }), this.check('Altitude', 'Height above the floor', () => st.osd.altitude, v => { st.osd.altitude = v; }), this.check('Crosshair', 'Centre of the picture', () => st.osd.crosshair, v => { st.osd.crosshair = v; }), this.check('Artificial horizon', 'Tilts with the drone', () => st.osd.horizon, v => { st.osd.horizon = v; }), this.check('Goggles strip', 'Signal, delay and Mbps along the bottom. Digital video link only', () => st.osd.strip, v => { st.osd.strip = v; })]],
    };
    const bar = h('div.tabs', { role: 'tablist', 'aria-label': 'Settings' }), show = (k: string): void => { this.tab = k; bar.querySelectorAll('button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === k))); body.replaceChildren(...tabs[k][1]().filter(n => n !== null)); };
    for (const [k, [label]] of Object.entries(tabs)) bar.append(h('button.tab', { type: 'button', role: 'tab', 'data-tab': k, 'aria-selected': 'false', onclick: () => { show(k); this.well.scrollTop = 0; } }, label)); show(this.tab); return h('div.tabbed', {}, bar, body);
  }
  private choice<T extends string>(all: [T, string][], get: () => T, put: (v: T) => void): HTMLElement { const el = h<HTMLSelectElement>('select', { onchange: () => this.set(() => put(el.value as T)) }, ...all.map(([v, t]) => h('option', { value: v, selected: v === get() }, t))); return el; }

  // ---------- Controls, credits ----------
  private controlsPage(): HTMLElement {
    const row = (keys: string[], what: string): HTMLElement => h('div.keyrow', {}, h('span', {}, ...keys.map(k => h('kbd', {}, k))), h('span', {}, what));
    return h('div.two', {}, h('div', {}, h('h3', {}, 'Keyboard'), row(['Space'], 'Arm or disarm'), row(['W', 'S'], 'Up and down'), row(['A', 'D'], 'Turn left and right'), row(['↑', '↓', '←', '→'], 'Tilt to move'), row(['M'], 'Angle, acro or turtle'), row(['T'], 'Turtle mode on or off'), row(['R'], 'Back to the start, fresh battery'), row(['Esc'], 'Pause'), row(['N'], 'Noise on or off'), row(['L'], 'Leaderboard on or off, in a race'), row(['F3'], 'Noise readings')),
      h('div', {}, h('h3', {}, 'Radio'), h('p', {}, 'Plug the transmitter in by USB and choose its joystick mode. Radio setup finds your sticks and switches and remembers them. It then takes over from the keyboard by itself.'), h('h3', {}, 'Touch'), h('p', {}, 'Phones and tablets get two sticks on the screen. The left one is throttle and turn, the right one is tilt.'), h('h3', {}, 'Arming'), h('p', {}, 'The throttle has to be down. A hard hit stops the motors; go back to the start to fly again, or use turtle mode.'), h('h3', {}, 'Turtle mode'), h('p', {}, 'Upside down after a crash? Stop the motors, choose turtle mode and arm. Hold one arrow key, or ease the stick to one side, until it flips over. Too much stick rolls it right over again. Disarm, then go back to angle or acro.')));
  }
  private creditsPage(): HTMLElement {
    const a = (href: string, t: string): HTMLElement => h('a', { href, target: '_blank', rel: 'noreferrer' }, t), item = (what: string, ...k: (Node | string)[]): HTMLElement => h('li', {}, h('b', {}, what), ' ', ...k);
    return h('div.two', {}, h('div', {}, h('h3', {}, 'Software and fonts'), h('ul', {}, item('three.js,', a('licences/three-MIT.txt', 'MIT licence')), item('Spark splat renderer,', a('licences/spark-MIT.txt', 'MIT licence')), item('Firebase,', a('licences/firebase-Apache.txt', 'Apache licence')), item('Orbitron,', a('licences/orbitron-OFL.txt', 'Open Font License')), item('VT323,', a('licences/vt323-OFL.txt', 'Open Font License')), item('Barlow,', a('licences/barlow-OFL.txt', 'Open Font License'))), h('h3', {}, 'Made for this simulator'), h('p', {}, 'The chrome, the flight display letters, the video effect and the sounds are original. The hall is a Gaussian splat built from flight videos, with some views filled in by an image generator.')),
      h('div', {}, h('h3', {}, 'Where the numbers come from'), h('ul', {}, item('Drone and motor data,', a('https://betafpv.com/products/meteor75-pro-brushless-whoop-quadcopter', 'BetaFPV')), item('Flight tests,', a('https://oscarliang.com/betafpv-meteor75-pro-ii-analog/', 'Oscar Liang')), item('Propeller data,', a('https://m-selig.ae.illinois.edu/props/volume-2/propDB-volume-2.html', 'UIUC Propeller Database')), item('Controller behaviour,', a('https://github.com/betaflight/betaflight', 'Betaflight'), ', rewritten for this project')), h('p', {}, 'Not connected with or endorsed by BetaFPV, Betaflight, Dyson or the University of Cambridge.')));
  }
}
