/**
 * Limits how often something is drawn without making it stutter: it draws on every 2nd, 3rd... refresh of the screen, so the spacing stays even.
 * The rate is the closest one at or above the limit: 60 gives 60 on a 60, 120 or 360 Hz screen, and 72 on a 144 Hz one.
 */
export class Pacer {
  /** time between two refreshes of the screen, ms; 0 until known */ gapMs = 0; private readonly gaps: number[] = []; private last = -1; private drawn = -1e9; private count = 0;
  /** Call on every animation frame. True: draw now. limit 0 means no limit. */
  due(now: number, limit: number): boolean {
    if (this.last >= 0 && now > this.last) { this.gaps.push(now - this.last); if (this.gaps.length > 40) this.gaps.shift(); if (this.count++ % 10 === 0 && this.gaps.length >= 8) this.gapMs = [...this.gaps].sort((a, b) => a - b)[this.gaps.length >> 2]; } // a low quartile: frames that came late say nothing about the screen
    this.last = now; const every = limit && this.gapMs ? Math.max(1, Math.floor(1000 / limit / this.gapMs + 0.05)) : 1;
    if (every > 1 && now - this.drawn < (every - 0.5) * this.gapMs) return false; this.drawn = now; return true;
  }
}
