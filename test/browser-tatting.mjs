// Browser test (0.6.9): Tatting in the demo. The trike, hang glider and cart variants (E), takeoff and landing
// (button and G), the control bar keys moving the wing, the strobe, Show pilot, every camera view showing the model,
// the five LOD stages, and no scrolling at 1440 x 760 and 1280 x 700.
//   node test/browser-tatting.mjs <url> [shots dir]
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');

const url = process.argv[2] || 'http://127.0.0.1:18790/avioweave-hangar/';
const out = process.argv[3] || 'test-shots/tatting';
mkdirSync(out, { recursive: true });
let pass = 0, fail = 0;
const check = (name, ok, info = '') => { ok ? pass++ : fail++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info ? '  ' + info : ''}`); };
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];
for (const [w, h] of [[1440, 760], [1280, 700]]) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  page.setDefaultTimeout(240000);
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/avioweave-liveries\/catalog\.json/.test(m.location()?.url || '')) errors.push(m.text()); });
  await page.addInitScript(() => { const t = setInterval(() => { if (window.demo) { window.demo.stop(); window.demo.start = () => {}; clearInterval(t); } }, 5); });
  await page.goto(url + '#tatting');
  await page.waitForFunction(() => window.demo && demo.plane && demo.model === 'tatting');
  const head = await page.evaluate(() => ({ model: demo.model, variant: demo.plane.view.variant, legend: document.querySelectorAll('#legend .row').length, bar: document.getElementById('barLo').textContent, row: !document.getElementById('flight').hidden, btn: document.getElementById('launchBtn').textContent,
    scroll: Math.max(document.documentElement.scrollHeight - innerHeight, document.querySelector('.side').scrollHeight - document.querySelector('.side').clientHeight), opt: [...document.querySelectorAll('#model option')].map((o) => o.value) }));
  check(`${w}x${h}: Tatting opens from #tatting as the trike, parked (Take off), its own keys and bar`, head.model === 'tatting' && head.variant === 'trike' && head.legend >= 15 && head.bar === 'ROLL L' && head.row && head.btn === 'Take off' && head.opt.includes('tatting'), JSON.stringify(head));
  check(`${w}x${h}: nothing scrolls`, head.scroll <= 0, `${head.scroll} px`);
  if (w !== 1440) { await page.close(); continue; }
  await page.evaluate(() => {
    demo.setNight(false);
    window.frame = () => { demo.renderer.render(demo.scene, demo.camera); const gl = demo.renderer.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, px = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); return { W, H, px }; };
    window.diff = (a, b) => { let n = 0; for (let i = 0; i < a.px.length; i += 4) if (Math.abs(a.px[i] - b.px[i]) + Math.abs(a.px[i + 1] - b.px[i + 1]) + Math.abs(a.px[i + 2] - b.px[i + 2]) > 30) n++; return n; };
    window.ink = (f) => { const bg = [f.px[0], f.px[1], f.px[2]]; let n = 0; for (let i = 0; i < f.px.length; i += 4 * 7) if (Math.abs(f.px[i] - bg[0]) + Math.abs(f.px[i + 1] - bg[1]) + Math.abs(f.px[i + 2] - bg[2]) > 40) n++; return n; };
  });
  // every camera view shows the trike
  const views = await page.evaluate(() => Object.fromEntries(['pilot', 'cart', 'wing', 'engine', 'quarter', 'top'].map((v) => { demo.setView(v); demo.render(0); return [v, ink(frame())]; })));
  check('every camera view (Shift+1..6) shows the model', Object.values(views).every((n) => n > 2000), JSON.stringify(views));
  await page.evaluate(() => { demo.setView('quarter'); demo.render(0); });
  await page.locator('#scene').screenshot({ path: `${out}/trike-quarter.png` });
  // the control bar keys move the wing (seen from the wing view)
  await page.locator('#scene').focus();
  const barMove = await page.evaluate(() => { demo.setView('wing'); demo.render(0); return null; });
  void barMove;
  const f0 = await page.evaluate(() => { demo.render(0); window.__f0 = frame(); return demo.plane.view.wingPitchDeg; });
  await page.keyboard.down('ArrowUp'); await page.evaluate(() => { for (let i = 0; i < 30; i++) demo.step(1 / 30); demo.render(0); });
  const up = await page.evaluate(() => ({ pitch: demo.plane.view.wingPitchDeg, bar: demo.plane.view.bar.pitch, changed: diff(window.__f0, frame()), st: [...document.querySelectorAll('#legend .st')].map((t) => t.textContent).join('|') }));
  await page.keyboard.up('ArrowUp');
  check('↑ pushes the bar out: the wing\'s nose comes up and the picture changes; the key list says so', up.bar === 1 && up.pitch > f0 + 6 && up.changed > 2000 && /\bout\b/.test(up.st), JSON.stringify({ ...up, st: undefined, f0 }));
  await page.keyboard.down('ArrowLeft'); await page.evaluate(() => { for (let i = 0; i < 30; i++) demo.step(1 / 30); demo.render(0); });
  const roll = await page.evaluate(() => ({ roll: demo.plane.view.bar.roll, bar: document.getElementById('trim').dataset.trim }));
  await page.keyboard.up('ArrowLeft'); await page.evaluate(() => { for (let i = 0; i < 30; i++) demo.step(1 / 30); });
  check('← rolls left and the ROLL bar shows it', roll.roll === -1 && +roll.bar < -0.9, JSON.stringify(roll));
  // the strobe: on / off differs in the quarter view (night)
  const strobe = await page.evaluate(() => {
    demo.setNight(true); demo.setView('quarter');
    demo.plane.update({ ...demo.plane.view, lights: { strobe: false }, onGround: true, instant: true }, 0); demo.renderer.render(demo.scene, demo.camera); const a = frame();
    demo.plane.update({ lights: { strobe: true }, blink: false, onGround: true, instant: true }, 0); const b = frame();
    demo.setNight(false); return diff(a, b);
  });
  check('the white strobe lights up when on', strobe > 50, `${strobe} pixels`);
  // Take off (button): the trike climbs away and the phase reads climbing, then flying; Land brings it back
  const before = await page.evaluate(() => demo.plane.view.launch.phase);
  await page.click('#launchBtn');
  const to = await page.evaluate((b) => { const seen = [b]; for (let i = 0; i < 30 * 6; i++) { demo.step(1 / 30); const p = demo.plane.view.launch.phase; if (seen[seen.length - 1] !== p) seen.push(p); } demo.render(0); return { seen, btn: document.getElementById('launchBtn').textContent, fly: demo.plane.view.flying }; }, before);
  check('Take off: the trike climbs away (ground -> climbing -> flying), the button turns to Land', JSON.stringify(to.seen) === JSON.stringify(['ground', 'climbing', 'flying']) && to.btn === 'Land' && to.fly === 1, JSON.stringify(to));
  await page.locator('#scene').screenshot({ path: `${out}/trike-flying.png` });
  await page.click('#launchBtn'); await page.evaluate(() => { for (let i = 0; i < 30 * 6; i++) demo.step(1 / 30); });
  // E: hang glider (foot launch with the flight row), then cart (no wing: no flight row), then back to the trike
  await page.locator('#scene').focus(); await page.keyboard.press('e');
  const hg = await page.evaluate(() => { for (let i = 0; i < 3; i++) demo.step(1 / 30); demo.render(0); return { v: demo.plane.view.variant, row: !document.getElementById('flight').hidden, phase: demo.plane.view.launch.phase, st: [...document.querySelectorAll('#legend .st')].map((t) => t.textContent).join('|') }; });
  check('E: the hang glider, standing (the demo keeps it on the ground), with the flight row; the key list names it', hg.v === 'hangglider' && hg.row && /Hang glider/.test(hg.st), JSON.stringify(hg));
  await page.click('#launchBtn');
  const hgUp = await page.evaluate(() => { const seen = []; for (let i = 0; i < 30 * 10; i++) { demo.step(1 / 30); const p = demo.plane.view.launch.phase; if (seen[seen.length - 1] !== p) seen.push(p); } demo.setView('quarter'); demo.render(0); return seen; });
  check('hang glider Take off: ground -> running -> launching -> flying', JSON.stringify(hgUp) === JSON.stringify(['ground', 'running', 'launching', 'flying']), JSON.stringify(hgUp));
  await page.locator('#scene').screenshot({ path: `${out}/hangglider-flying.png` });
  // Show pilot off: no pilot meshes
  const pil = await page.evaluate(() => {
    const count = () => { let n = 0; demo.plane.group.traverse((o) => { if (o.isMesh && /^(pilot-|helmet$|glove$|boot$)/.test(o.name)) { let v = true; for (let p = o; p; p = p.parent) if (!p.visible) v = false; if (v) n++; } }); return n; };
    const a = count(); document.getElementById('showPilot').click(); const b = count(); document.getElementById('showPilot').click(); return { a, b, c: count() };
  });
  check('Show pilot off hides him, on brings him back', pil.a > 8 && pil.b === 0 && pil.c === pil.a, JSON.stringify(pil));
  await page.keyboard.press('e');
  const cart = await page.evaluate(() => { for (let i = 0; i < 3; i++) demo.step(1 / 30); demo.setView('cart'); demo.render(0); return { v: demo.plane.view.variant, row: !document.getElementById('flight').hidden, ink: ink(frame()) }; });
  check('E again: the cart alone, no flight row, still drawn', cart.v === 'cart' && !cart.row && cart.ink > 1500, JSON.stringify(cart));
  await page.locator('#scene').screenshot({ path: `${out}/cart.png` });
  await page.keyboard.press('e');
  // LOD: V cycles every stage; the table has five columns
  await page.locator('#scene').focus();
  const seenLod = [];
  for (let i = 0; i < 6; i++) { await page.keyboard.press('v'); seenLod.push(await page.evaluate(() => { demo.render(0); return demo.plane.level; })); }
  const lod = { seen: seenLod, cols: await page.evaluate(() => document.querySelectorAll('#lodTable thead th').length) };
  check('V steps through high, medium, low, far, dot; five LOD columns', ['high', 'medium', 'low', 'far', 'dot'].every((s) => lod.seen.includes(s)) && lod.cols === 6, JSON.stringify(lod));
  await page.close();
}
check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
