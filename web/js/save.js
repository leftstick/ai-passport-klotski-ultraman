/* Local progress, shop stock, and progression rules. */
window.UK = window.UK || {};

(function () {
  var KEY = 'ultra-klotski-save-v1';

  var CONSUMABLES = [
    { id: 'undo', name: '回溯符', glyph: '回', price: 60, desc: '获得 1 次额外回溯。', token: 'undo' },
    { id: 'hint', name: '预知符', glyph: '知', price: 60, desc: '获得 1 次最优路线提示。', token: 'hint' },
    { id: 'shield', name: '星光护符', glyph: '盾', price: 90, desc: '获得 1 次失败护盾（+5 步继续）。', token: 'shield' }
  ];

  function fresh() {
    return {
      v: 1,
      coins: 0,
      hero: 'zero',
      progress: {},
      treasures: {},
      tokens: { undo: 0, hint: 0, shield: 0 },
      blessings: {},
      bossRewards: {},
      chapterReviveUsed: {},
      shop: {},
      seenHeroes: { zero: true },
      seenMonsters: {},
      settings: { sfx: true, reducedMotion: false, keyboardHints: true },
      stats: { clears: 0, moves: 0, threeStars: 0, playSeconds: 0 },
      createdAt: Date.now()
    };
  }

  var data = null;

  function normalize(raw) {
    var base = fresh();
    if (!raw || typeof raw !== 'object') return base;
    var key;
    for (key in base) {
      if (Object.prototype.hasOwnProperty.call(base, key)) {
        if (raw[key] === undefined || raw[key] === null) continue;
        if (typeof base[key] === 'object' && !Array.isArray(base[key])) {
          base[key] = Object.assign({}, base[key], raw[key]);
        } else {
          base[key] = raw[key];
        }
      }
    }
    base.v = 1;
    base.coins = Math.max(0, Number(base.coins) || 0);
    if (!base.progress || typeof base.progress !== 'object') base.progress = {};
    if (!base.treasures || typeof base.treasures !== 'object') base.treasures = {};
    if (!base.tokens || typeof base.tokens !== 'object') base.tokens = { undo: 0, hint: 0, shield: 0 };
    base.tokens.undo = Math.max(0, Number(base.tokens.undo) || 0);
    base.tokens.hint = Math.max(0, Number(base.tokens.hint) || 0);
    base.tokens.shield = Math.max(0, Number(base.tokens.shield) || 0);
    if (!base.settings) base.settings = { sfx: true, reducedMotion: false, keyboardHints: true };
    if (!base.stats) base.stats = { clears: 0, moves: 0, threeStars: 0, playSeconds: 0 };
    return base;
  }

  function load() {
    var raw = null;
    try {
      raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    } catch (e) {
      raw = null;
    }
    data = normalize(raw);
    return data;
  }

  function persist() {
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
    } catch (e) {
      /* private mode / quota: keep playing in memory */
    }
    return data;
  }

  function get() {
    if (!data) load();
    return data;
  }

  function reset() {
    data = fresh();
    persist();
    return data;
  }

  function recordFor(levelId) {
    var rec = get().progress[String(levelId)];
    if (!rec) return { stars: 0, best: null, cleared: false };
    return {
      stars: Math.max(0, Math.min(3, Number(rec.stars) || 0)),
      best: rec.best === null || rec.best === undefined ? null : Number(rec.best),
      cleared: !!rec.cleared
    };
  }

  function totalStars() {
    var sum = 0;
    var progress = get().progress;
    for (var key in progress) {
      if (Object.prototype.hasOwnProperty.call(progress, key)) {
        sum += Math.max(0, Math.min(3, Number(progress[key].stars) || 0));
      }
    }
    return sum;
  }

  function clearedCount() {
    var count = 0;
    var progress = get().progress;
    for (var key in progress) {
      if (Object.prototype.hasOwnProperty.call(progress, key) && progress[key].cleared) count += 1;
    }
    return count;
  }

  function chapterStars(chapterId) {
    var sum = 0;
    for (var i = 1; i <= 10; i += 1) sum += recordFor((chapterId - 1) * 10 + i).stars;
    return sum;
  }

  function chapterCleared(chapterId) {
    return recordFor(chapterId * 10).cleared;
  }

  function chapterUnlocked(chapterId) {
    if (chapterId <= 1) return true;
    return chapterCleared(chapterId - 1);
  }

  function levelUnlocked(levelId) {
    var chapterId = Math.ceil(levelId / 10);
    if (!chapterUnlocked(chapterId)) return false;
    if ((levelId - 1) % 10 === 0) return true;
    return recordFor(levelId - 1).cleared;
  }

  function nextLevel() {
    var all = window.ULTRA_DATA.levels;
    for (var i = 0; i < all.length; i += 1) {
      var lv = all[i];
      if (chapterUnlocked(lv.chapter) && !recordFor(lv.id).cleared) return lv;
    }
    return all[all.length - 1];
  }

  function recordClear(level, stars, moves) {
    var s = get();
    var key = String(level.id);
    var prev = recordFor(level.id);
    var next = {
      stars: Math.max(prev.stars, stars),
      best: prev.best === null ? moves : Math.min(prev.best, moves),
      cleared: true
    };
    s.progress[key] = next;
    s.stats.clears += prev.cleared ? 0 : 1;
    s.stats.moves += moves;
    if (stars === 3 && prev.stars < 3) s.stats.threeStars += 1;
    persist();
    return next;
  }

  function addCoins(n) {
    var s = get();
    s.coins = Math.max(0, s.coins + Math.round(n));
    persist();
    return s.coins;
  }

  function spendCoins(n) {
    var s = get();
    if (s.coins < n) return false;
    s.coins -= n;
    persist();
    return true;
  }

  function ownsTreasure(id) {
    return !!get().treasures[id];
  }

  function addTreasure(id) {
    var s = get();
    if (!s.treasures[id]) {
      s.treasures[id] = true;
      persist();
      return true;
    }
    return false;
  }

  function addToken(kind, n) {
    var s = get();
    s.tokens[kind] = Math.max(0, (s.tokens[kind] || 0) + (n || 1));
    persist();
  }

  function useToken(kind) {
    var s = get();
    if (!s.tokens[kind]) return false;
    s.tokens[kind] -= 1;
    persist();
    return true;
  }

  function seenMonster(sprite) {
    get().seenMonsters[sprite] = true;
    persist();
  }

  function seenHero(heroId) {
    get().seenHeroes[heroId] = true;
    persist();
  }

  function blessingFor(chapterId) {
    return get().blessings[String(chapterId)] || null;
  }

  function setBlessing(chapterId, boonId) {
    get().blessings[String(chapterId)] = boonId;
    persist();
  }

  function markBossReward(chapterId) {
    get().bossRewards[String(chapterId)] = true;
    persist();
  }

  function bossRewardTaken(chapterId) {
    return !!get().bossRewards[String(chapterId)];
  }

  function markChapterRevive(chapterId) {
    get().chapterReviveUsed[String(chapterId)] = true;
    persist();
  }

  function chapterReviveUsed(chapterId) {
    return !!get().chapterReviveUsed[String(chapterId)];
  }

  function seeded(seed) {
    var state = seed >>> 0 || 0x9e3779b9;
    return function () {
      var x = state;
      x ^= x << 13; x >>>= 0;
      x ^= x >>> 17; x >>>= 0;
      x ^= x << 5; x >>>= 0;
      if (x === 0) x = 0x9e3779b9;
      state = x;
      return (x >>> 0) / 4294967296;
    };
  }

  function shopDiscount() {
    return ownsTreasure('pocket') ? 0.15 : 0;
  }

  function treasurePrice(t) {
    return Math.max(40, Math.round(t.price * (1 - shopDiscount())));
  }

  function consumablePrice(c) {
    return Math.max(20, Math.round(c.price * (1 - shopDiscount())));
  }

  function ensureShopStock(chapterId) {
    var s = get();
    var key = String(chapterId);
    if (s.shop[key]) return s.shop[key];
    var unowned = UK.TREASURES.filter(function (t) { return !s.treasures[t.id]; });
    var rnd = seeded(chapterId * 7919 + totalStars() * 31 + 17);
    for (var i = unowned.length - 1; i > 0; i -= 1) {
      var j = Math.floor(rnd() * (i + 1));
      var tmp = unowned[i]; unowned[i] = unowned[j]; unowned[j] = tmp;
    }
    s.shop[key] = {
      treasures: unowned.slice(0, 3).map(function (t) { return t.id; }),
      bought: {}
    };
    persist();
    return s.shop[key];
  }

  function buyShopTreasure(chapterId, treasureId) {
    var s = get();
    var stock = ensureShopStock(chapterId);
    if (stock.bought[treasureId] || s.treasures[treasureId]) return { ok: false, reason: '已拥有' };
    var t = UK.treasureById(treasureId);
    if (!t) return { ok: false, reason: '商品不存在' };
    var price = treasurePrice(t);
    if (!spendCoins(price)) return { ok: false, reason: '金币不足' };
    addTreasure(treasureId);
    stock.bought[treasureId] = true;
    persist();
    return { ok: true, price: price, treasure: t };
  }

  function buyConsumable(consumableId) {
    var item = null;
    for (var i = 0; i < CONSUMABLES.length; i += 1) {
      if (CONSUMABLES[i].id === consumableId) item = CONSUMABLES[i];
    }
    if (!item) return { ok: false, reason: '商品不存在' };
    var price = consumablePrice(item);
    if (!spendCoins(price)) return { ok: false, reason: '金币不足' };
    addToken(item.token, 1);
    return { ok: true, price: price, item: item };
  }

  function effectTotals(chapterId, boonId) {
    var s = get();
    var totals = {
      allMoves: 0, rescueMoves: 0, collectMoves: 0, bossMoves: 0, limitedMoves: 0,
      twoStar: 0, coinMul: 0, bossCoinMul: 0, starCoins: 0, threeStarCoins: 0,
      winCoins: 0, skillCharges: 0, freeUndo: 0, startHint: 0, blessingPlus: 0,
      shopDiscount: 0, chapterRevive: 0, chapterFirstCoins: 0
    };
    function add(effect) {
      if (!effect) return;
      for (var key in effect) {
        if (Object.prototype.hasOwnProperty.call(effect, key)) totals[key] += effect[key];
      }
    }
    for (var id in s.treasures) {
      if (Object.prototype.hasOwnProperty.call(s.treasures, id) && s.treasures[id]) {
        var t = UK.treasureById(id);
        if (t) add(t.effect);
      }
    }
    var boon = boonId ? UK.boonById(boonId) : null;
    if (boon) add(boon.effect);
    return totals;
  }

  UK.Save = {
    KEY: KEY,
    CONSUMABLES: CONSUMABLES,
    load: load,
    get: get,
    persist: persist,
    reset: reset,
    recordFor: recordFor,
    totalStars: totalStars,
    clearedCount: clearedCount,
    chapterStars: chapterStars,
    chapterCleared: chapterCleared,
    chapterUnlocked: chapterUnlocked,
    levelUnlocked: levelUnlocked,
    nextLevel: nextLevel,
    recordClear: recordClear,
    addCoins: addCoins,
    spendCoins: spendCoins,
    ownsTreasure: ownsTreasure,
    addTreasure: addTreasure,
    addToken: addToken,
    useToken: useToken,
    seenMonster: seenMonster,
    seenHero: seenHero,
    blessingFor: blessingFor,
    setBlessing: setBlessing,
    markBossReward: markBossReward,
    bossRewardTaken: bossRewardTaken,
    markChapterRevive: markChapterRevive,
    chapterReviveUsed: chapterReviveUsed,
    shopDiscount: shopDiscount,
    treasurePrice: treasurePrice,
    consumablePrice: consumablePrice,
    ensureShopStock: ensureShopStock,
    buyShopTreasure: buyShopTreasure,
    buyConsumable: buyConsumable,
    effectTotals: effectTotals
  };
})();
