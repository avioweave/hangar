// Browser checks and screenshots for Needle 0.6.3 surface detail.
//   NODE_PATH=<playwright> node test/browser-surface.mjs <hangar url> <shots dir> [<0.6.2 hangar url for the pixel check>]
// 1. off = pixel-identical to the 0.6.2 release (same camera, same paint), when a 0.6.2 tree is served
// 2. on: mean luminance of the airplane changes by at most 6 % (subtle)
// 3. seam pixels: darker on the documented seams, unchanged-ish 6 cm away
// 4. specular: a gloss highlight peak on the paint under the sun
// 5. metal parts metal, paint not (materials), finish per slot (metallic primary / accent)
// 6. perf: draw calls the same, frame time on / off reported
// 7. screenshots: 3 distances x 3 liveries (one metallic), sun and overcast; the registration under the seams
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const [url = 'http://127.0.0.1:18761/', out = 'shots', baseline = ''] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
let pass = 0, fail = 0;
const check = (name, ok, info = '') => { ok ? pass++ : fail++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info ? '  ' + info : ''}`); };
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];
async function open(u) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 760 } });
  page.setDefaultTimeout(240000);
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/avioweave-liveries\/catalog\.json/.test(m.location()?.url || '')) errors.push(m.text()); });
  await page.addInitScript(() => { const t = setInterval(() => { if (window.demo) { window.demo.stop(); window.demo.start = () => {}; clearInterval(t); } }, 5); });
  await page.goto(u);
  await page.waitForFunction(() => window.demo && demo.plane);
  await page.evaluate(() => {
    demo.state.night = false; Object.assign(demo.state.lights, { nav: false, beacon: false, strobe: false, landing: false, taxi: false, panel: false }); demo.step(0);
    window.cam = (t, az, el, dist) => { demo.target.set(...t); Object.assign(demo.orbit, { az, el, dist }); demo.placeCamera(); };
    window.frame = () => { demo.renderer.render(demo.scene, demo.camera); const gl = demo.renderer.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, px = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); return { W, H, px }; };
    window.lumAt = (f, x, y, r = 1) => { let s = 0, n = 0; for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const i = ((y + dy) * f.W + x + dx) * 4; s += 0.2126 * f.px[i] + 0.7152 * f.px[i + 1] + 0.0722 * f.px[i + 2]; n++; } return s / n; };
    window.screenOf = (x, y, z) => { const p = demo.target.clone().set(x, y, z); demo.plane.group.localToWorld(p); p.project(demo.camera); const gl = demo.renderer.getContext(); return [Math.round((p.x + 1) / 2 * gl.drawingBufferWidth), Math.round((p.y + 1) / 2 * gl.drawingBufferHeight)]; };
  });
  return page;
}
const page = await open(url);
const shot = (name) => page.locator('#scene').screenshot({ path: `${out}/${name}.png` });
const FIX = new URL('test/fixtures/', url).href;
const VIEWS = { quarter: [[0, 1.1, -0.4], -2.4, 0.25, 9], cowl: [[0, 1.2, -2.9], -2.2, 0.25, 2.4], wing: [[-1.8, 1.0, -1.0], -2.6, 0.7, 3.5], side: [[0, 1.3, 0.6], -Math.PI / 2, 0.08, 4.5] };
const LIVERIES = { avioweave: null, monarch: 'fleet/O37-Monarch/livery.json', 'charcoal-gold': 'preset' };
const paint = (p, name) => p.evaluate(async ({ name, src, fix }) => {
  demo.plane.setDesign?.(null);
  if (src === 'preset') demo.plane.setPreset('Charcoal & Gold');
  else if (src) await demo.plane.applyDesign(fix + src);
  else demo.plane.setPreset('AvioWeave');
  demo.plane.setLevel('high'); demo.step(0);
}, { name, src: LIVERIES[name], fix: FIX });

// ---- 1. off = 0.6.2 (or the baseline release's own off), pixel for pixel
if (baseline) {
  const old = await open(baseline);
  await page.evaluate(() => demo.setSurfaceDetail(false));
  await old.evaluate(() => demo.setSurfaceDetail?.(false));   // a 0.6.3+ baseline: compare its plain look too
  for (const liv of Object.keys(LIVERIES)) {
    await paint(page, liv); await paint(old, liv);
    for (const [v, c] of Object.entries(VIEWS)) {
      const grab = (p) => p.evaluate((c) => { cam(...c); const f = frame(); let h = 0; for (let i = 0; i < f.px.length; i += 1) h = (h * 31 + f.px[i]) >>> 0; return { h, W: f.W, H: f.H, px: Array.from(f.px.subarray(0, 0)) }; }, c);
      const a = await grab(page), b = await grab(old);
      let diff = -1;
      if (a.h !== b.h) diff = await (async () => {
        const da = await page.evaluate((c) => { cam(...c); return Array.from(frame().px); }, c), db = await old.evaluate((c) => { cam(...c); return Array.from(frame().px); }, c);
        let n = 0; for (let i = 0; i < da.length; i += 4) if (da[i] !== db[i] || da[i + 1] !== db[i + 1] || da[i + 2] !== db[i + 2]) n++; return n;
      })();
      check(`off = 0.6.2 pixel for pixel: ${liv} ${v}`, a.h === b.h, diff >= 0 ? `${diff} pixels differ` : '');
    }
  }
  await old.close();
} else console.log('     (no 0.6.2 url given: pixel check against the release skipped)');

// ---- 2. subtle: mean luminance of the airplane, on vs off (magenta background, floor hidden: only the airplane)
await paint(page, 'avioweave');
const lumDelta = await page.evaluate(async (views) => {
  const THREE = await import('three'), res = {};
  const bg = demo.scene.background, floor = demo.scene.getObjectByName('floor'); demo.scene.background = new THREE.Color(0xff00ff); if (floor) floor.visible = false;
  for (const [v, c] of Object.entries(views)) {
    cam(...c); const m = {};
    for (const on of [false, true]) {
      demo.setSurfaceDetail(on); const f = frame(); let s = 0, n = 0;
      for (let i = 0; i < f.px.length; i += 4) { if (f.px[i] > 240 && f.px[i + 1] < 20 && f.px[i + 2] > 240) continue; s += 0.2126 * f.px[i] + 0.7152 * f.px[i + 1] + 0.0722 * f.px[i + 2]; n++; }
      m[on] = s / n;
    }
    res[v] = +(((m.true - m.false) / m.false) * 100).toFixed(2);
  }
  demo.scene.background = bg; if (floor) floor.visible = true;
  return res;
}, VIEWS);
check(`on vs off: mean airplane luminance changes at most 6 % (${Object.entries(lumDelta).map(([k, v]) => `${k} ${v}%`).join(', ')})`, Object.values(lumDelta).every((d) => Math.abs(d) <= 6), JSON.stringify(lumDelta));

// ---- 3. seams where PANEL says: on - off luminance on the seam vs 6 cm away (side close-up and the wing from above)
const seams = await page.evaluate(async () => {
  const S = await import('./src/models/needle/shape.js'), D = await import('./src/models/needle/surface-detail.js');
  const side = (z, v) => { const q = S.section(z), y = q.bot + v * (q.top - q.bot); return [-(S.sideX(z, y) + 0.002), y, z]; };
  const res = [];
  const measure = (label, cam_, pts) => {
    cam(...cam_);
    demo.setSurfaceDetail(false); const off = frame(); demo.setSurfaceDetail(true); const on = frame();
    for (const [name, seamP, plainP] of pts) {
      const a = screenOf(...seamP), b = screenOf(...plainP);
      // the seam's contrast against plain skin 6 cm away, with and without detail (the darkest pixel within 2 px of
      // the seam point: the line is a pixel or two wide at this distance)
      const dark = (f) => { let m = 1e9; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) m = Math.min(m, lumAt(f, a[0] + dx, a[1] + dy, 0)); return m; };
      const cOn = lumAt(on, b[0], b[1], 1) - dark(on), cOff = lumAt(off, b[0], b[1], 1) - dark(off);
      res.push({ label, name, seam: +(cOn - cOff).toFixed(1), on: +cOn.toFixed(1), off: +cOff.toFixed(1) });
    }
  };
  measure('cowl', [[-0.3, 1.25, -2.9], -Math.PI / 2, 0.05, 1.5], [
    ['firewall', side(D.PANEL.firewall, 0.66), side(D.PANEL.firewall + 0.06, 0.66)],
    ['cowl split', side(-3.15, D.PANEL.cowlSplit.v), side(-3.15, D.PANEL.cowlSplit.v + 0.1)],
  ]);
  measure('aft', [[-0.3, 1.3, 1.0], -Math.PI / 2, 0.05, 1.8], [
    ['butt line 1.6', side(1.6, 0.3), side(1.66, 0.3)], ['butt line 0.35', side(0.35, 0.55), side(0.41, 0.55)],
  ]);
  const top = (s, c) => [-s, S.wingSurfaceY(s, c, true) + 0.002, S.wingLE(s) + c * S.wingChord(s)];
  measure('wing', [[-2.65, 1.1, -1.0], -Math.PI / 2 + 0.0001, 1.45, 2.0], [['rib 2.65', top(2.65, 0.4), top(2.72, 0.4)]]);
  return res;
});
for (const s of seams) check(`seam at ${s.name}: ${s.on} levels darker than the skin 6 cm away with detail on, ${s.off} without (>= +6)`, s.seam >= 6, JSON.stringify(s));
await page.evaluate(() => { cam([-0.3, 1.25, -2.9], -Math.PI / 2, 0.05, 1.5); demo.setSurfaceDetail(true); demo.render(0); }); await shot('seams-cowl-side-on');
await page.evaluate(() => { demo.setSurfaceDetail(false); demo.render(0); }); await shot('seams-cowl-side-off');

// ---- 4. a gloss highlight on the paint under the sun (peak luminance on the fuselage, on vs off)
const spec = await page.evaluate(async () => {
  const S = await import('./src/models/needle/shape.js'), res = {};
  cam([0, 1.3, -0.3], -1.0, 0.45, 5.5);
  for (const on of [false, true]) {
    demo.setSurfaceDetail(on); const f = frame(); let peak = 0;
    for (let z = -2.6; z < 2.4; z += 0.05) for (let v = 0.35; v < 0.98; v += 0.03) { const q = S.section(z), y = q.bot + v * (q.top - q.bot), p = screenOf(-(S.sideX(z, y) + 0.002), y, z); if (p[0] > 1 && p[1] > 1 && p[0] < f.W - 2 && p[1] < f.H - 2) peak = Math.max(peak, lumAt(f, p[0], p[1], 0)); }
    res[on] = +peak.toFixed(1);
  }
  return res;
});
check(`a gloss highlight on the paint: peak ${spec.true} with detail vs ${spec.false} without (>= +8)`, spec.true >= spec.false + 8, JSON.stringify(spec));

// ---- 5. materials: metal parts metal, paint finish per slot
const mats = await page.evaluate(() => {
  demo.setSurfaceDetail(true); const M = demo.plane.levels.high.materials;
  demo.plane.setPreset('Charcoal & Gold'); demo.step(0);
  const U = demo.plane.levels.high.materials.skin;
  return { metal: M.metal.metalness, rim: M.rim.metalness, tire: M.tire.roughness, env: !!M.skin.envMap, finish: demo.plane.view.livery.finish };
});
check('detail on: struts, hubs and pitot bare metal (metalness 1), tires dull rubber, environment map on the paint', mats.metal === 1 && mats.rim === 1 && mats.tire >= 0.9 && mats.env, JSON.stringify(mats));
check("Charcoal & Gold: metallic silver and gold, gloss charcoal", mats.finish.primary === 'metallic' && mats.finish.accent === 'metallic' && mats.finish.base === 'gloss');

// ---- 6. perf: on the real GPU when Chrome can reach one (Vulkan), else SwiftShader (relative only)
async function perfOn(p) {
  return p.evaluate(() => {
    cam([0, 1.1, -0.4], -2.4, 0.25, 9); demo.plane.setLevel('high');
    const gl = demo.renderer.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'), res = { gpu: e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : '?' };
    const time = (on, n) => { demo.setSurfaceDetail(on); for (let i = 0; i < 3; i++) demo.renderer.render(demo.scene, demo.camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
      const t = performance.now(); for (let i = 0; i < n; i++) { demo.renderer.render(demo.scene, demo.camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); } return (performance.now() - t) / n; };
    const n = /SwiftShader/.test(res.gpu) ? 6 : 120;
    const a = [time(false, n), time(true, n), time(false, n), time(true, n)];
    res.off = +Math.min(a[0], a[2]).toFixed(2); res.on = +Math.min(a[1], a[3]).toFixed(2);
    res.calls = { on: (demo.setSurfaceDetail(true), demo.plane.lodStats().high.drawCalls), off: (demo.setSurfaceDetail(false), demo.plane.lodStats().high.drawCalls) };
    demo.setSurfaceDetail(true);
    return res;
  });
}
let perf = null;
try {
  const gb = await chromium.launch({ args: ['--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist'] });
  const gp = await gb.newPage({ viewport: { width: 1440, height: 760 } });
  await gp.addInitScript(() => { const t = setInterval(() => { if (window.demo) { window.demo.stop(); window.demo.start = () => {}; clearInterval(t); } }, 5); });
  await gp.goto(url); await gp.waitForFunction(() => window.demo && demo.plane);
  await gp.evaluate(() => { window.cam = (t, az, el, dist) => { demo.target.set(...t); Object.assign(demo.orbit, { az, el, dist }); demo.placeCamera(); }; });
  perf = await perfOn(gp); await gb.close();
} catch (e) { console.log('     (no GPU browser: ' + e.message.slice(0, 80) + ')'); }
if (!perf || /SwiftShader/.test(perf.gpu)) perf = await perfOn(page);
const real = !/SwiftShader/.test(perf.gpu);
console.log(`     perf on ${perf.gpu}: high level, 1440 x 760, ${perf.off} ms/frame off, ${perf.on} ms on (+${(perf.on - perf.off).toFixed(2)} ms); draw calls ${perf.calls.off} / ${perf.calls.on}`);
check(`perf: no extra draw calls; ${real ? 'on the GPU the layer costs under 1 ms a frame' : 'SwiftShader frame time reported only'}`, perf.calls.on === perf.calls.off && (!real || perf.on - perf.off < 1), JSON.stringify(perf));

// ---- 7. screenshots: 3 distances x 3 liveries, sun and overcast; the tail number under the seams
for (const liv of Object.keys(LIVERIES)) {
  await paint(page, liv);
  for (const [d, c] of [['1.5m', [[-0.3, 1.2, -2.9], -2.3, 0.18, 1.5]], ['4m', [[-0.4, 1.1, -1.8], -2.25, 0.22, 4]], ['12m', [[0, 1.1, -0.4], -2.4, 0.25, 12]]]) {
    for (const sky of ['sun', 'overcast']) {
      await page.evaluate(({ c, sky }) => {
        const L = demo.scene.children.filter((o) => o.isLight);
        for (const l of L) { l.userData.i0 ??= l.intensity; l.intensity = l.userData.i0; if (sky === 'overcast') l.intensity = l.isHemisphereLight ? l.userData.i0 * 1.9 : l.userData.i0 * 0.15; }
        demo.setSurfaceDetail(true); cam(...c); demo.render(0);
      }, { c, sky });
      await shot(`detail-${liv}-${d}-${sky}`);
    }
  }
}
await page.evaluate(() => { for (const l of demo.scene.children.filter((o) => o.isLight)) l.intensity = l.userData.i0 ?? l.intensity; });
await paint(page, 'avioweave');
await page.evaluate(() => { demo.plane.setRegistration('N47AW'); cam([-0.3, 1.3, 1.6], -Math.PI / 2, 0.04, 1.2); demo.render(0); });   // the 1.6 m butt line runs through the 7
await shot('registration-under-seams');
check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
console.log(`${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
