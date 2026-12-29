// Browser test (0.10.0): Spindle, the high-wing trainer, in the demo. It opens from #spindle with its own key list;
// nothing scrolls or covers the view at 1440 x 760 and 1280 x 700; the keys change the picture (doors, flaps, engine,
// controls, trim, lights at night); the five LOD stages switch; the camera keeps its zoom on a paint change; no page
// errors. Distances are for the demo's 35-degree lens (the stages switch by screen size). Screenshots for a vision check.
//   NODE_PATH=... node test/browser-spindle.mjs <url> [shots dir]
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');

const url = process.argv[2] || 'http://127.0.0.1:18791/';
const out = process.argv[3] || 'test-shots/spindle';
mkdirSync(out, { recursive: true });
let pass = 0, fail = 0;
const check = (name, ok, info = '') => { ok ? pass++ : fail++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info ? '  ' + info : ''}`); };
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];
const layout = () => {
  const c = document.getElementById('scene').getBoundingClientRect(), hits = [];
  for (let i = 1; i < 12; i++) for (let j = 1; j < 8; j++) { const e = document.elementFromPoint(c.left + (c.width * i) / 12, c.top + (c.height * j) / 8); if (e && e.id !== 'scene') hits.push(e.id || e.className); }
  return { scroll: Math.max(document.documentElement.scrollHeight - innerHeight, document.documentElement.scrollWidth - innerWidth, document.querySelector('.side').scrollHeight - document.querySelector('.side').clientHeight), covered: hits.length };
};
// a cheap picture fingerprint: the scene canvas downsampled
const sig = () => { const c = document.getElementById('scene'), t = document.createElement('canvas'); t.width = 64; t.height = 40; const g = t.getContext('2d'); g.drawImage(c, 0, 0, 64, 40); return Array.from(g.getImageData(0, 0, 64, 40).data); };
const diff = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 30) n++; return n; };
for (const [w, h] of [[1440, 760], [1280, 700]]) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  page.setDefaultTimeout(240000);
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/avioweave-liveries|404|Failed to load resource/.test((m.location()?.url || '') + m.text())) errors.push(m.text()); });
  await page.addInitScript(() => { const t = setInterval(() => { if (window.demo) { window.demo.stop(); window.demo.start = () => {}; clearInterval(t); } }, 5); });
  await page.goto(url + '#spindle');
  await page.waitForFunction(() => window.demo && demo.plane && demo.model === 'spindle');
  const head = await page.evaluate(() => ({ model: demo.model, rows: document.querySelectorAll('#legend .row').length, opt: document.getElementById('model').value, version: demo.version }));
  check(`${w}x${h}: #spindle opens Spindle with its key list`, head.model === 'spindle' && head.opt === 'spindle' && head.rows > 10, JSON.stringify(head));
  const lay = await page.evaluate(layout);
  check(`${w}x${h}: nothing scrolls or covers the view`, lay.scroll <= 1 && lay.covered === 0, JSON.stringify(lay));
  if (w !== 1440) { await page.close(); continue; }
  const shot = async (name) => page.locator('#scene').screenshot({ path: `${out}/${name}.png` });
  const frame = async (view = 'quarter') => page.evaluate((v) => { demo.setNight(false); demo.setView(v); for (let i = 0; i < 40; i++) demo.step(0.1); demo.render(0); }, view);
  await frame(); const base = await page.evaluate(sig); await shot('quarter');
  // keys: each changes the picture
  const press = async (key, view, name) => {
    await frame(view); const before = await page.evaluate(sig);
    await page.locator('#scene').focus(); await page.keyboard.press(key); await frame(view); const after = await page.evaluate(sig);
    await shot(name); return diff(before, after);
  };
  check('D opens the cabin doors', (await press('d', 'cabin', 'doors-open')) > 20);
  check('view reports both doors open', await page.evaluate(() => demo.plane.view.doorsOpen === true));
  await page.keyboard.press('d');
  check('F lowers the flaps', (await press('f', 'wing', 'flaps-10')) > 5);
  await page.keyboard.press('f'); await page.keyboard.press('f');
  check('flaps reach 30 degrees', await page.evaluate(() => { for (let i = 0; i < 40; i++) demo.step(0.1); return Math.round(demo.plane.view.flapDeg); }) === 30);
  check('] trims nose up: the tab moves', (await press(']', 'tail', 'trim')) > 2 && await page.evaluate(() => demo.plane.view.tabDeg > 0));
  check('Space starts the engine: the propeller blurs', (await press(' ', 'nose', 'engine')) > 5 && await page.evaluate(() => demo.plane.view.propDisc > 0.3));
  check('G (gear) does nothing on fixed gear', await page.evaluate(() => !document.querySelector('#legend').textContent.includes('Gear')));
  // lights at night
  await page.evaluate(() => { demo.setNight(true); demo.setView('quarter'); for (let i = 0; i < 4; i++) demo.step(0.1); demo.render(0); });
  const night = await page.evaluate(sig); await page.locator('#scene').focus(); await page.keyboard.press('5');
  await page.evaluate(() => { demo.step(0.1); demo.render(0); }); await shot('night-landing');
  check('5 turns the landing light on (visible at night)', diff(night, await page.evaluate(sig)) > 3 && await page.evaluate(() => demo.plane.view.lit.landing === true));
  // LOD stages
  const stats = await page.evaluate(() => demo.plane.lodStats());
  const tri = Object.values(stats).map((s) => s.triangles);
  check('five stages, falling triangles', tri.length === 5 && tri.every((t, i) => !i || t < tri[i - 1]), tri.join(' > '));
  const st = await page.evaluate(() => { const out = {}; for (const d of [10, 45, 140, 500, 1450]) { demo.setDistance(d); demo.render(0); out[d] = demo.plane.level; } return out; });
  check('stages switch with distance', st[10] === 'high' && st[1450] === 'dot' && new Set(Object.values(st)).size === 5, JSON.stringify(st));
  // paint change keeps the camera
  const cam = await page.evaluate(() => { demo.setView('wing'); const a = demo.camera.position.toArray(); document.getElementById('scene').focus(); return a; });
  await page.keyboard.press('l');
  const cam2 = await page.evaluate(() => demo.camera.position.toArray());
  check('a paint change keeps the camera', cam.every((v, i) => Math.abs(v - cam2[i]) < 1e-6));
  check('picture is not blank', diff(base, new Array(base.length).fill(0)) > 500);
  await page.close();
}
check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
