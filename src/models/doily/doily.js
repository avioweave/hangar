// doily.js - Doily (working name): a friendly cartoon flying saucer, MADE-UP FUN for the bonus saucer courses, built
// from code with three.js in five stages of detail, with a round cabin you can walk around in (the shared walk system).
// 11 m across: a lens hull with soft metallic panels, a clear dome, a spinning rim band of light pods, a glyph
// marquee, an underside emitter with a tractor beam, three telescoping legs, a boarding ramp; cloak, entry heat and a
// weather-balloon disguise.
//
//   const saucer = buildDoily({ colors, pattern: 'classic' });
//   scene.add(saucer.group);                                   // foot pads on y = 0
//   saucer.update({ hover: 1, legs: 0, beam: 1, lights: 'greeting', glyphText: 'HELLO' }, dt);
//   saucer.addWalker('me'); saucer.walk('me', { forward: 1 }, dt); camera.matrix = saucer.eyeMatrix('me');
import * as THREE from 'three';
import { normModelLivery, hexCss } from '../../common/paint.js';
import { makeLod, paintParts } from '../../common/lod-model.js';
import { sharedDetail, setFinishUniforms } from '../../common/surface-detail.js';
import { makeSpace, allowed, newWalker, stepWalker, sit as sitDown, stand as standUp, seatList, eyeOf, standAt, fromJSON, WALKER } from '../../common/walk/walk.js';
import { DOILY_PAINT, hullPaintAt } from './paint.js';
import { buildDoilyLevel, DOILY_DETAIL, slotsTexture } from './build.js';
import { HULL, DOME, SEATS, BOARDING_SPOT, walkSpaceDef, RAMP, rampFootZ, rampFoot, gearPose, IRIS, eyeLimit } from './shape.js';
import { furnitureSolids, stallCow, RADIO_STATIONS } from './rooms.js';
import { cleanSouvenirs } from './souvenirs.js';
import { normDoilyState, restDoily, stepDoily, bodyPose, cloakLevel, normMode, FLIGHT } from './state.js';
import { lightFrame } from './lights.js';

export const DOILY_LOD_DISTANCES = { medium: 45, low: 120, far: 320, dot: 900 };
const TEX_W = 1024, TEX_H = 256;

/** The hull picture: u = the way round (0 front), v = down the profile (0 dome edge, 0.5 rim, 1 emitter). */
export function drawHull(g, { pattern, colors }, w = TEX_W, h = TEX_H) {
  const rgb = Object.fromEntries(['base', 'primary', 'accent'].map((k) => { const c = hexCss(colors[k]); return [k, [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16))]; }));
  const img = g.createImageData(w, h);
  for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) {
    const c = rgb[hullPaintAt(pattern, (x + 0.5) / w, (y + 0.5) / h)], i = (y * w + x) * 4;
    img.data[i] = c[0]; img.data[i + 1] = c[1]; img.data[i + 2] = c[2]; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
}
/** The dot stage's outline: the lens as an eight-sided disc and the dome; 56 triangles. */
const doilySilhouette = () => [
  { disc: HULL.radius, h: 0.9, at: [0, HULL.rimY, 0], sides: 8 },
  { disc: DOME.baseR * 0.85, h: 1.3, at: [0, DOME.baseY + 0.5, 0], sides: 6 },
];

/** A round landing pad for the ground (the saucer course lands on it): orange and green rings on a dark disc, y = 0.01. */
export function buildLandingPad({ radius = 7.5 } = {}) {
  const g = new THREE.Group(); g.name = 'landing-pad';
  const mat = (c, extra = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -1, ...extra });
  const disc = new THREE.Mesh(new THREE.CircleGeometry(radius, 64), mat(0x3b4150)); disc.rotation.x = -Math.PI / 2; disc.position.y = 0.006; disc.name = 'pad-disc'; g.add(disc);
  for (const [r0, r1, c] of [[radius - 0.35, radius - 0.12, 0xf5a623], [4.6, 4.8, 0x8dffb0], [1.2, 1.4, 0xf5a623]]) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(r0, r1, 64), mat(c, { emissive: new THREE.Color(c), emissiveIntensity: 0.25 })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.01; ring.name = 'pad-ring'; g.add(ring);
  }
  return g;
}

/**
 * build options: { pattern, second, colors, finish, pilot, guests (0..4), mode, level, levels, lodDistances, surfaceDetail }
 * pilot: true (the placeholder) | false (nobody) | an Object3D (your character, on the high level; the placeholder on
 * the others) | 0.11.0: { high, medium, low } Object3Ds (one per level: an Object3D can only be in one place, so pass a
 * lighter copy for medium and low) | a function (level) => Object3D | null. The far and dot stages hide your character.
 */
export function buildDoily({ pattern, second, wingPattern, colors, finish, pilot = true, guests = 0, mode = 'sim', level = 'auto', levels, lodDistances = {}, surfaceDetail = true, souvenirs = null } = {}) {
  const isObj = (x) => !!(x && typeof x === 'object' && x.isObject3D);
  const pilotFor = (lv) => (isObj(pilot) ? (lv === 'high' ? pilot : null) : typeof pilot === 'function' ? (isObj(pilot(lv)) ? pilot(lv) : null) : pilot && typeof pilot === 'object' && isObj(pilot[lv]) ? pilot[lv] : null);
  const external = isObj(pilot) ? pilot : null, externals = {};
  const detailShared = sharedDetail();
  const lodm = makeLod('doily', (lv) => { externals[lv] = pilotFor(lv); return buildDoilyLevel(DOILY_DETAIL[lv], { detailShared, externalPilot: externals[lv] }); }, { levels, distances: { ...DOILY_LOD_DISTANCES, ...lodDistances }, far: { cell: 0.3, silhouette: doilySilhouette } });
  const { lod, L, built } = lodm;
  // (0.11.0) the far and dot stages show the low level's meshes: the app's character there hides
  if (lodm.stagesCtl && L.low) { const st = lodm.stagesCtl, apply = st.apply; st.apply = (x) => { const r = apply(x); L.low.setPilotStage(r !== 'far' && r !== 'dot'); return r; }; }

  let livery = null, own = [];
  function setLivery(l = {}) {
    livery = normModelLivery(DOILY_PAINT, l);
    const c = document.createElement('canvas'); c.width = TEX_W; c.height = TEX_H;
    drawHull(c.getContext('2d'), livery);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 4; t.wrapS = THREE.RepeatWrapping;
    const slots = slotsTexture(livery.pattern, hullPaintAt);
    setFinishUniforms(detailShared, livery.finish);
    for (const k of built) L[k].setLivery(livery, { hullTex: t, slots });
    for (const x of own) x.dispose(); own = [t, slots];
    lodm.refresh();
    view.livery = { ...livery };
    return livery;
  }
  let detailOn = false;
  function setSurfaceDetail(on = true) {
    detailOn = !!on; detailShared.detailOn.value = detailOn ? 1 : 0;
    for (const k of built) L[k].surfaceDetail?.set(detailOn);
    view.surfaceDetail = detailOn; return detailOn;
  }

  // ---- people aboard (walk.js walkers): the pilot in the pilot seat unless pilot: false; guests in the guest seats
  let walkers = [], viewer = null, onGround = true;
  const seatWalker = (id, seat) => ({ ...newWalker(id, { position: seat.at, yaw: seat.yaw }), seat: seat.id });
  let showPilot = pilot !== false, people = Math.max(0, Math.min(4, Math.round(guests) || 0));
  const crew = (n, withPilot) => [...(withPilot ? [seatWalker('pilot', SEATS[0])] : []), ...SEATS.slice(1, 1 + n).map((s, i) => seatWalker(`guest${i + 1}`, s))];
  walkers = crew(people, showPilot);
  let motion = restDoily(), time = 0, last = {}, visualMode = normMode(mode), lastYaw = null, yawRate = 0;
  const extraSolids = furnitureSolids();
  const space = () => makeSpace(walkSpaceDef({ ramp: motion.ramp, ground: onGround, engineDoor: motion.engineDoor ?? 0, extra: extraSolids }));
  // (0.12.0) the inside's rooms and decor: built and shown only while the camera is inside (state.inside / setInside)
  let insideNow = false, souvenirSet = cleanSouvenirs(souvenirs), daysNow = 3;
  function setInside(on) {
    insideNow = !!on;
    let shown = false;
    for (const k of built) shown = L[k].setInside(insideNow && k === 'high', { souvenirs: souvenirSet, days: daysNow }) || shown;
    if (insideNow && L.high && lodm.choice !== 'high') { /* the app forces the high level while inside (the demo does) */ }
    view.inside = shown;
    return shown;
  }
  function drawPeople() { for (const k of built) L[k].setWalkers(walkers, { hide: viewer ? [viewer] : [], showPilot }); }
  const findW = (id) => walkers.find((w) => w.id === id) || null;
  const replace = (w) => { walkers = walkers.map((x) => (x.id === w.id ? w : x)); drawPeople(); return w; };

  // ---- Show systems: the walk space drawn in the cabin (green floors, orange solids), high only
  let overlay = null;
  function showOverlay() {
    if (visualMode === 'demo' && !overlay && L.high) {
      overlay = new THREE.Group(); overlay.name = 'walk-space'; L.high.saucer.add(overlay);
      const def = makeSpace(walkSpaceDef({ ramp: 1, ground: true, engineDoor: 1, extra: extraSolids }));
      const fm = new THREE.MeshBasicMaterial({ color: 0x2ee66b, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide });
      for (const f of def.floors) {
        if (f.id === 'ground') continue;
        const m = new THREE.Mesh(new THREE.PlaneGeometry(f.max[0] - f.min[0], f.max[1] - f.min[1]), fm); m.rotation.x = -Math.PI / 2;
        m.position.set((f.min[0] + f.max[0]) / 2, f.y + 0.012, (f.min[1] + f.max[1]) / 2); m.name = `walk-floor-${f.id}`; m.userData.requires = f.requires; overlay.add(m);
      }
      const lm = new THREE.LineBasicMaterial({ color: 0xff9a2e });
      for (const b of def.solids.filter((x) => !x.requires.length)) {
        const e = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(...b.max.map((v, i) => v - b.min[i]))), lm);
        e.position.set(...b.max.map((v, i) => (v + b.min[i]) / 2)); e.name = `walk-solid-${b.id}`; overlay.add(e);
      }
    }
    if (!overlay) return;
    overlay.visible = visualMode === 'demo';
    const sp = space(); for (const c of overlay.children) c.visible = !c.userData.requires || allowed(sp, c.userData.requires);
  }

  const view = { model: 'doily', hover: 0, legs: 1, ramp: 0, beam: 0, trim: 0, ringSpin: 0, cloak: 0, entryHeat: 0, disguise: 'none', lights: { pattern: 'chase' }, glyphText: 'HELLO', mode: visualMode, level: 'high', livery: null, walkers: [], onGround: true, body: { y: 0, tiltX: 0, tiltZ: 0 } };
  function update(s = {}, dt = 0) {
    dt = Number.isFinite(dt) ? Math.max(0, dt) : 0;
    time += dt;
    last = s && typeof s === 'object' ? s : {};
    const n = normDoilyState(last, { mode: visualMode });
    motion = stepDoily(motion, n, dt);
    const bp = bodyPose(motion, time);
    onGround = !bp.airborne && last.onGround !== false;
    const cl = cloakLevel(motion.cloak, n.cloakFailure, time);
    const lights = lightFrame(n.lights.pattern, time, 16, n.lights.colors, { ring: motion.ring });
    // (0.11.0) the thrust for the thrusters: given, or the lean (it pushes toward the side it leans to) and the climb;
    // a turn (the heading changing) fires them a little too
    if (dt > 0 && lastYaw !== null) { const dy = ((((n.yaw - lastYaw) % 360) + 540) % 360) - 180; yawRate = n.instant ? 0 : dy / dt / FLIGHT.yawRate; } else if (dt > 0) yawRate = 0;
    lastYaw = n.yaw;
    const air = bp.airborne ? 1 : 0, thrust = n.thrust || { x: bp.lean.x * air, y: Math.max(-1, Math.min(1, (motion.climb || 0) / FLIGHT.climbRate)) * air, z: bp.lean.z * air };
    if (n.inside !== insideNow && (n.inside || last.inside === false)) setInside(n.inside);
    daysNow = n.days;
    const p = { motion, body: bp, time, lights, anyLight: n.lights.pattern !== 'off', cloak: cl, glyphText: n.glyphText, mode: visualMode, thrust, yawRate: Math.max(-1, Math.min(1, yawRate)) * air, cabin: { lights: n.cabinLights, days: n.days } };
    for (const k of built) L[k].pose(p);
    lod.rotation.y = -n.yaw * Math.PI / 180;
    showOverlay();
    Object.assign(view, {
      hover: motion.hover, legs: motion.legs, ramp: motion.ramp, beam: motion.beam, trim: motion.trim, ringSpin: motion.ringSpin, ring: motion.ring,
      cloak: cl.level, cloakFailure: n.cloakFailure, glitch: cl.glitch, entryHeat: motion.heat, disguise: n.disguise, disguiseAmount: motion.disguise,
      lights: { pattern: n.lights.pattern }, lit: lights.map((x) => x.level), litColors: lights.map((x) => x.color), glyphText: n.glyphText, yaw: n.yaw,
      gear: gearPose(motion.legs), iris: motion.iris, cropComb: motion.comb, altitude: motion.altitude, attitude: { pitch: motion.pitch, roll: motion.roll }, thrust: { ...thrust },
      thrusters: L[built[0]].parts.thrusters ? Array.from(L[lodm.current()].parts.thrusters.level) : [], hoverGlow: motion.hover,
      inside: !!(L.high && L.high.interior && L.high.interior.group.visible), cabinLights: n.cabinLights, engineDoor: motion.engineDoor, daysSinceAbduction: n.days, cowAboard: n.cowAboard,
      body: { y: bp.y, lift: bp.lift, tiltX: bp.tiltX, tiltZ: bp.tiltZ, airborne: bp.airborne }, onGround,
      mode: visualMode, level: lodm.stage(), highlights: { walkSpace: visualMode === 'demo' }, walkers: walkers.map((w) => ({ ...w, position: w.position.slice() })), pilot: showPilot,
    });
    return view;
  }
  function setMode(m) { visualMode = normMode(m); update({ ...last, instant: false }, 0); return visualMode; }
  /** A camera matrix (world) for a walker's eyes: the body's transform (hover, tilt), then the eye spot. */
  function eyeMatrix(id, out = new THREE.Matrix4()) {
    const w = findW(id); if (!w) return null;
    const e = eyeOf(w), b = L[built[0]].body; b.updateWorldMatrix(true, false);
    const local = new THREE.Matrix4().compose(new THREE.Vector3(...e.position), new THREE.Quaternion().setFromEuler(new THREE.Euler(e.pitch * Math.PI / 180, -e.yaw * Math.PI / 180, 0, 'YXZ')), new THREE.Vector3(1, 1, 1));
    return out.multiplyMatrices(b.matrixWorld, local);
  }

  setLivery({ pattern, second: second ?? wingPattern, colors, finish });
  lodm.setLevel(level);
  setSurfaceDetail(surfaceDetail);
  update({ instant: true }, 0);
  drawPeople();
  const hi = () => L[built[0]];
  return {
    model: 'doily', wearsLiveries: false, liveryType: null, madeUp: true,
    group: lod, lod, levels: L, builtLevels: built.slice(), groundY: 0, floorY: 0,
    get anchors() { return hi().anchors; },
    update, setLivery, view, setLevel: lodm.setLevel, lodStats: lodm.stats, setMode, setJacks() {}, setSurfaceDetail, get surfaceDetail() { return detailOn; },
    paint: DOILY_PAINT, specs: { diameter: HULL.radius * 2, height: DOME.topY + 0.36, seats: SEATS.length, rampFootZ: rampFootZ(), rampFoot: rampFoot(), rampWidth: RAMP.halfW * 2, irisRadius: IRIS.r, irisY: IRIS.y },
    paintParts: () => paintParts(hi().group),
    get mode() { return visualMode; }, get level() { return lodm.stage(); }, get levelChoice() { return lodm.choice; }, stages: lodm.stages.slice(), lodStages: lodm,
    get livery() { return livery; },
    setRegistration: () => setLivery({ ...livery }),
    setColors: (c = {}) => setLivery({ ...livery, colors: { ...livery.colors, ...c } }),
    setPattern: (x) => setLivery({ ...livery, pattern: x }),
    setSecond: (x) => setLivery({ ...livery, second: x }),
    setWingPattern: (x) => setLivery({ ...livery, second: x }),
    bounds: { length: HULL.radius * 2 + 0.4, span: HULL.radius * 2 + 0.4, height: DOME.topY + 0.36 },
    // ---- crew
    get pilot() { return showPilot; },
    /** The app's own pilot character, if one was passed as `pilot` (it sits at seatMount on the high level). */
    pilotObject: external || externals.high || null,
    /** 0.11.0: the app's character on each built level ({ high, medium, low }, null where the placeholder sits). */
    pilotObjects: { ...externals },
    /** Show or hide the pilot (the placeholder alien, or the app's character) in the pilot seat. */
    setPilot(on) {
      showPilot = on !== false;
      if (!showPilot) walkers = walkers.filter((w) => w.id !== 'pilot');
      else if (!findW('pilot') && !walkers.some((w) => w.seat === 'pilot')) walkers = [seatWalker('pilot', SEATS[0]), ...walkers];
      drawPeople(); update({ ...last, instant: false }, 0); return showPilot;
    },
    /** The pilot seat's mount (hips on the cushion, -z forward). Put your own character here. */
    get seatMount() { return hi().anchors.seatMount; },
    /** Every seat's mount: { pilot, g1, g2, g3, g4 } (Object3Ds on the body, so they hover and tilt with it). */
    get seatMounts() { const a = hi().anchors; return { pilot: a.seatMount, g1: a.seat_g1, g2: a.seat_g2, g3: a.seat_g3, g4: a.seat_g4 }; },
    get crewAnchors() { return this.seatMounts; },
    // ---- the inside (0.12.0)
    /** Build (once) and show the rooms and decor, or hide them (the camera went outside). Returns whether shown. */
    setInside,
    get inside() { return insideNow; },
    /** The built inside of the high level ({ group, parts, setRadio, ... }), or null until the camera first went in. */
    get interior() { return L.high ? L.high.interior : null; },
    /** Where the bovine research stall keeps the cow (an Object3D on the body), or null until the inside is built. */
    get cowStallMount() { return L.high ? L.high.anchors.cowStall || null : null; },
    stallCow,
    radioStations: RADIO_STATIONS,
    /** Show the cabin radio's state on its dial: { on, name, freq, playing } (the demo's radio module calls it). */
    setRadioDisplay(info) { L.high?.interior?.setRadio(info); },
    /** The highest a standing eye can be at (x, z) of the cabin, under the ceiling and the dome (walk cameras). */
    eyeLimit,
    // ---- the walk system
    walkSpace: space,
    seats: () => seatList(space(), walkers),
    get walkers() { return walkers.map((w) => ({ ...w, position: w.position.slice() })); },
    setWalkers(list = []) { walkers = list.map(fromJSON); drawPeople(); return this.walkers; },
    addWalker(id, { position = BOARDING_SPOT, yaw = 0 } = {}) {
      if (findW(id)) return findW(id);
      const y = standAt(space(), position[0], position[2], position[1], walkers, id);
      if (y === null) return null;
      const w = newWalker(id, { position: [position[0], y, position[2]], yaw }); walkers = [...walkers, w]; drawPeople(); return w;
    },
    removeWalker(id) { walkers = walkers.filter((w) => w.id !== id); if (viewer === id) viewer = null; drawPeople(); },
    walk(id, input, dt) { const w = findW(id); return w ? replace(stepWalker(space(), w, input, dt, walkers)) : null; },
    sit(id, seatId = null) { const r = sitDown(space(), walkers, id, seatId); walkers = r.walkers; drawPeople(); return r.seat; },
    stand(id) { const r = standUp(space(), walkers, id); walkers = r.walkers; drawPeople(); return r.stood; },
    setViewer(id) { viewer = id || null; drawPeople(); return viewer; },
    get viewer() { return viewer; },
    eye: (id) => { const w = findW(id); return w ? eyeOf(w) : null; },
    eyeMatrix,
    walker: WALKER,
    /** Guests seated by number (0..4), keeping other walkers. */
    setGuests(k) {
      people = Math.max(0, Math.min(4, Math.round(k) || 0));
      walkers = [...walkers.filter((w) => !/^guest\d+$/.test(w.id)), ...crew(people, false).filter((p) => !walkers.some((w) => w.seat === p.seat && !/^guest\d+$/.test(w.id)))];
      drawPeople(); return people;
    },
    setPassengers(k) { return this.setGuests(k); },
  };
}
