# AvioWeave People 0.1.1 (vendored)

A pinned copy for the hangar demo's Academy alien pilot (Doily's default pilot since hangar 0.11.0), taken from the tag
`v0.1.1` of https://github.com/lewismoten/avioweave-people (commit 3b21d1ab), unchanged:

- `src/index.js` (the loader: `loadAcademyAlien`, `Character`)
- `dist/academy-alien-medium.glb` (46k triangles, 3.3 MB): the pilot on Doily's high level
- `dist/academy-alien-low.glb` (29k triangles, 2.5 MB): the pilot on Doily's medium and low levels (and on every level
  with `?alien=low`). The 5.2 MB high GLB is left out to keep the repository small; asking for `lod: 'high'` here
  fails and the demo keeps the placeholder pilot.
- `characters/academy-alien/character.json`, `package.json`, `LICENSE` (MIT), `ASSETS.md` (where the model came from).

The hangar library never imports this folder. To move to a newer people release, replace the folder with the new
tag's files (`git archive vX.Y.Z src/index.js dist/academy-alien-medium.glb dist/academy-alien-low.glb LICENSE
ASSETS.md package.json characters/academy-alien/character.json`), rename it, and update PEOPLE_VERSION in demo/main.js.
