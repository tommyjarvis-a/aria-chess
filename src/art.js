const PIECES = (function () {
  const PAL = {
    w: { id: 'w', top: '#ffffff', bot: '#ffeec9', stroke: '#c98f1f', a1: '#ffe680', a2: '#f0a800', eyeO: '#5b4636', pupil: '#5b4636', blush: '#ffa9bd' },
    b: { id: 'b', top: '#9a94b8', bot: '#4e4964', stroke: '#2b2738', a1: '#f7f9fc', a2: '#aab4c6', eyeO: '#ffffff', pupil: '#2b2738', blush: '#ff8fb0' },
  };
  const B = (p) => 'url(#body' + p.id + ')', A = (p) => 'url(#acc' + p.id + ')';
  const defs = (p) => '<defs><linearGradient id="body' + p.id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + p.top + '"/><stop offset="1" stop-color="' + p.bot + '"/></linearGradient>' +
    '<linearGradient id="acc' + p.id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + p.a1 + '"/><stop offset="1" stop-color="' + p.a2 + '"/></linearGradient></defs>';
  const gloss = (x, y, rx, ry, rot) => '<ellipse cx="' + x + '" cy="' + y + '" rx="' + rx + '" ry="' + ry + '" transform="rotate(' + (rot || 0) + ' ' + x + ' ' + y + ')" fill="#fff" opacity=".55"/>';
  const sparkle = (x, y, s, p) => '<path d="M' + x + ' ' + (y - s) + ' L' + (x + s * .3) + ' ' + (y - s * .3) + ' L' + (x + s) + ' ' + y + ' L' + (x + s * .3) + ' ' + (y + s * .3) + ' L' + x + ' ' + (y + s) + ' L' + (x - s * .3) + ' ' + (y + s * .3) + ' L' + (x - s) + ' ' + y + ' L' + (x - s * .3) + ' ' + (y - s * .3) + ' Z" fill="' + p.a1 + '" stroke="' + p.stroke + '" stroke-width="1.2" stroke-linejoin="round"/>';
  function face(p, x, y) {
    const eye = (cx) => '<circle cx="' + cx + '" cy="' + y + '" r="3.5" fill="' + p.eyeO + '"/><circle cx="' + cx + '" cy="' + (y + .3) + '" r="2.2" fill="' + p.pupil + '"/><circle cx="' + (cx - 1) + '" cy="' + (y - 1) + '" r="1" fill="#fff"/>';
    return eye(x - 7) + eye(x + 7) +
      '<ellipse cx="' + (x - 12) + '" cy="' + (y + 6) + '" rx="3.4" ry="2.4" fill="' + p.blush + '" opacity=".85"/><ellipse cx="' + (x + 12) + '" cy="' + (y + 6) + '" rx="3.4" ry="2.4" fill="' + p.blush + '" opacity=".85"/>' +
      '<path d="M' + (x - 3.5) + ' ' + (y + 5.5) + ' Q' + x + ' ' + (y + 10) + ' ' + (x + 3.5) + ' ' + (y + 5.5) + '" fill="#e8607a" stroke="' + p.eyeO + '" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/>';
  }
  const base = (p) =>
    '<rect x="19" y="77" width="62" height="14" rx="7" fill="' + B(p) + '" stroke="' + p.stroke + '" stroke-width="3"/>' +
    '<rect x="26" y="81" width="48" height="4.5" rx="2.25" fill="' + A(p) + '"/>' + '<rect x="24" y="78.6" width="20" height="2.4" rx="1.2" fill="#fff" opacity=".6"/>';
  const S = 'stroke-width="3" stroke-linejoin="round" stroke-linecap="round"';
  const body = (p, d) => '<path d="' + d + '" fill="' + B(p) + '" stroke="' + p.stroke + '" ' + S + '/>';
  const band = (p, x, y, w, h) => '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + (h / 2) + '" fill="' + A(p) + '" stroke="' + p.stroke + '" stroke-width="2"/>';
  const ball = (p, x, y, r) => '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + A(p) + '" stroke="' + p.stroke + '" stroke-width="2.2"/><circle cx="' + (x - r * .3) + '" cy="' + (y - r * .35) + '" r="' + (r * .28) + '" fill="#fff" opacity=".8"/>';
  const shapes = {
    P: (p) => base(p) + body(p, 'M34 79 C34 64 40 56 43 49 L57 49 C60 56 66 64 66 79 Z') + gloss(42, 66, 2.6, 8, 12) +
      band(p, 33, 46, 34, 7) + '<circle cx="50" cy="31" r="17" fill="' + B(p) + '" stroke="' + p.stroke + '" ' + S + '/>' + gloss(41, 21, 6, 3, -30) + face(p, 50, 32),
    R: (p) => base(p) + body(p, 'M32 46 H68 L72 78 H28 Z') + body(p, 'M27 47 L27 24 H38 V32 H44.5 V24 H55.5 V32 H62 V24 H73 V47 Z') + gloss(33, 36, 2.4, 6, 0) + gloss(35, 62, 2.4, 8, 6) +
      band(p, 25, 43, 50, 7) + face(p, 50, 62),
    B: (p) => base(p) + body(p, 'M50 19 C68 33 72 52 62 64 C60 70 64 74 70 78 H30 C36 74 40 70 38 64 C28 52 32 33 50 19 Z') + gloss(41, 40, 3.2, 9, 22) +
      ball(p, 50, 14, 6.5) + '<path d="M56 26 L47 38" stroke="' + A(p) + '" stroke-width="4.5" stroke-linecap="round"/>' + band(p, 34, 65, 32, 7) + face(p, 50, 52),
    N: (p) => base(p) + body(p, 'M30 78 C30 62 38 54 46 44 C42 43 38 44 35 47 L28 50 C23 50 20 45 23 41 L36 22 C42 14 52 12 58 14 L60 6 L67 14 C78 20 80 38 75 54 C72 64 74 72 74 78 Z') +
      '<path d="M61 17 C70 26 71 40 66 52" fill="none" stroke="' + A(p) + '" stroke-width="6" stroke-linecap="round"/><path d="M61 17 C70 26 71 40 66 52" fill="none" stroke="' + p.stroke + '" stroke-width="1.2" stroke-linecap="round" stroke-dasharray="1 5" opacity=".8"/>' +
      gloss(38, 30, 3, 8, 38) + '<circle cx="50" cy="27" r="3.8" fill="' + p.eyeO + '"/><circle cx="50" cy="27.3" r="2.4" fill="' + p.pupil + '"/><circle cx="49" cy="26" r="1.1" fill="#fff"/>' +
      '<circle cx="36" cy="40" r="1.9" fill="' + p.pupil + '" opacity=".8"/><ellipse cx="46" cy="37" rx="3.6" ry="2.6" fill="' + p.blush + '" opacity=".85"/>' +
      '<path d="M30 46 Q35 50 40 46" fill="none" stroke="' + p.eyeO + '" stroke-width="1.6" stroke-linecap="round" opacity=".8"/>' + band(p, 31, 67, 42, 7),
    Q: (p) => base(p) + body(p, 'M33 79 C33 63 37 56 39 49 H61 C63 56 67 63 67 79 Z') + gloss(39, 66, 2.4, 8, 8) +
      body(p, 'M35 51 L24 27 L40 40 L50 21 L60 40 L76 27 L65 51 Z') + gloss(44, 38, 2, 5, 40) + ball(p, 24, 24, 5.4) + ball(p, 50, 17, 6) + ball(p, 76, 24, 5.4) +
      band(p, 33, 47, 34, 7) + face(p, 50, 65) + sparkle(78, 44, 4.5, p),
    K: (p) => base(p) + body(p, 'M33 79 C33 63 37 56 39 49 H61 C63 56 67 63 67 79 Z') + gloss(39, 66, 2.4, 8, 8) +
      body(p, 'M32 51 C27 38 35 29 50 29 C65 29 73 38 68 51 Z') + gloss(40, 38, 5, 2.6, -25) +
      '<rect x="45" y="7" width="10" height="26" rx="5" fill="' + A(p) + '" stroke="' + p.stroke + '" stroke-width="2.4"/><rect x="37" y="15" width="26" height="10" rx="5" fill="' + A(p) + '" stroke="' + p.stroke + '" stroke-width="2.4"/><rect x="47.5" y="9.5" width="3" height="9" rx="1.5" fill="#fff" opacity=".7"/>' +
      band(p, 32, 47, 36, 7) + face(p, 50, 65) + sparkle(78, 36, 4.5, p),
  };
  const out = {};
  for (const c of ['w', 'b']) for (const t of 'PNBRQK')
    out[c + t] = '<svg viewBox="6 3 88 90" overflow="visible" xmlns="http://www.w3.org/2000/svg">' + defs(PAL[c]) + shapes[t](PAL[c]) + '</svg>';
  return out;
})();
