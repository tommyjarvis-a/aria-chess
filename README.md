# Aria Chess

A kid-friendly chess game for the iPad (and any phone or computer browser).
Pick a world, tap a piece to see where it can go, and play against a friendly bot or with a friend.

Play online: https://tommyjarvis-a.github.io/aria-chess/

## How to play

1. The game opens on the **Aria Chess** title screen. Choose **Play vs Bot** or **Two Players** (or **Themes** to pick a world first).
   - **Play vs Bot:** pick your colour (White or Black) and a bot: **Beginner** (just learning: it often leaves pieces to be taken), **Easy** (just for fun), **Medium** (a little tricky) or **Hard** (big brain!).
   - **Two Players:** share the screen and take turns. You can turn on **Flip board each turn**.
2. Tap **Start!**
3. Tap a piece to see its legal moves, then tap the square you want. You can also drag a piece.
4. A pawn that reaches the far side asks which piece it wants to become (queen, rook, bishop or knight).
5. **Undo** takes back a move, **New Game** starts over, and **Home** goes back to the title screen.
6. Tap the paint palette at the top to **Pick a world!** There are five themes: Candy Castle, Enchanted Forest, Under the Sea, Starry Night Space and Rainbow Unicorn Meadow.
7. Tap the speaker to mute or unmute everything. In the **☰** setup card, **Music** and **Sounds** can each be turned on or off on their own (they are remembered).

Your game is saved in the browser, so when you come back (or tap **Home**) the title screen shows **Keep Playing**.

If the device is set to reduce motion, the title screen just fades in: no bouncing logo, shimmer or floating particles.

## Add it to the iPad Home Screen

1. Open https://tommyjarvis-a.github.io/aria-chess/ in **Safari**.
2. Tap the **Share** button (the square with an arrow pointing up).
3. Tap **Add to Home Screen**, then **Add**.

The game then opens full screen from its own icon, like an app.

## Files

- `index.html`: the whole game in one file, built from `src/` with `node src/build.js`.
- `src/`: the game source (engine, bot, themes, effects, UI, styles) and the build script.
- `assets/audio/`: the sound effects and music (see **Sound** below).
- `assets/`: the Home Screen icon and favicons, the title logo, sticker icons and font (`assets/ui/`), and the art for the five themes (`assets/themes/<theme>/`, WebP: lossless pieces at 512 px, boards and backdrops at q85).
- `test-engine.js`, `test-ai.js`, `test-ui.js`: tests. The UI test uses Playwright in Chromium.
- `tools/`: helper scripts for measuring the piece art.

## Sound

Each theme has its own music, there is a short jingle on the title screen, and the game has sound effects for picking up and moving pieces, captures, check, checkmate, draws, promotion, undo, menus, buttons and switching themes. Browsers only allow sound after a tap, so the first sound plays after the first tap.

- `src/audio.js` is the engine. It uses one Web Audio `AudioContext`. Sound effects and music are decoded `AudioBuffer`s, and the music loops on an `AudioBufferSourceNode` using the loop points in `assets/audio/manifest.json`, so it loops without a gap (also on iPad). There is no `<audio>` element.
- Every file is shipped twice, `.m4a` (AAC) and `.mp3`. The game picks one with `canPlayType` and uses the mp3 if the m4a will not decode.
- The 15 sound effects (about 100 KB) load at start-up. The current theme's music (about 0.8 MB) and the jingle load when the title screen shows. Another theme's music loads only when you pick that theme, and then crossfades in over about a second.
- If a file is missing or cannot be decoded the game stays quiet; it never shows an error. Sound is off when `index.html` is opened straight from a file (browsers will not let a page read its own files there); it works on the website or any web server.
- Music keeps playing when Effects is set to Lite or Off.
- `node src/build.js` copies the loop points from `assets/audio/manifest.json` into `index.html`.

Sound credit: the music and sound effects are by Game Sound, made for Aria Chess and released under CC0-1.0 (public domain, so no credit is needed, but thank you anyway). See `assets/audio/README.md` and `manifest.json`.

## Font

The rounded lettering is [Fredoka](https://github.com/googlefonts/fredoka) (subset to Latin, weights 400–700), licensed under the SIL Open Font License 1.1. See `assets/ui/fonts/OFL.txt`. The build inlines `assets/ui/fonts/fredoka-latin.woff2` into `index.html`.
