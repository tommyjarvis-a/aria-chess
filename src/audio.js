// ===== Aria Chess audio: Web Audio engine for the "Game Sound" pack (CC0-1.0, assets/audio/) plus the per-world music rotation. =====
// One AudioContext. Sound effects and music are AudioBuffers (no <audio> elements, so every volume goes through GainNodes: iOS ignores HTMLAudio .volume).
// SFX are fetched + decoded at start-up. Music is per world: assets/audio/music/<world>.json lists that world's tracks (3 songs); the engine plays them in a
// rotation (random start, then the next song when one ends, starting it during the outgoing song's 1.5 s fade-out). Only the current world's manifest, the
// track about to play and (when the current one is nearly over) the next track are fetched. If a manifest or all its tracks fail, the old Game Sound loop
// for that world (assets/audio/music/<world>.m4a|mp3, ARIA_AUDIO_MANIFEST music_<world>) plays instead. Nothing plays before the first tap (autoplay rules),
// and everything fails silently (a missing file or a failed decode just means no sound).
// ARIA_AUDIO_MANIFEST is generated from assets/audio/manifest.json by build.js: { key: { p: 'sfx/move', v: volume, t: 'sfx'|'music', loop, s: loopStart, e: loopEnd } }
const AriaAudio = (function () {
  const BASE = 'assets/audio/', MUSIC_DIR = 'assets/audio/music/', MAN = ARIA_AUDIO_MANIFEST;
  const KEY_MUSIC = 'ariaChess.music', KEY_SOUNDS = 'ariaChess.sounds', KEY_MVOL = 'ariaChess.musicVol', KEY_SVOL = 'ariaChess.soundsVol';
  const OVERLAP = 1.5, PRELOAD_AHEAD = 45, TRACK_VOL = 0.7;   // next song starts this many seconds before the end; the next song is pre-loaded this close to the end
  const api = { plays: [], fetched: [], titleShownAt: null, musicRequestedAt: null, disabled: '' };
  let ctx = null, master = null, sfxBus = null, musBus = null;
  let fmt = 'mp3', musicOn = true, soundsOn = true, theme = 'candy', titleOpen = false, gestured = false;
  let musicVol = 1, sfxVol = 1;         // slider positions 0..1; 1 = the original level. The gain is the position squared (a gentler feel at the quiet end)
  let wantMusic = false, jingleDone = false, jingleTimer = 0, loadMusicOk = false, musicToken = 0, ticker = 0;
  let cur = null;                       // what is playing on the music bus: { kind:'loop'|'track'|'jingle', key, theme, src, g, vol, ... }
  const tails = [];                     // songs that are finishing their baked-in fade-out while the next one has started
  const applied = { music: 1, sfx: 1 };
  const bufs = {}, pend = {}, active = {}, lastAt = {}, mfs = {}, rawMf = {}, plans = {}; let lastAnyAt = -1e9;

  const readVol = (k) => { try { const v = parseFloat(localStorage.getItem(k)); return v >= 0 && v <= 100 ? v / 100 : 1; } catch (e) { return 1; } };
  const saveVol = (k, v) => { try { localStorage.setItem(k, String(Math.round(v * 100))); } catch (e) {} };
  try { musicOn = localStorage.getItem(KEY_MUSIC) !== '0'; soundsOn = localStorage.getItem(KEY_SOUNDS) !== '0'; } catch (e) {}
  musicVol = readVol(KEY_MVOL); sfxVol = readVol(KEY_SVOL);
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
  const taper = (v) => v * v;

  function ensureCtx() {
    if (ctx || api.disabled) return ctx;
    try { ctx = new Ctor({ latencyHint: 'interactive' }); } catch (e) { try { ctx = new Ctor(); } catch (e2) { ctx = null; api.disabled = 'unsupported'; return null; } }
    master = ctx.createGain(); sfxBus = ctx.createGain(); musBus = ctx.createGain();
    sfxBus.connect(master); musBus.connect(master); master.connect(ctx.destination);
    applyGains();
    ctx.onstatechange = function () { if (running()) onRunning(); };
    return ctx;
  }
  // every level is a GainNode: master (mute), the sound-effects bus and the music bus (toggle x slider). A short ramp keeps a moving slider click-free.
  function applyGains() {
    applied.music = musicOn ? taper(musicVol) : 0; applied.sfx = soundsOn ? taper(sfxVol) : 0;
    if (!ctx) return;
    const set = (g, v) => { try { const t = ctx.currentTime; g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(v, t + 0.03); } catch (e) { g.gain.value = v; } };
    set(master, AriaSfx.muted ? 0 : 1); set(sfxBus, applied.sfx); set(musBus, applied.music);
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
  // fetch + decode one audio file (url without extension) into bufs[id]; m4a first, mp3 if the m4a won't decode
  function loadFile(id, url) {
    if (bufs[id]) return Promise.resolve(bufs[id]);
    if (pend[id]) return pend[id];
    if (!ensureCtx()) return Promise.resolve(null);
    const get = (f) => fetchBuf(url + '.' + f).then(decode);
    const f0 = fmt;
    pend[id] = get(f0).catch(() => { if (f0 !== 'm4a') throw 0; fmt = 'mp3'; return get('mp3'); })   // an m4a that won't decode: use the mp3 from now on
      .catch(() => null).then((b) => { delete pend[id]; if (b) bufs[id] = b; return b || null; });
    return pend[id];
  }
  function load(key) { const m = MAN[key]; return m ? loadFile(key, BASE + m.p) : Promise.resolve(null); }
  function preloadSfx() { Object.keys(MAN).forEach((k) => { if (MAN[k].t === 'sfx') load(k); }); }

  // ----- the per-world manifest: assets/audio/music/<world>.json -----
  function parseManifest(j) {
    if (!j || !Array.isArray(j.tracks)) return null;
    const base = typeof j.base_path === 'string' ? j.base_path : BASE, pv = j.playback && +j.playback.volume > 0 ? +j.playback.volume : TRACK_VOL;
    const tracks = j.tracks.filter((t) => t && typeof t.file === 'string' && t.file && !/^[a-z]+:|\.\.|^\//i.test(t.file)).map((t, i) => ({ id: String(t.id || i), file: base + t.file, vol: +t.volume > 0 ? +t.volume : pv }));
    return tracks.length ? tracks : null;
  }
  function loadManifest(th) {                 // resolves to the track list, or null when the manifest is missing or unusable (then the old loop plays)
    if (mfs[th]) return mfs[th];
    const p = fetchBuf(MUSIC_DIR + th + '.json').then((ab) => { const j = JSON.parse(new TextDecoder('utf-8').decode(ab)); const t = parseManifest(j); if (t) rawMf[th] = j; return t; })
      .catch(() => null).then((t) => { if (!t) delete mfs[th]; return t; });         // a failure is retried the next time that world starts
    mfs[th] = p; return p;
  }
  const trackKey = (th, tr) => 'trk:' + th + ':' + tr.id;
  const loadTrack = (th, tr) => loadFile(trackKey(th, tr), tr.file);
  const pick = (n) => Math.min(n - 1, Math.floor(Math.random() * n));
  // choose (once per visit to a world) which song starts, and fetch just that one, so it can start right after the title jingle
  function prefetchWorld(th) {
    Object.keys(plans).forEach((k) => { if (k !== th && !(cur && cur.theme === k)) { dropWorld(k); delete plans[k]; } });
    if (cur && cur.theme === th) return;                       // already playing this world: the rotation loads its own next song, nothing more to plan
    const plan = plans[th] || (plans[th] = { start: null });
    loadManifest(th).then((tr) => { if (!tr || plans[th] !== plan) return; if (plan.start == null) plan.start = pick(tr.length); loadTrack(th, tr[plan.start]); });
  }
  function dropWorld(th) { Object.keys(bufs).forEach((k) => { if (k.indexOf('trk:' + th + ':') === 0 && !(cur && (cur.key === k || cur.nextKey === k))) delete bufs[k]; }); }
  function requestMusic() {                // the title jingle + the current world's manifest and first song, only once the title screen is up or the player has tapped
    if (api.disabled) return;
    if (!loadMusicOk) { loadMusicOk = true; api.musicRequestedAt = performance.now(); }
    load('music_title'); prefetchWorld(theme);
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
  function fadeTails(fade) { while (tails.length) fadeOut(tails.pop(), fade); }
  function freeLater(key, ms) { setTimeout(() => { if (!cur || (cur.key !== key && cur.nextKey !== key)) delete bufs[key]; }, ms); }   // release a decoded song once nothing needs it
  // o: { fade, vol, theme, loop: [start, end] (old gapless loops), overlap (let the outgoing song finish by itself), rec (extra fields: tracks, i, trackId) }
  function begin(kind, key, b, o) {
    const t = ctx.currentTime, g = ctx.createGain(), s = ctx.createBufferSource();
    s.buffer = b; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(o.vol, t + o.fade);
    s.connect(g); g.connect(musBus);
    if (o.loop) { s.loop = true; s.loopStart = o.loop[0]; s.loopEnd = o.loop[1]; }     // gapless: the old files are padded, the loop runs between the pack's loop points
    const prev = cur, me = Object.assign({ kind: kind, key: key, theme: o.theme || '', src: s, g: g, vol: o.vol, t0: t, dur: b.duration || 0 }, o.rec || {});
    cur = me;
    if (kind === 'jingle') s.onended = function () { if (cur === me) { cur = null; jingleDone = true; startMusic(1.2); } };
    if (kind === 'track') s.onended = function () { if (cur === me) advance(me); };     // safety net: the poll below normally starts the next song first
    try { if (o.loop) s.start(t, o.loop[0]); else s.start(t); } catch (e) { cur = prev; return null; }
    note(kind === 'jingle' ? 'jingle' : 'music', key);
    if (kind === 'track') startTicker();
    if (prev) {
      if (o.overlap && prev.kind === 'track') {         // the next song of the rotation: the old one plays out its own fade-out underneath
        tails.push(prev); prev.src.onended = function () { const i = tails.indexOf(prev); if (i >= 0) tails.splice(i, 1); };
        freeLater(prev.key, (OVERLAP + 1) * 1000);
      } else {
        fadeOut(prev, o.fade); fadeTails(o.fade);
        if (prev.kind !== 'jingle' && prev.key !== key) { freeLater(prev.key, (o.fade + 0.3) * 1000); if (prev.nextKey) freeLater(prev.nextKey, (o.fade + 0.3) * 1000); }   // free the old world's decoded music
      }
    }
    return me;
  }
  const stale = (tok, th) => tok !== musicToken || !wantMusic || !canMusic() || !running() || (cur && (cur.kind === 'jingle' || cur.theme === th));
  function startMusic(fade) {
    if (!wantMusic || !canMusic() || !running()) return;
    if (cur && (cur.kind === 'jingle' || cur.theme === theme)) return;
    const tok = ++musicToken, th = theme;
    loadManifest(th).then((tracks) => {
      if (stale(tok, th)) return;
      if (!tracks) { playFallback(th, fade, tok); return; }
      const plan = plans[th];
      tryTrack(th, tracks, plan && plan.start != null && plan.start < tracks.length ? plan.start : pick(tracks.length), 0, fade, tok);
    });
  }
  function tryTrack(th, tracks, i, tried, fade, tok) {          // a song that won't load is skipped; if none of the world's songs load, the old loop plays
    if (tried >= tracks.length) { playFallback(th, fade, tok); return; }
    loadTrack(th, tracks[i]).then((b) => {
      if (stale(tok, th)) return;
      if (!b) { tryTrack(th, tracks, (i + 1) % tracks.length, tried + 1, fade, tok); return; }
      delete plans[th];                                       // this visit's random start is used up; the next visit to the world picks again
      begin('track', trackKey(th, tracks[i]), b, { fade: fade, vol: tracks[i].vol, theme: th, rec: { tracks: tracks, i: i, trackId: tracks[i].id } });
    });
  }
  function playFallback(th, fade, tok) {
    const key = 'music_' + th, m = MAN[key]; if (!m) return;
    load(key).then((b) => { if (!b || stale(tok, th)) return; begin('loop', key, b, { fade: fade, vol: m.v, theme: th, loop: [m.s, m.e] }); });
  }
  // the rotation: start the next song (in list order, wrapping round) while the current one is still in its 1.5 s fade-out
  function advance(rec, tried) {
    if (cur !== rec) return;
    if (!tried) { if (rec.adv) return; rec.adv = true; }
    tried = tried || 0;
    const n = rec.tracks.length, ni = (rec.i + 1 + tried) % n, tr = rec.tracks[ni], th = rec.theme;
    if (tried >= n) { cur = null; playFallback(th, 0.3, ++musicToken); return; }   // none of them will load: the old loop takes over
    loadTrack(th, tr).then((b) => {
      if (cur !== rec || !wantMusic || !canMusic() || !running()) return;
      if (!b) { advance(rec, tried + 1); return; }
      begin('track', trackKey(th, tr), b, { fade: 0.05, vol: tr.vol, theme: th, overlap: true, rec: { tracks: rec.tracks, i: ni, trackId: tr.id } });
    });
  }
  function tick() {
    const c = cur;
    if (!c || c.kind !== 'track') { clearInterval(ticker); ticker = 0; return; }
    if (!running() || !c.dur) return;                         // the context clock stops with the context, so a suspended page never skips ahead
    const left = c.dur - (ctx.currentTime - c.t0);
    if (!c.pre && left <= PRELOAD_AHEAD) { c.pre = true; const nt = c.tracks[(c.i + 1) % c.tracks.length]; c.nextKey = trackKey(c.theme, nt); loadTrack(c.theme, nt); }   // at most the next song
    if (!c.adv && left <= OVERLAP + 0.1) advance(c);
  }
  function startTicker() { if (!ticker) ticker = setInterval(tick, 250); }
  function stopMusic(fade) { musicToken++; clearTimeout(jingleTimer); jingleTimer = 0; if (cur) { const o = cur; cur = null; fadeOut(o, fade); } fadeTails(fade); }
  function scheduleJingle(delay) {
    clearTimeout(jingleTimer);
    jingleTimer = setTimeout(function () {
      jingleTimer = 0;
      if (!titleOpen || jingleDone || cur || !canMusic() || !running()) return;
      load('music_title').then((b) => { if (b && titleOpen && !jingleDone && !cur && canMusic() && running()) begin('jingle', 'music_title', b, { fade: 0.02, vol: MAN.music_title.v }); });
    }, delay || 0);
  }
  function refresh() {                       // after a mute / Music / Sounds / volume change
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
      if (cur) { const o = cur; cur = null; musicToken++; fadeOut(o, 0.25); fadeTails(0.25); }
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
    if (loadMusicOk) prefetchWorld(id);                                  // that world's manifest + first song, only when it is picked
    if (wantMusic && cur && cur.kind !== 'jingle') startMusic(1);        // crossfade ~1 s
  };
  api.setMusicOn = function (on) { musicOn = !!on; try { localStorage.setItem(KEY_MUSIC, on ? '1' : '0'); } catch (e) {} refresh(); };
  api.setSoundsOn = function (on) { soundsOn = !!on; try { localStorage.setItem(KEY_SOUNDS, on ? '1' : '0'); } catch (e) {} refresh(); };
  const clamp01 = (v) => (v >= 0 ? (v <= 1 ? v : 1) : 0);
  api.setMusicVolume = function (v) { musicVol = clamp01(+v); saveVol(KEY_MVOL, musicVol); applyGains(); };      // live: also while the music is playing
  api.setSoundsVolume = function (v) { sfxVol = clamp01(+v); saveVol(KEY_SVOL, sfxVol); applyGains(); };
  api.musicVolume = () => musicVol;
  api.soundsVolume = () => sfxVol;
  api.musicOn = () => musicOn;
  api.soundsOn = () => soundsOn;
  // Credits screen data, straight from the per-world manifests: Promise<[{ world, tracks: [manifest track entries] | null }]>
  api.creditData = function (worlds) {
    return Promise.all(worlds.map((w) => (api.disabled === 'file' ? Promise.resolve(null) : loadManifest(w)).then(() => ({ world: w, name: rawMf[w] && rawMf[w].world_name, tracks: rawMf[w] ? rawMf[w].tracks : null }))));
  };
  api.stats = function () {
    const mus = (k) => k.indexOf('trk:') === 0 || (MAN[k] && MAN[k].t === 'music');
    return { format: fmt, state: ctx ? ctx.state : (api.disabled ? 'disabled:' + api.disabled : 'none'), disabled: api.disabled, unlocked: gestured, theme: theme, musicOn: musicOn, soundsOn: soundsOn, muted: AriaSfx.muted,
      musicVol: musicVol, soundsVol: sfxVol, gains: { music: applied.music, sfx: applied.sfx },
      sfxLoaded: Object.keys(bufs).filter((k) => MAN[k] && MAN[k].t === 'sfx').sort(), musicLoaded: Object.keys(bufs).filter(mus).sort(), fetched: api.fetched.slice(),
      current: cur ? { kind: cur.kind, key: cur.key, theme: cur.theme, track: cur.trackId || null, index: cur.i === undefined ? null : cur.i, count: cur.tracks ? cur.tracks.length : null, loop: cur.src.loop, loopStart: cur.src.loopStart, loopEnd: cur.src.loopEnd, vol: cur.vol } : null,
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
