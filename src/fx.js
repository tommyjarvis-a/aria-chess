// ===== AriaParticles + lighting helpers: one canvas overlay, pooled particles, theme-styled =====
// Kinds: 'puff' (soft round dust/smoke), 'bubble', 'star' (4-point sparkle), 'leaf', 'petal', 'sprinkle', 'firefly'.
// Everything is drawn with plain canvas arcs/paths (no filters, no shadowBlur) so it stays cheap on an iPad.
const AriaParticles = (function () {
  const maxP = () => (AriaLite.level() === 'lite' ? 120 : 420);   // particle cap: Full 420, Lite 120, Off none
  let canvas = null, ctx = null, pool = [], active = [], running = false, last = 0, dpr = 1, spawned = 0;
  const reduced = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  // per-theme particle styles
  const STYLES = {
    candy:  { trail: [['puff', 0.55], ['sprinkle', 0.45]], puff: [['puff', 0.6], ['sprinkle', 0.4]], burst: [['puff', 0.45], ['sprinkle', 0.35], ['star', 0.2]],
              colors: ['#ff9fd0', '#d9c2ff', '#9fe0ff', '#ffe27a', '#ffc08a', '#fff6fb', '#c9a6ff'] },
    forest: { trail: [['puff', 0.35], ['leaf', 0.45], ['firefly', 0.2]], puff: [['puff', 0.3], ['leaf', 0.55], ['firefly', 0.15]], burst: [['leaf', 0.55], ['firefly', 0.25], ['puff', 0.2]],
              colors: ['#e9f5c9', '#b9e08a', '#7cc46a', '#f4e7a1', '#d8f7a8', '#fff7b0'] },
    sea:    { trail: [['bubble', 0.8], ['puff', 0.2]], puff: [['bubble', 0.85], ['puff', 0.15]], burst: [['bubble', 0.8], ['star', 0.2]],
              colors: ['#dff8ff', '#b8eeff', '#ffffff', '#9fe3ff', '#e8fbff'] },
    space:  { trail: [['star', 0.7], ['puff', 0.3]], puff: [['star', 0.75], ['puff', 0.25]], burst: [['star', 0.8], ['puff', 0.2]],
              colors: ['#ffffff', '#fff3b0', '#c9d6ff', '#e3c9ff', '#a8f0ff'] },
    meadow: { trail: [['star', 0.45], ['petal', 0.55]], puff: [['star', 0.4], ['petal', 0.6]], burst: [['star', 0.5], ['petal', 0.5]],
              colors: ['#ff6b8b', '#ffb347', '#ffe14d', '#7fdc7a', '#5ec8ff', '#b18cff', '#ff9cd6'] },
  };
  const style = () => STYLES[(document.body.dataset.theme || 'candy')] || STYLES.candy;
  const pick = (arr) => { let r = Math.random(), acc = 0; for (const [k, w] of arr) { acc += w; if (r <= acc) return k; } return arr[arr.length - 1][0]; };
  const rnd = (a, b) => a + Math.random() * (b - a);

  function init() {
    if (canvas) return;
    canvas = document.createElement('canvas'); canvas.id = 'fxcanvas'; canvas.setAttribute('aria-hidden', 'true');
    document.body.appendChild(canvas); ctx = canvas.getContext('2d');
    resize(); window.addEventListener('resize', resize);
  }
  function resize() {
    if (!canvas) return;
    dpr = Math.min(window.devicePixelRatio || 1, AriaLite.level() === 'full' ? 2 : 1);
    canvas.width = Math.round(innerWidth * dpr); canvas.height = Math.round(innerHeight * dpr);
    canvas.style.width = innerWidth + 'px'; canvas.style.height = innerHeight + 'px';
  }
  function obtain() {
    if (active.length >= maxP()) return null;
    const p = pool.pop() || {};
    active.push(p); spawned++;
    return p;
  }
  // spawn one particle. o: x,y, kind, color, size, vx, vy, life(ms), gravity, drag, spin, grow
  function spawn(o) {
    const p = obtain(); if (!p) return;
    p.x = o.x; p.y = o.y; p.kind = o.kind; p.color = o.color; p.size = o.size; p.vx = o.vx || 0; p.vy = o.vy || 0;
    p.life = o.life; p.age = 0; p.g = o.g || 0; p.drag = o.drag == null ? 1.6 : o.drag; p.rot = Math.random() * 6.28; p.spin = o.spin || 0; p.grow = o.grow || 0;
    p.alpha = o.alpha == null ? 1 : o.alpha;
    start();
  }
  function start() { if (!running) { running = true; last = performance.now(); requestAnimationFrame(tick); } }
  function tick(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    for (let i = active.length - 1; i >= 0; i--) {
      const p = active[i];
      p.age += dt * 1000;
      if (p.age >= p.life) { active.splice(i, 1); pool.push(p); continue; }
      const damp = Math.exp(-p.drag * dt);
      p.vx *= damp; p.vy = p.vy * damp + p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.spin * dt; p.size += p.grow * dt;
      draw(p, p.age / p.life);
    }
    if (active.length) requestAnimationFrame(tick); else { running = false; ctx.clearRect(0, 0, innerWidth, innerHeight); }
  }
  function draw(p, t) {
    const fadeIn = Math.min(1, t / 0.12), fade = fadeIn * (1 - t) * (1 - t * 0.3);
    ctx.globalAlpha = Math.max(0, fade) * p.alpha;
    ctx.fillStyle = p.color; ctx.strokeStyle = p.color;
    const s = p.size;
    switch (p.kind) {
      case 'bubble':
        ctx.lineWidth = Math.max(1, s * 0.16); ctx.beginPath(); ctx.arc(p.x, p.y, s, 0, 6.2832); ctx.stroke();
        ctx.globalAlpha *= 0.18; ctx.fill(); ctx.globalAlpha /= 0.18;
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(p.x - s * 0.35, p.y - s * 0.35, s * 0.22, 0, 6.2832); ctx.fill();
        break;
      case 'star': {
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.beginPath();
        for (let i = 0; i < 8; i++) { const r = i % 2 ? s * 0.38 : s, a = i * Math.PI / 4; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
        ctx.closePath(); ctx.fill(); ctx.restore(); break; }
      case 'leaf': case 'petal':
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.beginPath();
        ctx.moveTo(0, -s); ctx.quadraticCurveTo(s * 0.9, -s * 0.2, 0, s); ctx.quadraticCurveTo(-s * 0.9, -s * 0.2, 0, -s);
        ctx.fill(); ctx.restore(); break;
      case 'sprinkle':
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(-s * 0.35, -s, s * 0.7, s * 2, s * 0.35); else ctx.rect(-s * 0.35, -s, s * 0.7, s * 2);
        ctx.fill(); ctx.restore(); break;
      case 'firefly':
        ctx.beginPath(); ctx.arc(p.x, p.y, s * 1.9, 0, 6.2832); ctx.globalAlpha *= 0.25; ctx.fill(); ctx.globalAlpha /= 0.25;
        ctx.beginPath(); ctx.arc(p.x, p.y, s * 0.7, 0, 6.2832); ctx.fill(); break;
      default: { // soft puff
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, s);
        g.addColorStop(0, p.color); g.addColorStop(0.55, p.color); g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, s, 0, 6.2832); ctx.fill(); }
    }
    ctx.globalAlpha = 1;
  }

  // ---- public emitters (x, y in viewport px; sq = square size px) ----
  const api = {
    enabled: () => !reduced() && AriaLite.level() !== 'off',
    stats: () => ({ active: active.length, pooled: pool.length, spawned, max: maxP(), level: AriaLite.level() }),
    // sliding trail: a few soft particles at the piece's position
    trail(x, y, sq) {
      if (!api.enabled()) return; init();
      const st = style(), n = AriaLite.level() === 'lite' ? 2 : 3;
      for (let i = 0; i < n; i++) {
        const kind = pick(st.trail), col = st.colors[(Math.random() * st.colors.length) | 0];
        const up = kind === 'bubble' ? -rnd(20, 50) : rnd(-18, 6);
        spawn({ x: x + rnd(-0.18, 0.18) * sq, y: y + rnd(-0.05, 0.22) * sq, kind, color: col, size: sq * (kind === 'puff' ? rnd(0.15, 0.24) : rnd(0.06, 0.11)),
          vx: rnd(-22, 22), vy: up, life: rnd(520, 820), g: kind === 'bubble' ? -30 : (kind === 'leaf' || kind === 'petal' ? 40 : 8), spin: rnd(-4, 4), grow: kind === 'puff' ? sq * 0.14 : 0, alpha: kind === 'puff' ? 0.95 : 1 });
      }
    },
    // puff kicked up on takeoff / landing of a jumping piece
    puff(x, y, sq, strength) {
      if (!api.enabled()) return; init();
      const st = style(), n = Math.round((AriaLite.level() === 'lite' ? 4 : 7) * (strength || 1));
      for (let i = 0; i < n; i++) {
        const kind = pick(st.puff), col = st.colors[(Math.random() * st.colors.length) | 0];
        const a = Math.PI + rnd(-0.9, 0.9) + (Math.random() < 0.5 ? 0 : Math.PI), sp = rnd(40, 120) * (strength || 1);
        spawn({ x: x + rnd(-0.2, 0.2) * sq, y: y + rnd(-0.05, 0.05) * sq, kind, color: col, size: sq * (kind === 'puff' ? rnd(0.16, 0.27) : rnd(0.065, 0.12)),
          vx: Math.cos(a) * sp * (Math.random() < 0.5 ? -1 : 1), vy: kind === 'bubble' ? -rnd(30, 80) : -Math.abs(Math.sin(a)) * sp * 0.6, life: rnd(480, 760), g: kind === 'bubble' ? -40 : 60, spin: rnd(-5, 5), grow: kind === 'puff' ? sq * 0.2 : 0, alpha: 0.9 });
      }
    },
    // capture / big burst in the theme's style
    burst(x, y, sq) {
      if (!api.enabled()) return; init();
      const st = style(), n = AriaLite.level() === 'lite' ? 16 : 34;
      for (let i = 0; i < n; i++) {
        const kind = pick(st.burst), col = st.colors[(Math.random() * st.colors.length) | 0];
        const a = (i / n) * 6.2832 + rnd(-0.1, 0.1), sp = rnd(90, 260);
        spawn({ x, y, kind, color: col, size: sq * (kind === 'puff' ? rnd(0.14, 0.26) : rnd(0.06, 0.12)),
          vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - (kind === 'bubble' ? 40 : 20), life: rnd(600, 1000), g: kind === 'bubble' ? -50 : 140, drag: 2.2, spin: rnd(-7, 7), grow: kind === 'puff' ? sq * 0.25 : 0, alpha: 1 });
      }
    },
  };
  AriaLite.onChange(() => { if (canvas) { resize(); while (active.length) pool.push(active.pop()); if (ctx) ctx.clearRect(0, 0, innerWidth, innerHeight); } });
  return api;
})();
