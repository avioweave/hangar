// build.js - builds Spindle at one level of detail (SPINDLE_DETAIL). Every level has the same outline, paint, moving
// parts and lights; lower levels use fewer segments, drop the cabin interior (tinted glass instead) and merge still
// parts. Returns { group, anchors, lamps, view, groundY, pose(p), setLivery(livery, textures), surfaceDetail, materials, parts }.
// Geometry ported from the county simulator's plane-v2.js (same author): one lofted skin with the windshield, door and
// rear windows cut from it, NACA 2412 wing continuous over the roof, lift and jury struts, hinged flaps, ailerons,
// elevator (with a trim tab), rudder and cabin doors, a steerable nose wheel, spring-steel main legs and wheel fairings.
import * as THREE from 'three';
import { mergeStill, mergeGeometries } from '../needle/lod.js';
import { glowSprite, dimColor, beamTexture, panelFaceTexture } from '../needle/textures.js';
import { fixture } from '../needle/lights.js';
import { haloDriver } from '../../common/halo.js';
import { applySurfaceLayer } from '../../common/surface-detail.js';
import { lightVisibility } from './visibility.js';
import { spindleDetailMaps, SPINDLE_FINISH } from './surface-detail.js';
import { propDiscGeometry, tintDiscTips } from './prop.js';
import {
  airfoil, wingAt, wingStations, wingPoint, WING, stabAt, STAB, FIN, RUDDER, TAB, section, fusPoint, fusHalfWidth, fuselageGrid, sideAngles,
  K, A_DB, A_SILL, A_WT, A_RT, DOOR_Z0, Z_DR, DOOR_FRAME, PZ0, PZ1, clamp, lerp, DEG, GEAR, GROUND_Y, PROP, LIGHTS, REG, SEATS,
} from './shape.js';

export const SPINDLE_DETAIL = {
  high: { name: 'high', d: 0, seg: 1.35, interior: true, merge: false, lens: 12, glassOpacity: 0.42, coarse: false, extras: true },
  medium: { name: 'medium', d: 2, seg: 0.6, interior: false, merge: true, lens: 6, glassOpacity: 1, coarse: false, extras: false },
  low: { name: 'low', d: 3, seg: 0.35, interior: false, merge: true, lens: 4, glassOpacity: 1, coarse: true, extras: false },
};
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// ------------------------------------------------------------------ geometry helpers (from the county kit)
/** Every geometry gets normal + uv, so still parts of one material merge into one mesh. */
function std(g) {
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  return g;
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
function xf(geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  _q.setFromEuler(_e.set(rx, ry, rz)); geo.applyMatrix4(_m.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz))); return geo;
}
function rodGeo(a, b, ra, rb = ra, seg = 8) {
  const d = new THREE.Vector3().subVectors(b, a), g = new THREE.CylinderGeometry(rb, ra, d.length(), seg, 1, false);
  _q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
  g.applyMatrix4(_m.compose(a.clone().addScaledVector(d, 0.5), _q, _s.set(1, 1, 1)));
  return g;
}
/** Loft through elliptical / superelliptical sections [{ p, rx, ry, sq }] along a path, capped. */
function loft(sections, radial = 12, { up = V(0, 1, 0) } = {}) {
  const pts = sections.map((s) => V(...s.p)), pos = [], idx = [];
  const T = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3();
  for (let i = 0; i < sections.length; i++) {
    const s = sections[i];
    T.subVectors(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)]).normalize();
    X.crossVectors(up, T); if (X.lengthSq() < 1e-6) X.set(1, 0, 0); X.normalize();
    Y.crossVectors(T, X).normalize();
    const e = 2 / (s.sq || 2);
    for (let j = 0; j < radial; j++) {
      const a = (j / radial) * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a);
      const cx = Math.sign(c) * Math.pow(Math.abs(c), e) * s.rx, cy = Math.sign(sn) * Math.pow(Math.abs(sn), e) * s.ry;
      pos.push(pts[i].x + X.x * cx + Y.x * cy, pts[i].y + X.y * cx + Y.y * cy, pts[i].z + X.z * cx + Y.z * cy);
    }
  }
  for (let i = 0; i < sections.length - 1; i++) for (let j = 0; j < radial; j++) {
    const a = i * radial + j, b = i * radial + ((j + 1) % radial), c = a + radial, d = b + radial;
    idx.push(a, b, c, b, d, c);
  }
  const cap = (i, flip) => {
    const c = pos.length / 3; pos.push(pts[i].x, pts[i].y, pts[i].z);
    for (let j = 0; j < radial; j++) { const k = (i * radial + j) * 3; pos.push(pos[k], pos[k + 1], pos[k + 2]); }
    for (let j = 0; j < radial; j++) { const a = c + 1 + j, b = c + 1 + ((j + 1) % radial); flip ? idx.push(c, b, a) : idx.push(c, a, b); }
  };
  cap(0, true); cap(sections.length - 1, false);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
/** A lifting surface through span stations [{ x, y, zLE, chord }] (vertical: x is the height). */
function surface(stations, sec, { capStart = true, capEnd = true, vertical = false } = {}) {
  const pos = [], idx = [], n = sec.length;
  for (const s of stations) for (const [cx, cy] of sec) {
    const z = s.zLE + cx * s.chord, h = cy * s.chord;
    if (vertical) pos.push(h, s.x, z); else pos.push(s.x, s.y + h, z);
  }
  for (let i = 0; i < stations.length - 1; i++) for (let j = 0; j < n; j++) {
    const a = i * n + j, b = i * n + ((j + 1) % n), c = a + n, d = b + n;
    if (vertical) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c);
  }
  const cap = (i, flip) => {
    const base = pos.length / 3;
    for (let j = 0; j < n; j++) pos.push(pos[(i * n + j) * 3], pos[(i * n + j) * 3 + 1], pos[(i * n + j) * 3 + 2]);
    for (let j = 1; j < n - 1; j++) (flip !== vertical) ? idx.push(base, base + j + 1, base + j) : idx.push(base, base + j, base + j + 1);
  };
  if (capStart) cap(0, true);
  if (capEnd) cap(stations.length - 1, false);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const ng = g.toNonIndexed(); ng.computeVertexNormals(); g.dispose();
  return ng;
}
/** Grid geometry from point rows P[i][j], keeping cells where keep(i, j). */
function gridGeo(P, keep, { flip = false, wrap = true } = {}) {
  const R = P.length, N = P[0].length;
  const pos = new Float32Array(R * N * 3), uv = new Float32Array(R * N * 2), idx = [];
  for (let i = 0; i < R; i++) for (let j = 0; j < N; j++) { pos.set(P[i][j], (i * N + j) * 3); uv[(i * N + j) * 2] = j / N; uv[(i * N + j) * 2 + 1] = i / (R - 1); }
  const J = wrap ? N : N - 1;
  for (let i = 0; i < R - 1; i++) for (let j = 0; j < J; j++) {
    if (!keep(i, j)) continue;
    const a = i * N + j, b = i * N + ((j + 1) % N), c = a + N, dd = b + N;
    flip ? idx.push(a, c, b, b, c, dd) : idx.push(a, b, c, b, dd, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
/** Side-view paint coordinates (Needle's layout) for body-skin geometry. */
function paintUV(geo) {
  const p = geo.attributes.position, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const z = p.getZ(i), q = section(z);
    uv[i * 2] = (z - PZ0) / (PZ1 - PZ0); uv[i * 2 + 1] = clamp((p.getY(i) - q.bot) / (q.top - q.bot), 0, 1);
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}
function fan(ring, center, toward) {   // a cap from a center point to a ring; toward = +1 faces +z, -1 faces -z
  const pos = [...center], idx = [], N = ring.length;
  for (const p of ring) pos.push(p[0], p[1], p[2]);
  for (let j = 0; j < N; j++) toward < 0 ? idx.push(0, 1 + ((j + 1) % N), 1 + j) : idx.push(0, 1 + j, 1 + ((j + 1) % N));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

/** A hinge: a group at p0 turning about p0 -> p1; parts built in model coordinates go into `inner`. */
function hinge(parent, name, p0, p1, max) {
  const g = new THREE.Group(); g.name = name; g.position.copy(p0);
  const inner = new THREE.Group(); inner.position.copy(p0).multiplyScalar(-1); g.add(inner);
  parent.add(g);
  return { g, inner, p0: p0.clone(), axis: new THREE.Vector3().subVectors(p1, p0).normalize(), max, slide: null,
    set(ang) { g.quaternion.setFromAxisAngle(this.axis, ang); }, sgx() { return Math.sign(this.axis.x) || 1; } };
}

// ------------------------------------------------------------------ the level
export function buildSpindleLevel(D, { detailShared } = {}) {
  const d = D.d, sg = (n, min = 3) => Math.max(min, Math.round(n * D.seg));
  const group = new THREE.Group(); group.name = 'spindle-' + D.name;
  const anchors = {};
  const anchor = (name, x, y, z, parent = group) => { const o = new THREE.Object3D(); o.name = name; o.position.set(x, y, z); parent.add(o); anchors[name] = o; return o; };
  const mesh = (geo, mat, parent, name) => { const m = new THREE.Mesh(std(geo), mat); m.name = name; parent.add(m); return m; };
  const STD = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0, ...o });
  const M = {
    skin: STD(0xffffff, { roughness: 0.38 }),                 // the body and door skins: the side-view paint picture
    base: STD(0xf5f7fa, { roughness: 0.38 }), primary: STD(0x14295e, { roughness: 0.38 }), fin: STD(0xf5f7fa, { roughness: 0.38 }),
    elevator: STD(0xf5f7fa, { roughness: 0.38 }), rudder: STD(0xf5f7fa, { roughness: 0.38 }), fairing: STD(0xf5f7fa, { roughness: 0.38 }),
    spinner: STD(0xd4d8dc, { roughness: 0.3, metalness: 0.35 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x172636, roughness: 0.05, metalness: 0.2, transparent: D.glassOpacity < 1, opacity: D.glassOpacity, depthWrite: D.glassOpacity >= 1 }),
    interior: STD(0x57534c, { roughness: 0.85 }), seat: STD(0x3f444c, { roughness: 0.75 }), dark: STD(0x2a2d31, { roughness: 0.7 }),
    black: STD(0x141414, { roughness: 0.6 }), tire: STD(0x1a1b1d, { roughness: 0.9 }), metal: STD(0xb8bcc2, { roughness: 0.35, metalness: 0.7 }),
    exhaust: STD(0x8a8478, { roughness: 0.5, metalness: 0.6 }), edge: STD(0xd8d8d2, { roughness: 0.6, side: THREE.DoubleSide }),
    blade: STD(0x1b1c1e, { roughness: 0.5, metalness: 0.2, transparent: true }), propTip: STD(0xf4f4f0, { roughness: 0.5, transparent: true }),
    seal: STD(0x111214, { roughness: 0.9 }),
  };
  M.skin.userData.role = 'base'; M.base.userData.role = 'base'; M.primary.userData.role = 'stripe'; M.fairing.userData.role = 'base';

  // ---- fuselage: one skin with the windshield, rear windows and door openings cut from it
  const F = fuselageGrid(d);
  mesh(paintUV(gridGeo(F.P, (i, j) => F.region(i, j) === 'skin')), M.skin, group, 'fuselage');
  mesh(gridGeo(F.P, (i, j) => F.region(i, j) === 'ws'), M.glass, group, 'windscreen').renderOrder = 3;
  mesh(gridGeo(F.P, (i, j) => F.region(i, j) === 'rearSide'), M.glass, group, 'window-rear').renderOrder = 3;
  mesh(gridGeo(F.P, (i, j) => F.region(i, j) === 'rearTop'), M.glass, group, 'window-roof').renderOrder = 3;
  // the cowl's front face (nose bowl around the spinner) with the two round cooling inlets
  {
    const z = K[0][0];
    mesh(paintUV(fan(F.P[0], [0, 1.3, z], -1)), M.skin, group, 'cowl-front');
    const ig = []; for (const sx of [-1, 1]) ig.push(std(xf(new THREE.CircleGeometry(0.085, sg(14, 8)), sx * 0.17, 1.42, z - 0.004, 0, Math.PI, 0)));
    mesh(mergeGeometries(ig), M.black, group, 'cowl-inlet');
  }
  // medium and low: the glass is opaque dark tint (nothing modeled behind it), never body skin closed over the cabin

  // ---- cabin interior (high): liner with the same openings, firewall, panel, glare shield, seats, control wheels
  const cabin = new THREE.Group(); cabin.name = 'cabin'; group.add(cabin);
  let panelMat = null;
  if (D.interior) {
    const L = fuselageGrid(d, 0.025), iMax = L.I.RT1;
    mesh(gridGeo(L.P, (i, j) => i >= L.I.WB && i < iMax && L.region(i, j) === 'skin', { flip: true }), M.interior, cabin, 'liner');
    { const ring = L.P[iMax], zc = ring[0][2]; mesh(fan(ring, [0, section(zc).wl, zc], -1), M.interior, cabin, 'bulkhead'); }
    { const fw = L.P[L.I.WB], zf = fw[0][2]; mesh(fan(fw, [0, section(zf).wl, zf], 1), M.dark, cabin, 'firewall'); }
    const [faceTex, glowTex] = panelFaceTexture();
    panelMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: faceTex, emissiveMap: glowTex, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.7 });
    mesh(xf(new THREE.BoxGeometry(1.04, 0.46, 0.06), 0, 1.58, -2.3), M.dark, cabin, 'instrument-panel');
    mesh(xf(new THREE.PlaneGeometry(0.98, 0.245), 0, 1.6, -2.269), panelMat, cabin, 'panel-face');
    mesh(xf(new THREE.BoxGeometry(1.06, 0.03, 0.22), 0, 1.82, -2.37), M.dark, cabin, 'glareshield');
    // seats: rounded cushions and backs (superellipse lofts), two in front and a bench behind
    const seats = [];
    const cushion = (x, y, z, w, depth) => loft([{ p: [x, y, z - depth / 2], rx: w / 2, ry: 0.05, sq: 5 }, { p: [x, y + 0.005, z], rx: w / 2, ry: 0.055, sq: 5 }, { p: [x, y, z + depth / 2], rx: w / 2, ry: 0.05, sq: 5 }], sg(12, 8));
    const back = (x, y0, z, w, h, recline) => loft([{ p: [x, y0, z], rx: w / 2, ry: 0.045, sq: 5 }, { p: [x, y0 + h * 0.5, z + h * 0.5 * Math.sin(recline)], rx: w / 2, ry: 0.05, sq: 5 }, { p: [x, y0 + h, z + h * Math.sin(recline)], rx: w / 2 * 0.86, ry: 0.04, sq: 5 }], sg(12, 8), { up: V(0, 0, 1) });
    for (const k of ['pilot', 'copilot']) {
      const [x, y, z] = SEATS[k].at;
      seats.push(cushion(x, y - 0.055, z - 0.12, 0.44, 0.46), back(x, y - 0.02, z + 0.13, 0.44, 0.62, SEATS[k].recline));
    }
    { const [, y, z] = SEATS.rearLeft.at; seats.push(cushion(0, y - 0.055, z - 0.1, 0.98, 0.44), back(0, y - 0.02, z + 0.14, 0.98, 0.58, SEATS.rearLeft.recline)); }
    mesh(mergeGeometries(seats.map(std)), M.seat, cabin, 'seats');
    // control wheels (static) on their columns, unnamed so a course can pick them as the cabin's control wheels
    for (const sx of [-1, 1]) {
      const c = new THREE.Mesh(std(rodGeo(V(sx * 0.27, 1.5, -2.27), V(sx * 0.27, 1.5, -2.08), 0.012, 0.012, 6)), M.dark); cabin.add(c);
      const w = new THREE.Mesh(std(xf(new THREE.TorusGeometry(0.11, 0.012, 6, 18, Math.PI * 1.25), sx * 0.27, 1.52, -2.07, 0, 0, -Math.PI * 0.125 + Math.PI)), M.dark); cabin.add(w);
    }
  }
  // ---- cabin doors: left and right, hinged at the front edge (leaning with the A-pillar), window moving with them
  const doors = {};
  for (const sx of [-1, 1]) {
    const name = sx < 0 ? 'door-left' : 'door-right';
    const pTop = V(...fusPoint(DOOR_Z0(A_RT), A_RT, sx)), pBot = V(...fusPoint(DOOR_Z0(A_DB), A_DB, sx));
    const h = hinge(group, name, pTop, pBot, 1.15);
    const { a } = sideAngles(-1.5, d);
    const rows = a.filter((v) => v >= A_DB - 1e-6 && v <= A_RT + 1e-6);
    const nIn = [4, 3, 2, 1][d];
    const cols = (aa) => { const z0 = DOOR_Z0(aa), z1 = Z_DR, c = [z0, z0 + DOOR_FRAME]; for (let i = 1; i <= nIn; i++) c.push(lerp(z0 + DOOR_FRAME, z1 - DOOR_FRAME, i / (nIn + 1))); c.push(z1 - DOOR_FRAME, z1); return c; };
    const mk = (inset) => rows.map((aa) => cols(aa).map((z) => fusPoint(z, aa, sx, inset)));
    const O = mk(0), Iw = mk(0.03), C = O[0].length, R = rows.length;
    const isWin = (r, c) => rows[r] >= A_SILL - 1e-6 && rows[r + 1] <= A_WT + 1e-6 && c >= 1 && c < C - 2;
    mesh(paintUV(gridGeo(O, (r, c) => !isWin(r, c), { flip: sx > 0, wrap: false })), M.skin, h.inner, 'door-skin');
    mesh(gridGeo(O, (r, c) => isWin(r, c), { flip: sx > 0, wrap: false }), M.glass, h.inner, 'door-window').renderOrder = 3;
    if (D.d <= 2) {
      mesh(gridGeo(Iw, (r, c) => !isWin(r, c), { flip: sx < 0, wrap: false }), D.interior ? M.interior : M.dark, h.inner, 'door-liner');
      const loop = [];
      for (let r = 0; r < R; r++) loop.push([O[r][0], Iw[r][0]]);
      for (let c = 1; c < C; c++) loop.push([O[R - 1][c], Iw[R - 1][c]]);
      for (let r = R - 2; r >= 0; r--) loop.push([O[r][C - 1], Iw[r][C - 1]]);
      for (let c = C - 2; c >= 0; c--) loop.push([O[0][c], Iw[0][c]]);
      const pos = [], idx = [];
      loop.forEach(([o, i]) => pos.push(...o, ...i));
      for (let q = 0; q < loop.length - 1; q++) { const b = q * 2; idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
      const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); eg.setIndex(idx); eg.computeVertexNormals();
      mesh(eg, M.seal, h.inner, 'door-seal');
      if (D.extras) mesh(xf(new THREE.BoxGeometry(0.02, 0.025, 0.12), sx * (fusHalfWidth(-1.1, 1.62) + 0.015), 1.62, -1.1), M.metal, h.inner, 'door-handle');
    }
    doors[sx < 0 ? 'left' : 'right'] = { ...h, side: sx };
  }

  // ---- wing: continuous over the roof; main box to 74 % chord; flaps inboard, ailerons outboard; colored tips
  const n = sg(14, 6), nAft = Math.max(3, n >> 1);
  const secMain = airfoil(0.02, 0.4, 0.12, 0, 0.74, n), secAft = airfoil(0.02, 0.4, 0.12, 0.75, 1, nAft);
  const hinges = {};
  for (const sx of [-1, 1]) {
    const side = sx < 0 ? 'left' : 'right';
    mesh(mergeGeometries([surface(wingStations(sx, 0, WING.tip), secMain, sx < 0 ? { capEnd: false } : { capStart: false }),
      surface(wingStations(sx, 0, 0.6), secAft, sx < 0 ? { capEnd: false } : { capStart: false })].map(std)), M.base, group, 'wing-' + side);
    mesh(surface(wingStations(sx, WING.tip, WING.tipCap), airfoil(0.02, 0.4, 0.12, 0, 1, n)), M.primary, group, 'wingtip-' + side);
    for (const [part, [x0, x1], max] of [['flap', WING.flap, 0.52], ['aileron', WING.aileron, 0.35]]) {
      const hp = (x) => V(...wingPoint(sx * x, WING.hingeAt, true)).lerp(V(...wingPoint(sx * x, WING.hingeAt, false)), 0.5);
      const hh = hinge(group, `${part}-${side}`, hp(x0), hp(x1), max);
      mesh(surface(wingStations(sx, x0, x1), secAft), M.base, hh.inner, `${part}-${side}`);
      if (part === 'flap') hh.slide = new THREE.Vector3(0, -0.035, 0.15);   // single-slotted: 15 cm aft, 3.5 cm down at 30 degrees
      hinges[`${part}-${side}`] = hh;
    }
    // lift strut (streamlined) from the lower fuselage below the door to the wing, and the jury strut
    const s0 = V(sx * (fusHalfWidth(-1.22, 1.04) - 0.02), 1.04, -1.22), s1 = V(...wingPoint(sx * 2.7, 0.3, false)).add(V(0, -0.02, 0));
    mesh(loft([{ p: s0.toArray(), rx: 0.05, ry: 0.02 }, { p: s1.toArray(), rx: 0.045, ry: 0.018 }], D.d <= 1 ? 10 : 6, { up: V(0, 0, 1) }), M.base, group, 'wing-strut-' + side);
    if (D.d <= 2) mesh(rodGeo(s0.clone().lerp(s1, 0.55), V(...wingPoint(sx * 1.6, 0.3, false)), 0.014, 0.014, 5), M.base, group, 'jury-strut-' + side);
    // strut fittings: a small faired block where the strut meets the body and the wing
    if (D.extras) for (const p of [s0, s1]) mesh(xf(new THREE.SphereGeometry(0.035, 8, 6), p.x, p.y, p.z, 0, 0, 0, 1, 0.7, 1.4), M.metal, group, 'strut-fitting');
    // root fillet: closes the gap between the cabin roof shoulder and the wing underside
    const nf = sg(8, 3), fp = [];
    for (let i = 0; i <= nf; i++) {
      const f = lerp(0.04, 0.96, i / nf), w = wingAt(0), z = w.zLE + f * w.chord;
      const pr = fusPoint(z, A_RT, sx), wy = wingPoint(0.62, f, false)[1];
      fp.push([pr, [lerp(pr[0], sx * 0.62, 0.5), lerp(pr[1], wy, 0.75), z], [sx * 0.62, wy - 0.004, z]]);
    }
    mesh(gridGeo(fp, () => true, { wrap: false, flip: sx > 0 }), M.base, group, 'wing-fillet-' + side);
    if (D.d <= 2) { const fc = V(...wingPoint(sx * 1.9, 0.3, true)); mesh(rodGeo(fc, fc.clone().add(V(0, 0.022, 0)), 0.035, 0.035, sg(10, 6)), M.dark, group, 'fuel-cap'); }
  }
  // pitot tube under the left wing, stall-warning inlet in its leading edge
  if (D.extras) {
    const pm = V(...wingPoint(-3.2, 0.2, false));
    mesh(xf(new THREE.BoxGeometry(0.02, 0.09, 0.08), pm.x, pm.y - 0.045, pm.z), M.metal, group, 'pitot');
    mesh(rodGeo(V(pm.x, pm.y - 0.09, pm.z + 0.03), V(pm.x, pm.y - 0.09, pm.z - 0.32), 0.008, 0.008, 6), M.metal, group, 'pitot');
    const sw = V(...wingPoint(-1.55, 0.0, true));
    mesh(xf(new THREE.BoxGeometry(0.09, 0.022, 0.02), sw.x, sw.y - 0.012, sw.z - 0.004), M.black, group, 'stall-warning');
    anchor('pitot', pm.x, pm.y - 0.09, pm.z - 0.32);
  }

  // ---- tail: stabilizer + elevator (trim tab on the left one), swept fin with a dorsal fillet, rudder
  const nT = Math.max(4, n >> 1);
  const stabGeos = [];
  for (const sx of [-1, 1]) {
    const st = [0.04, STAB.half].map((x) => stabAt(sx * x));
    stabGeos.push(surface(sx < 0 ? st.reverse() : st, airfoil(0, 0.4, 0.1, 0, 0.62, nT)));
    const hp = (x, f = STAB.hinge) => { const s = stabAt(sx * x); return V(sx * x, s.y, s.zLE + f * s.chord); };
    const side = sx < 0 ? 'left' : 'right';
    const hh = hinge(group, 'elevator-' + side, hp(0.08), hp(1.72), 0.4);
    const piece = (x0, x1, f1 = 1) => { const est = [x0, x1].map((x) => stabAt(sx * x)); return surface(sx < 0 ? est.reverse() : est, airfoil(0, 0.4, 0.1, 0.64, f1, nT)); };
    if (sx < 0) {
      mesh(mergeGeometries([piece(0.08, TAB.x0), piece(TAB.x0, TAB.x1, TAB.f0), piece(TAB.x1, 1.72)].map(std)), M.elevator, hh.inner, 'elevator');
      const th = hinge(hh.inner, 'trim-tab', hp(TAB.x0 + 0.01, TAB.f0), hp(TAB.x1 - 0.01, TAB.f0), 0.35);
      const est = [TAB.x0 + 0.01, TAB.x1 - 0.01].map((x) => stabAt(sx * x));
      mesh(surface(est.reverse(), airfoil(0, 0.4, 0.1, TAB.f0, 1, Math.max(3, nT >> 1))), M.elevator, th.inner, 'trim-tab');
      hinges.tab = th;
    } else mesh(piece(0.08, 1.72), M.elevator, hh.inner, 'elevator');
    hinges['elevator-' + side] = hh;
  }
  mesh(mergeGeometries(stabGeos.map(std)), M.base, group, 'stabilizer');
  mesh(surface(FIN, airfoil(0, 0.4, 0.1, 0, 1, nT), { vertical: true }), M.fin, group, 'fin');
  {   // dorsal fillet: a low thin blade ahead of the fin, blended into the tail-cone top
    const pts = [[2.35, 0], [3.0, 0.07], [3.3, 0.18], [3.45, 0.26], [3.45, 0]];
    const pos = [], idx = [], m = pts.length;
    for (const sxx of [-1, 1]) for (const [z, hg] of pts) pos.push(sxx * Math.max(0.006, 0.03 * (1 - hg / 0.3)), section(z).top - 0.02 + hg, z);
    for (let i = 0; i < m - 1; i++) idx.push(i, i + 1, m + i, i + 1, m + i + 1, m + i);
    for (let i = 1; i < m - 2; i++) { idx.push(0, i, i + 1); idx.push(m, m + i + 1, m + i); }
    const df = new THREE.BufferGeometry(); df.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); df.setIndex(idx);
    const dn = df.toNonIndexed(); dn.computeVertexNormals(); df.dispose();
    mesh(dn, M.fin, group, 'dorsal-fin');
  }
  const rudder = hinge(group, 'rudder', V(0, RUDDER.top.x, RUDDER.top.zLE), V(0, RUDDER.bottom.x, RUDDER.bottom.zLE), 0.4);
  mesh(surface([RUDDER.bottom, RUDDER.top], airfoil(0, 0.4, 0.12, 0, 1, nT), { vertical: true }), M.rudder, rudder.inner, 'rudder');
  hinges.rudder = rudder;

  // ---- exhaust stack, static port, antennas, steps
  if (D.d <= 2) mesh(rodGeo(V(0.16, 0.96, -2.95), V(0.18, 0.86, -2.85), 0.028, 0.028, 6), M.exhaust, group, 'exhaust');
  if (D.extras) {
    mesh(xf(new THREE.CircleGeometry(0.018, 8), -(fusHalfWidth(-2.45, 1.5) + 0.002), 1.5, -2.45, 0, -Math.PI / 2, 0), M.black, group, 'static-port');
    const roof = V(...wingPoint(0, 0.55, true)), belly = V(0, section(-0.4).bot, -0.4), elt = V(0, section(1.9).top, 1.9);
    const ant = [rodGeo(roof, roof.clone().add(V(0, 0.42, 0.22)), 0.01, 0.004, 4), rodGeo(belly, belly.clone().add(V(0, -0.3, 0.16)), 0.009, 0.004, 4),
      xf(new THREE.BoxGeometry(0.012, 0.09, 0.05), 0, section(0.6).bot - 0.04, 0.6, 0.35, 0, 0), rodGeo(elt, elt.clone().add(V(0, 0.2, 0.08)), 0.008, 0.004, 4)];
    mesh(mergeGeometries(ant.map(std)), M.dark, group, 'antenna');
    const st = []; for (const sx of [-1, 1]) st.push(std(rodGeo(V(sx * 0.5, 1.02, -1.0), V(sx * 0.68, 0.74, -1.0), 0.014, 0.014, 5)), std(xf(new THREE.BoxGeometry(0.12, 0.012, 0.09), sx * 0.69, 0.74, -1.0)));
    mesh(mergeGeometries(st), M.metal, group, 'step');
  }

  // ---- landing gear: spring-steel main legs, nose oleo + steerable fork, wheels with fairings (fixed tricycle gear)
  const wheel = (parent, tag, x, y, z, rw, wid) => {
    mesh(xf(new THREE.CylinderGeometry(rw, rw, wid, sg(18, 8)), x, y, z, 0, 0, Math.PI / 2), M.tire, parent, 'wheel-' + tag);
    mesh(xf(new THREE.CylinderGeometry(rw * 0.45, rw * 0.45, wid + 0.02, sg(10, 6)), x, y, z, 0, 0, Math.PI / 2), M.metal, parent, 'hub-' + tag);
    if (D.d <= 2) {
      mesh(loft([
        { p: [x, y + 0.03, z - rw * 1.5], rx: 0.04, ry: 0.04 },
        { p: [x, y + 0.04, z - rw * 0.9], rx: wid * 0.75, ry: rw * 0.8 },
        { p: [x, y + 0.05, z + rw * 0.2], rx: wid * 0.85, ry: rw * 0.88 },
        { p: [x, y + 0.07, z + rw * 1.4], rx: wid * 0.5, ry: rw * 0.5 },
        { p: [x, y + 0.09, z + rw * 2.1], rx: 0.02, ry: 0.03 },
      ], sg(12, 6)), M.fairing, parent, 'fairing-' + tag);
    }
  };
  for (const sx of [-1, 1]) {
    const side = sx < 0 ? 'left' : 'right';
    mesh(loft([{ p: [sx * 0.36, section(-1.22).bot + 0.04, -1.22], rx: 0.055, ry: 0.03 }, { p: [sx * (GEAR.mainX - 0.1), GEAR.mainR + 0.02, GEAR.mainZ], rx: 0.04, ry: 0.022 }], 6, { up: V(0, 0, 1) }), M.base, group, 'strut-' + side);
    wheel(group, side, sx * GEAR.mainX, GEAR.mainR, GEAR.mainZ, GEAR.mainR, GEAR.mainW);
  }
  const noseTop = V(0, section(-2.68).bot + 0.05, -2.68), noseBot = V(0, 0.44, -2.78);
  mesh(rodGeo(noseTop, noseBot, 0.04, 0.035, 8), M.metal, group, 'strut-nose');
  const nose = hinge(group, 'nose-steer', noseBot, noseTop, GEAR.steerDeg * DEG);
  { const fk = []; for (const fx of [-0.06, 0.06]) fk.push(std(rodGeo(V(fx, 0.45, -2.78), V(fx, GEAR.noseR, GEAR.noseZ), 0.016, 0.016, 5))); fk.push(std(xf(new THREE.BoxGeometry(0.16, 0.04, 0.08), 0, 0.46, -2.78)));
    mesh(mergeGeometries(fk), M.metal, nose.inner, 'nose-fork'); }
  wheel(nose.inner, 'nose', 0, GEAR.noseR, GEAR.noseZ, GEAR.noseR, GEAR.noseW);

  // ---- propeller: spinner + two twisted, tapered blades with painted tips (spins about z); 1.9 m across
  const prop = new THREE.Group(); prop.name = 'propeller'; prop.position.set(...PROP.hub); group.add(prop);
  mesh(xf(new THREE.ConeGeometry(PROP.spinnerR, PROP.spinnerL, sg(16, 8)), 0, 0, -PROP.spinnerL / 2, -Math.PI / 2, 0, 0), M.spinner, prop, 'spinner');
  const blades = new THREE.Group(); blades.name = 'blades'; prop.add(blades);
  const bladeGeos = [], tipGeos = [];
  for (const s of [-1, 1]) {
    const blade = new THREE.BoxGeometry(0.88, 0.035, 0.13, D.d <= 1 ? 8 : 3, 1, 1);
    const p = blade.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) + 0.51, t = x / 0.95;
      const width = 1.0 - 0.45 * t * t, twist = (0.55 - 0.4 * t) * s;
      const y = p.getY(i), z = p.getZ(i) * width - 0.06;
      p.setXYZ(i, s * x, y * Math.cos(twist) - z * Math.sin(twist), y * Math.sin(twist) + z * Math.cos(twist));
    }
    blade.computeVertexNormals(); bladeGeos.push(std(blade));
    tipGeos.push(std(xf(new THREE.BoxGeometry(0.07, 0.04, 0.085), s * 0.915, 0, -0.06)));
  }
  mesh(mergeGeometries(bladeGeos), M.blade, blades, 'blade');
  mesh(mergeGeometries(tipGeos), M.propTip, blades, 'blade-tip');
  const discGeo = propDiscGeometry(PROP.radius, [64, 48, 32, 20][d] ?? 48);
  const discMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const disc = new THREE.Mesh(discGeo, discMat); disc.name = 'prop-disc'; disc.visible = false; disc.renderOrder = -1; disc.userData.keep = true;
  disc.position.set(PROP.hub[0], PROP.hub[1], PROP.hub[2] - 0.06); group.add(disc);

  // ---- outside lights: real lens units (needle/lights.js fixtures), a glow when lit, halos by coverage
  const view = { lightSeen: {}, lightWhy: {} };
  const halos = haloDriver(group, view, lightVisibility);
  const LAMP = {};
  const clear = new THREE.MeshStandardMaterial({ color: 0xf0f5f9, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.35, depthWrite: false });
  const finTipThick = 2 * 0.24 * 0.05 * 1.2;
  const lamp = (name, kind, pos, color, size, parent = group, side = 1) => {
    const f = fixture(kind, { seg: D.lens, side, coarse: D.coarse });
    if (kind === 'beacon') { const k = Math.min(1, finTipThick / 0.03); for (const g of [f.base, f.lamp]) g?.scale(k, 1, 1); }
    const at = (g) => { g.translate(pos.x, pos.y, pos.z); return g; };
    f.lamp.translate(-f.lampAt.x, -f.lampAt.y, -f.lampAt.z);
    const lens = mesh(f.lamp, new THREE.MeshBasicMaterial({ color: dimColor(color), toneMapped: false }), parent, name + '-lens'); lens.userData.keep = true;
    lens.position.copy(pos).add(f.lampAt);
    if (f.base) mesh(at(f.base), M.dark, parent, name + '-base').userData.keep = true;
    if (f.reflector) mesh(at(f.reflector), M.metal, parent, name + '-reflector').userData.keep = true;
    if (f.cover) { const c = mesh(at(f.cover), clear, parent, name + '-cover'); c.userData.keep = true; c.renderOrder = 4; }
    const lp = pos.clone().add(f.lampAt);
    const glow = glowSprite(color, size); glow.position.copy(lp); parent.add(glow);
    const core = glowSprite(color, size * 0.12, THREE.NormalBlending); core.position.copy(lp); parent.add(core);
    glow.material.depthTest = core.material.depthTest = true;
    halos.attach(name, [glow, core], { lens, color, dim: dimColor(color) });
    LAMP[name] = { lens, glow, core, color, parent, position: lp };
    anchor(name, lp.x, lp.y, lp.z, parent);
  };
  const P = (k) => V(...LIGHTS[k]);
  lamp('navLeft', 'nav', P('navLeft'), 0xff2a1f, 0.9, group, -1);
  lamp('navRight', 'nav', P('navRight'), 0x22ff55, 0.9, group, 1);
  lamp('strobeLeft', 'strobe', P('strobeLeft'), 0xffffff, 1.2, group, -1);
  lamp('strobeRight', 'strobe', P('strobeRight'), 0xffffff, 1.2, group, 1);
  lamp('tail', 'tail', P('tail'), 0xffffff, 0.8, rudder.inner);           // on the rudder's trailing edge: swings with it
  lamp('beacon', 'beacon', P('beacon'), 0xff1a1a, 0.8);
  lamp('landing', 'landing', P('landing'), 0xfff6d8, 1.2);
  lamp('taxi', 'taxi', P('taxi'), 0xffe8bc, 0.8);
  const beamTex = beamTexture();
  const cone = (from, length, radius, down, color, opacity) => {
    const g = new THREE.ConeGeometry(radius, length, D.interior ? 28 : 12, 1, true); g.translate(0, -length / 2, 0);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, map: beamTex, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    m.name = 'beam'; m.position.copy(from); m.rotation.x = Math.PI / 2 - down; m.visible = false; m.userData.keep = true; m.userData.dot = true; group.add(m);
    return m;
  };
  LAMP.landing.cone = cone(LAMP.landing.position, 5.5, 0.42, 0.06, 0xfff6dc, 0.42);
  LAMP.taxi.cone = cone(LAMP.taxi.position, 2.4, 1.1, 0.3, 0xffe2b0, 0.18);
  // the nav lights' glow on the nearby skin (always present, dark when off, so switching never recompiles materials)
  const navGlow = D.d <= 2 ? [['navLeft', V(0.2, 0.05, 0.05)], ['navRight', V(-0.2, 0.05, 0.05)]].map(([name, off]) => {
    const light = new THREE.PointLight(LAMP[name].color, 0, 1.3, 2); light.name = `${name}-skin-glow`; light.position.copy(LAMP[name].position).add(off); group.add(light);
    return { name, light };
  }) : [];

  // ---- registration on both sides of the aft fuselage, between the wing's trailing edge and the stabilizer
  const marks = [];
  if (D.d <= 2) {
    const marksGeometry = (sx) => {
      const nz = sg(14, 6), ny = 3, pos = [], uv = [], idx = [];
      for (let i = 0; i <= nz; i++) for (let j = 0; j <= ny; j++) {
        const u = i / nz, v = j / ny, z = lerp(REG.z0, REG.z1, u), y = REG.yc - REG.h / 2 + REG.h * v;
        pos.push(sx * (fusHalfWidth(z, y) + 0.005), y, z); uv.push(sx > 0 ? 1 - u : u, v);
      }
      for (let i = 0; i < nz; i++) for (let j = 0; j < ny; j++) { const a = i * (ny + 1) + j, b = a + ny + 1; sx > 0 ? idx.push(a, a + 1, b, b, a + 1, b + 1) : idx.push(a, b, a + 1, b, b + 1, a + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      return g;
    };
    for (const sx of [-1, 1]) {
      const m = mesh(marksGeometry(sx), new THREE.MeshStandardMaterial({ transparent: true, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false }), group, 'registration');
      m.userData.keep = true; marks.push(m);
    }
  }

  // ---- seats (anchors for an app's own characters): origin at the hip point, +y up the back's recline, -z forward
  const seatMounts = {};
  for (const [k, s] of Object.entries(SEATS)) { const o = anchor('seat-' + k, ...s.at); o.rotation.x = s.recline; seatMounts[k] = o; }
  anchor('eye', -0.27, 2.07, -1.45);

  // ---- the surface layer (common/surface-detail.js): seams, rivets, panels on the body; finish of the metal parts
  const maps = spindleDetailMaps();
  const surfaceDetail = applySurfaceLayer(group, {
    shared: detailShared, level: D.name,
    painted: [{ materials: [M.skin], set: maps.body }, { materials: [M.base, M.fin, M.fairing, M.elevator, M.rudder], set: null, slot: 'base' }, { materials: [M.primary], set: null, slot: 'primary' }],
    parts: [{ materials: [M.metal], finish: SPINDLE_FINISH.steel }, { materials: [M.exhaust], finish: SPINDLE_FINISH.exhaust }, { materials: [M.blade, M.propTip], finish: SPINDLE_FINISH.blade }],
    rubber: [M.tire, M.seal],
    coat: [M.skin, M.base, M.primary, M.fin, M.fairing, M.elevator, M.rudder],
  });

  if (D.merge) { mergeStill(group); mergeStill(cabin); }

  // ---- paint
  function setLivery(livery, { paint, marks: marksTex, tc }) {
    const c = livery.colors;
    M.skin.map = paint; M.skin.needsUpdate = true;
    M.base.color.setHex(c.base); M.fairing.color.setHex(c.base);
    M.primary.color.setHex(tc.wingtips); M.fin.color.setHex(tc.fin); M.elevator.color.setHex(tc.elevator); M.rudder.color.setHex(tc.rudder);
    if (tc.spinner == null) { M.spinner.color.setHex(0xd4d8dc); M.spinner.metalness = 0.35; M.spinner.roughness = 0.3; }
    else { M.spinner.color.setHex(tc.spinner); M.spinner.metalness = 0; M.spinner.roughness = M.skin.roughness; }
    M.propTip.color.setHex(tc.propTip); tintDiscTips(discGeo, tc.propTip);
    for (const m of marks) { m.material.map = marksTex || null; m.visible = !!marksTex; m.material.needsUpdate = true; }
    surfaceDetail.refresh();
  }

  // ---- pose: everything spindle.js says
  function pose(p) {
    const A = p.angles, H = hinges;
    for (const k of ['elevator-left', 'elevator-right']) H[k].set(-A.elevator * DEG * H[k].sgx());
    H.tab.set(A.tab * DEG * H.tab.sgx());
    const a = A.aileron;
    H['aileron-right'].set(-a * (a > 0 ? 1 : 0.75) * DEG * H['aileron-right'].sgx());
    H['aileron-left'].set(a * (a > 0 ? 0.75 : 1) * DEG * H['aileron-left'].sgx());
    const fl = clamp(A.flaps * DEG, 0, 0.53);
    for (const k of ['flap-left', 'flap-right']) { H[k].set(fl * H[k].sgx()); H[k].g.position.copy(H[k].p0).addScaledVector(H[k].slide, Math.sqrt(fl / (30 * DEG))); }
    H.rudder.set(-A.rudder * DEG);
    nose.set(-(p.motion.rudder || 0) * GEAR.steerDeg * DEG);
    doors.left.set(p.doors.left * doors.left.max); doors.right.set(-p.doors.right * doors.right.max);
    // propeller: solid blades below ~250 rpm, a faint disc above ~550 (spinner always solid)
    prop.rotation.z = -p.bladeAngle;
    const b = p.blend;
    for (const mm of [M.blade, M.propTip]) { mm.opacity = b.blades; mm.depthWrite = b.blades > 0.5; }
    blades.visible = b.blades > 0.005;
    discMat.opacity = b.disc; disc.visible = b.disc > 0.005; disc.rotation.z = p.bladeAngle * 0.011;
    for (const [name, on] of Object.entries(p.lit)) {
      const l = LAMP[name]; if (!l) continue;
      l.lens.material.color.setHex(on ? l.color : dimColor(l.color));
      l.glow.visible = l.core.visible = !!on;
      halos.set(name, on);
      if (l.cone) l.cone.visible = !!on;
    }
    for (const g of navGlow) g.light.intensity = p.lit[g.name] ? 0.6 : 0;
    if (panelMat) panelMat.emissiveIntensity = p.cabin.panel ? 1.1 * Math.min(2, p.cabin.bright) : 0;
  }

  return { group, anchors, seatMounts, lamps: LAMP, view, groundY: GROUND_Y, pose, setLivery, surfaceDetail, materials: M, parts: { hinges, doors, nose, prop, disc, cabin } };
}
