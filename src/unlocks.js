// ===== Avatar save + unlocks: pure logic over the avatar data (no DOM, no ids in code). Also loaded by test-unlocks.js under node. =====
// D is assets/avatars/avatars.json (built by tools/build-avatars.py): characters, items {id, slot, rarity, starter?, grantToExisting?},
// slots, rarities {id: {weight}}, starsPerUnlock, defaults {character, equipped}.
// Save (localStorage 'ariaChess.avatar'): {v:1, character, equipped:{slot:id}, unlocked:[ids], stars, awardedGames:[game ids]}
// Rules: a win vs the bot unlocks 1 random locked item (weight = rarities[rarity].weight per locked item, so odds follow what is left);
// a loss or draw vs the bot gives a star; starsPerUnlock stars unlock 1 item. Two-player games never count. Each game id is awarded once.
(function (root) {
  const V = 1, KEEP_GAMES = 100;
  const byId = (list) => { const m = {}; list.forEach((x) => { m[x.id] = x; }); return m; };
  const U = {
    VERSION: V,
    starters(D) { return D.items.filter((i) => i.starter).map((i) => i.id); },
    fresh(D) {
      const eq = {}, IT = byId(D.items), st = U.starters(D), def = D.defaults || {};
      Object.keys(def.equipped || {}).forEach((s) => { const i = IT[def.equipped[s]]; if (i && i.slot === s && st.indexOf(i.id) >= 0) eq[s] = i.id; });
      const ch = byId(D.characters)[def.character] ? def.character : D.characters[0].id;
      return { v: V, character: ch, equipped: eq, unlocked: st, stars: 0, awardedGames: [] };
    },
    // any stored value -> a valid current save. Unknown ids are dropped; items added to the data later simply start locked;
    // starter items only go to new saves unless the item says grantToExisting.
    load(raw, D) {
      let o = raw; if (typeof o === 'string') { try { o = JSON.parse(o); } catch (e) { o = null; } }
      if (!o || typeof o !== 'object' || !(o.v >= 1)) return U.fresh(D);          // (no older schema shipped: anything else starts fresh)
      const IT = byId(D.items), CH = byId(D.characters), f = U.fresh(D), slotOk = byId(D.slots);
      const un = []; (Array.isArray(o.unlocked) ? o.unlocked : []).forEach((id) => { if (IT[id] && un.indexOf(id) < 0) un.push(id); });
      D.items.forEach((i) => { if (i.starter && i.grantToExisting && un.indexOf(i.id) < 0) un.push(i.id); });
      if (!un.length) U.starters(D).forEach((id) => un.push(id));
      const eq = {}; Object.keys(o.equipped || {}).forEach((s) => { const i = IT[o.equipped[s]]; if (slotOk[s] && i && i.slot === s && un.indexOf(i.id) >= 0) eq[s] = i.id; });
      const per = D.starsPerUnlock || 3;
      return { v: V, character: CH[o.character] ? o.character : f.character, equipped: eq, unlocked: un,
        stars: Math.max(0, Math.min(per - 1, (o.stars | 0))), awardedGames: Array.isArray(o.awardedGames) ? o.awardedGames.slice(-KEEP_GAMES) : [] };
    },
    locked(s, D) { return D.items.filter((i) => s.unlocked.indexOf(i.id) < 0); },
    weight(i, D) { const r = D.rarities[i.rarity]; return r && r.weight > 0 ? r.weight : 1; },
    pick(s, D, rnd) {
      const pool = U.locked(s, D); if (!pool.length) return null;
      const w = pool.map((i) => U.weight(i, D)), tot = w.reduce((a, b) => a + b, 0);
      let r = (rnd || Math.random)() * tot;
      for (let k = 0; k < pool.length; k++) { r -= w[k]; if (r < 0) return pool[k].id; }
      return pool[pool.length - 1].id;
    },
    // game: {mode:'bot'|'two', id, result:'win'|'loss'|'draw'} -> {state, item, star, reason}; never changes s0
    award(s0, game, D, rnd) {
      if (!game || game.mode !== 'bot') return { state: s0, item: null, star: false, reason: 'two-player' };
      if (!game.id || s0.awardedGames.indexOf(game.id) >= 0) return { state: s0, item: null, star: false, reason: 'already' };
      const s = JSON.parse(JSON.stringify(s0)), per = D.starsPerUnlock || 3;
      s.awardedGames.push(game.id); if (s.awardedGames.length > KEEP_GAMES) s.awardedGames.shift();
      if (!U.locked(s, D).length) { s.stars = 0; return { state: s, item: null, star: false, reason: 'all-unlocked' }; }
      let item = null, star = false, reason;
      if (game.result === 'win') { item = U.pick(s, D, rnd); reason = 'win'; }
      else { star = true; s.stars++; reason = 'star'; if (s.stars >= per) { s.stars = 0; item = U.pick(s, D, rnd); reason = 'stars'; } }
      if (item) s.unlocked.push(item);
      return { state: s, item, star, reason };
    },
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = U; else root.AriaUnlocks = U;
})(this);
