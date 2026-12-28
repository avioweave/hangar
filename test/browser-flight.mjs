// Browser test (0.6.8): Bobbin's takeoff / landing controls and the Show pilot toggle in the demo.
//   node test/browser-flight.mjs <url> [shots dir]
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');

const url = process.argv[2] || 'http://127.0.0.1:18790/avioweave-hangar/';
const out = process.argv[3] || 'test-shots/flight';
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
  await page.goto(url + '#bobbin');
  await page.waitForFunction(() => window.demo && demo.plane && demo.model === 'bobbin');
  const vis = await page.evaluate(() => ({ row: !document.getElementById('flight').hidden, btn: document.getElementById('launchBtn').textContent,
    scroll: Math.max(document.documentElement.scrollHeight - innerHeight, document.querySelector('.side').scrollHeight - document.querySelector('.side').clientHeight) }));
  check(`${w}x${h}: the takeoff / landing row shows for Bobbin, button says Land while flying`, vis.row && vis.btn === 'Land', JSON.stringify(vis));
  check(`${w}x${h}: nothing scrolls`, vis.scroll <= 0, `${vis.scroll} px`);
  if (w !== 1440) { await page.close(); continue; }
  // Land: click, then step the demo at 30 fps and record the phases and the readout
  await page.click('#launchBtn');
  const land = await page.evaluate(() => {
    const seen = [], texts = new Set();
    for (let i = 0; i < 30 * 10; i++) { demo.step(1 / 30); const l = demo.plane.view.launch; if (seen[seen.length - 1] !== l.phase) seen.push(l.phase); if (i % 15 === 0) { demo.render(0); texts.add(document.getElementById('launchPhase').textContent); } }
    demo.render(0);
    return { seen, texts: [...texts], btn: document.getElementById('launchBtn').textContent, fill: document.getElementById('launchFill').style.width, end: demo.plane.view.launch };
  });
  check('Land: flying -> flaring -> landed, the button turns to Take off', JSON.stringify(land.seen) === JSON.stringify(['flying', 'flaring', 'landed']) && land.btn === 'Take off', JSON.stringify(land.seen) + ' ' + land.btn);
  check('the readout shows the phase and a percentage on the way', land.texts.some((t) => /^(flaring|landed|flying) \d+%$/.test(t)) || land.texts.some((t) => /\d+%/.test(t)), land.texts.join(' | '));
  await page.locator('#scene').screenshot({ path: `${out}/landed.png` });
  await page.click('#launchBtn');
  const up = await page.evaluate(() => {
    const seen = [];
    for (let i = 0; i < 30 * 10; i++) { demo.step(1 / 30); const l = demo.plane.view.launch; if (seen[seen.length - 1] !== l.phase) seen.push(l.phase); if (i === 90) { demo.render(0); window.__mid = document.getElementById('launchFill').style.width; } }
    demo.render(0);
    return { seen, btn: document.getElementById('launchBtn').textContent, mid: window.__mid };
  });
  check('Take off: ground (getting ready, wing laid out) -> running -> launching -> flying, the button back to Land; progress fills', JSON.stringify(up.seen) === JSON.stringify(['ground', 'running', 'launching', 'flying']) && up.btn === 'Land' && parseInt(up.mid) > 20 && parseInt(up.mid) < 60, JSON.stringify(up));
  // G does the same as the button
  await page.locator('#scene').focus(); await page.keyboard.press('g');
  const g = await page.evaluate(() => { for (let i = 0; i < 30; i++) demo.step(1 / 30); return demo.plane.view.launch.direction; });
  check('G starts a landing too', g === -1, String(g));
  await page.keyboard.press('g'); await page.evaluate(() => { for (let i = 0; i < 300; i++) demo.step(1 / 30); });
  // Show pilot: off hides every pilot mesh; the picture changes only round the pilot
  const pil = await page.evaluate(() => {
    demo.target.set(0, 1.3, 0.2); Object.assign(demo.orbit, { az: -0.7, el: 0.2, dist: 3 }); demo.placeCamera(); demo.render(0);
    const count = () => { let n = 0; demo.plane.group.traverse((o) => { if (o.isMesh && /^(pilot-|helmet$|visor$|glove$|boot$)/.test(o.name)) { let v = true; for (let p = o; p; p = p.parent) if (!p.visible) v = false; if (v) n++; } }); return n; };
    const before = count(); const box = document.getElementById('showPilot'); box.click(); demo.render(0);
    const after = count(), a = demo.plane.crewAnchors, wp = (o) => o.getWorldPosition(o.position.clone()).toArray().map((v) => +v.toFixed(3));
    return { before, after, checked: box.checked, pilot: demo.plane.pilot, seat: wp(a.seatMount), hl: wp(a.handleLeft), hr: wp(a.handleRight), bar: wp(a.footBar) };
  });
  await page.locator('#scene').screenshot({ path: `${out}/no-pilot.png` });
  check('Show pilot off: no pilot meshes drawn, the anchors are there', pil.before > 4 && pil.after === 0 && !pil.checked && pil.pilot === false && pil.seat[1] > 0.8 && pil.hl[0] < -0.2 && pil.hr[0] > 0.2, JSON.stringify(pil));
  await page.evaluate(() => document.getElementById('showPilot').click());
  await page.close();
}
check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
