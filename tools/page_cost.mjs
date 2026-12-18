// What each screen costs while it just sits there: main-thread time per second and frames per second.  run (dev server on): node tools/page_cost.mjs
import { chromium } from 'playwright';
const b = await chromium.launch({ channel: 'chrome', headless: true });
for (const [name, hash, js] of [['menu home', '', ''], ['settings page', '', "menu.open('settings')"], ['radio setup', '#radio', ''], ['flight', '#fly', ''], ['flight paused', '#fly', 'flight.pause()']]) {
  const p = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage(), c = await p.context().newCDPSession(p); await c.send('Performance.enable'); await p.goto(`http://127.0.0.1:5199/${hash}`); if (hash === '#fly') await p.waitForFunction(() => window.flight?.drawn(), null, { timeout: 25000 }); await p.waitForTimeout(2300); if (js) await p.evaluate(js); await p.waitForTimeout(400);
  const get = async () => Object.fromEntries((await c.send('Performance.getMetrics')).metrics.map(m => [m.name, m.value])), fps = p.evaluate(() => new Promise(r => { let n = 0; const t0 = performance.now(), f = () => { n++; performance.now() - t0 < 3000 ? requestAnimationFrame(f) : r(n / 3); }; requestAnimationFrame(f); })), a = await get(); const rate = await fps, z = await get(), s = z.Timestamp - a.Timestamp, pc = k => `${((100 * (z[k] - a[k])) / s).toFixed(0)}%`;
  console.log(`${name.padEnd(15)} ${rate.toFixed(0).padStart(4)} fps  main thread ${pc('TaskDuration')} (script ${pc('ScriptDuration')}, layout ${pc('LayoutDuration')}, style ${pc('RecalcStyleDuration')})`); await p.context().close();
}
await b.close();
