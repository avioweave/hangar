# Spindle: plan (built in 0.10.0; kept as the record of what was planned)

Spindle (working name) is the hangar's planned second model: a generic high-wing single-engine trainer with fixed
tricycle landing gear. This page lists what it needs so it can be built in one go.

## Starting point

A high-wing trainer already exists in a sister project (the county simulator, `web/js/models/plane-v2.js`, with its
helpers `kit.js` and `prop-disc.js`, about 1,100 lines, all original code by the same author under the same
license). It already has: a lofted fuselage with flush windows, an airfoil wing with flaps and ailerons, elevator and
rudder on hinges, two cabin doors hinged at the front edge, a steerable nose wheel, nav, strobe, beacon, tail and
landing lights, and four levels of detail. Its paint uses the same five patterns and six color sets as Needle.

Copy only that original code, record the source file and commit in this folder's README, and leave the sister
project untouched. Remove anything that names or compares it to a real aircraft type, and give it its own numbers
where the comments say they follow a real type.

## Work list

1. `src/models/spindle/` with `spindle.js` exporting `buildSpindle(options)`, the same options and returned members
   as `buildNeedle` (`group` as a `THREE.LOD`, `update`, `view`, `setLevel`, `lodStats`, `setLivery`, `setColors`,
   `setPattern`, `setRegistration`, `anchors`, `lamps`, `groundY`).
2. Reuse Needle's pure modules instead of copying them: `livery.js` (palettes, patterns, the made-up tail number
   rule, color parsing) and `state.js` (`normState`, `stepMotion`, `flashOn`). Move them to `src/shared/` when the
   second model needs them, keeping the old paths re-exporting so the device demos' vendored copies keep working.
3. Three levels (high, medium, low) from its four: high = its hero level, medium = its mid level, low = its far level,
   with `lodStats()` counts strictly decreasing.
4. State: `controls` -1..1 to its elevator, aileron and rudder angles; `flaps` 0..1 to its flap degrees; `doors`
   `{ left, right }` to its two doors; lights from `lights` and `blink`; `rpm` to its propeller disc. It has no
   retractable gear, cowl flaps or trim tab yet: accept and ignore `gear` and `cowlOpen`, and add a small trim tab
   on the elevator so `trim` works on both airplanes.
5. Paint: move its paint onto the 1024 x 256 side-view texture layout (or document the difference), so the same
   livery object paints both models.
6. `MODELS.spindle = { name: 'Spindle', kind: 'airplane', description, build: buildSpindle }`; the demo's model
   picker rebuilds the scene when the choice changes, and the legend greys out keys a model ignores (gear, cowl).
7. Tests: unit tests for anything new and pure; the browser test runs its key and level-of-detail checks once per
   model.
