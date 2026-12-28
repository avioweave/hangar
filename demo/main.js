// main.js - the AvioWeave Hangar demo: one model in a hangar, driven only by the keyboard (keys.js), with a Sim / Demo
// mode switch, a trim indicator, paint pickers and a level-of-detail panel beside the view. Not wired to any hardware.
// Test hooks: window.demo = { plane, state, render(dt), stop(), start(), camera, orbit, target, setDistance(m),
// setView(name), stats() }.
import * as THREE from 'three';
import {
  MODELS, LIVERY_PATTERNS, WING_PATTERNS, LIVERY_PALETTES, LOD_LEVELS, hexCss, cleanRegistration, isMadeUpRegistration, VERSION,
} from '../src/index.js';
import { LEGEND, VIEWS, bindingFor, initialState, press, release, controlsFrom, FLAP_NOTCHES } from './keys.js';

const $ = (id) => document.getElementById(id);
const canvas = $('scene');

function webgl() { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; } }

// ---- model picker (one model for now; more vehicle types may come later)
for (const [id, m] of Object.entries(MODELS)) $('model').append(new Option(`${m.name} (${m.kind})`, id));

let renderer = null;
if (!webgl()) { document.querySelector('.nogl').hidden = false; canvas.hidden = true; }
else renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(35, 1.5, 0.02, 3000);
const hemi = new THREE.HemisphereLight(0xdde8f5, 0x565c64, 1.2);
const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(-6, 10, -4);
const fill = new THREE.DirectionalLight(0xe6eefc, 0.5); fill.position.set(-5, 1.2, -7);
scene.add(hemi, sun, fill);

// ---- the model(s)
let state = initialState();
let modelId = Object.keys(MODELS)[0];
const custom = {};   // colors picked by hand (override the color set)
let registration = 'NAVIO';
const livery = () => {
  const p = LIVERY_PALETTES[state.palette];
  return {
    registration, pattern: LIVERY_PATTERNS[state.pattern], wingPattern: WING_PATTERNS[state.wingPattern],
    colors: { base: custom.base ?? p.base, primary: custom.primary ?? p.primary, accent: custom.accent ?? p.accent },
  };
};
let plane = MODELS[modelId].build({ ...livery(), level: 'auto', mode: state.mode });
scene.add(plane.group);
let lineup = null;   // three copies at fixed levels, side by side (built the first time S is pressed)
function buildLineup() {
  lineup = LOD_LEVELS.map((lv, i) => {
    const p = MODELS[modelId].build({ ...livery(), levels: [lv], level: lv, mode: state.mode });
    p.group.position.x = (1 - i) * 12;   // high on the left, low on the right, seen from the default camera
    scene.add(p.group);
    return p;
  });
}
const planes = () => [plane, ...(lineup || [])];

// ---- floor
const floorC = document.createElement('canvas'); floorC.width = floorC.height = 512;
const fg = floorC.getContext('2d');
const floorTex = new THREE.CanvasTexture(floorC); floorTex.colorSpace = THREE.SRGBColorSpace;
const floor = new THREE.Mesh(new THREE.CircleGeometry(600, 96), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.9 }));
floor.rotation.x = -Math.PI / 2; floor.position.y = plane.groundY - 0.1; scene.add(floor);
function setNight(night) {
  scene.background = new THREE.Color(night ? 0x0d1117 : 0xc9dbea);
  hemi.intensity = night ? 0.8 : 1.6; sun.intensity = night ? 0.6 : 2.2; fill.intensity = night ? 0.7 : 0.35;
  const g = fg.createRadialGradient(256, 256, 0, 256, 256, 256);
  g.addColorStop(0, night ? '#4b525b' : '#b4b8bc'); g.addColorStop(0.03, night ? '#3a4048' : '#adb1b5'); g.addColorStop(1, night ? '#161a20' : '#a2a6aa');
  fg.fillStyle = g; fg.fillRect(0, 0, 512, 512);
  fg.strokeStyle = night ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.16)'; fg.lineWidth = 1;
  for (let r = 2; r < 256; r += 3) { fg.beginPath(); fg.arc(256, 256, r, 0, Math.PI * 2); fg.stroke(); }
  floorTex.needsUpdate = true;
}

// ---- camera: orbit around a target point. Drag to turn, right-drag or Shift-drag to pan, wheel or = - to zoom,
// Shift+arrows to pan, Shift+1..6 for the preset views, O to reset.
const target = new THREE.Vector3(0, 0.9, 0);
const orbit = { az: -2.35, el: 0.3, dist: 15 };
const MIN_DIST = 0.8, MAX_DIST = 400;
let lastView = 'quarter';
// where each preset view looks from: target point, around (az), up (el), distance
const VIEW_SPOTS = {
  nose: { target: [0, 1.2, -3.95], az: -2.55, el: 0.12, dist: 2.4 },       // spinner, blades and the cowl front
  tail: { target: [-0.6, 1.4, 3.4], az: -0.6, el: 0.55, dist: 3.2 },      // elevator and its trim tab, from behind
  wing: { target: [-2.6, 1.05, -0.5], az: -1.25, el: 0.75, dist: 5.5 },    // left wing: flaps, aileron, paint
  cabin: { target: [0, 1.35, -1.0], az: -2.0, el: 0.85, dist: 3.2 },       // seats and panel through the canopy
  quarter: { target: [0, 0.9, 0], az: -2.35, el: 0.3, dist: 15 },          // the whole airplane, front left
  top: { target: [0, 1.0, 0.2], az: 0.0001, el: 1.45, dist: 17 },          // from above, nose up the screen
};
function placeCamera() {
  orbit.el = Math.max(-0.05, Math.min(1.5, orbit.el));
  orbit.dist = Math.max(MIN_DIST, Math.min(MAX_DIST, orbit.dist));
  camera.position.set(target.x + orbit.dist * Math.cos(orbit.el) * Math.sin(orbit.az), target.y + orbit.dist * Math.sin(orbit.el), target.z + orbit.dist * Math.cos(orbit.el) * Math.cos(orbit.az));
  camera.lookAt(target);
  camera.updateMatrixWorld();
}
function setView(name) {
  const v = VIEW_SPOTS[name] || VIEW_SPOTS.quarter;
  target.set(...v.target); Object.assign(orbit, { az: v.az, el: v.el, dist: v.dist });
  if (state.lineup && name === 'quarter') orbit.dist = 38;
  lastView = name; placeCamera();
}
const resetCamera = () => setView('quarter');
/** Slide the target (and camera) across the screen: dx, dy in screen fractions. */
function pan(dx, dy) {
  const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0), up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
  const k = orbit.dist * 0.9;
  target.addScaledVector(right, -dx * k).addScaledVector(up, dy * k);
  placeCamera();
}
const zoom = (f) => { orbit.dist *= f; placeCamera(); };
let drag = null;
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => {
  drag = { x: e.clientX, y: e.clientY, pan: e.button === 2 || e.button === 1 || e.shiftKey };
  canvas.setPointerCapture(e.pointerId); canvas.focus();
});
canvas.addEventListener('pointermove', (e) => {
  if (!drag) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (drag.pan) pan(dx / (canvas.clientHeight || 600), dy / (canvas.clientHeight || 600));
  else { orbit.az -= dx * 0.008; orbit.el += dy * 0.006; placeCamera(); }
  drag.x = e.clientX; drag.y = e.clientY;
});
canvas.addEventListener('pointerup', () => { drag = null; });
canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoom(Math.pow(1.0015, e.deltaY)); }, { passive: false });
function resize() {
  if (!renderer) return;
  const w = canvas.clientWidth || 800, h = canvas.clientHeight || 500;
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(canvas);

// ---- the pretend airplane's moving systems (only what the keys need: engine, gear travel)
const sim = { gear: 1, rpm: 0, crank: 0 };
const approach = (a, b, step) => a + Math.max(-step, Math.min(step, b - a));
function simulate(dt) {
  sim.gear = approach(sim.gear, state.gearDown ? 1 : 0, dt / 3);   // about 3 seconds from up to down
  if (state.engine) { sim.crank += dt; sim.rpm = sim.crank < 1.2 ? 140 : approach(Math.max(sim.rpm, 600), 2300, 1500 * dt); }
  else { sim.crank = 0; sim.rpm = approach(sim.rpm, 0, 900 * dt); }
}
function planeState() {
  return {
    gear: { nose: sim.gear, left: sim.gear, right: sim.gear }, rpm: sim.rpm, lights: { ...state.lights }, blink: true,
    avionics: state.avionics, pitotHeat: state.pitotHeat, deIce: state.deIce, propHeat: state.propHeat, cowlOpen: state.cowl ? 1 : 0,
    cabinBright: state.night ? 1 : 2.2, controls: controlsFrom(state.held), flaps: state.flapNotch / FLAP_NOTCHES, trim: state.trim,
    canopy: state.doors ? 1 : 0,                 // D slides the canopy hood back / forward
  };
}

// ---- visual mode: sim (realistic only) or demo (visuals that explain)
function applyMode() {
  for (const p of planes()) p.setMode(state.mode);
  $('modeSim').checked = state.mode === 'sim'; $('modeDemo').checked = state.mode === 'demo';
  $('modeNote').textContent = state.mode === 'sim' ? 'what the real airplane shows' : 'extra glows and bigger swings to explain';
}
for (const id of ['modeSim', 'modeDemo']) $(id).addEventListener('change', (e) => { state = { ...state, mode: e.target.value }; applyMode(); canvas.focus(); });

// ---- paint
function applyLivery() {
  const l = livery();
  for (const p of planes()) p.setLivery(l);
  $('cBase').value = hexCss(plane.livery.colors.base); $('cPrimary').value = hexCss(plane.livery.colors.primary); $('cAccent').value = hexCss(plane.livery.colors.accent);
  $('patternName').textContent = `Body: ${l.pattern}`;
  $('wingName').textContent = `Wings: ${l.wingPattern}`;
  $('paletteName').textContent = Object.keys(custom).length ? 'Colors: picked by hand' : `Colors: ${LIVERY_PALETTES[state.palette].name}`;
  if (document.activeElement !== $('reg')) $('reg').value = plane.livery.registration;
}
for (const [id, k] of [['cBase', 'base'], ['cPrimary', 'primary'], ['cAccent', 'accent']]) $(id).addEventListener('input', (e) => { custom[k] = e.target.value; applyLivery(); });

// ---- tail number: paints as you type (after a short pause), and on Enter or leaving the box. A mark that could
// belong to a real US airplane (N then 1-9) is refused with a message.
const REG_HINT = 'N, then a letter or 0 (never a real US number)';
let regTimer = 0;
function regNote(text, cls = '') { const n = $('regNote'); n.textContent = text; n.className = 'note' + (cls ? ' ' + cls : ''); $('reg').classList.toggle('bad', cls === 'bad'); }
function tryRegistration(final) {
  clearTimeout(regTimer);
  const text = cleanRegistration($('reg').value);
  if (isMadeUpRegistration(text)) {
    if (text !== registration) { registration = text; applyLivery(); regNote(`Painted ${text}`, 'ok'); }
    return true;                                                       // unchanged: keep whatever the note says
  }
  if (!final && text.length < 2) { regNote(REG_HINT); return false; }   // still typing
  const why = /^N[1-9]/.test(text) ? 'N followed by 1-9 is a real US number' : !text.startsWith('N') ? 'it must start with N' : 'use up to 6 letters and digits';
  regNote(`"${text || ' '}" refused: ${why}${final ? `; kept ${registration}` : ''}`, 'bad');
  if (final) $('reg').value = registration;
  return false;
}
$('reg').addEventListener('input', () => { clearTimeout(regTimer); regTimer = setTimeout(() => tryRegistration(false), 350); });
$('reg').addEventListener('blur', () => tryRegistration(true));
// Enter: paint it and give the keys back to the view; if refused, stay in the box so it can be fixed
$('regForm').addEventListener('submit', (e) => { e.preventDefault(); if (tryRegistration(true)) canvas.focus(); });

// ---- keyboard
function onPress(e) {
  const b = bindingFor(e.key, e.shiftKey, e.code), a = b.action;
  if (a === 'registration') { $('reg').focus(); $('reg').select(); return; }
  if (a === 'camera') { resetCamera(); return; }
  if (a.startsWith('view:')) { setView(a.slice(5)); return; }
  if (a.startsWith('pan:')) { const d = 0.06; pan(...{ left: [-d, 0], right: [d, 0], up: [0, -d], down: [0, d] }[a.slice(4)]); return; }
  if (a.startsWith('zoom:')) { zoom(a === 'zoom:in' ? 1 / 1.15 : 1.15); return; }
  const before = state;
  state = press(state, e.key, e.shiftKey, e.code);
  if (state.pattern !== before.pattern || state.wingPattern !== before.wingPattern) applyLivery();
  if (state.palette !== before.palette) { for (const k of Object.keys(custom)) delete custom[k]; applyLivery(); }
  if (state.mode !== before.mode) applyMode();
  if (state.lod !== before.lod) plane.setLevel(state.lod);
  if (state.night !== before.night) setNight(state.night);
  if (state.jacks !== before.jacks) for (const p of planes()) p.setJacks(state.jacks);
  if (state.lineup !== before.lineup) {
    if (state.lineup && !lineup) buildLineup();
    plane.group.visible = !state.lineup; lineup.forEach((p) => { p.group.visible = state.lineup; });
    resetCamera();
  }
}
addEventListener('keydown', (e) => {
  if (e.target.closest?.('input, select, textarea')) {
    if (e.key === 'Escape') { e.target.blur(); canvas.focus(); }
    return;
  }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const b = bindingFor(e.key, e.shiftKey, e.code);
  if (!b) return;
  e.preventDefault();
  if (e.repeat && !b.repeat) return;
  onPress(e);
});
addEventListener('keyup', (e) => { state = release(state, e.key); });
addEventListener('blur', () => { state = { ...state, held: {} }; });

// ---- key list, trim indicator and level-of-detail panel
const legend = $('legend');
for (const [keys, text, what] of LEGEND) {
  const row = document.createElement('div'); row.className = 'row';
  row.innerHTML = `<span>${keys.split(' ').map((k) => `<kbd>${k}</kbd>`).join(' ')}</span><span>${text}</span><span class="st" data-what="${what}"></span>`;
  legend.append(row);
}
const onOff = (v) => [v ? 'on' : 'off', !!v];
function statusOf(a) {
  if (a.startsWith('light:')) return onOff(state.lights[a.slice(6)]);
  switch (a) {
    case 'engine': return [sim.rpm > 0 ? `${Math.round(sim.rpm)} rpm` : 'off', state.engine];
    case 'gear': return [sim.gear === 1 ? 'down' : sim.gear === 0 ? 'up' : 'moving', sim.gear === 1];
    case 'doors': { const c = plane.view.canopy; return [c > 0.98 ? 'open' : c < 0.02 ? 'shut' : 'sliding', c > 0.02]; }
    case 'cowl': return [state.cowl ? 'open' : 'shut', state.cowl];
    case 'flaps': return [`${state.flapNotch * 10}°`, state.flapNotch > 0];
    case 'trim': return [state.trim === 0 ? '0' : (state.trim > 0 ? '+' : '') + state.trim.toFixed(1), state.trim !== 0];
    case 'aileron': case 'elevator': case 'rudder': { const v = controlsFrom(state.held)[a]; return [v ? (v > 0 ? '+1' : '-1') : '0', !!v]; }
    case 'avionics': case 'pitotHeat': case 'propHeat': case 'jacks': case 'lineup': return onOff(state[a]);
    case 'deIce': return state.deIce ? [plane.view.boots > 0.05 ? 'inflating' : 'on', true] : ['off', false];
    case 'mode': return [state.mode, state.mode === 'demo'];
    case 'night': return [state.night ? 'dim' : 'day', false];
    case 'pattern': return [LIVERY_PATTERNS[state.pattern], false];
    case 'wingPattern': return [WING_PATTERNS[state.wingPattern], false];
    case 'palette': return [`${state.palette + 1}/${LIVERY_PALETTES.length}`, false];
    case 'registration': return [plane.livery.registration, false];
    case 'lod': return [state.lod, false];
    case 'view': return [lastView, false];
    case 'zoom': return [`${orbit.dist.toFixed(orbit.dist < 10 ? 1 : 0)} m`, false];
    default: return ['', false];
  }
}
const lodBody = $('lodTable').tBodies[0];
let frameInfo = { calls: 0, triangles: 0 };
function panels() {
  for (const td of legend.querySelectorAll('.st')) { const [t, on] = statusOf(td.dataset.what); td.textContent = t; td.classList.toggle('on', on); }
  // trim indicator: where the trim is set (the bar) in NOSE DN .. NOSE UP
  $('trim').dataset.trim = String(state.trim);
  $('trimMark').style.left = `${50 + state.trim * 50}%`;
  $('trimVal').textContent = state.trim === 0 ? '0' : (state.trim > 0 ? '+' : '') + state.trim.toFixed(1);
  const stats = plane.lodStats(), now = state.lineup ? null : plane.level;
  lodBody.innerHTML = LOD_LEVELS.filter((l) => stats[l]).map((l) => `<tr class="${l === now ? 'now' : ''}" data-level="${l}"><td>${l}</td><td>${stats[l].triangles.toLocaleString('en-US')}</td><td>${stats[l].drawCalls}</td><td>${stats[l].distance} m</td></tr>`).join('');
  $('lodChoice').textContent = state.lod === 'auto' ? '(auto: zoom out to watch it switch)' : '(fixed)';
  $('lodNow').textContent = state.lineup ? `Side by side: high, medium, low · this frame ${frameInfo.triangles.toLocaleString('en-US')} triangles, ${frameInfo.calls} draw calls`
    : `Showing ${now} · ${orbit.dist.toFixed(0)} m away · this frame ${frameInfo.triangles.toLocaleString('en-US')} triangles, ${frameInfo.calls} calls`;
}

// ---- frame loop
let last = performance.now(), raf = 0, frames = 0, panelClock = 1;
function step(dt) {
  simulate(dt);
  const st = planeState();
  if (state.lineup) for (const p of lineup) p.update(st, dt); else plane.update(st, dt);
}
function tick(dt) {
  step(dt);
  if (renderer) { renderer.render(scene, camera); frameInfo = { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }; }
  frames++;
  panelClock += dt;
  if (panelClock > 0.2) { panelClock = 0; panels(); }
}
function loop() {
  const now = performance.now(), dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now;
  tick(dt);
  raf = requestAnimationFrame(loop);
}

setNight(true);
applyLivery();
applyMode();
resize(); resetCamera();
panels();
loop();
canvas.focus();

window.demo = {
  version: VERSION, views: VIEWS,
  get plane() { return plane; }, get lineup() { return lineup; }, get state() { return state; }, sim, camera, scene, renderer, orbit, target,
  /** advance the scene by dt seconds and draw once (tests stop the loop and call this) */
  render(dt = 0.1) { last = performance.now(); panelClock = 1; tick(dt); return plane.view; },
  /** advance without drawing (many small steps queue no GPU work) */
  step(dt = 0.1) { step(dt); return plane.view; },
  stop() { cancelAnimationFrame(raf); raf = 0; },
  start() { if (!raf) { last = performance.now(); loop(); } },
  setDistance(m) { orbit.dist = m; placeCamera(); },
  setView, pan, placeCamera,
  stats: () => ({ frame: { ...frameInfo }, lod: plane.lodStats(), level: plane.level, frames }),
};
