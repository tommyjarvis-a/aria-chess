# Aria Chess - Under the Sea theme

## board.webp (2048x2048, RGBA; transparent only outside the shell-and-pearl frame)
- Playing grid origin (top-left of a8): x=232, y=178  (SAME geometry as Candy Castle)
- Square size: 198 px (exact integer); grid = 1584x1584 (x 232-1815, y 178-1761)
- Square (file f, rank r) top-left = (232 + f*198, 178 + (8-r)*198), f = 0..7 for a..h, r = 1..8, White at the bottom
- a8 light (cream), a1 dark (aqua blue), h1 light. Grid drawn in code (exact), with a thin gold/cream piping line around it.
- Grid is not vertically centred (centre y=970 vs image centre 1024) because the bottom frame edge with the big scallop shell is thicker. Horizontal centre = 1024.
- Fractions of image: origin 0.11328, 0.08691; square 0.096680
- Draw each 512 piece image at 95% of the square (188 px), centred in the square.
- Frame: cream/gold scallop shells, pearls in gold settings, coral beads. The AI-generated frame was stretched ~1.09x taller than wide to make its opening fit the fixed grid; the grid layer is drawn over the frame's inner lip.
- Frame outer extent: x 96-1957, y 22-2036; everything outside is RGBA (0,0,0,0).

## Pieces (12 x 512x512 RGBA, chubby kawaii proportions)
- Margin 12 px. Baseline: base bottom at y=500 (last opaque row 499) in all 12. Centred horizontally (centre x = 256, +-0.5 for odd widths).
- Heights (same both colours): K 488 (top y=12), Q 468, B 440, N 430, R 380, P 312
- Widths (w/b): K 385/344, Q 347/370, R 348/326, B 345/308, N 320/318, P 375/375
- Pawns are fuller: 375 px wide of 512 = 73% of the 512 canvas; at 95% of a square this is ~70% of the square width (139 px of 198).
- Generated as chubby toys on flat #00FF00, chroma-keyed with edge despill; sprites were widened horizontally by 1.23-1.30x (max 1.3).
- Fully transparent pixels are RGBA(0,0,0,0). No shadow, no painted checkerboard.
- White: pearly cream with gold; Black: navy blue with silver and pearls; knights are seahorses; queen crown has a scallop shell on top, king crown has a cross; bishop has a mitre notch; rook is a sandcastle-style tower; pawn is a round dome.

## Backdrops
- bg-landscape.webp 2048x1535, bg-portrait.webp 1535x2048 (RGB; WebP q85, scaled down from the 2732x2048 / 2048x2732 PNG masters), upscaled from 1152x864 / 864x1152, centre softened with a light aqua veil. No board in them.

Sources and scripts: /workspace/aria-under-the-sea-work/ (pieces_sea.py, board_sea.py, final_sea.py, clean_sea.py, *_raw*.jpg)

## Web delivery format
- The game loads WebP files: board.webp (WebP q85, alpha kept exactly as in the PNG master), 12 piece files wK.webp .. bP.webp (512x512, lossless WebP, pixel-identical to the PNG masters), bg-landscape.webp and bg-portrait.webp.
- The full-size PNG masters are kept outside this repo.
