// Browser test (0.7.0): Skein in the demo. Every view shows it, the burner (Space) lights flames and the envelope's
// glow, Take off flies the sightseeing autopilot up to cruise and Land brings it down with the camera following, the
// vent and turning vents, passengers and pose, Show pilot, a Fleet balloon livery from the liveries site on one gore
// after another, the five LOD stages, no scrolling.
//   node test/browser-skein.mjs <url> [shots dir] [liveries catalog url]
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');

const url = process.argv[2] || 'http://127.0.0.1:18790/avioweave-hangar/';
const out = process.argv[3] || 'test-shots/skein';
const catalog = process.argv[4] || new URL('../avioweave-liveries/dist/catalog.json', url).href;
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
  await page.goto(url + '#skein');
  await page.waitForFunction(() => window.demo && demo.plane && demo.model === 'skein');
  const head = await page.evaluate(() => ({ model: demo.model, legend: document.querySelectorAll('#legend .row').length, bar: document.getElementById('barLo').textContent, row: !document.getElementById('flight').hidden, btn: document.getElementById('launchBtn').textContent,
    scroll: Math.max(document.documentElement.scrollHeight - innerHeight, document.querySelector('.side').scrollHeight - document.querySelector('.side').clientHeight), reg: document.getElementById('reg').disabled }));
  check(`${w}x${h}: Skein opens from #skein on the ground (Take off), its keys, the TURN bar, a registration box`, head.model === 'skein' && head.legend >= 15 && head.bar === 'TURN L' && head.row && head.btn === 'Take off' && !head.reg, JSON.stringify(head));
  check(`${w}x${h}: nothing scrolls`, head.scroll <= 0, `${head.scroll} px`);
  if (w !== 1440) { await page.close(); continue; }
  await page.evaluate(() => {
    demo.setNight(false);
    window.frame = () => { demo.renderer.render(demo.scene, demo.camera); const gl = demo.renderer.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, px = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); return { W, H, px }; };
    window.ink = (f) => { const bg = [f.px[0], f.px[1], f.px[2]]; let n = 0; for (let i = 0; i < f.px.length; i += 4 * 7) if (Math.abs(f.px[i] - bg[0]) + Math.abs(f.px[i + 1] - bg[1]) + Math.abs(f.px[i + 2] - bg[2]) > 40) n++; return n; };
    window.warm = (f) => { let n = 0; for (let i = 0; i < f.px.length; i += 4 * 3) if (f.px[i] > 200 && f.px[i] - f.px[i + 2] > 90) n++; return n; };
    window.meanRB = (f) => { let r = 0, b = 0, n = 0; for (let i = 0; i < f.px.length; i += 4 * 5) { r += f.px[i]; b += f.px[i + 2]; n++; } return (r - b) / n; };
  });
  const views = await page.evaluate(() => Object.fromEntries(['basket', 'burner', 'mouth', 'envelope', 'quarter', 'top'].map((v) => { demo.setView(v); demo.render(0); return [v, ink(frame())]; })));
  check('every camera view (Shift+1..6) shows the balloon', Object.values(views).every((n) => n > 2000), JSON.stringify(views));
  await page.evaluate(() => { demo.setView('quarter'); demo.render(0); });
  await page.locator('#scene').screenshot({ path: `${out}/quarter.png` });
  // the burner: hold Space in the burner view -> flame pixels; the envelope seen from the mouth turns warmer
  await page.locator('#scene').focus();
  const off = await page.evaluate(() => { demo.setView('burner'); demo.render(0); const a = frame(); demo.setView('mouth'); demo.render(0); return { flame: warm(a), rb: meanRB(frame()) }; });
  await page.keyboard.down(' ');
  const on = await page.evaluate(() => { for (let i = 0; i < 20; i++) demo.step(1 / 30); demo.setView('burner'); demo.render(0); const a = frame(); demo.setView('mouth'); demo.render(0); return { flame: warm(a), rb: meanRB(frame()), st: demo.plane.view.flame }; });
  await page.evaluate(() => { demo.setView('burner'); demo.render(0); });
  await page.locator('#scene').screenshot({ path: `${out}/burner.png` });
  await page.keyboard.up(' ');
  check('Space fires the burner: flames in the burner view, the envelope glows warmer from inside', on.st > 0.9 && on.flame > off.flame + 300 && on.rb > off.rb + 3, JSON.stringify({ off, on }));
  // Take off: the autopilot climbs gently to cruise and the camera follows; Land: down and landed
  await page.evaluate(() => { for (let i = 0; i < 60; i++) demo.step(1 / 30); demo.setView('quarter'); demo.render(0); });
  await page.click('#launchBtn');
  const up = await page.evaluate(() => { const seen = [], vs = []; for (let i = 0; i < 300; i++) { for (let k = 0; k < 4; k++) demo.step(0.25); demo.render(0); const t = document.getElementById('launchPhase').textContent; const p = t.split(' · ').pop().split(' ')[0]; if (seen[seen.length - 1] !== p) seen.push(p); } return { seen, y: demo.plane.group.position.y, ink: ink(frame()), btn: document.getElementById('launchBtn').textContent, text: document.getElementById('launchPhase').textContent }; });
  check('Take off: climbing -> cruising at about 60 m; the camera follows (still in view); the button turns to Land', up.seen.includes('climbing') && up.seen[up.seen.length - 1] === 'cruising' && Math.abs(up.y - 60) < 9 && up.ink > 2000 && up.btn === 'Land', JSON.stringify(up));
  await page.locator('#scene').screenshot({ path: `${out}/cruising.png` });
  // the vent and turning vents. (0.8.2) ↓ during the autopilot cruise: manual, the burner never fires, it sinks
  await page.keyboard.down('ArrowDown');
  const v0 = await page.evaluate(() => { let flame = 0; for (let i = 0; i < 300; i++) { demo.step(1 / 30); flame = Math.max(flame, demo.plane.view.flame); } demo.render(0); demo.setView('burner'); demo.render(0); return { vent: demo.plane.view.vent, flame, vs: demo.sim.flight.vs, text: document.getElementById('launchPhase').textContent }; });
  await page.locator('#scene').screenshot({ path: `${out}/vent-in-cruise-burner-view.png` });
  await page.locator('#flight').screenshot({ path: `${out}/vent-in-cruise-readout.png` });
  await page.keyboard.up('ArrowDown');
  const v = v0.vent;
  check('(0.8.2) ↓ held 10 s in cruise: vent open, the burner never fires, sinking faster than 2 m/s, the readout says manual descending', v0.vent > 0.9 && v0.flame < 0.02 && v0.vs < -2 && /^manual · descending/.test(v0.text), JSON.stringify(v0));
  await page.evaluate(() => { demo.setView('quarter'); demo.render(0); });
  await page.keyboard.down('ArrowLeft'); const t = await page.evaluate(() => { for (let i = 0; i < 30; i++) demo.step(1 / 30); demo.render(0); return { turn: demo.plane.view.turn, bar: document.getElementById('trim').dataset.trim }; }); await page.keyboard.up('ArrowLeft');
  check('↓ opens the parachute vent; ← opens the left turning vent and the TURN bar shows it', v > 0.9 && t.turn < -0.9 && +t.bar < -0.9, JSON.stringify({ v, t }));
  // (0.8.2) G (Land) descends on the autopilot; holding Space arrests the descent and climbs, and the readout shows it
  await page.keyboard.press('g');
  const gd = await page.evaluate(() => { for (let i = 0; i < 300; i++) demo.step(1 / 30); demo.render(0); return { vs: demo.sim.flight.vs, alt: demo.sim.flight.altitude, text: document.getElementById('launchPhase').textContent }; });
  await page.keyboard.down(' ');
  const gb = await page.evaluate(() => { for (let i = 0; i < 300; i++) demo.step(1 / 30); demo.render(0); return { vs: demo.sim.flight.vs, text: document.getElementById('launchPhase').textContent, flame: demo.plane.view.flame }; });
  await page.locator('#flight').screenshot({ path: `${out}/burner-in-descent-readout.png` });
  await page.keyboard.up(' ');
  check('(0.8.2) G descent, then Space held 10 s: the sink stops and it climbs; the readout says manual climbing', /^auto · descending/.test(gd.text) && gd.vs < -0.3 && gb.vs > 1 && gb.flame > 0.9 && /^manual · climbing/.test(gb.text), JSON.stringify({ gd, gb }));
  await page.click('#launchBtn'); await page.click('#launchBtn');   // (back to the autopilot, landing)
  const down = await page.evaluate(() => { const seen = []; for (let i = 0; i < 400; i++) { for (let k = 0; k < 4; k++) demo.step(0.25); demo.render(0); const p = document.getElementById('launchPhase').textContent.split(' · ').pop().split(' ')[0]; if (seen[seen.length - 1] !== p) seen.push(p); if (p === 'landed') break; } demo.render(0); return { seen, y: demo.plane.group.position.y, ink: ink(frame()), cam: demo.camera.position.toArray().map(Math.round), tgt: demo.target.toArray().map(Math.round) }; });
  await page.locator('#scene').screenshot({ path: `${out}/landed.png` });
  check('Land: descending -> landed on the floor, still in view', down.seen.includes('descending') && down.seen[down.seen.length - 1] === 'landed' && down.y === 0 && down.ink > 2000, JSON.stringify(down));
  // passengers and pose
  await page.keyboard.press('c');
  const crew = await page.evaluate(() => { demo.step(0); const n = demo.plane.levels.high.people.filter((q) => { let v = true; for (let p = q; p; p = p.parent) if (!p.visible) v = false; return v; }).length; return { n, view: demo.plane.view.crew }; });
  await page.keyboard.press('d');
  const pose = await page.evaluate(() => { demo.step(0); return demo.plane.view.pose; });
  check('C adds a passenger (3 + pilot), D seats them', crew.view === 3 && pose === 'seated', JSON.stringify({ crew, pose }));
  await page.evaluate(() => { demo.setView('basket'); demo.render(0); });
  await page.locator('#scene').screenshot({ path: `${out}/basket-seated.png` });
  const pil = await page.evaluate(() => { const c = () => demo.plane.levels.high.people[0].visible; const a = c(); document.getElementById('showPilot').click(); demo.step(0); const b = c(); document.getElementById('showPilot').click(); demo.step(0); return { a, b, c: c() }; });
  check('Show pilot off hides the pilot', pil.a && !pil.b && pil.c, JSON.stringify(pil));
  // (0.9.1) the look: B adds the basket door (a rebuild that keeps the paint); from below the basket floor fills the view
  await page.locator('#scene').focus();
  await page.keyboard.press('b');
  const door = await page.evaluate(() => { demo.step(0); return { on: demo.plane.basketDoor, tags: demo.plane.levels.high.parts.boxes.filter((x) => /^door/.test(x.tag)).length, crew: demo.plane.view.crew }; });
  await page.evaluate(() => { demo.sim.flight.yaw = 0; demo.step(0); demo.target.set(0.9, 0.6, 0); Object.assign(demo.orbit, { az: 1.35, el: 0.2, dist: 3.2 }); demo.placeCamera(); demo.render(0); });
  await page.locator('#scene').screenshot({ path: `${out}/basket-door.png` });
  await page.keyboard.press('b');
  const door2 = await page.evaluate(() => { demo.step(0); return demo.plane.basketDoor; });
  check('(0.9.1) B adds the basket door (hinges, latch) and takes it away again; passengers kept', door.on && door.tags >= 4 && door.crew === 3 && door2 === false, JSON.stringify({ door, door2 }));
  const under = await page.evaluate(() => {
    demo.setView('basket'); demo.render(0);
    demo.camera.position.set(0.9, -1.4, 0.7); demo.camera.lookAt(0, 0.05, 0); demo.renderer.render(demo.scene, demo.camera);
    const f = frame(); let n = 0, c = 0; const cx = f.W / 2, cy = f.H / 2;
    for (let y = cy - 30; y < cy + 30; y += 3) for (let x = cx - 30; x < cx + 30; x += 3) { const i = (y * f.W + x) * 4; c++; if (Math.abs(f.px[i] - f.px[0]) + Math.abs(f.px[i + 1] - f.px[1]) + Math.abs(f.px[i + 2] - f.px[2]) > 40) n++; }
    return { center: n / c, ink: ink(f) };
  });
  await page.locator('#scene').screenshot({ path: `${out}/under-basket.png` });
  check('(0.9.1) from under the basket the floor fills the middle of the view (no sky through it)', under.center > 0.98 && under.ink > 5000, JSON.stringify(under));
  // a Fleet balloon design from the liveries site: the same mask on every gore (pixel samples at the same spot on two gores)
  const liv = await page.evaluate(async (cat) => {
    try {
      const C = await import(new URL('src/common/livery-catalog.js', location.href).href), Dz = await import(new URL('src/common/livery-design.js', location.href).href);
      const json = await (await fetch(cat)).json(), recs = C.catalogRecords(json), r = C.findDesign(recs, 'O37');
      const d = C.designFromRecord(r, cat, { type: 'balloon', palette: 'colorful' });
      const before = (demo.setView('envelope'), frame());
      demo.plane.setDesign(d, await Dz.loadLiveryAtlas(d)); demo.render(0);
      const after = frame(); let changed = 0; for (let i = 0; i < after.px.length; i += 4 * 5) if (Math.abs(after.px[i] - before.px[i]) + Math.abs(after.px[i + 1] - before.px[i + 1]) + Math.abs(after.px[i + 2] - before.px[i + 2]) > 40) changed++;
      return { ok: true, id: demo.plane.view.design?.id, changed };
    } catch (e) { return { ok: false, err: String(e) }; }
  }, catalog);
  await page.locator('#scene').screenshot({ path: `${out}/livery-O37.png` });
  check('a Fleet balloon livery (O37, colorful) from the liveries site goes on the envelope', liv.ok && liv.id === 'O37' && liv.changed > 2000, JSON.stringify(liv));
  // LOD stages
  await page.locator('#scene').focus();
  const seenLod = [];
  for (let i = 0; i < 6; i++) { await page.keyboard.press('v'); seenLod.push(await page.evaluate(() => { demo.render(0); return demo.plane.level; })); }
  check('V steps through every stage', ['high', 'medium', 'low', 'far', 'dot'].every((s) => seenLod.includes(s)), JSON.stringify(seenLod));
  await page.close();
}
check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
