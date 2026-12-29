// main.js - the AvioWeave Hangar demo: one model in a hangar, picked from the Model list and driven only by the
// the keyboard (keys.js), with a Sim / Demo mode switch, an indicator bar, paint pickers, a livery picker (liveries.js:
// designs loaded live from the AvioWeave Liveries site) and a level-of-detail panel beside the view. Not wired to any
// hardware. #spindle, #whorl, #bobbin, #tatting, #skein, #darner or #doily in the address opens that model. Darner (0.8.0) has a walk
// mode: I (or Walk inside) puts the camera at a walker's eyes in the gondola; the arrows walk, E sits, D opens the door.
// Test hooks: window.demo = { plane, model, setModel(id), state, render(dt), stop(), start(), camera, orbit, target,
// setDistance(m), setView(name), stats() }.
import * as THREE from 'three';
import { MODELS, LIVERY_PALETTES, LOD_LEVELS, hexCss, cleanRegistration, isValidRegistration, VERSION, parseColorText, colorHex, schemeOf, schemeToString, parseScheme, schemeToParam, schemeFromUrl, restFlight, stepFlight, pilotBalloon, flightPhase, restBlimpFlight, stepBlimpFlight, cruise, blimpPhase,
  LIGHT_MODES, GLYPH_PHRASES, CROP_PATTERNS, CROP_PATTERN_IDS, buildCow, buildCropCircle, buildLandingPad, blurryPhoto, stepSaucerFlight, restSaucerFlight, saucerAttitude, hoverPhase,
  stepCowIntake, restCowIntake, DOILY_IRIS } from '../src/index.js';
import { initLiveries } from './liveries.js';
import { SOUVENIRS } from './regional/souvenirs.js';
import { createCabinRadio } from './radio.js';
import { LEGENDS, LEGEND_GROUPS, LOOK_LABELS, LOOK_HINTS, VIEWS_BY_MODEL, bindingFor, initialState, press, release, controlsFrom, wingControlsFrom, barControlsFrom, balloonControlsFrom, blimpControlsFrom, walkInputFrom, saucerControlsFrom, TATTING_VARIANTS, VARIANT_LABELS, POWERED_VARIANTS, FLAP_NOTCHES } from './keys.js';

const $ = (id) => document.getElementById(id);
const canvas = $('scene');

function webgl() { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; } }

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
const fromHash = location.hash.slice(1) || new URLSearchParams(location.search).get('model') || '';
let modelId = Object.prototype.hasOwnProperty.call(MODELS, fromHash) ? fromHash : Object.keys(MODELS)[0];
let state = initialState(modelId);
const custom = {};   // colors picked by hand (override the color set)
let registration = 'NAVIO';
let lv = null;       // the livery picker (set up below)
const paintDecl = () => MODELS[modelId].paint;
function livery() {
  const P = paintDecl(), pal = LIVERY_PALETTES[state.palette];
  const preset = state.preset >= 0 ? P.presets[state.preset] : null;
  const base = preset ? preset.colors : pal;
  const second = P.second ? P.second.patterns[state.wingPattern % P.second.patterns.length] : null;
  const lc = lv?.activeColors();   // a livery design is on: the paint under it takes the design's colors
  if (lc) return { registration, pattern: P.patterns[state.pattern % P.patterns.length], wingPattern: second, second, colors: lc };
  return {
    registration, pattern: P.patterns[state.pattern % P.patterns.length], wingPattern: second, second,
    colors: { base: custom.base ?? base.base, primary: custom.primary ?? base.primary, accent: custom.accent ?? base.accent },
  };
}
const CAGE_PARAM = new URLSearchParams(location.search).get('cage');   // Tatting: ?cage=on / off (default: on for the powered parachute only)
// ---- Doily's Academy alien pilot (0.9.4; the default pilot since 0.11.0): the rigged Saucer Academy alien from
// AvioWeave People, a pinned copy in demo/vendor/avioweave-people@0.1.1 (MIT, its LICENSE beside it). The library
// never imports it: the demo hands it to buildDoily as its pilot like any app's character, one copy per built level
// (medium detail on Doily's high level, low detail on its medium and low levels; Doily's placeholder at far and dot).
// ?alien=low puts low detail on every level; ?alien=off keeps the placeholder. If it can't load (offline, a missing
// file) the placeholder keeps flying and the box unticks.
const PEOPLE_VERSION = '0.1.1';
const PEOPLE_URL = `./vendor/avioweave-people@${PEOPLE_VERSION}/src/index.js`;   // (relative to this module)
const ALIEN_PARAM = new URLSearchParams(location.search).get('alien');
// (0.12.0) the cabin radio: silent until Lewis's music pack is in demo/radio/ (or a dev path: ?radio=<pack url>); it
// loads nothing until it is switched on inside the saucer. The sign's number: ?days=<n> (default 3).
const RADIO_BASE = new URLSearchParams(location.search).get('radio') || new URL('./radio/', import.meta.url).href;
const DAYS = Math.max(0, Math.min(999, parseInt(new URLSearchParams(location.search).get('days') ?? '3', 10) || 0));
const radio = createCabinRadio({ base: RADIO_BASE, onChange: (st) => plane?.setRadioDisplay?.(st) });
const academy = { lod: ALIEN_PARAM === 'low' ? 'low' : 'medium', alien: null, holder: null, levels: null, loading: null, error: null };
/** One seated alien: the people characters face +Z, Doily's seatMount faces -Z, so it turns round inside a holder. */
async function seatedAlien(loadAcademyAlien, lod) {
  // (0.12.0: one retry: a fresh Pages deploy can drop a big download once)
  const alien = await loadAcademyAlien({ lod }).catch(() => new Promise((r) => setTimeout(r, 800)).then(() => loadAcademyAlien({ lod })));
  const holder = new THREE.Group(); holder.name = `academy-alien-pilot-${lod}`;
  alien.root.rotation.y = Math.PI; holder.add(alien.root);
  alien.play('sit', { fade: 0 });
  // idle on top of sit: its breathing and small head moves, upper body only, added to the seated pose
  const idle = alien.clips.idle;
  if (idle) {
    const upper = idle.clone(); upper.name = 'idle-upper';
    upper.tracks = upper.tracks.filter((t) => /^(spine|chest|upperChest|neck|head)\.(quaternion)$/.test(t.name));
    THREE.AnimationUtils.makeClipAdditive(upper);
    const a = alien.mixer.clipAction(upper); a.blendMode = THREE.AdditiveAnimationBlendMode; a.setEffectiveWeight(1); a.play();
    alien.idleAction = a;
  }
  alien.update(0.5);   // settle the springs before it is first seen
  return { alien, holder };
}
function loadAcademyPilot() {
  if (!academy.loading) academy.loading = (async () => {
    const { loadAcademyAlien } = await import(PEOPLE_URL);
    const [hi, med, low] = await Promise.all([seatedAlien(loadAcademyAlien, academy.lod), seatedAlien(loadAcademyAlien, 'low'), seatedAlien(loadAcademyAlien, 'low')]);
    academy.alien = hi.alien; academy.holder = hi.holder; academy.idle = hi.alien.idleAction;
    academy.levels = { high: hi, medium: med, low };
    academy.error = null;
    return hi.alien;
  })().catch((e) => { academy.loading = null; academy.error = String(e?.message || e); throw e; });
  return academy.loading;
}
const academyPilots = () => ({ high: academy.levels.high.holder, medium: academy.levels.medium.holder, low: academy.levels.low.holder });
const pilotOption = (extra) => (modelId === 'doily' && state?.alien && academy.holder && !extra.levels ? academyPilots() : state?.pilot !== false);
/** The Academy aliens to animate this frame: only the one on the level being drawn. */
function academyUpdate(dt) {
  if (!academy.levels || modelId !== 'doily' || plane.pilotObject !== academy.holder || dt <= 0) return;
  const lv = plane.level === 'far' || plane.level === 'dot' ? null : plane.level, a = lv && academy.levels[lv];
  if (a) a.alien.update(dt);
}
function buildOne(extra = {}) {
  const pilot = pilotOption(extra);
  const p = MODELS[modelId].build({ ...livery(), level: 'auto', mode: state.mode, pilot, ...(modelId === 'doily' ? { souvenirs: SOUVENIRS } : {}), basketDoor: !!state?.basketDoor, ...(modelId === 'tatting' && CAGE_PARAM ? { propCage: CAGE_PARAM !== 'off' } : {}), ...extra });
  if (pilot && pilot.high === academy.holder && state.pilot === false) p.setPilot?.(false);
  return p;
}
let plane = buildOne();
scene.add(plane.group);
let lineup = null;   // one copy per stage at a fixed level, side by side (built the first time S is pressed)
const spacing = () => Math.max(12, (plane.bounds?.span || 10) + 2);
function buildLineup() {
  const stages = plane.stages || LOD_LEVELS;
  lineup = stages.map((lv, i) => {
    const p = buildOne({ levels: [lv === 'far' || lv === 'dot' ? 'low' : lv], level: lv });
    p.group.position.x = ((stages.length - 1) / 2 - i) * spacing();   // high on the left, dot on the right, seen from the default camera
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
floor.rotation.x = -Math.PI / 2; floor.name = 'floor'; scene.add(floor);
const placeFloor = () => { floor.position.y = plane.floorY ?? plane.groundY - 0.1; };
placeFloor();
// ---- Doily's props (0.9.0, made-up fun): the landing pad, the friendly cow for the beam, the crop circle on the ground
let pad = null, cow = null, crop = null, cropId = null;
const cowClip = new THREE.Plane(new THREE.Vector3(0, -1, 0), 100);
function doilyExtras() {
  const on = modelId === 'doily';
  if (on && !pad) { pad = buildLandingPad(); scene.add(pad); }
  if (on && !cow) {
    cow = buildCow(); cow.group.visible = false; scene.add(cow.group);
    // (0.11.0) she rises through the belly iris: everything of her above it is clipped away (inside the saucer)
    if (renderer) renderer.localClippingEnabled = true;
    cow.group.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) m.clippingPlanes = [cowClip]; });
  }
  const want = CROP_PATTERN_IDS[state.crop || 0];
  if (on && cropId !== want) { if (crop) { scene.remove(crop); crop.geometry.dispose(); crop.material.map.dispose(); crop.material.dispose(); } crop = buildCropCircle(CROP_PATTERNS[want], { progress: 0, field: true }); crop.visible = false; scene.add(crop); cropId = want; }
  if (pad) pad.visible = on; if (cow) cow.group.visible = on && !!state.cow; if (crop) crop.visible = on && (sim?.crop || 0) > 0;
}
// ---- the blurry photo (F or the Blurry photo button): the view as the classic out-of-focus snapshot
let lastPhoto = null;
function takePhoto() {
  if (!renderer) return null;
  renderer.render(scene, camera);
  const c = blurryPhoto(renderer.domElement, { seed: 1 + (Math.floor(performance.now()) % 997) });
  lastPhoto = c.toDataURL('image/jpeg', 0.85);
  $('photoImg').src = lastPhoto; $('photoSave').href = lastPhoto; $('photoBox').hidden = false;
  return lastPhoto;
}
function closePhoto() { $('photoBox').hidden = true; }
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
const MIN_DIST = 0.8, MAX_DIST = 1500;   // (far enough to see the dot stage, 0.6.6)
let lastView = 'quarter';
// where each preset view looks from: target point, around (az), up (el), distance
const VIEW_SPOTS = {
  needle: {
    nose: { target: [0, 1.2, -3.55], az: -2.55, el: 0.12, dist: 2.4 },       // spinner, blades and the cowl front
    tail: { target: [-0.6, 1.4, 3.4], az: -0.6, el: 0.55, dist: 3.2 },      // elevator and its trim tab, from behind
    wing: { target: [-2.6, 1.05, -0.5], az: -1.25, el: 0.75, dist: 5.5 },    // left wing: flaps, aileron, paint
    cabin: { target: [0.05, 1.4, -1.92], az: -0.18, el: 0.5, dist: 1.4 },  // the panel and radio stack through the canopy, from behind the seats (0.6.5)
    quarter: { target: [0, 0.9, 0], az: -2.35, el: 0.3, dist: 15 },          // the whole airplane, front left
    top: { target: [0, 1.0, 0.2], az: 0.0001, el: 1.45, dist: 17 },          // from above, nose up the screen
  },
  spindle: {
    nose: { target: [0, 1.25, -3.4], az: -2.5, el: 0.1, dist: 3.2 },        // spinner, cowl inlets, nose wheel
    tail: { target: [-0.6, 1.9, 3.7], az: -0.6, el: 0.45, dist: 3.8 },      // elevator and its trim tab, rudder, from behind
    wing: { target: [-2.8, 2.0, -1.2], az: -1.0, el: 0.35, dist: 6.5 },     // left wing and its strut, flaps, aileron
    cabin: { target: [-0.3, 1.6, -1.6], az: -1.75, el: 0.12, dist: 3.4 },   // the left door and the cabin through it
    quarter: { target: [0, 1.2, 0], az: -2.35, el: 0.28, dist: 15 },          // the whole airplane, front left
    top: { target: [0, 1.4, 0.2], az: 0.0001, el: 1.45, dist: 17 },
  },
  whorl: {
    nose: { target: [0.2, 0.9, -1.9], az: -2.6, el: 0.12, dist: 4.2 },       // windscreen, chin windows, searchlight
    tail: { target: [-0.2, 1.7, 5.6], az: -1.05, el: 0.2, dist: 4.0 },       // tail rotor, fin, stabilizer
    rotor: { target: [0, 2.6, 0], az: -2.2, el: 0.45, dist: 8.5 },           // the rotor head and blades
    cabin: { target: [0, 1.3, -0.5], az: -1.45, el: 0.3, dist: 5.2 },        // doors and the cabin from the left
    quarter: { target: [0, 1.4, 1.2], az: -2.35, el: 0.28, dist: 14.5 },       // the whole helicopter, front left
    top: { target: [0, 1.5, 1.0], az: 0.0001, el: 1.45, dist: 22 },
  },
  bobbin: {
    pilot: { target: [0, 1.0, 0], az: -2.4, el: 0.2, dist: 3.6 },           // pilot, harness, risers
    lines: { target: [0, 4.2, 0], az: -1.9, el: 0.05, dist: 10 },           // the suspension lines fanning out
    canopy: { target: [0, 7.0, 0.3], az: -2.8, el: -0.05, dist: 9 },        // the wing from below: cells, mouths
    motor: { target: [0, 1.1, 0.5], az: -0.6, el: 0.25, dist: 3.4 },        // paramotor, prop and cage from behind
    quarter: { target: [0, 4.4, 0.3], az: -2.45, el: 0.16, dist: 19.5 },    // the whole glider, front left
    top: { target: [0, 5, 0.3], az: 0.0001, el: 1.45, dist: 24 },
  },
  tatting: {
    pilot: { target: [0, 1.0, -0.4], az: -2.3, el: 0.2, dist: 3.4 },          // the pilot, seat, control bar and foot bar
    cart: { target: [0, 0.8, -0.3], az: -1.57, el: 0.08, dist: 5.2 },         // the cart from the left: wheels, mast, strut
    wing: { target: [0, 2.3, 0.2], az: -2.6, el: -0.05, dist: 7.5 },          // the wing from below: sail, keel, control frame
    engine: { target: [0, 1.0, 0.6], az: -0.6, el: 0.2, dist: 3.4 },          // the pusher engine and propeller from behind
    quarter: { target: [0, 1.6, 0.1], az: -2.45, el: 0.22, dist: 15 },        // the whole trike, front left
    top: { target: [0, 1.5, 0.1], az: 0.0001, el: 1.45, dist: 18 },
  },
  skein: {
    basket: { target: [0, 1.0, 0], az: -2.3, el: 0.45, dist: 4.4 },          // basket (wicker, toe holes, rim, handles), people, propane cylinders
    burner: { target: [0, 2.35, 0], az: -2.1, el: 0.12, dist: 2.6 },         // the double burner, coils, blast valves, pilot lights, flames, hoses
    mouth: { target: [0, 5.2, 0], az: -2.3, el: 0.12, dist: 10 },            // the skirt, mouth and cables
    envelope: { target: [0, 14, 0], az: -2.4, el: 0.12, dist: 34 },          // the envelope, gores, tapes, turning vents
    quarter: { target: [0, 12.5, 0], az: -2.45, el: 0.18, dist: 46 },        // the whole balloon
    top: { target: [0, 20, 0], az: 0.0001, el: 1.45, dist: 40 },             // the crown and parachute vent
  },
  darner: {
    gondola: { target: [0.4, 1.8, -0.4], az: 1.0, el: 0.12, dist: 8.5 },      // the gondola from the door side: windscreen, windows, door, engines, wheel
    cabin: { target: [0, 1.75, -1.9], az: 0.0001, el: 0.05, dist: 2.9 },      // inside: from the back of the cabin toward the panel
    tail: { target: [0, 9.6, 26], az: -0.8, el: 0.15, dist: 22 },             // fins, rudders and elevators
    engine: { target: [2.25, 2.05, -0.65], az: 0.55, el: 0.15, dist: 4.6 },   // a swiveling ducted propeller from behind
    quarter: { target: [0, 6.5, 3], az: -2.45, el: 0.12, dist: 82 },          // the whole blimp, front left
    top: { target: [0, 8, 4], az: 0.0001, el: 1.45, dist: 95 },
  },
  doily: {
    underside: { target: [0, 2.1, 0.6], az: -2.7, el: -0.03, dist: 15 },      // from low down: legs, ramp, the emitter and beam, the cow
    console: { target: [0, 4.6, -1.6], az: 0.8, el: 0.5, dist: 2.3 },       // inside, over the pilot's shoulder: the glyph console on the flight deck
    rim: { target: [3.0, 3.0, -3.0], az: -2.35, el: 0.22, dist: 9.5 },        // the rim band's light pods and the glyph marquee
    dome: { target: [0, 4.9, -0.9], az: -2.6, el: 0.22, dist: 3.4 },        // the pilot through the dome glass, close up
    quarter: { target: [0, 3.0, 0], az: -2.45, el: 0.22, dist: 30 },          // the whole saucer, front left
    top: { target: [0, 3, 0], az: 0.0001, el: 1.45, dist: 34 },
    belly: { target: [0, 2.0, 0], az: -2.6, el: -0.62, dist: 6.5 },         // (0.11.0; demo.setView only) from under it: the iris, the ring emitter, gear doors
  },
};
const spots = () => VIEW_SPOTS[modelId];
function placeCamera() {
  // (0.11.0) the camera may look up from below a raised target, but never goes under the floor
  const elMin = Math.min(-0.05, -Math.asin(Math.min(1, Math.max(0, (target.y - 0.4) / Math.max(0.1, orbit.dist)))));
  orbit.el = Math.max(elMin, Math.min(1.5, orbit.el));
  orbit.dist = Math.max(MIN_DIST, Math.min(MAX_DIST, orbit.dist));
  camera.position.set(target.x + orbit.dist * Math.cos(orbit.el) * Math.sin(orbit.az), target.y + orbit.dist * Math.sin(orbit.el), target.z + orbit.dist * Math.cos(orbit.el) * Math.cos(orbit.az));
  camera.lookAt(target);
  // the near plane follows the distance: 2 cm when close (cockpit and detail views), farther out when zoomed out so
  // the depth buffer keeps its precision and inner surfaces 3 cm under the skin never fight through it
  const near = Math.min(2, Math.max(0.02, orbit.dist / 120));
  if (Math.abs(camera.near - near) > 1e-4) { camera.near = near; camera.updateProjectionMatrix(); }
  camera.updateMatrixWorld();
}
function setView(name) {
  const v = spots()[name] || spots().quarter;
  target.set(...v.target); Object.assign(orbit, { az: v.az, el: v.el, dist: v.dist });
  // (0.8.2) views are spots on the model: aloft, add where it flies now (before, Shift+digit in flight aimed at the
  // ground, and the follow camera then sank under the floor on the way down)
  if (!state.lineup && (modelId === 'skein' || modelId === 'darner') && plane?.group) target.add(plane.group.position);
  // (Doily flies about and hovers: its views look at where it is now)
  if (modelId === 'doily' && !state.lineup) {
    // (0.11.0) it turns as it flies: the view spots turn with its heading
    const yaw = ((plane.view.yaw || 0) * Math.PI) / 180;
    if (yaw) { const t = new THREE.Vector3(target.x, 0, target.z).applyAxisAngle(new THREE.Vector3(0, 1, 0), -yaw); target.x = t.x; target.z = t.z; orbit.az -= yaw; }
    target.add(new THREE.Vector3(plane.group.position.x, plane.view.body?.y || 0, plane.group.position.z));
  }
  if (state.lineup && name === 'quarter') orbit.dist = spacing() * 3.2;
  lastView = spots()[name] ? name : 'quarter'; placeCamera();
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
  if (state.walk && plane.setWalkers) look(dx, dy);
  else if (drag.pan) pan(dx / (canvas.clientHeight || 600), dy / (canvas.clientHeight || 600));
  else { orbit.az -= dx * 0.008; orbit.el += dy * 0.006; placeCamera(); }
  drag.x = e.clientX; drag.y = e.clientY;
});
canvas.addEventListener('pointerup', () => { drag = null; });
canvas.addEventListener('wheel', (e) => { e.preventDefault(); if (!state.walk) zoom(Math.pow(1.0015, e.deltaY)); }, { passive: false });
function resize() {
  if (!renderer) return;
  const w = canvas.clientWidth || 800, h = canvas.clientHeight || 500;
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(canvas);

// ---- the pretend vehicle's moving systems (only what the keys need)
const approach = (a, b, step) => a + Math.max(-step, Math.min(step, b - a));
let sim = null;
const newSim = () => ({ gear: 1, rpm: 0, crank: 0, rotor: 0, flight: restFlight(), blimp: restBlimpFlight(), saucer: restSaucerFlight(), cow: restCowIntake(), cowLift: 0, cowHome: [0, 0], cowAt: [0, 0], crop: 0, cropSpot: [0, 0], combYaw: 0, t: 0, airborne: false, input: { burner: 0, vent: 0, turn: 0, rpm: 0, rudder: 0, elevator: 0 } });
// (0.11.0) Doily's crop comb: it turns the saucer at this rate (degrees a second) over the field, low; one turn lays it
const COMB = { yawRate: 30, trim: -0.8 };
// the blimp's cruise height (m above the floor) when G takes it up (0.8.0)
const BLIMP_CRUISE = 80;
const WALKER_ID = 'you', WALK_FOV = 60, ORBIT_FOV = 35;
// the balloon's sightseeing cruise height (m above the floor) when G takes it up (0.7.0)
const CRUISE = 60;
sim = newSim();
function simulate(dt) {
  if (modelId === 'needle' || modelId === 'spindle') {
    sim.gear = approach(sim.gear, state.gearDown ? 1 : 0, dt / 3);   // about 3 seconds from up to down
    if (state.engine) { sim.crank += dt; sim.rpm = sim.crank < 1.2 ? 140 : approach(Math.max(sim.rpm, 600), 2300, 1500 * dt); }
    else { sim.crank = 0; sim.rpm = approach(sim.rpm, 0, 900 * dt); }
  } else if (modelId === 'whorl') {
    // the turbine spools the rotor up to 100 % in about 8 s; switched off, it coasts down over about 20 s
    sim.rotor = approach(sim.rotor, state.engine ? 1 : 0, state.engine ? dt / 8 : dt / 20);
  } else if (modelId === 'skein') {
    // the sightseeing autopilot (state.js sightseeing) flies it up to the cruise height and turns slowly round, or
    // down to land; Space (burner) or down (parachute vent) hands back manual control at once (0.8.2, pilotBalloon)
    sim.t += dt;
    const p = pilotBalloon(sim.flight, { auto: state.auto, target: state.ground ? 0 : CRUISE, t: sim.t }, balloonControlsFrom(state.held));
    state.auto = p.auto;
    sim.input = p.input;
    sim.flight = stepFlight(sim.flight, sim.input, dt);
    if (sim.flight.altitude > 1) sim.airborne = true;
  } else if (modelId === 'darner') {
    // the cruise autopilot (state.js cruise) climbs to the cruise height and flies a slow circle, or lands; the
    // arrows add rudder and elevator (not while walking: then they walk)
    sim.t += dt;
    const target = state.ground ? 0 : BLIMP_CRUISE, auto = state.auto ? cruise(sim.blimp, target) : { rpm: 0.3, elevator: 0, rudder: 0, vector: 0 };
    const k = state.walk ? { rudder: 0, elevator: 0 } : blimpControlsFrom(state.held);
    // ([ ] set the propellers' swivel by hand; G hands it back to the autopilot)
    sim.input = { rpm: state.engine ? auto.rpm : 0, rudder: k.rudder || auto.rudder, elevator: k.elevator || auto.elevator, vector: state.vector ?? auto.vector ?? 0 };
    sim.blimp = stepBlimpFlight(sim.blimp, sim.input, dt);
    if (sim.blimp.altitude > 1) sim.airborne = true;
    if (state.auto && state.ground && sim.airborne && sim.blimp.altitude <= 0.02) state.engine = false;   // landed: engines off
  } else if (modelId === 'doily') {
    // (0.11.0) flying by the controls: ↑ ↓ pitch, ← → roll, Z X yaw, PgUp PgDn up and down (saucerAttitude banks it into
    // turns). The beam takes the cow all the way in through the belly iris and, the next time it comes on, brings her
    // back out (stepCowIntake). The crop comb (J) turns the saucer slowly, low over the field, and lays the pattern.
    sim.t += dt;
    const airborne = (plane.view.hover || 0) > 0.6;
    const k = state.walk ? { pitch: 0, roll: 0, yaw: 0, climb: 0 } : saucerControlsFrom(state.held || {});
    if (state.comb && airborne) {   // the comb holds the controls: a slow, steady turn on the spot
      k.pitch = 0; k.roll = 0; k.yaw = 0;
      if (sim.crop === 0 && sim.combYaw === 0) sim.cropSpot = [sim.saucer.x, sim.saucer.z];
      const dy = COMB.yawRate * dt; sim.combYaw += dy; sim.saucer.yaw = (((sim.saucer.yaw + dy) % 360) + 360) % 360;
      sim.crop = Math.min(1, sim.combYaw / 360);
      if (sim.crop >= 1) { state.comb = false; sim.combYaw = 0; }
    }
    sim.saucer = stepSaucerFlight(sim.saucer, k, dt, airborne);
    if (!state.hover) sim.saucer = { ...sim.saucer, alt: approach(sim.saucer.alt, 0, 3 * dt), vy: 0 };   // (landing comes back down)
    // the cow: under the saucer when the beam comes on, she goes up through the iris; aboard, the next beam brings her back
    const v = plane.view, irisY = (v.body?.y || 0) + DOILY_IRIS.y + 0.05, hx = sim.cowHome[0], hz = sim.cowHome[1];
    const under = Math.hypot(sim.saucer.x - hx, sim.saucer.z - hz) < 4;
    if (state.cow) sim.cow = stepCowIntake(sim.cow, { beam: !!state.beam, airborne, irisY, under }, dt);
    else sim.cow = restCowIntake();
    sim.cowLift = sim.cow.y;
  } else if (modelId === 'tatting') {  } else if (modelId === 'tatting') {
    // an electric-start two-stroke: a short crank, then it runs up to cruise (the prop turns 2.62 times slower)
    if (state.engine && POWERED_VARIANTS.includes(TATTING_VARIANTS[state.variant])) { sim.crank += dt; sim.rpm = sim.crank < 0.8 ? 700 : approach(Math.max(sim.rpm, 1800), 5600, 2400 * dt); }
    else { sim.crank = 0; sim.rpm = approach(sim.rpm, 0, 1800 * dt); }
  } else {
    if (state.engine && state.paramotor) { sim.crank += dt; sim.rpm = sim.crank < 0.6 ? 500 : approach(Math.max(sim.rpm, 900), 2500, 1500 * dt); }   // pull start, then the propeller runs up
    else { sim.crank = 0; sim.rpm = approach(sim.rpm, 0, 1200 * dt); }
  }
}
function planeState() {
  const cabinBright = state.night ? 1 : 2.2;
  if (modelId === 'whorl') {
    return { rotor: sim.rotor, lights: { ...state.lights }, blink: true, avionics: state.avionics, avionicsBus1: state.avionicsBus1, avionicsBus2: state.avionicsBus2, cabinBright, controls: controlsFrom(state.held),
      doors: state.doors ? 1 : 0, pilotDoors: state.pilotDoors ? 1 : 0, searchlight: { pan: state.aimPan, tilt: state.aimTilt } };
  }
  if (modelId === 'spindle') {
    return { rpm: sim.rpm, lights: { ...state.lights }, blink: true, cabinBright, controls: controlsFrom(state.held), flaps: state.flapNotch / FLAP_NOTCHES, trim: state.trim,
      doors: state.doors ? 1 : 0 };   // D opens both cabin doors
  }
  if (modelId === 'skein') {
    return { ...sim.input, pilotLight: state.pilotLight, crew: state.crew, pose: state.pose, yaw: sim.flight.yaw, lights: { ...state.lights }, blink: true };
  }
  if (modelId === 'darner') {
    return { ...sim.input, door: state.door ? 1 : 0, noseLines: state.noseLines !== false, yaw: sim.blimp.yaw, lights: { ...state.lights }, blink: true, onGround: sim.blimp.altitude <= 0.05 };
  }
  if (modelId === 'doily') {
    const at = saucerAttitude(sim.saucer), lp = state.lightPattern >= LIGHT_MODES.length ? 'off' : LIGHT_MODES[state.lightPattern].id;
    return {
      hover: state.hover ? 1 : 0, legs: state.legs ? 1 : 0, ramp: state.ramp ? 1 : 0, beam: state.beam ? 1 : 0, trim: state.comb ? COMB.trim : state.trim, ringSpin: state.ringSpin ? 1 : 0,
      move: at.move, attitude: at.attitude, yaw: at.yaw, altitude: state.comb ? 0 : at.altitude, lights: { pattern: lp },
      glyphText: GLYPH_PHRASES[state.glyphPhrase || 0], cloak: state.cloak ? 1 : 0, cloakFailure: !!state.cloakFailure, entryHeat: state.entry ? 1 : 0,
      disguise: state.disguise ? 'balloon' : 'none', iris: sim.cow?.iris || 0, cropComb: state.comb && (plane.view.hover || 0) > 0.6 ? 1 : 0,
      // (0.12.0) the inside: built and shown only while you walk inside; the cabin lights, the engine room door, the sign
      inside: !!state.walk, cabinLights: state.cabinLights !== false, engineDoor: state.engineDoor ? 1 : 0, daysSinceAbduction: DAYS,
      cowAboard: !!state.cow && sim.cow?.phase === 'aboard',
    };
  }
  if (modelId === 'tatting') {
    return { ...barControlsFrom(state.held), rpm: sim.rpm, variant: TATTING_VARIANTS[state.variant || 0], lights: { ...state.lights }, blink: true, onGround: !!state.ground };
  }
  if (modelId === 'bobbin') {
    return { ...wingControlsFrom(state.held), rpm: sim.rpm, paramotor: state.paramotor, lights: { ...state.lights }, blink: true, onGround: !!state.ground };
  }
  return {
    gear: { nose: sim.gear, left: sim.gear, right: sim.gear }, rpm: sim.rpm, lights: { ...state.lights }, blink: true,
    avionics: state.avionics, avionicsBus1: state.avionicsBus1, avionicsBus2: state.avionicsBus2, pitotHeat: state.pitotHeat, deIce: state.deIce, propHeat: state.propHeat, cowlOpen: state.cowl ? 1 : 0,
    cabinBright, controls: controlsFrom(state.held), flaps: state.flapNotch / FLAP_NOTCHES, trim: state.trim,
    canopy: state.doors ? 1 : 0,                 // D slides the canopy hood back / forward
  };
}

// ---- visual mode: sim (realistic only) or demo (visuals that explain)
const MODE_NOTES = { sim: { needle: 'what the real airplane shows', spindle: 'what the real airplane shows', whorl: 'what the real one shows', bobbin: 'what the real one shows', tatting: 'what the real one shows', skein: 'what the real one shows', darner: 'what the real one shows', doily: 'made-up fun' }, demo: 'extra visuals that explain' };
let surfaceDetail = new URLSearchParams(location.search).get('detail') !== 'off';   // ?detail=off starts with it off
function applyMode() {
  for (const p of planes()) { p.setMode(state.mode); p.setSurfaceDetail?.(surfaceDetail); }
  $('surfaceDetail').checked = surfaceDetail;
  $('modeSim').checked = state.mode === 'sim'; $('modeDemo').checked = state.mode === 'demo';
  $('modeNote').textContent = LOOK_HINTS[modelId] || LOOK_HINTS.needle;
}
for (const id of ['modeSim', 'modeDemo']) $(id).addEventListener('change', (e) => { state = { ...state, mode: e.target.value }; applyMode(); canvas.focus(); });
$('surfaceDetail').addEventListener('change', (e) => { surfaceDetail = e.target.checked; applyMode(); canvas.focus(); });

// ---- paint (the shared paint system: every model declares its patterns, second patterns and schemes)
const paletteOf = (colors) => LIVERY_PALETTES.findIndex((p) => p.base === colors.base && p.primary === colors.primary && p.accent === colors.accent);
const counts = () => { const P = paintDecl(); return { patterns: P.patterns.length, second: P.second ? P.second.patterns.length : 1, palettes: LIVERY_PALETTES.length, presets: P.presets.length,
  // a color key pressed while a scheme is on steps from the scheme's own color set when it is one of the shared sets
  presetPalette: (i) => { const k = paletteOf(P.presets[i].colors); return k >= 0 ? k : null; } }; };
function applyLivery() {
  const P = paintDecl(), l = livery();
  for (const p of planes()) p.setLivery(l);
  const c = plane.livery.colors;
  $('cBase').value = hexCss(c.base); $('cPrimary').value = hexCss(c.primary); $('cAccent').value = hexCss(c.accent);
  for (const [id, k] of [['hBase', 'base'], ['hPrimary', 'primary'], ['hAccent', 'accent']]) if (document.activeElement !== $(id)) { $(id).value = colorHex(c[k]); $(id).classList.remove('bad'); }
  const on = lv?.active;
  $('patternName').textContent = on ? `Livery: ${on.id} ${on.name}` : `${P.patternLabel || 'Body'}: ${l.pattern}`;
  $('wingName').textContent = on ? 'AvioWeave Liveries' : P.second ? `${P.second.label}: ${l.second}` : '';
  $('paletteName').textContent = on ? `Colors: ${lv.paletteLabel()}` : Object.keys(custom).length ? 'Colors: picked by hand'
    : state.preset >= 0 ? `Scheme: ${P.presets[state.preset].name}` : `Colors: ${LIVERY_PALETTES[state.palette].name}`;
  if (document.activeElement !== $('reg')) $('reg').value = plane.livery.registration || '';
}
/** L: a named scheme sets the pattern, second pattern and colors together. */
function applyPreset() {
  const P = paintDecl(), s = P.presets[state.preset];
  for (const k of Object.keys(custom)) delete custom[k];
  const pi = P.patterns.indexOf(s.pattern ?? P.patterns[0]), si = P.second ? P.second.patterns.indexOf(s.second ?? s.wingPattern ?? P.second.patterns[0]) : 0;
  state = { ...state, pattern: Math.max(0, pi), wingPattern: Math.max(0, si) };
  applyLivery();
}
for (const [id, k] of [['cBase', 'base'], ['cPrimary', 'primary'], ['cAccent', 'accent']]) $(id).addEventListener('input', (e) => {
  if (lv?.active) { lv.customColor(k, e.target.value); return; }   // a livery is on: its custom colors
  custom[k] = e.target.value; applyLivery();
});


// ---- colors and whole schemes as text: copy, paste, share link (src/common/scheme.js). Clipboard API first; when
// the browser refuses (no permission, not a secure page), a selectable text box takes its place.
function schemeNote(text, cls = '') { const n = $('schemeNote'); n.textContent = text; n.title = text; n.className = 'note' + (cls ? ' ' + cls : ''); }
let clipDone = null;
function clipFallback(text, done) {
  const box = $('clipBox'); box.hidden = false; $('schemeNote').hidden = true;
  box.value = text || ''; box.placeholder = text ? '' : 'paste here (Ctrl+V), then Enter';
  clipDone = done; box.focus(); box.select();
}
function clipClose() { $('clipBox').hidden = true; $('schemeNote').hidden = false; clipDone = null; }
$('clipBox').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { e.preventDefault(); const f = clipDone, v = $('clipBox').value; clipClose(); f?.(v); canvas.focus(); }
  if (e.key === 'Escape') { clipClose(); canvas.focus(); }
});
$('clipBox').addEventListener('paste', () => setTimeout(() => { const f = clipDone, v = $('clipBox').value; if (f && v) { clipClose(); f(v); canvas.focus(); } }, 0));
async function copyText(text, what) {
  try { await navigator.clipboard.writeText(text); schemeNote(`Copied ${what}`, 'ok'); }
  catch { clipFallback(text, null); schemeNote(`Copy ${what}: press Ctrl+C`); }
}
async function pasteText(use) {
  try { const t = await navigator.clipboard.readText(); use(t); }
  catch { clipFallback('', use); }
}
function setColorText(role, text) {
  const v = parseColorText(text), id = { base: 'hBase', primary: 'hPrimary', accent: 'hAccent' }[role];
  if (v == null) { $(id).classList.add('bad'); schemeNote(`"${String(text).trim().slice(0, 24)}" isn't a color (try #2E3135 or 46,49,53)`, 'bad'); return false; }
  $(id).classList.remove('bad');
  if (lv?.active) lv.customColor(role, colorHex(v)); else { custom[role] = v; applyLivery(); }
  schemeNote(`${role[0].toUpperCase() + role.slice(1)} ${colorHex(v)}`, 'ok');
  return true;
}
for (const [id, role] of [['hBase', 'base'], ['hPrimary', 'primary'], ['hAccent', 'accent']]) {
  $(id).addEventListener('change', (e) => setColorText(role, e.target.value));
  $(id).addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); if (setColorText(role, e.target.value)) canvas.focus(); } });
}
for (const b of document.querySelectorAll('[data-copy]')) b.addEventListener('click', () => copyText(colorHex(plane.livery.colors[b.dataset.copy]), b.dataset.copy));
for (const b of document.querySelectorAll('[data-paste]')) b.addEventListener('click', () => pasteText((t) => setColorText(b.dataset.paste, t)));
/** Put a scheme on the shown model the way the keys would: pattern indexes, colors by hand, tail number. */
function applySchemeHere(s) {
  const P = paintDecl(), skipped = [];
  lv?.off?.();
  const pi = s.pattern ? P.patterns.indexOf(s.pattern) : -1, si = s.second && P.second ? P.second.patterns.indexOf(s.second) : -1;
  if (s.pattern && pi < 0) skipped.push(`no "${s.pattern}" pattern`);
  if (s.second && si < 0) skipped.push(`no "${s.second}" ${P.second ? P.second.label.toLowerCase() : 'second pattern'}`);
  state = { ...state, preset: -1, pattern: pi >= 0 ? pi : state.pattern, wingPattern: si >= 0 ? si : state.wingPattern };
  for (const k of ['base', 'primary', 'accent']) custom[k] = s.colors[k];
  if (s.registration) {
    if (!P.registration) skipped.push('no tail number');
    else if (isValidRegistration(cleanRegistration(s.registration))) registration = cleanRegistration(s.registration);
    else skipped.push(`tail number ${s.registration} refused (not a registration format)`);
  }
  applyLivery();
  const from = s.model && s.model !== modelId ? ` from ${s.model}` : '';
  schemeNote(skipped.length ? `Applied colors${from}; ${MODELS[modelId].name} has ${skipped.join(', ')}` : `Applied scheme${from}`, skipped.length ? 'bad' : 'ok');
  return skipped;
}
const currentScheme = () => schemeOf({ model: modelId, livery: plane.livery, paint: paintDecl() });
$('copyScheme').addEventListener('click', () => copyText(schemeToString(currentScheme()), 'scheme'));
$('pasteScheme').addEventListener('click', () => pasteText((t) => { try { applySchemeHere(parseScheme(t)); } catch (e) { schemeNote(`Paste: ${e.message}`, 'bad'); } }));
$('copyLink').addEventListener('click', () => {
  const url = `${location.origin}${location.pathname}?model=${modelId}&scheme=${schemeToParam(currentScheme())}`;
  copyText(url, 'link');
});

// ---- tail number: paints as you type (after a short pause), and on Enter or leaving the box. A mark that could
// belong to a real US airplane (N then 1-9) is refused with a message.
const REG_HINT = 'e.g. N47AW, G-ABCD, NAVIO';
let regTimer = 0;
function regNote(text, cls = '') { const n = $('regNote'); n.textContent = text; n.className = 'note' + (cls ? ' ' + cls : ''); $('reg').classList.toggle('bad', cls === 'bad'); }
function tryRegistration(final) {
  clearTimeout(regTimer);
  if (!paintDecl().registration) return true;
  const text = cleanRegistration($('reg').value);
  if (isValidRegistration(text)) {
    if (text !== registration) { registration = text; applyLivery(); regNote(`Painted ${text}`, 'ok'); }
    return true;                                                       // unchanged: keep whatever the note says
  }
  if (!final && text.length < 2) { regNote(REG_HINT); return false; }   // still typing
  const why = /^N[1-9]/.test(text) ? 'a US N-number is N, a digit 1-9, then up to 4 more (at most two letters, at the end, no I or O)' : text.includes('-') ? 'use a prefix, a dash and 1-5 letters or digits (G-ABCD)' : 'use N47AW, G-ABCD, C-GABC or a made-up N mark like NAVIO';
  regNote(`"${text || ' '}" refused: ${why}${final ? `; kept ${registration}` : ''}`, 'bad');
  if (final) $('reg').value = registration;
  return false;
}
$('reg').addEventListener('input', () => { clearTimeout(regTimer); regTimer = setTimeout(() => tryRegistration(false), 350); });
$('reg').addEventListener('blur', () => tryRegistration(true));
// Enter: paint it and give the keys back to the view; if refused, stay in the box so it can be fixed
$('regForm').addEventListener('submit', (e) => { e.preventDefault(); if (tryRegistration(true)) canvas.focus(); });
function applyRegBox() {
  const has = paintDecl().registration;
  $('reg').disabled = !has;
  regNote(has ? REG_HINT : `${MODELS[modelId].name} wears no tail number`);
}

// ---- walk mode (Darner, 0.8.0): the camera at a walker's eyes in the gondola (the shared walk system)
function setWalk(on) {
  if (!plane.addWalker) { state.walk = false; return false; }
  state = { ...state, walk: !!on, held: {} };
  if (state.walk) {
    plane.setLevel('high');   // (the inside is built at high detail only)
    if (!plane.walkers.some((w) => w.id === WALKER_ID) && !plane.addWalker(WALKER_ID)) { state.walk = false; plane.setLevel(state.lod); return false; }
    plane.setViewer(WALKER_ID);
  } else {
    plane.removeWalker(WALKER_ID); plane.setViewer(null); plane.setLevel(state.lod);
    camera.fov = ORBIT_FOV; camera.updateProjectionMatrix();
    setView(lastView);
  }
  flightRow();
  if (modelId === 'doily') radio.setInside(state.walk);
  return state.walk;
}
const me = () => plane.walkers?.find((w) => w.id === WALKER_ID) || null;
function look(dx, dy) {
  plane.setWalkers(plane.walkers.map((w) => (w.id === WALKER_ID ? { ...w, yaw: (((w.yaw + dx * 0.25) % 360) + 360) % 360, pitch: Math.max(-80, Math.min(80, w.pitch - dy * 0.2)) } : w)));
  walkCamera();
}
function walkCamera() {
  const m = plane.eyeMatrix?.(WALKER_ID); if (!m) return;
  m.decompose(camera.position, camera.quaternion, new THREE.Vector3());
  // (0.12.0) Doily: keep the eye under the ceiling and the dome (the crew are 0.9 m; on the deck you stoop)
  if (plane.eyeLimit) { const w = me(), body = plane.levels.high.body; if (w && body) { const lim = plane.eyeLimit(w.position[0], w.position[2]), loc = body.worldToLocal(camera.position.clone()); if (loc.y > lim) { loc.y = lim; camera.position.copy(body.localToWorld(loc)); } } }
  // (a wider lens on foot, closer to what eyes take in; the orbit views keep their 35 degrees)
  if (Math.abs(camera.near - 0.02) > 1e-4 || camera.fov !== WALK_FOV) { camera.near = 0.02; camera.fov = WALK_FOV; camera.updateProjectionMatrix(); }
  camera.updateMatrixWorld();
}
function toggleSeat() {
  const w = me(); if (!w) return null;
  return w.seat ? plane.stand(WALKER_ID) : plane.sit(WALKER_ID);
}

// ---- keyboard
function onPress(e) {
  const b = bindingFor(e.key, e.shiftKey, e.code, modelId), a = b.action;
  if (a === 'registration') { if (paintDecl().registration) { $('reg').focus(); $('reg').select(); } return; }
  if (a === 'sit') { if (state.walk) toggleSeat(); return; }
  if (a === 'photo') { takePhoto(); return; }
  if (state.walk && (a === 'camera' || a.startsWith('view:') || a === 'lineup')) setWalk(false);
  if (a === 'camera') { resetCamera(); return; }
  if (a.startsWith('view:')) { setView(a.slice(5)); return; }
  if (a.startsWith('pan:')) { const d = 0.06; pan(...{ left: [-d, 0], right: [d, 0], up: [0, -d], down: [0, d] }[a.slice(4)]); return; }
  if (a.startsWith('zoom:')) { zoom(a === 'zoom:in' ? 1 / 1.15 : 1.15); return; }
  const before = state;
  state = press(state, e.key, e.shiftKey, e.code, counts());
  // a pattern, color set or scheme key goes back to the procedural paint
  if (lv?.active && (state.preset !== before.preset || state.pattern !== before.pattern || state.wingPattern !== before.wingPattern || state.palette !== before.palette)) lv.off();
  if (state.preset !== before.preset && state.preset >= 0) applyPreset();
  else if (state.pattern !== before.pattern || state.wingPattern !== before.wingPattern) applyLivery();
  if (state.palette !== before.palette) { for (const k of Object.keys(custom)) delete custom[k]; applyLivery(); }
  if (state.mode !== before.mode) applyMode();
  if (state.lod !== before.lod) plane.setLevel(state.walk ? 'high' : state.lod);
  if (state.walk !== before.walk) setWalk(state.walk);
  if (modelId === 'doily' && (state.radioStep || 0) !== (before.radioStep || 0)) radio.next();   // (0.12.0) ⇧T
  if (modelId === 'darner' && state.crew !== before.crew) plane.setPassengers(state.crew);
  if (modelId === 'doily' && state.crop !== before.crop) { sim.crop = 0; doilyExtras(); }
  if (state.basketDoor !== before.basketDoor) rebuildPlane();   // (0.9.1) Skein's basket door is a build option
  if (state.night !== before.night) setNight(state.night);
  if (state.jacks !== before.jacks) for (const p of planes()) p.setJacks(state.jacks);
  if (state.lineup !== before.lineup) {
    if (state.lineup && !lineup) { buildLineup(); lv?.reapply(); }
    plane.group.visible = !state.lineup; lineup.forEach((p) => { p.group.visible = state.lineup; });
    resetCamera();
  }
}
addEventListener('keydown', (e) => {
  if (e.target.closest?.('input, select, textarea')) {
    if (e.key === 'Escape') { e.target.blur(); canvas.focus(); }
    return;
  }
  if (e.key === 'Escape' && !$('photoBox').hidden) { closePhoto(); return; }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const b = bindingFor(e.key, e.shiftKey, e.code, modelId);
  if (!b) return;
  e.preventDefault();
  if (e.repeat && !b.repeat) return;
  onPress(e);
});
addEventListener('keyup', (e) => { state = release(state, e.key); });
addEventListener('blur', () => { state = { ...state, held: {} }; });

// ---- key list, indicator bar and level-of-detail panel
const legend = $('legend');
// outlined groups (fieldset + legend); a group's heading opens and closes it. The Look group is the switch at the
// top of the column (index.html), so it is not repeated here.
const groupOpen = {};
function buildLegend() {
  legend.textContent = '';
  for (const g of LEGEND_GROUPS[modelId]) {
    if (g.id === 'look') continue;
    const open = groupOpen[`${modelId}:${g.id}`] ?? g.open;
    const fs = document.createElement('fieldset'); fs.className = `grp${g.wide ? ' wide' : ''}${open ? '' : ' shut'}`; fs.id = `grp-${g.id}`; fs.dataset.group = g.id;
    const lg = document.createElement('legend');
    const btn = document.createElement('button'); btn.type = 'button'; btn.textContent = g.title; btn.setAttribute('aria-expanded', String(open)); btn.setAttribute('aria-controls', `grp-${g.id}-rows`);
    btn.addEventListener('click', () => { const now = !fs.classList.toggle('shut'); groupOpen[`${modelId}:${g.id}`] = now; btn.setAttribute('aria-expanded', String(now)); canvas.focus(); });
    lg.append(btn); fs.append(lg);
    const rows = document.createElement('div'); rows.className = 'rows'; rows.id = `grp-${g.id}-rows`;
    for (const [keys, text, what, hint] of g.rows) {
      const row = document.createElement('div'); row.className = 'row'; if (hint) row.title = hint;
      row.innerHTML = `<span>${keys.split(' ').map((k) => `<kbd>${k}</kbd>`).join(' ')}</span><span>${text}${hint ? ` <i class="hint">${hint}</i>` : ''}</span><span class="st" data-what="${what}"></span>`;
      rows.append(row);
    }
    if (g.note) { const n = document.createElement('p'); n.className = 'gnote'; n.textContent = g.note; rows.append(n); }
    fs.append(rows); legend.append(fs);
  }
}
const onOff = (v) => [v ? 'on' : 'off', !!v];
const pct = (x) => `${Math.round(x * 100)}%`;
function statusOf(a) {
  if (!a) return ['', false];
  if (a.startsWith('light:')) return onOff(state.lights[a.slice(6)]);
  const P = paintDecl(), v = plane.view;
  switch (a) {
    case 'mode': return [LOOK_LABELS[state.mode], state.mode === 'demo'];
    case 'night': return [state.night ? 'dim' : 'day', false];
    case 'pattern': return [P.patterns[state.pattern % P.patterns.length], false];
    case 'wingPattern': return [P.second ? P.second.patterns[state.wingPattern % P.second.patterns.length].replace(/-tips$/, '') : '', false];
    case 'palette': return [state.preset >= 0 ? 'scheme' : `${state.palette + 1}/${LIVERY_PALETTES.length}`, false];
    case 'preset': return [state.preset >= 0 ? P.presets[state.preset].name : '—', state.preset >= 0];
    case 'registration': return [plane.livery.registration || 'none', false];
    case 'lod': return [state.lod, false];
    case 'lineup': case 'avionics': case 'avionicsBus1': case 'avionicsBus2': case 'pitotHeat': case 'propHeat': case 'jacks': return onOff(state[a]);
    case 'avionicsBuses': { const b1 = !!state.avionicsBus1, b2 = !!state.avionicsBus2; return [b1 && b2 ? 'both' : b1 ? 'bus 1' : b2 ? 'bus 2' : 'off', b1 || b2]; }
    case 'view': return [lastView, false];
    case 'zoom': return [`${orbit.dist.toFixed(orbit.dist < 10 ? 1 : 0)} m`, false];
    default: break;
  }
  if (modelId === 'whorl') {
    switch (a) {
      case 'engine': return [sim.rotor > 0 ? `rotor ${pct(sim.rotor)}` : 'off', state.engine];
      case 'doors': { const d = v.doors.left; return [d > 0.98 ? 'open' : d < 0.02 ? 'shut' : 'sliding', d > 0.02]; }
      case 'pilotDoors': { const d = v.pilotDoors.left; return [d > 0.98 ? 'open' : d < 0.02 ? 'shut' : 'moving', d > 0.02]; }
      case 'aileron': case 'elevator': case 'rudder': { const c = controlsFrom(state.held)[a]; return [c ? (c > 0 ? '+1' : '-1') : '0', !!c]; }
      case 'aim:pan': return [`${Math.round(v.searchlight.panDeg)}°`, v.searchlight.pan !== 0];
      case 'aim:tilt': return [`${Math.round(v.searchlight.tiltDeg)}° dn`, false];
      case 'aimCenter': return ['', false];
      default: return ['', false];
    }
  }
  if (modelId === 'skein') {
    const v = plane.view;
    switch (a) {
      case 'burner': return [v.flame > 0.05 ? 'blasting' : 'off', v.flame > 0.05];
      case 'pilotLight': return [state.pilotLight ? 'lit' : 'out', state.pilotLight];
      case 'vent': return [v.vent > 0.05 ? 'open' : 'shut', v.vent > 0.05];
      case 'turn': return [v.turn ? (v.turn > 0 ? 'right' : 'left') : '', !!v.turn];
      case 'crew': return [`${state.crew} + pilot`, state.crew > 0];
      case 'pose': return [state.pose, state.pose === 'seated'];
      case 'basketDoor': return [state.basketDoor ? 'on' : 'off', !!state.basketDoor];
      case 'ground': return [state.auto ? (state.ground ? 'landing' : 'cruise') : 'manual', !!state.auto];
      default: return ['', false];
    }
  }
  if (modelId === 'darner') {
    const v = plane.view, w = me();
    switch (a) {
      case 'engine': return [state.engine ? `${Math.round(v.rpm * 100)}%` : 'off', state.engine];
      case 'ground': return [`${darnerPhase()} ${Math.round(sim.blimp.altitude)} m`, !!state.auto];
      case 'fly': { if (state.walk) return ['walking', false]; const c = blimpControlsFrom(state.held); return [c.rudder || c.elevator ? 'moving' : '', !!(c.rudder || c.elevator)]; }
      case 'walk': return [state.walk ? 'on' : 'off', state.walk];
      case 'walkMove': return [w ? (w.seat ? 'seated' : 'standing') : '', !!w];
      case 'sit': return [w?.seat ? w.seat : '', !!w?.seat];
      case 'door': return [v.door > 0.98 ? 'open' : v.door < 0.02 ? 'shut' : 'moving', v.door > 0.02];
      case 'crew': return [`${state.crew} + pilot`, state.crew > 0];
      case 'vector': return [`${Math.round(v.vector || 0)}°${state.vector == null ? ' auto' : ''}`, Math.abs(v.vector || 0) > 1];
      case 'noseLines': return [state.noseLines === false ? 'stowed' : 'hanging', state.noseLines !== false];
      default: return ['', false];
    }
  }
  if (modelId === 'doily') {
    const v = plane.view, w = me(), c = saucerControlsFrom(state.held || {}), air = v.hover > 0.6, moving = !state.walk && (c.pitch || c.roll || c.yaw || c.climb);
    const shut = (x, o = 'open', s = 'shut') => (x > 0.98 ? o : x < 0.02 ? s : 'moving');
    switch (a) {
      case 'hover': return [`${hoverPhase(v, state.hover)}${v.body?.lift > 0.05 ? ` ${v.body.lift.toFixed(1)} m` : ''}`, !!state.hover];
      case 'fly': return [state.walk ? 'walking' : moving && !air ? 'hover first' : Math.abs(v.attitude?.roll || 0) > 1 ? `bank ${Math.round(v.attitude.roll)}°` : c.pitch || c.roll ? 'flying' : '', !!(c.pitch || c.roll)];
      case 'strafe': return [state.walk ? 'step aside' : `${Math.round(v.yaw || 0)}°`, !!c.yaw];
      case 'climb': return [`${(v.altitude || 0).toFixed(1)} m up`, !!c.climb];
      case 'trim': return [state.trim === 0 ? '0' : (state.trim > 0 ? '+' : '') + state.trim.toFixed(1), state.trim !== 0];
      case 'ringSpin': return [state.ringSpin ? 'spinning' : 'still', state.ringSpin];
      case 'legs': return [shut(v.legs, 'down', 'up'), v.legs > 0.98];
      case 'beam': return [state.beam ? 'on' : 'off', state.beam];
      case 'cow': return [!state.cow ? 'off' : { ground: 'grazing', rising: 'beaming up', aboard: 'aboard', lowering: 'going home' }[sim.cow.phase], state.cow];
      case 'cropComb': return [`${CROP_PATTERNS[CROP_PATTERN_IDS[state.crop || 0]].name} ${state.comb ? (v.hover > 0.6 ? `${Math.round(sim.crop * 100)}%` : '(hover first)') : sim.crop > 0 ? `${Math.round(sim.crop * 100)}%` : ''}`, !!state.comb];
      case 'ramp': return [shut(v.ramp), v.ramp > 0.02];
      case 'lightPattern': return [state.lightPattern >= LIGHT_MODES.length ? 'off' : LIGHT_MODES[state.lightPattern].name, state.lightPattern < LIGHT_MODES.length];
      case 'glyphs': return [GLYPH_PHRASES[state.glyphPhrase || 0].toLowerCase(), true];
      case 'cloak': return [state.cloak ? `${Math.round(v.cloak * 100)}%${state.cloakFailure ? ' failing' : ''}` : 'off', state.cloak];
      case 'cloakFailure': return [state.cloakFailure ? 'flickering' : 'ok', state.cloakFailure];
      case 'cabin': { const r = radio.status(); return [`${state.cabinLights === false ? 'dark' : 'lit'}${state.engineDoor ? ' · door open' : ''}${r.on ? ` · ${r.name}${r.silent ? ' (silent)' : ''}` : ''}`, !!r.on]; }
      case 'entry': return [state.entry ? 'hot' : 'off', state.entry];
      case 'disguise': return [state.disguise ? 'balloon' : 'off', state.disguise];
      case 'photo': return [lastPhoto ? 'taken' : '', !!lastPhoto];
      case 'walk': return [state.walk ? 'on' : 'off', state.walk];
      case 'sit': return [w?.seat ? w.seat : '', !!w?.seat];
      default: return ['', false];
    }
  }
  if (modelId === 'tatting') {
    const c = barControlsFrom(state.held), v = TATTING_VARIANTS[state.variant || 0];
    switch (a) {
      case 'engine': return [!POWERED_VARIANTS.includes(v) ? 'no engine' : sim.rpm > 0 ? `${Math.round(sim.rpm)} rpm` : 'off', state.engine && POWERED_VARIANTS.includes(v)];
      case 'variant': return [VARIANT_LABELS[v], v !== 'trike'];
      case 'barRoll': return [c.bar.roll ? (c.bar.roll > 0 ? 'right' : 'left') : 'level', !!c.bar.roll];
      case 'barPush': return [c.bar.pitch > 0 ? 'out' : '', c.bar.pitch > 0];
      case 'barPull': return [c.bar.pitch < 0 ? 'in' : '', c.bar.pitch < 0];
      case 'steer': return [c.steer ? (c.steer > 0 ? 'right' : 'left') : 'straight', !!c.steer];
      case 'ground': { const l = plane.view.launch; if (!l) return ['', false]; return [['flying', 'ground', 'landed'].includes(l.phase) ? l.phase : `${l.phase} ${Math.round((l.cycle ?? 0) * 100)}%`, l.phase !== 'flying']; }
      default: return ['', false];
    }
  }
  if (modelId === 'bobbin') {
    const w = wingControlsFrom(state.held);
    switch (a) {
      case 'engine': return [!state.paramotor ? 'no motor' : sim.rpm > 0 ? `${Math.round(sim.rpm)} rpm` : 'off', state.engine && state.paramotor];
      case 'paramotor': return [state.paramotor ? 'fitted' : 'free flight', state.paramotor];
      case 'brakeLeft': return [w.brakes.left ? 'pulled' : 'up', !!w.brakes.left];
      case 'brakeRight': return [w.brakes.right ? 'pulled' : 'up', !!w.brakes.right];
      case 'flare': return [w.brakes.left && w.brakes.right ? 'flare' : '', !!(w.brakes.left && w.brakes.right)];
      case 'speedbar': return [w.speedbar ? 'pushed' : 'off', !!w.speedbar];
      case 'ground': { const l = plane.view.launch || {}; return [['flying', 'ground', 'landed'].includes(l.phase) ? l.phase : `${l.phase} ${Math.round((l.cycle ?? 0) * 100)}%`, l.phase !== 'flying']; }
      default: return ['', false];
    }
  }
  switch (a) {
    case 'engine': return [sim.rpm > 0 ? `${Math.round(sim.rpm)} rpm` : 'off', state.engine];
    case 'gear': return [sim.gear === 1 ? 'down' : sim.gear === 0 ? 'up' : 'moving', sim.gear === 1];
    case 'doors': { const c = modelId === 'spindle' ? v.doors.left : v.canopy; return [c > 0.98 ? 'open' : c < 0.02 ? 'shut' : modelId === 'spindle' ? 'swinging' : 'sliding', c > 0.02]; }
    case 'cowl': return [state.cowl ? 'open' : 'shut', state.cowl];
    case 'flaps': return [`${state.flapNotch * 10}°`, state.flapNotch > 0];
    case 'trim': return [state.trim === 0 ? '0' : (state.trim > 0 ? '+' : '') + state.trim.toFixed(1), state.trim !== 0];
    case 'aileron': case 'elevator': case 'rudder': { const c = controlsFrom(state.held)[a]; return [c ? (c > 0 ? '+1' : '-1') : '0', !!c]; }
    case 'deIce': return state.deIce ? [v.boots > 0.05 ? 'inflating' : 'on', true] : ['off', false];
    default: return ['', false];
  }
}
// the indicator bar: Needle's elevator trim, Whorl's searchlight turn, Bobbin's brakes (left - right)
const BAR = { needle: ['NOSE DN', 'NOSE UP', 'Elevator trim: [ nose down, ] nose up, T centers. The trim tab moves opposite the elevator; that is how it pushes the elevator.'], spindle: ['NOSE DN', 'NOSE UP', 'Elevator trim: [ nose down, ] nose up, T centers. The trim tab moves opposite the elevator; that is how it pushes the elevator.'], whorl: ['LIGHT L', 'LIGHT R', 'Searchlight: [ turns it left, ] right, T centers'], bobbin: ['L BRAKE', 'R BRAKE', 'Brakes: left and right arrows'], skein: ['TURN L', 'TURN R', 'Turning vents: ← → open one side\'s vent and the balloon turns slowly'], darner: ['RUDDER L', 'RUDDER R', 'Rudders: ← → (walking inside, the arrows walk instead)'], doily: ['SINK', 'FLOAT', 'Anti-gravity trim: [ sinks it, ] floats it higher while hovering, T centers'], tatting: ['ROLL L', 'ROLL R', 'Control bar: ← → roll (the bar moves the other way: the pilot shifts his weight), ↑ push out to climb, ↓ pull in to dive'] };
function barValue() {
  if (modelId === 'whorl') return plane.view.searchlight.pan;
  if (modelId === 'bobbin') { const b = plane.view.brakes; return b.right - b.left; }
  if (modelId === 'tatting') return plane.view.bar?.roll || 0;
  if (modelId === 'skein') return plane.view.turn || 0;
  if (modelId === 'darner') return plane.view.rudder || 0;
  return state.trim;   // (Needle's elevator trim; Doily's anti-gravity trim)
}
const lodBody = $('lodTable').tBodies[0];
let frameInfo = { calls: 0, triangles: 0 };
function panels() {
  for (const td of legend.querySelectorAll('.st')) { const [t, on] = statusOf(td.dataset.what); td.textContent = t; td.classList.toggle('on', on); }
  const bv = barValue();
  $('trim').dataset.trim = String(Math.round(bv * 100) / 100);
  $('trimMark').style.left = `${50 + bv * 50}%`;
  $('trimVal').textContent = bv === 0 ? '0' : (bv > 0 ? '+' : '') + bv.toFixed(1);
  flightRow();
  const stats = plane.lodStats(), now = state.lineup ? null : plane.level;
  // one column per stage (0.6.6: five stages; rows keep the side column from scrolling at 1280 x 700)
  const st = (plane.stages || LOD_LEVELS).filter((l) => stats[l]), cls = (l) => (l === now ? ' class="now"' : '');
  $('lodTable').tHead.rows[0].innerHTML = '<th>Level</th>' + st.map((l) => `<th data-level="${l}"${cls(l)}>${l}</th>`).join('');
  lodBody.innerHTML = [['Triangles', (l) => stats[l].triangles.toLocaleString('en-US')], ['Draw calls', (l) => stats[l].drawCalls], ['From', (l) => `${stats[l].distance} m`]]
    .map(([name, v]) => `<tr><td>${name}</td>${st.map((l) => `<td${cls(l)}>${v(l)}</td>`).join('')}</tr>`).join('');
  $('lodChoice').textContent = state.lod === 'auto' ? '(auto: zoom out to watch it switch)' : '(fixed)';
  $('lodNow').textContent = state.lineup ? `Side by side: ${(plane.stages || LOD_LEVELS).join(', ')} · this frame ${frameInfo.triangles.toLocaleString('en-US')} triangles, ${frameInfo.calls} draw calls`
    : `${now} · ${orbit.dist.toFixed(0)} m · this frame ${frameInfo.triangles.toLocaleString('en-US')} tris, ${frameInfo.calls} calls`;
}
// Bobbin's takeoff / landing row (0.6.8)
const balloonPhase = () => flightPhase(sim.flight, state.ground ? 0 : CRUISE, sim.airborne, state.auto);
// (0.8.2) who flies (auto = the G autopilot, manual = your Space / down keys), the phase, height and vertical speed
const balloonReadout = () => { const vs = sim.flight.vs, ph = balloonPhase(), air = ph !== 'ground' && ph !== 'landed';
  return `${state.auto ? 'auto' : 'manual'} · ${ph} ${Math.round(sim.flight.altitude)} m${air ? ` ${vs >= 0 ? '↑' : '↓'}${Math.abs(vs).toFixed(1)}` : ''}`; };
const darnerPhase = () => blimpPhase(sim.blimp, state.ground ? 0 : BLIMP_CRUISE, sim.airborne);
function flightRow() {
  const row = $('flight'); row.hidden = !(modelId === 'bobbin' || modelId === 'skein' || modelId === 'darner' || modelId === 'doily' || (modelId === 'tatting' && plane.view.launch));
  $('walkBtn').hidden = !(modelId === 'darner' || modelId === 'doily');
  $('photoBtn').hidden = modelId !== 'doily';
  $('alienLabel').hidden = modelId !== 'doily';
  if (row.hidden) return;
  if (modelId === 'doily') {
    const w = me(), v = plane.view;
    $('launchBtn').textContent = state.hover ? 'Land' : 'Take off';
    $('walkBtn').textContent = state.walk ? 'Outside' : 'Walk inside';
    $('launchPhase').textContent = state.walk && w ? (w.seat ? `seat ${w.seat}` : 'walking') : `${hoverPhase(v, state.hover)}${v.body?.lift > 0.05 ? ` ${v.body.lift.toFixed(1)} m` : ''}`;
    $('launchFill').style.width = `${Math.round((v.hover || 0) * 100)}%`;
    $('showPilot').checked = state.pilot !== false;
    return;
  }
  if (modelId === 'darner') {
    const w = me();
    $('launchBtn').textContent = state.ground ? 'Take off' : 'Land';
    $('walkBtn').textContent = state.walk ? 'Outside' : 'Walk inside';
    $('launchPhase').textContent = state.walk && w ? (w.seat ? `seat ${w.seat}` : 'walking') : `${darnerPhase()} ${Math.round(sim.blimp.altitude)} m`;
    $('launchFill').style.width = `${Math.round(Math.min(1, sim.blimp.altitude / BLIMP_CRUISE) * 100)}%`;
    $('showPilot').checked = state.pilot !== false;
    return;
  }
  if (modelId === 'skein') {
    $('launchBtn').textContent = state.ground ? 'Take off' : 'Land';
    $('launchPhase').textContent = balloonReadout();
    $('launchFill').style.width = `${Math.round(Math.min(1, sim.flight.altitude / CRUISE) * 100)}%`;
    $('showPilot').checked = state.pilot !== false;
    return;
  }
  const l = plane.view.launch || {};
  $('launchBtn').textContent = state.ground ? 'Take off' : 'Land';
  $('launchPhase').textContent = l.phase === 'flying' || l.phase === 'ground' || l.phase === 'landed' ? l.phase : `${l.phase} ${Math.round((l.cycle ?? 0) * 100)}%`;
  $('launchFill').style.width = `${Math.round((l.direction ? l.cycle : (l.progress >= 1 || l.phase === 'landed' ? 1 : 0)) * 100)}%`;
  $('showPilot').checked = state.pilot !== false;
}
$('launchBtn').addEventListener('click', () => { if (modelId === 'doily') { state.hover = !state.hover; if (state.hover) state.ramp = false; step(0); flightRow(); canvas.focus(); return; } state.ground = !state.ground; state.auto = true; if (modelId === 'darner' && !state.ground) state.engine = true; step(0); flightRow(); canvas.focus(); });
$('walkBtn').addEventListener('click', () => { setWalk(!state.walk); canvas.focus(); });
$('photoBtn').addEventListener('click', () => { takePhoto(); canvas.focus(); });
$('photoClose').addEventListener('click', () => { closePhoto(); canvas.focus(); });
$('showPilot').addEventListener('change', (e) => { state.pilot = e.target.checked; for (const p of planes()) p.setPilot?.(state.pilot); flightRow(); canvas.focus(); });
/** Doily: seat the Academy alien (true) or the placeholder (false); resolves to whether the alien is aboard. */
async function setAcademyPilot(on) {
  state.alien = !!on;
  if (state.alien && !academy.holder) {
    $('alienText').textContent = 'Academy alien pilot (loading)';
    try { await loadAcademyPilot(); } catch (e) { state.alien = false; console.warn('Academy alien not available:', e); }
  }
  $('academyPilot').checked = !!state.alien;
  $('alienText').textContent = academy.error && !state.alien ? 'Academy alien pilot (not available)' : 'Academy alien pilot';
  $('alienLabel').title = academy.error && !state.alien ? `Could not load the alien (${academy.error}); the placeholder flies` : `The rigged Saucer Academy alien (AvioWeave People ${PEOPLE_VERSION}, vendored) flies Doily; untick for the simple placeholder`;
  if (modelId === 'doily' && (plane.pilotObject === academy.holder) !== !!(state.alien && academy.holder)) rebuildPlane();
  return state.alien && plane.pilotObject === academy.holder;
}
$('academyPilot').addEventListener('change', (e) => { setAcademyPilot(e.target.checked); canvas.focus(); });
function applyBar() {
  const [lo, hi, title] = BAR[modelId];
  $('barLo').textContent = lo; $('barHi').textContent = hi; $('trim').title = title;
}

// ---- switching models: a fresh state, paint, legend, floor and camera for the new one
/** Build the shown model again (a build option changed), keeping where it flies, its paint, look and camera. */
function rebuildPlane() {
  const at = plane.group.position.clone();
  for (const p of planes()) scene.remove(p.group);
  lineup = null; state.lineup = false;
  plane = buildOne(); plane.group.position.copy(at); scene.add(plane.group);
  lv?.reapply(); applyLivery(); applyMode(); step(0); panels();
}
function setModel(id) {
  if (!Object.prototype.hasOwnProperty.call(MODELS, id) || id === modelId) return plane;
  for (const p of planes()) scene.remove(p.group);
  lineup = null;
  modelId = id;
  if (camera.fov !== ORBIT_FOV) { camera.fov = ORBIT_FOV; camera.updateProjectionMatrix(); }
  state = { ...initialState(id), night: state.night, alien: state.alien ?? (ALIEN_PARAM !== 'off') };
  sim = newSim();
  for (const k of Object.keys(custom)) delete custom[k];
  plane = buildOne(); scene.add(plane.group);
  $('model').value = id;
  canvas.setAttribute('aria-label', `3D view of the ${MODELS[id].name} ${MODELS[id].kind} model`);
  if (location.hash.slice(1) !== id) history.replaceState(null, '', id === 'needle' ? location.pathname + location.search : `#${id}`);
  lv?.reapply();
  doilyExtras(); closePhoto();
  placeFloor(); buildLegend(); applyBar(); applyRegBox(); applyLivery(); applyMode(); resetCamera();
  step(0); panels();
  if (id === 'doily' && state.alien && !academy.holder) setAcademyPilot(true);   // (0.11.0: the Academy alien is the default pilot)
  return plane;
}
$('model').addEventListener('change', (e) => { setModel(e.target.value); canvas.focus(); });

// ---- frame loop
let last = performance.now(), raf = 0, frames = 0, panelClock = 1;
// ground marks for the foot launch (0.6.8): two dashed lines that slide back at the run speed (the model stays put;
// a game moves it forward by view.launch.speed instead)
const marks = new THREE.Group(); marks.name = 'ground-marks'; scene.add(marks);
{ const mm = new THREE.MeshBasicMaterial({ color: 0xd8dde3, transparent: true, opacity: 0.5 }), g = new THREE.PlaneGeometry(0.12, 0.8); g.rotateX(-Math.PI / 2);
  for (let z = -40; z <= 40; z += 2) for (const x of [-1.6, 1.6]) { const d = new THREE.Mesh(g, mm); d.position.set(x, 0.004, z); marks.add(d); } }
let travel = 0;
function step(dt) {
  simulate(dt);
  const st = planeState();
  if (state.lineup) for (const p of lineup) p.update(st, dt); else plane.update(st, dt);
  marks.visible = (modelId === 'bobbin' || modelId === 'tatting') && !state.lineup;
  if (marks.visible) { travel = (travel + (plane.view.launch?.speed || 0) * dt) % 2; marks.position.set(0, (plane.floorY ?? 0), travel); }
  // the balloon rises off the floor; the camera rises with it (0.7.0)
  if (modelId === 'skein' && !state.lineup) {
    const dy = sim.flight.altitude - plane.group.position.y;
    if (dy) { plane.group.position.y = sim.flight.altitude; target.y += dy; placeCamera(); }
  }
  // the blimp flies its circle; the orbit camera follows it, or (walking) the camera rides at the walker's eyes
  if (modelId === 'darner' && !state.lineup) {
    const b = sim.blimp, p = plane.group.position, d = [b.x - p.x, b.altitude - p.y, b.z - p.z];
    if (d.some((x) => x)) { p.set(b.x, b.altitude, b.z); if (!state.walk) { target.x += d[0]; target.y += d[1]; target.z += d[2]; placeCamera(); } }
    if (state.walk) { plane.walk(WALKER_ID, walkInputFrom(state.held), dt); walkCamera(); }
  }
  // the saucer flies about; the orbit camera follows it (and its height), or (walking) rides at the walker's eyes
  if (modelId === 'doily' && !state.lineup) {
    // (it follows the climb, not the gentle hover bob, so the view stays still while it hovers)
    const s = sim.saucer, p = plane.group.position, d = [s.x - p.x, s.z - p.z], by = plane.view.altitude || 0, dy = by - (sim.camY ?? by);
    sim.camY = by;
    if (d.some((x) => x) || dy) { p.set(s.x, 0, s.z); if (!state.walk) { target.x += d[0]; target.z += d[1]; target.y += dy; placeCamera(); } }
    if (state.walk) { plane.walk(WALKER_ID, walkInputFrom(state.held), dt); walkCamera(); }
    academyUpdate(dt);   // sit + idle, antenna springs (the alien on the level being drawn)
    if (cow) {
      // she follows the saucer up the beam; aboard she is inside (hidden); going back down she is set where she was
      const c = sim.cow, on = !!state.cow, hx = sim.cowHome[0], hz = sim.cowHome[1];
      const k = c.phase === 'ground' ? 0 : Math.min(1, c.y / 0.6);
      cow.group.visible = on && !c.inside;
      cow.group.position.set(hx + (s.x - hx) * k, c.y, hz + (s.z - hz) * k);
      cow.setFloat(c.float, sim.t);
      cowClip.constant = by + DOILY_IRIS.y + 0.04;   // (the part of her above the iris is inside the saucer)
      // (0.12.0) aboard, she waits in the bovine research stall (seen from inside)
      const mount = plane.cowStallMount;
      if (mount && !mount.userData.cow) { const sc = buildCow(); sc.group.name = 'stall-cow'; sc.group.traverse((o) => { if (o.isMesh) o.userData.dot = true; }); mount.add(sc.group); mount.userData.cow = sc; }
      if (mount?.userData.cow) { mount.userData.cow.group.visible = on && c.phase === 'aboard'; mount.userData.cow.setFloat(0, sim.t); }
    }
    if (crop) { crop.visible = sim.crop > 0; crop.position.set(sim.cropSpot[0], 0.02, sim.cropSpot[1]); crop.userData.setProgress(sim.crop); }
  }
  if (cow && modelId === 'doily' && state.cow && !cow.placed) { cow.placed = true; sim.cowHome = [sim.saucer.x + 0.2, sim.saucer.z + 0.3]; sim.cow = restCowIntake(); }
  if (cow && !state.cow) cow.placed = false;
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

// ---- livery picker: designs straight from the AvioWeave Liveries site, and the gallery's live selection
lv = initLiveries({
  modelId: () => modelId, setModel, planes,
  pickerColors: () => ({ base: $('cBase').value, primary: $('cPrimary').value, accent: $('cAccent').value }),
  setRegistration(text) {
    if (!paintDecl().registration) return `${MODELS[modelId].name} wears no tail number`;
    const t = cleanRegistration(text);
    if (!isValidRegistration(t)) { regNote(`"${t}" refused: not a registration format; kept ${registration}`, 'bad'); return 'not a registration format (N47AW, G-ABCD, C-GABC, or a made-up N mark)'; }
    registration = t; regNote(`Painted ${t}`, 'ok'); applyLivery(); return true;
  },
  refreshPaint: () => applyLivery(),
  focusView: () => canvas.focus(),
});

$('model').value = modelId;
setNight(true);
doilyExtras();
buildLegend(); applyBar(); applyRegBox();
applyLivery();
try { const s = schemeFromUrl(location.href); if (s) applySchemeHere(s); } catch (e) { schemeNote(`Link: ${e.message}`, 'bad'); }
applyMode();
resize(); resetCamera();
step(0);
panels();
loop();
canvas.focus();

// (0.11.0) the Academy alien is Doily's default pilot (?alien=off keeps the placeholder; ?alien=low: low detail everywhere)
if (ALIEN_PARAM === 'off') state.alien = false;
if (modelId === 'doily' && state.alien) setAcademyPilot(true);

window.demo = {
  setSurfaceDetail(on) { surfaceDetail = !!on; applyMode(); return surfaceDetail; }, get surfaceDetail() { return surfaceDetail; },
  version: VERSION,
  applyScheme: applySchemeHere, scheme: () => schemeToString(currentScheme()),
  get views() { return VIEWS_BY_MODEL[modelId]; },
  get model() { return modelId; }, setModel, liveries: lv,
  radio, walkCamera: () => walkCamera(), me: () => me(),
  get plane() { return plane; }, get lineup() { return lineup; }, get state() { return state; }, get sim() { return sim; }, camera, scene, renderer, orbit, target,
  /** advance the scene by dt seconds and draw once (tests stop the loop and call this) */
  render(dt = 0.1) { last = performance.now(); panelClock = 1; tick(dt); return plane.view; },
  /** advance without drawing (many small steps queue no GPU work) */
  step(dt = 0.1) { step(dt); return plane.view; },
  stop() { cancelAnimationFrame(raf); raf = 0; },
  start() { if (!raf) { last = performance.now(); loop(); } },
  setDistance(m) { orbit.dist = m; placeCamera(); },
  /** day (false) or dim (true) lighting, as the N key */
  setNight(on) { state.night = !!on; setNight(state.night); return state.night; },
  setView, pan, placeCamera,
  /** Darner's walk mode (0.8.0): on / off, and the walker the camera rides with */
  /** Doily (0.9.0): the blurry photo as a data URL, and its props */
  /** Doily (0.9.4): seat the Academy alien (resolves true once aboard; false = the placeholder) and its state */
  setAcademyPilot, get academy() { return academy; },
  photo: () => takePhoto(), closePhoto, get cow() { return cow; }, get crop() { return crop; }, get pad() { return pad; }, get cowClip() { return cowClip; },
  setWalk, get walking() { return !!state.walk; }, get walker() { return me(); }, look, sit: () => toggleSeat(),
  stats: () => ({ frame: { ...frameInfo }, lod: plane.lodStats(), level: plane.level, frames }),
};
