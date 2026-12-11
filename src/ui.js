(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const root = document.documentElement;
  const NAMES = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
  const VALS = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  const codeOf = (p) => (Chess.colorOf(p) === 'w' ? 'w' : 'b') + p.toUpperCase();
  const reduceMQ = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  const reduced = () => reduceMQ.matches;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const LS = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
  };
  const SAVE_KEY = 'ariaChess.save.v1', THEME_KEY = 'ariaChess.theme';

  // ================= game state =================
  let mode = 'two', level = 'easy', side = 'w', flip = false;   // side = the colour Aria plays vs the bot
  let startFEN = Chess.START_FEN, states = [], moves = [], keys = [];
  let state, status, lastMove = null, selected = null, targets = [];
  let dispState = null, dispStatus = null;   // preview of the position after the move that is currently animating (status pill only)
  let busy = false, thinking = false, pendingPromo = null, botToken = 0, orient = 'w', menuOpen = false, titleOpen = false;
  let themeId = 'candy', appliedKey = '';
  const fxLog = [];

  const humanTurn = () => mode === 'two' || state.turn === side;
  const botColor = () => (side === 'w' ? 'b' : 'w');
  const modalOpen = () => !$('themesModal').classList.contains('hidden') || !$('win').classList.contains('hidden') || !$('credits').classList.contains('hidden');
  const interactive = () => !busy && !thinking && !pendingPromo && !menuOpen && !titleOpen && !modalOpen() && status.status === 'playing' && humanTurn();
  function computeStatus(st, ks) {
    let s = Chess.gameStatus(st || state); ks = ks || keys;
    if (s.status === 'playing') {
      const k = ks[ks.length - 1]; let n = 0;
      for (const x of ks) if (x === k) n++;
      if (n >= 3) s = Object.assign({}, s, { status: 'draw', reason: 'repetition' });
    }
    return s;
  }
  const computeOrient = () => (mode === 'bot' ? side : (flip ? state.turn : 'w'));

  // ================= board DOM (built once; squares persist so pieces can animate) =================
  const boardEl = $('board'), sqEls = [];
  for (let s = 0; s < 64; s++) {
    const el = document.createElement('div');
    el.className = 'sq ' + ((((s >> 3) + (s & 7)) & 1) ? 'dark' : 'light');
    el.dataset.sq = Chess.sqName(s);
    el.setAttribute('role', 'gridcell');
    const rk = document.createElement('span'); rk.className = 'coord r'; el.appendChild(rk); el._rk = rk;
    const fl = document.createElement('span'); fl.className = 'coord f'; el.appendChild(fl); el._fl = fl;
    boardEl.appendChild(el); sqEls.push(el);
  }
  for (const c of ['base', 'ambient']) { const l = document.createElement('div'); l.className = 'fxlight ' + c; l.setAttribute('aria-hidden', 'true'); boardEl.appendChild(l); }
  { const f = document.createElement('div'); f.id = 'lightflash'; f.setAttribute('aria-hidden', 'true'); document.body.appendChild(f); }
  // stacking by screen row (0 = top): row r -> 2r+2, the selected square +1 (above its own row, still under the row nearer the viewer)
  function rankZ(dr, sel) { return 2 * dr + 2 + (sel ? 1 : 0); }
  function dispPos(s) { const r = s >> 3, c = s & 7; return orient === 'w' ? [r, c] : [7 - r, 7 - c]; }
  function sqAtPoint(x, y) {
    const r = boardEl.getBoundingClientRect();
    const fx = (x - r.left) / r.width, fy = (y - r.top) / r.height;
    if (fx < 0 || fy < 0 || fx >= 1 || fy >= 1) return -1;
    let c = Math.floor(fx * 8), rr = Math.floor(fy * 8);
    if (orient === 'b') { c = 7 - c; rr = 7 - rr; }
    return rr * 8 + c;
  }
  const artSig = () => themeId + ':' + Object.keys(CURRENT_THEME.pieces || {}).length;
  const sqPx = () => boardEl.getBoundingClientRect().width / 8;
  const killAnims = (el) => { if (el.getAnimations) el.getAnimations().forEach((a) => a.cancel()); };

  function render() {
    const kingSq = status.check && status.status !== 'draw' ? Chess.kingSquare(state.board, state.turn) : -1;
    const tmap = new Map(targets.map((m) => [m.to, m]));
    // Move hints: dots on quiet squares, capture rings on the piece that would be taken. For en passant the captured pawn
    // sits beside the empty target square, so the ring goes on that pawn (m.capSq) and the empty square gets no hint.
    const hmap = new Map();
    for (const m of targets) {
      if (m.flag === 'ep' && m.capSq >= 0) hmap.set(m.capSq, 'ring');
      else if (!hmap.has(m.to) || m.capture) hmap.set(m.to, m.capture ? 'ring' : 'dot');
    }
    const act = interactive();
    for (let s = 0; s < 64; s++) {
      const el = sqEls[s], p = state.board[s], [dr, dc] = dispPos(s);
      el.style.gridRow = dr + 1; el.style.gridColumn = dc + 1;
      el.style.zIndex = rankZ(dr, s === selected);   // pieces can be taller than their square: the rank nearer the viewer (lower on screen) draws over the one behind, whichever side is at the bottom
      el._rk.textContent = String(8 - (s >> 3)); el._rk.style.display = dc === 0 ? '' : 'none';
      el._fl.textContent = 'abcdefgh'[s & 7]; el._fl.style.display = dr === 7 ? '' : 'none';
      el.classList.toggle('sel', s === selected);
      el.classList.toggle('last', !!lastMove && (s === lastMove.from || s === lastMove.to));
      el.classList.toggle('incheck', s === kingSq);
      el.classList.toggle('target', tmap.has(s));
      el.classList.toggle('mine', act && p !== 0 && Chess.colorOf(p) === state.turn);
      el.classList.remove('drophover');
      let pe = el.querySelector('.piece');
      const code = p === 0 ? '' : codeOf(p);
      if (!code) { if (pe) pe.remove(); const cs0 = el.querySelector(':scope > .cshadow'); if (cs0) cs0.remove(); }
      else {
        if (!pe) { pe = document.createElement('div'); pe.className = 'piece'; el.appendChild(pe); }
        if (!el.querySelector(':scope > .cshadow')) { const cs = document.createElement('div'); cs.className = 'cshadow'; el.insertBefore(cs, pe); }
        if (pe.dataset.code !== code || pe.dataset.theme !== artSig()) { killAnims(pe); pe.dataset.code = code; pe.dataset.theme = artSig(); pe.innerHTML = pieceMarkup(code); }
        pe.classList.remove('ghost'); pe.style.visibility = '';
      }
      el.querySelectorAll('.dot,.ring').forEach((n) => n.remove());
      const hint = hmap.get(s);
      if (hint) { const h = document.createElement('div'); h.className = hint; el.appendChild(h); }
      el.setAttribute('aria-label', Chess.sqName(s) + (p === 0 ? ', empty' : ', ' + (Chess.colorOf(p) === 'w' ? 'white ' : 'black ') + NAMES[p.toLowerCase()]));
    }
  }

  function renderChrome() {
    const stEl = $('status'), tt = $('turnText'), msg = $('msg');
    const ds = dispState || state, dstat = dispStatus || status;   // while a move animates, show the position as it will be once the piece lands
    const who = ds.turn === 'w' ? 'White' : 'Black';
    let cls = 'status ' + ds.turn, mcls = 'msg note', text = '', turn = '';
    if (dstat.status === 'playing') {
      turn = mode === 'bot' ? (ds.turn === side ? 'Your turn! \u2B50' : "Bot's turn") : who + "'s turn";
      if (thinking) { cls += ' think'; msg.innerHTML = 'Thinking<span class="dots"><i></i><i></i><i></i></span>'; text = null; }
      else if (dstat.check) { cls += ' alert'; mcls = 'msg check'; text = '\u26A0\uFE0F Check! ' + who + "'s king needs help!"; }
      else if (selected !== null) text = 'Tap a dot or ring to move!';
      else text = humanTurn() ? 'Tap a piece, or drag it!' : '';
    } else {
      turn = 'Game over'; cls += ' done'; mcls = 'msg over';
      if (dstat.status === 'checkmate') {
        const w = dstat.winner === 'w' ? 'White' : 'Black';
        text = mode === 'bot' ? (dstat.winner === side ? '\u{1F389} Checkmate! You win! \u{1F451}' : '\u{1F917} Checkmate! The bot wins this time.') : '\u{1F389} Checkmate! ' + w + ' wins! \u{1F451}';
        } else if (dstat.status === 'stalemate') text = "\u{1F91D} Stalemate! " + who + " can't move, so it's a tie!";
      else text = '\u{1F91D} Draw! ' + ({ insufficient: 'Not enough pieces left to win.', fifty: 'No captures or pawn moves for a long time.', repetition: 'The same position happened 3 times.' }[dstat.reason] || '');
    }
    stEl.className = cls; tt.textContent = turn;
    msg.className = mcls; if (text !== null) msg.textContent = text;
    $('undoBtn').disabled = undoCount() === 0;
    for (const b of ['muteBtn', 'tMute']) {             // both icons are in the button; .muted shows the sound-off one
      $(b).classList.toggle('muted', AriaSfx.muted); $(b).setAttribute('aria-pressed', AriaSfx.muted ? 'true' : 'false');
      $(b).setAttribute('aria-label', AriaSfx.muted ? 'Sound is off. Turn sound on' : 'Sound is on. Turn sound off');
    }
  }

  const humanSide = () => (mode === 'bot' ? side : 'w');     // the small avatar sits on Aria's tray (White in two-player games)
  const trayAv = AriaAvatar.mini(null);
  function renderTrays() {
    const topSide = orient === 'w' ? 'b' : 'w', botSide = orient === 'w' ? 'w' : 'b';
    const total = (c) => moves.reduce((a, m) => a + (m.capture && Chess.colorOf(m.piece) === c ? VALS[m.capture.toLowerCase()] : 0), 0);
    const fill = (el, c, pos) => {
      const caps = moves.filter((m) => m.capture && Chess.colorOf(m.piece) === c).map((m) => m.capture)
        .sort((a, b) => VALS[b.toLowerCase()] - VALS[a.toLowerCase()]);
      const adv = total(c) - total(Chess.other(c));
      const sig = c + ':' + caps.join('') + ':' + adv + ':' + artSig() + ':' + humanSide();
      if (el._sig === sig) return; el._sig = sig;
      el.className = 'tray ' + pos + (c === 'b' ? ' bk' : '');
      // same-type pieces share one icon with a small xN badge, so a tray never needs more than 5 icons
      const groups = []; caps.forEach((p) => { const g = groups.find((x) => x.p.toLowerCase() === p.toLowerCase()); if (g) g.n++; else groups.push({ p, n: 1 }); });
      el.innerHTML = '<span class="who"></span><span class="caps">' + (groups.length ? groups.map((g) => '<span class="cap" data-type="' + g.p.toLowerCase() + '" data-n="' + g.n + '">' + pieceMarkup(codeOf(g.p), null, true) + (g.n > 1 ? '<b class="xn">×' + g.n + '</b>' : '') + '</span>').join('') : '<span class="none"></span>') + '</span>' + (adv > 0 ? '<span class="adv">+' + adv + '</span>' : '');
    };
    fill($('trayTop'), topSide, 'top'); fill($('trayBottom'), botSide, 'bottom');
    [[$('trayTop'), topSide], [$('trayBottom'), botSide]].forEach((p) => { const w = p[0].querySelector('.who'); if (w && p[1] === humanSide()) { w.classList.add('av'); if (trayAv.parentNode !== w) w.appendChild(trayAv); } });
    fitTrays();
  }
  // Size the captured-piece icons so every group fits the tray: shrink them (down to 24px) and, if that is not enough,
  // let .caps wrap onto more rows (the tray grows taller). Never sideways scrolling or clipping; the +N score keeps its place.
  function fitTrays() {
    [$('trayTop'), $('trayBottom')].forEach((el) => {
      const caps = el.querySelector('.caps'), items = caps ? caps.querySelectorAll('.cap') : [];
      if (!items.length) { el.style.removeProperty('--cs'); return; }
      el.style.removeProperty('--cs');
      const base = parseFloat(getComputedStyle(el).getPropertyValue('--cap')) || 30;   // the normal icon size (not a size set earlier)
      const cs = getComputedStyle(caps), gap = parseFloat(cs.columnGap) || 0;
      const avail = caps.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0);
      const g = items.length, min = Math.min(base, 24);
      let s = Math.min(base, (avail - (g - 1) * gap) / g);
      if (s < min) s = min;
      if (s < base - 0.5) el.style.setProperty('--cs', (Math.floor(s * 10) / 10) + 'px');
    });
  }
  function renderAll() { render(); renderChrome(); renderTrays(); }

  // ================= fit the board to the screen =================
  function fit() {
    if (window.AriaAppH) window.AriaAppH();             // keep --app-h = window.innerHeight (old iOS Safari: 100vh is wrong)
    const st = $('stage'), land = getComputedStyle($('mid')).display === 'contents';
    st.style.flex = ''; st.style.height = '';           // measure the free space first
    const cw = st.clientWidth, ch = st.clientHeight; if (!cw || !ch) return;
    const t = CURRENT_THEME, art = t.art && t.art.board ? t.art : null;
    if (art) {                                           // painted board: crop board.webp to the grid + a thin band of frame (ART_BAND) so the grid gets the space
      const g = t.grid || ART_GRID, grid = 8 * g.sq, m = grid * ART_BAND, crop = grid + 2 * m;
      // Every piece is as wide as its square, so tall ones (king, queen) rise above their square; rank 8 (or rank 1 on a flipped board) reaches above the board image.
      // Reserve that headroom above the board (--ovh) so nothing is clipped by the viewport, the trays or the frame: ovhR = headroom / board image size.
      const rise = pieceRise(t) + 0.1, ovhR = Math.max(0, rise * g.sq - m) / crop;   // +0.1 square: slack for the selected piece's hop and the drag lift
      const W = Math.max(120, Math.min(cw - 2, (ch - 2) / (1 + ovhR)));   // the cropped board image, as big as the stage allows (board + headroom)
      const k = W / crop, ovh = Math.ceil(ovhR * W);     // screen px per board-image px; headroom in px
      root.style.setProperty('--ovh', ovh + 'px');
      if (!land) { st.style.flex = 'none'; st.style.height = (Math.ceil(W) + ovh + 4) + 'px'; }
      const bw = $('boardwrap').style, cx = g.x - m, cy = g.y - m;
      root.style.setProperty('--aw', W.toFixed(2) + 'px');
      bw.setProperty('--bgs', (g.size * k).toFixed(2) + 'px'); bw.setProperty('--bgx', (-cx * k).toFixed(2) + 'px'); bw.setProperty('--bgy', (-cy * k).toFixed(2) + 'px');
      root.style.setProperty('--bx', (m * k).toFixed(2) + 'px'); root.style.setProperty('--by', (m * k).toFixed(2) + 'px');
      boardEl.style.setProperty('--bs', (grid * k).toFixed(2) + 'px'); root.style.setProperty('--bw', W.toFixed(2) + 'px');
      root.style.setProperty('--cap', Math.round(Math.min(46, Math.max(26, g.sq * k * 0.42))) + 'px');
      return;
    }
    root.style.setProperty('--ovh', '0px');
    const frame = parseFloat(getComputedStyle($('boardwrap')).paddingLeft) || 6;
    const bs = Math.max(160, Math.floor((Math.min(cw, ch - 10) - 2 * frame) / 8) * 8);
    if (!land) { st.style.flex = 'none'; st.style.height = (bs + 2 * frame + 10) + 'px'; }   // portrait: trays hug the board
    boardEl.style.setProperty('--bs', bs + 'px');
    root.style.setProperty('--bw', (bs + 2 * frame) + 'px');
    root.style.setProperty('--cap', Math.round(Math.min(46, Math.max(26, bs / 8 * 0.42))) + 'px');
  }
  if (window.ResizeObserver) { let roq = 0; new ResizeObserver(() => { if (!roq) roq = requestAnimationFrame(() => { roq = 0; fit(); fitTrays(); }); }).observe($('app')); };
  window.addEventListener('resize', () => { fit(); fitTrays(); }); window.addEventListener('orientationchange', () => setTimeout(() => { fit(); fitTrays(); }, 120));

  // ================= effects: whimsical animations live in the AriaFx hooks =================
  const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
  const mk = (n, fn) => { const f = []; for (let i = 0; i <= n; i++) { const t = i / n; f.push({ transform: fn(t), offset: t }); } return f; };
  function anim(el, frames, opts) {
    if (!el || reduced() || !el.animate) return Promise.resolve();
    const a = el.animate(frames, Object.assign({ fill: 'forwards', easing: 'linear' }, opts));
    return a.finished.catch(() => {});
  }
  function slidePiece(el, from, to, kind) {
    if (!el) return Promise.resolve();
    const a = sqEls[from].getBoundingClientRect(), b = sqEls[to].getBoundingClientRect();
    const dx = b.left - a.left, dy = b.top - a.top, S = a.width;
    const dist = Math.max(Math.abs((from >> 3) - (to >> 3)), Math.abs((from & 7) - (to & 7)));
    const len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len;
    sqEls[from].style.zIndex = 30;
    let frames, dur;
    if (kind === 'n') {          // knight: one big bouncy arc hop
      dur = 580;
      frames = mk(30, (t) => { const k = Math.min(t / 0.86, 1), arc = 4 * k * (1 - k), sc = 1 + 0.34 * arc; let sx = sc, sy = sc;
        if (t > 0.86) { const q = Math.sin((t - 0.86) / 0.14 * Math.PI); sx = 1 + 0.15 * q; sy = 1 - 0.15 * q; }
        return 'translate(' + dx * k + 'px,' + (dy * k - arc * S * 1.15) + 'px) rotate(' + (k < 1 ? 14 * Math.sin(k * 2 * Math.PI) : 0) + 'deg) scale(' + sx + ',' + sy + ')'; });
    } else if (kind === 'p') {   // pawn: little bunny hops, one per square
      const n = Math.max(1, dist); dur = n * 250;
      frames = mk(n * 12, (t) => { const seg = Math.min(Math.floor(t * n), n - 1), u = t * n - seg, k = (seg + u) / n, arc = 4 * u * (1 - u);
        let sy = 1, sx = 1; if (u > 0.8) { const q = Math.sin((u - 0.8) / 0.2 * Math.PI); sx = 1 + 0.14 * q; sy = 1 - 0.14 * q; } else if (u < 0.2) { const q = Math.sin(u / 0.2 * Math.PI); sx = 1 - 0.08 * q; sy = 1 + 0.1 * q; }
        return 'translate(' + dx * k + 'px,' + (dy * k - arc * S * 0.32) + 'px) scale(' + sx + ',' + sy + ')'; });
    } else if (kind === 'r' || kind === 'rc') {   // rook: sturdy slide + tiny bump when it stops
      dur = Math.min(520, 280 + 55 * dist);
      frames = mk(28, (t) => { const m1 = 0.82; let k, bump = 0, sx = 1, sy = 1;
        if (t < m1) k = ease(t / m1); else { k = 1; const u = (t - m1) / (1 - m1); bump = 0.08 * S * Math.sin(u * Math.PI); sx = 1 + 0.06 * Math.sin(u * Math.PI); sy = 1 - 0.05 * Math.sin(u * Math.PI); }
        return 'translate(' + (dx * k + ux * bump) + 'px,' + (dy * k + uy * bump) + 'px) scale(' + sx + ',' + sy + ')'; });
    } else if (kind === 'b') {   // bishop: smooth diagonal glide with a little sway
      dur = Math.min(560, 300 + 45 * dist);
      frames = mk(30, (t) => { const k = ease(t); return 'translate(' + dx * k + 'px,' + dy * k + 'px) rotate(' + 9 * Math.sin(t * Math.PI * 3) + 'deg)'; });
    } else if (kind === 'q') {   // queen: graceful twirl while gliding
      dur = 580;
      frames = mk(32, (t) => { const k = ease(t); return 'translate(' + dx * k + 'px,' + dy * k + 'px) rotate(' + 360 * k + 'deg) scale(' + (1 + 0.2 * Math.sin(t * Math.PI)) + ')'; });
    } else {                      // king: slow, proud waddle
      dur = 560;
      frames = mk(32, (t) => 'translate(' + dx * t + 'px,' + (dy * t - Math.abs(Math.sin(t * Math.PI * 4)) * S * 0.07) + 'px) rotate(' + 10 * Math.sin(t * Math.PI * 4) + 'deg)');
    }
    // particles + contact shadow follow the animation (sampled from the piece's own bounding box each frame)
    if (!reduced() && el && el.animate) {
      const jump = kind === 'n' || kind === 'p', nHops = kind === 'p' ? Math.max(1, dist) : 1;
      const shadow = sqEls[from].querySelector('.cshadow');
      const baseY = a.top + a.height * 0.86;          // ground line: near the bottom of the start square
      const t0 = performance.now(); let lastTrail = 0, hopSeen = 0;
      AriaParticles.puff(a.left + a.width / 2, baseY, S, jump ? 1 : 0.5);           // takeoff
      const step = (now) => {
        const t = Math.min(1, (now - t0) / dur), r = el.getBoundingClientRect();
        const cx = r.left + r.width / 2;
        const k = jump ? Math.min(t / 0.86, 1) : t;
        const groundY = baseY + dy * k;
        const pieceBottom = r.top + r.height * 0.86;
        const h = Math.max(0, Math.min(1.2, (groundY - pieceBottom) / S));
        if (shadow) {
          shadow.style.transform = 'translate(' + (cx - (a.left + a.width / 2)).toFixed(1) + 'px,' + (groundY - baseY).toFixed(1) + 'px) scale(' + (1 - 0.45 * h).toFixed(3) + ')';
          shadow.style.opacity = (1 - 0.6 * h).toFixed(3);
        }
        if (!jump && now - lastTrail > 45 && t < 0.97) { lastTrail = now; AriaParticles.trail(cx, pieceBottom - S * 0.05, S); }
        if (jump) {   // landing of each hop: the arc returns to the ground
          const seg = kind === 'p' ? t * nHops : Math.min(t / 0.86, 1);
          const done = kind === 'p' ? Math.floor(seg + 1e-6) : (t >= 0.86 ? 1 : 0);
          if (done > hopSeen) { hopSeen = done; AriaParticles.puff(cx, groundY, S, kind === 'n' ? 1.2 : 0.8); }
        }
        if (t < 1) requestAnimationFrame(step);
        else if (shadow) { shadow.style.transform = ''; shadow.style.opacity = ''; }
      };
      requestAnimationFrame(step);
    }
    const name = { n: 'knight-hop', p: 'pawn-bunny-hop', r: 'rook-slide', rc: 'rook-castle-slide', b: 'bishop-glide', q: 'queen-twirl', k: 'king-waddle' }[kind];
    fxLog.push(name);
    return anim(el, frames, { duration: dur });
  }
  const POOF_COLORS = ['#ffffff', '#ffe27a', '#ffc2e0', '#c9b3ff', '#aef0ff'];
  function poofAt(sq, n) {
    if (reduced()) return Promise.resolve();
    const r = sqEls[sq].getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, layer = $('fxlayer'), ps = [];
    for (let i = 0; i < (n || 10); i++) {
      const d = document.createElement('div'); d.className = 'poof'; d.style.left = cx + 'px'; d.style.top = cy + 'px'; d.style.setProperty('--c', POOF_COLORS[i % 5]);
      layer.appendChild(d);
      const ang = i / (n || 10) * Math.PI * 2 + Math.random() * 0.4, dist = r.width * (0.5 + Math.random() * 0.4);
      ps.push(d.animate([{ transform: 'translate(0,0) scale(.3) rotate(0)', opacity: 1 }, { transform: 'translate(' + Math.cos(ang) * dist + 'px,' + Math.sin(ang) * dist + 'px) scale(' + (1 + Math.random() * 0.7) + ') rotate(200deg)', opacity: 0 }],
        { duration: 420 + Math.random() * 80, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'forwards' }).finished.catch(() => {}).then(() => d.remove()));
    }
    return Promise.all(ps);
  }
  function confetti(n) {
    if (reduced() || AriaLite.level() === 'off') return;
    if (AriaLite.level() === 'lite') n = Math.round((n || 90) * 0.4);
    const layer = $('confetti'), cols = ['#ff6b8b', '#ffd84a', '#7fdc7a', '#5ec8ff', '#b07dff', '#ff9a56', '#fff'];
    for (let i = 0; i < (n || 90); i++) {
      const d = document.createElement('i'), x = Math.random() * 100, dur = 2200 + Math.random() * 1800, sway = (Math.random() - 0.5) * 160;
      d.style.left = x + '%'; d.style.background = cols[i % cols.length]; if (i % 3 === 0) { d.style.borderRadius = '50%'; d.style.width = d.style.height = '12px'; }
      layer.appendChild(d);
      d.animate([{ transform: 'translate(0,0) rotate(0)', opacity: 1 }, { transform: 'translate(' + sway + 'px,' + (innerHeight + 60) + 'px) rotate(' + (360 + Math.random() * 720) + 'deg)', opacity: 1 }],
        { duration: dur, delay: Math.random() * 500, easing: 'cubic-bezier(.3,.1,.6,1)', fill: 'forwards' }).finished.catch(() => {}).then(() => d.remove());
    }
  }
  window.AriaConfetti = confetti;
  const clearConfetti = () => { $('confetti').innerHTML = ''; };
  // brief light flash (capture / check / win). Opacity-only animation, skipped for reduced motion.
  function lightFlash(kind, ms) {
    const f = $('lightflash'); if (!f || reduced() || AriaLite.level() === 'off' || !f.animate) return;
    f.className = kind || '';
    f.animate([{ opacity: 0 }, { opacity: 1, offset: 0.18 }, { opacity: 0 }], { duration: ms || 600, easing: 'ease-out' });
  }

  // Hooks. Every hook may return a Promise; playMove awaits them in order. Replace any of them to change the show.
  const Fx = window.AriaFx = {
    beforeMove: async function (info) {},
    slide: async function (info) {                       // piece travels from -> to (skipped when the player already dragged it there)
      const m = info.move;
      if (!info.dropped) await slidePiece(info.pieceEl, m.from, m.to, m.piece.toLowerCase());
      if (m.rook) { const rel = sqEls[m.rook.from].querySelector('.piece'); await slidePiece(rel, m.rook.from, m.rook.to, 'rc'); }   // castling: rook slides after the king
    },
    capture: async function (info) {                     // soft sparkle poof, captured piece shrinks away
      const el = sqEls[info.capSq].querySelector('.piece');
      fxLog.push('capture-poof');
      { const cr = sqEls[info.capSq].getBoundingClientRect(); AriaParticles.burst(cr.left + cr.width / 2, cr.top + cr.height / 2, cr.width); lightFlash('warm', 520); }
      await Promise.all([poofAt(info.capSq, 6), anim(el, [{ transform: 'scale(1) rotate(0)', opacity: 1 }, { transform: 'scale(.25) rotate(40deg)', opacity: 0 }], { duration: 300, easing: 'ease-in' })]);
    },
    promote: async function (info) {
      const el = sqEls[info.to].querySelector('.piece'); fxLog.push('promote-pop');
      await Promise.all([poofAt(info.to, 12), anim(el, [{ transform: 'scale(.3)' }, { transform: 'scale(1.3)', offset: 0.6 }, { transform: 'scale(1)' }], { duration: 420 })]);
    },
    check: async function (info) {                       // the king wobbles
      const el = sqEls[info.kingSq].querySelector('.piece'); fxLog.push('king-wobble'); lightFlash('alert', 600);
      await anim(el, [{ transform: 'rotate(0)' }, { transform: 'rotate(-16deg)' }, { transform: 'rotate(14deg)' }, { transform: 'rotate(-10deg)' }, { transform: 'rotate(7deg)' }, { transform: 'rotate(0)' }], { duration: 520, easing: 'ease-in-out' });
    },
    gameOver: async function (info) {                    // confetti for a win
      if (info.celebrate) { fxLog.push('confetti'); confetti(100); lightFlash('warm', 900); }
    },
    afterMove: async function (info) {},
  };

  // ================= playing a move (one pipeline for taps, drags, the bot, undo-free replays) =================
  async function playMove(move, opts) {
    opts = opts || {};
    busy = true; selected = null; targets = [];
    const info = { move, state, from: move.from, to: move.to, capSq: move.capSq, rook: move.rook || null, promo: move.promo, piece: move.piece,
      pieceEl: sqEls[move.from].querySelector('.piece'), dropped: !!opts.dragEl, dragEl: opts.dragEl || null, sqEls, boardEl };
    // status pill: switch to the side who is to move next right away, not after the animation
    dispState = Chess.makeMove(state, move);
    dispStatus = computeStatus(dispState, keys.concat([Chess.positionKey(dispState)]));
    render(); renderChrome();
    if (info.dropped && info.pieceEl) info.pieceEl.style.visibility = 'hidden';
    AriaSfx.move(move.piece.toLowerCase());
    await Fx.beforeMove(info);
    await Fx.slide(info);
    if (!move.capture) AriaSfx.land();
    if (move.capture) { AriaSfx.capture(); await Fx.capture(info); }
    state = Chess.makeMove(state, move); states.push(state); moves.push(move); keys.push(Chess.positionKey(state)); lastMove = move;
    status = computeStatus(); dispState = null; dispStatus = null;
    sqEls.forEach((e) => { e.style.zIndex = ''; const p = e.querySelector('.piece'); if (p) killAnims(p); });
    if (info.dragEl) info.dragEl.remove();
    document.querySelectorAll('.dshadow').forEach((n) => n.remove());
    renderAll();
    if (move.promo) { AriaSfx.promote(); await Fx.promote(info); }
    if (status.check && status.status === 'playing') { AriaSfx.check(); await Fx.check({ kingSq: Chess.kingSquare(state.board, state.turn), sqEls }); }
    save();
    if (status.status !== 'playing') await finishGame();
    await Fx.afterMove(info);
    if (status.status === 'playing' && mode === 'two' && flip) { await sleep(reduced() ? 0 : 450); orient = computeOrient(); renderAll(); }
    busy = false;
    renderAll();
    if (status.status === 'playing') maybeBot();
  }

  async function finishGame() {
    const s = status; let em = '\u{1F91D}', title = 'Draw!', text = '', celebrate = false;
    if (s.status === 'checkmate') {
      const w = s.winner === 'w' ? 'White' : 'Black';
      if (mode === 'bot') {
        if (s.winner === side) { em = '\u{1F389}'; title = 'You did it, Aria!'; text = 'Checkmate! You win! Amazing playing!'; celebrate = true; }
        else { em = '\u{1F917}'; title = 'Good try!'; text = 'The bot won this time. Want to play again?'; }
      } else { em = '\u{1F389}'; title = 'Checkmate!'; text = w + ' wins! Great game, both of you!'; celebrate = true; }
    } else if (s.status === 'stalemate') { title = 'Stalemate!'; text = "Nobody can move, so it's a tie!"; }
    else text = ({ insufficient: "There aren't enough pieces left to win.", fifty: 'No captures or pawn moves for a long time.', repetition: 'The same position happened three times.' }[s.reason]) || '';
    if (celebrate) AriaSfx.win(); else AriaSfx.draw();      // a draw, or the bot won: a friendly shrug instead of a fanfare
    await Fx.gameOver({ status: s.status, winner: s.winner, reason: s.reason, celebrate, sqEls, boardEl });
    $('winEm').textContent = em; candy($('winTitle'), title); $('winText').textContent = text;
    await sleep(reduced() ? 0 : 500);
    $('win').classList.remove('hidden');
    // avatar treasures: only games against the bot count
    $('winStars').classList.toggle('hidden', mode !== 'bot');
    if (mode === 'bot') {
      const r = AriaAvatar.award({ mode, id: gid, result: s.status === 'checkmate' ? (s.winner === side ? 'win' : 'loss') : 'draw' });
      $('winStars').textContent = (r.star && !r.item ? '\u2B50 You earned a star!  ' : '') + AriaAvatar.starsText();
      if (r.item) setTimeout(() => AriaAvatar.showUnlock(r.item), reduced() ? 200 : 900);
    }
  }
  function hideWin() { $('win').classList.add('hidden'); clearConfetti(); }

  // ================= the bot (Web Worker built from the engine source; main-thread fallback) =================
  const WORKER_GLUE = 'self.onmessage=function(e){var d=e.data,u=null;try{u=AriaAI.choose(d.fen,d.level,d.ms);}catch(err){}self.postMessage({id:d.id,uci:u});};';
  let worker = null, workerOK = true, aiMode = 'worker', reqId = 0; const pending = new Map();
  function mainThreadAI(fen, lv, ms) { try { return AriaAI.choose(fen, lv, ms); } catch (e) { return null; } }
  function getWorker() {
    if (worker || !workerOK) return worker;
    try {
      const src = $('engine').textContent + '\n' + $('ai').textContent + '\n' + WORKER_GLUE;
      worker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
      worker.onmessage = (e) => { const p = pending.get(e.data.id); if (p) { pending.delete(e.data.id); p.res(e.data.uci); } };
      worker.onerror = () => { workerOK = false; aiMode = 'main'; worker = null; pending.forEach((p) => p.res(mainThreadAI(p.fen, p.lv, p.ms))); pending.clear(); };
    } catch (e) { workerOK = false; aiMode = 'main'; worker = null; }
    return worker;
  }
  function askAI(fen, lv) {
    const ms = lv === 'hard' ? 1000 : 0;
    return new Promise((res) => {
      const w = getWorker();
      if (w) {
        const id = ++reqId; pending.set(id, { res, fen, lv, ms }); w.postMessage({ id, fen, level: lv, ms });
        setTimeout(() => { const p = pending.get(id); if (p) { pending.delete(id); workerOK = false; aiMode = 'main'; res(mainThreadAI(fen, lv, ms)); } }, ms + 5000);   // watchdog: worker silent -> compute here
      }
      else setTimeout(() => res(mainThreadAI(fen, lv, ms)), 30);
    });
  }
  function maybeBot() {
    if (mode !== 'bot' || status.status !== 'playing' || state.turn !== botColor() || thinking || busy || menuOpen || titleOpen) return;
    thinking = true; const token = ++botToken; renderChrome(); render();
    const t0 = performance.now(), fen = Chess.toFEN(state);
    askAI(fen, level).then(async (uci) => {
      const minWait = level === 'beginner' ? 600 : level === 'easy' ? 650 : level === 'medium' ? 800 : 900;
      await sleep(reduced() ? 150 : Math.max(0, minWait - (performance.now() - t0)));
      if (token !== botToken) return;
      thinking = false;
      let m = uci && Chess.moveFromUCI(state, uci);
      if (!m) { const ms = Chess.legalMoves(state); m = ms[Math.floor(Math.random() * ms.length)]; }
      playMove(m);
    });
  }

  // ================= undo =================
  function undoCount() {
    if (busy || thinking || pendingPromo || !moves.length) return 0;
    if (mode === 'two') return 1;
    const first = side === 'b' ? 1 : 0, n = state.turn === side ? 2 : 1;
    return moves.length - n >= first ? n : 0;
  }
  function doUndo() {
    const n = undoCount(); if (!n) return;
    AriaSfx.undo();
    dispState = null; dispStatus = null;
    for (let i = 0; i < n; i++) { states.pop(); moves.pop(); keys.pop(); }
    state = states[states.length - 1]; lastMove = moves[moves.length - 1] || null;
    selected = null; targets = []; botToken++; status = computeStatus(); orient = computeOrient(); hideWin();
    renderAll(); save();
  }

  // ================= save / load =================
  // each game has an id, so an avatar treasure is awarded once per game (resume / undo + replay can't award twice)
  let gid = '';
  const newGid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  function save() {
    LS.set(SAVE_KEY, JSON.stringify({ v: 1, mode, level, side, flip, theme: themeId, startFEN, fen: Chess.toFEN(state), moves: moves.map((m) => Chess.moveToUCI(m)), gid, savedAt: Date.now() }));
  }
  function loadSave() {
    try {
      const o = JSON.parse(LS.get(SAVE_KEY) || 'null'); if (!o || o.v !== 1) return null;
      const s0 = Chess.parseFEN(o.startFEN); let st = s0; const ms = [], ss = [s0], ks = [Chess.positionKey(s0)];
      for (const u of o.moves) { const m = Chess.moveFromUCI(st, u); if (!m) return null; st = Chess.makeMove(st, m); ms.push(m); ss.push(st); ks.push(Chess.positionKey(st)); }
      return { o, ms, ss, ks };
    } catch (e) { return null; }
  }
  function restore(sv) {
    dispState = null; dispStatus = null;
    const o = sv.o; mode = o.mode === 'bot' ? 'bot' : 'two'; level = ['beginner', 'easy', 'medium', 'hard'].includes(o.level) ? o.level : 'easy'; side = o.side === 'b' ? 'b' : 'w'; flip = !!o.flip;
    gid = o.gid || newGid(); startFEN = o.startFEN; states = sv.ss; moves = sv.ms; keys = sv.ks; state = states[states.length - 1]; lastMove = moves[moves.length - 1] || null;
    selected = null; targets = []; busy = false; thinking = false; pendingPromo = null; botToken++; status = computeStatus(); orient = computeOrient();
    hideWin(); renderAll();
  }

  // ================= new game / menu =================
  function resetGame(fen) {
    dispState = null; dispStatus = null;
    gid = newGid(); startFEN = fen || Chess.START_FEN; const s0 = Chess.parseFEN(startFEN);
    states = [s0]; moves = []; keys = [Chess.positionKey(s0)]; state = s0; lastMove = null; selected = null; targets = [];
    busy = false; thinking = false; pendingPromo = null; botToken++; hideWin(); $('promo').classList.add('hidden');
    status = computeStatus(); orient = computeOrient(); renderAll();
  }
  function startGame(o) {
    mode = o.mode; level = o.level || level; side = o.side || 'w'; flip = !!o.flip;
    resetGame(); hideTitle(); closeMenu(true); save(); AriaSfx.musicStart(); maybeBot();
  }
  const ui = { mode: 'bot', side: 'w' };
  const gameInProgress = () => moves.length > 0 && status.status === 'playing';
  function syncMenu() {
    document.querySelectorAll('#modeSeg .segbtn').forEach((b) => b.classList.toggle('on', b.dataset.mode === ui.mode));
    document.querySelectorAll('#sideSeg .segbtn').forEach((b) => b.classList.toggle('on', b.dataset.side === ui.side));
    $('botOpts').classList.toggle('hidden', ui.mode !== 'bot'); $('twoOpts').classList.toggle('hidden', ui.mode !== 'two');
  }
  // the setup card: pick mode / colour / bot level. Opened from the title screen (Play vs Bot, Two Players) or in game (menu, New Game, Play again)
  function openMenu(modeHint) {
    if (!menuOpen) AriaSfx.menu_open();
    menuOpen = true;
    ui.mode = modeHint || (moves.length ? mode : 'bot'); ui.side = side; $('flipChk').checked = false; syncMenu();
    $('backRow').classList.toggle('hidden', titleOpen || !gameInProgress());
    syncFx(); syncAudio(); $('menu').classList.remove('hidden'); render();
  }
  // Effects control in the menu: Auto / Full / Lite / Off
  const FX_WHY = { fps: 'this screen looks slow', memory: 'this device has little memory', ios: 'this is an older iPad/iPhone' };
  function syncFx() {
    const m = AriaLite.mode(), l = AriaLite.level();
    document.querySelectorAll('#fxSeg .segbtn').forEach((b) => { const on = b.dataset.fx === m; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
    $('fxNote').textContent = m === 'auto' ? (l === 'full' ? 'Auto: full effects.' : 'Auto chose Lite because ' + (FX_WHY[AriaLite.reason()] || 'this device is slow') + '.') : m === 'full' ? 'All the sparkles!' : m === 'lite' ? 'Fewer sparkles, no blur. Easier on older iPads.' : 'No sparkles or glow at all.';
  }
  document.querySelectorAll('#fxSeg .segbtn').forEach((b) => b.addEventListener('click', () => AriaLite.setMode(b.dataset.fx)));
  // Music / Sounds on-off in the menu (the speaker button still mutes both)
  function syncAudio() {
    [['musicSeg', AriaAudio.musicOn()], ['soundsSeg', AriaAudio.soundsOn()]].forEach((p) => document.querySelectorAll('#' + p[0] + ' .segbtn').forEach((b) => { const on = (b.dataset.v === 'on') === p[1]; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); }));
    $('audNote').textContent = AriaSfx.muted ? 'The speaker button is muting everything.' : '';
    syncVol();
  }
  // Music / Sound effects volume sliders (0-100, saved; they move the Web Audio gain live). 100 is the original level.
  function paintVol(id, v) { const e = $(id); e.value = v; e.style.setProperty('--p', v + '%'); $(id + 'Pc').textContent = v + '%'; e.setAttribute('aria-valuetext', v + ' percent'); }
  function syncVol() { paintVol('musicVol', Math.round(AriaAudio.musicVolume() * 100)); paintVol('soundsVol', Math.round(AriaAudio.soundsVolume() * 100)); }
  $('musicVol').addEventListener('input', (e) => { const v = +e.target.value; AriaAudio.setMusicVolume(v / 100); paintVol('musicVol', v); });
  $('soundsVol').addEventListener('input', (e) => { const v = +e.target.value; AriaAudio.setSoundsVolume(v / 100); paintVol('soundsVol', v); });
  $('soundsVol').addEventListener('change', () => AriaSfx.select());      // let go of the slider: hear how loud the effects are now
  // Credits: built from the per-world music manifests (assets/audio/music/<world>.json), so swapping a track updates the screen too
  const el = (tag, cls, text) => { const x = document.createElement(tag); if (cls) x.className = cls; if (text != null) x.textContent = text; return x; };
  function renderCredits(data) {
    const body = $('creditsBody'); body.textContent = '';
    const by = [], cc0 = [];
    data.forEach((w) => { const wn = w.name || (THEMES[w.world] && THEMES[w.world].name) || w.world; if (!w.tracks) { body.appendChild(el('div', 'crerr', wn + ': the credits could not be loaded.')); return; } w.tracks.forEach((t) => (t.credit_required ? by : cc0).push({ t: t, world: wn, id: w.world })); });
    if (by.length) {
      body.appendChild(el('h3', 'crh', 'Needs a credit (Creative Commons Attribution 4.0)'));
      by.forEach((x) => {
        const box = el('div', 'crt by'); box.dataset.world = x.id; box.dataset.track = x.t.id;
        String(x.t.attribution || '').split('\n').forEach((line) => {
          if (/^https?:\/\//.test(line)) { const a = el('a', 'crl', line); a.href = line; a.target = '_blank'; a.rel = 'noopener noreferrer'; box.appendChild(el('div', 'crline')).appendChild(a); }
          else box.appendChild(el('div', 'crline', line));
        });
        body.appendChild(box);
      });
    }
    if (cc0.length) {
      body.appendChild(el('h3', 'crh', 'Free music (CC0, public domain)'));
      cc0.forEach((x) => { const box = el('div', 'crt zero'); box.dataset.world = x.id; box.dataset.track = x.t.id; box.appendChild(el('div', 'crline', x.t.title + ' by ' + x.t.author)); box.appendChild(el('div', 'crw', x.world)); body.appendChild(box); });
    }
    body.appendChild(el('div', 'crfoot', 'Sound effects and the title jingle were made for Aria Chess (CC0).'));
  }
  function openCredits() {
    AriaSfx.menu_open(); const body = $('creditsBody'); body.textContent = 'Loading...';
    $('credits').classList.remove('hidden'); body.scrollTop = 0; $('credits').querySelector('.card').scrollTop = 0;
    AriaAudio.creditData(THEME_ORDER).then(renderCredits);
  }
  function closeCredits() { AriaSfx.menu_close(); $('credits').classList.add('hidden'); }
  $('creditsBtn').addEventListener('click', openCredits);
  $('creditsX').addEventListener('click', closeCredits);
  $('creditsDone').addEventListener('click', closeCredits);
  document.querySelectorAll('#musicSeg .segbtn').forEach((b) => b.addEventListener('click', () => { AriaAudio.setMusicOn(b.dataset.v === 'on'); syncAudio(); }));
  document.querySelectorAll('#soundsSeg .segbtn').forEach((b) => b.addEventListener('click', () => { AriaAudio.setSoundsOn(b.dataset.v === 'on'); syncAudio(); }));
  AriaLite.onChange(() => { syncFx(); if (titleOpen) AriaTitleFx.start(themeId); });
  function closeMenu(skipBot) { menuOpen = false; $('menu').classList.add('hidden'); renderAll(); if (!skipBot) maybeBot(); }

  // ================= title screen: shown first on launch, and from the Home button =================
  function showTitle() {
    if (pendingPromo) { pendingPromo = null; $('promo').classList.add('hidden'); }
    selected = null; targets = []; hideWin(); menuOpen = false; $('menu').classList.add('hidden'); $('themesModal').classList.add('hidden');
    titleOpen = true; AriaAudio.title(true);
    $('tKeep').classList.toggle('hidden', !gameInProgress());
    const t = $('title'); t.classList.remove('in'); t.classList.remove('hidden'); document.body.classList.add('titleon');
    void t.offsetWidth; t.classList.add('in');               // restart the pop-in / fade
    AriaTitleFx.start(themeId); renderAll();
  }
  function hideTitle() {
    if (!titleOpen) return;
    titleOpen = false; AriaTitleFx.stop(); AriaAudio.title(false);
    $('title').classList.add('hidden'); $('title').classList.remove('in'); document.body.classList.remove('titleon');
    fit(); renderAll();
  }
  // each letter of a heading in a logo colour (pink, orange, purple, teal, lime, yellow), read out as one word
  function candy(el, text) {
    text = text == null ? el.textContent : text;
    el.setAttribute('aria-label', text);
    el.innerHTML = text.split(' ').map((w) => '<span class="cw" aria-hidden="true">' + [...w].map((c) => '<span class="cl">' + c.replace(/[&<>]/g, (x) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[x])) + '</span>').join('') + '</span>').join('<span class="sp" aria-hidden="true"> </span>');
    el.querySelectorAll('.cl').forEach((c, i) => { c.style.color = ['var(--pk)', 'var(--or)', 'var(--pu)', 'var(--te)', 'var(--li)', 'var(--ye)'][i % 6]; });
  }
  document.querySelectorAll('h2.candy').forEach((h) => candy(h));
  document.querySelectorAll('#modeSeg .segbtn').forEach((b) => b.addEventListener('click', () => { ui.mode = b.dataset.mode; syncMenu(); }));
  document.querySelectorAll('#sideSeg .segbtn').forEach((b) => b.addEventListener('click', () => { ui.side = b.dataset.side; syncMenu(); }));
  document.querySelectorAll('.level').forEach((b) => b.addEventListener('click', () => startGame({ mode: 'bot', level: b.dataset.level, side: ui.side })));
  $('startTwo').addEventListener('click', () => startGame({ mode: 'two', flip: $('flipChk').checked }));
  $('closeMenu').addEventListener('click', () => { AriaSfx.menu_close(); closeMenu(false); });
  $('menuX').addEventListener('click', () => { AriaSfx.menu_close(); if (titleOpen) { menuOpen = false; $('menu').classList.add('hidden'); } else closeMenu(false); });
  $('tKeep').addEventListener('click', () => { hideTitle(); closeMenu(false); });
  $('tBot').addEventListener('click', () => openMenu('bot'));
  $('tTwo').addEventListener('click', () => openMenu('two'));
  $('tThemes').addEventListener('click', openThemes);
  $('tDress').addEventListener('click', () => AriaAvatar.open('pick'));
  AriaAvatar.mini($('keepAv')); AriaAvatar.mini($('dressAv'));
  $('homeBtn').addEventListener('click', () => { if (!busy) showTitle(); });
  $('tMute').addEventListener('click', () => { AriaSfx.setMuted(!AriaSfx.muted); renderChrome(); syncAudio(); });
  $('menuBtn').addEventListener('click', () => { if (!busy) openMenu(false); });
  $('newGame').addEventListener('click', () => { if (!busy) openMenu(false); });
  $('undoBtn').addEventListener('click', doUndo);
  $('winAgain').addEventListener('click', () => { hideWin(); openMenu(false); });
  $('winLook').addEventListener('click', () => { hideWin(); renderAll(); });
  $('muteBtn').addEventListener('click', () => { AriaSfx.setMuted(!AriaSfx.muted); renderChrome(); syncAudio(); });
  // the button pip plays for every button except the ones that make a sound of their own
  const OWN_SOUND = '#menuBtn,#newGame,#closeMenu,#menuX,#themeBtn,#themeDone,#themeX,#tThemes,#tBot,#tTwo,#tKeep,#undoBtn,#homeBtn,#winAgain,.tcard,#tDress,#avX,#avDone,#avPrev,#avNext,#avDress,.avitem,#avFriends,#creditsBtn,#creditsX,#creditsDone';
  document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('button'); if (b && !b.matches(OWN_SOUND)) AriaSfx.button(); }, true);

  // ================= themes =================
  // art for a theme is looked up the first time it's needed (boot: the saved theme; picker: all, for thumbnails); then re-applied if it turned up
  function ensureArt(t) {
    return loadThemeArt(t).then(() => {
      if (t.id === themeId && appliedKey !== t.id + ':' + (t.art ? 1 : 0) + ':0') applyTheme(t.id, false);
      if (!$('themesModal').classList.contains('hidden')) buildThemeGrid();
      return t;
    });
  }
  const loadAllArt = () => Promise.all(THEME_ORDER.map((id) => ensureArt(THEMES[id])));
  function applyTheme(id, persist) {
    const t = THEMES[id] || THEMES.candy; themeId = t.id; CURRENT_THEME = t;
    THEME_ORDER.forEach((o) => { if (o !== t.id && THEMES[o].artCache) THEMES[o].artCache.length = 0; });   // drop other themes' decoded art
    ensureArt(t);
    for (const k in t.vars) root.style.setProperty(k, t.vars[k]);
    document.body.dataset.theme = t.id;
    const art = t.art, bd = art && art.board, bgL = art && art.bgLandscape, sky = $('sky');
    appliedKey = t.id + ':' + (art ? 1 : 0) + ':' + (t.artPending ? 1 : 0);
    document.body.classList.toggle('artboard', !!bd);
    $('boardwrap').style.setProperty('--boardimg', bd ? 'url("' + bd + '")' : 'none');
    sky.classList.toggle('artbg', !!bgL);
    if (bgL) { sky.style.setProperty('--bgl', 'url("' + bgL + '")'); sky.style.setProperty('--bgp', 'url("' + art.bgPortrait + '")'); sky.innerHTML = ''; }
    else { sky.innerHTML = t.artPending ? '' : t.scene(); }
    const meta = document.querySelector('meta[name=theme-color]'); if (meta) meta.setAttribute('content', t.vars['--bgc'] || '#dfb3ca');
    Object.keys(t.pieces || {}).forEach((k) => { const im = new Image(); im.src = t.pieces[k]; });   // preload full-res art
    fit();
    if (state) { renderAll(); $('trayTop')._sig = $('trayBottom')._sig = null; renderTrays(); }
    if (persist !== false) { LS.set(THEME_KEY, t.id); if (states.length) save(); }
    if (titleOpen && AriaTitleFx.stats().theme !== t.id) AriaTitleFx.start(t.id);
    AriaAudio.setTheme(t.id);                // the music follows the theme (crossfade)
  }
  function buildThemeGrid() {
    const g = $('themeGrid'); g.innerHTML = '';
    THEME_ORDER.forEach((id) => {
      const t = THEMES[id], v = t.vars, c = document.createElement('button');
      c.className = 'tcard' + (id === themeId ? ' on' : ''); c.dataset.theme = id;
      let sq = ''; for (let i = 0; i < 12; i++) { const r = i >> 2, cc = i & 3; sq += '<div style="background:' + (((r + cc) & 1) ? v['--dark'] : v['--light']) + '">' + (i === 5 ? pieceMarkup('wN', t, true) : i === 6 ? pieceMarkup('bP', t, true) : '') + '</div>'; }
      const ab = t.art && t.art.board, tbg = t.art && t.art.bgLandscape ? 'url(&quot;' + t.art.bgLandscape + '&quot;) center/cover' : v['--bg'];
      c.innerHTML = '<div class="thumb" style="background:' + tbg + '">' + (ab ? '<img class="tboard" alt="" src="' + t.art.board + '">' : '<div class="mini" style="--sq-edge:' + v['--sq-edge'] + '">' + sq + '</div>') + '</div><div>' + t.emoji + ' ' + t.name + '</div>';
      c.addEventListener('click', () => { if (id !== themeId) AriaSfx.theme_switch(); applyTheme(id); buildThemeGrid(); });
      g.appendChild(c);
    });
  }
  function openThemes() { AriaSfx.menu_open(); loadAllArt(); buildThemeGrid(); $('themesModal').classList.remove('hidden'); render(); }
  function closeThemes() { $('themesModal').classList.add('hidden'); renderAll(); }
  $('themeBtn').addEventListener('click', openThemes);
  $('themeDone').addEventListener('click', () => { AriaSfx.menu_close(); closeThemes(); });
  $('themeX').addEventListener('click', () => { AriaSfx.menu_close(); closeThemes(); });

  // ================= promotion picker =================
  function askPromotion(ms) {
    pendingPromo = ms; const col = state.turn, box = $('promoChoices'); box.innerHTML = '';
    for (const t of ['q', 'r', 'b', 'n']) {
      const b = document.createElement('button'); b.className = 'choice'; b.dataset.promo = t;
      b.innerHTML = '<div class="pic">' + pieceMarkup(col + t.toUpperCase(), null, true) + '</div><span>' + NAMES[t][0].toUpperCase() + NAMES[t].slice(1) + '</span>';
      b.addEventListener('click', (e) => { e.stopPropagation(); const m = ms.find((x) => x.promo === t); pendingPromo = null; $('promo').classList.add('hidden'); playMove(m); });
      box.appendChild(b);
    }
    $('promo').classList.remove('hidden');
  }
  $('promo').addEventListener('click', (e) => { if (e.target === $('promo')) { pendingPromo = null; $('promo').classList.add('hidden'); deselect(); } });

  // ================= input: pointer events (touch, mouse and pen) with tap-tap and drag-and-drop =================
  function select(s) { selected = s; targets = Chess.legalMovesFrom(state, s); AriaSfx.select(); render(); renderChrome(); }
  function deselect() { selected = null; targets = []; render(); renderChrome(); }
  let drag = null;
  const isMine = (s) => { const p = state.board[s]; return p !== 0 && Chess.colorOf(p) === state.turn; };

  // Moves of the selected piece that a tap or drop on square s stands for: the moves that land on s, plus (for en passant)
  // the en passant capture whose ring is drawn on the enemy pawn on s, so tapping or dropping on that ringed pawn plays it.
  function movesAt(s) {
    const direct = targets.filter((m) => m.to === s);
    return direct.length ? direct : targets.filter((m) => m.flag === 'ep' && m.capSq === s);
  }
  function tryMoveTo(s, dragEl) {
    const ms = movesAt(s);
    if (!ms.length) return false;
    if (ms.length > 1 || ms[0].promo) { if (dragEl) dragEl.remove(); askPromotion(ms); return true; }
    playMove(ms[0], { dragEl }); return true;
  }
  boardEl.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return;
    e.preventDefault();
    if (!interactive()) return;
    const s = sqAtPoint(e.clientX, e.clientY); if (s < 0) return;
    drag = { id: e.pointerId, sq: s, x0: e.clientX, y0: e.clientY, active: false, mine: isMine(s), wasSel: selected === s, el: null, type: e.pointerType };
    try { boardEl.setPointerCapture(e.pointerId); } catch (err) {}
    if (drag.mine && selected !== s) select(s);
  });
  boardEl.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.active) {
      if (!drag.mine || Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < (drag.type === 'mouse' ? 5 : 9)) return;
      startDrag(e);
    }
    moveDrag(e);
  });
  function startDrag(e) {
    drag.active = true; document.body.classList.add('dragging');
    const sq = sqPx(), size = sq * 1.4, el = document.createElement('div');
    el.className = 'drag-piece'; el.style.width = el.style.height = size + 'px'; el.innerHTML = pieceMarkup(codeOf(state.board[drag.sq]));
    document.body.appendChild(el); drag.el = el; drag.size = size; drag.sqpx = sq;
    const ds = document.createElement('div'); ds.className = 'dshadow'; document.body.appendChild(ds); drag.shadow = ds;
    drag.kind = codeOf(state.board[drag.sq])[1].toLowerCase(); drag.lastTrail = 0;
    { const r0 = sqEls[drag.sq].getBoundingClientRect(); AriaParticles.puff(r0.left + r0.width / 2, r0.top + r0.height * 0.86, r0.width, 0.8); }   // lifted off the square
    drag.off = drag.type === 'mouse' ? sq * 0.12 : sq * 0.5;           // lifted above the fingertip so it stays visible
    const pe = sqEls[drag.sq].querySelector('.piece'); if (pe) pe.classList.add('ghost');   // ghost stays on the start square
    if (el.animate && !reduced()) el.animate([{ scale: '.8' }, { scale: '1.08' }, { scale: '1' }], { duration: 180, easing: 'ease-out' });
    AriaSfx.select();
  }
  function moveDrag(e) {
    const x = e.clientX, y = e.clientY - drag.off;
    drag.el.style.transform = 'translate3d(' + (x - drag.size / 2) + 'px,' + (y - drag.size / 2) + 'px,0)';
    if ((drag.kind === 'r' || drag.kind === 'b' || drag.kind === 'q' || drag.kind === 'k')) {   // sliding pieces leave a soft trail while dragged
      const now = performance.now();
      if (now - drag.lastTrail > 55) { drag.lastTrail = now; AriaParticles.trail(x, y + drag.off + drag.sqpx * 0.3, drag.sqpx); }
    }
    if (drag.shadow) {   // shadow stays on the board under the lifted piece: smaller + fainter the higher it is lifted
      const lift = Math.min(1, drag.off / (drag.sqpx * 0.6)), ss = drag.sqpx * 0.62 * (1 - 0.4 * lift);
      drag.shadow.style.width = ss + 'px'; drag.shadow.style.height = ss * 0.22 + 'px';
      drag.shadow.style.transform = 'translate3d(' + (x - ss / 2) + 'px,' + (y + drag.off - ss * 0.11 - drag.sqpx * 0.06) + 'px,0)';
      drag.shadow.style.opacity = (0.9 - 0.5 * lift).toFixed(2);
    }
    const s = sqAtPoint(x, y);
    if (s !== drag.hover) { if (drag.hover >= 0 && drag.hover != null) sqEls[drag.hover].classList.remove('drophover'); drag.hover = s; if (s >= 0 && movesAt(s).length) sqEls[s].classList.add('drophover'); }
  }
  function endPointer(e, cancelled) {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null;
    if (d.shadow) { d.shadow.remove(); d.shadow = null; }
    try { boardEl.releasePointerCapture(e.pointerId); } catch (err) {}
    document.body.classList.remove('dragging');
    sqEls.forEach((q) => q.classList.remove('drophover'));
    if (d.active) {
      const target = cancelled ? -1 : sqAtPoint(e.clientX, e.clientY - d.off);
      const dropMoves = target >= 0 ? movesAt(target) : [];
      if (target >= 0 && target !== d.sq && dropMoves.length) {
        const land = dropMoves[0].to;                          // en passant dropped on the ringed pawn: the piece lands on the empty square behind it
        const r = sqEls[land].getBoundingClientRect();     // snap the lifted piece onto the square
        d.el.style.transform = 'translate3d(' + (r.left + r.width / 2 - d.size / 2) + 'px,' + (r.top + r.height / 2 - d.size / 2) + 'px,0)';
        d.el.style.transition = 'transform .09s ease-out'; d.el.style.width = d.el.style.height = r.width * 1.0 + 'px';
        d.el.style.transform = 'translate3d(' + r.left + 'px,' + r.top + 'px,0)';
        const dragEl = d.el;
        if (!tryMoveTo(target, dragEl)) snapBack(d);
      } else { if (!cancelled && target >= 0 && target !== d.sq) AriaSfx.illegal(); snapBack(d); }      // dropped on a square it can't go to
      return;
    }
    if (cancelled) return;
    const s = sqAtPoint(e.clientX, e.clientY);
    if (s !== d.sq) return;
    if (selected !== null) {
      if (s === selected) { if (d.wasSel) deselect(); return; }
      if (tryMoveTo(s, null)) return;
      if (isMine(s)) { select(s); return; }
      AriaSfx.illegal(); deselect();
    }
  }
  function snapBack(d) {      // cancel: the lifted piece glides home, the ghost fills back in
    const r = sqEls[d.sq].getBoundingClientRect(), el = d.el;
    const done = () => { el.remove(); const pe = sqEls[d.sq].querySelector('.piece'); if (pe) pe.classList.remove('ghost'); };
    if (reduced() || !el.animate) return done();
    el.animate([{ transform: el.style.transform }, { transform: 'translate3d(' + (r.left + r.width / 2 - d.size / 2) + 'px,' + (r.top + r.height / 2 - d.size / 2) + 'px,0)' }], { duration: 170, easing: 'ease-out', fill: 'forwards' }).finished.then(done, done);
  }
  boardEl.addEventListener('pointerup', (e) => endPointer(e, false));
  boardEl.addEventListener('pointercancel', (e) => endPointer(e, true));
  boardEl.addEventListener('lostpointercapture', (e) => { if (drag && e.pointerId === drag.id) endPointer(e, true); });
  // No zoom, no callout, no rubber-band, no text selection
  boardEl.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
  document.addEventListener('touchmove', (e) => { if (!(e.target.closest && e.target.closest('.card'))) e.preventDefault(); }, { passive: false });
  ['gesturestart', 'gesturechange', 'gestureend'].forEach((n) => document.addEventListener(n, (e) => e.preventDefault()));
  ['contextmenu', 'dblclick', 'selectstart', 'dragstart'].forEach((n) => document.addEventListener(n, (e) => e.preventDefault()));

  // ================= public surface (tests, and later features) =================
  window.AriaChessApp = {
    getState: () => state, getFEN: () => Chess.toFEN(state), getStatus: () => status, getMoveLog: () => moves.map((m) => Chess.moveToUCI(m)), getStartFEN: () => startFEN,
    loadFEN(fen) { resetGame(fen); closeMenu(true); save(); }, newGame: () => resetGame(), playMove, render: renderAll, startGame, doUndo, undoCount,
    isBusy: () => busy || thinking, isThinking: () => thinking, getMode: () => mode, getLevel: () => level, getSide: () => side, getOrient: () => orient,
    getTheme: () => themeId, getGameId: () => gid, applyTheme, fxLog, showTitle, hideTitle, isTitleOpen: () => titleOpen, titleFx: () => AriaTitleFx.stats(), getEffects: () => ({ mode: AriaLite.mode(), level: AriaLite.level(), reason: AriaLite.reason(), fps: AriaLite.fps(), particleMax: AriaParticles.stats().max, title: AriaTitleFx.stats() }), getAppH: () => parseFloat(root.style.getPropertyValue('--app-h')), aiMode: () => aiMode, getSquarePx: sqPx, hasWorker: () => !!worker, artReady: null, loadAllArt,
  };

  // ================= boot =================
  applyTheme(LS.get(THEME_KEY) || 'candy', false);
  window.AriaChessApp.artReady = ensureArt(CURRENT_THEME);   // resolves once the saved theme's art (if any) is in and applied
  resetGame();
  fit();
  const sv = loadSave();
  if (sv) { if (!LS.get(THEME_KEY) && sv.o.theme) applyTheme(sv.o.theme, false); }
  if (sv && sv.ms.length > 0) { restore(sv); if (status.status !== 'playing') resetGame(); }
  showTitle();                                               // title screen first; "Keep Playing" shows when the saved game is still going
  fit(); setTimeout(fit, 60);
})();
