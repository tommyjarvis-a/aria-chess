# Aria Chess - Rainbow Unicorn Meadow theme

## board.webp (2048x2048, RGBA; transparent only outside the rainbow-cushion frame)
- Playing grid origin (top-left of a8): x=232, y=178  (SAME geometry as Candy Castle, no change)
- Square size: 198 px (exact integer); grid = 1584x1584 (x 232-1815, y 178-1761)
- Square (file f, rank r) top-left = (232 + f*198, 178 + (8-r)*198), f = 0..7 for a..h, r = 1..8, White at the bottom
- a8 light (cream, ~#F8E2B8), a1 dark (lavender, ~#C4AEE8), h1 light. Grid is drawn in code (exact); the generated frame is scaled so its opening sits 14 px outside the grid on every side.
- Frame: puffy pastel rainbow cushion on a lavender quilted base with gold stars (thicker quilted edge at the bottom). Frame occupies x 81-1964, y 19-1977; 12.4% of the image is transparent (outside the frame only).
- Fractions of image: origin 0.11328, 0.08691; square 0.096680
- Draw each 512 piece image at 95% of the square (188 px), centred in the square.

## Pieces (12 x 512x512 RGBA, chubby kawaii proportions)
- Margin 12 px. Baseline: base bottom at y=500 (last opaque row 499) in all 12. Centred horizontally (centre x = 256).
- Heights (same for both colours): K 488 (top y=12), Q 468, B 440, N 430, R 380, P 310
- Widths (w/b): K 400/400, Q 377/376, R 314/319, B 338/337, N 306/301, P 375/374
- Pawns are the fuller version: 375 px wide = 69.5% of the 198 px square when drawn at 95% (137.7 px).
- Generated on flat #00FF00, chroma-keyed with edge despill; sprites were widened horizontally by up to 1.3x (all the tall pieces are at the 1.3x limit), pawns 1.29-1.3x.
- Fully transparent pixels are RGBA(0,0,0,0). No shadow, no painted checkerboard.
- White: cream with gold; black: dark charcoal-purple with silver. Knights are winged unicorns (horn + wing + mane), queen's crown is a ring of pastel flowers, king has a crown with a cross, bishop is a tall pointed mitre with slit and finial ball, rook is a battlement tower, pawn is a wide squat dome.

## Backdrops
- bg-landscape.webp 2048x1535, bg-portrait.webp 1535x2048 (RGB; WebP q85, scaled down from the 2732x2048 / 2048x2732 PNG masters), upscaled from 1152x864 / 864x1152, centre softened and veiled. Meadow with rainbow, clouds, hills, lupines and flowers; no board.

Scripts and raw images: /workspace/aria-rainbow-unicorn-meadow-work/ (pieces_rm.py, board_rm.py, final_rm.py, h_*.jpg raw piece images, frame_raw2.jpg)

## Revision (after review)
- bR regenerated: chubby short wide rounded toy rook like wR, battlements, silver band and base rings, big face on a light lavender face patch (old bR was a slim tall tower with a tiny face). Width 299 -> 319.
- All six black pieces regenerated with bigger eyes (bright white highlights), brighter pink cheeks and a light pastel lavender face patch behind the face, following the light face patch used in Enchanted Forest, so the faces read at 130 and 90 px.
- wP regenerated with a stronger, thicker polished gold collar band.
- wK, wQ, wR, wB, wN, board.webp and both backdrops are converted from PNG masters that were byte-identical to the previous version. Layout rules unchanged.

## Web delivery format
- The game loads WebP files: board.webp (WebP q85, alpha kept exactly as in the PNG master), 12 piece files wK.webp .. bP.webp (512x512, lossless WebP, pixel-identical to the PNG masters), bg-landscape.webp and bg-portrait.webp.
- The full-size PNG masters are kept outside this repo.
