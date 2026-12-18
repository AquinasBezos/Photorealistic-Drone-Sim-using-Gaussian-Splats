// usage: node tools/render_accuracy.mjs  -> cache/shots/acc_<name>_<view>.png
import { chromium } from 'playwright';
const C = JSON.parse(process.argv[2]); const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const V = [[6, 1.2, 2.4, -90, 0], [20, 1.6, 2.4, -90, -5], [-6, 2, -1, 90, -5], [16, 2.4, -5, 160, -20]];
await Promise.all([0, 1].map(async w => { for (const [i, [n, s]] of Object.entries(C).entries()) { if (i % 2 !== w) continue; const p = await b.newPage({ viewport: { width: 960, height: 540 } }); p.on('pageerror', e => console.log(n, 'error', e.message)); await p.goto('http://127.0.0.1:5199/rendertest.html?' + s); await p.waitForFunction(() => window.rt?.ready, null, { timeout: 60000 });
  for (let k = 0; k < 4; k++) { await p.evaluate(v => rt.view(v), V[k]); await p.waitForTimeout(700); await p.screenshot({ path: `tools/cache/shots/acc_${n}_${k + 1}.png` }); } await p.close(); } })); await b.close();
