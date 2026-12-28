// Browser test (0.6.7 polish): nose vs body brightness, the canopy seal, nav-light glow on the skin, the spinning
// prop's faint tip ring, and Whorl's low / far windows and blades. node test/browser-polish.mjs <url> [shots dir]
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');

const url = process.argv[2] || 'http://127.0.0.1:18790/avioweave-hangar/';
const out = process.argv[3] || 'test-shots/polish';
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
await page.evaluate(async () => {
  window.S = await import(new URL('src/models/needle/shape.js', location.href).href);
  window.cam = (t, az, el, dist) => { demo.target.set(...t); Object.assign(demo.orbit, { az, el, dist }); demo.placeCamera(); };
  window.frame = () => { demo.renderer.render(demo.scene, demo.camera); const gl = demo.renderer.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, px = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); return { W, H, px }; };
  window.P = (v) => { const p = v.clone(); p.project(demo.camera); const gl = demo.renderer.getContext(); return [Math.round((p.x + 1) / 2 * gl.drawingBufferWidth), Math.round((p.y + 1) / 2 * gl.drawingBufferHeight)]; };
  window.M = (x, y, z) => { const v = demo.target.clone().set(x, y, z); demo.plane.group.localToWorld(v); return P(v); };
  window.rgb = (f, [x, y], r = 2) => { const c = [0, 0, 0]; let n = 0; for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const i = ((y + dy) * f.W + x + dx) * 4; c[0] += f.px[i]; c[1] += f.px[i + 1]; c[2] += f.px[i + 2]; n++; } return c.map((v) => v / n); };
  window.lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  window.lights = (o) => { Object.assign(demo.state.lights, { nav: false, beacon: false, strobe: false, taxi: false, landing: false, panel: false, searchlight: false }, o); demo.step(0); demo.step(0.01); };
});
const shot = (name) => page.locator('#scene').screenshot({ path: `${out}/${name}.png` });

// 1. nose: the cowl beside the body, same (all-white) paint, side view in daylight
const nose = await page.evaluate(() => {
  demo.setModel('needle'); demo.setNight(false); lights({}); demo.plane.setLevel('high');
  demo.plane.setColors({ base: 0xffffff, primary: 0xffffff, accent: 0xffffff }); demo.plane.setSpinner('base');
  cam([0, 1.2, -1.2], -Math.PI / 2, 0.02, 7); const f = frame();
  const at = (z) => { const q = S.section(z), y = q.bot + 0.3 * (q.top - q.bot); return lum(rgb(f, M(-S.sideX(z, y), y, z))); };
  const cowl = (at(-2.7) + at(-2.4) + at(-2.1)) / 3, body = (at(-1.6) + at(1.0)) / 2;
  // the spinner and the nose bowl round it, straight from the front (both face the camera and the light alike):
  // mean luminance over a disc on the spinner and a ring on the bowl just outside its base
  cam([0, S.THRUST_Y, -3.4], -Math.PI + 1e-4, 0.0001, 4); const g = frame();
  const mean = (r0, r1) => { let t = 0, n = 0; for (let k = 0; k < 48; k++) for (const r of [r0, (r0 + r1) / 2, r1]) { const a = k / 48 * Math.PI * 2; t += lum(rgb(g, M(Math.cos(a) * r, S.THRUST_Y + Math.sin(a) * r, -3.6), 0)); n++; } return t / n; };
  // the bowl's brightest sample (its part facing the light square on, like the spinner's front)
  let bowlMax = 0; for (let k = 0; k < 48; k++) { const a = k / 48 * Math.PI * 2; bowlMax = Math.max(bowlMax, lum(rgb(g, M(Math.cos(a) * 0.36, S.THRUST_Y + Math.sin(a) * 0.36, -3.6), 1))); }
  return { cowl, body, spinner: mean(0.04, 0.16), cowlFront: mean(0.33, 0.4), bowlMax };
});
await shot('nose-white');
check('nose: the cowl within 5 % of the body\'s brightness (same paint, side view, daylight)', Math.abs(nose.cowl - nose.body) <= 0.05 * nose.body, `cowl ${nose.cowl.toFixed(1)}, body ${nose.body.toFixed(1)}`);
check('nose: the painted spinner no brighter than the nose bowl\'s part that faces the light the same way (+5 %, from the front)', nose.spinner <= nose.bowlMax * 1.05, `spinner mean ${nose.spinner.toFixed(1)}, bowl ring mean ${nose.cowlFront.toFixed(1)}, bowl brightest ${nose.bowlMax.toFixed(1)}`);
await page.evaluate(() => demo.plane.setPreset(demo.plane.paint.presets[0].name));

// 2. canopy seal: dark rubber along the hood's rear edge, from the side
const seal = await page.evaluate(() => {
  demo.setNight(false); lights({}); cam([0, 1.5, 0.3], -Math.PI / 2 + 0.25, 0.25, 2.6); const f = frame();
  // the rear end of the canopy opening (shape.js canopyEdge at its back)
  const e = S.canopyEdge(Math.PI / 2 - 0.25); return { l: lum(rgb(f, M(e.x, e.y + 0.012, e.z), 1)) };
});
await shot('canopy-seal');
check('canopy: the seal at the back of the opening reads dark (rubber)', seal.l < 45, `luminance ${seal.l.toFixed(1)}`);

// 3. nav lights on the skin: the left wingtip's upper skin a little inboard of the red lamp, at night
const nav = await page.evaluate(() => {
  demo.setNight(true); cam([-4.4, 1.1, -0.7], -2.4, 0.5, 2.4);
  const pt = () => M(-(S.WING.span - 0.35), S.wingY ? S.wingY(S.WING.span - 0.35) + 0.07 : 1.05, -0.95);
  lights({ nav: false }); const off = rgb(frame(), pt(), 2); lights({ nav: true }); const on = rgb(frame(), pt(), 2);
  return { off, on };
});
await shot('nav-on-night');
const red = (c) => c[0] - (c[1] + c[2]) / 2;
check('nav lights: the wingtip skin near the red lamp is redder with nav on', red(nav.on) > red(nav.off) + 8, `off ${nav.off.map(Math.round)}, on ${nav.on.map(Math.round)}`);

// 7. spinning prop: the tip ring at cruise rpm against the static painted tips, both measured as contrast with the
// sky just outside the disc
const prop = await page.evaluate(() => {
  demo.setNight(false); lights({}); demo.plane.setLevel('high');
  cam([0, S.THRUST_Y, -3.6], -Math.PI + 1e-4, 0.0001, 4.5);
  if (demo.camera.position.z > -3.6) cam([0, S.THRUST_Y, -3.6], 1e-4, 0.0001, 4.5);   // (whichever azimuth puts the camera ahead of the nose)
  const circle = (f, r) => { const out = []; for (let k = 0; k < 144; k++) { const a = k / 144 * Math.PI * 2; out.push(rgb(f, M(Math.cos(a) * r, S.THRUST_Y + Math.sin(a) * r, -3.62), 0)); } return out; };
  demo.plane.update({ rpm: 0, instant: true }, 0); let f = frame();
  const sky0 = circle(f, 1.12).reduce((s, c) => s + lum(c), 0) / 144;
  let tip = 0; for (const r of [0.88, 0.91, 0.94]) for (const c of circle(f, r)) tip = Math.max(tip, Math.abs(lum(c) - sky0));
  for (let i = 0; i < 40; i++) demo.plane.update({ rpm: 2400 }, 0.05);
  f = frame(); const sky = circle(f, 1.12).reduce((s, c) => s + lum(c), 0) / 144;
  const ring = [0.9, 0.93].flatMap((r) => circle(f, r)), ringL = ring.reduce((s, c) => s + lum(c), 0) / ring.length, ringY = ring.reduce((s, c) => s + (c[0] + c[1]) / 2 - c[2], 0) / ring.length;
  return { staticTipContrast: tip, ringContrast: Math.abs(ringL - sky), ringYellow: ringY, skyYellow: circle(f, 1.12).reduce((s, c) => s + (c[0] + c[1]) / 2 - c[2], 0) / 144 };
});
await shot('prop-spinning');
check('spinning prop: the tip ring stands out from the sky far less than the static tips (under 30 % of their contrast) and is not yellow', prop.ringContrast < 0.3 * prop.staticTipContrast && prop.ringYellow - prop.skyYellow < 12, JSON.stringify(Object.fromEntries(Object.entries(prop).map(([k, v]) => [k, +v.toFixed(1)]))));

// Whorl: blade color and windows at every stage
const wh = await page.evaluate(() => {
  demo.setModel('whorl'); demo.setNight(false); lights({});
  const res = {};
  for (const lv of ['high', 'medium', 'low', 'far']) {
    demo.plane.setLevel(lv); demo.plane.update({ rotor: 0, instant: true }, 0);
    // blades from above: mid-span of the first blade
    cam([0, 2.7, 0], 0.0001, 1.45, 9); let f = frame();
    let blade = null; demo.plane.levels[lv === 'far' ? 'low' : lv].group.traverse((o) => { if (!blade && o.name === 'main-blade' && o.visible) blade = o; });
    const bp = blade.geometry.attributes.position; let zs = 0, zn = 0, ys = 0;
    for (let i = 0; i < bp.count; i++) if (bp.getX(i) > 0.7 && bp.getX(i) < 4.65) { zs += bp.getZ(i); ys += bp.getY(i); zn++; }   // the blade's middle there (far: clustered)
    const bv = blade.localToWorld(new blade.position.constructor(2.8, ys / zn, zs / zn)), bc = rgb(f, P(bv), 1);
    // windows from the side: a column of pixels down the cabin door window
    cam([0, 1.6, 0.2], -Math.PI / 2, 0.05, 6); f = frame();
    let win = null; demo.plane.levels[lv === 'far' ? 'low' : lv].group.traverse((o) => { if (!win && o.name === 'cabin-door-window' && o.parent.visible) { o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox; if (b.min.x < 0 || win === null) win = o; } });
    win.geometry.computeBoundingBox(); const b = win.geometry.boundingBox, c = b.getCenter(new b.min.constructor());
    let bright = 0, run = 0, maxRun = 0;
    const top = win.localToWorld(new b.min.constructor(c.x, b.max.y - 0.03, c.z)), bot = win.localToWorld(new b.min.constructor(c.x, b.min.y + 0.03, c.z));
    const [x0, y0] = P(top), [x1, y1] = P(bot), n = Math.abs(y1 - y0);
    for (let i = 0; i <= n; i++) { const x = Math.round(x0 + (x1 - x0) * i / n), y = Math.round(y0 + (y1 - y0) * i / n), L = lum(rgb(f, [x, y], 0)); if (L > 170) { bright++; run++; maxRun = Math.max(maxRun, run); } else run = 0; }
    res[lv] = { blade: bc.map(Math.round), bright, maxRun, n };
  }
  return res;
});
await shot('whorl-far-side');
for (const lv of ['medium', 'low', 'far']) {
  check(`Whorl ${lv}: blades keep the high level's dark color (within 2 levels)`, Math.max(...wh[lv].blade.map((v, i) => Math.abs(v - wh.high.blade[i]))) <= 2, `high ${wh.high.blade}, ${lv} ${wh[lv].blade}`);
  check(`Whorl ${lv}: no bright line across the door window`, wh[lv].maxRun === 0, `bright pixels ${wh[lv].bright} of ${wh[lv].n}, longest run ${wh[lv].maxRun}`);
}
check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
