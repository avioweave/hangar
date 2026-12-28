// Browser test for AeroWeave mask liveries on Needle: loads fixture designs, checks the rendered colors at known
// points (wingtips, fin tip, body ID box) and saves left / right / top / bottom shots for each design (and the low
// level from above).   node test/browser-livery.mjs <url> <shots dir>
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const [url = 'http://127.0.0.1:18761/', out = 'shots'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
let pass = 0, fail = 0;
const check = (name, ok, info = '') => { ok ? pass++ : fail++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info ? '  ' + info : ''}`); };

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 760 } });
page.setDefaultTimeout(180000);
const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(url);
await page.waitForFunction(() => window.demo && demo.plane);
// this suite checks where the mask paint lands; the surface-detail reflections (0.6.3) would put the studio's soft
// boxes on the sampled spots, so it runs with the plain paint (browser-surface.mjs covers the detail layer)
await page.evaluate(() => demo.setSurfaceDetail?.(false));
await page.evaluate(() => { demo.stop(); demo.state.night = false; Object.assign(demo.state.lights, { nav: false, beacon: false, strobe: false, landing: false, taxi: false }); demo.state.lineup = false; demo.plane.setLevel('high'); demo.render(0.1); });

const VIEWS = {
  left: { target: [0, 1.2, 0.2], az: -Math.PI / 2, el: 0.08, dist: 11 },
  right: { target: [0, 1.2, 0.2], az: Math.PI / 2, el: 0.08, dist: 11 },
  top: { target: [0, 1.0, 0.2], az: 0, el: 1.5, dist: 13.5 },
  bottom: { target: [0, 1.0, 0.2], az: Math.PI, el: 0, dist: 12, under: true },
};
async function shot(name, v) {
  await page.evaluate((v) => {
    demo.target.set(...v.target); Object.assign(demo.orbit, { az: v.az, el: v.el, dist: v.dist }); demo.placeCamera();
    if (v.under) {   // the demo's orbit stops just below the horizon: look straight up from under the floor, nose up the page
      demo.scene.traverse((o) => { if (o.userData.floor || /floor|ground|grid/i.test(o.name)) { o.userData.wasVisible ??= o.visible; o.visible = false; } });
      demo.camera.position.set(0, -11, 0.2); demo.camera.up.set(0, 0, -1); demo.camera.lookAt(0, 1, 0.2);
    }
    demo.render(0.05);
    if (v.under) { demo.camera.up.set(0, 1, 0); demo.scene.traverse((o) => { if (o.userData.wasVisible !== undefined) { o.visible = o.userData.wasVisible; delete o.userData.wasVisible; } }); }
  }, v);
  await page.locator('canvas').first().screenshot({ path: `${out}/${name}.png` });
}
/** rendered color (sRGB hex) at airplane points, read straight after a render */
async function colorsAt(points) {
  return page.evaluate((points) => {
    const r = demo.renderer, gl = r.getContext(), cam = demo.camera, V = demo.target.clone();
    demo.render(0.0);
    const size = r.getDrawingBufferSize(new V.constructor()), px = new Uint8Array(4);
    return points.map(([x, y, z]) => {
      const p = V.clone().set(x, y, z); demo.plane.group.localToWorld(p); p.project(cam);
      const sx = Math.round((p.x + 1) / 2 * size.x), sy = Math.round((p.y + 1) / 2 * size.y);
      gl.readPixels(sx, sy, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      return [px[0], px[1], px[2]];
    });
  }, points);
}
const redish = ([r, g, b]) => r > 60 && r > g * 2.2 && r > b * 1.8;
// (0.6.1: the wing root now has 1.5 degrees of incidence and reads a little darker from above: base white is ~150-170)
const whitish = ([r, g, b]) => Math.min(r, g, b) > 135 && Math.max(r, g, b) - Math.min(r, g, b) < 40;

const DESIGNS = ['C09-Tailored-Tip', 'C02-Spearpoint', 'O37-Monarch'];
for (const id of DESIGNS) {
  const d = await page.evaluate(async (u) => { const d = await demo.plane.applyDesign(u); demo.render(0.05); return { id: d.id, colors: d.colors, on: demo.plane.liveryUniforms.liveryOn.value, view: demo.plane.view.design }; }, new URL(`test/fixtures/liveries/${id}/livery.json`, url).href);
  check(`${id}: design applied`, d.on === 1 && d.view?.id === d.id, JSON.stringify(d.view));
  for (const [name, v] of Object.entries(VIEWS)) await shot(`livery-${id}-${name}`, v);
  if (id === 'C09-Tailored-Tip') {
    // top view: both wingtips red near the leading edge, wing roots white; left view: body ID box white
    await page.evaluate((v) => { demo.target.set(...v.target); Object.assign(demo.orbit, { az: v.az, el: v.el, dist: v.dist }); demo.placeCamera(); }, VIEWS.top);
    const [tl, tr, rl, rr] = await colorsAt([[-4.8, 1.5, -0.85], [4.8, 1.5, -0.85], [-1.3, 1.1, -1.0], [1.3, 1.1, -1.0]]);
    check('C09 top: both wingtips primary red', redish(tl) && redish(tr), JSON.stringify([tl, tr]));
    check('C09 top: wing roots base white', whitish(rl) && whitish(rr), JSON.stringify([rl, rr]));
    for (const side of ['left', 'right']) {
      await page.evaluate((v) => { demo.target.set(...v.target); Object.assign(demo.orbit, { az: v.az, el: v.el, dist: v.dist }); demo.placeCamera(); }, VIEWS[side]);
      const [fin] = await colorsAt([[side === 'left' ? -0.06 : 0.06, 2.62, 3.5]]);
      check(`C09 ${side}: fin tip primary red`, redish(fin), JSON.stringify(fin));
    }
    await page.evaluate(() => demo.plane.setLevel('low'));
    await shot(`livery-${id}-low-top`, VIEWS.top);
    await page.evaluate((v) => { demo.target.set(...v.target); Object.assign(demo.orbit, { az: v.az, el: v.el, dist: v.dist }); demo.placeCamera(); }, VIEWS.top);
    const [ll, lr] = await colorsAt([[-4.8, 1.5, -0.85], [4.8, 1.5, -0.85]]);
    check('C09 low level: wingtips red too', redish(ll) && redish(lr), JSON.stringify([ll, lr]));
    await page.evaluate(() => demo.plane.setLevel('medium'));
    await page.evaluate((v) => { demo.target.set(...v.target); Object.assign(demo.orbit, { az: v.az, el: v.el, dist: v.dist }); demo.placeCamera(); }, VIEWS.top);
    const [ml, mr] = await colorsAt([[-4.8, 1.5, -0.85], [4.8, 1.5, -0.85]]);
    check('C09 medium level: wingtips red too', redish(ml) && redish(mr), JSON.stringify([ml, mr]));
    await page.evaluate(() => demo.plane.setLevel('high'));
  }
}
const back = await page.evaluate(() => { demo.plane.setDesign(null); demo.render(0.05); return { on: demo.plane.liveryUniforms.liveryOn.value, pattern: demo.plane.livery.pattern }; });
check('setDesign(null): the procedural pattern is back', back.on === 0 && !!back.pattern, JSON.stringify(back));
await shot('livery-off-left', VIEWS.left);
check('no page errors', errors.length === 0, errors.join(' | '));
console.log(`${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
