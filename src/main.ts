import { SettingsStore } from './config/settings.ts';
import type { Flight } from './game/flight.ts';
import { ProfileStore, type KeyValue } from './input/profile.ts';
import { h, say } from './ui/dom.ts';
import { MainMenu, type Page } from './ui/menu.ts';
import './ui/y2k.css';
import './ui/fly.css';
import './ui/menu.css';
import './ui/race.css';
import { RaceHub } from './race/hub.ts';
import { cleanTrack } from './race/track.ts';
import { RadioWizard } from './ui/wizard.ts';

/** localStorage can throw just by being touched (private windows, blocked cookies). */
function storage(): KeyValue | null { try { return window.localStorage; } catch { return null; } }

const app = document.getElementById('app')!, store = new ProfileStore(storage()), settings = new SettingsStore(storage()), hooks = window as unknown as { wizard?: RadioWizard | null; flight?: Flight | null; menu?: MainMenu | null; race?: RaceHub; settings?: SettingsStore }; // hooks: for the headless tests
let flight: Flight | null = null, busy = false, booted = false; hooks.settings = settings;
const race = hooks.race = new RaceHub(settings); /** what is being flown: a race, free flight, or the track editor's draft (dev server only) */ let kind: 'free' | 'race' | 'try' = 'free';

/** Leaves whatever is open. The flight stays loaded, so going back to it is instant. */
function clear(hash: string): void { flight?.stop(); hooks.wizard?.dispose(); hooks.wizard = null; hooks.menu?.dispose(); hooks.menu = null; history.replaceState(null, '', hash || location.pathname + location.search); }
function showMenu(page: Page = 'home', flying = false): void { clear(''); hooks.menu = new MainMenu(app, { settings, profiles: store, race, onFly: () => void fly('free'), onRace: () => void fly('race'), onBack: () => void fly(kind), onRadio: showRadio, page, flying, boot: !booted }); booted = true; }
function showRadio(): void { clear('#radio'); booted = true; hooks.wizard = new RadioWizard(app, { store, onClose: () => showMenu(), onFly: () => void fly(kind) }); }
/** Where the pause panel's main menu button goes. */
function leaveFlight(): void { if (kind === 'try') location.href = 'editor.html'; else showMenu(kind === 'race' ? 'race' : 'home'); }
async function fly(what: typeof kind): Promise<void> {
  if (busy) return; busy = true; kind = what; const text = h('p', { role: 'status' }, 'Loading the hall'), fill = h('i'), cover = h('div.loading', {}, text, h('div.hold', {}, fill)); app.append(cover); clear(what === 'free' ? '#fly' : `#${what}`); booted = true;
  try {
    const { Flight } = await import('./game/flight.ts'); if (flight && !flight.fits(settings.now)) { flight.dispose(); flight = null; }
    if (!flight) { flight = await Flight.load(app, { store, settings, onMenu: leaveFlight, onSettings: () => showMenu('settings', true), onRadio: showRadio }, f => { fill.style.transform = `scaleX(${f})`; if (f === 1) say(text, 'Unpacking the scan'); }); hooks.flight = flight; }
    flight.setRace(what === 'race' ? race.start() : what === 'try' ? race.start(cleanTrack(JSON.parse(localStorage.getItem('whoop.track.draft') ?? 'null'))) : null); flight.start(); await flight.drawn(); cover.remove();
  } catch (e) { console.error(e); say(text, `The hall could not be loaded. ${(e as Error).message}`); cover.append(h('button.pill', { type: 'button', onclick: () => { cover.remove(); showMenu(); } }, 'Back')); }
  busy = false;
}
if (location.hash === '#fly') void fly('free'); else if (location.hash === '#try' && import.meta.env.DEV) void fly('try'); else if (location.hash === '#race') showMenu('race'); else if (location.hash === '#radio') showRadio(); else showMenu();
