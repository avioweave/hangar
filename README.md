# AvioWeave Hangar

![AvioWeave Hangar](docs/social-preview-640.jpg)

AvioWeave Hangar. Part of the AvioWeave family of browser-based flight simulator projects. AvioWeave is a collection
of open-source libraries that connects physical flight simulator hardware to web browsers, enabling cross-platform
cockpit integration without manufacturer-specific desktop software. The hangar holds AvioWeave's own 3D vehicle
models: free to drop into your own three.js games and demos.

**See the family together:** [AvioWeave Sim](https://github.com/lewismoten/avioweave-sim) is a browser sim where you drive and fly a real county (Warren County, Virginia). Live demo: https://lewismoten.github.io/avioweave-sim/

> **Working name.** "AvioWeave Hangar" and the model names below are working names until they are confirmed. The
> package name and the code may change with them.

**Live demo:** https://lewismoten.github.io/avioweave-hangar/ (any browser with WebGL; everything runs from the
keyboard)

Plain JavaScript modules, no build step. [three.js](https://threejs.org/) is the only thing it needs (a peer
dependency: you bring your own copy).

## The models

| Id | Name (working name) | What it is | Status |
| --- | --- | --- | --- |
| `needle` | **Needle** | A generic low-wing single-engine trainer with retractable tricycle landing gear, a one-piece bubble canopy that slides back over a two-seat side-by-side cockpit, wheel fairings, flaps, ailerons, elevator with a trim tab, rudder, cowl flaps, a nose bowl that curves into an ogive spinner with two air intakes set into it, wheel wells with doors, a sculpted two-blade propeller, every outside light, a lit cabin with seats, pitot heat, inflating de-ice boots and propeller heat. Realistic and Show systems looks. Five stages of detail: high, medium and low built, then a far silhouette and a dot; they switch at 25, 70, 200 and 800 m. | Ready (0.6.1) |
| `spindle` | **Spindle** | A generic four-seat high-wing trainer: a wing over the cabin (NACA 2412, 11.0 m span, about 16.2 m²) braced by a streamlined lift strut and a jury strut each side, fixed tricycle landing gear (spring-steel main legs, a steerable nose wheel on an oleo, wheel fairings), a cabin door on each side hinged at its front edge with a window in it, windshield and rear windows cut flush from one lofted skin, slotted flaps, ailerons, elevator with a trim tab, rudder, a two-blade propeller that blurs into a disc, real lens units for every outside light (nav, strobes, beacon, tail, landing and taxi in the left wing), seats and a lit panel inside, and seat anchors for your own characters. Wears the same body patterns and color sets as Needle. Realistic and Show systems looks. Five stages of detail: high, medium and low built, then a far silhouette and a dot; they switch at 25, 70, 200 and 800 m. | Ready (0.10.0) |
| `whorl` | **Whorl** | A generic light single-engine helicopter: a three-blade main rotor and a two-blade tail rotor that turn at the rate you ask (`rotor`), blades that droop at rest and cone up at speed, a disc you tilt with the cyclic, skids, a cabin with hinged pilot doors and sliding cabin doors, seats and a panel inside, nav lights, two beacons, strobes, a landing light and a steerable searchlight that lights a spot on the ground. Rescue, medical, police, news and Charcoal & Gold paint schemes (generic). Realistic and Show systems looks. Five stages of detail: high, medium and low built, then a far silhouette and a dot; they switch at 25, 70, 200 and 800 m. | Ready (0.4.0) |
| `bobbin` | **Bobbin** | A generic paraglider: an arched ram-air canopy with 48 cells (puffed between the ribs, open cell mouths at the front), suspension lines cascading in A, B, C and D rows down to four risers, brake lines to the pilot's hands, a speed bar, a pilot seated in a harness (a pod harness in free flight) and an optional paramotor: back-mounted engine, fuel tank, two-blade propeller and a round cage with a net. Brakes bend the trailing edge and bank the glider; the speed bar shortens the front risers. Canopy patterns: alternating cells, colored tips, sunburst, chevrons and more. Realistic and Show systems looks. Five stages of detail: high, medium and low built, then a far silhouette and a dot; they switch at 40, 110, 260 and 900 m. | Ready (0.5.0) |
| `tatting` | **Tatting** | A generic weight-shift ultralight: a one-seat three-wheel trike (foot-steered nose wheel, mast, front strut, seat, tank, a two-cylinder pusher engine with a 1.64 m propeller) hung under a stiff triangular flexwing (9.6 m span, 15.6 m², 127-degree nose) flown with a control bar. Three more variants: the same wing as a hang glider with a prone pilot who launches and lands on foot, the cart alone, and a powered parachute (the cart under a rectangular ram-air canopy, foot steering bars, caged propeller). An optional propeller cage on the trike. A seated or prone pilot (optional), one white strobe, wingtip LEDs. Five stages of detail: high, medium and low built, then a far silhouette and a dot; they switch at 40, 110, 260 and 900 m. | Ready (0.6.9) |
| `skein` | **Skein** | A generic hot-air balloon of about 2,550 m³ (90,000 cubic feet; 19.8 m tall, 16.6 m across): sixteen gores of satin rip-stop nylon with vertical and horizontal load tapes, a crown with a parachute vent that drops open when pulled, two turning vents with flaps, a dark fire-resistant skirt, cables to a stainless double burner (coils, blast valves, gauges, flames and blue pilot lights) fed by hoses from four padded 20 US gallon propane cylinders, a woven basket on skids with toe holes, a suede padded rim, rope handles and an optional door, a pilot and up to three passengers (standing or seated). The envelope glows from inside when the burner fires. A small flight model with a sightseeing autopilot. Wears AvioWeave Fleet balloon liveries. Five stages of detail: high, medium and low built, then a far silhouette and a dot; they switch at 70, 180, 420 and 1400 m. | Ready (0.7.0; look 0.9.1) |
| `darner` | **Darner** | A generic light passenger blimp built as smooth lofted meshes with PBR materials: a streamlined envelope 52 m long and 12.8 m across (about 4,200 m³ of helium; coated fabric with seam lines) with nose battens and a mooring cone, load patches, suspension cables and ballonet valves, four airfoil fins in a + with hinged rudders and elevators, bracing wires and a tail bumper, two five-blade ducted propellers on outriggers that swivel for vectored thrust, a landing wheel, the ground crew's nose lines (optional), nav lights, beacons and strobes, and a lofted gondola for a pilot, a copilot and six passengers with a wraparound windscreen, side windows in rubber gaskets, skin panels, a door that swings out and a folding step. You can walk around inside the gondola: first-person walking with box collision, the door, seats you can sit in, several people aboard and a ride-along view, all from the shared walk system. A small flight model with a cruise autopilot. Wears AvioWeave Fleet blimp liveries. Five stages of detail: high, medium and low built, then a far silhouette and a dot; they switch at 110, 280, 650 and 1400 m. | Ready (0.8.0; rebuilt 0.9.2) |
| `doily` | **Doily** | **Made-up fun:** a pretend flying saucer for the bonus saucer courses, 11 m across: a lens hull with soft metallic panels and seams, a clear dome on a gasket, a spinning rim band with sixteen light pods (navigation lights, red left and green right, plus six signal patterns: chase, pulse, all on, greeting, we come in peace, distress), riveted titanium caps, a brushed band, an anodized ring, vents, access panels and a glyph-labeled fuel filler, eight vectoring thrusters and a ring emitter that glow on the side away from the push, a marquee of invented glyphs, three telescoping landing legs that fold flush behind doors, a belly iris the cow comes in through, a crop comb that lays smooth swirled crop circles, a boarding ramp into a round cabin you can walk around in (four guest seats, and the pilot up on a flight deck in the dome at the glyph console, head and antennae showing through the glass), a tractor beam with drifting motes, anti-gravity trim, a cloak (and a cloak that fails), entry heat with a plasma trail and a weather-balloon disguise (latex balloon, parachute, radiosonde). It flies by pitch, roll, yaw and up / down, banking into turns. A placeholder alien pilot, or your own character at `seatMount` on every level (the demo seats the rigged Saucer Academy alien from AvioWeave People). Five stages of detail: high, medium and low built, then a far silhouette and a dot; they switch at 45, 120, 320 and 900 m. | Ready (0.12.0) |

### Model pictures

Each card is drawn from the real model in the demo (default paint, Realistic look) by `scripts/model-images.mjs`:
the same camera angle for every model, fitted to the same box and standing on the hangar floor line, on the AvioWeave
dark blue with a rim light, with the model's `name` and one-line `type` from `MODELS`. A new model gets the same card
by running the script; click one to open it in the demo.

[![Needle](docs/models/needle.png)](https://lewismoten.github.io/avioweave-hangar/)
[![Spindle](docs/models/spindle.png)](https://lewismoten.github.io/avioweave-hangar/#spindle)
[![Whorl](docs/models/whorl.png)](https://lewismoten.github.io/avioweave-hangar/#whorl)
[![Bobbin](docs/models/bobbin.png)](https://lewismoten.github.io/avioweave-hangar/#bobbin)
[![Tatting](docs/models/tatting.png)](https://lewismoten.github.io/avioweave-hangar/#tatting)
[![Skein](docs/models/skein.png)](https://lewismoten.github.io/avioweave-hangar/#skein)
[![Darner](docs/models/darner.png)](https://lewismoten.github.io/avioweave-hangar/#darner)
[![Doily, made-up fun](docs/models/doily.png)](https://lewismoten.github.io/avioweave-hangar/#doily)

### Planned models

Not built yet; all working names and generic designs. Each name comes from sewing, spinning or weaving.

- **Spool**: a private jet. A spool holds thread wound tight for speed at the machine.
- **Thimble**: a light experimental airplane. A thimble is the small cap that protects the finger that pushes the needle.
- **Bodkin**: a fighter jet. A bodkin is a blunt, heavy needle for threading tape through a channel.
- **Heddle**: a tilt-rotor that takes off straight up, then tips its rotors forward to fly like an airplane. A heddle
  lifts and lowers warp threads on a loom.
- **Pincushion**: a target-practice drone. The cushion you stick pins into.
- **Twine**: a two-wing (biplane) trainer of the kind flown in the 1940s. Twine is two strands twisted together.
- **Silk**: a sailplane (a glider with long, thin wings and no engine). Silk is the lightest, smoothest thread.

Every model goes into the same `MODELS` registry (`{ name, kind, type, description, modes, paint, build }`, where `kind` is
`'airplane'`, `'helicopter'`, `'glider'` and so on) and takes the same paint (`{ registration, pattern, second,
colors }`; Needle calls `second` `wingPattern`), the same visual `mode` (`'sim'` or `'demo'`, see below) and
`update(state, dt)` shape. Each model's `paint` declares which of its parts take the base, stripe and accent colors,
its patterns, its second pattern list and its named schemes (see [The shared paint system](#the-shared-paint-system)). A model simply ignores state fields it has no part for (a glider has no `rpm`, a saucer
no gear), so a game can drive any of them with the same code.

The models are original designs built from code. They are not copies of any real aircraft and carry no maker's
names, logos or paint schemes.

## Spindle, the high-wing trainer

Spindle is a generic four-seat, single-engine, high-wing trainer with fixed tricycle gear: the most common kind of
airplane people learn to fly in. Needle is its low-wing, retractable-gear counterpart, so the two together show the
classic differences: high wing vs low wing, lift struts vs a cantilever wing, fixed vs retractable gear, cabin doors
vs a sliding canopy. Open it in the demo with `#spindle`.

```js
import { buildSpindle } from '@lewismoten/avioweave-hangar';
const trainer = buildSpindle({ registration: false });   // false / null / '' = no tail number (default: NAVIO, like Needle)
scene.add(trainer.group);
trainer.update({ controls: { aileron: 0.5 }, flaps: 1, trim: 0.3, doors: { left: 1 }, rpm: 2300, lights: { nav: true, beacon: true } }, dt);
```

- **State**: the same `update(state, dt)` as Needle (`controls`, `flaps`, `trim`, `rpm`, `lights`, `blink`); `doors` is
  a number or `{ left, right }` for the two cabin doors. `gear` and `cowlOpen` are accepted and ignored (fixed gear, no
  cowl flaps). The nose wheel steers with the rudder. `view` reports `doors`, `flapDeg`, `tabDeg`, `surfaceDeg`,
  `steerDeg`, `propDisc`, `lit` and `lightSeen`.
- **Sizes** (`spindleDimensions()`, from the shape constants): span 11.0 m, length 8.23 m, height 2.74 m, wheelbase
  1.65 m, main-wheel track 2.55 m, propeller 1.9 m with 0.35 m of ground clearance; wing area 16.2 m².
- **Mass and balance** (`spindleBalance()`, generic estimates, not any real airplane's data): about 690 to 1,045 kg;
  the center of gravity sits 37 to 46 inches aft of the firewall (20 to 36 % of the mean aerodynamic chord) from one
  occupant with minimum fuel to four with full tanks, 6 to 8 inches ahead of the main wheels. The high wing puts the
  center of gravity high (about 1.7 m), so the tip-back angle is 10 to 19 degrees.
- **Seats**: `seatMount` (the pilot's, left front) and `seatMounts` `{ pilot, copilot, rearLeft, rearRight }`: origin at
  the hip point on the cushion, +y up the reclined back, -z forward. Spindle draws no pilot; pass your own character as
  `pilot: <Object3D>` (or `setPilot(obj)`) and it is seated at `seatMount`.
- **Paint**: the shared side patterns on the body (Needle's 1024 x 256 layout) and a second pattern for the wings and
  tail (`classic`, `tips`, `plain`); schemes AvioWeave, classic red and navy, trainer blue and gold, plain white and
  Charcoal & Gold. AvioWeave Liveries' airplane designs are laid out on Needle's UV islands, so Spindle does not wear
  them yet (`setDesign` says so).
- **Demo keys**: Space engine, D cabin doors, F / Shift+F flaps, arrows ailerons and elevator, Z X rudder and nose
  wheel, [ ] T trim, 1-6 lights, Shift+1-6 views (nose, tail, wing, cabin, quarter, top).
- **Where it came from**: ported from the same author's county simulator (`web/js/models/plane-v2.js`, `kit.js` and
  `prop-disc.js` at county-sim commit 7f18db6, MIT). The hangar version adds PBR materials, the shared paint and
  surface-detail layers, named parts, the trim tab, lens-unit lights with real coverage, the five-stage LOD and seat
  anchors. Its proportions follow the published size class of four-seat high-wing trainers; no maker's name, logo,
  paint scheme or documents were used.

## Whorl, the helicopter

```js
import { buildWhorl, WHORL_PRESETS } from '@lewismoten/avioweave-hangar';
const heli = buildWhorl({ ...WHORL_PRESETS[3], registration: 'N0HELO' });   // the generic police scheme
scene.add(heli.group);                                                       // skids on y = 0
heli.update({ rotor: 1, lights: { nav: true, beacon: true, searchlight: true }, blink: true,
  searchlight: { pan: 0.3, tilt: 0.5 }, doors: 0, pilotDoors: 0, controls: { aileron: 0, elevator: 0, rudder: 0 } }, dt);
```

| Field | Range | Default | Notes |
| --- | --- | --- | --- |
| `rotor` | 0..1 | 0 | Rotor speed: 1 = 100 % (main rotor 395 rpm, tail rotor 6 times that). The blades turn at exactly that rate; at speed they blur into a disc and cone up 3.5 degrees (they droop 2.5 degrees at rest). `rotorRpm` (main rotor turns a minute) works too. Your code decides how fast it spools (the demo: about 8 s up, 20 s down). |
| `controls` | `{ aileron, elevator, rudder }` -1..1 | 0 | Cyclic changes each main blade's pitch by up to 10 degrees once a turn (the swashplate and pitch links move it) and tilts the disc up to 3 degrees (+ = right / nose up; Show systems tilts it twice as far so you can see it); pedals pitch the tail rotor blades up to 14 degrees. |
| `doors` | a number or `{ left, right }` 0..1 | 0 | The sliding cabin doors: out from 1.2 to 3 cm off the skin, then back 62 cm along the body on rails above and below. |
| `pilotDoors` | a number or `{ left, right }` 0..1 | 0 | The hinged pilot doors swing 72 degrees about their front edges. |
| `searchlight` | `{ pan: -1..1, tilt: 0..1 }` | `{ pan: 0, tilt: 0.35 }` | Pan up to 120 degrees each way, tilt from straight ahead to straight down; it slews at half its travel a second. Lit, the beam lights a spot where it meets the ground (y = 0). |
| `lights` | `{ nav, beacon, strobe, landing, searchlight, panel }` | all off | Red and green nav lights on the stabilizer tips, white tail light, red beacons on the fin and belly, strobes, landing light under the nose. Same flash rates as Needle (`blink: true`). |
| `avionics`, `avionicsBus1`, `avionicsBus2`, `cabinBright`, `blink`, `instant` | | | As for Needle. Avionics light the screens and a small panel light (0.6.4: one bus lights them at half brightness, both at full; Whorl's screens are not split per bus yet); the dome light (`lights.panel`) works with the avionics on or off. |

Whorl 0.6.2 (Lewis's review, each item measured in test/whorl-062.test.mjs and test/browser-whorl.mjs):

- **Rotor head.** A hub with flap hinges, pitch bearings and grips; every blade root sits inside its grip and every
  grip reaches into the hub in every pose (worst gap at most 1 mm). The swashplate rides on a sleeve on the mast, its
  plates fit the sleeve within 2 mm, and each pitch link joins the rotating ring to its blade horn (within 1 mm) at
  every stick position. The tail rotor blades sit in their hub at both pedal extremes.
- **Cowling and exhaust.** Closed caps, flush intake screens and slats (within 8 mm of the cowling), a closed exhaust
  stack; every mesh is closed or a deliberate double-sided, inner, decal or glass surface.
- **Cabin.** Frames round every opening, a floor, panel and glare shield, console, seats and bench, cyclic,
  collective and pedals, an overhead panel, all at least 2 cm inside the skin, and an inner skin 3 cm in. From either
  seat and through the open doors no background shows through a solid wall, roof or floor; from outside (4-24 m) the
  inside never shows through the nose. Doors are 1.5 cm larger than their openings and have a dark inner lining.
- **Lights.** Real fixtures with small halos, positioned and covering the angles of 14 CFR 27.1385-1401 (nav 110
  degrees, white tail light on the fin's trailing edge, beacons up and down), with one visibility source per light
  (`common/halo.js`): from the pilot's seat no tail light or fin beacon. The searchlight lights the ground several
  times brighter than the landing light at the same distance.
- **No rotor rings.** Light helicopters have no rotor de-ice, so Show systems makes nothing glow; it tilts the disc
  twice as far and shows the searchlight's aim line instead.
- **Tail number** on the boom's flat sides (6 mm off the skin), text color and backing by the liveries' contrast rule.
- **Charcoal & Gold** (#2E3135 / #B9BEC4 / #C9A227, belly band) is one of the named schemes.

Whorl 0.8.3 surface detail (Lewis's review: 'could benefit from PBR with seams, rivets, metal bits, gas cap, exhaust
areas'), on the shared layer (`src/models/whorl/surface-detail.js` over `src/common/surface-detail.js`), switched by
the demo's Surface detail box (`buildWhorl({ surfaceDetail })`, `heli.setSurfaceDetail(bool)`, default on):

- **Seams and panels.** Skin joints at 1.24 m ahead of the doors, the aft cabin bulkhead, the tail cone, the boom's
  attach ring and joints; a lower and a side lap joint; a baggage door with a flush latch and an avionics panel under
  the nose; an access door each side of the engine cowling held by bare-metal quarter-turn fasteners. No seam crosses
  a door (the doors' own edges are real gaps). A joint reads 8 % darker than skin 8 cm away at high, 3 % at medium.
- **Rivets.** Flush rows along the cabin's aft joints and the side lap (barely visible, as on the real thing); raised
  rows each side of the boom splices; longitudinal rows down the boom every 4 cm.
- **Fuel filler caps.** One each side (main and auxiliary tanks) on the upper aft fuselage: a raised cap with a bare
  metal rim and a placard plate beside it (no text).
- **Exhaust.** The stack is heat-tinted (blue-violet at the root, bronze and straw up the wall, steel at the lip) with
  a sooty inside, and a faint, well-kept stain streaks aft of it on the cowling's right side only (5 % darker on a
  real GPU, the left side unchanged; `heli.setStain(false)` shows a fresh cowling).
- **Metal and paint.** Rotor head, grips, mast, pitch links and tail hub are machined steel; the swashplate and its
  sleeve steel; door hinges (two barrels on each pilot door's turning axis, so the door turns round them) steel;
  door handles polished; skids lacquered aluminum; the intake mesh dull metal; blades satin; the paint is gloss with
  a clear coat.
- **Levels.** High gets every map; medium a faint cavity only (no normal, roughness or soot maps); low the flat
  finish values. Tests: test/whorl-082.test.mjs, test/browser-whorl-082.mjs (real GPU).

`view` adds `rotor`, `mainRpm`, `tailRpm`, `mainAngle`, `tailAngle`, `mainDisc` and `tailDisc` (0..1 blur),
`coneDeg`, `discTiltDeg`, `pedalDeg`, `shownTiltDeg`, `doors`, `pilotDoors`, `doorsOpen`, `pilotDoorsOpen` and
`searchlight` (`{ pan, tilt, panDeg, tiltDeg, on }`). Demo mode draws the rotor's tip-path plane and the tail rotor's
path as colored rings, an aim line from the searchlight to its spot, and tilts the disc 1.5 times further; sim mode
(the default) shows only what a real helicopter shows. Model frame: nose toward -Z, skids on y = 0, rotor 10 m
across, 8.8 m long.

| Level | Triangles | Draw calls | What it has |
| --- | --- | --- | --- |
| `high` | ~20,100 | ~80 | Everything: the cabin inside (seats, panel, cyclics), door rails and handles, intake slats, crisp blade tip bands. |
| `medium` | ~4,500 | ~50 | A quarter of the segments, dark tinted glass and a cabin lining instead of the interior, still parts merged. |
| `low` | ~1,000 | ~35 | Eight-sided body that keeps the paint and the window cut-outs; rotors, doors and searchlight still move; lights are glows. |

Paint: body patterns `avioweave`, `stripes`, `swoosh`, `two-tone`, `chevron`, `checker-band`, `belly-band` (side
patterns in Needle's paint layout); blade tips `white-tips`, `yellow-tips`, `striped-tips`, `plain`; schemes
`AvioWeave` (default), `rescue`, `medical`, `police`, `news` and `Charcoal & Gold` (`WHORL_PRESETS`; it was called `private` before 0.6.2, and `setPreset('private')` still finds it). They are generic
colors and patterns only: no operator names, words or logos.

## Bobbin, the paraglider

```js
import { buildBobbin, BOBBIN_PRESETS } from '@lewismoten/avioweave-hangar';
const glider = buildBobbin({ ...BOBBIN_PRESETS[1], paramotor: true });   // the sunrise scheme, with a paramotor
scene.add(glider.group);                                                  // shown flying; the floor is y = 0
glider.update({ brakes: { left: 0, right: 0.3 }, speedbar: 0, rpm: 2400, lights: { strobe: true }, blink: true }, dt);
```

| Field | Range | Default | Notes |
| --- | --- | --- | --- |
| `brakes` | a number or `{ left, right }` 0..1 | 0 | Pulls that side's trailing edge down (up to 55 cm at the outer part) and banks the glider up to 12 degrees that way; both together flare (nose up 4 degrees). The pilot's hands follow the handles. |
| `speedbar` | 0..1 | 0 | Shortens the front risers 12 cm and pitches the wing 5 degrees nose down; the bar moves forward under the feet. |
| `rpm` | 0..2700 | 0 | The paramotor's propeller; it blurs into a disc above about 1,000 rpm. |
| `paramotor` | true/false | true | Back-mounted engine, tank, propeller and cage; without it the pilot flies a pod harness (also `setParamotor(on)` and the `paramotor` build option). |
| `lights` | `{ nav, strobe }` | off | Small red and green lights on the cage sides and a strobe on top (on the harness and helmet without a motor). |
| `onGround` | true/false | false | **Take off and land on foot (0.6.8).** `true` lands: the legs come down, a flare round the touchdown, the run-out, then standing with the wing laid out behind. `false` takes off: standing, running with the wing rising overhead, the feet leaving the ground, sitting back into the harness. Each takes 8 seconds and can turn round half way. In the demo: the **Take off / Land** button under the brake bar, or **G**. |
| `blink`, `instant` | | | As for Needle. |

**Takeoff and landing (0.6.8).** `view.launch` tells an app where the glider is in it:

| Field | Meaning |
| --- | --- |
| `phase` | `ground` (standing, wing laid out; also the first second of a takeoff), `running`, `launching` (feet leaving the ground, sitting back), `flying`, `flaring` (landing: both brakes round the touchdown), `landed` (running out and stopped). `PHASES` lists them in order. |
| `cycle` | How much of the current takeoff or landing is done, 0..1 (the demo's progress bar). |
| `progress` | 0 standing .. 1 flying (the same number both ways); `direction` +1 taking off, -1 landing, 0 settled. |
| `speed` | Forward ground speed in m/s: the root motion. The model stays put; a game moves it forward by this (the demo slides the ground marks back instead). |
| `airborne`, `sit`, `flare` | 0..1: feet off the ground, seated in the harness, the landing flare. |

**Your own pilot (0.6.8).** `buildBobbin({ pilot: false })` (or `setPilot(false)` at any time; the demo's **Show
pilot** box) hides the pilot's body, head, arms and legs and keeps everything else where it was: the harness, back
pad and seat, risers, lines, brake handles, speed bar and paramotor. Four Object3Ds say where to put your character;
read them with `getWorldPosition()` after `update()`:

| Anchor | Where |
| --- | --- |
| `glider.seatMount` (also `anchors.seatMount`) | Between the hips on the seat. +y runs up the reclined back (14 degrees back in flight), -z is forward. It leans with the upper body (standing, running, seated). |
| `anchors.handleLeft`, `anchors.handleRight` | The brake handles, where the hands go; they move down as the brakes are pulled. |
| `anchors.footBar` | The middle of the speed bar, where the heels go; it moves with `speedbar` (and hangs under the seat while standing). |

`glider.crewAnchors` returns all four. Needle and Whorl draw no pilot (their `pilot` is always `false`); each has a
`seatMount` at the pilot's seat (Needle: left front, cushion top at 1.31 m, 0.2 rad back; Whorl: right front, as
helicopters are flown from the right) for an app to seat its own character.

**The harness back (0.6.8).** The back pad sits behind the pilot's back, reclined 20 degrees (6 more than the torso,
so it opens away from the back instead of reading as leaning in), and in front of the paramotor frame, which now sits
12 cm further back (it was 2.5 cm from the shoulders, so the 0.6.6 pad passed through it). Tested from the side at
every pose: test/bobbin-068.test.mjs.

**Pilot, parts and cloth (0.8.4, Lewis's review: 'looks good except for the pilot now'; 'a pole is floating in front
of the pilot's feet'; the parachute and parts need PBR, and cloth that is not see-through; the seat and gas tanks
looked like simple blocks).** Shared body parts in `src/common/ultralight/figure.js` (the trike can use them too):

- **Pilot.** A shaped jacket over the torso (shoulders 0.41 m across, a waist, a collar), a short neck, a face under
  an open helmet with ear cups (a headset against the engine noise), arms by two-bone IK with real lengths (upper arm
  0.29 m, forearm 0.27 m) and the elbows hanging down by the sides, a closed fist round each brake toggle (the toggle
  sits inside the fist), boots with a heel, sole and toe.
- **The floating pole** was the speed bar: it had no lines. It now hangs on two speed lines a side, from each end
  through a pulley on the harness side up to the front riser, and is 0.5 m wide so the lines run outside the legs.
  A connectivity test joins every drawn part of the high level to the parts or lines it touches (1 cm) and finds one
  connected glider with the paramotor and without, flying and on full speed bar. It also caught and fixed: engine
  cooling fins floating over the crankcase (they now sit on a cylinder), a chest strap 6 cm in front of the chest.
- **Seat and harness.** A padded seat board, a rounded back protector and side pockets with zip seams, the fabric
  rolled over the seat's back edge, a chest strap and leg straps with steel buckles, steel carabiners on the hang
  points.
- **Fuel tank.** Molded translucent-white HDPE with rounded corners across the frame's foot, the two-stroke mix showing
  faintly inside at 60 % full, a screw cap with a vent and a fuel line up to the carburetor.
- **Canopy cloth.** Opaque rip-stop nylon: a reinforcing thread grid every 2 cm in the normal map, rib seams with
  stitching, line tabs, a trailing-edge hem, dark cell openings on the lower leading edge, the cells' billow between
  ribs, and a satin sheen (a cloth twin of the material while Surface detail is on). From below against a magenta
  sky no pixel inside the canopy shows the sky.
- **Finishes** while Surface detail is on (`buildBobbin({ surfaceDetail })`, `setSurfaceDetail`): fabric harness and
  suit, matte webbing, gloss helmet, aluminum frame, powder-coated cage, steel buckles, carabiners, sleeves and hub,
  cast engine, carbon-fiber propeller, plastic tank. High gets the cloth maps, medium a faint cavity, low flat values.
- Tests: test/bobbin-polish.test.mjs, test/browser-bobbin-polish.mjs (real GPU).

`view` adds `brakes`, `speedbar`, `bankDeg`, `pitchDeg`, `shownBankDeg`, `shownPitchDeg`, `trailingEdgeDrop`
(`{ left, right }` meters), `rpm`, `propAngle`, `propDisc` and `paramotor`. Demo mode colors the line groups (A red,
B yellow, C cyan, D green, brakes orange), rings the propeller's arc while it turns and banks and pitches 1.5 times
further; sim mode (the default) has dark lines with orange brake lines, as real ones are. The wing is 9.4 m across
(about 11.5 m laid flat) and the top of the canopy is 8.4 m up.

| Level | Triangles | Draw calls | What it has |
| --- | --- | --- | --- |
| `high` | ~24,500 | ~90 | 193 rings across the span with every cell puffed out, 152 lines in cascades, a detailed pilot with visor, harness shells and reserve, engine fins and exhaust, a two-ring cage with spokes and net. |
| `medium` | ~8,000 | ~40 | Half the rings (cells still puffed), 80 lines, a simpler pilot, fewer spokes; still parts merged. |
| `low` | ~1,600 | ~30 | Twelve rings and a coarse airfoil wearing the same picture, 18 lines, a blocky pilot and a plain cage; it still banks, brakes and spins its propeller. |

Lines are drawn as one `THREE.LineSegments` per level (thin, like real lines); `lodStats()` counts meshes and sprites,
so the lines add one draw call that is not in the table. Medium starts at 40 m and low at 110 m
(`BOBBIN_LOD_DISTANCES`): the glider is big.

Paint: canopy patterns `avioweave` (default), `alternating`, `tips`, `sunburst`, `chevrons`, `two-tone`, painted cell
by cell on all 48 cells (`canopyPaintAt`, `drawCanopy`); the underside `matching`, `plain` or `reversed`. The
harness and speed bar take the stripe color, the cage and risers the accent color, the canopy, helmet and paramotor
frame the base. Schemes: `AvioWeave`, `sunrise`, `high-vis`, `cross-country`, `forest` (`BOBBIN_PRESETS`). No tail
number: paragliders and paramotors carry none.

## Tatting, the weight-shift trike and hang glider

```js
import { buildTatting } from '@lewismoten/avioweave-hangar';
const trike = buildTatting({ variant: 'trike' });   // or 'hangglider', 'cart', 'ppc'; sits on its wheels, floor y = 0
// options: propCage (true / false; default on for 'ppc' only), surfaceDetail (default true)
scene.add(trike.group);
trike.update({ bar: { pitch: 0.5, roll: 0 }, steer: 0, rpm: 5600, onGround: false, lights: { strobe: true }, blink: true }, dt);
```

A weight-shift aircraft has no ailerons, elevator or rudder: the pilot holds a triangular control frame fixed to the
wing and moves the wing. **Push the bar out = the nose comes up (climb, slower); pull it in = nose down (dive,
faster); move it to one side = roll the other way** (the pilot's weight goes toward the turn).

| Field | Range | Default | Notes |
| --- | --- | --- | --- |
| `bar` | `{ pitch, roll }` -1..1 | 0 | The control bar. pitch +1 pushed out (the wing 8 degrees nose up on the trike, 12 on the hang glider), roll +1 = roll right (the bar moves left). The pilot's hands stay on the grips; on the trike he leans forward to reach a bar pushed out, on the hang glider he swings under it. |
| `steer` | -1..1 | 0 | The trike's nose wheel, turned by the feet on the foot bar (25 degrees). On the powered parachute: the foot steering bars, +1 pushes the right bar and pulls the right steering line (it banks up to 18 degrees flying). |
| `rpm` | 0..6500 | 0 | The engine; the propeller turns 2.62 times slower (reduction drive) and blurs into a disc. |
| `variant` | `'trike'`, `'hangglider'`, `'cart'`, `'ppc'` | the build option | Also `setVariant(v)`. Each variant's levels are built the first time it is shown. `ppc` is the powered parachute (below). |
| `onGround` | true/false | trike: true, hang glider: false | Trike: false climbs 2 m away in 4 s and lets it bank with the bar (25 degrees at full roll); true settles it back on its wheels. Hang glider: the foot launch (below). |
| `lights` | `{ strobe, nav }` | off | One white strobe on the keel's tail (the anti-collision light 14 CFR 103 asks for at twilight) and small red / green LEDs at the wingtips. No airplane-style landing lights. |
| `blink`, `instant` | | | As for Needle. |

`view` adds `variant`, `bar`, `steer`, `wingPitchDeg`, `wingRollDeg`, `bankDeg`, `rpm`, `propDisc`, `flying` (0 on
the ground .. 1) and `launch`. On the trike `launch.phase` is `ground`, `climbing`, `flying` or `landing`; on the hang
glider it is Bobbin's foot-launch phases (`ground`, `running`, `launching`, `flying`, `flaring`, `landed`, with
`cycle`, `progress`, root-motion `speed`, `airborne`, `flare` and `prone`). **Hang glider takeoff:** standing with
the wing on his shoulders (carried 8 degrees nose up) and his hands on the uprights, the pilot runs, the wing lifts
him, he swings prone and zips his legs into the pod, hands moving down to the base bar. **Landing:** he swings
upright, pushes out hard to flare (22 degrees more nose up) round the touchdown, runs it out and stands. Each takes
8 seconds and can turn round half way. In the demo: **Take off / Land** (or G).

**Your own pilot.** `pilot: false` (or `setPilot(false)`, the demo's **Show pilot** box) hides the pilot and keeps the
seat, control bar, foot bar and harness. `crewAnchors`: `seatMount` (the hips; +y up the torso), `handleLeft` /
`handleRight` (the base bar grips; they move with the wing) and, on the trike, `footBar` (it turns with the nose
wheel).

| Level | Trike | Hang glider | Cart | Powered parachute |
| --- | --- | --- | --- | --- |
| `high` | 17628/87 | 8812/25 | 12244/75 | 19772/95 |
| `medium` | 6480/48 | 2538/22 | 5128/39 | 7636/48 |
| `low` | 1740/32 | 1004/19 | 1548/29 | 2176/36 |
| `far` | 1383/22 | 827/14 | 1208/19 | 1792/26 |
| `dot` | 48/1 | 36/1 | 24/1 | 60/1 |

(triangles / draw calls; the wires are one `LineSegments` not counted. Medium from 40 m, low 110 m, far 260 m, dot
900 m: the wing is big. The far stage clusters on 45 cm, about two pixels at 260 m; the dot is an outline of the two
wing halves and the cart or pilot.)

The sail is one closed surface (a cambered, double-surface airfoil twisted 7 degrees nose-down to the tips, with
anhedral) painted from one picture like Bobbin's canopy; faint batten seams on top; it lets a quarter of the light
through, so it reads light from below as real sail cloth does. Paint: patterns `avioweave` (default), `tips`,
`chevrons`, `sunburst`, `two-tone`, `goose`; underside `matching`, `plain`, `reversed`; the seat and harness take the
stripe color, the cart frame and wheel hubs the accent color, the sail and helmet the base. Schemes: `AvioWeave`,
`goose` (a pale sail with dark tips and a warm gray bar, for flying with birds), `sunrise`, `high-vis`,
`cross-country`, `Charcoal & Gold`. No registration: US ultralights carry none.

**How it was checked (test/tatting.test.mjs, test/browser-tatting.mjs).** Sizes against public specs of single-seat
trikes and hang gliders (span 9-10 m, area 14-16 m², nose angle 120-130 degrees, a 1.5-1.75 m propeller, wheel track
1.4-1.8 m, hang point 2.1-2.6 m up). Every tube of the trike touches another (within 2 mm) and the cart, wing and
engine are one connected piece. The propeller stays 5 cm or more from every tube, wire, wheel, the pilot and the
ground at 36 blade angles and every bar extreme (measured: 20 cm, to the ground). The pilot's hands stay on the grips
and his feet on the foot bar at every bar and steering extreme, nothing of him passes through a tube, and the seat
back reclines further than his torso (at least 5 degrees) and stays behind it. The hang glider's launch passes the same rig tests as
Bobbin's (planted feet still to 2 cm/s and on the ground to 1 cm, nothing below the ground, no wire or tube through
the pilot, no joint turning more than 15 degrees in a frame, end poses equal to standing and flying). Tatting is the
knotted lace made with a small shuttle.

**Propeller cage, powered parachute and trike detail (0.8.5, Lewis's review: 'the propeller should have a cage'; 'we
should be able to choose between a parachute or a paraglider on it (or be a separate vehicle)'; 'the detail feels
very simple and needs work for the trike itself').**

- **Propeller cage** (`propCage`, `setPropCage(on)`; `null` = the variant's default). Real weight-shift trikes mostly
  fly without one; powered-parachute carts always have one, so it is off on the trike and cart and on for the
  powered parachute. The hoop rings the propeller plane 8 cm outside the tips, a rear ring 16 cm behind carries the
  net, struts join them, and four arms run straight forward 20 cm before turning to the mast and the axle braces (so
  none closes in on the tips). Measured on every level at 36 blade angles: 6.8 cm from the nearest blade point to the
  nearest cage part (5 cm asked); the net ends on the rear ring, 16 cm behind the disc; 10.4 cm over the ground. The
  demo takes `?cage=on` / `?cage=off`.
- **Powered parachute** (`variant: 'ppc'`, the demo's E key: Trike, Hang glider, Cart only, Powered parachute). The cart
  under a rectangular ram-air canopy: 42.4 m² flat (456 sq ft), 10.1 m flat span (8.0 m projected), aspect 2.4, 22
  cells, tips 87 % of the root chord; 7 m lines from four rows to two risers a side, clipped to steel loops on a T bar
  over a shorter mast. No control bar: two foot steering bars on a cross tube over the base tube; each pulls its
  steering line, which runs from the trailing edge through a pulley on the rear riser and a second low on the frame.
  The nose wheel is fixed. Every line clears the propeller disc by more than 10 cm and the pilot by 2 cm or more at
  full left, center and full right. The canopy geometry and lines are common code (`common/ultralight/canopy-shape.js`,
  `common/ultralight/ram-air.js`: any planform, A-D cascades, steering-line runs through pulleys); a separate vehicle
  could reuse them under its own thread name if it ever needs one.
- **Trike detail.** An open fiberglass pod round the foot bar and the pilot's legs (it clears his legs at every
  steering angle), wheel spats, coil-over shocks on the axle braces, a padded seat and seat back (rounded), a seat
  harness (shoulder straps, lap belt, steel buckle), a molded tank with screw cap and a fuel line up to the
  carburetor, an instrument pod with two gauges on the front strut, battens in their pockets on the sail, steel joint
  collars at the apex, hang bracket and base bar corners.
- **Surface layer** (`surfaceDetail`, `setSurfaceDetail`, the demo's Surface detail box): a Dacron sail map (weave,
  chordwise panel seams, batten pockets, leading-edge and hem seams), the parachute's rip-stop (thread grid every 2 cm,
  rib seams, line tabs, dark cell openings) with a satin sheen, anodized aluminum tubes, gel-coat fiberglass pod and
  spats with a clear coat, steel fittings, cast engine, carbon propeller, plastic tank, fabric seat, rubber tires.
- Tests: test/tatting-polish.test.mjs (6).

## Skein, the hot-air balloon

```js
import { buildSkein, stepFlight, restFlight, sightseeing } from '@lewismoten/avioweave-hangar';
const balloon = buildSkein({ registration: 'N47AW', crew: 2, pose: 'standing' });   // skids on y = 0 (basketDoor: true adds a door)
scene.add(balloon.group);
let sim = restFlight();                                   // your own flight model, or this small one
function frame(dt, t) {
  const input = sightseeing(sim, 60, t);                  // climb gently to 60 m, hold, turn slowly round
  sim = stepFlight(sim, input, dt);
  balloon.group.position.y = sim.altitude;
  balloon.update({ ...input, yaw: sim.yaw, lights: { strobe: true }, blink: true }, dt);
}
```

| Field | Range | Default | Notes |
| --- | --- | --- | --- |
| `burner` | true/false or 0..1 | 0 | The main burner blast: two flames up to about 2.6 m, the envelope lit from inside in its own colors, a warm light on the basket. |
| `pilotLight` | true/false | true | The small blue pilot flames that light the burner. |
| `vent` | 0..1 | 0 | The parachute vent pulled open: the parachute inside the crown drops 1.1 m and gathers in, opening a ring round it that spills hot air (descend). |
| `turn` | -1..1 | 0 | The turning vents on the envelope's sides: one flap opens over its slot and the balloon yaws slowly that way. |
| `yaw` | degrees | 0 | The heading it is drawn at (a balloon drifts with the wind; your flight model owns this). |
| `crew`, `pose` | 0..3, `'standing'` / `'seated'` | 2, standing | Passengers besides the pilot (also `setCrew`, `setPose` and build options). |
| `lights` | `{ strobe, panel }` | off | A small white LED strobe on the burner frame (4 cm, no halo: balloons fly by day, a strobe is an option for twilight) and the instrument pack's backlight. |
| `blink`, `instant` | | | As for Needle. |

**Flight model and sightseeing (state.js).** `stepFlight(sim, { burner, vent, turn }, dt)` heats the envelope air
with the burner, lets it cool on its own and faster with the vent open, turns heat into a vertical speed (capped at
5 m/s, as real balloons climb and sink) and the turning vents into about 6 degrees a second of yaw; the ground stops
it. `sightseeing(sim, target, t)` returns the inputs for a slow sightseeing flight: short burner blasts by the
envelope's heat to climb at about 1 m/s and hold within a few meters of `target`, a very slow turn so the view goes
round, and a gentle 0.3 m/s descent to touchdown when `target` is 0. `flightPhase(sim, target, wasAirborne)` names it
from the real vertical speed (`ground`, `climbing`, `cruising`, `level`, `descending`, `landed`).
`pilotBalloon(sim, { auto, target, t }, keys)` decides who flies: the autopilot until a burner or vent input, then the
keys (it returns `{ input, auto, manual }`). In the demo: **Take off / Land** (or G) flies it up to
60 m and back, and the camera rises with it.

**Liveries.** Skein wears AvioWeave Fleet balloon designs (`type: 'balloon'`): the gore picture once on every gore
(V 0 at the crown cut, 1 at the mouth), the crown as a top projection, the skirt wrapped once round, one basket panel
per face. Pick one in the demo's Liveries tab, or send it from the gallery. The registration goes on two opposite
sides at the widest part.

**Your own people.** `pilot: false` (or `setPilot(false)`, the demo's **Show pilot** box) hides the pilot; `crew: 0`
hides the passengers. `seatMount` is the pilot's spot on the basket floor; `crewAnchors.spots` are all four.

**How it is built (0.9.1).** The envelope is satin rip-stop nylon (roughness about 0.55, no metal, a soft sheen) with
5 cm load tapes on every gore seam, 3 cm tapes at the twelve panel joins and the fabric puffed out a little between
them (a normal map, one tile per panel); the parachute is a disc wider than the vent hole held up against it by the
hot air, and pulling the vent line draws it down and in. The skirt is heavier fire-resistant cloth. The burner frame
and coils are stainless steel, the propane cylinders aluminum under padded covers with a valve, a contents gauge and a
carry ring, the flex poles in leather sleeves, the basket woven (wicker color, normal and roughness maps) with a suede
rim, leather corner guards, two toe holes on each long side (that is how most baskets are boarded; `basketDoor: true`
adds the door big passenger baskets have), rope handles inside and out, a plywood floor inside the walls and two
hardwood skids. Modern hot-air balloons carry no sand ballast, so there are no sandbags. `setSurfaceDetail(false)`
takes the close-up maps off (the demo's Surface detail box).

| Level | Triangles | Draw calls | What it has |
| --- | --- | --- | --- |
| `high` | 25,848 | 54 | Five columns across every gore, tape ribbons, the parachute with its shroud lines, people, cylinders with valves, hoses, coiled burners, toe holes, rope handles, close-up maps. |
| `medium` | 10,388 | 43 | Three columns a gore, tapes as lines, ringed burners, plain cylinders, still parts merged, close-up maps. From 70 m. |
| `low` | 1,352 | 20 | One column a gore, no tapes, people, cylinders or maps. From 180 m. |
| `far` | 972 | 12 | The low level clustered on 60 cm. From 420 m. |
| `dot` | 60 | 1 | Two six-sided drums and the basket, in the balloon's colors. From 1,400 m. |

**How it was checked (test/skein.test.mjs, test/browser-skein.mjs).** The envelope's volume from its profile is
2,548 m³ (a 90,000 cubic-foot envelope is 2,550); basket 1.5 x 1.2 m, 1.12 m deep inside (baskets for a pilot and
three are about 1.35-1.55 x 1.16 m, 1.12 m deep, from basket makers' published sizes); the blast valve grips 2.0 m over
the floor and the burner 3.3 m under the mouth; propane cylinders 30.5 cm across and 78 cm tall (the 20 US gallon,
75 L class). The floor sits inside the walls with a 3 mm gap and 0 of its triangles touch a wall triangle (exact
triangle tests, every level, with and without the door); rays straight up under the basket all hit its bottom; each
hose runs from a cylinder valve to a burner; no glow sprites anywhere, the strobe lens 2.8 cm. Every gore carries the same livery uv; every cable runs from the mouth ring to a burner frame
corner; people stay inside the basket walls and under the burner at every crew size and pose, and don't overlap;
sightseeing to 60 m never climbs faster than 1.6 m/s and holds within 8 m. A skein is a loosely coiled length of yarn,
as round and soft as an envelope.

## Darner, the blimp

```js
import { buildDarner, stepBlimpFlight, restBlimpFlight, cruise } from '@lewismoten/avioweave-hangar';
const blimp = buildDarner({ registration: 'N47AW', passengers: 2, noseLines: true });   // the landing wheel on y = 0
scene.add(blimp.group);
let sim = restBlimpFlight();                               // your own flight model, or this small one
function frame(dt) {
  const input = cruise(sim, 80);                           // climb to 80 m, hold it, fly a slow circle
  sim = stepBlimpFlight(sim, input, dt);
  blimp.group.position.set(sim.x, sim.altitude, sim.z);
  blimp.update({ ...input, yaw: sim.yaw, door: 0, onGround: sim.altitude <= 0.05, lights: { nav: true, beacon: true }, blink: true }, dt);
}
```

| Field | Range | Default | Notes |
| --- | --- | --- | --- |
| `rpm` | 0..1 or true/false | 0 | The two ducted propellers (0 stopped, 1 full power); they blur into a disc at speed. |
| `rudder` | -1..1 | 0 | The rudders on the top and bottom fins (+ right), up to 25 degrees. |
| `elevator` | -1..1 | 0 | The elevators on the side fins (+ trailing edge up: nose up), up to 25 degrees. |
| `vector` | -30..90 degrees | 0 | The ducted propellers swivel on their outriggers (vectored thrust): 0 pushes forward, 90 blows straight down to lift the blimp with no airspeed, -30 pushes the nose down. The cruise autopilot swivels them 45 degrees for the takeoff and 20 for the end of a landing. |
| `door` | 0..1 | 0 | The gondola door on the right, hinged at its front edge; it swings out 100 degrees and a step folds down. |
| `noseLines` | true/false | true | The two nose lines the ground crew hold, hanging from the mooring cone (also the build option and `setNoseLines(on)`). |
| `yaw` | degrees | 0 | The heading it is drawn at (your flight model owns this). |
| `onGround` | true/false | true | Parked: the ground round the blimp is walkable and people can step out of the open door. |
| `lights` | `{ nav, beacon, strobe, cabin }` | off | Red and green nav lights on the outer sides of the ducts and a white one on the tail; red beacons on top of the envelope and under the gondola; white strobes on the side fin tips; the cabin light. |
| `blink`, `instant` | | | As for Needle. |

**Flight model (state.js).** `stepBlimpFlight(sim, { rpm, elevator, rudder, vector }, dt)` turns propeller power into
airspeed (up to 15 m/s, about 30 knots; small blimps cruise at 25 to 35 knots; swiveled props give part of it as lift
instead, up to 2 m/s straight down), the elevators into a climb or descent (at most 4 m/s) and the rudders into a turn that is faster at speed. `cruise(sim, target)` climbs to `target` meters,
holds it and flies a slow circle; with `target` 0 it descends at about 1 m/s, lands and stops the propellers.
`blimpPhase(sim, target, wasAirborne)` names it (`ground`, `climbing`, `cruising`, `descending`, `landed`).

### Walking inside (the walk system)

Darner is the first model with a walkable inside. The walking itself is a small shared module,
`src/common/walk/walk.js`, so later models (and passengers, and other players once multiplayer comes) use the same
rules. It is plain data and math: everything is JSON.

- A **walk space** is `{ floors, solids, doors, seats, flags }` in the vehicle's own frame (meters; yaw 0 faces the
  nose). Floors are rectangles at a height where feet can go (a floor can require an open door or a flag such as
  `ground`); solids and shut doors are boxes you bump into; a step up of up to 45 cm is fine, a bigger drop or rise
  is a wall.
- A **walker** is `{ id, position, yaw, pitch, seat }`. `stepWalker(space, walker, { forward, strafe, turn, look }, dt,
  others)` walks it (sliding along walls, never through them, never into another walker); `sit` takes the nearest
  free seat in reach (or the one you name), `stand` gets up into the aisle; `eyeOf` is where a first-person camera
  goes.
- **Seats** are data: `{ id, role: 'pilot' | 'copilot' | 'passenger', pose, at, yaw, standAt }`, and `seatList` adds
  `occupied` (the walker's id or null).

On the model: `blimp.walkSpace()` (the door as it stands, `ground` from `onGround`), `blimp.seats()`,
`blimp.walkers` / `setWalkers(list)` (save and load, or another player's state), `addWalker(id)` (boards in the
aisle by the door), `walk(id, input, dt)`, `sit(id, seatId?)`, `stand(id)`, `removeWalker(id)`, `setViewer(id)` (that
walker isn't drawn, so the camera isn't inside a head) and `eyeMatrix(id)` (a world camera matrix that rides with the
blimp: sit in a passenger seat during a flight to ride along). Everyone aboard is drawn as a simple figure at high
detail. `pilot: false` leaves the pilot seat empty; `passengers` (0..6) fills passenger seats. The inside (seats,
panel, elevator wheel, pedals, cabinet, cabin light) is built at high detail only; medium shows a dark cabin behind
tinted glass and low shows opaque tinted glass. Multiplayer itself (sending walkers between players) is planned, not
built.

**In the demo:** **Walk inside** (or I) puts the camera at your eyes in the aisle; ↑ ↓ walk, ← → turn, Z X step
sideways, drag to look round, E sits down in the nearest seat or stands up, D opens the door (on the ground you can
walk out, down the step and back in), C changes the number of passengers, [ ] swivel the propellers (G hands them back
to the autopilot) and H stows the nose lines. **Take off** with you seated is the ride-along
view. **Show systems** draws the walk space in the gondola: green where feet can go, orange boxes you bump into.

| Level | Triangles | Draw calls | What it has |
| --- | --- | --- | --- |
| `high` | 25,874 | 98 | The inside of the gondola and the people aboard, 48 x 64 envelope with seam and skin-panel maps, load patches, valves, nose battens, airfoil fins with hinges and bracing wires, duct stators, five-blade propellers, the full suspension. |
| `medium` | 11,350 | 63 | A dark cabin behind tinted glass, 28 x 34 envelope, the main cables, still parts merged. From 110 m. |
| `low` | 2,514 | 32 | Opaque tinted windows (no cut-outs), 14 x 16 envelope, three-blade propellers, no battens, patches or lines. From 280 m. |
| `far` | 2,020 | 28 | The low level clustered on 50 cm. From 650 m. |
| `dot` | 60 | 1 | Two six-sided drums and the gondola, in the blimp's colors. From 1,400 m. |

**How it is built (0.9.2).** Every part is a smooth mesh: the envelope is a body of revolution (a superellipse nose,
widest 40 % back, a long taper to the tail) in a coated fabric (a light clear coat and sheen, no metal) with 24 welded
gore seams and the panel joins in a normal map; load patches and the scalloped curtain line on its underside take
the suspension cables down to hard points on the gondola roof. The fins are lofted symmetric airfoils (NACA 00xx,
about 3.5 % thick) split at the hinge line into the fixed fin and the rudder or elevator. The gondola is lofted from
rounded-rectangle sections that taper into a rounded bow and stern; its wall is an outer and an inner skin 6 cm
apart, joined round every window by a rubber gasket reveal, with the glass at mid-wall and a clear-coated painted
skin with panel seams and rivet rows in a normal map. The ducted propellers sit on streamlined outriggers and swivel
from -30 to 90 degrees. The size is that of the real light passenger blimp class of 130,000 to 150,000 cubic feet
(about 50 m long, 12 to 14 m across, a pilot and six to eight passengers in a gondola of about 7 x 2.3 m); the
numbers come from public descriptions of that class.

**How it was checked (test/darner.test.mjs, test/walk.test.mjs, test/browser-darner.mjs).** The envelope's volume
from its profile is 4,197 m³ with a length-to-width ratio of 4.1 (real blimps are about 4 to 4.5), widest 40 % back,
with a blunt nose (56 % of the radius 5 % back) and no kinks in the profile; the mesh lies on the profile; the
gondola (7.4 x 2.3 m) has 2.0 m headroom and its roof sits 15 to 60 cm under the envelope along its whole length;
the bottom fin is more than 1.5 m over the ground and the tail bumper is the lowest point of the tail; the fins are at
most 5 % thick; the propeller tips are 8 cm inside the ducts and, at every swivel angle (-30, 0, 45, 90 degrees), the
thrust axis turns by that angle, the ducts stay off the gondola wall and the ground and the open door clears the
right engine. The rudders and elevators are checked to move their trailing edges the right way. The lofted gondola
wall is at least 5 cm thick at every station, every pane sits inside the wall in a window band, the cabin floor
crosses no outer-skin triangle (0 of them), every seat and the walk floor are inside the inner skin, and the walk door
matches the door opening. The Fleet blimp livery uv is checked side by side (U nose to tail, V top to bottom) and the
gondola and fins inside their atlas rects; the nose lines end above the ground and stow. The walk tests walk into walls, tables, doors and other people, sit in every seat,
leave by the door only when parked with it open, and round-trip walkers through JSON. In the browser: walking stops at
the walls, the door lets you out and back in, the shell has no holes (no background pixels with the glass made
opaque), sitting in a passenger seat rides along at 80 m, and nothing scrolls or covers the view. A darner is a
darning egg, the smooth egg-shaped form you stretch a sock over to mend it.

## Doily, the flying saucer (made-up fun)

> **Made-up fun.** Doily is a pretend flying saucer for the bonus saucer courses in AvioWeave Ground School. Nothing
> about it is a real aircraft: the glyphs, the light meanings, the anti-gravity and the cover stories are invented,
> friendly and just for fun. A doily is a round piece of lace (the Lace scheme and the petal digits nod to it).

```js
import { buildDoily, stepSaucerFlight, restSaucerFlight, saucerAttitude } from '@lewismoten/avioweave-hangar';
const saucer = buildDoily({ pattern: 'classic' });             // foot pads on y = 0
scene.add(saucer.group);
let sim = restSaucerFlight();
function frame(dt, keys) {
  // flying by the controls (0.11.0): pitch (ahead / back), roll (slide, bank), yaw (spin round), climb (up / down)
  sim = stepSaucerFlight(sim, { pitch: keys.pitch, roll: keys.roll, yaw: keys.yaw, climb: keys.climb }, dt, true);
  saucer.group.position.set(sim.x, 0, sim.z);
  saucer.update({ hover: 1, legs: 0, ...saucerAttitude(sim), beam: keys.beam, lights: 'nav', glyphText: 'HELLO' }, dt);
}
// (the old form still works: stepSaucerFlight(sim, { x, z }, dt) and move: tiltOf(sim))
```

| Field | Range | Default | What it shows (and the course that uses it) |
| --- | --- | --- | --- |
| `hover` | 0..1 or true/false | 0 | Lifts off on anti-gravity to 2.2 m with a gentle bob and wobble; 0 lands on its legs (saucer: landing on the pad). |
| `legs` | 0..1 | 1 | Three telescoping legs with level rubber pads. 0.11.0: they fold away flush into round wells in the underside: going down, two doors on each well swing open first, then the three stages telescope out; going up the other way round, and the shut doors leave only a seam ring. Folding them on the ground floats it up so the pads clear. |
| `ramp` | 0..1 | 0 | 0.12.0: the belly **airstair**: a 3.55 m section of the underside hinges down to about 32 degrees, its treads (flush in it while shut) turn level, handrails stand up on both sides and a short lower flight slides out to the ground: thirteen steps of 17.7 cm rise and 28 cm going, long enough that you walk down it upright. Before 0.12.0: the boarding ramp swings down from the floor, then its extension slides to the ground. 0.11.0: it runs along +x on the back right (z = 2.1), out of the belly iris's way. |
| `beam` | 0..1 | 0 | The tractor beam: a soft green cone from the belly iris to the ground, drifting motes, a glow pool; the ring emitter and the cabin's floor viewport light up (boarding, specimen-selection). It no longer lays crop circles (see `cropComb`). |
| `iris` | 0..1 | 0 | 0.11.0: the belly iris in the middle of the underside: eight blades turn aside and leave a 2.2 m round opening (the cow comes in and goes out through it; `stepCowIntake` gives the timeline). |
| `cropComb` | 0..1 | 0 | 0.11.0: the crop comb, a thin fan of light from under the saucer to the ground out to 11 m on its right; turn the saucer slowly, low, and it lays the pattern (`buildCropCircle` with the sweep). |
| `attitude` | `{ pitch, roll }` degrees | 0 | 0.11.0: extra pitch (+ nose down) and roll (+ right side down, banking) on top of the lean into `move`, up to 30 degrees. |
| `altitude` | 0..40 m | 0 | 0.11.0: climbs above the hover height while hovering (up / down). |
| `thrust` | `{ x, y, z }` -1..1 | from the lean | 0.11.0: the thrust direction for the eight vectoring thrusters round the lower rim: the side away from the push glows and plumes, the nozzles swivel toward the exhaust; hovering lights the ring emitter round the iris with a soft downwash glow. By default it follows the lean, the climb and turns. |
| `inside` | true/false | false | 0.12.0: the camera is inside (a passenger or the pilot): the rooms and decor are built the first time and shown; outside they are hidden (the porthole wall, the spiral stair and the pedestal with the engine room door too), so the outside and Ground School stay light. Also `saucer.setInside(on)`. |
| `cabinLights` | true/false | true | 0.12.0: the ten circular recessed ceiling lights (the cabin light). |
| `engineDoor` | 0..1 | 0 | 0.12.0: the engine room's small door in the front of the pedestal (crew size, 0.62 x 1.35 m). |
| `daysSinceAbduction` | 0..999 | 3 | 0.12.0: the number on the "DAYS SINCE LAST UNPLANNED ABDUCTION" sign by the airstair. |
| `trim` | -1..1 | 0 | Anti-gravity trim: floats up to 1 m higher (+) or lower (-) while hovering; the trim ring under the hull glows green (+) or orange (-). |
| `ringSpin` | 0..1 | 0.25 | How fast the rim band with its light pods spins (1: a turn about every 3 s). |
| `move` | `{ x, z }` -1..1 | 0 | The way it travels: the hull leans up to 12 degrees into it (saucer: tilt to move). |
| `lights` | `{ pattern, colors? }` or a pattern id | `'nav'` (Sim), `'chase'` (Demo) | The rim pods. 0.11.0: `nav`, navigation lights: the pods turn with the band, and the pod passing the pilot's left (-x; the pilot faces -z) glows red until the next one reaches that spot, the one on the right green, the one at the back white. The six signals: `chase`, `pulse`, `all-on`, `greeting`, `peace` (we come in peace), `distress`; and `off`. `colors` replaces the pattern's own (saucer-lights). |
| `glyphText` | text | `'HELLO'` | Written in saucer glyphs on the cockpit screen and round the rim marquee (glyphs). |
| `cloak` | 0..1 | 0 | Fades the saucer to a faint refractive shimmer; at 1 under 25 % of its pixels show. |
| `cloakFailure` | true/false | false | The cloak flickers in bursts and glitches sideways with colored stripes (cloak-failure, blurry-photos). |
| `entryHeat` | 0..1 | 0 | A glowing heat front and bow glow on the leading edge (-z) and a plasma trail streaming back and up (entry). |
| `disguise` | `'none'`, `'balloon'` | `'none'` | Turns into a weather balloon, quickly and a little silly (the saucer squashes, spins and shrinks into a puff; the balloon pops out with a wobble, about a second): a big pale translucent latex balloon 8.7 m across with a narrow neck, a long string, a small orange parachute part way down and a small white radiosonde box with its wire antenna at the bottom; it drifts and bobs, 7.5 m up (balloon-disguise, swamp-gas). |
| `yaw`, `instant` | | | The heading it is drawn at; jump straight to the state. |

**For Ground School (the courses import these, so course and model always agree):**

- `buildDoily(options)`: `{ pattern, second, colors, finish, pilot, guests, mode, level, levels, lodDistances, surfaceDetail }`.
  `pilot: false` leaves the seat empty, `pilot: myCharacter` (any `Object3D`, such as the rigged alien from
  AvioWeave People) sits it at `seatMount` on the high level (the placeholder on the others); 0.11.0:
  `pilot: { high, medium, low }` (one `Object3D` per level: an object can only be in one place, so pass lighter copies
  for medium and low) or `pilot: (level) => Object3D` puts your character on every level, and the far and dot stages
  hide it (`saucer.pilotObjects` lists them); `saucer.seatMount` and `saucer.seatMounts` (`pilot`, `g1`..`g4`) are
  anchors on the body, so they hover and tilt with it. The default pilot is a simple placeholder in the course alien's
  colors (green head, two antennae, navy suit with orange trim), exported as `SAUCER_ALIEN_COLORS`.
- The pilot sits up in the dome (0.9.4): a raised flight deck (`DECK`, 4.33 m over the pads) on a pedestal in the
  middle of the cabin (0.12.0: 2.4 m across on a 1.6 m pedestal, a spiral stair round its back instead of the ladder,
  guard rails round it), the glyph console on it and a low pilot seat sized for the Saucer Academy
  alien (a 0.91 m chibi). `seatMount` is on that cushion (4.45 m), facing -z. From the usual 3/4 view the pilot's head
  and antennae show through the glass. **The rigged alien:** AvioWeave People characters face +Z, so turn yours round
  inside a holder and pass the holder (Doily sets the holder's position and yaw from the seat):

  ```js
  import { loadAcademyAlien } from '@lewismoten/avioweave-people';   // optional: github:lewismoten/avioweave-people#v0.1.1
  const seated = async (lod) => { const a = await loadAcademyAlien({ lod }); const h = new THREE.Group(); a.root.rotation.y = Math.PI; h.add(a.root); a.play('sit'); return { a, h }; };
  const [hi, med, low] = await Promise.all([seated('medium'), seated('low'), seated('low')]);
  const saucer = buildDoily({ pilot: { high: hi.h, medium: med.h, low: low.h } });   // the seat contact lands on seatMount
  // every frame: update the one on the level being drawn: ({ high: hi, medium: med, low }[saucer.level])?.a.update(dt)
  ```

  The hangar never imports AvioWeave People: the alien stays optional, and the API is the same as before.
- Glyphs: `GLYPHS` (every glyph), `GLYPH_LETTERS` (26, each a frame, a mark and dots, with a made-up spoken `name`),
  `GLYPH_DIGITS` (base 8: a ring with 0..7 petals), `GLYPH_MARKS`, `GLYPH_MAP`, `glyphFor(ch)`, `glyphsFor(text)`,
  `cleanGlyphText(text)`, `toSaucerNumber(12)` -> `'14'`, `fromSaucerNumber('14')` -> 12, `glyphPath(glyph)` (an SVG
  path in a 100 box), `glyphSvg(text)`, `drawGlyph(ctx, ...)`, `drawGlyphText(ctx, ...)`, `GLYPH_PHRASES`.
- Rim lights: `LIGHT_PATTERNS` (`{ id, name, colors, meaning }` for each of the six signals, unchanged for the
  light-signals course), `NAV_LIGHTS` and `LIGHT_MODES` (nav first, then the six), `lightFrame(id, t, n, colors,
  { ring })` (one `{ color, level }` per pod; `ring` = the band's turn, for `nav`), `podAzimuth`, `podAt`,
  `distressOn(t)`, `DISTRESS` (three short, three long, three short, then a pause).
- The cow: `buildCow()` returns `{ group, setFloat(0..1, t) }`, a friendly cartoon cow with a bell. 0.11.0:
  `stepCowIntake(state, { beam, airborne, irisY, under }, dt)` is the beam's timeline: the iris opens, she rises
  through it and is aboard (`inside`: hide her; the demo clips her at the iris with a clipping plane as she goes in), the
  iris shuts; the next time the beam comes on she goes back out the same way and is set down where she was
  (return-protocol). Pass its `iris` to `update`.
- Crop circles: `CROP_PATTERNS` (rings, doily, triplet, galaxy), `cropAt(spec, x, z)`, `cropReveal(spec, x, z,
  progress)` (the sweep), `cropArea(spec)`, `cropNight(spec, { crew, rate, nightHours })` (minutes, and whether it is
  done by dawn), `buildCropCircle(spec, { progress, field })` (a flat decal; `mesh.userData.setProgress(p)`). 0.11.0:
  `cropField(spec, x, z)` gives the signed distance to the pattern's edge and the lay, so the picture has smooth
  antialiased edges, stalks swirled round each circle and laid along rings and paths, and a little shade where the
  standing crop leans over; `field: true` adds the standing crop round it.
- Blurry photos: `blurryPhoto(canvas, opts)` returns a canvas (defocus, a shake streak, warm fade, grain, vignette);
  `blurPixels(rgba, w, h, opts)` is the pure version. Render first, or use `preserveDrawingBuffer`.
- Also: `buildLandingPad()`, `stepSaucerFlight` / `tiltOf` / `saucerAttitude` / `hoverPhase`, `gearPose(legs)`,
  `DOILY_IRIS`, `DOILY_THRUSTERS`, `rampFoot()`, `bodyPose`, `cloakLevel(cloak, failure,
  t)`, `rampPose`, `doilyWalkSpace`, and the walk API every walkable model has (`walkSpace()`, `seats()`,
  `addWalker`, `walk`, `sit`, `stand`, `setViewer`, `eyeMatrix`).

**Walking inside.** The round cabin (3.6 m radius, 2 m head room) uses the shared walk system: floors that follow
the round wall, the furniture and seats as solids, a hatch over the airstair that is floor only while the stair is
shut, the airstair's thirteen steps from under the saucer (2 m clear, so you walk under it standing up) into the cabin,
the spiral stair's treads up to the deck, the deck with its rails, and the engine room behind its door. Stand at the
pilot seat's spot on the deck and E sits you in it.

**The inside (0.12.0, Lewis's review).** Built only when the camera goes inside (`state.inside` or
`saucer.setInside(true)`), so the outside costs nothing extra:

- **Boarding:** the belly airstair (above) replaces the steep ramp; you reach the storage behind it over the shut
  hatch, so close the stair behind you once aboard.
- **Up to the deck:** a spiral stair (`DOILY_STAIR`: fourteen 14.5 cm risers, about 44 cm going on the walking line, a
  handrail on the outside) winds round the back of the wide pedestal to the deck. The deck's guard rails go all round
  with one opening at the stair top (`DOILY_STAIR` / `stairTread(k)`). The crew are 0.9 m tall, so under the 1.5 m
  dome a person stoops on the deck: `saucer.eyeLimit(x, z)` keeps a walk camera under the glass, and the demo uses it.
- **The engine room** inside the pedestal, behind a small door: an anti-gravity drive held together with duct tape
  (and a 'DO NOT TAP' note), and the check-engine light, glowing, on.
- **Windows:** a band of portholes round the cabin wall. From outside each is a dark one-way mirror on the hull, so you
  can't see in; from inside you see out.
- **Rooms round the ring** (`DOILY_ROOMS`, `doilyRoomAt(x, z, y)`):
  - the passenger viewing area: the four guest seats, facing the portholes
  - sleeping quarters: a two-high bunk
  - the galley: a glass-door fridge with a paper-bag lunch labeled "XORGATH'S LUNCH — DO NOT TOUCH", a counter, the
    cabin radio and a tip jar
  - storage: shelves of crates, and a tiny broom and dustpan
  - the bovine research station: a comfy stall with hay, hay bales and a water bowl. The beamed-up cow waits there
    while she is aboard (`saucer.cowStallMount`, `stallCow()`).
- **Lighting:** ten circular recessed ceiling lights (`cabinLights`).
- **Decor:**
  - the souvenir wall (cheap souvenirs and photos 'collected around the county'; the captions are a separate,
    swappable data set: `buildDoily({ souvenirs })`, the library default names no real place, the demo passes
    `demo/regional/souvenirs.js`)
  - the bumper sticker "MY OTHER UFO IS A WEATHER BALLOON" on the engine room door
  - fuzzy dice hanging by the pilot's chair
  - a lectern with a big 3-ring binder of crop circle designs
  - a shelf of misunderstood Earth artifacts, a single missing sock among them
  - the "__ DAYS SINCE LAST UNPLANNED ABDUCTION" sign (`daysSinceAbduction`)
  - a lost-and-found box beside the complaint box, which is mounted directly over a paper shredder
  - the tip jar

  All text is drawn on canvas textures, in one atlas (one draw for every label).
- **The cabin radio** (demo, `demo/radio.js`): four stations Xorgath considers Earth's highest form of
  psychological warfare: smooth jazz, hold music (with random announcements, the music ducked under them), lo-fi
  hold and 1980s aerobics. The music is Lewis's own. Nothing loads with the page: the station list (`radio.json`) is
  fetched the first time the radio is switched on while you are inside, then one track at a time. The repo ships it
  **silent** (a placeholder, `demo/radio/README.md` has the pack format) until Lewis approves the pack by ear; to try a
  pack from elsewhere, open the demo with `?radio=<pack url>`. Library side: `DOILY_RADIO_STATIONS`,
  `saucer.setRadioDisplay({ on, name, freq, playing })` lights the set's dial.

**The outside (0.11.0).** Panel seams and flush rivet rows on the painted hull, and a few different metals over it:
darker riveted titanium caps round the dome and round the iris, a blue anodized ring, a brushed stainless band
(roughness and normal maps, plus real rivet heads at high), louvered vents, access panels with fasteners and a latch,
twelve recessed amber lights under it, and the fuel filler on the top by the rim (it takes a teaspoon of starlight; its
label is a ring of saucer glyphs, a spoon and a star, no words).

**In the demo:** H hovers or lands (also **Take off / Land**); ↑ ↓ pitch (fly ahead / back), ← → roll (slide and
bank), Z X yaw (spin round; it banks into turns), PgUp PgDn (or . ,) up and down; B the beam, C the cow, J the crop comb
(Shift+J the next pattern), D the ramp, 1 the nav lights, 2-7 the six signals, 9 lights off, Q the cloak, F (or
**Blurry photo**) the blurry photo; the Flight group in the side panel lists the flying keys, and every key is in
[The demo](#the-demo). (The demo has no gamepad support yet, so flying is keyboard only.) A landing pad sits under
it. **Show systems** draws the cabin's walk space. The pilot is the rigged Saucer Academy alien from
[AvioWeave People](https://github.com/lewismoten/avioweave-people) by default (0.11.0): a pinned copy (0.1.1, MIT, its
LICENSE and ASSETS beside it) in `demo/vendor/avioweave-people@0.1.1/`, medium detail on Doily's high level and low
detail on its medium and low levels (Doily's placeholder at far and dot); untick **Academy alien pilot** for the
placeholder, `?alien=low` for low detail everywhere, `?alien=off` to start with the placeholder. It plays `sit` with
the `idle` clip's breathing and head moves added on top of the upper body, blinks, and its antenna springs bounce when
the saucer moves. If it can't load (offline, a missing file) the box unticks, says 'not available' and the placeholder
keeps flying. Shift+4 (dome) is a close-up of the seated pilot through the glass; Shift+2 looks over the pilot's
shoulder at the console.

| Level | Triangles | Draw calls | What it has |
| --- | --- | --- | --- |
| `high` | 33,465 | 97 | (0.12.0, outside; inside 44,239 triangles and 172 draw calls with the rooms and decor) The cabin (floor with the hatch, wall, ceiling, four guest seats, light), the raised flight deck in the dome (pedestal, guard rails, leather pilot seat, console with the glyph screen), the pilot and guests, a 96 x 38 hull with seams and fasteners, the finishes with normal and roughness maps and real rivet heads, the gear wells as real recesses, the eight-blade iris, the fittings. |
| `medium` | 11,456 | 49 | A simple flight deck and the pilot under see-through glass, 48 x 19 hull, a fainter seam layer, roughness maps, the fittings, still parts merged. From 45 m. |
| `low` | 5,301 | 40 | See-through dome with the pilot on a simple deck, 24 x 9 hull, plain finishes; lights, legs, doors, iris, thrusters, ramp and every effect still work. From 120 m. |
| `far` | 4,203 | 36 | The low level clustered on 30 cm (your own pilot character hides). From 320 m. |
| `dot` | 56 | 1 | An eight-sided lens and the dome, in the saucer's colors. From 900 m. |

(0.12.0: the inside's rooms, decor, porthole wall, spiral stair and pedestal count only while the camera is inside. 0.11.0: 34,547 / 11,304 / 5,398 / 4,266 / 56. Before 0.11.0: 27,935 / 7,526 / 3,232 / 2,606 / 56 triangles. The counts are with Doily's placeholder pilot; the
demo's Academy alien adds about 44,000 triangles on high (medium detail) and 29,000 on medium and low (low detail).)

**How it was checked (test/doily.test.mjs, test/browser-doily.mjs).** The cabin's ceiling is under the hull all round
and its floor above the underside; a person walks under the middle with 25 cm to spare and up the ramp with their
head under the hull until it is through the hatch (checked every 5 cm); the pads stand on the ground with the legs
down and tuck more than 1.4 m up when folded; the open ramp's tip reaches the ground (within 6 cm) clear of the legs
and the shut panel is flush with the floor. The 26 letters all look different, the digits have 0..7 petals, numbers
convert both ways, and every light pattern looks different on the rim; distress flashes three short, three long,
three short. In the browser every state field changes the picture, cloak at 1 leaves under 25 % of the saucer's
pixels and a failure flickers, the cow floats up in the beam and comes back down, a paint change keeps the camera,
and walking inside stops at the flight deck's pedestal.

**The pilot in the dome (0.9.4, test/doily-pilot.test.mjs and browser-doily.mjs).** In 0.9.3 the pilot sat on the
cabin floor, 1.9 m under the dome's rim, so from outside the dome looked empty. The fix raised the pilot onto the
flight deck and widened the dome (4.9 m across, 1.5 m tall; it was 4.5 x 1.45 m) so its rim sits farther in front of
the pilot. Rays from the demo's 3/4 camera to 35 points on the alien's head (its measured sit pose) and both antenna
balls now all arrive with nothing opaque in the way: 35/35 and 2/2 (0/35 on 0.9.3); the same for the placeholder's
head and antenna balls, and from the dome view. The antenna balls stay more than 0.3 m under the glass. In the
browser the Academy alien is sampled through its sit + idle loop (8 poses, every second vertex): no point in the
console, the deck, the seat back or the seat sides, nothing sinks more than 3 cm into the cushion, and its hips rest
on the cushion top (within 3 cm); the head moves with the idle breathing and a boing makes the antenna tips lag.

## Needle: how believable it is

Lewis asked whether Needle would fly. Its proportions sit in the normal light-single range (span 10 m, aspect ratio
about 7.1, taper 0.65, 15 % to 12 % thick foils, 6 degrees of dihedral, tail volumes about 0.52 horizontal and 0.041
vertical, a 1.86 m propeller). 0.6.1 fixed the rest; each item has a test in test/needle-061.test.mjs:

- **Propeller ground clearance** 23.6 cm static (14 CFR 23.925 asks at least 18 cm, 7 in, for a nose-wheel
  airplane): longer main and nose legs (0.79 m) and a 0.93 m propeller radius.
- **Incidence and washout**: the wing sits at +1.5 degrees at the root and -1.0 degrees at the tip (2.5 degrees of
  washout, turned about the quarter chord); the stabilizer at 0, 1.5 degrees below the root.
- **Cabin**: the wing stops at the fuselage side wall, 1 cm inside the skin, and the spar runs under a carpeted
  carry-through hump below the front seats, as on real low-wing singles; no wing is visible inside the cabin.
- **Wheel wells and doors**: the main wheels fold inward into a recess in each wing underside (a wheel bay and a slot
  for the leg, the lower skin cut away over them, dark unpainted walls), covered by an inner door and a door on the
  leg; the nose wheel folds back into a well in the lower nose behind two doors. The nose wheel steers with the
  rudder pedals (25 degrees each way, gear down only).
- **Nose and spinner**: the cowl's nose bowl curves into a round lip 1 cm outside a 50 cm ogive spinner; the
  spinner's base continues the bowl's line, and the two cooling inlets sit in the curved bowl.
- **Lights** follow the real coverage (14 CFR 23.1385-23.1401: red and green forward through 110 degrees to their own
  side, the white tail light 140 degrees aft, strobes and the beacon wide) and the airframe hides them; from the
  cockpit the pilot sees no tail light, tail strobe or beacon, and the wingtip lights only as small dim points, with
  the strobe flash lighting the wing. The beacon is a slim housing no wider than the fin tip with a 5 cm lens.
- **Mass and balance** (`src/models/needle/balance.js`): the first estimate put the center of gravity at -13 % to +5 %
  of the mean aerodynamic chord (MAC): far too nose-heavy. Shortening the nose 0.4 m (engine, cowl and propeller moved
  aft) and putting the battery in the tail cone was not enough on its own (4 % to 17 %), so the wing also moved 0.2 m
  forward and the main wheels sit at 50 % of the local chord. Result:

| Occupants | Fuel | Mass (kg) | CG (% MAC) | Tip-back angle | On the nose wheel |
| --- | --- | --- | --- | --- | --- |
| 1 | full (130 kg) | 802 | 15.4 | 24.0 deg | 18.8 % |
| 1 | minimum (25 kg) | 697 | 13.7 | 24.6 deg | 19.8 % |
| 4 | full | 1033 | 26.5 | 16.0 deg | 12.6 % |
| 4 | minimum | 928 | 26.5 | 15.7 deg | 12.6 % |

The masses are generic estimates, not data for a real airplane: propeller and spinner 25 kg, engine (a 180 hp
four-cylinder, dry with accessories) 150 kg, mount, cowl, firewall and oil 30 kg, fuselage structure and interior 130
kg, wing structure 135 kg (at 40 % MAC), tail surfaces 32 kg, main gear 40 kg, nose gear 18 kg, avionics and systems
20 kg, battery 15 kg (aft, in the tail cone, as many retractables do for balance), occupants 77 kg each (the FAA
standard adult, AC 120-27F), 180 L of fuel in the inboard wings. MAC 1.42 m, its leading edge at z -1.44. The test
keeps every loading within 12-32 % MAC, the tip-back angle at least 15 degrees and the nose wheel's share 8-20 %.

## Mask liveries (AeroWeave designs) on Needle

Needle also takes AeroWeave mask liveries: a design folder with `livery.json` and four mask rectangles (wing
2048 x 768, body 2048 x 512, nose 768 x 512, fin 1024 x 1024). It is an extra option on top of the patterns:

```js
import { buildNeedle, loadLiveryDesign, loadLiveryAtlas } from '@lewismoten/avioweave-hangar';
const plane = buildNeedle();
await plane.applyDesign('liveries/C09-Tailored-Tip/livery.json');   // or setDesign(design, await loadLiveryAtlas(design))
plane.setDesign(null);                                               // back to the procedural pattern
```

- Paint = mask.r * primary + mask.g * accent + mask.b * base, worked out in linear color in the skin and surface
  shaders. The masks go into one atlas texture (NoColorSpace, clamp-to-edge, with gutters so mipmaps never bleed).
- UV islands in the design's source coordinates: wings and stabilizers (top and bottom, left and right) run root
  (at the fuselage) to tip and leading to trailing edge; the cowling sides (`nose`) and the fuselage aft of the cowl
  (`body`) run forward to aft and roof to keel; the fin and rudder run leading to trailing edge and tip to root. The
  livery.json flips and screen edges are checked against these islands for every surface (test/livery-design.test.mjs).
- Every triangle belongs to one island, so seams (nose to body, the wingtip caps, the fin root) never smear.
- The registration moves into the design's `bodyID` box and is drawn on its own, so it reads left to right on both
  sides. Parts a design does not cover (spinner trim, fairings, gear doors) take its base color.
- All five stages of detail wear it (the far stage and the dot take its colors). `MODELS.needle.paint.livery` declares the surfaces and assets.
- Both catalog formats work: the first batch (version 1) and **Fleet** (version 2: five aircraft types, a default
  "key colors" and a `colorful` palette per type, rotations and wrap modes). Transforms follow the Fleet rule: the
  stored image is rotated clockwise first, then flipped, so `surfaceMatrix(surface)` (display -> source, a 2x3
  matrix) undoes the flips and then the rotation; a surface's own `matrix` wins. Needle's islands use the standard
  airplane layout; a design whose airplane surfaces say otherwise is remapped through its matrices
  (`designRemap`, `remapLiveryUV`).

### The livery picker and the AvioWeave Liveries site

The demo's **Liveries** tab (next to Keys) loads designs live from the AvioWeave Liveries site. Both are project
sites on `lewismoten.github.io`, so by default it reads `../avioweave-liveries/catalog.json` on the same origin and
takes thumbnails and masks straight from there: no livery images are copied into the hangar or its Pages.

- Search by id, name, collection or series; the grid shows only designs for the shown model's aircraft type.
- Colors: **Key colors** (the red / blue / white mask key), **Colorful** (the design's alternate palette) or
  **Custom** (the Base / Primary / Accent pickers; moving a picker while a design is on switches to custom).
  **Off**, or any pattern / color set / scheme key, goes back to the procedural paint.
- Another liveries site: `?liveries=<url>` in the address, `window.AVIOWEAVE_LIVERIES = '<url>'` before the demo
  loads, or `demo.liveries.setBase(url)`. `?livery=C09&palette=colorful` opens with a design on.
- If the catalog can't load (for example before the liveries site is public), the tab says "Liveries not
  available" and everything else keeps working.
- **Live link with the gallery.** The gallery sends its selection on `BroadcastChannel('avioweave-livery')` and
  stores it in `localStorage['avioweave.livery.selection']` as `{ id, type, palette | colors: { primary, accent,
  base }, registration }` (`palette`: `default`/`key`, `colorful` or `custom`). The hangar reads the stored one on
  load and listens to both; a selection for another aircraft type switches to a model that wears it, if there is
  one. Each message is noted in the tab's log (and the console).
- Models: Needle wears `airplane` designs. Whorl (`helicopter`) and Bobbin (`paraglider`) don't yet: Fleet's
  helicopter and paraglider surfaces need their own UV islands on those models (Bobbin's canopy has 48 cells, Fleet's
  strips 32), so the tab says so for them.

Pure helpers for other pages: `liveriesBase`, `loadLiveryCatalog`, `filterCatalog`, `findDesign`,
`designFromRecord(entry, catalogUrl, { type, palette, colors })`, `paletteColors`, `resolveSurface`,
`thumbnailUrl`, `normSelection`, `LIVERY_CHANNEL`, `LIVERY_SELECTION_KEY`.

## Using the models from another page

`src/index.js` is the public entry, and it has no page or demo dependencies. A page on another path of the same
site (the AvioWeave Liveries gallery at `/avioweave-liveries/`) can import it straight from the hangar's Pages
site with no build step. It imports `three` by its bare name, the same way the demo does, so the page **maps
`three` with an import map**: to its own copy of three.js (0.160 or newer), or to the hangar's. Use one copy of
three for the page and the models.

```html
<script type="importmap">{ "imports": { "three": "../avioweave-hangar/demo/vendor/three.module.min.js" } }</script>
<script type="module">
  import * as THREE from 'three';
  import { MODELS, buildModel, loadLiveryCatalog, designFromRecord } from '../avioweave-hangar/src/index.js';
  const cat = await loadLiveryCatalog('./');                       // this site's catalog.json
  const model = buildModel('needle', { registration: 'NWEAVE' });  // MODELS.needle.aircraftType === 'airplane'
  scene.add(model.group);
  if (model.wearsLiveries) await model.applyDesign(designFromRecord(cat.designs[0], cat.url, { type: MODELS.needle.aircraftType, palette: 'colorful' }));
  model.setDesign(null);                                           // the procedural paint again
</script>
```

- `MODELS[id]`: `{ name, kind, type, aircraftType, description, modes, paint, build }` (`type` is a short one-line
  description such as 'high-wing trainer', used on the README picture cards since 0.10.1); `aircraftType` is the AvioWeave
  Liveries type (`needle` airplane, `whorl` helicopter, `bobbin` paraglider). `liveryTypeOf(id)` gives the type a
  model can wear today (or null); `modelForLiveryType(type)` the model for a type.
- Every built model has `wearsLiveries`, `setDesign(design | null)`, `applyDesign(design | url)` and
  `setDesignColors(colors)`. On a model that doesn't wear its type yet, `setDesign(null)` is fine and a design is
  refused with a clear error.
- test/browser-liveries.mjs checks this from a page served at `/avioweave-liveries/` on the same server.

**Stable from 0.6.0.** The entry's exports, `MODELS` fields, the model factories and the livery methods above keep
working in every later release; a breaking change to any of them needs a major version bump (to 1.0.0, then 2.0.0).

## The shared paint system

Every model wears paint the same way (`src/common/paint.js`):

- One set of colors `{ base, primary, accent }` and three roles: **base** (`colors.base`, the main color),
  **stripe** (`colors.primary`, the main stripe and pattern color) and **accent** (`colors.accent`, thin stripes,
  checks, trim). `roleColor(colors, role)` reads one.
- One shared list of color sets (`PALETTES`, the same fourteen as `LIVERY_PALETTES`): 'next color set' steps through
  the same list on every model.
- `MODELS[id].paint` declares `roles` (which parts take each role), `patterns`, `second` (`{ label, patterns }`:
  Needle's wings, Whorl's blade tips, Bobbin's underside), `presets` (named schemes) and `registration`. `paintProblems(decl)` checks one;
  `normModelLivery(decl, livery)` fills in a livery for it; a built model's `paintParts()` lists the meshes that take
  each role.
- Side patterns (`SIDE_PATTERNS`, `sideBands`, `sidePaintAt`, `drawSidePaint`): Needle's six plus `checker-band` and
  `belly-band`, for any body painted from the side in Needle's u (nose to tail) / v (keel to top) layout.

## About the name

Avio represents aviation, while Weave represents both the World Wide Web and the interconnection of individual
cockpit components into a unified experience. The models keep the thread theme: a **needle** pulls the thread
through (and suits a sleek plane that tucks its wheels away), a **spindle** is the rod that spins thread, and a
**bobbin** is the spool a loom's thread winds on. The default tail number, NAVIO, is a nod to AvioWeave too.

## Quick start

Install it straight from GitHub (it is not on the npm registry):

```sh
npm install three github:lewismoten/avioweave-hangar#v0.8.1
```

or in `package.json`: `"@lewismoten/avioweave-hangar": "github:lewismoten/avioweave-hangar#v0.8.1"`.

With a bundler (Vite, webpack, esbuild) just import it. Without one, map `three` with an import map and point at the
files (copy `src/` anywhere you like):

```html
<script type="importmap">{ "imports": { "three": "./vendor/three.module.min.js" } }</script>
<script type="module">
  import * as THREE from 'three';
  import { buildNeedle } from './vendor/avioweave-hangar/src/index.js';

  const plane = buildNeedle({ registration: 'NAVIO', mode: 'sim' });   // the AvioWeave paint scheme
  scene.add(plane.group);                      // a THREE.LOD: five stages of detail in one object
  plane.group.position.set(0, -plane.groundY, 0);   // stand it on y = 0

  function frame(dt) {                          // dt = seconds since the last frame
    plane.update({
      gear: { nose: 1, left: 1, right: 1 },     // 1 = down, 0 = up
      rpm: 2300,
      lights: { nav: true, beacon: true, strobe: true },
      blink: true,
      controls: { aileron: 0, elevator: 0, rudder: 0 },
      flaps: 0, trim: 0, canopy: 0,
    }, dt);
    renderer.render(scene, camera);
  }
</script>
```

Every frame you hand `update()` what the airplane *should* be doing; the model moves its parts there at a believable
speed (flaps take about three seconds to go all the way down, the canopy about two seconds). Leave a field out and it uses
the default (gear down, everything off, controls centered).

## Looks: Realistic and Show systems (`mode`)

Every hangar model has two looks, chosen with the `mode` option or live with `plane.setMode('sim' | 'demo')`. The demo
calls them **Realistic** (`'sim'`) and **Show systems** (`'demo'`), in the **Look** group at the top of the side panel
(key M): "Show systems: heaters glow and control surfaces move farther so you can see them." It is a display choice,
not a heat switch; the API values stay `'sim'` and `'demo'`.

| | `'sim'` Realistic (default) | `'demo'` Show systems |
| --- | --- | --- |
| Meant for | A game or simulator: only what you would see on the real airplane | Teaching and device demos: extra visuals that explain what a switch does |
| Pitot heat | Nothing to see (a real heated pitot tube looks the same hot or cold) | The tube glows orange, with heat shimmer |
| De-ice boots | The rubber boots on the wings, stabilizer and fin inflate and deflate | The boots inflate *and* glow blue, the windshield tints blue |
| Prop heat (`propHeat`) | Plain black heater boots on the inboard leading edge of each blade | The blade boots glow blue, stopped or turning, with a blue ring on the blur disc |
| Trim tab, ailerons, elevator, rudder | Their real angles | Swung 1.5 times further (`DEMO_SWING`), so small moves are easy to see. `view.surfaceDeg` and `view.tabDeg` still report the real angles; `view.shownDeg` has what is drawn |
| Flaps, gear, lights, flash rates | Real | The same (never exaggerated) |

`view.highlights` tells which demo-only visuals are showing (`{ pitotGlow, deIceGlow }`). Prop heat and de-ice are separate
switches: the boots switch lights the wing and tail boots only. The AvioWeave device demos
(switch panel, throttle quadrant) build in demo mode; the hangar demo starts in sim mode.

Model frame: meters; the nose points toward **-Z**, up is **+Y**, the right wing is **+X**. The wheels touch at
`plane.groundY` (about 0.08 m), so move the group by `-groundY` to stand it on the floor. Span 10 m, length 7.85 m with
the spinner.

## The parts of an airplane, in plain words

You don't need to have flown to use the model. Here is what each moving part and light is for, and which field of
`update()` moves it.

| Part | What it does in a real airplane | `update()` field |
| --- | --- | --- |
| **Ailerons** | Hinged strips on the back edge of each wing, near the tips. They move opposite ways: one up, one down. The wing with the lowered aileron lifts more, so the airplane **rolls** (tips one wing down) to turn. | `controls.aileron` -1 (roll left) .. 1 (roll right) |
| **Elevator** | The hinged back half of the small horizontal tail wing. Up tips the tail down and the nose up: it **pitches** the nose up or down. Pulling the control wheel back raises it. | `controls.elevator` -1 (nose down) .. 1 (nose up) |
| **Rudder** | The hinged back part of the upright tail fin, moved by the pilot's feet. It swings the nose left or right: **yaw**. Pilots use it with the ailerons to keep turns smooth. | `controls.rudder` -1 (nose left) .. 1 (nose right) |
| **Trim tab** | A strip on the back 40% of the left elevator, from near the body to past the middle. Holding the nose at the right angle by hand all flight is tiring, so the pilot sets trim: the tab moves the *opposite* way to the elevator, and the air pushing on it holds the elevator where it was set. **Trim holds the nose** so the pilot can let go. | `trim` -1 (nose down) .. 1 (nose up) |
| **Flaps** | Panels on the back edge of the wings, near the body, that hinge down. Down, they let the wing lift more at slow speed, so the airplane can land slower and steeper. Up for cruising. | `flaps` 0 (up) .. 1 (30 degrees down) |
| **Cowl flaps** | Two small doors under the engine cover. The engine is cooled by air flowing through the cover; opening them lets more hot air out (on the ground and in climbs), closing them keeps the engine warm in cruise. | `cowlOpen` 0 .. 1 |
| **Landing gear** | The wheels. "Retractable" means they fold away after takeoff to cut drag: here the main wheels fold inward into the wings and the nose wheel folds back into the nose, with doors that open and close around them. | `gear.nose`, `gear.left`, `gear.right` 0 (up) .. 1 (down) |
| **Sliding canopy** | The clear bubble over the cockpit. The front part (the windscreen) is fixed; the rest rolls back on two rails along the top of the body so people can step in from the wing, and forward again to close. Pilots often taxi with it open a little for air. | `canopy` 0 (shut) .. 1 (open) |
| **Wheel fairings** | Smooth covers over the wheels that cut drag. Here they are small enough to fold away with the wheels. | (always there) |
| **Propeller** | Turned by the engine, it pulls the airplane forward. Starting, it turns slowly (the starter motor cranks it); running, it spins too fast to see, so the model shows a blurred disc. The tips are painted (white on the AvioWeave scheme, yellow on the others) so people can see a turning propeller. | `rpm` |
| **Navigation lights** | Steady lights that show other pilots which way you are pointing: **red on the left wingtip, green on the right**, white on the tail. Seeing red on the left and green on the right means the airplane is coming toward you. | `lights.nav` |
| **Beacon** | A red flashing light on top of the fin. It is turned on before the engine starts and means "this airplane is running, stay clear". One flash every 1.2 s (50 a minute). | `lights.beacon` (+ `blink: true` to flash) |
| **Strobes** | Very bright white flashes on the wingtips and tail, so other aircraft can see you from far away. A quick double flash every second (60 a minute). | `lights.strobe` (+ `blink: true` to flash) |
| **Taxi light** | A wide, dim light on the nose gear leg for driving around the airport. It folds away with the gear, so it only shines when the nose gear is down. | `lights.taxi` |
| **Landing light** | A narrow, bright light in the left wing's front edge that reaches far ahead, for takeoff and landing. | `lights.landing` |
| **Panel light** | Lights the instrument panel and the cabin at night (warm white). | `lights.panel` |
| **Avionics** | The radios and navigation boxes in the middle of the panel; their displays glow red. | `avionics` (both), `avionicsBus1` (upper stack), `avionicsBus2` (lower stack and autopilot) |
| **Pitot heat** | The pitot tube under the left wing measures airspeed from the air rushing into it. Ice could block it, so it has an electric heater. A real one shows nothing when it is on, so sim mode shows nothing; demo mode makes it glow orange with heat shimmer. | `pitotHeat` |
| **De-ice boots** | Black rubber strips on the front edges of the wings and tail with air tubes inside. Switched on, air swells the tubes for a couple of seconds to crack ice off, then sucks them flat again, over and over. Both modes show the boots swelling (about 2 cm on the tubes) for 2.4 s every 6 s; real systems wait a minute or more between cycles. Demo mode also makes them glow blue. | `deIce` |
| **Propeller heat** | Electric heaters in the propeller blades' roots that keep ice off them. Nothing to see on a real airplane or in either mode; the state is there for your systems. | `propHeat` |

## API

```js
import { buildNeedle, buildModel, MODELS, VERSION } from '@lewismoten/avioweave-hangar';
```

### `buildNeedle(options)` (also exported as `buildRetractablePlane`; `buildModel('needle', options)` does the same)

| Option | Default | Meaning |
| --- | --- | --- |
| `registration` | `'NAVIO'` | The tail number painted on both sides (see Paint). |
| `pattern` | `'avioweave'` | Body paint: `'avioweave'` (two swooshes from the nose up into the fin), `'stripes'`, `'swoosh'`, `'two-tone'`, `'ribbon'` or `'chevron'`. |
| `wingPattern` | `'avioweave'` | Wing and tail paint: `'avioweave'` (colored wingtips and fin top, a stripe up the fin), `'classic'`, `'tip-bands'`, `'stripes'`, `'two-tone'`, `'checker'` or `'sunburst'`. |
| `mode` | `'sim'` | `'sim'` (realistic only) or `'demo'` (extra visuals that explain; see Sim and demo modes). |
| `colors` | red and navy on white | `{ base, primary, accent }`, each `0xRRGGBB` or a CSS color (`'#0b6e4f'`, `'rgb(11 110 79)'`, `'navy'`). |
| `paint` | drawn for you | A ready-made fuselage texture (`THREE.Texture`) or canvas, 1024 x 256 (see Paint). |
| `level` | `'auto'` | Which level of detail to show: `'high'`, `'medium'`, `'low'`, or `'auto'` (switch by camera distance). |
| `levels` | all three | Build only some levels, e.g. `['high']` or `['low']`, to save memory. |
| `lodDistances` | `{ medium: 25, low: 70, far: 200, dot: 800 }` | Where each stage starts with `level: 'auto'`: meters from a 50-degree camera (a narrower lens or zoom stretches them, 0.6.6). |
| `trimTabColor` | the primary color | Paint the trim tab another color, e.g. `0xff9f1c` to make it easy to spot. |
| `jacks` | `true` | Show the three stands that hold it up in a hangar (so the gear can swing). |

### What it returns

| Member | Meaning |
| --- | --- |
| `group` | The `THREE.LOD` to add to your scene (same object as `lod`). |
| `update(state, dt)` | Move everything toward `state` over `dt` seconds. Returns `view`. |
| `view` | What is shown right now (see below), handy for HUDs and tests. |
| `setLevel(level)` | `'high'`, `'medium'`, `'low'`, `'far'`, `'dot'`, `'auto'` (or 0 .. 4). |
| `level` / `levelChoice` | The level being drawn / what was asked for (`'auto'` or a fixed level). |
| `lodStats()` | `{ high: { triangles, drawCalls, distance }, medium: ..., low: ... }` for what each level would draw now. |
| `setLivery({ registration, pattern, colors }, paint?)` | Repaint everything (all levels). |
| `setColors({ base, primary, accent })` | Change some colors, keep the rest. |
| `setPattern(name)`, `setWingPattern(name)`, `setRegistration(text)` | Change one thing. A tail number that could be real is replaced by NAVIO. |
| `setMode('sim' \| 'demo')` / `mode` | Switch the look at once (redraws with the last state) / the current one. |
| `livery` | The livery in use (colors as numbers). |
| `setJacks(on)` | Show or hide the hangar stands. |
| `anchors` | Named `Object3D`s at interesting places (`cabin`, `canopy`, `doors`, `propeller`, `cowl`, `pitot`, `flaps`, `ailerons`, `elevator`, `trimTab`, `rudder`, `mainGear`, `noseGear`, each light), for labels or effects. |
| `lamps` | The light lenses and glow sprites, by name (for aiming your own spot lights). |
| `groundY` | Height of the wheels' bottoms in the model frame. |
| `levels` | Each level's own parts (`levels.high.parts.flaps.left` etc.), if you want to reach in. |
| `bounds` | `{ length, span }` in meters. |

### `update(state, dt)`: the state

| Field | Range | Default | Notes |
| --- | --- | --- | --- |
| `gear` | `{ nose, left, right }` 0..1 | all 1 (down) | In between = the leg is moving. The doors open first, then the leg swings. Your code decides how fast the gear travels. Leave it out to keep the last position. |
| `rpm` | 0 and up | 0 | Below ~250 the blades turn at their real speed; above ~750 a disc only. |
| `lights` | `{ nav, beacon, strobe, taxi, landing, panel }` true/false | all off | |
| `blink` | true/false | false | true: the beacon and strobes flash at the real rates above. false: they glow steadily. |
| `avionics`, `pitotHeat`, `deIce`, `propHeat` | true/false | false | The boot cycle starts when `deIce` turns on. `avionics: true` means both avionics buses on. |
| `avionicsBus1`, `avionicsBus2` | true/false | follow `avionics` | (0.6.4) Each avionics bus on its own, as on a typical light single: bus 1 lights the upper radio stack (COM/NAV 1, transponder), bus 2 the lower one (COM/NAV 2, audio panel, autopilot) and the autopilot's amber mode strip beside it. Each bus has its own red cabin light (bus 1 high, on the glareshield and canopy; bus 2 low, on the knees and floor), so the glow with both is about 1.5 times either alone. In the demo, 7 is bus 1 and Shift+7 bus 2 (0.6.5), and the Cabin view (Shift+4) looks at the panel from behind the seats. An unset bus follows `avionics`; `normState` reports `avionics` true when either bus is on. |
| `cowlOpen` | 0..1 (or true/false) | 0 | Travels in about half a second. |
| `cabinBright` | 0 and up | 1 | Scales the cabin lights (try 2 in daylight). |
| `controls` | `{ aileron, elevator, rudder }` -1..1 | 0 | Full travel: ailerons 18 degrees, elevator 22, rudder 25. Each travels fully in a third of a second. |
| `flaps` | 0..1 | 0 | 1 = 30 degrees, about 10 degrees a second. Notches are up to you (the demo uses 0, 10, 20, 30 degrees). |
| `trim` | -1..1 | 0 | 1 = the tab 20 degrees down (nose-up trim); the elevator settles 5 degrees up with it. |
| `canopy` | 0..1 | 0 | 1 = the hood rolled 62 cm back (and lifted 3.5 cm to clear the body). |
| `doors` | a number, `{ cabin }` or `{ left, right }` | 0 | The 0.1 and 0.2 name: opens the canopy as far as the largest value. |
| `instant` | true/false | false | Jump straight there (no travel), e.g. for the first frame. |

Numbers outside a range are clamped and anything missing or nonsense falls back to the default, so `update()` never
throws on bad input. `normState(state)` (exported) shows exactly what the model will use.

`view` has `gear`, `doors` (the *gear* doors, `{ nose, left, right }`), `canopy` (0..1), `canopyOpen`, `cabinDoors` (both = the canopy, for older code), `rpm`, `propDisc` (0..1 blur),
`lights` (what you asked, plus `taxiShining`), `lit` (each lamp right now, including flash phase), `cowlDeg`,
`flapDeg`, `tabDeg`, `controls`, `surfaceDeg` (real angles), `shownDeg` (drawn angles), `pitotHeat`, `deIce`,
`propHeat`, `boots` (0 flat .. 1 inflated), `mode`, `highlights`, `livery` and `level`.

## Levels of detail (LOD)

**Five stages of detail: three built levels (high, medium, low) for close up, plus two simple far-away stages (a
silhouette, then a dot) so distant aircraft stay cheap.** Far-away aircraft cover only a few pixels, so drawing them in
full detail would waste the graphics card. Every model keeps all five inside one `THREE.LOD` (`far` and `dot` are made
from the low level, since 0.6.6) and picks one each frame by its size on screen. Needle and Whorl switch at 25, 70,
200 and 800 m; Bobbin and Tatting (big wings) at 40, 110, 260 and 900 m; Skein (21 m tall) at 70, 180, 420 and
1,400 m. The README's model table says the same per model, and test/readme-stages.test.mjs checks it against the code.

| Level | Triangles | Draw calls | What it has |
| --- | --- | --- | --- |
| `high` | 28,850 | 165 | Everything: smooth curves, the cabin under the canopy (seats, instrument panel, radio stack, control wheels, lining, spar carry-through), inflating de-ice boots on the wings, stabilizer and fin, wheel wells and doors, a steerable nose wheel, canopy rails, antennas, rim details, a 14-station sculpted propeller with heater boots. |
| `medium` | 7,924 | 100 | Same shape with about a quarter of the segments; a simple cabin in the same colors under the same clear glass (no white skin, nothing sunk into it), no antennas, a 6-station propeller; parts that never move merged into one mesh per material. Keeps the paint, the tail number, the wells and the boots. |
| `low` | 1,294 | 19 | Simple tapered shapes; the body keeps its paint and the wings and tail keep the wing paint picture (the same upper and lower pictures, never stretched across the leading or trailing edge), the black boot bands (matte rubber, their own mesh) and prop boots, the rest has colors baked in; the canopy is opaque tinted glass shaded to match the detailed levels' glass over the cabin. Still moves its gear, propeller, flaps, control surfaces and trim tab, and shows every light as a glow. The canopy hood slides. No tail number, cowl flaps or pitot tube; the wheel fairings (0.6.2) are 18-facet shells in the fairing color. |
| `far` | 876 | 19 | (0.6.6) The low level with its vertices clustered on a 30 cm grid (about a pixel at 200 m). Same meshes, same materials, same paint and design, lights and animation; thin parts (blades, struts, skids) keep their width; parts under 30 cm drop out. |
| `dot` | 60 | 1 | (0.6.6; outline 0.6.7) A crude outline of the model in a few boxes (Needle: body, tail cone, wing, tailplane and fin, so it reads as the T of an airplane; Whorl: cabin, boom and the three main blades; Bobbin keeps the 20-triangle blob, which matches the paraglider's look better), two-toned like the model (each vertex takes the mean color of the surfaces facing its way, read from the paint picture or design), plus the lit lights as glows of at least 6 pixels. |

Whorl: high 24,378 / 94, medium 6,404 / 63, low 1,478 / 36, far 1,006 / 29, dot 60 / 1. Bobbin: high 24,504 / 90,
medium 8,038 / 40, low 1,564 / 30, far 1,316 / 23, dot 20 / 1 (lines hidden).

**Switching (0.6.6).** The stage follows the model's size on screen, not raw distance: the distances (`medium` 25,
`low` 70, `far` 200, `dot` 800 m; Bobbin 40 / 110 / 260 / 900) are for a 50-degree vertical field of view, and a
narrower lens or `camera.zoom` stretches them, so a zoomed-in camera keeps the detail. Each threshold has a 10 %
hysteresis band (5 % either side): a model sitting on a threshold doesn't flicker between two stages.
`setLevel('far' | 'dot')` fixes a stage like the others; `plane.stages` lists them, `plane.level` says which is shown.

**Colors never change between stages.** far uses the low level's own materials. test/browser-lod.mjs renders low
and far at 200 m (260 m for Bobbin) for Needle (default, Charcoal & Gold, the Monarch design), Whorl (default and a
preset) and Bobbin: mean color within 2 levels, pixel count within 5 %. At the dot distance it compares the "ink"
(coverage x color against the sky) of low and dot: within 18 % for every case (the test allows 30 %).

Every level shows the same colors in the same places (0.6.1): the boot bands come from one description
(`boots.js`), the wing pictures are chosen per triangle, and test/browser-needle.mjs renders high, medium and low from
the same camera for every scheme, wing pattern and two Fleet liveries and compares the mean color per region.
0.6.2 was the Whorl review release plus Needle's nose, gear and tail-number paint; 0.6.3 adds the surface-detail
layer (below) and fixes Bobbin's cage and speed bar; 0.6.4 splits the avionics into two buses; 0.6.5 makes the split
plain to see (panel layout, autopilot strip, demo keys, Cabin view); 0.6.6 adds the far and dot stages and
screen-size switching; 0.6.7 is a Needle polish release from Lewis's review (below). Instanced far pools for crowds
are still to come.

**0.6.7 polish.** Needle: the painted spinner wears the body paint's roughness and metalness and no longer glows (it
read brighter than the cowl); the canopy sits in a matte black rubber seal, wider at the back where the hood meets the
body; the nav lights light the skin round them (one short-range point light each at high and medium, `NAV_GLOW`);
trim moves only the elevator and its tab (the tab moves opposite the elevator: that is how a trim tab works); at speed
the blades fade out and the blur disc thins as the rpm climbs, so the painted tips show only as a faint ring; the dot
stage is an outline. Whorl: the low level's door windows follow the door's curve (a flat window let the skin show
through as a white line) and the blades keep their dark color at low and far (low had no rings at the tip band, so the
band's color ran down the whole blade). The demo's side column now runs model, paint (with the tail number), view and
camera, then the systems, with the level-of-detail table last.

**0.6.8 Bobbin.** Foot takeoff and landing (`onGround`, `view.launch` with named phases and root-motion speed; the
demo's Take off / Land button and G), the pilot optional (`pilot: false`, `setPilot`) with `seatMount`, brake-handle
and speed-bar anchors for an app's own character (and a `seatMount` on Needle and Whorl), the harness back pad
reclined away from the pilot and clear of the frame, and the paramotor rebuilt from shared modules
(`src/common/ultralight/`: launch cycle, pilot rig, powerplant) with a four-segment cage joined by sleeves, a reduction
drive and engine mount, every frame part touching another; tests: test/bobbin-068.test.mjs, test/crew-anchors.test.mjs,
test/browser-flight.mjs.

**0.6.9 Tatting.** The weight-shift trike, its hang glider and cart variants (their own section near the top), with the trike engine added to
the shared powerplant module (`engine: 'trike'`) and the foot-launch cycle reused for the hang glider.

**0.7.0 Skein.** The hot-air balloon (its own section near the top), a flight model with a sightseeing autopilot,
and Fleet balloon liveries (mask atlases per aircraft type: `LIVERY_ATLASES`, `atlasFor(type)`).

**0.8.0 Darner.** The blimp (its own section near the top) with a walkable gondola, and the shared walk system
(`src/common/walk/walk.js`: walk spaces, walkers, doors, seats, all JSON). Fleet blimp liveries are not mapped onto
Darner yet.

**0.8.1 Needle exhaust stain.** Two short stainless exhaust stacks now leave the lower cowl just ahead of its aft
edge (4.4 cm across, tips 7.5 cm below the belly, 3.1 cm or more from the cowl flaps and nose gear doors at every
pose), heat-tinted from blue-violet near the cowl through bronze and straw to plain steel at the lip. Behind them a
faint, well-kept soot stain streaks aft along the belly and up the lower side (the airflow carries it), drawn in the
surface layer: over any paint or livery, on the high and medium levels only, and only while Surface detail is on.
Measured on a real GPU behind the stacks: 8 % darker on white paint, 15 % on charcoal, 9 % over a mask livery,
8 % at medium, 0 at low; clean skin elsewhere unchanged. `plane.setStain(false)` shows a factory-fresh belly. The
surface layer itself moved to `src/common/surface-detail.js` so every model can reuse it (Needle's
`surface-detail.js` re-exports it). Tests: test/needle-081.test.mjs, test/browser-needle-081.mjs.

### Surface detail (0.6.3)

A close-up layer over the paint, separate from it, so any scheme or livery looks painted onto real panels
(Needle's layout in `src/models/needle/surface-detail.js`; since 0.8.1 the shared machinery, stamps, shader and
switch live in `src/common/surface-detail.js` for every model). It is generated in code at load (about half a second, once), with no image
files.

- **Maps in Needle's own uv spaces.** The fuselage map is 2048 x 512 and the wing/tail/fin map 2048 x 1024. Each has
  a cavity channel (seams darken the paint a little), a roughness offset, a metalness channel and a normal map
  (recessed seams, slightly raised fastener heads). The content, with positions in meters in `PANEL` and
  `WING_PANEL`:
  - cowl: the firewall seam at the cowl's aft edge, the upper/lower split line with quarter-turn fasteners (bare
    stainless), and the oil door;
  - fuselage: butt lines at 0.35, 1.6, 2.35 and 3.3 m, a lap line and the wing-root fairing edge;
  - plates: a tail-cone inspection plate, a rough step plate and a hand-hold plate;
  - bare metal: antenna base plates and a static port;
  - wing: rib and spar joints, the root seam, a fuel cap with a metal rim, underside inspection plates and a rough
    non-slip walkway on the root;
  - tail: joints on the stabilizer and fin;
  - light wear: a faint exhaust stain behind the stacks (0.8.1, a soot channel tinted warm grey), belly grime,
    grime by the gear.
  Most light-aircraft rivets are flush, so none are drawn. The hinge gaps are real geometry already.
- **Order.** Paint first, then the tail number (and its panel), then the seams. The tail number samples the same
  fuselage map, so a seam runs through the letters the way it would through real paint.
- **Finish per color slot.** `livery.finish = { base, primary, accent }`, each `'gloss'` (the default), `'satin'`,
  `'matte'` or `'metallic'`; set it with `plane.setFinish({ primary: 'metallic' })`. It follows the mask under each
  pixel (procedural patterns are drawn a second time in pure red, green and blue to get it). Charcoal & Gold has
  metallic silver and gold. In schemes it is an optional field, `primary-finish=metallic accent-finish=metallic`
  (only non-gloss slots are written; older v1 readers skip it). The liveries gallery's selection message may carry
  `finish` too.
- **Metal and rubber.** Struts, the fork, axles, hubcaps, hubs, the pitot and a polished spinner become bare metal
  (metalness 1). Tires and boots get duller (roughness 0.92).
- **Environment.** A small dim studio with two soft boxes, drawn in code (`environmentTexture()`, 256 x 128, nothing
  to license), so gloss and metal show reflections.
- **Clear coat.** Gloss and metallic paint get a clear coat (MeshPhysicalMaterial twins of the painted materials,
  swapped in only while the layer is on). It goes on every level, not just high: its reflection changes the color a
  little, and the LOD rule keeps colors the same at every level. Measured on an RTX 3080 Ti, swapping the skin and
  surfaces to clear-coated physical materials made no measurable difference (3.06-3.38 ms either way), so it stays.
- **Levels.** High gets everything. Medium gets a fainter cavity and the flat finish values (no roughness, metalness
  or normal maps). Low gets the finish values only. Every level gets the same environment, so colors match.
- **Switch.** Use `buildNeedle({ surfaceDetail })` (default on), `plane.setSurfaceDetail(bool)` or `view.surfaceDetail`.
  In the demo it is the Look group's "Surface detail" box (default on; `?detail=off` starts with it off). Off is
  pixel-identical to 0.6.2: test/browser-surface.mjs renders 0.6.2 and 0.6.3 side by side for three liveries and
  four views and compares every pixel.
- **Measured.**
  - Mean airplane luminance changes at most 6 % on vs off.
  - Seams are 9-32 levels darker than skin 6 cm away (vs at most 10 without the layer).
  - The gloss highlight peak rises from 191 to 255.
  - No extra draw calls; about 0.2 ms a frame on the GPU (see the release notes).
- Whorl has its own layout on the same layer since 0.8.3, Bobbin since 0.8.4 and Tatting since 0.8.5 (see their sections). The other models
  get theirs when they are next touched; until then the demo box does nothing on them.

### Bobbin fixes (0.6.3)

- **Cage clear of the propeller.** The main hoop rings the prop plane 8 cm outside the blade tips. The spokes run from
  the frame to a front ring 14 cm ahead of the prop plane, and straight struts at the hoop's radius join the front
  ring, the hoop and a rear ring. The net sits on the rear ring, 16 cm behind the prop plane. test/bobbin-063.test.mjs
  measures at 36 prop angles: the closest part is the hoop, 6.4 cm from a blade, on every level (target at least
  5 cm). In 0.6.2 the spokes crossed the prop disc.
- **The feet push the speed bar.** At 0 the feet rest and the bar hangs 4 cm in front of the toes. From 0 to 0.3 the
  feet lift and the heels hook onto the bar with the knees bent. From 0.3 to 1 the knees extend and the bar goes
  forward and down with the heels on it. Two-bone IK, the knee bending up. Measured: heel on the bar within 2 cm at
  0.5 and 1, bone lengths constant, no step over 3.5 cm per 2 % of travel, legs clear of the seat board. The seat
  board sits 2 cm lower to give the thighs room.

### Paint on the nose, gear and tail number (0.6.2)

- **Cowl and nose.** Every painted surface ahead of the cowl's aft edge (the nose bowl into the spinner, the inlet
  surrounds, the cowl flaps) wears the design's `nose` picture. Its u runs along the cowl's surface (arc length of
  the side profile, `noseU()` in livery-uv.js), not straight along z, so the forward-facing bowl gets its share of
  the picture instead of one smeared first column; u = 1 at the aft edge meets the body's u = 0, so a continuous
  design has no seam (measured: at most 2 levels across it). 0.6.0/0.6.1 painted the cowl's front face and the inlet
  surrounds flat base white and the cowl flaps grey.
- **Gear doors and cowl flaps** take the skin they close against: the nose doors the fuselage paint, the main and
  strut doors the wing's underside, each mapped where it sits closed, so with the gear up the paint lines up (both
  paint systems).
- **Wheel fairings** take one scheme color, `livery.fairing` / `plane.setFairing()`: `'auto'` (default; the dominant
  color on the lower body near the gear, falling back to base), `'base'`, `'primary'`, `'accent'` or a color. The
  same on every level (the low level now has fairings too).
- **Spinner**, `livery.spinner` / `plane.setSpinner()`: `'auto'` (default; procedural patterns as before: primary on
  swoosh and two-tone, base on AvioWeave, polished metal otherwise; a mask livery: the dominant color of its nose
  picture just behind the spinner), `'metal'`, `'base'`, `'primary'`, `'accent'` or a color.
- **Tail number from the liveries' registration slot** (AvioWeave Liveries registration interface v1,
  `src/common/registration.js`): the clean body picture by default (`body: 'original'` for the old one), the letters
  laid out in the design's slot, the text color picked for at least 4.5:1 contrast (WCAG) against every paint under
  the letters, and a backing panel in the base color hugging the text when `backing` is `'auto'` and no color
  reaches it (`'none'` never, `'panel'` always). `plane.setRegistrationStyle({ backing, textColor })` overrides the
  design ('default' = the design's own). The layout runs in meters on the airplane so letters keep their shape (the
  body picture is stretched about 2:1). The procedural patterns use the same rule on a fixed slot between the wing
  and the stabilizer, and Whorl on its tail boom. `view.registration` reports the text color, contrast and backing.
  Drawn over the paint; the 0.6.3 seam layer goes over it.
- **Real registrations.** N-numbers by the FAA's rules (N47AW, N12345, N1234Z) and prefix-dash marks (C-GABC,
  G-ABCD, D-EABC) are accepted; NAVIO stays the default.

One visibility source per light (`halo.js` over `visibility.js`) drives the halo, its bright core and the lens' lit
color on every level, once per frame and camera; halos are never frustum-culled, so `view.lightSeen` (per level) is
always what the last camera saw. A light the airframe or the seat back hides shows no halo and no lit lens.

Counted with the demo's starting state (gear down, nav lights and beacon on); each lit light adds a sprite or two,
so the numbers change a little with what is switched on. `plane.lodStats()` gives the live numbers.

Guidance:

- **One airplane the player looks at** (a hangar, a cockpit game, a menu): `level: 'high'`.
- **A few airplanes around an airport**: `level: 'auto'` (the default). Medium starts at 25 m, low at 70 m, far at
  200 m and dot at 800 m (for a 50-degree view; screen size decides); change them with `lodDistances`.
- **Many airplanes** (traffic, parked rows): `levels: ['medium', 'low']` or just `['low']`, to skip building the
  cabin at all.
- All levels share one paint texture and keep the same outline and colors, so the switch is hard to spot. The low
  level adds the paint texture and one merged mesh; everything else is a few small moving parts.

## Paint

- `colors.base` is the body color, `primary` the main stripe, wingtips, elevator and rudder, `accent` the thin second
  stripe (the "trim" color in paint talk). `swoosh` also paints the fin and spinner primary, `two-tone` the spinner.
- Fourteen ready-made color sets (`LIVERY_PALETTES`): AvioWeave (white, navy, sky blue) first, then the original six
  on light bases; each light set is followed by one on a colored base, so stepping through them alternates.
- Named paint schemes (`LIVERY_PRESETS`): `AvioWeave` (the default: white with a navy and a sky-blue swoosh from
  the nose up into the fin, matching wingtips and fin top, white spinner and propeller tips) and
  `classic red and navy` (the 0.1 and 0.2 default: stripes, classic wings). Pass one as the livery:
  `buildNeedle({ ...LIVERY_PRESETS[1] })`.
- `wingPattern` paints the wings and tail: `classic` (primary tips, ailerons, elevator, rudder), `tip-bands`,
  `stripes`, `two-tone` (colored undersides), `checker` and `sunburst` (rays from the wing roots). They are drawn
  on one 1024 x 512 picture (`drawSurfacePaint`, regions in `SURFACE_REGIONS`) that every level uses.
- The tail number is drawn in the livery color that contrasts most with the base: dark marks on light bases,
  light marks on dark ones.
- **Tail numbers** (0.6.2): real formats are accepted. US N-numbers follow the FAA's rules: N, a first digit 1-9,
  at most five characters after the N, at most two letters and only at the end, no I or O (N1, N47AW, N12345,
  N1234Z). Other countries use the ICAO style: a one- or two-character prefix, a dash and 1-5 letters or digits
  (C-GABC, G-ABCD, D-EABC, VH-ABC). Made-up N marks (N, then a letter or 0: NAVIO, N0WRN) still work, and NAVIO
  stays the default; anything else falls back to it. `isValidRegistration(text)`, `isRealRegistration(text)`.
- Your own fuselage art: a 1024 x 256 canvas or texture where x runs from just behind the spinner (left) to the tail
  end (right), and y from the top of the body (top) to the keel (bottom) at each point along the length. Both sides
  of the airplane use the same picture. `drawPaint(ctx, livery)` draws the built-in patterns in that layout, and
  `paintAt(pattern, u, v)` tells which color is where.

## The demo

`index.html` + `demo/` (GitHub Pages friendly, no build step). One model in a hangar, picked from the **Model** list
(or `#whorl` / `#bobbin` in the address), driven only by the keyboard and not wired to any hardware. Each model has its own key
list in the side panel; Needle's keys:

The keys are in outlined groups in the side panel (each heading opens and closes its group):

| Group | Key | Does |
| --- | --- | --- |
| **Look** (top) | M | Realistic / Show systems: "Show systems: heaters glow and control surfaces move farther so you can see them." |
| **Engine** | Space | Start / stop the engine |
| | 7 | Avionics bus 1 (upper radio stack) |
| | ⇧7 | Avionics bus 2 (lower radio stack and autopilot) |
| **Gear and doors** | G | Landing gear up / down (the doors open and close around it) |
| | D | Slide the canopy open / shut |
| | C | Cowl flaps open / shut |
| | J | Jacks under the wings |
| **Flight controls** | ← → | Ailerons (hold) |
| | ↑ ↓ | Elevator: nose down / up (hold) |
| | Z X | Rudder: nose left / right (hold; also steers the nose wheel) |
| | F / Shift+F | Flaps down / up one notch |
| | [ ] / T | Trim nose down / up / center (the NOSE DN .. NOSE UP bar shows it) |
| **Ice protection** | 8 | Pitot heat: heats the airspeed probe |
| | H | Prop heat: heats the propeller blades |
| | 9 | De-ice boots: inflates rubber boots on wings and tail |
| | | Visible in Show systems; realistic look shows nothing, like a real plane. |
| **Lights** | 1 | Navigation lights |
| | 3 | Strobes |
| | 2 or B | Beacon (B only ever toggles the beacon) |
| | 5 | Landing light |
| | 4 | Taxi light |
| | 6 | Panel light |
| **Paint** | P / W / K L / Y | Next body pattern / next wing pattern / previous and next color set (colors only, the pattern stays) / next named scheme (Shift+Y back) |
| | R | Edit the tail number (paints as you type; Enter or leaving the box applies; Esc leaves) |
| **View and camera** | V / 0 | Detail level: cycle high, medium, low, far, dot / back to automatic |
| | S | All five stages of detail side by side |
| | N | Dim hangar / daylight |
| | Shift+1 .. Shift+6 | Camera: nose close-up, tail and elevator, left wing, cabin, three-quarter view, top view |
| | Shift+arrows | Pan the camera |
| | = / − | Zoom in (down to 0.8 m) / out |
| | O | Reset the camera |

Whorl's groups: Look; Engine; Doors; Flight controls; Searchlight; Lights; Paint; View and camera. Space starts or stops the engine (the rotor spools up and coasts down), D slides the cabin doors,
Shift+D swings the pilot doors, arrows are the cyclic (they tilt the rotor disc), Z X the pedals, [ ] turn the
searchlight, { } tilt it, T centers it, 4 lights it, 1 2 3 5 6 7 nav lights, beacons, strobes, landing light, cabin
light and avionics; the side panel's LIGHT L .. LIGHT R bar shows where it points. P / W / K L / Y paint it (body
pattern, blade tips, color set, scheme), and the camera, detail, side-by-side and tail number keys work as for Needle.

Bobbin's groups: Look; Engine; Flight controls; Lights; Paint; View and camera. **G takes off or lands on foot** (the
**Take off / Land** button under the brake bar does the same; beside it the phase, e.g. `flaring 40%`, a progress bar
and the **Show pilot** box). ← and → pull the left and right brakes (hold), ↓ both (a flare), ↑ the speed bar, Space starts or
stops the paramotor, E takes it off or puts it back, 1 nav lights, 3 strobe; the side panel's L BRAKE .. R BRAKE bar
shows the brakes. P / W / K L / Y paint the canopy (pattern, underside, color sets back and forth, scheme).

Tatting's groups: Look; Paint; View and camera; Engine and type; Control bar and feet; Lights. **E switches trike ->
hang glider -> cart -> powered parachute**, **G (or the Take off / Land button) takes off or lands** (the trike climbs away or settles; the
hang glider runs and launches or flares and lands), ↑ pushes the bar out (climb), ↓ pulls it in (dive), ← → roll
(the bar moves the other way), Z X steer the nose wheel, Space starts the engine (trike), 1 wingtip lights, 3 strobe;
the ROLL L .. ROLL R bar shows the bar's roll. #tatting in the address opens it.

Skein's groups: Look; Paint; View and camera; Burner and flight; Basket; Lights. #skein opens it.

| Group | Key | What it does |
|---|---|---|
| **Burner and flight** | Space (hold) | Burner: heats the envelope air, so the balloon climbs (or stops sinking) |
| | ↓ (hold) | Parachute vent: the crown vent opens and spills hot air, so the balloon sinks faster |
| | G | Sightseeing autopilot: take off and cruise at 60 m, or land (also the Take off / Land button) |
| | H | Pilot lights |
| | ← → | Turning vents: the balloon turns slowly (the TURN L .. TURN R bar) |
| **Basket** | C, D | Number of passengers; standing or seated |
| | B | Basket door on or off (most baskets have toe holes only) |
| **Lights** | 3, 6 | Strobe; instrument light |

Space or ↓ while the autopilot flies hands control back to you at once, as a real pilot simply takes over (the
autopilot no longer fights your vent with the burner). The readout shows who flies (`auto` or `manual`), the phase,
the height and the vertical speed in m/s (`manual · climbing 46 m ↑5.0`); press G again to give it back to the autopilot.

Doily's groups (made-up fun): Look; Paint; View and camera; Flight; Beam and boarding; Lights and glyphs; Cover
stories; Walk inside. #doily opens it.

| Group | Key | What it does |
|---|---|---|
| **Flight** | H | Hover or land on the pad (also the Take off / Land button) |
| | ↑ ↓, ← → | Pitch (fly ahead / back) and roll (slide and bank) while hovering; the hull leans into its travel and the thrusters on the far side fire |
| | Z X | Yaw: spin round left / right (it banks into turns) |
| | PgUp PgDn (or . ,) | Up / down (climbs up to 30 m over the hover) |
| | [ ] T | Anti-gravity trim: sink, float higher, center (the SINK .. FLOAT bar) |
| | Space, G | Rim band spin; landing legs |
| **Beam and boarding** | B, C | Tractor beam; the friendly cow (the belly iris opens, she rises through it and is aboard; the next beam brings her back out and sets her down) |
| | J, ⇧J | The crop comb: a slow, low turn that lays the crop circle (the beam no longer does); the next pattern |
| | D | Boarding ramp |
| **Lights and glyphs** | 1, 2-7, 9 | Navigation lights (red left, green right, white aft); the six signal patterns (chase, pulse, all on, greeting, we come in peace, distress); lights off |
| | 8 | Next glyph phrase on the screen and marquee |
| **Cover stories** | Q, ⇧Q | Cloak; cloak failure (flickers) |
| | A, U | Entry heat; weather-balloon disguise |
| | F | The blurry photo (also the Blurry photo button; Escape closes it) |
| **Walk inside** | I, E, Z X | Walk inside (the arrows walk; the rooms are built and shown); sit or stand; step sideways (outside, Z X yaw) |
| | ⇧I, ⇧E, ⇧T | Inside: the cabin lights; the engine room door; the cabin radio (off, then the four stations, then off) |

With the mouse: drag to turn, right-drag or Shift-drag to pan, scroll to zoom (zoom out to watch the level of
detail switch). Three color pickers set the base, primary and accent colors by hand. The side panel shows each
level's triangles and draw calls and what the current frame cost. Nothing is drawn over the 3D view.

Earlier versions had B switch between steady and flashing lights, which read as "B makes things faster"; there is
no speed control. The demo always flashes the beacon and strobes at the real rates.

## Keeping copies in sync (no build step)

The AvioWeave device demos (switch panel, throttle quadrant) are static pages, so they keep a copy of this package's
files in `demo/vendor/avioweave-hangar/`. Each lists the package in its `package.json` (from GitHub, pinned to a tag)
and has `npm run sync-hangar`, which copies the installed package there and writes its version; a unit test there
fails if the copy ever differs from the installed package. To update a demo: bump the tag, `npm install`,
`npm run sync-hangar`, commit.

## Tests

```sh
npm test                                     # unit tests: paint, tail numbers, state, flash rates, boots, keys, seats, propeller, every model, the walk system
python3 -m http.server 18761 &
NODE_PATH=/path/to/node_modules node test/browser-demo.mjs http://127.0.0.1:18761/ shots/
NODE_PATH=/path/to/node_modules node test/browser-models.mjs http://127.0.0.1:18761/ shots/   # Whorl and Bobbin
NODE_PATH=/path/to/node_modules node test/browser-livery.mjs http://127.0.0.1:18761/ shots/   # mask liveries on Needle
NODE_PATH=/path/to/node_modules node test/browser-liveries.mjs [liveries folder] shots/       # picker + gallery link
NODE_PATH=/path/to/node_modules node test/browser-needle.mjs http://127.0.0.1:8080/ shots/    # Needle 0.6.1 review checks
NODE_PATH=/path/to/node_modules node test/browser-darner.mjs http://127.0.0.1:18761/ shots/   # Darner: walking inside, the door, riding along
NODE_PATH=/path/to/node_modules node test/browser-doily.mjs http://127.0.0.1:18761/ shots/    # Doily: every state field, nav lights, gear wells, iris and cow, crop comb, balloon, thrusters, walking inside
NODE_PATH=/path/to/node_modules node test/browser-doily-inside.mjs http://127.0.0.1:18761/ shots/ [pack url]   # Doily's inside: rooms, portholes, lights, cow stall, radio
NODE_PATH=/path/to/node_modules node test/browser-spindle.mjs http://127.0.0.1:18761/ shots/  # Spindle: doors, flaps, trim, engine, lights, LOD stages, fit at 1280 x 700
NODE_PATH=/path/to/node_modules node scripts/model-images.mjs http://127.0.0.1:18761/        # the README's model pictures (docs/models)
NODE_PATH=/path/to/node_modules node test/browser-needle-081.mjs http://127.0.0.1:18761/ shots/   # Needle exhaust stain and stacks (real GPU: Vulkan)
NODE_PATH=/path/to/node_modules node test/browser-whorl-082.mjs http://127.0.0.1:18761/ shots/    # Whorl surface detail (real GPU: Vulkan)
NODE_PATH=/path/to/node_modules node test/browser-bobbin-polish.mjs http://127.0.0.1:18761/ shots/ # Bobbin cloth, pilot, parts (real GPU: Vulkan)
```

test/browser-liveries.mjs runs its own server that mimics `lewismoten.github.io`: this repo at `/avioweave-hangar/`
and a liveries folder (default `test/fixtures/fleet`, three quarter-size Fleet designs; pass the full Fleet batch to
try all of them) at `/avioweave-liveries/`. It picks designs in the picker and checks the rendered wingtip colors for
key, colorful and custom palettes, sends selections from a second page over BroadcastChannel and localStorage,
checks a missing liveries site degrades quietly, and imports the public entry from a page at
`/avioweave-liveries/` to build every model. The Fleet fixtures are for tests only; the demo never serves them.

test/browser-needle.mjs renders the same camera at high, medium and low for every scheme, wing pattern and two
Fleet liveries and compares the mean color per region (wing leading edge, mid and trailing edge, tail, fin, fuselage,
canopy; limit 24 of 255 per channel, worst 15 in 0.6.1); traces every wing-colored pixel seen from the seats back to
its wing point (none may be inside the cabin); drives prop heat with the M and H keys stopped and running on every
level; checks which lights a night viewer sees from the cockpit, the front left and behind; and saves the review
screenshots.

The browser test (Playwright, headless Chromium with SwiftShader) presses every key and checks what moved, checks
that nothing scrolls at 1440x760 and 1280x700, that triangle counts go strictly down from high to medium to low,
that the level switches with camera distance, that the tail number editor redraws the marks, and that there are no
console errors. It also checks the trim tab's travel and indicator, flash counts, sim/demo glows, boot swelling,
camera views, panning and zooming, color sets, wing patterns and typing a tail number. It saves screenshots of each
level, the canopy open, nose and propeller close-ups, the cabin, the trim tab at full travel, boots inflated and flat,
each wing pattern, a custom paint and the side-by-side lineup. The seat check (every seat corner inside the body)
runs in node with three.js (`npm install` brings it in as a development dependency).

## Where it came from

- **Needle** started as the 3D airplane in the AvioWeave Switch Panel demo (first committed there on 2026-12-27,
  "one 3D quarter view of a retractable-gear airplane next to the panel"). The AvioWeave Throttle Quadrant demo kept a
  copy of the same files and added flaps and a trim tab next to it. Moving it here gives one copy both demos install.
  The hangar added the levels of detail (three built, later five stages), the cabin doors, ailerons, elevator, rudder, flaps and trim tab as
  real cut-out surfaces on hinges, free color picking, tail number editing and flashing lights.
- Its paint contract (the five patterns, six color sets and the 1024 x 256 side-view texture layout) is shared with a
  different airplane model, a high-wing trainer, in a sister project, so both can wear the same skins. No geometry
  was shared: Needle's shape is its own code.
- Built in a white room: from the public three.js documentation, published airfoil math and general, public
  knowledge of how small airplanes work. No other project's models, code or drawings were copied, and no
  manufacturer's documents were used.

## Credits

- [three.js](https://threejs.org/) (MIT License, three.js authors): the 3D engine. The demo carries a copy of r170
  (`demo/vendor/three.module.min.js`, with its license in `demo/vendor/three-LICENSE`).
  Since 0.9.4 the demo also carries r170's `GLTFLoader.js` and `BufferGeometryUtils.js` (same license) in
  `demo/vendor/addons/`, for the import map's `three/addons/`.
- The Academy alien pilot in the demo: [AvioWeave People](https://github.com/lewismoten/avioweave-people) 0.1.1 (MIT
  License, Lewis Moten), the Saucer Academy alien, a pinned copy of its module, medium and low GLBs, LICENSE and
  ASSETS.md in `demo/vendor/avioweave-people@0.1.1/` (see VERSION.md there). The library itself never imports it.
- Doily's cabin radio (0.12.0): music and voice by Lewis Moten (AI-generated, used with permission), pack v1. It is
  added to `demo/radio/` once Lewis approves it by ear; until then the radio ships silent. No third-party audio.
- Doily's souvenir captions in the demo (`demo/regional/souvenirs.js`): public places in Warren County, Virginia;
  no businesses, brands or logos.
- Spindle's geometry: ported from the county simulator's `plane-v2.js` / `kit.js` / `prop-disc.js` (county-sim
  7f18db6, MIT License, Lewis Moten), the same author's original code.
- Wing and tail sections use the published NACA four-digit airfoil equations (thickness and camber formulas from US
  government research reports, public domain).
- Anticollision light flash rates: 14 CFR 25.1401(c) and the pre-2017 14 CFR 23.1401(c) ("an effective flash
  frequency of not less than 40, nor more than 100, cycles per minute"), from the eCFR
  (https://www.ecfr.gov/current/title-14/section-25.1401) and govinfo.gov's 2014 edition of part 23.
- How pneumatic de-ice boots and heated pitot tubes work: the FAA's public Pilot's Handbook of Aeronautical
  Knowledge (FAA-H-8083-25), chapter on aircraft systems (ice control).
- Blimp layout and numbers (a length about four times the width, a + or X tail with rudders and elevators, ducted
  propellers on outriggers, a gondola under the envelope, cruise at 25 to 35 knots): general public descriptions of
  non-rigid airships, including the FAA's Airship Design Criteria (FAA-P-8110-2). Darner's shape and layout are its
  own.
- The body's cross-section is a superellipse (a rounded square between a circle and a box); its outline along the
  length is a Catmull-Rom spline through eleven made-up stations.

## License

MIT, see [LICENSE](LICENSE). Copyright (c) 2026 Lewis Moten.
