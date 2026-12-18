// Serves dist/ the way GitHub Pages does, under the repository name, and opens every screen.  run after a build: npm run test:pages [address]
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { chromium } from 'playwright';
const base = '/Photorealistic-Drone-Sim-using-Gaussian-Splats/', types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2', '.txt': 'text/plain' };
let bad = 0; const check = (name, ok, extra = '') => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${extra && !ok ? `  (${extra})` : ''}`); };
const server = createServer((q, r) => { const path = decodeURIComponent(q.url.split('?')[0]), file = path.startsWith(base) ? normalize(join('dist', path.slice(base.length) || 'index.html')) : ''; if (!file.startsWith('dist') || !existsSync(file) || !statSync(file).isFile()) { r.writeHead(404).end(); return; } r.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' }); createReadStream(file).pipe(r); });
await new Promise(f => server.listen(0, '127.0.0.1', f)); const url = process.argv[2] ?? `http://127.0.0.1:${server.address().port}${base}`;
const b = await chromium.launch({ channel: 'chrome', headless: true }), p = await b.newPage({ viewport: { width: 1280, height: 800 } }), errors = [], missing = []; p.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); }); p.on('pageerror', e => errors.push(e.message)); p.on('response', r => { if (r.status() >= 400) missing.push(`${r.status()} ${r.url()}`); });
try {
  await p.goto(url); await p.waitForSelector('.fang'); check('menu opens', true); await p.goto(`${url}#radio`); await p.reload(); await p.waitForSelector('.y2k .chrome'); check('radio setup opens', true);
  await p.goto(`${url}#fly`); await p.reload(); await p.waitForFunction(() => window.flight?.drawn(), null, { timeout: 40000 }); check('the hall loads and draws', true);
  const links = await p.evaluate(async () => { const out = []; for (const f of ['three-MIT', 'spark-MIT', 'orbitron-OFL', 'vt323-OFL', 'barlow-OFL']) if (!(await fetch(`licences/${f}.txt`)).ok) out.push(f); return out; }); check('licence texts are there', !links.length, links.join(' '));
} catch (e) { check('finished', false, e.message.split('\n')[0]); }
check('nothing missing', !missing.length, missing.slice(0, 4).join(' | ')); check('no console errors', !errors.length, errors.slice(0, 3).join(' | ')); await b.close(); server.close(); console.log(bad ? `${bad} problem(s)` : 'all good'); process.exit(bad ? 1 : 0);
