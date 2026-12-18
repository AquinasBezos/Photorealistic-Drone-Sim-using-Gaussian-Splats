// Finds good places for the start pad: real floor, room to take off, and the best-looking view ahead.  run: node tools/find_start.ts
import { readFileSync } from 'node:fs'; import { parseGrid } from '../src/sim/grid.ts'; import { DistanceField } from '../src/sim/grid.ts'; import { QualityField } from '../src/sim/quality.ts';
const load = async (n: string): Promise<Awaited<ReturnType<typeof parseGrid>>> => { const b = readFileSync(new URL(`../public/assets/${n}.bin`, import.meta.url)); return parseGrid(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer); }, c = await load('collision'), q0 = await load('quality'), w = new DistanceField(c.head, c.data), q = new QualityField(q0.head, q0.data);
const floorAt = (x: number, z: number, from: number): number => { let y = from; while (y > -0.2 && w.sample(x, y, z) > 0.005) y -= 0.01; return y; };
const s = c.head.spawn; console.log('old start', s, 'surface below it at', floorAt(s[0], s[2], s[1]).toFixed(2), 'm');
const heights: number[] = [], out: { x: number; z: number; yaw: number; floor: number; score: number; ahead: number }[] = [];
for (let x = -14; x <= 33; x += 0.5) for (let z = -7; z <= 3.5; z += 0.5) {
  const floor = floorAt(x, z, 1.2); heights.push(floor); if (floor > 0.16) continue; let room = true; for (let y = floor + 0.5; y < 2.2 && room; y += 0.2) if (w.sample(x, y, z) < 0.4) room = false; if (!room) continue;
  for (let yaw = 0; yaw < 360; yaw += 30) { const a = yaw * Math.PI / 180, cs = Math.cos(a), sn = Math.sin(a), R = [cs, 0, sn, 0, 1, 0, -sn, 0, cs], dir = [-sn, 0, -cs]; let d = 0; while (d < 15 && w.sample(x + dir[0] * d, 1.2, z + dir[2] * d) > 0.25) d += 0.1; if (d < 4) continue; // open ahead
    let score = 0; for (const [f, y] of [[0, 0.3], [0, 1.2], [1.5, 1.2], [3, 1.2]]) score += q.view(x + dir[0] * f, y, z + dir[2] * f, R, 1.04, 0.91) / 4; out.push({ x, z, yaw, floor, score, ahead: d }); } }
out.sort((a, b) => b.score - a.score); console.log(out.length, 'candidates'); for (const o of out.slice(0, 10)) console.log(`x ${o.x} z ${o.z} yaw ${o.yaw}  floor ${o.floor.toFixed(2)}  score ${o.score.toFixed(1)}  open ahead ${o.ahead.toFixed(1)} m`);
const far = out.filter(o => o.ahead > 9); console.log('with more than 9 m ahead:'); for (const o of far.slice(0, 6)) console.log(`x ${o.x} z ${o.z} yaw ${o.yaw}  floor ${o.floor.toFixed(2)}  score ${o.score.toFixed(1)}  open ahead ${o.ahead.toFixed(1)} m`);
heights.sort((a, b) => a - b); console.log('lowest surface from 1.2 m down, over the hall, 5/25/50/75/95 %:', [.05, .25, .5, .75, .95].map(p => heights[Math.floor(p * (heights.length - 1))].toFixed(2)).join(' '));
// the best pad in each part of the hall: at least 6 m apart, with at least 5 m open ahead
const pads: typeof out = []; for (const o of out.filter(o => o.ahead > 5)) if (pads.every(p => Math.hypot(p.x - o.x, p.z - o.z) > 6)) pads.push(o);
console.log('spread over the hall:'); for (const o of pads) console.log(`x ${o.x} z ${o.z} yaw ${o.yaw}  floor ${o.floor.toFixed(2)}  score ${o.score.toFixed(1)}  open ahead ${o.ahead.toFixed(1)} m`);
