// keys.js - the demo's keyboard: which key does what, and the pure state changes behind them (unit tested in
// test/keys.test.mjs). Nothing here touches the page or three.js.
import { LIVERY_PATTERNS, LIVERY_PALETTES } from '../src/models/needle/livery.js';   // the pure part, so node can test this file

export const FLAP_NOTCHES = 3;          // flaps: up, 10, 20, 30 degrees
export const TRIM_STEP = 0.1;
export const LOD_CHOICES = ['auto', 'high', 'medium', 'low'];

/** One row per key, in the order the legend shows them. `hold` keys act while held down. */
export const KEYS = [
  { keys: [' '], label: 'Space', action: 'engine', text: 'Start / stop the engine' },
  { keys: ['g'], label: 'G', action: 'gear', text: 'Landing gear up / down' },
  { keys: ['d'], label: 'D', action: 'doors', text: 'Cabin doors open / shut' },
  { keys: ['c'], label: 'C', action: 'cowl', text: 'Cowl flaps open / shut' },
  { keys: ['f'], label: 'F / ⇧F', action: 'flaps', text: 'Flaps down / up one notch' },
  { keys: ['arrowleft', 'arrowright'], label: '← →', action: 'aileron', hold: true, text: 'Ailerons: roll left / right' },
  { keys: ['arrowup', 'arrowdown'], label: '↑ ↓', action: 'elevator', hold: true, text: 'Elevator: nose down / up' },
  { keys: ['z', 'x'], label: 'Z X', action: 'rudder', hold: true, text: 'Rudder: nose left / right' },
  { keys: ['[', ']'], label: '[ ]', action: 'trim', text: 'Trim: nose down / up (T centers)' },
  { keys: ['t'], label: 'T', action: 'trimCenter', text: 'Center the trim', hidden: true },
  { keys: ['1'], label: '1', action: 'light:nav', text: 'Navigation lights' },
  { keys: ['2'], label: '2', action: 'light:beacon', text: 'Beacon' },
  { keys: ['3'], label: '3', action: 'light:strobe', text: 'Strobes' },
  { keys: ['4'], label: '4', action: 'light:taxi', text: 'Taxi light (gear down)' },
  { keys: ['5'], label: '5', action: 'light:landing', text: 'Landing light' },
  { keys: ['6'], label: '6', action: 'light:panel', text: 'Panel (cabin) light' },
  { keys: ['7'], label: '7', action: 'avionics', text: 'Avionics (red radio glow)' },
  { keys: ['8'], label: '8', action: 'pitotHeat', text: 'Pitot heat' },
  { keys: ['9'], label: '9', action: 'deIce', text: 'De-ice (blue glow)' },
  { keys: ['b'], label: 'B', action: 'blink', text: 'Flashing beacon and strobes' },
  { keys: ['p'], label: 'P', action: 'pattern', text: 'Next paint pattern' },
  { keys: ['k'], label: 'K', action: 'palette', text: 'Next color set' },
  { keys: ['r'], label: 'R', action: 'registration', text: 'Edit the tail number' },
  { keys: ['v'], label: 'V / 0', action: 'lod', text: 'Detail level: cycle / auto' },
  { keys: ['0'], label: '0', action: 'lodAuto', text: 'Automatic detail level', hidden: true },
  { keys: ['s'], label: 'S', action: 'lineup', text: 'Three levels side by side' },
  { keys: ['n'], label: 'N', action: 'night', text: 'Dim hangar / daylight' },
  { keys: ['j'], label: 'J', action: 'jacks', text: 'Jacks under the wings' },
  { keys: ['o'], label: 'O', action: 'camera', text: 'Reset the camera' },
];

/** The action for a key (KeyboardEvent.key), or null. */
export function actionFor(key) {
  const k = String(key || '').toLowerCase();
  const row = KEYS.find((r) => r.keys.includes(k));
  return row ? row.action : null;
}

export function initialState() {
  return {
    engine: false, gearDown: true, doors: false, cowl: false, flapNotch: 0, trim: 0,
    lights: { nav: true, beacon: true, strobe: false, taxi: false, landing: false, panel: false },
    avionics: false, pitotHeat: false, deIce: false, blink: true,
    pattern: 0, palette: 0, lod: 'auto', lineup: false, night: true, jacks: true,
    held: {},
  };
}

const r1 = (x) => Math.round(x * 10) / 10;

/** The state after pressing `key` (shift = Shift held). Returns a new object; unknown keys change nothing. */
export function press(s, key, shift = false) {
  const k = String(key || '').toLowerCase(), a = actionFor(k);
  const n = { ...s, lights: { ...s.lights }, held: { ...s.held } };
  if (!a) return n;
  if (a.startsWith('light:')) { const l = a.slice(6); n.lights[l] = !n.lights[l]; return n; }
  switch (a) {
    case 'engine': n.engine = !n.engine; break;
    case 'gear': n.gearDown = !n.gearDown; break;
    case 'doors': n.doors = !n.doors; break;
    case 'cowl': n.cowl = !n.cowl; break;
    case 'flaps': n.flapNotch = Math.max(0, Math.min(FLAP_NOTCHES, n.flapNotch + (shift ? -1 : 1))); break;
    case 'aileron': case 'elevator': case 'rudder': n.held[k] = true; break;
    case 'trim': n.trim = Math.max(-1, Math.min(1, r1(n.trim + (k === ']' ? TRIM_STEP : -TRIM_STEP)))); break;
    case 'trimCenter': n.trim = 0; break;
    case 'avionics': case 'pitotHeat': case 'deIce': case 'blink': case 'night': case 'jacks': case 'lineup': n[a] = !n[a]; break;
    case 'pattern': n.pattern = (n.pattern + 1) % LIVERY_PATTERNS.length; break;
    case 'palette': n.palette = (n.palette + 1) % LIVERY_PALETTES.length; break;
    case 'lod': n.lod = LOD_CHOICES[(LOD_CHOICES.indexOf(n.lod) + 1) % LOD_CHOICES.length]; break;
    case 'lodAuto': n.lod = 'auto'; break;
    default: break;   // registration and camera are handled by the page
  }
  return n;
}

/** The state after letting go of `key` (only held keys care). */
export function release(s, key) {
  const n = { ...s, held: { ...s.held } };
  delete n.held[String(key || '').toLowerCase()];
  return n;
}

/** Stick and pedal positions from the held keys: { aileron, elevator, rudder } in -1..1. */
export function controlsFrom(held = {}) {
  const v = (neg, pos) => (held[pos] ? 1 : 0) - (held[neg] ? 1 : 0);
  // arrow up pushes the stick forward (nose down), arrow down pulls it back (nose up), like most flight games
  return { aileron: v('arrowleft', 'arrowright'), elevator: v('arrowup', 'arrowdown'), rudder: v('z', 'x') };
}
