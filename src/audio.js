// ===== Aria Chess audio: Web Audio engine for the "Game Sound" pack (CC0-1.0, assets/audio/). =====
// One AudioContext. Sound effects and music are AudioBuffers (no <audio> elements, so loops are gapless on iOS).
// SFX are fetched + decoded at start-up; the current theme's music and the title jingle are fetched when the title screen shows;
// another theme's music is only fetched when that theme is picked. Nothing plays before the first tap (autoplay rules),
// and everything fails silently (a missing file or a failed decode just means no sound).
// ARIA_AUDIO_MANIFEST is generated from assets/audio/manifest.json by build.js: { key: { p: 'sfx/move', v: volume, t: 'sfx'|'music', loop, s: loopStart, e: loopEnd } }
const AriaAudio = (function () {
  const BASE = 'assets/audio/', MAN = ARIA_AUDIO_MANIFEST, KEY_MUSIC = 'ariaChess.music', KEY_SOUNDS = 'ariaChess.sounds';
  const api = { plays: [], fetched: [], titleShownAt: null, musicRequestedAt: null, disabled: '' };
  let ctx = null, master = null, sfxBus = null, musBus = null;
  let fmt = 'mp3', musicOn = true, soundsOn = true, theme = 'candy', titleOpen = false, gestured = false;
  let wantMusic = false, jingleDone = false, jingleTimer = 0, loadMusicOk = false, musicToken = 0;
  let cur = null;                       // what is playing on the music bus: { kind:'loop'|'jingle', key, theme, src, g, vol }
  const bufs = {}, pend = {}, active = {}, lastAt = {}; let lastAnyAt = -1e9;

  try { musicOn = localStorage.getItem(KEY_MUSIC) !== '0'; soundsOn = localStorage.getItem(KEY_SOUNDS) !== '0'; } catch (e) {}
  // m4a (AAC) where the browser can play it (all iPads/iPhones, Safari, Chrome), mp3 everywhere else
  function pickFormat() {
    let a; try { a = document.createElement('audio'); } catch (e) { return 'mp3'; }
    const can = (t) => { try { return !!a.canPlayType && a.canPlayType(t) !== ''; } catch (e) { return false; } };
    return (can('audio/mp4; codecs="mp4a.40.2"') || can('audio/aac') || can('audio/x-m4a')) ? 'm4a' : 'mp3';
  }
  fmt = pickFormat();
  if (!/^https?:$/.test(location.protocol)) api.disabled = 'file';     // browsers don't let a page fetch its own files from file://; the game is silent there instead of logging errors
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) api.disabled = api.disabled || 'unsupported';

  const canSound = () => soundsOn && !AriaSfx.muted;
  const canMusic = () => musicOn && !AriaSfx.muted;
  const running = () => !!ctx && ctx.state === 'running';
  const note = (type, key) => { api.plays.push({ type: type, key: key, t: performance.now() }); if (api.plays.length > 200) api.plays.shift(); };

  function ensureCtx() {
    if (ctx || api.disabled) return ctx;
    try { ctx = new Ctor({ latencyHint: 'interactive' }); } catch (e) { try { ctx = new Ctor(); } catch (e2) { ctx = null; api.disabled = 'unsupported'; return null; } }
    master = ctx.createGain(); sfxBus = ctx.createGain(); musBus = ctx.createGain();
    sfxBus.connect(master); musBus.connect(master); master.connect(ctx.destination);
    applyGains();
    ctx.onstatechange = function () { if (running()) onRunning(); };
    return ctx;
  }
  function applyGains() {
    if (!ctx) return;
    const set = (g, v) => { try { g.gain.cancelScheduledValues(ctx.currentTime); g.gain.setValueAtTime(v, ctx.currentTime); } catch (e) { g.gain.value = v; } };
    set(master, AriaSfx.muted ? 0 : 1); set(sfxBus, soundsOn ? 1 : 0); set(musBus, musicOn ? 1 : 0);
  }

  // ----- loading -----
  function fetchBuf(url) {
    return new Promise((ok, no) => {
      api.fetched.push(url);
      if (window.fetch) fetch(url).then((r) => { if (!r.ok) throw new Error('http ' + r.status); return r.arrayBuffer(); }).then(ok, no);
      else { const x = new XMLHttpRequest(); x.open('GET', url); x.responseType = 'arraybuffer'; x.onload = () => (x.status === 200 ? ok(x.response) : no(new Error('http ' + x.status))); x.onerror = () => no(new Error('net')); x.send(); }
    });
  }
  function decode(ab) {
    return new Promise((ok, no) => {
      try { const p = ctx.decodeAudioData(ab, ok, no); if (p && p.then) p.then(ok, no); } catch (e) { no(e); }   // old Safari only has the callback form
    });
  }
  function load(key) {
    if (bufs[key]) return Promise.resolve(bufs[key]);
    if (pend[key]) return pend[key];
    const m = MAN[key]; if (!m || !ensureCtx()) return Promise.resolve(null);
    const get = (f) => fetchBuf(BASE + m.p + '.' + f).then(decode);
    const f0 = fmt;
    pend[key] = get(f0).catch(() => { if (f0 !== 'm4a') throw 0; fmt = 'mp3'; return get('mp3'); })   // an m4a that won't decode: use the mp3 from now on
      .catch(() => null).then((b) => { delete pend[key]; if (b) bufs[key] = b; return b || null; });
    return pend[key];
  }
  function preloadSfx() { Object.keys(MAN).forEach((k) => { if (MAN[k].t === 'sfx') load(k); }); }
  function requestMusic() {                // the title jingle + the current theme's music, only once the title screen is up or the player has tapped
    if (api.disabled) return;
    if (!loadMusicOk) { loadMusicOk = true; api.musicRequestedAt = performance.now(); }
    load('music_title'); if (MAN['music_' + theme]) load('music_' + theme);
  }

  // ----- unlock (iOS and every browser: audio starts from the first tap) -----
  function tryResume() { if (!ctx) return; try { if (ctx.state !== 'running') { const p = ctx.resume(); if (p && p.catch) p.catch(() => {}); } } catch (e) {} }
  function unlock() {
    if (!ensureCtx()) return;
    const first = !gestured; gestured = true;
    tryResume();
    if (first) { try { const b = ctx.createBuffer(1, 1, 22050), s = ctx.createBufferSource(); s.buffer = b; s.connect(ctx.destination); s.start(0); } catch (e) {} }   // the silent blip that unlocks iOS
    requestMusic();
    if (running()) onRunning(first);
  }
  function onRunning(first) {
    if (!gestured) return;
    if (titleOpen && !jingleDone && !cur) scheduleJingle(first ? 350 : 0);
    else if (wantMusic) startMusic(1);
  }
  ['touchend', 'pointerup', 'click', 'keydown'].forEach((ev) => document.addEventListener(ev, unlock, { capture: true, passive: true }));
  document.addEventListener('visibilitychange', function () {
    if (!ctx) return;
    try {
      if (document.hidden) { if (ctx.state === 'running') ctx.suspend(); }       // nothing plays (or drains the battery) while the page is in the background
      else tryResume();                                                          // also recovers 'interrupted' (a phone call, Siri)
    } catch (e) {}
  });

  // ----- sound effects -----
  function sfx(key) {
    if (!canSound() || api.disabled) return;
    const m = MAN[key]; if (!m || !ctx) return;
    if (!running()) { if (gestured) tryResume(); return; }
    const b = bufs[key]; if (!b) { load(key); return; }
    const now = performance.now();
    if (now - (lastAt[key] || -1e9) < 100) return;                        // the same sound is never stacked on itself
    if (key === 'land' && now - lastAnyAt < 120) return;                  // land is the end of a glide: skip it if something just played
    lastAt[key] = now; lastAnyAt = now;
    const t = ctx.currentTime, prev = active[key];
    if (prev) { try { prev.g.gain.setValueAtTime(prev.g.gain.value, t); prev.g.gain.linearRampToValueAtTime(0, t + 0.03); prev.src.stop(t + 0.04); } catch (e) {} }
    const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; g.gain.value = m.v;
    s.connect(g); g.connect(sfxBus);
    const rec = { src: s, g: g }; active[key] = rec; s.onended = function () { if (active[key] === rec) delete active[key]; };
    try { s.start(0); } catch (e) { return; }
    note('sfx', key);
  }

  // ----- music -----
  function fadeOut(o, fade) {
    if (!o || !ctx) return;
    const t = ctx.currentTime;
    try { o.g.gain.cancelScheduledValues(t); o.g.gain.setValueAtTime(o.g.gain.value, t); o.g.gain.linearRampToValueAtTime(0, t + fade); } catch (e) {}
    try { o.src.onended = null; o.src.stop(t + fade + 0.05); } catch (e) {}
  }
  function begin(kind, key, b, fade) {
    const m = MAN[key], t = ctx.currentTime, g = ctx.createGain(), s = ctx.createBufferSource();
    s.buffer = b; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(m.v, t + fade);
    s.connect(g); g.connect(musBus);
    if (kind === 'loop') { s.loop = true; s.loopStart = m.s; s.loopEnd = m.e; }     // gapless: the file is padded, the loop runs between the pack's loop points
    const prev = cur, me = { kind: kind, key: key, theme: kind === 'loop' ? key.slice(6) : '', src: s, g: g, vol: m.v };
    cur = me;
    if (kind === 'jingle') s.onended = function () { if (cur === me) { cur = null; jingleDone = true; startMusic(1.2); } };
    try { if (kind === 'loop') s.start(t, m.s); else s.start(t); } catch (e) { cur = prev; return; }
    note(kind === 'loop' ? 'music' : 'jingle', key);
    if (prev) { fadeOut(prev, fade); if (prev.kind === 'loop' && prev.key !== key) { const old = prev.key; setTimeout(() => { if (!cur || cur.key !== old) delete bufs[old]; }, (fade + 0.3) * 1000); } }   // free the old theme's decoded music
  }
  function startMusic(fade) {
    if (!wantMusic || !canMusic() || !running()) return;
    if (cur && (cur.kind === 'jingle' || (cur.kind === 'loop' && cur.theme === theme))) return;
    const key = 'music_' + theme; if (!MAN[key]) return;
    const tok = ++musicToken;
    load(key).then((b) => { if (!b || tok !== musicToken || !wantMusic || !canMusic() || !running()) return; if (cur && (cur.kind === 'jingle' || (cur.kind === 'loop' && cur.theme === theme))) return; begin('loop', key, b, fade); });
  }
  function stopMusic(fade) { musicToken++; clearTimeout(jingleTimer); jingleTimer = 0; if (cur) { const o = cur; cur = null; fadeOut(o, fade); } }
  function scheduleJingle(delay) {
    clearTimeout(jingleTimer);
    jingleTimer = setTimeout(function () {
      jingleTimer = 0;
      if (!titleOpen || jingleDone || cur || !canMusic() || !running()) return;
      load('music_title').then((b) => { if (b && titleOpen && !jingleDone && !cur && canMusic() && running()) begin('jingle', 'music_title', b, 0.02); });
    }, delay || 0);
  }
  function refresh() {                       // after a mute / Music / Sounds change
    applyGains();
    if (!canMusic()) { stopMusic(0.2); return; }
    if (!running()) { if (gestured) tryResume(); return; }
    onRunning(false);
  }

  // ----- public -----
  api.title = function (open) {
    titleOpen = !!open;
    if (open) {
      api.titleShownAt = performance.now(); jingleDone = false; wantMusic = true;
      if (cur) { const o = cur; cur = null; musicToken++; fadeOut(o, 0.25); }
      requestMusic();
      if (gestured && canMusic()) { if (running()) scheduleJingle(0); else tryResume(); }
    } else {
      clearTimeout(jingleTimer); jingleTimer = 0; jingleDone = true; wantMusic = true;
      if (cur && cur.kind === 'jingle') { const o = cur; cur = null; fadeOut(o, 0.25); }
      if (gestured) startMusic(1);
    }
  };
  api.setTheme = function (id) {
    if (id === theme) return;
    theme = id;
    if (loadMusicOk && MAN['music_' + id]) load('music_' + id);          // fetched only when picked
    if (wantMusic && cur && cur.kind === 'loop') startMusic(1);          // crossfade ~1 s
  };
  api.setMusicOn = function (on) { musicOn = !!on; try { localStorage.setItem(KEY_MUSIC, on ? '1' : '0'); } catch (e) {} refresh(); };
  api.setSoundsOn = function (on) { soundsOn = !!on; try { localStorage.setItem(KEY_SOUNDS, on ? '1' : '0'); } catch (e) {} refresh(); };
  api.musicOn = () => musicOn;
  api.soundsOn = () => soundsOn;
  api.stats = function () {
    return { format: fmt, state: ctx ? ctx.state : (api.disabled ? 'disabled:' + api.disabled : 'none'), disabled: api.disabled, unlocked: gestured, theme: theme, musicOn: musicOn, soundsOn: soundsOn, muted: AriaSfx.muted,
      sfxLoaded: Object.keys(bufs).filter((k) => MAN[k].t === 'sfx').sort(), musicLoaded: Object.keys(bufs).filter((k) => MAN[k].t === 'music').sort(), fetched: api.fetched.slice(),
      current: cur ? { kind: cur.kind, key: cur.key, loop: cur.src.loop, loopStart: cur.src.loopStart, loopEnd: cur.src.loopEnd, vol: cur.vol } : null,
      titleShownAt: api.titleShownAt, musicRequestedAt: api.musicRequestedAt, plays: api.plays.slice() };
  };

  // ----- wire the game's sound hooks to the engine -----
  const H = AriaSfx.handlers;
  ['select', 'land', 'capture', 'check', 'promote', 'win', 'draw', 'button', 'menu_open', 'menu_close', 'undo', 'illegal', 'theme_switch'].forEach((n) => { H[n] = () => sfx(n); });
  H.unlock = () => sfx('promote');           // an avatar treasure unlocked: the magic rising sparkle
  H.move = (p) => sfx(p === 'n' ? 'move_knight' : 'move');
  H.musicStart = () => { wantMusic = true; startMusic(1); };
  H.musicStop = () => { wantMusic = false; stopMusic(0.3); };
  AriaSfx.onMute = refresh;
  if (!api.disabled) { ensureCtx(); preloadSfx(); }       // a context that starts out 'suspended' can already decode; it is resumed on the first tap
  return api;
})();
