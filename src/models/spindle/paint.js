// paint.js - Spindle's paint declaration for the shared paint system (src/common/paint.js): the same side patterns and
// color sets as Needle (Needle's 1024 x 256 side-view layout, so one livery object paints both airplanes), a second
// pattern for the wings and tail, and named schemes. Generic only: no real maker's names, logos or schemes. Pure data.
import { PALETTES, SIDE_PATTERNS } from '../../common/paint.js';

export const SPINDLE_PATTERNS = SIDE_PATTERNS;   // avioweave, stripes, swoosh, two-tone, ribbon, chevron, checker-band, belly-band
/** Wings and tail: classic = stripe-color wingtips, elevator and rudder; tips = only the wingtips; plain = all base color. */
export const TRIM_PATTERNS = ['classic', 'tips', 'plain'];

export const SPINDLE_PRESETS = [
  { name: 'AvioWeave', pattern: 'avioweave', second: 'tips', colors: PALETTES[0] },
  { name: 'classic red and navy', pattern: 'stripes', second: 'classic', colors: PALETTES[2] },
  { name: 'trainer blue and gold', pattern: 'swoosh', second: 'tips', colors: PALETTES[4] },
  { name: 'plain white', pattern: 'stripes', second: 'plain', colors: { base: 0xf4f4f0, primary: 0xf4f4f0, accent: 0xf4f4f0 } },
  { name: 'Charcoal & Gold', pattern: 'stripes', second: 'tips', colors: PALETTES.find((p) => p.name === 'Charcoal & Gold'), finish: { primary: 'metallic', accent: 'metallic' } },
];

export const SPINDLE_PAINT = {
  roles: {
    base: ['fuselage', 'cowling', 'doors', 'wings', 'lift struts', 'stabilizer', 'fin', 'wheel fairings'],
    stripe: ['body pattern', 'wingtips', 'elevator and rudder (classic)', 'fin (swoosh)', 'spinner (swoosh, two-tone)'],
    accent: ['thin body stripe', 'pinstripes'],
  },
  patternLabel: 'Body',
  patterns: SPINDLE_PATTERNS,
  second: { label: 'Wings and tail', patterns: TRIM_PATTERNS },
  presets: SPINDLE_PRESETS,
  registration: true,
};

/** Which color each fixed-color part takes for a livery (normModelLivery output). */
export function trimColors({ pattern, second, colors }) {
  const p = colors.primary, b = colors.base;
  return {
    wingtips: second === 'plain' ? b : p,
    elevator: second === 'classic' ? p : b,
    rudder: second === 'classic' ? p : b,
    fin: pattern === 'swoosh' ? p : b,
    spinner: pattern === 'swoosh' || pattern === 'two-tone' ? p : pattern === 'avioweave' ? b : null,   // null = polished metal
    propTip: pattern === 'avioweave' ? 0xf4f4f0 : 0xffd640,
  };
}
