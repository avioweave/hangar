// interior.js (0.12.0) - Doily's rooms and decor, built only when the camera is inside (a passenger or the pilot), so
// the outside and Ground School stay light. The rooms round the cabin ring (rooms.js has where everything stands): the
// passenger viewing area, sleeping quarters, the galley (a fridge with Xorgath's lunch), storage, the bovine research
// station (a comfy stall where the beamed-up cow ends up), the engine room inside the pedestal (an anti-gravity drive
// held together with duct tape, the check-engine light on), recessed ceiling lights, and the joke decor. Text is drawn
// on canvas textures, every label in ONE atlas (one material, one draw for all the signs). Made-up fun.
import * as THREE from 'three';
import { CABIN, DECK, CONSOLE, PILOT_SEAT, ENGINE_DOOR, aroundDeck } from './shape.js';
import { FURNITURE, CEILING_LIGHTS, ROOMS, atAz, stallCow, cleanDays } from './rooms.js';
import { cleanSouvenirs } from './souvenirs.js';
import { mergeStill } from '../needle/lod.js';

const rad = (d) => (d * Math.PI) / 180;

/** A texture atlas: labels drawn into cells of one canvas; add() returns the cell's uv rect. */
function makeAtlas(W = 2048, H = 2048) {
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  let x = 0, y = 0, rowH = 0; const cells = {};
  return {
    canvas, ctx, cells,
    add(id, w, h, draw) {
      if (x + w > W) { x = 0; y += rowH + 4; rowH = 0; }
      const cx = x, cy = y; x += w + 4; rowH = Math.max(rowH, h);
      ctx.save(); ctx.translate(cx, cy); ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip(); draw(ctx, w, h); ctx.restore();
      cells[id] = { u0: cx / W, v0: 1 - (cy + h) / H, u1: (cx + w) / W, v1: 1 - cy / H };
      return cells[id];
    },
  };
}
/** Fit text into a box: the biggest font size (up to `max`) that fits the width. */
function fitText(ctx, text, w, max, weight = 'bold', family = 'Arial, Helvetica, sans-serif') {
  let s = max; ctx.font = `${weight} ${s}px ${family}`;
  const m = ctx.measureText(text).width;
  if (+m > w) { s = Math.max(10, Math.floor((max * w) / +m)); ctx.font = `${weight} ${s}px ${family}`; }
  return s;
}
function textCell(ctx, w, h, lines, { bg = '#f4f1e8', fg = '#1b2230', border = null, max = 72, weight = 'bold', family } = {}) {
  ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
  if (border) { ctx.strokeStyle = border; ctx.lineWidth = Math.max(4, h * 0.05); ctx.strokeRect(ctx.lineWidth / 2, ctx.lineWidth / 2, w - ctx.lineWidth, h - ctx.lineWidth); }
  ctx.fillStyle = fg; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const n = lines.length, lh = (h * 0.84) / n;
  lines.forEach((t, i) => { fitText(ctx, t, w * 0.9, Math.min(max, lh * 0.8), weight, family); ctx.fillText(t, w / 2, h * 0.08 + lh * (i + 0.5)); });
}

/**
 * Build the inside. Returns { group, update(state, t), setDays(n), setRadio(info), cowMount, parts }. The group is
 * in the saucer's frame (add it to the saucer). opts: { souvenirs, days, lights }.
 */
export function buildInterior({ souvenirs, days = 3 } = {}) {
  const group = new THREE.Group(); group.name = 'interior-detail';
  const still = new THREE.Group(); still.name = 'interior-still'; group.add(still);
  const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, metalness: 0.05, ...extra });
  const M = {
    wood: std(0x9a6b3f, { roughness: 0.8 }), woodDark: std(0x6b4526, { roughness: 0.85 }), white: std(0xeef0f2, { roughness: 0.4 }),
    steel: std(0xb9c0c8, { roughness: 0.3, metalness: 0.85 }), dark: std(0x262b33, { roughness: 0.8 }), hay: std(0xd9b552, { roughness: 1 }),
    hay2: std(0xc49a3c, { roughness: 1 }), water: std(0x3d8fd1, { roughness: 0.1, metalness: 0.1 }), cardboard: std(0xb58a55, { roughness: 0.95 }),
    blanket: std(0x3f6aa8, { roughness: 0.95 }), blanket2: std(0x7a3f8f, { roughness: 0.95 }), pillow: std(0xf3efe6, { roughness: 0.95 }),
    tape: std(0xa8adb3, { roughness: 0.45, metalness: 0.5 }), copper: std(0xc0703d, { roughness: 0.35, metalness: 0.9 }), paperBag: std(0xb38a5a, { roughness: 1 }),
    fuzzPink: std(0xff7ac8, { roughness: 1 }), fuzzWhite: std(0xf6f6f6, { roughness: 1 }), pip: std(0x111111, { roughness: 1 }), string: std(0x222222),
    glass: new THREE.MeshStandardMaterial({ color: 0xcfe9ff, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.25, depthWrite: false }),
    fridgeLight: new THREE.MeshBasicMaterial({ color: 0xeaf6ff }),
    core: new THREE.MeshBasicMaterial({ color: 0x8dffb0, toneMapped: false }), coreRing: std(0x3a8f5a, { emissive: 0x2a9a55, emissiveIntensity: 1.2 }),
    checkEngine: new THREE.MeshBasicMaterial({ color: 0xffa21a, toneMapped: false }),
    lamp: new THREE.MeshStandardMaterial({ color: 0xfff6e0, emissive: 0xfff1d0, emissiveIntensity: 1.6 }), lampCup: std(0x8d949c, { roughness: 0.4, metalness: 0.6 }),
    red: std(0xc0392b), orange: std(0xf08a24), yellow: std(0xf2c230), green: std(0x3c9a5a), blue: std(0x3b6fb6), gold: std(0xd8b042, { metalness: 0.8, roughness: 0.3 }),
    rubber: std(0xffd23a, { roughness: 0.6 }), sock: std(0x9b59b6, { roughness: 1 }), bristle: std(0xd2b06a, { roughness: 1 }),
  };
  const atlas = makeAtlas();
  const labelMat = new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(atlas.canvas), roughness: 0.8, metalness: 0 });
  labelMat.map.colorSpace = THREE.SRGBColorSpace; labelMat.map.anisotropy = 4;
  const mesh = (geo, mat, parent = still, name = '') => { const m = new THREE.Mesh(geo, mat); m.name = name; parent.add(m); return m; };
  const box = (w, h, d, mat, parent, name, x = 0, y = 0, z = 0) => { const m = mesh(new THREE.BoxGeometry(w, h, d), mat, parent, name); m.position.set(x, y, z); return m; };
  const cyl = (r0, r1, h, mat, parent, name, x = 0, y = 0, z = 0, seg = 14) => { const m = mesh(new THREE.CylinderGeometry(r0, r1, h, seg), mat, parent, name); m.position.set(x, y, z); return m; };
  /** A frame for a piece standing at azimuth az, radius r: local x along the wall, local +z toward the middle. */
  const frame = (az, r, y = CABIN.floor, name = '') => { const g = new THREE.Group(); g.name = name; const [x, z] = atAz(az, r); g.position.set(x, y, z); g.rotation.y = -rad(az); still.add(g); return g; };
  /** A label plane (w x h meters) showing an atlas cell; faces local +z. */
  const label = (cell, w, h, parent, name, x = 0, y = 0, z = 0, ry = 0) => {
    const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, cell.u0 + uv.getX(i) * (cell.u1 - cell.u0), cell.v0 + uv.getY(i) * (cell.v1 - cell.v0));
    const m = mesh(g, labelMat, parent, name); m.position.set(x, y, z); m.rotation.y = ry; return m;
  };
  const parts = {};
  const colMats = new Map(), colMat = (c, extra = {}) => { const k = c + JSON.stringify(extra); if (!colMats.has(k)) colMats.set(k, new THREE.MeshStandardMaterial({ color: c, roughness: 0.5, ...extra })); return colMats.get(k); };
  const F = Object.fromEntries(FURNITURE.map((f) => [f.id, f]));
  const placed = (id) => { const f = F[id]; return frame(f.az, f.r, CABIN.floor + (f.y0 || 0), `room-${id}`); };

  // ---- ceiling lights: circular recessed lights in the ceiling ring (the cabin light; toggled by state.cabinLights)
  {
    const cups = [], lamps = [];
    for (const az of CEILING_LIGHTS.az) {
      const [x, z] = atAz(az, CEILING_LIGHTS.r);
      const c = cyl(CEILING_LIGHTS.size + 0.03, CEILING_LIGHTS.size + 0.03, 0.03, M.lampCup, still, 'ceiling-light-trim', x, CABIN.ceiling - 0.012, z, 20); cups.push(c);
      const l = mesh(new THREE.CircleGeometry(CEILING_LIGHTS.size, 20).rotateX(Math.PI / 2), M.lamp, group, 'ceiling-light'); l.position.set(x, CABIN.ceiling - 0.03, z); lamps.push(l);
    }
    parts.lamps = lamps;
  }
  // ---- room signs over each room (on the wall above the portholes)
  for (const R of ROOMS.filter((q) => q.sign && q.az1 > q.az0)) {
    const az = (R.az0 + R.az1) / 2, cell = atlas.add(`sign-${R.id}`, 640, 96, (c, w, h) => textCell(c, w, h, [R.sign], { bg: '#1b3a52', fg: '#e8f4ff', border: '#f5a623' }));
    const g = frame(az, CABIN.r - 0.03, CABIN.ceiling - 0.2, `sign-${R.id}`);
    label(cell, 0.9, 0.135, g, 'room-sign');
  }

  // ---- the galley: a fridge with a glass door, Xorgath's lunch in a paper bag on the middle shelf
  {
    const f = F.fridge, g = placed('fridge'), w = f.w, d = f.d, h = f.h;
    box(w, h, 0.03, M.white, g, 'fridge-back', 0, h / 2, -d / 2 + 0.015);
    for (const sx of [-1, 1]) box(0.03, h, d, M.white, g, 'fridge-side', sx * (w / 2 - 0.015), h / 2, 0);
    box(w, 0.04, d, M.white, g, 'fridge-top', 0, h - 0.02, 0); box(w, 0.12, d, M.white, g, 'fridge-base', 0, 0.06, 0);
    box(w - 0.06, h - 0.2, 0.01, M.fridgeLight, g, 'fridge-glow', 0, h / 2 + 0.03, -d / 2 + 0.035);
    for (const y of [0.55, 0.95, 1.3]) box(w - 0.06, 0.012, d - 0.08, M.glass, g, 'fridge-shelf', 0, y, 0);
    // the glass door (a frame and a pane), its handle
    box(w, 0.04, 0.04, M.white, g, 'fridge-door', 0, h - 0.06, d / 2); box(w, 0.04, 0.04, M.white, g, 'fridge-door', 0, 0.14, d / 2);
    for (const sx of [-1, 1]) box(0.04, h - 0.2, 0.04, M.white, g, 'fridge-door', sx * (w / 2 - 0.02), h / 2 + 0.04, d / 2);
    mesh(new THREE.PlaneGeometry(w - 0.08, h - 0.24), M.glass, group, 'fridge-glass').position.copy(g.localToWorld(new THREE.Vector3(0, h / 2 + 0.04, d / 2 + 0.005)));
    group.getObjectByName('fridge-glass').rotation.y = g.rotation.y;
    box(0.03, 0.45, 0.04, M.steel, g, 'fridge-handle', w / 2 - 0.07, 1.0, d / 2 + 0.04);
    // a couple of things on the shelves, and the lunch
    cyl(0.04, 0.04, 0.2, M.green, g, 'fridge-bottle', -0.2, 1.06, 0.05); cyl(0.04, 0.04, 0.2, M.red, g, 'fridge-bottle', -0.1, 1.06, 0.08);
    box(0.18, 0.1, 0.14, M.yellow, g, 'fridge-tub', 0.16, 1.36, 0.02);
    const bag = new THREE.Group(); bag.position.set(0.02, 0.56, 0.06); g.add(bag);
    box(0.26, 0.3, 0.16, M.paperBag, bag, 'lunch-bag', 0, 0.15, 0);
    const fold = box(0.26, 0.06, 0.16, M.paperBag, bag, 'lunch-bag-fold', 0, 0.32, 0); fold.rotation.x = 0.35;
    const cell = atlas.add('lunch', 512, 384, (c, w2, h2) => {
      c.fillStyle = '#b38a5a'; c.fillRect(0, 0, w2, h2); c.fillStyle = '#2a1a0a'; c.textAlign = 'center'; c.textBaseline = 'middle';
      fitText(c, "XORGATH'S", w2 * 0.9, 96, 'bold', '"Comic Sans MS", "Marker Felt", cursive'); c.fillText("XORGATH'S", w2 / 2, h2 * 0.2);
      fitText(c, 'LUNCH', w2 * 0.9, 110, 'bold', '"Comic Sans MS", "Marker Felt", cursive'); c.fillText('LUNCH', w2 / 2, h2 * 0.45);
      c.fillStyle = '#b3121a'; fitText(c, '— DO NOT TOUCH —', w2 * 0.92, 60, 'bold', '"Comic Sans MS", "Marker Felt", cursive'); c.fillText('— DO NOT TOUCH —', w2 / 2, h2 * 0.75);
      c.strokeStyle = '#b3121a'; c.lineWidth = 6; c.beginPath(); c.moveTo(w2 * 0.1, h2 * 0.9); c.quadraticCurveTo(w2 / 2, h2 * 0.97, w2 * 0.9, h2 * 0.88); c.stroke();
    });
    label(cell, 0.25, 0.19, bag, 'lunch-label', 0, 0.15, 0.081);
    parts.lunch = bag;
  }
  {
    const f = F.counter, g = placed('counter');
    box(f.w, f.h - 0.05, f.d, M.woodDark, g, 'counter', 0, (f.h - 0.05) / 2, 0); box(f.w + 0.04, 0.05, f.d + 0.04, M.white, g, 'counter-top', 0, f.h - 0.025, 0);
    for (const x of [-0.24, 0.24]) box(0.42, 0.7, 0.01, M.wood, g, 'counter-door', x, 0.42, f.d / 2 + 0.005);
    // a mug and the 'microwave' (a box that only goes 'ding')
    cyl(0.04, 0.035, 0.09, M.blue, g, 'mug', 0.32, f.h + 0.045, 0.05);
  }
  // the cabin radio on the counter: a little set with a speaker grille and a lit dial (the station name drawn live)
  const radioCanvas = document.createElement('canvas'); radioCanvas.width = 256; radioCanvas.height = 64;
  const radioTex = new THREE.CanvasTexture(radioCanvas); radioTex.colorSpace = THREE.SRGBColorSpace;
  const radioMat = new THREE.MeshBasicMaterial({ map: radioTex, toneMapped: false });
  {
    const f = F.radio, g = placed('radio');
    box(f.w, f.h, f.d, M.red, g, 'radio-body', 0, f.h / 2, 0);
    const gcell = atlas.add('grille', 128, 128, (c, w, h) => { c.fillStyle = '#2a2a2a'; c.fillRect(0, 0, w, h); c.fillStyle = '#777'; for (let y = 8; y < h; y += 12) for (let x = 8; x < w; x += 12) { c.beginPath(); c.arc(x, y, 3.5, 0, Math.PI * 2); c.fill(); } });
    label(gcell, 0.12, 0.12, g, 'radio-grille', -0.09, f.h / 2, f.d / 2 + 0.002);
    const dial = mesh(new THREE.PlaneGeometry(0.16, 0.05), radioMat, g, 'radio-dial'); dial.position.set(0.075, f.h / 2 + 0.03, f.d / 2 + 0.002);
    cyl(0.018, 0.018, 0.02, M.dark, g, 'radio-knob', 0.04, f.h / 2 - 0.05, f.d / 2 + 0.01).rotation.x = Math.PI / 2;
    cyl(0.018, 0.018, 0.02, M.dark, g, 'radio-knob', 0.11, f.h / 2 - 0.05, f.d / 2 + 0.01).rotation.x = Math.PI / 2;
    const ant = cyl(0.004, 0.004, 0.32, M.steel, g, 'radio-antenna', f.w / 2 - 0.04, f.h + 0.14, -0.03, 5); ant.rotation.z = -0.4;
    parts.radio = g;
  }
  const setRadio = ({ on = false, name = '', freq = '', playing = false } = {}) => {
    const c = radioCanvas.getContext('2d'); if (!c || typeof c.fillRect !== 'function') return;
    c.fillStyle = on ? '#16280f' : '#101010'; c.fillRect(0, 0, 256, 64);
    if (on) { c.fillStyle = '#9dff7a'; c.textAlign = 'center'; c.textBaseline = 'middle'; fitText(c, `${freq} ${name}`, 240, 30); c.fillText(`${freq} ${name}`, 128, 24); c.font = 'bold 16px Arial'; c.fillText(playing ? 'ON AIR' : 'SILENT (NO TRACKS YET)', 128, 50); }
    radioTex.needsUpdate = true;
  };
  setRadio({});
  // the tip jar on the counter
  {
    const f = F['tip-jar'], g = placed('tip-jar');
    mesh(new THREE.CylinderGeometry(0.06, 0.055, 0.17, 16, 1, true), M.glass, group, 'tip-jar-glass').position.copy(g.localToWorld(new THREE.Vector3(0, 0.085, 0)));
    cyl(0.055, 0.055, 0.04, M.gold, g, 'tip-jar-coins', 0, 0.02, 0); box(0.05, 0.03, 0.01, M.green, g, 'tip-jar-bill', 0.01, 0.06, 0.02).rotation.z = 0.5;
    const cell = atlas.add('tips', 256, 96, (c, w, h) => textCell(c, w, h, ['TIPS'], { bg: '#fffbe0', fg: '#1b2230', max: 80 }));
    label(cell, 0.1, 0.038, g, 'tip-jar-label', 0, 0.1, 0.062);
    void f;
  }

  // ---- sleeping quarters: a two-high bunk with alien-sized pillows, blankets and a ladder
  {
    const f = F.bunk, g = placed('bunk'), w = f.w, d = f.d;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(0.05, f.h, 0.05, M.steel, g, 'bunk-post', sx * (w / 2 - 0.025), f.h / 2, sz * (d / 2 - 0.025));
    for (const [y, mat] of [[0.42, M.blanket], [1.35, M.blanket2]]) {
      box(w - 0.04, 0.05, d - 0.04, M.woodDark, g, 'bunk-base', 0, y - 0.1, 0);
      box(w - 0.08, 0.14, d - 0.08, M.white, g, 'bunk-mattress', 0, y, 0);
      box(w * 0.62, 0.03, d - 0.06, mat, g, 'bunk-blanket', w * 0.17, y + 0.08, 0);
      const pl = box(0.34, 0.09, 0.4, M.pillow, g, 'bunk-pillow', -w / 2 + 0.25, y + 0.11, 0); pl.rotation.z = 0.08;
    }
    box(w - 0.04, 0.12, 0.03, M.steel, g, 'bunk-guard', 0, 1.52, d / 2 - 0.015);
    for (let k = 0; k < 4; k++) box(0.04, 0.025, 0.36, M.steel, g, 'bunk-ladder', w / 2 + 0.03, 0.35 + k * 0.32, 0.2);
    const cell = atlas.add('bunk-tags', 512, 96, (c, w2, h2) => textCell(c, w2, h2, ['TOP: XORGATH · BOTTOM: GUESTS'], { bg: '#f4f1e8', max: 56 }));
    label(cell, 0.55, 0.1, g, 'bunk-tag', 0, 0.95, d / 2 + 0.03);
  }

  // ---- the bovine research station: a comfy stall (wood walls, a hay bed, hay bales, a water bowl), signs
  const cowMount = new THREE.Object3D(); cowMount.name = 'cow-stall-mount';
  {
    const f = F.stall, g = placed('stall'), w = f.w, d = f.d;
    const plank = (len, x, z, ry) => { for (let k = 0; k < 4; k++) { const b = box(len, 0.2, 0.05, k % 2 ? M.wood : M.woodDark, g, 'stall-wall', x, 0.15 + k * 0.24, z); b.rotation.y = ry; } };
    plank(w, 0, -d / 2 + 0.03, 0); plank(d, -w / 2 + 0.03, 0, Math.PI / 2); plank(d, w / 2 - 0.03, 0, Math.PI / 2);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(0.08, 1.08, 0.08, M.woodDark, g, 'stall-post', sx * (w / 2 - 0.04), 0.54, sz * (d / 2 - 0.04));
    box(w - 0.1, 0.06, d - 0.1, M.hay, g, 'stall-hay', 0, 0.03, 0);
    for (let k = 0; k < 14; k++) { const s = box(0.24, 0.035, 0.18, k % 2 ? M.hay2 : M.hay, g, 'stall-hay', -w / 2 + 0.2 + ((k * 0.37) % (w - 0.4)), 0.07, -d / 2 + 0.2 + ((k * 0.53) % (d - 0.4))); s.rotation.y = k * 1.3; }
    box(0.5, 0.32, 0.36, M.hay2, g, 'hay-bale', w / 2 - 0.36, 0.16, -d / 2 + 0.26); box(0.5, 0.32, 0.36, M.hay, g, 'hay-bale', w / 2 - 0.36, 0.48, -d / 2 + 0.26);
    cyl(0.2, 0.16, 0.12, M.steel, g, 'water-bowl', -w / 2 + 0.32, 0.06, d / 2 - 0.3, 20); cyl(0.18, 0.18, 0.01, M.water, g, 'water', -w / 2 + 0.32, 0.11, d / 2 - 0.3, 20);
    const cell = atlas.add('stall', 768, 192, (c, w2, h2) => textCell(c, w2, h2, ['GUEST STALL: 1 COW', 'FRESH HAY DAILY · NO PROBING'], { bg: '#fff7e0', fg: '#4a2a10', border: '#6b4526', max: 64 }));
    label(cell, 0.8, 0.2, g, 'stall-sign', 0, 1.25, -d / 2 + 0.06);
    const sc = stallCow(); cowMount.position.set(...sc.at); cowMount.rotation.y = rad(sc.yaw); group.add(cowMount);
  }

  // ---- storage: shelves of crates, a stack of crates, the tiny broom and dustpan, lost and found, the complaint box
  // mounted directly above the paper shredder
  {
    const f = F['storage-shelf'], g = placed('storage-shelf');
    for (const sx of [-1, 1]) box(0.04, f.h, f.d, M.steel, g, 'shelf-upright', sx * (f.w / 2 - 0.02), f.h / 2, 0);
    const glyphBox = atlas.add('crate-label', 256, 96, (c, w, h) => textCell(c, w, h, ['SPARE PARTS'], { bg: '#d8c49a', fg: '#2a1a0a', max: 56 }));
    for (const y of [0.05, 0.6, 1.15]) {
      box(f.w, 0.03, f.d, M.steel, g, 'shelf', 0, y, 0);
      for (let k = 0; k < 3; k++) { const x = -f.w / 2 + 0.2 + k * 0.35; box(0.28, 0.3, 0.32, M.cardboard, g, 'crate', x, y + 0.165, 0); label(glyphBox, 0.22, 0.08, g, 'crate-label', x, y + 0.2, 0.162); }
    }
  }
  {
    const f = F.crates, g = placed('crates');
    box(f.w, f.h * 0.55, f.d, M.wood, g, 'crate', 0, f.h * 0.275, 0); box(f.w * 0.55, f.h * 0.45, f.d * 0.9, M.woodDark, g, 'crate', -f.w * 0.2, f.h * 0.775, 0);
    const cell = atlas.add('fragile', 256, 96, (c, w, h) => textCell(c, w, h, ['FRAGILE: EARTH STUFF'], { bg: '#d8c49a', fg: '#a01818', max: 48 }));
    label(cell, 0.4, 0.15, g, 'crate-label', 0, f.h * 0.3, f.d / 2 + 0.003);
  }
  {
    const g = placed('broom');
    const stick = cyl(0.008, 0.008, 0.62, M.wood, g, 'broom-stick', 0, 0.38, 0, 6); stick.rotation.z = 0.12;
    const br = cyl(0.03, 0.08, 0.12, M.bristle, g, 'broom-bristles', -0.04, 0.06, 0, 8); br.rotation.z = 0.12;
    const pan = box(0.16, 0.01, 0.12, M.red, g, 'dustpan', 0.15, 0.01, 0.06); pan.rotation.y = 0.3;
    box(0.02, 0.12, 0.02, M.red, g, 'dustpan-handle', 0.2, 0.06, 0.0);
    const cell = atlas.add('broom-tag', 256, 64, (c, w, h) => textCell(c, w, h, ['CREW SIZE'], { bg: '#fff', max: 40 }));
    label(cell, 0.09, 0.025, g, 'broom-tag', 0.0, 0.45, 0.02);
  }
  {
    const f = F['lost-found'], g = placed('lost-found');
    box(f.w, 0.02, f.d, M.cardboard, g, 'box', 0, 0.01, 0);
    for (const sx of [-1, 1]) box(0.015, f.h, f.d, M.cardboard, g, 'box', sx * f.w / 2, f.h / 2, 0);
    for (const sz of [-1, 1]) box(f.w, f.h, 0.015, M.cardboard, g, 'box', 0, f.h / 2, sz * f.d / 2);
    cyl(0.1, 0.12, 0.08, M.blue, g, 'lost-hat', -0.08, f.h - 0.02, 0); box(0.12, 0.04, 0.09, M.yellow, g, 'lost-glove', 0.1, f.h - 0.03, 0.04);
    const cell = atlas.add('lost', 512, 128, (c, w, h) => textCell(c, w, h, ['LOST & FOUND'], { bg: '#f4f1e8', fg: '#1b2230', max: 80 }));
    label(cell, 0.38, 0.095, g, 'lost-label', 0, f.h * 0.5, f.d / 2 + 0.01);
  }
  {
    const s = F.shredder, g = placed('shredder');
    box(s.w, s.h - 0.12, s.d, M.dark, g, 'shredder-bin', 0, (s.h - 0.12) / 2, 0); box(s.w + 0.02, 0.12, s.d + 0.02, M.white, g, 'shredder-head', 0, s.h - 0.06, 0);
    box(s.w * 0.7, 0.005, 0.02, M.pip, g, 'shredder-slot', 0, s.h + 0.001, 0);
    for (let k = 0; k < 6; k++) box(0.008, 0.18, 0.002, M.white, g, 'paper-strip', -0.08 + k * 0.032, s.h - 0.2, s.d / 2 + 0.004);
    const cell = atlas.add('shredder', 256, 64, (c, w, h) => textCell(c, w, h, ['SHREDDER'], { bg: '#1b2230', fg: '#ffffff', max: 44 }));
    label(cell, 0.24, 0.06, g, 'shredder-label', 0, s.h - 0.06, s.d / 2 + 0.012);
    const cb = F.complaints, g2 = placed('complaints');
    box(cb.w, cb.h, cb.d, M.wood, g2, 'complaint-box', 0, cb.h / 2, 0); box(cb.w * 0.6, 0.012, 0.01, M.pip, g2, 'complaint-slot', 0, cb.h - 0.06, cb.d / 2 + 0.002);
    // the chute: the complaint box empties straight into the shredder below
    box(0.08, cb.y0 - s.h + 0.02, 0.06, M.steel, g2, 'complaint-chute', 0, -(cb.y0 - s.h) / 2, -0.02);
    const cell2 = atlas.add('complaints', 384, 160, (c, w, h) => textCell(c, w, h, ['COMPLAINTS', 'WE READ EVERY ONE*'], { bg: '#f4f1e8', fg: '#1b2230', max: 60 }));
    label(cell2, 0.26, 0.108, g2, 'complaint-label', 0, cb.h * 0.42, cb.d / 2 + 0.003);
  }
  // the sign by the airstair: __ DAYS SINCE LAST UNPLANNED ABDUCTION (the number is drawn live; setDays)
  const daysCanvas = document.createElement('canvas'); daysCanvas.width = 1024; daysCanvas.height = 480;
  const daysTex = new THREE.CanvasTexture(daysCanvas); daysTex.colorSpace = THREE.SRGBColorSpace;
  const daysMat = new THREE.MeshStandardMaterial({ map: daysTex, roughness: 0.7 });
  const setDays = (n) => {
    const c = daysCanvas.getContext('2d'); if (!c || typeof c.fillRect !== 'function') return;
    const W = 1024, H = 480; c.fillStyle = '#f5f2e6'; c.fillRect(0, 0, W, H); c.strokeStyle = '#1b6b3a'; c.lineWidth = 18; c.strokeRect(9, 9, W - 18, H - 18);
    c.fillStyle = '#ffffff'; c.fillRect(60, 80, 300, 300); c.strokeStyle = '#222'; c.lineWidth = 6; c.strokeRect(60, 80, 300, 300);
    c.fillStyle = '#b3121a'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = 'bold 210px Arial, Helvetica, sans-serif'; c.fillText(String(cleanDays(n)), 210, 236);
    c.fillStyle = '#1b2230'; c.textAlign = 'left';
    ['DAYS SINCE', 'LAST UNPLANNED', 'ABDUCTION'].forEach((t, i) => { fitText(c, t, 600, 96); c.fillText(t, 395, 125 + i * 115); });
  };
  setDays(days);
  {
    const f = F['days-sign'], g = placed('days-sign');
    box(f.w + 0.04, f.h + 0.04, 0.02, M.dark, g, 'days-sign-back', 0, f.h / 2, -0.012);
    const p = mesh(new THREE.PlaneGeometry(f.w, f.h), daysMat, g, 'days-sign'); p.position.set(0, f.h / 2, 0.001);
  }

  // ---- the passenger viewing area: a lectern with the big 3-ring binder of crop circle designs (open)
  {
    const f = F.lectern, g = placed('lectern');
    box(0.12, f.h - 0.1, 0.12, M.woodDark, g, 'lectern-post', 0, (f.h - 0.1) / 2, 0); box(0.4, 0.04, 0.34, M.woodDark, g, 'lectern-foot', 0, 0.02, 0);
    const top = new THREE.Group(); top.position.set(0, f.h, 0.02); top.rotation.x = 0.45; g.add(top);
    box(f.w, 0.03, f.d, M.wood, top, 'lectern-top', 0, 0, 0);
    box(0.46, 0.05, 0.34, M.blue, top, 'binder', 0, 0.03, 0);
    for (let k = 0; k < 3; k++) { const ring = mesh(new THREE.TorusGeometry(0.025, 0.004, 5, 12, Math.PI), M.steel, top, 'binder-ring'); ring.position.set(0, 0.06, -0.09 + k * 0.09); ring.rotation.y = Math.PI / 2; }
    const pages = atlas.add('crop-designs', 768, 576, (c, w, h) => {
      c.fillStyle = '#fbfaf4'; c.fillRect(0, 0, w, h); c.fillStyle = '#ccc'; c.fillRect(w / 2 - 3, 0, 6, h);
      c.fillStyle = '#1b2230'; c.textAlign = 'center'; c.font = 'bold 34px Arial'; c.fillText('CROP CIRCLE DESIGNS', w * 0.25, 44); c.fillText('VOL. 3 (APPROVED)', w * 0.75, 44);
      c.strokeStyle = '#3c6a2a'; c.lineWidth = 5;
      const ring = (cx, cy, r) => { c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.stroke(); };
      [60, 44, 28, 12].forEach((r) => ring(w * 0.25, h * 0.5, r * 2.6));
      for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; ring(w * 0.25 + Math.cos(a) * 110, h * 0.5 + Math.sin(a) * 110, 34); }
      ring(w * 0.75, h * 0.5, 90); for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2 - Math.PI / 2; ring(w * 0.75 + Math.cos(a) * 150, h * 0.5 + Math.sin(a) * 150, 44); }
      c.font = 'italic 26px Arial'; c.fillStyle = '#7a1a1a'; c.fillText('(do NOT tell the cows)', w * 0.75, h - 36);
    });
    label(pages, 0.44, 0.33, top, 'binder-pages', 0, 0.056, 0, 0).rotation.set(-Math.PI / 2, 0, 0);
    const spine = atlas.add('binder-spine', 512, 96, (c, w, h) => textCell(c, w, h, ['CROP CIRCLES'], { bg: '#3b6fb6', fg: '#fff', max: 64 }));
    label(spine, 0.3, 0.05, top, 'binder-spine', 0, 0.03, 0.172).rotation.x = 0;
  }
  // a wall shelf of misunderstood Earth artifacts (by the airstair): a single missing sock, a rubber duck, a traffic
  // cone, a TV remote, a spork; each with a tag
  {
    const f = F.artifacts, g = placed('artifacts');
    box(f.w, 0.03, f.d, M.wood, g, 'artifact-shelf', 0, 0, 0);
    for (const sx of [-1, 1]) { const b = box(0.02, 0.16, f.d * 0.8, M.steel, g, 'shelf-bracket', sx * (f.w / 2 - 0.08), -0.08, 0); b.rotation.x = 0; }
    const items = [
      ['sock', 'A SOCK (ONE). WHERE IS THE OTHER?'], ['duck', 'BATH ADMIRAL'], ['cone', 'TINY TRAFFIC HAT'], ['remote', 'COMMAND WAND (NO EFFECT)'], ['spork', 'FORK? SPOON? BOTH?'],
    ];
    items.forEach(([kind, tag], i) => {
      const x = -f.w / 2 + 0.09 + i * (f.w - 0.18) / 4, it = new THREE.Group(); it.position.set(x, 0.015, 0); g.add(it);
      if (kind === 'sock') { box(0.05, 0.13, 0.03, M.sock, it, 'sock', 0, 0.065, 0); box(0.09, 0.04, 0.03, M.sock, it, 'sock', 0.02, 0.02, 0); }
      if (kind === 'duck') { mesh(new THREE.SphereGeometry(0.04, 10, 8), M.rubber, it, 'duck').position.set(0, 0.04, 0); mesh(new THREE.SphereGeometry(0.025, 8, 6), M.rubber, it, 'duck').position.set(0.03, 0.085, 0); box(0.02, 0.008, 0.015, M.orange, it, 'duck-bill', 0.06, 0.085, 0); }
      if (kind === 'cone') { cyl(0.004, 0.035, 0.1, M.orange, it, 'cone', 0, 0.05, 0, 10); box(0.08, 0.008, 0.08, M.orange, it, 'cone-base', 0, 0.004, 0); }
      if (kind === 'remote') { const r = box(0.04, 0.015, 0.13, M.dark, it, 'remote', 0, 0.008, 0); r.rotation.y = 0.3; }
      if (kind === 'spork') { const s = box(0.012, 0.004, 0.12, M.white, it, 'spork', 0, 0.004, 0); s.rotation.y = -0.4; }
      const cell = atlas.add(`tag-${kind}`, 512, 96, (c, w, h) => textCell(c, w, h, [tag], { bg: '#fffbe0', fg: '#1b2230', max: 44 }));
      label(cell, 0.15, 0.028, it, 'artifact-tag', 0, 0.0, f.d / 2 + 0.002);
    });
    const cell = atlas.add('artifacts-title', 768, 96, (c, w, h) => textCell(c, w, h, ['MISUNDERSTOOD EARTH ARTIFACTS'], { bg: '#1b3a52', fg: '#e8f4ff', max: 52 }));
    label(cell, 0.78, 0.098, g, 'artifact-title', 0, 0.3, -f.d / 2 + 0.005);
  }
  // the souvenir wall: three shelves of cheap souvenirs and photos 'collected around the county' (the captions come
  // from the souvenir set: a regional file the app passes; no brands or logos)
  {
    const set = cleanSouvenirs(souvenirs), f = F['souvenir-shelf'], g = placed('souvenir-shelf');
    for (const sx of [-1, 1]) box(0.03, f.h, f.d, M.woodDark, g, 'shelf-upright', sx * (f.w / 2 - 0.015), f.h / 2, 0);
    const shelfY = [0.45, 0.95, 1.45];
    for (const y of shelfY) box(f.w, 0.025, f.d, M.wood, g, 'shelf', 0, y, 0);
    const title = atlas.add('souvenir-title', 1024, 96, (c, w, h) => textCell(c, w, h, [set.title], { bg: '#f5a623', fg: '#1b2230', max: 64 }));
    label(title, f.w - 0.1, 0.12, g, 'souvenir-title', 0, f.h - 0.06, f.d / 2 + 0.003);
    const palette = [0xc0392b, 0x2e86c1, 0x27ae60, 0xf1c40f, 0x8e44ad, 0xe67e22];
    set.items.forEach((it, i) => {
      const shelf = shelfY[i % 3], slot = Math.floor(i / 3), x = -f.w / 2 + 0.18 + slot * ((f.w - 0.36) / Math.max(1, Math.ceil(set.items.length / 3) - 1)), col = it.colors?.[0] ?? palette[i % palette.length];
      const s = new THREE.Group(); s.position.set(x, shelf + 0.0125, 0.02); g.add(s);
      const cap = atlas.add(`souv-${i}`, 384, 72, (c, w, h) => textCell(c, w, h, [it.caption], { bg: '#ffffff', fg: '#1b2230', max: 40 }));
      if (it.kind === 'photo' || it.kind === 'postcard') {
        const pic = atlas.add(`souv-pic-${i}`, 256, 192, (c, w, h) => {
          const hue = (i * 47) % 360; c.fillStyle = `hsl(${hue},45%,72%)`; c.fillRect(0, 0, w, h);
          c.fillStyle = `hsl(${(hue + 120) % 360},35%,40%)`; c.beginPath(); c.moveTo(0, h * 0.7); for (let x2 = 0; x2 <= w; x2 += 16) c.lineTo(x2, h * (0.55 + 0.12 * Math.sin(x2 * 0.05 + i))); c.lineTo(w, h); c.lineTo(0, h); c.fill();
          c.fillStyle = '#ffe9a0'; c.beginPath(); c.arc(w * 0.75, h * 0.25, 18, 0, Math.PI * 2); c.fill();
          // a tiny saucer photobombing every picture
          c.fillStyle = '#c8ccd2'; c.beginPath(); c.ellipse(w * 0.3, h * 0.22, 26, 7, 0, 0, Math.PI * 2); c.fill(); c.fillStyle = '#9fe0ff'; c.beginPath(); c.ellipse(w * 0.3, h * 0.19, 10, 7, 0, Math.PI, 0); c.fill();
          c.strokeStyle = it.kind === 'postcard' ? '#ffffff' : '#3a2a1a'; c.lineWidth = 14; c.strokeRect(0, 0, w, h);
        });
        const fr = box(0.2, 0.15, 0.015, M.woodDark, s, 'photo-frame', 0, 0.09, -0.04); fr.rotation.x = -0.12;
        label(pic, 0.18, 0.135, s, 'photo', 0, 0.09, -0.031).rotation.x = -0.12;
      } else if (it.kind === 'mug') {
        cyl(0.045, 0.04, 0.1, colMat(col), s, 'souvenir-mug', 0, 0.05, 0);
      } else if (it.kind === 'globe') {
        mesh(new THREE.SphereGeometry(0.055, 14, 10), M.glass, group, 'snow-globe').position.copy(g.localToWorld(s.position.clone().add(new THREE.Vector3(0, 0.1, 0))));
        cyl(0.05, 0.055, 0.04, M.woodDark, s, 'snow-globe-base', 0, 0.02, 0); box(0.04, 0.05, 0.03, colMat(col), s, 'snow-globe-scene', 0, 0.07, 0);
      } else if (it.kind === 'pennant') {
        const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(0.22, 0.045); sh.lineTo(0, 0.09); sh.closePath();
        const p = mesh(new THREE.ShapeGeometry(sh), colMat(col, { side: THREE.DoubleSide }), s, 'pennant'); p.position.set(-0.11, 0.12, -0.1);
      } else {
        box(0.07, 0.05, 0.01, colMat(col), s, 'magnet', 0, 0.06, -0.05);
      }
      label(cap, 0.2, 0.0375, s, 'souvenir-caption', 0, 0.02, f.d / 2 - 0.015);
    });
  }

  // ---- by the pilot's chair: fuzzy dice hanging from a little hook on the console
  {
    const K = CONSOLE, x = K.cx - 0.36, z = K.cz - 0.62, top = K.top + 0.55;
    cyl(0.006, 0.006, 0.55, M.steel, still, 'dice-post', x, K.top + 0.275, z, 5);
    box(0.12, 0.006, 0.006, M.steel, still, 'dice-hook', x + 0.06, top, z);
    const dice = new THREE.Group(); dice.name = 'fuzzy-dice'; dice.position.set(x + 0.11, top, z); group.add(dice);
    for (const [dx, len, mat] of [[-0.025, 0.16, M.fuzzPink], [0.03, 0.2, M.fuzzWhite]]) {
      const s = mesh(new THREE.CylinderGeometry(0.002, 0.002, len, 4), M.string, dice, 'dice-string'); s.position.set(dx, -len / 2, 0);
      const d = mesh(new THREE.BoxGeometry(0.06, 0.06, 0.06, 2, 2, 2), mat, dice, 'fuzzy-die'); d.position.set(dx, -len - 0.03, 0); d.rotation.set(0.3, dx * 20, 0.2);
      for (const [px, py] of [[0, 0], [0.015, 0.015], [-0.015, -0.015]]) { const p = mesh(new THREE.CircleGeometry(0.007, 6), M.pip, d, 'die-pip'); p.position.set(px, py, 0.031); }
    }
    parts.dice = dice;
    void PILOT_SEAT;
  }

  // ---- the engine room (inside the pedestal): the anti-gravity drive held together with duct tape, a glowing
  // check-engine light that is ON, a note, an amber work light
  {
    const [cx, cz] = aroundDeck(0.42, 0), eng = new THREE.Group(); eng.name = 'engine-room'; eng.position.set(cx, CABIN.floor, cz); still.add(eng);
    box(0.7, 0.18, 0.46, M.dark, eng, 'drive-plinth', 0, 0.09, -0.05);
    cyl(0.24, 0.28, 0.72, M.copper, eng, 'drive-housing', 0, 0.54, -0.05, 20);
    const ring = mesh(new THREE.TorusGeometry(0.31, 0.04, 8, 28), M.coreRing, eng, 'drive-ring'); ring.position.set(0, 0.62, -0.05); ring.rotation.x = Math.PI / 2;
    const core = mesh(new THREE.SphereGeometry(0.16, 18, 12), M.core, group, 'drive-core'); core.position.set(cx, CABIN.floor + 1.02, cz - 0.05); parts.core = core;
    for (const sx of [-1, 1]) { const p = cyl(0.035, 0.035, 0.9, M.steel, eng, 'drive-pipe', sx * 0.3, 0.75, -0.2, 8); p.rotation.z = sx * 0.35; }
    // duct tape: wrinkly grey bands round the housing, criss-crossed over a crack, and a strip round the ring
    for (const [y, tilt] of [[0.32, 0.12], [0.5, -0.18], [0.7, 0.22], [0.86, -0.05]]) { const t = mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.07, 20, 1, true), M.tape, eng, 'duct-tape'); t.position.set(0, y, -0.05); t.rotation.z = tilt; }
    for (const a of [-0.6, 0.6]) { const t = box(0.07, 0.5, 0.012, M.tape, eng, 'duct-tape', 0, 0.58, 0.24); t.rotation.z = a; }
    const ct = mesh(new THREE.TorusGeometry(0.31, 0.05, 6, 10, 1.2), M.tape, eng, 'duct-tape'); ct.position.set(0, 0.62, -0.05); ct.rotation.x = Math.PI / 2;
    const note = atlas.add('drive-note', 384, 192, (c, w, h) => { c.fillStyle = '#fff59a'; c.fillRect(0, 0, w, h); c.fillStyle = '#1b2230'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = 'bold 44px "Comic Sans MS", cursive'; c.fillText('DO NOT TAP', w / 2, h * 0.35); c.font = '30px "Comic Sans MS", cursive'; c.fillText('(it knows)', w / 2, h * 0.72); });
    label(note, 0.16, 0.08, eng, 'drive-note', 0.12, 0.42, 0.27).rotation.y = 0.2;
  }
  // the check-engine light (on the pedestal's inner wall beside the door, facing in) with its label; the bumper
  // sticker on the door's outside is part of the door (build.js)
  {
    const [x, z] = aroundDeck(DECK.column - 0.08, ENGINE_DOOR.phi + 0.62), g = new THREE.Group(); g.name = 'check-engine'; g.position.set(x, CABIN.floor + 1.45, z);
    g.lookAt(DECK.x, CABIN.floor + 1.45, DECK.z); still.add(g);
    box(0.2, 0.14, 0.02, M.dark, g, 'check-engine-bezel', 0, 0, 0);
    const ic = document.createElement('canvas'); ic.width = 256; ic.height = 160; const c = ic.getContext('2d');
    if (c && typeof c.fillRect === 'function') {
      c.fillStyle = '#000'; c.fillRect(0, 0, 256, 160); c.strokeStyle = '#fff'; c.fillStyle = '#fff'; c.lineWidth = 12;
      c.strokeRect(70, 50, 110, 60); c.fillRect(95, 28, 60, 22); c.fillRect(180, 65, 34, 30); c.fillRect(36, 60, 34, 40); c.fillRect(110, 112, 30, 18);
    }
    M.checkEngine.map = new THREE.CanvasTexture(ic); M.checkEngine.map.colorSpace = THREE.SRGBColorSpace;
    const lit = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.1), M.checkEngine); lit.name = 'check-engine-light'; lit.position.set(0, 0, 0.012); g.add(lit); parts.checkEngine = lit;
    const cell = atlas.add('check-engine', 512, 96, (c, w, h) => textCell(c, w, h, ['CHECK ENGINE'], { bg: '#1b1b1b', fg: '#ffb020', max: 64 }));
    label(cell, 0.24, 0.045, g, 'check-engine-label', 0, -0.11, 0.012);
    const wl = new THREE.PointLight(0xffb85a, 1.4, 2.2, 1.6); wl.name = 'engine-light'; wl.position.set(x * 0.5 + DECK.x * 0.5, CABIN.floor + 1.6, z * 0.5 + DECK.z * 0.5); group.add(wl);
  }

  labelMat.map.needsUpdate = true;
  // the check-engine icon glows: draw it additively over the lit plane
  // merge the still parts by material (a few draws for the whole inside)
  still.updateMatrixWorld(true);
  const flat = []; still.traverse((o) => { if (o.isMesh) flat.push(o); });
  for (const m of flat) still.attach(m);
  for (const g of [...still.children]) if (!g.isMesh && g.children.length === 0) still.remove(g);
  mergeStill(still);
  const lampLight = [];
  for (const az of [54, 198, 306]) { const [x, z] = atAz(az, 2.9); const l = new THREE.PointLight(0xfff1d8, 1.1, 4.5, 1.6); l.name = 'ceiling-light-glow'; l.position.set(x, CABIN.ceiling - 0.35, z); group.add(l); lampLight.push(l); }

  let lightsOn = true;
  function update(state = {}, t = 0) {
    const on = state.cabinLights !== false;
    if (on !== lightsOn) { lightsOn = on; M.lamp.emissiveIntensity = on ? 1.6 : 0; M.lamp.color.setHex(on ? 0xfff6e0 : 0x555555); for (const l of lampLight) l.visible = on; }
    // the drive throbs; the check-engine light glows steady (it is ON) with a slow flicker of worry
    const k = 0.75 + 0.25 * Math.sin(t * 3.1);
    M.core.color.setRGB(0.55 * k, 1.0 * k, 0.69 * k);
    M.checkEngine.color.setRGB(1, 0.55 + 0.1 * Math.sin(t * 7), 0.1);
    if (parts.dice) parts.dice.rotation.z = Math.sin(t * 1.7) * 0.08 + (state.roll || 0) * 0.01;
  }
  return { group, update, setDays, setRadio, cowMount, parts, atlas, materials: M };
}
