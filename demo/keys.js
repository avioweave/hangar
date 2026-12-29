// keys.js - the demo's keyboard: which key does what for each model, and the pure state changes behind them (unit
// tested in test/keys.test.mjs). Nothing here touches the page or three.js. The Needle names (BINDINGS, LEGEND,
// VIEWS, initialState(), press(s, key)) stay as they were; other models pass their id.
import { LIVERY_PATTERNS, LIVERY_PALETTES, WING_PATTERNS } from '../src/models/needle/livery.js';   // the pure part, so node can test this file

export const FLAP_NOTCHES = 3;          // flaps: up, 10, 20, 30 degrees
export const TRIM_STEP = 0.1;
export const AIM_STEP = 0.1;            // searchlight: a press moves the aim this far (of -1..1 pan, 0..1 tilt)
export const LOD_CHOICES = ['auto', 'high', 'medium', 'low', 'far', 'dot'];
// camera views on Shift+1 .. Shift+6 (the page knows where each one looks)
export const VIEWS_BY_MODEL = {
  needle: ['nose', 'tail', 'wing', 'cabin', 'quarter', 'top'],
  spindle: ['nose', 'tail', 'wing', 'cabin', 'quarter', 'top'],
  whorl: ['nose', 'tail', 'rotor', 'cabin', 'quarter', 'top'],
  bobbin: ['pilot', 'lines', 'canopy', 'motor', 'quarter', 'top'],
  tatting: ['pilot', 'cart', 'wing', 'engine', 'quarter', 'top'],
  skein: ['basket', 'burner', 'mouth', 'envelope', 'quarter', 'top'],
  darner: ['gondola', 'cabin', 'tail', 'engine', 'quarter', 'top'],
  doily: ['underside', 'console', 'rim', 'dome', 'quarter', 'top'],
};
export const VIEWS = VIEWS_BY_MODEL.needle;
export const MODEL_IDS = Object.keys(VIEWS_BY_MODEL);

// keys every model has: mode, paint, level of detail, camera
const COMMON = (model) => [
  { keys: ['m'], action: 'mode' },
  { keys: ['p'], action: 'pattern' },
  { keys: ['w'], action: 'wingPattern' },
  { keys: ['k'], action: 'palette:prev' },
  { keys: ['l'], action: 'palette:next' },
  { keys: ['y'], shift: false, action: 'preset:next' },
  { keys: ['y'], shift: true, action: 'preset:prev' },
  { keys: ['r'], action: 'registration' },
  { keys: ['v'], action: 'lod' },
  { keys: ['0'], shift: false, action: 'lodAuto' },
  { keys: ['s'], action: 'lineup' },
  { keys: ['n'], action: 'night' },
  { keys: ['o'], action: 'camera' },
  { keys: ['arrowleft'], shift: true, action: 'pan:left', repeat: true },
  { keys: ['arrowright'], shift: true, action: 'pan:right', repeat: true },
  { keys: ['arrowup'], shift: true, action: 'pan:up', repeat: true },
  { keys: ['arrowdown'], shift: true, action: 'pan:down', repeat: true },
  { keys: ['=', '+'], action: 'zoom:in', repeat: true },
  { keys: ['-', '_'], action: 'zoom:out', repeat: true },
  ...VIEWS_BY_MODEL[model].map((v, i) => ({ codes: [`Digit${i + 1}`], shift: true, action: `view:${v}` })),
];

/**
 * Key bindings per model. keys = KeyboardEvent.key values (lower case); shift: true = only with Shift, false = only
 * without, missing = either. code = KeyboardEvent.code (for Shift+digit, whose key is '!' or '@' on most keyboards).
 * repeat: the action repeats while the key is held (camera moves); hold: the state follows the key being down.
 */
export const BINDINGS_BY_MODEL = {
  needle: [
    { keys: [' '], action: 'engine' },
    { keys: ['g'], action: 'gear' },
    { keys: ['d'], action: 'doors' },
    { keys: ['c'], action: 'cowl' },
    { keys: ['f'], action: 'flaps' },
    { keys: ['arrowleft', 'arrowright'], shift: false, action: 'aileron', hold: true },
    { keys: ['arrowup', 'arrowdown'], shift: false, action: 'elevator', hold: true },
    { keys: ['z', 'x'], action: 'rudder', hold: true },
    { keys: ['[', ']', '{', '}'], action: 'trim' },
    { keys: ['t'], shift: false, action: 'trimCenter' },
    { keys: ['1'], shift: false, action: 'light:nav' },
    { keys: ['2', 'b'], shift: false, action: 'light:beacon' },
    { keys: ['3'], shift: false, action: 'light:strobe' },
    { keys: ['4'], shift: false, action: 'light:taxi' },
    { keys: ['5'], shift: false, action: 'light:landing' },
    { keys: ['6'], shift: false, action: 'light:panel' },
    { keys: ['7'], shift: false, action: 'avionicsBus1' },   // the two avionics bus switches (0.6.5)
    { codes: ['Digit7'], shift: true, action: 'avionicsBus2' },
    { keys: ['8'], action: 'pitotHeat' },
    { keys: ['9'], action: 'deIce' },
    { keys: ['h'], action: 'propHeat' },
    { keys: ['j'], action: 'jacks' },
    ...COMMON('needle'),
  ],
  // Spindle (0.10.0): the high-wing trainer: fixed gear (no G), cabin doors (D), no cowl flaps or ice protection
  spindle: [
    { keys: [' '], action: 'engine' },
    { keys: ['d'], action: 'doors' },
    { keys: ['f'], action: 'flaps' },
    { keys: ['arrowleft', 'arrowright'], shift: false, action: 'aileron', hold: true },
    { keys: ['arrowup', 'arrowdown'], shift: false, action: 'elevator', hold: true },
    { keys: ['z', 'x'], action: 'rudder', hold: true },
    { keys: ['[', ']', '{', '}'], action: 'trim' },
    { keys: ['t'], shift: false, action: 'trimCenter' },
    { keys: ['1'], shift: false, action: 'light:nav' },
    { keys: ['2', 'b'], shift: false, action: 'light:beacon' },
    { keys: ['3'], shift: false, action: 'light:strobe' },
    { keys: ['4'], shift: false, action: 'light:taxi' },
    { keys: ['5'], shift: false, action: 'light:landing' },
    { keys: ['6'], shift: false, action: 'light:panel' },
    ...COMMON('spindle'),
  ],
  whorl: [
    { keys: [' '], action: 'engine' },
    { keys: ['d'], shift: false, action: 'doors' },
    { keys: ['d'], shift: true, action: 'pilotDoors' },
    { keys: ['arrowleft', 'arrowright'], shift: false, action: 'aileron', hold: true },
    { keys: ['arrowup', 'arrowdown'], shift: false, action: 'elevator', hold: true },
    { keys: ['z', 'x'], action: 'rudder', hold: true },
    { keys: ['[', ']'], action: 'aim:pan', repeat: true },
    { keys: ['{', '}'], action: 'aim:tilt', repeat: true },
    { keys: ['t'], action: 'aimCenter' },
    { keys: ['1'], shift: false, action: 'light:nav' },
    { keys: ['2', 'b'], shift: false, action: 'light:beacon' },
    { keys: ['3'], shift: false, action: 'light:strobe' },
    { keys: ['4'], shift: false, action: 'light:searchlight' },
    { keys: ['5'], shift: false, action: 'light:landing' },
    { keys: ['6'], shift: false, action: 'light:panel' },
    { keys: ['7'], shift: false, action: 'avionicsBus1' },   // the two avionics bus switches (0.6.5)
    { codes: ['Digit7'], shift: true, action: 'avionicsBus2' },
    ...COMMON('whorl'),
  ],
  bobbin: [
    { keys: [' '], action: 'engine' },
    { keys: ['e'], action: 'paramotor' },
    { keys: ['g'], action: 'ground' },   // land / take off on foot (0.6.8)
    { keys: ['arrowleft'], shift: false, action: 'brakeLeft', hold: true },
    { keys: ['arrowright'], shift: false, action: 'brakeRight', hold: true },
    { keys: ['arrowdown'], shift: false, action: 'flare', hold: true },
    { keys: ['arrowup'], shift: false, action: 'speedbar', hold: true },
    { keys: ['1'], shift: false, action: 'light:nav' },
    { keys: ['3'], shift: false, action: 'light:strobe' },
    ...COMMON('bobbin'),
  ],
  tatting: [
    { keys: [' '], action: 'engine' },
    { keys: ['e'], action: 'variant' },   // trike -> hang glider -> cart (0.6.9)
    { keys: ['g'], action: 'ground' },
    { keys: ['arrowleft'], shift: false, action: 'barRoll', hold: true },
    { keys: ['arrowright'], shift: false, action: 'barRoll', hold: true },
    { keys: ['arrowup'], shift: false, action: 'barPush', hold: true },
    { keys: ['arrowdown'], shift: false, action: 'barPull', hold: true },
    { keys: ['z', 'x'], action: 'steer', hold: true },
    { keys: ['1'], shift: false, action: 'light:nav' },
    { keys: ['3'], shift: false, action: 'light:strobe' },
    ...COMMON('tatting'),
  ],
  skein: [
    { keys: [' '], action: 'burner', hold: true },     // the burner blasts while held (0.7.0)
    { keys: ['h'], action: 'pilotLight' },
    { keys: ['g'], action: 'ground' },                 // sightseeing autopilot: take off and cruise, or land
    { keys: ['arrowdown'], shift: false, action: 'vent', hold: true },   // the parachute vent spills heat: sink (0.8.2: Space or ↓ takes over from G)
    { keys: ['arrowleft', 'arrowright'], shift: false, action: 'turn', hold: true },
    { keys: ['c'], action: 'crew' },
    { keys: ['d'], action: 'pose' },
    { keys: ['b'], action: 'basketDoor' },             // (0.9.1) the optional door big passenger baskets have
    { keys: ['3'], shift: false, action: 'light:strobe' },
    { keys: ['6'], shift: false, action: 'light:panel' },
    ...COMMON('skein'),
  ],
  darner: [
    { keys: [' '], action: 'engine' },
    { keys: ['g'], action: 'ground' },                 // cruise: take off and fly a slow circle, or land
    { keys: ['i'], action: 'walk' },                   // walk inside the gondola (0.8.0): the arrows walk instead
    { keys: ['arrowleft', 'arrowright', 'arrowup', 'arrowdown'], shift: false, action: 'fly', hold: true },   // (walking: they walk and turn)
    { keys: ['z', 'x'], action: 'strafe', hold: true },
    { keys: ['e'], action: 'sit' },
    { keys: ['d'], action: 'door' },
    { keys: ['c'], action: 'crew' },
    { keys: ['[', ']'], action: 'vector', repeat: true },      // (0.9.2) swivel the ducted propellers (vectored thrust)
    { keys: ['h'], action: 'noseLines' },              // the ground crew's nose lines
    { keys: ['1'], shift: false, action: 'light:nav' },
    { keys: ['2', 'b'], shift: false, action: 'light:beacon' },
    { keys: ['3'], shift: false, action: 'light:strobe' },
    { keys: ['6'], shift: false, action: 'light:cabin' },
    ...COMMON('darner'),
  ],
  // Doily (0.9.0, made-up fun): hover and fly, legs, ramp, beam, the cow, crop circles, lights and glyphs, the cover
  // stories (cloak, cloak failure, entry heat, balloon disguise, a blurry photo), walking inside
  doily: [
    { keys: ['h'], action: 'hover' },                  // take off / land on the pad
    // (0.11.0) flying by the controls: ↑ ↓ pitch (fly ahead / back), ← → roll (slide and bank), Z X yaw (spin round),
    // PgUp PgDn (or . ,) up and down. Walking inside, the arrows walk and Z X step sideways instead.
    { keys: ['arrowleft', 'arrowright', 'arrowup', 'arrowdown'], shift: false, action: 'fly', hold: true },
    { keys: ['pageup', 'pagedown', '.', ','], action: 'climb', hold: true },
    { keys: ['[', ']'], action: 'trim' },              // anti-gravity trim
    { keys: ['t'], shift: false, action: 'trimCenter' },
    { keys: [' '], action: 'ringSpin' },
    { keys: ['g'], action: 'legs' },
    { keys: ['b'], action: 'beam' },
    { keys: ['c'], action: 'cow' },
    { keys: ['j'], action: 'cropComb' },                // (0.11.0) the crop comb lays the pattern (the beam no longer does); ⇧J: next pattern
    { keys: ['d'], action: 'ramp' },
    { keys: ['1', '2', '3', '4', '5', '6', '7', '9'], shift: false, action: 'lightPattern' },   // 1 nav lights, 2-7 the six signals, 9 off
    { keys: ['8'], action: 'glyphs' },
    { keys: ['q'], action: 'cloak' },                   // (0.12.0) ⇧Q: the cloak failing (one legend row)
    { keys: ['a'], action: 'entry' },
    { keys: ['u'], action: 'disguise' },
    { keys: ['f'], action: 'photo' },
    { keys: ['i'], shift: false, action: 'walk' },
    { keys: ['z', 'x'], action: 'strafe', hold: true },   // (outside: yaw, spin left / right)
    { keys: ['e'], shift: false, action: 'sit' },
    // (0.12.0) inside: ⇧I the cabin lights, ⇧E the engine room door, ⇧T the cabin radio (off, four stations, off)
    { keys: ['i', 'e', 't'], shift: true, action: 'cabin' },
    ...COMMON('doily'),
  ],
};
/** Tatting's variants in the order E steps through them (0.6.9). */
export const TATTING_VARIANTS = ['trike', 'hangglider', 'cart', 'ppc'];
export const VARIANT_LABELS = { trike: 'Trike', hangglider: 'Hang glider', cart: 'Cart only', ppc: 'Powered parachute' };
/** Tatting variants with a running engine (the trike and the powered parachute). */
export const POWERED_VARIANTS = ['trike', 'ppc'];
/** Doily's demo lists (0.9.0): crop-circle patterns (J) and glyph phrases (8), counted here so node can test the keys. */
export const CROP_COUNT = 4, PHRASE_COUNT = 6, LIGHT_MODE_COUNT = 7;
/** Doily's flight controls from the held keys (0.11.0): { pitch, roll, yaw, climb } -1..1 (pitch + = ahead). */
export function saucerControlsFrom(held = {}) {
  const v = (neg, pos) => (held[pos] ? 1 : 0) - (held[neg] ? 1 : 0);
  return { pitch: v('arrowdown', 'arrowup'), roll: v('arrowleft', 'arrowright'), yaw: v('z', 'x'), climb: (held.pageup || held['.'] ? 1 : 0) - (held.pagedown || held[','] ? 1 : 0) };
}
export const BINDINGS = BINDINGS_BY_MODEL.needle;

/**
 * The side panel's key list, in outlined groups (fieldset + legend), each row [keys, text, status, hint?]. status =
 * which state the row shows. `wide` groups take one row per line with the hint beside it; the others use two
 * columns. `open` = shown expanded at first (the rest can be opened by their heading). The 'look' group is the
 * Realistic / Show systems switch (key M).
 */
const LOOK = { id: 'look', title: 'Look', open: true, rows: [['M', 'Look', 'mode']], hint: 'Show systems: heaters glow and control surfaces move farther so you can see them.' };
// what Show systems does on each model (the Look group's hint)
export const LOOK_HINTS = {
  needle: LOOK.hint,
  spindle: 'Show systems: the control surfaces and trim tab move farther so you can see them.',
  whorl: 'Show systems: the rotor disc tilts twice as far and the searchlight shows its aim. Light helicopters have no rotor de-ice, so nothing glows.',
  bobbin: 'Show systems: each line group gets its own color so you can follow it from the canopy to the risers.',
  tatting: 'Show systems: the wing moves 1.5 times further on the control bar and the propeller\'s arc is ringed.',
  skein: 'Show systems: the envelope glows a little even with the burner off, so you can see where the heat goes.',
  darner: 'Show systems: the walk space shows inside the gondola: green where feet can go, orange boxes you bump into.',
  doily: 'Made-up fun: Doily is a pretend flying saucer for the bonus saucer courses. Show systems: the cabin\'s walk space (green floor, orange boxes).',
};
const VIEW_ROWS = [['V 0', 'Detail level', 'lod'], ['S', 'Side by side', 'lineup'], ['N', 'Day / dim', 'night'], ['O', 'Reset camera', 'camera'], ['⇧1-6', 'Views', 'view'], ['= −', 'Zoom', 'zoom'], ['⇧ arrows', 'Pan camera', 'pan']];
export const ICE_NOTE = 'Visible in Show systems; realistic look shows nothing, like a real plane.';
// side column order (0.6.7, Lewis): model (Look) -> paint (with the tail number) -> view and camera -> the model's
// systems, lights and controls; the level-of-detail table comes last
export const LEGEND_GROUPS = {
  needle: [
    LOOK,
    { id: 'paint', title: 'Paint', open: false, rows: [['P', 'Body paint', 'pattern'], ['W', 'Wing paint', 'wingPattern'], ['K L', 'Colors', 'palette'], ['Y', 'Scheme', 'preset'], ['R', 'Tail number', 'registration']] },
    { id: 'view', title: 'View and camera', open: false, rows: VIEW_ROWS },
    { id: 'engine', title: 'Engine', open: true, rows: [['Space', 'Engine', 'engine'], ['7 ⇧7', 'Avionics bus 1 · 2', 'avionicsBuses']] },
    { id: 'gear', title: 'Gear and doors', open: true, rows: [['G', 'Gear', 'gear'], ['D', 'Canopy', 'doors'], ['C', 'Cowl flaps', 'cowl'], ['J', 'Jacks', 'jacks']] },
    { id: 'controls', title: 'Flight controls', open: true, rows: [['← →', 'Ailerons', 'aileron'], ['↑ ↓', 'Elevator', 'elevator'], ['Z X', 'Rudder', 'rudder'], ['F ⇧F', 'Flaps', 'flaps'], ['[ ] T', 'Trim', 'trim']] },
    { id: 'ice', title: 'Ice protection', open: true, wide: true, note: ICE_NOTE, rows: [
      ['8', 'Pitot heat', 'pitotHeat', 'heats the airspeed probe'],
      ['H', 'Prop heat', 'propHeat', 'heats the propeller blades'],
      ['9', 'De-ice boots', 'deIce', 'inflates rubber boots on wings and tail'],
    ] },
    { id: 'lights', title: 'Lights', open: true, rows: [['1', 'Nav lights', 'light:nav'], ['3', 'Strobes', 'light:strobe'], ['2 B', 'Beacon', 'light:beacon'], ['5', 'Landing light', 'light:landing'], ['4', 'Taxi light', 'light:taxi'], ['6', 'Panel light', 'light:panel']] },
  ],
  spindle: [
    { ...LOOK, hint: 'Show systems: the control surfaces and trim tab move farther so you can see them.' },
    { id: 'paint', title: 'Paint', open: false, rows: [['P', 'Body paint', 'pattern'], ['W', 'Wings and tail', 'wingPattern'], ['K L', 'Colors', 'palette'], ['Y', 'Scheme', 'preset'], ['R', 'Tail number', 'registration']] },
    { id: 'view', title: 'View and camera', open: false, rows: VIEW_ROWS },
    { id: 'engine', title: 'Engine and doors', open: true, rows: [['Space', 'Engine', 'engine'], ['D', 'Cabin doors', 'doors']] },
    { id: 'controls', title: 'Flight controls', open: true, rows: [['← →', 'Ailerons', 'aileron'], ['↑ ↓', 'Elevator', 'elevator'], ['Z X', 'Rudder, nose wheel', 'rudder'], ['F ⇧F', 'Flaps', 'flaps'], ['[ ] T', 'Trim', 'trim']] },
    { id: 'lights', title: 'Lights', open: true, rows: [['1', 'Nav lights', 'light:nav'], ['3', 'Strobes', 'light:strobe'], ['2 B', 'Beacon', 'light:beacon'], ['5', 'Landing light', 'light:landing'], ['4', 'Taxi light', 'light:taxi'], ['6', 'Panel light', 'light:panel']] },
  ],
  whorl: [
    { ...LOOK, hint: 'Show systems: the rotor disc tilts twice as far and the searchlight shows its aim. Light helicopters have no rotor de-ice, so nothing glows.' },
    { id: 'paint', title: 'Paint', open: true, rows: [['P', 'Body paint', 'pattern'], ['W', 'Blade tips', 'wingPattern'], ['K L', 'Colors', 'palette'], ['Y', 'Scheme', 'preset'], ['R', 'Tail number', 'registration']] },
    { id: 'view', title: 'View and camera', open: false, rows: VIEW_ROWS },
    { id: 'engine', title: 'Engine', open: true, rows: [['Space', 'Engine, rotor', 'engine'], ['7 ⇧7', 'Avionics bus 1 · 2', 'avionicsBuses']] },
    { id: 'gear', title: 'Doors', open: true, rows: [['D', 'Cabin doors', 'doors'], ['⇧D', 'Pilot doors', 'pilotDoors']] },
    { id: 'controls', title: 'Flight controls', open: true, rows: [['← →', 'Cyclic roll', 'aileron'], ['↑ ↓', 'Cyclic pitch', 'elevator'], ['Z X', 'Pedals', 'rudder']] },
    { id: 'searchlight', title: 'Searchlight', open: true, rows: [['4', 'Searchlight', 'light:searchlight'], ['[ ]', 'Light: turn', 'aim:pan'], ['{ }', 'Light: tilt', 'aim:tilt'], ['T', 'Light: center', 'aimCenter']] },
    { id: 'lights', title: 'Lights', open: true, rows: [['1', 'Nav lights', 'light:nav'], ['3', 'Strobes', 'light:strobe'], ['2 B', 'Beacons', 'light:beacon'], ['5', 'Landing light', 'light:landing'], ['6', 'Cabin light', 'light:panel']] },
  ],
  bobbin: [
    { ...LOOK, hint: 'Show systems: each line group gets its own color so you can follow it from the canopy to the risers.' },
    { id: 'paint', title: 'Paint', open: true, rows: [['P', 'Canopy paint', 'pattern'], ['W', 'Underside', 'wingPattern'], ['K L', 'Colors', 'palette'], ['Y', 'Scheme', 'preset'], ['R', 'Tail number', 'registration']] },
    { id: 'view', title: 'View and camera', open: false, rows: VIEW_ROWS },
    { id: 'engine', title: 'Engine', open: true, rows: [['Space', 'Engine', 'engine'], ['E', 'Paramotor', 'paramotor']] },
    { id: 'controls', title: 'Flight controls', open: true, rows: [['G', 'Take off / land', 'ground'], ['←', 'Left brake', 'brakeLeft'], ['→', 'Right brake', 'brakeRight'], ['↓', 'Both brakes', 'flare'], ['↑', 'Speed bar', 'speedbar']] },
    { id: 'lights', title: 'Lights', open: true, rows: [['1', 'Nav lights', 'light:nav'], ['3', 'Strobe', 'light:strobe']] },
  ],
  tatting: [
    { ...LOOK, hint: 'Show systems: the wing moves 1.5 times further on the control bar and the propeller\'s arc is ringed.' },
    { id: 'paint', title: 'Paint', open: true, rows: [['P', 'Sail paint', 'pattern'], ['W', 'Underside', 'wingPattern'], ['K L', 'Colors', 'palette'], ['Y', 'Scheme', 'preset'], ['R', 'Tail number', 'registration']] },
    { id: 'view', title: 'View and camera', open: false, rows: VIEW_ROWS },
    { id: 'engine', title: 'Engine and type', open: true, rows: [['Space', 'Engine', 'engine'], ['E', 'Trike / hang glider / cart', 'variant']] },
    { id: 'controls', title: 'Control bar and feet', open: true, rows: [['G', 'Take off / land', 'ground'], ['← →', 'Roll (bar the other way)', 'barRoll'], ['↑', 'Push out: climb', 'barPush'], ['↓', 'Pull in: dive', 'barPull'], ['Z X', 'Steer nose wheel', 'steer']] },
    { id: 'lights', title: 'Lights', open: true, rows: [['1', 'Wingtip lights', 'light:nav'], ['3', 'Strobe', 'light:strobe']] },
  ],
  skein: [
    { ...LOOK, hint: 'Show systems: the envelope glows a little even with the burner off, so you can see where the heat goes.' },
    { id: 'paint', title: 'Paint', open: true, rows: [['P', 'Envelope paint', 'pattern'], ['W', 'Crown', 'wingPattern'], ['K L', 'Colors', 'palette'], ['Y', 'Scheme', 'preset'], ['R', 'Registration', 'registration']] },
    { id: 'view', title: 'View and camera', open: false, rows: VIEW_ROWS },
    { id: 'engine', title: 'Burner and flight', open: true, rows: [['Space', 'Burner: climb', 'burner'], ['↓', 'Vent: sink', 'vent'], ['G', 'Autopilot', 'ground'], ['H', 'Pilot light', 'pilotLight'], ['← →', 'Turning vents', 'turn']] },
    { id: 'crew', title: 'Basket', open: true, rows: [['C', 'Passengers', 'crew'], ['D', 'Standing / seated', 'pose'], ['B', 'Basket door', 'basketDoor']] },
    { id: 'lights', title: 'Lights', open: true, rows: [['3', 'Strobe', 'light:strobe'], ['6', 'Instrument light', 'light:panel']] },
  ],
  darner: [
    { ...LOOK, hint: 'Show systems: the walk space shows inside the gondola: green where feet can go, orange boxes you bump into.' },
    { id: 'paint', title: 'Paint', open: true, rows: [['P', 'Envelope paint', 'pattern'], ['W', 'Fins', 'wingPattern'], ['K L', 'Colors', 'palette'], ['Y', 'Scheme', 'preset'], ['R', 'Registration', 'registration']] },
    { id: 'view', title: 'View and camera', open: false, rows: VIEW_ROWS },
    { id: 'engine', title: 'Engines and flight', open: true, rows: [['Space', 'Engines', 'engine'], ['G', 'Take off / land', 'ground'], ['← → ↑ ↓', 'Rudders, elevators', 'fly'], ['[ ]', 'Swivel props', 'vector'], ['H', 'Nose lines', 'noseLines']] },
    { id: 'walk', title: 'Walk inside', open: true, rows: [['I', 'Walk inside', 'walk'], ['↑ ↓ ← →', 'Walk, turn', 'walkMove'], ['Z X', 'Step sideways', 'strafe'], ['E', 'Sit / stand', 'sit'], ['D', 'Door', 'door'], ['C', 'Passengers', 'crew']] },
    { id: 'lights', title: 'Lights', open: true, rows: [['1', 'Nav lights', 'light:nav'], ['2 B', 'Beacons', 'light:beacon'], ['3', 'Strobes', 'light:strobe'], ['6', 'Cabin light', 'light:cabin']] },
  ],
  doily: [
    { ...LOOK, hint: 'Made-up fun: Doily is a pretend flying saucer for the bonus saucer courses. Show systems: the cabin\'s walk space (green floor, orange boxes).' },
    { id: 'paint', title: 'Paint', open: false, rows: [['P', 'Hull paint', 'pattern'], ['W', 'Rim band', 'wingPattern'], ['K L', 'Colors', 'palette'], ['Y', 'Scheme', 'preset'], ['R', 'Registration', 'registration']] },
    { id: 'view', title: 'View and camera', open: false, rows: VIEW_ROWS },
    { id: 'flight', title: 'Flight', open: true, rows: [['H', 'Hover / land', 'hover'], ['↑ ↓ ← →', 'Pitch, roll (banks)', 'fly'], ['Z X', 'Yaw: spin round', 'strafe'], ['PgUp PgDn', 'Up / down (. ,)', 'climb'], ['[ ] T', 'Anti-grav trim', 'trim'], ['Space', 'Ring spin', 'ringSpin'], ['G', 'Landing legs', 'legs']] },
    { id: 'beam', title: 'Beam and boarding', open: true, rows: [['B', 'Tractor beam', 'beam'], ['C', 'Cow', 'cow'], ['J ⇧J', 'Crop comb · pattern', 'cropComb'], ['D', 'Ramp', 'ramp']] },
    { id: 'lights', title: 'Lights and glyphs', open: true, rows: [['1 2-7 9', 'Nav · signals · off', 'lightPattern'], ['8', 'Glyph text', 'glyphs']] },
    { id: 'cover', title: 'Cover stories', open: false, rows: [['Q ⇧Q', 'Cloak · failing', 'cloak'], ['A', 'Entry heat', 'entry'], ['U', 'Balloon disguise', 'disguise'], ['F', 'Blurry photo', 'photo']] },
    { id: 'walk', title: 'Walk inside', open: false, note: 'Walking, the arrows walk and turn and Z X step sideways.', rows: [['I', 'Walk inside', 'walk'], ['E', 'Sit / stand', 'sit'], ['⇧I ⇧E ⇧T', 'Lights · engine door · radio', 'cabin']] },
  ],
};
/** Every row of a model's key list, flat (the groups in order). */
export const LEGENDS = Object.fromEntries(Object.entries(LEGEND_GROUPS).map(([id, gs]) => [id, gs.flatMap((g) => g.rows)]));
/** The Look switch's labels (the API values stay 'sim' and 'demo'). */
export const LOOK_LABELS = { sim: 'Realistic', demo: 'Show systems' };
export const LEGEND = LEGENDS.needle;

/** The binding for a key press, or null. key = KeyboardEvent.key, code = KeyboardEvent.code. */
export function bindingFor(key, shift = false, code = '', model = 'needle') {
  const k = String(key || '').toLowerCase(), list = BINDINGS_BY_MODEL[model] || BINDINGS;
  return list.find((b) => (b.codes ? b.codes.includes(code) : b.keys.includes(k)) && (b.shift === undefined || b.shift === !!shift)) || null;
}
/** The action for a key press, or null. */
export const actionFor = (key, shift = false, code = '', model = 'needle') => bindingFor(key, shift, code, model)?.action ?? null;

export function initialState(model = 'needle') {
  const common = { model, mode: 'sim', pattern: 0, wingPattern: 0, palette: 0, preset: -1, lod: 'auto', lineup: false, night: true, held: {} };
  if (model === 'whorl') {
    return { ...common, engine: false, doors: false, pilotDoors: false, aimPan: 0, aimTilt: 0.35,
      lights: { nav: true, beacon: true, strobe: false, searchlight: false, landing: false, panel: false }, avionics: false, avionicsBus1: false, avionicsBus2: false };
  }
  if (model === 'bobbin') return { ...common, engine: false, paramotor: true, ground: false, pilot: true, lights: { nav: false, strobe: true } };
  if (model === 'skein') return { ...common, ground: true, pilot: true, pilotLight: true, crew: 2, pose: 'standing', basketDoor: false, lights: { strobe: false, panel: false } };
  if (model === 'darner') return { ...common, engine: false, ground: true, auto: false, walk: false, door: false, crew: 2, pilot: true, vector: null, noseLines: true, lights: { nav: true, beacon: true, strobe: false, cabin: false } };
  if (model === 'tatting') return { ...common, engine: false, variant: 0, ground: true, pilot: true, lights: { nav: false, strobe: true } };   // parked on its wheels
  if (model === 'spindle') return { ...common, engine: false, doors: false, flapNotch: 0, trim: 0, lights: { nav: true, beacon: true, strobe: false, taxi: false, landing: false, panel: false } };
  if (model === 'doily') return { ...common, hover: false, legs: true, ramp: false, beam: false, cow: false, crop: 0, comb: false, trim: 0, ringSpin: true, lightPattern: 0, glyphPhrase: 0, cloak: false, cloakFailure: false, entry: false, disguise: false, walk: false, pilot: true, alien: true, crew: 0, lights: {} };
  return {
    ...common, engine: false, gearDown: true, doors: false, cowl: false, flapNotch: 0, trim: 0,
    lights: { nav: true, beacon: true, strobe: false, taxi: false, landing: false, panel: false },
    avionics: false, avionicsBus1: false, avionicsBus2: false, pitotHeat: false, deIce: false, propHeat: false, jacks: true,
  };
}

const r1 = (x) => Math.round(x * 10) / 10, r2 = (x) => Math.round(x * 100) / 100;
// how many of each list the model has (Needle's counts unless the page says otherwise)
const NEEDLE_COUNTS = { patterns: LIVERY_PATTERNS.length, second: WING_PATTERNS.length, palettes: LIVERY_PALETTES.length, presets: 3 };

/**
 * The state after pressing a key. Returns a new object; unknown keys (and page-only actions) change nothing.
 * counts = { patterns, second, palettes, presets } for the model shown (defaults: Needle's).
 */
export function press(s, key, shift = false, code = '', counts = {}) {
  const model = s.model || 'needle', C = { ...NEEDLE_COUNTS, ...counts };
  const k = String(key || '').toLowerCase(), a = actionFor(k, shift, code, model);
  const n = { ...s, lights: { ...s.lights }, held: { ...s.held } };
  if (!a) return n;
  if (a.startsWith('light:')) { const l = a.slice(6); n.lights[l] = !n.lights[l]; return n; }
  switch (a) {
    case 'engine': n.engine = !n.engine; break;
    case 'gear': n.gearDown = !n.gearDown; break;
    case 'doors': n.doors = !n.doors; break;
    case 'pilotDoors': n.pilotDoors = !n.pilotDoors; break;
    case 'cowl': n.cowl = !n.cowl; break;
    case 'paramotor': n.paramotor = !n.paramotor; if (!n.paramotor) n.engine = false; break;
    case 'ground': n.ground = !n.ground; if (model === 'skein' || model === 'darner') n.auto = true; if (model === 'darner') { n.vector = null; if (!n.ground) n.engine = true; } break;   // (the balloon: the sightseeing autopilot takes over)
    case 'pilotLight': n.pilotLight = !n.pilotLight; break;
    case 'crew': n.crew = ((n.crew ?? 0) + 1) % (model === 'darner' ? 7 : 4); break;
    case 'vector': n.vector = Math.max(-30, Math.min(90, (n.vector ?? 0) + (k === ']' ? 15 : -15))); break;
    case 'noseLines': n.noseLines = n.noseLines === false; break;
    case 'walk': n.walk = !n.walk; n.held = {}; break;   // (0.8.0) the arrows walk while this is on
    case 'door': n.door = !n.door; break;
    // Doily (0.9.0)
    case 'hover': n.hover = !n.hover; if (n.hover) n.ramp = false; break;
    case 'legs': n.legs = !n.legs; break;
    case 'ramp': n.ramp = !n.ramp; break;
    case 'beam': n.beam = !n.beam; break;
    case 'cow': n.cow = !n.cow; break;
    case 'crop': n.crop = ((n.crop ?? 0) + 1) % CROP_COUNT; break;
    case 'cropComb': if (shift) n.crop = ((n.crop ?? 0) + 1) % CROP_COUNT; else n.comb = !n.comb; break;
    case 'ringSpin': n.ringSpin = !n.ringSpin; break;
    case 'lightPattern': n.lightPattern = Math.min(LIGHT_MODE_COUNT, Number(k) - 1); break;   // 0 nav lights, 1..6 the signal patterns, 9: off (7)
    case 'glyphs': n.glyphPhrase = ((n.glyphPhrase ?? 0) + 1) % PHRASE_COUNT; break;
    case 'cloak': if (shift && model === 'doily') { n.cloakFailure = !n.cloakFailure; if (n.cloakFailure) n.cloak = true; } else { n.cloak = !n.cloak; if (!n.cloak) n.cloakFailure = false; } break;
    case 'cabin': if (k === 'i') n.cabinLights = n.cabinLights === false; else if (k === 'e') n.engineDoor = !n.engineDoor; else n.radioStep = (n.radioStep || 0) + 1; break;   // (0.12.0) Doily's inside
    case 'cloakFailure': n.cloakFailure = !n.cloakFailure; if (n.cloakFailure) n.cloak = true; break;
    case 'entry': n.entry = !n.entry; break;
    case 'disguise': n.disguise = !n.disguise; break;
    case 'pose': n.pose = n.pose === 'seated' ? 'standing' : 'seated'; break;
    case 'basketDoor': n.basketDoor = !n.basketDoor; break;
    case 'variant': n.variant = ((n.variant || 0) + 1) % TATTING_VARIANTS.length; if (!POWERED_VARIANTS.includes(TATTING_VARIANTS[n.variant])) n.engine = false; break;
    case 'flaps': n.flapNotch = Math.max(0, Math.min(FLAP_NOTCHES, n.flapNotch + (shift ? -1 : 1))); break;
    case 'aileron': case 'elevator': case 'rudder': case 'brakeLeft': case 'brakeRight': case 'flare': case 'speedbar': case 'barRoll': case 'barPush': case 'barPull': case 'steer': case 'burner': case 'vent': case 'turn': case 'fly': case 'strafe': case 'climb': n.held[k] = true; break;
    case 'trim': n.trim = Math.max(-1, Math.min(1, r1(n.trim + (k === ']' || k === '}' ? TRIM_STEP : -TRIM_STEP)))); break;
    case 'trimCenter': n.trim = 0; break;
    case 'aim:pan': n.aimPan = Math.max(-1, Math.min(1, r2(n.aimPan + (k === ']' ? AIM_STEP : -AIM_STEP)))); break;
    case 'aim:tilt': n.aimTilt = Math.max(0, Math.min(1, r2(n.aimTilt + (k === '}' ? AIM_STEP : -AIM_STEP)))); break;
    case 'aimCenter': n.aimPan = 0; n.aimTilt = 0.35; break;
    case 'avionicsBus1': case 'avionicsBus2':
    case 'avionics': case 'pitotHeat': case 'deIce': case 'propHeat': case 'night': case 'jacks': case 'lineup': n[a] = !n[a]; break;
    case 'mode': n.mode = n.mode === 'demo' ? 'sim' : 'demo'; break;
    case 'pattern': n.pattern = (n.pattern + 1) % C.patterns; n.preset = -1; break;
    case 'wingPattern': n.wingPattern = (n.wingPattern + 1) % C.second; n.preset = -1; break;
    // K / L: previous / next color set, colors only (the pattern stays: the page keeps a scheme's pattern as the
    // current pattern when a color key leaves it). Y / Shift+Y: next / previous named scheme (pattern and colors).
    case 'palette:next': case 'palette:prev': {
      const d = a === 'palette:next' ? 1 : -1;
      n.palette = ((n.preset >= 0 && C.presetPalette != null ? C.presetPalette(n.preset) ?? n.palette : n.palette) + d + C.palettes) % C.palettes;
      n.preset = -1; break;
    }
    case 'preset:next': n.preset = (n.preset + 1) % C.presets; break;
    case 'preset:prev': n.preset = ((n.preset < 0 ? 0 : n.preset) - 1 + C.presets) % C.presets; break;
    case 'lod': n.lod = LOD_CHOICES[(LOD_CHOICES.indexOf(n.lod) + 1) % LOD_CHOICES.length]; break;
    case 'lodAuto': n.lod = 'auto'; break;
    default: break;   // registration, camera views, pan and zoom are handled by the page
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

/** Paraglider controls from the held keys: brakes 0..1 each side (down arrow = both) and the speed bar 0..1. */
export function wingControlsFrom(held = {}) {
  const both = held.arrowdown ? 1 : 0;
  return { brakes: { left: Math.max(both, held.arrowleft ? 1 : 0), right: Math.max(both, held.arrowright ? 1 : 0) }, speedbar: held.arrowup ? 1 : 0 };
}

/** Weight-shift controls from the held keys (0.6.9): the bar's pitch (up = push out, +1) and roll (right = +1), the
 * feet's steering (Z left, X right). */
export function barControlsFrom(held = {}) {
  const v = (neg, pos) => (held[pos] ? 1 : 0) - (held[neg] ? 1 : 0);
  return { bar: { pitch: v('arrowdown', 'arrowup'), roll: v('arrowleft', 'arrowright') }, steer: v('z', 'x') };
}

/** Balloon controls from the held keys (0.7.0): burner (Space), parachute vent (down), turning vents (left / right).
 * (0.8.2) Space or down while the G autopilot flies hands back manual control (state.js pilotBalloon). */
export function balloonControlsFrom(held = {}) {
  return { burner: held[' '] ? 1 : 0, vent: held.arrowdown ? 1 : 0, turn: (held.arrowright ? 1 : 0) - (held.arrowleft ? 1 : 0) };
}

/** Blimp controls from the held keys (0.8.0): rudders (left / right) and elevators (up = nose down, like a stick). */
export function blimpControlsFrom(held = {}) {
  return { rudder: (held.arrowright ? 1 : 0) - (held.arrowleft ? 1 : 0), elevator: (held.arrowdown ? 1 : 0) - (held.arrowup ? 1 : 0) };
}
/** Walking from the held keys (0.8.0): up / down walk, left / right turn, Z / X step sideways. */
export function walkInputFrom(held = {}) {
  return { forward: (held.arrowup ? 1 : 0) - (held.arrowdown ? 1 : 0), turn: (held.arrowright ? 1 : 0) - (held.arrowleft ? 1 : 0), strafe: (held.x ? 1 : 0) - (held.z ? 1 : 0) };
}
