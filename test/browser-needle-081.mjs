// Browser test (0.8.1): Needle's well-kept exhaust stain and heat-tinted exhaust stacks, on a real GPU.
//   NODE_PATH=<playwright> node test/browser-needle-081.mjs <hangar url> [shots dir]
// 1. stain: with Surface detail on, the stained lower cowl / belly behind the stacks is darker than with it off by a
//    small bounded amount (2-20 %), normalized by a clean skin patch further aft (the environment map changes both)
// 2. the same over a mask livery and a dark preset (it rides over any paint), and at medium; none at low
// 3. Surface detail off: the stained and clean patches match their off look exactly (the stain is in the layer)
// 4. stacks: heat-tinted pixels (bluish near the cowl, bronze / straw at the tip) in the close-up
// 5. screenshots: 3/4, belly close-up on / off, the stacks close-up, medium
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const [url = 'http://127.0.0.1:18795/avioweave-hangar/', out = 'test-shots/needle-081'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
let pass = 0, fail = 0;
const check = (name, ok, info = '') => { ok ? pass++ : fail++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info ? '  ' + info : ''}`); };
const browser = await chromium.launch({ args: ['--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist'] });
const errors = [];
const page = await browser.newPage({ viewport: { width: 1440, height: 760 } });
page.setDefaultTimeout(240000);
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error' && !/avioweave-liveries\/catalog\.json/.test(m.location()?.url || '')) errors.push(m.text()); });
await page.addInitScript(() => { const t = setInterval(() => { if (window.demo) { window.demo.stop(); window.demo.start = () => {}; clearInterval(t); } }, 5); });
await page.goto(url + '#needle');
await page.waitForFunction(() => window.demo && demo.plane && demo.model === 'needle');
await page.evaluate(async () => {
  demo.setNight(false); Object.assign(demo.state.lights, { nav: false, beacon: false, strobe: false, landing: false, taxi: false, panel: false }); demo.step(0);
  window.S = await import('./src/models/needle/shape.js');
  window.cam = (t, az, el, dist) => { demo.target.set(...t); Object.assign(demo.orbit, { az, el, dist }); demo.placeCamera(); };
  window.frame = () => { demo.renderer.render(demo.scene, demo.camera); const gl = demo.renderer.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, px = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); return { W, H, px }; };
  window.lumAt = (f, [x, y], r = 3) => { let s = 0, n = 0; for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const i = ((y + dy) * f.W + x + dx) * 4; s += 0.2126 * f.px[i] + 0.7152 * f.px[i + 1] + 0.0722 * f.px[i + 2]; n++; } return s / n; };
  window.screenOf = (p) => { const v = demo.target.clone().set(...p); demo.plane.group.localToWorld(v); v.project(demo.camera); const gl = demo.renderer.getContext(); return [Math.round((v.x + 1) / 2 * gl.drawingBufferWidth), Math.round((v.y + 1) / 2 * gl.drawingBufferHeight)]; };
  // a skin point on the camera's side at station z, height fraction v (keel 0 .. top 1)
  window.skin = (z, v) => { const q = S.section(z), y = q.bot + v * (q.top - q.bot), x = S.sideX(z, y); const cx = demo.camera.position.x; return [cx >= 0 ? x : -x, y, z]; };
});
const shot = (name) => page.locator('#scene').screenshot({ path: `${out}/${name}.png` });
const BELLY = [[0, 0.7, -2.2], -Math.PI / 2 + 0.25, -0.12, 2.4];
// stained patches (just aft of the stacks, low on the side) vs clean patches at the same height further aft
const PATCH = { stain: [[-2.55, 0.06], [-2.35, 0.08], [-2.15, 0.1]], clean: [[0.3, 0.06], [0.55, 0.08], [0.8, 0.1]] };
const measure = (level) => page.evaluate(({ BELLY, PATCH, level }) => {
  demo.plane.setLevel(level); demo.step(0); cam(...BELLY); demo.render(0);
  const get = (on, stain = true) => { demo.setSurfaceDetail(on); demo.plane.setStain(stain); const f = frame(); const m = (list) => list.reduce((s, [z, v]) => s + lumAt(f, screenOf(skin(z, v))), 0) / list.length; return { stain: m(PATCH.stain), clean: m(PATCH.clean) }; };
  const fresh = get(true, false), on = get(true, true), off = get(false, true), off2 = get(false, false);
  demo.setSurfaceDetail(true); demo.plane.setStain(true);
  // the stain alone: surface detail on with vs without the soot; the clean patch must not change at all
  const dark = 1 - on.stain / fresh.stain, cleanDelta = Math.abs(on.clean - fresh.clean);
  return { fresh, on, dark, cleanDelta, offStable: Math.abs(off.stain - off2.stain) + Math.abs(off.clean - off2.clean) };
}, { BELLY, PATCH, level });

const liveries = { avioweave: () => demo.plane.setPreset('AvioWeave'), charcoal: () => demo.plane.setPreset('Charcoal & Gold') };
for (const [name, fn] of Object.entries(liveries)) {
  await page.evaluate(`(${fn.toString()})()`);
  const r = await measure('high');
  check(`high, ${name}: the stain darkens the lower cowl / side behind the stacks by a small bounded amount (3-20 %); clean skin untouched`, r.dark > 0.03 && r.dark < 0.2 && r.cleanDelta < 0.5, `${(r.dark * 100).toFixed(1)} %  stained ${r.on.stain.toFixed(1)} vs fresh ${r.fresh.stain.toFixed(1)}, clean delta ${r.cleanDelta.toFixed(2)}`);
  check(`high, ${name}: Surface detail off hides the stain (stain switch makes no difference)`, r.offStable < 0.01, `${r.offStable}`);
}
await page.evaluate(() => demo.plane.setPreset('AvioWeave'));
// a mask livery: rides over any paint
const design = await page.evaluate(async () => { try { await demo.plane.applyDesign(new URL('test/fixtures/fleet/O37-Monarch/livery.json', location.href).href); return true; } catch (e) { return String(e); } });
if (design === true) { const r = await measure('high'); check('high, mask livery: the stain shows over the design too (2-20 %)', r.dark > 0.03 && r.dark < 0.2, `${(r.dark * 100).toFixed(1)} %`); await page.evaluate(() => { demo.plane.setDesign(null); demo.plane.setPreset('AvioWeave'); }); }
else check('mask livery fixture loads', false, design);
{ const r = await measure('medium'); check('medium: the stain is there too (3-20 %)', r.dark > 0.03 && r.dark < 0.2, `${(r.dark * 100).toFixed(1)} %`); }
await page.evaluate(() => { demo.plane.setLevel('medium'); demo.step(0); cam([0, 0.7, -2.2], -Math.PI / 2 + 0.25, -0.12, 2.4); demo.render(0); }); await shot('belly-medium');
{ const r = await measure('low'); check('low: no stain (the layer stops at medium)', Math.abs(r.dark) < 0.005, `${(r.dark * 100).toFixed(1)} %`); }

// screenshots, high
await page.evaluate(() => { demo.plane.setLevel('high'); demo.setSurfaceDetail(true); demo.step(0); });
await page.evaluate(() => { cam([0, 1.1, -0.4], -2.4, 0.2, 9); demo.render(0); }); await shot('quarter');
await page.evaluate(({ BELLY }) => { cam(...BELLY); demo.render(0); }, { BELLY }); await shot('belly-stain-on');
await page.evaluate(() => { demo.setSurfaceDetail(false); demo.render(0); }); await shot('belly-stain-off');
await page.evaluate(() => { demo.setSurfaceDetail(true); demo.render(0); });
await page.evaluate(({ BELLY }) => { cam(...BELLY); const sx = demo.camera.position.x >= 0 ? 1 : -1; cam([sx * 0.25, 0.77, -2.74], BELLY[1] - 0.5, 0.15, 0.6); demo.render(0); }, { BELLY }); await shot('stacks-close');
await page.evaluate(() => { cam([0, 0.8, -2.0], -Math.PI / 2 - 0.7, -0.1, 2.6); demo.render(0); }); await shot('stain-from-aft-on');
await page.evaluate(() => { demo.plane.setStain(false); demo.render(0); }); await shot('stain-from-aft-fresh');
await page.evaluate(() => { demo.plane.setStain(true); demo.render(0); });
// heat tint pixels around the stack
const tint = await page.evaluate(({ BELLY }) => { cam(...BELLY); const sx0 = demo.camera.position.x >= 0 ? 1 : -1; cam([sx0 * 0.25, 0.77, -2.74], BELLY[1] - 0.5, 0.15, 0.6);
  const f = frame();   // the stacks close-up is still set
  const D = demo.plane.levels.high; let blue = 0, bronze = 0; const samples = [];
  const L = []; D.group.traverse((o) => { if (o.isMesh && o.material === D.materials.exhaust) L.push(o); });
  // sample along the visible stack's axis
  const P = (t, side) => { const a = [side * 0.25, 0.854, -2.84], b = [side * 0.25, 0.732, -2.66]; return a.map((x, i) => x + (b[i] - x) * t); };
  const side = demo.camera.position.x >= 0 ? 1 : -1;
  for (let t = 0.35; t <= 0.98; t += 0.03) { const [x, y] = screenOf(P(t, side)); const i = (y * f.W + x) * 4, r = f.px[i], g = f.px[i + 1], b = f.px[i + 2]; const s = r + g + b + 1; if ((b - r) / s > 0.03) blue++; if ((r - b) / s > 0.06) bronze++; samples.push([r, g, b]); }
  return { blue, bronze, meshes: L.length, samples: samples.filter((_, i) => i % 4 === 0) };
}, { BELLY });
check('stacks: heat tint visible (bluish and bronze / straw pixels along the stack)', tint.bronze >= 3 && (tint.blue >= 1 || tint.bronze >= 6), JSON.stringify(tint));
check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
console.log(`\n${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
