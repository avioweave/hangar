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
  fields.ringSpin = await page.evaluate(() => { demo.setView('rim'); press('3'); run(3); const sp = () => { const a = frame(); run(0.4); return diff(a, frame()); }; const on = sp(); press(' '); run(3); const off = sp(); press(' '); press('1'); return { on, off }; });
  fields.hover = await field('hover (H)', 'quarter', ['h'], 7);
  fields.legs = await field('legs (G)', 'underside', ['g'], 5);
  fields.trim = await field('trim (] ])', 'quarter', [']', ']', ']', ']', ']'], 4);
  fields.ramp = await page.evaluate(() => { press('['); press('['); press('['); press('['); press('['); press('h'); press('g'); run(9); demo.setView('underside'); run(0.2); const a = frame(); press('d'); run(7); return diff(a, frame()); });
  // clearance: the open ramp's tip on the ground (the saucer back on its legs for this), the pads on the ground
  const clear = await page.evaluate(() => {
    const V = demo.camera.position.constructor, g = demo.plane.levels.high.group;
    const minY = (o) => { o.updateWorldMatrix(true, true); const p = o.geometry.attributes.position; let m = Infinity; for (let i = 0; i < p.count; i++) m = Math.min(m, new V().fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).y); return m; };
    const pads = []; g.traverse((o) => { if (o.name === 'leg-pad') pads.push(+minY(o).toFixed(3)); });
    const r = { ramp: +minY(g.getObjectByName('ramp-extension')).toFixed(3), pads, rampView: demo.plane.view.ramp, hover: demo.plane.view.hover };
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
    const sig = []; for (let k = 1; k <= 7; k++) { press(String(k)); run(0.1); const f = []; for (let i = 0; i < 3; i++) { run(0.37); f.push(frame()); } sig.push(f); }
    const d = []; for (let a = 0; a < 7; a++) for (let b = a + 1; b < 7; b++) d.push(Math.min(...sig[a].map((f, i) => diff(f, sig[b][i])), Math.max(...sig[a].map((f, i) => diff(f, sig[b][i])))));
    return { minPair: Math.min(...d) };
  });
  check('each rim light pattern (1-6) and off (7) looks different from every other', pats.minPair > 150, JSON.stringify(pats));
  for (let k = 1; k <= 6; k++) {
    await page.evaluate((k) => { demo.setNight(true); demo.setView('quarter'); demo.orbit.el = 0.32; demo.setDistance(17); press(String(k)); run(0.6); }, k);
    await shot(`lights-${k}`);
  }
  await page.evaluate(() => { demo.setNight(false); press(' '); press('1'); });

  // ---- underside: legs, ramp, beam and the cow floating up in it
  const cow = await page.evaluate(() => { press('c'); run(0.1); const y0 = demo.cow.group.position.y; run(8); demo.setView('underside'); demo.render(0); return { y0, y1: demo.cow.group.position.y, shown: demo.cow.group.visible }; });
  check('C: the cow shows; in the beam she floats up gently', cow.shown && cow.y1 > cow.y0 + 1, JSON.stringify(cow));
  await shot('underside-legs-ramp-beam-cow');
  // set the cow back down (the return protocol): beam off
  const back = await page.evaluate(() => { press('b'); run(12); return demo.cow.group.position.y; });
  check('beam off: the cow is set back down on the ground', back < 0.02, String(back));

  // ---- crop circle: the beam sweeping over the ground lays it, J changes the pattern
  const crop = await page.evaluate(() => { press('b'); run(9); demo.setView('top'); demo.render(0); const c = demo.crop; return { visible: c.visible, prog: demo.sim.crop }; });
  await shot('crop-circle');
  check('the beam sweeping the ground lays the crop circle (a night in 8 s)', crop.visible && crop.prog >= 1, JSON.stringify(crop));
  await page.evaluate(() => { press('b'); press('c'); run(3); });

  // ---- flying with the arrows: it moves, and leans into its travel
  const fly = await page.evaluate(() => {
    demo.setView('quarter'); const p0 = demo.plane.group.position.clone();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true })); run(1.5); const tilt = demo.plane.view.body.tiltX;
    window.dispatchEvent(new KeyboardEvent('keyup', { key: 'ArrowUp', bubbles: true })); run(3);
    return { moved: p0.distanceTo(demo.plane.group.position), tilt };
  });
  check('↑ while hovering flies it forward and the hull leans into the travel', fly.moved > 3 && fly.tilt < -6, JSON.stringify(fly));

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
  check('U: the balloon disguise covers the saucer and floats it up, an instrument box dangling', balloon.d > 3000 && balloon.shown > 0.99 && balloon.lift >= 7, JSON.stringify(balloon));
  await page.evaluate(() => { press('u'); press('h'); run(10); demo.setView('quarter'); run(0.2); });

  // ---- camera: a paint change keeps zoom and pan; a model change reframes
  const cam = await page.evaluate(() => {
    demo.setDistance(21); demo.pan(0.05, -0.03); const snap = () => JSON.stringify([demo.orbit.dist, demo.orbit.az, demo.orbit.el, demo.target.toArray()].flat().map((x) => +x.toFixed(4)));
    const a = snap(); press('p'); press('w'); press('l'); press('y'); demo.render(0.1); const b = snap();
    return { same: a === b, a, b };
  });
  check('paint changes (P, W, L, Y) keep the camera exactly', cam.same, JSON.stringify(cam));
  // ---- pilot: the placeholder alien in the dome; Show pilot hides it
  const pilot = await page.evaluate(() => { demo.setView('console'); run(0.2); const a = frame(); document.getElementById('showPilot').click(); run(0.2); const d = diff(a, frame()); document.getElementById('showPilot').click(); run(0.2); return d; });
  check('Show pilot: the placeholder alien pilot shows at the glyph console and hides', pilot > 1500, String(pilot));
  await page.evaluate(() => { demo.setView('console'); run(0.2); });
  await shot('interior-console');
  // ---- 0.9.4: the pilot shows through the dome from the 3/4 view (live, the dome looked empty); then the Academy alien
  const domeInk = await page.evaluate(() => { demo.setView('quarter'); run(0.2); const a = frame(); demo.plane.setPilot(false); run(0.2); const d = diff(a, frame()); demo.plane.setPilot(true); run(0.2); return d; });
  check('3/4 view: the placeholder pilot shows through the dome', domeInk > 60, String(domeInk));
  const aboard = await page.evaluate(async () => {
    document.getElementById('academyPilot').click();
    for (let i = 0; i < 900 && !(demo.academy.holder && demo.plane.pilotObject === demo.academy.holder); i++) await new Promise((r) => setTimeout(r, 100));
    return { aboard: demo.plane.pilotObject === demo.academy.holder, lod: demo.academy.lod, error: demo.academy.error, box: document.getElementById('academyPilot').checked, clip: demo.academy.alien?.clipName };
  });
  check('Academy alien pilot: the vendored AvioWeave People alien (medium) loads and takes the pilot seat, playing sit', aboard.aboard && aboard.box && aboard.lod === 'medium' && aboard.clip === 'sit', JSON.stringify(aboard));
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
    demo.plane.setWalkers(demo.plane.walkers.map((w) => (w.id === 'you' ? { ...w, position: [0.6, 2.3, 0.4], yaw: 0, pitch: -10 } : w)));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true })); for (let i = 0; i < 150; i++) demo.step(1 / 30);
    window.dispatchEvent(new KeyboardEvent('keyup', { key: 'ArrowUp', bubbles: true })); demo.render(0); return demo.walker.position;
  });
  await shot('walk-to-console');
  check('↑ walks forward to the flight deck\'s pedestal (the pilot and console are up on the deck), which stops you', walked[2] < -0.3 && walked[2] > -0.8, JSON.stringify(walked));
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
