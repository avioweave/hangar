#!/usr/bin/env python3
"""quantize-png.py - shrink a README model card to a 256-color PNG without losing its small bright colors.

A plain median cut spends the whole palette on the card's blue gradient (nav lights turn grey, Doily's green alien
goes white); an octree keeps them but bands the gradient. So: the card's 4 text colors, 156 median-cut colors for
the whole picture and 96 more cut from only the colors those match badly (each counted once), then a dithered remap.
    python3 scripts/quantize-png.py docs/models/needle.png [...]
"""
import sys
import numpy as np
from PIL import Image

MAIN, EXTRA, FAR = 156, 96, 12.0   # palette split; a pixel 'matches badly' when > FAR (RGB distance) from its color


# the card's own flat colors (scripts/model-images.mjs: words, the accent bar), kept exact so text never dithers
CARD = np.array([[255, 255, 255], [168, 203, 230], [111, 179, 230], [214, 232, 246]], dtype=np.float32)


def quantize(path):
    im = Image.open(path).convert('RGB')
    main = im.quantize(MAIN, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    pal = np.array(main.getpalette()[:MAIN * 3], dtype=np.float32).reshape(-1, 3)
    px = np.asarray(im, dtype=np.float32).reshape(-1, 3)
    err = np.linalg.norm(px - pal[np.asarray(main).reshape(-1)], axis=1)
    # each badly matched color counts once (rounded to 5 bits), so a few orange or green pixels weigh as much as a
    # big white highlight
    odd = np.unique((px[err > FAR].astype(np.uint8) >> 3) << 3 | 4, axis=0)
    colors = [CARD, pal]
    if len(odd) >= EXTRA:
        strip = Image.fromarray(odd.reshape(1, -1, 3), 'RGB')
        extra = strip.quantize(EXTRA, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
        colors.append(np.array(extra.getpalette()[:EXTRA * 3], dtype=np.float32).reshape(-1, 3))
    full = np.concatenate(colors).astype(np.uint8).reshape(-1)
    p = Image.new('P', (1, 1))
    p.putpalette(list(full) + [0] * (768 - len(full)))
    im.quantize(palette=p, dither=Image.Dither.FLOYDSTEINBERG).save(path, optimize=True)


if __name__ == '__main__':
    for f in sys.argv[1:]:
        quantize(f)
