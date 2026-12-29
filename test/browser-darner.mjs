// Browser test (0.8.0): Darner in the demo. Every view shows the blimp; Walk inside puts the camera at a walker's eyes
// in the gondola (high detail); the arrows walk and the walls, panel and seats stop you; the cabin shell has no holes
// (background pixels with the glass made opaque: none); D opens the door and on the ground you walk out, down the
// step and back in; E sits; Take off with you seated rides along at the cruise height; Show systems draws the walk
// space; nothing scrolls and nothing covers the 3D view at 1440 x 760 and 1280 x 700; the five LOD stages.
//   node test/browser-darner.mjs <url> [shots dir]
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');

const url = process.argv[2] || 'http://127.0.0.1:18790/avioweave-hangar/';
const out = process.argv[3] || 'test-shots/darner';
const catalog = process.argv[4] || new URL('../avioweave-liveries/dist/catalog.json', url).href;
mkdirSync(out, { recursive: true });
let pass = 0, fail = 0;
const check = (name, ok, info = '') => { ok ? pass++ : fail++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info ? '  ' + info : ''}`); };
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];
// what covers the 3D view: sample a grid over the canvas; every point must hit the canvas itself
const coverCheck = () => {
  const c = document.getElementById('scene').getBoundingClientRect(), hits = [];
  for (let i = 1; i < 12; i++) for (let j = 1; j < 8; j++) {
    const x = c.left + (c.width * i) / 12, y = c.top + (c.height * j) / 8, e = document.elementFromPoint(x, y);
    if (e && e.id !== 'scene') hits.push(`${e.tagName}#${e.id || e.className}@${Math.round(x)},${Math.round(y)}`);
  }
  return hits;
};
const layout = () => ({ scroll: Math.max(document.documentElement.scrollHeight - innerHeight, document.documentElement.scrollWidth - innerWidth, document.querySelector('.side').scrollHeight - document.querySelector('.side').clientHeight) });
for (const [w, h] of [[1440, 760], [1280, 700]]) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  page.setDefaultTimeout(240000);
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/avioweave-liveries|404 \(File not found\)/.test((m.location()?.url || '') + m.text())) errors.push(m.text()); });
  await page.addInitScript(() => { const t = setInterval(() => { if (window.demo) { window.demo.stop(); window.demo.start = () => {}; clearInterval(t); } }, 5); });
  await page.goto(url + '#darner');
  await page.waitForFunction(() => window.demo && demo.plane && demo.model === 'darner');
  const head = await page.evaluate(() => ({ model: demo.model, legend: document.querySelectorAll('#legend .row').length, bar: document.getElementById('barLo').textContent, row: !document.getElementById('flight').hidden,
    btn: document.getElementById('launchBtn').textContent, walk: document.getElementById('walkBtn').textContent, walkShown: !document.getElementById('walkBtn').hidden, reg: document.getElementById('reg').disabled, version: demo.version }));
  check(`${w}x${h}: Darner opens from #darner parked (Take off, Walk inside), its keys, the RUDDER bar, a registration box`, head.model === 'darner' && head.legend >= 20 && head.bar === 'RUDDER L' && head.row && head.btn === 'Take off' && head.walk === 'Walk inside' && head.walkShown && !head.reg, JSON.stringify(head));
  const l1 = await page.evaluate(layout), c1 = await page.evaluate(coverCheck);
  check(`${w}x${h}: nothing scrolls; nothing covers the 3D view`, l1.scroll <= 0 && c1.length === 0, JSON.stringify({ ...l1, covers: c1.slice(0, 4) }));
  await page.click('#walkBtn');
  const l2 = await page.evaluate(() => ({ ...(() => ({ scroll: Math.max(document.documentElement.scrollHeight - innerHeight, document.querySelector('.side').scrollHeight - document.querySelector('.side').clientHeight) }))(), walking: demo.walking, btn: document.getElementById('walkBtn').textContent }));
  const c2 = await page.evaluate(coverCheck);
  check(`${w}x${h}: walking, still nothing scrolls or covers the view (the readout is in the side column)`, l2.walking && l2.btn === 'Outside' && l2.scroll <= 0 && c2.length === 0, JSON.stringify({ ...l2, covers: c2.slice(0, 4) }));
  if (w !== 1440) { await page.close(); continue; }
  await page.click('#walkBtn');
  await page.evaluate(() => {
    demo.setNight(false);
    window.frame = () => { demo.renderer.render(demo.scene, demo.camera); const gl = demo.renderer.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, px = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); return { W, H, px }; };
    window.ink = (f) => { const bg = [f.px[0], f.px[1], f.px[2]]; let n = 0; for (let i = 0; i < f.px.length; i += 4 * 7) if (Math.abs(f.px[i] - bg[0]) + Math.abs(f.px[i + 1] - bg[1]) + Math.abs(f.px[i + 2] - bg[2]) > 40) n++; return n; };
    window.count = (f, fn) => { let n = 0; for (let i = 0; i < f.px.length; i += 4) if (fn(f.px[i], f.px[i + 1], f.px[i + 2])) n++; return n; };
  });
  const views = await page.evaluate(() => Object.fromEntries(demo.views.map((v) => { demo.setView(v); demo.render(0); return [v, ink(frame())]; })));
  check('every camera view (Shift+1..6) shows the blimp', Object.values(views).every((n) => n > 2000), JSON.stringify(views));
  await page.evaluate(() => { demo.setView('quarter'); demo.render(0); });
  await page.locator('#scene').screenshot({ path: `${out}/outside-quarter.png` });
  await page.evaluate(() => { demo.setView('gondola'); demo.render(0); });
  await page.locator('#scene').screenshot({ path: `${out}/outside-gondola.png` });

  // ---- walk inside
  await page.locator('#scene').focus();
  await page.keyboard.press('i');
  const inside = await page.evaluate(() => {
    demo.render(0); const w = demo.walker, p = demo.plane.group.position, c = demo.camera.position;
    return { walking: demo.walking, level: demo.plane.level, w, cam: [c.x - p.x, c.y - p.y, c.z - p.z].map((x) => +x.toFixed(2)) };
  });
  check('I: walk mode at high detail; the camera at the walker\'s eyes inside the gondola', inside.walking && inside.level === 'high' && inside.w && Math.abs(inside.cam[0]) < 1.08 && inside.cam[1] > 2.3 && inside.cam[1] < 2.6 && inside.cam[2] > -4.1 && inside.cam[2] < 2.9, JSON.stringify(inside));
  // face the nose and walk up the aisle: stopped by the crew seats / panel, still inside
  await page.evaluate(() => { demo.plane.setWalkers(demo.plane.walkers.map((w) => (w.id === 'you' ? { ...w, yaw: 0, pitch: -8 } : w))); demo.render(0); });
  await page.locator('#scene').screenshot({ path: `${out}/walk-aisle.png` });
  await page.keyboard.down('ArrowUp');
  const fwd = await page.evaluate(() => { for (let i = 0; i < 300; i++) demo.step(1 / 30); return demo.walker.position; });
  await page.keyboard.up('ArrowUp');
  check('↑ walks up the aisle and the crew seats stop you before the panel', fwd[2] < -2.0 && fwd[2] > -3.6 && Math.abs(fwd[0]) < 0.3, JSON.stringify(fwd));
  await page.keyboard.down('ArrowLeft');
  const turned = await page.evaluate(() => { for (let i = 0; i < 25; i++) demo.step(1 / 30); return demo.walker.yaw; });
  await page.keyboard.up('ArrowLeft');
  await page.evaluate(() => { demo.plane.setWalkers(demo.plane.walkers.map((w) => (w.id === 'you' ? { ...w, position: [0, 0.85, 1.6] } : w))); });   // (back by the door, where the left wall is clear of seats)
  await page.keyboard.down('ArrowUp');
  const wall = await page.evaluate(() => { for (let i = 0; i < 200; i++) demo.step(1 / 30); return demo.walker.position; });
  await page.keyboard.up('ArrowUp');
  check('← turns; walking into the wall stops at the wall', turned > 250 && turned < 290 && wall[0] > -1.08 && wall[0] < -0.8, JSON.stringify({ turned, wall }));
  // the shell has no holes: magenta sky, glass made opaque black, look all round from two spots
  const holes = await page.evaluate(() => {
    const M = demo.plane.levels.high.materials.glass, keep = { o: M.opacity, t: M.transparent, c: M.color.getHex(), d: M.depthWrite };
    Object.assign(M, { opacity: 1, transparent: false, depthWrite: true }); M.color.setHex(0x000000); M.needsUpdate = true;
    const bg = demo.scene.background; demo.scene.background = bg.clone().setRGB(1, 0, 1);
    const res = [];
    for (const spot of [[0, 0.85, 1.9], [0, 0.85, -2.2], [-0.3, 0.85, 0.0]]) for (const [yaw, pitch] of [[0, 0], [90, 0], [180, 0], [270, 0], [0, 60], [0, -60], [45, 30], [225, -30]]) {
      demo.plane.setWalkers(demo.plane.walkers.map((w) => (w.id === 'you' ? { ...w, position: spot, yaw, pitch, seat: null } : w)));
      demo.render(0); res.push(count(frame(), (r, g, b) => r > 200 && g < 60 && b > 200));
    }
    demo.scene.background = bg; Object.assign(M, { opacity: keep.o, transparent: keep.t, depthWrite: keep.d }); M.color.setHex(keep.c); M.needsUpdate = true;
    return res;
  }).catch((e) => String(e));
  check('the cabin shell has no holes: no sky pixels from inside with the glass made opaque (24 looks)', Array.isArray(holes) && holes.every((n) => n === 0), JSON.stringify(holes));
  // the door: shut keeps you in; D opens it; walk out (parked), down the step, and back in
  await page.evaluate(() => { demo.plane.setWalkers(demo.plane.walkers.map((w) => (w.id === 'you' ? { ...w, position: [0, 0.85, 2.05], yaw: 90, pitch: 0 } : w))); demo.render(0); });
  await page.keyboard.down('ArrowUp');
  const shut = await page.evaluate(() => { for (let i = 0; i < 120; i++) demo.step(1 / 30); return demo.walker.position; });
  await page.keyboard.up('ArrowUp');
  await page.keyboard.press('d');
  await page.evaluate(() => { for (let i = 0; i < 60; i++) demo.step(1 / 30); demo.render(0); });
  await page.locator('#scene').screenshot({ path: `${out}/walk-door-open.png` });
  await page.keyboard.down('ArrowUp');
  const outside = await page.evaluate(() => { for (let i = 0; i < 150; i++) demo.step(1 / 30); demo.render(0); return { p: demo.walker.position, door: demo.plane.view.door }; });
  await page.keyboard.up('ArrowUp');
  await page.evaluate(() => { demo.plane.setWalkers(demo.plane.walkers.map((w) => (w.id === 'you' ? { ...w, yaw: 300, pitch: 12 } : w))); demo.render(0); });
  await page.locator('#scene').screenshot({ path: `${out}/walk-outside.png` });
  await page.evaluate(() => { demo.plane.setWalkers(demo.plane.walkers.map((w) => (w.id === 'you' ? { ...w, yaw: 270, pitch: 0 } : w))); });
  await page.keyboard.down('ArrowUp');
  const back = await page.evaluate(() => { for (let i = 0; i < 150; i++) demo.step(1 / 30); return demo.walker.position; });
  await page.keyboard.up('ArrowUp');
  check('door shut keeps you in; D opens it; out on the ground and back in up the step', shut[0] < 1.08 && outside.door > 0.98 && outside.p[0] > 1.8 && outside.p[1] === 0 && back[0] < 0.9 && back[1] === 0.85, JSON.stringify({ shut, outside, back }));
  await page.keyboard.press('d');
  // sit (E) in the nearest seat, look out; then take off and ride along
  await page.evaluate(() => { demo.plane.setWalkers(demo.plane.walkers.map((w) => (w.id === 'you' ? { ...w, position: [0.2, 0.85, -0.6], yaw: 0 } : w))); for (let i = 0; i < 60; i++) demo.step(1 / 30); });
  await page.keyboard.press('e');
  const seated = await page.evaluate(() => { demo.plane.setWalkers(demo.plane.walkers.map((w) => (w.id === 'you' ? { ...w, yaw: 90, pitch: -12 } : w))); demo.render(0); return { w: demo.walker, phase: document.getElementById('launchPhase').textContent }; });
  await page.locator('#scene').screenshot({ path: `${out}/walk-seated.png` });
  check('E sits you in the nearest passenger seat (the readout says which)', seated.w.seat === 'p4' && seated.phase === 'seat p4', JSON.stringify(seated));
  await page.click('#launchBtn');
  const ride = await page.evaluate(() => {
    for (let i = 0; i < 200; i++) { for (let k = 0; k < 4; k++) demo.step(0.25); }
    demo.render(0); const c = demo.camera.position, p = demo.plane.group.position;
    return { alt: p.y, seat: demo.walker.seat, camY: c.y, dx: Math.hypot(c.x - p.x, c.z - p.z), engine: demo.state.engine, rpm: demo.plane.view.rpm, phase: demo.sim && demo.sim.blimp };
  });
  await page.evaluate(() => { demo.plane.setWalkers(demo.plane.walkers.map((w) => (w.id === 'you' ? { ...w, yaw: 90, pitch: -14 } : w))); demo.render(0); });
  await page.locator('#scene').screenshot({ path: `${out}/walk-ride-along.png` });
  check('Take off seated: the blimp climbs to about 80 m and your eyes ride along in the seat', Math.abs(ride.alt - 80) < 10 && ride.seat === 'p4' && Math.abs(ride.camY - (ride.alt + 0.85 + 0.45 + 0.73)) < 0.05 && ride.dx < 1.5 && ride.engine && ride.rpm > 0.3, JSON.stringify({ ...ride, phase: undefined }));
  // Show systems: the walk space (green floor) shows in the cabin
  const sys = await page.evaluate(() => {
    demo.plane.setWalkers(demo.plane.walkers.map((w) => (w.id === 'you' ? { ...w, yaw: 0, pitch: -35 } : w)));
    const green = () => { demo.render(0); return count(frame(), (r, g, b) => g > r + 30 && g > b + 20); };
    const a = green(); document.getElementById('modeDemo').click(); const b = green(); document.getElementById('modeSim').click(); const c = green();
    return { a, b, c, highlight: demo.plane.view.highlights };
  });
  check('Show systems draws the walk space in the cabin (green floor), Realistic hides it', sys.b > sys.a + 2000 && Math.abs(sys.c - sys.a) < 500, JSON.stringify(sys));
  // land, stand up, go back outside
  await page.click('#launchBtn');
  const landed = await page.evaluate(() => { for (let i = 0; i < 400 && demo.plane.group.position.y > 0; i++) for (let k = 0; k < 4; k++) demo.step(0.25); demo.step(0.25); return { y: demo.plane.group.position.y, text: document.getElementById('launchPhase').textContent }; });
  await page.keyboard.press('e');
  const stood = await page.evaluate(() => demo.walker);
  await page.click('#walkBtn');
  const outView = await page.evaluate(() => { demo.render(0); return { walking: demo.walking, level: demo.plane.levelChoice, walker: demo.walker, ink: ink(frame()) }; });
  check('Land: back on the ground; E stands you up; Outside returns the orbit camera and auto detail', landed.y === 0 && stood && !stood.seat && !outView.walking && outView.level === 'auto' && !outView.walker && outView.ink > 2000, JSON.stringify({ landed, stood, outView }));
  // LOD stages
  await page.locator('#scene').focus();
  const seenLod = [];
  for (let i = 0; i < 6; i++) { await page.keyboard.press('v'); seenLod.push(await page.evaluate(() => { demo.render(0); return demo.plane.level; })); }
  check('V steps through every stage', ['high', 'medium', 'low', 'far', 'dot'].every((s) => seenLod.includes(s)), JSON.stringify(seenLod));
  // (0.9.2) the lofted blimp: a Fleet blimp design from the liveries site on the envelope, gondola and fins; the
  // props swivel with [ ]; H stows the nose lines
  const liv = await page.evaluate(async (cat) => {
    try {
      const C = await import(new URL('src/common/livery-catalog.js', location.href).href), Dz = await import(new URL('src/common/livery-design.js', location.href).href);
      const json = await (await fetch(cat)).json(), recs = C.catalogRecords(json), r = recs.find((x) => C.recordTypes(x).includes('blimp'));
      const d = C.designFromRecord(r, cat, { type: 'blimp', palette: 'colorful' });
      demo.setView('quarter'); demo.render(0); const before = frame();
      demo.plane.setDesign(d, await Dz.loadLiveryAtlas(d)); demo.render(0);
      const after = frame(); let changed = 0; for (let i = 0; i < after.px.length; i += 4 * 5) if (Math.abs(after.px[i] - before.px[i]) + Math.abs(after.px[i + 1] - before.px[i + 1]) + Math.abs(after.px[i + 2] - before.px[i + 2]) > 40) changed++;
      return { ok: true, id: demo.plane.view.design?.id, want: r.id, changed };
    } catch (e) { return { ok: false, err: String(e) }; }
  }, catalog);
  await page.locator('#scene').screenshot({ path: `${out}/livery-blimp.png` });
  check('(0.9.2) a Fleet blimp livery from the liveries site goes on the envelope, gondola and fins', liv.ok && liv.id === liv.want && liv.changed > 2000, JSON.stringify(liv));
  await page.evaluate(() => { demo.plane.setDesign(null); demo.render(0); });
  await page.locator('#scene').focus();
  for (let i = 0; i < 6; i++) await page.keyboard.press(']');
  const vec = await page.evaluate(() => { for (let i = 0; i < 150; i++) demo.step(1 / 30); return { vector: demo.plane.view.vector, legend: document.querySelector('[data-action="vector"] .state, [data-action="vector"]')?.textContent || '' }; });
  check('(0.9.2) ] swivels the propellers down (vectored thrust, shown in the legend)', vec.vector >= 85, JSON.stringify(vec));
  await page.keyboard.press('h');
  const nl = await page.evaluate(() => { demo.render(0); let o = null; demo.plane.levels.high?.group.traverse((x) => { if (x.name === 'nose-lines') o = x; }); return { state: demo.state.noseLines, shown: o ? o.visible : null }; });
  check('(0.9.2) H stows the nose lines', nl.state === false && nl.shown === false, JSON.stringify(nl));
  await page.close();
}
check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
