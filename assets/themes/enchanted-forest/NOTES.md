# Aria Chess - Enchanted Forest theme

## board.webp (2048x2048, RGBA; transparent only outside the moss/stone frame, 2.3% of pixels)
- SAME grid geometry as Candy Castle (no change): origin (top-left of a8) x=232, y=178; square 198 px; grid 1584x1584 (x 232-1815, y 178-1761)
- Square (file f, rank r) top-left = (232 + f*198, 178 + (8-r)*198), f = 0..7 for a..h, r = 1..8, White at the bottom
- a8 light (tan parchment), a1 dark (moss green), h1 light. Grid is fully opaque and drawn in code (exact).
- Frame: AI-generated moss + stone + wildflower frame with toadstool corners, remapped piecewise so its opening matches the grid; a code-drawn moss mat and a thin parchment/dark piping sit between frame and grid.
- Fractions of image: origin 0.11328, 0.08691; square 0.096680
- Pieces are drawn by PIECE_FIT in src/themes.js (king visible height = 1.2 of a square, same scale for every piece, width <= 0.95, base 3% above the bottom edge); they may rise above the top of their square.
- Colours: light ~ (204,172,112) parchment with fibre noise; dark ~ (74,114,50) moss. Slightly darker tan than the first try so cream white pieces stand out.

## Pieces (12 x 512x512 RGBA, chubby toy proportions, every piece has a face)
- Margin 12 px. Base bottom at y=500 (last opaque row 499) in all 12. Centred horizontally (centre x = 256, +-0.5).
- Characters: wK birch bell king (gold leaf crown + cross, little door); wQ fox queen (gold leaf tiara + ball, no cross); wR birch stump tower (gold battlements, door); wB squirrel with gold acorn mitre; wN stag with gold antlers; wP round bunny.
  bK walnut bell king (silver crown + cross, door, cream face patch); bQ bear queen (silver tiara); bR walnut stump tower (silver battlements, door); bB hedgehog with silver acorn mitre; bN wolf-pup knight with silver leaf mane; bP round mouse.
- Black pieces: dark walnut (darkened ~20% on saturated brown pixels for a darker look), lighter tan face patch so faces read.
- Heights (w/b same): K 488 (top y=12), Q 468, B 440, N 430, R 380, P 312
- Widths (w/b): K 288/286, Q 235/245, R 253/251, B 254/249, N 207/212, P 276/312 (true proportions, see below)
- TRUE PROPORTIONS (piece-aspect rebuild): the sprites are the generated art scaled uniformly (same factor in x and y, no horizontal stretch), re-keyed from the original raw generations with the same chroma key + despill + dark-brown tint for black. Earlier versions widened the sprites horizontally by 1.0-1.45x to reach target widths; that distortion is gone. Pipeline: tools/rebuild-pieces.py (mode "true").
- Heights set the rank: K 488 > Q 468 > B 440 > N 430 > R 380 > P 312 px of the 512 canvas (this theme); the game scales every piece by the same factor, so the king shows at 1.2 of a square and the pawn at about 0.77; tall pieces rise above the top of their square and the piece nearer the viewer draws over the one behind it (see PIECE_FIT in src/themes.js).
- Fully transparent pixels are RGBA(0,0,0,0). No shadow, no painted checkerboard, no green fringe.

## Backdrops
- bg-landscape.webp 2048x1535, bg-portrait.webp 1535x2048 (RGB; WebP q85, scaled down from the 2732x2048 / 2048x2732 PNG masters), upscaled from 1152x864 / 864x1152, centre softened/veiled; forest clearing with no board.

Sources and scripts: /workspace/aria-enchanted-forest-work/ (pieces_ef.py, board_ef.py, final_ef.py, raw_*.jpg, frame_raw.jpg, bg_*_raw.jpg)

## Web delivery format
- The game loads WebP files: board.webp (WebP q85, alpha kept exactly as in the PNG master), 12 piece files wK.webp .. bP.webp (512x512, lossless WebP, pixel-identical to the PNG masters), bg-landscape.webp and bg-portrait.webp.
- The full-size PNG masters are kept outside this repo.
