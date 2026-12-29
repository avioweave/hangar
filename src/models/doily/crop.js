// crop.js - crop-circle helper (made-up fun for the crop-circles course): a pattern spec of rings, arcs, circles,
// paths and spokes in meters; where the crop is flattened; the area and how long a night it takes; a flat decal mesh
// that a demo or course lays on the ground, revealed by a sweep as the beam goes round. The math is pure; the decal
// uses three.js DataTexture (no canvas), so node can build it too.
//
//   spec = {
//     name, extent: 12,                                   // half size of the square it fits in (m)
//     rings:   [{ r, w }],                                 // a ring of radius r, w wide
//     arcs:    [{ r, w, from, to }],                       // part of a ring, degrees (0 = +x, 90 = +z)
//     circles: [{ x, z, r }],                              // filled discs
//     paths:   [{ from: [x, z], to: [x, z], w }],          // straight flattened paths
//     spokes:  [{ n, r0, r1, w, turn }],                   // n straight spokes from r0 to r1, turned `turn` degrees
//   }
import * as THREE from 'three';

export const CROP_PATTERNS = Object.freeze({
  rings: { name: 'Three rings', extent: 11, circles: [{ x: 0, z: 0, r: 2.2 }], rings: [{ r: 5, w: 0.7 }, { r: 8, w: 0.5 }, { r: 10.2, w: 0.35 }] },
  doily: {
    name: 'Doily', extent: 11, circles: [{ x: 0, z: 0, r: 1.6 }, ...Array.from({ length: 8 }, (_, k) => ({ x: Math.cos((k * Math.PI) / 4) * 8.6, z: Math.sin((k * Math.PI) / 4) * 8.6, r: 1.2 }))],
    rings: [{ r: 4, w: 0.5 }, { r: 6.4, w: 0.35 }], spokes: [{ n: 8, r0: 1.6, r1: 7.4, w: 0.35, turn: 0 }],
    arcs: Array.from({ length: 8 }, (_, k) => ({ r: 2.6, w: 0.3, from: k * 45 + 8, to: k * 45 + 37 })),
  },
  triplet: { name: 'Triplet', extent: 12, circles: [{ x: -7, z: 0, r: 2.4 }, { x: 0, z: 0, r: 3.2 }, { x: 7, z: 0, r: 2.4 }], paths: [{ from: [-9.5, 0], to: [9.5, 0], w: 0.5 }], rings: [{ r: 4.4, w: 0.35 }] },
  galaxy: { name: 'Galaxy', extent: 11, circles: [{ x: 0, z: 0, r: 1.8 }], arcs: [{ r: 3.4, w: 0.6, from: 0, to: 140 }, { r: 3.4, w: 0.6, from: 180, to: 320 }, { r: 6, w: 0.5, from: 60, to: 230 }, { r: 6, w: 0.5, from: 240, to: 410 }, { r: 8.6, w: 0.4, from: 120, to: 300 }, { r: 8.6, w: 0.4, from: 300, to: 480 }] },
});
export const CROP_PATTERN_IDS = Object.keys(CROP_PATTERNS);

const DEG = Math.PI / 180;
const inArc = (deg, from, to) => { const span = to - from; const d = (((deg - from) % 360) + 360) % 360; return span >= 360 || d <= span; };
/** Is the crop flattened at (x, z) (meters from the center)? */
export function cropAt(spec, x, z) {
  const r = Math.hypot(x, z), deg = ((Math.atan2(z, x) / DEG) + 360) % 360;
  for (const c of spec.circles || []) if (Math.hypot(x - c.x, z - c.z) <= c.r) return true;
  for (const g of spec.rings || []) if (Math.abs(r - g.r) <= g.w / 2) return true;
  for (const a of spec.arcs || []) if (Math.abs(r - a.r) <= a.w / 2 && inArc(deg, a.from, a.to)) return true;
  for (const p of spec.paths || []) {
    const [ax, az] = p.from, [bx, bz] = p.to, dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1e-9;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
    if (Math.hypot(x - ax - t * dx, z - az - t * dz) <= p.w / 2) return true;
  }
  for (const s of spec.spokes || []) {
    if (r < s.r0 || r > s.r1) continue;
    for (let k = 0; k < s.n; k++) {
      const a = (s.turn || 0) * DEG + (k * 2 * Math.PI) / s.n, ux = Math.cos(a), uz = Math.sin(a);
      if (x * ux + z * uz > 0 && Math.abs(-x * uz + z * ux) <= s.w / 2) return true;
    }
  }
  return false;
}
/** The sweep: flattened AND already swept (progress 0..1 of a turn, starting at +x, going toward +z). */
export function cropReveal(spec, x, z, progress = 1) {
  if (progress <= 0) return false;
  const deg = ((Math.atan2(z, x) / DEG) + 360) % 360;
  return deg <= progress * 360 && cropAt(spec, x, z);
}
/** The flattened area in m^2 (sampled on a `step` m grid). */
export function cropArea(spec, step = 0.1) {
  let n = 0; const e = spec.extent || 12;
  for (let x = -e + step / 2; x < e; x += step) for (let z = -e + step / 2; z < e; z += step) if (cropAt(spec, x, z)) n++;
  return n * step * step;
}
/**
 * Overnight timing (the course's planning sum): minutes to flatten it with `crew` helpers each flattening `rate` m^2
 * a minute, plus 20 minutes to lay it out; `fits` says whether it is done between dusk and dawn (`nightHours`).
 */
export function cropNight(spec, { crew = 3, rate = 4, nightHours = 7 } = {}) {
  const area = cropArea(spec), minutes = Math.round(20 + area / Math.max(0.1, crew * rate));
  return { area: Math.round(area), minutes, fits: minutes <= nightHours * 60 };
}

/**
 * 0.11.0: the signed distance (m) from (x, z) to the pattern's edge (negative inside the flattened crop) and the lay:
 * which way the flattened stalks point there, as a streak phase (stalks swirl round each circle's middle, run round the
 * rings and arcs, and lie along the paths and spokes). Used for smooth antialiased edges instead of on/off pixels.
 */
export function cropField(spec, x, z) {
  const r = Math.hypot(x, z), deg = ((Math.atan2(z, x) / DEG) + 360) % 360;
  let d = Infinity, lay = 0;
  const take = (dd, l) => { if (dd < d) { d = dd; lay = l; } };
  for (const c of spec.circles || []) { const dx = x - c.x, dz = z - c.z, rr = Math.hypot(dx, dz); take(rr - c.r, rr * 26 + Math.atan2(dz, dx) * 3); }
  for (const g of spec.rings || []) take(Math.abs(r - g.r) - g.w / 2, r * 30 + Math.atan2(z, x) * 0.5);
  for (const a of spec.arcs || []) {
    if (inArc(deg, a.from, a.to)) take(Math.abs(r - a.r) - a.w / 2, r * 30);
    else for (const e of [a.from, a.to]) take(Math.hypot(x - a.r * Math.cos(e * DEG), z - a.r * Math.sin(e * DEG)) - a.w / 2, r * 30);
  }
  const seg = (ax, az, bx, bz, w) => {
    const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1e-9, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
    const L = Math.sqrt(L2), perp = ((x - ax) * -dz + (z - az) * dx) / L;
    take(Math.hypot(x - ax - t * dx, z - az - t * dz) - w / 2, perp * 30);
  };
  for (const p of spec.paths || []) seg(p.from[0], p.from[1], p.to[0], p.to[1], p.w);
  for (const sp of spec.spokes || []) for (let k = 0; k < sp.n; k++) {
    const a = (sp.turn || 0) * DEG + (k * 2 * Math.PI) / sp.n, ux = Math.cos(a), uz = Math.sin(a);
    seg(ux * sp.r0, uz * sp.r0, ux * sp.r1, uz * sp.r1, sp.w);
  }
  return { d, lay };
}
const noise2 = (i, j) => { let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** The swept part: 0..1 for the sweep's angle (a soft edge a few cm wide, so the sweep line is smooth too). */
const sweepAlpha = (x, z, progress, e) => {
  if (progress >= 1) return 1; if (progress <= 0) return 0;
  const deg = ((Math.atan2(z, x) / DEG) + 360) % 360, r = Math.max(0.2, Math.hypot(x, z));
  return Math.max(0, Math.min(1, ((progress * 360 - deg) * DEG * r) / (e * 2) + 0.5));
};
/**
 * A square RGBA picture of the pattern: flattened stalks in straw tones laid in a swirl, a little shade along the edge
 * where the standing crop leans over, antialiased edges (from cropField's distance, about one pixel wide); standing
 * crop clear. (0.11.0; before, each pixel was simply in or out, which showed as stepped rings.)
 */
const FIELD_CACHE = new WeakMap();
function fieldOf(spec, size) {
  let m = FIELD_CACHE.get(spec); if (!m) { m = new Map(); FIELD_CACHE.set(spec, m); }
  if (m.has(size)) return m.get(size);
  const e = spec.extent || 12, n = size * size, D = new Float32Array(n), C = new Uint8Array(n * 3), X = new Float32Array(n), Z = new Float32Array(n), px = (2 * e) / size;
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    // (row 0 is v = 0, which the flat-laid plane puts at +z)
    const x = ((i + 0.5) / size * 2 - 1) * e, z = (1 - (j + 0.5) / size * 2) * e, k = j * size + i, f = cropField(spec, x, z);
    D[k] = f.d; X[k] = x; Z[k] = z;
    if (f.d > px) continue;
    const streak = 0.8 + 0.13 * Math.sin(f.lay) + 0.07 * Math.sin(f.lay * 2.7 + 1.3), grain = 0.94 + 0.12 * noise2(i, j);
    const shade = 0.72 + 0.28 * Math.min(1, Math.max(0, -f.d / 0.16));   // the standing crop's edge leans over and shades it
    const t = streak * grain * shade;
    C[k * 3] = Math.min(255, 246 * t); C[k * 3 + 1] = Math.min(255, 228 * t); C[k * 3 + 2] = Math.min(255, 168 * t);
  }
  const out = { D, C, X, Z, px }; m.set(size, out); return out;
}
export function cropPixels(spec, size = 512, progress = 1) {
  const F = fieldOf(spec, size), data = new Uint8Array(size * size * 4);
  for (let k = 0; k < size * size; k++) {
    const d = F.D[k]; if (d > F.px) continue;
    const a = Math.max(0, Math.min(1, 0.5 - d / F.px)) * sweepAlpha(F.X[k], F.Z[k], progress, F.px);
    if (a <= 0) continue;
    data[k * 4] = F.C[k * 3]; data[k * 4 + 1] = F.C[k * 3 + 1]; data[k * 4 + 2] = F.C[k * 3 + 2]; data[k * 4 + 3] = Math.round(a * 250);
  }
  return data;
}
/** Standing crop for round the pattern: a golden field picture (stalk heads, rows, a little green), RGBA, opaque. */
export function standingCropPixels(size = 256, rows = 40) {
  const data = new Uint8Array(size * size * 4);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const k = (j * size + i) * 4, n = noise2(i, j), n2 = noise2(i >> 2, j >> 2), row = 0.9 + 0.1 * Math.sin((j / size) * rows * Math.PI * 2);
    const head = n > 0.82 ? 1.18 : n < 0.12 ? 0.7 : 1, t = row * head * (0.85 + 0.2 * n2);
    data[k] = Math.min(255, 138 * t); data[k + 1] = Math.min(255, 118 * t + 14 * n2); data[k + 2] = Math.min(255, 44 * t); data[k + 3] = 255;
  }
  return data;
}
/**
 * A flat decal (a Mesh lying on y = 0.02) of the pattern, `extent` m each way. mesh.userData.setProgress(p) redraws
 * the sweep (0..1); mesh.userData.spec is the spec. 0.11.0: `field: true` (or a radius in m) adds the standing crop
 * round it (a round field, child 'crop-field'), so the flattened swirl reads against the stalks still standing.
 */
export function buildCropCircle(spec = CROP_PATTERNS.rings, { size = 512, progress = 1, field = false } = {}) {
  const e = spec.extent || 12;
  const tex = new THREE.DataTexture(cropPixels(spec, size, progress), size, size, THREE.RGBAFormat);
  Object.assign(tex, { colorSpace: THREE.SRGBColorSpace, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 8, needsUpdate: true });
  const mat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.95, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const geo = new THREE.PlaneGeometry(2 * e, 2 * e); geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, mat); mesh.name = 'crop-circle'; mesh.position.y = 0.02; mesh.renderOrder = 1;
  if (field) {
    const R = typeof field === 'number' ? field : e * 1.45, ft = new THREE.DataTexture(standingCropPixels(256), 256, 256, THREE.RGBAFormat);
    Object.assign(ft, { colorSpace: THREE.SRGBColorSpace, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 8, needsUpdate: true });
    ft.repeat.set(R / 2.5, R / 2.5);
    const fm = new THREE.Mesh(new THREE.CircleGeometry(R, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: ft, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1 }));
    fm.name = 'crop-field'; fm.position.y = -0.006; fm.renderOrder = 0; mesh.add(fm);
  }
  let shown = progress;
  mesh.userData.spec = spec;
  mesh.userData.setProgress = (p) => {
    p = Math.max(0, Math.min(1, p)); if (Math.abs(p - shown) < 0.004 && p !== 1) return shown;
    tex.image.data.set(cropPixels(spec, size, p)); tex.needsUpdate = true; shown = p; return shown;
  };
  return mesh;
}
