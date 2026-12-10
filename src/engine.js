const Chess = (function () {
  'use strict';
  const FILES = 'abcdefgh';
  const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  const sqName = (s) => FILES[s & 7] + (8 - (s >> 3));
  const nameSq = (n) => (8 - Number(n[1])) * 8 + FILES.indexOf(n[0]);
  const colorOf = (p) => (p === 0 ? null : (p === p.toUpperCase() ? 'w' : 'b'));
  const other = (c) => (c === 'w' ? 'b' : 'w');

  function parseFEN(fen) {
    const parts = fen.trim().split(/\s+/);
    const board = new Array(64).fill(0);
    let i = 0;
    for (const ch of parts[0]) {
      if (ch === '/') continue;
      if (ch >= '1' && ch <= '8') { i += Number(ch); continue; }
      board[i++] = ch;
    }
    if (i !== 64) throw new Error('Bad FEN board');
    const castling = parts[2] && parts[2] !== '-' ? parts[2] : '';
    return {
      board, turn: parts[1] === 'b' ? 'b' : 'w', castling,
      ep: parts[3] && parts[3] !== '-' ? nameSq(parts[3]) : -1,
      halfmove: parts[4] ? Number(parts[4]) : 0,
      fullmove: parts[5] ? Number(parts[5]) : 1,
    };
  }
  function toFEN(st) {
    let out = '';
    for (let r = 0; r < 8; r++) {
      let empty = 0;
      for (let c = 0; c < 8; c++) {
        const p = st.board[r * 8 + c];
        if (p === 0) empty++; else { if (empty) { out += empty; empty = 0; } out += p; }
      }
      if (empty) out += empty;
      if (r < 7) out += '/';
    }
    return out + ' ' + st.turn + ' ' + (st.castling || '-') + ' ' + (st.ep >= 0 ? sqName(st.ep) : '-') + ' ' + st.halfmove + ' ' + st.fullmove;
  }
  const newGame = () => parseFEN(START_FEN);

  const KNIGHT = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
  const KING = [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]];
  const DIAG = [[-1,-1],[-1,1],[1,-1],[1,1]];
  const ORTH = [[-1,0],[1,0],[0,-1],[0,1]];

  // Is square sq attacked by any piece of colour byColor?
  function isAttacked(board, sq, byColor) {
    const r = sq >> 3, c = sq & 7;
    const white = byColor === 'w';
    // pawns: a white pawn attacks up the board (towards row 0), so it sits one row below sq
    const pr = white ? r + 1 : r - 1;
    if (pr >= 0 && pr < 8) {
      const pawn = white ? 'P' : 'p';
      if (c > 0 && board[pr * 8 + c - 1] === pawn) return true;
      if (c < 7 && board[pr * 8 + c + 1] === pawn) return true;
    }
    const kn = white ? 'N' : 'n', ki = white ? 'K' : 'k';
    for (const [dr, dc] of KNIGHT) {
      const rr = r + dr, cc = c + dc;
      if (rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && board[rr * 8 + cc] === kn) return true;
    }
    for (const [dr, dc] of KING) {
      const rr = r + dr, cc = c + dc;
      if (rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && board[rr * 8 + cc] === ki) return true;
    }
    const bi = white ? 'B' : 'b', ro = white ? 'R' : 'r', qu = white ? 'Q' : 'q';
    for (const [dr, dc] of DIAG) {
      let rr = r + dr, cc = c + dc;
      while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) {
        const p = board[rr * 8 + cc];
        if (p !== 0) { if (p === bi || p === qu) return true; break; }
        rr += dr; cc += dc;
      }
    }
    for (const [dr, dc] of ORTH) {
      let rr = r + dr, cc = c + dc;
      while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) {
        const p = board[rr * 8 + cc];
        if (p !== 0) { if (p === ro || p === qu) return true; break; }
        rr += dr; cc += dc;
      }
    }
    return false;
  }
  function kingSquare(board, color) {
    const k = color === 'w' ? 'K' : 'k';
    for (let i = 0; i < 64; i++) if (board[i] === k) return i;
    return -1;
  }
  function inCheck(st, color) {
    color = color || st.turn;
    const k = kingSquare(st.board, color);
    return k >= 0 && isAttacked(st.board, k, other(color));
  }

  function pseudoMoves(st) {
    const b = st.board, us = st.turn, them = other(us), out = [];
    const add = (from, to, flag, extra) => {
      const piece = b[from];
      const cap = flag === 'ep' ? b[(from >> 3) * 8 + (to & 7)] : b[to];
      const m = { from, to, piece, capture: cap, capSq: cap ? (flag === 'ep' ? (from >> 3) * 8 + (to & 7) : to) : -1, promo: null, flag: flag || '' };
      if (extra) Object.assign(m, extra);
      out.push(m);
    };
    for (let s = 0; s < 64; s++) {
      const p = b[s];
      if (p === 0 || colorOf(p) !== us) continue;
      const t = p.toLowerCase(), r = s >> 3, c = s & 7;
      if (t === 'p') {
        const dir = us === 'w' ? -1 : 1, startRow = us === 'w' ? 6 : 1, lastRow = us === 'w' ? 0 : 7;
        const pushPromo = (to, flag) => {
          if ((to >> 3) === lastRow) for (const pr of ['q', 'r', 'b', 'n']) add(s, to, flag, { promo: pr });
          else add(s, to, flag);
        };
        const one = s + dir * 8;
        if (b[one] === 0) {
          pushPromo(one, '');
          if (r === startRow && b[one + dir * 8] === 0) add(s, one + dir * 8, 'double');
        }
        for (const dc of [-1, 1]) {
          const nc = c + dc; if (nc < 0 || nc > 7) continue;
          const to = (r + dir) * 8 + nc;
          if (b[to] !== 0 && colorOf(b[to]) === them) pushPromo(to, '');
          else if (to === st.ep && b[to] === 0) {
            const victim = b[r * 8 + nc];
            if (victim !== 0 && victim.toLowerCase() === 'p' && colorOf(victim) === them) add(s, to, 'ep');
          }
        }
      } else if (t === 'n' || t === 'k') {
        for (const [dr, dc] of (t === 'n' ? KNIGHT : KING)) {
          const rr = r + dr, cc = c + dc;
          if (rr < 0 || rr > 7 || cc < 0 || cc > 7) continue;
          const to = rr * 8 + cc;
          if (b[to] === 0 || colorOf(b[to]) === them) add(s, to, '');
        }
        if (t === 'k') {
          const home = us === 'w' ? 60 : 4;
          if (s === home && !isAttacked(b, s, them)) {
            const K = us === 'w' ? 'K' : 'k', Q = us === 'w' ? 'Q' : 'q', R = us === 'w' ? 'R' : 'r';
            if (st.castling.indexOf(K) >= 0 && b[home + 3] === R && b[home + 1] === 0 && b[home + 2] === 0 &&
                !isAttacked(b, home + 1, them) && !isAttacked(b, home + 2, them))
              add(s, home + 2, 'castleK', { rook: { from: home + 3, to: home + 1 } });
            if (st.castling.indexOf(Q) >= 0 && b[home - 4] === R && b[home - 1] === 0 && b[home - 2] === 0 && b[home - 3] === 0 &&
                !isAttacked(b, home - 1, them) && !isAttacked(b, home - 2, them))
              add(s, home - 2, 'castleQ', { rook: { from: home - 4, to: home - 1 } });
          }
        }
      } else {
        const dirs = t === 'b' ? DIAG : t === 'r' ? ORTH : DIAG.concat(ORTH);
        for (const [dr, dc] of dirs) {
          let rr = r + dr, cc = c + dc;
          while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) {
            const to = rr * 8 + cc;
            if (b[to] === 0) add(s, to, '');
            else { if (colorOf(b[to]) === them) add(s, to, ''); break; }
            rr += dr; cc += dc;
          }
        }
      }
    }
    return out;
  }

  // Pure: returns a NEW state, never mutates the old one.
  function makeMove(st, m) {
    const board = st.board.slice();
    const us = st.turn;
    board[m.from] = 0;
    if (m.flag === 'ep') board[m.capSq] = 0;
    board[m.to] = m.promo ? (us === 'w' ? m.promo.toUpperCase() : m.promo) : m.piece;
    if (m.rook) { board[m.rook.to] = board[m.rook.from]; board[m.rook.from] = 0; }
    let castling = st.castling;
    if (castling) {
      const strip = (ch) => { castling = castling.replace(ch, ''); };
      if (m.piece === 'K') { strip('K'); strip('Q'); }
      if (m.piece === 'k') { strip('k'); strip('q'); }
      if (m.from === 63 || m.to === 63) strip('K');
      if (m.from === 56 || m.to === 56) strip('Q');
      if (m.from === 7 || m.to === 7) strip('k');
      if (m.from === 0 || m.to === 0) strip('q');
    }
    const isPawn = m.piece === 'P' || m.piece === 'p';
    return {
      board, turn: other(us), castling,
      ep: m.flag === 'double' ? (m.from + m.to) / 2 : -1,
      halfmove: (isPawn || m.capture) ? 0 : st.halfmove + 1,
      fullmove: st.fullmove + (us === 'b' ? 1 : 0),
    };
  }

  function legalMoves(st) {
    const us = st.turn;
    return pseudoMoves(st).filter((m) => !inCheck(makeMove(st, m), us));
  }
  const legalMovesFrom = (st, sq) => legalMoves(st).filter((m) => m.from === sq);
  function findMove(st, from, to, promo) {
    return legalMoves(st).find((m) => m.from === from && m.to === to && (m.promo || null) === (promo || null)) || null;
  }
  const moveToUCI = (m) => sqName(m.from) + sqName(m.to) + (m.promo || '');
  function moveFromUCI(st, uci) {
    return findMove(st, nameSq(uci.slice(0, 2)), nameSq(uci.slice(2, 4)), uci[4] || null);
  }

  function insufficientMaterial(board) {
    const minors = [];
    for (let i = 0; i < 64; i++) {
      const p = board[i]; if (p === 0) continue;
      const t = p.toLowerCase();
      if (t === 'k') continue;
      if (t === 'n' || t === 'b') minors.push({ t, sq: i, col: colorOf(p) }); else return false; // pawn/rook/queen can mate
    }
    if (minors.length <= 1) return true; // K v K, K+minor v K
    if (minors.every((m) => m.t === 'b')) {
      const sh = (m) => (((m.sq >> 3) + (m.sq & 7)) & 1);
      const hasBoth = minors.some((m) => m.col === 'w') && minors.some((m) => m.col === 'b');
      if (hasBoth && minors.every((m) => sh(m) === sh(minors[0]))) return true; // bishops all on one colour
    }
    return false;
  }

  // status: { status: 'playing'|'checkmate'|'stalemate'|'draw', reason, winner ('w'|'b'|null), check, moves }
  function gameStatus(st) {
    const moves = legalMoves(st), check = inCheck(st, st.turn);
    if (moves.length === 0) {
      return check ? { status: 'checkmate', reason: 'checkmate', winner: other(st.turn), check, moves }
                   : { status: 'stalemate', reason: 'stalemate', winner: null, check, moves };
    }
    if (insufficientMaterial(st.board)) return { status: 'draw', reason: 'insufficient', winner: null, check, moves };
    if (st.halfmove >= 100) return { status: 'draw', reason: 'fifty', winner: null, check, moves };
    return { status: 'playing', reason: null, winner: null, check, moves };
  }

  function perft(st, depth) {
    if (depth === 0) return 1;
    const moves = legalMoves(st);
    if (depth === 1) return moves.length;
    let n = 0;
    for (const m of moves) n += perft(makeMove(st, m), depth - 1);
    return n;
  }

  function positionKey(st) {
    let ep = -1;
    if (st.ep >= 0 && pseudoMoves(st).some((m) => m.flag === 'ep' && !inCheck(makeMove(st, m), st.turn))) ep = st.ep;
    return st.board.map((p) => p || '.').join('') + st.turn + st.castling + ep;
  }

  return { positionKey, pseudoMoves, START_FEN, sqName, nameSq, colorOf, other, parseFEN, toFEN, newGame, isAttacked, inCheck, kingSquare,
           legalMoves, legalMovesFrom, findMove, makeMove, moveToUCI, moveFromUCI, gameStatus, insufficientMaterial, perft };
})();
if (typeof module !== 'undefined') module.exports = Chess;
