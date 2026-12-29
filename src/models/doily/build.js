// build.js - one level of detail of Doily (made-up fun): the lens hull with the ramp hatch cut in it, the spinning rim
// band with sixteen light pods, the glyph marquee, the clear dome on its gasket, the underside emitter and trim ring,
// three telescoping legs with pads, the boarding ramp with its extension, and at high detail the round cabin (floor,
// wall, ceiling, four guest seats, a cabin light, the raised flight deck with the pilot seat and the glyph console), a simple placeholder pilot and the guests aboard.
// Effects on every level: the tractor beam with drifting motes, the cloak shimmer, the entry heat front and plasma
// trail, the weather-balloon disguise. Returns { group, body, pose(p), setLivery(l, tex), setWalkers(list), ... }.
import * as THREE from 'three';
import { HULL, RIM, DOME, CABIN, RAMP, LEGS, SEAT, SEATS, CONSOLE, DECK, PILOT_SEAT, LADDER, BOTTOM_Y, lowerY, upperY, legFrame, rampPose, facing } from './shape.js';
import { glowSprite } from '../needle/textures.js';
import { mergeStill, mergeGeometries } from '../needle/lod.js';
import { field, seamAt, smooth, fastener, grain, packField, detailUniforms, addDetailShader, ensureDetailUv, slotTexture, surfaceDetailSwitch } from '../../common/surface-detail.js';
import { drawGlyphText, cleanGlyphText, toSaucerNumber } from './glyphs.js';

export const DOILY_DETAIL = {
  high: { around: 96, upper: 22, lower: 16, interior: true, figures: true, pod: [14, 8], leg: 18, dome: [48, 14], glass: 0.24, detail: 'high', beam: 40, motes: 140, simple: false, merge: true },
  medium: { around: 48, upper: 11, lower: 8, interior: false, figures: false, pod: [8, 5], leg: 10, dome: [28, 8], glass: 0.7, detail: 'medium', beam: 24, motes: 70, simple: false, merge: true },
  low: { around: 24, upper: 5, lower: 4, interior: false, figures: false, pod: [5, 3], leg: 6, dome: [14, 4], glass: 1, detail: null, beam: 12, motes: 30, simple: true, merge: true },
};
// the course art's colors: the pilot's green, the navy suit, the orange-gold trim, a soft green glow
export const ALIEN = { skin: 0x9bd98a, suit: 0x2b3352, trim: 0xf5a623, eye: 0x1d3f7a, cheek: 0xf4a3a0, glow: 0x8dffb0 };

/** The hull profile, top (dome edge) to the emitter: [{ r, y, v, nr, ny }] (v: 0 dome edge, 0.5 rim, 1 emitter). */
export function hullProfile(upperN = 22, lowerN = 16) {
  const R = HULL.radius, out = [];
  const t0 = Math.asin(HULL.topR / R), t1 = Math.PI - Math.asin(HULL.emitterR / R);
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
/** Does a hull point sit over the ramp hatch (cut out of the underside)? */
export const inHatch = (x, z, y) => y < HULL.rimY && Math.abs(x) < RAMP.halfW && z > RAMP.z0 && z < RAMP.z1;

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
const BEAM_FRAG = `void main() {
  float top = vUv.y;
  float rings = 0.72 + 0.28 * sin(top * 34.0 - time * 5.0);
  float fres = 0.45 + 0.55 * pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 1.4);
  float a = amount * (0.16 + 0.34 * top) * rings * fres;
  gl_FragColor = vec4(color * a, a);
}`;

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
  };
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
      idx.push(a, b, c, b, d, c);   // (counter-clockwise seen from outside)
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
    ensureDetailUv(geo);
    parts.hull = mesh(geo, M.hull, saucer, 'hull');
  }
  // the hatch well: four short walls from the underside up to the floor, so the cut never shows the empty inside
  {
    const y0 = lowerY(RAMP.z1) - 0.06, y1 = CABIN.floor, h = y1 - y0, L = RAMP.panel;
    for (const s of [-1, 1]) { const w = mesh(new THREE.PlaneGeometry(L, h + 0.3), M.well, saucer, 'hatch-well'); w.rotation.y = Math.PI / 2; w.position.set(s * RAMP.halfW, y1 - (h + 0.3) / 2, (RAMP.z0 + RAMP.z1) / 2); }
    for (const z of [RAMP.z0, RAMP.z1]) { const w = mesh(new THREE.PlaneGeometry(RAMP.halfW * 2, h + 0.3), M.well, saucer, 'hatch-well'); w.position.set(0, y1 - (h + 0.3) / 2, z); }
    if (!D.interior) { const lid = mesh(new THREE.PlaneGeometry(RAMP.halfW * 2, L), M.dark, saucer, 'hatch-lid'); lid.rotation.x = Math.PI / 2; lid.position.set(0, y1, (RAMP.z0 + RAMP.z1) / 2); }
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

  // ---- dome: a clear cap on a dark gasket, a little beacon on top
  {
    const th = Math.acos((DOME.sphereR - DOME.height) / DOME.sphereR);
    const g = new THREE.SphereGeometry(DOME.sphereR, D.dome[0], D.dome[1], 0, Math.PI * 2, 0, th);
    const dome = mesh(g, M.glass, saucer, 'dome-glass'); dome.position.y = DOME.centerY; dome.renderOrder = 3; parts.dome = dome;
    const gasket = mesh(new THREE.TorusGeometry(DOME.baseR, 0.07, 6, D.dome[0]), M.gasket, saucer, 'dome-gasket'); gasket.rotation.x = Math.PI / 2; gasket.position.y = DOME.baseY + 0.01;
    const under = mesh(new THREE.RingGeometry(CABIN.collarR - 0.05, DOME.baseR + 0.08, D.dome[0]), M.gasket, saucer, 'dome-gasket-under'); under.rotation.x = Math.PI / 2; under.position.y = DOME.baseY - 0.005;
    if (!D.interior) {   // no cabin: a dark floor under the glass so the empty hull never shows through it
      const blk = mesh(new THREE.CircleGeometry(CABIN.collarR + 0.05, D.dome[0]), M.dark, saucer, 'dome-floor'); blk.rotation.x = -Math.PI / 2; blk.position.y = DOME.baseY - 0.02;
    }
    const mast = mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.22, 8), M.metal, saucer, 'dome-mast'); mast.position.y = DOME.topY + 0.1;
    const bc = mesh(new THREE.SphereGeometry(0.1, 12, 8), M.beacon, saucer, 'dome-beacon'); bc.position.y = DOME.topY + 0.26; bc.userData.keep = true; bc.userData.farKeep = true;
  }

  // ---- underside: the emitter lens and its ring, the anti-gravity trim ring
  {
    const p = 0.14, rho = (HULL.emitterR ** 2 + p * p) / (2 * p), th = Math.acos((rho - p) / rho);
    const lens = mesh(new THREE.SphereGeometry(rho, D.dome[0], Math.max(3, D.dome[1] >> 1), 0, Math.PI * 2, Math.PI - th, th), M.emitter, saucer, 'emitter'); lens.position.y = BOTTOM_Y - p + rho;
    const er = mesh(new THREE.TorusGeometry(HULL.emitterR + 0.03, 0.045, 6, D.dome[0]), M.steel, saucer, 'emitter-ring'); er.rotation.x = Math.PI / 2; er.position.y = lowerY(HULL.emitterR) - 0.01;
    const tr = mesh(new THREE.TorusGeometry(2.8, 0.05, 6, D.around), M.trimGlow, saucer, 'trim-ring'); tr.rotation.x = Math.PI / 2; tr.position.y = lowerY(2.8) - 0.035; tr.userData.keep = true;
    parts.emitter = lens;
  }

  // ---- three telescoping legs: a sleeve (paint), two steel stages, a rubber pad with an accent rim that stays level
  const legs = [];
  for (let i = 0; i < LEGS.angles.length; i++) {
    const { top, dir } = legFrame(i), lg = new THREE.Group(); lg.name = `leg${i}`; lg.position.set(...top);
    lg.quaternion.setFromUnitVectors(V(0, -1, 0), V(...dir)); saucer.add(lg);
    const sleeve = mesh(new THREE.CylinderGeometry(0.17, 0.19, LEGS.sleeve, D.leg), M.sleeve, lg, 'leg-sleeve'); sleeve.position.y = -LEGS.sleeve / 2 + 0.04;
    const s1 = mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.95, D.leg), M.metal, lg, 'leg-stage1');
    const s2 = mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.95, D.leg), M.steel, lg, 'leg-stage2');
    const foot = new THREE.Group(); foot.name = 'leg-foot'; lg.add(foot);
    mesh(new THREE.SphereGeometry(0.11, D.leg, D.leg >> 1), M.steel, foot, 'leg-ball').position.y = LEGS.pad.h / 2 + 0.04;
    mesh(new THREE.CylinderGeometry(LEGS.pad.r * 0.92, LEGS.pad.r, LEGS.pad.h, D.leg + 4), M.rubber, foot, 'leg-pad');
    const pr = mesh(new THREE.TorusGeometry(LEGS.pad.r * 0.94, 0.025, 5, D.leg + 4), M.padRim, foot, 'leg-pad-rim'); pr.rotation.x = Math.PI / 2; pr.position.y = LEGS.pad.h / 2;
    legs.push({ group: lg, s1, s2, foot, dir: V(...dir), top: V(...top) });
  }
  parts.legs = legs;

  // ---- the ramp: a panel hinged at its outer edge (floor level), its underside following the hull, a grip top, and an
  // extension that slides out of its inner end
  const rampPivot = new THREE.Group(); rampPivot.name = 'ramp'; rampPivot.position.set(0, CABIN.floor, RAMP.z1); saucer.add(rampPivot);
  {
    const shape = new THREE.Shape(), n = D.simple ? 3 : 8, L = RAMP.panel;
    shape.moveTo(-L, 0); shape.lineTo(0, 0);
    for (let k = 0; k <= n; k++) { const z = -L * (k / n); shape.lineTo(z, lowerY(RAMP.z1 + z) - 0.012 - CABIN.floor); }
    shape.closePath();
    const g = new THREE.ExtrudeGeometry(shape, { depth: RAMP.halfW * 2 - 0.02, bevelEnabled: false, curveSegments: 1 });
    g.applyMatrix4(new THREE.Matrix4().set(0, 0, -1, RAMP.halfW - 0.01, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1)); g.computeVertexNormals();   // (x = -w keeps the winding)
    mesh(g, M.sleeve, rampPivot, 'ramp-panel');
    const grip = mesh(new THREE.BoxGeometry(RAMP.halfW * 2 - 0.12, 0.012, L - 0.1), M.grip, rampPivot, 'ramp-grip'); grip.position.set(0, 0.006, -L / 2);
    if (!D.simple) for (let k = 0; k < 6; k++) { const st = mesh(new THREE.BoxGeometry(RAMP.halfW * 2 - 0.16, 0.014, 0.05), M.stripe, rampPivot, 'ramp-stripe'); st.position.set(0, 0.008, -0.25 - k * (L - 0.4) / 5); }
    const ext = mesh(new THREE.BoxGeometry(RAMP.halfW * 2 - 0.2, 0.05, RAMP.extension + 0.12), M.rampTop, rampPivot, 'ramp-extension');
    ext.position.set(0, -0.03, -L + (RAMP.extension + 0.12) / 2); parts.rampExt = ext;
  }
  parts.ramp = rampPivot;

  // ---- inside (high only): floor with the hatch, wall, ceiling ring and collar, the glyph console, seats, light
  const screenCanvas = document.createElement('canvas'); screenCanvas.width = 512; screenCanvas.height = 160;
  const screenTex = new THREE.CanvasTexture(screenCanvas); screenTex.colorSpace = THREE.SRGBColorSpace; M.screen.map = screenTex;
  if (D.interior) {
    const C = CABIN;
    const fs = new THREE.Shape(); fs.absarc(0, 0, C.r, 0, Math.PI * 2, false);
    const hole = new THREE.Path(); hole.moveTo(-RAMP.halfW, -RAMP.z0); hole.lineTo(-RAMP.halfW, -RAMP.z1); hole.lineTo(RAMP.halfW, -RAMP.z1); hole.lineTo(RAMP.halfW, -RAMP.z0); hole.closePath(); fs.holes.push(hole);
    const fg = new THREE.ShapeGeometry(fs, 48); fg.rotateX(-Math.PI / 2);
    mesh(fg, M.floor, saucer, 'cabin-floor').position.y = C.floor;
    const vp = mesh(new THREE.RingGeometry(0.42, 0.56, 40), M.floorGlow, saucer, 'beam-viewport'); vp.rotation.x = -Math.PI / 2; vp.position.y = C.floor + 0.004;
    const wall = mesh(new THREE.CylinderGeometry(C.r, C.r, C.height, 72, 1, true), M.wall, saucer, 'cabin-wall'); wall.position.y = C.floor + C.height / 2;
    const dado = mesh(new THREE.CylinderGeometry(C.r - 0.01, C.r - 0.01, 0.55, 72, 1, true), M.dado, saucer, 'cabin-dado'); dado.position.y = C.floor + 0.275;
    const ceil = mesh(new THREE.RingGeometry(C.collarR, C.r, 72), M.ceiling, saucer, 'cabin-ceiling'); ceil.rotation.x = Math.PI / 2; ceil.position.y = C.ceiling;
    const collar = mesh(new THREE.CylinderGeometry(C.collarR, C.collarR, DOME.baseY - C.ceiling + 0.02, 48, 1, true), M.wall, saucer, 'cabin-collar'); collar.position.y = (C.ceiling + DOME.baseY) / 2;
    const lamp = mesh(new THREE.TorusGeometry(2.9, 0.03, 6, 64), M.lamp, saucer, 'cabin-lamp'); lamp.rotation.x = Math.PI / 2; lamp.position.y = C.ceiling - 0.03;
    // guest seats: a cushion, a back and a pedestal, turned to their yaw
    for (const s of SEATS.slice(1)) {
      const sg = new THREE.Group(); sg.name = `seat-${s.id}`; sg.position.set(s.at[0], C.floor, s.at[2]); sg.rotation.y = -s.yaw * Math.PI / 180; saucer.add(sg);
      mesh(new THREE.CylinderGeometry(0.08, 0.16, SEAT.h - 0.12, 12), M.steel, sg, 'seat-pedestal').position.y = (SEAT.h - 0.12) / 2;
      const cush = mesh(new THREE.BoxGeometry(SEAT.w, 0.12, SEAT.d), M.seat, sg, 'seat-cushion'); cush.position.y = SEAT.h - 0.06;
      const back = mesh(new THREE.BoxGeometry(SEAT.w, SEAT.back, 0.1), M.seat, sg, 'seat-back'); back.position.set(0, SEAT.h + SEAT.back / 2, SEAT.d / 2 + 0.02); back.rotation.x = -0.12;
      const pip = mesh(new THREE.BoxGeometry(SEAT.w + 0.01, 0.03, 0.11), M.consoleTrim, sg, 'seat-trim'); pip.position.set(0, SEAT.h + SEAT.back - 0.02, SEAT.d / 2 + 0.06);
      sg.updateMatrixWorld(true); for (const c of [...sg.children]) saucer.attach(c); saucer.remove(sg);   // (still parts: merged below)
    }
    // (0.9.4) the raised flight deck in the dome: a round deck on a flared pedestal, an orange edge, a ladder at the back
    {
      const D2 = DECK, top = D2.y, under = top - D2.thick;
      const deck = mesh(new THREE.CylinderGeometry(D2.r, D2.r - 0.04, D2.thick, 48), M.floor, saucer, 'deck'); deck.position.set(D2.x, top - D2.thick / 2, D2.z);
      const edge = mesh(new THREE.TorusGeometry(D2.r - 0.005, 0.02, 5, 48), M.consoleTrim, saucer, 'deck-edge'); edge.rotation.x = Math.PI / 2; edge.position.set(D2.x, top - 0.015, D2.z);
      const colH = under - C.floor - 0.3;
      const col = mesh(new THREE.CylinderGeometry(D2.column * 0.62, D2.column * 0.7, colH, 24), M.console, saucer, 'deck-pedestal'); col.position.set(D2.x, C.floor + 0.3 + colH / 2, D2.z);
      const foot = mesh(new THREE.CylinderGeometry(D2.column * 0.7, D2.column, 0.3, 24), M.console, saucer, 'deck-pedestal-foot'); foot.position.set(D2.x, C.floor + 0.15, D2.z);
      const flare = mesh(new THREE.CylinderGeometry(D2.r * 0.8, D2.column * 0.62, 0.32, 32), M.console, saucer, 'deck-pedestal-flare'); flare.position.set(D2.x, under - 0.16, D2.z);
      const band = mesh(new THREE.TorusGeometry(D2.column * 0.66, 0.018, 5, 24), M.consoleTrim, saucer, 'deck-pedestal-band'); band.rotation.x = Math.PI / 2; band.position.set(D2.x, C.floor + 1.1, D2.z);
      // the ladder: two rails from the floor to grab hoops over the deck, a rung every 30 cm
      const L2 = LADDER, railH = L2.top - C.floor;
      for (const sx of [-1, 1]) { const r = mesh(new THREE.CylinderGeometry(0.022, 0.022, railH, 8), M.metal, saucer, 'ladder-rail'); r.position.set(sx * L2.halfW, C.floor + railH / 2, L2.z); }
      const hoop = mesh(new THREE.TorusGeometry(L2.halfW, 0.022, 6, 16, Math.PI), M.metal, saucer, 'ladder-hoop'); hoop.position.set(0, L2.top, L2.z);
      for (let y = C.floor + 0.3; y < top - 0.05; y += 0.3) { const rg = mesh(new THREE.CylinderGeometry(0.016, 0.016, L2.halfW * 2, 6), M.metal, saucer, 'ladder-rung'); rg.rotation.z = Math.PI / 2; rg.position.set(0, y, L2.z); }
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
      const cush = mesh(new THREE.CylinderGeometry(P.d / 2, P.d / 2, 0.05, 20), M.seat, sg, 'seat-cushion'); cush.scale.set(P.w / P.d, 1, 1); cush.position.set(0, P.h - 0.025, zc);
      const back = mesh(new THREE.BoxGeometry(P.w * 0.9, P.back, 0.05), M.seat, sg, 'seat-back'); back.position.set(0, P.h + P.back / 2 - 0.02, P.rear + 0.03); back.rotation.x = -0.1;
      const strut = mesh(new THREE.BoxGeometry(0.06, P.h, 0.04), M.steel, sg, 'seat-strut'); strut.position.set(0, P.h / 2, P.rear + 0.03);
      const pip = mesh(new THREE.BoxGeometry(P.w * 0.9 + 0.01, 0.025, 0.06), M.consoleTrim, sg, 'seat-trim'); pip.position.set(0, P.h + P.back - 0.03, P.rear + 0.035);
      sg.updateMatrixWorld(true); for (const c of [...sg.children]) saucer.attach(c); saucer.remove(sg);
      // a soft green glow from the screen onto the pilot's face (the dome reads as occupied at night too)
      const gl = new THREE.PointLight(ALIEN.glow, 1.2, 1.6, 1.5); gl.position.set(CONSOLE.cx, CONSOLE.top + 0.25, CONSOLE.cz - 0.55); gl.name = 'console-glow'; saucer.add(gl);
    }
    const cl = new THREE.PointLight(0xfff1d8, 3, 8, 1.5); cl.position.set(0, C.ceiling - 0.4, 0); cl.name = 'cabin-light'; saucer.add(cl);
  }

  // ---- pilot and guests (high only): a placeholder alien, or the app's own character at the seat mount
  const people = new THREE.Group(); people.name = 'people'; saucer.add(people);
  const seatMount = new THREE.Object3D(); seatMount.name = 'seatMount'; seatMount.position.set(...SEATS[0].at); seatMount.rotation.y = -SEATS[0].yaw * Math.PI / 180; saucer.add(seatMount);
  anchors.seatMount = seatMount;
  for (const s of SEATS.slice(1)) { const o = new THREE.Object3D(); o.name = `seat-${s.id}-mount`; o.position.set(...s.at); o.rotation.y = -s.yaw * Math.PI / 180; saucer.add(o); anchors[`seat_${s.id}`] = o; }
  let pilotFig = null;
  if (D.figures) { pilotFig = externalPilot || makeAlien(); pilotFig.visible = false; people.add(pilotFig); }
  const coats = [0x2b4a6a, 0x8a2b2b, 0x3c7a4a, 0x8a6a2b, 0x5a3c7a, 0x2b7a7a];
  const byId = new Map();
  function setWalkers(list = [], { hide = [], showPilot = true } = {}) {
    if (!D.figures) return;
    const seen = new Set();
    if (pilotFig) pilotFig.visible = false;
    for (const wk of list) {
      if (!wk || hide.includes(wk.id)) continue;
      if (wk.id === 'pilot') {   // the pilot: the placeholder alien (or the app's character, which the app poses)
        if (!pilotFig || !showPilot) continue;
        pilotFig.visible = true; pilotFig.position.set(...wk.position); pilotFig.rotation.y = -wk.yaw * Math.PI / 180;
        pilotFig.userData.pose?.(wk.seat ? 'seated' : 'standing'); continue;
      }
      let f = byId.get(wk.id);
      if (!f) { f = makeGuest(coats[byId.size % coats.length]); f.name = `person-${wk.id}`; people.add(f); byId.set(wk.id, f); }
      f.userData.pose(wk.seat ? 'seated' : 'standing'); f.position.set(...wk.position); f.rotation.y = -wk.yaw * Math.PI / 180; f.visible = true; seen.add(wk.id);
    }
    for (const [id, f] of byId) if (!seen.has(id)) f.visible = false;
  }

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

  // ---- the weather-balloon disguise: a milky latex balloon, its neck, a line, a small parachute, an instrument box
  const balloon = new THREE.Group(); balloon.name = 'balloon-disguise'; balloon.visible = false; body.add(balloon);
  const latex = new THREE.MeshPhysicalMaterial({ color: 0xf2eee6, roughness: 0.42, metalness: 0, sheen: 0.6, sheenColor: new THREE.Color(0xffffff), clearcoat: 0.3, transparent: true, opacity: 1 });
  {
    const BR = 6.1, pts = [];
    for (let k = 0; k <= 24; k++) { const a = (k / 24) * Math.PI * 0.86; pts.push(new THREE.Vector2(BR * Math.sin(a) * (1 - 0.05 * Math.sin(a * 2)), BR * Math.cos(a))); }
    pts.push(new THREE.Vector2(0.9, -BR * 0.98), new THREE.Vector2(0.28, -BR - 0.55), new THREE.Vector2(0.001, -BR - 0.6));
    const bg = new THREE.LatheGeometry(pts.reverse(), D.dome[0]); bg.computeVertexNormals();
    const bm = new THREE.Mesh(bg, latex); bm.name = 'balloon'; bm.position.y = 3.6; balloon.add(bm);
    const tie = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.08, 0.3, 10), new THREE.MeshStandardMaterial({ color: 0xd9d2c3, roughness: 0.6 })); tie.name = 'balloon-tie'; tie.position.y = 3.6 - BR - 0.75; balloon.add(tie);
    const swing = new THREE.Group(); swing.name = 'balloon-swing'; swing.position.y = 3.6 - BR - 0.9; balloon.add(swing);
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xdedad2 });
    const l1 = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.4, 4), lineMat); l1.name = 'balloon-line'; l1.position.y = -0.7; swing.add(l1);
    const chute = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.45, 10, 1, true), new THREE.MeshStandardMaterial({ color: 0xff7a1a, roughness: 0.6, side: THREE.DoubleSide })); chute.name = 'balloon-parachute'; chute.position.y = -1.6; swing.add(chute);
    const l2 = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 1.7, 4), lineMat); l2.name = 'balloon-line'; l2.position.y = -2.7; swing.add(l2);
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.26, 0.22), new THREE.MeshStandardMaterial({ color: 0xf6f6f2, roughness: 0.85 })); box.name = 'instrument-box'; box.position.y = -3.68; swing.add(box);
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.35, 4), new THREE.MeshStandardMaterial({ color: 0x777777, metalness: 0.8, roughness: 0.3 })); ant.name = 'instrument-antenna'; ant.position.set(0.08, -3.98, 0); swing.add(ant);
    parts.balloonSwing = swing;
  }

  // ---- the tractor beam (on the level, not the body: it always reaches the ground) with drifting motes and a pool
  const beam = new THREE.Group(); beam.name = 'tractor-beam'; beam.visible = false; group.add(beam);
  const beamMat = effect({ amount: { value: 0 }, time: U.time, glitch: { value: 0 }, color: { value: new THREE.Color(ALIEN.glow) } }, BEAM_FRAG, THREE.DoubleSide);
  const bgeo = new THREE.CylinderGeometry(0.62, 2.8, 1, D.beam, 1, true); bgeo.translate(0, -0.5, 0);
  const cone = new THREE.Mesh(bgeo, beamMat); cone.name = 'beam-cone'; cone.renderOrder = 4; cone.userData.dot = true; beam.add(cone);
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 1.2, 1, D.beam, 1, true).translate(0, -0.5, 0), beamMat); core.name = 'beam-core'; core.renderOrder = 4; core.userData.dot = true; beam.add(core);
  const motes = { n: D.motes, seed: [] };
  { const pos = new Float32Array(D.motes * 3); for (let k = 0; k < D.motes; k++) motes.seed.push([grain(k * 3 + 1), grain(k * 3 + 2) * Math.PI * 2, grain(k * 3 + 3)]);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xd8ffe6, size: 0.09, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    pts.name = 'beam-motes'; pts.frustumCulled = false; beam.add(pts); motes.points = pts; }
  const pool = new THREE.Mesh(new THREE.CircleGeometry(3.1, D.beam), new THREE.MeshBasicMaterial({ map: spotTexture(), color: ALIEN.glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  pool.name = 'beam-pool'; pool.rotation.x = -Math.PI / 2; pool.position.y = 0.03; pool.userData.dot = true; beam.add(pool);
  parts.beam = beam;

  anchors.emitter = (() => { const o = new THREE.Object3D(); o.name = 'emitter'; o.position.set(0, BOTTOM_Y - 0.14, 0); saucer.add(o); return o; })();
  anchors.domeTop = (() => { const o = new THREE.Object3D(); o.name = 'domeTop'; o.position.set(0, DOME.topY, 0); saucer.add(o); return o; })();

  if (D.merge) mergeStill(saucer, ['hull', 'rim-ring', 'glyph-marquee', 'emitter', 'trim-ring', 'dome-glass', 'cloak-shimmer', 'entry-heat', 'plasma-trail', 'dome-beacon']);

  // ---- surface detail (shared layer): seams, fasteners and brushing on the hull; finishes per slot
  const slotU = { hull: null, rim: null };
  if (detailShared) {
    const set = D.detail ? hullDetail() : null;
    const opts = D.detail === 'high' ? { cavity: 1, maps: true, normals: true } : { cavity: 0.5, maps: false, normals: false };
    slotU.hull = detailUniforms(set, { ...opts, shared: detailShared });
    slotU.rim = detailUniforms(null, { shared: detailShared });
    addDetailShader(M.hull, slotU.hull); addDetailShader(M.rim, slotU.rim); addDetailShader(M.sleeve, detailUniforms(null, { shared: detailShared }));
  }
  const surfaceDetail = surfaceDetailSwitch(group, { parts: [{ materials: [M.metal], finish: 'aluminum' }, { materials: [M.steel], finish: 'steel' }, { materials: [M.rubber, M.gasket], finish: 'rubber' }] });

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
    U.time.value = t;
    body.position.set(p.cloak.glitch > 0.3 ? p.cloak.slice * 0.18 : 0, bp.y, 0);
    body.rotation.set(bp.tiltX * Math.PI / 180, 0, bp.tiltZ * Math.PI / 180);
    ring.rotation.y = -m.ring;
    // legs: the pad's distance along the leg; two stages telescope out of the sleeve; the pad stays level
    const d = LEGS.up + (LEGS.down - LEGS.up) * m.legs, L = d - LEGS.pad.h / 2 - 0.08;
    for (const lg of legs) {
      const s2b = L, s1b = Math.max(LEGS.sleeve * 0.9, L - 0.8);
      lg.s2.position.y = -(s2b - 0.475); lg.s1.position.y = -(s1b - 0.475);
      lg.foot.position.y = -d; lg.foot.quaternion.copy(lg.group.quaternion).invert();
    }
    const rp = rampPose(m.ramp);
    rampPivot.rotation.x = -rp.angle; parts.rampExt.position.z = -RAMP.panel + (RAMP.extension + 0.12) / 2 - rp.extension;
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
    parts.marquee.material.opacity = p.anyLight ? 1 : 0.35; parts.marquee.material.map.offset.x = (t * 0.012) % 1;
    drawGlyphs(p.glyphText);
    // emitter, beam, trim ring, the floor viewport
    M.emitter.emissiveIntensity = 0.15 + 2.2 * m.beam;
    const tk = Math.min(1, m.hover * 0.35 + Math.abs(m.trim) * 0.8);
    M.trimGlow.color.copy(new THREE.Color(0x1d3a2a).lerp(new THREE.Color(m.trim < -0.05 ? ALIEN.trim : ALIEN.glow), tk));
    M.floorGlow.color.copy(new THREE.Color(0x1d3a2a).lerp(new THREE.Color(ALIEN.glow), Math.min(1, m.beam * 1.2)));
    beam.visible = m.beam > 0.005;
    if (beam.visible) {
      const top = bp.y + BOTTOM_Y - 0.1, len = Math.max(0.3, top - 0.02);
      for (const c of [cone, core]) { c.position.y = top; c.scale.set(1, len, 1); }
      beamMat.uniforms.amount.value = m.beam * (1 - 0.9 * p.cloak.level);
      pool.material.opacity = 0.55 * m.beam; pool.scale.setScalar(0.6 + 0.4 * m.beam);
      const arr = motes.points.geometry.attributes.position.array;
      for (let k = 0; k < motes.n; k++) {
        const [rf, ang, ph] = motes.seed[k], h = ((ph + t * 0.18) % 1), y = h * len, rr = (2.8 + (0.62 - 2.8) * (y / len)) * Math.sqrt(rf) * 0.9, a = ang + t * 0.4 + h * 2;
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
    const dz = m.disguise, e = dz * dz * (3 - 2 * dz);
    balloon.visible = dz > 0.005; saucer.visible = dz < 0.985;
    saucer.scale.setScalar(1 - 0.3 * e);
    if (balloon.visible) {
      balloon.scale.setScalar(0.25 + 0.75 * e); latex.opacity = Math.min(1, e * 1.4);
      parts.balloonSwing.rotation.set(0.1 * Math.sin(t * 0.9), 0, 0.14 * Math.sin(t * 1.15 + 0.6));
      balloon.rotation.z = 0.025 * Math.sin(t * 0.5);
    }
  }
  return { group, body, saucer, pose, setLivery, setWalkers, materials: M, parts, anchors, pods, surfaceDetail, pilotFigure: pilotFig, groundY: 0 };
}
