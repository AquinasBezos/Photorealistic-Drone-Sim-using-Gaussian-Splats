// screenshots of the debug viewer.  usage: node tools/shoot_debug.mjs [outdir]
import { chromium } from 'playwright'; import fs from 'node:fs';
const out = process.argv[2] ?? 'tools/cache/shots'; fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 960, height: 540 } }), err = [];
p.on('console', m => { if (m.type() === 'error') err.push(m.text()); }); p.on('pageerror', e => err.push('page: ' + e.message));
await p.goto('http://127.0.0.1:5199/debug.html'); await p.waitForFunction(() => window.dbg?.ready, null, { timeout: 60000 }); await p.waitForTimeout(2500);
console.log('GPU:', await p.evaluate(() => { const g = document.createElement('canvas').getContext('webgl2'), e = g.getExtension('WEBGL_debug_renderer_info'); return g.getParameter(e.UNMASKED_RENDERER_WEBGL); }));
const V = [[6, 1.2, 2.4, -90, 0], [20, 1.6, 2.4, -90, -5], [-6, 2, -1, 90, -5], [16, 2.4, -5, 160, -20]];
for (let i = 0; i < V.length; i++) for (const [n, s] of [['a', { splat: true, vox: false }], ['b', { splat: true, vox: true }], ['c', { splat: false, vox: true }]]) {
  await p.evaluate(([v, s]) => { Object.assign(dbg.state, s); dbg.apply(); dbg.set(...v); }, [V[i], s]); await p.waitForTimeout(900); await p.screenshot({ path: `${out}/v${i + 1}${n}.png` }); }
console.log(await p.textContent('#info')); console.log('errors:', err.length ? err : 'none'); await b.close();
