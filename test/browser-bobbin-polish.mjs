// Browser test (Bobbin polish): the canopy is opaque cloth, the rip-stop and cell openings show up close, PBR on the
// parts, and the review screenshots, on a real GPU (Vulkan).
//   NODE_PATH=<playwright> node test/browser-bobbin-polish.mjs <hangar url> [shots dir]
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const [url = 'http://127.0.0.1:18795/avioweave-hangar/', out = 'test-shots/bobbin-polish'] = process.argv.slice(2);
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
await page.goto(url + '#bobbin');
await page.waitForFunction(() => window.demo && demo.plane && demo.model === 'bobbin');
await page.evaluate(() => {
  demo.setNight(false); demo.step(0);
  window.cam = (t, az, el, dist) => { demo.target.set(...t); Object.assign(demo.orbit, { az, el, dist }); demo.placeCamera(); };
  window.frame = () => { demo.renderer.render(demo.scene, demo.camera); const gl = demo.renderer.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, px = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); return { W, H, px }; };
});
const shot = (name) => page.locator('#scene').screenshot({ path: `${out}/${name}.png` });

// ---- 1. opaque: from below, against a magenta sky, no magenta inside the canopy's own silhouette
const opaque = await page.evaluate(async () => {
  const THREE = await import('three');
  demo.plane.setLevel('high'); demo.step(0); cam([0, 6, 0], -2.0, -0.6, 7);
  const L = demo.plane.levels.high, canopy = L.parts.canopy, hidden = [];
  const bg = demo.scene.background, fog = demo.scene.fog; demo.scene.fog = null;
  demo.scene.traverse((o) => { if ((o.isMesh || o.isLine || o.isSprite || o.isLineSegments) && o !== canopy && o.visible) { o.visible = false; hidden.push(o); } });
  const mat = canopy.material; canopy.material = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  demo.scene.background = new THREE.Color(0x000000); const mask = frame();
  canopy.material = mat; demo.scene.background = new THREE.Color(0xff00ff); const img = frame();
  for (const o of hidden) o.visible = true; demo.scene.background = bg; demo.scene.fog = fog;
  let inMask = 0, magenta = 0;
  for (let i = 0; i < mask.px.length; i += 4) if (mask.px[i] > 128) { inMask++; if (img.px[i] > 200 && img.px[i + 1] < 60 && img.px[i + 2] > 200) magenta++; }
  return { inMask, magenta, transparent: mat.transparent, opacity: mat.opacity };
});
check('canopy is opaque: no sky shows through it from below (magenta test)', opaque.inMask > 20000 && opaque.magenta === 0 && !opaque.transparent, JSON.stringify(opaque));

// ---- 2. rip-stop and cell openings, close up: fine texture with Surface detail on, dark openings along the leading edge
const cloth = await page.evaluate(async () => {
  const S = await import('./src/models/bobbin/shape.js');
  demo.plane.setLevel('high'); demo.step(0);
  const p = S.canopyPoint(0.22, 0.4, false); demo.plane.levels.high.parts.rig.localToWorld(p); window.CLOTH_AT = p.toArray();
  cam(window.CLOTH_AT, -2.6, -1.15, 0.9);
  const energy = (f) => { let e = 0, n = 0; const W = f.W, H = f.H; for (let y = H * 0.3 | 0; y < H * 0.7; y += 2) for (let x = W * 0.3 | 0; x < W * 0.7; x += 2) { const i = (y * W + x) * 4, j = i + 4, k = i + W * 4; const l = (q) => f.px[q] + f.px[q + 1] + f.px[q + 2]; e += Math.abs(l(i) - l(j)) + Math.abs(l(i) - l(k)); n++; } return e / n; };
  demo.setSurfaceDetail(false); const off = energy(frame()); demo.setSurfaceDetail(true); const on = energy(frame());
  return { off, on };
});
check('rip-stop: close-up cloth has fine texture with Surface detail on (pixel-to-pixel energy x1.3+)', cloth.on > cloth.off * 1.3, JSON.stringify(cloth));

// ---- 3. PBR: the frame and buckles read as metal (they change with the layer), the harness stays matte
const pbr = await page.evaluate(() => { const M = demo.plane.levels.high.materials; return { frame: M.frame.metalness, harness: M.harness.roughness, blade: M.blade.roughness, tank: M.tank.opacity }; });
check('PBR: metal frame, fabric harness, carbon blades, translucent tank', pbr.frame >= 0.8 && pbr.harness >= 0.8 && pbr.blade < 0.3 && pbr.tank < 0.9, JSON.stringify(pbr));

// ---- 4. screenshots
const V = {
  quarter: [[0, 2.5, 0], -2.4, 0.2, 12], 'pilot-34': [[0, 1.3, 0.1], -2.3, 0.15, 2.6], 'pilot-side': [[0, 1.2, 0.1], -Math.PI / 2, 0.05, 2.4],
  'pilot-front': [[0, 1.3, 0], Math.PI, 0.1, 2.4], 'feet-speedbar': [[0, 0.9, -0.5], -2.2, 0.25, 1.6], 'seat-harness': [[0.2, 1.15, 0.1], -1.9, 0.3, 1.3],
  'tank-engine': [[0, 0.95, 0.5], -0.5, 0.15, 1.4], 'canopy-close': 'cloth', 'canopy-le': 'le', 'canopy-below': [[0, 5, 0], -2.0, -0.5, 9],
};
const place = async (c) => page.evaluate(async (c) => {
  if (c === 'cloth') cam(window.CLOTH_AT, -2.6, -1.15, 0.9);
  else if (c === 'le') { const S = await import('./src/models/bobbin/shape.js'), p = S.canopyPoint(0.15, 0.03, false); demo.plane.levels.high.parts.rig.localToWorld(p); cam(p.toArray(), Math.PI * 0.9, -0.35, 1.4); }
  else cam(...c);
  demo.render(0);
}, c);
for (const [name, c] of Object.entries(V)) { await page.evaluate(() => demo.setSurfaceDetail(true)); await place(c); await shot(name); }
await page.evaluate(() => demo.setSurfaceDetail(false)); await place('cloth'); await shot('canopy-close-off');
await place('le'); await shot('canopy-le-off'); await page.evaluate(() => demo.setSurfaceDetail(true));
await page.evaluate((c) => { demo.setSurfaceDetail(true); demo.plane.setLevel('medium'); demo.step(0); cam(...c); demo.render(0); }, V.quarter); await shot('quarter-medium');
await page.evaluate(() => { demo.plane.setLevel('auto'); demo.step(0); });
check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
console.log(`\n${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
