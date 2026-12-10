// ===== Avatars: picker, dressing room, the small avatar, unlocks =====
// ARIA_AVATARS is assets/avatars/avatars.json, inlined by build.js. Every layer is a trimmed box on one 2048 rig;
// big layers (hd 2048 / sd 1024) load only when the picker or dressing room opens; the small avatar uses 256 px head-and-torso crops.
const AriaAvatar = (function () {
  const D = ARIA_AVATARS, BASE = 'assets/avatars/', KEY = 'ariaChess.avatar';     // one versioned save: see unlocks.js
  const CH = {}, IT = {}; D.characters.forEach((c) => { CH[c.id] = c; }); D.items.forEach((i) => { IT[i.id] = i; });
  const SLOTS = D.slots;                                      // tray order, labels and emoji come from the data (rig.json)
  const $ = (id) => document.getElementById(id);
  const ls = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };
  const level = () => (typeof AriaLite !== 'undefined' ? AriaLite.level() : 'full');
  const sfx = (n) => { if (typeof AriaSfx !== 'undefined' && AriaSfx[n]) AriaSfx[n](); };

  // ----- saved state (character, equipped outfit, unlocks, stars, awarded games) -----
  let sv = AriaUnlocks.load(ls.get(KEY), D);
  const av = { get char() { return sv.character; }, set char(v) { sv.character = v; }, get outfit() { return sv.equipped; } };
  let un = sv;
  const persist = () => ls.set(KEY, JSON.stringify(sv));
  const saveAv = () => { persist(); redrawMinis(); };
  const saveUn = () => persist();
  persist();
  const isUnlocked = (id) => un.unlocked.indexOf(id) >= 0;

  // layers of a character + outfit in draw order: data z ascending, the front overlay (unicorn horn) always last
  function layers(charId, outfit) {
    const c = CH[charId], L = [{ k: 'c', id: c.id, z: c.z, box: c.box, mini: c.mini }];
    Object.keys(outfit).forEach((s) => { const i = IT[outfit[s]]; if (i) L.push({ k: 'i', id: i.id, z: i.z, box: i.box, mini: i.mini }); });
    L.sort((a, b) => a.z - b.z);
    if (c.front) L.push({ k: 'c', id: c.front.id, z: c.front.z, box: c.front.box, mini: c.front.mini, front: true });
    return L;
  }
  const loaded = {};
  function img(src) {           // decoded before it is shown; a missing file just resolves null
    if (loaded[src]) return loaded[src];
    const im = new Image(); im.decoding = 'async'; im.draggable = false; im.alt = '';
    loaded[src] = new Promise((ok) => { im.onload = () => { if (im.decode) im.decode().then(() => ok(im), () => ok(im)); else ok(im); }; im.onerror = () => { delete loaded[src]; ok(null); }; im.src = src; });
    return loaded[src];
  }
  // ----- big stage -----
  let res = 'sd';
  function pickRes(el) { const px = (el.getBoundingClientRect().width || 400) * (window.devicePixelRatio || 1); res = level() === 'full' && px > 1150 ? 'hd' : 'sd'; return res; }
  let stTok = 0;
  function renderStage(el, charId, outfit) {
    const tok = ++stTok, r = pickRes(el), L = layers(charId, outfit);
    return Promise.all(L.map((l) => img(BASE + r + '/' + l.k + '/' + l.id + '.webp'))).then((ims) => {
      if (tok !== stTok) return;
      const frag = document.createDocumentFragment();
      L.forEach((l, n) => { const src = ims[n]; if (!src) return; const im = src.cloneNode(); im.className = 'avl' + (l.front ? ' front' : ''); im.dataset.layer = l.id; im.dataset.z = l.z;
        const s = im.style; s.left = (l.box[0] / 20.48) + '%'; s.top = (l.box[1] / 20.48) + '%'; s.width = (l.box[2] / 20.48) + '%'; s.height = (l.box[3] / 20.48) + '%'; s.zIndex = l.z; frag.appendChild(im); });
      el.innerHTML = ''; el.appendChild(frag); el.dataset.char = charId;
    });
  }
  // ----- small avatar (canvas, 256 px crops) -----
  const minis = [];
  function drawMini(cv) {
    const L = layers(av.char, av.outfit).filter((l) => l.mini), tok = cv._tok = (cv._tok || 0) + 1;
    return Promise.all(L.map((l) => img(BASE + 'mini/' + l.k + '/' + l.id + '.webp'))).then((ims) => {
      if (tok !== cv._tok) return; const g = cv.getContext('2d'); g.clearRect(0, 0, 256, 256); ims.forEach((im) => { if (im) g.drawImage(im, 0, 0, 256, 256); }); cv.dataset.n = ims.filter(Boolean).length; cv.dataset.sig = av.char + '|' + L.map((l) => l.id).join(',');
    });
  }
  function mini(host) { const cv = document.createElement('canvas'); cv.width = cv.height = 256; cv.className = 'avmini'; if (host) host.appendChild(cv); minis.push(cv); drawMini(cv); return cv; }
  function redrawMinis() { minis.forEach(drawMini); }

  // ----- picker + dressing room -----
  let mode = '', view = av.char, tab = SLOTS[0].id, onClose = null;
  const order = D.characters.map((c) => c.id);
  function open(m, cb) {
    onClose = cb || null; view = av.char; mode = ''; $('avRoom').classList.remove('hidden'); sfx('menu_open'); setMode(m || 'pick');
  }
  function close() { $('avRoom').classList.add('hidden'); mode = ''; stTok++; $('avStage').innerHTML = ''; sfx('menu_close'); if (onClose) onClose(); }
  function setMode(m) {
    mode = m; const r = $('avRoom'); r.classList.toggle('pick', m === 'pick'); r.classList.toggle('dress', m === 'dress');
    if (m === 'dress') { view = av.char; buildTray(); }
    show(view, 0);
  }
  function show(id, dir) {
    view = id; $('avName').textContent = CH[id].name;
    $('avDots').innerHTML = order.map((c) => '<i class="' + (c === id ? 'on' : '') + '"></i>').join('');
    const st = $('avStage');
    if (dir && level() !== 'off' && st.animate) st.animate([{ transform: 'translateX(' + (dir * 30) + '%) scale(.9)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: level() === 'lite' ? 160 : 300, easing: 'ease-out' });
    renderStage(st, id, mode === 'dress' ? av.outfit : av.outfit);
    if (mode === 'pick') { const n = order.indexOf(id); [n - 1, n + 1].forEach((k) => { const c = CH[order[(k + order.length) % order.length]]; img(BASE + res + '/c/' + c.id + '.webp'); }); }   // the neighbours, for a smooth swipe
  }
  const step = (d) => { const n = order.indexOf(view); show(order[(n + d + order.length) % order.length], d); sfx('select'); };
  function choose() { av.char = view; saveAv(); }
  function buildTray() {
    $('avProg').innerHTML = progressHTML();
    $('avTabs').innerHTML = SLOTS.map((s) => '<button class="avtab' + (s.id === tab ? ' on' : '') + '" data-slot="' + s.id + '"><span>' + (s.emoji || '') + '</span><b>' + s.label + '</b></button>').join('');
    $('avList').innerHTML = SLOTS.map((s) => '<section class="avsec" data-slot="' + s.id + '"><h3>' + (s.emoji || '') + ' ' + s.label + '</h3><div class="avgrid">' +
      D.items.filter((i) => i.slot === s.id).sort((a, b) => (isUnlocked(b.id) - isUnlocked(a.id))).map((i) => { const u = isUnlocked(i.id);
        return '<button class="avitem ' + i.rarity + (u ? '' : ' locked') + (av.outfit[i.slot] === i.id ? ' on' : '') + '" data-item="' + i.id + '" aria-label="' + i.name + (u ? '' : ' (locked)') + '" aria-pressed="' + (av.outfit[i.slot] === i.id) + '">' +
          '<img src="' + BASE + 'icons/' + (u ? 'i/' : 'locked/') + i.id + '.webp" alt="" draggable="false" loading="lazy">' + (u ? '' : '<span class="lock">\u{1F512}</span>') + '<span class="tick">\u2714</span></button>'; }).join('') + '</div></section>').join('');
  }
  function progressHTML() {
    const n = un.unlocked.length, all = D.items.length;
    if (n >= all) return '<div class="avstars">\u{1F31F} You have every treasure! (' + n + '/' + all + ')</div>';
    let st = ''; for (let k = 0; k < D.starsPerUnlock; k++) st += '<span class="' + (k < un.stars ? 'on' : '') + '">\u2605</span>';
    return '<div class="avstars">' + st + '<small>' + n + ' / ' + all + ' treasures</small></div><div class="avtip">Win vs the bot for a new treasure! ' + D.starsPerUnlock + ' \u2605 = a surprise too.</div>';
  }
  function toggle(id) {
    const i = IT[id]; if (!i || !isUnlocked(id)) return false;
    if (av.outfit[i.slot] === id) { delete av.outfit[i.slot]; sfx('land'); } else { av.outfit[i.slot] = id; sfx('select'); }
    saveAv();
    if (mode) { renderStage($('avStage'), view, av.outfit); document.querySelectorAll('.avitem').forEach((b) => { const on = av.outfit[IT[b.dataset.item].slot] === b.dataset.item; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); }
    return true;
  }
  let hintT = 0;
  function hint(btn) {
    const h = $('avHint'); h.classList.remove('hidden'); sfx('illegal');
    if (btn && h.animate && level() !== 'off') h.animate([{ transform: 'scale(.6)', opacity: 0 }, { transform: 'scale(1.06)' }, { transform: 'scale(1)', opacity: 1 }], { duration: 300 });
    clearTimeout(hintT); hintT = setTimeout(() => h.classList.add('hidden'), 2200);
  }
  function wire() {
    $('avX').addEventListener('click', close);
    $('avDone').addEventListener('click', close);
    $('avPrev').addEventListener('click', () => step(-1));
    $('avNext').addEventListener('click', () => step(1));
    $('avChoose').addEventListener('click', () => { choose(); close(); });
    $('avDress').addEventListener('click', () => { choose(); setMode('dress'); });
    $('avFriends').addEventListener('click', () => setMode('pick'));
    $('avTabs').addEventListener('click', (e) => { const b = e.target.closest('.avtab'); if (!b) return; tab = b.dataset.slot;
      document.querySelectorAll('.avtab').forEach((t) => t.classList.toggle('on', t === b));
      const sec = document.querySelector('.avsec[data-slot="' + tab + '"]'); const list = $('avList'); list.scrollTop = sec.offsetTop - list.offsetTop; });
    $('avList').addEventListener('click', (e) => { const b = e.target.closest('.avitem'); if (!b) return; if (b.classList.contains('locked')) hint(b); else toggle(b.dataset.item); });
    let sx = null; const st = $('avStage');
    st.addEventListener('pointerdown', (e) => { sx = e.clientX; });
    st.addEventListener('pointerup', (e) => { if (sx === null || mode !== 'pick') return; const dx = e.clientX - sx; sx = null; if (Math.abs(dx) > 40) step(dx < 0 ? 1 : -1); });
    document.addEventListener('keydown', (e) => { if (mode !== 'pick') return; if (e.key === 'ArrowLeft') step(-1); else if (e.key === 'ArrowRight') step(1); else if (e.key === 'Escape') close(); });
    $('ulWear').addEventListener('click', () => { const id = $('unlockPop').dataset.item; const i = IT[id]; if (i) { av.outfit[i.slot] = id; saveAv(); } hideUnlock(); });
    $('ulLater').addEventListener('click', hideUnlock);
  }
  // ----- unlocks -----
  function award(game) { const r = AriaUnlocks.award(sv, game, D); if (r.state !== sv) { sv = un = r.state; saveUn(); } return r; }
  function showUnlock(id) {
    const i = IT[id]; if (!i) return;
    const p = $('unlockPop'); p.dataset.item = id;
    $('ulIcon').src = BASE + 'icons/i/' + id + '.webp'; $('ulName').textContent = i.name; $('ulRar').textContent = (D.rarities[i.rarity] && D.rarities[i.rarity].label) || i.rarity; $('ulRar').className = 'ulrar ' + i.rarity;
    p.classList.remove('hidden'); sfx('unlock');
    if (window.AriaConfetti) window.AriaConfetti(Math.min(140, 60 + 20 * (Object.keys(D.rarities).indexOf(i.rarity) + 1)));
  }
  function hideUnlock() { $('unlockPop').classList.add('hidden'); }
  function starsText() {
    if (un.unlocked.length >= D.items.length) return '\u{1F31F} Every treasure unlocked!';
    let st = ''; for (let k = 0; k < D.starsPerUnlock; k++) st += k < un.stars ? '\u2605' : '\u2606';
    return st + '  ' + (un.stars ? (D.starsPerUnlock - un.stars) + ' more \u2605 for a surprise!' : 'Win to unlock a treasure!');
  }
  if (document.readyState !== 'loading') wire(); else document.addEventListener('DOMContentLoaded', wire);
  return { data: D, layers, renderStage, mini, redrawMinis, open, close, setMode, show, step, toggle, award, showUnlock, hideUnlock, starsText,
    getChar: () => av.char, getOutfit: () => Object.assign({}, av.outfit), unlocks: () => JSON.parse(JSON.stringify(un)), isUnlocked, res: () => res, mode: () => mode,
    save: () => JSON.parse(JSON.stringify(sv)), _load(o) { sv = un = AriaUnlocks.load(o, D); persist(); redrawMinis(); } };
})();
