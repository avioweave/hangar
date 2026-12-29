// paint.js - Doily's paint declaration for the shared paint system (src/common/paint.js) and its hull patterns.
// The hull picture: u = the way round (0 at the front, -z, going clockwise seen from above), v = down the profile:
// 0 at the dome's edge, 0.5 at the rim, 1 at the underside emitter. Pure data and math, node tested.
import { PALETTES } from '../../common/paint.js';

export const HULL_PATTERNS = ['classic', 'band', 'petals', 'two-tone'];
export const RIM_PATTERNS = ['accent', 'matching', 'stripe'];
export const PETALS = 12;

/** The color key ('base' | 'primary' | 'accent') of the hull at (u, v). */
export function hullPaintAt(pattern, u, v) {
  const upper = v < 0.5;
  switch (pattern) {
    case 'band':        // a wide band round the top, accent edges; a thin accent ring round the emitter
      if (upper) return v > 0.17 && v < 0.33 ? 'primary' : (v > 0.15 && v < 0.35) ? 'accent' : 'base';
      return v > 0.9 && v < 0.93 ? 'accent' : 'base';
    case 'petals': {    // twelve scalloped petals round the dome (a doily's lace edge), dots at the tips
      if (!upper) return v > 0.9 && v < 0.93 ? 'accent' : 'base';
      const a = u * PETALS * 2 * Math.PI, edge = 0.27 + 0.07 * Math.cos(a), tipV = 0.36, du = ((u * PETALS + 0.5) % 1) - 0.5;
      if (v > 0.035 && v < edge) return 'primary';
      if (Math.hypot(du / PETALS * 2 * Math.PI * 4.6, (v - tipV) * 7.6) < 0.22) return 'accent';   // (about 0.22 m dots)
      return v < 0.035 ? 'accent' : 'base';
    }
    case 'two-tone':    // base on top, primary underneath, an accent line at the rim
      if (Math.abs(v - 0.5) < 0.03) return 'accent';
      return upper ? 'base' : 'primary';
    default:            // classic: base all over, a primary ring inboard of the rim, an accent ring at the dome
      if (upper) return v < 0.035 ? 'accent' : (v > 0.38 && v < 0.44) ? 'primary' : 'base';
      return v > 0.9 && v < 0.93 ? 'primary' : 'base';
  }
}
/** The rim band's color key for a rim pattern. */
export const rimKey = (second) => (second === 'matching' ? 'base' : second === 'stripe' ? 'primary' : 'accent');

export const DOILY_PRESETS = [
  // (the course art's trim: navy 0x2b3352 and orange-gold 0xf5a623, the pilot's suit colors)
  { name: 'Classic silver', pattern: 'classic', second: 'accent', colors: { base: 0xc3c8cf, primary: 0x2b3352, accent: 0xf5a623 }, finish: { base: 'metallic', primary: 'satin', accent: 'gloss' } },
  { name: 'Retro teal', pattern: 'band', second: 'stripe', colors: { base: 0x8fd3c9, primary: 0x2b3352, accent: 0xf5a623 }, finish: { base: 'satin', primary: 'gloss', accent: 'gloss' } },
  { name: 'Lace', pattern: 'petals', second: 'accent', colors: { base: 0xf4f1ea, primary: 0xd9c6e8, accent: 0xb06bd1 }, finish: { base: 'satin', primary: 'satin', accent: 'gloss' } },
  { name: 'Moonlight', pattern: 'two-tone', second: 'matching', colors: { base: 0xb9c3d6, primary: 0x2c3550, accent: 0xffd166 }, finish: { base: 'metallic', primary: 'metallic', accent: 'gloss' } },
  { name: 'AvioWeave', pattern: 'classic', second: 'stripe', colors: PALETTES[0] },
];

export const DOILY_PAINT = {
  roles: {
    base: ['hull', 'landing leg sleeves', 'ramp underside'],
    stripe: ['hull pattern', 'console trim', 'rim band (stripe)'],
    accent: ['hull accents', 'rim band (accent)', 'foot pad rims'],
  },
  patternLabel: 'Hull',
  patterns: HULL_PATTERNS,
  second: { label: 'Rim band', patterns: RIM_PATTERNS },
  presets: DOILY_PRESETS,
  registration: false,   // a made-up saucer wears no registration
};
