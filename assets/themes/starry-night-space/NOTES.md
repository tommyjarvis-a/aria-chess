# Aria Chess - Starry Night Space theme

## board.webp (2048x2048, RGBA; transparent only outside the rounded frame corners, ~4.9% of pixels)
- Same grid geometry as Candy Castle (unchanged).
- Playing grid origin (top-left of a8): x=232, y=178
- Square size: 198 px (exact integer); grid = 1584x1584 (x 232-1815, y 178-1761)
- Square (file f, rank r) top-left = (232 + f*198, 178 + (8-r)*198), f = 0..7 for a..h, r = 1..8, White at the bottom
- a8 light (lavender), a1 dark (indigo), h1 light
- Grid is not vertically centred (centre y=970 vs image centre 1024): the bottom frame band is thicker and holds a gold crescent moon and stars. Horizontal centre = 1024.
- Fractions of image: origin 0.11328, 0.08691; square 0.096680
- Pieces are drawn by PIECE_FIT in src/themes.js (king visible height = 1.2 of a square, same scale for every piece, width <= 0.95, base 3% above the bottom edge); they may rise above the top of their square.
- Frame (navy galaxy enamel, gold rims, gold stars) and the grid are drawn in code (board2.py) so the grid is pixel exact. Light squares ~ rgb(204,192,244), dark squares ~ rgb(70,54,148), with a faint sheen/sparkle. A thin gold hairline surrounds the grid.

## Pieces (12 x 512x512 RGBA, chubby kawaii proportions)
- Margin 12 px. Baseline: base bottom at y=500 (last opaque row 499) in all 12. Centred horizontally (centre x = 256).
- White: ivory pearl with GOLD trim and star motifs, unicorn knight (gold horn, pastel mane). Black: midnight navy with galaxy speckle, SILVER trim, unicorn knight (silver horn, indigo mane).
- Black pieces have a subtle pale-lavender rim light just inside the silhouette (alpha untouched) so they stand out on the indigo squares.
- Heights: K 488 (top y=12), Q 468, B 440, N 430, R 380, P 340 (same for both colours)
- Widths (w/b): K 318/299, Q 385/349, R 247/234, B 295/256, N 236/242, P 293/291 (true proportions, see below)
- TRUE PROPORTIONS (piece-aspect rebuild): the sprites are the generated art scaled uniformly (same factor in x and y, no horizontal stretch), re-keyed from the original raw generations with the same chroma key + despill + lavender rim light for black. Earlier versions widened the sprites horizontally by 1.0-1.45x to reach target widths; that distortion is gone. Pipeline: tools/rebuild-pieces.py (mode "true").
- Heights set the rank: K 488 > Q 468 > B 440 > N 430 > R 380 > P 340 px of the 512 canvas (this theme); the game scales every piece by the same factor, so the king shows at 1.2 of a square and the pawn at about 0.84; tall pieces rise above the top of their square and the piece nearer the viewer draws over the one behind it (see PIECE_FIT in src/themes.js).
- Fully transparent pixels are RGBA(0,0,0,0). No shadow, no painted checkerboard.

## Backdrops
- bg-landscape.webp 2048x1535, bg-portrait.webp 1535x2048 (RGB; WebP q85, scaled down from the 2732x2048 / 2048x2732 PNG masters), upscaled from 1152x864 / 864x1152, centre softened and darkened to calm indigo. No board.

Sources and scripts: /workspace/aria-starry-night-space-work/ (pieces5.py + rim.py, board2.py, final3.py, i_/j3_/j4_/k*/q* raw piece images)

## Web delivery format
- The game loads WebP files: board.webp (WebP q85, alpha kept exactly as in the PNG master), 12 piece files wK.webp .. bP.webp (512x512, lossless WebP, pixel-identical to the PNG masters), bg-landscape.webp and bg-portrait.webp.
- The full-size PNG masters are kept outside this repo.
