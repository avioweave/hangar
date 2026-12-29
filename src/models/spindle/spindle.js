// spindle.js - Spindle (working name): a generic four-seat high-wing trainer with a strut-braced wing, fixed tricycle
// landing gear and a cabin door on each side, built from code with three.js in five stages of detail. This file puts
// the levels together in one LOD, runs the shared animation (propeller, moving surfaces, trim tab, doors, nose-wheel
// steering, lights) and handles paint. Same options and members as buildNeedle where they apply.
//
//   const plane = buildSpindle({ registration, pattern, second, colors, mode, level, levels, lodDistances, pilot })
//   scene.add(plane.group);                  // nose toward -Z, up +Y, right wing +X, meters, tires on y = 0
//   plane.update(state, dt);                 // Needle's state (needle/state.js): controls, flaps, trim, rpm, lights,
//                                            // blink, doors ({ left, right } or a number). gear and cowlOpen are ignored.
//   plane.setLevel('high' | 'medium' | 'low' | 'far' | 'dot' | 'auto');   plane.lodStats()
//   plane.setLivery({ registration, pattern, second, colors });   registration: false / null / '' = no tail number
import * as THREE from 'three';
import { noLiveryApi } from '../../common/livery-catalog.js';
import { normModelLivery, drawSidePaint, sidePaintAt, presetLivery } from '../../common/paint.js';
import { makeLod, paintParts } from '../../common/lod-model.js';
import { registrationMarksTexture } from '../needle/textures.js';
import { chooseRegistrationStyle, paintShares } from '../../common/registration.js';
import { sharedDetail, setFinishUniforms } from '../../common/surface-detail.js';
import { normState, restMotion, stepMotion, flashOn, surfaceAngles, normMode, LIMITS } from '../needle/state.js';
import { SPINDLE_PAINT, trimColors } from './paint.js';
import { buildSpindleLevel, SPINDLE_DETAIL } from './build.js';
import { propBlend } from './prop.js';
import { paintU, REG, section, dimensions, WING, GEAR } from './shape.js';

const PAINT_W = 1024, PAINT_H = 256;
const tex = (c, extra = {}) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; Object.assign(t, extra); return t; };
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
export const SPINDLE_LOD_DISTANCES = { medium: 25, low: 70, far: 200, dot: 800 };

/** The dot stage's outline: cabin, tail cone, high wing, tailplane and fin (60 triangles). */
const spindleSilhouette = () => [
  { size: [1.15, 1.3, 3.3], at: [0, 1.6, -1.9] }, { size: [0.5, 0.5, 3.6], at: [0, 1.75, 1.9] },
  { size: [WING.tipCap * 2, 0.16, 1.55], at: [0, 2.35, -1.2] },
  { size: [3.5, 0.08, 0.95], at: [0, 1.79, 3.65] }, { size: [0.08, 0.95, 0.8], at: [0, 2.25, 3.7] },
];
const noRegistration = (r) => r === false || r === null || (typeof r === 'string' && r.trim() === '');

export function buildSpindle({ pilot = false, registration, pattern, second, wingPattern, colors, finish, mode = 'sim', level = 'auto', levels, lodDistances = {}, surfaceDetail = true } = {}) {
  const detailShared = sharedDetail();
  const lodm = makeLod('spindle', (lv) => buildSpindleLevel(SPINDLE_DETAIL[lv], { detailShared }), { levels, distances: { ...SPINDLE_LOD_DISTANCES, ...lodDistances }, far: { cell: 0.3, silhouette: spindleSilhouette } });
  const { lod, L, built } = lodm;
  const main = L[built[0]];

  // ---- paint: the shared side patterns on the body picture, the trim colors on the flying surfaces
  let livery = null, own = [];
  function setLivery(l = {}) {
    l = l && typeof l === 'object' ? l : {};
    const none = noRegistration(l.registration);
    livery = normModelLivery(SPINDLE_PAINT, { ...l, registration: none ? undefined : l.registration });
    if (none) livery.registration = null;
    setFinishUniforms(detailShared, livery.finish);
    const c = canvas(PAINT_W, PAINT_H); drawSidePaint(c.getContext('2d'), livery, PAINT_W, PAINT_H);
    const paint = tex(c);
    const tc = trimColors(livery);
    let marks = null, regStyle = null;
    if (livery.registration) {
      // text color and backing by the slot interface's contrast rule against the paint under the letters
      const yLo = REG.yc - REG.h / 2, yHi = REG.yc + REG.h / 2, zc = (REG.z0 + REG.z1) / 2, q = section(zc);
      const rect = [paintU(REG.z0 + 0.2), (yLo - q.bot) / (q.top - q.bot), paintU(REG.z1 - 0.2), (yHi - q.bot) / (q.top - q.bot)];
      const shares = paintShares((u, v) => { const k = sidePaintAt(livery.pattern, u, v); return [k === 'primary' ? 1 : 0, k === 'accent' ? 1 : 0, k === 'base' ? 1 : 0]; }, rect);
      regStyle = chooseRegistrationStyle({ colors: livery.colors, shares, backing: ['none', 'auto', 'panel'].includes(l.backing) ? l.backing : 'auto', textColor: l.textColor || 'auto' });
      marks = registrationMarksTexture(livery.registration, regStyle);
    }
    for (const k of built) L[k].setLivery(livery, { paint, marks, tc });
    lodm.refresh();
    for (const t of own) t.dispose();
    own = [paint, marks].filter(Boolean);
    view.livery = { ...livery, trim: tc };
    view.registration = regStyle ? { text: livery.registration, backing: regStyle.backing, textColor: regStyle.textColor, contrast: regStyle.contrast, panelColor: regStyle.panelColor } : null;
    return livery;
  }

  // ---- surface detail
  let detailOn = false, stainOn = true;
  function setSurfaceDetail(on = true) { detailOn = !!on; detailShared.detailOn.value = detailOn ? 1 : 0; for (const k of built) L[k].surfaceDetail?.set(detailOn); view.surfaceDetail = detailOn; return detailOn; }
  function setStain(on = true) { stainOn = !!on; detailShared.detailSootScale.value = stainOn ? 1 : 0; view.stain = stainOn; return stainOn; }

  // ---- shared animation (Needle's state.js)
  let motion = restMotion(), propAngle = 0, apparent = 0, time = 0, last = {}, visualMode = normMode(mode);
  const view = { model: 'spindle', rpm: 0, propAngle: 0, propDisc: 0, lights: {}, lit: {}, cabinDoors: { left: 0, right: 0 }, doors: { left: 0, right: 0 }, flaps: 0, flapDeg: 0, trim: 0, tabDeg: 0,
    controls: { aileron: 0, elevator: 0, rudder: 0 }, surfaceDeg: { aileron: 0, elevator: 0, rudder: 0 }, steerDeg: 0, gear: 'fixed', mode: visualMode, level: 'high', livery: null };
  function update(s = {}, dt = 0) {
    dt = Number.isFinite(dt) ? Math.max(0, dt) : 0;
    time += dt;
    last = s && typeof s === 'object' ? s : {};
    const n = normState({ ...last, doors: last.doors ?? last.cabinDoors });
    motion = stepMotion(motion, n, dt);
    propAngle = (propAngle + n.rpm / 60 * Math.PI * 2 * dt) % (Math.PI * 2);
    const blend = propBlend(n.rpm);
    apparent = blend.disc > 0 ? (apparent + dt * 2.2) % (Math.PI * 2) : propAngle;
    const Lt = n.lights;
    const beacon = Lt.beacon && flashOn('beacon', time, n.blink), strobe = Lt.strobe && flashOn('strobe', time, n.blink);
    const lit = { navLeft: Lt.nav, navRight: Lt.nav, tail: Lt.nav, strobeLeft: strobe, strobeRight: strobe, beacon, landing: Lt.landing, taxi: Lt.taxi };
    const angles = surfaceAngles(motion, visualMode), real = surfaceAngles(motion, 'sim');
    const p = { angles, motion, bladeAngle: blend.disc > 0 ? apparent : propAngle, blend, rpm: n.rpm, lit, time, mode: visualMode,
      doors: { left: motion.doorLeft, right: motion.doorRight }, cabin: { panel: Lt.panel, bright: n.cabinBright } };
    for (const k of built) L[k].pose(p);
    Object.assign(view, {
      rpm: n.rpm, propAngle, propDisc: blend.disc, lights: { ...Lt, blink: n.blink }, lit: { ...lit },
      doors: { left: motion.doorLeft, right: motion.doorRight }, cabinDoors: { left: motion.doorLeft, right: motion.doorRight },
      doorsOpen: motion.doorLeft > 0.98 && motion.doorRight > 0.98,
      flaps: motion.flaps, flapDeg: real.flaps, trim: motion.trim, tabDeg: real.tab,
      controls: { aileron: motion.aileron, elevator: motion.elevator, rudder: motion.rudder },
      surfaceDeg: { aileron: real.aileron, elevator: real.elevator, rudder: real.rudder },
      shownDeg: { aileron: angles.aileron, elevator: angles.elevator, rudder: angles.rudder, tab: angles.tab },
      steerDeg: -motion.rudder * GEAR.steerDeg, mode: visualMode,
      lightSeen: { ...(L[lodm.current()]?.view?.lightSeen || {}) }, level: lodm.stage(),
    });
    return view;
  }
  function setMode(m) { visualMode = normMode(m); update({ ...last, instant: false }, 0); return visualMode; }

  setLivery({ registration, pattern, second: second ?? wingPattern, colors, finish });
  setSurfaceDetail(surfaceDetail);
  lodm.setLevel(level);
  update({ instant: true }, 0);

  // ---- seats: seatMount = the pilot's (left front); seatMounts for all four. An Object3D passed as `pilot` (your own
  // character, origin at its hips, facing -Z) is seated at seatMount; the model draws no pilot of its own.
  const seatMounts = {};
  for (const k of Object.keys(main.seatMounts)) {
    const src = main.seatMounts[k], o = new THREE.Object3D(); o.name = 'seatMount' + (k === 'pilot' ? '' : '-' + k);
    o.position.copy(src.position); o.rotation.copy(src.rotation); lod.add(o); seatMounts[k] = o;
  }
  const seatMount = seatMounts.pilot; main.anchors.seatMount = seatMount;
  let pilotObject = null;
  function setPilot(p = false) {
    if (pilotObject) { pilotObject.parent?.remove(pilotObject); pilotObject = null; }
    if (p && p.isObject3D) { pilotObject = p; seatMount.add(p); }
    view.pilot = !!pilotObject;
    return view.pilot;
  }
  setPilot(pilot);

  const dims = dimensions();
  return {
    get pilot() { return !!pilotObject; }, get pilotObject() { return pilotObject; }, setPilot, seatMount, seatMounts, crewAnchors: { seatMount, ...Object.fromEntries(Object.entries(seatMounts).map(([k, v]) => ['seat' + k[0].toUpperCase() + k.slice(1), v])) },
    ...noLiveryApi('Spindle', 'airplane'),   // AvioWeave Liveries' airplane designs are laid out on Needle's UV islands
    model: 'spindle', group: lod, lod, levels: L, builtLevels: built.slice(), anchors: main.anchors, lamps: main.lamps, groundY: main.groundY,
    update, setLivery, view, setLevel: lodm.setLevel, lodStats: lodm.stats, setMode, setJacks() {},
    setSurfaceDetail, get surfaceDetail() { return detailOn; }, setStain, get stain() { return stainOn; },
    paint: SPINDLE_PAINT, paintParts: () => paintParts(L[built[0]].group),
    get mode() { return visualMode; }, get level() { return lodm.stage(); }, stages: lodm.stages.slice(), lodStages: lodm, get levelChoice() { return lodm.choice; },
    get livery() { return livery; },
    setRegistration: (text) => setLivery({ ...livery, registration: noRegistration(text) ? null : text }),
    setColors: (c = {}) => setLivery({ ...livery, colors: { ...livery.colors, ...c } }),
    setPattern: (p) => setLivery({ ...livery, pattern: p }),
    setSecond: (p) => setLivery({ ...livery, second: p }),
    setWingPattern: (p) => setLivery({ ...livery, second: p }),
    setFinish: (f = {}) => setLivery({ ...livery, finish: { ...livery.finish, ...f } }),
    setRegistrationStyle: ({ backing, textColor } = {}) => setLivery({ ...livery, ...(backing !== undefined ? { backing } : {}), ...(textColor !== undefined ? { textColor } : {}) }),
    setPreset: (name) => setLivery(presetLivery(SPINDLE_PAINT, name, livery)),
    limits: LIMITS,
    bounds: { length: dims.length, span: dims.span, height: dims.height },
  };
}
