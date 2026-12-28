// Browser test (0.6.4, 0.6.5): Needle's two avionics buses. Each bus lights its own half of the radio stack, and both
// together are brighter than either alone, close up and in the demo's cabin view.
// node test/browser-avionics.mjs <url> [shots dir]
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');

const url = process.argv[2] || 'http://127.0.0.1:18790/avioweave-hangar/';
const out = process.argv[3] || 'test-shots/avionics';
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
  demo.setModel?.('needle'); demo.plane.setLevel('high');
  demo.state.night = true; Object.assign(demo.state.lights, { nav: false, beacon: false, strobe: false, landing: false, taxi: false, panel: false });
  window.cam = (t, az, el, dist) => { demo.target.set(...t); Object.assign(demo.orbit, { az, el, dist }); demo.placeCamera(); };
  window.frame = () => { demo.renderer.render(demo.scene, demo.camera); const gl = demo.renderer.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, px = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); return { W, H, px }; };
  window.screenOf = (x, y, z) => { const p = demo.target.clone().set(x, y, z); demo.plane.group.localToWorld(p); p.project(demo.camera); const gl = demo.renderer.getContext(); return [Math.round((p.x + 1) / 2 * gl.drawingBufferWidth), Math.round((p.y + 1) / 2 * gl.drawingBufferHeight)]; };
  // mean red in a box (half sizes in pixels) around a model point, and the red sum over the whole frame
  window.redAt = (f, [x, y], rx, ry) => { let s = 0, n = 0; for (let dy = -ry; dy <= ry; dy++) for (let dx = -rx; dx <= rx; dx++) { const i = ((y + dy) * f.W + x + dx) * 4; s += f.px[i]; n++; } return s / n; };
  window.redAll = (f) => { let s = 0; for (let i = 0; i < f.px.length; i += 4) s += Math.max(0, f.px[i] - f.px[i + 1]); return s / (f.W * f.H); };
  window.setBuses = (b1, b2) => { Object.assign(demo.state, { avionics: false, avionicsBus1: b1, avionicsBus2: b2 }); demo.step(0); demo.step(0.01); };
});
const shot = (name) => page.locator('#scene').screenshot({ path: `${out}/${name}.png` });
const CASES = { off: [false, false], bus1: [true, false], bus2: [false, true], both: [true, true] };

// 1. close up from the left seat: each half lights on its own bus
const close = {};
for (const [k, [b1, b2]] of Object.entries(CASES)) {
  close[k] = await page.evaluate(([b1, b2]) => {
    setBuses(b1, b2); cam([0.06, 1.42, -1.92], 0.0001, 0.12, 0.62);
    const f = frame(), sx = (y) => screenOf(0.06, y, -1.92), half = Math.abs(sx(1.42)[1] - sx(1.44)[1]) >> 1, w = Math.abs(screenOf(0.12, 1.42, -1.92)[0] - sx(1.42)[0]);
    return { top: redAt(f, sx(1.44), w, half), bottom: redAt(f, sx(1.32), w, half), all: redAll(f) };
  }, [b1, b2]);
  await shot(`close-${k}`);
}
const r = (o) => `top ${o.top.toFixed(1)} bottom ${o.bottom.toFixed(1)}`;
console.log('     close up (mean red): ' + Object.entries(close).map(([k, o]) => `${k}: ${r(o)}`).join(' | '));
// its own half lit, the other at most half as bright as when its own bus is on (some halo spills over) and well under
// the lit half
check('bus 1 lights the upper stack, not the lower', close.bus1.top > close.off.top + 60 && close.bus1.bottom < 0.5 * close.bus2.bottom && close.bus1.top > 2 * close.bus1.bottom, r(close.bus1));
check('bus 2 lights the lower stack, not the upper', close.bus2.bottom > close.off.bottom + 60 && close.bus2.top < 0.5 * close.bus1.top && close.bus2.bottom > 2 * close.bus2.top, r(close.bus2));
check('both light both stacks', close.both.top > close.off.top + 25 && close.both.bottom > close.off.bottom + 25, r(close.both));
check('both brighter than either alone (whole frame)', close.both.all > close.bus1.all * 1.15 && close.both.all > close.bus2.all * 1.15, Object.entries(close).map(([k, o]) => `${k} ${o.all.toFixed(2)}`).join(', '));

// 2. the demo's cabin view (0.6.5: from behind the seats, the panel in view): each bus lights its own half there too,
// bus 2 also the autopilot strip, and the glow grows with the lit buses
const view = {};
for (const [k, [b1, b2]] of Object.entries(CASES)) {
  view[k] = await page.evaluate(([b1, b2]) => {
    setBuses(b1, b2); demo.setView('cabin'); const f = frame();
    const sx = (x, y) => screenOf(x, y, -1.92), half = Math.max(2, Math.abs(sx(0.06, 1.38)[1] - sx(0.06, 1.44)[1]) >> 1), w = Math.max(2, Math.abs(sx(0.12, 1.38)[0] - sx(0.06, 1.38)[0]));
    const ap = sx(0.215, 1.3), apHalf = Math.max(1, Math.abs(sx(0.255, 1.3)[0] - ap[0]) >> 1);
    let g = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -apHalf; dx <= apHalf; dx++) { const i = ((ap[1] + dy) * f.W + ap[0] + dx) * 4; g += f.px[i + 1]; }
    return { top: redAt(f, sx(0.06, 1.44), w, half), bottom: redAt(f, sx(0.06, 1.32), w, half), apGreen: g / (3 * (2 * apHalf + 1)), all: redAll(f), px: Array.from(f.px.filter((_, i) => i % 97 === 0)) };
  }, [b1, b2]);
  await shot(`cabin-${k}`);
}
console.log('     cabin view: ' + Object.entries(view).map(([k, o]) => `${k}: ${r(o)} ap ${o.apGreen.toFixed(0)} glow ${o.all.toFixed(2)}`).join(' | '));
check('cabin view: bus 1 lights the upper stack, not the lower', view.bus1.top > view.off.top + 40 && view.bus1.top > 1.6 * view.bus1.bottom, r(view.bus1));
check('cabin view: bus 2 lights the lower stack, not the upper', view.bus2.bottom > view.off.bottom + 40 && view.bus2.bottom > 1.6 * view.bus2.top, r(view.bus2));
check('cabin view: the autopilot strip is lit by bus 2 only', view.bus2.apGreen > view.bus1.apGreen + 40 && view.both.apGreen > view.bus1.apGreen + 40, `ap green bus1 ${view.bus1.apGreen.toFixed(0)}, bus2 ${view.bus2.apGreen.toFixed(0)}, both ${view.both.apGreen.toFixed(0)}`);
const diff = (a, b) => { let s = 0; for (let i = 0; i < a.px.length; i++) s += Math.abs(a.px[i] - b.px[i]); return s / a.px.length; };
console.log('     cabin view red: ' + Object.entries(view).map(([k, o]) => `${k} ${o.all.toFixed(3)}`).join(', '));
check('cabin view: bus 1, bus 2 and both all look different (mean |diff| of sampled pixels > 1 level)', diff(view.bus1, view.bus2) > 1 && diff(view.bus1, view.both) > 1 && diff(view.bus2, view.both) > 1,
  `mean |diff| 1-2 ${diff(view.bus1, view.bus2).toFixed(3)}, 1-both ${diff(view.bus1, view.both).toFixed(3)}, 2-both ${diff(view.bus2, view.both).toFixed(3)}`);
check('cabin view: glow grows with lit buses (off < one; both at least 1.4 x either)', view.off.all < Math.min(view.bus1.all, view.bus2.all) && view.both.all > 1.4 * Math.max(view.bus1.all, view.bus2.all), Object.entries(view).map(([k, o]) => `${k} ${o.all.toFixed(2)}`).join(', '));
// 3. backward compatible: avionics true = both buses
const compat = await page.evaluate(() => { Object.assign(demo.state, { avionics: true, avionicsBus1: undefined, avionicsBus2: undefined }); demo.step(0); demo.step(0.01); demo.setView('cabin'); return redAll(frame()); });
check('avionics: true looks like both buses', Math.abs(compat - view.both.all) < 0.02 * Math.max(1, view.both.all), `${compat.toFixed(3)} vs ${view.both.all.toFixed(3)}`);
check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
