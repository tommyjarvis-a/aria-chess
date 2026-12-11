// ===== THEMES: one config per theme. To add real artwork later, fill 'pieces' with image paths, e.g.
//   pieces: { wK: 'assets/themes/forest/wK.webp', ... }   (any missing key falls back to the SVG placeholder)
// Each theme: colours/textures (vars), a backdrop (scene), optional piece images. Everything else inherits from Candy Castle.
const THEMES = (function () {
  const R = (seed) => { let s = seed; return () => ((s = (s * 9301 + 49297) % 233280) / 233280); };
  const stars = (n, seed, cols, minS, maxS, maxTop) => {
    const r = R(seed); let h = '';
    for (let i = 0; i < n; i++) {
      const z = Math.round(minS + r() * (maxS - minS));
      h += '<div class="star" style="left:' + (r() * 98).toFixed(1) + '%;top:' + (r() * (maxTop || 80)).toFixed(1) + '%;width:' + z + 'px;height:' + z + 'px;--c:' + cols[i % cols.length] + ';animation-delay:-' + (r() * 3.2).toFixed(1) + 's"></div>';
    }
    return h;
  };
  const clouds = (specs) => specs.map((c) => '<div class="cloud" style="top:' + c[0] + '%;transform:scale(' + c[1] + ');animation-duration:' + c[2] + 's;animation-delay:-' + c[3] + 's"></div>').join('');
  const svg = (inner, extra) => '<svg class="scene" viewBox="0 0 1000 600" preserveAspectRatio="xMidYMax slice" xmlns="http://www.w3.org/2000/svg"' + (extra || '') + '>' + inner + '</svg>';

  // ---------- Candy Castle ----------
  const castle = (style, c1, c2, roof) =>
    '<svg viewBox="0 0 140 150" style="position:absolute;bottom:0;height:32vmin;' + style + '" xmlns="http://www.w3.org/2000/svg">' +
    '<rect x="40" y="96" width="60" height="54" fill="' + c1 + '"/>' +
    '<rect x="14" y="78" width="30" height="72" rx="3" fill="' + c1 + '"/><rect x="96" y="78" width="30" height="72" rx="3" fill="' + c1 + '"/>' +
    '<polygon points="9,80 29,44 49,80" fill="' + roof + '"/><polygon points="91,80 111,44 131,80" fill="' + roof + '"/>' +
    '<rect x="48" y="44" width="44" height="106" rx="3" fill="' + c1 + '"/><polygon points="43,46 70,4 97,46" fill="' + roof + '"/>' +
    '<line x1="70" y1="4" x2="70" y2="-8" stroke="#8a5a9a" stroke-width="2.5"/><polygon points="70,-8 86,-3 70,2" fill="#ff7eb6"/>' +
    '<path d="M60 150 V128 a10 10 0 0 1 20 0 V150Z" fill="' + c2 + '"/>' +
    '<rect x="64" y="64" width="12" height="18" rx="6" fill="#fff9"/><rect x="23" y="96" width="12" height="16" rx="6" fill="#fff9"/><rect x="105" y="96" width="12" height="16" rx="6" fill="#fff9"/>' +
    '<circle cx="29" cy="44" r="0" fill="none"/></svg>';
  const candyScene = () =>
    clouds([[7, 1, 80, 10], [20, 0.7, 110, 60], [46, 1.2, 140, 90], [68, 0.8, 100, 30]]) + stars(16, 7, ['#fff', '#fff', '#ffe27a', '#ffc2e0', '#d9c2ff'], 10, 24, 78) +
    '<div class="hills"></div>' + castle('left:1%;', '#ffd1e8', '#c77dff', '#b784f5') + castle('right:1%;transform:scaleX(-1);', '#fff0c2', '#ff9ccb', '#ff86b8');

  // ---------- Enchanted Forest ----------
  const fir = (x, base, h, w, fill) => {
    let s = '<g fill="' + fill + '"><rect x="' + (x - w * 0.07) + '" y="' + (base - h * 0.2) + '" width="' + (w * 0.14) + '" height="' + (h * 0.2) + '" fill="#8a5a36"/>';
    for (let i = 0; i < 3; i++) {
      const ay = base - h + i * h * 0.24, by = ay + h * 0.52, hw = w * (0.5 + i * 0.2);
      s += '<polygon points="' + x + ',' + ay + ' ' + (x + hw) + ',' + by + ' ' + (x - hw) + ',' + by + '"/>';
    }
    return s + '</g>';
  };
  const mush = (x, y, s, cap) =>
    '<g><path d="M' + (x - 9 * s) + ' ' + y + ' q' + (2 * s) + ' ' + (-26 * s) + ' ' + (4 * s) + ' ' + (-26 * s) + ' h' + (10 * s) + ' q' + (2 * s) + ' ' + (0) + ' ' + (4 * s) + ' ' + (26 * s) + 'z" fill="#fff4e0" stroke="#e2cfa8" stroke-width="2"/>' +
    '<path d="M' + (x - 34 * s) + ' ' + (y - 24 * s) + ' a' + (34 * s) + ' ' + (30 * s) + ' 0 0 1 ' + (68 * s) + ' 0 q' + (-34 * s) + ' ' + (8 * s) + ' ' + (-68 * s) + ' 0z" fill="' + cap + '" stroke="#0002" stroke-width="2"/>' +
    '<circle cx="' + (x - 14 * s) + '" cy="' + (y - 38 * s) + '" r="' + (5 * s) + '" fill="#fff"/><circle cx="' + (x + 10 * s) + '" cy="' + (y - 44 * s) + '" r="' + (6 * s) + '" fill="#fff"/><circle cx="' + (x + 20 * s) + '" cy="' + (y - 31 * s) + '" r="' + (4 * s) + '" fill="#fff"/>' +
    '<circle cx="' + (x - 5 * s) + '" cy="' + (y - 14 * s) + '" r="' + (1.6 * s) + '" fill="#6b4a3a"/><circle cx="' + (x + 5 * s) + '" cy="' + (y - 14 * s) + '" r="' + (1.6 * s) + '" fill="#6b4a3a"/><path d="M' + (x - 3 * s) + ' ' + (y - 9 * s) + ' q' + (3 * s) + ' ' + (3 * s) + ' ' + (6 * s) + ' 0" stroke="#6b4a3a" stroke-width="1.6" fill="none"/></g>';
  const forestScene = () => {
    const r = R(11); let far = '', mid = '', near = '';
    for (let i = 0; i < 15; i++) far += fir(i * 72 + r() * 30, 560, 190 + r() * 80, 70, '#a9dcb0');
    for (let i = 0; i < 11; i++) mid += fir(i * 98 + 20 + r() * 40, 600, 260 + r() * 70, 96, '#6fbf86');
    for (const x of [30, 110, 900, 975]) near += fir(x, 610, 400 + r() * 60, 150, '#3f9f6a');
    let ff = ''; const q = R(5);
    for (let i = 0; i < 16; i++) ff += '<div class="ff" style="left:' + (q() * 96).toFixed(0) + '%;top:' + (30 + q() * 60).toFixed(0) + '%;--dx:' + (q() * 60 - 30).toFixed(0) + 'px;--dy:' + (q() * -50).toFixed(0) + 'px;animation-delay:-' + (q() * 6).toFixed(1) + 's,-' + (q() * 3).toFixed(1) + 's"></div>';
    let rays = ''; for (let i = 0; i < 4; i++) rays += '<div class="ray" style="left:' + (8 + i * 24) + '%;transform:rotate(' + (-18 + i * 6) + 'deg);animation-delay:-' + (i * 1.4) + 's;background:linear-gradient(#fffbd088,transparent)"></div>';
    return rays + clouds([[8, 0.9, 120, 20], [24, 0.7, 150, 80]]) +
      svg('<g opacity=".9">' + far + '</g>' + mid + '<path d="M0 565 Q250 525 500 560 T1000 545 V600 H0Z" fill="#5fb06f"/><path d="M0 585 Q300 560 600 582 T1000 575 V600H0Z" fill="#46985e"/>' + near +
          mush(150, 580, 1.4, '#ff6b6b') + mush(225, 592, 0.9, '#ff9ecb') + mush(850, 585, 1.25, '#ff6b6b') + mush(775, 594, 0.8, '#b9a3ff') + mush(935, 596, 0.95, '#ffb347')) + ff;
  };

  // ---------- Under the Sea ----------
  const weed = (x, h, col, d) => '<path class="sway" style="animation-delay:-' + d + 's" d="M' + x + ' 580 C' + (x - 34) + ' ' + (580 - h * 0.35) + ' ' + (x + 34) + ' ' + (580 - h * 0.65) + ' ' + x + ' ' + (580 - h) + '" stroke="' + col + '" stroke-width="15" stroke-linecap="round" fill="none"/>';
  const coral = (x, y, col) => '<g stroke="' + col + '" stroke-width="13" stroke-linecap="round" fill="none"><path d="M' + x + ' ' + y + ' v-70"/><path d="M' + x + ' ' + (y - 32) + ' l-26 -34"/><path d="M' + x + ' ' + (y - 46) + ' l28 -38"/></g>';
  const fishSvg = (c1, c2) => '<svg width="86" height="48" viewBox="0 0 86 48"><path d="M60 24 L84 6 L84 42Z" fill="' + c2 + '"/><ellipse cx="34" cy="24" rx="32" ry="20" fill="' + c1 + '"/><path d="M26 6 Q34 24 26 42" stroke="#fff8" stroke-width="5" fill="none"/><circle cx="14" cy="19" r="5" fill="#fff"/><circle cx="13" cy="19" r="2.6" fill="#244"/><path d="M8 30 q5 4 10 0" stroke="#244" stroke-width="2" fill="none"/></svg>';
  const seaScene = () => {
    let b = ''; const q = R(9);
    for (let i = 0; i < 18; i++) { const z = 10 + q() * 26; b += '<div class="bubble" style="left:' + (q() * 98).toFixed(0) + '%;width:' + z.toFixed(0) + 'px;height:' + z.toFixed(0) + 'px;--dx:' + (q() * 50 - 25).toFixed(0) + 'px;animation-duration:' + (7 + q() * 8).toFixed(1) + 's;animation-delay:-' + (q() * 12).toFixed(1) + 's"></div>'; }
    let rays = ''; for (let i = 0; i < 5; i++) rays += '<div class="ray" style="left:' + (4 + i * 22) + '%;transform:rotate(' + (-14 + i * 5) + 'deg);animation-delay:-' + (i * 1.2) + 's"></div>';
    return rays + b +
      '<div class="fish" style="top:22%">' + fishSvg('#ffb347', '#ff8a3d') + '</div><div class="fish" style="top:48%;animation-duration:34s;animation-delay:-14s">' + fishSvg('#ff8fc8', '#ff62ad') + '</div><div class="fish" style="top:66%;animation-duration:42s;animation-delay:-26s;transform:scale(.7)">' + fishSvg('#ffe27a', '#ffc233') + '</div>' +
      svg('<path d="M0 548 Q200 512 400 546 T800 540 T1000 525 V600H0Z" fill="#f6dfa5"/><path d="M0 575 Q260 552 520 574 T1000 566 V600H0Z" fill="#ecc982"/>' +
          weed(60, 190, '#3fbf8a', 0) + weed(100, 130, '#58d3a0', 1.2) + weed(920, 200, '#3fbf8a', 2) + weed(960, 140, '#58d3a0', 0.6) + weed(860, 110, '#7fe0b4', 1.7) +
          coral(190, 580, '#ff8fa3') + coral(800, 582, '#ffb066') + coral(250, 588, '#ff6fa8') +
          '<polygon points="540,590 548,566 556,590 580,584 562,572 572,552 548,562 524,552 534,572 516,584" fill="#ff9a76" transform="translate(120 -4)"/>' +
          '<ellipse cx="700" cy="580" rx="22" ry="16" fill="#ffd9ec" stroke="#ff9ccb" stroke-width="3"/><path d="M700 566 v28 M688 568 v24 M712 568 v24" stroke="#ff9ccb" stroke-width="2"/>');
  };

  // ---------- Starry Night Space ----------
  const face = (cx, cy, s, c) => '<circle cx="' + (cx - 9 * s) + '" cy="' + cy + '" r="' + (3.4 * s) + '" fill="' + c + '"/><circle cx="' + (cx + 9 * s) + '" cy="' + cy + '" r="' + (3.4 * s) + '" fill="' + c + '"/><path d="M' + (cx - 5 * s) + ' ' + (cy + 8 * s) + ' q' + (5 * s) + ' ' + (5 * s) + ' ' + (10 * s) + ' 0" stroke="' + c + '" stroke-width="' + (2.2 * s) + '" fill="none" stroke-linecap="round"/><ellipse cx="' + (cx - 17 * s) + '" cy="' + (cy + 7 * s) + '" rx="' + (5 * s) + '" ry="' + (3.2 * s) + '" fill="#ff8fb0" opacity=".7"/><ellipse cx="' + (cx + 17 * s) + '" cy="' + (cy + 7 * s) + '" rx="' + (5 * s) + '" ry="' + (3.2 * s) + '" fill="#ff8fb0" opacity=".7"/>';
  const spaceScene = () =>
    stars(46, 3, ['#fff', '#fff', '#fff6c8', '#ffd0ec', '#cfe6ff'], 5, 20, 96) +
    '<div class="shoot" style="left:10%;top:12%"></div><div class="shoot" style="left:55%;top:5%;animation-delay:-4s"></div>' +
    '<svg class="bob" viewBox="0 0 220 150" style="position:absolute;right:1%;top:27%;width:min(26vmin,235px)" xmlns="http://www.w3.org/2000/svg"><defs><radialGradient id="pg1" cx=".35" cy=".3"><stop offset="0" stop-color="#ffd9a0"/><stop offset="1" stop-color="#ff7eb6"/></radialGradient></defs>' +
    '<ellipse cx="110" cy="78" rx="100" ry="22" fill="none" stroke="#ffe9b0" stroke-width="9" transform="rotate(-18 110 78)"/><circle cx="110" cy="75" r="46" fill="url(#pg1)"/>' +
    '<path d="M24 88 Q110 120 196 62" fill="none" stroke="#ffe9b0" stroke-width="9" stroke-linecap="round" transform="rotate(0 110 78)" clip-path="inset(55% 0 0 0)"/>' + face(110, 72, 1, '#6b2f5e') + '</svg>' +
    '<svg class="bob" viewBox="0 0 120 120" style="position:absolute;left:2%;top:46%;width:min(20vmin,150px);animation-delay:-2s" xmlns="http://www.w3.org/2000/svg"><defs><radialGradient id="pg2" cx=".35" cy=".3"><stop offset="0" stop-color="#b6f0ff"/><stop offset="1" stop-color="#4a8fe8"/></radialGradient></defs><circle cx="60" cy="60" r="46" fill="url(#pg2)"/><circle cx="30" cy="70" r="7" fill="#ffffff44"/><circle cx="88" cy="40" r="5" fill="#ffffff44"/>' + face(60, 56, 1, '#1d3f7a') + '</svg>' +
    '<svg class="bob" viewBox="0 0 100 100" style="position:absolute;left:8%;top:6%;width:min(15vmin,110px);animation-delay:-1s" xmlns="http://www.w3.org/2000/svg"><path d="M60 8 A42 42 0 1 0 60 92 A34 34 0 1 1 60 8Z" fill="#fff3b8"/></svg>' +
    '<svg class="bob" viewBox="0 0 100 100" style="position:absolute;right:7%;top:60%;width:min(12vmin,96px);animation-delay:-3s" xmlns="http://www.w3.org/2000/svg"><defs><radialGradient id="pg3" cx=".35" cy=".3"><stop offset="0" stop-color="#d9ffc9"/><stop offset="1" stop-color="#4fc98a"/></radialGradient></defs><circle cx="50" cy="50" r="40" fill="url(#pg3)"/>' + face(50, 46, 0.9, '#1f5a3a') + '</svg>';

  // ---------- Rainbow Unicorn Meadow ----------
  const flower = (x, y, c) => {
    let p = ''; for (let i = 0; i < 5; i++) { const a = i * 72 * Math.PI / 180; p += '<circle cx="' + (x + Math.sin(a) * 11).toFixed(1) + '" cy="' + (y - 40 - Math.cos(a) * 11).toFixed(1) + '" r="9" fill="' + c + '"/>'; }
    return '<g><path d="M' + x + ' ' + y + ' V' + (y - 38) + '" stroke="#3f9a5c" stroke-width="4" stroke-linecap="round"/><path d="M' + x + ' ' + (y - 14) + ' q12 -6 16 -16" stroke="#3f9a5c" stroke-width="3" fill="none"/>' + p + '<circle cx="' + x + '" cy="' + (y - 40) + '" r="6.5" fill="#ffd54a"/></g>';
  };
  const bfly = (c1, c2) => '<svg width="44" height="34" viewBox="0 0 44 34"><ellipse cx="12" cy="12" rx="11" ry="12" fill="' + c1 + '"/><ellipse cx="32" cy="12" rx="11" ry="12" fill="' + c1 + '"/><ellipse cx="14" cy="26" rx="8" ry="7" fill="' + c2 + '"/><ellipse cx="30" cy="26" rx="8" ry="7" fill="' + c2 + '"/><rect x="20.5" y="6" width="3" height="24" rx="1.5" fill="#6b4a7a"/></svg>';
  const meadowScene = () => {
    const cols = ['#ff7eb6', '#ffd54a', '#b49cff', '#ffffff', '#ff9a76', '#7fd8ff']; const r = R(21); let fl = '';
    for (let i = 0; i < 22; i++) fl += flower(20 + i * 44 + r() * 14, 560 + r() * 36, cols[i % cols.length]);
    const arcs = ['#ff6b8b', '#ff9a56', '#ffd84a', '#7fdc7a', '#5ec8ff', '#7d8cff', '#c27dff'].map((c, i) => '<path d="M' + (14 + i * 15) + ' 230 A' + (186 - i * 15) + ' ' + (186 - i * 15) + ' 0 0 1 ' + (386 - i * 15) + ' 230" stroke="' + c + '" stroke-width="15" fill="none"/>').join('');
    return '<svg viewBox="0 0 400 240" style="position:absolute;left:50%;top:4%;width:min(120vw,1150px);transform:translateX(-50%);opacity:.88" xmlns="http://www.w3.org/2000/svg">' + arcs + '</svg>' +
      '<div class="bob" style="position:absolute;right:5%;top:4%;width:min(15vmin,120px);height:min(15vmin,120px);border-radius:50%;background:radial-gradient(circle,#fffbd0,#ffe066 60%,#ffd23f);box-shadow:0 0 40px 18px #fff3a066"></div>' +
      clouds([[10, 1, 100, 20], [26, 0.7, 130, 70], [52, 0.9, 150, 100]]) + stars(10, 17, ['#fff', '#ffe27a', '#ffc2e0'], 10, 20, 60) +
      '<div class="bfly" style="left:12%;top:52%">' + bfly('#ff9ccb', '#ffd1e8') + '</div><div class="bfly" style="left:64%;top:40%;animation-delay:-7s">' + bfly('#9ad8ff', '#d5f0ff') + '</div>' +
      svg('<path d="M0 440 Q250 340 500 430 T1000 410 V600H0Z" fill="#b9ecb0"/><path d="M0 490 Q300 410 620 480 T1000 460 V600H0Z" fill="#8fdc9a"/><path d="M0 545 Q250 498 500 540 T1000 525 V600H0Z" fill="#62c985"/>' + fl);
  };

  const CANDY = {
    '--bgc': '#dfb3ca', '--bgcl': '#d4b2ca',   // bottom colour of the backdrop art: fills html/body so nothing white shows below the app
    '--bg': 'linear-gradient(180deg,#b9e0ff 0%,#dcd6ff 42%,#ffd6ec 78%,#fff0d6 100%)', '--ink': '#5a3e7a', '--accent': '#a05bd6', '--cloud': '#fff',
    '--card': 'linear-gradient(#fff,#fff4fb)', '--card-edge': '#e0c8f3', '--pill': '#fffffff0', '--pill-edge': '#e0c8f3', '--tray': '#ffffff99',
    '--light': 'radial-gradient(circle at 30% 25%,#ffffffcc 0 2px,transparent 3px) 0 0/14px 14px,linear-gradient(145deg,#fffaf0,#ffe9c4)',
    '--dark': 'radial-gradient(circle at 30% 25%,#ffffff88 0 2px,transparent 3px) 0 0/14px 14px,linear-gradient(145deg,#fbc3dc,#f29cc0)',
    '--sq-edge': '#b9764a', '--coord': '#8a5a8f',
    '--frame-bg': 'repeating-linear-gradient(92deg,#ffffff14 0 3px,#00000008 3px 7px),linear-gradient(145deg,#f3c79a,#d9965f 60%,#e8b283)',
    '--frame-shadow': '0 7px 0 #b9764a,0 16px 28px #5a3e7a66,inset 0 3px 0 #ffffff77,inset 0 -3px 0 #a8643a88',
    '--dot': '#4fc98a', '--dotglow': '#4fc98a77', '--ring': '#ff5fa0', '--ringglow': '#ff5fa088',
    '--sel': 'radial-gradient(circle,#fff6b0 0,#ffe27a 70%)', '--selring': '#ffc400', '--selglow': '#ffd54a99', '--last': '#fff0a0',
    '--b1': '#c58bff', '--b2': '#9a5be0', '--bedge': '#7a3fc0', '--a1': '#ffc9e1', '--a2': '#ff86b8', '--aedge': '#d65c92',
    '--ban1': '#ffa6d2', '--ban2': '#c77dff', '--banedge': '#8b45c4', '--bantail': '#e0589f',
  };
  const T = {
    candy: { id: 'candy', name: 'Candy Castle', emoji: '\u{1F3F0}', vars: {}, scene: candyScene, pieces: {} },
    forest: { id: 'forest', name: 'Enchanted Forest', emoji: '\u{1F344}', scene: forestScene, pieces: {}, vars: { '--bgc': '#222e10', '--bgcl': '#303815',
      '--bg': 'linear-gradient(180deg,#e9f9d0 0%,#bde8b0 40%,#7fc98f 78%,#4a9a68 100%)', '--ink': '#3f5a34', '--accent': '#3f9a5c', '--card': 'linear-gradient(#fffef2,#f1fbe6)', '--card-edge': '#bfe3b0', '--pill-edge': '#bfe3b0',
      '--light': 'radial-gradient(ellipse at 20% 30%,#ffffff66 0 3px,transparent 4px) 0 0/18px 12px,repeating-linear-gradient(100deg,#0000 0 5px,#8a6a2a0d 5px 9px),linear-gradient(145deg,#fdf8dc,#f0e5b4)',
      '--dark': 'radial-gradient(ellipse at 70% 60%,#ffffff44 0 2px,transparent 3px) 0 0/16px 16px,radial-gradient(circle at 20% 80%,#2f7a4a22 0 5px,transparent 6px) 0 0/22px 22px,linear-gradient(145deg,#a8dc92,#6cb673)',
      '--sq-edge': '#6e4529', '--coord': '#4d7a3e', '--frame-bg': 'repeating-linear-gradient(92deg,#ffffff10 0 3px,#00000014 3px 8px),linear-gradient(145deg,#b07c4e,#734a2a 60%,#94623a)',
      '--frame-shadow': '0 7px 0 #523219,0 16px 28px #1f3a1f77,inset 0 3px 0 #ffffff44,inset 0 -3px 0 #3a210f88',
      '--dot': '#ffe66d', '--dotglow': '#ffe66d99', '--ring': '#ff7a59', '--ringglow': '#ff7a5988', '--sel': 'radial-gradient(circle,#fffbc0 0,#ffee88 70%)', '--last': '#fff6a8',
      '--b1': '#8fe08a', '--b2': '#3fa356', '--bedge': '#2b7a40', '--a1': '#ffd59a', '--a2': '#ff9f4a', '--aedge': '#c46f1a', '--ban1': '#8fe08a', '--ban2': '#3fa356', '--banedge': '#2b7a40', '--bantail': '#e0924a' } },
    sea: { id: 'sea', name: 'Under the Sea', emoji: '\u{1F420}', scene: seaScene, pieces: {}, vars: { '--bgc': '#4b6b7b', '--bgcl': '#847e76',
      '--bg': 'linear-gradient(180deg,#c9f6ff 0%,#74cdee 38%,#2f8fd0 74%,#17609f 100%)', '--ink': '#1f5280', '--accent': '#1f8fd0', '--cloud': '#ffffff88', '--card': 'linear-gradient(#fff,#e9f9ff)', '--card-edge': '#a9e0f5', '--pill-edge': '#a9e0f5', '--tray': '#ffffffaa',
      '--light': 'radial-gradient(circle at 50% 125%,#ffffff 0 30%,transparent 31%) 0 0/22px 14px,linear-gradient(145deg,#f7feff,#d3f4ff)',
      '--dark': 'radial-gradient(circle at 50% 125%,#ffffff66 0 28%,transparent 30%) 0 0/22px 14px,linear-gradient(145deg,#74d3f0,#3a9fd4)',
      '--sq-edge': '#d9645e', '--coord': '#2a6a9a', '--frame-bg': 'radial-gradient(circle at 20% 20%,#ffffff55 0 4px,transparent 5px) 0 0/26px 26px,linear-gradient(145deg,#ffd0c2,#ff9f9a 55%,#ffc2b0)',
      '--frame-shadow': '0 7px 0 #d9645e,0 16px 28px #0b3a6b88,inset 0 3px 0 #ffffff88,inset 0 -3px 0 #c9534c88',
      '--dot': '#ffe66d', '--dotglow': '#ffe66d99', '--ring': '#ff5f8f', '--ringglow': '#ff5f8f88', '--sel': 'radial-gradient(circle,#fff8c0 0,#ffeb85 70%)', '--last': '#fff6a8',
      '--b1': '#6fd8ff', '--b2': '#1f8fd0', '--bedge': '#16639b', '--a1': '#ffc0b0', '--a2': '#ff8a80', '--aedge': '#d65a52', '--ban1': '#6fd8ff', '--ban2': '#2f8fd0', '--banedge': '#16639b', '--bantail': '#ff8a80' } },
    space: { id: 'space', name: 'Starry Night Space', emoji: '\u{1F680}', scene: spaceScene, pieces: {}, vars: { '--bgc': '#5a479d', '--bgcl': '#574696',
      '--bg': 'radial-gradient(ellipse at 18% 14%,#7a3fd166,transparent 50%),radial-gradient(ellipse at 88% 72%,#ff5fa044,transparent 46%),radial-gradient(ellipse at 62% 20%,#3aa8ff33,transparent 42%),linear-gradient(180deg,#0c0a30,#1d1450 60%,#2e1a6b)',
      '--ink': '#3f2f8a', '--accent': '#7a56e8', '--card': 'linear-gradient(#fbf9ff,#ece6ff)', '--card-edge': '#c5b8f5', '--pill': '#f4f0ffee', '--pill-edge': '#9a86e0', '--tray': '#ffffffcc',
      '--light': 'radial-gradient(circle at 25% 30%,#ffffffcc 0 1px,transparent 1.6px) 0 0/19px 17px,linear-gradient(145deg,#ece6ff,#cfc4ff)',
      '--dark': 'radial-gradient(circle at 70% 60%,#ffffffcc 0 1px,transparent 1.6px) 0 0/23px 19px,radial-gradient(circle at 30% 30%,#ffffff33 0 1px,transparent 1.6px) 0 0/11px 13px,linear-gradient(145deg,#6f5acf,#41328f)',
      '--sq-edge': '#7389c8', '--coord': '#b9a8ff', '--frame-bg': 'repeating-linear-gradient(135deg,#ffffff18 0 2px,#0000 2px 9px),linear-gradient(145deg,#93a8e0,#3b4a86 55%,#7a8fd0)',
      '--frame-shadow': '0 7px 0 #27316a,0 0 36px 6px #6fd8ff55,0 16px 28px #00000099,inset 0 3px 0 #ffffff66,inset 0 -3px 0 #1b2250aa',
      '--dot': '#7dffb3', '--dotglow': '#7dffb3aa', '--ring': '#ff8fd8', '--ringglow': '#ff8fd899', '--sel': 'radial-gradient(circle,#d5faff 0,#8fe6ff 70%)', '--selring': '#38c9f5', '--selglow': '#6fe3ffcc', '--last': '#ffe9a0',
      '--b1': '#a58bff', '--b2': '#5a3fd6', '--bedge': '#3b27a0', '--a1': '#ff9ce0', '--a2': '#e0489f', '--aedge': '#a02c75', '--ban1': '#a58bff', '--ban2': '#e0489f', '--banedge': '#4a2fa8', '--bantail': '#7a56e8' } },
    meadow: { id: 'meadow', name: 'Rainbow Unicorn Meadow', emoji: '\u{1F984}', scene: meadowScene, pieces: {}, vars: { '--bgc': '#506853', '--bgcl': '#5f7b4a',
      '--bg': 'linear-gradient(180deg,#8fd0ff 0%,#cdeeff 46%,#fff4e0 100%)', '--ink': '#6a4a8a', '--accent': '#d65fb0', '--card': 'linear-gradient(#fff,#fff5fc)', '--card-edge': '#f0cde6', '--pill-edge': '#f0cde6',
      '--light': 'radial-gradient(circle at 30% 30%,#ffffff 0 2px,transparent 3px) 0 0/16px 16px,linear-gradient(145deg,#fffef2,#fff1c0)',
      '--dark': 'radial-gradient(circle at 70% 70%,#ffffff99 0 2px,transparent 3px) 0 0/16px 16px,linear-gradient(145deg,#dccbff,#b99cf5)',
      '--sq-edge': '#e08ab8', '--coord': '#7a5aa8', '--frame-bg': 'linear-gradient(145deg,#ff9aa2,#ffc79a 20%,#fff09a 40%,#a8e6b8 60%,#9ad4ff 80%,#c9a8ff)',
      '--frame-shadow': '0 7px 0 #c070a8,0 16px 28px #6a4a8a66,inset 0 3px 0 #ffffff88,inset 0 -3px 0 #a0508888',
      '--dot': '#ffa800', '--dotglow': '#ffa80088', '--ring': '#ff3f93', '--ringglow': '#ff3f9388', '--sel': 'radial-gradient(circle,#fff6b0 0,#ffe27a 70%)', '--last': '#fff0a0',
      '--b1': '#ff9ccb', '--b2': '#e0489f', '--bedge': '#a82f78', '--a1': '#9be6ff', '--a2': '#4ea8f0', '--aedge': '#2a74b8', '--ban1': '#ff9ccb', '--ban2': '#9a7bff', '--banedge': '#6a4ab8', '--bantail': '#ffb347' } },
  };
  const SLUGS = { candy: 'candy-castle', forest: 'enchanted-forest', sea: 'under-the-sea', space: 'starry-night-space', meadow: 'rainbow-unicorn-meadow' };
  for (const k in T) { T[k].vars = Object.assign({}, CANDY, T[k].vars); T[k].slug = SLUGS[k]; T[k].artPending = true; }
  return T;
})();
const THEME_ORDER = ['candy', 'forest', 'sea', 'space', 'meadow'];
let CURRENT_THEME = THEMES.candy;
// ===== EXTERNAL ART (generic): if assets/themes/<slug>/ exists it is used, otherwise the theme stays CSS/SVG =====
// Files looked for (each one optional; whatever is missing falls back):
//   board.webp (painted board + frame), wK.webp .. bP.webp (12 pieces), bg-landscape.webp, bg-portrait.webp
// Board grid metrics (where the 8x8 squares sit inside board.webp) come from theme.grid, default = Candy Castle's:
const ART_ROOT = 'assets/themes/';
const ART_GRID = { size: 2048, x: 232, y: 178, sq: 198 };
const ART_BAND = 0.045;   // art mode: band of painted frame kept around the 8x8 grid, as a fraction of the grid's side (4.5%)   // image px: board.webp is size x size, a8's top-left is (x,y), squares are sq px
const ART_CODES = ['wK', 'wQ', 'wR', 'wB', 'wN', 'wP', 'bK', 'bQ', 'bR', 'bB', 'bN', 'bP'];
// Each theme keeps its loaded Image objects in t.artCache (full resolution, preloaded, no flash on switch). The UI empties the cache of themes that aren't showing, so only one theme's art is held in memory.
function probeImage(url, t) { return new Promise((res) => { const im = new Image(); im.onload = () => { (t.artCache = t.artCache || []).push(im); res(true); }; im.onerror = () => res(false); im.src = url; }); }
function loadThemeArt(t) {
  if (t.artLoad) return t.artLoad;
  const base = ART_ROOT + t.slug + '/';
  t.artLoad = (async () => {
    const [hasBoard, hasK] = await Promise.all([probeImage(base + 'board.webp', t), probeImage(base + 'wK.webp', t)]);   // two cheap probes tell us if the folder exists
    if (hasBoard || hasK) {
      const got = await Promise.all(ART_CODES.map((c) => (c === 'wK' ? hasK : probeImage(base + c + '.webp', t))));
      const pieces = {}; ART_CODES.forEach((c, i) => { if (got[i]) pieces[c] = base + c + '.webp'; });
      const [bl, bp] = await Promise.all([probeImage(base + 'bg-landscape.webp', t), probeImage(base + 'bg-portrait.webp', t)]);
      t.pieces = pieces;
      t.art = { base, board: hasBoard ? base + 'board.webp' : null, bgLandscape: bl ? base + 'bg-landscape.webp' : bp ? base + 'bg-portrait.webp' : null, bgPortrait: bp ? base + 'bg-portrait.webp' : bl ? base + 'bg-landscape.webp' : null, grid: t.grid || ART_GRID };
    } else t.art = null;
    t.artPending = false;
    return t;
  })();
  return t.artLoad;
}
// ===== PIECE FIT: scale each piece image from its *visible* art (opaque bounding box) =====
// The sprites are true-proportion (never stretched). EVERY piece is scaled on its own, uniformly, so its visible (opaque) width fills
// PIECE_FIT.width of the square; its height then follows from the sprite's natural aspect ratio, so tall pieces (king, queen) rise well
// above their square (the piece nearer the viewer draws over the one behind: see rankZ in ui.js; the board frame reserves room for the
// tallest piece: see pieceRise / fit() in ui.js). All pieces stand on one shared baseline a little above the bottom edge of the square.
const TRAY_FIT = 0.94, TRAY_FIT_W = 0.98;   // captured-piece tray: visible art fills ~94% of the slot (width <= 98%)
const PIECE_FIT = { width: 0.95, baseline: 0.03 };   // width = visible piece width as a fraction of the square; baseline = gap under the piece, fraction of the square
const PIECE_FIT_CACHE = {};
function pieceSrc(code, theme) { const t = theme || CURRENT_THEME; return (t.pieces && t.pieces[code]) || PIECE_IMAGES[code] || null; }
// Returns {w, h, l, t}: image size and offset as fractions of the square. null -> no box known (SVG placeholder / unknown art).
function pieceFit(code, theme, tray) {
  const t = theme || CURRENT_THEME, boxes = t.pieceBoxes || PIECE_BOXES[t.slug], b = boxes && boxes[code];
  if (!b || !pieceSrc(code, t)) return null;
  const key = t.slug + code + (tray ? ':tray' : '');
  if (PIECE_FIT_CACHE[key]) return PIECE_FIT_CACHE[key];
  const [iw, ih, x0, y0, x1, y1] = b, bw = x1 - x0, bh = y1 - y0;
  let s = tray ? TRAY_FIT * ih / bh : PIECE_FIT.width * ih / bw;      // displayed image height / square. board: visible width = PIECE_FIT.width, height follows; tray: contained, every captured piece fills its slot
  if (tray && s * bw / ih > TRAY_FIT_W) s = TRAY_FIT_W * ih / bw;                      // tray: wide pieces cap the visible width
  const w = s * iw / ih, h = s;
  // board: shared baseline a little above the square's bottom; tray: visible art centred vertically in the slot
  const top = tray ? 0.5 - ((y0 + y1) / 2) / ih * h : (1 - PIECE_FIT.baseline) - y1 / ih * h;
  return (PIECE_FIT_CACHE[key] = { w, h, l: 0.5 - ((x0 + x1) / 2) / iw * w, t: top, box: b });
}
// Tallest rise of a piece's visible art above the top of its square, in squares (rank 8 pieces rise this far above the grid): max over the theme's pieces.
function pieceRise(theme) {
  const t = theme || CURRENT_THEME; let m = 0;
  for (const c of ['wK','wQ','wR','wB','wN','wP','bK','bQ','bR','bB','bN','bP']) { const f = pieceFit(c, t); if (f) m = Math.max(m, -(f.t + f.h * f.box[3] / f.box[1])); }   // visible top edge = t + h*y0/imgH, measured down from the square's top
  return m;
}
const PIECE_IMAGES = {};   // global override map (rarely needed); theme.pieces wins
// Returns markup for a piece code ('wK'..'bP'). Theme image -> global override -> SVG placeholder.
function pieceMarkup(code, theme, tray) {
  const t = theme || CURRENT_THEME, src = (t.pieces && t.pieces[code]) || PIECE_IMAGES[code];
  if (!src) return PIECES[code];
  const f = pieceFit(code, t, tray), pc = (v) => (v * 100).toFixed(2) + '%';
  return '<img src="' + src + '" alt="" draggable="false" decoding="sync" loading="eager"' + (f ? ' class="fit" style="width:' + pc(f.w) + ';height:' + pc(f.h) + ';left:' + pc(f.l) + ';top:' + pc(f.t) + '"' : '') + '>';
}

// visible (opaque) art of every piece on the board, as a fraction of its square: {code,h,w,base,cx,asp,clip}
// (asp = displayed aspect / natural aspect = 1 when uniformly scaled; clip = true when an overflow-clipping ancestor or the viewport cuts the visible art)
window.__fills=()=>{
  const list=[];
  for(const q of document.querySelectorAll('#board .sq')){
    const img=q.querySelector('.piece img.fit'); if(!img) continue;
    const code=img.getAttribute('src').match(/([wb][KQRBNP])\.webp/)[1];
    const slug=THEMES[AriaChessApp.getTheme()].slug, b=(PIECE_BOXES[slug]||{})[code]; if(!b) continue;
    const ir=img.getBoundingClientRect(), sr=q.getBoundingClientRect(), k=ir.width/b[0];
    const vx0=ir.left+b[2]*k, vx1=ir.left+b[4]*k, vy0=ir.top+b[3]*k, vy1=ir.top+b[5]*k;
    let clip=vx0<-0.5||vy0<-0.5||vx1>innerWidth+0.5||vy1>innerHeight+0.5;
    for(let e=img.parentElement;e&&e!==document.body&&!clip;e=e.parentElement){const o=getComputedStyle(e);if(o.overflowX!=='visible'||o.overflowY!=='visible'){const r=e.getBoundingClientRect();if(vx0<r.left-0.5||vy0<r.top-0.5||vx1>r.right+0.5||vy1>r.bottom+0.5)clip=true;}}
    list.push({code,h:+(((b[5]-b[3])*k)/sr.height).toFixed(3),w:+(((b[4]-b[2])*k)/sr.width).toFixed(3),base:+((sr.bottom-(ir.top+b[5]*k))/sr.height).toFixed(3),cx:+((((ir.left+(b[2]+b[4])/2*k))-(sr.left+sr.width/2))/sr.width).toFixed(3),asp:+((ir.width/ir.height)/(b[0]/b[1])).toFixed(3),clip});
  }
  // intended fit: EVERY piece's visible width = 0.95 of the square (+-0.01), uniform scale (displayed aspect = natural aspect), nothing clipped,
  // height follows the sprite (so the tall pieces rise above their square), shared baseline, centred
  const ok=list.length>0&&list.every(v=>Math.abs(v.w-0.95)<=0.01&&Math.abs(v.asp-1)<=0.01&&!v.clip&&Math.abs(v.base-0.03)<0.012&&Math.abs(v.cx)<0.012);
  return {list:list.map(v=>v.code+':h'+(v.h*100).toFixed(0)+' w'+(v.w*100).toFixed(0)).filter((v,i,a)=>a.indexOf(v)===i),ok,raw:list};
};
