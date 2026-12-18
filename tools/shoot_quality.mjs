// screenshots of the quality map.  usage: node tools/shoot_quality.mjs
import { chromium } from 'playwright'; const out = 'tools/cache/shots';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 1100, height: 560 } }), err = [];
p.on('console', m => { if (m.type() === 'error') err.push(m.text()); }); p.on('pageerror', e => err.push('page: ' + e.message));
await p.goto('http://127.0.0.1:5199/debug.html'); await p.waitForFunction(() => window.dbg?.ready, null, { timeout: 60000 }); await p.waitForTimeout(1500);
const S = [['top', [8, 33, -2, 0, -90], { splat: false, heat: true, y: 1.25 }], ['topw', [8, 33, -2, 0, -90], { splat: false, heat: true, worst: true, y: 1.25 }], ['slice', [6, 2.2, 2.4, -90, -12], { splat: true, heat: true, worst: false, y: 1.0 }], ['tint1', [6, 1.2, 2.4, -90, 0], { heat: false, tint: true }], ['tint2', [20, 1.6, 2.4, -90, -5], { tint: true }], ['tint3', [2, 2, 0, 90, -5], { tint: true }]];
for (const [n, v, s] of S) { await p.evaluate(([v, s]) => { Object.assign(dbg.state, s); dbg.apply(); dbg.set(...v); }, [v, s]); await p.waitForTimeout(1300); await p.screenshot({ path: `${out}/q_${n}.png` }); console.log(n, (await p.textContent('#info')).replace(/\s+/g, ' ')); }
console.log('errors:', err.length ? err : 'none'); await b.close();
