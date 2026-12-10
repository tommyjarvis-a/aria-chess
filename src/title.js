// ===== TITLE SCREEN FX: drifting themed particles (one small canvas) + the logo shimmer sweep =====
// Particles are pre-drawn sprites (hearts, candies, leaves, fireflies, bubbles, stars, sparkles, petals) blitted with drawImage,
// so ~30 of them cost almost nothing. Nothing runs when the title is hidden, the tab is hidden, or prefers-reduced-motion is on.
const AriaTitleFx = (function () {
  const reduced = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const P = { pink: '#ff4397', orange: '#ff8d05', purple: '#a261e8', teal: '#2bd3dc', lime: '#a8dc30', yellow: '#ffc50d', ol: '#522299' };
  const SPR = 64, sprites = {};
  function sprite(key, draw) {
    if (sprites[key]) return sprites[key];
    const c = document.createElement('canvas'); c.width = c.height = SPR; const g = c.getContext('2d');
    g.translate(SPR / 2, SPR / 2); draw(g); return (sprites[key] = c);
  }
  const gloss = (g, x, y, rx, ry) => { g.save(); g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.ellipse(x, y, rx, ry, -0.5, 0, Math.PI * 2); g.fill(); g.restore(); };
  const outline = (g, w) => { g.lineJoin = 'round'; g.strokeStyle = '#fff'; g.lineWidth = w + 4; g.stroke(); g.strokeStyle = P.ol; g.lineWidth = w; };
  function heartPath(g, s) { g.beginPath(); g.moveTo(0, s * 0.9); g.bezierCurveTo(-s * 1.4, -s * 0.1, -s * 0.7, -s * 1.15, 0, -s * 0.45); g.bezierCurveTo(s * 0.7, -s * 1.15, s * 1.4, -s * 0.1, 0, s * 0.9); g.closePath(); }
  function starPath(g, r, n, inner) { g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = -Math.PI / 2 + i * Math.PI / n, rr = i % 2 ? r * inner : r; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } g.closePath(); }
  const DRAW = {
    heart: (col) => (g) => { heartPath(g, 20); g.strokeStyle = P.ol; g.lineWidth = 5; g.lineJoin = 'round'; g.stroke(); g.fillStyle = col; g.fill(); gloss(g, -8, -10, 6, 3.4); },
    candy: (col) => (g) => {
      g.lineJoin = 'round'; g.strokeStyle = P.ol; g.lineWidth = 4;
      for (const sx of [-1, 1]) { g.beginPath(); g.moveTo(sx * 12, 0); g.lineTo(sx * 27, -11); g.lineTo(sx * 27, 11); g.closePath(); g.fillStyle = col; g.stroke(); g.fill(); }
      g.beginPath(); g.arc(0, 0, 14, 0, Math.PI * 2); g.stroke(); g.fillStyle = col; g.fill();
      g.save(); g.clip(); g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 4; for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(i * 9 - 10, -16); g.lineTo(i * 9 + 10, 16); g.stroke(); } g.restore();
      gloss(g, -5, -6, 5, 2.6);
    },
    sprinkle: (col) => (g) => { g.lineCap = 'round'; g.strokeStyle = P.ol; g.lineWidth = 11; g.beginPath(); g.moveTo(-12, 0); g.lineTo(12, 0); g.stroke(); g.strokeStyle = col; g.lineWidth = 6; g.stroke(); },
    leaf: (col) => (g) => { g.beginPath(); g.moveTo(0, -24); g.quadraticCurveTo(20, -4, 0, 24); g.quadraticCurveTo(-20, -4, 0, -24); g.closePath(); g.strokeStyle = '#2f6e2a'; g.lineWidth = 3; g.stroke(); g.fillStyle = col; g.fill(); g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -18); g.lineTo(0, 20); g.stroke(); },
    firefly: () => (g) => { const gr = g.createRadialGradient(0, 0, 0, 0, 0, 28); gr.addColorStop(0, 'rgba(255,255,220,1)'); gr.addColorStop(0.18, 'rgba(255,240,140,.95)'); gr.addColorStop(0.45, 'rgba(255,225,90,.35)'); gr.addColorStop(1, 'rgba(255,225,90,0)'); g.fillStyle = gr; g.fillRect(-32, -32, 64, 64); },
    bubble: () => (g) => { g.beginPath(); g.arc(0, 0, 24, 0, Math.PI * 2); const gr = g.createRadialGradient(-8, -8, 2, 0, 0, 24); gr.addColorStop(0, 'rgba(255,255,255,.55)'); gr.addColorStop(0.7, 'rgba(190,240,255,.18)'); gr.addColorStop(1, 'rgba(190,240,255,.35)'); g.fillStyle = gr; g.fill(); g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 2.5; g.stroke(); gloss(g, -9, -10, 6, 3.4); },
    star: (col) => (g) => { starPath(g, 24, 5, 0.48); g.strokeStyle = P.ol; g.lineWidth = 5; g.lineJoin = 'round'; g.stroke(); g.fillStyle = col; g.fill(); gloss(g, -6, -8, 5, 2.6); },
    twinkle: (col) => (g) => { starPath(g, 26, 4, 0.28); g.fillStyle = col; g.shadowColor = col; g.shadowBlur = 10; g.fill(); },
    petal: (col) => (g) => { g.beginPath(); g.ellipse(0, 0, 12, 21, 0, 0, Math.PI * 2); g.fillStyle = col; g.fill(); g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 2.5; g.stroke(); gloss(g, -4, -8, 3.5, 6); },
  };
  // per theme: [kind, colours, weight], motion: up (floats up), down (drifts down), wander
  const THEMEFX = {
    candy:  { n: 30, kinds: [['heart', [P.pink, '#ff86bd', P.purple], 3, 'up'], ['candy', [P.pink, P.teal, P.lime, P.yellow, P.orange, P.purple], 3, 'up'], ['sprinkle', [P.pink, P.yellow, P.teal, P.lime, P.purple], 3, 'down']] },
    forest: { n: 26, kinds: [['leaf', ['#8fd26a', '#b9e36d', '#e0b44a', '#f08a4b'], 4, 'down'], ['firefly', [''], 4, 'wander']] },
    sea:    { n: 26, kinds: [['bubble', [''], 1, 'up']] },
    space:  { n: 34, kinds: [['star', [P.yellow, '#fff3b0'], 2, 'wander'], ['twinkle', ['#ffffff', '#c9d6ff', '#fff3b0', '#e3c9ff'], 4, 'wander']] },
    meadow: { n: 30, kinds: [['twinkle', ['#ffffff', '#fff3b0', '#ffd0e8'], 3, 'wander'], ['petal', ['#ff9cd6', '#ffd0e8', '#fff1a8', '#c9b3ff', '#ffb6da'], 4, 'down']] },
  };
  let canvas = null, ctx = null, parts = [], raf = 0, running = false, theme = 'candy', last = 0, frames = 0, W = 0, H = 0, dpr = 1;
  function pickKind(cfg) { const tot = cfg.kinds.reduce((a, k) => a + k[2], 0); let r = Math.random() * tot; for (const k of cfg.kinds) { if ((r -= k[2]) <= 0) return k; } return cfg.kinds[0]; }
  function spawn(p, anywhere) {
    const cfg = THEMEFX[theme] || THEMEFX.candy, k = pickKind(cfg), col = k[1][Math.floor(Math.random() * k[1].length)];
    p.img = sprite(k[0] + col, DRAW[k[0]](col)); p.kind = k[0]; p.motion = k[3];
    const big = Math.min(W, H) > 600 ? 1 : 0.75;
    p.s = (k[0] === 'firefly' ? 26 + Math.random() * 18 : k[0] === 'sprinkle' ? 18 + Math.random() * 8 : k[0] === 'twinkle' ? 12 + Math.random() * 16 : 20 + Math.random() * 20) * big;
    p.x = Math.random() * W; p.vy = (p.motion === 'up' ? -1 : p.motion === 'down' ? 1 : 0) * (14 + Math.random() * 22);
    p.y = anywhere ? Math.random() * H : p.motion === 'up' ? H + p.s : p.motion === 'down' ? -p.s : Math.random() * H;
    p.vx = (Math.random() - 0.5) * (p.motion === 'wander' ? 18 : 10); p.sway = 8 + Math.random() * 22; p.ph = Math.random() * 6.28; p.fr = 0.4 + Math.random() * 0.8;
    p.rot = Math.random() * 6.28; p.vr = (Math.random() - 0.5) * (p.kind === 'leaf' || p.kind === 'petal' || p.kind === 'sprinkle' ? 1.6 : 0.6);
    p.age = 0; p.life = p.motion === 'wander' ? 5 + Math.random() * 6 : 1e9; p.a = 0;
  }
  function resize() {
    if (!canvas) return; const r = canvas.getBoundingClientRect(); W = r.width || innerWidth; H = r.height || innerHeight; dpr = Math.min(AriaLite.level() === 'full' ? 2 : 1, window.devicePixelRatio || 1);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  }
  function frame(now) {
    raf = 0; if (!running) return;
    const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now; frames++;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    for (const p of parts) {
      p.age += dt; p.ph += dt * p.fr * 2; p.x += (p.vx + Math.cos(p.ph) * p.sway * 0.6) * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
      let a = 1;
      if (p.motion === 'wander') { a = Math.min(1, p.age / 1.2, (p.life - p.age) / 1.2); if (p.kind === 'twinkle' || p.kind === 'firefly') a *= 0.55 + 0.45 * Math.sin(p.ph * 2.2); }
      else a = Math.min(1, p.age / 0.8);
      if (p.age > p.life || p.y < -p.s * 2 || p.y > H + p.s * 2 || p.x < -p.s * 3 || p.x > W + p.s * 3) { spawn(p, false); continue; }
      ctx.globalAlpha = Math.max(0, a) * 0.92;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.kind === 'heart' || p.kind === 'bubble' || p.kind === 'firefly' ? Math.sin(p.ph) * 0.25 : p.rot);
      ctx.drawImage(p.img, -p.s / 2, -p.s / 2, p.s, p.s); ctx.restore();
    }
    ctx.globalAlpha = 1;
    raf = requestAnimationFrame(frame);
  }
  function start(th) {
    canvas = canvas || document.getElementById('titleFx'); if (!canvas) return; ctx = ctx || canvas.getContext('2d');
    stop(); theme = THEMEFX[th] ? th : 'candy';
    if (reduced() || AriaLite.level() === 'off') { resize(); ctx.clearRect(0, 0, canvas.width, canvas.height); return; }
    resize(); let n = Math.round((THEMEFX[theme].n) * Math.max(0.6, Math.min(1.2, (W * H) / (1180 * 820)))); if (AriaLite.level() === 'lite') n = Math.min(n, 14);   // Lite: ~14 drifting sprites
    parts = []; for (let i = 0; i < n; i++) { const p = {}; spawn(p, true); p.age = 1; parts.push(p); }
    running = true; last = 0; raf = requestAnimationFrame(frame); if (AriaLite.level() === 'full') shine.start();   // no logo shimmer in Lite / Off
  }
  function stop() { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; parts = []; if (ctx && canvas) ctx.clearRect(0, 0, canvas.width, canvas.height); shine.stop(); }
  window.addEventListener('resize', () => { if (running) { resize(); } });
  document.addEventListener('visibilitychange', () => { if (document.hidden && running) { if (raf) cancelAnimationFrame(raf); raf = 0; } else if (running && !raf) { last = 0; raf = requestAnimationFrame(frame); } });

  // ---- shimmer: a soft light band sweeps across the logo every few seconds, drawn on a canvas clipped to the logo's own alpha ----
  const shine = (function () {
    let c = null, g = null, timer = 0, rq = 0, sweeps = 0;
    function draw(t) {
      const img = document.getElementById('titleLogo'); if (!c || !img || !img.complete || !img.naturalWidth) return;
      const w = c.width, h = c.height; g.clearRect(0, 0, w, h);
      if (t >= 1) return;
      const band = w * 0.09, x = -band * 2 + t * (w + band * 4);
      g.globalCompositeOperation = 'source-over';
      const gr = g.createLinearGradient(x - band, 0, x + band, band * 0.7);   // a narrow, slightly tilted streak
      gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,.62)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = 'destination-in'; g.drawImage(img, 0, 0, w, h); g.globalCompositeOperation = 'source-over';
    }
    function sweep() {
      const el = document.querySelector('.tshine'); if (!el || !running) return;
      if (!c) { c = document.createElement('canvas'); el.appendChild(c); g = c.getContext('2d'); }
      const r = el.getBoundingClientRect(), k = Math.min(2, window.devicePixelRatio || 1);
      c.width = Math.max(1, Math.round(r.width * k / 2)); c.height = Math.max(1, Math.round(r.height * k / 2));   // half-res is plenty for a soft glow
      const t0 = performance.now(), dur = 1300; sweeps++;
      const step = (now) => { const t = (now - t0) / dur; draw(t); if (t < 1 && running) rq = requestAnimationFrame(step); else { rq = 0; draw(1); } };
      rq = requestAnimationFrame(step);
    }
    return {
      start() { this.stop(); const loop = (d) => { timer = setTimeout(() => { sweep(); loop(5200 + Math.random() * 2400); }, d); }; loop(1500); },
      stop() { clearTimeout(timer); timer = 0; if (rq) cancelAnimationFrame(rq); rq = 0; if (g) g.clearRect(0, 0, c.width, c.height); },
      count: () => sweeps,
    };
  })();
  return { start, stop, stats: () => ({ level: AriaLite.level(), running, count: parts.length, theme, frames, kinds: [...new Set(parts.map((p) => p.kind))].sort(), sweeps: shine.count() }) };
})();
