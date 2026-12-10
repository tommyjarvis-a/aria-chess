# Aria Chess - Candy Castle theme

## board.webp (2048x2048, RGBA; transparent only outside the wavy frosting frame)
- Playing grid origin (top-left of a8): x=232, y=178
- Square size: 198 px (exact integer); grid = 1584x1584 (x 232-1815, y 178-1761)
- Square (file f, rank r) top-left = (232 + f*198, 178 + (8-r)*198), f = 0..7 for a..h, r = 1..8, White at the bottom
- a8 light (pink), a1 dark (mint), h1 light
- Grid is not vertically centred (centre y=970 vs image centre 1024) because the bottom frame edge with the heart is thicker. Horizontal centre = 1024.
- Fractions of image: origin 0.11328, 0.08691; square 0.096680
- Draw each 512 piece image at 95% of the square (188 px), centred in the square.

## Pieces (12 x 512x512 RGBA, chubby kawaii proportions)
- Margin 12 px. Baseline: base bottom at y=500 (last opaque row 499) in all 12. Centred horizontally (centre x = 256).
- Heights: K 488 (top y=12), Q 468, B 440, N 430, R 380, P 312 (same for both colours)
- Widths (w/b): K 385/385, Q 365/365, R 355/338, B 320/320, N 312/312, P 297/290
- Generated as chubby toys; sprites were widened horizontally by 1.2-1.3x to reach target widths.
- Fully transparent pixels are RGBA(0,0,0,0). No shadow, no painted checkerboard.

## Backdrops
- bg-landscape.webp 2048x1535, bg-portrait.webp 1535x2048 (RGB; WebP q85, scaled down from the 2732x2048 / 2048x2732 PNG masters), upscaled from 1152x864 / 864x1152, centre softened.

Sources and scripts: /workspace/aria-candy-work/ (pieces4.py, board.py, final2.py, h_*.jpg raw piece images)

## Web delivery format
- The game loads WebP files: board.webp (WebP q85, alpha kept exactly as in the PNG master), 12 piece files wK.webp .. bP.webp (512x512, lossless WebP, pixel-identical to the PNG masters), bg-landscape.webp and bg-portrait.webp.
- The full-size PNG masters are kept outside this repo.
