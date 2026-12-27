// main.js - the AvioWeave Hangar demo: one model in a hangar, driven only by the keyboard (keys.js), with paint
// pickers and a level-of-detail panel beside the view. Not wired to any hardware.
// Test hooks: window.demo = { plane, state, render(dt), stop(), start(), camera, setDistance(m), stats() }.
import * as THREE from 'three';
import { MODELS, LIVERY_PATTERNS, LIVERY_PALETTES, LOD_LEVELS, hexCss, cleanRegistration, isMadeUpRegistration, VERSION } from '../src/index.js';
import { KEYS, actionFor, initialState, press, release, controlsFrom, FLAP_NOTCHES } from './keys.js';

const $ = (id) => document.getElementById(id);
const canvas = $('scene');

function webgl() { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; } }

// ---- model picker (one model for now; more vehicle types may come later)
for (const [id, m] of Object.entries(MODELS)) $('model').append(new Option(`${m.name} (${m.kind})`, id));

let renderer = null;
if (!webgl()) { document.querySelector('.nogl').hidden = false; canvas.hidden = true; }
else renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(35, 1.5, 0.1, 3000);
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
  return { registration, pattern: LIVERY_PATTERNS[state.pattern], colors: { base: custom.base ?? p.base, primary: custom.primary ?? p.primary, accent: custom.accent ?? p.accent } };
};
let plane = MODELS[modelId].build({ ...livery(), level: 'auto' });
scene.add(plane.group);
let lineup = null;   // three copies at fixed levels, side by side (built the first time S is pressed)
function buildLineup() {
  lineup = LOD_LEVELS.map((lv, i) => {
    const p = MODELS[modelId].build({ ...livery(), levels: [lv], level: lv });
    p.group.position.x = (1 - i) * 12;   // high on the left, low on the right, seen from the default camera
    scene.add(p.group);
    return p;
  });
}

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

// ---- camera: orbit around the model; drag to turn, wheel to zoom
const target = new THREE.Vector3(0, 0.9, 0);
const orbit = { az: -2.35, el: 0.3, dist: 15 };
function placeCamera() {
  orbit.el = Math.max(-0.05, Math.min(1.45, orbit.el));
  orbit.dist = Math.max(4, Math.min(400, orbit.dist));
  camera.position.set(target.x + orbit.dist * Math.cos(orbit.el) * Math.sin(orbit.az), target.y + orbit.dist * Math.sin(orbit.el), target.z + orbit.dist * Math.cos(orbit.el) * Math.cos(orbit.az));
  camera.lookAt(target);
  camera.updateMatrixWorld();
}
function resetCamera() { Object.assign(orbit, { az: -2.35, el: 0.3, dist: state.lineup ? 38 : 15 }); placeCamera(); }
let drag = null;
canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); canvas.focus(); });
canvas.addEventListener('pointermove', (e) => {
  if (!drag) return;
  orbit.az -= (e.clientX - drag.x) * 0.008; orbit.el += (e.clientY - drag.y) * 0.006;
  drag = { x: e.clientX, y: e.clientY }; placeCamera();
});
canvas.addEventListener('pointerup', () => { drag = null; });
canvas.addEventListener('wheel', (e) => { e.preventDefault(); orbit.dist *= Math.pow(1.0015, e.deltaY); placeCamera(); }, { passive: false });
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
    gear: { nose: sim.gear, left: sim.gear, right: sim.gear }, rpm: sim.rpm, lights: { ...state.lights }, blink: state.blink,
    avionics: state.avionics, pitotHeat: state.pitotHeat, deIce: state.deIce, cowlOpen: state.cowl ? 1 : 0,
    cabinBright: state.night ? 1 : 2.2, controls: controlsFrom(state.held), flaps: state.flapNotch / FLAP_NOTCHES, trim: state.trim,
    doors: state.doors ? 1 : 0,
  };
}

// ---- paint
function applyLivery() {
  const l = livery();
  plane.setLivery(l);
  if (lineup) for (const p of lineup) p.setLivery(l);
  $('cBase').value = hexCss(plane.livery.colors.base); $('cPrimary').value = hexCss(plane.livery.colors.primary); $('cAccent').value = hexCss(plane.livery.colors.accent);
  $('patternName').textContent = `Pattern: ${l.pattern}`;
  $('paletteName').textContent = Object.keys(custom).length ? 'Colors: picked by hand' : `Colors: ${LIVERY_PALETTES[state.palette].name}`;
  $('reg').value = plane.livery.registration;
}
for (const [id, k] of [['cBase', 'base'], ['cPrimary', 'primary'], ['cAccent', 'accent']]) $(id).addEventListener('input', (e) => { custom[k] = e.target.value; applyLivery(); });
$('regForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const text = cleanRegistration($('reg').value), note = $('regNote');
  if (isMadeUpRegistration(text)) { registration = text; note.classList.remove('bad'); note.textContent = 'N, then a letter or 0 (never a real US number)'; applyLivery(); canvas.focus(); }
  else { note.classList.add('bad'); note.textContent = `"${text}" could be a real airplane's number: start with N, then a letter or 0`; }
});

// ---- keyboard
function setLod() { plane.setLevel(state.lod); }
function onPress(key, shift) {
  const a = actionFor(key);
  if (a === 'registration') { $('reg').focus(); $('reg').select(); return; }
  if (a === 'camera') { resetCamera(); return; }
  const before = state;
  state = press(state, key, shift);
  if (state.pattern !== before.pattern) applyLivery();
  if (state.palette !== before.palette) { for (const k of Object.keys(custom)) delete custom[k]; applyLivery(); }
  if (state.lod !== before.lod) setLod();
  if (state.night !== before.night) setNight(state.night);
  if (state.jacks !== before.jacks) { plane.setJacks(state.jacks); lineup?.forEach((p) => p.setJacks(state.jacks)); }
  if (state.lineup !== before.lineup) {
    if (state.lineup && !lineup) buildLineup();
    plane.group.visible = !state.lineup; lineup.forEach((p) => { p.group.visible = state.lineup; });
    resetCamera();
  }
}
addEventListener('keydown', (e) => {
  if (e.target.closest?.('input, select, textarea')) { if (e.key === 'Escape') { e.target.blur(); canvas.focus(); } return; }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (!actionFor(e.key)) return;
  e.preventDefault();
  if (e.repeat) return;
  onPress(e.key, e.shiftKey);
});
addEventListener('keyup', (e) => { state = release(state, e.key); });
addEventListener('blur', () => { state = { ...state, held: {} }; });

// ---- legend and level-of-detail panel
const legend = $('legend');
for (const r of KEYS.filter((k) => !k.hidden)) {
  const tr = legend.insertRow();
  tr.innerHTML = `<td>${r.label.split(' ').map((k) => `<kbd>${k}</kbd>`).join(' ')}</td><td>${r.text}</td><td class="st" data-action="${r.action}"></td>`;
}
const onOff = (v) => [v ? 'on' : 'off', !!v];
function statusOf(a) {
  if (a.startsWith('light:')) return onOff(state.lights[a.slice(6)]);
  switch (a) {
    case 'engine': return [sim.rpm > 0 ? `${Math.round(sim.rpm)} rpm` : 'off', state.engine];
    case 'gear': return [sim.gear === 1 ? 'down' : sim.gear === 0 ? 'up' : 'moving', sim.gear === 1];
    case 'doors': return [state.doors ? 'open' : 'shut', state.doors];
    case 'cowl': return [state.cowl ? 'open' : 'shut', state.cowl];
    case 'flaps': return [`${state.flapNotch * 10}°`, state.flapNotch > 0];
    case 'trim': return [state.trim === 0 ? '0' : (state.trim > 0 ? '+' : '') + state.trim.toFixed(1), state.trim !== 0];
    case 'aileron': case 'elevator': case 'rudder': { const v = controlsFrom(state.held)[a]; return [v ? (v > 0 ? '+1' : '-1') : '0', !!v]; }
    case 'avionics': case 'pitotHeat': case 'deIce': case 'blink': case 'jacks': case 'lineup': return onOff(state[a]);
    case 'night': return [state.night ? 'dim' : 'day', false];
    case 'pattern': return [LIVERY_PATTERNS[state.pattern], false];
    case 'palette': return [`${state.palette + 1}/${LIVERY_PALETTES.length}`, false];
    case 'registration': return [plane.livery.registration, false];
    case 'lod': return [state.lod, false];
    default: return ['', false];
  }
}
const lodBody = $('lodTable').tBodies[0];
let frameInfo = { calls: 0, triangles: 0 };
function panels() {
  for (const td of legend.querySelectorAll('td.st')) { const [t, on] = statusOf(td.dataset.action); td.textContent = t; td.classList.toggle('on', on); }
  const stats = plane.lodStats(), now = state.lineup ? null : plane.level;
  lodBody.innerHTML = LOD_LEVELS.filter((l) => stats[l]).map((l) => `<tr class="${l === now ? 'now' : ''}" data-level="${l}"><td>${l}</td><td>${stats[l].triangles.toLocaleString('en-US')}</td><td>${stats[l].drawCalls}</td><td>${stats[l].distance} m</td></tr>`).join('');
  $('lodChoice').textContent = state.lod === 'auto' ? '(auto: zoom out to watch it switch)' : '(fixed)';
  $('lodNow').textContent = state.lineup ? `Side by side: high, medium, low (left to right) · this frame ${frameInfo.triangles.toLocaleString('en-US')} triangles, ${frameInfo.calls} draw calls`
    : `Showing ${now} · camera ${Math.round(orbit.dist)} m away · this frame ${frameInfo.triangles.toLocaleString('en-US')} triangles, ${frameInfo.calls} draw calls`;
}

// ---- frame loop
let last = performance.now(), raf = 0, frames = 0, panelClock = 1;
function tick(dt) {
  simulate(dt);
  const st = planeState();
  if (state.lineup) for (const p of lineup) p.update(st, dt); else plane.update(st, dt);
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
resize(); resetCamera();
panels();
loop();
canvas.focus();

window.demo = {
  version: VERSION,
  get plane() { return plane; }, get lineup() { return lineup; }, get state() { return state; }, sim, camera, scene, renderer, orbit,
  /** advance the scene by dt seconds and draw once (tests stop the loop and call this) */
  render(dt = 0.1) { last = performance.now(); panelClock = 1; tick(dt); return plane.view; },
  stop() { cancelAnimationFrame(raf); raf = 0; },
  start() { if (!raf) { last = performance.now(); loop(); } },
  setDistance(m) { orbit.dist = m; placeCamera(); },
  stats: () => ({ frame: { ...frameInfo }, lod: plane.lodStats(), level: plane.level, frames }),
};
