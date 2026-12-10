# Aria Chess audio pack (v1.0.0)

Original music and sound effects for Aria Chess, made by Game Sound. Everything is procedural synthesis (numpy/scipy) with no samples, no soundfonts and no third-party audio. Licence: **CC0-1.0** for every file (also recorded per file in `manifest.json`).

* `manifest.json`: every sound, with its file paths, type, loop points, loudness, peak, byte sizes, suggested volume and the game hook it belongs to.
* `music/*.m4a|.mp3`: 5 theme loops (60 to 72 s) and a one-shot title jingle. Stereo, 96 kbps, 44.1 kHz, integrated loudness about -20 LUFS, true peak about -8 dBTP.
* `sfx/*.m4a|.mp3`: 15 sound effects. Mono, 64 kbps, all under 23 KB, momentary-max loudness -14 to -17 LUFS (the button pip is -19.7), true peak at or below -1.5 dBTP.
* `preview.html`: listening page that works offline. `sfx_contact_sheet.mp3` and `.txt` hold every SFX in one file.
* `src/`: 44.1 kHz 16-bit WAV masters. `scripts/`: `build.py` (compose and render), `synth.py` (instruments), `loud.py` (BS.1770), `package.py` (encode, measure, manifest, preview). To rebuild: `python3 scripts/build.py && python3 scripts/package.py`. The output is deterministic. `qa/` holds measurements and spectrograms.

## Hook map (src/sfx.js events)

| AriaSfx event | sound key |
|---|---|
| `select` | `select` |
| `move(p/b/r/q/k)` | `move` (slide) |
| `move('n')` | `move_knight` (hop) |
| `capture` | `capture` |
| `check` | `check` |
| `win` | `win` |
| `button` | `button` |
| `musicStart` | `'music_' + themeId` (candy, forest, sea, space or meadow) |
| `musicStop` | stop or fade the current loop |

These sounds have no hook in the game yet. They are optional, and adding them is a game change for Dev:
* `land`: after the move animation.
* `draw`: when the result is a draw.
* `promote`: in `Fx.promote`.
* `menu_open` / `menu_close`: `openMenu`, `closeMenu` and the themes modal.
* `undo`: `doUndo`.
* `illegal`: a tap on a square that isn't a target.
* `theme_switch`: `applyTheme` from the picker.
* `music_title`: when the title screen shows.

Note that `button` fires on every button click (capture phase). If you add `menu_open` or `undo`, skip `button` for those clicks so the two sounds don't stack.

## Integration notes (older iPad, iOS Safari)

1. **Use Web Audio, not `<audio>`.** Create one `AudioContext`, then fetch each file and decode it once with `decodeAudioData`. Use the callback form for old Safari, and `webkitAudioContext` as a fallback. Play each sound with a fresh `AudioBufferSourceNode` connected to an sfx `GainNode`. This gives about 0 ms latency and lets sounds overlap.
2. **Format.** Prefer `.m4a` (AAC). Use `.mp3` only if m4a fails to decode.
3. **Preload.** Decode all SFX at boot: they total about 115 KB of files and decode to a few MB. Decode only the current theme's music loop (about 24 MB decoded as float stereo), and drop the old buffer when the theme changes.
4. **iOS unlock.** The context starts suspended. On the first `touchend` or `click`, call `ctx.resume()` and play a 1-sample silent buffer. Also call `resume()` again on `visibilitychange`, because iOS suspends the context in the background. Start music only after the unlock.
5. **Mute.** `AriaSfx.fire` already skips handlers while muted. Also set the master gain to 0, or stop the music, inside `setMuted(true)` so a loop that is already playing goes quiet. When unmuting, restart the theme music.
6. **Gapless music loops.** Each music file is padded: [last 0.5 s of the loop] + loop + [first 0.5 s of the loop]. Use the values from the manifest:
   `src.loop = true; src.loopStart = e.loop_start_s; src.loopEnd = e.loop_end_s; src.start(0, e.loop_start_s);`
   The region between those points is exactly one period. Because the padding continues the loop, the seam stays sample-accurate even if a decoder leaves up to 0.5 s of AAC or MP3 priming or delay in the buffer. HTML `audio.loop` leaves an audible gap, so don't use it.
7. **Theme switch crossfade.** Start the new loop at gain 0. Then ramp the old gain to 0 and the new gain to `suggested_volume` over about 1.2 s with `linearRampToValueAtTime`, and stop the old source afterwards. You can also play `theme_switch` at the moment you switch.
8. **Levels.** Music sits at -20 LUFS and the SFX at -14 to -17 LUFS (momentary), so the effects sit clearly on top of the music. Start with music gain 0.7 and SFX gain 1.0 (button 0.8), using `suggested_volume`.

```js
// minimal sketch
const ctx = new (window.AudioContext || window.webkitAudioContext)();
const sfxGain = ctx.createGain(), musGain = ctx.createGain(); sfxGain.connect(ctx.destination); musGain.connect(ctx.destination);
const load = (url) => fetch(url).then(r => r.arrayBuffer()).then(ab => new Promise((ok, no) => ctx.decodeAudioData(ab, ok, no)));
function play(buf, vol = 1) { const s = ctx.createBufferSource(), g = ctx.createGain(); g.gain.value = vol; s.buffer = buf; s.connect(g); g.connect(sfxGain); s.start(); }
// AriaSfx.handlers.move = (p) => play(bufs[p === 'n' ? 'move_knight' : 'move']);
```
