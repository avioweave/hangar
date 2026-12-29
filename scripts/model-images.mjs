// model-images.mjs - the README's model gallery cards, made from the real models in the demo: each built model on an
// AvioWeave dark-blue card (#1b3a52 with a soft vertical gradient and a rim light so white and silver models still
// read), standing on a hangar-floor band with a faint grid, its name and one-line type (MODELS[id].name / .type) in the
// band and 'AvioWeave Hangar' in the upper left. Every model gets the same camera angle and is fitted to the same box
// from its own projected vertices, so a new model gets the same card. Default paint, Realistic look, daylight;
// 640 x 400, saved as docs/models/<id>.png (then quantized by scripts/quantize-png.py to keep them small).
//   NODE_PATH=/path/to/node_modules node scripts/model-images.mjs <demo url> [ids...]
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const { chromium } = createRequire(import.meta.url)('playwright');
const url = process.argv[2] || 'http://127.0.0.1:18796/avioweave-hangar/';
const only = process.argv.slice(3);
const dir = new URL('../docs/models/', import.meta.url).pathname;
mkdirSync(dir, { recursive: true });

// the card, in final (640 x 400) pixels; the 3D view renders at twice that and is drawn down for clean edges
const CARD = {
  w: 640, h: 400, scale: 2,
  blue: '#1b3a52', top: '#27506f', bottom: '#102536',     // AvioWeave dark blue (Ground School scenes, avioweave-people)
  floorY: 300,                                            // the hangar floor line: models stand on it
  box: { x0: 56, x1: 584, y0: 52, y1: 296 },              // every model is fitted inside this box, bottom on the floor
  az: -2.45, el: 0.2,                                     // one camera angle for all (front left, a little above)
  font: 'Lato, "Liberation Sans", "DejaVu Sans", sans-serif',
};

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 });
await page.addInitScript(() => { const t = setInterval(() => { if (window.demo) { window.demo.stop(); window.demo.start = () => {}; clearInterval(t); } }, 5); });
await page.goto(url);
await page.waitForFunction(() => window.demo && demo.plane);
const ids = await page.evaluate(() => [...document.getElementById('model').options].map((o) => o.value));

// set the 3D view up once: canvas at 2x the card, the card gradient as the scene background, two rim lights
await page.evaluate(async (CARD) => {
  const THREE = await import('three');
  const W = CARD.w * CARD.scale, H = CARD.h * CARD.scale;
  const c = document.getElementById('scene'); c.style.width = `${W}px`; c.style.height = `${H}px`;
  demo.renderer.setPixelRatio(1); demo.renderer.setSize(W, H, false);
  demo.camera.aspect = W / H; demo.camera.updateProjectionMatrix();
  const bg = document.createElement('canvas'); bg.width = W; bg.height = H;
  const g = bg.getContext('2d');
  const v = g.createLinearGradient(0, 0, 0, H);
  v.addColorStop(0, CARD.top); v.addColorStop(0.55, CARD.blue); v.addColorStop(1, CARD.bottom);
  g.fillStyle = v; g.fillRect(0, 0, W, H);
  // a soft glow behind the model, so dark parts keep an outline against the blue
  const r = g.createRadialGradient(W / 2, H * 0.5, 0, W / 2, H * 0.5, W * 0.45);
  r.addColorStop(0, 'rgba(120,175,220,0.20)'); r.addColorStop(1, 'rgba(120,175,220,0)');
  g.fillStyle = r; g.fillRect(0, 0, W, H);
  const tex = new THREE.CanvasTexture(bg); tex.colorSpace = THREE.SRGBColorSpace;
  const rim = new THREE.DirectionalLight(0xbfdcff, 1.6); rim.name = 'card-rim';
  const rim2 = new THREE.DirectionalLight(0xbfdcff, 0.8); rim2.name = 'card-rim2';
  demo.scene.add(rim, rim.target, rim2, rim2.target);
  window.__card = { THREE, tex, W, H, rims: [rim, rim2] };
}, CARD);
await page.evaluate(() => document.fonts.ready);

for (const id of ids) {
  if (only.length && !only.includes(id)) continue;
  const png = await page.evaluate(async ({ id, CARD }) => {
    const { THREE, tex, W, H, rims } = window.__card;
    const { MODELS } = await import(new URL('src/index.js', location.href).href);
    const meta = MODELS[id];
    demo.setModel(id); demo.setNight(false);
    demo.plane.setJacks?.(false);   // parked on its wheels: Needle's maintenance jacks read as a stray post on a card
    for (let i = 0; i < 10; i++) demo.step(0.1);
    demo.scene.background = tex;
    // the demo's floor, foot-launch marks and Doily's landing pad stay out (tick() turns the marks back on: hide them
    // after it, then draw)
    const bare = () => {
      for (const n of ['floor', 'ground-marks']) { const o = demo.scene.getObjectByName(n); if (o) o.visible = false; }
      if (demo.pad) demo.pad.visible = false;
    };
    const draw = () => { demo.render(0); bare(); demo.renderer.render(demo.scene, demo.camera); };
    const cam = demo.camera;
    cam.clearViewOffset();
    // screen bounds (in 2x pixels) from the model's own drawn vertices (glows, sprites and the dot stage left out)
    const bounds = () => {
      demo.scene.updateMatrixWorld(true);
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      const p = new THREE.Vector3();
      demo.plane.group.traverseVisible((o) => {
        if (!o.isMesh || o.isInstancedMesh || o.userData.dot) return;
        const pos = o.geometry?.attributes?.position; if (!pos) return;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        if (mats.every((x) => !x.visible || (x.transparent && x.opacity < 0.05) || x.blending === THREE.AdditiveBlending)) return;
        const stride = Math.max(1, Math.floor(pos.count / 4000));
        for (let i = 0; i < pos.count; i += stride) {
          p.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld).project(cam);
          const sx = (p.x + 1) / 2 * W, sy = (1 - p.y) / 2 * H;
          x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
        }
      });
      return { x0, y0, x1, y1 };
    };
    const box = new THREE.Box3().setFromObject(demo.plane.group, true);
    const size = box.getSize(new THREE.Vector3()), center = box.getCenter(new THREE.Vector3());
    demo.target.copy(center);
    Object.assign(demo.orbit, { az: CARD.az, el: CARD.el, dist: size.length() * 2 });
    const S = CARD.scale, bx = { x0: CARD.box.x0 * S, x1: CARD.box.x1 * S, y0: CARD.box.y0 * S, y1: CARD.box.y1 * S };
    for (let k = 0; k < 4; k++) {
      demo.placeCamera(); draw();
      const b = bounds();
      demo.orbit.dist *= Math.max((b.x1 - b.x0) / (bx.x1 - bx.x0), (b.y1 - b.y0) / (bx.y1 - bx.y0));
    }
    demo.placeCamera(); draw();
    // slide the frame so the model is centred across the box and stands on the floor line
    const b = bounds();
    cam.setViewOffset(W, H, (b.x0 + b.x1) / 2 - (bx.x0 + bx.x1) / 2, b.y1 - bx.y1, W, H);
    // rim lights from behind the model (opposite the camera), one high on one side, one low on the other
    const back = new THREE.Vector3().subVectors(center, cam.position).setY(0).normalize();
    const side = new THREE.Vector3(-back.z, 0, back.x);
    rims[0].position.copy(center).addScaledVector(back, 20).addScaledVector(side, 8).add(new THREE.Vector3(0, 12, 0)); rims[0].target.position.copy(center);
    rims[1].position.copy(center).addScaledVector(back, 20).addScaledVector(side, -10).add(new THREE.Vector3(0, 4, 0)); rims[1].target.position.copy(center);
    draw();

    // the card: the 3D view drawn down to 640 x 400, then the floor band and the words at full sharpness
    const out = document.createElement('canvas'); out.width = CARD.w; out.height = CARD.h;
    const g = out.getContext('2d');
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.drawImage(demo.renderer.domElement, 0, 0, CARD.w, CARD.h);
    const fy = CARD.floorY, w = CARD.w, h = CARD.h;
    // floor: a darker apron below the line, a light pool under the model, a perspective grid and a lit floor edge
    const fl = g.createLinearGradient(0, fy, 0, h);
    fl.addColorStop(0, '#16324a'); fl.addColorStop(1, '#0b1b29');
    g.fillStyle = fl; g.fillRect(0, fy, w, h - fy);
    const pool = g.createRadialGradient(w / 2, fy, 0, w / 2, fy, 260);
    pool.addColorStop(0, 'rgba(140,195,240,0.22)'); pool.addColorStop(1, 'rgba(140,195,240,0)');
    g.save(); g.translate(w / 2, fy); g.scale(1, 0.22); g.translate(-w / 2, -fy);
    g.fillStyle = pool; g.fillRect(0, fy - 300, w, 600); g.restore();
    g.save(); g.beginPath(); g.rect(0, fy, w, h - fy); g.clip();
    g.strokeStyle = 'rgba(150,200,240,0.10)'; g.lineWidth = 1;
    const vx = w / 2, vy = fy - 70;
    for (let i = -12; i <= 12; i++) { const xb = w / 2 + i * 70; g.beginPath(); g.moveTo(vx + (xb - vx) * ((fy - vy) / (h + 40 - vy)), fy); g.lineTo(xb, h + 40); g.stroke(); }
    for (let k = 1; k < 8; k++) { const y = Math.round(fy + 2.75 * k * k + 4 * k) + 0.5; if (y > h) break; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    g.restore();
    const edge = g.createLinearGradient(0, 0, w, 0);
    edge.addColorStop(0, 'rgba(160,210,245,0)'); edge.addColorStop(0.5, 'rgba(160,210,245,0.75)'); edge.addColorStop(1, 'rgba(160,210,245,0)');
    g.fillStyle = edge; g.fillRect(0, fy, w, 1.5);
    // words: the site name small in the corner, the model's name and type from MODELS in the floor band
    g.textBaseline = 'alphabetic';
    g.fillStyle = '#d6e8f6'; g.font = `700 14px ${CARD.font}`;
    g.fillText('AvioWeave Hangar', 22, 30);
    g.fillStyle = '#6fb3e6'; g.fillRect(22, 36, 26, 2);
    g.fillStyle = '#ffffff'; g.font = `900 34px ${CARD.font}`;
    g.fillText(meta.name, 22, 352);
    g.fillStyle = '#a8cbe6'; g.font = `400 16px ${CARD.font}`;
    g.fillText(meta.type, 23, 377);
    cam.clearViewOffset();
    return out.toDataURL('image/png');
  }, { id, CARD });
  const file = `${dir}${id}.png`;
  writeFileSync(file, Buffer.from(png.split(',')[1], 'base64'));
  // a 256-color dithered palette that keeps the small bright colors (scripts/quantize-png.py, PIL + numpy):
  // ~250 KB -> ~75 KB. CARD_RAW=1 keeps the full-color PNG.
  if (!process.env.CARD_RAW) try {
    execFileSync('python3', [new URL('quantize-png.py', import.meta.url).pathname, file]);
  } catch (e) { console.warn(`  (not quantized: ${String(e.message).split('\n')[0]})`); }
  console.log('saved', `docs/models/${id}.png`);
}
await browser.close();
