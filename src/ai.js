// ===== AI: three levels. Pure functions over the engine; runs in a Web Worker (or main thread fallback) =====
const AriaAI = (function () {
  'use strict';
  const VAL = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
  const MATE = 100000;
  const PST = {
    p: [0,0,0,0,0,0,0,0, 50,50,50,50,50,50,50,50, 10,10,20,30,30,20,10,10, 5,5,10,25,25,10,5,5, 0,0,0,20,20,0,0,0, 5,-5,-10,0,0,-10,-5,5, 5,10,10,-20,-20,10,10,5, 0,0,0,0,0,0,0,0],
    n: [-50,-40,-30,-30,-30,-30,-40,-50, -40,-20,0,0,0,0,-20,-40, -30,0,10,15,15,10,0,-30, -30,5,15,20,20,15,5,-30, -30,0,15,20,20,15,0,-30, -30,5,10,15,15,10,5,-30, -40,-20,0,5,5,0,-20,-40, -50,-40,-30,-30,-30,-30,-40,-50],
    b: [-20,-10,-10,-10,-10,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,10,10,5,0,-10, -10,5,5,10,10,5,5,-10, -10,0,10,10,10,10,0,-10, -10,10,10,10,10,10,10,-10, -10,5,0,0,0,0,5,-10, -20,-10,-10,-10,-10,-10,-10,-20],
    r: [0,0,0,0,0,0,0,0, 5,10,10,10,10,10,10,5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, 0,0,0,5,5,0,0,0],
    q: [-20,-10,-10,-5,-5,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,5,5,5,0,-10, -5,0,5,5,5,5,0,-5, 0,0,5,5,5,5,0,-5, -10,5,5,5,5,5,0,-10, -10,0,5,0,0,0,0,-10, -20,-10,-10,-5,-5,-10,-10,-20],
    k: [-30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -20,-30,-30,-40,-40,-30,-30,-20, -10,-20,-20,-20,-20,-20,-20,-10, 20,20,0,0,0,0,20,20, 20,30,10,0,0,10,30,20],
    ke: [-50,-40,-30,-20,-20,-30,-40,-50, -30,-20,-10,0,0,-10,-20,-30, -30,-10,20,30,30,20,-10,-30, -30,-10,30,40,40,30,-10,-30, -30,-10,30,40,40,30,-10,-30, -30,-10,20,30,30,20,-10,-30, -30,-30,0,0,0,0,-30,-30, -50,-30,-30,-30,-30,-30,-30,-50],
  };
  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

  // Static evaluation, from White's point of view (centipawns). pstW scales the piece-square part.
  function evaluate(st, pstW) {
    const b = st.board;
    let npm = 0, wk = -1, bk = -1;
    for (let i = 0; i < 64; i++) {
      const p = b[i]; if (p === 0) continue;
      const t = p.toLowerCase();
      if (t === 'k') { if (p === 'K') wk = i; else bk = i; } else if (t !== 'p') npm += VAL[t];
    }
    const endgame = npm <= 1600; // roughly: no queens, or very little left
    let mat = 0, score = 0;
    for (let i = 0; i < 64; i++) {
      const p = b[i]; if (p === 0) continue;
      const t = p.toLowerCase(), white = p === p.toUpperCase();
      const tbl = t === 'k' ? (endgame ? PST.ke : PST.k) : PST[t];
      const v = VAL[t], ps = tbl[white ? i : i ^ 56] * pstW;
      if (white) { mat += v; score += v + ps; } else { mat -= v; score -= v + ps; }
    }
    if (endgame && pstW > 0 && Math.abs(mat) > 250 && wk >= 0 && bk >= 0) {
      const loser = mat > 0 ? bk : wk, sign = mat > 0 ? 1 : -1;
      const cd = (s) => { const r = s >> 3, c = s & 7; return Math.max(3 - c, c - 4) + Math.max(3 - r, r - 4); };
      const man = Math.abs((wk >> 3) - (bk >> 3)) + Math.abs((wk & 7) - (bk & 7));
      score += sign * (cd(loser) * 12 + (14 - man) * 5);
    }
    return score;
  }
  const evalStm = (st, w) => (st.turn === 'w' ? evaluate(st, w) : -evaluate(st, w));

  let nodes = 0, deadline = 0, stopped = false, PSTW = 1;
  function orderMoves(moves, pvUci) {
    for (const m of moves) {
      let s = 0;
      if (m.capture) s = 10000 + 10 * VAL[m.capture.toLowerCase()] - VAL[m.piece.toLowerCase()] / 10; // MVV-LVA
      if (m.promo) s += 9000 + VAL[m.promo];
      if (!m.capture && !m.promo) {
        const t = m.piece.toLowerCase(), white = m.piece === m.piece.toUpperCase();
        const tbl = PST[t === 'k' ? 'k' : t];
        s = tbl[white ? m.to : m.to ^ 56] - tbl[white ? m.from : m.from ^ 56];
        if (m.flag === 'castleK' || m.flag === 'castleQ') s += 30;
      }
      m._s = s;
    }
    if (pvUci) for (const m of moves) if (Chess.moveToUCI(m) === pvUci) m._s += 100000;
    moves.sort((a, b) => b._s - a._s);
    return moves;
  }
  function qsearch(st, alpha, beta, qd) {
    nodes++;
    if ((nodes & 1023) === 0 && now() > deadline) stopped = true;
    if (stopped) return 0;
    const stand = evalStm(st, PSTW);
    if (stand >= beta) return stand;
    if (stand > alpha) alpha = stand;
    if (qd >= 8) return alpha;
    const us = st.turn;
    const caps = Chess.pseudoMoves(st).filter((m) => m.capture || m.promo === 'q');
    orderMoves(caps);
    for (const m of caps) {
      const ns = Chess.makeMove(st, m);
      if (Chess.inCheck(ns, us)) continue;
      const sc = -qsearch(ns, -beta, -alpha, qd + 1);
      if (stopped) return 0;
      if (sc >= beta) return sc;
      if (sc > alpha) alpha = sc;
    }
    return alpha;
  }
  function search(st, depth, alpha, beta, ply, useQ) {
    nodes++;
    if ((nodes & 1023) === 0 && now() > deadline) stopped = true;
    if (stopped) return 0;
    const moves = Chess.legalMoves(st);
    if (moves.length === 0) return Chess.inCheck(st, st.turn) ? -(MATE - ply) : 0;
    if (st.halfmove >= 100) return 0;
    if (depth <= 0) return useQ ? qsearch(st, alpha, beta, 0) : evalStm(st, PSTW);
    orderMoves(moves);
    let best = -Infinity;
    for (const m of moves) {
      const sc = -search(Chess.makeMove(st, m), depth - 1, -beta, -alpha, ply + 1, useQ);
      if (stopped) return 0;
      if (sc > best) best = sc;
      if (sc > alpha) alpha = sc;
      if (alpha >= beta) break;
    }
    return best;
  }

  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

  function easy(st, moves) {
    const w = moves.map((m) => (m.capture ? 3 : 1) * (m.promo ? (m.promo === 'q' ? 3 : 0.5) : 1));
    let t = Math.random() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < moves.length; i++) { t -= w[i]; if (t <= 0) return moves[i]; }
    return moves[moves.length - 1];
  }
  // Medium: 2-ply (its move + your reply), material first. Takes free pieces, avoids hanging its own, sees mate in 1.
  function medium(st, moves) {
    PSTW = 0.25; deadline = Infinity; stopped = false; nodes = 0;
    const scored = moves.map((m) => ({ m, s: -search(Chess.makeMove(st, m), 1, -Infinity, Infinity, 1, false) }));
    const best = Math.max.apply(null, scored.map((x) => x.s));
    return pick(scored.filter((x) => x.s >= best - 12)).m;
  }
  // Hard: iterative deepening alpha-beta, MVV-LVA ordering, piece-square tables, quiescence, time-capped.
  function hard(st, moves, ms) {
    PSTW = 1; nodes = 0; stopped = false;
    deadline = now() + ms;
    let bestMove = orderMoves(moves.slice())[0], pv = null;
    for (let depth = 1; depth <= 12; depth++) {
      let alpha = -Infinity, iterBest = null, iterScore = -Infinity;
      const ordered = orderMoves(moves.slice(), pv);
      for (const m of ordered) {
        const sc = -search(Chess.makeMove(st, m), depth - 1, -Infinity, -alpha, 1, true);
        if (stopped) break;
        if (sc > iterScore) { iterScore = sc; iterBest = m; }
        if (sc > alpha) alpha = sc;
      }
      if (stopped) break;
      bestMove = iterBest; pv = Chess.moveToUCI(iterBest);
      if (iterScore > MATE - 50) break; // found a forced mate
      if (now() > deadline) break;
    }
    return bestMove;
  }
  function choose(fen, level, ms) {
    const st = Chess.parseFEN(fen);
    const moves = Chess.legalMoves(st);
    if (!moves.length) return null;
    const m = level === 'easy' ? easy(st, moves) : level === 'medium' ? medium(st, moves) : hard(st, moves, ms || 1000);
    return Chess.moveToUCI(m);
  }
  return { choose, evaluate };
})();
