// Browser test (0.6.6): the far and dot stages look the same as the low level at their use distance (mean color of
// the model's pixels and its pixel count), lights still show on the dot at night, and auto switching follows the
// camera in the real page. node test/browser-lod.mjs <url> [shots dir]
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');

const url = process.argv[2] || 'http://127.0.0.1:18790/avioweave-hangar/';
const out = process.argv[3] || 'test-shots/lod';
mkdirSync(out, { recursive: true });
let pass = 0, fail = 0;
const check = (name, ok, info = '') => { ok ? pass++ : fail++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info ? '  ' + info : ''}`); };
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 760 } });
page.setDefaultTimeout(240000);
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error' && !/avioweave-liveries\/catalog\.json/.test(m.location()?.url || '')) errors.push(m.text()); });
await page.addInitScript(() => { const t = setInterval(() => { if (window.demo) { window.demo.stop(); window.demo.start = () => {}; clearInterval(t); } }, 5); });
await page.goto(url);
await page.waitForFunction(() => window.demo && demo.plane);
await page.evaluate(() => {
  window.frame = () => { demo.renderer.render(demo.scene, demo.camera); const gl = demo.renderer.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, px = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); return { W, H, px }; };
  // the camera distance that gives a 50-degree camera's screen size at `at` meters
  window.rawFor = (at) => at * Math.tan(25 * Math.PI / 180) / Math.tan(demo.camera.fov / 2 * Math.PI / 180) * (demo.camera.zoom || 1);
  window.setup = (night) => {
    demo.setNight(night); Object.assign(demo.state.lights, { nav: night, beacon: false, strobe: false, landing: false, taxi: false, panel: false, searchlight: false });
    demo.step(0); demo.step(0.01);
    demo.scene.getObjectByName('floor').visible = false;
  };
  // mean color and count of the pixels that differ from the sky; the model framed at the screen center
  // ink = the summed difference from the sky over the model's pixels: what a model a few pixels big adds to the view
  // (coverage x color), so edge pixels count by how much of them the model covers
  window.measure = (stage, at, az = -2.35) => {
    demo.plane.setLevel(stage);
    demo.target.set(0, 1.0, 0); Object.assign(demo.orbit, { az, el: 0.3, dist: rawFor(at) }); demo.placeCamera();
    const f = frame(), bg = [f.px[0], f.px[1], f.px[2]];
    let n = 0, r = 0, g = 0, bl = 0; const ink = [0, 0, 0];
    for (let i = 0; i < f.px.length; i += 4) {
      const d = Math.abs(f.px[i] - bg[0]) + Math.abs(f.px[i + 1] - bg[1]) + Math.abs(f.px[i + 2] - bg[2]);
      if (d > 12) { n++; r += f.px[i]; g += f.px[i + 1]; bl += f.px[i + 2]; for (let k = 0; k < 3; k++) ink[k] += bg[k] - f.px[i + k]; }
    }
    return { n, ink: ink.map(Math.round), bgc: bg, mean: n ? [r / n, g / n, bl / n].map((x) => +x.toFixed(1)) : [0, 0, 0], bg, level: demo.plane.level };
  };
});
const shot = (name) => page.locator('#scene').screenshot({ path: `${out}/${name}.png` });
const FIX = new URL('test/fixtures/', url).href;
const CASES = [
  ['needle', 'default', null], ['needle', 'charcoal-gold', 'preset:Charcoal & Gold'], ['needle', 'monarch', 'design:fleet/O37-Monarch/livery.json'],
  ['whorl', 'default', null], ['whorl', 'preset', 'preset:1'], ['bobbin', 'default', null],
];
const D = { needle: { far: 200, dot: 800 }, whorl: { far: 200, dot: 800 }, bobbin: { far: 260, dot: 900 } };
const diff = (a, b) => Math.max(...a.map((x, i) => Math.abs(x - b[i])));
for (const [model, name, paint] of CASES) {
  await page.evaluate(async ([model, paint, fix]) => {
    if (demo.model !== model) demo.setModel(model);
    if (paint?.startsWith('preset:')) { const v = paint.slice(7); demo.plane.setPreset(/^\d+$/.test(v) ? demo.plane.paint.presets[+v].name : v); }
    if (paint?.startsWith('design:')) await demo.plane.applyDesign(fix + paint.slice(7));
    setup(false);
  }, [model, paint, FIX]);
  const r = await page.evaluate(([f, d]) => ({ lowF: measure('low', f), far: measure('far', f), lowD: measure('low', d), dot: measure('dot', d) }), [D[model].far, D[model].dot]);
  // far vs low at the far distance: the same pixels, nearly
  check(`${model} ${name}: far looks like low at ${D[model].far} m (mean color within 10, pixel count within 15 %)`,
    diff(r.far.mean, r.lowF.mean) <= 10 && Math.abs(r.far.n - r.lowF.n) <= 0.15 * r.lowF.n && r.lowF.n > 20,
    `low ${r.lowF.mean} (${r.lowF.n} px), far ${r.far.mean} (${r.far.n} px)`);
  const inkErr = Math.hypot(...r.dot.ink.map((x, i) => x - r.lowD.ink[i])) / Math.max(1, Math.hypot(...r.lowD.ink));
  check(`${model} ${name}: dot looks like low at ${D[model].dot} m (ink, coverage x color against the sky, within 30 %)`,
    inkErr <= 0.3 && r.lowD.n > 3, `low ink ${r.lowD.ink} (${r.lowD.n} px, mean ${r.lowD.mean}), dot ink ${r.dot.ink} (${r.dot.n} px, mean ${r.dot.mean}), error ${(inkErr * 100).toFixed(0)} %`);
  if (name === 'default' || name === 'monarch') {
    // close-up of each stage, for the eye: the same framing at 1/10 the distance
    for (const st of ['low', 'far', 'dot']) { await page.evaluate(([st, d]) => { measure(st, d / 10); }, [st, D[model].far]); await shot(`${model}-${name}-${st}-close`); }
  }
  if (paint?.startsWith('design:')) await page.evaluate(() => demo.plane.setDesign(null));
}
// night: the dot still shows the nav lights (red and green glows)
const night = await page.evaluate(() => {
  demo.setModel('needle'); setup(true);
  const m = measure('dot', 800, -Math.PI + 1e-4), f = frame(); let red = 0, green = 0;   // seen from straight ahead: both nav lights face it
  for (let i = 0; i < f.px.length; i += 4) { if (f.px[i] > 90 && f.px[i] > f.px[i + 1] + 40) red++; if (f.px[i + 1] > 90 && f.px[i + 1] > f.px[i] + 40) green++; }
  return { red, green, m };
});
await shot('needle-night-dot');
check('night: the dot keeps the nav lights (red and green glows)', night.red > 0 && night.green > 0, JSON.stringify({ red: night.red, green: night.green }));
// auto switching in the page as the orbit distance changes (the demo camera's 35-degree lens)
const auto = await page.evaluate(() => {
  setup(false); demo.plane.setLevel('auto');
  return [10, 60, 150, 400, 1400, 400, 150, 60, 10].map((at) => { demo.target.set(0, 1, 0); Object.assign(demo.orbit, { az: -2.35, el: 0.3, dist: rawFor(at) }); demo.placeCamera(); frame(); return demo.plane.level; });
});
check('auto: the page switches high -> medium -> low -> far -> dot and back as the camera moves', JSON.stringify(auto) === JSON.stringify(['high', 'medium', 'low', 'far', 'dot', 'far', 'low', 'medium', 'high']), auto.join(' '));
check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
