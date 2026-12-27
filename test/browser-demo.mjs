// Browser test for the demo page (headless Chromium via Playwright, SwiftShader for WebGL).
//   python3 -m http.server 18761 &   then   NODE_PATH=<a folder with playwright> node test/browser-demo.mjs http://127.0.0.1:18761/ [shots-dir]
// Presses every key in the legend with the real keyboard and checks what changed, checks the layout at two laptop
// sizes, the level-of-detail counts and switching, the paint pickers and the tail number editor. Saves screenshots.
// Prints a pass/fail count and exits non-zero on any failure.
// require() honors NODE_PATH (ESM imports don't), so a shared Playwright install works.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');

const base = process.argv[2] || 'http://127.0.0.1:18761/';
const out = process.argv[3] || '.';
mkdirSync(out, { recursive: true });
let pass = 0, fail = 0;
const check = (name, ok, info = '') => { if (ok) pass++; else fail++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info ? '  ' + info : ''}`); };

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 760 } });
page.setDefaultTimeout(120000);
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
// stop the page's own render loop as soon as it exists; the test draws frames itself (SwiftShader is slow)
await page.addInitScript(() => {
  const t = setInterval(() => { if (window.demo) { window.demo.stop(); window.demo.start = () => {}; clearInterval(t); } }, 5);
});
await page.goto(base);
await page.waitForFunction(() => window.demo && demo.plane);
const frames = (n, dt = 0.1) => page.evaluate(([n, dt]) => { let v; for (let i = 0; i < n; i++) v = demo.render(dt); return JSON.parse(JSON.stringify(v)); }, [n, dt]);
const key = async (k, n = 1) => { await page.keyboard.press(k); return frames(n); };

// ---- loads and draws real pixels
let v = await frames(2);
check('page title and model picker (Needle, airplane)', (await page.title()) === 'AvioWeave Hangar demo' && (await page.$eval('#model', (s) => [...s.options].map((o) => o.value).join())) === 'needle');
const px = await page.evaluate(() => {
  const c = document.getElementById('scene'), gl = c.getContext('webgl2') || c.getContext('webgl');
  const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, p = new Uint8Array(4), seen = new Set();
  let colorful = 0;
  for (let i = 0; i < 24; i++) {
    const a = i / 24 * Math.PI * 2, r = i % 2 ? 0.12 : 0.25;
    gl.readPixels(Math.round(w / 2 + Math.cos(a) * w * r), Math.round(h / 2 + Math.sin(a) * h * r), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, p);
    seen.add(p.join()); if (p[0] + p[1] + p[2] > 120) colorful++;
  }
  return { distinct: seen.size, colorful };
});
check('3D view draws real pixels (several distinct, some bright)', px.distinct > 4 && px.colorful > 2, JSON.stringify(px));

// ---- layout: no page scrolling, the side column beside the view, nothing drawn over the 3D view
for (const [w, h] of [[1440, 760], [1280, 700]]) {
  await page.setViewportSize({ width: w, height: h });
  await frames(1);
  const L = await page.evaluate(() => {
    const r = (el) => { const b = el.getBoundingClientRect(); return { x: Math.round(b.left), y: Math.round(b.top), r: Math.round(b.right), b: Math.round(b.bottom), w: Math.round(b.width), h: Math.round(b.height) }; };
    const c = document.getElementById('scene'), side = document.querySelector('.side'), cr = c.getBoundingClientRect();
    let covered = 0;
    for (let i = 1; i < 6; i++) for (let j = 1; j < 6; j++) { const el = document.elementFromPoint(cr.left + cr.width * i / 6, cr.top + cr.height * j / 6); if (el !== c) covered++; }
    const legend = document.getElementById('legend').getBoundingClientRect(), lod = document.getElementById('lodTable').getBoundingClientRect();
    return { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight, canvas: r(c), side: r(side), covered,
      legendBottom: Math.round(legend.bottom), lodBottom: Math.round(lod.bottom), sideScroll: side.scrollHeight - side.clientHeight };
  });
  check(`${w}x${h}: no page scrolling`, L.sh <= L.ih && L.sw <= L.iw, JSON.stringify({ sh: L.sh, ih: L.ih, sw: L.sw }));
  check(`${w}x${h}: 3D view and key list side by side, view big enough`, L.canvas.r <= L.side.x && L.canvas.w > 800 && L.canvas.h > 600, JSON.stringify({ c: L.canvas, s: L.side }));
  check(`${w}x${h}: nothing drawn over the 3D view`, L.covered === 0, `covered ${L.covered}`);
  check(`${w}x${h}: key list and LOD table fully on screen (no scrolling inside the side column)`, L.sideScroll <= 0 && L.lodBottom <= L.ih, JSON.stringify({ legend: L.legendBottom, lod: L.lodBottom, sideScroll: L.sideScroll }));
}
await page.setViewportSize({ width: 1440, height: 760 });
await page.click('#scene');

// ---- every key
v = await key('Space', 15);
check('Space: engine starts (cranks, then runs; the blades blur into a disc)', v.rpm > 300 && v.propDisc > 0.5, JSON.stringify({ rpm: v.rpm, disc: v.propDisc }));
v = await key('Space', 40);
check('Space again: engine stops', v.rpm === 0, `rpm ${v.rpm}`);
v = await key('g', 35);
check('G: gear goes up (all three legs, nose doors shut)', v.gear.nose === 0 && v.gear.left === 0 && v.gear.right === 0 && v.doors.nose === 0, JSON.stringify(v.gear));
v = await key('g', 35);
check('G again: gear comes down', v.gear.nose === 1 && v.gear.left === 1, JSON.stringify(v.gear));
v = await key('d', 15);
check('D: both cabin doors open', v.cabinDoors.left === 1 && v.cabinDoors.right === 1, JSON.stringify(v.cabinDoors));
const doorsOpen = await page.evaluate(() => { const g = demo.plane.levels.high.parts.cabinDoors; return [g.left.angle, g.right.angle].map((a) => Math.round(a * 180 / Math.PI)); });
check('D: the door hinges swung to 68 degrees', doorsOpen.every((a) => a === 68), JSON.stringify(doorsOpen));
await page.locator('#scene').screenshot({ path: `${out}/doors-open.png` });
v = await key('d', 15);
check('D again: doors shut', v.cabinDoors.left === 0 && v.cabinDoors.right === 0);
v = await key('c', 6);
check('C: cowl flaps open 34 degrees', v.cowl === 1 && v.cowlDeg === 34, `${v.cowlDeg}`);
v = await key('c', 6);
check('C again: cowl flaps shut', v.cowlDeg === 0);
v = await key('f', 12);
check('F: flaps down one notch (10 degrees)', Math.abs(v.flapDeg - 10) < 1e-6, `${v.flapDeg}`);
v = await key('f', 12); v = await key('f', 12); v = await key('f', 12);
check('F three more times: flaps stop at 30 degrees', Math.abs(v.flapDeg - 30) < 1e-6, `${v.flapDeg}`);
v = await key('Shift+F', 12);
check('Shift+F: flaps up one notch (20 degrees)', Math.abs(v.flapDeg - 20) < 1e-6, `${v.flapDeg}`);
for (const [k, axis, sign] of [['ArrowRight', 'aileron', 1], ['ArrowLeft', 'aileron', -1], ['ArrowDown', 'elevator', 1], ['ArrowUp', 'elevator', -1], ['x', 'rudder', 1], ['z', 'rudder', -1]]) {
  await page.keyboard.down(k); v = await frames(5);
  const held = v.controls[axis];
  await page.keyboard.up(k); const rel = (await frames(5)).controls[axis];
  check(`${k} held: ${axis} ${sign > 0 ? '+1' : '-1'}, back to 0 when let go`, held === sign && rel === 0, JSON.stringify({ held, rel, deg: v.surfaceDeg }));
}
// the hinges really turned the right way: roll right lifts the right aileron's trailing edge
await page.keyboard.down('ArrowRight'); await frames(5);
const aileronY = await page.evaluate(async () => {
  const THREE = await import('three'), P = demo.plane.levels.high.parts;
  demo.plane.group.updateMatrixWorld(true);
  const te = (h) => { const m = h.group.children.find((c) => c.isMesh); m.geometry.computeBoundingBox(); const b = m.geometry.boundingBox; return new THREE.Vector3((b.min.x + b.max.x) / 2, (b.min.y + b.max.y) / 2, b.max.z).applyMatrix4(m.matrixWorld).y; };
  // trailing edge height now, minus its height with the hinge at rest (dihedral makes the raw height misleading)
  const lift = (h) => { const now = te(h), a = h.angle; h.set(0); demo.plane.group.updateMatrixWorld(true); const rest = te(h); h.set(a); demo.plane.group.updateMatrixWorld(true); return now - rest; };
  return { right: lift(P.ailerons.right), left: lift(P.ailerons.left) };
});
await page.keyboard.up('ArrowRight'); await frames(5);
check('roll right: right aileron trailing edge up, left one down', aileronY.right > 0.02 && aileronY.left < -0.02, JSON.stringify(aileronY));
v = await key(']', 3); v = await key(']', 3);
check('] twice: trim nose up 0.2 (tab 4 degrees)', Math.abs(v.trim - 0.2) < 1e-9 && Math.abs(v.tabDeg - 4) < 1e-6, JSON.stringify({ t: v.trim, d: v.tabDeg }));
v = await key('[', 3);
check('[: trim back to 0.1', Math.abs(v.trim - 0.1) < 1e-9, `${v.trim}`);
v = await key('t', 3);
check('T: trim centered', v.trim === 0);
const L0 = v.lights;
const lightKeys = [['1', 'nav'], ['2', 'beacon'], ['3', 'strobe'], ['4', 'taxi'], ['5', 'landing'], ['6', 'panel']];
for (const [k, name] of lightKeys) {
  const before = (await frames(1)).lights[name];
  v = await key(k, 1);
  check(`${k}: ${name} light toggles`, v.lights[name] === !before, JSON.stringify({ before, after: v.lights[name] }));
}
v = await frames(1);
check('taxi light shines with the gear down', v.lights.taxi === !L0.taxi && v.lights.taxiShining === v.lights.taxi);
for (const [k, name] of [['7', 'avionics'], ['8', 'pitotHeat'], ['9', 'deIce']]) {
  const before = name === 'avionics' ? (await frames(1)).cabin.avionics : (await frames(1))[name];
  v = await key(k, 1);
  const after = name === 'avionics' ? v.cabin.avionics : v[name];
  check(`${k}: ${name} toggles`, after === !before);
}
const blinkBefore = (await frames(1)).lights.blink;
v = await key('b', 1);
check('B: flashing beacon and strobes toggles', v.lights.blink === !blinkBefore);
let liv = await page.evaluate(() => demo.plane.livery);
v = await key('p', 1);
let liv2 = await page.evaluate(() => demo.plane.livery);
check('P: next paint pattern', liv2.pattern !== liv.pattern, `${liv.pattern} -> ${liv2.pattern}`);
v = await key('k', 1);
let liv3 = await page.evaluate(() => demo.plane.livery);
check('K: next color set', liv3.colors.primary !== liv2.colors.primary, JSON.stringify(liv3.colors));
v = await key('v', 1);
check('V: detail level fixed at high', await page.evaluate(() => demo.plane.levelChoice === 'high' && demo.plane.level === 'high'));
v = await key('v', 1);
check('V: medium', await page.evaluate(() => demo.plane.levelChoice === 'medium' && demo.plane.levels.medium.group.visible && !demo.plane.levels.high.group.visible));
v = await key('v', 1);
check('V: low', await page.evaluate(() => demo.plane.level === 'low' && demo.plane.levels.low.group.visible));
v = await key('0', 1);
check('0: automatic detail level again', await page.evaluate(() => demo.plane.levelChoice === 'auto'));
const night = await page.evaluate(() => demo.scene.background.getHex());
await key('n', 1);
check('N: daylight', await page.evaluate((n) => demo.scene.background.getHex() !== n, night));
await key('n', 1);
await key('j', 1);
check('J: jacks hidden', await page.evaluate(() => !demo.plane.levels.high.jacks.visible));
await key('j', 1);
await page.evaluate(() => demo.setDistance(60));
await key('o', 1);
check('O: camera back to 15 m', await page.evaluate(() => Math.round(demo.orbit.dist) === 15));

// ---- level of detail: counts and automatic switching
const lod = await page.evaluate(() => demo.plane.lodStats());
console.log('     LOD:', JSON.stringify(lod));
check('LOD triangles strictly decrease high > medium > low', lod.high.triangles > lod.medium.triangles && lod.medium.triangles > lod.low.triangles, JSON.stringify(lod));
check('LOD draw calls decrease too, low is a few hundred triangles', lod.high.drawCalls > lod.medium.drawCalls && lod.medium.drawCalls > lod.low.drawCalls && lod.low.triangles < 1000);
const auto = await page.evaluate(() => { const r = {}; for (const d of [10, 40, 120, 12]) { demo.setDistance(d); demo.render(0.05); r[d] = demo.plane.level; } return r; });
check('automatic switching with camera distance: 10 m high, 40 m medium, 120 m low, back to high', auto[10] === 'high' && auto[40] === 'medium' && auto[120] === 'low' && auto[12] === 'high', JSON.stringify(auto));
const panel = await page.evaluate(() => { demo.render(0.05); return [...document.querySelectorAll('#lodTable tbody tr')].map((tr) => [tr.dataset.level, tr.className, tr.cells[1].textContent]); });
check('LOD panel lists the three levels and marks the one shown', panel.length === 3 && panel.find((r) => r[1] === 'now')?.[0] === 'high', JSON.stringify(panel));
for (const lv of ['high', 'medium', 'low']) {
  await page.evaluate((lv) => { demo.plane.setLevel(lv); demo.setDistance(15); demo.render(0.05); }, lv);
  await page.locator('#scene').screenshot({ path: `${out}/lod-${lv}.png` });
}
await page.evaluate(() => { demo.plane.setLevel('auto'); });
await key('s', 1);
const lu = await page.evaluate(() => ({ n: demo.lineup?.length, vis: demo.lineup?.every((p) => p.group.visible), main: demo.plane.group.visible, levels: demo.lineup?.map((p) => p.level) }));
check('S: three copies side by side at high, medium, low', lu.n === 3 && lu.vis && !lu.main && lu.levels.join() === 'high,medium,low', JSON.stringify(lu));
await frames(1);
await page.locator('#scene').screenshot({ path: `${out}/lineup.png` });
await key('s', 1);

// ---- paint pickers and the tail number
await page.evaluate(() => {
  const set = (id, v) => { const el = document.getElementById(id); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
  set('cBase', '#ffd23f'); set('cPrimary', '#0b6e4f'); set('cAccent', '#3a1772');
});
liv = await page.evaluate(() => demo.plane.livery);
check('color pickers repaint base, primary and accent', liv.colors.base === 0xffd23f && liv.colors.primary === 0x0b6e4f && liv.colors.accent === 0x3a1772, JSON.stringify(liv.colors));
const marksBefore = await page.evaluate(() => { const m = demo.plane.group.getObjectByName('registration').material.map; return { text: m.userData.text, px: m.image.toDataURL().length }; });
await page.keyboard.press('r');
check('R: the tail number box gets the focus', await page.evaluate(() => document.activeElement?.id === 'reg'));
await page.keyboard.type('N123');
await page.keyboard.press('Enter');
check('a number that could be real (N123) is refused', await page.evaluate(() => demo.plane.livery.registration === 'NAVIO' && document.getElementById('regNote').classList.contains('bad')));
await page.fill('#reg', 'nweave');
await page.keyboard.press('Enter');
await frames(1);
const marksAfter = await page.evaluate(() => { const m = demo.plane.group.getObjectByName('registration').material.map; return { text: m.userData.text, px: m.image.toDataURL().length, reg: demo.plane.livery.registration, focus: document.activeElement?.id }; });
check('tail number NWEAVE: the marks texture is redrawn with the new text', marksAfter.reg === 'NWEAVE' && marksAfter.text === 'NWEAVE' && marksBefore.text === 'NAVIO' && marksAfter.px !== marksBefore.px, JSON.stringify({ marksBefore, marksAfter }));
check('keys work again after Enter (focus back on the view)', marksAfter.focus === 'scene');
await page.evaluate(() => { demo.orbit.az = -2.0; demo.orbit.el = 0.22; demo.setDistance(10.5); demo.render(0.05); });
await page.locator('#scene').screenshot({ path: `${out}/custom-paint.png` });
await page.screenshot({ path: `${out}/page-1440x760.png` });

check('no console errors', errors.length === 0, errors.slice(0, 5).join(' | '));
await browser.close();
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
