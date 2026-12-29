// lights.js - Doily's rim light patterns as a table (made-up fun): what each pattern looks like and what it means,
// so the saucer-lights course can teach and quiz from the SAME data the model draws. Pure math, node tested.
//
//   lightFrame('chase', t, 16) -> [{ color: 0x39d0ff, level: 0..1 }, ...]   one entry per rim pod, pod 0 at the front
//   (-z), going round clockwise seen from above (toward +x first).

/** The patterns, in the demo's key order (1-6). colors: the pattern's own colors (hex). */
export const LIGHT_PATTERNS = Object.freeze([
  { id: 'chase', name: 'Chase', colors: [0x39d0ff], meaning: 'Cruising. One bright light runs round the rim with a short tail, about a turn every two seconds.' },
  { id: 'pulse', name: 'Pulse', colors: [0x9b7bff], meaning: 'Hovering, thinking it over. Every light breathes together, slowly, about every 2.4 seconds.' },
  { id: 'all-on', name: 'All on', colors: [0xfff4dc], meaning: 'Landing. Every light steady warm white, so the pad crew can see the whole rim.' },
  { id: 'greeting', name: 'Greeting', colors: [0xff5a5a, 0xffc93c, 0x5cff8a, 0x39d0ff, 0x9b7bff], meaning: 'Hello! A rainbow turns slowly round the rim, and every 3 seconds all the lights wink together.' },
  { id: 'peace', name: 'We come in peace', colors: [0x5cff8a, 0xffffff], meaning: 'Friendly intentions. Soft green on one half and white on the other trade places slowly, like a wave of the hand.' },
  { id: 'distress', name: 'Distress', colors: [0xffa020], meaning: 'Help, please. Every light flashes amber together: three short, three long, three short, then a pause.' },
]);
export const LIGHT_PATTERN_IDS = LIGHT_PATTERNS.map((p) => p.id);
/**
 * 0.11.0: navigation lights, the rim's everyday mode (the default in Sim): the pods turn with the rim band, and the pod
 * passing through the pilot's LEFT (-x; the pilot faces -z) glows red until the next pod reaches that spot, the one on
 * the right (+x) green, the one at the back (+z) white, the way airplanes show which way they point. Kept apart from
 * the six signal patterns (LIGHT_PATTERNS), which the light-signals course quizzes.
 */
export const NAV_LIGHTS = Object.freeze({ id: 'nav', name: 'Navigation lights', colors: [0xff2a1f, 0x22ff5a, 0xfff6e8], left: 0xff2a1f, right: 0x22ff5a, aft: 0xfff6e8,
  meaning: 'Everyday flying. The pod passing the pilot\'s left glows red, the one on the right green and the one at the back white, so others can tell which way it points.' });
/** Every rim mode the model draws: navigation lights first, then the six signal patterns. */
export const LIGHT_MODES = Object.freeze([NAV_LIGHTS, ...LIGHT_PATTERNS]);
export const LIGHT_MODE_IDS = LIGHT_MODES.map((p) => p.id);
export const lightPattern = (id) => LIGHT_MODES.find((p) => p.id === id) || null;
/** Where a pod is (radians from -z, clockwise seen from above) with the rim band turned by `ring` (stepDoily's ring). */
export const podAzimuth = (i, n = 16, ring = 0) => ((((i / n) * Math.PI * 2 + ring) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
/** Which pod (index) is nearest an azimuth: the one 'in' that sector. */
export function podAt(az, n = 16, ring = 0) {
  let best = 0, bd = Infinity;
  for (let i = 0; i < n; i++) { const d = Math.abs(((podAzimuth(i, n, ring) - az + Math.PI * 3) % (Math.PI * 2)) - Math.PI); if (d < bd) { bd = d; best = i; } }
  return best;
}
/** The distress timing: [on seconds, off seconds] for each flash, then the pause (the saucer's SOS). */
export const DISTRESS = { short: [0.2, 0.2], long: [0.6, 0.2], pause: 1.4 };
export const DISTRESS_PERIOD = 3 * (DISTRESS.short[0] + DISTRESS.short[1]) * 2 + 3 * (DISTRESS.long[0] + DISTRESS.long[1]) + DISTRESS.pause;

function hsl(h, s, l) {
  h = ((h % 1) + 1) % 1;
  const a = s * Math.min(l, 1 - l), f = (n) => { const k = (n + h * 12) % 12; return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
  return (Math.round(f(0) * 255) << 16) | (Math.round(f(8) * 255) << 8) | Math.round(f(4) * 255);
}
/** Is the distress flash on at time t (s)? */
export function distressOn(t) {
  let x = ((t % DISTRESS_PERIOD) + DISTRESS_PERIOD) % DISTRESS_PERIOD;
  for (const [on, off] of [...Array(3).fill(DISTRESS.short), ...Array(3).fill(DISTRESS.long), ...Array(3).fill(DISTRESS.short)]) {
    if (x < on) return true;
    x -= on; if (x < off) return false; x -= off;
  }
  return false;
}

/**
 * The rim at time t (s): one { color, level } per pod (n pods). Unknown ids and 'off' give all dark. `colors`
 * (optional) replaces the pattern's own colors (an app's color scheme). `ring` (radians, the rim band's turn) is where
 * the band is, for 'nav' (the colors stay on the sides while the pods turn through them).
 */
export function lightFrame(id, t = 0, n = 16, colors = null, { ring = 0 } = {}) {
  const p = lightPattern(id), out = [];
  if (p && p.id === 'nav') {
    const c = colors && colors.length >= 2 ? colors : p.colors, left = podAt(Math.PI * 1.5, n, ring), right = podAt(Math.PI / 2, n, ring), aft = podAt(Math.PI, n, ring);
    for (let i = 0; i < n; i++) out.push(i === left ? { color: c[0], level: 1 } : i === right ? { color: c[1], level: 1 } : i === aft ? { color: c[2] ?? 0xfff6e8, level: 0.7 } : { color: 0x000000, level: 0 });
    return out;
  }
  const col = (k) => (colors && colors.length ? colors[k % colors.length] : p.colors[k % p.colors.length]);
  for (let i = 0; i < n; i++) {
    if (!p) { out.push({ color: 0x000000, level: 0 }); continue; }
    let color = col(0), level = 0;
    switch (p.id) {
      case 'chase': {                 // a head moving 8 pods a second, a tail of 4
        const head = (t * 8) % n, d = (((head - i) % n) + n) % n;
        level = Math.max(0, 1 - d / 4); break;
      }
      case 'pulse': level = 0.25 + 0.75 * (0.5 - 0.5 * Math.cos((2 * Math.PI * t) / 2.4)); break;
      case 'all-on': level = 1; break;
      case 'greeting': {
        color = colors && colors.length ? col(Math.floor(((i / n + t * 0.25) % 1) * colors.length)) : hsl(i / n + t * 0.25, 0.9, 0.6);
        level = (t % 3) < 0.28 ? 0.15 : 1; break;
      }
      case 'peace': {
        const a = 0.5 - 0.5 * Math.cos((2 * Math.PI * t) / 4), left = i >= n / 2;
        color = left ? col(0) : col(1); level = 0.2 + 0.8 * (left ? a : 1 - a); break;
      }
      case 'distress': level = distressOn(t) ? 1 : 0.06; break;
      default: break;
    }
    out.push({ color, level: Math.min(1, Math.max(0, level)) });
  }
  return out;
}
