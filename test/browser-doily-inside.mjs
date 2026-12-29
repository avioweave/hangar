// Browser test (0.12.0): Doily's inside in the demo. Walk inside (the rooms are built only then), every room and the
// decor, the engine room, the cow in the stall, portholes you see out of (the wall drawn magenta), the cabin lights,
// the cabin radio (nothing loads on page load; switched on inside it fetches radio.json, silent without a pack), and
// out again (hidden). Screenshots of each into <shots>.
//   NODE_PATH=/path/to/node_modules node test/browser-doily-inside.mjs <url> <shots> [radio pack url]
// With a radio pack url (a dev path to Lewis's pack, served elsewhere; it is not in the repo until he approves it by
// ear) it also checks that the radio plays: one track fetched, no held-back clip ever requested.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const [url, out, radioUrl] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 700 } });
page.setDefaultTimeout(300000);
const errors = [], fetched = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load resource|liveries/.test(m.text())) errors.push(m.text()); });
page.on('request', (r) => { if (/radio\.json|\.m4a/.test(r.url())) fetched.push(r.url()); });
await page.addInitScript(() => { const t = setInterval(() => { if (window.demo) { window.demo.stop(); window.demo.start = () => {}; clearInterval(t); } }, 5); });
await page.goto(url + '#doily');
await page.waitForFunction(() => window.demo && demo.plane && demo.model === 'doily', null, { timeout: 120000 });
await page.evaluate(() => {
  window.frame = () => { demo.renderer.render(demo.scene, demo.camera); const gl = demo.renderer.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, px = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); return { W, H, px }; };
  window.count = (f, fn) => { let n = 0; for (let i = 0; i < f.px.length; i += 4) if (fn(f.px[i], f.px[i + 1], f.px[i + 2])) n++; return n; };
  window.press = (key, opts = {}) => { const o = { key, code: opts.code || '', shiftKey: !!opts.shift, bubbles: true }; window.dispatchEvent(new KeyboardEvent('keydown', o)); window.dispatchEvent(new KeyboardEvent('keyup', o)); };
  window.run = (s, dt = 0.1) => { for (let t = 0; t < s; t += dt) demo.step(dt); demo.render(0); };
  window.place = (x, y, z, yaw, pitch = 0) => { demo.plane.setWalkers(demo.plane.walkers.map((w) => (w.id === demo.me().id ? { ...w, position: [x, y, z], yaw, pitch, seat: null } : w))); demo.walkCamera(); demo.render(0); };
});
const results = {};
const check = (name, ok, info) => { results[name] = { ok: !!ok, info }; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}  ${typeof info === 'string' ? info : JSON.stringify(info)}`); };
const shot = async (n) => { await page.screenshot({ path: `${out}/${n}.png` }); };
await page.evaluate(() => run(1));
// outside counts (no interior built), radio loads nothing
const outside = await page.evaluate(() => { demo.render(0); return { interior: !!demo.plane.interior, calls: demo.renderer.info.render.calls, tris: demo.renderer.info.render.triangles }; });
check('outside: the inside is not built', !outside.interior, outside);
check('page load: the radio fetched nothing', fetched.length === 0, fetched);
// airstair down, outside views
await page.evaluate(() => { press('d'); run(6); demo.setNight(false); demo.setView('quarter'); demo.orbit.az = 0.9; demo.orbit.el = 0.08; demo.setDistance(16); demo.placeCamera?.(); run(0.1); });
await shot('01-airstair-open-outside');
await page.evaluate(() => { const V = demo.camera.position.constructor; demo.target.set(0.2, 1.1, 2.1); demo.orbit.az = 0.25; demo.orbit.el = 0.02; demo.orbit.dist = 7; demo.placeCamera(); demo.render(0); });
await shot('02-airstair-side-handrails');
await page.evaluate(() => { demo.target.set(0, 4.0, 0); demo.orbit.az = 2.2; demo.orbit.el = 0.18; demo.orbit.dist = 12; demo.placeCamera(); demo.render(0); });
await shot('03-portholes-outside-mirrors');
// walk inside (forces high; builds the inside)
const inside = await page.evaluate(() => { press('d'); run(6); press('i'); run(0.3); return { walk: demo.state.walk, interior: !!demo.plane.interior, shown: demo.plane.view.inside }; });
check('walking inside builds and shows the rooms', inside.walk && inside.interior && inside.shown, inside);
const views = {
  '04-boarding-days-sign': [2.4, 2.3, 1.4, 120, 8], '05-viewing-seats-portholes': [1.6, 2.3, 0.2, 70, -2], '06-galley-fridge-lunch': [-1.35, 2.3, -1.45, 312, -12],
  '07-sleeping-bunks': [-1.9, 2.3, -0.45, 282, -8], '08-bovine-stall': [-1.4, 2.3, 0.75, 235, -18], '09-storage-broom-complaints': [0.3, 2.3, 2.1, 180, -15],
  '10-souvenir-wall': [-0.25, 2.3, -2.3, 352, -6], '11-lectern-binder': [0.55, 2.3, -2.05, 18, -35], '12-engine-room-door-sticker': [0, 2.3, -2.6, 180, -6],
  '13-engine-room-inside': [0, 2.3, -1.25, 180, -38], '13b-check-engine-light': [0.2, 2.3, -0.85, 300, -10], '14-spiral-stair': [-2.2, 2.3, 0.6, 110, 12], '15-deck-rails-pilot-dice': [0.7, 4.33, -0.2, 300, -20],
  '16-ceiling-lights': [2.0, 2.3, 1.0, 100, 50], '17-artifacts-shelf': [2.3, 2.3, 0.9, 119, 12], '18-lost-found-shredder': [-0.9, 2.3, 2.15, 200, -18],
};
for (const [n, [x, y, z, yaw, pitch]] of Object.entries(views)) {
  if (n === '13-engine-room-inside') await page.evaluate(() => { if (!demo.state.engineDoor) press('E', { shift: true }); run(1.5); });
  await page.evaluate(([x, y, z, yaw, pitch]) => place(x, y, z, yaw, pitch), [x, y, z, yaw, pitch]);
  await shot(n);
}
const innerStats = await page.evaluate(() => { place(1.0, 2.3, 1.2, 0, 0); return { calls: demo.renderer.info.render.calls, tris: demo.renderer.info.render.triangles }; });
// portholes: from inside you see out (magenta sky through a window), from outside you can't see in
const see = await page.evaluate(() => {
  // the wall drawn flat magenta: through each porthole's middle there is no magenta (you see out); from outside the
  // mirror where a porthole is reads dark (you can't see in)
  const L = demo.plane.levels.high, sh = L.parts.insideShell, keep = new Map(), V = demo.camera.position.constructor;
  place(1.6, 2.3, 0.2, 70, -2);
  for (const c of sh.children) if (c.isMesh && /cabin-wall/.test(c.name)) { keep.set(c, c.material); c.material = new c.material.constructor({ color: 0xff00ff, side: 2 }); }
  const f = frame(); let holes = 0, seen = 0, wallPx = count(f, (r, g, b) => r > 200 && g < 60 && b > 200);
  for (const az of [46, 70, 94]) {   // portholes ahead (az from rooms.PORTHOLES: 7.5 + 15k, unblocked ones)
    const a = (Math.round((az - 7.5) / 15) * 15 + 7.5) * Math.PI / 180, p = L.saucer.localToWorld(new V(3.6 * Math.sin(a), 3.55, -3.6 * Math.cos(a))).project(demo.camera);
    if (Math.abs(p.x) > 0.95 || Math.abs(p.y) > 0.95 || p.z > 1) continue; seen++;
    const cx = Math.round((p.x * 0.5 + 0.5) * f.W), cy = Math.round((p.y * 0.5 + 0.5) * f.H); let mag = 0;
    for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) { const k = ((cy + y) * f.W + cx + x) * 4; if (f.px[k] > 200 && f.px[k + 1] < 60 && f.px[k + 2] > 200) mag++; }
    if (mag === 0) holes++;
  }
  for (const [c, m] of keep) c.material = m;
  return { wallPx, seen, holes };
});
check('portholes: from inside you see out (no wall in the porthole middles, the wall drawn magenta)', see.wallPx > 5000 && see.seen >= 2 && see.holes === see.seen, see);
// cabin lights switch changes the picture
const lights = await page.evaluate(() => {
  place(1.0, 2.3, 1.2, 270, 10); const a = frame(); press('I', { shift: true }); run(0.2); place(1.0, 2.3, 1.2, 270, 10); const b = frame();
  let d = 0; for (let i = 0; i < a.px.length; i += 4) d += Math.abs(a.px[i] - b.px[i]); press('I', { shift: true }); run(0.2);
  return { diff: Math.round(d / (a.px.length / 4)), lightsNow: demo.plane.view.cabinLights };
});
check('cabin lights (⇧I) visibly dim the cabin', lights.diff > 5 && lights.lightsNow === true, lights);
// the cow aboard ends up in the stall
const cow = await page.evaluate(() => {
  press('i'); run(0.2); press('c'); press('h'); run(8); press('b'); run(14);
  const phase = demo.sim.cow.phase; press('i'); run(0.3);
  place(-1.4, 2.3, 0.75, 235, -18); const m = demo.plane.cowStallMount; const vis = !!(m?.userData.cow?.group.visible);
  return { phase, vis };
});
await shot('19-cow-in-stall');
check('the beamed-up cow waits in the bovine research stall', cow.phase === 'aboard' && cow.vis, cow);
// radio: switching it on with no pack fetches only radio.json (404), stays silent
const r = await page.evaluate(async () => { press('T', { shift: true }); await new Promise((res) => setTimeout(res, 1500)); demo.render(0); return demo.radio.status(); });
check('radio on inside: silent placeholder, nothing but radio.json requested', r.on && r.silent && fetched.every((u) => /radio\.json$/.test(u)), { status: { on: r.on, silent: r.silent, name: r.name }, fetched });
await page.evaluate(() => place(-1.15, 2.3, -1.5, 324, -25)); await shot('20-radio-dial');
// out again: the inside hides
const out2 = await page.evaluate(() => { press('i'); run(0.3); demo.render(0); return { shown: demo.plane.view.inside, radio: demo.radio.status().on, calls: demo.renderer.info.render.calls }; });
check('walking out hides the inside and stops the radio', !out2.shown && !out2.radio, out2);
check('no page errors', errors.length === 0, errors.slice(0, 5));
// optional: Lewis's pack from a dev path
if (radioUrl) {
  const p2 = await browser.newPage({ viewport: { width: 1280, height: 700 } }); const got = [];
  p2.on('request', (r) => { if (/radio\.json|clips\.json|\.m4a/.test(r.url())) got.push(r.url()); });
  await p2.addInitScript(() => { const t = setInterval(() => { if (window.demo) { window.demo.stop(); window.demo.start = () => {}; clearInterval(t); } }, 5); });
  await p2.goto(`${url}?radio=${encodeURIComponent(radioUrl)}#doily`);
  await p2.waitForFunction(() => window.demo && demo.plane && demo.model === 'doily', null, { timeout: 120000 });
  const before = got.length;
  const st = await p2.evaluate(async () => {
    const press = (key, shift) => { const o = { key, shiftKey: !!shift, bubbles: true }; window.dispatchEvent(new KeyboardEvent('keydown', o)); window.dispatchEvent(new KeyboardEvent('keyup', o)); };
    press('i'); demo.step(0.3); press('T', true); demo.step(0.1);
    for (let i = 0; i < 60 && !demo.radio.status().playing; i++) await new Promise((r) => setTimeout(r, 250));
    const a = demo.radio.status(); press('T', true); demo.step(0.1);   // station 2: hold, with voice clips
    for (let i = 0; i < 60 && !demo.radio.status().playing; i++) await new Promise((r) => setTimeout(r, 250));
    return { first: { name: a.name, playing: a.playing, track: a.track }, second: { name: demo.radio.status().name, playing: demo.radio.status().playing } };
  });
  const m4a = got.filter((u) => u.endsWith('.m4a'));
  check('dev pack: nothing on page load; inside, on: radio.json then one track per station', before === 0 && st.first.playing && st.second.playing && m4a.length === 2, { st, got: got.map((u) => u.replace(radioUrl, '')) });
  check('dev pack: no held-back clip requested', !got.some((u) => /w3-06|w6-11|w6-12|w6-16/.test(u)), got.length);
}
writeFileSync(`${out}/stats.json`, JSON.stringify({ outside, innerStats, results }, null, 1));
console.log('stats', JSON.stringify({ outside, innerStats }));
await browser.close();
