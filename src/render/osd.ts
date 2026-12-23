import { DataTexture, LinearFilter, RGFormat, UnsignedByteType } from 'three';
import { BATTERY_SAG_V, BATTERY_WARN_V } from '../config/quad.ts';
import type { OsdSettings } from '../config/settings.ts';

/**
 * Flight display in the style of a MAX7456 chip: 30 x 16 characters of 12 x 18 dots (PAL), white with a black edge, mixed into the camera picture before the radio link, so it breaks up with it.
 * The letters are drawn for this project. Betaflight's own font files are GPL, so none of their artwork is used (docs/research/fonts.md).
 */
export const COLS = 30, ROWS = 16, CW = 12, CH = 18, OSD_W = COLS * CW, OSD_H = ROWS * CH;
/** Picture symbols, as single characters so they can sit in ordinary strings. */
export const SYM = { rssi: '\x01', lq: '\x02', thr: '\x03', mah: '\x04', volt: '\x05', amp: '\x06', fly: '\x07', kmh: '\x08', metre: '\x0b', alt: '\x0c', crossL: '\x0e', crossR: '\x0f', batt: (f: number): string => String.fromCharCode(0x10 + Math.round(Math.min(1, Math.max(0, f)) * 6)), bar: (i: number): string => String.fromCharCode(0x80 + i) } as const;

// 4 x 7 letters, one hex digit per row; every dot is drawn 2 x 2. Letters that need finer lines are 8 wide, two digits per row.
const THIN: Record<string, string> = { 0: '6999996', 1: '2622227', 2: '691248F', 3: '6916196', 4: '999F111', 5: 'F8E1196', 6: '688E996', 7: 'F112244', 8: '6996996', 9: '6997116', A: '699F999', B: 'E99E99E', C: '6988896', D: 'E99999E', E: 'F88E88F', F: 'F88E888', G: '698B996', H: '999F999', I: '7222227', J: '1111196', K: '99ACA99', L: '888888F', O: '6999996', P: 'E99E888', Q: '69999A5', R: 'E99EA99', S: '6986196', U: '9999996', Z: 'F12248F', '.': '0000066', ':': '0660660', '-': '000F000', '<': '1248421', '>': '8421248', '/': '1122448', '!': '6666066', '%': '9912499' };
const WIDE: Record<string, string> = { M: 'C3E7FFDBC3C3C3', N: 'C3E3F3DBCFC7C3', T: 'FF181818181818', V: 'C3C3C3C3663C18', W: 'C3C3C3DBDBFF66', X: 'C3663C183C66C3', Y: 'C3C3663C181818' };
const MINI: Record<string, string> = { L: '44447', Q: '25563', T: '72222', H: '55755', F: '74644', M: '57755', N: '65555', A: '25755', K: '55655', V: '55552', h: '44655', '%': '51245', '/': '11244' }; // 3 x 5

type Dots = Uint8Array; const px = (d: Dots, x: number, y: number): void => { if (x >= 0 && y >= 0 && x < CW && y < CH) d[y * CW + x] = 1; };
const box = (d: Dots, x: number, y: number, w: number, h: number): void => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) px(d, x + i, y + j); };
const mini = (d: Dots, c: string, x: number, y: number, k = 1): void => { [...MINI[c]].forEach((r, j) => { for (let i = 0; i < 3; i++) if ((parseInt(r, 16) >> (2 - i)) & 1) box(d, x + i * k, y + j * k, k, k); }); };
function glyph(c: string): Dots {
  const d = new Uint8Array(CW * CH), n = c.charCodeAt(0), bars = (y: number): void => { for (let i = 0; i < 3; i++) box(d, 1 + i * 4, y + 4 - i * 2, 2, 3 + i * 2); };
  if (THIN[c]) [...THIN[c]].forEach((r, j) => { for (let i = 0; i < 4; i++) if ((parseInt(r, 16) >> (3 - i)) & 1) box(d, 2 + i * 2, 2 + j * 2, 2, 2); });
  else if (WIDE[c]) for (let j = 0; j < 7; j++) { const r = parseInt(WIDE[c].slice(j * 2, j * 2 + 2), 16); for (let i = 0; i < 8; i++) if ((r >> (7 - i)) & 1) box(d, 2 + i, 2 + j * 2, 1, 2); }
  else if (c === SYM.rssi) bars(8); else if (c === SYM.lq) { mini(d, 'L', 1, 1); mini(d, 'Q', 6, 1); bars(9); } else if (c === SYM.thr) { mini(d, 'T', 2, 2); mini(d, 'H', 7, 2); mini(d, '%', 4, 10); } else if (c === SYM.mah) { mini(d, 'M', 1, 2); mini(d, 'A', 6, 2); mini(d, 'h', 6, 10); }
  else if (c === SYM.volt) mini(d, 'V', 2, 6, 2); else if (c === SYM.amp) mini(d, 'A', 2, 6, 2); else if (c === SYM.fly) { mini(d, 'F', 1, 2); mini(d, 'L', 6, 2); mini(d, 'M', 1, 10); mini(d, 'N', 6, 10); } else if (c === SYM.kmh) { mini(d, 'K', 1, 2); mini(d, 'M', 6, 2); mini(d, '/', 2, 10); mini(d, 'H', 6, 10); } else if (c === SYM.metre) mini(d, 'M', 2, 6, 2);
  else if (c === SYM.alt) { for (let j = 0; j < 5; j++) box(d, 5 - j, 3 + j, 2 + j * 2, 1); box(d, 5, 8, 2, 7); } else if (c === SYM.crossL) { box(d, 0, 17, 6, 1); box(d, 11, 15, 1, 3); } else if (c === SYM.crossR) { box(d, 6, 17, 6, 1); box(d, 0, 15, 1, 3); }
  else if (n >= 0x10 && n <= 0x16) { box(d, 5, 1, 3, 1); box(d, 3, 2, 7, 1); box(d, 3, 15, 7, 1); box(d, 3, 2, 1, 14); box(d, 9, 2, 1, 14); box(d, 4, 15 - 2 * (n - 0x10), 5, 2 * (n - 0x10)); } else if (n >= 0x80 && n <= 0x88) box(d, 0, 2 * (n - 0x80), 12, 2);
  return d;
}

/** What the display needs to know. Everything comes from the simulation. */
export interface OsdState {
  rssiDbm: number; lq: number; amps: number; throttle: number; armed: boolean; crashed: boolean; mode: 'angle' | 'acro'; /** turtle mode: switch on, or armed in it */ turtle: 'off' | 'ready' | 'active'; mah: number; capacityMah: number; volts: number; restVolts: number; flightS: number; speedMs: number; altitudeM: number; rollDeg: number; pitchDeg: number;
  /** seconds since arming */ armedFor: number;
}
/** A pack at or above this is called full. Betaflight's default for "battery full" is 4.1 V. */ export const FULL_V = 4.1;
const clock = (s: number): string => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
/** The warning in the middle, most urgent first. `blink` is false half of the time. */
export function warning(s: OsdState, blink: boolean): string {
  if (s.turtle === 'active') return '> CRASH FLIP <'; if (s.turtle === 'ready' && !s.armed) return 'CRASH FLIP SWITCH'; // Betaflight's words, osd_warnings.c:137-148
  if (s.crashed) return blink ? 'CRASH' : ''; if (!s.armed) return 'DISARMED'; if (s.restVolts < BATTERY_SAG_V) return blink ? 'LAND NOW' : ''; if (s.restVolts < BATTERY_WARN_V) return blink ? 'LOW BATTERY' : ''; // charge left, not the dip under load, or every punch-out would set it off
  return s.armedFor < 4 && s.restVolts < FULL_V ? 'BATT < FULL' : '';
}
/** The whole screen as 16 strings of 30 characters. */
export function layout(s: OsdState, o: OsdSettings, blink: boolean): string[] {
  const g = Array.from({ length: ROWS }, () => Array<string>(COLS).fill(' ')); if (!o.on) return g.map(r => r.join(''));
  const put = (row: number, col: number, t: string): void => { [...t].forEach((c, i) => { if (col + i >= 0 && col + i < COLS) g[row][col + i] = c; }); }, right = (row: number, col: number, t: string): void => put(row, col - t.length + 1, t);
  if (o.horizon) for (let c = 10; c < 20; c++) { const y = 8 - Math.min(4, Math.max(-4, 0.205 * s.pitchDeg)) - (c + 0.5 - 15) * Math.tan((Math.min(75, Math.max(-75, s.rollDeg)) * Math.PI) / 180) * (CW / CH); if (y >= 4 && y < 12) g[Math.floor(y)][c] = SYM.bar(Math.min(8, Math.floor((y % 1) * 9))); } // 0.205 rows per degree: 6.9 pixels per degree for the default lens, so it moves with the picture
  if (o.crosshair) put(7, 14, SYM.crossL + SYM.crossR);
  put(1, 2, `${SYM.rssi}${Math.round(s.rssiDbm)}`); put(2, 2, `${SYM.lq}2:${Math.round(s.lq)}`); right(1, 27, `${s.amps.toFixed(s.amps < 10 ? 2 : 1)}${SYM.amp}`); right(2, 27, `${SYM.thr}${String(Math.round(s.throttle * 100)).padStart(4)}`);
  if (o.speed) put(7, 2, `${Math.round(s.speedMs * 3.6)}${SYM.kmh}`); if (o.altitude) right(7, 27, `${SYM.alt}${Math.max(0, s.altitudeM).toFixed(1)}${SYM.metre}`);
  const left = 1 - s.mah / s.capacityMah, cell = SYM.batt(left); put(11, 2, `${String(Math.round(s.mah)).padStart(4)}${SYM.mah}`); put(12, 2, `${cell}${s.volts.toFixed(2)}${SYM.volt}`); put(13, 2, `${cell} ${s.volts.toFixed(1)}${SYM.volt}`); right(13, 27, `${SYM.fly}${clock(s.flightS)}`); put(13, 13, s.turtle === 'active' || (s.turtle === 'ready' && !s.armed) ? 'TURT' : s.mode === 'acro' ? 'ACRO' : 'ANGL');
  const w = warning(s, blink); put(9, Math.round((COLS - w.length) / 2), w); return g.map(r => r.join(''));
}

/** Turns the characters into a two-channel picture: brightness, and how solid it is. Only redrawn when the text changes. */
export class OsdPicture {
  readonly data = new Uint8Array(OSD_W * OSD_H * 2); readonly texture = new DataTexture(this.data, OSD_W, OSD_H, RGFormat, UnsignedByteType); private shown = ''; private readonly cache = new Map<string, Dots>();
  constructor() { this.texture.minFilter = this.texture.magFilter = LinearFilter; this.texture.needsUpdate = true; }
  /** Returns true when something changed. */
  draw(lines: readonly string[]): boolean {
    const key = lines.join('\n'); if (key === this.shown) return false; this.shown = key; const D = this.data; D.fill(0);
    lines.forEach((line, row) => { for (let col = 0; col < COLS; col++) { const c = line[col]; if (c === ' ' || c === undefined) continue; let g = this.cache.get(c); if (!g) this.cache.set(c, g = glyph(c));
      for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) if (g[y * CW + x]) { const X = col * CW + x, Y = row * CH + y; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (X + i >= 0 && X + i < OSD_W && Y + j >= 0 && Y + j < OSD_H) D[((Y + j) * OSD_W + X + i) * 2 + 1] = 255; D[(Y * OSD_W + X) * 2] = 255; } } });
    this.texture.needsUpdate = true; return true;
  }
  dispose(): void { this.texture.dispose(); }
}
