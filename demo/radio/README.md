# Doily's cabin radio: the music pack goes here

The demo's cabin radio (`demo/radio.js`) has four stations, which Xorgath considers Earth's highest form of psychological
warfare: smooth jazz, hold music with announcements, lo-fi hold, and 1980s aerobics. The music is Lewis Moten's own
(AI-generated, used with permission).

Right now this folder holds only this note, so the radio plays **silently**. Its dial reads "SILENT (NO TRACKS YET)".
The pack is added here once Lewis has approved it by ear.

## Pack format (`pack-v1`)

- `radio.json` sets up the stations and how they play:
  - `stations[]` entries: `{ id, name, tagline, tracks[], voiceClips? }`
  - each `tracks[]` entry: `{ id, title, file: 'stations/<id>/<track>.m4a', duration, samples, loop }`
  - each file is one seamless loop, AAC in m4a. Never use MP3: its encoder padding leaves gaps in loops.
  - `playback`: `{ order: 'shuffle', loopsPerTrack, minTrackSeconds, crossfadeSeconds }`
  - `credit`: shown in the README credits
- `clips.json` (used by the hold station's `voiceClips`): `{ clips: [{ id, file, duration, text }] }`. Each clip file
  lives at `clips/<file>`. The `voiceClips` settings are `gapSeconds: [lo, hi]`, `duckDb` (the music dips 6 dB under a
  clip), `duckAttackSeconds` and `duckReleaseSeconds`.

## Loading

Nothing loads when the page opens. `radio.json` is fetched the first time the radio is switched on while you are
inside the saucer. After that, tracks load one at a time, and on the hold station the voice clips load one at a time,
at random.

Some clips are held back until Lewis decides on them: `w3-06`, `w6-11`, `w6-12` and `w6-16`. Leave them out of the
copy, and `HELD_CLIPS` in `demo/radio.js` skips them anyway.

To try a pack from somewhere else while developing, open the demo with `?radio=<url of the pack folder>`.
