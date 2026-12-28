// Browser checks and screenshots for Needle 0.6.1: LOD consistency by rendered color per region (procedural patterns
// and Fleet liveries, from the side, the front three-quarter and above), no wing inside the cabin (debug-color render
// from the pilot's and a passenger's eye), what lights a viewer sees at night, and the review screenshots.
//   NODE_PATH=<playwright> node test/browser-needle.mjs <hangar url> <shots dir>
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const [url = 'http://127.0.0.1:18761/', out = 'shots'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
let pass = 0, fail = 0;
const check = (name, ok, info = '') => { ok ? pass++ : fail++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info ? '  ' + info : ''}`); };

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 760 } });
page.setDefaultTimeout(240000);
const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error' && !/avioweave-liveries\/catalog\.json/.test(m.location()?.url || '')) errors.push(m.text()); });
await page.addInitScript(() => { const t = setInterval(() => { if (window.demo) { window.demo.stop(); window.demo.start = () => {}; clearInterval(t); } }, 5); });
await page.goto(url);
await page.waitForFunction(() => window.demo && demo.plane);
await page.evaluate(() => {
  demo.state.night = false; Object.assign(demo.state.lights, { nav: false, beacon: false, strobe: false, landing: false, taxi: false, panel: false });
  window.cam = (t, az, el, dist) => { demo.target.set(...t); Object.assign(demo.orbit, { az, el, dist }); demo.placeCamera(); };
  window.eye = (p, look) => { demo.camera.position.set(...p); demo.camera.up.set(0, 1, 0); demo.camera.lookAt(...look); demo.camera.updateMatrixWorld(); };
  // mean rendered color in a small square around each model-frame point (sRGB 0..255)
  window.sample = (points, r = 2) => {
    const R = demo.renderer, gl = R.getContext(), size = R.getDrawingBufferSize(new demo.target.constructor());
    demo.render(0);
    return points.map(([x, y, z]) => {
      const p = demo.target.clone().set(x, y, z); demo.plane.group.localToWorld(p); p.project(demo.camera);
      const sx = Math.round((p.x + 1) / 2 * size.x), sy = Math.round((p.y + 1) / 2 * size.y), n = 2 * r + 1, px = new Uint8Array(n * n * 4);
      gl.readPixels(sx - r, sy - r, n, n, gl.RGBA, gl.UNSIGNED_BYTE, px);
      const c = [0, 0, 0]; for (let i = 0; i < n * n; i++) for (let k = 0; k < 3; k++) c[k] += px[i * 4 + k] / (n * n);
      return c.map((v) => Math.round(v));
    });
  };
});
const shot = async (name) => { await page.evaluate(() => demo.render(0)); await page.locator('#scene').screenshot({ path: `${out}/${name}.png` }); };
const shotNoRender = async (name) => page.locator('#scene').screenshot({ path: `${out}/${name}.png` });

// ---- 1. LOD consistency: the same camera, high / medium / low, mean color per region
const REGIONS = await page.evaluate(async () => {
  const S = await import('./src/models/needle/shape.js');
  const s = 3.0, c = S.wingChord(s), le = S.wingLE(s), top = (x) => [-s, S.wingSurfaceY(s, x, true) + 0.005, le + x * c];
  const fs = 0.6, fz = S.FIN.le(fs) + 0.3 * S.FIN.chord(fs);
  const q = S.section(1.2);
  return {
    above: { cam: [[0, 1.0, 0.2], 0.0001, 1.45, 60], pts: { wingLE: top(0.025), wingMid: top(0.4), wingTE: [-1.2, S.wingSurfaceY(1.2, 0.6, true) + 0.005, S.wingLE(1.2) + 0.6 * S.wingChord(1.2)], tail: [-0.9, S.STAB.y + 0.03, S.STAB.le(0.85) + 0.3 * S.STAB.chord(0.85)] } },
    side: { cam: [[0, 1.3, 0.2], -Math.PI / 2, 0.06, 60], pts: { fin: [-0.06, S.FIN.y + fs, fz], fuselage: [-0.5, (q.top + q.bot) / 2, 1.2], canopy: [-0.3, 1.86, -1.0] } },
    quarter: { cam: [[0, 1.0, 0], -2.35, 0.3, 60], pts: { canopyQ: [0, 1.95, -1.1], nose: [-0.1, 1.25, -3.3] } },
  };
});
async function lodColors() {
  const res = {};
  for (const level of ['high', 'medium', 'low']) {
    res[level] = await page.evaluate(async ({ level, R }) => {
      demo.plane.setLevel(level);
      // the tail number is a detail the low level drops by design (README: no tail number at low); hide it on the
      // detailed levels so the regions compare paint, not the letters
      for (const l of Object.values(demo.plane.levels)) l.group.traverse((m) => { if (m.name === 'registration') m.visible = false; });
      const out = {};
      for (const [view, v] of Object.entries(R)) { cam(...v.cam); const names = Object.keys(v.pts); const cs = sample(Object.values(v.pts)); names.forEach((n, i) => { out[n] = cs[i]; }); }
      return out;
    }, { level, R: REGIONS });
  }
  return res;
}
const diff = (a, b) => (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2])) / 3;
const THRESH = 24;   // mean per-channel difference allowed between levels for a region (0..255)
async function compare(label, prep, arg) {
  await page.evaluate(prep, arg);
  const c = await lodColors();
  let worst = { d: 0 };
  for (const region of Object.keys(c.high)) for (const lv of ['medium', 'low']) {
    const d = diff(c.high[region], c[lv][region]);
    if (d > worst.d) worst = { d: +d.toFixed(1), region, lv, high: c.high[region], other: c[lv][region] };
  }
  check(`LOD colors match (${label}): worst region difference ${worst.d} <= ${THRESH}`, worst.d <= THRESH, JSON.stringify(worst));
  return worst;
}
const presets = await page.evaluate(async () => { const L = await import('./src/models/needle/livery.js'); return { wings: L.WING_PATTERNS, presets: L.LIVERY_PRESETS.map((p) => p.name) }; });
const lodTable = [];
for (let pi = 0; pi < presets.presets.length; pi++) for (const wp of presets.wings) {
  const w = await compare(`${presets.presets[pi]} + wings ${wp}`, async ([pi, wp]) => {
    const L = await import('./src/models/needle/livery.js'); const p = L.LIVERY_PRESETS[pi];
    demo.plane.setDesign(null); demo.plane.setLivery({ ...p, wingPattern: wp, registration: 'NAVIO' });
  }, [pi, wp]);
  lodTable.push([presets.presets[pi], wp, w.d]);
}
for (const f of ['C09-Tailored-Tip', 'O37-Monarch']) {
  const w = await compare(`Fleet ${f}`, async (f) => { await demo.plane.applyDesign(new URL(`test/fixtures/fleet/${f}/livery.json`, location.href).href); }, f);
  lodTable.push([f, 'livery', w.d]);
}
await page.evaluate(() => { demo.plane.setDesign(null); for (const l of Object.values(demo.plane.levels)) l.group.traverse((m) => { if (m.name === 'registration') m.visible = true; }); });

// side-by-side shots at the medium-LOD distance and at the low switch distance (high / medium / low lineup)
for (const [name, pi, wp] of [['avioweave', 0, 'avioweave'], ['classic', 1, 'classic'], ['tip-bands', 0, 'tip-bands']]) {
  await page.evaluate(async ([pi, wp]) => {
    const L = await import('./src/models/needle/livery.js');
    demo.plane.setLivery({ ...L.LIVERY_PRESETS[pi], wingPattern: wp });
  }, [pi, wp]);
  await page.locator('#scene').focus(); await page.keyboard.press('s');
  await page.evaluate(async ([pi, wp]) => { const L = await import('./src/models/needle/livery.js'); for (const p of demo.lineup || []) p.setLivery({ ...L.LIVERY_PRESETS[pi], wingPattern: wp }); }, [pi, wp]);
  await page.evaluate(() => { const lu = demo.lineup; if (lu) { demo.plane.group.visible = false; lu.forEach((p) => { p.group.visible = true; }); } cam([0, 1.0, 0], -2.6, 0.45, 48); });
  await shot(`lod-lineup-${name}`);
  await page.keyboard.press('s');
  await page.evaluate(() => { demo.plane.group.visible = true; (demo.lineup || []).forEach((p) => { p.group.visible = false; }); demo.plane.setLevel('high'); });
}
// medium-LOD cockpit, zoomed out, side and three-quarter
await page.evaluate(() => { demo.plane.setLivery({ pattern: 'avioweave', wingPattern: 'avioweave' }); demo.plane.setLevel('medium'); cam([0, 1.3, -0.5], -Math.PI / 2, 0.08, 26); });
await shot('medium-canopy-side');
await page.evaluate(() => cam([0, 1.3, -0.5], -2.35, 0.3, 30));
await shot('medium-canopy-quarter');
await page.evaluate(() => { demo.step(0); demo.plane.update({ canopy: 1, instant: true }, 0); cam([0, 1.5, -0.5], -2.2, 0.45, 12); });
await shot('medium-canopy-open');
await page.evaluate(() => { demo.plane.update({ canopy: 0, instant: true }, 0); demo.plane.setLevel('high'); });

// ---- 2. no wing inside the cabin: wing parts in a debug color, look around from both seats with the canopy shut
// and open. Every debug pixel is traced back (raycast) to the wing point it shows: wing seen through the glass or
// over the open sill is outside the fuselage and fine; a debug pixel whose wing point is inside the fuselage hull or
// the cabin volume is a wing inside the cabin, and fails.
const debug = await page.evaluate(async () => {
  const V = await import('./src/models/needle/visibility.js'), S = await import('./src/models/needle/shape.js'), THREE = await import('three');
  demo.plane.setLevel('high'); const g = demo.plane.levels.high.group;
  const mag = new THREE.MeshBasicMaterial({ color: 0xff00ff }), wings = [], swapped = [];
  g.traverse((m) => { if (m.isMesh && /^(wing-|wingtip-|flap-|aileron-)/.test(m.name)) { swapped.push([m, m.material]); m.material = mag; wings.push(m); } });
  const glass = []; g.traverse((m) => { if (m.isMesh && /^(windscreen|canopy-glass)$/.test(m.name)) glass.push(m); });
  const gl = demo.renderer.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, px = new Uint8Array(W * H * 4), rc = new THREE.Raycaster();
  const out = {};
  for (const canopy of [0, 1]) {
    demo.plane.update({ canopy, instant: true }, 0); demo.plane.group.updateMatrixWorld(true);
    for (const [who, e] of Object.entries(V.EYES)) for (const [dir, l] of [['left', [-1, -0.75, 0]], ['right', [1, -0.75, 0]], ['down', [0, -1, -0.35]], ['ahead-down', [0, -0.6, -1]]]) {
      eye([e.x, e.y, e.z], [e.x + l[0], e.y + l[1], e.z + l[2]]);
      // draw the scene directly (demo.render would re-apply the demo's state and shut the canopy)
      demo.renderer.render(demo.scene, demo.camera); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px);
      const r = { debugPx: 0, inside: 0, throughGlass: 0, overSill: 0, nearestWingX: null, example: null };
      for (let y = 0; y < H; y += 4) for (let x = 0; x < W; x += 4) {
        const i = (y * W + x) * 4; if (!(px[i] > 200 && px[i + 1] < 60 && px[i + 2] > 200)) continue;
        r.debugPx++;
        rc.setFromCamera(new THREE.Vector2(x / W * 2 - 1, y / H * 2 - 1), demo.camera);
        const hw = rc.intersectObjects(wings, false)[0]; if (!hw) continue;
        const q = g.worldToLocal(hw.point.clone());
        r.nearestWingX = Math.min(r.nearestWingX ?? 9, +Math.abs(q.x).toFixed(3));
        if (V.inCabin(q) || S.insideHull(q.x, q.y, q.z, 0)) { r.inside++; r.example = r.example || { px: [x, y], at: q.toArray().map((v) => +v.toFixed(3)) }; }
        const hg = rc.intersectObjects(glass, false)[0]; if (hg && hg.distance < hw.distance) r.throughGlass++; else r.overSill++;
      }
      out[`${who}-${dir}-canopy${canopy ? 'open' : 'shut'}`] = r;
    }
  }
  demo.plane.update({ canopy: 0, instant: true }, 0);
  for (const [m, mat] of swapped) m.material = mat;
  return out;
});
const totalDebug = Object.values(debug).reduce((a, r) => a + r.debugPx, 0), inside = Object.values(debug).reduce((a, r) => a + r.inside, 0);
console.log('cabin debug render (pixels sampled every 4th):'); for (const [k, r] of Object.entries(debug)) console.log('  ', k, JSON.stringify(r));
check(`no wing inside the cabin: ${inside} of ${totalDebug} wing-colored pixels trace to a point inside the fuselage or cabin (the rest are wing outside, seen through the glass or over the open sill)`, inside === 0 && totalDebug > 0);
const winX = Math.min(...Object.values(debug).filter((r) => r.nearestWingX != null).map((r) => r.nearestWingX));
check(`the nearest wing point anyone in the cabin can see is outside the fuselage side (|x| ${winX} m > 0.6 m)`, winX > 0.6);
// cockpit shots (normal colors)
const cockpit = async (name, look) => { await page.evaluate(async (look) => { const V = await import('./src/models/needle/visibility.js'); const e = V.EYES.pilot; eye([e.x, e.y, e.z], [e.x + look[0], e.y + look[1], e.z + look[2]]); demo.render(0); }, look); await shotNoRender(name); };
await cockpit('cockpit-left', [-1, -0.45, 0]); await cockpit('cockpit-right', [1, -0.45, 0]); await cockpit('cockpit-down', [0, -1, -0.4]);
await page.evaluate(() => { demo.plane.update({ canopy: 1, instant: true }, 0); cam([0, 1.5, -1.0], -1.9, 0.6, 3.6); });
await shot('canopy-open-looking-in');

// ---- 3. canopy, nose wheel, gear, beacon, pitot, nose and spinner
await page.evaluate(() => cam([0, 1.5, 0], -Math.PI / 2, 0.05, 5)); await shot('canopy-open-side');
await page.evaluate(() => cam([0, 1.62, 0.85], -Math.PI / 2 + 0.3, 0.12, 1.1)); await shot('canopy-open-aft-tip');
await page.evaluate(() => demo.plane.update({ canopy: 0, instant: true }, 0));
// nose wheel steering, driven by the rudder pedals through update() and drawn with renderer.render
for (const [label, rudder] of [['left', -1], ['center', 0], ['right', 1]]) {
  const deg = await page.evaluate((rudder) => {
    demo.plane.update({ gear: { nose: 1, left: 1, right: 1 }, controls: { rudder }, instant: true }, 0.1);
    demo.state.jacks = false; demo.plane.setJacks(false); demo.step(0); demo.plane.update({ gear: { nose: 1, left: 1, right: 1 }, controls: { rudder }, instant: true }, 0.1);
    const w = demo.target.clone(); demo.plane.levels.high.group.getObjectByName('nose-steer').getWorldPosition(w);
    eye([w.x - 0.9, w.y + 0.25, w.z - 1.3], [w.x, w.y - 0.25, w.z]); demo.renderer.render(demo.scene, demo.camera);
    return +(demo.plane.levels.high.group.getObjectByName('nose-steer').rotation.y * 180 / Math.PI).toFixed(1);
  }, rudder);
  await shotNoRender(`nose-wheel-steer-${label}`);
  check(`nose wheel steers with the pedals (${label}: ${deg} deg)`, rudder === 0 ? Math.abs(deg) < 0.1 : Math.abs(Math.abs(deg) - 25) < 0.5 && Math.sign(deg) !== 0);
}
await page.evaluate(() => demo.plane.update({ controls: { rudder: 0 }, instant: true }, 0.1));
// gear driven the way the demo does it (state.gearDown; about 3 s of travel), drawn with renderer.render so nothing
// re-applies another pose; jacks away
const gearShot = async (name, down, t, view) => {
  const r = await page.evaluate(({ down, t, view }) => {
    demo.state.jacks = false; demo.plane.setJacks(false); demo.state.gearDown = !down; for (let i = 0; i < 100; i++) demo.step(0.05);
    demo.state.gearDown = down; for (let i = 0; i < Math.round(t / 0.05); i++) demo.step(0.05);
    if (view === 'under') {
      demo.scene.traverse((o) => { if (o.name === 'floor') o.visible = false; });
      demo.camera.position.set(0, -9, -0.6); demo.camera.up.set(0, 0, -1); demo.camera.lookAt(0, 1, -0.6);
    } else { cam([-1, 0.7, -1.2], -2.0, 0.02, 6); }
    demo.camera.updateMatrixWorld(); demo.renderer.render(demo.scene, demo.camera);
    const v = demo.plane.view; demo.camera.up.set(0, 1, 0); demo.scene.traverse((o) => { if (o.name === 'floor') o.visible = true; });
    return { gear: v.gear, doors: v.doors };
  }, { down, t, view });
  await shotNoRender(name);
  return r;
};
const up = await gearShot('gear-up-underside', false, 5, 'under');
check('gear up from below: legs up and every gear door shut', Object.values(up.gear).every((g) => g === 0) && Object.values(up.doors).every((d) => d === 0), JSON.stringify(up));
await gearShot('gear-retracting-doors-open', false, 0.4, 'side');
await gearShot('gear-retracting-mid', false, 1.5, 'side');
await page.evaluate(() => { demo.state.gearDown = true; demo.state.jacks = true; demo.plane.setJacks(true); for (let i = 0; i < 100; i++) demo.step(0.05); });
const TAIL = [0, 2.75, 3.55];
for (const night of [false, true]) {
  await page.evaluate((night) => { demo.state.night = night; Object.assign(demo.state.lights, { beacon: night, nav: night }); demo.step(0.01); }, night);
  for (const [v, az, el] of [['front', Math.PI, 0.05], ['side', -Math.PI / 2, 0.05], ['above', 0.0001, 1.4]]) {
    await page.evaluate(([t, az, el]) => { cam(t, az, el, 1.2); demo.step(0.3); demo.render(0); }, [TAIL, az, el]);
    await shotNoRender(`beacon-${v}-${night ? 'night' : 'day'}`);
  }
}
await page.evaluate(async () => {
  demo.state.night = false; demo.state.jacks = false; demo.plane.setJacks(false); Object.assign(demo.state.lights, { beacon: false, nav: false }); demo.step(0.01);
  const pt = new (await import('three')).Vector3(); demo.plane.levels.high.group.getObjectByName('pitot-tube').getWorldPosition(pt);
  const P = demo.plane.anchors?.pitot?.getWorldPosition?.(pt) || pt; demo.render(0); eye([P.x - 0.35, P.y - 0.08, P.z - 0.3], [P.x, P.y, P.z - 0.02]); demo.renderer.render(demo.scene, demo.camera);
});
await shotNoRender('pitot-close');
for (const [scheme, pi] of [['avioweave', 0], ['classic', 1]]) {
  await page.evaluate(async (pi) => { const L = await import('./src/models/needle/livery.js'); demo.plane.setLivery(L.LIVERY_PRESETS[pi]); }, pi);
  for (const [v, az, el] of [['side', -Math.PI / 2, 0.02], ['quarter', -2.5, 0.15], ['front', Math.PI, 0.03]]) {
    await page.evaluate(([az, el]) => { cam([0, 1.22, -3.45], az, el, 2.3); demo.render(0); }, [az, el]);
    await shotNoRender(`nose-${scheme}-${v}`);
  }
}
await page.evaluate(async () => { const L = await import('./src/models/needle/livery.js'); demo.plane.setLivery(L.LIVERY_PRESETS[0]); });

// ---- 4. prop heat, driven the way a user does it: M (Show systems) and H (prop heat), engine stopped and running,
// on every level; checked on the material and by counting blue pixels in the view of the propeller
const press = async (k) => { await page.locator('#scene').focus(); await page.keyboard.press(k); };
const blueAroundProp = () => page.evaluate(() => {
  demo.render(0.02);
  const gl = demo.renderer.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, px = new Uint8Array(W * H * 4);
  gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); let n = 0;
  for (let i = 0; i < px.length; i += 4) if (px[i + 2] > 170 && px[i + 2] > px[i] + 70 && px[i + 1] > px[i]) n++;
  return n;
});
for (const level of ['high', 'medium', 'low']) {
  for (const running of [false, true]) {
    await page.evaluate(({ level, running }) => {
      demo.state.night = false; demo.state.engine = running; demo.state.mode = 'sim'; demo.state.propHeat = false;
      for (let i = 0; i < (running ? 200 : 60); i++) demo.step(0.05);   // engine to its running rpm, or stopped
      demo.plane.setLevel(level); cam([0, 1.25, -3.6], -2.7, 0.08, 2.6);
    }, { level, running });
    const before = await blueAroundProp();
    await press('m'); await press('h');
    const r = await page.evaluate((level) => { demo.render(0.02); return { mode: demo.state.mode, propHeat: demo.state.propHeat, rpm: Math.round(demo.plane.view.rpm || 0), glow: demo.plane.levels[level].materials.propBoot.emissive.getHex() }; }, level);
    const after = await blueAroundProp();
    if (level === 'high' || level === 'low') await shotNoRender(`prop-heat-${level}-${running ? 'running' : 'stopped'}-show-systems`);
    await press('m');   // back to Realistic: boots plain black even with prop heat on
    const sim = await page.evaluate((level) => { demo.render(0.02); return demo.plane.levels[level].materials.propBoot.emissive.getHex(); }, level);
    const simBlue = await blueAroundProp();
    if (level === 'high' && !running) await shotNoRender('prop-heat-high-stopped-realistic');
    await press('h');
    check(`prop heat (keys M then H) ${level}, engine ${running ? 'running' : 'stopped'}: boots glow in Show systems (${before} -> ${after} blue px), none in Realistic`,
      r.mode === 'demo' && r.propHeat && r.glow !== 0 && after > before + 30 && sim === 0 && simBlue < before + 30 && (running ? r.rpm > 300 : r.rpm === 0), JSON.stringify({ ...r, before, after, sim, simBlue }));
  }
}
await page.evaluate(() => { demo.state.engine = false; demo.state.mode = 'sim'; demo.state.propHeat = false; for (let i = 0; i < 100; i++) demo.step(0.05); demo.plane.setLevel('high'); });

// ---- 5. lights at night: cockpit (strobe flash), front-left, rear; what each view sees
await page.evaluate(() => { demo.state.night = true; Object.assign(demo.state.lights, { nav: true, beacon: true, strobe: true }); });
const night = async (name, setView) => {
  const seen = await page.evaluate(async (setView) => {
    const V = await import('./src/models/needle/visibility.js');
    for (let t = 0; t < 40; t++) { demo.step(0.025); if (demo.plane.view.lit.strobeLeft) break; }
    (new Function('V', setView))(V); demo.render(0);
    return { ...demo.plane.levels.high.view.lightSeen };
  }, setView);
  await shotNoRender(`night-${name}`);
  return seen;
};
const seenCockpit = await night('cockpit', "const e = V.EYES.pilot; eye([e.x, e.y, e.z], [e.x - 1, e.y - 0.25, e.z - 0.6]);");
check('night cockpit: no tail light, tail strobe or beacon halo from the pilot seat', !(seenCockpit.tail > 0.5) && !(seenCockpit.strobeTail > 0.5) && !(seenCockpit.beacon > 0.5), JSON.stringify(seenCockpit));
const seenFL = await night('front-left', "cam([0, 1.2, 0], -2.35, 0.12, 24);");
check('night front-left: red nav seen, green not', seenFL.navLeft > 0.5 && !(seenFL.navRight > 0.5), JSON.stringify(seenFL));
const seenRear = await night('rear', "cam([0, 1.4, 0], 0.0001, 0.08, 24);");
check('night rear: white tail seen, red and green not', seenRear.tail > 0.5 && !(seenRear.navLeft > 0.5) && !(seenRear.navRight > 0.5), JSON.stringify(seenRear));

console.log('LOD table (preset, wings, worst region difference):'); for (const r of lodTable) console.log('  ', r.join(' | '));
check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
console.log(`${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
