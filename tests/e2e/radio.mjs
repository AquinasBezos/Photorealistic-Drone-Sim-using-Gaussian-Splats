// Drives the radio wizard in a real browser with a simulated transmitter.  run: npm run test:e2e
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';
import { chromium } from 'playwright';

const shots = 'tools/cache/shots/wizard'; mkdirSync(shots, { recursive: true });
let bad = 0; const check = (name, ok, extra = '') => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${extra !== '' && !ok ? `  (${extra})` : ''}`); };
const server = await createServer({ server: { port: 0, strictPort: false, host: '127.0.0.1' }, logLevel: 'error' }); await server.listen();
const url = `http://127.0.0.1:${server.httpServer.address().port}/#radio`;
const browser = await chromium.launch({ channel: 'chrome', headless: true });

/** Replaces navigator.getGamepads with a radio whose channels are throttle, roll, pitch, yaw (pitch and yaw reversed), arm, mode (3 positions). Button 4 is a push button. */
const fakeRadio = () => {
  const r = { on: false, stick: { throttle: -1, roll: 0, pitch: 0, yaw: 0 }, arm: -1, mode: -1, btn: new Set() }; window.radio = r; const j = () => (Math.random() - 0.5) * 0.004;
  navigator.getGamepads = () => r.on ? [null, { id: 'EdgeTX Radiomaster Pocket Joystick (Vendor: 1209 Product: 4f54)', index: 1, connected: true, mapping: '', timestamp: performance.now(), axes: [r.stick.throttle + j(), r.stick.roll + j(), -r.stick.pitch + j(), -r.stick.yaw + j(), r.arm, r.mode, -1, -1], buttons: Array.from({ length: 24 }, (_, i) => ({ pressed: r.btn.has(i), touched: false, value: +r.btn.has(i) })) }, null, null] : [null, null, null, null];
  // moves on by drawn frames, not by the clock: a browser that stalls must not make the stick skip
  const frames = f => new Promise(done => { let t = 0, last = performance.now(); const go = () => { const n = performance.now(); t += Math.min(n - last, 34); last = n; if (f(t)) requestAnimationFrame(go); else done(); }; go(); });
  r.sweep = (c, cycles = 2.3, ms = 520) => frames(t => { const p = t / ms; r.stick[c] = c === 'throttle' ? -Math.cos(p * 2 * Math.PI) : Math.sin(p * 2 * Math.PI); if (p < cycles) return true; r.stick[c] = c === 'throttle' ? -1 : 0; return false; });
  r.hold = async (c, v = 1, ms = 800) => { await frames(t => { r.stick[c] = v; return t < ms; }); r.stick[c] = c === 'throttle' ? -1 : 0; };
};
const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, acceptDownloads: true }), errors = [];
const watch = p => { p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); p.on('pageerror', e => errors.push(`page: ${e.message}`)); };
const page = await context.newPage(); watch(page); await page.addInitScript(fakeRadio); await page.goto(url);

/** Keyboard and touch, in pages of their own, at the same time as the radio run. */
async function fallbacks() {
  const k = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage(); watch(k); await k.goto(url); await k.locator('.row', { hasText: 'Keyboard' }).getByRole('button').click(); await k.waitForSelector('.stage canvas'); await k.keyboard.press('Space'); await k.keyboard.down('KeyW'); await k.keyboard.down('ArrowRight'); await k.waitForFunction(() => +document.querySelector('.num').textContent > 35 && window.__quad.axes().right[1] < -0.2, null, { timeout: 8000 }).catch(() => {});
  const keyed = await k.evaluate(() => ({ r: window.__quad.axes().right[1], n: [...document.querySelectorAll('.num')].map(e => +e.textContent) })); check('keyboard flies', keyed.r < -0.2 && keyed.n[0] > 35, JSON.stringify(keyed)); await k.keyboard.up('KeyW'); await k.keyboard.up('ArrowRight'); await k.screenshot({ path: `${shots}/15_keyboard.png` }); await k.close();
  const phone = await (await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 })).newPage(); watch(phone); await phone.goto(url); await phone.evaluate(() => document.fonts.ready); await phone.screenshot({ path: `${shots}/13_phone_home.png` });
  await phone.locator('.row', { hasText: 'Touch' }).getByRole('button').tap(); await phone.waitForSelector('.stage canvas'); await phone.locator('.touch-mid button').first().tap(); const L = phone.locator('.touch-l'); await L.scrollIntoViewIfNeeded(); const b = await L.boundingBox(); await phone.touchscreen.tap(b.x + b.width / 2, b.y + b.height * 0.3); await phone.waitForTimeout(250);
  const thr = +(await phone.locator('.num').first().textContent()); check('touch throttle stays put', thr > 60 && thr < 95, thr); await phone.screenshot({ path: `${shots}/14_phone_touch.png`, fullPage: true }); const clip = await phone.evaluate(() => { const s = document.querySelector('.screen').getBoundingClientRect(); return [...document.querySelectorAll('.touch-pad')].some(p => { const r = p.getBoundingClientRect(); return r.left < s.left || r.right > s.right; }); }); check('touch sticks fit the screen', !clip); const wide = () => phone.evaluate(() => Math.round(Math.max(...[...document.querySelectorAll('.chassis, .chassis > *, .crown > *, .deck > *, .screen-in > *')].map(e => e.getBoundingClientRect().right)) - innerWidth)); /* the page hides what sticks out, so measure the parts, not the scroll */ let out = await wide(); check('nothing sticks out on a phone', out <= 0, out); await phone.setViewportSize({ width: 360, height: 740 }); await phone.waitForTimeout(200); out = await wide(); check('nor on a small phone', out <= 0, out); await phone.close();
}
const side = fallbacks().catch(e => { bad++; console.log('FAIL keyboard and touch stopped early:', e.message.split('\n')[0]); });

const heading = () => page.textContent('h1'), status = () => page.textContent('.status'), press = n => page.getByRole('button', { name: n, exact: true }).click(), shot = n => page.screenshot({ path: `${shots}/${n}.png` });
const until = async (f, arg, ms = 6000) => { try { await page.waitForFunction(f, arg, { timeout: ms }); return true; } catch { return false; } };
const says = (t, ms) => until(x => document.querySelector('.status').textContent.includes(x), t, ms), titled = (t, ms) => until(x => document.querySelector('h1').textContent.includes(x), t, ms);
const draft = () => page.evaluate(() => JSON.parse(JSON.stringify(window.wizard.state.draft))), pause = ms => page.waitForTimeout(ms);

try {
  await page.evaluate(() => document.fonts.ready); check('opens on the empty home screen', (await heading()) === 'Set up your radio'); await shot('01_home');
  await press('Set up a radio'); check('waits for a radio', await says('Waiting for a radio')); check('cannot go on without one', await page.getByRole('button', { name: 'Use this radio' }).isDisabled());
  await page.evaluate(() => { radio.on = true; radio.stick.roll = 0.5; }); await pause(200); await page.evaluate(() => { radio.stick.roll = 0; }); check('finds the radio', (await page.textContent('.item span')) === 'EdgeTX Radiomaster Pocket Joystick'); await shot('02_radio');
  await press('Use this radio'); check('sees still sticks', await says('Steady')); await shot('03_centre'); await press('Next');

  const stick = async c => { const N = c.toUpperCase(); check(`asks for ${c}`, await titled(`Move only ${N}`)); await page.evaluate(x => radio.sweep(x), c); check(`finds ${c}`, await titled(`Push ${N}`), await status()); await page.evaluate(x => radio.hold(x), c); check(`sets ${c}`, await says(`${N} is set`)); };
  check('throttle prompt', await titled('Move only THROTTLE')); const moving = page.evaluate(() => radio.sweep('throttle', 2.3, 900)); await pause(900); await shot('04_throttle'); await moving;
  await titled('Push THROTTLE'); await pause(700); await shot('05_hold'); await page.evaluate(() => radio.hold('throttle')); check('sets throttle', await says('THROTTLE is set'));
  await titled('Move only YAW'); await page.evaluate(() => radio.sweep('throttle')); check('warns when the stick is already used', (await status()).includes('already your THROTTLE'), await status()); await shot('06_wrong_stick');
  await page.evaluate(() => { radio.on = false; }); await pause(200); check('says when the radio is unplugged', await page.isVisible('.lost')); await shot('07_unplugged'); await page.evaluate(() => { radio.on = true; }); await pause(200); check('carries on when it is back', !(await page.isVisible('.lost')));
  await stick('yaw'); await stick('pitch'); await stick('roll');
  const a = (await draft()).axes; check('channels are right', a.throttle.index === 0 && a.roll.index === 1 && a.pitch.index === 2 && a.yaw.index === 3); check('reversed channels are right', !a.throttle.invert && !a.roll.invert && a.pitch.invert && a.yaw.invert);

  check('asks for the arm switch', await titled('Flip your ARM')); await pause(100); await page.evaluate(() => { radio.stick.roll = 1; }); check('refuses a stick as a switch', await says('ROLL stick')); await page.evaluate(() => { radio.stick.roll = 0; radio.arm = 1; }); check('finds the arm switch', await says('channel 5')); await pause(250); await shot('08_arm'); await press('Next');
  await page.evaluate(() => { radio.arm = -1; }); for (const v of [0, 1, 0, -1]) { await page.evaluate(x => { radio.mode = x; }, v); await pause(350); } check('refuses the arm switch as the mode switch, then finds 3 positions', await says('3 positions'), await status()); await shot('09_mode'); await press('Next');
  await page.evaluate(() => { radio.btn.add(4); }); await pause(200); await page.evaluate(() => { radio.btn.delete(4); }); check('finds the reset button', await says('button 5')); await press('Next');
  await page.locator('#deadband').fill('0.02'); await page.locator('#expo').fill('0.3'); await page.evaluate(() => { radio.stick.roll = 0.6; }); await pause(200); await shot('10_feel'); const read = await page.textContent('.c-read'); /* the simulated radio wobbles a little, so work out what the shown input should give with 2 % deadband and 30 % expo, to within its rounding */ const [inp, outp] = (read.match(/-?\d+/g) ?? []).map(Number), feel = x => { const u = (x / 100 - 0.02) / 0.98; return 100 * (0.3 * u ** 3 + 0.7 * u); }; check('curve follows the stick', (inp === 60 || inp === 61) && outp >= Math.round(feel(inp - 0.5)) && outp <= Math.round(feel(inp + 0.5)), read); await press('Next');

  check('3D view starts', await until(() => !!document.querySelector('.stage canvas'))); await page.evaluate(() => { radio.stick.roll = 0; window.__quad.level(); });
  const tilt = async (c, v) => { await page.evaluate(() => window.__quad.level()); await page.evaluate(([x, y]) => { radio.stick[x] = y; }, [c, v]); await pause(350); const q = await page.evaluate(() => window.__quad.axes()); await page.evaluate(x => { radio.stick[x] = 0; }, c); await pause(250); return q; };
  check('roll right drops the right side', (await tilt('roll', 1)).right[1] < -0.5); check('pitch forward drops the nose', (await tilt('pitch', 1)).nose[1] < -0.5); check('yaw right turns the nose right', (await tilt('yaw', 0.35)).nose[0] > 0.1);
  await page.evaluate(() => { Object.assign(radio.stick, { throttle: 0.3, roll: 0.55, pitch: 0.35 }); radio.arm = 1; radio.mode = 1; }); await pause(350); const lamps = await page.locator('.lamps .lamp').allTextContents(); check('arm and mode show live', lamps.join() === 'Armed,Turtle', lamps.join()); await page.evaluate(() => { radio.mode = -1; }); await pause(500); await page.evaluate(() => window.__quad.level()); await pause(500); await shot('11_test');
  await page.fill('#pname', 'My Pocket'); await press('Save'); check('saves', await says('Saved My Pocket'));

  await page.reload(); await page.evaluate(() => document.fonts.ready); check('still there after a reload', (await page.locator('.row b').first().textContent()) === 'My Pocket'); await page.evaluate(() => { radio.on = true; }); await pause(150); await shot('12_saved');
  const [dl] = await Promise.all([page.waitForEvent('download'), press('Export')]), file = `${shots}/profile.json`; await dl.saveAs(file); const saved = JSON.parse(readFileSync(file, 'utf8')); check('exports', dl.suggestedFilename() === 'My_Pocket.json' && saved.deadband === 0.02 && saved.mode.positions.map(x => x.mode).join() === 'angle,acro,turtle');
  await press('Delete'); await press('Really delete?'); check('deletes after asking twice', (await heading()) === 'Set up your radio'); await page.setInputFiles('input[type=file]', file); check('imports', await says('Imported My Pocket')); writeFileSync(`${shots}/broken.json`, '{"v":1}'); await page.setInputFiles('input[type=file]', `${shots}/broken.json`); check('refuses a broken file', await says('Could not import'));
  await press('Adjust'); check('adjust opens the feel step', (await heading()) === 'Stick feel'); await press('Back');

} catch (e) { bad++; console.log('FAIL stopped early:', e.message.split('\n')[0], '| screen:', await heading().catch(() => '?'), '|', await status().catch(() => '?')); await shot('99_stopped').catch(() => {}); }
await side; check('no console errors', errors.length === 0, errors.slice(0, 5).join(' | ')); await browser.close(); await server.close(); console.log(bad ? `${bad} problem(s)` : 'all good'); process.exit(bad ? 1 : 0);
