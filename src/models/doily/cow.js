// cow.js - a friendly cartoon cow prop for the tractor beam (made-up fun for the specimen-selection and boarding
// courses): she floats up gently, has a look round with a smile, and is set back down where she was. Nothing harmful
// is implied; the return-protocol course is about putting guests back exactly where they came from.
//
//   const cow = buildCow();  scene.add(cow.group);      // hooves on y = 0, facing -z
//   cow.setFloat(0.6, t);                               // 0 standing .. 1 floating (legs dangle, a slow turn)
//
// 0.11.0: the beam takes her all the way in. stepCowIntake() is the timeline (pure): the belly iris opens, she rises
// through it and is aboard (in 0.12.0 she appears in the bovine research stall), the iris shuts; the next time the beam
// comes on she goes back out the same way and is set down where she was.
import * as THREE from 'three';

export const COW = { length: 2.1, height: 1.45, width: 0.9 };
/** The intake's pace: m/s up and down, seconds for the iris to open before she moves. */
export const COW_INTAKE = { speed: 0.9, irisTime: 0.95, phases: ['ground', 'rising', 'aboard', 'lowering'] };
export const restCowIntake = () => ({ phase: 'ground', y: 0, t: 0, beamWas: false, hold: false });
/**
 * One step of the intake. io = { beam, airborne, irisY (world height of the iris, where she goes in), under (she is
 * under the saucer) }. Returns { phase, y (hooves over the ground), t, beamWas, iris (0 shut / 1 open: pass to the
 * saucer's update), inside (true once she is wholly above the iris: hide her outside), float (0..1 for setFloat) }.
 */
export function stepCowIntake(st = restCowIntake(), { beam = false, airborne = false, irisY = 4.2, under = true } = {}, dt = 0) {
  const s = { ...restCowIntake(), ...st }, top = irisY + 0.12, v = COW_INTAKE.speed * dt, edge = beam && !s.beamWas;
  s.t += dt;
  const to = (ph) => { s.phase = ph; s.t = 0; };
  if (!beam) s.hold = false;   // (set back down, she stays down until the beam goes off and on again)
  if (s.phase === 'ground') { if (beam && airborne && under && !s.hold) to('rising'); }
  else if (s.phase === 'rising') {
    if (!beam || !airborne) to('lowering');
    else if (s.t > COW_INTAKE.irisTime) { s.y = Math.min(top, s.y + v); if (s.y >= top - 1e-9) to('aboard'); }
  } else if (s.phase === 'aboard') { if (edge && airborne) to('lowering'); }
  else if (s.phase === 'lowering') {
    if (s.t > COW_INTAKE.irisTime || s.y < irisY - COW.height - 0.05) { s.y = Math.max(0, s.y - v); if (s.y <= 0) { to('ground'); s.hold = beam; } }
  }
  s.beamWas = beam;
  const near = s.y + COW.height > irisY - 0.25;   // the iris is open while she is near it or passing through
  s.iris = (s.phase === 'rising' || s.phase === 'lowering') && (near || s.t <= COW_INTAKE.irisTime || s.phase === 'rising') ? 1 : 0;
  s.inside = s.phase === 'aboard' || (s.y >= irisY - 0.02 && s.phase !== 'ground');
  s.float = Math.min(1, s.y / 0.4);
  return s;
}   // a cartoon cow, a little shorter than a real one (about 1.4 m at the shoulder)

export function buildCow({ segments = 16 } = {}) {
  const group = new THREE.Group(); group.name = 'cow';
  const body = new THREE.Group(); body.name = 'cow-body'; group.add(body);
  const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, metalness: 0, ...extra });
  const M = { hide: std(0xf6f3ee), spot: std(0x2b2b30), pink: std(0xf3a6b4, { roughness: 0.55 }), hoof: std(0x3a302a), horn: std(0xefe2c2, { roughness: 0.45 }),
    eye: std(0x15151a, { roughness: 0.2 }), shine: new THREE.MeshBasicMaterial({ color: 0xffffff }), bell: std(0xe8b93c, { metalness: 0.9, roughness: 0.3 }), collar: std(0xc0392b) };
  const s = segments, add = (geo, mat, name, parent = body) => { const m = new THREE.Mesh(geo, mat); m.name = name; parent.add(m); return m; };
  // body: a soft rounded barrel
  const torso = add(new THREE.CapsuleGeometry(0.42, 1.05, 6, s), M.hide, 'cow-torso'); torso.rotation.x = Math.PI / 2; torso.position.set(0, 1.0, 0.05); torso.scale.set(1.05, 1, 0.92);
  // spots: flattened dark lenses sitting on the hide
  for (const [x, y, z, r, rx, ry] of [[0.4, 1.12, -0.25, 0.2, 0, 1.4], [-0.41, 1.05, 0.3, 0.24, 0, -1.4], [0.34, 0.95, 0.45, 0.15, 0, 1.2], [-0.2, 1.4, -0.05, 0.18, 1.5, 0], [0.05, 1.36, 0.55, 0.14, 1.4, 0]]) {
    const sp = add(new THREE.SphereGeometry(r, s, s >> 1), M.spot, 'cow-spot'); sp.scale.set(1, 1, 0.22); sp.position.set(x, y, z); sp.rotation.set(rx, ry, 0);
  }
  // legs with dark hooves
  const legs = [];
  for (const [x, z] of [[-0.24, -0.5], [0.24, -0.5], [-0.24, 0.55], [0.24, 0.55]]) {
    const hip = new THREE.Group(); hip.name = 'cow-leg'; hip.position.set(x, 0.78, z); body.add(hip);
    add(new THREE.CylinderGeometry(0.1, 0.09, 0.66, s >> 1), M.hide, 'cow-leg-upper', hip).position.y = -0.33;
    add(new THREE.CylinderGeometry(0.1, 0.11, 0.13, s >> 1), M.hoof, 'cow-hoof', hip).position.y = -0.715;
    legs.push(hip);
  }
  // a small pink udder
  add(new THREE.SphereGeometry(0.15, s, s >> 1), M.pink, 'cow-udder').position.set(0, 0.62, 0.38);
  // tail with a tuft
  const tail = new THREE.Group(); tail.position.set(0, 1.25, 0.72); body.add(tail);
  const tl = add(new THREE.CylinderGeometry(0.025, 0.02, 0.6, 6), M.hide, 'cow-tail', tail); tl.position.set(0, -0.28, 0.06); tl.rotation.x = 0.25;
  add(new THREE.SphereGeometry(0.07, 8, 6), M.spot, 'cow-tuft', tail).position.set(0, -0.6, 0.13);
  // head: big friendly eyes, a pink muzzle with nostrils, little horns and ears, a collar with a bell
  const head = new THREE.Group(); head.name = 'cow-head'; head.position.set(0, 1.32, -0.78); body.add(head);
  add(new THREE.SphereGeometry(0.3, s, s >> 1), M.hide, 'cow-skull', head).scale.set(1, 1.0, 1.1);
  const muzzle = add(new THREE.SphereGeometry(0.22, s, s >> 1), M.pink, 'cow-muzzle', head); muzzle.position.set(0, -0.12, -0.26); muzzle.scale.set(1.15, 0.8, 0.8);
  for (const x of [-0.08, 0.08]) { const n = add(new THREE.SphereGeometry(0.035, 8, 6), M.spot, 'cow-nostril', head); n.position.set(x, -0.1, -0.43); n.scale.set(1, 0.7, 0.5); }
  const smile = add(new THREE.TorusGeometry(0.08, 0.012, 6, 12, Math.PI), M.spot, 'cow-smile', head); smile.position.set(0, -0.2, -0.42); smile.rotation.set(0, 0, Math.PI);
  for (const x of [-0.13, 0.13]) {
    const e = add(new THREE.SphereGeometry(0.075, 12, 8), M.eye, 'cow-eye', head); e.position.set(x, 0.07, -0.25); e.scale.set(1, 1.2, 0.7);
    add(new THREE.SphereGeometry(0.022, 8, 6), M.shine, 'cow-eye-shine', head).position.set(x + 0.025, 0.11, -0.3);
    const horn = add(new THREE.ConeGeometry(0.04, 0.16, 8), M.horn, 'cow-horn', head); horn.position.set(x * 1.4, 0.3, 0); horn.rotation.z = -Math.sign(x) * 0.5;
    const ear = add(new THREE.SphereGeometry(0.1, 10, 6), M.hide, 'cow-ear', head); ear.position.set(x * 2.4, 0.12, 0.05); ear.scale.set(1.3, 0.55, 0.7); ear.rotation.z = -Math.sign(x) * 0.4;
  }
  const collar = add(new THREE.TorusGeometry(0.24, 0.035, 6, 20), M.collar, 'cow-collar'); collar.position.set(0, 1.12, -0.6); collar.rotation.x = Math.PI / 2 - 0.5;
  add(new THREE.SphereGeometry(0.075, 12, 8), M.bell, 'cow-bell').position.set(0, 0.9, -0.73);

  let float = 0;
  /** 0 standing .. 1 floating at time t (s): legs dangle a little, the head looks round, a slow turn, a gentle sway. */
  function setFloat(f, t = 0) {
    float = Math.max(0, Math.min(1, f));
    legs.forEach((l, i) => { l.rotation.x = float * 0.25 * Math.sin(t * 1.6 + i * 1.3); l.rotation.z = float * (i % 2 ? -0.12 : 0.12); });
    head.rotation.y = float * 0.5 * Math.sin(t * 0.7); head.rotation.x = -float * 0.15;
    tail.rotation.z = 0.3 * Math.sin(t * 2.1) * (0.3 + float);
    body.rotation.y = float * t * 0.35;           // a slow, calm turn so she can enjoy the view
    body.rotation.z = float * 0.06 * Math.sin(t * 0.9);
    return float;
  }
  setFloat(0);
  return { group, body, materials: M, setFloat, get float() { return float; }, size: { ...COW } };
}
