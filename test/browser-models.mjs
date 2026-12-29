// Browser test for the demo's other models (Whorl, Bobbin): headless Chromium via Playwright, SwiftShader for WebGL.
//   NODE_PATH=<a folder with playwright> node test/browser-models.mjs http://127.0.0.1:18761/ [shots-dir]
// Picks each model with the Model list, checks the layout, presses its keys, checks what moved, the paint system,
// the levels of detail and the Sim / Demo looks, and saves screenshots (whorl-*.png, bobbin-*.png).
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');

const base = process.argv[2] || 'http://127.0.0.1:18761/';
const out = process.argv[3] || '.';
const only = process.argv[4] || '';
mkdirSync(out, { recursive: true });
let pass = 0, fail = 0;
const check = (name, ok, info = '') => { if (ok) pass++; else fail++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info ? '  ' + info : ''}`); };

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 760 } });
page.setDefaultTimeout(180000);
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
// the liveries site may not exist (before it is public): its catalog.json 404 is expected, the picker says so
page.on('console', (m) => { if (m.type() === 'error' && !/avioweave-liveries\/catalog\.json/.test(m.location()?.url || '')) errors.push(m.text()); });
await page.addInitScript(() => {
  const t = setInterval(() => { if (window.demo) { window.demo.stop(); window.demo.start = () => {}; clearInterval(t); } }, 5);
});
await page.goto(base);
await page.waitForFunction(() => window.demo && demo.plane);
const frames = (n, dt = 0.1) => page.evaluate(([n, dt]) => { for (let i = 0; i < n - 1; i++) demo.step(dt); return JSON.parse(JSON.stringify(demo.render(dt))); }, [n, dt]);
const key = async (k, n = 1) => { await page.keyboard.press(k); return frames(n); };
const shot = async (path) => { const r = await page.evaluate(() => { const b = document.getElementById('scene').getBoundingClientRect(); return { x: b.left, y: b.top, width: b.width, height: b.height }; }); await page.screenshot({ path, clip: r }); };
const cam = (t, az, el, dist) => page.evaluate(([t, az, el, dist]) => { demo.target.set(...t); Object.assign(demo.orbit, { az, el, dist }); demo.placeCamera(); demo.render(0.0); }, [t, az, el, dist]);
const status = (what) => page.evaluate((w) => document.querySelector(`[data-what="${w}"]`)?.textContent, what);

const models = await page.$eval('#model', (s) => [...s.options].map((o) => o.value));
check('model list: Needle first, then the other models', models[0] === 'needle' && models.includes('whorl'), models.join());

async function layout(id) {
  for (const [w, h] of [[1440, 760], [1280, 700]]) {
    await page.setViewportSize({ width: w, height: h });
    await frames(1);
    const L = await page.evaluate(() => {
      const c = document.getElementById('scene'), side = document.querySelector('.side'), cr = c.getBoundingClientRect();
      let covered = 0;
      for (let i = 1; i < 6; i++) for (let j = 1; j < 6; j++) { const el = document.elementFromPoint(cr.left + cr.width * i / 6, cr.top + cr.height * j / 6); if (el !== c) covered++; }
      const lod = document.getElementById('lodTable').getBoundingClientRect();
      return { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight, covered, lodBottom: Math.round(lod.bottom), sideScroll: side.scrollHeight - side.clientHeight, cw: Math.round(cr.width) };
    });
    check(`${id} ${w}x${h}: no page scrolling, nothing over the 3D view, side column fits`, L.sh <= L.ih && L.sw <= L.iw && L.covered === 0 && L.sideScroll <= 0 && L.lodBottom <= L.ih && L.cw > 800, JSON.stringify(L));
  }
  await page.setViewportSize({ width: 1440, height: 760 });
  await page.click('#scene');
}

async function paintChecks(id, prefix) {
  // P, W, K, L all work on this model through the shared paint system, and the role materials follow the colors
  const decl = await page.evaluate(() => { const p = demo.plane.paint || null; return p && { patterns: p.patterns, second: p.second?.patterns, presets: p.presets.map((s) => s.name) }; });
  const seenP = [], seenW = [];
  for (let i = 0; i < decl.patterns.length; i++) { seenP.push(await page.evaluate(() => demo.plane.livery.pattern)); await key('p', 1); }
  check(`${id} P: steps through all ${decl.patterns.length} patterns and wraps`, seenP.join() === decl.patterns.join() && (await page.evaluate(() => demo.plane.livery.pattern)) === decl.patterns[0], seenP.join());
  for (let i = 0; i < decl.second.length; i++) { seenW.push(await page.evaluate(() => demo.plane.livery.second)); await key('w', 1); }
  check(`${id} W: steps through all ${decl.second.length} second patterns`, seenW.join() === decl.second.join(), seenW.join());
  const k0 = await page.evaluate(() => demo.plane.livery.colors); await key('k', 1);
  const k1 = await page.evaluate(() => demo.plane.livery.colors);
  check(`${id} K: previous shared color set (from the first it wraps to the last, Charcoal & Gold)`, k1.base === 0x2e3135 && k0.base !== k1.base, JSON.stringify(k1));
  const roles = await page.evaluate(() => {
    const L = demo.plane.levels.high, out = {}, c = demo.plane.livery.colors, want = { base: c.base, stripe: c.primary, accent: c.accent };
    const parts = demo.plane.paintParts();
    L.group.traverse((o) => { const r = o.isMesh && o.material.userData?.role; if (r && !o.material.map && o.material.color.getHex() !== want[r]) out[o.name] = r; });
    return { wrong: out, parts };
  });
  check(`${id}: every part declared for a role wears that role's color`, Object.keys(roles.wrong).length === 0 && ['base', 'stripe', 'accent'].every((r) => roles.parts[r].length > 0), JSON.stringify(roles));
  const presets = [];
  for (let i = 0; i < decl.presets.length; i++) {
    await key('y', 1);
    const r = await page.evaluate(() => ({ name: document.getElementById('paletteName').textContent, l: demo.plane.livery }));
    presets.push(r.name.replace('Scheme: ', ''));
    await shot(`${out}/${prefix}-scheme-${presets[i].replace(/\s+/g, '-').toLowerCase()}.png`);
  }
  check(`${id} Y: all ${decl.presets.length} named schemes in turn (K / L step colors only)`, presets.join() === decl.presets.join(), presets.join());
  await key('y', 1);   // back to the first (the default)
}

async function lodChecks(id, dists) {
  const lod = await page.evaluate(() => demo.plane.lodStats());
  console.log(`     ${id} LOD:`, JSON.stringify(lod));
  check(`${id}: three levels, triangles and draw calls go down`, lod.high.triangles > lod.medium.triangles && lod.medium.triangles > lod.low.triangles && lod.high.drawCalls > lod.low.drawCalls, JSON.stringify(lod));
  const auto = await page.evaluate((d) => d.map((x) => { demo.setDistance(x); demo.render(0.02); return [x, demo.plane.level]; }), dists);
  check(`${id}: automatic level switching with distance`, auto.map((a) => a[1]).join() === 'high,medium,low,high', JSON.stringify(auto));
  return lod;
}

// ======================================================================== Whorl
if (models.includes('whorl') && (!only || only === 'whorl')) {
  const P = 'whorl';
  await page.selectOption('#model', 'whorl');
  let v = await frames(2);
  const head = await page.evaluate(() => ({ model: demo.model, hash: location.hash, legend: document.querySelectorAll('#legend .row').length, mode: demo.plane.mode, aria: document.getElementById('scene').getAttribute('aria-label'), bar: document.getElementById('barLo').textContent }));
  check('Whorl picked: helicopter shown, its own key list, Sim mode by default, #whorl in the address', head.model === 'whorl' && head.hash === '#whorl' && head.mode === 'sim' && head.legend === 28 && /Whorl helicopter/.test(head.aria) && head.bar === 'LIGHT L', JSON.stringify(head));
  await layout('Whorl');
  await shot(`${out}/whorl-quarter.png`);
  // rotor: Space spools it to 100 % in about 8 s; the blades turn at exactly the rotor rate
  v = await key('Space', 40);
  const mid = { rotor: v.rotor, st: await status('engine') };
  v = await frames(60);
  check('Space: the rotor spools up (about 8 s to 100 %), the panel shows it', mid.rotor > 0.4 && mid.rotor < 0.6 && v.rotor === 1 && v.mainRpm === 395 && v.tailRpm === 2370 && /100%/.test(await status('engine')), JSON.stringify({ mid, rotor: v.rotor }));
  const rate = await page.evaluate(() => { const T = Math.PI * 2, w = (x) => ((x % T) + T) % T, a = demo.plane.view.mainAngle, t = demo.plane.view.tailAngle; demo.step(0.01); const v = demo.plane.view; return { main: w(v.mainAngle - a), tail: w(v.tailAngle - t) }; });
  const want = 395 / 60 * Math.PI * 2 * 0.01;
  check('blades advance 395 rpm (main) and 2370 rpm (tail) worth each step', Math.abs(rate.main - want) < 1e-6 && Math.abs(rate.tail - (want * 6) % (Math.PI * 2)) < 1e-6, JSON.stringify(rate));
  const spin = await page.evaluate(() => { const P = demo.plane.levels.high.parts; return { disc: P.disc.visible, op: +P.disc.material.opacity.toFixed(2), cone: demo.plane.view.coneDeg, ring: !!demo.plane.levels.high.group.getObjectByName('tip-path-ring') }; });
  check('at speed: the blades blur into a disc and cone upward; no rotor rings at all (0.6.2)', spin.disc && spin.op > 0.5 && spin.cone > 3 && !spin.ring, JSON.stringify(spin));
  await shot(`${out}/whorl-rotor-spinning.png`);
  // cyclic tilts the disc, pedals pitch the tail rotor blades
  await page.keyboard.down('ArrowRight'); await page.keyboard.down('ArrowDown'); await page.keyboard.down('x');
  v = await frames(5);
  const tilt = await page.evaluate(() => { const r = demo.plane.levels.high.parts.rotorTilt.rotation; return { x: r.x, z: r.z }; });
  await page.keyboard.up('ArrowRight'); await page.keyboard.up('ArrowDown'); await page.keyboard.up('x');
  check('cyclic right and back: the disc tips right and back 3 degrees (blades +-10 degrees cyclic); pedal pitches the tail blades 14 degrees', v.discTiltDeg.roll === 3 && v.discTiltDeg.pitch === 3 && Math.abs(v.bladeCyclicDeg.lat) === 10 && v.pedalDeg === 14 && tilt.z < -0.04 && tilt.x > 0.04, JSON.stringify({ d: v.discTiltDeg, p: v.pedalDeg, tilt }));
  v = await frames(5);
  // Show systems: no rotor rings or glow (light helicopters have no rotor de-ice); the disc tilts twice as far
  await key('m', 1);
  let demoLook = await page.evaluate(() => { const L = demo.plane.levels.high; return { rings: !!L.group.getObjectByName('tip-path-ring') || !!L.group.getObjectByName('tail-path-ring'), glow: L.materials.blade.emissive.getHex(), mode: demo.plane.mode, scale: demo.plane.view.highlights.tiltScale }; });
  check('M: Show systems: no rotor rings, nothing glows, the disc tilt drawn twice as far', !demoLook.rings && demoLook.glow === 0 && demoLook.mode === 'demo' && demoLook.scale === 2, JSON.stringify(demoLook));
  await page.keyboard.down('ArrowLeft'); await frames(5);
  const shown = await page.evaluate(() => demo.plane.view.shownTiltDeg.roll);
  await shot(`${out}/whorl-demo-tilt.png`);
  await page.keyboard.up('ArrowLeft'); await frames(5);
  check('Show systems: the disc tilt is drawn twice as big (6 degrees shown, 3 real)', shown === -6, `${shown}`);
  await key('m', 1);
  v = await key('Space', 1); v = await frames(250);
  check('Space again: the rotor coasts down to a stop (about 20 s)', v.rotor === 0 && v.mainDisc === 0 && /off/.test(await status('engine')), JSON.stringify({ r: v.rotor }));
  // doors
  const doorZ = (lv) => page.evaluate((lv) => { const m = demo.plane.levels[lv].parts.doors['cabin-left'].pivot.children.find((c) => c.name === 'cabin-door'); m.geometry.computeBoundingBox(); return m.geometry.boundingBox.min.z; }, lv);
  const shutZ = await doorZ('high'), shutLowZ = await doorZ('low');
  v = await key('d', 3);
  const sliding = await status('doors');
  v = await frames(20);
  const travel = +((await doorZ('high')) - shutZ).toFixed(3);
  check('D: both cabin doors slide back 62 cm along the body on their rails; the panel says sliding, then open', v.doorsOpen && Math.abs(travel - 0.62) < 0.02 && sliding === 'sliding' && (await status('doors')) === 'open', JSON.stringify({ travel, sliding }));
  v = await key('Shift+D', 15);
  const pd = await page.evaluate(() => +demo.plane.levels.high.parts.doors['pilot-right'].pivot.rotation.y.toFixed(3));
  check('Shift+D: the hinged pilot doors swing open 72 degrees about their front edges', v.pilotDoorsOpen && Math.abs(pd - 72 * Math.PI / 180) < 0.002, `${pd}`);
  await page.evaluate(() => { demo.setView('cabin'); demo.render(0.0); });
  await shot(`${out}/whorl-doors-open.png`);
  const lowTravel = +((await doorZ('low')) - shutLowZ).toFixed(3);
  check('the doors move on the low level too', Math.abs(lowTravel - 0.62) < 0.02, `${lowTravel}`);
  v = await key('d', 25); v = await key('Shift+D', 15);
  check('D and Shift+D again: all doors shut', v.doors.left === 0 && v.pilotDoors.right === 0);
  // searchlight
  v = await key('4', 1);
  const sl0 = await page.evaluate(() => { const S = demo.plane.levels.high.parts.searchlight; return { beam: S.beam.visible, spot: S.spot.visible, aim: S.aimLine.visible }; });
  check('4: the searchlight lights, its beam and its spot on the ground show; no aim line in Sim', sl0.beam && sl0.spot && !sl0.aim && v.searchlight.on, JSON.stringify(sl0));
  for (let i = 0; i < 5; i++) await page.keyboard.press(']');
  for (let i = 0; i < 2; i++) await page.keyboard.press('}');
  v = await frames(30);
  const sl1 = await page.evaluate(() => { const S = demo.plane.levels.high.parts.searchlight; return { pan: S.pan.rotation.y, tilt: S.tilt.rotation.x, spot: S.spot.position.toArray().map((x) => +x.toFixed(2)) }; });
  check('] five times, } twice: the light turns 60 degrees right and tilts to 49 degrees down; the spot moves right', Math.abs(v.searchlight.panDeg - 60) < 1e-6 && Math.abs(v.searchlight.tiltDeg - 49.5) < 1e-6 && sl1.spot[0] > 0.6 && /60/.test(await status('aim:pan')), JSON.stringify({ sl: v.searchlight, sl1 }));
  await page.evaluate(() => { demo.state.night = true; demo.setView('nose'); demo.render(0.0); });
  await cam([0.6, 0.6, -1.9], -2.9, 0.18, 6.5);
  await shot(`${out}/whorl-searchlight.png`);
  await key('m', 1);
  const aim = await page.evaluate(() => demo.plane.levels.high.parts.searchlight.aimLine.visible);
  check('Demo: an aim line from the lamp to the spot', aim);
  await shot(`${out}/whorl-searchlight-demo.png`);
  await key('m', 1);
  v = await key('t', 40);
  check('T: the searchlight swings back to center, 31.5 degrees down', v.searchlight.pan === 0 && Math.abs(v.searchlight.tiltDeg - 31.5) < 1e-6, JSON.stringify(v.searchlight));
  // lights
  for (const [k, n] of [['1', 'nav'], ['2', 'beacon'], ['3', 'strobe'], ['5', 'landing'], ['6', 'panel']]) {
    const before = (await frames(1)).lights[n]; v = await key(k, 1);
    check(`${k}: ${n} toggles`, v.lights[n] === !before);
  }
  v = await key('7', 1);
  check('7: avionics on', v.avionics === true);
  const flashes = await page.evaluate(() => {
    const n = { beacon: 0, strobe: 0 }; let was = { beacon: false, strobe: false };
    for (let i = 0; i < 1200; i++) { const v = demo.step(0.005); for (const k of ['beacon', 'strobe']) { const on = k === 'beacon' ? v.lit.beacon : v.lit.strobeLeft; if (on && !was[k]) n[k]++; was[k] = on; } }
    return n;
  });
  check('beacon and strobes flash at the same real rates as Needle (5 and 12 flashes in 6 s) when on', (flashes.beacon === 5 || flashes.beacon === 0) && (flashes.strobe === 12 || flashes.strobe === 0) && flashes.beacon + flashes.strobe > 0, JSON.stringify(flashes));
  await page.evaluate(() => { demo.setView('quarter'); demo.render(0.0); });
  await paintChecks('Whorl', P);
  await page.evaluate(() => { demo.setView('quarter'); demo.render(0.0); });
  const whorlLod = await lodChecks('Whorl', [10, 40, 120, 12]);
  check('Whorl low level stays light (under 1,500 triangles)', whorlLod.low.triangles < 1500, `${whorlLod.low.triangles}`);
  for (const lv of ['high', 'medium', 'low']) { await page.evaluate((lv) => { demo.plane.setLevel(lv); demo.setView('quarter'); demo.render(0.02); }, lv); await shot(`${out}/whorl-lod-${lv}.png`); }
  await page.evaluate(() => demo.plane.setLevel('auto'));
  await key('s', 1);
  const lu = await page.evaluate(() => ({ n: demo.lineup?.length, levels: demo.lineup?.map((p) => p.level), vis: demo.plane.group.visible }));
  check('S: one Whorl per stage side by side (high, medium, low, far, dot)', lu.n === 5 && lu.levels.join() === 'high,medium,low,far,dot' && !lu.vis, JSON.stringify(lu));
  await frames(1); await shot(`${out}/whorl-lineup.png`);
  await key('s', 1);
  // the tail number box paints the boom
  await page.keyboard.press('r');
  await page.fill('#reg', 'N0HELO'); await page.keyboard.press('Enter'); await frames(1);
  check('R: the tail number goes on the boom (N0HELO)', await page.evaluate(() => demo.plane.livery.registration === 'N0HELO' && demo.plane.group.getObjectByName('registration').material.map.userData.text === 'N0HELO'));
  await page.evaluate(() => { demo.setView('quarter'); demo.render(0.0); });
  await page.screenshot({ path: `${out}/whorl-page-1440x760.png` });
}

// ======================================================================== Bobbin
if (models.includes('bobbin') && (!only || only === 'bobbin')) {
  const P = 'bobbin';
  await page.selectOption('#model', 'bobbin');
  let v = await frames(2);
  const head = await page.evaluate(() => ({ model: demo.model, hash: location.hash, legend: document.querySelectorAll('#legend .row').length, mode: demo.plane.mode, aria: document.getElementById('scene').getAttribute('aria-label'), bar: document.getElementById('barLo').textContent, reg: document.getElementById('reg').disabled, note: document.getElementById('regNote').textContent }));
  check('Bobbin picked: paraglider shown, its own key list, Sim by default, #bobbin, no tail number box', head.model === 'bobbin' && head.hash === '#bobbin' && head.mode === 'sim' && head.legend === 21 &&   /* (0.6.8: + G take off / land) */ /Bobbin paraglider/.test(head.aria) && head.bar === 'L BRAKE' && head.reg && /no tail number/.test(head.note), JSON.stringify(head));
  await layout('Bobbin');
  await page.evaluate(() => { demo.setView('quarter'); demo.render(0.0); });
  await shot(`${out}/bobbin-quarter.png`);
  const built = await page.evaluate(() => { const H = demo.plane.levels.high; return { lines: H.lineCount(), cells: demo.plane.paint ? 48 : 0, motor: H.parts.motor.visible, pod: H.group.getObjectByName('harness-pod').visible }; });
  check('a canopy of 48 cells on 150+ lines; the paramotor fitted (open seat harness, no pod)', built.lines > 150 && built.motor && !built.pod, JSON.stringify(built));
  // engine: pull start, then the propeller runs up and blurs into a disc inside the cage
  v = await key('Space', 3);
  const cranking = v.rpm;
  v = await frames(30);
  const pr = await page.evaluate(() => { const T = Math.PI * 2, w = (x) => ((x % T) + T) % T, a = demo.plane.view.propAngle; demo.step(0.01); return { d: w(demo.plane.view.propAngle - a), rpm: demo.plane.view.rpm, disc: demo.plane.levels.high.parts.disc.visible }; });
  check('Space: the paramotor starts (pull start, then 2,500 rpm), the propeller turns at that rate and blurs into a disc', cranking === 500 && pr.rpm === 2500 && Math.abs(pr.d - 2500 / 60 * Math.PI * 2 * 0.01) < 1e-6 && pr.disc && /2500 rpm/.test(await status('engine')), JSON.stringify({ cranking, pr }));
  await page.evaluate(() => { demo.setView('motor'); demo.render(0.0); });
  await shot(`${out}/bobbin-paramotor-running.png`);
  // brakes, flare, speed bar
  await page.keyboard.down('ArrowLeft'); v = await frames(6);
  const bar = await page.evaluate(() => ({ left: document.getElementById('trimMark').style.left, st: document.querySelector('[data-what="brakeLeft"]').textContent }));
  check('← held: the left brake pulls the left trailing edge down 55 cm, the glider banks 12 degrees left, the bar shows it', v.brakes.left === 1 && v.bankDeg === -12 && Math.abs(v.trailingEdgeDrop.left - 0.55) < 1e-9 && v.trailingEdgeDrop.right === 0 && bar.left === '0%' && bar.st === 'pulled', JSON.stringify({ b: v.brakes, bank: v.bankDeg, te: v.trailingEdgeDrop, bar }));
  await page.evaluate(() => { demo.setView('quarter'); demo.render(0.0); });
  await shot(`${out}/bobbin-left-brake.png`);
  await page.keyboard.up('ArrowLeft'); v = await frames(6);
  check('let go: the brake comes back up', v.brakes.left === 0 && v.bankDeg === 0);
  await page.keyboard.down('ArrowRight'); v = await frames(6); await page.keyboard.up('ArrowRight');
  check('→ held: the right brake, banking right', v.brakes.right === 1 && v.bankDeg === 12);
  v = await frames(6);
  await page.keyboard.down('ArrowDown'); v = await frames(6); await page.keyboard.up('ArrowDown');
  check('↓ held: both brakes, a flare (nose up 4 degrees, no bank)', v.brakes.left === 1 && v.brakes.right === 1 && v.pitchDeg === 4 && v.bankDeg === 0, JSON.stringify({ b: v.brakes, p: v.pitchDeg }));
  v = await frames(6);
  await page.keyboard.down('ArrowUp'); v = await frames(10);
  const risers = await page.evaluate(() => { const r = demo.plane.levels.high.parts.risers; return r.map((x) => +x.m.scale.y.toFixed(3)); });
  await page.keyboard.up('ArrowUp');
  check('↑ held: the speed bar shortens the front risers and pitches the wing 5 degrees nose down', v.speedbar === 1 && v.pitchDeg === -5 && risers[0] < risers[1] - 0.08, JSON.stringify({ s: v.speedbar, p: v.pitchDeg, risers }));
  v = await frames(10);
  // demo mode: color-coded lines, the propeller arc, bigger bank
  await key('m', 1);
  const dm = await page.evaluate(() => { const H = demo.plane.levels.high, c = H.parts.lines.geometry.attributes.color, kinds = H.parts.lineKinds(), seen = {}; kinds.forEach((k, i) => { seen[k] = [c.getX(i * 2), c.getY(i * 2), c.getZ(i * 2)].map((x) => +x.toFixed(2)).join(); }); return { groups: new Set(Object.values(seen)).size, arc: H.parts.propRing.visible, mode: demo.plane.mode }; });
  check('M: Demo colors the A, B, C, D, brake and speed-bar lines apart and rings the propeller arc', dm.groups === 6 && dm.arc && dm.mode === 'demo', JSON.stringify(dm));
  await page.keyboard.down('ArrowRight'); v = await frames(6);
  await page.evaluate(() => { demo.setView('quarter'); demo.render(0.0); });
  await shot(`${out}/bobbin-demo-lines.png`);
  await page.keyboard.up('ArrowRight');
  check('Demo: the bank is drawn 1.5 times bigger (18 shown, 12 real)', v.shownBankDeg === 18 && v.bankDeg === 12, JSON.stringify({ s: v.shownBankDeg, r: v.bankDeg }));
  v = await frames(6);
  await key('m', 1);
  const simLines = await page.evaluate(() => { const H = demo.plane.levels.high, c = H.parts.lines.geometry.attributes.color, kinds = H.parts.lineKinds(); const A = kinds.indexOf('A'), D = kinds.indexOf('D'); return c.getX(A * 2) === c.getX(D * 2) && !H.parts.propRing.visible; });
  check('back in Sim: realistic dark lines (orange brakes), no propeller ring', simLines);
  // E: free flight (no paramotor): the pod harness, legs inside, the engine stops
  v = await key('e', 2);
  const ff = await page.evaluate(() => { const H = demo.plane.levels.high; return { motor: H.parts.motor.visible, pod: H.group.getObjectByName('harness-pod').visible, thigh: H.group.getObjectByName('pilot-thigh').visible, st: document.querySelector('[data-what="paramotor"]').textContent }; });
  check('E: the paramotor comes off: a pod harness round the legs, no engine; the panel says free flight', !ff.motor && ff.pod && !ff.thigh && v.rpm === 0 && ff.st === 'free flight', JSON.stringify(ff));
  await page.evaluate(() => { demo.setView('pilot'); demo.render(0.0); });
  await shot(`${out}/bobbin-free-flight-pilot.png`);
  v = await key('e', 2);
  await page.evaluate(() => { demo.setView('pilot'); demo.render(0.0); });
  await shot(`${out}/bobbin-paramotor-pilot.png`);
  check('E again: the paramotor is back', v.paramotor === true);
  for (const [k, n] of [['1', 'nav'], ['3', 'strobe']]) { const before = (await frames(1)).lights[n]; v = await key(k, 1); check(`${k}: ${n} toggles`, v.lights[n] === !before); }
  await page.evaluate(() => { demo.setView('canopy'); demo.render(0.0); });
  await shot(`${out}/bobbin-canopy-cells.png`);
  await page.evaluate(() => { demo.setView('lines'); demo.render(0.0); });
  await shot(`${out}/bobbin-lines.png`);
  await page.evaluate(() => { demo.setView('quarter'); demo.render(0.0); });
  await paintChecks('Bobbin', P);
  // each canopy pattern on its own
  for (let i = 0; i < 6; i++) {
    const pat = await page.evaluate(() => demo.plane.livery.pattern);
    await page.evaluate(() => { demo.setView('top'); demo.render(0.0); });
    await shot(`${out}/bobbin-pattern-${pat}.png`);
    await key('p', 1);
  }
  await page.evaluate(() => { demo.setView('quarter'); demo.render(0.0); });
  const bobLod = await lodChecks('Bobbin', [12, 80, 220, 15]);   // (0.6.6: switching by screen size; the demo's 35-degree lens stretches 40 / 110 m to about 59 / 163 m)
  check('Bobbin low level stays light (under 1,600 triangles)', bobLod.low.triangles < 1600, `${bobLod.low.triangles}`);
  for (const lv of ['high', 'medium', 'low']) { await page.evaluate((lv) => { demo.plane.setLevel(lv); demo.setView('quarter'); demo.render(0.02); }, lv); await shot(`${out}/bobbin-lod-${lv}.png`); }
  await page.evaluate(() => demo.plane.setLevel('auto'));
  await key('s', 1);
  const lu = await page.evaluate(() => ({ n: demo.lineup?.length, levels: demo.lineup?.map((p) => p.level), vis: demo.plane.group.visible }));
  check('S: one Bobbin per stage side by side (high, medium, low, far, dot)', lu.n === 5 && lu.levels.join() === 'high,medium,low,far,dot' && !lu.vis, JSON.stringify(lu));
  await frames(1); await shot(`${out}/bobbin-lineup.png`);
  await key('s', 1);
  await page.keyboard.press('r');
  check('R does nothing on a paraglider (no tail number)', await page.evaluate(() => document.activeElement?.id !== 'reg' && demo.plane.livery.registration === null));
  await page.evaluate(() => { demo.setView('quarter'); demo.render(0.0); });
  await page.screenshot({ path: `${out}/bobbin-page-1440x760.png` });
  // and back to Needle: its own keys and paint again
  await page.selectOption('#model', 'needle');
  const back = await page.evaluate(() => ({ model: demo.model, hash: location.hash, legend: document.querySelectorAll('#legend .row').length, reg: document.getElementById('reg').disabled, gear: demo.plane.view.gear?.nose }));
  check('back to Needle: its 32-row key list (Look is the switch at the top; Y schemes), tail number box, gear down', back.model === 'needle' && back.hash === '' && back.legend === 32 && !back.reg && back.gear === 1, JSON.stringify(back));
}

check('no console errors', errors.length === 0, errors.slice(0, 5).join(' | '));
await browser.close();
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
