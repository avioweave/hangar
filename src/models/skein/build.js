// build.js - one level of detail of Skein: envelope (gores of satin rip-stop nylon with vertical and horizontal load
// tapes, a crown with a parachute vent and its vent ring, two turning vents with flaps), a fire-resistant skirt, cables,
// the burner frame with a double burner (stainless coils, blast valves, pilot lights, gauges), flames, flexible fuel
// hoses, a woven basket (wicker walls with toe holes, an optional door, a suede padded rim, leather corner guards, rope
// handles, a plywood floor inset inside the walls, hardwood skids), four padded 20 US gallon propane cylinders with
// valves and gauges, padded flex poles, the instrument pack, a small LED strobe, and the people aboard.
// Returns { group, pose(p), setLivery(livery, textures), setDetail(on), materials, liveryMeshes, ... }.
import * as THREE from 'three';
import { BASKET, BURNER, MOUTH_Y, SKIRT, ENVELOPE, T_CROWN, T_VENT, T_EQUATOR, PANELS, TANK, TANK_SPOTS, PEOPLE_SPOTS, TOE_HOLES, BASKET_DOOR, floorBox, wallBoxes, envelopePoint, profileAt, tAtTopRadius, paintV, goreV, crownUV } from './shape.js';
import { atlasUV, atlasFor } from '../../common/livery-design.js';
import { environmentTexture } from '../../common/surface-detail.js';
import { mergeStill } from '../needle/lod.js';
import { fabricTile, nomexTile, wickerTile, leatherTile } from './textures.js';

export const SKEIN_DETAIL = {
  high: { merge: false, cols: 5, rowsA: 40, rowsB: 10, tapes: 'ribbon', seg: 16, people: true, tanks: 'full', simple: false, coil: 'helix', hoses: 24, holes: true, handles: true, shrouds: true, maps: true },
  medium: { merge: true, cols: 3, rowsA: 18, rowsB: 5, tapes: 'lines', seg: 10, people: true, tanks: 'simple', simple: false, coil: 'rings', hoses: 10, holes: false, handles: false, shrouds: false, maps: true },
  low: { merge: true, cols: 1, rowsA: 7, rowsB: 2, tapes: 'none', seg: 6, people: false, tanks: false, simple: true, coil: 'can', hoses: 0, holes: false, handles: false, shrouds: false, maps: false },
};
const LAYOUT = atlasFor('balloon');
const lu = (asset, u, v) => atlasUV(asset, u, v, LAYOUT);
/** The meridian's length from the mouth to the crown top (m): t is an arc fraction of it. */
export const ARC = (() => { let L = 0, a = profileAt(0); for (let i = 1; i <= 400; i++) { const b = profileAt(i / 400); L += Math.hypot(b.r - a.r, b.y - a.y); a = b; } return L; })();
/** The parachute: a fabric disc wider than the vent hole, held up against it from inside by the hot air; pulled, it
 * drops `drop` m and gathers in by `gather` (its edge comes inside the vent ring, so the gap shows from above). */
export const PARACHUTE = { r: ENVELOPE.ventR + 0.35, drop: 1.1, gather: 0.3, inset: 0.07 };
export const TURN_VENT = { len: 2.6, w: 0.36, angle: 75 };
export const T_PARACHUTE = tAtTopRadius(PARACHUTE.r);

// ---- the surface maps: made once (pure JS data), shared by every level and every balloon
let MAPS = null;
export function skeinMaps() {
  if (MAPS) return MAPS;
  const tex = (data, W, H, srgb = false) => {
    const half = data instanceof Float32Array, t = half ? new THREE.DataTexture(Uint16Array.from(data, (v) => THREE.DataUtils.toHalfFloat(v)), W, H, THREE.RGBAFormat, THREE.HalfFloatType) : new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
    Object.assign(t, { colorSpace: srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 8 });
    t.needsUpdate = true; return t;
  };
  const f = fabricTile(), n = nomexTile(), w = wickerTile(), l = leatherTile(), s = leatherTile({ suede: true, size: 0.15 });
  MAPS = {
    fabric: { normal: tex(f.normalF, f.W, f.H), rough: tex(f.rough, f.W, f.H) },
    nomex: { normal: tex(n.normal, n.W, n.H), rough: tex(n.rough, n.W, n.H), size: 0.5 },
    wicker: { color: tex(w.color, w.W, w.H, true), normal: tex(w.normal, w.W, w.H), rough: tex(w.rough, w.W, w.H), size: 0.32 },
    leather: { normal: tex(l.normal, l.W, l.H), rough: tex(l.rough, l.W, l.H), size: 0.2 },
    suede: { normal: tex(s.normal, s.W, s.H), rough: tex(s.rough, s.W, s.H), size: 0.15 },
  };
  return MAPS;
}
/** A map with its own repeat (three.js keeps a transform per map). */
const rep = (t, x, y, ox = 0, oy = 0) => { const c = t.clone(); c.repeat.set(x, y); c.offset.set(ox, oy); c.needsUpdate = true; return c; };

/** A glow hook: the envelope lit from inside by the burner, in its own colors (runs before the livery hook). */
function addGlow(material, glow) {
  material.onBeforeCompile = (sh) => {
    sh.uniforms.skeinGlow = glow;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 skeinGlow;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * skeinGlow;');
  };
  material.customProgramCacheKey = () => 'skein-glow';
  return material;
}

/** Axis-aligned boxes gathered into one geometry per material key; uv in meters, planar per face. */
class BoxBatch {
  constructor() { this.b = new Map(); this.boxes = []; }
  box(min, max, face, tag = '', luv = null) {
    const [x0, y0, z0] = min, [x1, y1, z1] = max, f = typeof face === 'function' ? face : () => face;
    this.boxes.push({ min, max, tag });
    const Q = {
      px: [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0]], nx: [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0]],
      py: [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0]], ny: [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0]],
      pz: [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1]], nz: [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1]],
    };
    for (const [name, [a, b, c, d, n]] of Object.entries(Q)) {
      const key = f(name); if (!key) continue;
      if (!this.b.has(key)) this.b.set(key, { pos: [], nrm: [], uv: [], luv: [] });
      const B = this.b.get(key);
      for (const p of [a, b, c, a, c, d]) {
        B.pos.push(...p); B.nrm.push(...n);
        B.uv.push(n[0] ? -p[2] * n[0] : n[2] ? p[0] * n[2] : p[0], n[1] ? p[2] : p[1]);   // (u runs left to right seen from outside)
        const l = luv ? luv(p) : [0, 0]; B.luv.push(l[0], l[1]);
      }
    }
  }
  build(parent, M, prefix, withLivery = []) {
    const out = {};
    for (const [key, B] of this.b) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(B.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(B.nrm, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(B.uv, 2));
      if (withLivery.includes(key)) g.setAttribute('liveryUv', new THREE.Float32BufferAttribute(B.luv, 2));
      const m = new THREE.Mesh(g, M[key]); m.name = `${prefix}-${key}`; parent.add(m); out[key] = m;
    }
    return out;
  }
}
/** Split a wall (along a0..a1, up y0..y1) into solid cells round its openings [{ a0, a1, y0, y1 }]. */
export function wallCells(openings, a0, a1, y0, y1) {
  const as = [...new Set([a0, a1, ...openings.flatMap((o) => [o.a0, o.a1])])].filter((x) => x >= a0 && x <= a1).sort((p, q) => p - q);
  const ys = [...new Set([y0, y1, ...openings.flatMap((o) => [o.y0, o.y1])])].filter((y) => y >= y0 && y <= y1).sort((p, q) => p - q);
  const cells = [];
  for (let j = 0; j + 1 < ys.length; j++) {
    let run = null;
    for (let i = 0; i + 1 < as.length; i++) {
      const ca = (as[i] + as[i + 1]) / 2, cy = (ys[j] + ys[j + 1]) / 2;
      if (openings.some((o) => ca > o.a0 && ca < o.a1 && cy > o.y0 && cy < o.y1)) { if (run) cells.push(run); run = null; continue; }
      if (run) run.a1 = as[i + 1]; else run = { a0: as[i], a1: as[i + 1], y0: ys[j], y1: ys[j + 1] };
    }
    if (run) cells.push(run);
  }
  return cells;
}
/** A closed rounded-rectangle path (half sizes hx, hz, corner radius rc) at height y, for the padded rim. */
function roundedRect(hx, hz, rc, y) {
  const p = new THREE.CurvePath(), V = (x, z) => new THREE.Vector3(x, y, z);
  const arc = (cx, cz, a0) => { const c = new THREE.Curve(); c.getPoint = (t, o = new THREE.Vector3()) => { const a = a0 + t * Math.PI / 2; return o.set(cx + Math.cos(a) * rc, y, cz + Math.sin(a) * rc); }; return c; };
  p.add(new THREE.LineCurve3(V(-hx + rc, -hz), V(hx - rc, -hz))); p.add(arc(hx - rc, -hz + rc, -Math.PI / 2));
  p.add(new THREE.LineCurve3(V(hx, -hz + rc), V(hx, hz - rc))); p.add(arc(hx - rc, hz - rc, 0));
  p.add(new THREE.LineCurve3(V(hx - rc, hz), V(-hx + rc, hz))); p.add(arc(-hx + rc, hz - rc, Math.PI / 2));
  p.add(new THREE.LineCurve3(V(-hx, hz - rc), V(-hx, -hz + rc))); p.add(arc(-hx + rc, -hz + rc, Math.PI));
  return p;
}
/** A helix (the burner coil): radius r, from y0 up h, `turns` turns. */
function helix(r, y0, h, turns) { const c = new THREE.Curve(); c.getPoint = (t, o = new THREE.Vector3()) => { const a = t * turns * Math.PI * 2; return o.set(Math.cos(a) * r, y0 + t * h, Math.sin(a) * r); }; return c; }
const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]];

export function buildSkeinLevel(D, { gores = 16, glow, basketDoor = false }) {
  const group = new THREE.Group();
  const MP = D.maps ? skeinMaps() : null, env = environmentTexture();
  const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, metalness: 0, ...extra });
  const metal = (color, roughness) => std(color, { metalness: 1, roughness, envMap: env, envMapIntensity: 0.9 });
  const mesh = (geo, mat, parent = group, name = '') => { const m = new THREE.Mesh(geo, mat); m.name = name; parent.add(m); return m; };
  const at = (m, x, y, z) => { m.position.set(x, y, z); return m; };
  const n = gores, B = BASKET, hw = B.w / 2, hd = B.d / 2, T = B.wall;
  const M = {
    // satin rip-stop nylon: roughness ~0.55 with a soft sheen; tapes and puckers in the normal map
    envelope: addGlow(new THREE.MeshPhysicalMaterial({ color: 0xffffff, side: THREE.DoubleSide, roughness: 0.55, metalness: 0, sheen: 0.45, sheenRoughness: 0.5, sheenColor: new THREE.Color(0xffffff) }), glow),
    // the skirt: heavier fire-resistant aramid (Nomex-like) cloth, dark and matte
    skirt: addGlow(std(0x4a4540, { side: THREE.DoubleSide, roughness: 0.88 }), glow), hem: std(0x2a2724, { roughness: 0.9 }),
    basket: std(0xffffff, { roughness: 0.85 }), wickerIn: std(0xffffff, { roughness: 0.85 }),
    rim: std(0x5e3d26, { roughness: 0.92 }), leather: std(0x4a2f1d, { roughness: 0.62 }),
    floor: std(0x7d6347, { roughness: 0.82 }), skid: std(0x6a4828, { roughness: 0.7 }),
    steel: metal(0xd2d6da, 0.28), coil: metal(0xb9ae9c, 0.36), alu: metal(0xc8ccd1, 0.42), brass: metal(0xb89552, 0.34),
    cover: std(0x222a36, { roughness: 0.86 }), hose: std(0x17181b, { roughness: 0.62 }), rope: std(0xd8ceb4, { roughness: 0.95 }),
    grip: std(0x1d1e21, { roughness: 0.75 }), gauge: std(0xecece6, { roughness: 0.35 }), wheel: std(0xb3261e, { roughness: 0.5 }), plastic: std(0x23262b, { roughness: 0.55 }),
    tape: std(0x1548ac, { roughness: 0.65, side: THREE.DoubleSide }), slit: std(0x1a1d22, { side: THREE.DoubleSide, roughness: 1 }),
    skin: std(0xd9a47c, { roughness: 0.8 }), hair: std(0x3a2a20, { roughness: 0.9 }), pants: std(0x2d3540, { roughness: 0.9 }),
    marks: new THREE.MeshStandardMaterial({ transparent: true, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -3, depthWrite: false, side: THREE.DoubleSide }),
  };
  M.envelope.userData.role = 'base'; M.tape.userData.role = 'accent';
  // close-up maps (high and medium): normal + roughness (+ wicker color) per part; setDetail(false) = flat values
  const detail = [];
  const withMaps = (m, set, rx, ry, { ox = 0, oy = 0, color = false, scale = 1 } = {}) => {
    if (!MP) return;
    const on = { normalMap: rep(set.normal, rx, ry, ox, oy), roughnessMap: rep(set.rough, rx, ry, ox, oy), roughness: 1, normalScale: new THREE.Vector2(scale, scale) };
    if (color) on.map = rep(set.color, rx, ry, ox, oy);
    detail.push({ m, on, off: { normalMap: null, roughnessMap: null, roughness: m.roughness, normalScale: new THREE.Vector2(1, 1), ...(color ? { map: null } : {}) } });
    Object.assign(m, on);
  };
  if (MP) {
    const vRep = PANELS / T_VENT;   // the fabric tile: one gore wide, one panel tall (v = 1 - t: panel joins on whole tiles)
    withMaps(M.envelope, MP.fabric, n, vRep, { oy: -(vRep % 1), scale: 5 });   // (a puff of a few cm over meters: scaled to read)
    withMaps(M.skirt, MP.nomex, 1 / MP.nomex.size, 1 / MP.nomex.size);
    withMaps(M.basket, MP.wicker, 1 / MP.wicker.size, 1 / MP.wicker.size, { color: true }); withMaps(M.wickerIn, MP.wicker, 1 / MP.wicker.size, 1 / MP.wicker.size, { color: true });
    withMaps(M.rim, MP.suede, 1 / MP.suede.size, 1 / MP.suede.size); withMaps(M.leather, MP.leather, 1 / MP.leather.size, 1 / MP.leather.size);
  } else { M.basket.color.setHex(0x9c7848); M.wickerIn.color.setHex(0x8a6a3c); }
  const liveryMeshes = [], parts = {};

  // ---- envelope: every gore its own strip (so a livery gore repeats once per gore); band A mouth -> crown cut,
  // band B crown cut -> vent edge (crown projection). uv = procedural paint (u round the whole envelope, v crown..mouth)
  function strip(t0, t1, rows, crown) {
    const pos = [], uv = [], luv = [], idx = [], p = new THREE.Vector3(), cols = D.cols;
    for (let g = 0; g < n; g++) {
      const base = pos.length / 3;
      for (let r = 0; r <= rows; r++) {
        const t = t0 + (t1 - t0) * (r / rows);
        for (let c = 0; c <= cols; c++) {
          const x = c / cols; envelopePoint(g, x, t, n, p);
          pos.push(p.x, p.y, p.z); uv.push((g + x) / n, paintV(t));
          const l = crown ? lu('crown', ...crownUV(p.x, p.z)) : lu('gore', x, goreV(t));
          luv.push(l[0], l[1]);
        }
      }
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const a = base + r * (cols + 1) + c, b = a + 1, d = a + cols + 1, e = d + 1; idx.push(a, b, e, a, e, d); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute('liveryUv', new THREE.Float32BufferAttribute(luv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
    return geo;
  }
  liveryMeshes.push(mesh(strip(0, T_CROWN, D.rowsA, false), M.envelope, group, 'envelope'), mesh(strip(T_CROWN, T_VENT, D.rowsB, true), M.envelope, group, 'crown'));
  // the parachute: a fabric disc wider than the vent hole, sitting just inside it
  const vent = new THREE.Group(); vent.name = 'parachute'; group.add(vent);
  const ventTop = profileAt(1).y, ventEdge = profileAt(T_VENT);
  vent.position.y = ventTop;   // (the group's origin at the crown top: it drops and gathers about that point)
  const cap = mesh(strip(T_PARACHUTE, 1, Math.max(2, D.rowsB >> 1), true), M.envelope, vent, 'parachute-cap'); cap.position.y = -ventTop; liveryMeshes.push(cap);

  // ---- load tapes: vertical on every gore seam, horizontal at every panel join, the vent ring round the vent hole
  const surfNormal = (t, out) => {   // the profile's outward normal at t as (radial, y)
    const a = profileAt(Math.max(0, t - 0.002)), b = profileAt(Math.min(1, t + 0.002)), dr = b.r - a.r, dy = b.y - a.y, l = Math.hypot(dr, dy) || 1;
    return out.set(dy / l, -dr / l);
  };
  if (D.tapes !== 'none') {
    const rows = D.rowsA + D.rowsB, p = new THREE.Vector3(), q = new THREE.Vector3(), nn = new THREE.Vector2();
    const joins = Array.from({ length: PANELS - 1 }, (_, k) => ((k + 1) / PANELS) * T_VENT);
    if (D.tapes === 'ribbon') {
      const pos = [], idx = [], w = 0.025, hwT = 0.016, lift = 0.012;
      const push = (pt, t, side, s) => { surfNormal(t, nn); const rad = new THREE.Vector3(pt.x, 0, pt.z).normalize(); q.copy(pt).addScaledVector(rad, nn.x * lift); q.y += nn.y * lift; pos.push(q.x + side.x * s, q.y + side.y * s, q.z + side.z * s); };
      const none = new THREE.Vector3();
      for (let g = 0; g < n; g++) {   // vertical: 5 cm tapes on the seams
        const b0 = pos.length / 3;
        for (let r = 0; r <= rows; r++) {
          const t = T_VENT * (r / rows); envelopePoint(g, 0, t, n, p);
          const side = new THREE.Vector3(-p.z, 0, p.x).normalize().multiplyScalar(w);
          push(p, t, side, -1); push(p, t, side, 1);
        }
        for (let r = 0; r < rows; r++) { const a = b0 + r * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); }
      }
      for (const t of joins) {   // horizontal: 3 cm tapes round the whole envelope at the panel joins
        const b0 = pos.length / 3, dt = hwT / ARC, cols = D.cols;   // (as many points as the gore, or the chords dip under its bulge)
        for (let g = 0; g < n; g++) for (let c = 0; c <= cols; c++) for (const s of [-1, 1]) { envelopePoint(g, c / cols, t + s * dt, n, p); push(p, t, none, 0); }
        const per = (cols + 1) * 2;
        for (let g = 0; g < n; g++) for (let c = 0; c < cols; c++) { const a = b0 + g * per + c * 2; idx.push(a, a + 2, a + 3, a, a + 3, a + 1); }
      }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
      mesh(geo, M.tape, group, 'load-tapes');
    } else {
      const pts = [];
      for (let g = 0; g < n; g++) for (let r = 0; r < rows; r++) { envelopePoint(g, 0, T_VENT * r / rows, n, p); envelopePoint(g, 0, T_VENT * (r + 1) / rows, n, q); pts.push(p.clone().multiplyScalar(1.002), q.clone().multiplyScalar(1.002)); }
      for (const t of joins) for (let g = 0; g < n; g++) for (let c = 0; c < D.cols; c++) { envelopePoint(g, c / D.cols, t, n, p); envelopePoint(g, (c + 1) / D.cols, t, n, q); pts.push(p.clone().multiplyScalar(1.002), q.clone().multiplyScalar(1.002)); }
      const l = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x1548ac })); l.name = 'load-tapes'; group.add(l);
      M.tapeLine = l.material;
    }
    const ring = mesh(new THREE.TorusGeometry(ventEdge.r * (1 + ENVELOPE.bulge * 0.3), 0.035, 6, Math.max(24, n * 3)), M.tape, group, 'vent-ring');
    ring.rotation.x = Math.PI / 2; ring.position.y = ventEdge.y;
  }
  // shroud lines from the parachute's edge down to the envelope wall, and the red vent line down to the burner frame
  let shrouds = null, ventLine = null;
  const shroudFeet = [], paraEdge = [];
  if (D.shrouds) {
    const k = Math.min(16, n), p = new THREE.Vector3(), tf = T_CROWN * 0.72;
    for (let i = 0; i < k; i++) { const g = Math.round(i * n / k); envelopePoint(g, 0, tf, n, p); shroudFeet.push(p.clone().multiplyScalar(0.985)); envelopePoint(g, 0, T_PARACHUTE, n, p); paraEdge.push(p.clone()); }
    shrouds = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(k * 6), 3)), new THREE.LineBasicMaterial({ color: 0xe8e4da })); shrouds.name = 'shroud-lines'; shrouds.frustumCulled = false; group.add(shrouds);
    ventLine = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(6), 3)), new THREE.LineBasicMaterial({ color: 0xc8231c })); ventLine.name = 'vent-line'; ventLine.frustumCulled = false; group.add(ventLine);
  }

  // ---- turning vents: on two opposite gore seams at the equator; a fabric flap hinged along one side opens outward
  // over a dark slot (pose rewrites their few vertices). Shut, nothing shows but the envelope.
  const turnVents = [-1, 1].map((s) => {
    const g = Math.round(n * (s < 0 ? 0.625 : 0.125)) % n, rows = 8,   // (45 degrees off the registration)
      P = [], Tn = [], N = [], ts = [];
    const p = new THREE.Vector3(), q = new THREE.Vector3(), up = new THREE.Vector3();
    for (let r = 0; r <= rows; r++) {
      const t = T_EQUATOR + (r / rows - 0.5) * TURN_VENT.len / ARC; ts.push(t);
      envelopePoint(g, 0, t, n, p); envelopePoint(g, 0.02, t, n, q); envelopePoint(g, 0, t + 0.002, n, up);
      const across = q.clone().sub(p).normalize(); up.sub(p).normalize();
      const nrm = new THREE.Vector3().crossVectors(across, up).normalize(); if (nrm.dot(new THREE.Vector3(p.x, 0, p.z)) < 0) nrm.negate();
      P.push(p.clone()); Tn.push(across); N.push(nrm);
    }
    const mk = (mat, name, withUv) => {
      const geo = new THREE.BufferGeometry(), idx = [];
      geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array((rows + 1) * 6), 3));
      if (withUv) {
        const uv = [], luv = [];
        for (const t of ts) for (let k = 0; k < 2; k++) { uv.push(g / n, paintV(t)); const l = lu('gore', 0.02, goreV(t)); luv.push(l[0], l[1]); }
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('liveryUv', new THREE.Float32BufferAttribute(luv, 2));
      }
      for (let r = 0; r < rows; r++) { const a = r * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); }
      geo.setIndex(idx);
      const m = mesh(geo, mat, group, name); m.visible = false; m.frustumCulled = false; return m;
    };
    const slot = mk(M.slit, s < 0 ? 'turn-vent-left' : 'turn-vent-right', false), flap = mk(M.envelope, s < 0 ? 'turn-flap-left' : 'turn-flap-right', true);
    liveryMeshes.push(flap);
    return { side: s, g, P, T: Tn, N, slot, flap, open: 0 };
  });
  const setVent = (v, open) => {
    v.open = open; const on = open > 0.02; v.slot.visible = on; v.flap.visible = on; if (!on) return;
    const w = TURN_VENT.w, th = THREE.MathUtils.degToRad(TURN_VENT.angle) * open, sp = v.slot.geometry.attributes.position, fp = v.flap.geometry.attributes.position, a = new THREE.Vector3(), b = new THREE.Vector3();
    v.P.forEach((P, r) => {
      const Tv = v.T[r], N = v.N[r];
      a.copy(P).addScaledVector(Tv, -w / 2).addScaledVector(N, 0.05); b.copy(P).addScaledVector(Tv, w / 2).addScaledVector(N, 0.05);
      sp.setXYZ(r * 2, a.x, a.y, a.z); sp.setXYZ(r * 2 + 1, b.x, b.y, b.z);
      const hinge = b.clone().addScaledVector(N, 0.006), free = hinge.clone().addScaledVector(Tv, -w * Math.cos(th)).addScaledVector(N, w * Math.sin(th));
      fp.setXYZ(r * 2, free.x, free.y, free.z); fp.setXYZ(r * 2 + 1, hinge.x, hinge.y, hinge.z);
    });
    sp.needsUpdate = true; fp.needsUpdate = true; v.flap.geometry.computeVertexNormals(); v.slot.geometry.computeVertexNormals();
  };

  // ---- skirt: fire-resistant cloth below the mouth, wrapping once (livery u = angle, v top -> bottom), a rolled hem
  {
    const seg = Math.max(n, D.seg * 2), rows = D.simple ? 1 : 4, pos = [], uv = [], luv = [], idx = [], r0 = profileAt(0).r, circ = 2 * Math.PI * r0;
    for (let r = 0; r <= rows; r++) for (let i = 0; i <= seg; i++) {
      const v = r / rows, a = (i / seg) * Math.PI * 2, rr = r0 * (1 + SKIRT.flare * v * v) * 0.995;
      pos.push(Math.sin(a) * rr, MOUTH_Y - SKIRT.h * v, -Math.cos(a) * rr); uv.push((i / seg) * circ, SKIRT.h * v); const l = lu('skirt', i / seg, v); luv.push(l[0], l[1]);
    }
    for (let r = 0; r < rows; r++) for (let i = 0; i < seg; i++) { const a = r * (seg + 1) + i, b = a + 1, d = a + seg + 1, e = d + 1; idx.push(a, e, b, a, d, e); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute('liveryUv', new THREE.Float32BufferAttribute(luv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
    liveryMeshes.push(mesh(geo, M.skirt, group, 'skirt'));
    if (!D.simple) { const hem = mesh(new THREE.TorusGeometry(r0 * (1 + SKIRT.flare) * 0.995, 0.025, 5, seg), M.hem, group, 'skirt-hem'); hem.rotation.x = Math.PI / 2; hem.position.y = MOUTH_Y - SKIRT.h; }
  }

  // ---- cables: from each tape's foot at the mouth down to the burner frame corners
  {
    const pts = [], p = new THREE.Vector3(), f = BURNER.frame / 2;
    const corners = [[-f, -f], [f, -f], [f, f], [-f, f]];
    for (let g = 0; g < n; g++) {
      envelopePoint(g, 0, 0, n, p);
      const a = Math.atan2(p.x, -p.z), k = Math.round(((a + Math.PI * 2 + Math.PI / 4) % (Math.PI * 2)) / (Math.PI / 2)) % 4;
      const c = [corners[1], corners[2], corners[3], corners[0]][k] || corners[0];
      pts.push(p.clone(), new THREE.Vector3(c[0], BURNER.y + 0.25, c[1]));
    }
    const l = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x2a2d31 })); l.name = 'cables'; group.add(l);
  }

  // ---- basket: walls with thickness (outside: livery basket panels over the wicker), toe-hole pockets, an optional
  // door, a plywood floor inset inside the walls, skids, a suede padded rim, leather corner guards, rope handles
  const basket = new THREE.Group(); basket.name = 'basket'; group.add(basket);
  {
    const bb = new BoxBatch(), holes = D.holes ? TOE_HOLES : [];
    const OUT = { front: [0, 0, -1], back: [0, 0, 1], right: [1, 0, 0], left: [-1, 0, 0] };
    for (const W of wallBoxes()) {
      const long = W.side === 'front' || W.side === 'back', nO = OUT[W.side];
      const outF = nO[0] > 0 ? 'px' : nO[0] < 0 ? 'nx' : nO[2] > 0 ? 'pz' : 'nz';
      // seen from outside, right = up x outward normal; livery u runs 0..1 left to right, v 0 at the rim .. 1 at the base
      const right = [nO[2], 0, -nO[0]], half = long ? hw : hd;
      const luv = (p) => lu('basket', Math.min(1, Math.max(0, 0.5 + (p[0] * right[0] + p[2] * right[2]) / (2 * half))), Math.min(1, Math.max(0, (B.top - p[1]) / B.h)));
      const openings = [];
      for (const h of holes) if (h.side === W.side) openings.push({ a0: h.a - h.w / 2, a1: h.a + h.w / 2, y0: B.base + h.y, y1: B.base + h.y + h.h, kind: 'toe' });
      if (basketDoor && BASKET_DOOR.side === W.side) openings.push({ a0: BASKET_DOOR.a0, a1: BASKET_DOOR.a1, y0: B.base + BASKET_DOOR.y0, y1: B.base + BASKET_DOOR.y1, kind: 'door' });
      // the wall's own frame: a = along (x on the long walls, z on the short), d = through it (outD = the outer face)
      const a0 = long ? W.min[0] : W.min[2], a1 = long ? W.max[0] : W.max[2], d0 = long ? W.min[2] : W.min[0], d1 = long ? W.max[2] : W.max[0];
      const outD = (nO[0] || nO[2]) > 0 ? d1 : d0, sgn = (nO[0] || nO[2]) > 0 ? 1 : -1;
      const box = (c, e0, e1) => { const lo = Math.min(e0, e1), hi = Math.max(e0, e1); return long ? [[c.a0, c.y0, lo], [c.a1, c.y1, hi]] : [[lo, c.y0, c.a0], [hi, c.y1, c.a1]]; };
      for (const c of wallCells(openings, a0, a1, B.base, B.top)) { const [mn, mx] = box(c, d0, d1); bb.box(mn, mx, (f) => (f === outF ? 'basket' : 'wickerIn'), 'wall', luv); }
      for (const o of openings) {
        if (o.kind === 'toe') {   // a pocket woven into the wall: leather-lined, 3 cm deep, closed at the back
          const depth = 0.03, back = outD - sgn * depth;
          // (the pocket's sides are the neighboring wall cells' faces; its bottom is this leather back)
          { const [mn, mx] = box(o, back, outD - sgn * T); bb.box(mn, mx, (f) => (f === outF ? 'leather' : 'wickerIn'), 'toe-hole'); }
          const tr = 0.012, lip = outD + sgn * 0.004;   // a leather binding round the opening
          for (const c of [{ a0: o.a0 - tr, a1: o.a1 + tr, y0: o.y0 - tr, y1: o.y0 }, { a0: o.a0 - tr, a1: o.a1 + tr, y0: o.y1, y1: o.y1 + tr }, { a0: o.a0 - tr, a1: o.a0, y0: o.y0, y1: o.y1 }, { a0: o.a1, a1: o.a1 + tr, y0: o.y0, y1: o.y1 }]) { const [mn, mx] = box(c, outD, lip); bb.box(mn, mx, 'leather', 'toe-trim'); }
        } else {   // the door: a wicker panel in the opening with a 6 mm gap, leather edging, two hinges and a latch
          const g = 0.006, pnl = { a0: o.a0 + g, a1: o.a1 - g, y0: o.y0 + g, y1: o.y1 - g };
          { const [mn, mx] = box(pnl, d0, d1); bb.box(mn, mx, (f) => (f === outF ? 'basket' : 'wickerIn'), 'door', luv); }
          const lip = outD + sgn * 0.005, tr = 0.018;
          for (const c of [{ ...pnl, y1: pnl.y0 + tr }, { ...pnl, y0: pnl.y1 - tr }, { ...pnl, a1: pnl.a0 + tr }, { ...pnl, a0: pnl.a1 - tr }]) { const [mn, mx] = box(c, outD, lip); bb.box(mn, mx, 'leather', 'door-trim'); }
          for (const y of [pnl.y0 + 0.12, pnl.y1 - 0.12]) { const [mn, mx] = box({ a0: pnl.a0 - 0.03, a1: pnl.a0 + 0.07, y0: y - 0.02, y1: y + 0.02 }, outD, outD + sgn * 0.009); bb.box(mn, mx, 'steel', 'door-hinge'); }
          { const [mn, mx] = box({ a0: pnl.a1 - 0.06, a1: pnl.a1 + 0.03, y0: pnl.y1 - 0.25, y1: pnl.y1 - 0.2 }, outD, outD + sgn * 0.012); bb.box(mn, mx, 'steel', 'door-latch'); }
        }
      }
    }
    // the floor: a plywood deck inside the walls (never touching them); its underside is the basket's bottom
    const fb = floorBox(); bb.box(fb.min, fb.max, 'floor', 'floor');
    // skids: two hardwood runners along the long axis
    for (const z of [-hd + 0.2, hd - 0.2]) bb.box([-hw + 0.03, 0, z - 0.035], [hw - 0.03, B.skid, z + 0.035], 'skid', 'skid');
    // leather corner guards on the four upright corners (an L of two thin strips)
    if (!D.simple) for (const [sx, sz] of CORNERS) {
      const x = sx * hw, z = sz * hd, e = 0.004, wd = 0.07;
      bb.box([Math.min(x, x - sx * wd), B.base, Math.min(z, z + sz * e)], [Math.max(x, x - sx * wd), B.top, Math.max(z, z + sz * e)], 'leather', 'corner');
      bb.box([Math.min(x, x + sx * e), B.base, Math.min(z, z - sz * wd)], [Math.max(x, x + sx * e), B.top, Math.max(z, z - sz * wd)], 'leather', 'corner');
    }
    const built = bb.build(basket, M, 'basket', ['basket']);
    built.basket.name = 'basket-walls'; liveryMeshes.push(built.basket);
    built.floor.name = 'basket-floor'; built.floor.userData.keep = true;
    parts.boxes = bb.boxes;
    // the padded rim: suede over a rolled edge, round the top of the walls
    mesh(new THREE.TubeGeometry(roundedRect(hw - T / 2, hd - T / 2, 0.05, B.top + B.rim * 0.55), D.simple ? 24 : 64, B.rim, D.simple ? 4 : 8, true), M.rim, basket, 'rim');
    // rope handles: outside for the ground crew (two on each long side, one on each end), inside under the rim
    if (D.handles) {
      const handle = (a, b, sag, out, name) => {
        const mid = a.clone().add(b).multiplyScalar(0.5).add(new THREE.Vector3(out.x * 0.035, -sag, out.z * 0.035));
        mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, mid, b), 8, 0.011, 4, false), M.rope, basket, name);
      };
      const yh = B.base + 0.78, yi = B.top - 0.14;
      for (const s of [-1, 1]) for (const a of [-0.38, 0.38]) {
        const z = s * (hd + 0.006), o = new THREE.Vector3(0, 0, s);
        handle(new THREE.Vector3(a - 0.1, yh, z), new THREE.Vector3(a + 0.1, yh, z), 0.07, o, 'rope-handle');
        const zi = s * (hd - T - 0.006); handle(new THREE.Vector3(a - 0.09, yi, zi), new THREE.Vector3(a + 0.09, yi, zi), 0.06, o.clone().negate(), 'rope-handle-inside');
      }
      for (const s of [-1, 1]) { if (basketDoor && s > 0 && BASKET_DOOR.side === 'right') continue; const x = s * (hw + 0.006); handle(new THREE.Vector3(x, yh, -0.1), new THREE.Vector3(x, yh, 0.1), 0.07, new THREE.Vector3(s, 0, 0), 'rope-handle'); }
    }
  }
  // ---- flex poles: padded leather sleeves from the basket corners up to the burner frame sockets
  const f2 = BURNER.frame / 2;
  const poleFoot = (sx, sz) => new THREE.Vector3(sx * (hw - T - 0.03), B.top + 0.02, sz * (hd - T - 0.03)), poleTop = (sx, sz) => new THREE.Vector3(sx * f2, BURNER.y - 0.06, sz * f2);
  for (const [sx, sz] of CORNERS) {
    const a = poleFoot(sx, sz), b = poleTop(sx, sz), len = a.distanceTo(b);
    const m = mesh(new THREE.CylinderGeometry(0.03, 0.034, len, D.simple ? 4 : 10), M.leather, group, 'upright');
    m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  }
  // ---- propane cylinders: aluminum, 30.5 cm across, 78 cm to the collar, padded covers, valve, gauge, carry ring
  const tankTops = [];
  if (D.tanks) for (const [x, z] of TANK_SPOTS) {
    const y0 = B.floor, R = TANK.r, H = TANK.h, full = D.tanks === 'full', seg = D.seg;
    const prof = [[0, 0], [R * 0.9, 0], [R * 0.97, 0.012], [R, 0.04], [R, H - 0.11], [R * 0.93, H - 0.06], [R * 0.72, H - 0.025], [R * 0.4, H - 0.005], [0.03, H]].map(([r, y]) => new THREE.Vector2(r, y));
    at(mesh(new THREE.LatheGeometry(prof, seg), M.alu, basket, 'fuel-tank'), x, y0, z);
    // the padded cover: quilted bands (a wavy lathe), open at the top and bottom
    const cv = [], bands = full ? 5 : 1, c0 = 0.07, c1 = H - 0.13, cs = full ? 2 : 1;
    for (let i = 0; i <= bands * cs; i++) { const t = i / (bands * cs); cv.push(new THREE.Vector2(R + TANK.cover * (full ? 0.55 + 0.45 * Math.abs(Math.sin(t * bands * Math.PI)) : 1), c0 + (c1 - c0) * t)); }
    at(mesh(new THREE.LatheGeometry(cv, seg), M.cover, basket, 'tank-cover'), x, y0, z);
    const top = new THREE.Vector3(x, y0 + H, z); tankTops.push(top);
    // valve block, liquid valve handwheel, contents gauge on the shoulder, the carry ring on two posts
    at(mesh(new THREE.CylinderGeometry(0.024, 0.026, 0.06, 8), M.brass, basket, 'tank-valve'), x, top.y + 0.03, z);
    at(mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.012, 10), M.gauge, basket, 'tank-gauge'), x - Math.sign(x) * 0.075, top.y - 0.035, z).rotation.z = Math.sign(x) * 0.6;
    if (full) {
      at(mesh(new THREE.TorusGeometry(0.03, 0.006, 4, 12), M.wheel, basket, 'tank-handwheel'), x, top.y + 0.07, z).rotation.x = Math.PI / 2;
      at(mesh(new THREE.TorusGeometry(0.11, 0.011, 4, 16), M.steel, basket, 'tank-ring'), x, top.y + 0.085, z).rotation.x = Math.PI / 2;
      for (const s of [-1, 1]) at(mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.11, 5), M.steel, basket, 'tank-ring-post'), x, top.y + 0.03, z + s * 0.105);
    }
  }
  // ---- burner: stainless frame with corner sockets, a cross mount, two burners (coils, jet rings, blast valves,
  // pilot lights, pressure gauges), a padded handle; flames above the coils
  const burner = new THREE.Group(); burner.name = 'burner'; burner.position.y = BURNER.y; group.add(burner);
  const coilTop = 0.08 + BURNER.coilH;
  {
    const f = BURNER.frame, tube = (len, r, name = 'burner-frame') => mesh(new THREE.CylinderGeometry(r, r, len, D.simple ? 4 : 8), M.steel, burner, name);
    for (const [x, z, ry] of [[0, -f / 2, 0], [0, f / 2, 0], [-f / 2, 0, Math.PI / 2], [f / 2, 0, Math.PI / 2]]) { const b = tube(f + 0.03, 0.016); b.rotation.set(0, ry, Math.PI / 2, 'YXZ'); b.position.set(x, 0, z); }
    for (const [sx, sz] of CORNERS) {
      at(tube(0.13, 0.026, 'pole-socket'), sx * f / 2, -0.05, sz * f / 2);
      // a load post up to the cable shackle (the flying wires meet the frame here)
      at(tube(0.25, 0.014, 'load-post'), sx * f / 2, 0.125, sz * f / 2);
      if (!D.simple) at(mesh(new THREE.TorusGeometry(0.022, 0.006, 4, 10), M.steel, burner, 'shackle'), sx * f / 2, 0.262, sz * f / 2);
    }
    for (const z of [-0.11, 0.11]) { const b = tube(f, 0.014, 'burner-mount'); b.rotation.z = Math.PI / 2; b.position.set(0, 0.012, z); }
    for (const x of [-BURNER.x, BURNER.x]) {
      at(mesh(new THREE.CylinderGeometry(0.065, 0.07, 0.07, D.simple ? 6 : 12), M.steel, burner, 'burner-manifold'), x, 0.045, 0);
      if (D.coil === 'helix') mesh(new THREE.TubeGeometry(helix(BURNER.coil, 0.08, BURNER.coilH, 9), 108, 0.012, 4, false), M.coil, burner, 'burner-coil').position.x = x;
      else if (D.coil === 'rings') for (let k = 0; k < 6; k++) at(mesh(new THREE.TorusGeometry(BURNER.coil, 0.012, 4, 16), M.coil, burner, 'burner-coil'), x, 0.1 + k * BURNER.coilH / 6, 0).rotation.x = Math.PI / 2;
      else at(mesh(new THREE.CylinderGeometry(BURNER.coil + 0.01, BURNER.coil + 0.01, BURNER.coilH, 6), M.coil, burner, 'burner-coil'), x, 0.08 + BURNER.coilH / 2, 0);
      if (!D.simple) {
        at(mesh(new THREE.TorusGeometry(0.075, 0.012, 5, 16), M.steel, burner, 'jet-ring'), x, coilTop - 0.01, 0).rotation.x = Math.PI / 2;
        // the blast valve: a lever under the burner with a black grip, toward the pilot (front, -z)
        at(mesh(new THREE.BoxGeometry(0.018, 0.018, 0.16), M.steel, burner, 'blast-valve'), x, -0.015, -0.1).rotation.x = 0.35;
        at(mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.08, 6), M.grip, burner, 'blast-grip'), x, -0.045, -0.18).rotation.z = Math.PI / 2;
        // pressure gauge on the manifold, facing the pilot; the pilot-light tube on the coil's outer side
        at(mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.014, 10), M.gauge, burner, 'burner-gauge'), x, 0.05, -0.072).rotation.x = Math.PI / 2;
        at(mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.1, 5), M.steel, burner, 'pilot-tube'), x + Math.sign(x) * (BURNER.coil + 0.03), coilTop - 0.06, 0);
      }
    }
    if (!D.simple) at(mesh(new THREE.BoxGeometry(f * 0.6, 0.05, 0.05), M.leather, burner, 'burner-handle'), 0, -0.03, -f / 2 + 0.03);
  }
  const flameTex = (() => {   // soft vertical gradient, white-yellow core to transparent tip
    const c = document.createElement('canvas'); c.width = 16; c.height = 128; const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 128, 0, 0);
    gr.addColorStop(0, 'rgba(255,250,215,0.95)'); gr.addColorStop(0.18, 'rgba(255,196,80,0.85)'); gr.addColorStop(0.5, 'rgba(255,118,28,0.45)'); gr.addColorStop(1, 'rgba(255,70,10,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 16, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const flameMat = new THREE.MeshBasicMaterial({ map: flameTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const flames = [-BURNER.x, BURNER.x].map((x) => {
    const geo = new THREE.CylinderGeometry(0.21, 0.06, 1, D.simple ? 6 : 14, 1, true); geo.translate(0, 0.5, 0);   // narrow at the nozzle, widening and fading up
    const m = mesh(geo, flameMat, burner, 'flame'); m.position.set(x, coilTop, 0); m.scale.set(1, 0.01, 1); m.visible = false; return m;
  });
  const pilotMat = new THREE.MeshBasicMaterial({ color: 0x4aa8ff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const pilots = [-BURNER.x, BURNER.x].map((x) => at(mesh(new THREE.ConeGeometry(0.012, 0.06, 6, 1, true), pilotMat, burner, 'pilot-light'), x + Math.sign(x) * (BURNER.coil + 0.03), coilTop + 0.02, 0));
  // a small LED strobe on the frame (balloons fly by day; a strobe is an option for twilight): 4 cm across, no halo
  const strobeMat = new THREE.MeshBasicMaterial({ color: 0x5a5a5a, toneMapped: false });
  at(mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.018, 10), M.plastic, burner, 'strobe-base'), f2, 0.025, -f2);
  const strobe = at(mesh(new THREE.SphereGeometry(0.014, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), strobeMat, burner, 'strobe-lens'), f2, 0.034, -f2);
  // the instrument pack (altimeter, variometer, envelope temperature) clipped to the front rim: 15 x 10 cm
  const panelMat = new THREE.MeshBasicMaterial({ color: 0x20262c, toneMapped: false });
  const pack = new THREE.Group(); pack.name = 'instrument-pack'; pack.position.set(-0.05, B.top + B.rim * 2 + 0.05, -hd + T / 2 + 0.02); pack.rotation.x = -0.5; group.add(pack);
  mesh(new THREE.BoxGeometry(0.15, 0.1, 0.035), M.plastic, pack, 'instrument-case');
  at(mesh(new THREE.PlaneGeometry(0.12, 0.065), panelMat, pack, 'instruments'), 0, 0.005, 0.0181);
  at(mesh(new THREE.BoxGeometry(0.04, 0.06, 0.05), M.plastic, pack, 'instrument-clamp'), 0, -0.07, -0.01);
  // ---- fuel hoses: from each cylinder's valve up along its corner pole to the burner on that side
  if (D.hoses && tankTops.length) tankTops.forEach((top, i) => {
    const [sx, sz] = CORNERS[i], foot = poleFoot(sx, sz), tip = poleTop(sx, sz), pole = (k) => foot.clone().lerp(tip, k).add(new THREE.Vector3(-sx * 0.05, 0, -sz * 0.05));
    const pts = [top.clone().add(new THREE.Vector3(-sx * 0.03, 0.05, 0)), top.clone().add(new THREE.Vector3(-sx * 0.02, 0.2, -sz * 0.03)), pole(0.08), pole(0.45), pole(0.85), new THREE.Vector3(sx * BURNER.x, BURNER.y, sz * 0.05)];
    mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), Math.round(D.hoses * 1.3), 0.011, D.hoses > 12 ? 5 : 4, false), M.hose, group, 'fuel-hose');
  });

  // ---- people: pilot at the front (by the instruments), passengers in the other spots
  const people = [];
  const anchors = {}, spots = PEOPLE_SPOTS;
  const anchor = (name, x, y, z) => { const o = new THREE.Object3D(); o.name = name; o.position.set(x, y, z); group.add(o); anchors[name] = o; return o; };
  anchor('seatMount', spots[0][0], B.floor, spots[0][1]);   // where the pilot stands (feet on the basket floor)
  anchors.spots = spots.map(([x, z], i) => anchor(i ? `spot${i}` : 'pilotSpot', x, B.floor, z));
  anchor('burner', 0, BURNER.y, 0); anchor('basket', 0, B.top, 0); anchor('top', 0, MOUTH_Y + ENVELOPE.height, 0);
  if (D.people) {
    const coats = [0x8a2b2b, 0x2b5a8a, 0x3c7a4a, 0x8a6a2b];
    spots.forEach(([x, z], i) => {
      const p = new THREE.Group(); p.name = i ? 'passenger' : 'pilot'; group.add(p);
      const coat = std(coats[i], { roughness: 0.85 }); const seg = D.seg > 10 ? 12 : 8;
      const legs = mesh(new THREE.CylinderGeometry(0.13, 0.12, 0.8, seg), M.pants, p, 'legs'); legs.position.y = 0.4;
      const body = mesh(new THREE.CapsuleGeometry(0.17, 0.42, 3, seg), coat, p, 'torso'); body.position.y = 1.09;
      const head = mesh(new THREE.SphereGeometry(0.11, seg, seg >> 1), M.skin, p, 'head'); head.position.y = 1.56;
      const hat = mesh(new THREE.SphereGeometry(0.115, seg, seg >> 1, 0, Math.PI * 2, 0, Math.PI / 2), i ? M.hair : M.leather, p, 'hat'); hat.position.y = 1.58;
      p.position.set(x, B.floor, z); p.rotation.y = Math.atan2(x, -z) + Math.PI;   // facing out a little
      p.userData = { legs, body, head, hat };
      people.push(p);
    });
  }
  // ---- registration on two opposite sides at the widest part (decals on the envelope)
  const marks = [];
  {
    const cols = 10, rows = 3, span = 0.11, tc = T_EQUATOR, dt = 0.045;
    for (const center of [0.25, 0.75]) {
      const pos = [], uv = [], idx = [], p = new THREE.Vector3();
      for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) {
        const f = center + (c / cols - 0.5) * span, t = tc + dt - (2 * dt) * (r / rows);
        envelopePoint(Math.floor(f * n), (f * n) % 1, t, n, p); p.multiplyScalar(1.006);
        pos.push(p.x, p.y, p.z); uv.push(1 - c / cols, 1 - r / rows);
      }
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const a = r * (cols + 1) + c, b = a + 1, d = a + cols + 1, e = d + 1; idx.push(a, b, e, a, e, d); }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
      marks.push(mesh(geo, M.marks, group, 'registration'));
    }
  }

  // few draw calls: the basket and burner merge by material on every level, the rest at medium and low
  mergeStill(basket, ['basket-walls', 'basket-floor']);
  mergeStill(burner, ['flame', 'pilot-light', 'strobe-lens']);
  if (D.merge) mergeStill(group, ['turn-vent-left', 'turn-vent-right', 'turn-flap-left', 'turn-flap-right', 'registration']);

  // ---- paint and liveries
  for (const k of ['envelope', 'skirt', 'basket']) M[k].userData.livery = 'balloon';
  function setLivery(l, { envelopeTex, marksTex }) {
    M.envelope.map = envelopeTex; M.envelope.needsUpdate = true;
    M.tape.color.setHex(l.colors.accent); if (M.tapeLine) M.tapeLine.color.setHex(l.colors.accent);
    M.marks.map = marksTex; M.marks.needsUpdate = true; for (const m of marks) m.visible = !!marksTex;
  }
  /** Close-up maps on (default) or off (flat roughness, no normal maps). */
  function setDetail(on) { for (const d of detail) { Object.assign(d.m, on ? d.on : d.off); d.m.needsUpdate = true; } }
  function pose(p) {
    // the parachute: drawn down and gathered in as the vent line is pulled (a ring of sky opens round it)
    const s = 1 - PARACHUTE.gather * p.vent;
    vent.position.y = ventTop - PARACHUTE.inset - p.vent * PARACHUTE.drop; vent.scale.set(s, s, s);
    if (shrouds) {
      const a = shrouds.geometry.attributes.position;
      paraEdge.forEach((e, i) => { a.setXYZ(i * 2, e.x * s, (e.y - ventTop) * s + vent.position.y, e.z * s); const f = shroudFeet[i]; a.setXYZ(i * 2 + 1, f.x, f.y, f.z); });
      a.needsUpdate = true;
      const v = ventLine.geometry.attributes.position; v.setXYZ(0, 0, vent.position.y - 0.02, 0); v.setXYZ(1, -f2, BURNER.y + 0.02, -f2); v.needsUpdate = true;
    }
    setVent(turnVents[0], Math.max(0, -p.turn)); setVent(turnVents[1], Math.max(0, p.turn));
    const on = p.flame > 0.02;
    flames.forEach((f, i) => {
      f.visible = on;
      const flick = 1 + 0.12 * Math.sin(p.time * 37 + i * 2.1) + 0.08 * Math.sin(p.time * 61 + i);
      f.scale.set(0.8 + 0.4 * p.flame, Math.max(0.01, p.flame * 2.6 * flick), 0.8 + 0.4 * p.flame);
    });
    flameMat.opacity = Math.min(1, p.flame * 1.2);
    for (const pl of pilots) pl.visible = p.pilotLight;
    strobeMat.color.setHex(p.lit.strobe ? 0xffffff : 0x5a5a5a);
    panelMat.color.setHex(p.lit.panel ? 0x9fe8b0 : 0x20262c);
    people.forEach((q, i) => {
      q.visible = (i === 0 && p.pilot !== false) || (i > 0 && i <= p.crew);
      const sit = p.pose === 'seated', u = q.userData;
      u.legs.scale.y = sit ? 0.55 : 1; u.legs.position.y = sit ? 0.23 : 0.4;
      u.body.position.y = sit ? 0.72 : 1.09; u.head.position.y = sit ? 1.19 : 1.56; u.hat.position.y = sit ? 1.21 : 1.58;
    });
  }
  return { group, pose, setLivery, setDetail, materials: M, liveryMeshes, flames, people, burner, basket, anchors, groundY: 0, parts: { ...parts, vent, turnVents, strobe, pack } };
}
