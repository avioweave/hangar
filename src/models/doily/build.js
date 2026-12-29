// build.js - one level of detail of Doily (made-up fun): the lens hull with the ramp hatch cut in it, the spinning rim
// band with sixteen light pods, the glyph marquee, the clear dome on its gasket, the underside emitter and trim ring,
// three telescoping legs with pads, the boarding ramp with its extension, and at high detail the round cabin (floor,
// wall, ceiling, four guest seats, a cabin light, the raised flight deck with the pilot seat and the glyph console), a simple placeholder pilot and the guests aboard.
// Effects on every level: the tractor beam with drifting motes, the cloak shimmer, the entry heat front and plasma
// trail, the weather-balloon disguise. Returns { group, body, pose(p), setLivery(l, tex), setWalkers(list), ... }.
import * as THREE from 'three';
import { HULL, RIM, DOME, CABIN, RAMP, LEGS, SEAT, SEATS, CONSOLE, DECK, PILOT_SEAT, BOTTOM_Y, IRIS, THRUSTERS, FITTINGS, STAIR, STAIR_TOP, ENGINE_DOOR, lowerY, upperY, legFrame, gearPose, rampPose, modelToRamp, thrusterAt, facing, stairTread, aroundDeck } from './shape.js';
import { PORTHOLES, atAz } from './rooms.js';
import { buildInterior } from './interior.js';
import { glowSprite } from '../needle/textures.js';
import { mergeStill, mergeGeometries } from '../needle/lod.js';
import { field, seamAt, smooth, fastener, grain, packField, detailUniforms, addDetailShader, ensureDetailUv, slotTexture, surfaceDetailSwitch } from '../../common/surface-detail.js';
import { drawGlyphText, cleanGlyphText, toSaucerNumber } from './glyphs.js';

// (0.11.0) pilot: the pilot shows on every built level (the app's character or the placeholder); wells: real holes
// and recesses for the gear wells at high (plates over the hull below that); rivets: real rivet heads at high; seg:
// round parts' segments (thrusters, fittings)
export const DOILY_DETAIL = {
  high: { around: 96, upper: 22, lower: 16, interior: true, figures: true, pilot: true, pod: [14, 8], leg: 18, dome: [48, 14], glass: 0.24, detail: 'high', beam: 40, motes: 140, simple: false, merge: true, wells: true, rivets: true, seg: 14, fittings: true, figSeg: 12 },
  medium: { around: 48, upper: 11, lower: 8, interior: false, figures: false, pilot: true, pod: [8, 5], leg: 10, dome: [28, 8], glass: 0.42, detail: 'medium', beam: 24, motes: 70, simple: false, merge: true, wells: false, rivets: false, seg: 8, fittings: true, figSeg: 8 },
  low: { around: 24, upper: 5, lower: 4, interior: false, figures: false, pilot: true, pod: [5, 3], leg: 6, dome: [14, 4], glass: 0.5, detail: null, beam: 12, motes: 30, simple: true, merge: true, wells: false, rivets: false, seg: 6, fittings: false, figSeg: 6 },
};
// the course art's colors: the pilot's green, the navy suit, the orange-gold trim, a soft green glow
export const ALIEN = { skin: 0x9bd98a, suit: 0x2b3352, trim: 0xf5a623, eye: 0x1d3f7a, cheek: 0xf4a3a0, glow: 0x8dffb0 };

/** The hull profile, top (dome edge) to the emitter: [{ r, y, v, nr, ny }] (v: 0 dome edge, 0.5 rim, 1 emitter). */
export function hullProfile(upperN = 22, lowerN = 16, endR = IRIS.r) {
  const R = HULL.radius, out = [];
  const t0 = Math.asin(HULL.topR / R), t1 = Math.PI - Math.asin(endR / R);   // (0.11.0: the underside ends at the belly iris)
  const push = (th, H) => { const r = R * Math.sin(th), y = HULL.rimY + H * Math.cos(th); const n = new THREE.Vector2(Math.sin(th) / R, Math.cos(th) / H).normalize(); out.push({ r, y, nr: n.x, ny: n.y }); };
  for (let i = 0; i <= upperN; i++) push(t0 + (Math.PI / 2 - t0) * (1 - (1 - i / upperN) ** 1.15), HULL.upperH);
  for (let i = 1; i <= lowerN; i++) push(Math.PI / 2 + (t1 - Math.PI / 2) * (i / lowerN) ** 1.1, HULL.lowerDepth);
  // v from arc length, separately on each half
  const len = (a, b) => { let s = 0; for (let i = a + 1; i <= b; i++) s += Math.hypot(out[i].r - out[i - 1].r, out[i].y - out[i - 1].y); return s; };
  const up = len(0, upperN), lo = len(upperN, out.length - 1);
  let s = 0; out[0].v = 0;
  for (let i = 1; i < out.length; i++) { s += Math.hypot(out[i].r - out[i - 1].r, out[i].y - out[i - 1].y); out[i].v = i <= upperN ? 0.5 * s / up : 0.5 + 0.5 * (s - up) / lo; }
  out.upperLength = up; out.lowerLength = lo;
  return out;
}
const PROFILE = hullProfile(64, 48);
/** Radius of the hull at profile coordinate v (for the detail layout). */
function rAtV(v) {
  for (let i = 1; i < PROFILE.length; i++) if (PROFILE[i].v >= v) { const a = PROFILE[i - 1], b = PROFILE[i], k = (v - a.v) / Math.max(1e-9, b.v - a.v); return a.r + (b.r - a.r) * k; }
  return HULL.emitterR;
}
/** Does a hull point sit over the ramp hatch (cut out of the underside)? (0.11.0: in the ramp's own frame) */
export const inHatch = (x, z, y) => { const [a, c] = modelToRamp(x, z); return y < HULL.rimY && Math.abs(c) < RAMP.halfW && a > RAMP.z0 && a < RAMP.z1; };
/** Is a hull point over one of the gear wells (cut out at high detail; pad = extra margin, m)? */
export function inWell(x, y, z, pad = 0) {
  if (y > HULL.rimY) return false;
  for (let i = 0; i < LEGS.angles.length; i++) { const w = legFrame(i).well; if (Math.hypot(x - w[0], z - w[2]) < LEGS.well.r + pad) return true; }
  return false;
}
// ---- small builders (0.11.0): many small parts baked into one geometry per material, frames on the hull surface,
// procedural normal and roughness maps (pure JS, node can build them)
/** Bake [{ geo, matrix }] into one non-indexed geometry (position, normal, uv). */
export function bakeParts(list) {
  const pos = [], nrm = [], uv = [], v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3();
  for (const { geo, matrix } of list) {
    const g = geo.index ? geo.toNonIndexed() : geo, P = g.attributes.position, N = g.attributes.normal, T = g.attributes.uv;
    nm.getNormalMatrix(matrix);
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(matrix); pos.push(v.x, v.y, v.z);
      if (N) { n.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); nrm.push(n.x, n.y, n.z); } else nrm.push(0, 1, 0);
      uv.push(T ? T.getX(i) : 0, T ? T.getY(i) : 0);
    }
    if (g !== geo) g.dispose(); geo.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return out;
}
/** The hull's outward normal at radius r on the top (top = true) or underside, azimuth az (from -z, clockwise). */
export function hullNormal(r, az, top = true) {
  const R = HULL.radius, H = top ? HULL.upperH : HULL.lowerDepth, k = Math.sqrt(Math.max(1e-6, 1 - (r / R) ** 2));
  const nr = r / (R * R), ny = (top ? 1 : -1) * (H * k) / (H * H), L = Math.hypot(nr, ny);
  return new THREE.Vector3(Math.sin(az) * nr / L, ny / L, -Math.cos(az) * nr / L);
}
/** A frame on the hull: origin on the surface (lifted `off` m along the normal), +y out of the skin, +x round the way
 *  (clockwise seen from above), +z outward along the surface. */
export function hullFrame(r, az, top = true, off = 0) {
  const y = top ? upperY(r) : lowerY(r), n = hullNormal(r, az, top), t = new THREE.Vector3(Math.cos(az), 0, Math.sin(az));
  const b = new THREE.Vector3().crossVectors(t, n).normalize();   // (t x n points outward on the top; flip below)
  if (!top) b.negate();
  const xAxis = top ? t : t.clone().negate();
  const m = new THREE.Matrix4().makeBasis(xAxis, n, top ? b : b.clone()).setPosition(Math.sin(az) * r + n.x * off, y + n.y * off, -Math.cos(az) * r + n.z * off);
  return m;
}
/** A normal map from a height function h(u, v) (0..1 each, wrapping in u), strength = bump steepness. */
export function normalMapFrom(W, H, h, strength = 2) {
  const hv = new Float32Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) hv[y * W + x] = h((x + 0.5) / W, (y + 0.5) / H);
  const d = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const L = hv[y * W + ((x - 1 + W) % W)], R = hv[y * W + ((x + 1) % W)], U = hv[Math.max(0, y - 1) * W + x], D = hv[Math.min(H - 1, y + 1) * W + x];
    const nx = (L - R) * strength, ny = (U - D) * strength, l = Math.hypot(nx, ny, 1), i = (y * W + x) * 4;
    d[i] = Math.round((nx / l * 0.5 + 0.5) * 255); d[i + 1] = Math.round((ny / l * 0.5 + 0.5) * 255); d[i + 2] = Math.round((1 / l * 0.5 + 0.5) * 255); d[i + 3] = 255;
  }
  const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat); Object.assign(t, { wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, needsUpdate: true });
  return t;
}
/** A grey map (roughness / metalness in green and blue, three's convention) from f(u, v) -> 0..1. */
export function greyMapFrom(W, H, f) {
  const d = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const g = Math.round(Math.min(1, Math.max(0, f((x + 0.5) / W, (y + 0.5) / H))) * 255), i = (y * W + x) * 4; d[i] = d[i + 1] = d[i + 2] = g; d[i + 3] = 255; }
  const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat); Object.assign(t, { wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, needsUpdate: true });
  return t;
}
// the finishes' maps, built once per page: titanium (panel seams round and across, rivet rows, a fine mottle), brushed
// stainless (circular streaks in the roughness), anodized (a faint satin grain)
let FINISH_MAPS = null;
export function finishMaps() {
  if (FINISH_MAPS) return FINISH_MAPS;
  const seam = (q, w) => Math.max(0, 1 - Math.abs(q) / w);
  const tiH = (u, v) => {
    const fu = (u * 48) % 1, fv = v;
    let h = 0.5 - 0.5 * seam(Math.min(fu, 1 - fu), 0.03) - 0.5 * seam(fv - 0.08, 0.02) - 0.5 * seam(fv - 0.92, 0.02);
    for (const rv of [0.2, 0.8]) { const du = ((u * 96 + 0.5) % 1) - 0.5, dv = (v - rv) * 6; const r = Math.hypot(du, dv); if (r < 0.22) h += 0.6 * Math.sqrt(1 - (r / 0.22) ** 2); }
    return h + 0.03 * grain(Math.floor(u * 512) * 7 + Math.floor(v * 64) * 131);
  };
  FINISH_MAPS = {
    tiNormal: normalMapFrom(1024, 64, tiH, 3),
    tiRough: greyMapFrom(256, 64, (u, v) => 0.42 + 0.12 * (grain(Math.floor(u * 256) + Math.floor(v * 64) * 977) - 0.5)),
    brushRough: greyMapFrom(64, 256, (u, v) => 0.2 + 0.22 * grain(Math.floor(v * 256) * 13 + 5) + 0.05 * grain(Math.floor(v * 256) * 7 + Math.floor(u * 8))),
    anoRough: greyMapFrom(128, 32, (u, v) => 0.3 + 0.08 * grain(Math.floor(u * 128) * 3 + Math.floor(v * 32) * 211)),
  };
  return FINISH_MAPS;
}

// ---- the surface layer (src/common/surface-detail.js): panel seams round and across, flush fasteners on the ring
// seams, circular brushing and a slightly different anodized sheen per panel. Built once, shared by every level.
let DETAIL = null;
export const PANEL_RINGS = [0.13, 0.27, 0.4, 0.62, 0.76, 0.88];
export const PANEL_SPOKES = 16;
export function hullDetail() {
  if (DETAIL) return DETAIL;
  const W = 1024, H = 256, F = field(W, H), vm = (PROFILE.upperLength + PROFILE.lowerLength);   // ~meters per unit v
  for (let y = 0; y < H; y++) {
    const v = (y + 0.5) / H, r = rAtV(v), mU = 2 * Math.PI * Math.max(0.4, r), band = PANEL_RINGS.filter((q) => q < v).length;
    const brush = 0.035 * (grain(y * 7 + 3) - 0.5);   // circular brushing: one streak per row, the same all the way round
    const dv = Math.min(...PANEL_RINGS.map((q) => Math.abs(v - q))) * vm;
    for (let x = 0; x < W; x++) {
      const u = (x + 0.5) / W, i = y * W + x, panel = Math.floor(u * PANEL_SPOKES) + band * 31;
      F.r[i] += brush + 0.05 * (grain(panel * 97 + 11) - 0.5);
      // spoke seams (every 1/16 of a turn; offset on alternate bands like riveted plating), ring seams
      const off = band % 2 ? 0.5 / PANEL_SPOKES : 0;
      const fr = ((((u + off) * PANEL_SPOKES) % 1) + 1) % 1, du = (Math.min(fr, 1 - fr) / PANEL_SPOKES) * mU;
      const d = Math.min(Math.abs(du), dv), w = 0.0045;
      if (v > 0.03 && v < 0.97 && Math.abs(v - 0.5) > 0.02 && d < w * 1.6) seamAt(F, i, 1 - smooth(w * 0.35, w * 1.6, d), 0.9);
    }
  }
  for (const q of PANEL_RINGS) {
    const r = rAtV(q), mU = 2 * Math.PI * r, n = Math.round(mU / 0.18);
    for (let k = 0; k < n; k++) fastener(F, (k + 0.5) / n, q + 0.012, mU, vm, { r: 0.006 });
  }
  DETAIL = packField(F, { normalScale: 1.2, wrap: true });
  return DETAIL;
}
/** The hull's color-slot picture (R primary, G accent, B base), so each slot's finish (metallic, satin) follows the paint. */
export function slotsTexture(pattern, paintAt, W = 256, H = 64) {
  const d = new Uint8Array(W * H * 4), C = { primary: [255, 0, 0], accent: [0, 255, 0], base: [0, 0, 255] };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const c = C[paintAt(pattern, (x + 0.5) / W, (y + 0.5) / H)], i = (y * W + x) * 4; d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255; }
  const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat); t.wrapS = THREE.RepeatWrapping; t.needsUpdate = true; return t;
}

/** A soft radial spot (white center fading out), for the beam's ground pool. */
let spotTex = null;
function spotTexture() {
  if (spotTex) return spotTex;
  const N = 64, d = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const r = Math.hypot(x - N / 2 + 0.5, y - N / 2 + 0.5) / (N / 2), a = Math.max(0, 1 - r) ** 1.6, i = (y * N + x) * 4; d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = Math.round(a * 255); }
  spotTex = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); spotTex.needsUpdate = true; return spotTex;
}

// ---- shaders for the effects (additive, no depth write: they never hide the saucer)
const ease3 = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
const effect = (uniforms, frag, side = THREE.FrontSide) => new THREE.ShaderMaterial({
  uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side, toneMapped: false,
  vertexShader: `varying vec3 vPos; varying vec3 vN; varying vec3 vV; varying vec2 vUv;
void main() { vPos = position; vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
  fragmentShader: `uniform float amount, time, glitch; uniform vec3 color; varying vec3 vPos; varying vec3 vN; varying vec3 vV; varying vec2 vUv;
${frag}`,
});
const CLOAK_FRAG = `void main() {
  float fres = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.2);
  float bands = 0.5 + 0.5 * sin(vPos.y * 13.0 + time * 3.1 + sin(vPos.x * 1.7 + time * 1.3) * 2.5 + sin(vPos.z * 2.3 - time) * 1.5);
  float a = amount * (0.12 + 0.88 * fres) * (0.55 + 0.45 * bands);
  vec3 c = color;
  float stripe = step(0.72, fract(vPos.y * 2.7 + time * 9.0)) * glitch;
  c = mix(c, vec3(1.0, 0.35, 0.9), stripe); a += stripe * 0.5 * glitch;
  gl_FragColor = vec4(c * a, a);
}`;
const HEAT_FRAG = `void main() {
  float lead = clamp(-vPos.z / 5.5 * 1.1 + 0.15, 0.0, 1.0);
  float under = clamp((3.75 - vPos.y) / 0.9, 0.0, 1.0);
  float fres = 0.5 + 0.5 * pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 1.5);
  float flick = 0.85 + 0.15 * sin(time * 23.0 + vPos.x * 5.0) * sin(time * 17.0 - vPos.z * 4.0);
  float g = amount * lead * (0.35 + 0.65 * lead) * under * fres * flick * 1.4;
  vec3 c = mix(vec3(1.0, 0.25, 0.05), mix(vec3(1.0, 0.62, 0.15), vec3(1.0, 0.95, 0.8), clamp(lead * lead * 1.2 - 0.2, 0.0, 1.0)), clamp(g * 1.6, 0.0, 1.0));
  gl_FragColor = vec4(c * min(1.5, g * 2.0), 1.0);   // (additive: the color is the glow)
}`;
const TRAIL_FRAG = `void main() {
  float near = 1.0 - vUv.y;
  float wave = 0.65 + 0.35 * sin(vUv.y * 40.0 - time * 18.0 + vUv.x * 25.0);
  float fres = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 0.8);
  float a = amount * pow(near, 1.6) * wave * (0.35 + 0.65 * fres) * 0.7;
  vec3 c = mix(vec3(0.55, 0.3, 1.0), vec3(1.0, 0.55, 0.2), near);
  gl_FragColor = vec4(c * a, a);
}`;
const COMB_FRAG = `void main() {
  float teeth = 0.25 + 0.75 * smoothstep(0.55, 0.95, abs(sin(vUv.x * 120.0)));
  float a = amount * teeth * (0.18 + 0.5 * (1.0 - vUv.y)) * (0.6 + 0.4 * sin(time * 9.0 + vUv.x * 30.0));
  gl_FragColor = vec4(color * a, a);
}`;
const BEAM_FRAG = `void main() {
  float top = vUv.y;
  float rings = 0.72 + 0.28 * sin(top * 34.0 - time * 5.0);
  float fres = 0.45 + 0.55 * pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 1.4);
  float a = amount * (0.16 + 0.34 * top) * rings * fres;
  gl_FragColor = vec4(color * a, a);
}`;

// a soft additive plume (bright at the nozzle, fading along its length); instanceColor sets each plume's brightness
const PLUME_FADE = {};
function plumeFade(flip) {
  if (PLUME_FADE[flip]) return PLUME_FADE[flip];
  const N = 64, d = new Uint8Array(N * 4);
  for (let i = 0; i < N; i++) { const v = (i + 0.5) / N, k = flip ? v : 1 - v, a = Math.round(255 * Math.max(0, k) ** 1.6); d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = a; d[i * 4 + 3] = 255; }
  const t = new THREE.DataTexture(d, 1, N, THREE.RGBAFormat); t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return (PLUME_FADE[flip] = t);
}
function plumeMat(color, flip = false) {
  return new THREE.MeshBasicMaterial({ color, alphaMap: plumeFade(flip), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false });
}

/** A simple placeholder pilot in the course alien's colors (the real rigged one comes from avioweave-people). */
function makeAlien(seg = 12) {
  const g = new THREE.Group(); g.name = 'pilot';
  const mat = (c, r = 0.6) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: 0 });
  const M = { skin: mat(ALIEN.skin, 0.55), suit: mat(ALIEN.suit, 0.7), trim: mat(ALIEN.trim, 0.4), eye: mat(ALIEN.eye, 0.15), cheek: mat(ALIEN.cheek, 0.7), shine: new THREE.MeshBasicMaterial({ color: 0xffffff }) };
  const add = (geo, m, name, parent = g) => { const o = new THREE.Mesh(geo, m); o.name = `pilot-${name}`; parent.add(o); return o; };
  const upper = new THREE.Group(); g.add(upper);
  add(new THREE.CapsuleGeometry(0.13, 0.16, 4, seg), M.suit, 'torso', upper).position.y = 0.2;
  const collar = add(new THREE.TorusGeometry(0.1, 0.022, 6, seg), M.trim, 'collar', upper); collar.rotation.x = Math.PI / 2; collar.position.y = 0.4;
  const belt = add(new THREE.TorusGeometry(0.135, 0.018, 6, seg), M.trim, 'belt', upper); belt.rotation.x = Math.PI / 2; belt.position.y = 0.1;
  add(new THREE.SphereGeometry(0.03, 8, 6), M.trim, 'buckle', upper).position.set(0, 0.1, -0.14);
  const head = new THREE.Group(); head.position.y = 0.62; upper.add(head);
  add(new THREE.SphereGeometry(0.21, seg + 4, seg), M.skin, 'head', head).scale.set(1.05, 0.95, 1);
  for (const s of [-1, 1]) {
    const e = add(new THREE.SphereGeometry(0.06, seg, 8), M.eye, 'eye', head); e.position.set(s * 0.075, 0.01, -0.18); e.scale.set(0.9, 1.1, 0.55);
    add(new THREE.SphereGeometry(0.016, 6, 4), M.shine, 'eye-shine', head).position.set(s * 0.075 + 0.018, 0.035, -0.215);
    const c = add(new THREE.SphereGeometry(0.035, 8, 6), M.cheek, 'cheek', head); c.position.set(s * 0.13, -0.07, -0.15); c.scale.set(1, 0.6, 0.4);
    const ear = add(new THREE.ConeGeometry(0.045, 0.13, 8), M.skin, 'ear', head); ear.position.set(s * 0.22, 0.0, 0); ear.rotation.z = -s * 1.2;
    const stalk = add(new THREE.CylinderGeometry(0.012, 0.014, 0.2, 6), M.skin, 'antenna', head); stalk.position.set(s * 0.08, 0.27, 0); stalk.rotation.z = -s * 0.35;
    add(new THREE.SphereGeometry(0.035, 8, 6), M.skin, 'antenna-ball', head).position.set(s * 0.115, 0.37, 0);
    const arm = add(new THREE.CapsuleGeometry(0.04, 0.2, 3, 8), M.suit, 'arm', upper); arm.position.set(s * 0.17, 0.26, -0.1); arm.rotation.x = 1.1;
    const cuff = add(new THREE.TorusGeometry(0.042, 0.012, 5, 10), M.trim, 'cuff', upper); cuff.position.set(s * 0.17, 0.19, -0.22); cuff.rotation.x = 1.1 + Math.PI / 2;
    add(new THREE.SphereGeometry(0.04, 8, 6), M.skin, 'hand', upper).position.set(s * 0.17, 0.17, -0.27);
  }
  const smile = add(new THREE.TorusGeometry(0.04, 0.008, 5, 10, Math.PI), M.suit, 'smile', head); smile.position.set(0, -0.09, -0.195); smile.rotation.z = Math.PI;
  // legs: seated (thighs forward, shins down) or standing; knee rings and navy boots
  const legs = [];
  for (const s of [-1, 1]) {
    const hip = new THREE.Group(); hip.position.set(s * 0.07, 0.02, 0); g.add(hip);
    const thigh = add(new THREE.CapsuleGeometry(0.055, 0.16, 3, 8), M.suit, 'thigh', hip);
    const knee = add(new THREE.TorusGeometry(0.058, 0.013, 5, 10), M.trim, 'knee', hip);
    const shin = add(new THREE.CapsuleGeometry(0.05, 0.14, 3, 8), M.suit, 'shin', hip);
    const boot = add(new THREE.SphereGeometry(0.065, 8, 6), M.suit, 'boot', hip); boot.scale.set(0.9, 0.6, 1.3);
    legs.push({ thigh, knee, shin, boot });
  }
  g.userData.pose = (p) => {
    const sit = p === 'seated';
    upper.position.y = sit ? 0 : 0.46;
    for (const L of legs) {
      if (sit) {
        // (0.9.4) the pilot seat is a low bucket on the flight deck: thighs forward, shins angled down to the deck
        L.thigh.rotation.set(Math.PI / 2, 0, 0); L.thigh.position.set(0, 0, -0.13);
        L.knee.rotation.set(0, 0, 0); L.knee.position.set(0, 0, -0.26);
        L.shin.rotation.set(0.9, 0, 0); L.shin.position.set(0, -0.03, -0.31); L.boot.position.set(0, -0.06, -0.38);
      } else {
        L.thigh.rotation.set(0, 0, 0); L.thigh.position.set(0, 0.36, 0); L.knee.rotation.set(Math.PI / 2, 0, 0); L.knee.position.set(0, 0.24, 0);
        L.shin.rotation.set(0, 0, 0); L.shin.position.set(0, 0.13, 0); L.boot.position.set(0, 0.035, -0.03);
      }
    }
  };
  g.userData.pose('seated');
  g.userData.materials = M;
  return g;
}
/** The placeholder pilot below high detail: seated only, one mesh per color (a few draws, a few hundred triangles). */
function makeAlienLite(seg = 8) {
  const g = new THREE.Group(); g.name = 'pilot';
  const parts = { skin: [], suit: [], trim: [], eye: [] }, T = (x, y, z, rx = 0, sx = 1, sy = 1, sz = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, 0)), new THREE.Vector3(sx, sy, sz));
  parts.suit.push({ geo: new THREE.CapsuleGeometry(0.13, 0.16, 2, seg), matrix: T(0, 0.2, 0) });
  parts.skin.push({ geo: new THREE.SphereGeometry(0.21, seg + 2, Math.max(4, seg - 2)), matrix: T(0, 0.62, 0, 0, 1.05, 0.95, 1) });
  for (const s of [-1, 1]) {
    parts.eye.push({ geo: new THREE.SphereGeometry(0.06, seg, 4), matrix: T(s * 0.075, 0.63, -0.18, 0, 0.9, 1.1, 0.55) });
    parts.skin.push({ geo: new THREE.CylinderGeometry(0.014, 0.014, 0.2, 4), matrix: T(s * 0.09, 0.89, 0) }, { geo: new THREE.SphereGeometry(0.035, 6, 4), matrix: T(s * 0.115, 0.99, 0) });
    parts.suit.push({ geo: new THREE.CapsuleGeometry(0.04, 0.2, 2, 6), matrix: T(s * 0.17, 0.26, -0.1, 1.1) }, { geo: new THREE.CapsuleGeometry(0.055, 0.16, 2, 6), matrix: T(s * 0.07, 0.02, -0.13, Math.PI / 2) }, { geo: new THREE.CapsuleGeometry(0.05, 0.14, 2, 6), matrix: T(s * 0.07, -0.03, -0.31, 0.9) });
    parts.trim.push({ geo: new THREE.TorusGeometry(0.058, 0.013, 4, 8), matrix: T(s * 0.07, 0, -0.26) });
  }
  parts.trim.push({ geo: new THREE.TorusGeometry(0.1, 0.022, 4, seg), matrix: T(0, 0.4, 0, Math.PI / 2) }, { geo: new THREE.TorusGeometry(0.135, 0.018, 4, seg), matrix: T(0, 0.1, 0, Math.PI / 2) });
  const mat = { skin: new THREE.MeshStandardMaterial({ color: ALIEN.skin, roughness: 0.55 }), suit: new THREE.MeshStandardMaterial({ color: ALIEN.suit, roughness: 0.7 }), trim: new THREE.MeshStandardMaterial({ color: ALIEN.trim, roughness: 0.4 }), eye: new THREE.MeshStandardMaterial({ color: ALIEN.eye, roughness: 0.15 }) };
  for (const k of Object.keys(parts)) { const m = new THREE.Mesh(bakeParts(parts[k]), mat[k]); m.name = `pilot-${k}`; g.add(m); }
  g.userData.materials = mat;
  return g;
}
/** A guest: legs, torso, head, hair (pose 'standing' | 'seated'), like Darner's passengers. */
function makeGuest(coat, seg = 10) {
  const g = new THREE.Group(); g.name = 'guest';
  const std = (c, r = 0.85) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
  const P = { pants: std(0x2d3540), skin: std(0xd9a47c, 0.8), hair: std(0x3a2a20, 0.9) };
  const add = (geo, m, name) => { const o = new THREE.Mesh(geo, m); o.name = name; g.add(o); return o; };
  const thighs = add(new THREE.BoxGeometry(0.34, 0.15, 0.46), P.pants, 'thighs'), shins = add(new THREE.BoxGeometry(0.3, 0.45, 0.13), P.pants, 'shins');
  const legs = add(new THREE.CylinderGeometry(0.14, 0.12, 0.86, seg), P.pants, 'legs'), torso = add(new THREE.CapsuleGeometry(0.17, 0.4, 3, seg), std(coat), 'torso');
  const head = add(new THREE.SphereGeometry(0.105, seg, seg >> 1), P.skin, 'head'), hair = add(new THREE.SphereGeometry(0.11, seg, seg >> 1, 0, Math.PI * 2, 0, Math.PI / 2.2), P.hair, 'hair');
  g.userData.pose = (p) => {
    const sit = p === 'seated'; legs.visible = !sit; thighs.visible = sit; shins.visible = sit;
    if (sit) { thighs.position.set(0, 0.06, -0.2); shins.position.set(0, -0.2, -0.43); torso.position.set(0, 0.42, 0.06); head.position.set(0, 0.88, 0.04); hair.position.set(0, 0.9, 0.05); }
    else { legs.position.set(0, 0.43, 0); torso.position.set(0, 1.12, 0); head.position.set(0, 1.58, 0); hair.position.set(0, 1.6, 0.01); }
  };
  g.userData.pose('standing');
  return g;
}

export function buildDoilyLevel(D, { detailShared, externalPilot = null } = {}) {
  const group = new THREE.Group();
  const body = new THREE.Group(); body.name = 'body'; group.add(body);
  const saucer = new THREE.Group(); saucer.name = 'saucer'; body.add(saucer);
  const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.1, ...extra });
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const mesh = (geo, mat, parent = saucer, name = '') => { const m = new THREE.Mesh(geo, mat); m.name = name; parent.add(m); return m; };
  const M = {
    hull: std(0xffffff, { roughness: 0.34, metalness: 0.55 }), rim: std(ALIEN.trim, { roughness: 0.3, metalness: 0.3 }), sleeve: std(0xc3c8cf, { roughness: 0.35, metalness: 0.5 }),
    metal: std(0xb7bec7, { roughness: 0.35, metalness: 0.9 }), steel: std(0x8f969e, { roughness: 0.3, metalness: 0.95 }), rubber: std(0x22252a, { roughness: 0.9, metalness: 0 }),
    gasket: std(0x1b1d22, { roughness: 0.85, metalness: 0 }), padRim: std(ALIEN.trim, { roughness: 0.4, metalness: 0.2 }), pod: std(0x2a2e36, { roughness: 0.4, metalness: 0.6 }),
    glass: new THREE.MeshStandardMaterial({ color: D.glass >= 1 ? 0x1d3b44 : 0xbfe8ff, roughness: 0.04, metalness: 0.1, transparent: D.glass < 1, opacity: D.glass, depthWrite: D.glass >= 1, side: D.glass < 1 ? THREE.DoubleSide : THREE.FrontSide }),
    emitter: std(0x1d3a2a, { roughness: 0.15, metalness: 0.3, emissive: new THREE.Color(ALIEN.glow), emissiveIntensity: 0.15 }),
    trimGlow: new THREE.MeshBasicMaterial({ color: 0x1d3a2a, toneMapped: false }), beacon: new THREE.MeshBasicMaterial({ color: ALIEN.trim, toneMapped: false }),
    rampTop: std(0x3a4150, { roughness: 0.85, metalness: 0.1 }), grip: std(0x1f232b, { roughness: 0.95 }), stripe: std(ALIEN.trim, { roughness: 0.5 }),
    dark: std(0x12151a, { roughness: 0.9, metalness: 0 }), well: std(0x2a2f38, { roughness: 0.8, side: THREE.DoubleSide }),
    marquee: new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, side: THREE.DoubleSide }),
    // inside
    floor: std(0x3a4458, { roughness: 0.85, metalness: 0.15 }), wall: std(0xdde1e7, { roughness: 0.7, metalness: 0.05, side: THREE.BackSide }), dado: std(ALIEN.suit, { roughness: 0.75, side: THREE.BackSide }),
    ceiling: std(0xe8ebef, { roughness: 0.8 }), console: std(ALIEN.suit, { roughness: 0.55, metalness: 0.2 }), consoleTrim: std(ALIEN.trim, { roughness: 0.4, metalness: 0.3 }),
    seat: std(0x34406a, { roughness: 0.95, metalness: 0 }), screen: new THREE.MeshBasicMaterial({ toneMapped: false }), lamp: new THREE.MeshBasicMaterial({ color: 0xfff1d8, toneMapped: false }),
    floorGlow: new THREE.MeshBasicMaterial({ color: 0x1d3a2a, toneMapped: false, transparent: true, opacity: 0.9 }),
    button: new THREE.MeshBasicMaterial({ color: ALIEN.glow, toneMapped: false }), button2: new THREE.MeshBasicMaterial({ color: ALIEN.trim, toneMapped: false }),
    // (0.11.0) the finishes: titanium caps, the anodized ring, the brushed band, rivet heads, gear wells, iris blades
    titan: std(0x5c626b, { roughness: 0.42, metalness: 0.85 }), anodized: std(0x2f56a8, { roughness: 0.3, metalness: 0.9 }), brushed: std(0xd9dde2, { roughness: 0.28, metalness: 0.95 }),
    rivet: std(0x8a9099, { roughness: 0.35, metalness: 0.9 }), wellIn: std(0x1c2027, { roughness: 0.85, metalness: 0.2, side: THREE.DoubleSide }),
    irisBlade: std(0xa3abb5, { roughness: 0.45, metalness: 0.35, side: THREE.DoubleSide }), amber: new THREE.MeshBasicMaterial({ color: 0x5a3a10, toneMapped: false }),
    leather: std(0x6b3f22, { roughness: 0.62, metalness: 0 }),
    fillerLabel: new THREE.MeshStandardMaterial({ transparent: true, roughness: 0.6, metalness: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
  };
  M.mirror = new THREE.MeshStandardMaterial({ color: 0x0b1118, roughness: 0.06, metalness: 1, envMapIntensity: 2.2 });   // (0.12.0) one-way mirror portholes
  M.door = M.sleeve; M.sleeve.side = THREE.DoubleSide; M.emitter.side = THREE.DoubleSide;   // (the left gear doors are mirrored copies)
  if (D.detail === 'high' || D.detail === 'medium') {   // (normal / roughness maps on the finishes; plain colors at low)
    const fin = finishMaps();
    M.titan.roughnessMap = fin.tiRough; M.anodized.roughnessMap = fin.anoRough; M.brushed.roughnessMap = fin.brushRough;
    M.titan.roughness = 1; M.anodized.roughness = 1; M.brushed.roughness = 1;
    if (D.detail === 'high') { M.titan.normalMap = fin.tiNormal; M.titan.normalScale = new THREE.Vector2(0.8, 0.8); }
  }
  M.hull.userData.role = 'base'; M.sleeve.userData.role = 'base'; M.rim.userData.role = 'accent'; M.padRim.userData.role = 'accent'; M.consoleTrim.userData.role = 'stripe';
  const parts = {}, anchors = {};

  // ---- hull: one surface of revolution, top (dome edge) to the emitter; the ramp hatch cut out of the underside
  const prof = hullProfile(D.upper, D.lower);
  {
    const A = D.around, pos = [], nrm = [], uv = [], idx = [];
    for (let i = 0; i < prof.length; i++) for (let j = 0; j <= A; j++) {
      const u = j / A, a = u * Math.PI * 2, s = Math.sin(a), c = -Math.cos(a), p = prof[i];
      pos.push(s * p.r, p.y, c * p.r); nrm.push(s * p.nr, p.ny, c * p.nr); uv.push(u, p.v);
    }
    const P = (k) => [pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]];
    for (let i = 0; i + 1 < prof.length; i++) for (let j = 0; j < A; j++) {
      const a = i * (A + 1) + j, b = a + 1, c = a + A + 1, d = c + 1;
      const m = [a, b, c, d].map(P).reduce((s, q) => [s[0] + q[0] / 4, s[1] + q[1] / 4, s[2] + q[2] / 4], [0, 0, 0]);
      if (inHatch(m[0], m[2], m[1])) continue;
      if (D.wells && inWell(m[0], m[1], m[2], 0.2)) continue;   // (the gear wells: a trim ring covers the cut's edge)
      idx.push(a, b, c, b, d, c);   // (counter-clockwise seen from outside)
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
    ensureDetailUv(geo);
    parts.hull = mesh(geo, M.hull, saucer, 'hull');
  }
  // the ramp's frame (0.11.0): the ramp runs along +x at z = RAMP.zc; inside this group local z is along the ramp and
  // local x across it, as the ramp was built before, so its parts keep their old math
  const rampFrame = new THREE.Group(); rampFrame.name = 'ramp-frame'; rampFrame.position.set(0, 0, RAMP.zc); rampFrame.rotation.y = Math.PI / 2; saucer.add(rampFrame);
  // the hatch well: four short walls from the underside up to the floor, so the cut never shows the empty inside
  // (0.11.0: each wall's lower edge follows the hull, so no wall hangs below the skin)
  {
    const y1 = CABIN.floor, L = RAMP.panel, zm = (RAMP.z0 + RAMP.z1) / 2, list = [];
    const wall = (a0, c0, a1, c1) => {   // a vertical strip between two ramp-frame points, hull to floor
      const n = 10, pos = [], idx = [];
      for (let k = 0; k <= n; k++) {
        const a = a0 + ((a1 - a0) * k) / n, c = c0 + ((c1 - c0) * k) / n, [x, z] = [a, RAMP.zc - c], yb = lowerY(Math.hypot(x, z)) - 0.004;
        pos.push(c, yb, a, c, y1, a);   // (ramp frame: x = across, z = along)
        if (k) { const i = k * 2; idx.push(i - 2, i, i - 1, i - 1, i, i + 1); }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
      g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
      list.push({ geo: g, matrix: new THREE.Matrix4() });
    };
    const h = RAMP.halfW;
    wall(RAMP.z0, -h, RAMP.z1, -h); wall(RAMP.z0, h, RAMP.z1, h); wall(RAMP.z0, -h, RAMP.z0, h); wall(RAMP.z1, -h, RAMP.z1, h);
    mesh(bakeParts(list), M.well, rampFrame, 'hatch-well');
    if (!D.interior) { const lid = mesh(new THREE.PlaneGeometry(RAMP.halfW * 2, L), M.dark, rampFrame, 'hatch-lid'); lid.rotation.x = Math.PI / 2; lid.position.set(0, y1, zm); }
    rampFrame.updateMatrixWorld(true); for (const c of rampFrame.children.filter((o) => /^hatch-/.test(o.name))) saucer.attach(c);   // (still parts: merged below)
  }

  // ---- the rim band (spins with ringSpin) and its sixteen light pods
  const ring = new THREE.Group(); ring.name = 'rim-ring'; saucer.add(ring); parts.ring = ring;
  {
    const pr = [[RIM.r0, RIM.y0], [RIM.r1 - 0.08, RIM.y0], [RIM.r1, RIM.y0 + 0.08], [RIM.r1, RIM.y1 - 0.08], [RIM.r1 - 0.08, RIM.y1], [RIM.r0, RIM.y1]].map(([x, y]) => new THREE.Vector2(x, y));
    const g = new THREE.LatheGeometry(pr, D.around); g.computeVertexNormals(); ensureDetailUv(g);
    parts.rimBand = mesh(g, M.rim, ring, 'rim-band');
  }
  // (all pods are one lens mesh with a color per pod, and one housing mesh: two draws however many pods there are)
  const pods = [], lensGeos = [], houseGeos = [], podVerts = [];
  const lensMat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  for (let i = 0; i < RIM.pods; i++) {
    const a = (i / RIM.pods) * Math.PI * 2, s = Math.sin(a), c = -Math.cos(a), at = V(s * (RIM.r1 + 0.005), HULL.rimY, c * (RIM.r1 + 0.005));
    const o = new THREE.Object3D(); o.position.copy(at); o.lookAt(V(s * 10, HULL.rimY, c * 10)); o.rotateX(Math.PI / 2); o.updateMatrix();
    houseGeos.push(new THREE.CylinderGeometry(0.16, 0.16, 0.05, D.pod[0]).applyMatrix4(o.matrix));
    const lg = new THREE.SphereGeometry(0.12, D.pod[0], D.pod[1], 0, Math.PI * 2, 0, Math.PI / 2).applyMatrix4(o.matrix);
    podVerts.push([lensGeos.reduce((n, g) => n + g.attributes.position.count, 0), lg.attributes.position.count]); lensGeos.push(lg);
    let glow = null;
    if (!D.simple) { glow = glowSprite(0xffffff, 1.0); glow.position.copy(at).add(V(s * 0.1, 0, c * 0.1)); ring.add(glow); }
    pods.push({ glow, at });
  }
  {
    const lg = mergeGeometries(lensGeos); lg.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(lg.attributes.position.count * 3).fill(0.13), 3));
    const lens = mesh(lg, lensMat, ring, 'pod-lenses'); lens.userData.keep = true; lens.userData.farKeep = true; parts.podLenses = lens;
    mesh(mergeGeometries(houseGeos), M.pod, ring, 'pod-housings');
  }
  parts.pods = pods;

  // ---- the glyph marquee: a glowing band on the top just inboard of the rim
  const marqueeCanvas = document.createElement('canvas'); marqueeCanvas.width = 2048; marqueeCanvas.height = 96;
  const marqueeTex = new THREE.CanvasTexture(marqueeCanvas); marqueeTex.wrapS = THREE.RepeatWrapping; marqueeTex.colorSpace = THREE.SRGBColorSpace; marqueeTex.repeat.x = -1;
  M.marquee.map = marqueeTex;
  {
    const ra = 5.0, rb = 5.28, g = new THREE.LatheGeometry([new THREE.Vector2(rb, upperY(rb) + 0.015), new THREE.Vector2(ra, upperY(ra) + 0.015)], D.around);
    parts.marquee = mesh(g, M.marquee, saucer, 'glyph-marquee'); parts.marquee.userData.keep = true; parts.marquee.renderOrder = 2;
  }
  // ---- (0.12.0) the portholes from outside: dark one-way mirrors in a band on the top (you can't see in; from inside
  // the cabin you see out through the round windows in its wall)
  {
    const list = [], n = D.simple ? 8 : 14;
    for (const az of PORTHOLES.az) {
      const F = hullFrame(4.78, (az * Math.PI) / 180, true, 0.007);
      list.push({ geo: new THREE.CircleGeometry(0.24, n).rotateX(-Math.PI / 2).scale(1, 1, 1.25), matrix: F });
    }
    mesh(bakeParts(list), D.simple ? M.dark : M.mirror, saucer, 'porthole-mirrors');
  }

  // ---- dome: a clear cap on a dark gasket, a little beacon on top
  {
    const th = Math.acos((DOME.sphereR - DOME.height) / DOME.sphereR);
    const g = new THREE.SphereGeometry(DOME.sphereR, D.dome[0], D.dome[1], 0, Math.PI * 2, 0, th);
    const dome = mesh(g, M.glass, saucer, 'dome-glass'); dome.position.y = DOME.centerY; dome.renderOrder = 3; parts.dome = dome;
    const gasket = mesh(new THREE.TorusGeometry(DOME.baseR, 0.07, 6, D.dome[0]), M.gasket, saucer, 'dome-gasket'); gasket.rotation.x = Math.PI / 2; gasket.position.y = DOME.baseY + 0.01;
    const under = mesh(new THREE.RingGeometry(CABIN.collarR - 0.05, DOME.baseR + 0.08, D.dome[0]), M.gasket, saucer, 'dome-gasket-under'); under.rotation.x = Math.PI / 2; under.position.y = DOME.baseY - 0.005;
    if (!D.interior) {   // no cabin: a dark floor under the glass (below the flight deck) so the empty hull never shows
      const blk = mesh(new THREE.CircleGeometry(CABIN.collarR + 0.05, D.dome[0]), M.dark, saucer, 'dome-floor'); blk.rotation.x = -Math.PI / 2; blk.position.y = DECK.y - 0.12;
    }
    const mast = mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.22, 8), M.metal, saucer, 'dome-mast'); mast.position.y = DOME.topY + 0.1;
    const bc = mesh(new THREE.SphereGeometry(0.1, 12, 8), M.beacon, saucer, 'dome-beacon'); bc.position.y = DOME.topY + 0.26; bc.userData.keep = true; bc.userData.farKeep = true;
  }

  // ---- underside (0.11.0): the belly iris in a short well, the main ring emitter round it (the hover thruster, its
  // glow plume below), a steel lip, the anti-gravity trim ring further out
  const iris = { blades: [] };
  {
    const R0 = IRIS.r, wellTop = CABIN.floor - 0.03;
    const wall = mesh(new THREE.CylinderGeometry(R0, R0, wellTop - IRIS.y + 0.02, D.dome[0], 1, true), M.wellIn, saucer, 'iris-well'); wall.position.y = (wellTop + IRIS.y) / 2;
    const ceil = mesh(new THREE.CircleGeometry(R0, D.dome[0]).rotateX(Math.PI / 2), M.wellIn, saucer, 'iris-well-top'); ceil.position.y = wellTop;
    // eight blades: flat sectors that overlap a little; each turns on a pin at the rim and swings out under the hull
    const n = IRIS.blades, bg = new THREE.Shape(), half = Math.PI / n * 1.25;
    bg.moveTo(0, 0); for (let k = 0; k <= 6; k++) { const t = -half + (2 * half * k) / 6; bg.lineTo(Math.cos(t) * (R0 + 0.06), Math.sin(t) * (R0 + 0.06)); } bg.closePath();
    const bgeo = new THREE.ShapeGeometry(bg); bgeo.rotateX(Math.PI / 2);   // (in the xz plane, facing down)
    if (!D.wells) {   // below high: one shutter disc that shrinks away as the iris opens (one draw)
      const sh = mesh(new THREE.CircleGeometry(R0 + 0.02, D.dome[0]).rotateX(Math.PI / 2), M.irisBlade, saucer, 'iris-shutter'); sh.position.y = IRIS.bladeY; sh.userData.keep = true; iris.shutter = sh;
    }
    for (let k = 0; k < (D.wells ? n : 0); k++) {
      const a = (k / n) * Math.PI * 2, pin = new THREE.Group(); pin.name = 'iris-blade-pin';
      const px = Math.cos(a + half) * (R0 + 0.02), pz = Math.sin(a + half) * (R0 + 0.02);
      pin.position.set(px, IRIS.bladeY + k * 0.0015, pz); saucer.add(pin);
      const b = mesh(bgeo.clone(), M.irisBlade, pin, 'iris-blade'); b.rotation.y = -a; b.position.set(-px, 0, -pz); b.userData.keep = true;
      iris.blades.push(pin);
    }
    // the main ring emitter (named 'emitter': apps highlight it) and the steel lip at the iris's edge
    const rg = new THREE.LatheGeometry([new THREE.Vector2(IRIS.ringR1, lowerY(IRIS.ringR1) - 0.012), new THREE.Vector2(IRIS.ringR0, lowerY(IRIS.ringR0) - 0.03)], D.dome[0]);
    const ring = mesh(rg, M.emitter, saucer, 'emitter'); ring.userData.keep = true;
    const er = mesh(new THREE.TorusGeometry(IRIS.r + 0.03, 0.035, 6, D.dome[0]), M.steel, saucer, 'emitter-ring'); er.rotation.x = Math.PI / 2; er.position.y = IRIS.y - 0.008;
    const tr = mesh(new THREE.TorusGeometry(2.8, 0.05, 6, D.around), M.trimGlow, saucer, 'trim-ring'); tr.rotation.x = Math.PI / 2; tr.position.y = lowerY(2.8) - 0.035; tr.userData.keep = true;
    parts.emitter = ring;
    // the hover plume: a soft glowing skirt under the ring emitter
    const pg = new THREE.CylinderGeometry((IRIS.ringR0 + IRIS.ringR1) / 2, (IRIS.ringR0 + IRIS.ringR1) / 2 + 0.9, 0.9, D.beam, 1, true); pg.translate(0, -0.45, 0);
    const plume = mesh(pg, plumeMat(ALIEN.glow, true), saucer, 'hover-plume'); plume.position.y = lowerY(1.3) - 0.03; plume.userData.dot = true; plume.renderOrder = 4; plume.visible = false;
    parts.hoverPlume = plume;
  }

  // ---- eight vectoring thrusters round the lower rim (0.11.0): a ball mount and a bell nozzle each (instanced: one
  // draw for all the nozzles, one for their hot throats, one for the plumes), glowing and pluming on the side away from
  // the travel or the lean; the nozzles swivel toward the exhaust
  const thr = { n: THRUSTERS.n, base: [], level: new Float32Array(THRUSTERS.n) };
  {
    const seg = D.seg, bell = new THREE.LatheGeometry([0.03, 0.06, 0.1, 0.135, 0.15].map((r, k) => new THREE.Vector2(r, -k * 0.07)), seg);
    const ball = new THREE.SphereGeometry(0.1, seg, Math.max(4, seg >> 1));
    const nozzleGeo = mergeGeometries([ball.toNonIndexed(), bell.toNonIndexed()].map((g) => { g.deleteAttribute('uv'); return g; }));
    const throatGeo = new THREE.CircleGeometry(0.13, seg).rotateX(Math.PI / 2).translate(0, -0.25, 0);
    const plumeGeo = new THREE.ConeGeometry(0.16, 1, seg, 1, true).rotateX(Math.PI).translate(0, -0.5, 0);   // (tip down, scaled by thrust)
    const noz = new THREE.InstancedMesh(nozzleGeo, M.steel, thr.n); noz.name = 'thruster-nozzles';
    const throat = new THREE.InstancedMesh(throatGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), thr.n); throat.name = 'thruster-throats';
    const pl = new THREE.InstancedMesh(plumeGeo, plumeMat(0xffffff), thr.n); pl.name = 'thruster-plumes'; pl.userData.dot = true; pl.renderOrder = 4; pl.frustumCulled = false;
    for (let i = 0; i < thr.n; i++) {
      const { at, out } = thrusterAt(i), o = V(out[0], 0, out[1]);
      thr.base.push({ at: V(...at).add(V(0, -0.06, 0)), out: o });
      throat.setColorAt(i, new THREE.Color(0x30180a)); pl.setColorAt(i, new THREE.Color(0));
    }
    for (const m of [noz, throat, pl]) { saucer.add(m); m.userData.keep = true; }
    thr.noz = noz; thr.throat = throat; thr.plume = pl;
  }
  parts.thrusters = thr;

  // ---- surface finishes (0.11.0): darker titanium caps round the dome and round the iris (riveted panels), a brushed
  // stainless band on the top, a blue anodized ring by the titanium cap. Thin shells a few mm over the painted hull.
  {
    const fin = finishMaps();
    const shell = (r0, r1, top, mat, name, off = 0.006) => {
      const pts = [];
      for (let k = 0; k <= 3; k++) { const r = r0 + ((r1 - r0) * k) / 3, nn = hullNormal(r, 0, top); pts.push(new THREE.Vector2(r + Math.hypot(nn.x, nn.z) * off, (top ? upperY(r) : lowerY(r)) + nn.y * off)); }
      let g = new THREE.LatheGeometry(pts, D.around); g.computeVertexNormals();
      // (lathe winding follows the profile's direction: flip it if the faces look into the hull)
      const n0 = new THREE.Vector3().fromBufferAttribute(g.attributes.normal, 0), p0 = new THREE.Vector3().fromBufferAttribute(g.attributes.position, 0);
      const want = hullNormal(Math.hypot(p0.x, p0.z), Math.atan2(p0.x, -p0.z), top);
      if (n0.dot(want) < 0) { g.dispose(); g = new THREE.LatheGeometry(pts.slice().reverse(), D.around); g.computeVertexNormals(); }
      return mesh(g, mat, saucer, name);
    };
    shell(DOME.baseR + 0.04, 3.0, true, M.titan, 'titanium-cap-top');
    shell(3.0, 3.12, true, M.anodized, 'anodized-ring');
    shell(4.25, 4.6, true, M.brushed, 'brushed-band');
    shell(IRIS.ringR1 + 0.02, 2.5, false, M.titan, 'titanium-cap-under');
    // recessed amber lights round the underside (in the titanium cap): a dark cup, an amber lens set into it
    {
      const cups = [], lenses = [], n = 12, r = 2.05;
      for (let k = 0; k < n; k++) {
        const F = hullFrame(r, ((k + 0.5) / n) * Math.PI * 2, false);
        cups.push({ geo: new THREE.CylinderGeometry(0.1, 0.1, 0.02, Math.max(8, D.seg)), matrix: F.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.004, 0)) });
        lenses.push({ geo: new THREE.CircleGeometry(0.075, Math.max(8, D.seg)).rotateX(-Math.PI / 2), matrix: F.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.0152, 0)) });
      }
      mesh(bakeParts(cups), M.dark, saucer, 'underside-light-cup');
      const lens = mesh(bakeParts(lenses), M.amber, saucer, 'underside-lights'); lens.userData.keep = true; lens.userData.farKeep = true; parts.amber = lens;
    }
    // real rivet heads at high: a row on each titanium cap and round each gear well
    if (D.rivets) {
      const list = [], head = () => new THREE.ConeGeometry(0.017, 0.012, 5, 1).translate(0, 0.006, 0);
      const row = (r, top, step) => { const n = Math.round((2 * Math.PI * r) / step); for (let k = 0; k < n; k++) list.push({ geo: head(), matrix: hullFrame(r, ((k + 0.5) / n) * Math.PI * 2, top, 0.004) }); };
      row(2.93, true, 0.24); row(2.56, true, 0.24); row(2.42, false, 0.24); row(1.5, false, 0.2);
      for (let i = 0; i < LEGS.angles.length; i++) {
        const a = LEGS.angles[i], az = Math.atan2(Math.cos(a), -Math.sin(a)), F = hullFrame(LEGS.rw, az, false);
        for (let k = 0; k < 18; k++) { const t = (k / 18) * Math.PI * 2; list.push({ geo: head(), matrix: F.clone().multiply(new THREE.Matrix4().makeTranslation(Math.cos(t) * (LEGS.well.r + 0.3), 0.01, Math.sin(t) * (LEGS.well.r + 0.3))) }); }
      }
      mesh(bakeParts(list), M.rivet, saucer, 'rivets');
    }
  }
  // (0.12.0) the airstair's opening runs 3.55 m under the hull: nothing laid over the underside may cover it, so the
  // shells, lights, rivets and the trim ring drop their triangles over it, and a titanium coaming frames the cut
  {
    const over = (x, y, z, pad) => { const [a, c] = modelToRamp(x, z); return y < HULL.rimY && Math.abs(c) < RAMP.halfW + pad && a > RAMP.z0 - pad && a < RAMP.z1 + pad; };
    const cut = (m, pad = 0.06) => {
      if (!m) return; m.updateMatrix();
      const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry, P = g.attributes.position, keep = [], v = new THREE.Vector3(), w = new THREE.Vector3();
      for (let t = 0; t < P.count; t += 3) {
        v.set(0, 0, 0); for (let j = 0; j < 3; j++) v.add(w.fromBufferAttribute(P, t + j)); v.multiplyScalar(1 / 3).applyMatrix4(m.matrix);
        if (!over(v.x, v.y, v.z, pad)) keep.push(t);
      }
      const out = new THREE.BufferGeometry();
      for (const [k, A] of Object.entries(g.attributes)) { const arr = new A.array.constructor(keep.length * 3 * A.itemSize); keep.forEach((t, i) => { for (let j = 0; j < 3 * A.itemSize; j++) arr[i * 3 * A.itemSize + j] = A.array[t * A.itemSize + j]; }); out.setAttribute(k, new THREE.BufferAttribute(arr, A.itemSize)); }
      if (g !== m.geometry) g.dispose(); m.geometry.dispose(); m.geometry = out;
    };
    for (const n of ['titanium-cap-under', 'trim-ring', 'rivets', 'underside-light-cup', 'underside-lights']) cut(saucer.getObjectByName(n));
    // the coaming: a flat titanium frame round the opening, its strips following the hull
    const strips = [], h = RAMP.halfW, wdt = 0.14;
    const strip = (a0, c0, a1, c1, nx) => {
      const n = 10, pos = [], idx = [], uv = [];
      for (let k = 0; k <= n; k++) {
        const a = a0 + ((a1 - a0) * k) / n, c = c0 + ((c1 - c0) * k) / n;
        for (const s2 of [0, 1]) { const aa = a + (nx[0] * wdt * s2), cc = c + (nx[1] * wdt * s2), [x, z] = [aa, RAMP.zc - cc]; pos.push(x, lowerY(Math.hypot(x, z)) - 0.01, z); uv.push(k / n, s2); }
        if (k) { const b = (k - 1) * 2; idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      if (g.attributes.normal.getY(0) > 0) { idx.reverse(); g.setIndex(idx); g.computeVertexNormals(); }   // (face down, out of the hull)
      strips.push(g);
    };
    if (!D.simple) {
    strip(RAMP.z0 - wdt, -h, RAMP.z1 + wdt, -h, [0, -1]); strip(RAMP.z0 - wdt, h, RAMP.z1 + wdt, h, [0, 1]);
    strip(RAMP.z0, -h, RAMP.z0, h, [-1, 0]); strip(RAMP.z1, -h, RAMP.z1, h, [1, 0]);
    const cg = mergeGeometries(strips.map((g) => g.index ? g.toNonIndexed() : g)); mesh(cg, M.titan, saucer, 'hatch-coaming');
    }
  }

  // ---- fittings on the top (0.11.0): the fuel filler by the rim (it takes a teaspoon of starlight; a glyph label, no
  // words), four louvered vents and four access panels with their fasteners and a latch
  const fillerCanvas = document.createElement('canvas'); fillerCanvas.width = fillerCanvas.height = 256;
  if (D.fittings) {
    const F = FITTINGS, seg = D.seg, dark = [], plate = [], metalP = [], titanP = [];
    const at = (f, x = 0, y = 0, z = 0, extra = new THREE.Matrix4()) => hullFrame(f.r, f.az, true).multiply(new THREE.Matrix4().makeTranslation(x, y, z)).multiply(extra);
    // filler: a titanium collar, a cap with a cross grip, the glyph label round it
    const fl = F.filler;
    titanP.push({ geo: new THREE.CylinderGeometry(0.15, 0.17, 0.03, seg * 2), matrix: at(fl, 0, 0.012, 0) });
    metalP.push({ geo: new THREE.CylinderGeometry(0.11, 0.115, 0.035, seg * 2), matrix: at(fl, 0, 0.04, 0) });
    for (const ry of [0, Math.PI / 2]) metalP.push({ geo: new THREE.BoxGeometry(0.17, 0.025, 0.03), matrix: at(fl, 0, 0.068, 0, new THREE.Matrix4().makeRotationY(ry)) });
    const lab = mesh(new THREE.PlaneGeometry(0.62, 0.62).rotateX(-Math.PI / 2), M.fillerLabel, saucer, 'filler-label');
    lab.matrixAutoUpdate = false; lab.matrix.copy(at(fl, 0, 0.004, 0)); lab.userData.keep = true;
    // vents: a dark recess with five angled louvers
    for (const v of F.vents) {
      dark.push({ geo: new THREE.BoxGeometry(v.w, 0.01, v.l), matrix: at(v, 0, 0.002, 0) });
      plate.push({ geo: new THREE.BoxGeometry(v.w + 0.06, 0.012, 0.03), matrix: at(v, 0, 0.006, v.l / 2 + 0.015) }, { geo: new THREE.BoxGeometry(v.w + 0.06, 0.012, 0.03), matrix: at(v, 0, 0.006, -v.l / 2 - 0.015) });
      plate.push({ geo: new THREE.BoxGeometry(0.03, 0.012, v.l), matrix: at(v, v.w / 2 + 0.015, 0.006, 0) }, { geo: new THREE.BoxGeometry(0.03, 0.012, v.l), matrix: at(v, -v.w / 2 - 0.015, 0.006, 0) });
      for (let k = 0; k < 5; k++) metalP.push({ geo: new THREE.BoxGeometry(v.w - 0.02, 0.006, 0.07), matrix: at(v, 0, 0.012, -v.l / 2 + 0.05 + (k * (v.l - 0.1)) / 4, new THREE.Matrix4().makeRotationX(0.5)) });
    }
    // access panels: a slightly raised plate, a dark seam round it, four fasteners and a flush latch
    for (const q of F.panels) {
      dark.push({ geo: new THREE.BoxGeometry(q.w + 0.03, 0.006, q.l + 0.03), matrix: at(q, 0, 0.002, 0) });
      plate.push({ geo: new THREE.BoxGeometry(q.w, 0.012, q.l), matrix: at(q, 0, 0.006, 0) });
      for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) titanP.push({ geo: new THREE.CylinderGeometry(0.018, 0.018, 0.008, 6), matrix: at(q, sx * (q.w / 2 - 0.04), 0.014, sz * (q.l / 2 - 0.04)) });
      dark.push({ geo: new THREE.BoxGeometry(0.12, 0.004, 0.035), matrix: at(q, 0, 0.0135, q.l / 2 - 0.06) });
    }
    mesh(bakeParts(dark), M.dark, saucer, 'fitting-recess');
    mesh(bakeParts(plate), M.sleeve, saucer, 'access-panel');
    mesh(bakeParts(metalP), M.metal, saucer, 'fitting-metal');
    mesh(bakeParts(titanP), M.titan, saucer, 'fitting-titanium');
  }

  // ---- three landing legs (0.11.0): each folds away flush into a round well in the underside, behind two doors. The
  // sleeve is inside the hull; three stages telescope out of the well; the rubber pad with its accent rim stays level.
  // Going down the doors open first, then the leg extends (and back the other way). A titanium trim ring shows where
  // each pad comes out. At high the wells are real holes with walls; lower levels show the open well as a dark disc.
  // (each kind of leg part is one instanced mesh for all three legs, the six doors another: a few draws in all)
  const legs = [], NL = LEGS.angles.length, doorGeo = (() => { const g = new THREE.CircleGeometry(LEGS.well.r - 0.012, Math.max(8, D.leg), -Math.PI / 2, Math.PI); g.rotateX(-Math.PI / 2); g.translate(-LEGS.well.r, 0, 0); return g; })();
  const inst = (geo, mat, name, n = NL) => { const m = new THREE.InstancedMesh(geo, mat, n); m.name = name; m.userData.keep = true; m.frustumCulled = false; saucer.add(m); return m; };
  const LP = {
    sleeve: D.wells ? inst(new THREE.CylinderGeometry(0.19, 0.2, LEGS.sleeve, D.leg).translate(0, -LEGS.sleeve / 2, 0), M.sleeve, 'leg-sleeve') : null,
    s1: inst(new THREE.CylinderGeometry(0.145, 0.145, 1.0, D.leg), M.metal, 'leg-stage1'),
    s2: inst(new THREE.CylinderGeometry(0.118, 0.118, 1.0, D.leg), M.steel, 'leg-stage2'),
    s3: inst(new THREE.CylinderGeometry(0.092, 0.092, 1.0, D.leg), M.metal, 'leg-stage3'),
    ball: inst(new THREE.SphereGeometry(0.11, D.leg, D.leg >> 1).translate(0, LEGS.pad.h / 2 + 0.04, 0), M.steel, 'leg-ball'),
    pad: inst(new THREE.CylinderGeometry(LEGS.pad.r * 0.92, LEGS.pad.r, LEGS.pad.h, D.leg + 4), M.rubber, 'leg-pad'),
    rim: inst(new THREE.TorusGeometry(LEGS.pad.r * 0.94, 0.025, 5, D.leg + 4).rotateX(Math.PI / 2).translate(0, LEGS.pad.h / 2, 0), M.padRim, 'leg-pad-rim'),
    door: inst(doorGeo, M.door, 'leg-door', NL * 2),
  };
  LP.pad.userData.farKeep = true;
  const wellParts = [], trimParts = [], seamParts = [];
  for (let i = 0; i < NL; i++) {
    const { top, dir, well } = legFrame(i), q = new THREE.Quaternion().setFromUnitVectors(V(0, -1, 0), V(...dir));
    const root = new THREE.Matrix4().compose(V(...top), q, V(1, 1, 1));
    if (LP.sleeve) LP.sleeve.setMatrixAt(i, root);
    // the well, its trim ring and its two doors, in a frame on the underside (+y out of the skin)
    const a = LEGS.angles[i], az = Math.atan2(Math.cos(a), -Math.sin(a)), F = hullFrame(LEGS.rw, az, false);
    const at = (x, y, z) => F.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, z));
    if (D.wells) {
      wellParts.push({ geo: new THREE.CylinderGeometry(LEGS.well.r, LEGS.well.r, LEGS.well.depth, 24, 1, true), matrix: at(0, -LEGS.well.depth / 2 + 0.01, 0) });
      wellParts.push({ geo: new THREE.CircleGeometry(LEGS.well.r, 24).rotateX(Math.PI / 2), matrix: at(0, -LEGS.well.depth + 0.01, 0) });
      trimParts.push({ geo: new THREE.RingGeometry(LEGS.well.r - 0.005, LEGS.well.r + 0.4, 40).rotateX(-Math.PI / 2), matrix: at(0, 0.006, 0) });
      seamParts.push({ geo: new THREE.RingGeometry(LEGS.well.r - 0.01, LEGS.well.r + 0.025, 40).rotateX(-Math.PI / 2), matrix: at(0, 0.008, 0) });
    } else {
      wellParts.push({ geo: new THREE.CircleGeometry(LEGS.well.r, Math.max(8, D.leg)).rotateX(-Math.PI / 2), matrix: at(0, 0.004, 0) });
      seamParts.push({ geo: new THREE.RingGeometry(LEGS.well.r - 0.01, LEGS.well.r + 0.04, Math.max(8, D.leg)).rotateX(-Math.PI / 2), matrix: at(0, 0.005, 0) });
    }
    legs.push({ root, q, F, dir: V(...dir), top: V(...top), well: V(...well) });
  }
  mesh(bakeParts(wellParts), M.wellIn, saucer, D.wells ? 'leg-well' : 'leg-well-open').userData.keep = true;
  if (trimParts.length) mesh(bakeParts(trimParts), M.sleeve, saucer, 'leg-well-trim');   // (a painted collar over the cut's edge)
  mesh(bakeParts(seamParts), M.dark, saucer, 'leg-well-seam');
  legs.parts = LP;
  parts.legs = legs;

  // ---- the ramp: a panel hinged at its outer edge (floor level), its underside following the hull, and an extension
  // that slides out of its inner end. 0.12.0: the belly AIRSTAIR: the panel is 3.55 m of hull; its treads lie flush in
  // it while shut and turn level as it swings down (each on its own pivot, counter-turning), the handrails rise out of
  // channels on both sides, and the lower flight with two more treads slides out to the ground.
  const rampPivot = new THREE.Group(); rampPivot.name = 'ramp'; rampPivot.position.set(0, CABIN.floor, RAMP.z1); rampFrame.add(rampPivot);
  const treads = [], railPosts = [];
  {
    const shape = new THREE.Shape(), n = D.simple ? 3 : 10, L = RAMP.panel, top = -0.04;
    shape.moveTo(-L, top); shape.lineTo(0, top);
    for (let k = 0; k <= n; k++) { const z = -L * (k / n); shape.lineTo(z, lowerY(Math.hypot(RAMP.z1 + z, RAMP.zc)) - 0.012 - CABIN.floor); }
    shape.closePath();
    const g = new THREE.ExtrudeGeometry(shape, { depth: RAMP.halfW * 2 - 0.02, bevelEnabled: false, curveSegments: 1 });
    g.applyMatrix4(new THREE.Matrix4().set(0, 0, -1, RAMP.halfW - 0.01, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1)); g.computeVertexNormals();   // (x = -w keeps the winding)
    mesh(g, M.sleeve, rampPivot, 'ramp-panel');
    // the treads: 28 cm deep, 1.0 m wide, hinged at their back edge (toward the cabin) on the panel; level when open
    const going = RAMP.length / RAMP.steps, tw = RAMP.halfW * 2 - 0.22, nPanel = Math.floor(L / going);
    const tg = new THREE.BoxGeometry(tw, 0.035, going * 0.92).translate(0, 0.0175, -going * 0.46);
    const tim = new THREE.InstancedMesh(tg, M.grip, RAMP.steps); tim.name = 'ramp-tread'; rampPivot.add(tim);
    let nim = null;
    if (!D.simple) { nim = new THREE.InstancedMesh(new THREE.BoxGeometry(tw, 0.012, 0.035).translate(0, 0.04, -going * 0.9), M.stripe, RAMP.steps); nim.name = 'ramp-tread-nose'; rampPivot.add(nim); }
    for (let k = 0; k < RAMP.steps; k++) treads.push({ z: -(k + 0.02) * going, onExt: k >= nPanel });
    parts.rampTreadMesh = { tim, nim, top };
    const ext = new THREE.Group(); ext.name = 'ramp-extension'; rampPivot.add(ext);
    const eb = mesh(new THREE.BoxGeometry(RAMP.halfW * 2 - 0.2, 0.05, RAMP.extension + 0.12), M.rampTop, ext, 'ramp-extension-flight'); eb.position.set(0, -0.04, 0);
    ext.position.set(0, 0, -L + (RAMP.extension + 0.12) / 2); parts.rampExt = ext;
    parts.rampExtFull = -L + (RAMP.extension + 0.12) / 2 - RAMP.extension;
    // the handrails: posts that stand up out of side channels as it opens, and a rail along their tops (one mesh of
    // posts per side, scaled up as a whole)
    for (const sx of (D.simple ? [] : [-1, 1])) {
      const side = new THREE.Group(); side.name = 'ramp-handrail'; side.position.set(sx * (RAMP.halfW - 0.05), top, 0); rampPivot.add(side);
      const nPost = 5, pg = [];
      for (let k = 0; k < nPost; k++) pg.push(new THREE.CylinderGeometry(0.018, 0.018, 1, 6).translate(0, 0.5, -0.15 - (k * (L - 0.3)) / (nPost - 1)));
      const posts = mesh(mergeGeometries(pg), M.metal, side, 'ramp-handrail-posts'); side.userData.posts = posts;
      const rail = mesh(new THREE.CylinderGeometry(0.022, 0.022, L - 0.1, 6), M.metal, side, 'ramp-handrail-rail'); rail.rotation.x = Math.PI / 2; rail.position.set(0, 1, -L / 2);
      side.userData.rail = rail;
      parts[sx < 0 ? 'rampRailL' : 'rampRailR'] = side;
    }
  }
  parts.rampTreads = treads;
  parts.ramp = rampPivot;

  // ---- inside (high only): floor with the hatch, wall, ceiling ring and collar, the glyph console, seats, light
  const screenCanvas = document.createElement('canvas'); screenCanvas.width = 512; screenCanvas.height = 160;
  const screenTex = new THREE.CanvasTexture(screenCanvas); screenTex.colorSpace = THREE.SRGBColorSpace; M.screen.map = screenTex;
  if (D.interior) {
    const C = CABIN;
    const fs = new THREE.Shape(); fs.absarc(0, 0, C.r, 0, Math.PI * 2, false);
    // (0.11.0: the hatch runs along +x at z = zc; shape y is -z)
    const hz0 = -(RAMP.zc + RAMP.halfW), hz1 = -(RAMP.zc - RAMP.halfW);
    const hole = new THREE.Path(); hole.moveTo(RAMP.z0, hz0); hole.lineTo(RAMP.z0, hz1); hole.lineTo(RAMP.z1, hz1); hole.lineTo(RAMP.z1, hz0); hole.closePath(); fs.holes.push(hole);
    const fg = new THREE.ShapeGeometry(fs, 48); fg.rotateX(-Math.PI / 2);
    mesh(fg, M.floor, saucer, 'cabin-floor').position.y = C.floor;
    const vp = mesh(new THREE.RingGeometry(0.42, 0.56, 40), M.floorGlow, saucer, 'beam-viewport'); vp.rotation.x = -Math.PI / 2; vp.position.y = C.floor + 0.004;
    // (0.12.0) the wall with a band of portholes: below and above the band plain cylinders; the band itself one panel
    // per porthole with a round hole, wrapped round the wall; a frame ring in each. The hull is drawn from outside only,
    // so through a hole you see out; from outside each porthole is a dark one-way mirror on the hull.
    // (the porthole wall, the stair and the pedestal with the engine room door are in the inside shell: shown only
    // while the camera is inside; outside a plain wall stands in, which nobody sees through the hull anyway)
    const wallIn = M.wall.clone(); wallIn.side = THREE.DoubleSide; M.wallIn = wallIn;   // (the shell's wall pieces face either way: seen from inside only)
    const shell = new THREE.Group(); shell.name = 'cabin-inside-shell'; shell.visible = false; saucer.add(shell); parts.insideShell = shell;
    const plain = mesh(new THREE.CylinderGeometry(C.r, C.r, C.height, 48, 1, true), M.wall, saucer, 'cabin-wall'); plain.position.y = C.floor + C.height / 2; plain.userData.keep = true; parts.plainWall = plain;
    {
      const P = PORTHOLES, bandH = P.r * 2 + 0.24, b0 = P.y - bandH / 2, b1 = P.y + bandH / 2;
      const low = mesh(new THREE.CylinderGeometry(C.r, C.r, b0 - C.floor, 72, 1, true), M.wallIn, shell, 'cabin-wall'); low.position.y = (C.floor + b0) / 2;
      const up = mesh(new THREE.CylinderGeometry(C.r, C.r, C.ceiling - b1, 72, 1, true), M.wallIn, shell, 'cabin-wall'); up.position.y = (b1 + C.ceiling) / 2;
      const circ = 2 * Math.PI * C.r, panels = [], frames = [];
      // the band split at the middles between portholes; a panel with a hole where a porthole is, plain otherwise
      const az = P.az.map((d) => (d * Math.PI) / 180), cuts = [];
      for (let k = 0; k < az.length; k++) { const a0 = az[k], a1 = az[(k + 1) % az.length] + (k + 1 === az.length ? Math.PI * 2 : 0); cuts.push((a0 + a1) / 2); }
      for (let k = 0; k < az.length; k++) {
        const s0 = cuts[(k - 1 + az.length) % az.length] - (k === 0 ? Math.PI * 2 : 0), s1 = cuts[k], w0 = (s0 - az[k]) * C.r, w1 = (s1 - az[k]) * C.r;
        // a ring-to-rectangle strip round the hole (no triangulator: rays from the porthole's middle, the rectangle's
        // corners among them), so nothing is left open between the hole and the panel's edge
        const hb = bandH / 2, corners = [[w1, hb], [w0, hb], [w0, -hb], [w1, -hb]].map(([x, y]) => Math.atan2(y, x));
        const angs = [...Array.from({ length: 64 }, (_, i) => (i / 64) * Math.PI * 2 - Math.PI), ...corners].sort((p0, p1) => p0 - p1);
        const toRect = (t) => { const cx = Math.cos(t), cy = Math.sin(t); let k = Infinity; if (cx > 1e-9) k = Math.min(k, w1 / cx); if (cx < -1e-9) k = Math.min(k, w0 / cx); if (cy > 1e-9) k = Math.min(k, hb / cy); if (cy < -1e-9) k = Math.min(k, -hb / cy); return [cx * k, cy * k]; };
        const pts = [], idx = [];
        angs.forEach((t, i) => { pts.push(Math.cos(t) * P.r, Math.sin(t) * P.r, 0, ...toRect(t), 0); const a0 = i * 2, b0 = ((i + 1) % angs.length) * 2; idx.push(a0, a0 + 1, b0, b0, a0 + 1, b0 + 1); });
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); g.setIndex(idx);
        g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pts.length / 3) * 2), 2));
        const pos = g.attributes.position;
        // wrap: x = meters round the wall from the porthole (azimuth az[k]); y = height from the band middle
        for (let i = 0; i < pos.count; i++) { const t = az[k] + pos.getX(i) / C.r, y = pos.getY(i); pos.setXYZ(i, C.r * Math.sin(t), P.y + y, -C.r * Math.cos(t)); }
        g.computeVertexNormals(); panels.push(g);
        const fr = new THREE.RingGeometry(P.r - 0.005, P.r + 0.05, 20).rotateY(Math.PI); fr.applyMatrix4(new THREE.Matrix4().makeRotationY(-az[k])); fr.translate(...[C.r * Math.sin(az[k]) * 0.995, P.y, -C.r * Math.cos(az[k]) * 0.995]);
        frames.push(fr);
      }
      void circ;
      mesh(mergeGeometries(panels.map((g) => g.index ? g.toNonIndexed() : g)), M.wallIn, shell, 'cabin-wall-portholes');
      mesh(mergeGeometries(frames.map((g) => g.index ? g.toNonIndexed() : g)), M.steel, shell, 'porthole-frame');
    }
    const dado = mesh(new THREE.CylinderGeometry(C.r - 0.01, C.r - 0.01, 0.55, 72, 1, true), M.dado, saucer, 'cabin-dado'); dado.position.y = C.floor + 0.275;
    const ceil = mesh(new THREE.RingGeometry(C.collarR, C.r, 72), M.ceiling, saucer, 'cabin-ceiling'); ceil.rotation.x = Math.PI / 2; ceil.position.y = C.ceiling;
    const collar = mesh(new THREE.CylinderGeometry(C.collarR, C.collarR, DOME.baseY - C.ceiling + 0.02, 48, 1, true), M.wall, saucer, 'cabin-collar'); collar.position.y = (C.ceiling + DOME.baseY) / 2;
    // guest seats: a cushion, a back and a pedestal, turned to their yaw
    for (const s of SEATS.slice(1)) {
      const sg = new THREE.Group(); sg.name = `seat-${s.id}`; sg.position.set(s.at[0], C.floor, s.at[2]); sg.rotation.y = -s.yaw * Math.PI / 180; saucer.add(sg);
      mesh(new THREE.CylinderGeometry(0.08, 0.16, SEAT.h - 0.12, 12), M.steel, sg, 'seat-pedestal').position.y = (SEAT.h - 0.12) / 2;
      const cush = mesh(new THREE.BoxGeometry(SEAT.w, 0.12, SEAT.d), M.seat, sg, 'seat-cushion'); cush.position.y = SEAT.h - 0.06;
      const back = mesh(new THREE.BoxGeometry(SEAT.w, SEAT.back, 0.1), M.seat, sg, 'seat-back'); back.position.set(0, SEAT.h + SEAT.back / 2, SEAT.d / 2 + 0.02); back.rotation.x = -0.12;
      const pip = mesh(new THREE.BoxGeometry(SEAT.w + 0.01, 0.03, 0.11), M.consoleTrim, sg, 'seat-trim'); pip.position.set(0, SEAT.h + SEAT.back - 0.02, SEAT.d / 2 + 0.06);
      sg.updateMatrixWorld(true); for (const c of [...sg.children]) saucer.attach(c); saucer.remove(sg);   // (still parts: merged below)
    }
    // (0.12.0) the flight deck: a wide round deck on a wide pedestal (the engine room inside, a small door at the
    // front), guard rails all round with one opening at the stair top, and a spiral stair round the back of the pedestal
    {
      const D2 = DECK, top = D2.y, under = top - D2.thick, P = D2.column;
      const deck = mesh(new THREE.CylinderGeometry(D2.r, D2.r - 0.04, D2.thick, 48), M.floor, saucer, 'deck'); deck.position.set(D2.x, top - D2.thick / 2, D2.z);
      const edge = mesh(new THREE.TorusGeometry(D2.r - 0.005, 0.02, 5, 48), M.consoleTrim, saucer, 'deck-edge'); edge.rotation.x = Math.PI / 2; edge.position.set(D2.x, top - 0.015, D2.z);
      // the pedestal: a cylinder wall with the door cut out (a gap in its sweep) and a lintel over the door
      const dHalf = (ENGINE_DOOR.w / 2) / P, wallH = under - C.floor;
      // three.js cylinders start their sweep at +z going toward +x (thetaStart from +z): phi is the same measure
      const pg = new THREE.CylinderGeometry(P, P, wallH, 40, 1, true, ENGINE_DOOR.phi + dHalf, Math.PI * 2 - 2 * dHalf);
      const ped = mesh(pg, M.console, shell, 'deck-pedestal'); ped.position.set(D2.x, C.floor + wallH / 2, D2.z); M.console.side = THREE.DoubleSide;
      const lint = mesh(new THREE.CylinderGeometry(P, P, wallH - ENGINE_DOOR.h, 8, 1, true, ENGINE_DOOR.phi - dHalf, 2 * dHalf), M.console, shell, 'deck-pedestal-lintel'); lint.position.set(D2.x, C.floor + ENGINE_DOOR.h + (wallH - ENGINE_DOOR.h) / 2, D2.z);
      const band = mesh(new THREE.TorusGeometry(P + 0.01, 0.018, 5, 40), M.consoleTrim, shell, 'deck-pedestal-band'); band.rotation.x = Math.PI / 2; band.position.set(D2.x, C.floor + 0.08, D2.z);
      const ceilE = mesh(new THREE.CircleGeometry(P, 32).rotateX(Math.PI / 2), M.wellIn, shell, 'engine-room-ceiling'); ceilE.position.set(D2.x, under - 0.002, D2.z);
      // the engine room door: a small door (0.62 x 1.35 m, crew size) hinged at its left edge; the bumper sticker on it
      const [hx, hz] = aroundDeck(P + 0.01, ENGINE_DOOR.phi + dHalf), hinge = new THREE.Group(); hinge.name = 'engine-door'; hinge.position.set(hx, C.floor, hz);
      hinge.rotation.y = ENGINE_DOOR.phi + Math.PI; hinge.userData.base = hinge.rotation.y; shell.add(hinge);
      const dp = mesh(new THREE.BoxGeometry(ENGINE_DOOR.w, ENGINE_DOOR.h - 0.02, 0.035), M.door, hinge, 'engine-door-panel'); dp.position.set(ENGINE_DOOR.w / 2, ENGINE_DOOR.h / 2, 0); dp.userData.keep = true;
      const knob = mesh(new THREE.SphereGeometry(0.03, 8, 6), M.metal, hinge, 'engine-door-knob'); knob.position.set(ENGINE_DOOR.w - 0.08, 0.95, 0.04); knob.userData.keep = true;
      parts.engineDoor = hinge;
      // the bumper sticker on the door's cabin side: MY OTHER UFO IS A WEATHER BALLOON
      {
        const c = document.createElement('canvas'); c.width = 1024; c.height = 256; const x = c.getContext('2d');
        if (x && typeof x.fillRect === 'function') {
          x.fillStyle = '#ffffff'; x.fillRect(0, 0, 1024, 256); x.fillStyle = '#1d4ed8'; x.fillRect(0, 0, 1024, 22); x.fillRect(0, 234, 1024, 22);
          x.fillStyle = '#b3121a'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = 'bold 84px Arial, Helvetica, sans-serif'; x.fillText('MY OTHER UFO IS A', 512, 88);
          x.fillStyle = '#1b2230'; x.font = 'bold 96px Arial, Helvetica, sans-serif'; x.fillText('WEATHER BALLOON', 512, 182);
        }
        const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
        const st = mesh(new THREE.PlaneGeometry(0.5, 0.125), new THREE.MeshStandardMaterial({ map: t, roughness: 0.5 }), hinge, 'bumper-sticker');
        st.position.set(ENGINE_DOOR.w / 2, 1.05, -0.019); st.rotation.y = Math.PI; st.userData.keep = true;
      }
      // the spiral stair: treads (near flat: 14.5 cm rise, about 44 cm going on the walking line), a stringer under
      // their outer ends, posts and a handrail on the outer edge
      const S = STAIR, tg = [], railPts = [];
      for (let k = 0; k < S.n; k++) {   // (the last is the landing, level with the deck)
        const t = stairTread(k), sh = new THREE.Shape(), m = 6;
        for (let j = 0; j <= m; j++) { const ph = t.phi0 + ((t.phi1 - t.phi0) * j) / m, [x, z] = aroundDeck(S.r1, ph); sh[j ? 'lineTo' : 'moveTo'](x, -z); }
        for (let j = m; j >= 0; j--) { const ph = t.phi0 + ((t.phi1 - t.phi0) * j) / m, [x, z] = aroundDeck(S.r0, ph); sh.lineTo(x, -z); }
        const g = new THREE.ExtrudeGeometry(sh, { depth: 0.05, bevelEnabled: false, curveSegments: 1 }); g.rotateX(-Math.PI / 2); g.translate(0, t.y - 0.05, 0);
        tg.push(g.index ? g.toNonIndexed() : g);
        const [px, pz] = aroundDeck(S.r1 - 0.04, (t.phi0 + t.phi1) / 2);
        const post = new THREE.CylinderGeometry(0.016, 0.016, S.rail, 6).translate(px, t.y + S.rail / 2, pz); tg.push(post.toNonIndexed());
        // under each tread a riser block down to the one below (a solid-looking stair from the cabin floor)
        const rb = new THREE.CylinderGeometry(0.05, 0.05, t.y - C.floor, 6).translate(...aroundDeck(S.r1 - 0.06, (t.phi0 + t.phi1) / 2).map((v, i) => i === 0 ? v : 0), 0, 0);
        void rb;
        railPts.push(new THREE.Vector3(px, t.y + S.rail, pz));
      }
      // last post and rail end at the deck
      const [ex, ez] = aroundDeck(S.r1 - 0.04, S.phi1 + S.step * 0.8); railPts.push(new THREE.Vector3(ex, DECK.y + S.rail, ez));
      mesh(mergeGeometries(tg.filter((g) => !g.attributes.uv || true).map((g) => { if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); if (!g.attributes.normal) g.computeVertexNormals(); return g; })), M.floor, shell, 'stair-treads');
      const rail = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(railPts), 64, 0.022, 6, false); mesh(rail, M.metal, shell, 'stair-handrail');
      // the stringer: a helical band under the treads' outer ends, from the floor to the deck
      {
        const pos = [], idx = [], n = 64;
        for (let k = 0; k <= n; k++) {
          const f = k / n, ph = S.phi0 - S.step / 2 + (S.sweep + S.step) * f, y = C.floor + (DECK.y - C.floor) * f;
          for (const r of [S.r1 - 0.01]) { const [x, z] = aroundDeck(r, ph); pos.push(x, y - 0.22, z, x, y + 0.02, z); }
          if (k) { const b = (k - 1) * 2; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
        }
        const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); sg.setIndex(idx); sg.computeVertexNormals();
        mesh(sg, M.console, shell, 'stair-stringer');
      }
      // the deck's guard rails: posts round the edge, a top rail and a mid rail, open at the stair top
      {
        const parts2 = [], a0 = STAIR_TOP.phi1, a1 = STAIR_TOP.phi0 + Math.PI * 2, nPost = 22;
        for (let k = 0; k <= nPost; k++) { const ph = a0 + ((a1 - a0) * k) / nPost, [x, z] = aroundDeck(D2.r - 0.03, ph); parts2.push(new THREE.CylinderGeometry(0.014, 0.014, DECK.rail, 4).translate(x, top + DECK.rail / 2, z).toNonIndexed()); }
        for (const yy of [DECK.rail, DECK.rail * 0.5]) {
          const tor = new THREE.TorusGeometry(D2.r - 0.03, 0.016, 4, 40, a1 - a0);
          // (a torus arc starts at +x going toward +y; turn it into phi, measured from +z toward +x, then lay it flat)
          tor.rotateX(Math.PI / 2); tor.rotateY(a1 - Math.PI / 2); tor.translate(D2.x, top + yy, D2.z);
          parts2.push(tor.toNonIndexed());
        }
        mesh(mergeGeometries(parts2.map((g) => { g.deleteAttribute('uv'); return g; })), M.metal, saucer, 'deck-rail');
      }
    }
    // the glyph console: an arc desk on the deck in front of the pilot, the glyph screen set in its top, glowing
    // buttons, an orange edge. It stays below the pilot's chin so the head shows from outside.
    {
      const sh = new THREE.Shape(), K = CONSOLE, n = 16;
      for (let k = 0; k <= n; k++) { const a = -K.half + (2 * K.half * k) / n; sh[k ? 'lineTo' : 'moveTo'](K.cx + K.r1 * Math.sin(a), -K.cz + K.r1 * Math.cos(a)); }
      for (let k = n; k >= 0; k--) { const a = -K.half + (2 * K.half * k) / n; sh.lineTo(K.cx + K.r0 * Math.sin(a), -K.cz + K.r0 * Math.cos(a)); }
      const cg = new THREE.ExtrudeGeometry(sh, { depth: K.top - K.deck, bevelEnabled: false, curveSegments: 1 }); cg.rotateX(-Math.PI / 2);
      mesh(cg, M.console, saucer, 'console').position.y = K.deck;
      const edge = mesh(new THREE.TorusGeometry(K.r0, 0.016, 5, 24, 2 * K.half), M.consoleTrim, saucer, 'console-edge'); edge.rotation.set(Math.PI / 2, 0, Math.PI / 2 + K.half); edge.position.set(K.cx, K.top, K.cz);
      const rm = (K.r0 + K.r1) / 2 + 0.04, tilt = -Math.PI / 2 + 0.55;   // tipped back toward the pilot
      const scr = mesh(new THREE.PlaneGeometry(0.6, 0.19), M.screen, saucer, 'glyph-screen'); scr.position.set(K.cx, K.top + 0.06, K.cz - rm); scr.rotation.x = tilt;
      const bez = mesh(new THREE.BoxGeometry(0.66, 0.24, 0.03), M.console, saucer, 'glyph-screen-bezel'); bez.position.copy(scr.position).add(V(0, -0.012, -0.012)); bez.rotation.x = tilt;
      for (let k = 0; k < 6; k++) { const b = mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.014, 10), k % 2 ? M.button2 : M.button, saucer, 'console-button'); const a = -0.5 + k * 0.2; b.position.set(K.cx + (K.r0 + 0.07) * Math.sin(a), K.top + 0.007, K.cz - (K.r0 + 0.07) * Math.cos(a)); }
    }
    // the pilot seat: a low perch for the Saucer Academy alien (0.91 m) on a short base on the deck, a backrest under its head
    {
      const P = PILOT_SEAT, s0 = SEATS[0], sg = new THREE.Group(); sg.name = 'seat-pilot'; sg.position.set(s0.at[0], DECK.y, s0.at[2]); saucer.add(sg);
      const zc = (P.front + P.rear) / 2;
      mesh(new THREE.CylinderGeometry(0.07, 0.12, P.h - 0.05, 12), M.steel, sg, 'seat-pedestal').position.set(0, (P.h - 0.05) / 2, zc);
      const cush = mesh(new THREE.CylinderGeometry(P.d / 2, P.d / 2, 0.05, 20), M.leather, sg, 'seat-cushion'); cush.scale.set(P.w / P.d, 1, 1); cush.position.set(0, P.h - 0.025, zc);
      const back = mesh(new THREE.BoxGeometry(P.w * 0.9, P.back, 0.05), M.leather, sg, 'seat-back'); back.position.set(0, P.h + P.back / 2 - 0.02, P.rear + 0.03); back.rotation.x = -0.1;
      const strut = mesh(new THREE.BoxGeometry(0.06, P.h, 0.04), M.steel, sg, 'seat-strut'); strut.position.set(0, P.h / 2, P.rear + 0.03);
      const pip = mesh(new THREE.BoxGeometry(P.w * 0.9 + 0.01, 0.025, 0.06), M.consoleTrim, sg, 'seat-trim'); pip.position.set(0, P.h + P.back - 0.03, P.rear + 0.035);
      sg.updateMatrixWorld(true); for (const c of [...sg.children]) saucer.attach(c); saucer.remove(sg);
      // a soft green glow from the screen onto the pilot's face (the dome reads as occupied at night too)
      const gl = new THREE.PointLight(ALIEN.glow, 1.2, 1.6, 1.5); gl.position.set(CONSOLE.cx, CONSOLE.top + 0.25, CONSOLE.cz - 0.55); gl.name = 'console-glow'; saucer.add(gl);
    }
    const cl = new THREE.PointLight(0xfff1d8, 3, 8, 1.5); cl.position.set(0, C.ceiling - 0.4, 2.0); cl.name = 'cabin-light'; saucer.add(cl); parts.cabinLight = cl;
  }

  // ---- pilot and guests (high only): a placeholder alien, or the app's own character at the seat mount
  const people = new THREE.Group(); people.name = 'people'; saucer.add(people);
  const seatMount = new THREE.Object3D(); seatMount.name = 'seatMount'; seatMount.position.set(...SEATS[0].at); seatMount.rotation.y = -SEATS[0].yaw * Math.PI / 180; saucer.add(seatMount);
  anchors.seatMount = seatMount;
  for (const s of SEATS.slice(1)) { const o = new THREE.Object3D(); o.name = `seat-${s.id}-mount`; o.position.set(...s.at); o.rotation.y = -s.yaw * Math.PI / 180; saucer.add(o); anchors[`seat_${s.id}`] = o; }
  // (0.11.0) the pilot shows on every built level: the app's character for this level (the external pilot), or the
  // placeholder (fewer segments below high). Guests stay at high. Below high there is no cabin, so a simple flight deck,
  // seat and console sit under the dome for the pilot, over a dark floor (the glass is see-through on every level).
  let pilotFig = null;
  if (D.pilot) { pilotFig = externalPilot || (D.figures ? makeAlien(D.figSeg) : makeAlienLite(D.figSeg)); pilotFig.visible = false; people.add(pilotFig); }
  if (externalPilot && !D.interior) externalPilot.traverse((o) => { if (o.isMesh) o.userData.dot = true; });   // (never clustered into the far stage)
  if (!D.interior && D.pilot) {
    const blk = mesh(new THREE.CylinderGeometry(CABIN.collarR + 0.03, CABIN.collarR + 0.03, DOME.baseY - DECK.y + 0.12, D.dome[0], 1, true), M.wellIn, saucer, 'dome-collar'); blk.position.y = (DOME.baseY + DECK.y - 0.12) / 2;
    const deck = mesh(new THREE.CylinderGeometry(DECK.r, DECK.r, DECK.thick, Math.max(12, D.dome[0] >> 1)), M.floor, saucer, 'deck'); deck.position.set(DECK.x, DECK.y - DECK.thick / 2, DECK.z);
    const P = PILOT_SEAT, s0 = SEATS[0], zc = s0.at[2] + (P.front + P.rear) / 2;
    const cush = mesh(new THREE.BoxGeometry(P.w, 0.05, P.d), M.leather, saucer, 'seat-cushion'); cush.position.set(s0.at[0], DECK.y + P.h - 0.025, zc);
    const back = mesh(new THREE.BoxGeometry(P.w * 0.9, P.back, 0.05), M.leather, saucer, 'seat-back'); back.position.set(s0.at[0], DECK.y + P.h + P.back / 2 - 0.02, s0.at[2] + P.rear + 0.03);
    const base = mesh(new THREE.BoxGeometry(0.1, P.h, 0.1), M.steel, saucer, 'seat-pedestal'); base.position.set(s0.at[0], DECK.y + P.h / 2, zc);
    const K = CONSOLE, cons = mesh(new THREE.BoxGeometry(K.x1 - K.x0, K.top - K.deck, K.z1 - K.z0), M.console, saucer, 'console'); cons.position.set(0, (K.top + K.deck) / 2, (K.z0 + K.z1) / 2);
  }
  const coats = [0x2b4a6a, 0x8a2b2b, 0x3c7a4a, 0x8a6a2b, 0x5a3c7a, 0x2b7a7a];
  const byId = new Map();
  let pilotWanted = false, pilotStageOK = true;
  const applyPilot = () => { if (pilotFig) pilotFig.visible = pilotWanted && pilotStageOK; };
  function setWalkers(list = [], { hide = [], showPilot = true } = {}) {
    const seen = new Set();
    pilotWanted = false;
    for (const wk of list) {
      if (!wk || hide.includes(wk.id)) continue;
      if (wk.id === 'pilot') {   // the pilot: the placeholder alien (or the app's character, which the app poses)
        if (!pilotFig || !showPilot) continue;
        pilotWanted = true; pilotFig.position.set(...wk.position); pilotFig.rotation.y = -wk.yaw * Math.PI / 180;
        pilotFig.userData.pose?.(wk.seat ? 'seated' : 'standing'); continue;
      }
      if (!D.figures) continue;
      let f = byId.get(wk.id);
      if (!f) { f = makeGuest(coats[byId.size % coats.length]); f.name = `person-${wk.id}`; people.add(f); byId.set(wk.id, f); }
      f.userData.pose(wk.seat ? 'seated' : 'standing'); f.position.set(...wk.position); f.rotation.y = -wk.yaw * Math.PI / 180; f.visible = true; seen.add(wk.id);
    }
    for (const [id, f] of byId) if (!seen.has(id)) f.visible = false;
    applyPilot();
  }
  /** Far / dot stages: the app's character hides (the placeholder's tiny parts go with the far stage's own rule). */
  function setPilotStage(ok) { pilotStageOK = !!ok || !externalPilot; applyPilot(); }

  // ---- effects: cloak shimmer, entry heat front and plasma trail (on the saucer so they tilt with it)
  const U = { time: { value: 0 } };
  // effect shells sit a few cm off the hull along its normals (scaling would sink their underside into the hull)
  const inflate = (geo, d) => { const g = geo.clone(), p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * d, p.getY(i) + n.getY(i) * d, p.getZ(i) + n.getZ(i) * d); p.needsUpdate = true; return g; };
  const cloakMat = effect({ amount: { value: 0 }, time: U.time, glitch: { value: 0 }, color: { value: new THREE.Color(0x9fdcff) } }, CLOAK_FRAG);
  const shell = mesh(inflate(parts.hull.geometry, 0.08), cloakMat, saucer, 'cloak-shimmer'); shell.visible = false; shell.userData.dot = true; shell.renderOrder = 6;
  const heatMat = effect({ amount: { value: 0 }, time: U.time, glitch: { value: 0 }, color: { value: new THREE.Color(0xffa040) } }, HEAT_FRAG);
  const heat = mesh(inflate(parts.hull.geometry, 0.05), heatMat, saucer, 'entry-heat');
  // a bow glow in front of the leading edge (the shock layer), brightest just ahead of the rim
  const bow = glowSprite(0xffa040, 9); bow.position.set(0, HULL.rimY - 0.2, -HULL.radius - 0.6); bow.renderOrder = 7; heat.add(bow);
  const bowCore = glowSprite(0xfff0d0, 3.5); bowCore.position.set(0, HULL.rimY - 0.15, -HULL.radius - 0.15); bowCore.renderOrder = 7; heat.add(bowCore);
  parts.bow = [bow, bowCore];
  const heatRim = mesh(inflate(parts.rimBand.geometry, 0.04), heatMat, heat, 'entry-heat-rim'); heatRim.userData.dot = true; heatRim.renderOrder = 6;   // (the leading edge is the rim band) heat.visible = false; heat.userData.dot = true; heat.renderOrder = 6;
  const trailMat = effect({ amount: { value: 0 }, time: U.time, glitch: { value: 0 }, color: { value: new THREE.Color(0xffffff) } }, TRAIL_FRAG, THREE.DoubleSide);
  // (entry comes down from above, leading edge first: the trail streams back and up from the trailing half)
  const tg = new THREE.CylinderGeometry(0.6, 4.6, 16, D.beam, 6, true); tg.translate(0, 8, 0);
  const trail = mesh(tg, trailMat, saucer, 'plasma-trail'); trail.position.set(0, HULL.rimY + 0.2, 1.2); trail.quaternion.setFromUnitVectors(V(0, 1, 0), V(0, 0.55, 1).normalize()); trail.visible = false; trail.userData.dot = true; trail.renderOrder = 5;

  // ---- the weather-balloon disguise (0.11.0): what a real one looks like: a big pale translucent latex balloon with a
  // narrow neck, a long string, a small orange parachute part way down, and a small white instrument box (a radiosonde)
  // with its wire antenna at the bottom. It drifts and bobs. The change is quick and silly: the saucer squashes, spins
  // and shrinks into a puff, and the balloon pops out of it with a wobble.
  const balloon = new THREE.Group(); balloon.name = 'balloon-disguise'; balloon.visible = false; body.add(balloon);
  const latex = new THREE.MeshPhysicalMaterial({ color: 0xf4efe4, roughness: 0.35, metalness: 0, sheen: 0.5, sheenColor: new THREE.Color(0xffffff), clearcoat: 0.4, clearcoatRoughness: 0.3, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide });
  latex.userData.baseOpacity = 0.5;
  const BAL = { R: 4.2, y: 7.2 };
  {
    const BR = BAL.R, pts = [], seg = Math.max(16, D.dome[0]);
    // the envelope: a slightly pear-shaped sphere, the neck pulled out of its bottom
    for (let k = 0; k <= 28; k++) { const a = (k / 28) * Math.PI * 0.93; pts.push(new THREE.Vector2(BR * Math.sin(a) * (1 + 0.04 * Math.cos(a)), BR * Math.cos(a) * (a > Math.PI / 2 ? 1.06 : 1))); }
    pts.push(new THREE.Vector2(0.38, -BR * 1.03), new THREE.Vector2(0.16, -BR * 1.06), new THREE.Vector2(0.11, -BR - 0.55), new THREE.Vector2(0.1, -BR - 0.95), new THREE.Vector2(0.001, -BR - 1.0));
    const bg = new THREE.LatheGeometry(pts.reverse(), seg); bg.computeVertexNormals();
    const bm = new THREE.Mesh(bg, latex); bm.name = 'balloon'; bm.renderOrder = 8; balloon.add(bm);
    const tieMat = new THREE.MeshStandardMaterial({ color: 0xe6dfcf, roughness: 0.6 });
    const tie = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.03, 6, 12), tieMat); tie.name = 'balloon-neck-tie'; tie.rotation.x = Math.PI / 2; tie.position.y = -BR - 0.85; bm.add(tie);
    const swing = new THREE.Group(); swing.name = 'balloon-swing'; swing.position.y = -BR - 1.0; bm.add(swing);
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xe8e4da });
    const line = (y0, y1, x0 = 0, x1 = 0, z0 = 0, z1 = 0) => { const a = V(x0, y0, z0), b = V(x1, y1, z1), L = a.distanceTo(b), m = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, L, 4), lineMat); m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize()); m.name = 'balloon-string'; swing.add(m); return m; };
    line(0, -3.2);   // the string down to the parachute
    // the small orange parachute: a scalloped canopy with its shroud lines gathering under it
    const cg = new THREE.SphereGeometry(0.55, 12, 5, 0, Math.PI * 2, 0, Math.PI * 0.42);
    const cp = cg.attributes.position; for (let i = 0; i < cp.count; i++) { const x = cp.getX(i), z = cp.getZ(i), a = Math.atan2(z, x), sc = 1 + 0.06 * Math.cos(a * 6); cp.setX(i, x * sc); cp.setZ(i, z * sc); } cg.computeVertexNormals();
    const chute = new THREE.Mesh(cg, new THREE.MeshStandardMaterial({ color: 0xff6a12, roughness: 0.7, side: THREE.DoubleSide })); chute.name = 'balloon-parachute'; chute.position.y = -3.2 - 0.48; swing.add(chute);
    for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2, r = 0.36; line(-3.2 - 0.33, -3.2 - 1.0, Math.cos(a) * r, 0, Math.sin(a) * r, 0).name = 'balloon-shroud'; }
    line(-4.2, -8.0);   // the long line to the instrument box
    const sonde = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.24, 0.16), new THREE.MeshStandardMaterial({ color: 0xf8f8f4, roughness: 0.9 })); sonde.name = 'radiosonde'; sonde.position.y = -8.12; swing.add(sonde);
    const lbl = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.06), new THREE.MeshStandardMaterial({ color: 0x3a6fc4, roughness: 0.6 })); lbl.name = 'radiosonde-label'; lbl.position.set(0, -8.1, -0.081); lbl.rotation.y = Math.PI; swing.add(lbl);
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.5, 4), new THREE.MeshStandardMaterial({ color: 0xb8bcc2, metalness: 0.8, roughness: 0.3 })); ant.name = 'radiosonde-antenna'; ant.position.set(0.06, -8.49, 0); swing.add(ant);
    parts.balloonSwing = swing; parts.balloonEnvelope = bm;
  }
  // the puff when it changes (a soft white burst of motes on a ring)
  const puff = glowSprite(0xffffff, 9); puff.name = 'disguise-puff'; puff.visible = false; puff.position.y = HULL.rimY + 0.5; puff.renderOrder = 9; body.add(puff);
  parts.puff = puff;

  // ---- the tractor beam (on the level, not the body: it always reaches the ground) with drifting motes and a pool
  const beam = new THREE.Group(); beam.name = 'tractor-beam'; beam.visible = false; group.add(beam);
  const beamMat = effect({ amount: { value: 0 }, time: U.time, glitch: { value: 0 }, color: { value: new THREE.Color(ALIEN.glow) } }, BEAM_FRAG, THREE.DoubleSide);
  const bgeo = new THREE.CylinderGeometry(0.95, 2.8, 1, D.beam, 1, true); bgeo.translate(0, -0.5, 0);   // (0.11.0: out of the belly iris)
  const cone = new THREE.Mesh(bgeo, beamMat); cone.name = 'beam-cone'; cone.renderOrder = 4; cone.userData.dot = true; beam.add(cone);
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 1.2, 1, D.beam, 1, true).translate(0, -0.5, 0), beamMat); core.name = 'beam-core'; core.renderOrder = 4; core.userData.dot = true; beam.add(core);
  const motes = { n: D.motes, seed: [] };
  { const pos = new Float32Array(D.motes * 3); for (let k = 0; k < D.motes; k++) motes.seed.push([grain(k * 3 + 1), grain(k * 3 + 2) * Math.PI * 2, grain(k * 3 + 3)]);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xd8ffe6, size: 0.09, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    pts.name = 'beam-motes'; pts.frustumCulled = false; beam.add(pts); motes.points = pts; }
  const pool = new THREE.Mesh(new THREE.CircleGeometry(3.1, D.beam), new THREE.MeshBasicMaterial({ map: spotTexture(), color: ALIEN.glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  pool.name = 'beam-pool'; pool.rotation.x = -Math.PI / 2; pool.position.y = 0.03; pool.userData.dot = true; beam.add(pool);
  parts.beam = beam;
  // ---- the crop comb (0.11.0): a thin fan of light from under the saucer to the ground, out to 11 m on the right (+x);
  // the saucer turns slowly over the field and the comb lays the pattern. (The tractor beam no longer makes them.)
  const comb = new THREE.Group(); comb.name = 'crop-comb'; comb.visible = false; group.add(comb);
  const combMat = effect({ amount: { value: 0 }, time: U.time, glitch: { value: 0 }, color: { value: new THREE.Color(0xffe9a8) } }, COMB_FRAG, THREE.DoubleSide);
  {
    const g = new THREE.BufferGeometry(), n = 24, pos = [], uv = [], idx = [];
    for (let k = 0; k <= n; k++) { const u = k / n; pos.push(0.4 + u * 0.6, 1, 0, 0.4 + u * 10.6, 0, 0); uv.push(u, 1, u, 0); }
    for (let k = 0; k < n; k++) { const a = k * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(pos.length).fill(0).map((_, i) => (i % 3 === 2 ? 1 : 0)), 3)); g.setIndex(idx);
    const blade = new THREE.Mesh(g, combMat); blade.name = 'crop-comb-blade'; blade.renderOrder = 4; blade.userData.dot = true; comb.add(blade);
    const lineG = new THREE.PlaneGeometry(10.6, 0.08).rotateX(-Math.PI / 2).translate(0.4 + 5.3, 0.03, 0);
    const gl = new THREE.Mesh(lineG, new THREE.MeshBasicMaterial({ color: 0xfff1c0, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); gl.name = 'crop-comb-line'; gl.userData.dot = true; comb.add(gl);
    parts.comb = comb; parts.combBlade = blade; parts.combLine = gl;
  }

  anchors.emitter = (() => { const o = new THREE.Object3D(); o.name = 'emitter'; o.position.set(0, BOTTOM_Y - 0.14, 0); saucer.add(o); return o; })();
  anchors.domeTop = (() => { const o = new THREE.Object3D(); o.name = 'domeTop'; o.position.set(0, DOME.topY, 0); saucer.add(o); return o; })();

  if (D.merge) mergeStill(saucer, ['hull', 'rim-ring', 'glyph-marquee', 'emitter', 'trim-ring', 'dome-glass', 'cloak-shimmer', 'entry-heat', 'plasma-trail', 'dome-beacon', 'filler-label', 'hover-plume']);

  // ---- surface detail (shared layer): seams, fasteners and brushing on the hull; finishes per slot
  const slotU = { hull: null, rim: null };
  if (detailShared) {
    const set = D.detail ? hullDetail() : null;
    const opts = D.detail === 'high' ? { cavity: 1, maps: true, normals: true } : { cavity: 0.5, maps: false, normals: false };
    slotU.hull = detailUniforms(set, { ...opts, shared: detailShared });
    slotU.rim = detailUniforms(null, { shared: detailShared });
    addDetailShader(M.hull, slotU.hull); addDetailShader(M.rim, slotU.rim); addDetailShader(M.sleeve, detailUniforms(null, { shared: detailShared }));
  }
  // (0.11.0) the finishes: a roughness map holds the real roughness where there is one (so the factor is 1 there)
  const rf = (m, r) => (m.roughnessMap ? 1 : r);
  const surfaceDetail = surfaceDetailSwitch(group, { parts: [{ materials: [M.metal], finish: 'aluminum' }, { materials: [M.steel, M.rivet], finish: 'steel' }, { materials: [M.rubber, M.gasket], finish: 'rubber' },
    { materials: [M.titan], finish: { roughness: rf(M.titan, 0.42), metalness: 0.85, env: 3.2 } }, { materials: [M.brushed], finish: { roughness: rf(M.brushed, 0.28), metalness: 0.95, env: 4 } },
    { materials: [M.anodized], finish: { roughness: rf(M.anodized, 0.3), metalness: 0.9, env: 3.6 } }, { materials: [M.irisBlade], finish: { roughness: 0.42, metalness: 0.4, env: 2.5 } }] });

  // the materials the cloak fades (everything of the saucer except the effects)
  const fade = [];
  saucer.traverse((o) => {
    if (o === shell || o === heat || o === trail || o.userData.dot) return;
    const mats = o.isMesh ? [].concat(o.material) : [];   // (pod glows fade in pose)
    for (const m of mats) if (m && !fade.some((f) => f.m === m)) fade.push({ m, opacity: m.opacity, transparent: m.transparent, depthWrite: m.depthWrite, sprite: !!o.isSprite });
  });
  // the pilot fades with the saucer (0.9.4: the app's own character too, or it sat in mid-air under a cloak)
  if (pilotFig) pilotFig.traverse((o) => { if (!o.isMesh) return; for (const m of [].concat(o.material)) if (m && !fade.some((f) => f.m === m)) fade.push({ m, opacity: m.opacity, transparent: m.transparent, depthWrite: m.depthWrite }); });
  let cloakShown = 0;
  function applyCloak(level) {
    const vis = 1 - 0.97 * level;
    if (Math.abs(vis - cloakShown) < 1e-4) return;
    cloakShown = vis;
    for (const f of fade) {
      const on = vis < 0.999, wantT = f.transparent || on;
      if (f.m.transparent !== wantT) { f.m.transparent = wantT; f.m.needsUpdate = true; }
      f.m.opacity = f.opacity * vis; f.m.depthWrite = f.sprite ? f.depthWrite : on ? f.depthWrite && vis > 0.6 : f.depthWrite;
    }
  }

  // ---- the filler's label: a ring of saucer glyphs (STARLIGHT) and a small spoon mark, no words
  if (D.fittings) {
    const g = fillerCanvas.getContext('2d');
    g.clearRect(0, 0, 256, 256);
    g.strokeStyle = 'rgba(245,166,35,0.95)'; g.lineWidth = 5; g.beginPath(); g.arc(128, 128, 120, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 2; g.beginPath(); g.arc(128, 128, 64, 0, Math.PI * 2); g.stroke();
    // a teaspoon and a little star in the middle (pictures, not words)
    g.fillStyle = 'rgba(245,166,35,0.95)'; g.beginPath(); g.ellipse?.(118, 118, 13, 19, -0.5, 0, Math.PI * 2); g.fill();
    g.save?.(); g.translate?.(118, 118); g.rotate?.(-0.5); g.fillRect(-3, 16, 6, 38); g.restore?.();
    g.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + (k * Math.PI) / 5, r = k % 2 ? 6 : 14; g.lineTo(150 + Math.cos(a) * r, 104 + Math.sin(a) * r); } g.closePath(); g.fill();
    const word = 'STARLIGHT';
    for (let k = 0; k < word.length; k++) {
      const a = -Math.PI / 2 + (k / word.length) * Math.PI * 2;
      g.save?.(); g.translate?.(128 + Math.cos(a) * 92, 128 + Math.sin(a) * 92); g.rotate?.(a + Math.PI / 2);
      drawGlyphText(g, word[k], -14, -16, 30, { color: '#f5a623', width: 0.12 }); g.restore?.();
    }
    const tex = new THREE.CanvasTexture(fillerCanvas); tex.colorSpace = THREE.SRGBColorSpace; M.fillerLabel.map = tex; M.fillerLabel.needsUpdate = true;
  }
  // ---- glyph pictures (redrawn when the text changes)
  let glyphShown = null;
  function drawGlyphs(text) {
    if (text === glyphShown) return; glyphShown = text;
    const mg = marqueeCanvas.getContext('2d');
    mg.clearRect(0, 0, 2048, 96);
    if (text) { let x = 20; for (let k = 0; k < 4 && x < 2000; k++) { x += drawGlyphText(mg, text, x, 14, 68, { color: '#8dffb0', width: 0.09 }) + 120; } }
    marqueeTex.needsUpdate = true; parts.marquee.visible = !!text;
    if (D.interior) {
      const g = screenCanvas.getContext('2d');
      g.fillStyle = '#06141a'; g.fillRect(0, 0, 512, 160);
      g.strokeStyle = '#1e4a3a'; g.lineWidth = 2; g.strokeRect(6, 6, 500, 148);
      const t = cleanGlyphText(text, 32), words = t.length > 11 ? [t.slice(0, Math.ceil(t.length / 2)), t.slice(Math.ceil(t.length / 2))] : [t];
      words.forEach((w, i) => drawGlyphText(g, w.trim(), 22, 18 + i * 58, Math.min(42, 460 / Math.max(1, w.length) - 6), { color: '#8dffb0', width: 0.09 }));
      drawGlyphText(g, toSaucerNumber(12), 400, 116, 26, { color: '#f5a623', width: 0.1 });   // the pad number in saucer digits
      screenTex.needsUpdate = true;
    }
  }

  // ---- paint
  function setLivery(l, { hullTex, slots }) {
    const c = l.colors, rimHex = l.second === 'matching' ? c.base : l.second === 'stripe' ? c.primary : c.accent;
    M.hull.map = hullTex; M.hull.needsUpdate = true;
    M.rim.color.setHex(rimHex); M.sleeve.color.setHex(c.base); M.padRim.color.setHex(c.accent); M.consoleTrim.color.setHex(c.primary);
    if (slotU.hull) slotU.hull.detailSlots.value = slots;
    if (slotU.rim) slotU.rim.detailSlots.value = slotTexture(l.second === 'matching' ? 'base' : l.second === 'stripe' ? 'primary' : 'accent');
    surfaceDetail.refresh();
  }

  function pose(p) {
    const m = p.motion, bp = p.body, t = p.time;
    // (0.12.0) the inside: the engine room door, the cabin light, the rooms and decor (when built and shown)
    const cab = p.cabin || {};
    if (parts.engineDoor) parts.engineDoor.rotation.y = parts.engineDoor.userData.base - (m.engineDoor || 0) * 1.7;
    if (parts.cabinLight) parts.cabinLight.visible = cab.lights !== false;
    if (interior && interior.group.visible) {
      interior.update({ cabinLights: cab.lights !== false, roll: bp.tiltZ }, t);
      if (cab.days !== undefined && cab.days !== lastDays) { lastDays = cab.days; interior.setDays(cab.days); }
    }
    U.time.value = t;
    body.position.set(p.cloak.glitch > 0.3 ? p.cloak.slice * 0.18 : 0, bp.y, 0);
    body.rotation.set(bp.tiltX * Math.PI / 180, 0, bp.tiltZ * Math.PI / 180);
    ring.rotation.y = -m.ring;
    // legs (0.11.0): doors open first, then the three stages telescope out of the well; the pad stays level
    const gp = gearPose(m.legs), d = LEGS.up + (LEGS.down - LEGS.up) * gp.ext, LP = legs.parts, mt = new THREE.Matrix4(), one = V(1, 1, 1), qi = new THREE.Quaternion();
    const along = (lg, y) => mt.compose(lg.top.clone().addScaledVector(lg.dir, -y), lg.q, one);
    legs.forEach((lg, i) => {
      const a2 = Math.max(0.02, d - 1.9), a1 = Math.max(0, d - 2.8);
      LP.s3.setMatrixAt(i, along(lg, -(d - 0.5))); LP.s2.setMatrixAt(i, along(lg, -(a2 + 0.5))); LP.s1.setMatrixAt(i, along(lg, -(a1 + 0.5)));
      const foot = new THREE.Matrix4().compose(lg.top.clone().addScaledVector(lg.dir, d), qi, one);   // (the pad stays level)
      LP.ball.setMatrixAt(i, foot); LP.pad.setMatrixAt(i, foot); LP.rim.setMatrixAt(i, foot);
      for (const [k, sgn] of [[0, -1], [1, 1]]) {
        const hinge = lg.F.clone().multiply(new THREE.Matrix4().makeTranslation(sgn * LEGS.well.r, 0.009, 0)).multiply(new THREE.Matrix4().makeRotationZ(-sgn * gp.doors * 1.75));
        if (sgn < 0) hinge.multiply(new THREE.Matrix4().makeScale(-1, 1, 1));   // (the left door is the right one mirrored)
        LP.door.setMatrixAt(i * 2 + k, hinge);
      }
    });
    for (const m of Object.values(LP)) if (m) m.instanceMatrix.needsUpdate = true;
    parts.gear = gp;
    // the belly iris: each blade turns on its pin and swings out under the hull
    for (const b of iris.blades) b.rotation.y = -1.95 * (m.iris || 0) ** 0.9;   // (this way the whole blade clears the opening)
    if (iris.shutter) { const k = Math.max(0.001, 1 - (m.iris || 0)); iris.shutter.scale.set(k, 1, k); iris.shutter.visible = k > 0.01; }
    const rp = rampPose(m.ramp);
    rampPivot.rotation.x = -rp.angle; parts.rampExt.position.z = -RAMP.panel + (RAMP.extension + 0.12) / 2 - rp.extension;
    // (0.12.0) the treads counter-turn to stay level; the handrails rise (posts grow out of their channels)
    {
      const T = parts.rampTreadMesh, mt = new THREE.Matrix4(), q = new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), rp.angle), one = V(1, 1, 1);
      const extZ = parts.rampExt.position.z - parts.rampExtFull;   // how far the lower flight is still in
      const tiny = V(1e-4, 1e-4, 1e-4), extOut = extZ < (RAMP.extension * 0.5);   // (the lower flight's treads show once it is half out)
      parts.rampTreads.forEach((t, k) => {
        mt.compose(V(0, T.top, t.z + (t.onExt ? extZ : 0)), q, t.onExt && !extOut ? tiny : one);
        T.tim.setMatrixAt(k, mt); if (T.nim) T.nim.setMatrixAt(k, mt);
      });
      T.tim.instanceMatrix.needsUpdate = true; if (T.nim) T.nim.instanceMatrix.needsUpdate = true;
      const rise = Math.min(1, rp.angle / RAMP.angle) * RAMP.rail * Math.cos(rp.angle) + 0.02;
      for (const side of [parts.rampRailL, parts.rampRailR]) if (side) { side.userData.posts.scale.y = rise; side.userData.rail.position.y = rise; side.userData.rail.visible = rise > 0.05; }
    }
    // rim lights
    const ca = parts.podLenses.geometry.attributes.color, col = new THREE.Color(), dim = new THREE.Color(0x222831);
    for (let i = 0; i < pods.length; i++) {
      const f = p.lights[i] || { color: 0, level: 0 }, k = f.level;
      col.setHex(f.color); const lc = dim.clone().lerp(col, Math.min(1, 0.15 + k)).multiplyScalar(k > 0.02 ? 0.5 + 0.9 * k : 1);
      const [start, count] = podVerts[i]; for (let v = start; v < start + count; v++) ca.setXYZ(v, lc.r, lc.g, lc.b);
      const g = pods[i].glow; if (g) { g.visible = k > 0.03; g.material.color.copy(col); g.material.opacity = k * (1 - 0.97 * p.cloak.level); }
    }
    ca.needsUpdate = true;
    M.beacon.color.setHex(p.anyLight ? (Math.sin(t * 3) > 0 ? ALIEN.trim : 0x6a4310) : 0x3a2a12);
    M.amber.color.setHex(p.anyLight ? 0xffa53a : 0x4a3012);   // (the recessed amber lights under it are on with the rim lights)
    parts.marquee.material.opacity = p.anyLight ? 1 : 0.35; parts.marquee.material.map.offset.x = (t * 0.012) % 1;
    drawGlyphs(p.glyphText);
    // emitter, beam, trim ring, the floor viewport (0.11.0: the ring emitter is the hover thruster; it glows with the
    // hover and the climb, and the beam brightens it too)
    const th = p.thrust || { x: 0, y: 0, z: 0 }, hov = Math.min(1, ease3(m.hover) + Math.max(0, th.y) * 0.6) * (1 - 0.9 * p.cloak.level) * (1 - m.disguise);
    M.emitter.emissiveIntensity = 0.15 + 2.2 * Math.max(m.beam, hov * 0.8);
    parts.hoverPlume.visible = hov > 0.02; parts.hoverPlume.material.opacity = 0.32 * hov; parts.hoverPlume.scale.set(1, 0.6 + 0.6 * hov + 0.4 * Math.max(0, th.y), 1);
    // the thrusters: the side away from the push fires (the travel, the lean, a turn), the nozzles swivel toward the
    // exhaust; plume length and throat glow follow each one's level
    {
      const T = thr, hx = th.x, hz = th.z, mag = Math.min(1, Math.hypot(hx, hz)), q = new THREE.Quaternion(), mtx = new THREE.Matrix4(), col = new THREE.Color(), dn = V(0, -1, 0);
      for (let i = 0; i < T.n; i++) {
        const b = T.base[i], push = mag > 1e-4 ? Math.max(0, -(b.out.x * hx + b.out.z * hz) / mag) : 0;
        const lv = Math.min(1, (push * mag * 1.1 + Math.abs(p.yawRate || 0) * 0.25 + (hov > 0.02 ? 0.04 : 0)) * (1 - 0.9 * p.cloak.level) * (1 - m.disguise));
        T.level[i] = lv;
        // exhaust direction: down and out, swiveled toward the push's opposite side
        const ex = V(b.out.x * Math.sin(THRUSTERS.splay), -Math.cos(THRUSTERS.splay), b.out.z * Math.sin(THRUSTERS.splay));
        if (mag > 1e-4) ex.add(V(-hx, 0, -hz).multiplyScalar(Math.sin(THRUSTERS.swivel) * push)).normalize();
        q.setFromUnitVectors(dn, ex);
        mtx.compose(b.at, q, V(1, 1, 1)); T.noz.setMatrixAt(i, mtx); T.throat.setMatrixAt(i, mtx);
        mtx.compose(b.at.clone().addScaledVector(ex, 0.27), q, V(1 + lv * 0.5, 0.05 + lv * 2.4, 1 + lv * 0.5)); T.plume.setMatrixAt(i, mtx);
        T.throat.setColorAt(i, col.setRGB(0.19 + 0.8 * lv, 0.09 + 0.55 * lv, 0.04 + 0.25 * lv)); T.plume.setColorAt(i, col.setRGB(0.8 * lv, 0.92 * lv, 1.0 * lv));
      }
      for (const im of [T.noz, T.throat, T.plume]) im.instanceMatrix.needsUpdate = true;
      T.throat.instanceColor.needsUpdate = true; T.plume.instanceColor.needsUpdate = true; T.plume.visible = T.level.some((x) => x > 0.01);
    }
    const tk = Math.min(1, m.hover * 0.35 + Math.abs(m.trim) * 0.8);
    M.trimGlow.color.copy(new THREE.Color(0x1d3a2a).lerp(new THREE.Color(m.trim < -0.05 ? ALIEN.trim : ALIEN.glow), tk));
    M.floorGlow.color.copy(new THREE.Color(0x1d3a2a).lerp(new THREE.Color(ALIEN.glow), Math.min(1, m.beam * 1.2)));
    beam.visible = m.beam > 0.005 && m.disguise < 0.5;   // (no beam out of a weather balloon)
    if (beam.visible) {
      const top = bp.y + IRIS.y - 0.02, len = Math.max(0.3, top - 0.02);
      for (const c of [cone, core]) { c.position.y = top; c.scale.set(1, len, 1); }
      beamMat.uniforms.amount.value = m.beam * (1 - 0.9 * p.cloak.level);
      pool.material.opacity = 0.55 * m.beam; pool.scale.setScalar(0.6 + 0.4 * m.beam);
      const arr = motes.points.geometry.attributes.position.array;
      for (let k = 0; k < motes.n; k++) {
        const [rf, ang, ph] = motes.seed[k], h = ((ph + t * 0.18) % 1), y = h * len, rr = (2.8 + (0.95 - 2.8) * (y / len)) * Math.sqrt(rf) * 0.9, a = ang + t * 0.4 + h * 2;
        arr[k * 3] = Math.cos(a) * rr; arr[k * 3 + 1] = y; arr[k * 3 + 2] = Math.sin(a) * rr;
      }
      motes.points.geometry.attributes.position.needsUpdate = true; motes.points.material.opacity = 0.9 * m.beam;
    }
    // cloak (and failure), entry heat, balloon disguise
    applyCloak(p.cloak.level);
    shell.visible = p.cloak.level > 0.005 || p.cloak.glitch > 0.01;
    cloakMat.uniforms.amount.value = p.cloak.level * (0.62 - 0.4 * p.cloak.level) + 0.18 * p.cloak.glitch * Math.min(1, m.cloak * 4);
    cloakMat.uniforms.glitch.value = p.cloak.glitch;
    heat.visible = m.heat > 0.005; trail.visible = heat.visible;
    heatMat.uniforms.amount.value = m.heat; trailMat.uniforms.amount.value = m.heat;
    for (const s of parts.bow) { s.visible = heat.visible; s.material.opacity = Math.min(1, m.heat * (0.8 + 0.2 * Math.sin(t * 19))); }
    // the crop comb: a thin fan under the saucer to the ground, out to the right
    comb.visible = (m.comb || 0) > 0.005 && m.disguise < 0.5;
    if (comb.visible) { const top = bp.y + IRIS.y - 0.05; parts.combBlade.scale.set(1, Math.max(0.3, top - 0.03), 1); combMat.uniforms.amount.value = m.comb * (1 - 0.9 * p.cloak.level); parts.combLine.material.opacity = 0.8 * m.comb; }
    // the balloon disguise, quick and silly: the saucer squashes flat, spins and shrinks to a puff (first half); the
    // balloon pops out of the puff with a springy wobble (second half), then drifts and bobs
    const dz = m.disguise, s1 = Math.min(1, dz * 2), s2 = Math.max(0, dz * 2 - 1);
    balloon.visible = s2 > 0.001; saucer.visible = s1 < 0.999;
    saucer.scale.set(1 - 0.85 * s1 * s1, Math.max(0.02, 1 - 0.95 * s1), 1 - 0.85 * s1 * s1); saucer.rotation.y = s1 * s1 * Math.PI * 3;
    parts.puff.visible = dz > 0.3 && dz < 0.8; parts.puff.material.opacity = Math.sin(Math.min(1, Math.max(0, (dz - 0.3) / 0.5)) * Math.PI) * (1 - p.cloak.level); parts.puff.scale.setScalar(3 + 9 * Math.max(0, (dz - 0.3) / 0.5));
    if (balloon.visible) {
      const pop = s2 >= 1 ? 1 : 1 - Math.cos(s2 * Math.PI * 2.5) * Math.exp(-s2 * 4) * (1 - s2);   // springy overshoot
      balloon.scale.setScalar(Math.max(0.05, pop)); latex.opacity = latex.userData.baseOpacity * Math.min(1, s2 * 2) * (1 - 0.9 * p.cloak.level);
      // drift (a slow lazy wander) and bob; the string and its parachute swing behind
      const env = parts.balloonEnvelope;
      env.position.set(0.6 * Math.sin(t * 0.13) + 0.25 * Math.sin(t * 0.37), BAL.y + 0.22 * Math.sin(t * 0.8) + 0.08 * Math.sin(t * 1.9), 0.4 * Math.sin(t * 0.11 + 1.2));
      env.rotation.set(0.03 * Math.sin(t * 0.5), t * 0.05, 0.035 * Math.sin(t * 0.43 + 0.5));
      parts.balloonSwing.rotation.set(0.07 * Math.sin(t * 0.9 + 0.3) - 0.03 * Math.cos(t * 0.13), 0, 0.09 * Math.sin(t * 0.7 + 0.6) - 0.04 * Math.cos(t * 0.13));
    }
  }
  // ---- (0.12.0) the rooms and decor: built the first time the camera goes inside, shown only while it is inside
  let interior = null, lastDays;
  function setInside(on, opts = {}) {
    if (!D.interior) return false;
    if (on && !interior) { interior = buildInterior(opts); saucer.add(interior.group); anchors.cowStall = interior.cowMount; lastDays = opts.days; }
    if (interior) interior.group.visible = !!on;
    if (parts.insideShell) { parts.insideShell.visible = !!on; parts.plainWall.visible = !on; }
    return !!(interior && interior.group.visible);
  }
  return { group, body, saucer, pose, setLivery, setWalkers, setPilotStage, setInside, get interior() { return interior; }, materials: M, parts, anchors, pods, surfaceDetail, pilotFigure: pilotFig, groundY: 0 };
}
