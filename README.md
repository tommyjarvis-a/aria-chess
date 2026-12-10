# Aria Chess

A kid-friendly chess game for the iPad (and any phone or computer browser).
Pick a world, tap a piece to see where it can go, and play against a friendly bot or with a friend.

Play online: https://tommyjarvis-a.github.io/aria-chess/

## How to play

1. On the start screen, choose **Play vs Bot** or **Two Players**.
   - **Play vs Bot:** pick your colour (White or Black) and a bot: **Easy** (just for fun), **Medium** (a little tricky) or **Hard** (big brain!).
   - **Two Players:** share the screen and take turns. You can turn on **Flip board each turn**.
2. Tap **Start!**
3. Tap a piece to see its legal moves, then tap the square you want. You can also drag a piece.
4. A pawn that reaches the far side asks which piece it wants to become (queen, rook, bishop or knight).
5. **Undo** takes back a move, and **New Game** starts over.
6. Tap the paint palette at the top to **Pick a world!** There are five themes: Candy Castle, Enchanted Forest, Under the Sea, Starry Night Space and Rainbow Unicorn Meadow.
7. Tap the speaker to mute or unmute sounds.

Your game is saved in the browser, so if you come back later you can choose **Keep playing**.

## Add it to the iPad Home Screen

1. Open https://tommyjarvis-a.github.io/aria-chess/ in **Safari**.
2. Tap the **Share** button (the square with an arrow pointing up).
3. Tap **Add to Home Screen**, then **Add**.

The game then opens full screen from its own icon, like an app.

## Files

- `index.html`: the whole game in one file, built from `src/` with `node src/build.js`.
- `src/`: the game source (engine, bot, themes, effects, UI, styles) and the build script.
- `assets/`: the Home Screen icon and the art for the five themes (`assets/themes/<theme>/`, WebP: lossless pieces at 512 px, boards and backdrops at q85).
- `test-engine.js`, `test-ai.js`, `test-ui.js`: tests. The UI test uses Playwright in Chromium.
- `tools/`: helper scripts for measuring the piece art.
