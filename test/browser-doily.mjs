// Browser test (0.9.0): Doily, the made-up flying saucer, in the demo. It opens from #doily with its keys and the
// made-up-fun note; nothing scrolls or covers the view; every state field changes the picture (hover, legs, ramp,
// beam, trim, ring spin, each light pattern, glyph text, cloak, cloak failure, entry heat, balloon disguise, the cow,
// the crop circle, the pilot, flying with the arrows); cloak at 1 leaves the saucer mostly invisible and a failure
// flickers; the ramp reaches the ground and the pads stand on it; the camera keeps its zoom and pan on a paint change;
// the blurry photo comes out; walking inside reaches the flight deck; the five LOD stages. 0.9.4: the pilot shows through
// the dome from the 3/4 view; the 'Academy alien pilot' box seats the vendored AvioWeave People alien, which rests on
// the seat, clears the console, deck and seat through its sit + idle loop, animates and runs its antenna springs; and
// unticking brings the placeholder back. Screenshots for a vision check.
//   node test/browser-doily.mjs <url> [shots dir]
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');

const url = process.argv[2] || 'http://127.0.0.1:18791/';
const out = process.argv[3] || 'test-shots/doily';
mkdirSync(out, { recursive: true });
let pass = 0, fail = 0;
const check = (name, ok, info = '') => { ok ? pass++ : fail++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info ? '  ' + info : ''}`); };
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];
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
  page.on('console', (m) => { if (m.type() === 'error' && !/avioweave-liveries|404 \(File not found\)|Failed to load resource/.test((m.location()?.url || '') + m.text())) errors.push(m.text()); });
  await page.addInitScript(() => { const t = setInterval(() => { if (window.demo) { window.demo.stop(); window.demo.start = () => {}; clearInterval(t); } }, 5); });
  await page.goto(url + '#doily');
  await page.waitForFunction(() => window.demo && demo.plane && demo.model === 'doily');
  const head = await page.evaluate(() => ({ model: demo.model, legend: document.querySelectorAll('#legend .row').length, bar: document.getElementById('barLo').textContent, row: !document.getElementById('flight').hidden,
    btn: document.getElementById('launchBtn').textContent, walk: !document.getElementById('walkBtn').hidden, photo: !document.getElementById('photoBtn').hidden, note: document.getElementById('modeNote').textContent, version: demo.version }));
  check(`${w}x${h}: Doily opens from #doily on the pad (Take off, Walk inside, Blurry photo), its keys, the SINK..FLOAT trim bar, the made-up-fun note`,
    head.model === 'doily' && head.legend >= 18 && head.bar === 'SINK' && head.row && head.btn === 'Take off' && head.walk && head.photo && /Made-up fun/.test(head.note), JSON.stringify(head));
  const l1 = await page.evaluate(layout), c1 = await page.evaluate(coverCheck);
  check(`${w}x${h}: nothing scrolls; nothing covers the 3D view`, l1.scroll <= 0 && c1.length === 0, JSON.stringify({ ...l1, covers: c1.slice(0, 4) }));
  if (w !== 1440) { await page.close(); continue; }

  await page.evaluate(() => {
    demo.setNight(false);
    window.frame = () => { demo.renderer.render(demo.scene, demo.camera); const gl = demo.renderer.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, px = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); return { W, H, px }; };
    window.diff = (a, b) => { let n = 0; for (let i = 0; i < a.px.length; i += 4 * 3) if (Math.abs(a.px[i] - b.px[i]) + Math.abs(a.px[i + 1] - b.px[i + 1]) + Math.abs(a.px[i + 2] - b.px[i + 2]) > 30) n++; return n; };
    window.count = (f, fn) => { let n = 0; for (let i = 0; i < f.px.length; i += 4) if (fn(f.px[i], f.px[i + 1], f.px[i + 2])) n++; return n; };
    // the saucer's own pixels: a frame with the saucer hidden is the background
    window.ink = () => { const a = frame(); demo.plane.group.visible = false; const b = frame(); demo.plane.group.visible = true; return diff(a, b); };
    window.press = (key, opts = {}) => { const o = { key, code: opts.code || '', shiftKey: !!opts.shift, bubbles: true }; window.dispatchEvent(new KeyboardEvent('keydown', o)); window.dispatchEvent(new KeyboardEvent('keyup', o)); };
    window.run = (s, dt = 0.1) => { for (let t = 0; t < s; t += dt) demo.step(dt); demo.render(0); };
  });
  const shot = (name) => page.locator('#scene').screenshot({ path: `${out}/${name}.png` });
  await page.evaluate(() => { demo.setView('quarter'); run(0.5); });
  await shot('quarter');
  const views = await page.evaluate(() => Object.fromEntries(demo.views.map((v) => { demo.setView(v); demo.render(0); return [v, ink()]; })));
  check('every camera view (Shift+1..6) shows the saucer', Object.values(views).every((n) => n > 1500), JSON.stringify(views));

  // ---- every state field changes the picture (key, settle, compare with before)
  const field = async (name, view, keys, secs = 5) => page.evaluate(([view, keys, secs]) => {
    demo.setView(view); run(0.2); const a = frame();
    for (const k of keys) press(...(Array.isArray(k) ? k : [k]));
    run(secs); return diff(a, frame());
  }, [view, keys, secs]);
  const fields = {};
  // ring spin first, on the pad (no bob) with every light steady (3): only the spinning rim changes between frames
  fields.ringSpin = await page.evaluate(() => { demo.setView('rim'); press('4'); run(3); const sp = () => { const a = frame(); run(0.4); return diff(a, frame()); }; const on = sp(); press(' '); run(3); const off = sp(); press(' '); press('1'); return { on, off }; });
  fields.hover = await field('hover (H)', 'quarter', ['h'], 7);
  fields.legs = await field('legs (G)', 'underside', ['g'], 5);
  fields.trim = await field('trim (] ])', 'quarter', [']', ']', ']', ']', ']'], 4);
  fields.ramp = await page.evaluate(() => { press('['); press('['); press('['); press('['); press('['); press('h'); press('g'); run(9); demo.setView('underside'); run(0.2); const a = frame(); press('d'); run(7); return diff(a, frame()); });
  // clearance: the open ramp's tip on the ground (the saucer back on its legs for this), the pads on the ground
  const clear = await page.evaluate(() => {
    const V = demo.camera.position.constructor, g = demo.plane.levels.high.group;
    const minY = (o, inst = null) => { o.updateWorldMatrix(true, true); const p = o.geometry.attributes.position, M = o.matrixWorld.clone(); if (inst) M.multiply(inst); let m = Infinity; for (let i = 0; i < p.count; i++) m = Math.min(m, new V().fromBufferAttribute(p, i).applyMatrix4(M).y); return m; };
    // (0.11.0: the three pads are one instanced mesh)
    const pm = g.getObjectByName('leg-pad'), pads = []; for (let i = 0; i < pm.count; i++) { const t = new demo.camera.matrixWorld.constructor(); pm.getMatrixAt(i, t); pads.push(+minY(pm, t).toFixed(3)); }
    const r = { ramp: +minY(g.getObjectByName('ramp-extension-flight')).toFixed(3), pads, rampView: demo.plane.view.ramp, hover: demo.plane.view.hover };
    return r;
  });
  await page.evaluate(() => { demo.setView('underside'); run(0.2); });
  await shot('underside-on-pad-legs-ramp');
  await page.evaluate(() => { press('h'); press('g'); run(9); });   // back up hovering, legs folded
  check('on the pad with the ramp down: the ramp tip and all three pads touch the ground (within 6 cm)', Math.abs(clear.ramp) < 0.06 && clear.pads.length === 3 && clear.pads.every((y) => Math.abs(y) < 0.01), JSON.stringify(clear));
  fields.beam = await field('beam (B)', 'underside', ['b'], 2);
  fields.glyphs = await field('glyph text (8)', 'rim', ['8'], 0.3);
  check('every state field changes the picture: hover, legs, trim, ramp, beam, glyph text',
    ['hover', 'legs', 'trim', 'ramp', 'beam', 'glyphs'].every((k) => fields[k] > 400), JSON.stringify(fields));
  check('ring spin: the rim moves between frames when spinning, much less when stopped', fields.ringSpin.on > fields.ringSpin.off * 3 && fields.ringSpin.on > 300, JSON.stringify(fields.ringSpin));
  // light patterns: each one looks different on the rim (pixels sampled at the same instants)
  const pats = await page.evaluate(() => {
    demo.setView('rim'); press(' '); run(2);   // (ring stopped so only the lights change)
    const keys = ['1', '2', '3', '4', '5', '6', '7', '9'], sig = []; for (const k of keys) { press(k); run(0.1); const f = []; for (let i = 0; i < 3; i++) { run(0.37); f.push(frame()); } sig.push(f); }
    const d = []; for (let a = 0; a < keys.length; a++) for (let b = a + 1; b < keys.length; b++) d.push(Math.min(...sig[a].map((f, i) => diff(f, sig[b][i])), Math.max(...sig[a].map((f, i) => diff(f, sig[b][i])))));
    return { minPair: Math.min(...d) };
  });
  check('each rim light mode (1 nav, 2-7 signals) and off (9) looks different from every other', pats.minPair > 150, JSON.stringify(pats));
  for (let k = 1; k <= 7; k++) {
    await page.evaluate((k) => { demo.setNight(true); demo.setView('quarter'); demo.orbit.el = 0.32; demo.setDistance(17); press(String(k)); run(0.6); }, k);
    await shot(`lights-${k}`);
  }
  await page.evaluate(() => { demo.setNight(false); press(' '); press('1'); });

  // ---- 0.11.0: nav lights from above at night: red on the pilot's left, green on the right, white at the back, while
  // the pods turn (real pixels, the frame split down the middle; the top view has the saucer's front up the screen)
  const nav = await page.evaluate(() => {
    if (demo.state.beam) press('b'); if (!demo.state.ringSpin) press(' ');
    demo.setNight(true); press('1'); demo.setView('top'); demo.setDistance(22); const out = [];
    for (let i = 0; i < 4; i++) {
      run(0.7); const f = frame(), W = f.W, H = f.H; let rl = 0, rr = 0, gl = 0, gr = 0, wb = 0, wt = 0;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const k = (y * W + x) * 4, r = f.px[k], g = f.px[k + 1], b = f.px[k + 2], left = x < W / 2, low = y < H / 2;   // (readPixels rows go bottom up)
        if (r > 170 && g < 110 && b < 110) left ? rl++ : rr++;
        if (g > 180 && r < 100 && b < 130) left ? gl++ : gr++;
        if (r > 235 && g > 230 && b > 215 && Math.abs(x - W / 2) < W * 0.12) low ? wb++ : wt++;
      }
      out.push({ rl, rr, gl, gr, wb, wt });
    }
    return out;
  });
  check('nav lights (1, the Sim default): red only on the pilot\'s left, green only on the right, white at the back, as the pods turn', nav.every((n) => n.rl > 8 && n.rr < n.rl * 0.1 && n.gr > 8 && n.gl < n.gr * 0.1 && n.wb > 3), JSON.stringify(nav));
  await shot('nav-lights-top-night');
  await page.evaluate(() => { demo.setView('quarter'); demo.orbit.el = 0.32; demo.setDistance(17); run(0.3); }); await shot('nav-lights-quarter-night');
  await page.evaluate(() => demo.setNight(false));

  // ---- gear wells: legs down, the open wells show dark round each leg; folded, doors shut flush over them (pixels at
  // each well's screen spot, seen from under the saucer)
  const wells = await page.evaluate(() => {
    const V = demo.camera.position.constructor, L = demo.plane.levels.high;
    const spots = () => { const out = []; L.saucer.updateMatrixWorld(true); for (const lg of L.parts.legs) { const p = lg.well.clone().applyMatrix4(L.saucer.matrixWorld).project(demo.camera); out.push(p); } return out; };
    // (debug color: the well insides drawn flat magenta, then count magenta round each well's spot)
    const wellMesh = L.group.getObjectByName('leg-well') || L.group.getObjectByName('merged-leg-well'), keep = wellMesh.material;
    const MB = new (Object.getPrototypeOf(demo.plane.levels.high.materials.lamp).constructor)({ color: 0xff00ff, side: 2 });
    const darkAround = (f) => { wellMesh.material = MB; const g2 = frame(); wellMesh.material = keep; return spots().map((p) => { const cx = (p.x * 0.5 + 0.5) * g2.W, cy = (p.y * 0.5 + 0.5) * g2.H; let d = 0; for (let y = -40; y <= 40; y++) for (let x = -40; x <= 40; x++) { const X = Math.round(cx + x), Y = Math.round(cy + y); if (X < 0 || Y < 0 || X >= g2.W || Y >= g2.H) continue; const k = (Y * g2.W + X) * 4; if (g2.px[k] > 200 && g2.px[k + 1] < 60 && g2.px[k + 2] > 200) d++; } return d; }); };
    const under = () => { const by = demo.plane.view.body.y, p = demo.plane.group.position; demo.target.set(p.x, by + 2.3, p.z); demo.orbit.dist = 10; demo.orbit.el = -0.38; demo.orbit.az = -2.6 - (demo.plane.view.yaw || 0) * Math.PI / 180; demo.placeCamera(); run(0.05); };
    // (hovering and up 4 m, so the camera from below stays above the ground)
    if (demo.plane.view.hover < 0.5) { press('h'); run(8); }
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageUp', bubbles: true })); run(2); window.dispatchEvent(new KeyboardEvent('keyup', { key: 'PageUp', bubbles: true }));
    const ext0 = demo.plane.view.gear.ext; if (ext0 < 0.5) { press('g'); run(8); }
    const extDown = demo.plane.view.gear.ext; under(); const down = darkAround(frame());
    press('g'); run(8); const extUp = demo.plane.view.gear.ext; under(); const up = darkAround(frame());
    window.underView = under;
    return { ext0, extDown, extUp, down, up, legs: demo.plane.view.legs, gear: demo.plane.view.gear };
  });
  await page.evaluate(() => window.underView()); await shot('below-legs-folded-doors-shut');
  check('gear (well insides in debug magenta, from below): folded, the shut doors hide the wells; down, each open well shows', wells.extUp < 0.01 && wells.extDown > 0.99 && wells.up.every((x) => x < 15) && wells.down.every((x) => x > 150), JSON.stringify(wells));
  await page.evaluate(() => { press('g'); run(2.2); window.underView(); });   // half way: doors open, legs starting
  await shot('underside-doors-open-legs-coming');
  await page.evaluate(() => { run(6); window.underView(); });
  await shot('below-legs-down-wells-open');
  await page.evaluate(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageDown', bubbles: true })); run(4); window.dispatchEvent(new KeyboardEvent('keyup', { key: 'PageDown', bubbles: true })); });
  // ---- the belly iris and the cow: she rises through it and is aboard (gone from outside), it shuts; the next beam
  // brings her back out and sets her down
    const cow = await page.evaluate(() => {
    const px = () => { demo.render(0); const f = frame(); return count(f, (r, g, b) => r > 225 && g > 222 && b > 210 && Math.abs(r - b) < 25); };
    press('c'); run(0.3); demo.setView('underside'); demo.cow.group.visible = true; demo.render(0);
    const iris0 = demo.plane.view.iris;
    const out = { iris0, ground: demo.sim.cow.phase };
    press('b'); run(2.4); out.irisOpening = +demo.plane.view.iris.toFixed(2); out.rising = demo.sim.cow.phase; out.y1 = +demo.cow.group.position.y.toFixed(2);
    run(8); out.aboard = demo.sim.cow.phase; out.visible = demo.cow.group.visible; run(2); out.irisShut = +demo.plane.view.iris.toFixed(2);
    return out;
  });
  check('beam (B) over the cow: the belly iris opens, she rises through it and is aboard (hidden outside), the iris shuts', cow.iris0 < 0.01 && cow.irisOpening > 0.9 && cow.y1 > 0.5 && cow.aboard === 'aboard' && !cow.visible && cow.irisShut < 0.02, JSON.stringify(cow));
  // pixels from under it: the iris shut (blades), open (a dark hole), the cow going in (clipped at the iris)
  const iris = await page.evaluate(() => {
    const L = demo.plane.levels.high, c = new demo.camera.position.constructor(0, demo.plane.view.body.y + 2.05, 0).add(demo.plane.group.position).project(demo.camera);
    const centerDark = (f) => { const cx = (c.x * 0.5 + 0.5) * f.W, cy = (c.y * 0.5 + 0.5) * f.H; let n = 0, d = 0; for (let y = -10; y <= 10; y++) for (let x = -10; x <= 10; x++) { const k = (Math.round(cy + y) * f.W + Math.round(cx + x)) * 4; n++; if (f.px[k] + f.px[k + 1] + f.px[k + 2] < 90) d++; } return d / n; };
    demo.setView('belly'); run(0.2); const shut = centerDark(frame());
    demo.plane.update({ hover: 1, legs: 1, iris: 1, lights: 'nav', instant: true }, 0); demo.renderer.render(demo.scene, demo.camera);
    const f = frame(); const open = centerDark(f);
    return { shut: +shut.toFixed(2), open: +open.toFixed(2) };
  });
  check('the iris from below: shut its blades show (light), open a dark round hole', iris.open > iris.shut + 0.4, JSON.stringify(iris));
  await page.evaluate(() => { demo.setView('belly'); run(0.3); });
  await shot('belly-iris-shut');
  const back = await page.evaluate(() => {
    const out = {}; press('b'); run(0.3); press('b'); run(2.5); out.lowering = demo.sim.cow.phase; out.irisOpen = +demo.plane.view.iris.toFixed(2);
    demo.setView('belly'); run(0.6); return out;
  });
  await shot('belly-iris-open-cow-coming-out');
  const home = await page.evaluate(() => { run(8); return { phase: demo.sim.cow.phase, y: demo.cow.group.position.y, visible: demo.cow.group.visible, iris: demo.plane.view.iris }; });
  check('the next beam brings her back out through the iris and sets her down; the iris shuts', back.lowering === 'lowering' && back.irisOpen > 0.9 && home.phase === 'ground' && home.y < 0.01 && home.visible && home.iris < 0.05, JSON.stringify({ back, home }));
  await page.evaluate(() => { demo.setView('underside'); run(0.1); });
  await shot('underside-cow-home');

  // ---- crop circles: the beam no longer lays them; the crop comb (J) does, with smooth swirled edges in standing crop
  const crop = await page.evaluate(() => {
    const before = demo.sim.crop; press('b'); run(4); const afterBeam = demo.sim.crop; press('b'); press('c'); run(1);
    press('j'); run(5.5); const mid = demo.sim.crop, comb = demo.plane.view.cropComb; demo.setView('top'); demo.setDistance(42); run(0.05);
    return { before, afterBeam, mid, comb };
  });
  await shot('crop-comb-laying');
  const crop2 = await page.evaluate(() => {
    run(9); const done = demo.sim.crop, comb = demo.plane.view.cropComb;
    // the pattern alone from straight above (saucer hidden): the flattened ring edge has in-between pixels (smooth)
    demo.setView('top'); demo.target.set(demo.crop.position.x, 0, demo.crop.position.z); demo.orbit.dist = 26; demo.placeCamera(); demo.plane.group.visible = false; demo.render(0);
    const f = frame(), lum = (k) => 0.3 * f.px[k] + 0.59 * f.px[k + 1] + 0.11 * f.px[k + 2];
    let flat = 0, stand = 0, soft = 0, n = 0; const hist = [];
    for (let i = 0; i < f.px.length; i += 4) { const l = lum(i); hist.push(l); }
    hist.sort((a, b) => a - b); const lo = hist[Math.floor(hist.length * 0.3)], hi = hist[Math.floor(hist.length * 0.995)];
    for (const l of hist) { n++; if (l >= hi - 12) flat++; else if (l <= lo + 12) stand++; else if (l > lo + 25 && l < hi - 25) soft++; }
    demo.plane.group.visible = true;
    return { done, comb, lo: Math.round(lo), hi: Math.round(hi), flat, soft, stand };
  });
  await page.evaluate(() => { demo.plane.group.visible = false; demo.render(0); });
  await shot('crop-circle-pattern-alone');
  await page.evaluate(() => { demo.plane.group.visible = true; demo.setView('top'); demo.setDistance(42); run(0.1); });
  await shot('crop-circle-done');
  check('crop: the beam lays nothing; the crop comb lays the pattern in one slow turn and stops', crop.afterBeam === 0 && crop.before === 0 && crop.mid > 0.2 && crop.mid < 0.9 && crop.comb > 0.9 && crop2.done >= 1 && crop2.comb < 0.05, JSON.stringify({ crop, crop2 }));
  check('crop pattern: pale flattened crop against darker standing crop, with soft in-between edge pixels (no stepped rings)', crop2.hi - crop2.lo > 60 && crop2.soft > crop2.flat * 0.15, JSON.stringify(crop2));

  // ---- flying with the arrows: it moves, and leans into its travel
  const fly = await page.evaluate(() => {
    demo.setView('quarter'); const p0 = demo.plane.group.position.clone();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true })); run(1.5); const tilt = demo.plane.view.body.tiltX;
    window.dispatchEvent(new KeyboardEvent('keyup', { key: 'ArrowUp', bubbles: true })); run(3);
    return { moved: p0.distanceTo(demo.plane.group.position), tilt };
  });
  check('↑ while hovering flies it forward and the hull leans into the travel', fly.moved > 3 && fly.tilt < -6, JSON.stringify(fly));
  // 0.11.0: pitch, roll, yaw, up / down; the thrusters fire on the side away from the push (pixels at each nozzle)
  const thr = await page.evaluate(() => {
    demo.setNight(true); demo.setView('quarter'); demo.setDistance(24); run(1);
    const L = demo.plane.levels.high, T = L.parts.thrusters, V = demo.camera.position.constructor;
    // (the mean brightness just under each nozzle, where its plume is)
    const glow = (f) => T.base.map((b) => { const p = b.at.clone().add(new V(0, -0.5, 0)).applyMatrix4(L.saucer.matrixWorld).project(demo.camera), cx = (p.x * 0.5 + 0.5) * f.W, cy = (p.y * 0.5 + 0.5) * f.H; let n = 0, s2 = 0; for (let y = -8; y <= 8; y++) for (let x = -8; x <= 8; x++) { const X = Math.round(cx + x), Y = Math.round(cy + y); if (X < 0 || Y < 0 || X >= f.W || Y >= f.H) continue; const k = (Y * f.W + X) * 4; s2 += f.px[k] + f.px[k + 1] + f.px[k + 2]; n++; } return n ? Math.round(s2 / n) : 0; });
    const hold = (k, on) => window.dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { key: k, bubbles: true }));
    const y0 = demo.plane.view.yaw; hold('ArrowUp', true); run(1.5); const lv = demo.plane.view.thrusters.slice();
    const g = glow(frame());
    hold('x', true); run(2); const bank = demo.plane.view.attitude.roll, yaw = demo.plane.view.yaw; hold('x', false); hold('ArrowUp', false);
    hold('PageUp', true); run(2); const alt = demo.plane.view.altitude; hold('PageUp', false); hold('PageDown', true); run(2.5); const alt2 = demo.plane.view.altitude; hold('PageDown', false);
    hold('ArrowRight', true); run(1.5); const rollTilt = demo.plane.view.body.tiltZ; hold('ArrowRight', false); run(3);
    const back = [], front = []; T.base.forEach((b, i) => (b.out.z > 0.3 ? back : b.out.z < -0.3 ? front : []).push(i));
    demo.setNight(false);
    return { backLevel: Math.min(...back.map((i) => lv[i])), frontLevel: Math.max(...front.map((i) => lv[i])), backPx: back.map((i) => g[i]), frontPx: front.map((i) => g[i]), bank: +bank.toFixed(1), yawTurned: +(yaw - y0).toFixed(0), alt: +alt.toFixed(1), alt2: +alt2.toFixed(1), rollTilt: +rollTilt.toFixed(1) };
  });
  check('flying: ↑ ahead fires the back thrusters, not the front; Z X turn and it banks into the turn; PgUp / PgDn up and down; → rolls right', thr.backLevel > 0.3 && thr.frontLevel < 0.15 && thr.bank > 5 && thr.yawTurned > 40 && thr.alt > 3 && thr.alt2 < thr.alt - 2 && thr.rollTilt < -4, JSON.stringify(thr));
  await page.evaluate(() => { demo.setNight(true); const hold = (k, on) => window.dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { key: k, bubbles: true })); hold('ArrowUp', true); hold('x', true); run(1.6); demo.setView('quarter'); demo.setDistance(22); run(0.05); });
  await shot('flying-banked-turn-thrusters-night');
  await page.evaluate(() => { const hold = (k, on) => window.dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { key: k, bubbles: true })); hold('ArrowUp', false); hold('x', false); run(4); demo.setNight(false); demo.setView('belly'); run(0.2); });
  await shot('belly-hover-ring-emitter');

  // ---- cloak: at 1 mostly invisible; a failure flickers
  const cloak = await page.evaluate(() => {
    demo.setView('quarter'); run(0.2); const before = ink(); press('q'); run(5); const after = ink();
    press('q', { shift: true }); const seen = []; for (let i = 0; i < 24; i++) { run(0.05, 0.05); seen.push(ink()); }
    return { before, after, ratio: after / before, flickerMin: Math.min(...seen), flickerMax: Math.max(...seen) };
  });
  check('Q: cloak at 1 leaves the saucer mostly invisible (under 25 % of its pixels)', cloak.ratio < 0.25, JSON.stringify(cloak));
  check('⇧Q: cloak failure flickers between hidden and showing', cloak.flickerMax > cloak.flickerMin * 1.6 && cloak.flickerMax > cloak.after * 1.5, JSON.stringify(cloak));
  await page.evaluate(() => { for (let i = 0; i < 60; i++) { demo.step(0.05); if (demo.plane.view.glitch > 0.5) break; } demo.render(0); });
  await shot('cloak-failure');
  await page.evaluate(() => { press('q'); run(5); });

  // ---- entry heat and the balloon disguise
  const heat = await page.evaluate(() => { demo.setNight(true); demo.setView('quarter'); run(0.2); const hot = (r, g, b) => r > 170 && r > b + 50 && g > 60; const a = count(frame(), hot); press('a'); run(4); const b = count(frame(), hot); return { a, b }; });
  await shot('entry-heat');
  check('A: entry heat lights a glowing front and a plasma trail (orange pixels)', heat.b > heat.a + 1500, JSON.stringify(heat));
  const balloon = await page.evaluate(() => { press('a'); run(3); demo.setNight(false); demo.setView('quarter'); demo.setDistance(42); run(0.2); const a = frame(); press('u'); run(6); return { d: diff(a, frame()), shown: demo.plane.view.disguiseAmount, lift: demo.plane.view.body.lift }; });
  await shot('balloon-disguise');
  check('U: the balloon disguise covers the saucer and floats it up', balloon.d > 3000 && balloon.shown > 0.99 && balloon.lift >= 7, JSON.stringify(balloon));
  // 0.11.0: what it is made of in pixels: pale translucent latex (the sky shows through), a small orange parachute, a
  // small white box at the bottom of the long string
  const bal = await page.evaluate(() => {
    const g = demo.plane.levels.high.group, V = demo.camera.position.constructor, env = g.getObjectByName('balloon');
    const pale = count(frame(), (r, g2, b) => r > 200 && g2 > 195 && b > 180 && Math.abs(r - b) < 45);
    const m = env.material, op = m.opacity; m.opacity = 1; const solid = frame(); m.opacity = op; const see = diff(solid, frame());
    // close on the parachute and on the box
    const at = (n) => g.getObjectByName(n).getWorldPosition(new V());
    const look = (p, d) => { demo.target.copy(p); demo.orbit.dist = d; demo.orbit.el = 0.1; demo.placeCamera(); demo.render(0); };
    look(at('balloon-parachute'), 4); const orange = count(frame(), (r, g2, b) => r > 200 && g2 > 70 && g2 < 150 && b < 80);
    look(at('radiosonde'), 2.2); const white = count(frame(), (r, g2, b) => r > 215 && g2 > 215 && b > 205);
    return { pale, see, orange, white, opacity: op };
  });
  await page.evaluate(() => { const V = demo.camera.position.constructor; demo.target.copy(demo.plane.levels.high.group.getObjectByName('radiosonde').getWorldPosition(new V())); demo.orbit.dist = 2.2; demo.placeCamera(); demo.render(0); });
  await shot('balloon-radiosonde-close');
  await page.evaluate(() => { const V = demo.camera.position.constructor; demo.target.copy(demo.plane.levels.high.group.getObjectByName('balloon-parachute').getWorldPosition(new V())).add(new V(0, 2, 0)); demo.orbit.dist = 9; demo.placeCamera(); demo.render(0); });
  await shot('balloon-parachute-string');
  check('balloon: pale translucent latex (see-through), an orange parachute, a white radiosonde box', bal.pale > 3000 && bal.see > 500 && bal.orange > 300 && bal.white > 300 && bal.opacity < 0.7, JSON.stringify(bal));
  await page.evaluate(() => { press('u'); press('h'); run(10); demo.setView('quarter'); run(0.2); });

  // ---- camera: a paint change keeps zoom and pan; a model change reframes
  const cam = await page.evaluate(() => {
    demo.setDistance(21); demo.pan(0.05, -0.03); const snap = () => JSON.stringify([demo.orbit.dist, demo.orbit.az, demo.orbit.el, demo.target.toArray()].flat().map((x) => +x.toFixed(4)));
    const a = snap(); press('p'); press('w'); press('l'); press('y'); demo.render(0.1); const b = snap();
    return { same: a === b, a, b };
  });
  check('paint changes (P, W, L, Y) keep the camera exactly', cam.same, JSON.stringify(cam));
  // 0.11.0: the surface detail close up: the fuel filler with its glyph label, vents, access panels, titanium and brushed
  // finishes, rivets (the filler from close by, day light)
  const fit = await page.evaluate(() => {
    const g = demo.plane.levels.high.group, V = demo.camera.position.constructor, lab = g.getObjectByName('filler-label');
    lab.updateWorldMatrix(true, false); const p = new V().setFromMatrixPosition(lab.matrixWorld);
    demo.target.copy(p); demo.orbit.dist = 2.2; demo.orbit.el = 0.75; demo.orbit.az = Math.atan2(p.x, p.z); demo.placeCamera(); demo.render(0);
    const f = frame(), orange = count(f, (r, g2, b) => r > 190 && g2 > 110 && g2 < 190 && b < 90);
    return { orange, names: ['rivets', 'access-panel', 'brushed-band', 'anodized-ring', 'underside-lights'].filter((n) => !g.getObjectByName(n) && !g.getObjectByName('merged-' + n)) };
  });
  await shot('fuel-filler-glyph-label-close');
  check('surface detail: the fuel filler wears its glyph label (orange glyph pixels); rivets, panels, vents, finishes and the amber underside lights are built', fit.orange > 150 && fit.names.length === 0, JSON.stringify(fit));
  await page.evaluate(() => { demo.setView('rim'); demo.setDistance(6); demo.orbit.el = 0.45; demo.placeCamera(); run(0.1); });
  await shot('surface-finishes-vents-panels');
  const help = await page.evaluate(() => [...document.querySelectorAll('#grp-flight .row')].map((r) => r.textContent.replace(/\s+/g, ' ').trim()));
  check('the key help shows the flying keys: pitch and roll, yaw, up / down', help.some((t) => /Pitch, roll/.test(t)) && help.some((t) => /Yaw/.test(t)) && help.some((t) => /PgUp.*Up \/ down/.test(t)), JSON.stringify(help));
  // ---- pilot: the placeholder alien in the dome; Show pilot hides it
  const pilot = await page.evaluate(() => { demo.setView('console'); run(0.2); const a = frame(); document.getElementById('showPilot').click(); run(0.2); const d = diff(a, frame()); document.getElementById('showPilot').click(); run(0.2); return d; });
  check('Show pilot: the placeholder alien pilot shows at the glyph console and hides', pilot > 1500, String(pilot));
  await page.evaluate(() => { demo.setView('console'); run(0.2); });
  await shot('interior-console');
  // ---- 0.9.4: the pilot shows through the dome from the 3/4 view (live, the dome looked empty); then the Academy alien
  const domeInk = await page.evaluate(() => { demo.setView('quarter'); run(0.2); const a = frame(); demo.plane.setPilot(false); run(0.2); const d = diff(a, frame()); demo.plane.setPilot(true); run(0.2); return d; });
  check('3/4 view: the placeholder pilot shows through the dome', domeInk > 60, String(domeInk));
  const aboard = await page.evaluate(async () => {
    // (0.11.0) the Academy alien is the default pilot: it loads with Doily, one copy per built level
    for (let i = 0; i < 900 && !(demo.academy.holder && demo.plane.pilotObject === demo.academy.holder); i++) await new Promise((r) => setTimeout(r, 100));
    return { aboard: demo.plane.pilotObject === demo.academy.holder, lod: demo.academy.lod, error: demo.academy.error, box: document.getElementById('academyPilot').checked, clip: demo.academy.alien?.clipName,
      levels: Object.fromEntries(Object.entries(demo.plane.pilotObjects).map(([k, v]) => [k, v?.name || null])) };
  });
  check('Academy alien pilot (the default): AvioWeave People 0.1.1, medium on high, low on medium and low, playing sit', aboard.aboard && aboard.box && aboard.lod === 'medium' && aboard.clip === 'sit' && /medium$/.test(aboard.levels.high) && /low$/.test(aboard.levels.medium) && /low$/.test(aboard.levels.low), JSON.stringify(aboard));
  if (aboard.aboard) {
    const alienInk = await page.evaluate(() => { demo.setView('quarter'); run(1); const a = frame(); demo.plane.setPilot(false); run(0.1); const d = diff(a, frame()); demo.plane.setPilot(true); run(0.1); return d; });
    check('3/4 view: the Academy alien\'s head and antennae show through the dome', alienInk > 60, String(alienInk));
    await shot('alien-quarter');
    // the sit pose rests on the pilot seat and clears the console, deck and seat through the sit + idle loop
    const fit = await page.evaluate(async () => {
      const S = await import(new URL('src/models/doily/shape.js', location.href).href), V = demo.camera.position.constructor;
      const a = demo.academy.alien, saucer = demo.plane.levels.high.saucer, P = S.PILOT_SEAT, seat = S.SEATS[0].at, top = seat[1];
      const r = { samples: 0, points: 0, console: 0, deck: 0, cushion: 0, back: 0, low: Infinity, hipLow: Infinity, headTop: -Infinity, head: [] };
      const v = new V(), inv = saucer.matrixWorld.clone();
      for (let k = 0; k < 8; k++) {
        run(0.5); saucer.updateMatrixWorld(true); inv.copy(saucer.matrixWorld).invert(); r.samples++;
        for (const m of a.meshes) {
          const p = m.geometry.attributes.position;
          for (let i = 0; i < p.count; i += 2) {
            v.fromBufferAttribute(p, i); if (m.isSkinnedMesh) m.applyBoneTransform(i, v); v.applyMatrix4(m.matrixWorld).applyMatrix4(inv); r.points++;
            const x = v.x - seat[0], y = v.y - top, z = v.z - seat[2];
            if (S.inConsole(v.x, v.y, v.z)) r.console++;
            if (v.y < S.DECK.y - 0.005) r.deck++;
            const onSeat = Math.abs(x) < P.w / 2 && z > P.front && z < P.rear;
            if (onSeat && y < -0.03 && v.y > S.DECK.y) r.cushion++;
            if (Math.abs(x) < P.w * 0.45 && z > P.rear + 0.005 && z < P.rear + 0.07 && y > -0.02 && y < P.back) r.back++;
            r.low = Math.min(r.low, y); r.headTop = Math.max(r.headTop, y);
            if (onSeat) r.hipLow = Math.min(r.hipLow, y);
          }
        }
        r.head.push(a.bones.head.getWorldPosition(new V()).applyMatrix4(inv).toArray());   // (in the saucer's frame: it may be hovering)
      }
      const h = r.head, moved = Math.max(...h.map((q) => Math.hypot(q[0] - h[0][0], q[1] - h[0][1], q[2] - h[0][2])));
      a.boing(1); run(0.1); const lag = Math.max(...a.tipStats().map((t) => t.lag));
      return { ...r, head: undefined, headMoved: +moved.toFixed(4), springLag: +lag.toFixed(4), low: +r.low.toFixed(3), hipLow: +r.hipLow.toFixed(3), headTop: +r.headTop.toFixed(3) };
    });
    console.log('alien fit', JSON.stringify(fit));
    check('Academy alien sit pose: rests on the seat (hips within 3 cm of the cushion top), nothing in the console, deck or backrest over the loop',
      fit.console === 0 && fit.deck === 0 && fit.cushion === 0 && fit.back === 0 && Math.abs(fit.hipLow) <= 0.03, JSON.stringify(fit));
    check('Academy alien animates: sit + idle moves the head; the antenna springs run (a boing lags the tips)', fit.headMoved > 0.001 && fit.springLag > 0.005, JSON.stringify({ headMoved: fit.headMoved, springLag: fit.springLag }));
    // 0.11.0: the pilot shows on Doily's medium and low levels too (the low-detail alien), hidden at far and dot
    const lv = await page.evaluate(() => {
      const out = {};
      for (const l of ['high', 'medium', 'low']) { demo.plane.setLevel(l); demo.setView('dome'); demo.setDistance(16); run(0.3); const a = frame(); demo.plane.setPilot(false); run(0.05); out[l] = diff(a, frame()); demo.plane.setPilot(true); run(0.05); }
      demo.plane.setLevel('far'); run(0.05); out.farHidden = !demo.plane.pilotObjects.low.visible; demo.plane.setLevel('auto'); run(0.1);
      return out;
    });
    check('the Academy alien shows through the dome on high, medium and low; hidden at far', lv.high > 60 && lv.medium > 60 && lv.low > 60 && lv.farHidden, JSON.stringify(lv));
    for (const l of ['medium', 'low']) { await page.evaluate((l) => { demo.plane.setLevel(l); demo.setView('dome'); demo.setDistance(16); run(0.3); }, l); await shot(`alien-dome-${l}-level`); }
    await page.evaluate(() => { demo.plane.setLevel('auto'); run(0.1); });
    await page.evaluate(() => { demo.setView('dome'); run(0.5); }); await shot('alien-closeup');
    await page.evaluate(() => { demo.setView('console'); run(0.5); }); await shot('alien-console');
    const back = await page.evaluate(async () => { document.getElementById('academyPilot').click(); for (let i = 0; i < 50 && demo.plane.pilotObject; i++) await new Promise((r) => setTimeout(r, 50)); return { placeholder: !demo.plane.pilotObject && !!demo.plane.levels.high.pilotFigure?.visible }; });
    check('unticked: the placeholder pilot is back', back.placeholder, JSON.stringify(back));
  }
  // ---- blurry photo
  const photo = await page.evaluate(() => { demo.setView('quarter'); run(0.2); document.getElementById('photoBtn').click(); const img = document.getElementById('photoImg'); return { box: !document.getElementById('photoBox').hidden, src: img.src.slice(0, 23), len: img.src.length }; });
  await page.screenshot({ path: `${out}/blurry-photo-page.png` });
  check('Blurry photo: an out-of-focus snapshot comes out as an image', photo.box && photo.src.startsWith('data:image/jpeg;base64') && photo.len > 5000, JSON.stringify({ ...photo, len: photo.len }));
  await page.evaluate(() => document.getElementById('photoClose').click());
  // ---- walk inside: board, reach the console, sit in the pilot seat's neighbor
  await page.locator('#scene').focus();
  await page.click('#walkBtn');
  const inside = await page.evaluate(() => { demo.render(0); const w = demo.walker; return { walking: demo.walking, level: demo.plane.level, w }; });
  check('Walk inside: walk mode at high detail, standing in the cabin', inside.walking && inside.level === 'high' && inside.w && inside.w.position[1] > 2.2, JSON.stringify(inside));
  const walked = await page.evaluate(() => {
    demo.plane.setWalkers(demo.plane.walkers.map((w) => (w.id === 'you' ? { ...w, position: [0.3, 2.3, -2.55], yaw: 180, pitch: -10 } : w)));   // (0.12.0: from the front toward the wide pedestal)
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true })); for (let i = 0; i < 150; i++) demo.step(1 / 30);
    window.dispatchEvent(new KeyboardEvent('keyup', { key: 'ArrowUp', bubbles: true })); demo.render(0); return demo.walker.position;
  });
  await shot('walk-to-console');
  check('↑ walks forward to the flight deck\'s pedestal (the pilot and console are up on the deck), which stops you', walked[2] < -1.45 && walked[2] > -2.6, JSON.stringify(walked));
  await page.click('#walkBtn');
  // ---- LOD stages
  await page.locator('#scene').focus();
  const seenLod = [];
  for (let i = 0; i < 6; i++) { await page.keyboard.press('v'); seenLod.push(await page.evaluate(() => { demo.render(0); return demo.plane.level; })); }
  check('V steps through every stage', ['high', 'medium', 'low', 'far', 'dot'].every((s) => seenLod.includes(s)), JSON.stringify(seenLod));
  const stats = await page.evaluate(() => demo.plane.lodStats());
  console.log('lod', JSON.stringify(Object.fromEntries(Object.entries(stats).map(([k, v]) => [k, [v.triangles, v.drawCalls, v.distance]]))));
  await page.close();
}
check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
