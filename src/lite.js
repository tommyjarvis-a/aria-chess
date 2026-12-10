// ===== EFFECTS LEVEL: Auto / Full / Lite / Off =====
// Full = everything. Lite = fewer particles (cap 120, title ~14), no logo shimmer, no ambient board shimmer, no vignette, no backdrop blur, no heavy CSS filters.
// Off = no particles, shimmer, glow, vignette, flashes, confetti or title drift/bob/sparkles; no CSS filters or blur at all (simple piece moves and flat shadows stay).
// Auto (default) picks Lite on slow devices: average fps < 40 over the first ~2 s, navigator.deviceMemory <= 2, or iOS/iPadOS older than 15.
// The choice is saved in localStorage ('ariaChess.effects': full | lite | off; no key = Auto). prefers-reduced-motion still wins separately.
const AriaLite = (function () {
  const KEY = 'ariaChess.effects', FPS_MIN = 40, PROBE_MS = 2000;
  let mode = 'auto', autoReason = null, fps = null, probing = false;
  const subs = [];
  try { const v = localStorage.getItem(KEY); if (v === 'full' || v === 'lite' || v === 'off') mode = v; } catch (e) {}
  function oldIos() {
    const ua = navigator.userAgent || '';
    const m = /\b(?:iPad|iPhone|iPod)\b[^)]*?\bOS (\d+)[_.]/.exec(ua);
    if (m) return +m[1] < 15;
    if (/Macintosh/.test(ua) && (navigator.maxTouchPoints || 0) > 1) { const v = /Version\/(\d+)/.exec(ua); return !!v && +v[1] < 15; }   // iPadOS "desktop site" UA: Safari version = iPadOS version
    return false;
  }
  autoReason = (navigator.deviceMemory && navigator.deviceMemory <= 2) ? 'memory' : oldIos() ? 'ios' : null;
  const level = () => (mode !== 'auto' ? mode : autoReason ? 'lite' : 'full');
  function apply() {
    const l = level(), c = document.documentElement.classList;
    c.toggle('lite', l !== 'full'); c.toggle('off', l === 'off');
    subs.forEach((f) => { try { f(l); } catch (e) {} });
  }
  // average fps over the first ~2 s (rAF); restarts if the tab was hidden meanwhile
  function probe() {
    if (probing || autoReason) return; probing = true;
    let t0 = 0, n = 0;
    const tick = (now) => {
      if (document.hidden) { t0 = 0; n = 0; return void requestAnimationFrame(tick); }
      if (!t0) { t0 = now; n = 0; return void requestAnimationFrame(tick); }
      n++; const el = now - t0;
      if (el < PROBE_MS) return void requestAnimationFrame(tick);
      fps = n / el * 1000; probing = false;
      if (fps < FPS_MIN) { autoReason = 'fps'; apply(); }
    };
    requestAnimationFrame(tick);
  }
  apply();
  const start = () => setTimeout(probe, 300);
  if (document.readyState === 'complete') start(); else window.addEventListener('load', start);
  return {
    level, mode: () => mode, reason: () => autoReason, fps: () => fps,
    setMode(m) {
      mode = (m === 'full' || m === 'lite' || m === 'off') ? m : 'auto';
      try { if (mode === 'auto') localStorage.removeItem(KEY); else localStorage.setItem(KEY, mode); } catch (e) {}
      apply();
    },
    onChange: (f) => subs.push(f),
  };
})();
