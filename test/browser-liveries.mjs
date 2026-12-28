// Browser test for the livery picker and the live link with the AvioWeave Liveries gallery. It starts ONE local
// server that mimics lewismoten.github.io: /avioweave-hangar/ is this repo, /avioweave-liveries/ is a liveries folder
// (catalog.json + design folders), so the hangar loads designs from the same origin exactly as on Pages. It also
// serves a page INSIDE /avioweave-liveries/ that imports the hangar's public entry (../avioweave-hangar/src/index.js)
// the way the gallery will, builds every model and applies a design.
//
//   node test/browser-liveries.mjs [liveries folder] [shots dir]
//   (folder default: test/fixtures/fleet, three quarter-size Fleet designs; pass the full Fleet batch to try all 90)
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');

const REPO = fileURLToPath(new URL('..', import.meta.url));
const [lvDir = path.join(REPO, 'test/fixtures/fleet'), out = 'shots'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
let pass = 0, fail = 0;
const check = (name, ok, info = '') => { ok ? pass++ : fail++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info ? '  ' + info : ''}`); };

// ---- the gallery-like page that uses the hangar from another path (the stable entry contract)
const CONSUMER = `<!doctype html><meta charset="utf-8"><title>consumer</title>
<script type="importmap">{ "imports": { "three": "../avioweave-hangar/demo/vendor/three.module.min.js" } }</script>
<canvas id="c" width="320" height="200"></canvas>
<script type="module">
import * as THREE from 'three';
import { MODELS, buildModel, designFromRecord, loadLiveryCatalog, VERSION } from '../avioweave-hangar/src/index.js';
const out = { version: VERSION, models: {} };
try {
  const cat = await loadLiveryCatalog(new URL('./', location.href));
  const entry = cat.designs.find((d) => d.id === 'C09') || cat.designs[0];
  const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('c'), preserveDrawingBuffer: true });
  for (const [id, m] of Object.entries(MODELS)) {
    const model = buildModel(id, { registration: 'NWEAVE' });
    const r = { aircraftType: m.aircraftType, wears: model.wearsLiveries, group: model.group.isObject3D };
    try {
      const d = await model.applyDesign(designFromRecord(entry, cat.url, { type: m.aircraftType, palette: 'colorful' }));
      r.applied = d?.id; r.on = model.liveryUniforms?.liveryOn.value;
    } catch (e) { r.refused = e.message; }
    const scene = new THREE.Scene(); scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 2), model.group);
    const cam = new THREE.PerspectiveCamera(40, 1.6, 0.1, 200); cam.position.set(-9, 4, -12); cam.lookAt(0, 1.5, 0);
    model.update({}, 0); renderer.render(scene, cam);
    const px = new Uint8Array(4); renderer.getContext().readPixels(160, 100, 1, 1, 6408, 5121, px);
    r.center = Array.from(px.slice(0, 3));
    out.models[id] = r;
  }
} catch (e) { out.error = String(e && e.stack || e); }
window.result = out;
</script>`;

// ---- one server, two sites
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.css': 'text/css', '.jpg': 'image/jpeg', '.webp': 'image/webp' };
const MOUNTS = [['/avioweave-hangar/', REPO], ['/avioweave-liveries/', path.resolve(lvDir)]];
const requested = [];
const server = createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  requested.push(url.pathname);
  if (url.pathname === '/avioweave-liveries/hangar-consumer.html') { res.writeHead(200, { 'content-type': 'text/html' }); res.end(CONSUMER); return; }
  for (const [prefix, dir] of MOUNTS) {
    if (!url.pathname.startsWith(prefix)) continue;
    let file = path.join(dir, decodeURIComponent(url.pathname.slice(prefix.length)));
    if (!file.startsWith(dir)) break;
    if (existsSync(file) && statSync(file).isDirectory()) file = path.join(file, 'index.html');
    if (!existsSync(file)) break;
    res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' });
    res.end(readFileSync(file));
    return;
  }
  res.writeHead(404, { 'content-type': 'text/plain' }); res.end('not found');
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const ORIGIN = `http://127.0.0.1:${server.address().port}`;
const HANGAR = `${ORIGIN}/avioweave-hangar/`;
console.log(`serving ${HANGAR} and ${ORIGIN}/avioweave-liveries/ (${lvDir})`);

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const context = await browser.newContext({ viewport: { width: 1440, height: 760 } });
const page = await context.newPage();
page.setDefaultTimeout(180000);
const errors = []; page.on('pageerror', (e) => errors.push(String(e)));

async function openHangar(url) {
  await page.goto(url);
  await page.waitForFunction(() => window.demo && demo.liveries);
  await page.evaluate(() => demo.setSurfaceDetail?.(false));   // paint placement checks: plain paint (no studio reflections)
  await page.evaluate(async () => {
    demo.stop(); await demo.liveries.ready;
    demo.state.night = false; Object.assign(demo.state.lights, { nav: false, beacon: false, strobe: false, landing: false, taxi: false });
    demo.plane.setLevel('high'); demo.render(0.1);
  });
}
const TOP = { target: [0, 1.0, 0.2], az: 0, el: 1.5, dist: 13.5 };
const QUARTER = { target: [0, 0.9, 0], az: -2.35, el: 0.3, dist: 13 };
async function colorsAt(view, points) {
  return page.evaluate(({ v, points }) => {
    demo.target.set(...v.target); Object.assign(demo.orbit, { az: v.az, el: v.el, dist: v.dist }); demo.placeCamera();
    const r = demo.renderer, gl = r.getContext(), cam = demo.camera, V = demo.target.clone();
    demo.render(0.0);
    const size = r.getDrawingBufferSize(new V.constructor()), px = new Uint8Array(4);
    return points.map(([x, y, z]) => {
      const p = V.clone().set(x, y, z); demo.plane.group.localToWorld(p); p.project(cam);
      gl.readPixels(Math.round((p.x + 1) / 2 * size.x), Math.round((p.y + 1) / 2 * size.y), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      return [px[0], px[1], px[2]];
    });
  }, { v: view, points });
}
async function shot(name, view = QUARTER) {
  await page.evaluate((v) => { demo.target.set(...v.target); Object.assign(demo.orbit, { az: v.az, el: v.el, dist: v.dist }); demo.placeCamera(); demo.render(0.05); }, view);
  await page.screenshot({ path: `${out}/${name}.png` });
}
const noScroll = () => page.evaluate(() => {
  const side = document.querySelector('.side'), grid = document.getElementById('lvGrid');
  return { page: document.documentElement.scrollHeight <= innerHeight + 1, side: side.scrollHeight <= side.clientHeight + 1, gridH: grid.clientHeight };
});
const waitActive = (id) => page.waitForFunction((id) => demo.liveries.active?.id === id && demo.plane.design?.id === id, id, { timeout: 120000 });
const redish = ([r, g, b]) => r > 60 && r > g * 2.2 && r > b * 1.8;
const TIPS = [[-4.8, 1.5, -0.85], [4.8, 1.5, -0.85]];
const near = (a, b, tol) => a.every((x, i) => Math.abs(x - b[i]) <= tol);
const rgb = (hex) => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];

// ---- 1. the picker on the same origin
await openHangar(HANGAR);
const cat = await page.evaluate(() => ({ n: demo.liveries.catalog?.designs.length, base: demo.liveries.base, err: demo.liveries.error }));
check('catalog loads from the same-origin default ../avioweave-liveries/', cat.n >= 3 && cat.base === `${ORIGIN}/avioweave-liveries/`, JSON.stringify(cat));
await page.click('#tabLiveries');
await page.waitForFunction(() => document.querySelectorAll('#lvGrid .lv').length > 0);
const ns = await noScroll();
check('picker open: no page or side-column scrolling at 1440x760', ns.page && ns.side && ns.gridH > 80, JSON.stringify(ns));
await page.fill('#lvSearch', 'tailored');
const found = await page.evaluate(() => [...document.querySelectorAll('#lvGrid .lv')].map((b) => b.dataset.id));
check('search filters the grid', found.length === 1 && found[0] === 'C09', JSON.stringify(found));
await page.fill('#lvSearch', '');
await shot('picker-open');
await page.click('#lvGrid .lv[data-id="C09"]');
await waitActive('C09');
const st = await page.evaluate(() => ({ on: demo.plane.liveryUniforms.liveryOn.value, v: demo.plane.view.design, line: document.getElementById('patternName').textContent }));
check('picking C09 puts the design on Needle (v2)', st.on === 1 && st.v.version === 2 && /C09/.test(st.line), JSON.stringify(st));
const tipsKey = await colorsAt(TOP, TIPS);
check('C09 key colors: both wingtips primary red', tipsKey.every(redish), JSON.stringify(tipsKey));
await shot('needle-C09-key');
// (the published site keeps each design under liveries/<id>/ with surface images; older builds had <id>/*-mask.png)
const textures = requested.filter((p) => /avioweave-liveries\/(liveries\/)?C09-Tailored-Tip\/[^/]+\.(png|webp)$/.test(p));
check('masks came from /avioweave-liveries/ (nothing from the hangar)', textures.length >= 4 && !requested.some((p) => /avioweave-hangar\/.*C09-Tailored-Tip/.test(p)), textures.join(' '));

await page.check('input[name=lvPal][value=colorful]');
const colorful = await page.evaluate(() => demo.liveries.active.colors);
const tipsCol = await colorsAt(TOP, TIPS);
check('colorful palette: the wingtips turn the design\'s colorful primary', !tipsCol.some(redish) && tipsCol.every((c) => near(c, rgb(colorful.primary), 70)), JSON.stringify({ tipsCol, colorful }));
await shot('needle-C09-colorful');

await page.evaluate(() => { const i = document.getElementById('cPrimary'); i.value = '#20c040'; i.dispatchEvent(new Event('input', { bubbles: true })); });
const tipsCustom = await colorsAt(TOP, TIPS);
const custom = await page.evaluate(() => ({ pal: demo.liveries.palette, checked: document.querySelector('input[name=lvPal]:checked').value }));
check('a color picker switches the livery to custom colors', custom.pal === 'custom' && custom.checked === 'custom' && tipsCustom.every(([r, g, b]) => g > r * 1.5 && g > b * 1.3), JSON.stringify({ tipsCustom, custom }));

// ---- 2. the live link: a second page (the gallery) broadcasts a selection
const gallery = await context.newPage();
await gallery.goto(`${ORIGIN}/avioweave-liveries/catalog.json`);
await gallery.evaluate(() => {
  const sel = { id: 'O37', type: 'airplane', palette: 'colorful', registration: 'NWEAVE' };
  localStorage.setItem('avioweave.livery.selection', JSON.stringify(sel));
  new BroadcastChannel('avioweave-livery').postMessage(sel);
});
await waitActive('O37');
const live = await page.evaluate(() => ({ a: demo.liveries.active, reg: demo.plane.livery.registration, log: demo.liveries.log.slice(-4) }));
check('broadcast from another page: O37 colorful on, tail number NWEAVE, logged', live.a.palette === 'colorful' && live.reg === 'NWEAVE' && live.log.some((l) => /^gallery( \(storage\))?: O37 airplane, colorful, NWEAVE/.test(l)), JSON.stringify(live));
await shot('needle-O37-colorful-from-gallery');

await page.evaluate(() => demo.setModel('whorl'));
await gallery.evaluate(() => new BroadcastChannel('avioweave-livery').postMessage({ id: 'O12', type: 'airplane', palette: 'default' }));
await waitActive('O12');
check('an airplane livery sent while Whorl is shown switches to Needle', await page.evaluate(() => demo.model === 'needle'));
await shot('needle-O12-key');
await gallery.evaluate(() => new BroadcastChannel('avioweave-livery').postMessage({ id: 'C09', type: 'helicopter' }));
await page.waitForFunction(() => demo.liveries.log.some((l) => /no hangar model wears helicopter/.test(l)));
check('a helicopter livery is logged as not wearable yet, Needle keeps O12', await page.evaluate(() => demo.model === 'needle' && demo.liveries.active.id === 'O12'));
await gallery.evaluate(() => new BroadcastChannel('avioweave-livery').postMessage({ id: '<bad>' }));
await page.waitForFunction(() => demo.liveries.log.some((l) => /ignored a message/.test(l)));
check('junk messages are ignored and logged', true);

await page.click('#lvOff');
check('Off brings the procedural patterns back', await page.evaluate(() => demo.plane.liveryUniforms.liveryOn.value === 0 && !demo.liveries.active && !/Livery/.test(document.getElementById('patternName').textContent)));

// ---- 3. the saved selection is read on load (the gallery stored O37 above)
await openHangar(HANGAR);
await waitActive('O37');
check('the saved selection (localStorage) is applied on load', await page.evaluate(() => demo.liveries.log.some((l) => /^saved selection: O37/.test(l))));
await page.evaluate(() => demo.setModel('bobbin'));
await page.click('#tabLiveries');
const bob = await page.evaluate(() => ({ status: document.getElementById('lvStatus').textContent, grid: document.getElementById('lvGrid').hidden, active: demo.liveries.active }));
check('Bobbin: the picker says Needle only, no grid, no design', /Needle \(airplane\) only/.test(bob.status) && bob.grid && !bob.active, JSON.stringify(bob));
await page.evaluate(() => demo.setModel('needle'));

// ---- 4. 1280x700 still fits
await page.setViewportSize({ width: 1280, height: 700 });
await page.waitForTimeout(300);
const ns2 = await noScroll();
check('picker open: no page or side-column scrolling at 1280x700', ns2.page && ns2.side && ns2.gridH > 60, JSON.stringify(ns2));
await page.setViewportSize({ width: 1440, height: 760 });

// ---- 5. the liveries site is missing: a quiet note, the procedural paint keeps working
await gallery.evaluate(() => localStorage.removeItem('avioweave.livery.selection'));
await openHangar(`${HANGAR}?liveries=../avioweave-nothing-here/`);
await page.click('#tabLiveries');
const miss = await page.evaluate(() => ({ status: document.getElementById('lvStatus').textContent, err: demo.liveries.error, on: demo.plane.liveryUniforms.liveryOn.value, search: document.getElementById('lvSearch').disabled }));
check('missing liveries site: "Liveries not available", search disabled', miss.status === 'Liveries not available' && miss.err && miss.search, JSON.stringify(miss));
const before = await page.evaluate(() => demo.plane.livery.pattern);
await page.locator('canvas').click({ position: { x: 300, y: 300 } });
await page.keyboard.press('p');
const after = await page.evaluate(() => { demo.render(0.05); return { pattern: demo.plane.livery.pattern, on: demo.plane.liveryUniforms.liveryOn.value }; });
check('missing liveries site: the pattern key still repaints', after.pattern !== before && after.on === 0, JSON.stringify({ before, after }));
await gallery.evaluate(() => new BroadcastChannel('avioweave-livery').postMessage({ id: 'C09', type: 'airplane' }));
await page.waitForFunction(() => demo.liveries.log.some((l) => /can't show C09: liveries not available/.test(l)));
check('missing liveries site: a gallery message is logged, nothing breaks', true);
await shot('not-available');

// ---- 6. the public entry from another path (/avioweave-liveries/ importing /avioweave-hangar/src/index.js)
const consumer = await context.newPage();
const cErrors = []; consumer.on('pageerror', (e) => cErrors.push(String(e)));
consumer.on('requestfailed', (r) => cErrors.push('failed ' + r.url()));
consumer.on('response', (r) => { if (r.status() >= 400) cErrors.push(`${r.status()} ${r.url()}`); });
await consumer.goto(`${ORIGIN}/avioweave-liveries/hangar-consumer.html`);
await consumer.waitForFunction(() => window.result, null, { timeout: 180000 });
const res = await consumer.evaluate(() => window.result);
check('entry: imports from another path with no build step and no 404s', !res.error && cErrors.length === 0, res.error || cErrors.join(' | '));
const M = res.models || {};
check('entry: MODELS carry aircraft types', M.needle?.aircraftType === 'airplane' && M.whorl?.aircraftType === 'helicopter' && M.bobbin?.aircraftType === 'paraglider', JSON.stringify(Object.fromEntries(Object.entries(M).map(([k, v]) => [k, v.aircraftType]))));
check('entry: Needle wears the C09 design (colorful) and renders', M.needle?.applied && M.needle.on === 1 && M.needle.center.some((x) => x > 0), JSON.stringify(M.needle));
for (const id of ['whorl', 'bobbin']) check(`entry: ${id} builds, renders, refuses a design with a clear message`, M[id]?.group && M[id].wears === false && /doesn't wear .* liveries yet/.test(M[id].refused || ''), JSON.stringify(M[id]));

check('no page errors', errors.length === 0, errors.join(' | '));
console.log(`${pass} passed, ${fail} failed`);
await browser.close();
server.close();
process.exit(fail ? 1 : 0);
