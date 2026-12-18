/** The hall's outlines at a few heights, traced by tools/hall_lines.ts. Centimetres: each line is [height index, x0, z0, dx, dz, dx, dz, ...]. */
export interface Hall { y: number[]; lines: number[][] }
let once: Promise<Hall> | null = null;
export function loadHall(): Promise<Hall> { return once ??= fetch('assets/hall.json').then(r => { if (!r.ok) throw new Error(`hall.json: HTTP ${r.status}`); return r.json() as Promise<Hall>; }).catch(e => { once = null; throw e; }); }
/** SVG path, in metres, of the outlines at one height, seen from above. */
export function hallPath(h: Hall, level: number): string {
  let d = ''; for (const l of h.lines) { if (l[0] !== level) continue; d += `M${l[1] / 100} ${l[2] / 100}`; for (let i = 3; i < l.length; i += 2) d += `l${l[i] / 100} ${l[i + 1] / 100}`; } return d;
}
