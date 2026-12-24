import { BATTERIES, type BatteryId } from '../config/quad.ts';
import type { SettingsStore } from '../config/settings.ts';
import type { RaceHub } from '../race/hub.ts';
import { cleanName, readCode } from '../race/lobby.ts';
import { clock } from '../race/timer.ts';
import { raceable } from '../race/track.ts';
import { h, say } from './dom.ts';

/** Make a lobby, join one, and wait in it. Used inside the main menu's panel. */
export class RacePage {
  readonly el = h('div.racepage'); private readonly hub: RaceHub; private readonly settings: SettingsStore; private readonly fly: () => void; private readonly foot: (...k: HTMLElement[]) => void; private readonly status: (t: string) => void; private built = ''; private paint: (() => void) | null = null;
  constructor(hub: RaceHub, settings: SettingsStore, o: { fly: () => void; foot: (...k: HTMLElement[]) => void; status: (t: string) => void }) { this.hub = hub; this.settings = settings; this.fly = o.fly; this.foot = o.foot; this.status = o.status; hub.onChange = () => this.draw(); this.draw(); }
  dispose(): void { this.hub.onChange = null; }
  private button(text: string, run: () => void, main = false): HTMLButtonElement { return h<HTMLButtonElement>(`button.pill${main ? '.main' : ''}`, { type: 'button', onclick: run }, text); }
  private packs(on: () => BatteryId, pick: (b: BatteryId) => void, name: string): HTMLElement { return h('div.leaves.packs', { role: 'radiogroup', 'aria-label': 'Battery' }, ...(Object.keys(BATTERIES) as BatteryId[]).map(b => h('label.leaf', {}, h('input', { type: 'radio', name, value: b, checked: b === on(), onchange: () => pick(b) }), h('b', {}, BATTERIES[b].name), h('small', {}, `${(BATTERIES[b].massKg * 1000).toFixed(1)} g`)))); }
  /** Rebuilds only when the screen changes, so that typing and focus survive updates from the lobby. */
  private draw(): void {
    const { hub } = this, key = hub.lobby ? hub.lobby.code : 'out'; if (key !== this.built) { this.built = key; this.paint = null; this.el.replaceChildren(...(hub.lobby ? this.inside() : this.outside())); } (this.paint as (() => void) | null)?.();
  }
  private outside(): HTMLElement[] {
    const { hub, settings } = this, st = settings.now, ready = !!hub.track && raceable(hub.track), problem = h('p.status', { role: 'alert' }); let pack = st.battery;
    const named = (): boolean => { const n = cleanName(name.value); if (!n) { say(problem, 'Type a name first, so others know whose time it is.'); problem.className = 'status bad'; name.focus(); return false; } st.race.name = n; settings.save(); return true; };
    const enter = (): void => { const c = readCode(code.value); if (!named()) return; if (!c) { say(problem, 'A lobby code has 5 letters or numbers.'); problem.className = 'status bad'; code.focus(); return; } void hub.join(c); };
    const name = h<HTMLInputElement>('input', { id: 'r-name', maxlength: 16, autocomplete: 'off', value: st.race.name, spellcheck: 'false' }), code = h<HTMLInputElement>('input', { id: 'r-code', maxlength: 5, autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', value: st.race.code, onkeydown: ((e: KeyboardEvent) => { if (e.key === 'Enter') enter(); }) as EventListener });
    const make = this.button('Create lobby', () => { if (named()) void hub.create(pack); }, true), go = this.button('Join lobby', enter), off = hub.mode === 'none' || !ready;
    this.foot(this.button('Practise alone', this.fly)); (document.querySelector('.sheet-foot .pill:last-child') as HTMLButtonElement | null)?.toggleAttribute('disabled', !ready);
    this.paint = () => { make.disabled = go.disabled = off || hub.busy; if (hub.problem) { say(problem, hub.problem); problem.className = 'status bad'; } else if (hub.busy || problem.classList.contains('bad')) { say(problem, hub.busy ? 'Connecting' : ''); problem.className = 'status'; } this.status(!ready ? 'No track yet' : hub.mode === 'none' ? 'Online lobbies are not set up yet' : hub.mode === 'local' ? 'Trial lobbies, this browser only' : hub.track.name); };
    return [h('p.lead', {}, 'Everyone in a lobby flies the same track with the same battery. You do not see each other, only the best times.'), h('label.field.r-name', { for: 'r-name' }, 'Your name', name),
      h('div.two', {}, h('div', {}, h('h3', {}, 'New lobby'), h('p', {}, 'You lead it and choose the battery.'), this.packs(() => pack, b => { pack = b; }, 'newpack'), h('div', {}, make)), h('div', {}, h('h3', {}, 'Join a lobby'), h('p', {}, 'Ask the leader for the code.'), h('label.field.r-code', { for: 'r-code' }, 'Code', code), h('div', {}, go))), problem];
  }
  private inside(): HTMLElement[] {
    const { hub } = this, l = hub.lobby!, list = h('ol.r-list'), pack = h('div'), problem = h('p.status', { role: 'alert' }); let shown = '';
    this.foot(this.button('Leave', () => hub.leave()), this.button('Fly the track', this.fly, true));
    this.paint = () => {
      list.replaceChildren(...l.rows.map(r => h(`li${r.me ? '.me' : ''}${r.on ? '' : '.off'}`, {}, h('span', {}, r.name, h('small', {}, [r.host && 'leader', r.me && 'you', !r.on && 'left'].filter(Boolean).join(', '))), h('b', {}, r.ms === null ? 'No time yet' : clock(r.ms)))));
      if (shown !== l.battery) { shown = l.battery; pack.replaceChildren(l.leading ? this.packs(() => l.battery, b => l.setBattery(b), 'pack') : h('p.r-pack', {}, BATTERIES[l.battery].name)); } say(problem, hub.problem); problem.className = `status${hub.problem ? ' bad' : ''}`; this.status(l.online ? hub.track.name : 'Connection lost, trying again');
    };
    return [h('div.r-head', {}, h('span', {}, 'Lobby code'), h('b.r-big', {}, l.code), h('button.pill.small', { type: 'button', onclick: ((e: Event) => { const b = e.currentTarget as HTMLElement; navigator.clipboard?.writeText(l.code).then(() => say(b, 'Copied'), () => say(b, l.code)); }) as EventListener }, 'Copy')),
      h('div.two', {}, h('div', {}, h('h3', {}, 'Best times'), list), h('div', {}, h('h3', {}, 'Battery'), pack, h('p.lead', {}, l.leading ? 'Each battery has its own times. Changing it moves everyone to the new one.' : 'The leader chooses the battery.'), problem))];
  }
}
