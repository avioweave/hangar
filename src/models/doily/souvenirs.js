// souvenirs.js (0.12.0) - the captions on Doily's souvenir shelf: cheap souvenirs and photos the crew 'collected
// around the county'. This default set names no real place, so the library stays generic; an app passes its own
// regional set (buildDoily({ souvenirs })), e.g. the hangar demo's demo/regional/souvenirs.js. No brands or logos.
//
//   souvenirs = { title: 'COLLECTED AROUND THE COUNTY', items: [{ kind: 'photo' | 'mug' | 'globe' | 'pennant' |
//     'postcard' | 'magnet', caption: 'A RIVER' , colors?: [0xrrggbb, ...] }] }
export const DEFAULT_SOUVENIRS = {
  title: 'COLLECTED AROUND THE COUNTY',
  items: [
    { kind: 'pennant', caption: 'THE TOWN' },
    { kind: 'photo', caption: 'THE RIVER' },
    { kind: 'globe', caption: 'THE MOUNTAINS' },
    { kind: 'mug', caption: 'WORLD\'S OKAYEST PILOT' },
    { kind: 'photo', caption: 'THE OVERLOOK' },
    { kind: 'postcard', caption: 'WISH YOU WERE HERE' },
    { kind: 'photo', caption: 'THE FAIR' },
    { kind: 'magnet', caption: 'THE BRIDGE' },
    { kind: 'pennant', caption: 'THE VALLEY' },
    { kind: 'photo', caption: 'A COW (FRIEND)' },
  ],
};
/** A clean souvenir set: unknown kinds become photos, captions are short upper-case text. */
export function cleanSouvenirs(s) {
  const kinds = ['photo', 'mug', 'globe', 'pennant', 'postcard', 'magnet'];
  const src = s && typeof s === 'object' && Array.isArray(s.items) ? s : DEFAULT_SOUVENIRS;
  return {
    title: String(src.title || DEFAULT_SOUVENIRS.title).toUpperCase().slice(0, 40),
    items: src.items.slice(0, 16).map((it) => ({ kind: kinds.includes(it?.kind) ? it.kind : 'photo', caption: String(it?.caption ?? '').toUpperCase().slice(0, 28), colors: Array.isArray(it?.colors) ? it.colors.filter(Number.isFinite) : null })),
  };
}
