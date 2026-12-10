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
7. Tap the speaker to mute or unmute everything. In the **☰** setup card, **Music** and **Sounds** can each be turned on or off on their own, and each has a big **volume slider** (they are all remembered). **Music credits** in the same card shows who made the music.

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
- `assets/audio/`: the sound effects and music (see **Sound** below). `CREDITS.md` lists the music credits.
- `assets/`: the Home Screen icon and favicons, the title logo, sticker icons and font (`assets/ui/`), and the art for the five themes (`assets/themes/<theme>/`, WebP: lossless pieces at 512 px, boards and backdrops at q85).
- `test-engine.js`, `test-ai.js`, `test-ui.js`: tests. The UI test uses Playwright in Chromium.
- `tools/`: helper scripts for measuring the piece art.

## Sound

Each theme has its own music, there is a short jingle on the title screen, and the game has sound effects for picking up and moving pieces, captures, check, checkmate, draws, promotion, undo, menus, buttons and switching themes. Browsers only allow sound after a tap, so the first sound plays after the first tap.

- `src/audio.js` is the engine. It uses one Web Audio `AudioContext`. Sound effects and music are decoded `AudioBuffer`s; there is no `<audio>` element, so every level goes through a `GainNode` (the Music and Sounds volume sliders move the two bus gains live; the gain is the slider position squared, and 100% is the original level).
- Every file is shipped twice, `.m4a` (AAC) and `.mp3`. The game picks one with `canPlayType` and uses the mp3 if the m4a will not decode.
- The 15 sound effects (about 100 KB) load at start-up. The title jingle, the current world's music manifest and the one song that will play first load when the title screen shows. Another world's manifest and first song load only when you pick that world, and then crossfade in over about a second.
- **Music rotation.** Each world has three songs, listed in `assets/audio/music/<world>.json` (`candy`, `forest`, `sea`, `space`, `meadow`). A world starts at a random song and, when one is nearly over, starts the next one in list order (wrapping round) while the first is still in its baked-in 1.5 s fade-out. Only the current song and, once it is within 45 s of its end, the next song are loaded; the old iPad never downloads all 15.
- **Swapping a song** (for example calmer ones for Meadow and Space): put the new `<id>.m4a` and `<id>.mp3` (about 96 kbps, 44.1 kHz stereo, -20 LUFS, 0.5 s fade-in and 1.5 s fade-out) in `assets/audio/music/<world>/` and edit that song's entry in the world's manifest (`id`, `title`, `author`, `licence`, `licence_url`, `credit_required`, `attribution`, `source_url`, `file`). No code change. The Credits screen reads the same manifests; run `node tools/build-credits.js` to regenerate `CREDITS.md` from them.
- **Fallback.** If a world's manifest is missing or none of its songs will load, the old Game Sound loop for that world (`assets/audio/music/<world>.m4a|mp3`, gapless, using the loop points in `assets/audio/manifest.json`) plays instead. Those files stay in the repo for that reason.
- **Credits.** **Music credits** (in the setup card) lists every song from the manifests. The five Kevin MacLeod songs are CC BY 4.0 and carry the required credit text.
- If a file is missing or cannot be decoded the game stays quiet; it never shows an error. Sound is off when `index.html` is opened straight from a file (browsers will not let a page read its own files there); it works on the website or any web server.
- Music keeps playing when Effects is set to Lite or Off.
- `node src/build.js` copies the loop points from `assets/audio/manifest.json` into `index.html`.

Sound credit: the sound effects, the title jingle and the fallback loops are by Game Sound, made for Aria Chess and released under CC0-1.0 (public domain, so no credit is needed, but thank you anyway). See `assets/audio/README.md` and `manifest.json`. The theme music is by several authors (CC0 or CC BY 4.0): see `CREDITS.md` and the in-game **Music credits**.

## Font

The rounded lettering is [Fredoka](https://github.com/googlefonts/fredoka) (subset to Latin, weights 400–700), licensed under the SIL Open Font License 1.1. See `assets/ui/fonts/OFL.txt`. The build inlines `assets/ui/fonts/fredoka-latin.woff2` into `index.html`.
