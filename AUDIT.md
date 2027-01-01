# Audit (2027-01-01)

## npm placeholder (`0.0.0-stage`)
`npm view @avioweave/hangar versions` shows `0.0.0-stage, 0.12.0` — same
placeholder-publish artifact as the other repos in this batch. Confirmed
cosmetic only: `dist-tags.latest` on the real registry
(`https://registry.npmjs.org/@avioweave%2fhangar`) is `0.12.0`, the real
content. `npm install @avioweave/hangar` / `github:avioweave/hangar#vX.Y.Z`
both resolve correctly. No action needed; the stray version is immutable
and harmless.

## Git content: real, not a stub
Fresh `git clone` of `main` (HEAD `3248ca4`, latest tag `v0.12.0`) confirms
a large, mature three.js vehicle-model library — the org's flagship repo:
8 built models (Needle, Spindle, Whorl, Bobbin/Tatting variants, Skein,
Darner, Doily), each with shape/livery/state/LOD code under
`src/models/<name>/`, shared systems in `src/common/` (walk/interior
system, LOD stages, surface-detail shaders, livery catalog math), plus
`scripts/model-images.mjs` (auto-generated README gallery cards) and a
spindle build-plan doc. 19 MB repo, deep commit history through many
tagged patch releases.

## Tests: real, passing
Fresh clone, `npm ci` + `npm test` (node --test test/*.test.mjs only,
excludes the Playwright browser-*.mjs scripts per the repo's test-budget
convention):
```
tests 292
pass  292
fail  0
```
Covers real numeric geometry (prop-cage clearances in cm at 36 blade
angles, gear-up poke-through, canopy travel, walk-space collision for 5+
distinct walkable interiors, rotor/hub tolerances to 1mm, surface-detail
shader on/off pixel-identity, LOD triangle budgets, livery UV/registration
math) — exactly the numeric-evidence style this repo's own conventions
demand, not placeholder assertions. Full run took ~3.5 min (within the
repo's documented generous-timeout expectation for this suite).

## Live Pages demo: verified, no console errors
`https://avioweave.github.io/hangar/` — Pages status `built`, HTTP 200.
Loaded with a persistent error/console hook (CDP
`Page.addScriptToEvaluateOnNewDocument`): zero errors on initial load, and
zero errors switching through all 8 models in the model picker (Needle,
Spindle, Whorl, Bobbin, Tatting, Skein, Darner, Doily) — each one builds,
renders, and tears down cleanly with no thrown exceptions or rejected
promises.

## Bugs found
None. No fixes needed this pass.

## Items for Lewis's decision
- None beyond the harmless npm `0.0.0-stage` placeholder noted above.
