// ===== Sound hooks. Every game event goes through AriaSfx; the Web Audio engine (audio.js, AriaAudio) registers a handler for each one. =====
// Events: select, move(pieceType 'p'|'n'|'b'|'r'|'q'|'k'), land, capture, check, promote, win, draw, button, menu_open, menu_close, undo, illegal, theme_switch, musicStart, musicStop.
// With debug on, every event is logged (even while muted). Muted: handlers are skipped.
const AriaSfx = (function () {
  const api = { muted: false, log: [], debug: false, handlers: {}, onMute: null };
  function fire(name, arg) {
    if (api.debug) api.log.push(arg === undefined ? name : name + ':' + arg);
    if (api.muted) return;
    const h = api.handlers[name];
    if (h) { try { h(arg); } catch (e) {} }
  }
  ['select', 'move', 'land', 'capture', 'check', 'promote', 'win', 'draw', 'button', 'menu_open', 'menu_close', 'undo', 'illegal', 'theme_switch', 'unlock', 'musicStart', 'musicStop'].forEach((n) => { api[n] = (arg) => fire(n, arg); });
  api.setMuted = function (m) {
    api.muted = !!m;
    try { localStorage.setItem('ariaChess.mute', m ? '1' : '0'); } catch (e) {}
    if (m) { if (api.debug) api.log.push('musicStop'); } // music always stops when muted
    if (api.onMute) { try { api.onMute(api.muted); } catch (e) {} }
  };
  try { api.muted = localStorage.getItem('ariaChess.mute') === '1'; } catch (e) {}
  return api;
})();
