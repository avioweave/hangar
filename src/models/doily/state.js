// state.js - what Doily's update(state, dt) accepts, how its moving parts follow, the body's hover / bob / tilt pose,
// the cloak flicker and a tiny demo flight model. Made-up fun, so the numbers are chosen to read well, not measured.
// Pure math: no three.js, no page, unit tested.
//
//   state = {
//     hover:        0..1 or true/false   lift off on anti-gravity (0 = sitting on its legs, 1 = hovering 2.2 m up)
//     legs:         0..1 or true/false   the three telescoping landing legs (1 = down, the default)
//     ramp:         0..1                 the boarding ramp (swings down, then its extension slides to the ground)
//     beam:         0..1                 the tractor beam from the underside emitter
//     trim:         -1..1                anti-gravity trim: floats up to 1 m higher (+) or lower (-) while hovering
//     ringSpin:     0..1                 how fast the outer rim band spins (1 = a turn about every 3 s)
//     move:         { x, z } -1..1       the way it is traveling (model frame): the hull tilts that way, up to 12 deg
//     lights:       { pattern: 'chase' | 'pulse' | 'all-on' | 'greeting' | 'peace' | 'distress' | 'off', colors? }
//                   (a pattern id as a plain string works too)
//     glyphText:    'HELLO'              shown on the cockpit panel and the rim marquee (cleaned to the glyph set)
//     cloak:        0..1                 fades the saucer to a faint shimmer (1 = almost invisible)
//     cloakFailure: true/false           the cloak flickers and glitches (only shows while cloak > 0)
//     entryHeat:    0..1                 atmospheric entry: a glowing heat front on the leading edge, a plasma trail
//     disguise:     'none' | 'balloon'   turns into a weather balloon with a dangling instrument box
//     yaw:          degrees              the heading it is drawn at (an app's flight model owns it)
//     instant:      true                 jump straight to the state (no easing)
//   }
import { clamp, approach } from '../needle/state.js';
import { cleanGlyphText } from './glyphs.js';
import { LIGHT_PATTERN_IDS } from './lights.js';
import { padBottom } from './shape.js';
export { MODES, normMode } from '../needle/state.js';

const num = (x, fallback) => (typeof x === 'boolean' ? +x : Number.isFinite(x) ? x : fallback);
export const DISGUISES = ['none', 'balloon'];
/** How fast things follow (per second of the 0..1 range). */
export const RATES = { hover: 0.4, legs: 0.5, ramp: 0.35, beam: 1.2, trim: 0.8, ringSpin: 0.5, tilt: 1.6, cloak: 0.6, heat: 0.7, disguise: 0.45 };
export const HOVER = { height: 2.2, trim: 1.0, bob: 0.08, bobPeriod: 2.6, balloonLift: 7.5 };
export const TILT = { max: 12 };          // degrees toward travel at full move
export const RING = { speed: 2.1 };       // rad/s at ringSpin 1

export function normDoilyState(s = {}) {
  s = s && typeof s === 'object' ? s : {};
  const L = typeof s.lights === 'string' ? { pattern: s.lights } : s.lights && typeof s.lights === 'object' ? s.lights : {};
  const mv = s.move && typeof s.move === 'object' ? s.move : {};
  let mx = clamp(num(mv.x, 0), -1, 1), mz = clamp(num(mv.z, 0), -1, 1);
  const len = Math.hypot(mx, mz); if (len > 1) { mx /= len; mz /= len; }
  const pattern = LIGHT_PATTERN_IDS.includes(L.pattern) ? L.pattern : L.pattern === 'off' || L.on === false ? 'off' : 'chase';
  return {
    hover: clamp(num(s.hover, 0)), legs: clamp(num(s.legs, 1)), ramp: clamp(num(s.ramp, 0)), beam: clamp(num(s.beam, 0)),
    trim: clamp(num(s.trim, 0), -1, 1), ringSpin: clamp(num(s.ringSpin, 0.25)), move: { x: mx, z: mz },
    lights: { pattern: L.on === false ? 'off' : pattern, colors: Array.isArray(L.colors) ? L.colors.filter(Number.isFinite) : null },
    glyphText: cleanGlyphText(s.glyphText ?? 'HELLO'),
    cloak: clamp(num(s.cloak, 0)), cloakFailure: !!s.cloakFailure, entryHeat: clamp(num(s.entryHeat, 0)),
    disguise: DISGUISES.includes(s.disguise) ? s.disguise : s.disguise === true ? 'balloon' : 'none',
    yaw: num(s.yaw, 0), instant: !!s.instant,
  };
}
export const restDoily = () => ({ hover: 0, legs: 1, ramp: 0, beam: 0, trim: 0, ringSpin: 0, ring: 0, tiltX: 0, tiltZ: 0, cloak: 0, heat: 0, disguise: 0 });
export function stepDoily(m, n, dt) {
  const go = (from, to, rate) => (n.instant ? to : approach(from, to, rate, dt));
  const ringSpin = go(m.ringSpin, n.ringSpin, RATES.ringSpin);
  return {
    hover: go(m.hover, n.hover, RATES.hover), legs: go(m.legs, n.legs, RATES.legs), ramp: go(m.ramp, n.ramp, RATES.ramp),
    beam: go(m.beam, n.beam, RATES.beam), trim: go(m.trim, n.trim, RATES.trim), ringSpin,
    ring: (m.ring + ringSpin * RING.speed * dt) % (Math.PI * 2),
    tiltX: go(m.tiltX, n.move.z * TILT.max, RATES.tilt * TILT.max), tiltZ: go(m.tiltZ, -n.move.x * TILT.max, RATES.tilt * TILT.max),
    cloak: go(m.cloak, n.cloak, RATES.cloak), heat: go(m.heat, n.entryHeat, RATES.heat), disguise: go(m.disguise, n.disguise === 'balloon' ? 1 : 0, RATES.disguise),
  };
}
const ease = (x) => x * x * (3 - 2 * x);
/**
 * Where the body is (meters up from the legs-down rest, degrees of tilt) at time t: the hover lift with trim, never
 * lower than the pads allow (folding the legs floats it up), a gentle bob while off the ground, and the balloon
 * disguise floating it well up. { y, lift, bob, tiltX, tiltZ, airborne }
 */
export function bodyPose(m, t = 0) {
  const lift = Math.max(ease(m.hover) * Math.max(0.3, HOVER.height + m.trim * HOVER.trim), padBottom(m.legs), ease(m.disguise) * HOVER.balloonLift);
  const air = Math.min(1, lift / 0.6);
  const bob = air * HOVER.bob * Math.sin((2 * Math.PI * t) / HOVER.bobPeriod);
  // a lazy wobble with the bob (a friendly saucer never sits perfectly still in the air)
  const wob = air * 1.2 * Math.sin((2 * Math.PI * t) / (HOVER.bobPeriod * 1.7));
  return { y: lift + bob, lift, bob, tiltX: m.tiltX + wob * 0.5, tiltZ: m.tiltZ + wob * 0.35, airborne: lift > 0.05 };
}
const hash = (i) => { let x = (Math.imul(i | 0, 2654435761) ^ 0x5bd1e995) >>> 0; x ^= x >>> 15; x = Math.imul(x, 2246822519) >>> 0; x ^= x >>> 13; return (x & 0xffff) / 0xffff; };
/**
 * The cloak at time t: { level 0..1 (how cloaked), glitch 0..1 (how hard it is glitching this instant), slice }.
 * Without a failure it is just the cloak. With a failure it drops out in short bursts (every 0.08 s a new roll: a
 * third of them show the saucer at 15-60 %), and `slice` (-1..1) says how far a band of it jumps sideways.
 */
export function cloakLevel(cloak, failure, t = 0) {
  if (!failure || cloak <= 0) return { level: cloak, glitch: 0, slice: 0 };
  const k = Math.floor(t / 0.08), r = hash(k), drop = r < 0.34 ? 0.4 + 0.45 * hash(k + 7919) : 0;
  return { level: cloak * (1 - drop), glitch: drop > 0 ? 0.5 + 0.5 * hash(k + 31) : 0.15 * hash(k + 3), slice: drop > 0 ? hash(k + 101) * 2 - 1 : 0 };
}

/**
 * A tiny demo flight model: input { x, z } -1..1 (the arrows) slides it over the ground at up to 6 m/s while it
 * hovers; it eases in and out. sim = { x, z, vx, vz }. tiltOf(sim) gives the `move` to pass to update (the hull
 * leans into its travel).
 */
export const FLIGHT = { maxSpeed: 6, accel: 2.5 };
export const restSaucerFlight = () => ({ x: 0, z: 0, vx: 0, vz: 0 });
export function stepSaucerFlight(sim, input = {}, dt = 0, airborne = true) {
  dt = Math.max(0, Number.isFinite(dt) ? dt : 0);
  let ix = clamp(num(input.x, 0), -1, 1), iz = clamp(num(input.z, 0), -1, 1);
  const len = Math.hypot(ix, iz); if (len > 1) { ix /= len; iz /= len; }
  if (!airborne) { ix = 0; iz = 0; }
  const k = Math.min(1, FLIGHT.accel * dt / FLIGHT.maxSpeed);
  const vx = airborne ? sim.vx + (ix * FLIGHT.maxSpeed - sim.vx) * k * 3 : 0, vz = airborne ? sim.vz + (iz * FLIGHT.maxSpeed - sim.vz) * k * 3 : 0;
  return { x: sim.x + vx * dt, z: sim.z + vz * dt, vx, vz };
}
export const tiltOf = (sim) => ({ x: clamp(sim.vx / FLIGHT.maxSpeed, -1, 1), z: clamp(sim.vz / FLIGHT.maxSpeed, -1, 1) });
/** The phase for a readout: 'on the pad' | 'lifting' | 'hovering' | 'landing'. */
export function hoverPhase(m, wantHover) {
  if (m.hover < 0.01) return 'on the pad';
  if (m.hover > 0.99) return 'hovering';
  return wantHover ? 'lifting' : 'landing';
}
