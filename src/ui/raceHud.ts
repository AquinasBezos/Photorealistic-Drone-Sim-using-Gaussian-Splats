import type { Vector3 } from 'three';
import type { SettingsStore } from '../config/settings.ts';
import type { Race } from '../race/hub.ts';
import { clock, type LapTimer } from '../race/timer.ts';
import { h, s, say } from './dom.ts';

const DEG = 180 / Math.PI;
/** Lap time, the way to the next gate, the leaderboard and the notes about new best times. */
export class RaceHud {
  readonly el: HTMLElement; private readonly time = h('b'); private readonly gate = h('span'); private readonly times = h('small'); private readonly title = h('h2'); private readonly list = h('ol'); private readonly board: HTMLElement; private readonly tab: HTMLButtonElement; private readonly note = h('p.race-flash', { role: 'status', 'aria-live': 'polite' }); private readonly arrow: HTMLElement; private readonly settings: SettingsStore; private race: Race | null = null; private fade = 0;
  constructor(settings: SettingsStore) {
    this.settings = settings; this.board = h('aside.race-board', { 'aria-label': 'Leaderboard' }, this.title, this.list); this.tab = h<HTMLButtonElement>('button.race-tab', { type: 'button', onclick: () => { this.toggle(); this.tab.blur(); } });
    this.arrow = h('div.race-arrow', { 'aria-hidden': 'true', hidden: true }, s('svg', { viewBox: '-20 -20 40 40' }, s('path', { d: 'M0 -17C5 -8 11 0 17 8C10 4 5 3 0 3C-5 3 -10 4 -17 8C-11 0 -5 -8 0 -17Z' })));
    this.el = h('div.race', { hidden: true }, h('div.race-clock', {}, this.time, this.gate, this.times), this.arrow, h('div.race-side', {}, this.tab, this.board), this.note);
  }
  set(r: Race | null): void { this.race = r; this.el.hidden = !r; this.note.classList.remove('on'); if (r) this.rows(); }
  toggle(): void { if (!this.race?.rows) return; const c = this.settings.now.race; c.board = !c.board; this.settings.save(); this.rows(); }
  rows(): void {
    const r = this.race; if (!r) return; const rows = r.rows, on = this.settings.now.race.board; this.tab.hidden = !rows; this.board.hidden = !rows || !on; say(this.tab, on ? 'Hide times' : 'Show times'); this.tab.setAttribute('aria-expanded', String(on)); if (!rows || !on) return;
    say(this.title, r.title); const mine = rows.findIndex(x => x.me), top = rows.slice(0, 8), shown = mine >= 8 ? [...top.slice(0, 7), rows[mine]] : top; this.list.replaceChildren(...shown.map(x => h(`li${x.me ? '.me' : ''}${x.on ? '' : '.off'}`, { value: rows.indexOf(x) + 1 }, h('span', {}, x.name), h('b', {}, x.ms === null ? '-' : clock(x.ms)))));
  }
  /** A quiet line in the corner that fades by itself. */
  flash(text: string): void { clearTimeout(this.fade); say(this.note, text); this.note.classList.add('on'); this.fade = window.setTimeout(() => this.note.classList.remove('on'), 3500); }
  /** `to`: the next gate in the camera's axes, `half`: half the view, radians. */
  update(t: LapTimer, to: Vector3 | null, halfX: number, halfY: number): void {
    say(this.time, t.running ? clock(Math.floor(t.ms / 10) * 10).slice(0, -1) : t.lastMs === null ? '0.00' : clock(t.lastMs)); say(this.gate, t.running ? `Gate ${t.next + 1} of ${t.count}` : 'Fly through gate 1 to start the clock'); say(this.times, t.bestMs === null ? '' : `Last ${clock(t.lastMs!)}   Best ${clock(t.bestMs)}`);
    const across = to ? Math.atan2(to.x, -to.z) : 0, up = to ? Math.atan2(to.y, Math.hypot(to.x, to.z)) : 0, away = !!to && (Math.abs(across) > halfX * 0.92 || Math.abs(up) > halfY * 0.92); this.arrow.hidden = !away; if (!away) return;
    const a = Math.atan2(to.x, to.y || 1e-6); this.arrow.style.transform = `translate(-50%, -50%) translate(${(Math.sin(a) * 40).toFixed(1)}cqw, ${(-Math.cos(a) * 27).toFixed(1)}cqh) rotate(${(a * DEG).toFixed(0)}deg)`;
  }
  dispose(): void { clearTimeout(this.fade); this.el.remove(); }
}
