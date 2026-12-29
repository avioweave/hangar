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
//     lights:       { pattern: 'nav' | 'chase' | 'pulse' | 'all-on' | 'greeting' | 'peace' | 'distress' | 'off', colors? }
//                   (a pattern id as a plain string works too). 0.11.0: 'nav' = navigation lights (the pod passing the
//                   pilot's left glows red, the one on the right green, the one at the back white); the default in
//                   Sim mode ('chase' stays the default in Demo mode)
//     glyphText:    'HELLO'              shown on the cockpit panel and the rim marquee (cleaned to the glyph set)
//     cloak:        0..1                 fades the saucer to a faint shimmer (1 = almost invisible)
//     cloakFailure: true/false           the cloak flickers and glitches (only shows while cloak > 0)
//     entryHeat:    0..1                 atmospheric entry: a glowing heat front on the leading edge, a plasma trail
//     disguise:     'none' | 'balloon'   turns into a weather balloon with a dangling instrument box
//     yaw:          degrees              the heading it is drawn at (an app's flight model owns it)
//   0.11.0 (all optional; old states draw as before):
//     attitude:     { pitch, roll }      extra degrees: pitch + = nose (-z) down, roll + = right side down (banking)
//     altitude:     0..40 m              climbs above the normal hover height while hovering (up / down)
//     thrust:       { x, y, z } -1..1    the thrust direction for the thruster glow (model frame); by default it comes
//                                        from the lean (the side away from the travel fires) and the climb
//     iris:         0..1                 the belly iris (the cow comes in and goes out through it)
//     cropComb:     0..1                 the crop comb: a thin fan of light that lays crop circles (a slow, low pass)
//   0.12.0 (the inside; all optional):
//     inside:       true/false           the camera is inside (a passenger or the pilot): the rooms and decor are
//                                        built (once) and shown; outside they are hidden, so the outside stays light
//     cabinLights:  true/false           the recessed ceiling lights (the cabin light; default on)
//     engineDoor:   0..1                 the engine room's small door in the pedestal (0 shut)
//     daysSinceAbduction: 0..999         the number on the 'DAYS SINCE LAST UNPLANNED ABDUCTION' sign (default 3)
//     cowAboard:    true/false           the cow is in the bovine research stall (the demo sets it when she is aboard)
//     instant:      true                 jump straight to the state (no easing)
//   }
import { clamp, approach } from '../needle/state.js';
import { cleanGlyphText } from './glyphs.js';
import { LIGHT_MODE_IDS } from './lights.js';
import { padBottom } from './shape.js';
export { MODES, normMode } from '../needle/state.js';

const num = (x, fallback) => (typeof x === 'boolean' ? +x : Number.isFinite(x) ? x : fallback);
export const DISGUISES = ['none', 'balloon'];
/** How fast things follow (per second of the 0..1 range). */
export const RATES = { engineDoor: 1.4, hover: 0.4, legs: 0.4, ramp: 0.35, beam: 1.2, trim: 0.8, ringSpin: 0.5, tilt: 1.6, cloak: 0.6, heat: 0.7, disguise: 0.9, iris: 1.1, comb: 1.5, altitude: 3, attitude: 60 };
export const HOVER = { height: 2.2, trim: 1.0, bob: 0.08, bobPeriod: 2.6, balloonLift: 7.5 };
export const TILT = { max: 12, attitude: 30 };   // degrees toward travel at full move; extra pitch / roll at most
export const RING = { speed: 2.1 };       // rad/s at ringSpin 1

export function normDoilyState(s = {}, { mode = 'sim' } = {}) {
  s = s && typeof s === 'object' ? s : {};
  const L = typeof s.lights === 'string' ? { pattern: s.lights } : s.lights && typeof s.lights === 'object' ? s.lights : {};
  const mv = s.move && typeof s.move === 'object' ? s.move : {};
  let mx = clamp(num(mv.x, 0), -1, 1), mz = clamp(num(mv.z, 0), -1, 1);
  const len = Math.hypot(mx, mz); if (len > 1) { mx /= len; mz /= len; }
  const fallback = mode === 'demo' ? 'chase' : 'nav';
  const pattern = LIGHT_MODE_IDS.includes(L.pattern) ? L.pattern : L.pattern === 'off' || L.on === false ? 'off' : fallback;
  const at = s.attitude && typeof s.attitude === 'object' ? s.attitude : {}, th = s.thrust && typeof s.thrust === 'object' ? s.thrust : null;
  return {
    hover: clamp(num(s.hover, 0)), legs: clamp(num(s.legs, 1)), ramp: clamp(num(s.ramp, 0)), beam: clamp(num(s.beam, 0)),
    trim: clamp(num(s.trim, 0), -1, 1), ringSpin: clamp(num(s.ringSpin, 0.25)), move: { x: mx, z: mz },
    lights: { pattern: L.on === false ? 'off' : pattern, colors: Array.isArray(L.colors) ? L.colors.filter(Number.isFinite) : null },
    glyphText: cleanGlyphText(s.glyphText ?? 'HELLO'),
    cloak: clamp(num(s.cloak, 0)), cloakFailure: !!s.cloakFailure, entryHeat: clamp(num(s.entryHeat, 0)),
    disguise: DISGUISES.includes(s.disguise) ? s.disguise : s.disguise === true ? 'balloon' : 'none',
    yaw: num(s.yaw, 0), instant: !!s.instant,
    attitude: { pitch: clamp(num(at.pitch, 0), -TILT.attitude, TILT.attitude), roll: clamp(num(at.roll, 0), -TILT.attitude, TILT.attitude) },
    altitude: clamp(num(s.altitude, 0), 0, 40),
    thrust: th ? { x: clamp(num(th.x, 0), -1, 1), y: clamp(num(th.y, 0), -1, 1), z: clamp(num(th.z, 0), -1, 1) } : null,
    iris: clamp(num(s.iris, 0)), cropComb: clamp(num(s.cropComb, 0)),
    inside: !!s.inside, cabinLights: s.cabinLights !== false, engineDoor: clamp(num(s.engineDoor, 0)),
    days: Math.max(0, Math.min(999, Math.round(num(s.daysSinceAbduction, 3)))), cowAboard: !!s.cowAboard,
  };
}
export const restDoily = () => ({ hover: 0, legs: 1, ramp: 0, beam: 0, trim: 0, ringSpin: 0, ring: 0, tiltX: 0, tiltZ: 0, cloak: 0, heat: 0, disguise: 0, iris: 0, comb: 0, altitude: 0, climb: 0, pitch: 0, roll: 0, engineDoor: 0 });
export function stepDoily(m, n, dt) {
  const go = (from, to, rate) => (n.instant ? to : approach(from, to, rate, dt));
  const ringSpin = go(m.ringSpin, n.ringSpin, RATES.ringSpin);
  const altitude = go(m.altitude ?? 0, n.altitude, RATES.altitude);
  return {
    hover: go(m.hover, n.hover, RATES.hover), legs: go(m.legs, n.legs, RATES.legs), ramp: go(m.ramp, n.ramp, RATES.ramp),
    beam: go(m.beam, n.beam, RATES.beam), trim: go(m.trim, n.trim, RATES.trim), ringSpin,
    ring: (m.ring + ringSpin * RING.speed * dt) % (Math.PI * 2),
    tiltX: go(m.tiltX, n.move.z * TILT.max, RATES.tilt * TILT.max), tiltZ: go(m.tiltZ, -n.move.x * TILT.max, RATES.tilt * TILT.max),
    cloak: go(m.cloak, n.cloak, RATES.cloak), heat: go(m.heat, n.entryHeat, RATES.heat), disguise: go(m.disguise, n.disguise === 'balloon' ? 1 : 0, RATES.disguise),
    iris: go(m.iris ?? 0, n.iris, RATES.iris), comb: go(m.comb ?? 0, n.cropComb, RATES.comb),
    altitude, climb: dt > 0 && !n.instant ? (altitude - (m.altitude ?? 0)) / dt : 0,
    pitch: go(m.pitch ?? 0, n.attitude.pitch, RATES.attitude), roll: go(m.roll ?? 0, n.attitude.roll, RATES.attitude),
    engineDoor: go(m.engineDoor ?? 0, n.engineDoor ?? 0, RATES.engineDoor),
  };
}
const ease = (x) => x * x * (3 - 2 * x);
/**
 * Where the body is (meters up from the legs-down rest, degrees of tilt) at time t: the hover lift with trim, never
 * lower than the pads allow (folding the legs floats it up), a gentle bob while off the ground, and the balloon
 * disguise floating it well up. { y, lift, bob, tiltX, tiltZ, airborne }
 */
export function bodyPose(m, t = 0) {
  const lift = Math.max(ease(m.hover) * Math.max(0.3, HOVER.height + m.trim * HOVER.trim + (m.altitude || 0)), padBottom(m.legs), ease(m.disguise) * HOVER.balloonLift);
  const air = Math.min(1, lift / 0.6);
  const bob = air * HOVER.bob * Math.sin((2 * Math.PI * t) / HOVER.bobPeriod);
  // a lazy wobble with the bob (a friendly saucer never sits perfectly still in the air)
  const wob = air * 1.2 * Math.sin((2 * Math.PI * t) / (HOVER.bobPeriod * 1.7));
  // (0.11.0) the extra pitch / roll (banking into turns) on top of the lean into travel; only off the ground
  const tiltX = m.tiltX - air * (m.pitch || 0), tiltZ = m.tiltZ - air * (m.roll || 0);
  return { y: lift + bob, lift, bob, tiltX: tiltX + wob * 0.5, tiltZ: tiltZ + wob * 0.35, lean: { x: -tiltZ / TILT.max, z: tiltX / TILT.max }, airborne: lift > 0.05 };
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
 * A tiny demo flight model. Old form: input { x, z } -1..1 (the arrows, model frame at yaw 0) slides it over the ground
 * at up to 6 m/s while it hovers; it eases in and out. sim = { x, z, vx, vz, ... }. tiltOf(sim) gives the `move` to
 * pass to update (the hull leans into its travel).
 * 0.11.0, flying by the controls: input { pitch, roll, yaw, climb } -1..1 (pitch + = nose down: forward; roll + = to
 * the right; yaw + = turn right; climb + = up) in the saucer's own frame. It keeps a heading (sim.yaw, degrees, as
 * update's `yaw`) and a height over the hover (sim.alt, as update's `altitude`), and banks into turns.
 * saucerAttitude(sim) gives { move, attitude, yaw, altitude } to pass to update.
 */
export const FLIGHT = { maxSpeed: 6, accel: 2.5, side: 0.75, yawRate: 70, climbRate: 2.5, maxAlt: 30, bank: 18 };
export const restSaucerFlight = () => ({ x: 0, z: 0, vx: 0, vz: 0, yaw: 0, yawRate: 0, alt: 0, vy: 0 });
export function stepSaucerFlight(sim, input = {}, dt = 0, airborne = true) {
  dt = Math.max(0, Number.isFinite(dt) ? dt : 0);
  const s0 = { ...restSaucerFlight(), ...sim };
  const body = ['pitch', 'roll', 'yaw', 'climb'].some((k) => Number.isFinite(input[k]));
  let ix = clamp(num(input.x, 0), -1, 1), iz = clamp(num(input.z, 0), -1, 1), yawIn = 0, climb = 0;
  if (body) {   // the saucer's own frame -> the model frame at its heading
    const p = clamp(num(input.pitch, 0), -1, 1), r = clamp(num(input.roll, 0), -1, 1) * FLIGHT.side, a = (s0.yaw * Math.PI) / 180;
    const fx = Math.sin(a), fz = -Math.cos(a), rx = Math.cos(a), rz = Math.sin(a);
    ix = fx * p + rx * r; iz = fz * p + rz * r; yawIn = clamp(num(input.yaw, 0), -1, 1); climb = clamp(num(input.climb, 0), -1, 1);
  }
  const len = Math.hypot(ix, iz); if (len > 1) { ix /= len; iz /= len; }
  if (!airborne) { ix = 0; iz = 0; yawIn = 0; climb = 0; }
  const k = Math.min(1, FLIGHT.accel * dt / FLIGHT.maxSpeed);
  const vx = airborne ? s0.vx + (ix * FLIGHT.maxSpeed - s0.vx) * k * 3 : 0, vz = airborne ? s0.vz + (iz * FLIGHT.maxSpeed - s0.vz) * k * 3 : 0;
  const yawRate = s0.yawRate + (yawIn * FLIGHT.yawRate - s0.yawRate) * Math.min(1, dt * 3);
  const vy = s0.vy + (climb * FLIGHT.climbRate - s0.vy) * Math.min(1, dt * 3);
  const alt = clamp(s0.alt + vy * dt, 0, FLIGHT.maxAlt);
  const out = { x: s0.x + vx * dt, z: s0.z + vz * dt, vx, vz, yaw: (((s0.yaw + yawRate * dt) % 360) + 360) % 360, yawRate, alt, vy: alt === s0.alt + vy * dt ? vy : 0 };
  return out;
}
export const tiltOf = (sim) => ({ x: clamp(sim.vx / FLIGHT.maxSpeed, -1, 1), z: clamp(sim.vz / FLIGHT.maxSpeed, -1, 1) });
/** update() fields from the flight: the lean in the saucer's own frame, the bank into the turn, heading and height. */
export function saucerAttitude(sim) {
  const s = { ...restSaucerFlight(), ...sim }, a = (s.yaw * Math.PI) / 180, w = tiltOf(s);
  const rx = Math.cos(a), rz = Math.sin(a), fx = Math.sin(a), fz = -Math.cos(a);
  const move = { x: w.x * rx + w.z * rz, z: -(w.x * fx + w.z * fz) };   // (model frame: +x right, +z back)
  // banking into a turn: right side down when turning right, more the faster it goes
  const speed = Math.hypot(s.vx, s.vz), roll = clamp((speed / FLIGHT.maxSpeed) * (s.yawRate / FLIGHT.yawRate) * FLIGHT.bank, -FLIGHT.bank, FLIGHT.bank);
  return { move, attitude: { pitch: 0, roll }, yaw: s.yaw, altitude: s.alt, climb: s.vy / FLIGHT.climbRate };
}
/** The phase for a readout: 'on the pad' | 'lifting' | 'hovering' | 'landing'. */
export function hoverPhase(m, wantHover) {
  if (m.hover < 0.01) return 'on the pad';
  if (m.hover > 0.99) return 'hovering';
  return wantHover ? 'lifting' : 'landing';
}
