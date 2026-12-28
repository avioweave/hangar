// Browser checks and screenshots for Whorl 0.6.2 (Lewis's review), the scheme copy / paste / link UI and K / L.
//   NODE_PATH=<playwright> node test/browser-whorl.mjs <hangar url> <shots dir>
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const [url = 'http://127.0.0.1:18761/', out = 'shots'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
let pass = 0, fail = 0;
const check = (name, ok, info = '') => { ok ? pass++ : fail++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info ? '  ' + info : ''}`); };
const CG_TEXT = 'avioweave-scheme v1 whorl pattern=belly-band second=plain base=#2E3135 primary=#B9BEC4 accent=#C9A227 reg=NWHORL';

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const origin = new URL(url).origin;
const ctx = await browser.newContext({ viewport: { width: 1440, height: 760 } });
await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin });
const page = await ctx.newPage();
page.setDefaultTimeout(240000);
const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error' && !/avioweave-liveries\/catalog\.json/.test(m.location()?.url || '')) errors.push(m.text()); });
await page.addInitScript(() => { const t = setInterval(() => { if (window.demo) { window.demo.stop(); window.demo.start = () => {}; clearInterval(t); } }, 5); });
await page.goto(url + '?model=whorl');
await page.waitForFunction(() => window.demo && demo.plane && demo.model === 'whorl');
check('?model=whorl opens Whorl', await page.evaluate(() => demo.model === 'whorl'));
await page.evaluate(() => {
  window.cam = (t, az, el, dist) => { demo.target.set(...t); Object.assign(demo.orbit, { az, el, dist }); demo.placeCamera(); };
  window.eye = (p, look) => { demo.camera.near = 0.02; demo.camera.updateProjectionMatrix(); demo.camera.position.set(...p); demo.camera.up.set(0, 1, 0); demo.camera.lookAt(...look); demo.camera.updateMatrixWorld(); };
  window.draw = () => { demo.renderer.render(demo.scene, demo.camera); };
  window.lum = (px, x, y, r = 3) => { const gl = demo.renderer.getContext(), n = 2 * r + 1, b = new Uint8Array(n * n * 4); gl.readPixels(x - r, y - r, n, n, gl.RGBA, gl.UNSIGNED_BYTE, b); let s = 0; for (let i = 0; i < n * n; i++) s += 0.2126 * b[i * 4] + 0.7152 * b[i * 4 + 1] + 0.0722 * b[i * 4 + 2]; return s / (n * n); };
  window.screenOf = (v) => { const p = v.clone(); demo.plane.group.localToWorld(p); p.project(demo.camera); const gl = demo.renderer.getContext(); return [Math.round((p.x + 1) / 2 * gl.drawingBufferWidth), Math.round((p.y + 1) / 2 * gl.drawingBufferHeight)]; };
});
const shot = (name) => page.locator('#scene').screenshot({ path: `${out}/${name}.png` });

// ---- 1. no sky through any wall, roof or floor: background magenta, floor hidden, every magenta pixel traced back
// along its ray; a ray that crosses the skin or the inner skin where it is solid (not a window or an open door) leaks
async function leaks(label, setView, doorsOpen) {
  return page.evaluate(async ({ setView, doorsOpen }) => {
    const THREE = await import('three'), S = await import('./src/models/whorl/shape.js');
    demo.plane.setLevel('high');
    demo.plane.update({ doors: doorsOpen ? 1 : 0, pilotDoors: doorsOpen ? 1 : 0, instant: true }, 0);
    const g = demo.plane.levels.high.group; g.updateMatrixWorld(true);
    const oldBg = demo.scene.background; demo.scene.background = new THREE.Color(0xff00ff);
    const floor = demo.scene.getObjectByName('floor'); floor.visible = false;
    (new Function('V', setView))(await import('./src/models/whorl/visibility.js'));
    draw();
    const gl = demo.renderer.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, px = new Uint8Array(W * H * 4);
    gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px);
    // walls: the skin and the inner skin (paint uv: solid unless a window or door opening, 6 mm in from its edge) and
    // the doors (solid unless their window); a ray crossing any solid wall must not end on the background
    const walls = ['fuselage', 'cabin-lining'].map((n) => g.getObjectByName(n)), doorMeshes = [];
    g.traverse((m) => { if (m.name === 'cabin-door' || m.name === 'pilot-door') doorMeshes.push(m); });
    const E = 0.004, solidWall = (u, v) => [[0, 0], [E, 0], [-E, 0], [0, E], [0, -E]].every(([du, dv]) => S.solidAt(u + du, v + dv, true));
    const uvBox = new Map(doorMeshes.map((m) => { const a = m.geometry.attributes.uv; let u0 = 9, u1 = -9, v0 = 9, v1 = -9; for (let i = 0; i < a.count; i++) { u0 = Math.min(u0, a.getX(i)); u1 = Math.max(u1, a.getX(i)); v0 = Math.min(v0, a.getY(i)); v1 = Math.max(v1, a.getY(i)); } return [m, [u0, u1, v0, v1]]; }));
    const solidDoor = (m, u, v) => { const [u0, u1, v0, v1] = uvBox.get(m); return u > u0 + E && u < u1 - E && v > v0 + E && v < v1 - E && [[0, 0], [E, 0], [-E, 0], [0, E], [0, -E]].every(([du, dv]) => !S.doorWindowAt(u + du, v + dv)); };
    const rc = new THREE.Raycaster(); let mag = 0, leak = 0, ex = null;
    for (let y = 0; y < H; y += 5) for (let x = 0; x < W; x += 5) {
      const i = (y * W + x) * 4; if (!(px[i] > 230 && px[i + 1] < 30 && px[i + 2] > 230)) continue;
      mag++;
      rc.setFromCamera(new THREE.Vector2(x / W * 2 - 1, y / H * 2 - 1), demo.camera);
      for (const h of rc.intersectObjects([...walls, ...doorMeshes], false)) {
        // a hit at a grazing angle (the silhouette) is a sub-pixel question for the rasterizer, not a hole: skip it
        const nrm = h.face.normal.clone().transformDirection(h.object.matrixWorld); if (Math.abs(nrm.dot(rc.ray.direction)) < 0.15) continue;
        const isDoor = doorMeshes.includes(h.object), u = h.uv.x, v = h.uv.y;
        if (isDoor ? solidDoor(h.object, u, v) : solidWall(u, v)) { leak++; ex = ex || { px: [x, y], uv: [+u.toFixed(3), +v.toFixed(3)], wall: h.object.name }; break; }
      }
    }
    demo.scene.background = oldBg; floor.visible = true;
    return { mag, leak, ex };
  }, { setView, doorsOpen });
}
const VIEWS = {
  pilot: ["const e = V.EYES.pilot; eye([e.x, e.y, e.z], [e.x - 0.8, e.y - 0.1, e.z + 0.6]);", false],
  'pilot-ahead': ["const e = V.EYES.pilot; eye([e.x, e.y, e.z], [e.x, e.y - 0.2, e.z - 1]);", false],
  rear: ["const e = V.EYES.rear; eye([e.x, e.y, e.z], [e.x - 1, e.y + 0.15, e.z - 0.2]);", false],
  'rear-up': ["const e = V.EYES.rear; eye([e.x, e.y, e.z], [e.x - 0.3, e.y + 1, e.z - 0.2]);", false],
  'door-right': ["eye([2.6, 1.5, 0.6], [0, 1.25, 0.2]);", true],
  'door-left': ["eye([-2.6, 1.5, 0.6], [0, 1.25, 0.2]);", true],
};
for (const [name, [code, open]] of Object.entries(VIEWS)) {
  const r = await leaks(name, code, open);
  await page.evaluate(({ code, open }) => { (async () => {})(); }, { code, open });
  await page.evaluate(async ({ code, open }) => { demo.plane.update({ doors: open ? 1 : 0, pilotDoors: open ? 1 : 0, instant: true }, 0); (new Function('V', code))(await import('./src/models/whorl/visibility.js')); draw(); }, { code, open });
  await shot(`cabin-${name}`);
  check(`cabin ${name}: no background through any opaque wall, roof or floor (${r.leak} of ${r.mag} sampled background pixels leak)`, r.leak === 0, JSON.stringify(r.ex));
}

// ---- 2. the nose from outside at five distances inside the high level's range: the inside never shows through
// the skin (inner skin in a debug color; rays that hit the outer skin first where it is solid must not see it)
const nose = await page.evaluate(async () => {
  const THREE = await import('three'), S = await import('./src/models/whorl/shape.js');
  demo.plane.setLevel('high'); demo.plane.update({ doors: 0, pilotDoors: 0, instant: true }, 0);
  const g = demo.plane.levels.high.group; g.updateMatrixWorld(true);
  // (the window and door frames' lip 3 mm outside the skin is meant to show from outside: it keeps its own color)
  const lining = g.getObjectByName('cabin-lining'), interior = []; g.traverse((m) => { if (/cabin-interior/.test(m.name)) interior.push(m); });
  const mag = new THREE.MeshBasicMaterial({ color: 0xff00ff, side: THREE.BackSide, alphaTest: 0.5, alphaMap: lining.material.alphaMap });
  const keep = [lining.material, ...interior.map((m) => m.material)]; lining.material = mag; for (const m of interior) m.material = new THREE.MeshBasicMaterial({ color: 0xff00ff, side: THREE.DoubleSide });
  const skin = g.getObjectByName('fuselage'), gl = demo.renderer.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, px = new Uint8Array(W * H * 4), rc = new THREE.Raycaster();
  const res = {};
  for (const d of [4, 8, 12, 18, 24]) {
    demo.target.set(0, 1.3, -1.6); Object.assign(demo.orbit, { az: -2.75, el: 0.12, dist: d }); demo.placeCamera(); draw();
    gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px);
    let n = 0, bad = 0;
    for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) {
      const i = (y * W + x) * 4; if (!(px[i] > 200 && px[i + 1] < 60 && px[i + 2] > 200)) continue;
      rc.setFromCamera(new THREE.Vector2(x / W * 2 - 1, y / H * 2 - 1), demo.camera);
      const h = rc.intersectObject(skin, false)[0]; if (!h) continue;
      if (Math.abs(h.face.normal.clone().transformDirection(skin.matrixWorld).dot(rc.ray.direction)) < 0.15) continue;   // silhouette
      // 'solid' = at least 1 cm from any window edge, in meters (near the nose tip a step in v is only millimeters)
      const q = g.worldToLocal(h.point.clone()), u = h.uv.x, v = h.uv.y, sec = S.section(q.z), Eu = 0.01 / (S.Z1 - S.Z0), Ev = 0.01 / (sec.top - sec.bot); n++;
      const solid = [[0, 0], [Eu, 0], [-Eu, 0], [0, Ev], [0, -Ev]].every(([du, dv]) => S.solidAt(u + du, v + dv, true));
      if (solid && q.z < -1.2) { bad++; if (!res.ex || res.ex.length < 6) (res.ex ||= []).push([+u.toFixed(3), +v.toFixed(3), d]); }   // solid nose skin (6 mm from any window edge) in front of the inside
    }
    res[d] = { insidePx: n, throughSolidNose: bad };
  }
  lining.material = keep[0]; interior.forEach((m, i) => { m.material = keep[i + 1]; });
  return res;
});
for (const d of [4, 24]) { await page.evaluate((d) => { demo.target.set(0, 1.3, -1.6); Object.assign(demo.orbit, { az: -2.75, el: 0.12, dist: d }); demo.placeCamera(); draw(); }, d); await shot(`nose-${d}m`); }
const noseBad = Object.entries(nose).filter(([k]) => k !== 'ex').reduce((a, [, r]) => a + r.throughSolidNose, 0);
check(`nose at 4, 8, 12, 18 and 24 m: the inside never shows through the solid nose skin (${noseBad} pixels)`, noseBad === 0, JSON.stringify(nose));
const planes = await page.evaluate(() => { const r = {}; for (const d of [1, 4, 24, 120]) { Object.assign(demo.orbit, { dist: d }); demo.placeCamera(); r[d] = [demo.camera.near, demo.camera.far]; } return r; });
check('camera near plane follows the distance: 2 cm close up (cockpit), at least distance / 150 farther out (depth precision)', planes[1][0] <= 0.03 && Object.entries(planes).every(([d, [n]]) => +d < 3 || n >= +d / 150), JSON.stringify(planes));

// ---- 3. searchlight several times brighter on the ground than the landing light, at the same distance
const ground = await page.evaluate(async () => {
  const THREE = await import('three');
  demo.plane.setLevel('high'); demo.state.night = true;
  const P = demo.plane.levels.high.parts, L = demo.plane.levels.high.lamps;
  const lp = L.landing.position, landAt = P.landSpot.position.clone(), dist = lp.distanceTo(landAt);
  // aim the searchlight so its spot lands the same distance from its lamp as the landing light's
  let best = { d: 1e9 };
  for (let tilt = 0.05; tilt <= 0.6; tilt += 0.005) {
    demo.plane.update({ lights: { searchlight: true, landing: true }, searchlight: { pan: 0, tilt }, instant: true }, 0);
    const sp = P.searchlight.spot.position, sl = new THREE.Vector3(); P.searchlight.lens.getWorldPosition(sl); demo.plane.group.worldToLocal(sl);
    const dd = Math.abs(sl.distanceTo(sp) - dist); if (P.searchlight.spot.visible && dd < best.d) best = { d: dd, tilt };
  }
  const look = () => { demo.camera.position.set(0, 14, -6); demo.camera.up.set(0, 0, -1); demo.camera.lookAt(0, 0, -6); demo.camera.updateMatrixWorld(); };
  const measure = (on) => { demo.plane.update({ lights: { searchlight: on.s, landing: on.l }, searchlight: { pan: 0, tilt: best.tilt }, instant: true }, 0); look(); draw(); const a = screenOf(P.searchlight.spot.position), b = screenOf(landAt); return [lum(null, a[0], a[1]), lum(null, b[0], b[1])]; };
  const off = measure({ s: false, l: false }), s = measure({ s: true, l: false }), l = measure({ s: false, l: true });
  const sAdd = s[0] - off[0], lAdd = l[1] - off[1];
  return { dist: +dist.toFixed(2), tilt: best.tilt, searchlight: +sAdd.toFixed(1), landing: +lAdd.toFixed(1), ratio: +(sAdd / Math.max(0.1, lAdd)).toFixed(2) };
});
await page.evaluate((t) => { demo.plane.update({ lights: { searchlight: true, landing: true }, searchlight: { pan: 0.25, tilt: t }, instant: true }, 0); cam([0.5, 0.4, -3.2], -2.2, 0.55, 9); demo.camera.updateMatrixWorld(); draw(); }, ground.tilt);
await shot('lights-ground-searchlight-vs-landing');
check(`searchlight on the ground ${ground.ratio}x the landing light's brightness at the same ${ground.dist} m (>= 3)`, ground.ratio >= 3, JSON.stringify(ground));

// ---- 4. avionics and the dome light, measured on the cabin from the rear seat
const cabin = await page.evaluate(async () => {
  const V = await import('./src/models/whorl/visibility.js'), THREE = await import('three');
  demo.plane.setLevel('high'); demo.state.night = true;
  const e = V.EYES.rear, out = {};
  for (const [av, dome] of [[false, false], [true, false], [false, true], [true, true]]) {
    demo.plane.update({ avionics: av, lights: { panel: dome }, cabinBright: 1, instant: true }, 0);
    const P = V.EYES.pilot; eye([P.x, P.y, P.z], [0.1, 1.28, -1.7]); draw();
    const panel = +lum(null, ...screenOf(new THREE.Vector3(0.1, 1.28, -1.67)), 4).toFixed(1);
    eye([e.x, e.y, e.z], [-0.2, 1.2, -1.6]); draw();
    out[`${av ? 'avionics' : 'off'}+${dome ? 'dome' : 'nodome'}`] = { panel, seat: +lum(null, ...screenOf(new THREE.Vector3(0.34, 1.07, -0.95)), 4).toFixed(1) };
  }
  return out;
});
await page.evaluate(async () => { const V = await import('./src/models/whorl/visibility.js'); const e = V.EYES.rear; demo.plane.update({ avionics: true, lights: { panel: true }, instant: true }, 0); eye([e.x, e.y, e.z], [-0.2, 1.2, -1.6]); draw(); });
await shot('cabin-avionics-and-dome');
check('avionics light the panel (brighter than with them off)', cabin['avionics+nodome'].panel > cabin['off+nodome'].panel + 3, JSON.stringify(cabin));
check('the dome light lights the cabin with avionics off', cabin['off+dome'].seat > cabin['off+nodome'].seat + 3);
check('the dome light lights the cabin with avionics on too', cabin['avionics+dome'].seat > cabin['avionics+nodome'].seat + 3);

// ---- 5. the tail number: every glyph inside the painted patch, and the patch on the boom's sides
const glyphs = await page.evaluate(() => {
  const m = demo.plane.levels.high.parts.marks[0].material.map, c = m.image, g = c.getContext('2d'), d = g.getImageData(0, 0, c.width, c.height).data;
  let x0 = c.width, y0 = c.height, x1 = 0, y1 = 0;
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 20) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return { w: c.width, h: c.height, box: [x0, y0, x1, y1] };
});
const gm = (a, n) => a >= n * 0.01;
check('tail number glyphs lie inside the decal (none touches its edge)', gm(glyphs.box[0], glyphs.w) && gm(glyphs.box[1], glyphs.h) && glyphs.box[2] <= glyphs.w * 0.99 && glyphs.box[3] <= glyphs.h * 0.99, JSON.stringify(glyphs));
await page.evaluate(() => { cam([0, 1.45, 3.4], -Math.PI / 2, 0.05, 3.4); demo.render(0); }); await shot('registration-left');
await page.evaluate(() => { cam([0, 1.45, 3.4], Math.PI / 2, 0.05, 3.4); demo.render(0); }); await shot('registration-right');

// ---- 6. review screenshots: rotor head, tail rotor, cowling and exhaust, doors along the body, lights at night
await page.evaluate(() => { demo.state.night = false; cam([0, 2.55, 0], -2.4, 0.15, 1.7); demo.render(0); }); await shot('rotor-head');
await page.evaluate(() => { demo.state.held = { arrowup: true }; for (let i = 0; i < 30; i++) demo.step(0.05); cam([0, 2.5, 0], -1.57, 0.05, 2.2); demo.render(0); }); await shot('rotor-head-cyclic-forward');
await page.evaluate(() => { demo.state.held = {}; for (let i = 0; i < 30; i++) demo.step(0.05); cam([-0.24, 1.86, 6.0], -2.0, 0.1, 1.6); demo.render(0); }); await shot('tail-rotor');
await page.evaluate(() => { cam([0, 2.1, 0.5], -1.0, 0.3, 2.6); demo.render(0); }); await shot('cowling-intakes-exhaust');
for (const k of [0, 0.3, 1]) { await page.evaluate((k) => { demo.plane.update({ doors: k, instant: true }, 0); cam([0.6, 1.25, 0.6], -1.15, 0.12, 4.6); draw(); }, k); await shot(`door-travel-${k}`); }
await page.evaluate(() => { demo.plane.update({ doors: 0, instant: true }, 0); });
const tilt = await page.evaluate(() => { demo.state.held = { arrowup: true }; for (let i = 0; i < 40; i++) demo.step(0.05); const v = JSON.parse(JSON.stringify(demo.plane.view)); demo.state.held = {}; for (let i = 0; i < 40; i++) demo.step(0.05); return { real: v.discTiltDeg.pitch, shown: v.shownTiltDeg.pitch, blade: v.bladeCyclicDeg }; });
check(`cyclic full forward: disc ${tilt.real} degrees (realistic), blades +-10 degrees`, Math.abs(tilt.real) === 3 && Math.abs(tilt.shown) === 3 && Math.abs(tilt.blade.lon) === 10, JSON.stringify(tilt));
await page.evaluate(() => { demo.state.night = true; Object.assign(demo.state.lights, { nav: true, beacon: true, strobe: true }); for (let t = 0; t < 40; t++) { demo.step(0.025); if (demo.plane.view.lit.strobeLeft) break; } cam([0, 1.5, 1], -2.35, 0.15, 13); demo.render(0); });
await shot('lights-night-front-left');
await page.evaluate(() => { cam([0, 1.5, 1], 0.0001, 0.12, 13); demo.render(0); }); await shot('lights-night-rear');

// ---- 7. Charcoal & Gold, day and night
await page.evaluate(() => { Object.assign(demo.state.lights, { nav: true, beacon: false, strobe: false }); demo.plane.setPreset('Charcoal & Gold'); });
if (await page.evaluate(() => demo.state.night)) { await page.locator('#scene').focus(); await page.keyboard.press('n'); }
await page.evaluate(() => { cam([0, 1.3, 0.6], -2.4, 0.22, 11.5); demo.render(0); });
const cg = await page.evaluate(() => { const c = demo.plane.livery.colors; return { pattern: demo.plane.livery.pattern, c: [c.base, c.primary, c.accent].map((x) => x.toString(16)) }; });
check("Charcoal & Gold: belly band, #2E3135 / #B9BEC4 / #C9A227", cg.pattern === 'belly-band' && cg.c.join() === '2e3135,b9bec4,c9a227', JSON.stringify(cg));
await shot('charcoal-gold-day');
await page.locator('#scene').focus(); await page.keyboard.press('n'); await page.evaluate(() => demo.render(0)); await shot('charcoal-gold-night');

// ---- 8. K / L: previous and next color set, colors only; Y schemes
await page.reload(); await page.waitForFunction(() => window.demo && demo.plane && demo.model === 'whorl');
await page.locator('#scene').focus();
await page.keyboard.press('y'); for (let i = 0; i < 5; i++) await page.keyboard.press('y');   // the sixth scheme: Charcoal & Gold
const before = await page.evaluate(() => ({ pattern: demo.plane.livery.pattern, colors: { ...demo.plane.livery.colors } }));
await page.keyboard.press('k'); const mid = await page.evaluate(() => ({ pattern: demo.plane.livery.pattern, colors: { ...demo.plane.livery.colors } }));
await page.keyboard.press('l'); const after = await page.evaluate(() => ({ pattern: demo.plane.livery.pattern, colors: { ...demo.plane.livery.colors } }));
check('K then L: back to the same colors; the pattern never changes', before.pattern === 'belly-band' && mid.pattern === before.pattern && after.pattern === before.pattern && JSON.stringify(after.colors) === JSON.stringify(before.colors) && JSON.stringify(mid.colors) !== JSON.stringify(before.colors), JSON.stringify({ before, mid, after }));

// ---- 9. copy / paste: clipboard allowed
await page.click('#copyScheme');
const copied = await page.evaluate(() => navigator.clipboard.readText());
check('Copy scheme puts the scheme text on the clipboard', copied === await page.evaluate(() => demo.scheme()), copied);
await page.evaluate((t) => navigator.clipboard.writeText(t), CG_TEXT.replace('belly-band', 'stripes').replace('#2E3135', '#112233'));
await page.click('#pasteScheme');
await page.waitForFunction(() => demo.plane.livery.colors.base === 0x112233);
check('Paste scheme applies pattern and colors from the clipboard', await page.evaluate(() => demo.plane.livery.pattern === 'stripes' && demo.plane.livery.registration === 'NWHORL'));
await page.evaluate((t) => navigator.clipboard.writeText(t), 'rgb(201, 162, 39)');
await page.click('[data-paste="accent"]');
await page.waitForFunction(() => demo.plane.livery.colors.accent === 0xc9a227);
check('Paste on a swatch takes rgb(...) text', true);
await page.fill('#hBase', '46 49 53'); await page.press('#hBase', 'Enter');
check('typing "46 49 53" in the base field sets #2E3135', await page.evaluate(() => demo.plane.livery.colors.base === 0x2e3135 && document.getElementById('hBase').value === '#2E3135'));
await page.fill('#hPrimary', 'gold'); await page.press('#hPrimary', 'Enter');
const bad = await page.evaluate(() => ({ primary: demo.plane.livery.colors.primary, cls: document.getElementById('hPrimary').className, note: document.getElementById('schemeNote').textContent }));
check('a bad color shows an inline error and changes nothing', /bad/.test(bad.cls) && /isn't a color/.test(bad.note) && bad.primary === 0xb9bec4, JSON.stringify(bad));
await page.click('#copyLink');
const link = await page.evaluate(() => navigator.clipboard.readText());
const sch = await page.evaluate(() => demo.scheme());
const p2 = await ctx.newPage(); await p2.goto(link); await p2.waitForFunction(() => window.demo && demo.plane);
check('Copy link reopens the exact look (model and scheme)', await p2.evaluate((s) => demo.model === 'whorl' && demo.scheme() === s, sch), link);
// a scheme from another model: colors apply, the rest is said plainly
await p2.evaluate(() => demo.setModel('bobbin'));
await p2.evaluate((t) => navigator.clipboard.writeText(t), CG_TEXT);
await p2.click('#pasteScheme');
await p2.waitForFunction(() => demo.plane.livery.colors.base === 0x2e3135);
const note = await p2.evaluate(() => document.getElementById('schemeNote').textContent);
check('pasting a Whorl scheme on Bobbin applies the colors and says what it could not', /no "belly-band" pattern/.test(note) && /no tail number/.test(note), note);
await p2.close();

// ---- 10. copy / paste with the clipboard refused: a selectable text box instead
const ctx2 = await browser.newContext({ viewport: { width: 1440, height: 760 } });
const q = await ctx2.newPage();
await q.addInitScript(() => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new DOMException('denied', 'NotAllowedError')), readText: () => Promise.reject(new DOMException('denied', 'NotAllowedError')) } }); });
await q.goto(url + '?model=whorl'); await q.waitForFunction(() => window.demo && demo.plane);
await q.click('#copyScheme');
const fb = await q.evaluate(() => { const b = document.getElementById('clipBox'); return { shown: !b.hidden, value: b.value, selected: b.selectionStart === 0 && b.selectionEnd === b.value.length, scheme: demo.scheme() }; });
check('copy refused: the scheme shows in a selected text box to copy by hand', fb.shown && fb.value === fb.scheme && fb.selected, JSON.stringify(fb));
await q.keyboard.press('Escape');
await q.click('#pasteScheme');
await q.fill('#clipBox', CG_TEXT); await q.press('#clipBox', 'Enter');
check('paste refused: paste into the text box, Enter applies it', await q.evaluate(() => demo.plane.livery.pattern === 'belly-band' && demo.plane.livery.colors.base === 0x2e3135));
await ctx2.close();

check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
console.log(`${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
