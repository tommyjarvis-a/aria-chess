#!/usr/bin/env python3
"""Regenerate src/piece-boxes.js: opaque bounding boxes of assets/themes/<slug>/<piece>.webp ([imgW, imgH, x0, y0, x1, y1], alpha >= 8).
The game uses them to scale each piece so its visible art fills the square (see PIECE FIT in themes.js)."""
import os, sys
import numpy as np
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
THEMES = os.path.join(ROOT, 'assets', 'themes')
CODES = ['wK', 'wQ', 'wR', 'wB', 'wN', 'wP', 'bK', 'bQ', 'bR', 'bB', 'bN', 'bP']
lines = ["// Opaque bounding boxes of the theme piece WebP images (canvas pixel reads are blocked on file:// in Chromium/WebKit, so they are precomputed).",
         "// [imgW, imgH, x0, y0, x1, y1] in image px, alpha >= 8. Regenerate: python3 tools/measure-pieces.py",
         "const PIECE_BOXES = {"]
for t in sorted(os.listdir(THEMES)):
    d = os.path.join(THEMES, t)
    if not os.path.isdir(d):
        continue
    items = []
    for c in CODES:
        f = os.path.join(d, c + '.webp')
        if not os.path.exists(f):
            continue
        im = np.asarray(Image.open(f).convert('RGBA'))
        a = im[..., 3]; H, W = a.shape
        ys, xs = np.where(a >= 8)
        if not len(xs):
            continue
        items.append("%s:[%d,%d,%d,%d,%d,%d]" % (c, W, H, xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))
    if items:
        lines.append("  '%s': { %s }," % (t, ', '.join(items)))
lines.append("};")
out = os.path.join(ROOT, 'src', 'piece-boxes.js')
open(out, 'w').write("\n".join(lines) + "\n")
print("wrote", out)
