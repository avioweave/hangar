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
// the liveries site may not exist (before it is public): its catalog.json 404 is expected, the picker says so
page.on('console', (m) => { if (m.type() === 'error' && !/avioweave-liveries\/catalog\.json/.test(m.location()?.url || '')) errors.push(m.text()); });
// stop the page's own render loop as soon as it exists; the test draws frames itself (SwiftShader is slow)
await page.addInitScript(() => {
  const t = setInterval(() => { if (window.demo) { window.demo.stop(); window.demo.start = () => {}; clearInterval(t); } }, 5);
});
await page.goto(base);
await page.waitForFunction(() => window.demo && demo.plane);
// advance n steps of dt, drawing only the last one (SwiftShader queues every draw, so bulk draws stall the page)
const frames = (n, dt = 0.1) => page.evaluate(([n, dt]) => { for (let i = 0; i < n - 1; i++) demo.step(dt); return JSON.parse(JSON.stringify(demo.render(dt))); }, [n, dt]);
const key = async (k, n = 1) => { await page.keyboard.press(k); return frames(n); };
// screenshot of the 3D view by its rectangle (a locator screenshot waits for 'stable' frames, which can stall here)
const shot = async (path) => { const r = await page.evaluate(() => { const b = document.getElementById('scene').getBoundingClientRect(); return { x: b.left, y: b.top, width: b.width, height: b.height }; }); await page.screenshot({ path, clip: r }); };

// ---- loads and draws real pixels
let v = await frames(2);
const picker = await page.$eval('#model', (s) => ({ values: [...s.options].map((o) => o.value), shown: s.value, first: s.options[0].textContent }));
check('page title and model picker (Needle, airplane, first and shown; the other models listed)', (await page.title()) === 'AvioWeave Hangar demo' && picker.values[0] === 'needle' && picker.shown === 'needle' && picker.first === 'Needle (airplane)' && picker.values.includes('whorl'), JSON.stringify(picker));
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
v = await key('d', 10);
let canopyMid = await page.evaluate(() => ({ c: demo.plane.view.canopy, st: document.querySelector('[data-what="doors"]').textContent }));
v = await key('d', 1); v = await frames(1);   // (pressing again mid-way reverses it)
v = await key('d', 25);
const hood = await page.evaluate(() => { const h = demo.plane.levels.high.parts.hood.position, l = demo.plane.levels.low.parts.hood.position; demo.render(0.01); return { z: +h.z.toFixed(3), y: +h.y.toFixed(3), lowZ: +l.z.toFixed(3), st: document.querySelector('[data-what="doors"]').textContent }; });
check('D: the canopy hood slides back 62 cm on its rails (about 2 s), on every level; the side panel says open', v.canopy === 1 && v.canopyOpen && hood.z === 0.62 && hood.lowZ === 0.62 && hood.y > 0.02 && hood.st === 'open' && canopyMid.st === 'sliding', JSON.stringify({ canopyMid, hood, c: v.canopy }));
await page.evaluate(() => { demo.setView('cabin'); demo.render(0.01); });
await shot(`${out}/doors-open.png`);
// the whole canopy from above the left wing root: the windscreen stays, the bubble hood sits 62 cm further back
const canopyCam = () => page.evaluate(() => { demo.target.set(0, 1.45, -0.5); Object.assign(demo.orbit, { az: -1.3, el: 0.5, dist: 4.4 }); demo.placeCamera(); demo.render(0.01); });
await canopyCam();
await shot(`${out}/canopy-open.png`);
// with the hood back, every seat is still inside the body or under the fixed windscreen line: nothing pokes above the
// sill higher than the shut glass would allow (the seats were fitted under the shut canopy)
const seatsIn = await page.evaluate(async () => {
  const THREE = await import('three'), g = demo.plane.levels.high.group, seats = g.getObjectByName('seats'), glass = g.getObjectByName('canopy-glass'), wind = g.getObjectByName('windscreen');
  demo.plane.group.updateMatrixWorld(true);
  const sb = new THREE.Box3().setFromObject(seats), hb = new THREE.Box3().setFromObject(glass), wb = new THREE.Box3().setFromObject(wind);
  return { seatTop: +sb.max.y.toFixed(3), glassTop: +Math.max(hb.max.y, wb.max.y).toFixed(3), seatsFront: +sb.min.z.toFixed(3), windFront: +wb.min.z.toFixed(3), hoodBack: +hb.max.z.toFixed(3), fitted: seats.children.every((s) => s.userData.fitted?.inside) };
});
check('canopy open: the seats stay inside (fitted in the body, below the glass top, behind the windscreen front)', seatsIn.fitted && seatsIn.seatTop < seatsIn.glassTop - 0.05 && seatsIn.seatsFront > seatsIn.windFront, JSON.stringify(seatsIn));
await page.evaluate(() => { demo.setView('quarter'); demo.render(0.01); });
v = await key('d', 25);
check('D again: the canopy slides shut, the panel says shut', v.canopy === 0 && (await page.evaluate(() => { demo.render(0.01); return document.querySelector('[data-what="doors"]').textContent; })) === 'shut');
await canopyCam();
await shot(`${out}/canopy-shut.png`);
await page.evaluate(() => { demo.setView('quarter'); demo.render(0.01); });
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
// trim tab really moves, far enough to see: trailing edge travel at full nose-up trim, sim and demo
const tabMove = async () => page.evaluate(async () => {
  const THREE = await import('three'), tab = demo.plane.levels.high.parts.tab, m = tab.group.children.find((c) => c.isMesh);
  m.geometry.computeBoundingBox();
  const b = m.geometry.boundingBox, te = () => { demo.plane.group.updateMatrixWorld(true); return new THREE.Vector3((b.min.x + b.max.x) / 2, (b.min.y + b.max.y) / 2, b.max.z).applyMatrix4(m.matrixWorld); };
  const now = te(), a = tab.angle; tab.set(0); const rest = te(); tab.set(a); demo.plane.group.updateMatrixWorld(true);
  return { dy: now.y - rest.y, deg: a * 180 / Math.PI };
});
for (let i = 0; i < 10; i++) await page.keyboard.press(']');
v = await frames(15);
let tm = await tabMove();
const bar = await page.evaluate(() => ({ trim: document.getElementById('trim').dataset.trim, left: document.getElementById('trimMark').style.left, val: document.getElementById('trimVal').textContent }));
check('] to the stop: trim +1, tab 20 degrees down (nose-up trim), trailing edge moves over 3 cm', v.trim === 1 && Math.abs(v.tabDeg - 20) < 1e-6 && tm.dy < -0.03, JSON.stringify({ trim: v.trim, tab: v.tabDeg, tm }));
check('trim indicator in the side panel shows NOSE UP at the end of its bar', bar.trim === '1' && bar.left === '100%' && bar.val === '+1.0', JSON.stringify(bar));
check('nose-up trim settles the elevator a little up (the tab holds it there)', Math.abs(v.surfaceDeg.elevator - 5) < 1e-6, `${v.surfaceDeg.elevator}`);
await page.evaluate(() => { demo.setView('tail'); demo.render(0.05); });
await shot(`${out}/trim-tab-full.png`);
await key('m', 2);
tm = await tabMove();
check('demo mode swings the trim tab 1.5 times further (30 degrees shown, 20 reported)', Math.abs(tm.deg - 30) < 0.01 && Math.abs((await frames(1)).tabDeg - 20) < 1e-6, JSON.stringify(tm));
await shot(`${out}/trim-tab-full-demo.png`);
await key('m', 1);
v = await key('t', 15);
check('T: trim back to center, bar in the middle', v.trim === 0 && await page.evaluate(() => document.getElementById('trimMark').style.left === '50%'));
await page.evaluate(() => { demo.setView('quarter'); demo.render(0.05); });
const L0 = v.lights;
const lightKeys = [['1', 'nav'], ['2', 'beacon'], ['b', 'beacon'], ['3', 'strobe'], ['4', 'taxi'], ['5', 'landing'], ['6', 'panel']];
for (const [k, name] of lightKeys) {
  const before = (await frames(1)).lights[name];
  v = await key(k, 1);
  check(`${k}: ${name} light toggles`, v.lights[name] === !before, JSON.stringify({ before, after: v.lights[name] }));
}
v = await frames(1);
check('taxi light shines with the gear down', v.lights.taxi === !L0.taxi && v.lights.taxiShining === v.lights.taxi);
const strobeBefore = (await frames(1)).lights.strobe;
v = await key('b', 1); v = await key('b', 1);
check('B toggles only the beacon (strobes untouched, no speed change)', v.lights.strobe === strobeBefore && v.lights.blink === true);
for (const [k, name] of [['7', 'avionics'], ['8', 'pitotHeat'], ['9', 'deIce'], ['h', 'propHeat']]) {
  const before = name === 'avionics' ? (await frames(1)).cabin.avionics : (await frames(1))[name];
  v = await key(k, 1);
  const after = name === 'avionics' ? v.cabin.avionics : v[name];
  check(`${k}: ${name} toggles`, after === !before);
}
// flash timing in the page: beacon one flash every 1.2 s, strobes a double flash every second
await page.evaluate(() => { demo.render(0.01); });
const flashes = await page.evaluate(() => {
  const n = { beacon: 0, strobe: 0 }, v0 = demo.step(0.005); let was = { beacon: v0.lit.beacon, strobe: v0.lit.strobeLeft };
  for (let i = 0; i < 1200; i++) { const v = demo.step(0.005); for (const k of ['beacon', 'strobe']) { const on = k === 'beacon' ? v.lit.beacon : v.lit.strobeLeft; if (on && !was[k]) n[k]++; was[k] = on; } }
  return n;   // over 6 seconds
});
check('in 6 s: 5 beacon flashes (50 a minute), 12 strobe flashes (6 double flashes, 60 a minute)', flashes.beacon === 5 && flashes.strobe === 12, JSON.stringify(flashes));
// sim / demo mode: pitot heat and de-ice glows only in demo; boots inflate in both
const looks = () => page.evaluate(() => {
  const P = demo.plane.levels.high, glow = P.parts.pitotGlow.visible, boot = P.materials.boot;
  return { mode: demo.plane.mode, pitotGlow: glow, shimmer: P.parts.shimmer?.visible, bootBlue: boot.emissive.getHex() !== 0, glass: P.materials.glass.emissive.getHex() !== 0, view: demo.plane.view.highlights,
    radio: document.getElementById('modeDemo').checked };
});
let lk = await looks();
check('sim mode (default): pitot heat and de-ice on, but no pitot glow, no shimmer, no blue boots or glass', lk.mode === 'sim' && !lk.pitotGlow && !lk.shimmer && !lk.bootBlue && !lk.glass && !lk.view.pitotGlow && !lk.view.deIceGlow, JSON.stringify(lk));
await key('m', 1); lk = await looks();
check('M: demo mode shows the pitot glow, shimmer, blue boots and glass; the switch shows Demo', lk.mode === 'demo' && lk.pitotGlow && lk.shimmer && lk.bootBlue && lk.glass && lk.view.pitotGlow && lk.view.deIceGlow && lk.radio, JSON.stringify(lk));
await page.click('#modeSim'); await frames(1); lk = await looks();
check('the Sim switch in the side panel turns the glows off again', lk.mode === 'sim' && !lk.pitotGlow && !lk.bootBlue, JSON.stringify(lk));
// de-ice boots: restart the cycle and catch them mid-inflation, then flat again
await key('9', 1); await key('9', 1);
const boots = await page.evaluate(() => {
  const b = demo.plane.levels.high.parts.boots[0], p = b.mesh.geometry.attributes.position;
  const swell = () => { let m = 0; for (let i = 0; i < b.amp.length; i++) m = Math.max(m, Math.hypot(p.getX(i) - b.base[i * 3], p.getY(i) - b.base[i * 3 + 1], p.getZ(i) - b.base[i * 3 + 2])); return m; };
  const r = {}; for (let i = 0; i < 10; i++) demo.step(0.1); r.at1s = { boots: demo.plane.view.boots, swell: swell() };
  for (let i = 0; i < 25; i++) demo.step(0.1); r.at3_5s = { boots: demo.plane.view.boots, swell: swell() };
  return r;
});
check('de-ice on: boots swell (about 1.6 cm on the tubes) a second in, and are flat again at 3.5 s', boots.at1s.boots === 1 && boots.at1s.swell > 0.012 && boots.at3_5s.boots === 0 && boots.at3_5s.swell < 1e-6, JSON.stringify(boots));
// look along the left wing's leading edge from in front, low: inflated (6.6 s into de-ice), then flat (9.5 s)
await page.evaluate(() => { for (let i = 0; i < 31; i++) demo.step(0.1); demo.target.set(-2.6, 1.05, -1.3); Object.assign(demo.orbit, { az: -2.75, el: 0.12, dist: 1.9 }); demo.placeCamera(); demo.render(0.01); });
await shot(`${out}/boots-inflated.png`);
await page.evaluate(() => { for (let i = 0; i < 29; i++) demo.step(0.1); demo.render(0.01); });
await shot(`${out}/boots-flat.png`);
let liv = await page.evaluate(() => demo.plane.livery);
v = await key('p', 1);
let liv2 = await page.evaluate(() => demo.plane.livery);
check('P: next paint pattern', liv2.pattern !== liv.pattern, `${liv.pattern} -> ${liv2.pattern}`);
v = await key('k', 1);
let liv3 = await page.evaluate(() => demo.plane.livery);
check('K: previous color set (from AvioWeave it wraps to the last, Charcoal & Gold, a dark base)', liv3.colors.primary !== liv2.colors.primary && liv3.colors.base === 0x2e3135, JSON.stringify(liv3.colors));
const bases = await page.evaluate(async () => { const out = []; for (let i = 0; i < 16; i++) { document.getElementById('scene').dispatchEvent(new KeyboardEvent('keydown', { key: 'l', bubbles: true })); out.push(demo.plane.livery.colors.base); } return out; });
check('L through all sixteen sets: AvioWeave first, at least seven different base colors, back to Charcoal & Gold', new Set(bases).size >= 7 && bases[0] === 0xf5f7fa && bases[15] === 0x2e3135, bases.map((b) => b.toString(16)).join(' '));
// wing paint patterns: W changes the wing and tail picture
const wp = [];
for (let i = 0; i < 7; i++) {
  const r = await page.evaluate(() => ({ wp: demo.plane.livery.wingPattern, img: demo.plane.levels.high.materials.surface.map.image.toDataURL().length }));
  wp.push(r);
  await page.evaluate(() => { demo.setView('top'); demo.render(0.05); });
  await shot(`${out}/wing-${r.wp}.png`);
  await key('w', 1);
}
check('W: seven wing patterns, each a different picture, wrapping back to avioweave', wp.map((r) => r.wp).join() === 'avioweave,classic,tip-bands,stripes,two-tone,checker,sunburst' && new Set(wp.map((r) => r.img)).size === 7 && (await page.evaluate(() => demo.plane.livery.wingPattern)) === 'avioweave', JSON.stringify(wp));
await page.evaluate(() => { demo.setView('quarter'); demo.render(0.05); });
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
// camera: preset views, panning (keys and right-drag), zooming in close
const cam = () => page.evaluate(() => ({ t: demo.target.toArray().map((x) => +x.toFixed(2)), d: +demo.orbit.dist.toFixed(2) }));
const spots = [];
for (let i = 0; i < 6; i++) { await page.keyboard.press(`Shift+Digit${i + 1}`); await frames(1); spots.push(await cam()); }
check('Shift+1..6: six different camera views (nose close-up 2.4 m away, top 17 m)', new Set(spots.map((c) => c.t.join())).size === 6 && spots[0].d === 2.4 && spots[0].t[2] < -3.5 && spots[5].d === 17, JSON.stringify(spots));
await page.keyboard.press('Shift+Digit1'); await frames(1);
let c0 = await cam();
await page.keyboard.press('Shift+ArrowRight'); await page.keyboard.press('Shift+ArrowUp'); await frames(1);
let c1 = await cam();
check('Shift+arrows pan the camera (the point it looks at moves)', c1.t.join() !== c0.t.join() && c1.d === c0.d, JSON.stringify({ c0, c1 }));
for (let i = 0; i < 8; i++) await page.keyboard.press('Equal');
await frames(1);
let c2 = await cam();
check('= zooms in close (under a meter from the nose)', c2.d <= 0.81 && c2.d < c1.d, JSON.stringify(c2));
await page.evaluate(() => { demo.target.set(0, 1.4, -4.05); Object.assign(demo.orbit, { az: -1.75, el: 0.15, dist: 1.8 }); demo.placeCamera(); demo.render(0.01); });
await shot(`${out}/prop-closeup.png`);
c2 = await cam();
const box = await page.locator('#scene').boundingBox();
await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
await page.mouse.down({ button: 'right' }); await page.mouse.move(box.x + box.width / 2 + 120, box.y + box.height / 2 + 40, { steps: 4 }); await page.mouse.up({ button: 'right' });
let c3 = await cam();
check('right-drag pans too', c3.t.join() !== c2.t.join(), JSON.stringify({ c2, c3 }));
await page.keyboard.press('Shift+Digit1'); await frames(1);
await shot(`${out}/nose-closeup.png`);
const spinner = await page.evaluate(async () => {
  const THREE = await import('three'), s = demo.plane.levels.high.group.getObjectByName('spinner');
  demo.plane.group.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(s), g = s.geometry, p = g.attributes.position, n = g.attributes.normal;
  let out = 0; for (let i = 0; i < p.count; i++) if (p.getX(i) * n.getX(i) + p.getY(i) * n.getY(i) >= -1e-6) out++;
  return { front: +b.min.z.toFixed(3), back: +b.max.z.toFixed(3), outward: out / p.count };
});
check('spinner points forward from the cowl (tip ahead of z -3.9) with its faces turned outward', spinner.front < -3.9 && spinner.back <= -3.5 && spinner.outward > 0.95, JSON.stringify(spinner));
// the AvioWeave spinner reads WHITE like the banner (not grey): sample the drawn pixels on the spinner in the nose view
const spinPx = await page.evaluate(async () => {
  const THREE = await import('three'), { LIVERY_PRESETS } = await import(new URL('src/index.js', location.href).href), s = demo.plane.levels.high.group.getObjectByName('spinner'), m = s.material;
  const saved = demo.plane.livery;
  demo.plane.setLivery({ ...saved, ...LIVERY_PRESETS[0] });   // the AvioWeave scheme (the default)
  demo.render(0.01);
  const c = document.getElementById('scene'), gl = c.getContext('webgl2') || c.getContext('webgl'), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;
  const b = new THREE.Box3().setFromObject(s), px = new Uint8Array(4), lums = [];
  for (const [fx, fy] of [[0.3, 0.3], [0.5, 0.3], [0.3, 0.6], [0.6, 0.55], [0.45, 0.45]]) {
    const w = new THREE.Vector3(b.min.x + (b.max.x - b.min.x) * fx, b.min.y + (b.max.y - b.min.y) * fy, b.min.z + 0.12).project(demo.camera);
    gl.readPixels(Math.round((w.x + 1) / 2 * W), Math.round((w.y + 1) / 2 * H), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    lums.push(Math.round(0.2126 * px[0] + 0.7152 * px[1] + 0.0722 * px[2]));
  }
  lums.sort((a, b) => a - b);
  const out = { color: m.color.getHexString(), metalness: m.metalness, median: lums[2], lums };
  demo.plane.setLivery(saved);
  return out;
});
// (0.6.7) the spinner wears the body paint's PBR values and no self-light, so it reads like the cowl, not brighter;
// browser-polish.mjs compares it with the nose bowl
check('AvioWeave paint: the spinner is painted white, not metal, and reads white (median pixel brightness over 140 of 255)', spinPx.color === 'f5f7fa' && spinPx.metalness <= 0.05 && spinPx.median > 140, JSON.stringify(spinPx));
// the pitot tube hangs from its mast, and the mast is fixed to the wing (no loose rod under the left wing)
const pitot = await page.evaluate(async () => {
  const THREE = await import('three'), g = demo.plane.levels.high.group, B = (n) => new THREE.Box3().setFromObject(g.getObjectByName(n));
  demo.plane.group.updateMatrixWorld(true);
  const mast = B('pitot-mast'), tube = B('pitot-tube');
  const r = (b) => [b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z].map((x) => +x.toFixed(3));
  // the wing's lower skin straight above the middle of the mast: the first hit of a ray cast up from below
  const c = mast.getCenter(new THREE.Vector3()), ray = new THREE.Raycaster(new THREE.Vector3(c.x, c.y - 1, c.z), new THREE.Vector3(0, 1, 0));
  const hits = ray.intersectObject(g.getObjectByName('wing-left')), skin = hits.length ? hits[0].point.y : null;
  return { mast: r(mast), tube: r(tube), skin: skin && +skin.toFixed(3), touches: mast.intersectsBox(tube), rootInWing: skin != null && mast.max.y > skin + 0.005 };
});
check('pitot: the tube meets its mast and the mast root goes into the left wing', pitot.touches && pitot.rootInWing && pitot.mast[4] > pitot.tube[4], JSON.stringify(pitot));
await page.keyboard.press('Shift+Digit4'); await frames(1);
await shot(`${out}/cabin-seats.png`);
await key('o', 1);

// ---- level of detail: counts and automatic switching
const lod = await page.evaluate(() => demo.plane.lodStats());
console.log('     LOD:', JSON.stringify(lod));
check('LOD triangles strictly decrease high > medium > low', lod.high.triangles > lod.medium.triangles && lod.medium.triangles > lod.low.triangles, JSON.stringify(lod));
check('LOD draw calls decrease too, low stays under 1,360 triangles (0.6.2 adds 18-facet wheel fairings, 54 triangles, so the fairing color shows at every level)', lod.high.drawCalls > lod.medium.drawCalls && lod.medium.drawCalls > lod.low.drawCalls && lod.low.triangles < 1360, JSON.stringify(lod));
const auto = await page.evaluate(() => { const r = {}; for (const d of [10, 40, 120, 12]) { demo.setDistance(d); demo.render(0.05); r[d] = demo.plane.level; } return r; });
check('automatic switching with camera distance: 10 m high, 40 m medium, 120 m low, back to high', auto[10] === 'high' && auto[40] === 'medium' && auto[120] === 'low' && auto[12] === 'high', JSON.stringify(auto));
const panel = await page.evaluate(() => { demo.render(0.05); const th = [...document.querySelectorAll('#lodTable thead th[data-level]')], tri = document.querySelector('#lodTable tbody tr').cells; return th.map((t, i) => [t.dataset.level, t.className, tri[i + 1].textContent]); });
check('LOD panel lists the five stages (0.6.6: far and dot) and marks the one shown', panel.map((r) => r[0]).join() === 'high,medium,low,far,dot' && panel.find((r) => r[1] === 'now')?.[0] === 'high', JSON.stringify(panel));
for (const lv of ['high', 'medium', 'low']) {
  await page.evaluate((lv) => { demo.plane.setLevel(lv); demo.setDistance(15); demo.render(0.05); }, lv);
  await shot(`${out}/lod-${lv}.png`);
}
await page.evaluate(() => { demo.plane.setLevel('auto'); });
await key('s', 1);
const lu = await page.evaluate(() => ({ n: demo.lineup?.length, vis: demo.lineup?.every((p) => p.group.visible), main: demo.plane.group.visible, levels: demo.lineup?.map((p) => p.level) }));
check('S: one copy per stage side by side (high, medium, low, far, dot)', lu.n === 5 && lu.vis && !lu.main && lu.levels.join() === 'high,medium,low,far,dot', JSON.stringify(lu));
await frames(1);
await shot(`${out}/lineup.png`);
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
await page.keyboard.type('N1ABC');
await page.waitForTimeout(700);
const refusedTyping = await page.evaluate(() => ({ reg: demo.plane.livery.registration, note: document.getElementById('regNote').textContent, bad: document.getElementById('regNote').classList.contains('bad') }));
check('typing N1ABC (no registration format: three letters after the digits): refused while typing, with a message saying why', refusedTyping.reg === 'NAVIO' && refusedTyping.bad && /refused/.test(refusedTyping.note) && /N-number/.test(refusedTyping.note), JSON.stringify(refusedTyping));
await page.keyboard.press('Enter');
check('Enter on N1ABC: still refused, field put back to NAVIO', await page.evaluate(() => demo.plane.livery.registration === 'NAVIO' && document.getElementById('reg').value === 'NAVIO' && document.getElementById('regNote').classList.contains('bad')));
// typing a good number paints it after a short pause, with no Enter
await page.fill('#reg', ''); await page.keyboard.type('N0TAIL');
await page.waitForTimeout(800);
await frames(1);
let typed = await page.evaluate(() => ({ reg: demo.plane.livery.registration, text: demo.plane.group.getObjectByName('registration').material.map.userData.text, focus: document.activeElement?.id }));
check('typing N0TAIL paints it on the model while still typing (debounced input)', typed.reg === 'N0TAIL' && typed.text === 'N0TAIL' && typed.focus === 'reg', JSON.stringify(typed));
// leaving the box (blur) applies too
await page.fill('#reg', 'nx7');
await page.evaluate(() => document.getElementById('reg').blur());
await frames(1);
typed = await page.evaluate(() => ({ reg: demo.plane.livery.registration, text: demo.plane.group.getObjectByName('registration').material.map.userData.text }));
check('blur applies at once: NX7 painted', typed.reg === 'NX7' && typed.text === 'NX7', JSON.stringify(typed));
await page.click('#reg'); await page.fill('#reg', 'GABC'); await page.evaluate(() => document.getElementById('reg').blur());
check('blur with a foreign mark missing its dash (GABC): refused with a message, NX7 kept', await page.evaluate(() => demo.plane.livery.registration === 'NX7' && /G-ABCD/.test(document.getElementById('regNote').textContent)));
await page.click('#reg'); await page.fill('#reg', 'n47aw'); await page.evaluate(() => document.getElementById('reg').blur());
check('a real N-number (N47AW) is accepted and painted (0.6.2)', await page.evaluate(() => demo.plane.livery.registration === 'N47AW'));
await page.click('#reg'); await page.fill('#reg', 'c-gabc'); await page.evaluate(() => document.getElementById('reg').blur());
check('a Canadian mark (C-GABC) is accepted', await page.evaluate(() => demo.plane.livery.registration === 'C-GABC'));
await page.click('#reg'); await page.fill('#reg', 'NAVIO'); await page.evaluate(() => document.getElementById('reg').blur());
await page.click('#scene');
await page.fill('#reg', 'nweave');
await page.keyboard.press('Enter');
await frames(1);
const marksAfter = await page.evaluate(() => { const m = demo.plane.group.getObjectByName('registration').material.map; return { text: m.userData.text, px: m.image.toDataURL().length, reg: demo.plane.livery.registration, focus: document.activeElement?.id }; });
check('tail number NWEAVE: the marks texture is redrawn with the new text', marksAfter.reg === 'NWEAVE' && marksAfter.text === 'NWEAVE' && marksBefore.text === 'NAVIO' && marksAfter.px !== marksBefore.px, JSON.stringify({ marksBefore, marksAfter }));
check('keys work again after Enter (focus back on the view)', marksAfter.focus === 'scene');
await page.evaluate(() => { demo.orbit.az = -2.0; demo.orbit.el = 0.22; demo.setDistance(10.5); demo.render(0.05); });
await shot(`${out}/custom-paint.png`);
await page.screenshot({ path: `${out}/page-1440x760.png` });

check('no console errors', errors.length === 0, errors.slice(0, 5).join(' | '));
await browser.close();
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
