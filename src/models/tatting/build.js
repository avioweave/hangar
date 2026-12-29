// build.js - builds Tatting at one level of detail (TATTING_DETAIL) for one variant:
//   trike       the three-wheel cart (foot-steered nose wheel, mast, front strut, seat, tank, pusher engine) hung
//               under the flexwing, a seated pilot with his hands on the control bar and his feet on the foot bar
//   hangglider  the same wing alone, its control frame, and a pilot in a zip harness hanging from the hang strap:
//               prone in flight, upright and running on the ground (the foot-launch cycle, common/ultralight)
//   cart        the trike without its wing (a ground vehicle)
//   ppc         (0.8.5) the cart under a ram-air parachute (a powered parachute): risers on a T bar over the mast,
//               steering lines down through pulleys to two foot steering bars, the propeller always caged
// Every cart variant has the optional propeller cage (`propCage`, setPropCage). 0.8.5 detail: a fiberglass pod round
// the pilot's legs, wheel spats, coil-over shocks on the axle braces, padded seat and harness, a molded tank with cap
// and fuel line, an instrument pod, battens and joint collars on the wing, and the surface layer (surface-detail.js).
// Returns { group, anchors, lamps, groundY, pose(p), setLivery(livery, textures), materials, parts }.
import * as THREE from 'three';
import { mergeStill, mergeGeometries } from '../needle/lod.js';
import { loft } from '../needle/shape.js';
import { glowSprite, dimColor } from '../needle/textures.js';
import { WING, WHEEL, CART, ENGINE, AFRAME, PILOT, HG, sailPoint, chordAt, leZ, mastAt, lerp, clamp } from './shape.js';
import { setLimb, placeBetween, kneeFor, groundAnkle } from '../../common/ultralight/rig.js';
import { buildPowerplant } from '../../common/ultralight/powerplant.js';
import { buildRamAir } from '../../common/ultralight/ram-air.js';
import { applySurfaceLayer } from '../../common/surface-detail.js';
import { PPC, PPC_HANG, STEER_BAR, PULLEY_LOW, brakesFor, pedalAt } from './ppc.js';
import { tattingDetailMaps, TATTING_FINISH, CLOTH, BATTENS } from './surface-detail.js';

const DEG = Math.PI / 180;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const ARM = [0.31, 0.33];   // upper arm, forearm to the middle of the hand (m)
const smooth = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };

export const TATTING_DETAIL = {
  high: { name: 'high', spanSteps: 24, loopN: 40, tube: 12, seg: 12, wheel: [24, 10], lens: [10, 6], merge: false, ppc: { spanPerCell: 3, loopN: 32, bulge: 1, attachEvery: 2, cascade: 3, brakesEvery: 3 }, cage: { tube: 72, struts: 8, net: [0.3, 0.5, 0.7], radials: 24 } },
  medium: { name: 'medium', spanSteps: 10, loopN: 16, tube: 8, seg: 7, wheel: [14, 6], lens: [6, 4], merge: true, ppc: { spanPerCell: 1, loopN: 14, bulge: 1, attachEvery: 4, cascade: 3, brakesEvery: 6 }, cage: { tube: 32, struts: 8, net: [0.5], radials: 12 } },
  low: { name: 'low', spanSteps: 3, loopN: 8, tube: 4, seg: 4, wheel: [8, 4], lens: [4, 3], merge: true, simple: true, ppc: { spanPerCell: 0.25, loopN: 8, bulge: 0, attachEvery: 10, cascade: 1, brakesEvery: 11 }, cage: { tube: 14, struts: 4, net: [], radials: 0 } },
};
/** A box with rounded edges (padding, molded plastic); keeps BoxGeometry's parameters. */
export function roundedBox(w, h, d, r, seg = 3) {
  const g = new THREE.BoxGeometry(w, h, d, seg, seg, seg), p = g.attributes.position, hx = w / 2 - r, hy = h / 2 - r, hz = d / 2 - r;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), c = V(clamp(x, -hx, hx), clamp(y, -hy, hy), clamp(z, -hz, hz)), n = V(x, y, z).sub(c);
    if (n.lengthSq() > 1e-12) { n.setLength(r); p.setXYZ(i, c.x + n.x, c.y + n.y, c.z + n.z); }
  }
  g.computeVertexNormals(); return g;
}
/** A tube along points (webbing, fuel line, springs). */
const merged = (geos) => { const g = mergeGeometries(geos.map((x) => (x.index ? x.toNonIndexed() : x))); g.computeVertexNormals(); return g; };
const tubeAlong = (pts, r, sides, steps) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), steps, r, sides, false);
/** The propeller cage (cart variants): the hoop 8 cm outside the tips in the prop plane, a rear ring 16 cm behind with
 *  the net, struts between them, four struts forward to the mast and the axle braces. Cart frame. */
export const CAGE = { R: ENGINE.propR + 0.08, z: ENGINE.propZ - 0.02, back: 0.16, r: 0.016 };

/** The sail picture's (u, v) -> chord fraction x and surface, the same loop as Bobbin's canopy. */
export const loopAt = (v) => (v < 0.5 ? { x: (1 + Math.cos(Math.PI * 2 * v)) / 2, upper: true } : { x: (1 - Math.cos(Math.PI * (2 * v - 1))) / 2, upper: false });

export function buildTattingLevel(D, variant = 'trike', { detailShared = null, propCage = variant === 'ppc' } = {}) {
  const trike = variant !== 'hangglider', ppc = variant === 'ppc', winged = variant === 'trike' || variant === 'hangglider', kind = trike ? 'trike' : 'hangglider';
  const group = new THREE.Group(); group.name = `tatting-${variant}-${D.name}`;
  const rig = new THREE.Group(); rig.name = 'rig'; group.add(rig);   // everything that banks
  const anchors = {}, LAMP = {}, structure = [];
  const anchor = (name, x, y, z, parent = rig) => { const o = new THREE.Object3D(); o.name = name; o.position.set(x, y, z); parent.add(o); anchors[name] = o; return o; };
  const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.05, ...extra });
  const mesh = (geo, mat, parent = rig, name = '') => { const m = new THREE.Mesh(geo, mat); m.name = name; parent.add(m); return m; };
  const role = (m, r) => { m.userData.role = r; return m; };
  const M = {
    sail: role(std(0xffffff, { roughness: 0.5 }), 'base'),
    helmet: role(std(0xffffff, { roughness: 0.3 }), 'base'),
    seat: role(std(0xffffff, { roughness: 0.75 }), 'stripe'),
    harness: role(std(0xffffff, { roughness: 0.7 }), 'stripe'),
    frame: role(std(0xffffff, { roughness: 0.35, metalness: 0.35 }), 'accent'),
    hub: role(std(0xffffff, { roughness: 0.35, metalness: 0.3 }), 'accent'),
    tube: std(0xb9bfc6, { roughness: 0.3, metalness: 0.6 }),       // the wing's aluminum tubes
    tire: std(0x1c1d20, { roughness: 0.9 }), suit: std(0x37404c, { roughness: 0.8 }), skin: std(0xc99a7a, { roughness: 0.7 }),
    dark: std(0x202327, { roughness: 0.7 }), metal: std(0xb4bac1, { roughness: 0.3, metalness: 0.5 }),
    engine: std(0x2b2e33, { roughness: 0.5, metalness: 0.4 }), visor: std(0x1b2a3a, { roughness: 0.1, metalness: 0.3 }),
    tank: std(0xe9ecef, { roughness: 0.4, transparent: true, opacity: 0.85 }), blade: std(0x2a2c30, { roughness: 0.5, transparent: true }),
    // 0.8.5: fiberglass pod and spats (accent), webbing, the battens, steel fittings, the cage, the parachute
    pod: role(std(0xffffff, { roughness: 0.2 }), 'accent'), webbing: std(0x24272b, { roughness: 0.8 }), batten: std(0x3a3e44, { roughness: 0.5 }),
    steel: std(0xc4c8cc, { roughness: 0.3, metalness: 0.9 }), cage: role(std(0xffffff, { roughness: 0.35, metalness: 0.35 }), 'accent'),
    canopy: role(std(0xffffff, { roughness: 0.55, side: THREE.DoubleSide }), 'base'), gauge: std(0x101215, { roughness: 0.15 }),
  };
  M.canopy.userData.cloth = CLOTH;
  const tubeR = (a, b, r, mat, name, parent = rig, sides = D.tube) => {
    const m = mesh(new THREE.CylinderGeometry(r, r, 1, sides), mat, parent, name); placeBetween(m, a, b);
    structure.push({ kind: 'segment', name, a: a.clone(), b: b.clone(), r, parent }); return m;
  };

  // ---- the wing (wing frame: origin at the hang point), pitched and rolled about the hang point
  const wing = new THREE.Group(); wing.name = 'wing'; wing.position.set(0, trike ? CART.hang.y : HG.hang, 0); rig.add(wing);
  const wingParts = [];
  let sailMesh = null, wires = null, wireGeo = null;
  const A = AFRAME[kind];
  if (winged) {
    // the sail: a closed surface over span s (-1 .. 1) and the airfoil loop v (0 .. 1), capped at the tips
    const n = D.spanSteps, ss = [];
    for (let i = -n; i <= n; i++) ss.push(Math.sign(i) * (Math.abs(i) / n) ** 0.9);
    const N = D.loopN, vs = Array.from({ length: N + 1 }, (_, j) => j / N);
    const pos = [], uv = [], idx = [];
    for (const s of ss) for (const v of vs) { const L = loopAt(v), p = sailPoint(s, L.x, L.upper); pos.push(p.x, p.y, p.z); uv.push((s + 1) / 2, v); }
    for (let i = 0; i < ss.length - 1; i++) for (let j = 0; j < N; j++) { const a = i * (N + 1) + j, b = a + 1, c = a + N + 1, d = c + 1; idx.push(a, c, b, b, c, d); }   // (outward)
    for (const [i, flip] of [[0, true], [ss.length - 1, false]]) {   // tip caps (fans from the section's middle)
      const base = pos.length / 3, mid = sailPoint(ss[i], 0.35, true).add(sailPoint(ss[i], 0.35, false)).multiplyScalar(0.5);
      for (let j = 0; j <= N; j++) { const k = (i * (N + 1) + j) * 3; pos.push(pos[k], pos[k + 1], pos[k + 2]); uv.push(uv[(i * (N + 1) + j) * 2], vs[j]); }
      pos.push(mid.x, mid.y, mid.z); uv.push((ss[i] + 1) / 2, 0.25);
      for (let j = 0; j < N; j++) flip ? idx.push(base + N + 1, base + j, base + j + 1) : idx.push(base + N + 1, base + j + 1, base + j);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    sailMesh = mesh(g, M.sail, wing, 'sail'); sailMesh.userData.keep = true; wingParts.push(sailMesh);
    // the keel tube under the sail (nose to past the trailing edge) and the hang bracket down to the hang point
    const keelA = V(0, WING.keelY, WING.nose + 0.02), keelB = V(0, WING.keelY, WING.nose + WING.rootChord + WING.keelBack);
    tubeR(keelA, keelB, 0.03, M.tube, 'keel', wing);
    tubeR(V(0, 0, 0), V(0, WING.keelY, 0), 0.025, M.metal, 'hang-bracket', wing);
    // the control frame: two uprights from the apex on the keel down to the base bar
    for (const side of [-1, 1]) tubeR(A.apex, V(side * A.corner.x, A.corner.y, A.corner.z), 0.022, M.tube, 'upright', wing);
    tubeR(V(-A.corner.x - 0.02, A.corner.y, A.corner.z), V(A.corner.x + 0.02, A.corner.y, A.corner.z), 0.02, M.tube, 'base-bar', wing);
    if (!D.simple) for (const side of [-1, 1]) {   // grips (the pilot's hands) on the base bar
      const gr = mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.16, D.tube), M.dark, wing, 'grip'); gr.rotation.z = Math.PI / 2; gr.position.set(side * A.grip, A.corner.y, A.corner.z); gr.userData.keep = true;
    }
    // flying wires: each corner to the nose, the keel's tail and the leading edge at the crossbar junction
    const corners = [-1, 1].map((sd) => V(sd * A.corner.x, A.corner.y, A.corner.z)), w = [];
    for (const [k, c] of corners.entries()) {
      const sd = k ? 1 : -1;
      for (const to of [keelA.clone().add(V(0, -0.03, 0.02)), keelB.clone().add(V(0, -0.03, -0.02)), sailPoint(sd * 0.55, 0.05, false)]) w.push(c, to);
    }
    if (!trike) w.push(V(0, 0, 0), V(0, 0, 0));   // (the hang strap, rewritten every pose)
    wireGeo = new THREE.BufferGeometry(); wireGeo.setFromPoints(w);
    wires = new THREE.LineSegments(wireGeo, new THREE.LineBasicMaterial({ color: 0x8c939b })); wires.name = 'wires'; wing.add(wires);
    if (!D.simple) {
      // battens in their pockets on the upper surface (2 cm wide strips, 4 mm proud), from the leading-edge pocket aft
      const bp = [], bi = [], steps = D.name === 'high' ? 14 : 6;
      for (const s of BATTENS) for (let k = 0; k <= steps; k++) {
        const x = lerp(0.08, 0.92, k / steps), p = sailPoint(s, x, true), q = sailPoint(s + 0.01, x, true), side = q.sub(p).setLength(0.01), up = 0.004;
        bp.push(p.x - side.x, p.y + up, p.z - side.z, p.x + side.x, p.y + up, p.z + side.z);
        if (k) { const o = bp.length / 3 - 4; bi.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); }
      }
      const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3)); bg.setIndex(bi); bg.computeVertexNormals();
      mesh(bg, M.batten, wing, 'battens').userData.keep = true;
      // joint collars: the apex bracket, the control frame's corners, the hang bracket on the keel
      const joint = (at, r) => new THREE.SphereGeometry(r, D.tube, D.tube / 2 | 0).translate(at.x, at.y, at.z);
      mesh(merged([joint(A.apex, 0.034), joint(V(0, WING.keelY, 0), 0.04), ...[-1, 1].map((sd) => joint(V(sd * A.corner.x, A.corner.y, A.corner.z), 0.03))]), M.steel, wing, 'joints');
    }
  }

  // ---- the cart (trike and cart)
  const steer = new THREE.Group(); steer.name = 'nose-steering'; steer.position.copy(CART.head); rig.add(steer);
  let prop = null, pp = null;
  const wheels = [], steerBars = {};
  let cageGroup = null, cageParts = [], ram = null;
  const wheel = (parent, at, name) => {
    const t = new THREE.TorusGeometry(WHEEL.r - 0.055, 0.055, D.wheel[1], D.wheel[0]); t.rotateY(Math.PI / 2); t.translate(at.x, at.y, at.z);
    mesh(t, M.tire, parent, name + '-tire');
    const h = new THREE.CylinderGeometry(0.075, 0.075, WHEEL.width * 0.85, D.wheel[0] / 2 | 0); h.rotateZ(Math.PI / 2); h.translate(at.x, at.y, at.z);
    mesh(h, M.hub, parent, name + '-hub');
    wheels.push({ name, at: at.clone(), parent });
  };
  if (trike) {
    const K = CART.keel;
    tubeR(V(0, K.y, K.z0 - 0.02), V(0, K.y, K.z1), 0.035, M.frame, 'base-tube');
    // nose: the steering head, the fork down to the nose wheel, the foot bar on top (all turn with the feet)
    tubeR(V(0, K.y, K.z0), V(0, CART.head.y - 0.02, CART.head.z), 0.03, M.frame, 'steering-head');
    const ax = CART.nose.clone().sub(CART.head);
    for (const x of [-0.075, 0.075]) tubeR(V(x, -0.02, 0), V(x, ax.y, ax.z), 0.014, M.metal, 'fork', steer);
    tubeR(V(-0.085, ax.y, ax.z), V(0.085, ax.y, ax.z), 0.012, M.metal, 'nose-axle', steer);
    tubeR(V(-0.09, -0.02, 0), V(0.09, -0.02, 0), 0.016, M.metal, 'fork-crown', steer);
    wheel(steer, ax, 'nose-wheel');
    if (!ppc) {
      tubeR(V(-0.3, 0.02, 0), V(0.3, 0.02, 0), 0.018, M.frame, 'foot-bar', steer);
      tubeR(V(0, -0.03, 0), V(0, 0.03, 0), 0.03, M.frame, 'foot-bar-mount', steer);
    } else {
      // powered parachute: the nose wheel is fixed; two foot steering bars pivot on a cross tube over the base tube
      const P0 = STEER_BAR.pivot;
      tubeR(V(-STEER_BAR.x - 0.06, P0.y, P0.z), V(STEER_BAR.x + 0.06, P0.y, P0.z), 0.016, M.frame, 'steer-bar-pivot');
      for (const side of [-1, 1]) {
        const g = new THREE.Group(); g.name = 'steer-bar'; g.position.set(side * STEER_BAR.x, P0.y, P0.z); rig.add(g); steerBars[side] = g;
        tubeR(V(0, 0, 0), V(0, STEER_BAR.len, 0), 0.014, M.frame, 'steer-bar-tube', g);
        tubeR(V(-0.06, STEER_BAR.len, 0), V(0.06, STEER_BAR.len, 0), 0.016, M.dark, 'pedal', g);
      }
    }
    if (!D.simple) {   // the nose wheel's spat
      const sp = new THREE.SphereGeometry(1, D.wheel[0], D.wheel[1], 0, Math.PI * 2, 0, Math.PI * 0.6); sp.scale(0.09, 0.23, 0.29); sp.translate(ax.x, ax.y, ax.z);
      mesh(sp, M.pod, steer, 'spat');
    }
    // main wheels on sprung axle legs, braced up to the mast
    const mb = mastAt(0.78), spats = [], shocks = [], springs = [];
    for (const side of [-1, 1]) {
      const at = V(side * CART.main.x, WHEEL.r, CART.main.z);
      tubeR(V(side * 0.02, K.y, CART.main.z), V(side * (CART.main.x - 0.08), WHEEL.r + 0.01, CART.main.z), 0.022, M.frame, 'axle-leg');
      tubeR(V(side * (CART.main.x - 0.08), WHEEL.r + 0.01, CART.main.z), V(side * (CART.main.x + 0.02), WHEEL.r, CART.main.z), 0.016, M.metal, 'axle');
      tubeR(V(side * (CART.main.x - 0.08), WHEEL.r + 0.01, CART.main.z), V(side * 0.02, mb.y, mb.z), 0.016, M.frame, 'axle-brace');
      wheel(rig, at, side < 0 ? 'left-wheel' : 'right-wheel');
      if (!D.simple) {
        // the main wheel's spat, and a coil-over shock on the lower axle brace (the brace telescopes)
        const sp = new THREE.SphereGeometry(1, D.wheel[0], D.wheel[1], 0, Math.PI * 2, 0, Math.PI * 0.6); sp.scale(0.09, 0.24, 0.3); sp.translate(at.x, at.y, at.z);
        spats.push(sp);
        const a = V(side * (CART.main.x - 0.08), WHEEL.r + 0.01, CART.main.z), b = V(side * 0.02, mb.y, mb.z), s0 = a.clone().lerp(b, 0.12), s1 = a.clone().lerp(b, 0.46);
        const body = new THREE.CylinderGeometry(0.024, 0.024, 1, D.tube); { const m = new THREE.Mesh(body); placeBetween(m, s0, s1); m.updateMatrix(); body.applyMatrix4(m.matrix); } shocks.push(body);
        if (D.name === 'high') {
          const ax2 = s1.clone().sub(s0), n = ax2.clone().normalize(), u = new THREE.Vector3(0, 0, 1).cross(n).normalize(), w = n.clone().cross(u), turns = 7, pts = [];
          for (let k = 0; k <= turns * 10; k++) { const t = k / (turns * 10), a2 = t * turns * Math.PI * 2; pts.push(s0.clone().addScaledVector(ax2, t).addScaledVector(u, Math.cos(a2) * 0.036).addScaledVector(w, Math.sin(a2) * 0.036)); }
          springs.push(tubeAlong(pts, 0.006, 4, turns * 10));
        }
      }
    }
    if (spats.length) mesh(merged(spats), M.pod, rig, 'spat');
    if (shocks.length) mesh(merged(shocks), M.engine, rig, 'shock-body');
    if (springs.length) mesh(merged(springs), M.steel, rig, 'shock-spring');
    // mast up to the hang point and the front strut from the nose of the keel to the mast top
    if (!ppc) {
      tubeR(CART.mastBase, CART.hang, 0.035, M.frame, 'mast');
      tubeR(CART.strutBase, CART.hang.clone().add(V(0, -0.05, -0.01)), 0.025, M.frame, 'front-strut');
    } else {
      // powered parachute: a shorter mast with a T bar; the risers clip to steel loops at its ends, the steering lines
      // run through a pulley beside each and down to a second pulley low on the frame, then forward to the foot bars
      const top = mastAt(PPC_HANG.y + 0.04), tb = mastAt(PPC_HANG.y);
      tubeR(CART.mastBase, top, 0.035, M.frame, 'mast');
      tubeR(CART.strutBase, tb.clone().add(V(0, -0.02, -0.03)), 0.025, M.frame, 'front-strut');
      tubeR(V(-PPC_HANG.x - 0.03, tb.y, tb.z), V(PPC_HANG.x + 0.03, tb.y, tb.z), 0.025, M.frame, 't-bar');
      for (const side of [-1, 1]) {
        const loop = new THREE.TorusGeometry(0.03, 0.006, 6, D.simple ? 6 : 12); loop.translate(side * PPC_HANG.x, tb.y + 0.045, tb.z);
        mesh(loop, M.steel, rig, 'riser-loop');
        // the risers: webbing from the loop up to where the lines begin (front: A and B lines; rear: C, D and the pulley)
        const T2 = PPC.riserTops(side), foot = V(side * PPC_HANG.x, tb.y + 0.07, tb.z);
        tubeR(foot, T2.a, 0.011, M.webbing, 'riser'); tubeR(foot, T2.r, 0.011, M.webbing, 'riser');
        const low = PULLEY_LOW.clone().multiply(V(side, 1, 1));
        tubeR(V(side * 0.03, CART.keel.y, low.z), low.clone().add(V(-side * 0.02, -0.02, 0)), 0.014, M.frame, 'pulley-arm');
        if (!D.simple) for (const p of [low, PPC.riserTops(side).r.clone().add(V(0, -0.05, 0.03))]) { const g = new THREE.CylinderGeometry(0.02, 0.02, 0.012, 10); g.rotateZ(Math.PI / 2); g.translate(p.x, p.y, p.z); mesh(g, M.steel, rig, 'pulley'); }
      }
    }
    // seat and its back, reclined further than the pilot's torso; the fuel tank behind it
    const S = CART.seat;
    const pan = mesh(D.simple ? new THREE.BoxGeometry(S.w, 0.06, S.d) : roundedBox(S.w, 0.07, S.d, 0.03, 3), M.seat, rig, 'seat'); pan.position.set(0, S.y, S.z);
    tubeR(V(0, K.y, S.z), V(0, S.y - 0.03, S.z), 0.02, M.frame, 'seat-post');
    const bh = 0.62, ba = CART.backDeg * DEG, bot = V(0, S.y + 0.01, S.z + S.d / 2 + 0.02);
    const back = mesh(D.simple ? new THREE.BoxGeometry(S.w, bh, 0.06) : roundedBox(S.w, bh, 0.06, 0.025, 3), M.seat, rig, 'seat-back'); back.position.copy(bot).add(V(0, Math.cos(ba) * bh / 2, Math.sin(ba) * bh / 2)); back.rotation.x = ba; back.userData.keep = true;
    { const mb = mastAt(1.0); tubeR(bot.clone().add(V(0, Math.cos(ba) * bh * 0.8, Math.sin(ba) * bh * 0.8 + 0.03)), V(0, 1.0, mb.z - 0.03), 0.014, M.frame, 'seat-back-stay'); }
    const T = CART.tank, tank = mesh(D.simple ? new THREE.BoxGeometry(...T.size) : roundedBox(...T.size, 0.05, 4), M.tank, rig, 'fuel-tank'); tank.position.set(...T.at);
    tubeR(V(0, K.y, T.at[2]), V(0, T.at[1] - T.size[1] / 2, T.at[2]), 0.015, M.frame, 'tank-mount');
    if (!D.simple) {
      // molded HDPE: a screw cap with a vent on top, the fuel line from the bottom up to the carburetor
      const cap = new THREE.CylinderGeometry(0.03, 0.03, 0.024, 12); cap.translate(0.08, T.at[1] + T.size[1] / 2 + 0.008, T.at[2] - 0.02); mesh(cap, M.dark, rig, 'fuel-cap');
      mesh(tubeAlong([V(0.12, T.at[1] - 0.1, T.at[2] + T.size[2] / 2 - 0.01), V(0.15, T.at[1] - 0.06, T.at[2] + 0.12), V(0.17, ENGINE.at.y - 0.22, ENGINE.at.z - ENGINE.size[2] / 2 - 0.02), V(0.17, ENGINE.at.y - 0.12, ENGINE.at.z - ENGINE.size[2] / 2 + 0.01)], 0.005, 5, 16), M.dark, rig, 'fuel-line');
      // the pod: an open fiberglass tub from the nose round the foot bar and the pilot's legs to the seat
      const zN = -1.62, zB = -0.42, rows = D.name === 'high' ? 14 : 7, cols = D.name === 'high' ? 16 : 8, pp = [], pi = [];
      for (let i = 0; i <= rows; i++) {
        const t = i / rows, z = lerp(zN, zB, t), f = Math.sqrt(1 - (1 - t) ** 3), w = 0.38 * f + 0.004, h = 0.3 * f + 0.02, yc = lerp(0.6, 0.66, t);
        for (let j = 0; j <= cols; j++) { const a = Math.PI + Math.PI * j / cols; pp.push(Math.cos(a) * w, yc + Math.sin(a) * h, z); }
      }
      for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { const a = i * (cols + 1) + j, b = a + 1, c = a + cols + 1, d = c + 1; pi.push(a, b, c, b, d, c); }
      const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3)); pg.setIndex(pi); pg.computeVertexNormals();
      M.pod.side = THREE.DoubleSide; mesh(pg, M.pod, rig, 'pod');
      // the instrument pod on the front strut, facing the pilot: two round gauges
      const strutAt = (y) => CART.strutBase.clone().lerp(ppc ? mastAt(PPC_HANG.y) : CART.hang, (y - CART.strutBase.y) / ((ppc ? PPC_HANG.y : CART.hang.y) - CART.strutBase.y));
      const ia = strutAt(0.95), ip = mesh(roundedBox(0.2, 0.11, 0.06, 0.02, 2), M.dark, rig, 'instrument-pod'); ip.position.copy(ia).add(V(0, 0, 0.05)); ip.rotation.x = -0.35; ip.userData.keep = true;
      mesh(merged([-0.05, 0.05].map((x) => new THREE.CylinderGeometry(0.036, 0.036, 0.012, D.name === 'high' ? 16 : 8).rotateX(Math.PI / 2).translate(x, 0, 0.031))), M.gauge, ip, 'gauge');
    }
    // the pusher engine (common/ultralight/powerplant.js, trike engine) on two mounts from the mast
    const C = V(0, ENGINE.at.y, ENGINE.propZ);
    pp = buildPowerplant({ parent: rig, mesh, M, D: { ...D, cage: { tube: 0, spokes: 0, rings: [] } }, C, propR: ENGINE.propR, backpack: false, engine: 'trike', engineAt: ENGINE.at, engineSize: ENGINE.size });
    prop = pp.prop;
    for (const y of [ENGINE.at.y - 0.12, ENGINE.at.y + 0.08]) { const m = mastAt(y); tubeR(V(0, y, m.z + 0.02), V(0, y, ENGINE.at.z - ENGINE.size[2] / 2 + 0.01), 0.018, M.metal, 'engine-mount'); }
    // the propeller cage (0.8.5): optional on the trike and cart, always on the powered parachute
    cageGroup = new THREE.Group(); cageGroup.name = 'prop-cage'; rig.add(cageGroup); cageGroup.visible = !!propCage;
    const Cy = ENGINE.at.y, ZP = CAGE.z, ZR = CAGE.z + CAGE.back, CR = CAGE.R, Q = D.cage;
    const cageRod = (a, b, r, name, mat = M.cage) => { const m = mesh(new THREE.CylinderGeometry(r, r, 1, Math.max(4, D.tube / 2 | 0)), mat, cageGroup, name); placeBetween(m, a, b); cageParts.push({ kind: 'segment', name, a: a.clone(), b: b.clone(), r }); };
    const cageRing = (z, r, name) => { const g = new THREE.TorusGeometry(CR, r, D.simple ? 3 : 6, Q.tube); g.translate(0, Cy, z); mesh(g, M.cage, cageGroup, name); cageParts.push({ kind: 'ring', name, c: V(0, Cy, z), R: CR, r }); };
    const onRing = (a, z, R = CR) => V(Math.cos(a) * R, Cy + Math.sin(a) * R, z);
    cageRing(ZP, CAGE.r, 'cage-hoop');
    if (!D.simple) cageRing(ZR, 0.011, 'cage-ring-rear');
    for (let k = 0; k < Q.struts && !D.simple; k++) { const a = Math.PI / 4 + k * Math.PI * 2 / Q.struts; cageRod(onRing(a, ZP), onRing(a, ZR), 0.008, 'cage-strut'); }
    for (const side of [-1, 1]) {   // forward: the upper hoop to the mast, the lower hoop to the axle braces' feet
      // (each arm runs straight forward from the hoop for 20 cm first, so it never closes in on the blade tips)
      const up = onRing(Math.PI / 2 - side * Math.PI / 4, ZP), upF = onRing(Math.PI / 2 - side * Math.PI / 4, ZP - 0.2), m = mastAt(Math.min(up.y - 0.04, ppc ? PPC_HANG.y - 0.02 : 9));
      cageRod(up, upF, 0.012, 'cage-arm'); cageRod(upF, V(side * 0.03, m.y, m.z + 0.02), 0.012, 'cage-arm');
      const lo = onRing(-Math.PI / 2 + side * Math.PI / 4, ZP), loF = onRing(-Math.PI / 2 + side * Math.PI / 4, ZP - 0.2);
      cageRod(lo, loF, 0.012, 'cage-arm'); cageRod(loF, V(side * (CART.main.x - 0.1), WHEEL.r + 0.03, CART.main.z), 0.012, 'cage-arm');
    }
    if (Q.radials) {   // the net on the rear ring: rings and radials (it ends on the rear ring, 16 cm behind the blades)
      const pts = [];
      for (const r of Q.net) for (let k = 0; k < 48; k++) { const a0 = k / 48 * Math.PI * 2, a1 = (k + 1) / 48 * Math.PI * 2; pts.push(...onRing(a0, ZR, r * CR / 0.9).toArray(), ...onRing(a1, ZR, r * CR / 0.9).toArray()); }
      for (let k = 0; k < Q.radials; k++) { const a = k / Q.radials * Math.PI * 2; pts.push(...onRing(a, ZR, Q.net[0] * CR / 0.9).toArray(), ...onRing(a, ZR).toArray()); }
      const ng = new THREE.BufferGeometry(); ng.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      const net = new THREE.LineSegments(ng, new THREE.LineBasicMaterial({ color: 0x9aa1a9, transparent: true, opacity: 0.55 })); net.name = 'cage-net'; cageGroup.add(net);
      for (let i = 0; i < pts.length; i += 6) cageParts.push({ kind: 'segment', name: 'cage-net', a: V(pts[i], pts[i + 1], pts[i + 2]), b: V(pts[i + 3], pts[i + 4], pts[i + 5]), r: 0.002 });
    }
  }
  // ---- the powered parachute's canopy and lines (common/ultralight/ram-air.js, ppc.js)
  if (ppc) ram = buildRamAir({ shape: PPC, parent: rig, mesh, material: M.canopy, ...D.ppc, colors: { A: 0xd8dde2, B: 0xd8dde2, C: 0xc9ced4, D: 0xc9ced4, brake: 0xff8c1a } });

  // ---- the pilot
  const seg = D.seg;
  const limb = (r, mat, name, parent = rig) => { const m = mesh(new THREE.CapsuleGeometry(r, 1, Math.max(2, seg / 3 | 0), seg), mat, parent, name); m.userData.keep = true; return m; };
  // the body frame: hips at the origin, up +y, front -z (standing). Trike: fixed in the seat. Hang glider: posed
  const body = new THREE.Group(); body.name = 'pilot-body'; rig.add(body);
  const B = { chest: V(0, 0.5, 0.04), neck: V(0, 0.58, 0.06), head: V(0, 0.71, 0.07), shoulder: (sd) => V(sd * PILOT.shoulder, 0.45, 0.06) };
  const torso = limb(0.13, M.suit, 'pilot-torso', body); setLimb(torso, V(0, 0, 0), B.chest, 0.13);
  const neck = limb(0.06, M.skin, 'pilot-neck', body); setLimb(neck, B.chest, B.head, 0.06);
  const head = mesh(new THREE.SphereGeometry(0.115, seg, Math.max(4, seg * 0.7 | 0)), M.helmet, body, 'helmet'); head.position.copy(B.head); head.scale.set(1, 1.08, 1.15); head.userData.keep = true;
  const pilotParts = [torso, neck, head];
  if (!D.simple) { const visor = mesh(new THREE.SphereGeometry(0.118, seg, 6, Math.PI * 0.62, Math.PI * 0.76, Math.PI * 0.38, Math.PI * 0.3), M.visor, body, 'visor'); visor.position.copy(B.head); visor.scale.copy(head.scale); visor.userData.keep = true; pilotParts.push(visor); }
  const legs = {}, arms = {};
  for (const sd of [-1, 1]) {
    const bg = new THREE.BoxGeometry(0.1, 0.09, 0.24); bg.translate(0, -0.03, -0.06);
    const boot = mesh(bg, M.dark, rig, 'boot'); boot.userData.keep = true;
    legs[sd] = { thigh: limb(0.075, M.suit, 'pilot-thigh'), shin: limb(0.06, M.suit, 'pilot-shin'), boot };
    arms[sd] = { upper: limb(0.05, M.suit, 'pilot-upper-arm'), fore: limb(0.043, M.suit, 'pilot-forearm'), glove: mesh(new THREE.SphereGeometry(0.045, seg, D.simple ? 3 : 5), M.dark, rig, 'glove') };
    arms[sd].glove.userData.keep = true;
    pilotParts.push(legs[sd].thigh, legs[sd].shin, boot, arms[sd].upper, arms[sd].fore, arms[sd].glove);
  }
  // the seat's harness (cart variants, 0.8.5): shoulder straps over the jacket to a buckle, a lap belt
  if (trike && !D.simple) {
    const n = D.name === 'high' ? 1 : 0.5, straps = [];
    for (const sd of [-1, 1]) {
      straps.push(tubeAlong([V(sd * 0.11, 0.56, 0.2), V(sd * 0.11, 0.62, 0.06), V(sd * 0.1, 0.5, -0.108), V(sd * 0.07, 0.3, -0.13), V(sd * 0.02, 0.1, -0.15)], 0.012, 4, 14 * n | 0));
      straps.push(tubeAlong([V(sd * 0.2, 0.0, 0.1), V(sd * 0.16, 0.05, -0.1), V(sd * 0.03, 0.08, -0.155)], 0.014, 4, 8 * n | 0));
    }
    const st = mesh(merged(straps), M.webbing, body, 'harness-strap'); st.userData.keep = true; pilotParts.push(st);
    const bk = mesh(roundedBox(0.07, 0.06, 0.02, 0.008, 2), M.steel, body, 'harness-buckle'); bk.position.set(0, 0.09, -0.16); bk.userData.keep = true;
    pilotParts.push(bk);
  }
  // hang glider harness: a back shell always, the zipped pod round the legs once prone
  let pod = null, carabiner = V(0, 0.36, 0.17);
  if (!trike) {
    const back = mesh(new THREE.BoxGeometry(0.36, 0.56, 0.08), M.harness, body, 'harness-back'); back.position.set(0, 0.2, 0.19); back.userData.keep = true;
    if (!D.simple) {
      const rings = [], steps = Math.max(4, seg), around = Math.max(6, seg + 2);
      for (let i = 0; i <= steps; i++) {
        const t = i / steps, y = lerp(0.3, -1.02, t), w = 0.22 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.92)), 0.45), h = 0.2 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.9)), 0.45);
        rings.push(Array.from({ length: around }, (_, j) => { const a = j / around * Math.PI * 2; return V(Math.cos(a) * w, y, 0.04 + Math.sin(a) * h); }));
      }
      pod = mesh(loft(rings, { capStart: true, capEnd: true }), M.harness, body, 'harness-pod'); pod.userData.keep = true;
    }
  }
  // where a character goes (pilot: false): the hips, the base bar grips, the foot bar (trike)
  const seatMount = anchor('seatMount', 0, 0, 0, body);
  const handleL = anchor('handleLeft', -A.grip, A.corner.y, A.corner.z, wing), handleR = anchor('handleRight', A.grip, A.corner.y, A.corner.z, wing);
  const footBar = !trike ? null : ppc ? anchor('footBar', 0, STEER_BAR.pivot.y + STEER_BAR.len, STEER_BAR.pivot.z) : anchor('footBar', 0, 0.02, 0, steer);
  const BASE_RECLINE = Math.atan2(PILOT.chest.z - PILOT.hip.z, PILOT.chest.y - PILOT.hip.y);   // reclined back (+z) about 15 degrees
  if (trike) { body.position.copy(PILOT.hip); body.rotation.x = BASE_RECLINE; }

  // ---- lights: one white strobe on the keel's tail (14 CFR 103), small red / green LEDs at the wingtips
  const lamp = (name, pos, color, size, parent) => {
    const l = D.simple ? null : mesh(new THREE.SphereGeometry(0.02, D.lens[0], D.lens[1]), new THREE.MeshBasicMaterial({ color: dimColor(color), toneMapped: false }), parent, name + '-lens');
    if (l) { l.position.copy(pos); l.userData.keep = true; }
    const glow = glowSprite(color, size); glow.position.copy(pos); parent.add(glow);
    const core = glowSprite(color, size * 0.42, THREE.NormalBlending); core.position.copy(pos); parent.add(core);
    LAMP[name] = { lens: l, glow, core, color, parent };
  };
  if (winged) {
    const tail = V(0, WING.keelY + 0.05, WING.nose + WING.rootChord + WING.keelBack - 0.03);
    lamp('strobe', tail, 0xffffff, 1.2, wing);
    lamp('navLeft', sailPoint(-1, 0.3, true).add(V(-0.03, 0, 0)), 0xff2a1f, 0.45, wing);
    lamp('navRight', sailPoint(1, 0.3, true).add(V(0.03, 0, 0)), 0x22ff55, 0.45, wing);
  } else lamp('strobe', (ppc ? mastAt(PPC_HANG.y + 0.04) : mastAt(1.9)).add(V(0, 0.06, 0)), 0xffffff, 1.0, rig);
  if (ppc) { const tb = mastAt(PPC_HANG.y); lamp('navLeft', V(-PPC_HANG.x - 0.06, tb.y, tb.z), 0xff2a1f, 0.45, rig); lamp('navRight', V(PPC_HANG.x + 0.06, tb.y, tb.z), 0x22ff55, 0.45, rig); }   // on the T bar's ends

  anchor('wing', 0, (trike ? CART.hang.y : HG.hang) + 0.3, 0.3);
  anchor('pilot', 0, trike ? 1.1 : HG.hang - 1.1, trike ? -0.15 : 0);
  if (trike) { anchor('engine', 0, ENGINE.at.y, ENGINE.at.z); anchor('noseWheel', 0, WHEEL.r, CART.nose.z); }

  // ---- the surface layer (0.8.5, surface-detail.js): Dacron sail with panel seams and batten pockets, the
  // powered parachute's rip-stop (high: maps; medium: a faint cavity; low: flat values), and every part's finish
  const F = TATTING_FINISH, maps = tattingDetailMaps();
  const surfaceDetail = detailShared ? applySurfaceLayer(group, {
    shared: detailShared, level: D.name,
    painted: [{ materials: [M.sail], set: maps.sail }, { materials: [M.canopy], set: maps.canopy, uvScale: [PPC.P.CELLS, 1] }, { materials: [M.helmet, M.pod], set: null, slot: 'accent' }],
    parts: [{ materials: [M.sail], finish: F.sail }, { materials: [M.canopy], finish: F.canopy }, { materials: [M.tube], finish: F.tube }, { materials: [M.frame, M.hub], finish: F.frame },
      { materials: [M.pod], finish: F.pod }, { materials: [M.metal, M.steel], finish: F.steel }, { materials: [M.engine], finish: F.engine }, { materials: [M.blade], finish: F.carbon },
      { materials: [M.tank], finish: F.tank }, { materials: [M.seat, M.harness, M.suit, M.webbing], finish: F.seat }, { materials: [M.helmet], finish: F.helmet }, { materials: [M.visor], finish: F.visor },
      { materials: [M.tire], finish: F.rubber }, { materials: [M.dark, M.batten], finish: F.dark }, { materials: [M.skin], finish: F.skin }, { materials: [M.cage], finish: F.cage }],
    coat: [M.helmet, M.pod, M.canopy],
  }) : null;

  if (D.merge) { mergeStill(rig, ['seat-back', 'fuel-tank', 'canopy']); mergeStill(wing); mergeStill(steer); }
  if (cageGroup) mergeStill(cageGroup);   // (every level: the cage is one draw)

  function setLivery(livery, { sailTex }) {
    const c = livery.colors;
    // the sail cloth lets light through: from below it glows with its own colors (a quarter of the daylight)
    M.sail.map = sailTex; M.sail.emissiveMap = sailTex; M.sail.emissive.setRGB(0.28, 0.28, 0.28); M.sail.needsUpdate = true;
    M.helmet.color.setHex(c.base); M.seat.color.setHex(c.primary); M.harness.color.setHex(c.primary);
    M.frame.color.setHex(c.accent); M.hub.color.setHex(c.accent);
    M.pod.color.setHex(c.accent); M.cage.color.setHex(c.accent);
    M.canopy.map = sailTex; M.canopy.needsUpdate = true;   // the parachute wears the sail's picture (same uv loop)
    surfaceDetail?.refresh();
  }

  // ---- pose
  const groundY = 0, hipFrame = V();
  const wingQ = new THREE.Quaternion(), bodyQ = new THREE.Quaternion();
  let legState = null, rigY = 0;
  const HIP_STAND = 0.95, HIP_RUN = 0.84;
  /** A wing-frame point where the wing's pose puts it, in the rig's frame. */
  const wingX = (v) => v.clone().applyQuaternion(wingQ).add(wing.position);
  /** A body-frame point in the rig's frame. */
  const bodyX = (v) => v.clone().applyQuaternion(bodyQ).add(body.position);
  function placeArm(sd, hand, hint) {
    const sh = bodyX(B.shoulder(sd)), el = kneeFor(sh, hand, ARM[0], ARM[1], hint);
    const dir = hand.clone().sub(el).normalize(), shown = el.clone().addScaledVector(dir, ARM[1]);
    setLimb(arms[sd].upper, sh, el, 0.05); setLimb(arms[sd].fore, el, shown, 0.043); arms[sd].glove.position.copy(shown);
    return shown;
  }
  function placeLeg(sd, hip, ankle, hint, sit) {
    const knee = kneeFor(hip, ankle, PILOT.thigh, PILOT.shin, hint);
    const dir = ankle.clone().sub(knee).normalize(), shown = knee.clone().addScaledVector(dir, PILOT.shin);
    const { thigh, shin, boot } = legs[sd];
    setLimb(thigh, hip, knee, 0.075); setLimb(shin, knee, shown, 0.06);
    // boots flat on the ground standing; turned with the shin otherwise
    const rest = V(0, -1, -0.15).normalize();
    boot.position.copy(shown); boot.quaternion.identity().slerp(new THREE.Quaternion().setFromUnitVectors(rest, dir), sit);
    return { hip, knee, ankle: shown };
  }
  function pose(p) {
    const W = p.wing, L = p.launch;
    if (trike) {
      rigY = (p.climb ?? 0);
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, -W.bank * DEG));
      rig.quaternion.copy(q); rig.position.copy(CART.hang).sub(CART.hang.clone().applyQuaternion(q)); rig.position.y += rigY;
      wingQ.setFromEuler(new THREE.Euler(W.pitch * DEG, 0, -W.roll * DEG, 'ZXY'));
      if (winged) wing.quaternion.copy(wingQ);
      steer.rotation.y = ppc ? 0 : -p.steer * 25 * DEG;
      const brakes = brakesFor(ppc ? p.steer : 0);
      for (const sd of [-1, 1]) if (steerBars[sd]) steerBars[sd].rotation.x = -(sd < 0 ? brakes.left : brakes.right) * STEER_BAR.pushDeg * DEG;
      // the pilot leans forward to reach a bar pushed out or to one side (his back leaves the seat back)
      const lean = 16 * Math.max(0, W.pitch / 8) + 7 * Math.abs(W.roll / 8);
      body.rotation.x = BASE_RECLINE - lean * DEG;
      bodyQ.copy(body.quaternion.setFromEuler(body.rotation));
      // hands on the base bar grips; feet on the foot bar
      steer.updateMatrix(); rig.updateMatrix();
      legState = { legs: {} };
      for (const sd of [-1, 1]) {
        const hand = winged ? wingX(V(sd * A.grip, A.corner.y + 0.03, A.corner.z)) : bodyX(V(sd * 0.22, 0.1, -0.35));
        placeArm(sd, hand, V(sd, -0.6, 0.4));
        const hip = bodyX(V(sd * PILOT.hipW, 0, 0)), foot = ppc ? pedalAt(sd, sd < 0 ? brakes.left : brakes.right).add(V(0, 0.016 + 0.075 + 0.02, 0.0)) : V(sd * 0.2, 0.02 + 0.075 + 0.02, -0.02).applyMatrix4(steer.matrix);
        legState.legs[sd] = { ...placeLeg(sd, hip, foot, V(0, 1, -0.2), 1), planted: false };
      }
      handleL.position.set(-A.grip, A.corner.y, A.corner.z); handleR.position.set(A.grip, A.corner.y, A.corner.z);
      if (ram) ram.update(brakes, (sd) => PPC.riserTops(sd), (sd) => [PPC.riserTops(sd).r.clone().add(V(0, -0.05, 0.03)), PULLEY_LOW.clone().multiply(V(sd, 1, 1)), pedalAt(sd, sd < 0 ? brakes.left : brakes.right).add(V(sd * 0.05, 0, 0))]);
    } else {
      // the hang glider: progress 0 standing .. 1 flying (L), prone = L.sit
      const prone = L.sit, air = L.airborne;
      const hipH = lerp(HIP_STAND, HIP_RUN, L.run);
      const hipW = HG.hipStand.clone().lerp(HG.hipProne, smooth(prone));   // wing frame (before the wing pitches)
      // the rig climbs from standing to its flying place; right after the lift-off, while the pilot still hangs upright,
      // it stays high enough that his feet clear the ground until he swings prone
      rigY = Math.max(lerp(hipH - (HG.hang + HG.hipStand.y), 0, air), (HIP_STAND + 0.07 - (HG.hang + hipW.y)) * (1 - smooth(prone)) * air);
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, -W.bank * DEG * air));
      const pivot = V(0, HG.hang, 0);
      rig.quaternion.copy(q); rig.position.copy(pivot).sub(pivot.clone().applyQuaternion(q)); rig.position.y += rigY;
      wingQ.setFromEuler(new THREE.Euler(W.pitch * DEG, 0, -W.roll * DEG * air, 'ZXY'));
      wing.quaternion.copy(wingQ);
      // the body tips forward about the hips: a little standing, more running, prone in flight
      const tilt = lerp(lerp(6, 16, smooth(L.speed / 3)), HG.proneDeg, smooth(prone));
      bodyQ.setFromAxisAngle(V(1, 0, 0), -tilt * DEG); body.quaternion.copy(bodyQ);
      // flying, the pilot swings on the strap with the bar: pushing out moves him back under it, pulling in forward
      const bar0 = V(0, A.corner.y, A.corner.z), barNow = bar0.clone().applyQuaternion(wingQ);
      const swing = barNow.sub(bar0).multiplyScalar(smooth(prone));
      body.position.copy(hipW).add(V(0, HG.hang, 0)).add(swing); hipFrame.copy(body.position);
      // hands: on the uprights at shoulder height standing and running, on the base bar grips prone
      const k = smooth(clamp((prone - 0.15) / 0.7));
      legState = { legs: {} };
      for (const sd of [-1, 1]) {
        const shW = wing.worldToLocal ? null : null; void shW;
        const sh = bodyX(B.shoulder(sd)).sub(wing.position).applyQuaternion(wingQ.clone().invert());   // shoulder in the wing frame
        const t = clamp((A.apex.y - sh.y + 0.08) / (A.apex.y - A.corner.y), 0.2, 0.95);
        const onUpright = A.apex.clone().lerp(V(sd * A.corner.x, A.corner.y, A.corner.z), t);
        const onBar = V(sd * A.grip, A.corner.y + 0.03, A.corner.z);
        const hand = wingX(onUpright.lerp(onBar, k));
        placeArm(sd, hand, bodyX(V(sd * 0.6, -0.3, 0.5)).sub(body.position).normalize());
        // legs: on the ground (gait) standing and running, straight back inside the pod prone
        const hip = bodyX(V(sd * 0.1, 0, 0));
        const g = groundAnkle(hip, sd, -rigY, L.gait + (sd > 0 ? 0.5 : 0), L.run);
        const straight = bodyX(V(sd * 0.1, -(PILOT.thigh + PILOT.shin) + 0.02, 0.06));
        const ankle = g.ankle.clone().lerp(straight, smooth(prone));
        const hint = bodyX(V(0, 0, -1)).sub(body.position).normalize();
        legState.legs[sd] = { ...placeLeg(sd, hip, ankle, hint, smooth(prone)), planted: g.planted && prone === 0 && air === 0 };
      }
      if (pod) pod.visible = prone >= 0.999;
      for (const sd of [-1, 1]) for (const m of [legs[sd].thigh, legs[sd].shin, legs[sd].boot]) m.visible = !(pod && prone >= 0.999);
      // the hang strap from the keel to the harness carabiner
      const cb = bodyX(carabiner).sub(wing.position).applyQuaternion(wingQ.clone().invert());
      const arr = wireGeo.attributes.position; arr.setXYZ(arr.count - 1, cb.x, cb.y, cb.z); arr.needsUpdate = true;
      const hb = wingX(V(0, 0, 0)); void hb;
    }
    legState.rigY = rigY;
    if (p.pilot === false) for (const m of pilotParts) m.visible = false;
    else if (trike) for (const m of pilotParts) m.visible = true;
    else for (const m of pilotParts) if (![legs[-1].thigh, legs[-1].shin, legs[-1].boot, legs[1].thigh, legs[1].shin, legs[1].boot].includes(m)) m.visible = true;
    if (pp) pp.pose({ propAngle: p.propAngle, propBlur: p.propBlur, demoArc: p.mode === 'demo' && p.rpm > 0 });
    for (const [name, l] of Object.entries(LAMP)) {
      const lit = !!p.lit[name];
      if (l.lens) l.lens.material.color.setHex(lit ? l.color : dimColor(l.color));
      l.glow.visible = l.core.visible = lit;
    }
  }

  return {
    group, anchors, lamps: LAMP, groundY, pose, setLivery, materials: M, variant, kind, surfaceDetail,
    setPropCage(on) { if (cageGroup) cageGroup.visible = !!on; return !!cageGroup?.visible; },
    parts: { rig, wing, body, steer, sail: sailMesh, wires, prop, disc: pp?.disc, pod, wheels, wingParts, structure, engine: pp?.structure || [], cage: cageGroup, cageParts, ram, canopy: ram?.canopy || null, lines: ram?.lines || null, steerBars },
    legs: () => legState, pilotParts,
  };
}
