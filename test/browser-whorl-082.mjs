// Browser test (0.8.3): Whorl's surface layer on a real GPU (Vulkan).
//   NODE_PATH=<playwright> node test/browser-whorl-082.mjs <hangar url> [shots dir]
// 1. seams show: at high a body joint is darker than skin 8 cm away with Surface detail on, not with it off
// 2. medium: the same joint fainter (cavity only); low: nothing
// 3. the exhaust stain: darker behind the stack (3-25 %) with the stain on vs a fresh cowling; the left side unchanged
// 4. metal: the rotor head reflects (its pixels change with the layer on)
// 5. Surface detail off is stable (stain switch makes no difference); no page errors
// 6. screenshots: 3/4 on / off, cowl and exhaust, fuel cap, boom rivets, rotor head, skids and step, door hinges, medium
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const [url = 'http://127.0.0.1:18795/avioweave-hangar/', out = 'test-shots/whorl-082'] = process.argv.slice(2);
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
await page.goto(url + '#whorl');
await page.waitForFunction(() => window.demo && demo.plane && demo.model === 'whorl');
await page.evaluate(async () => {
  demo.setNight(false); demo.step(0);
  window.B = await import('./src/models/whorl/build.js'); window.SD = await import('./src/models/whorl/surface-detail.js');
  window.cam = (t, az, el, dist) => { demo.target.set(...t); Object.assign(demo.orbit, { az, el, dist }); demo.placeCamera(); };
  window.frame = () => { demo.renderer.render(demo.scene, demo.camera); const gl = demo.renderer.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, px = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); return { W, H, px }; };
  window.lumAt = (f, [x, y], r = 1) => { let s = 0, n = 0; for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const i = ((y + dy) * f.W + x + dx) * 4; s += 0.2126 * f.px[i] + 0.7152 * f.px[i + 1] + 0.0722 * f.px[i + 2]; n++; } return s / n; };
  window.screenOf = (v) => { const p = v.clone(); demo.plane.group.localToWorld(p); p.project(demo.camera); const gl = demo.renderer.getContext(); return [Math.round((p.x + 1) / 2 * gl.drawingBufferWidth), Math.round((p.y + 1) / 2 * gl.drawingBufferHeight)]; };
  window.side = () => (demo.camera.position.x >= 0 ? 1 : -1);
});
const shot = (name) => page.locator('#scene').screenshot({ path: `${out}/${name}.png` });

// ---- 1, 2. a seam (the boom attach joint at z 2.3 and the cabin's aft joint at 1.7): contrast vs 8 cm away, per level
const seam = (level) => page.evaluate((level) => {
  demo.plane.setLevel(level); demo.step(0); cam([0, 1.45, 2.0], -Math.PI / 2, 0.05, 1.6);
  const pts = [[1.7, 0.4], [1.7, 0.6], [2.3, 0.4], [2.3, 0.6]];
  // the seam's own darkening: (seam on / off) against (skin 8 cm away on / off), in % (lighting and the
  // environment map change both alike)
  const grab = (on) => { demo.setSurfaceDetail(on); const f = frame(); return pts.map(([z, v]) => [lumAt(f, screenOf(B.skinPoint(side(), z, v))), lumAt(f, screenOf(B.skinPoint(side(), z + 0.08, v)))]); };
  const off = grab(false), on = grab(true);
  const d = on.map(([s, n], i) => 100 * (1 - (s / off[i][0]) / (n / off[i][1])));
  return { on: d.reduce((a, b) => a + b) / d.length, off: 0 };
}, level);
const sh = await seam('high'), sm = await seam('medium'), sl = await seam('low');
check('high: body seams show with Surface detail on (the joint darkens 5 %+ more than skin 8 cm away)', sh.on > 5, `${sh.on.toFixed(1)} %`);
check('medium: a fainter seam (cavity only)', sm.on > 1 && sm.on < sh.on, `${sm.on.toFixed(1)} % vs high ${sh.on.toFixed(1)} %`);
check('low: no seams', Math.abs(sl.on) < 1, `${sl.on.toFixed(1)} %`);

// ---- 3. the stain on the cowling behind the exhaust (right side), fresh vs stained; the left side unchanged
const stain = await page.evaluate(() => {
  demo.plane.setLevel('high'); demo.setSurfaceDetail(true); demo.step(0);
  const C = SD.COWL_PANEL, pts = [0.87, 0.91, 0.95].map((t) => B.cowlPoint(t, C.exhaust.a + 0.02, 0.003));
  const meas = (az) => { cam([0, 2.1, 1.0], az, 0.35, 2.4); demo.plane.setStain(false); let f = frame(); const fresh = pts.map((p) => lumAt(f, screenOf(p), 2)); demo.plane.setStain(true); f = frame(); const on = pts.map((p) => lumAt(f, screenOf(p), 2)); return 1 - on.reduce((a, b) => a + b) / fresh.reduce((a, b) => a + b); };
  const right = meas(Math.PI / 2 + 0.5);
  const leftPts = pts.map((p) => p.clone().setX(-p.x)); cam([0, 2.1, 1.0], -Math.PI / 2 - 0.5, 0.35, 2.4);
  demo.plane.setStain(false); let f = frame(); const a = leftPts.map((p) => lumAt(f, screenOf(p), 2)); demo.plane.setStain(true); f = frame(); const b = leftPts.map((p) => lumAt(f, screenOf(p), 2));
  return { right, left: Math.abs(1 - b.reduce((x, y) => x + y) / a.reduce((x, y) => x + y)) };
});
check('exhaust stain: the cowling behind the stack 3-25 % darker; the left side unchanged', stain.right > 0.03 && stain.right < 0.25 && stain.left < 0.005, `right ${(stain.right * 100).toFixed(1)} %, left ${(stain.left * 100).toFixed(2)} %`);
const offStable = await page.evaluate(() => { demo.setSurfaceDetail(false); demo.plane.setStain(false); const a = frame(); demo.plane.setStain(true); const b = frame(); let d = 0; for (let i = 0; i < a.px.length; i++) d += Math.abs(a.px[i] - b.px[i]); demo.setSurfaceDetail(true); return d; });
check('Surface detail off: the stain switch changes nothing', offStable === 0, `${offStable}`);

// ---- 4. the rotor head is metal: its pixels change when the layer is on
const metal = await page.evaluate(() => { cam([0, 2.55, 0], -2.4, 0.15, 1.7); const f0 = (demo.setSurfaceDetail(false), frame()), f1 = (demo.setSurfaceDetail(true), frame()); const p = screenOf(new (demo.target.constructor)(0, 2.68, -0.05)); return { off: lumAt(f0, p, 3), on: lumAt(f1, p, 3) }; });
check('rotor head: bare steel reflects and stays light (not black: 60 %+ of its plain look)', Math.abs(metal.on - metal.off) > 3 && metal.on > 0.6 * metal.off, JSON.stringify(metal));

// ---- 6. screenshots (high, surface detail on unless noted)
const V = {
  quarter: [[0, 1.3, 0.8], 2.4, 0.22, 11.5], cowl: [[0.3, 2.2, 1.0], Math.PI / 2 - 0.45, 0.4, 1.9], fuelcap: [[0.5, 1.6, 1.3], Math.PI / 2 - 0.2, 0.05, 1.0],
  rivets: [[0, 1.45, 3.0], Math.PI / 2, 0.05, 1.8], rotor: [[0, 2.55, 0], -2.4, 0.15, 1.7], skids: [[0.9, 0.3, -0.1], 2.0, 0.25, 2.2], hinges: [[0.75, 1.2, -1.15], 2.3, 0.1, 1.3],
};
for (const [name, c] of Object.entries(V)) { await page.evaluate((c) => { cam(...c); demo.render(0); }, c); await shot(name); }
await page.evaluate((c) => { demo.setSurfaceDetail(false); cam(...c); demo.render(0); }, V.quarter); await shot('quarter-off');
await page.evaluate((c) => { demo.setSurfaceDetail(false); cam(...c); demo.render(0); }, V.cowl); await shot('cowl-off');
await page.evaluate((c) => { demo.setSurfaceDetail(true); demo.plane.setLevel('medium'); demo.step(0); cam(...c); demo.render(0); }, [[0, 1.45, 2.0], Math.PI / 2, 0.05, 3]); await shot('medium-boom');
await page.evaluate(() => { demo.plane.setLevel('auto'); demo.step(0); });
check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
console.log(`\n${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
