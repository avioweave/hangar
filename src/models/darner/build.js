// build.js - one level of detail of Darner, built as smooth lofted meshes: the envelope (a body of revolution in coated
// fabric with seam lines, nose battens and a mooring spindle, load patches and suspension cables, helium and air
// ballonet valves), four airfoil fins with hinged rudders and elevators and their bracing wires, a bumper under the
// lower fin, the lofted gondola (a thick shell with a wraparound windscreen, side windows in rubber gaskets, a door,
// skin panels; inside at high detail: floor, ceiling, crew and passenger seats, panel, elevator wheel, pedals,
// cabinet, a cabin light), two swiveling ducted propellers on streamlined outriggers, the landing wheel, the ground
// crew's nose lines, lights, the registration and the people aboard (walkers drawn from walk-system data).
// Returns { group, pose(p), setLivery(livery, textures), setWalkers(list), setDetail(on), materials, parts, anchors }.
import * as THREE from 'three';
import { ENVELOPE, TAIL_Z, radiusAt, radiusAtZ, envelopePoint, GONDOLA, SIDE_ROWS, gondolaRing, gondolaStations, gondolaSection, ringIndex, openingAt, ENGINE, FIN, FIN_ANGLES, SEATS, SEAT, PANEL, CABINET, NOSE_LINES, SUSPENSION, catenary } from './shape.js';
import { LIMITS } from './state.js';
import { glowSprite, dimColor } from '../needle/textures.js';
import { mergeGeometries, mergeStill } from '../needle/lod.js';
import { atlasUV, atlasFor } from '../../common/livery-design.js';
import { environmentTexture } from '../../common/surface-detail.js';
import { normalsFromHeight } from '../skein/textures.js';

export const DARNER_DETAIL = {
  high: { around: 48, along: 64, interior: true, battens: true, figures: true, duct: 28, lens: [10, 8], glass: 0.22, merge: false, simple: false, bow: 10, stern: 7, step: 0.35, arc: 4, cut: true, finSpan: 6, finChord: 10, blades: 5, lines: 'all', maps: true },
  medium: { around: 28, along: 34, interior: false, battens: true, figures: false, duct: 16, lens: [6, 4], glass: 0.62, merge: true, simple: false, bow: 6, stern: 4, step: 0.7, arc: 2, cut: true, finSpan: 3, finChord: 6, blades: 5, lines: 'main', maps: true },
  low: { around: 14, along: 16, interior: false, battens: false, figures: false, duct: 8, lens: null, glass: 1, merge: true, simple: true, bow: 3, stern: 2, step: 1.3, arc: 1, cut: false, finSpan: 1, finChord: 3, blades: 3, lines: 'none', maps: false },
};
const LAYOUT = atlasFor('blimp');
const lu = (asset, u, v) => atlasUV(asset, Math.min(1, Math.max(0, u)), Math.min(1, Math.max(0, v)), LAYOUT);
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

// ---- close-up maps, made once in pure JS: envelope seams (a coated-fabric gore every 1/24 round) and gondola skin
// panels (seams and flush rivet rows), as half-float normal maps plus roughness
let MAPS = null;
export function darnerMaps() {
  if (MAPS) return MAPS;
  const tex = (data, W, H) => {
    const half = data instanceof Float32Array, t = half ? new THREE.DataTexture(Uint16Array.from(data, (v) => THREE.DataUtils.toHalfFloat(v)), W, H, THREE.RGBAFormat, THREE.HalfFloatType) : new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
    Object.assign(t, { colorSpace: THREE.NoColorSpace, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 8 });
    t.needsUpdate = true; return t;
  };
  const sm = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
  const gray = (v, W, H) => { const o = new Uint8Array(W * H * 4); for (let i = 0; i < W * H; i++) { const g = Math.round(Math.min(1, Math.max(0, v[i])) * 255); o[i * 4] = o[i * 4 + 1] = o[i * 4 + 2] = g; o[i * 4 + 3] = 255; } return o; };
  // envelope: one gore (about 1.7 m round) by 4 m along; a welded seam (2 cm, raised 1 mm) on the gore edge, a faint
  // cross seam where the panels join
  {
    const W = 128, H = 128, gw = 1.7, gl = 4, h = new Float32Array(W * H), r = new Float32Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const u = (x + 0.5) / W, v = (y + 0.5) / H, du = Math.min(u, 1 - u) * gw, dv = Math.min(v, 1 - v) * gl, i = y * W + x;
      const s = 1 - sm(0.006, 0.014, du), c = 1 - sm(0.005, 0.012, dv);
      h[i] = 0.001 * Math.max(s, c * 0.6) + 0.0015 * Math.sin(Math.PI * u) * 0.3; r[i] = 0.4 + 0.08 * Math.max(s, c);
    }
    MAPS = { envelope: { normal: tex(normalsFromHeight(h, W, H, gw, gl, 1, true), W, H), rough: tex(gray(r, W, H), W, H), gw, gl } };
  }
  // gondola skin: 0.9 m x 0.55 m panels, recessed seams with flush rivet rows beside them
  {
    const W = 256, H = 160, pw = 0.9, ph = 0.55, h = new Float32Array(W * H), r = new Float32Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const u = (x + 0.5) / W, v = (y + 0.5) / H, du = Math.min(u, 1 - u) * pw, dv = Math.min(v, 1 - v) * ph, i = y * W + x;
      const seam = 1 - sm(0.0015, 0.004, Math.min(du, dv));
      const rv = (d, along, pitch) => { const k = ((along % pitch) + pitch) % pitch - pitch / 2, e = Math.hypot(d - 0.014, k); return 1 - sm(0.0018, 0.003, e); };
      const rivet = Math.max(rv(du, v * ph, 0.045), rv(dv, u * pw, 0.045));
      h[i] = -0.0007 * seam + 0.00012 * rivet; r[i] = 0.3 + 0.12 * seam + 0.05 * rivet;
    }
    MAPS.skin = { normal: tex(normalsFromHeight(h, W, H, pw, ph, 1, true), W, H), rough: tex(gray(r, W, H), W, H), pw, ph };
  }
  return MAPS;
}
const rep = (t, x, y) => { const c = t.clone(); c.repeat.set(x, y); c.needsUpdate = true; return c; };

/** Merge a group's direct child meshes that share a name and a material into one mesh of that name (fewer draws,
 * names kept for apps and tests). Meshes with userData.keep and the names in `keep` stay as they are. */
export function mergeByName(group, keep = []) {
  const buckets = new Map();
  for (const m of [...group.children]) {
    if (!m.isMesh || m.userData.keep || keep.includes(m.name) || Array.isArray(m.material)) continue;
    const key = m.name + '|' + m.material.uuid + '|' + Object.keys(m.geometry.attributes).sort().join(',') + '|' + !!m.geometry.index;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(m);
  }
  for (const list of buckets.values()) {
    if (list.length < 2) continue;
    const geos = list.map((m) => { m.updateMatrix(); const g = m.geometry.clone(); g.applyMatrix4(m.matrix); return g; });
    const merged = new THREE.Mesh(mergeGeometries(geos), list[0].material); merged.name = list[0].name;
    for (const m of list) { group.remove(m); m.geometry.dispose(); }
    for (const g of geos) g.dispose();
    group.add(merged);
  }
}

/** A person: legs, torso, head, hair; pose('standing' | 'seated'). Feet (standing) or hips (seated) at the origin. */
function makeFigure(M, coat, seg = 10) {
  const g = new THREE.Group(); g.name = 'figure';
  const add = (geo, mat, name) => { const m = new THREE.Mesh(geo, mat); m.name = name; g.add(m); return m; };
  const thighs = add(new THREE.CapsuleGeometry(0.08, 0.3, 2, seg), M.pants, 'thighs'); thighs.rotation.x = Math.PI / 2; thighs.scale.set(2.1, 1, 1);
  const shins = add(new THREE.CapsuleGeometry(0.065, 0.32, 2, seg), M.pants, 'shins'); shins.scale.set(2.2, 1, 1);
  const legs = add(new THREE.CylinderGeometry(0.14, 0.12, 0.86, seg), M.pants, 'legs');
  const torso = add(new THREE.CapsuleGeometry(0.17, 0.4, 3, seg), coat, 'torso');
  const head = add(new THREE.SphereGeometry(0.105, seg, seg >> 1), M.skin, 'head');
  const hair = add(new THREE.SphereGeometry(0.11, seg, seg >> 1, 0, Math.PI * 2, 0, Math.PI / 2.2), M.hair, 'hair');
  g.userData.pose = (p) => {
    const sit = p === 'seated';
    legs.visible = !sit; thighs.visible = sit; shins.visible = sit;
    if (sit) {   // hips at the origin (the seat cushion), knees forward, shins down to the floor
      thighs.position.set(0, 0.06, -0.2); shins.position.set(0, -0.2, -0.43);
      torso.position.set(0, 0.42, 0.06); head.position.set(0, 0.88, 0.04); hair.position.set(0, 0.9, 0.05);
    } else {
      legs.position.set(0, 0.43, 0); torso.position.set(0, 1.12, 0); head.position.set(0, 1.58, 0); hair.position.set(0, 1.6, 0.01);
    }
  };
  g.userData.pose('standing');
  return g;
}

/** Indexed geometry from position (and optional uv / liveryUv) arrays and quads [a, b, c, d] (counter-clockwise seen from outside). */
function quadGeo(pos, quads, { uv = null, luv = null, normals = true } = {}) {
  // (zero-area triangles - where a loft ring closes to a point or side rows meet a corner - are left out)
  const P = (i) => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]], area2 = (i, j, k) => {
    const a = P(i), b = P(j), c = P(k), u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    return Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]);
  };
  const idx = []; for (const [a, b, c, d] of quads) { if (area2(a, b, c) > 1e-9) idx.push(a, b, c); if (area2(a, c, d) > 1e-9) idx.push(a, c, d); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (luv) g.setAttribute('liveryUv', new THREE.Float32BufferAttribute(luv, 2));
  g.setIndex(idx); if (normals) g.computeVertexNormals();
  return g;
}

export function buildDarnerLevel(D, { noseLines = true } = {}) {
  const group = new THREE.Group();
  const MP = D.maps ? darnerMaps() : null, env = environmentTexture();
  const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0, ...extra });
  const metal = (color, roughness) => std(color, { metalness: 1, roughness, envMap: env, envMapIntensity: 0.9 });
  const phys = (color, o) => new THREE.MeshPhysicalMaterial({ color, metalness: 0, envMap: env, envMapIntensity: 0.6, ...o });
  const mesh = (geo, mat, parent = group, name = '') => { const m = new THREE.Mesh(geo, mat); m.name = name; parent.add(m); return m; };
  const at = (m, x, y, z) => { m.position.set(x, y, z); return m; };
  const G = GONDOLA, E = ENVELOPE;
  const M = {
    // coated envelope fabric: a light sheen, welded seams in the normal map
    envelope: phys(0xffffff, { roughness: 0.4, clearcoat: 0.25, clearcoatRoughness: 0.35, sheen: 0.15, sheenRoughness: 0.6, sheenColor: new THREE.Color(0xffffff) }),
    patch: phys(0xe2e3e0, { roughness: 0.55, side: THREE.DoubleSide }),
    // fins: fabric-covered frames, painted
    fin: phys(0xffffff, { roughness: 0.42, clearcoat: 0.2, side: THREE.DoubleSide }), control: phys(0xffffff, { roughness: 0.42, clearcoat: 0.2, side: THREE.DoubleSide }),
    // gondola: painted composite skin with a clear coat, two tones
    skin: phys(0xffffff, { roughness: 0.32, clearcoat: 0.5, clearcoatRoughness: 0.12 }), lower: phys(0x1548ac, { roughness: 0.32, clearcoat: 0.5, clearcoatRoughness: 0.12 }),
    duct: phys(0x1548ac, { roughness: 0.36, clearcoat: 0.4, side: THREE.DoubleSide }),
    nose: metal(0xb8bcc2, 0.35), batten: phys(0xd6d8da, { roughness: 0.45, clearcoat: 0.3 }), metal: metal(0xc4c8cd, 0.32), steel: metal(0xd0d3d6, 0.28),
    gasket: std(0x141518, { roughness: 0.85, side: THREE.DoubleSide }), frame: std(0x24272c, { roughness: 0.6, side: THREE.DoubleSide }),
    trim: std(D.interior ? 0xc9cbc6 : 0x15181c, { roughness: 0.85, side: THREE.DoubleSide }), floorIn: std(D.interior ? 0x3a3f46 : 0x15181c, { roughness: 0.95, side: THREE.DoubleSide }),
    glass: new THREE.MeshPhysicalMaterial({ color: D.glass >= 1 ? 0x1b2633 : 0x2a4256, roughness: 0.06, metalness: 0, envMap: env, envMapIntensity: 1, transparent: D.glass < 1, opacity: D.glass, depthWrite: D.glass >= 1, side: D.glass < 1 ? THREE.DoubleSide : THREE.FrontSide }),
    seat: std(0x34465e, { roughness: 0.95 }), seatBase: metal(0x6b7078, 0.4), panel: std(0x24272c, { roughness: 0.7 }),
    screen: new THREE.MeshBasicMaterial({ color: 0x0c1a24, toneMapped: false }), lamp: new THREE.MeshBasicMaterial({ color: 0x6a6a64, toneMapped: false }),
    dark: std(0x15181c, { roughness: 0.9, side: THREE.DoubleSide }), cabinet: std(0x9a9d98, { roughness: 0.8 }), tire: std(0x1c1d20, { roughness: 0.9 }),
    pod: phys(0xdedfe0, { roughness: 0.35, clearcoat: 0.4 }), blade: std(0x2a2d31, { roughness: 0.45, side: THREE.DoubleSide, transparent: true }),
    disc: new THREE.MeshBasicMaterial({ color: 0x4a4e55, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }),
    skinFace: std(0xd9a47c, { roughness: 0.8 }), hair: std(0x3a2a20, { roughness: 0.9 }), pants: std(0x2d3540, { roughness: 0.9 }),
    marks: new THREE.MeshStandardMaterial({ transparent: true, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -3, depthWrite: false, side: THREE.DoubleSide }),
  };
  M.skin.userData.role = 'base'; M.envelope.userData.role = 'base'; M.fin.userData.role = 'base'; M.lower.userData.role = 'stripe'; M.duct.userData.role = 'accent';
  for (const k of ['envelope', 'fin', 'control', 'skin', 'lower']) M[k].userData.livery = 'blimp';
  const PM = { pants: M.pants, skin: M.skinFace, hair: M.hair };
  const parts = {}, detail = [];
  const withMaps = (m, set, rx, ry, scale = 1) => {
    if (!set) return;
    const on = { normalMap: rep(set.normal, rx, ry), roughnessMap: rep(set.rough, rx, ry), roughness: 1, normalScale: new THREE.Vector2(scale, scale) };
    detail.push({ m, on, off: { normalMap: null, roughnessMap: null, roughness: m.roughness, normalScale: new THREE.Vector2(1, 1) } }); Object.assign(m, on);
  };
  if (MP) {
    withMaps(M.envelope, MP.envelope, 24, E.length / MP.envelope.gl, 1);   // (u round 0..1: 24 gores; v nose..tail)
    for (const k of ['skin', 'lower']) withMaps(M[k], MP.skin, 1 / MP.skin.pw, 1 / MP.skin.ph, 1);
  }

  // ---- envelope: a body of revolution along z; u = the way round (0 top, 0.25 right), v = nose .. tail.
  // liveryUv: each side is the Fleet 'envelope' picture seen from outside (U forward -> aft, V top -> bottom)
  {
    const S = D.along, R = D.around, pos = [], nrm = [], uv = [], luv = [], idx = [];
    const tOf = (i) => 0.5 - 0.5 * Math.cos(Math.PI * i / S);
    for (let i = 0; i <= S; i++) {
      const t = tOf(i), r = radiusAt(t), z = E.noseZ + t * E.length, h = 1e-4;
      const dr = (radiusAt(Math.min(1, t + h)) - radiusAt(Math.max(0, t - h))) / (2 * h * E.length);
      for (let j = 0; j <= R; j++) {
        const u = j / R, a = u * Math.PI * 2, sx = Math.sin(a), cy = Math.cos(a);
        pos.push(sx * r, E.axisY + cy * r, z);
        const n = V3(sx, cy, -dr); if (i === 0) n.set(0, 0, -1); if (i === S) n.set(0, 0, 1); n.normalize();
        nrm.push(n.x, n.y, n.z); uv.push(u, t);
        const l = lu('envelope', t, u <= 0.5 ? u * 2 : (1 - u) * 2); luv.push(l[0], l[1]);
      }
    }
    for (let i = 0; i < S; i++) for (let j = 0; j < R; j++) { const a = i * (R + 1) + j, b = a + 1, c = a + R + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('liveryUv', new THREE.Float32BufferAttribute(luv, 2)); geo.setIndex(idx);
    mesh(geo, M.envelope, group, 'envelope');
  }
  // the nose cone (the mast fitting: a cup with a spindle) and the nose battens (stiffeners the mast pulls on)
  {
    const seg = D.simple ? 10 : 24;
    const prof = [[0, 0.62], [0.12, 0.6], [0.16, 0.42], [0.46, 0.18], [0.56, 0.02], [0.5, 0]].map(([r, y]) => new THREE.Vector2(r, y));
    const cone = mesh(new THREE.LatheGeometry(prof, seg), M.nose, group, 'mooring-cone');
    cone.rotation.x = -Math.PI / 2; cone.position.set(0, E.axisY, E.noseZ + 0.12);
    if (D.battens) {
      const n = 16, steps = 10, w = 0.05, tEnd = 0.1, pos = [], quads = [];
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2, b0 = pos.length / 3;
        for (let s = 0; s <= steps; s++) {
          const t = 0.012 + (tEnd - 0.012) * (s / steps), r = radiusAt(t) + 0.04, z = E.noseZ + t * E.length, taper = 1 - 0.6 * (s / steps);
          for (const o of [-w * taper, w * taper]) { const aa = a + o / Math.max(0.3, r); pos.push(Math.sin(aa) * r, E.axisY + Math.cos(aa) * r, z); }
        }
        for (let s = 0; s < steps; s++) { const q = b0 + s * 2; quads.push([q, q + 1, q + 3, q + 2]); }
      }
      M.batten.side = THREE.DoubleSide; mesh(quadGeo(pos, quads), M.batten, group, 'nose-battens');
    }
  }
  // load patches on the underside (the suspension cables pull on them; the scalloped curtain line between them) and
  // helium valves on top, air (ballonet) valves underneath
  if (!D.simple) {
    const pos = [], quads = [];
    const patch = (a0, z0, wa, wz, lift = 0.012, n = 4) => {
      const b = pos.length / 3;
      for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { const a = a0 + (j / n - 0.5) * wa, z = z0 + (i / n - 0.5) * wz * (1 - 0.35 * Math.abs(j / n - 0.5) * 2); pos.push(...envelopePoint(a, z, lift)); }
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const q = b + i * (n + 1) + j; quads.push([q, q + n + 1, q + n + 2, q + 1]); }
    };
    for (const s of SUSPENSION) patch(s.angle, s.z, 0.12, 0.9);
    for (const sd of [-1, 1]) { const a = sd * (Math.PI - 0.62); for (let z = -9.6; z < 8.6; z += 0.6) patch(a, z, 0.02, 0.62, 0.008, 1); }   // the curtain line
    const g = quadGeo(pos, quads);
    g.index.array.reverse(); g.computeVertexNormals();   // (wound to face outward)
    mesh(g, M.patch, group, 'load-patches');
    const valve = (a, z, r, name) => {
      const p = V3(...envelopePoint(a, z, 0.01)), n = V3(Math.sin(a), Math.cos(a), 0);
      const ring = mesh(new THREE.TorusGeometry(r, 0.035, 4, 16), M.metal, group, name + '-ring'); ring.position.copy(p); ring.lookAt(p.clone().add(n));
      const disc = mesh(new THREE.CylinderGeometry(r * 0.9, r * 0.9, 0.05, 16), M.metal, group, name); disc.position.copy(p).addScaledVector(n, 0.02); disc.quaternion.setFromUnitVectors(V3(0, 1, 0), n);
    };
    valve(0, 0.5, 0.32, 'helium-valve'); valve(0, 7, 0.32, 'helium-valve');
    valve(Math.PI - 0.32, -8, 0.28, 'air-valve'); valve(-(Math.PI - 0.32), 9, 0.28, 'air-valve');
  }

  // ---- fins: lofted airfoil sections (a fixed fin and a hinged control surface: rudders top and bottom, elevators on
  // the sides). Drawn in the fin's plane: x = thickness, y = out from the axis, z = along; then turned to its roll angle.
  // liveryUv: the Fleet 'blimpFin' picture (U forward -> aft, V tip -> root), the same on both faces seen from outside.
  const rootV = (z) => Math.max(0.35, radiusAtZ(z) - 0.15);
  const finZ0 = FIN.rootZ0, finZ1 = Math.max(FIN.rootZ1, FIN.tipZ1), finV0 = rootV(FIN.rootZ1);
  const finUV = (z, v) => lu('blimpFin', (z - finZ0) / (finZ1 - finZ0), 1 - (v - finV0) / (FIN.tipR - finV0));
  /** One surface: chord stations c (0 = its front, 1 = its back) between zA(s) and zB(s) at span s; full thickness th(c, s). */
  function finLoft(zA, zB, th) {
    const S = D.finSpan, C = D.finChord, pos = [], uv = [], luv = [], quads = [], ring = 2 * C + 2;
    for (let i = 0; i <= S; i++) {
      const s = i / S;
      for (let k = 0; k < ring; k++) {
        const top = k <= C, c = top ? k / C : 1 - (k - C - 1) / C, side = top ? 1 : -1;
        const za = zA(s), zb = zB(s), cc = 0.5 - 0.5 * Math.cos(Math.PI * c), z = za + (zb - za) * cc, v = rootV(z) + (FIN.tipR - rootV(z)) * s;
        pos.push(side * th(cc, s) / 2, v, z); uv.push(z, v); const l = finUV(z, v); luv.push(l[0], l[1]);
      }
    }
    for (let i = 0; i < S; i++) for (let k = 0; k < ring; k++) { const a = i * ring + k, b = i * ring + (k + 1) % ring; quads.push([a, b, b + ring, a + ring]); }
    // tip cap: a fan across the last ring (the fin is thin, so a flat cap reads as a rounded tip at this size)
    const tipC = pos.length / 3, last = S * ring; let cx = 0, cy = 0, cz = 0;
    for (let k = 0; k < ring; k++) { cx += pos[(last + k) * 3]; cy += pos[(last + k) * 3 + 1]; cz += pos[(last + k) * 3 + 2]; }
    pos.push(cx / ring, cy / ring, cz / ring); uv.push(cz / ring, cy / ring); { const l = finUV(cz / ring, cy / ring); luv.push(l[0], l[1]); }
    for (let k = 0; k < ring; k++) quads.push([last + k, last + (k + 1) % ring, tipC, tipC]);
    return quadGeo(pos, quads, { uv, luv });
  }
  // a symmetric airfoil (NACA 00xx half thickness for a unit chord at x) about 3.5 % thick (at least 10 cm)
  const naca = (x, t) => 5 * t * (0.2969 * Math.sqrt(Math.max(0, x)) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1015 * x ** 4);
  const zLE = (s) => FIN.rootZ0 + (FIN.tipZ0 - FIN.rootZ0) * s, zTE = (s) => FIN.rootZ1 + (FIN.tipZ1 - FIN.rootZ1) * s, fc = (s) => zTE(s) - zLE(s);
  const tr = (s) => Math.max(0.1, fc(s) * 0.035) / fc(s);
  const thickAt = (zf, s) => 2 * naca((zf - zLE(s)) / fc(s), tr(s)) * fc(s);
  // the fixed fin: the front of the airfoil from the leading edge to the hinge (its back a flat hinge face)
  const fixedGeo = finLoft(zLE, () => FIN.hingeZ - 0.03, (c, s) => Math.max(0.004, thickAt(zLE(s) + c * (FIN.hingeZ - 0.03 - zLE(s)), s)));
  // the control surface: from the hinge (a rounded nose) to the thin trailing edge
  const ctrlGeo = finLoft(() => FIN.hingeZ + 0.02, zTE, (c, s) => { const zf = FIN.hingeZ + 0.02 + c * (zTE(s) - FIN.hingeZ - 0.02); return Math.max(0.006, thickAt(zf, s) * 0.92 * Math.sqrt(Math.min(1, c / 0.05 + 0.02))); });
  ctrlGeo.translate(0, 0, -FIN.hingeZ);
  const fins = {};
  for (const [name, phi] of Object.entries(FIN_ANGLES)) {
    const fg = new THREE.Group(); fg.name = `fin-${name}`; fg.position.set(0, E.axisY, 0); fg.rotation.z = -phi; group.add(fg);
    mesh(fixedGeo, M.fin, fg, 'fin');
    const pivot = new THREE.Group(); pivot.name = name === 'top' || name === 'bottom' ? `rudder-${name}` : `elevator-${name}`; pivot.position.set(0, 0, FIN.hingeZ); fg.add(pivot);
    mesh(ctrlGeo, M.control, pivot, pivot.name);
    if (!D.simple) {   // hinge fittings along the hinge line
      for (let s = 0.15; s < 1; s += 0.28) { const v = rootV(FIN.hingeZ) + (FIN.tipR - rootV(FIN.hingeZ)) * s; at(mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.16, 6), M.metal, fg, 'hinge'), 0, v, FIN.hingeZ - 0.01); }
    }
    if (name === 'bottom') {   // the tail bumper: a small wheel in a fork under the lower fin's tip (it touches first when the tail swings low)
      const bz = (FIN.tipZ0 + FIN.tipZ1) / 2 - 0.6, bv = FIN.tipR + 0.22;
      const tire = at(mesh(new THREE.TorusGeometry(0.15, 0.06, D.simple ? 4 : 8, D.simple ? 6 : 16), M.tire, fg, 'tail-bumper'), 0, bv, bz); tire.rotation.y = Math.PI / 2;
      if (!D.simple) for (const sx of [-1, 1]) { const f = at(mesh(new THREE.BoxGeometry(0.03, 0.3, 0.06), M.metal, fg, 'tail-bumper-fork'), sx * 0.06, FIN.tipR + 0.1, bz); f.rotation.x = 0; }
    }
    fins[name] = { group: fg, pivot };
  }
  parts.fins = fins;
  // fin bracing wires: from each fin, on both faces, forward and aft down to the envelope
  if (D.lines === 'all') {
    const pts = [];
    for (const phi of Object.values(FIN_ANGLES)) for (const sd of [-1, 1]) for (const [zf, ze] of [[FIN.tipZ0 + 0.8, FIN.rootZ0 - 1.5], [FIN.hingeZ - 0.4, FIN.hingeZ + 1.2]]) {
      const v = rootV(zf) + (FIN.tipR - rootV(zf)) * 0.62, a = phi + sd * 0.42;
      const p = [0, v, zf].slice(); const rot = (x, y) => [x * Math.cos(-phi) - y * Math.sin(-phi), x * Math.sin(-phi) + y * Math.cos(-phi)];
      const [px, py] = rot(sd * 0.06, v); const q = envelopePoint(a, ze, 0.01);
      pts.push(V3(px, E.axisY + py, p[2]), V3(...q));
    }
    const l = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x3a3d42 })); l.name = 'fin-bracing'; group.add(l);
  }

  // ---- gondola: the lofted shell. Every quad is skin (outer, painted: base above the sills, stripe below) and inner
  // skin, or an opening: windscreen and windows get rubber-gasket reveals and glass at mid-wall; the door's quads go
  // into the door. Low detail paints the window quads as dark glass instead.
  const arc = D.arc, RI = ringIndex(arc), zs = gondolaStations({ bow: D.bow, stern: D.stern, step: D.step });
  const ringsO = zs.map((z) => gondolaRing(z, 0, arc)), ringsI = zs.map((z) => gondolaRing(z, G.wall, arc)), NR = RI.len;
  const sideOf = (j) => (j >= RI.right(0) && j < RI.right(RI.rows - 1) ? ['right', j - RI.right(0)] : j >= RI.left(RI.rows - 1) && j < RI.left(0) ? ['left', RI.left(0) - j - 1] : null);
  const kindOf = (i, j) => { const s = sideOf(j); return s ? openingAt(zs[i], zs[i + 1], s[0], s[1]) : null; };
  // girth arc length per ring (for the skin panel uv) and the livery picture uv
  const girth = ringsO.map((r) => { const out = [0]; for (let j = 1; j < r.length; j++) out.push(out[j - 1] + Math.hypot(r[j][0] - r[j - 1][0], r[j][1] - r[j - 1][1])); return out; });
  const gLen = G.rear - G.front, gH = G.roof - G.belly;
  {
    const buckets = {}, B = (k) => (buckets[k] = buckets[k] || { pos: [], uv: [], luv: [], quads: [] });
    const vert = (b, i, j, inner) => {
      const r = inner ? ringsI[i][j] : ringsO[i][j], z = zs[i]; b.pos.push(r[0], r[1], z); b.uv.push(z, girth[i][j]);
      const l = lu('gondola', (z - G.front) / gLen, (G.roof - r[1]) / gH); b.luv.push(l[0], l[1]); return b.pos.length / 3 - 1;
    };
    const quad = (key, i, j, inner) => {
      const b = B(key), j1 = (j + 1) % NR, a = vert(b, i, j, inner), c = vert(b, i + 1, j, inner), d = vert(b, i + 1, j1, inner), e = vert(b, i, j1, inner);
      b.quads.push(inner ? [a, c, d, e] : [a, e, d, c]);   // (outer faces out, inner faces into the cabin)
    };
    const doorB = { pos: [], uv: [], luv: [], quads: [] };
    const tone = (i, j) => ((ringsO[i][j][1] + ringsO[i][(j + 1) % NR][1]) / 2 < G.sill - 0.01 ? 'lower' : 'skin');
    for (let i = 0; i + 1 < zs.length; i++) for (let j = 0; j < NR; j++) {
      const k = kindOf(i, j);
      if (!k) { quad(tone(i, j), i, j, false); if (D.cut) quad(D.interior ? 'trim' : 'dark', i, j, true); continue; }
      if (!D.cut) { quad(k === 'door' ? 'door' : 'glass', i, j, false); continue; }
      if (k === 'door') continue;   // (built below as the door)
      // glass at mid-wall
      const b = B('glass'), j1 = (j + 1) % NR, mid = (ii, jj) => { const o = ringsO[ii][jj], n = ringsI[ii][jj]; b.pos.push((o[0] + n[0]) / 2, (o[1] + n[1]) / 2, zs[ii]); b.uv.push(0, 0); b.luv.push(0, 0); return b.pos.length / 3 - 1; };
      b.quads.push([mid(i, j), mid(i, j1), mid(i + 1, j1), mid(i + 1, j)]);
    }
    // reveals: round every opening, joining the outer and inner skins (the window and windscreen reveals are the
    // rubber gasket; the door frame is painted trim)
    if (D.cut) for (let i = 0; i + 1 < zs.length; i++) for (let j = 0; j < NR; j++) {
      const k = kindOf(i, j); if (!k) continue;
      const key = k === 'door' ? 'frame' : 'gasket', j1 = (j + 1) % NR, jm = (j - 1 + NR) % NR;
      const edge = (i0, ja, i1, jb) => {   // the reveal on the edge (i0, ja) -> (i1, jb), facing into the opening
        const b = B(key), o0 = vert(b, i0, ja, false), o1 = vert(b, i1, jb, false), n1 = vert(b, i1, jb, true), n0 = vert(b, i0, ja, true);
        b.quads.push([o0, n0, n1, o1]);
      };
      if (i === 0 || kindOf(i - 1, j) !== k) edge(i, j1, i, j);           // front edge
      if (i + 2 > zs.length - 1 || kindOf(i + 1, j) !== k) edge(i + 1, j, i + 1, j1);   // back edge
      if (kindOf(i, jm) !== k) edge(i, j, i + 1, j);                       // edge toward the lower ring index
      if (kindOf(i, j1) !== k) edge(i + 1, j1, i, j1);                     // edge toward the higher ring index
    }
    // the door: its outer and inner skin and its four edges, in the door's own frame (the hinge at its front edge)
    {
      const d0 = G.door.z0, s = G.door.side, hx = s * G.halfW, gap = 0.006;
      const rows = SIDE_ROWS.map((y) => y).filter((y) => y >= G.floor - 1e-9 && y <= G.door.top + 1e-9);
      const y0 = Math.max(rows[0], gondolaSection(0).yb + gondolaSection(0).rc) + gap, y1 = G.door.top - gap, z0 = gap, z1 = G.door.z1 - d0 - gap;
      const xo = 0, xi = -s * G.wall, v = (x, y, z) => { doorB.pos.push(x, y, z); doorB.uv.push(z + d0, y); const l = lu('gondola', (z + d0 - G.front) / gLen, (G.roof - y) / gH); doorB.luv.push(l[0], l[1]); return doorB.pos.length / 3 - 1; };
      const box = [[xo, y0, z0], [xo, y1, z0], [xo, y1, z1], [xo, y0, z1], [xi, y0, z0], [xi, y1, z0], [xi, y1, z1], [xi, y0, z1]].map((p) => v(...p));
      const f = s > 0 ? (q) => q : (q) => [q[0], q[3], q[2], q[1]];
      doorB.outer = [f([box[0], box[3], box[2], box[1]])]; doorB.innerQ = [f([box[4], box[5], box[6], box[7]])];
      doorB.edges = [f([box[0], box[1], box[5], box[4]]), f([box[3], box[7], box[6], box[2]]), f([box[1], box[2], box[6], box[5]]), f([box[0], box[4], box[7], box[3]])];
      void hx;
    }
    const gm = {};
    for (const [key, b] of Object.entries(buckets)) {
      const livery = key === 'skin' || key === 'lower' || key === 'door';
      gm[key] = mesh(quadGeo(b.pos, b.quads, { uv: b.uv, luv: livery ? b.luv : null }), key === 'door' ? M.skin : M[key], group, `gondola-${key}`);
    }
    parts.gondolaMeshes = gm;
    // the door group (pivot on the hinge line, the outer skin's front edge)
    const pivot = new THREE.Group(); pivot.name = 'door'; pivot.position.set(G.door.side * G.halfW, 0, G.door.z0); group.add(pivot);
    if (D.cut) {
      const dm = (qs, mat, name) => mesh(quadGeo(doorB.pos, qs, { uv: doorB.uv, luv: mat === M.lower || mat === M.skin ? doorB.luv : null }), mat, pivot, name);
      // two tones like the walls: split at the sill by drawing the outer face twice with a clip? simpler: lower panel + upper panel
      const yS = G.sill, { pos } = doorB, idx = doorB.outer[0], P = (k) => [pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]];
      const [a, b, c, d] = idx.map(P), lowY = Math.min(a[1], b[1], c[1], d[1]), highY = Math.max(a[1], b[1], c[1], d[1]);
      const xs = a[0], z0 = Math.min(a[2], c[2]), z1 = Math.max(a[2], c[2]), s = G.door.side;
      const face = (y0, y1, mat, name) => {
        const p = [xs, y0, z0, xs, y0, z1, xs, y1, z1, xs, y1, z0], uv = [], luv = [];
        for (let k = 0; k < 4; k++) { const z = p[k * 3 + 2] + G.door.z0, y = p[k * 3 + 1]; uv.push(z, y); const l = lu('gondola', (z - G.front) / gLen, (G.roof - y) / gH); luv.push(l[0], l[1]); }
        mesh(quadGeo(p, [s > 0 ? [0, 3, 2, 1] : [0, 1, 2, 3]], { uv, luv }), mat, pivot, name);
      };
      face(lowY, yS, M.lower, 'door-lower'); face(yS, highY, M.skin, 'door-upper');
      dm(doorB.innerQ, D.interior ? M.trim : M.dark, 'door-inner'); dm(doorB.edges, M.frame, 'door-edge');
      if (!D.simple) {
        at(mesh(new THREE.BoxGeometry(0.03, 0.04, 0.14), M.steel, pivot, 'door-handle'), s * 0.02, G.floor + 1.0, z1 - 0.12);
        const dwin = mesh(new THREE.PlaneGeometry(0.42, 0.55), M.glass, pivot, 'door-window'); dwin.rotation.y = s * Math.PI / 2; dwin.position.set(s * 0.004, (G.sill + G.head) / 2, (z0 + z1) / 2);
      }
    } else {
      const p = doorB.pos; mesh(quadGeo(p, doorB.outer, { uv: doorB.uv, luv: doorB.luv }), M.skin, pivot, 'door-upper');
    }
    parts.door = pivot;
    // a folding step under the door (shown with the door open)
    const step = mesh(new THREE.BoxGeometry(0.5, 0.05, G.door.z1 - G.door.z0 - 0.1), M.metal, group, 'door-step');
    step.position.set(G.door.side * (G.halfW + 0.27), 0.4, (G.door.z0 + G.door.z1) / 2); step.userData.keep = true; parts.step = step;
    // the windscreen's center post and the frame bar where the windscreen meets the first side windows
    if (!D.simple) {
      const tipZ = G.front + 0.004, mk = (pts, name) => { const c = new THREE.CatmullRomCurve3(pts); mesh(new THREE.TubeGeometry(c, 10, 0.022, 6, false), M.gasket, group, name); };
      const ws = G.windscreen, nose = (z, y) => { const r = gondolaRing(z, 0, arc), j = RI.right(SIDE_ROWS.indexOf(y)); return V3(r[j][0], r[j][1], z); };
      mk([V3(0, ws.sill, G.front + 0.002), V3(0, (ws.sill + ws.head) / 2, G.front + 0.002), V3(0, ws.head, G.front + 0.002)], 'windscreen-post');
      for (const s of [-1, 1]) { const a = nose(ws.back, ws.sill), b = nose(ws.back, ws.head); mk([V3(s * (a.x + 0.012), a.y, a.z), V3(s * (b.x + 0.012), b.y, b.z)], 'windscreen-pillar'); }
      void tipZ;
    }
  }
  // the cabin floor: a plate across the inner skin at floor height (the walk floor), and below it the belly is closed
  if (D.cut) {
    const pos = [], quads = [], xs = zs.map((z) => { const r = gondolaRing(z, G.wall, arc); let best = 0; for (let j = 0; j < RI.right(0) + 1; j++) { const a = r[j], b = r[j + 1]; if ((a[1] - G.floor) * (b[1] - G.floor) <= 0 && Math.abs(b[1] - a[1]) > 1e-9) best = Math.max(best, a[0] + (b[0] - a[0]) * (G.floor - a[1]) / (b[1] - a[1])); } return best; });
    zs.forEach((z, i) => pos.push(-xs[i], G.floor, z, xs[i], G.floor, z));
    for (let i = 0; i + 1 < zs.length; i++) { const a = i * 2; quads.push([a, a + 2, a + 3, a + 1]); }
    mesh(quadGeo(pos, quads), M.floorIn, group, 'gondola-floor');
  }

  // ---- inside (high only): seats, panel with screens and a glare shield, the elevator wheel and pedals, a rear
  // cabinet, the cabin light strip
  if (D.interior) {
    const box = (min, max, mat, name) => { const g = new THREE.BoxGeometry(max[0] - min[0], max[1] - min[1], max[2] - min[2]); g.translate((min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2); return mesh(g, mat, group, name); };
    for (const s of SEATS) {
      const [x, y, z] = s.at, hw = SEAT.w / 2, hd = SEAT.d / 2;
      box([x - hw + 0.08, G.floor, z - hd + 0.1], [x + hw - 0.08, y - 0.12, z + hd - 0.05], M.seatBase, 'gondola-seat');
      const cushion = mesh(new THREE.CapsuleGeometry(0.06, SEAT.w - 0.12, 2, 8), M.seat, group, 'gondola-seat'); cushion.rotation.z = Math.PI / 2; cushion.scale.set(1, 1, hd / 0.06); cushion.position.set(x, y - 0.06, z);
      const back = mesh(new THREE.CapsuleGeometry(0.05, SEAT.back - 0.1, 2, 8), M.seat, group, 'gondola-seat'); back.scale.set(hw / 0.05, 1, 1); back.position.set(x, y + SEAT.back / 2, z + hd + 0.04); back.rotation.x = -0.12;
      box([x - hw + 0.12, y + SEAT.back, z + hd + 0.01], [x + hw - 0.12, y + SEAT.back + 0.2, z + hd + 0.07], M.seat, 'gondola-seat');   // headrest
    }
    box([-PANEL.half, G.floor, PANEL.z0], [PANEL.half, PANEL.y1, PANEL.z1], M.panel, 'gondola-panel');
    box([-PANEL.half, PANEL.y1, PANEL.z0], [PANEL.half, PANEL.y1 + 0.04, PANEL.z1 + 0.06], M.dark, 'gondola-panel');   // glare shield
    for (const x of [-0.5, -0.17, 0.17, 0.5]) box([x - 0.14, PANEL.y1 - 0.24, PANEL.z1], [x + 0.14, PANEL.y1 - 0.04, PANEL.z1 + 0.01], M.screen, 'gondola-screen');
    box([CABINET.x0, G.floor, CABINET.z0], [CABINET.x1, CABINET.y1, CABINET.z1], M.cabinet, 'gondola-cabinet');
    box([-0.16, G.ceiling - 0.02, -1.8], [0.16, G.ceiling, 1.8], M.lamp, 'gondola-lamp');
    const p = SEATS[0].at;
    for (const dx of [-0.1, 0.1]) box([p[0] + dx - 0.05, G.floor, PANEL.z1 + 0.02], [p[0] + dx + 0.05, G.floor + 0.12, PANEL.z1 + 0.2], M.seatBase, 'pedal');
    const wheel = mesh(new THREE.TorusGeometry(0.26, 0.025, 6, 20), M.frame, group, 'elevator-wheel');
    wheel.rotation.y = Math.PI / 2; wheel.position.set(-G.inner + 0.12, G.floor + 0.78, p[2] - 0.05);
    parts.wheel = wheel;
    const cl = new THREE.PointLight(0xfff1d8, 0, 6, 1.5); cl.position.set(0, G.ceiling - 0.3, -0.3); cl.name = 'cabin-light'; group.add(cl); parts.cabinLight = cl;
  }

  // ---- landing wheel: a tire on a hub in a fork with an oleo strut, under the gondola's back half
  {
    const Wh = G.wheel, seg = D.simple ? 10 : 22;
    const tire = mesh(new THREE.TorusGeometry(Wh.r - 0.07, 0.07, D.simple ? 6 : 10, seg), M.tire, group, 'wheel'); tire.rotation.y = Math.PI / 2; tire.position.set(0, Wh.r, Wh.z);
    if (!D.simple) { const hub = mesh(new THREE.CylinderGeometry(Wh.r - 0.1, Wh.r - 0.1, 0.12, seg), M.metal, group, 'wheel-hub'); hub.rotation.z = Math.PI / 2; hub.position.set(0, Wh.r, Wh.z); }
    for (const sx of [-1, 1]) { const f = mesh(new THREE.CylinderGeometry(0.025, 0.03, G.belly + 0.08 - Wh.r, 8), M.metal, group, 'wheel-fork'); f.position.set(sx * 0.11, (G.belly + 0.08 + Wh.r) / 2, Wh.z); }
    if (!D.simple) {
      const axle = mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.26, 8), M.steel, group, 'wheel-axle'); axle.rotation.z = Math.PI / 2; axle.position.set(0, Wh.r, Wh.z);
      const oleo = mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.2, 10), M.steel, group, 'wheel-oleo'); oleo.position.set(0, G.belly - 0.02, Wh.z);
    }
  }

  // ---- engines: a streamlined outrigger from the gondola side to a swivel; on it the pod, the duct (a closed lathe
  // of a thick airfoil section with stators) and a five-blade pusher propeller. The whole unit turns on the outrigger
  // (vectored thrust: 0 = forward thrust, +90 = blowing down for lift) - pose sets parts.engines[i].rotation.x.
  const props = [], engines = [];
  for (const s of [-1, 1]) {
    const cx = s * ENGINE.x, cy = ENGINE.y, len = ENGINE.x - G.halfW - 0.18;
    const arm = mesh(new THREE.CylinderGeometry(0.07, 0.07, len, D.simple ? 6 : 14), M.skin, group, 'outrigger');
    arm.scale.set(1, 1, 2.4); arm.rotation.z = Math.PI / 2; arm.position.set(s * (G.halfW + len / 2), cy, ENGINE.pivotZ);
    if (!D.simple) for (const dy of [-1, 1]) {   // bracing struts from the gondola wall to the swivel
      const a = V3(s * G.halfW, cy + dy * 0.45, ENGINE.pivotZ), b = V3(s * (ENGINE.x - 0.3), cy, ENGINE.pivotZ), L = a.distanceTo(b);
      const st = mesh(new THREE.CylinderGeometry(0.025, 0.025, L, 6), M.metal, group, 'outrigger-strut'); st.position.copy(a).add(b).multiplyScalar(0.5); st.quaternion.setFromUnitVectors(V3(0, 1, 0), b.clone().sub(a).normalize());
    }
    const unit = new THREE.Group(); unit.name = s < 0 ? 'engine-left' : 'engine-right'; unit.position.set(cx, cy, ENGINE.pivotZ); group.add(unit); engines.push(unit);
    if (!D.simple) at(mesh(new THREE.SphereGeometry(0.12, 12, 8), M.steel, unit, 'swivel'), -s * 0.22, 0, 0);
    // pod: a lathe nacelle ahead of the duct
    const podProf = [[0, -0.95], [0.12, -0.9], [0.22, -0.7], [0.26, -0.4], [0.25, -0.05], [0.18, 0.15], [0.1, 0.22], [0, 0.24]].map(([r, z]) => new THREE.Vector2(r, z));
    const pod = mesh(new THREE.LatheGeometry(podProf, D.simple ? 8 : 18), M.pod, unit, 'engine-pod'); pod.rotation.x = Math.PI / 2;
    // duct
    const L = ENGINE.ductLen, R0 = ENGINE.duct, dz = ENGINE.ductZ - ENGINE.pivotZ;
    const prof = [[R0, 0], [R0 + 0.06, 0.03], [R0 + 0.09, 0.14], [R0 + 0.07, L], [R0 + 0.01, L], [R0 - 0.02, 0.16], [R0, 0]].map(([x, y]) => new THREE.Vector2(x, y));
    const dg = new THREE.LatheGeometry(prof, D.duct); dg.rotateX(Math.PI / 2);
    at(mesh(dg, M.duct, unit, 'duct'), 0, 0, dz);
    if (!D.simple) for (let k = 0; k < 3; k++) {   // stators holding the duct on the pod
      const a = (k / 3) * Math.PI * 2 + Math.PI / 2, st = mesh(new THREE.BoxGeometry(0.035, R0 - 0.22, 0.12), M.metal, unit, 'duct-stator');
      st.position.set(Math.cos(a) * (R0 / 2 + 0.1), Math.sin(a) * (R0 / 2 + 0.1), dz + L - 0.1); st.rotation.z = a - Math.PI / 2;
    }
    const prop = new THREE.Group(); prop.name = 'propeller'; prop.position.set(0, 0, dz + L * 0.45); unit.add(prop);
    mesh(new THREE.SphereGeometry(0.11, D.simple ? 6 : 12, D.simple ? 4 : 8), M.pod, prop, 'spinner');
    // blades: tapered, twisted, from the hub to just inside the duct
    const nb = D.blades, bladeGeo = (() => {
      const n = D.simple ? 2 : 6, pos = [], quads = [];
      for (let i = 0; i <= n; i++) {
        const r = 0.1 + (ENGINE.prop - 0.1) * (i / n), ch = 0.13 - 0.06 * (i / n), tw = 0.7 - 0.45 * (i / n);
        for (const c of [-0.5, 0.5]) pos.push(Math.sin(tw) * c * ch, r, Math.cos(tw) * c * ch);
      }
      for (let i = 0; i < n; i++) { const a = i * 2; quads.push([a, a + 1, a + 3, a + 2]); }
      return quadGeo(pos, quads);
    })();
    const blades = [];
    for (let k = 0; k < nb; k++) { const b = mesh(bladeGeo, M.blade, prop, 'blade'); b.rotation.z = -(k / nb) * Math.PI * 2; blades.push(b); }
    const disc = mesh(new THREE.RingGeometry(0.12, ENGINE.prop, D.simple ? 12 : 28), M.disc, prop, 'prop-disc'); disc.userData.keep = true;
    props.push({ prop, blades, disc });
  }
  parts.props = props; parts.engines = engines;

  // ---- lines: suspension cables from the load patches to the gondola roof hard points; the nose lines
  if (D.lines !== 'none') {
    const pts = [];
    for (const s of SUSPENSION) pts.push(V3(...s.patch), V3(...s.roof));
    const l = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x55595f })); l.name = 'suspension-cables'; group.add(l);
    if (!D.simple) for (const s of [-1, 1]) for (const z of [G.front + 1.1, G.rear - 0.9]) at(mesh(new THREE.BoxGeometry(0.08, 0.05, 0.16), M.steel, group, 'hard-point'), s * 0.55, G.roof + 0.025, z);
  }
  let noseLineObj = null;
  if (noseLines && D.lines !== 'none') {
    const pts = [];
    for (const n of NOSE_LINES) { const c = catenary(n.from, n.to, n.sag, 16); for (let i = 0; i + 1 < c.length; i++) pts.push(V3(...c[i]), V3(...c[i + 1])); }
    noseLineObj = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xd8cfb0 })); noseLineObj.name = 'nose-lines'; group.add(noseLineObj);
  }

  // ---- lights (lens units at real size): nav red left and green right on the outer sides of the ducts, white on
  // the tail cone; red beacons on top of the envelope and under the gondola; white strobes on the side fin tips
  const LAMP = {};
  const lamp = (name, pos, color, size, parent = group) => {
    const l = D.lens ? mesh(new THREE.SphereGeometry(0.035, D.lens[0], D.lens[1]), new THREE.MeshBasicMaterial({ color: dimColor(color), toneMapped: false }), parent, name + '-lens') : null;
    if (l) { l.position.copy(pos); l.userData.keep = true; }
    const glow = glowSprite(color, size); glow.position.copy(pos); parent.add(glow);
    const core = glowSprite(color, size * 0.3, THREE.NormalBlending); core.position.copy(pos); parent.add(core);
    LAMP[name] = { lens: l, glow, core, color };
  };
  const navX = ENGINE.duct + 0.12;   // (on the outer side of each duct, in the engine unit, so they turn with it)
  lamp('navLeft', V3(-navX, 0, ENGINE.ductZ - ENGINE.pivotZ + 0.15), 0xff2a1f, 0.8, engines[0]);
  lamp('navRight', V3(navX, 0, ENGINE.ductZ - ENGINE.pivotZ + 0.15), 0x22ff55, 0.8, engines[1]);
  lamp('navTail', V3(0, E.axisY, TAIL_Z + 0.06), 0xffffff, 0.8);
  lamp('beaconTop', V3(0, E.axisY + E.radius + 0.06, -1.0), 0xff2a1f, 1.2);
  lamp('beaconBottom', V3(0, G.belly - 0.07, -1.2), 0xff2a1f, 0.45);   // (small and low: its glow stays under the cabin floor)
  if (!D.simple) at(mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.04, 12), M.frame, group, 'beacon-base'), 0, G.belly - 0.02, -1.2);
  lamp('strobeLeft', V3(-FIN.tipR - 0.04, E.axisY, FIN.tipZ1 - 0.4), 0xffffff, 1.4);
  lamp('strobeRight', V3(FIN.tipR + 0.04, E.axisY, FIN.tipZ1 - 0.4), 0xffffff, 1.4);

  // ---- registration: big letters on both sides of the envelope, aft of the middle, above the side line
  const marks = [];
  {
    const cols = 12, rows = 3, z0 = 8, z1 = 19, span = 0.32, up = 0.32;
    for (const s of [1, -1]) {
      const pos = [], uvs = [], idx = [];
      for (let rr = 0; rr <= rows; rr++) for (let c = 0; c <= cols; c++) {
        const z = z0 + (z1 - z0) * (c / cols), a = s * (Math.PI / 2 - up - span / 2 + span * (rr / rows)), rad = radiusAtZ(z) * 1.004 + 0.02;
        pos.push(Math.sin(a) * rad, E.axisY + Math.cos(a) * rad, z);
        uvs.push(s > 0 ? 1 - c / cols : c / cols, 1 - rr / rows);   // reads left to right from outside, both sides
      }
      for (let rr = 0; rr < rows; rr++) for (let c = 0; c < cols; c++) { const a = rr * (cols + 1) + c, b = a + 1, d = a + cols + 1, e = d + 1; idx.push(a, b, e, a, e, d); }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); geo.setIndex(idx); geo.computeVertexNormals();
      marks.push(mesh(geo, M.marks, group, 'registration'));
    }
  }

  // ---- people: walkers (walk-system data) drawn as simple figures, high detail only
  const figures = new THREE.Group(); figures.name = 'people'; group.add(figures);
  const coats = [0x2b4a6a, 0x8a2b2b, 0x3c7a4a, 0x8a6a2b, 0x5a3c7a, 0x2b7a7a, 0x7a4a2b, 0x4a4a4a];
  const byId = new Map();
  function setWalkers(list = [], { hide = [] } = {}) {
    if (!D.figures) return;
    const seen = new Set();
    list.forEach((wk) => {
      if (!wk || hide.includes(wk.id)) return;
      let f = byId.get(wk.id);
      if (!f) { f = makeFigure(PM, std(coats[byId.size % coats.length], { roughness: 0.85 }), 10); f.name = `person-${wk.id}`; figures.add(f); byId.set(wk.id, f); }
      f.userData.pose(wk.seat ? 'seated' : 'standing');
      f.position.set(...wk.position); f.rotation.y = -wk.yaw * Math.PI / 180; f.visible = true; seen.add(wk.id);
    });
    for (const [id, f] of byId) if (!seen.has(id)) f.visible = false;
  }

  // ---- anchors: where apps put their own things
  const anchors = {};
  const anchor = (name, x, y, z) => { const o = new THREE.Object3D(); o.name = name; o.position.set(x, y, z); group.add(o); anchors[name] = o; return o; };
  anchor('seatMount', ...SEATS[0].at); anchor('gondola', 0, G.floor, (G.front + G.rear) / 2); anchor('doorway', G.door.side * G.halfW, G.floor, (G.door.z0 + G.door.z1) / 2);
  anchor('nose', 0, E.axisY, E.noseZ); anchor('tail', 0, E.axisY, TAIL_Z);

  // few draw calls: parts that share a name and material merge on every level (fins and engines inside their groups)
  mergeByName(group); for (const f of Object.values(fins)) mergeByName(f.group); for (const e of engines) mergeByName(e);
  if (D.merge) mergeStill(group, ['registration', 'envelope', 'gondola-skin', 'gondola-lower', 'gondola-glass']);

  // ---- paint
  function setLivery(l, { envelopeTex, marksTex }) {
    const c = l.colors;
    M.envelope.map = envelopeTex; M.envelope.needsUpdate = true;
    M.skin.color.setHex(c.base); M.lower.color.setHex(c.primary); M.duct.color.setHex(c.accent);
    const fin = l.second === 'colored' ? [c.primary, c.accent] : l.second === 'plain' ? [c.base, c.base] : [c.base, c.primary];
    M.fin.color.setHex(fin[0]); M.control.color.setHex(fin[1]);
    M.marks.map = marksTex; M.marks.needsUpdate = true; for (const m of marks) m.visible = !!marksTex;
  }
  function setDetail(on) { for (const d of detail) { Object.assign(d.m, on ? d.on : d.off); d.m.needsUpdate = true; } }
  function pose(p) {
    const k = (deg) => (deg * Math.PI) / 180, rud = k(p.rudder * LIMITS.rudder), ele = k(p.elevator * LIMITS.elevator);
    fins.top.pivot.rotation.y = rud; fins.bottom.pivot.rotation.y = -rud;
    fins.right.pivot.rotation.y = -ele; fins.left.pivot.rotation.y = ele;
    parts.door.rotation.y = G.door.side * p.door * THREE.MathUtils.degToRad(100);
    parts.step.visible = p.door > 0.5;
    for (const e of engines) e.rotation.x = k(p.vector || 0);
    const blur = Math.min(1, Math.max(0, (p.rpm - 0.25) / 0.45));
    for (const pr of props) { pr.prop.rotation.z = p.spin * (pr.prop.parent.position.x > 0 ? 1 : -1); M.blade.opacity = 1 - 0.85 * blur; pr.disc.visible = blur > 0.01; }
    M.disc.opacity = 0.28 * blur;
    const on = (name, lit) => { const L = LAMP[name]; if (!L) return; L.glow.visible = lit; L.core.visible = lit; if (L.lens) L.lens.material.color.setHex(lit ? L.color : dimColor(L.color)); };
    on('navLeft', p.lit.nav); on('navRight', p.lit.nav); on('navTail', p.lit.nav);
    on('beaconTop', p.lit.beacon); on('beaconBottom', p.lit.beacon); on('strobeLeft', p.lit.strobe); on('strobeRight', p.lit.strobe);
    M.lamp.color.setHex(p.lit.cabin ? 0xfff4dc : 0x6a6a64);
    M.screen.color.setHex(p.rpm > 0.01 || p.lit.cabin ? 0x3fa7d6 : 0x0c1a24);
    if (parts.cabinLight) parts.cabinLight.intensity = p.lit.cabin ? 4 : 0;
    if (noseLineObj) noseLineObj.visible = p.noseLines !== false;
  }
  return { group, pose, setLivery, setWalkers, setDetail, materials: M, parts, anchors, lamps: LAMP, figures, stations: zs, groundY: 0 };
}
