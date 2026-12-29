// model-images.mjs - the README's model gallery pictures, made from the real models in the demo: each built model in
// the same 3/4 view, default paint, Realistic look, daylight, 640 x 400, saved as docs/models/<id>.png.
//   NODE_PATH=/path/to/node_modules node scripts/model-images.mjs <demo url> [ids...]
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const url = process.argv[2] || 'http://127.0.0.1:18796/avioweave-hangar/';
const only = process.argv.slice(3);
const dir = new URL('../docs/models/', import.meta.url).pathname;
mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 760 } });
await page.addInitScript(() => { const t = setInterval(() => { if (window.demo) { window.demo.stop(); window.demo.start = () => {}; clearInterval(t); } }, 5); });
await page.goto(url);
await page.waitForFunction(() => window.demo && demo.plane);
const ids = await page.evaluate(() => [...document.getElementById('model').options].map((o) => o.value));
for (const id of ids) {
  if (only.length && !only.includes(id)) continue;
  await page.evaluate((id) => { demo.setModel(id); demo.setNight(false); demo.setView('quarter'); for (let i = 0; i < 10; i++) demo.step(0.1); demo.render(0); }, id);
  // the canvas at 640 x 400: resize the view's canvas by CSS, render, take it
  await page.evaluate(() => { const c = document.getElementById('scene'); c.style.width = '640px'; c.style.height = '400px'; });
  await page.waitForTimeout(300);
  await page.evaluate(() => { demo.setView('quarter'); demo.step(0.1); demo.render(0); });
  await page.locator('#scene').screenshot({ path: `${dir}${id}.png` });
  await page.evaluate(() => { const c = document.getElementById('scene'); c.style.width = ''; c.style.height = ''; });
  console.log('saved', `docs/models/${id}.png`);
}
await browser.close();
