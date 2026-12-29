# AvioWeave People 0.1.0 (vendored)

A pinned copy for the hangar demo's 'Academy alien pilot' toggle (Doily), taken from the tag
`v0.1.0` of https://github.com/lewismoten/avioweave-people (commit 799ac581), unchanged:

- `src/index.js` (the loader: `loadAcademyAlien`, `Character`)
- `dist/academy-alien-medium.glb` (the demo's default, 46k triangles, 3.3 MB) and `dist/academy-alien-low.glb`
  (`?alien=low`, 29k triangles, 2.5 MB). The 5.2 MB high GLB is left out to keep the repository small; asking for
  `lod: 'high'` here fails and the demo keeps the placeholder pilot.
- `characters/academy-alien/character.json`, `package.json`, `LICENSE` (MIT), `ASSETS.md` (where the model came from).

The hangar library never imports this folder. To move to a newer people release, replace the folder with the new
tag's files (`git archive vX.Y.Z src/index.js dist/academy-alien-medium.glb dist/academy-alien-low.glb LICENSE
ASSETS.md package.json characters/academy-alien/character.json`), rename it, and update PEOPLE_URL in demo/main.js.
