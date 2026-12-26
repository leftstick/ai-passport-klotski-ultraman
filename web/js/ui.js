/* Screens, modals, game flow, rewards, shop, codex and settings. */
window.UK = window.UK || {};

(function () {
  var $ = function (id) { return document.getElementById(id); };
  var DATA = window.ULTRA_DATA;
  var UI = {};
  var state = {
    screen: 'home',
    chapter: 1,
    gameLevel: null,
    shopChapter: 1,
    codexTab: 'heroes',
    boonPrompted: {},
    modalOpen: false,
    modalTimer: null,
    hintTimer: null,
    winHandled: false,
    lastWin: null,
    runEffects: null,
    runBoon: null,
    coachShown: false
  };

  /* 首页光柱配色：与英雄共享 accent 解耦，按主题单独取色 */
  var HOME_ACCENTS = {
    zero: '#7be3ff',
    seven: '#ff8a3d',
    mebius: '#ffd76a',
    'tiga-multi': '#ff6b9d',
    z: '#ffd76a',
    x: '#38d6ff',
    trigger: '#c08cff',
    decker: '#5ad1ff',
    blazar: '#6fa8ff',
    'ultimate-zero': '#ffd166'
  };
  var fxLayer = null;
  var toastRoot = null;
  var modalRoot = null;
  var screens = {};

  function reducedMotion() {
    return !!UK.Save.get().settings.reducedMotion ||
      (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function syncViewport() {
    var viewport = window.visualViewport;
    var height = viewport ? viewport.height : window.innerHeight;
    document.documentElement.style.setProperty('--app-height', Math.round(height) + 'px');
  }

  function starsHtml(n, total) {
    var out = '';
    var count = total || 3;
    for (var i = 1; i <= count; i += 1) {
      out += '<i class="' + (i <= n ? 'on' : '') + '">★</i>';
    }
    return out;
  }

  function levelById(id) {
    return DATA.levels[id - 1] || null;
  }

  function chapterById(id) {
    return DATA.chapters[id - 1] || null;
  }

  function bossOfChapter(chapterId) {
    var boss = levelById(chapterId * 10);
    if (!boss) return null;
    for (var i = 0; i < boss.pieces.length; i += 1) {
      if (boss.pieces[i].kind === 'B') return boss.pieces[i];
    }
    return null;
  }

  function mechanicTag(level) {
    var m = UK.MECHANICS[level.mechanic] || UK.MECHANICS.escape;
    var cls = level.boss ? 'red' : (level.mechanic === 'collect' ? 'gold' : (level.mechanic === 'rescue' || level.mechanic === 'dual' ? 'green' : ''));
    return '<span class="tag ' + cls + '">' + m.short + '</span>';
  }

  function seedRandom(seed) {
    var s = seed >>> 0 || 0x6d2b79f5;
    return function () {
      var x = s;
      x ^= x << 13; x >>>= 0;
      x ^= x >>> 17; x >>>= 0;
      x ^= x << 5; x >>>= 0;
      if (x === 0) x = 0x6d2b79f5;
      s = x;
      return (x >>> 0) / 4294967296;
    };
  }

  function shuffled(list, seed) {
    var arr = list.slice();
    var rnd = seedRandom(seed);
    for (var i = arr.length - 1; i > 0; i -= 1) {
      var j = Math.floor(rnd() * (i + 1));
      var tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
    }
    return arr;
  }

  function activeHero() {
    var hero = UK.heroById(UK.Save.get().hero);
    if (!UK.heroUnlocked(hero, UK.Save.totalStars())) return UK.HEROES[0];
    return hero;
  }

  function limitFor(level, eff) {
    if (level.moveLimit === null || level.moveLimit === undefined) return null;
    var extra = eff.allMoves || 0;
    if (level.mechanic === 'limited' || level.boss) extra += eff.limitedMoves || 0;
    if (level.boss) extra += eff.bossMoves || 0;
    if (level.mechanic === 'rescue' || level.mechanic === 'dual') extra += eff.rescueMoves || 0;
    if (level.mechanic === 'collect') extra += eff.collectMoves || 0;
    return level.moveLimit + extra;
  }

  function twoFor(level, eff) {
    var base = level.rating && level.rating.two ? level.rating.two : level.optimal + 3;
    return base + (eff.twoStar || 0);
  }

  function unownedTreasures() {
    return UK.TREASURES.filter(function (t) { return !UK.Save.ownsTreasure(t.id); });
  }

  function showScreen(name) {
    state.screen = name;
    var keys = Object.keys(screens);
    for (var i = 0; i < keys.length; i += 1) {
      screens[keys[i]].classList.toggle('active', keys[i] === name);
    }
    if (name === 'home') renderHome();
    if (name === 'chapters') renderChapters();
    if (name === 'levels') renderLevels(state.chapter);
    window.scrollTo(0, 0);
  }

  function updateWallet() {
    var s = UK.Save.get();
    var stars = UK.Save.totalStars();
    var homeCoins = $('home-coins');
    if (homeCoins) homeCoins.textContent = UK.formatNumber(s.coins);
    var homeStars = $('home-stars');
    if (homeStars) homeStars.textContent = String(stars);
    var coinChip = $('home-coin-chip');
    if (coinChip) coinChip.classList.toggle('is-zero', !s.coins);
    var starChip = $('home-star-chip');
    if (starChip) starChip.classList.toggle('is-zero', stars === 0);
    var chaptersStars = $('chapters-stars');
    if (chaptersStars) chaptersStars.textContent = String(stars);
    var levelsStars = $('levels-stars');
    if (levelsStars) levelsStars.textContent = String(UK.Save.chapterStars(state.chapter));
  }

  /* ---------- Home ---------- */
  function showHomeCoach(cleared) {
    if (cleared > 0 || state.coachShown) return;
    state.coachShown = true;
    var el = $('home-coach');
    if (!el) return;
    setTimeout(function () { el.classList.add('show'); }, 480);
    setTimeout(function () { el.classList.remove('show'); }, 3480);
  }

  function renderHome() {
    var s = UK.Save.get();
    var hero = activeHero();
    var totalStars = UK.Save.totalStars();
    var cleared = UK.Save.clearedCount();
    var next = UK.Save.nextLevel();
    var nextHero = UK.nextHeroUnlock(totalStars);
    var homeScreen = $('screen-home');
    if (homeScreen) homeScreen.style.setProperty('--hero-accent', HOME_ACCENTS[hero.id] || hero.accent);

    $('home-hero').src = UK.assetHero(hero.id, 'idle');
    $('home-hero-title').textContent = hero.title;
    $('home-hero-name').textContent = hero.name;
    $('home-hero-quote').textContent = hero.quote;
    $('home-skill-glyph').textContent = hero.skill.glyph;
    $('home-skill-name').textContent = hero.skill.name;
    $('home-skill-desc').textContent = hero.skill.desc;
    $('home-progress-text').textContent = cleared + ' / 100';
    $('home-progress-bar').style.width = (cleared) + '%';
    $('home-progress-sub').textContent = '第 ' + next.chapter + ' 章 · ' + next.chapterName + ' · 第 ' + next.id + ' 关';
    var treasureCount = Object.keys(s.treasures).filter(function (k) { return s.treasures[k]; }).length;
    $('home-cleared').textContent = String(cleared);
    $('home-treasures').textContent = String(treasureCount);
    var homeStats = $('home-stats');
    if (homeStats) homeStats.hidden = cleared === 0 && treasureCount === 0;
    var nextHeroEl = $('home-next-hero');
    if (nextHero) {
      nextHeroEl.textContent = nextHero.short + ' ★' + nextHero.unlock;
    } else {
      nextHeroEl.textContent = '全收集';
    }
    $('continue-sub').textContent = cleared >= 100 ? '全部通关 · 自由挑战' : '第 ' + next.id + ' 关 · ' + next.name;
    updateWallet();
    showHomeCoach(cleared);
  }

  /* ---------- Chapters ---------- */
  function renderChapters() {
    var totalStars = UK.Save.totalStars();
    var next = UK.Save.nextLevel();
    var html = '';
    for (var i = 0; i < DATA.chapters.length; i += 1) {
      var ch = DATA.chapters[i];
      var unlocked = UK.Save.chapterUnlocked(ch.id);
      var stars = UK.Save.chapterStars(ch.id);
      var boss = bossOfChapter(ch.id);
      var bossLevel = levelById(ch.id * 10);
      var current = next.chapter === ch.id && !UK.Save.chapterCleared(ch.id);
      var dots = '';
      for (var lv = 1; lv <= 10; lv += 1) {
        var rec = UK.Save.recordFor((ch.id - 1) * 10 + lv);
        dots += '<i class="' + (rec.stars > 0 ? 'on' : '') + '"></i>';
      }
      html += '<button class="chapter-card' + (unlocked ? '' : ' locked') + (current ? ' current' : '') + '" data-chapter="' + ch.id + '" type="button">';
      html += '<div class="chapter-index"><b>' + String(ch.id).padStart(2, '0') + '</b><span>CHAPTER</span></div>';
      html += '<div class="chapter-main"><h3>' + ch.name + '</h3><p>' + (UK.CHAPTER_TAGLINES[ch.id] || '') + '</p>';
      html += '<div class="chapter-tags"><span class="tag">' + UK.MECHANICS[ch.mechanic].name + '</span><span class="tag gold">★ ' + stars + '/30</span><span class="chapter-mini-stars">' + dots + '</span></div></div>';
      html += '<div class="chapter-side">';
      if (boss) html += '<img class="chapter-boss-art" src="' + UK.assetMonster(boss.sprite, 'thumb') + '" alt="">';
      html += '<small>BOSS · ' + (boss ? UK.pieceName(boss.sprite) : '未知') + '</small>';
      html += '</div>';
      if (!unlocked) {
        html += '<div class="chapter-lock"><b>通关第 ' + (ch.id - 1) + ' 章解锁</b></div>';
      }
      html += '</button>';
    }
    $('chapter-list').innerHTML = html;
    updateWallet();
  }

  /* ---------- Levels ---------- */
  function renderLevels(chapterId) {
    state.chapter = chapterId;
    var ch = chapterById(chapterId);
    if (!ch) return;
    var boss = bossOfChapter(chapterId);
    var bossLevel = levelById(chapterId * 10);
    var boonId = UK.Save.blessingFor(chapterId);
    var boon = boonId ? UK.boonById(boonId) : null;
    var chapterStars = UK.Save.chapterStars(chapterId);
    var unlockedCount = 0;
    for (var i = 1; i <= 10; i += 1) {
      if (UK.Save.recordFor((chapterId - 1) * 10 + i).cleared) unlockedCount += 1;
    }
    $('levels-title').textContent = '第 ' + chapterId + ' 章 · ' + ch.name;
    $('levels-tagline').textContent = UK.CHAPTER_TAGLINES[chapterId] || '';
    $('levels-stars').textContent = String(chapterStars);

    var banner = '<div class="chapter-banner">';
    banner += '<div class="banner-text"><h3>' + ch.name + '</h3><p>' + (UK.CHAPTER_TAGLINES[chapterId] || '') + '</p>';
    banner += '<div class="banner-stats"><span>通关<b>' + unlockedCount + '/10</b></span><span>星光<b>' + chapterStars + '/30</b></span><span>BOSS<b>' + (boss ? UK.pieceName(boss.sprite) : '未知') + '</b></span></div>';
    banner += '</div>';
    if (boss) banner += '<img src="' + UK.assetMonster(boss.sprite, 'idle') + '" alt="" loading="lazy">';
    banner += '</div>';
    $('chapter-banner').innerHTML = banner;

    var boonBar = '';
    if (boon) {
      boonBar = '<div class="chapter-boon"><div class="boon-icon">' + boon.glyph + '</div><div class="boon-body"><b>章节祝福 · ' + boon.name + '</b><p>' + boon.desc + '</p></div><span class="tag gold">已生效</span></div>';
    } else {
      boonBar = '<div class="chapter-boon"><div class="boon-icon">祝</div><div class="boon-body"><b>本章尚未选择祝福</b><p>三选一，本章所有关卡生效。</p></div><button id="btn-choose-boon" type="button">选择</button></div>';
    }
    $('chapter-boon').innerHTML = boonBar;

    var rows = '';
    for (var n = 1; n <= 10; n += 1) {
      var level = levelById((chapterId - 1) * 10 + n);
      var rec = UK.Save.recordFor(level.id);
      var unlocked = UK.Save.levelUnlocked(level.id);
      var isBoss = level.boss;
      var m = UK.MECHANICS[level.mechanic];
      var bossPiece = null;
      if (isBoss) {
        for (var p = 0; p < level.pieces.length; p += 1) {
          if (level.pieces[p].kind === 'B') bossPiece = level.pieces[p];
        }
      }
      rows += '<button class="level-row' + (isBoss ? ' boss' : '') + (rec.cleared ? ' cleared' : '') + (unlocked ? '' : ' locked') + '" data-level="' + level.id + '" type="button">';
      rows += '<span class="level-num">' + (isBoss ? 'B' : String(n).padStart(2, '0')) + '</span>';
      rows += '<span class="level-main"><b>' + level.name + '</b><span class="level-meta">';
      rows += '<span class="tag ' + (isBoss ? 'red' : '') + '">' + m.short + '</span>';
      rows += '<span>最优 ' + level.optimal + '</span>';
      if (level.moveLimit !== null) rows += '<span class="dot"></span><span>限步 ' + level.moveLimit + '</span>';
      if (isBoss && bossPiece) rows += '<span class="dot"></span><span>' + UK.pieceName(bossPiece.sprite) + '</span>';
      rows += '</span></span>';
      if (unlocked) rows += '<span class="level-stars">' + starsHtml(rec.stars) + '</span>';
      else rows += '<span class="row-lock">未解锁</span>';
      rows += '</button>';
    }
    $('level-list').innerHTML = rows;
    updateWallet();

    if (!boon && !state.boonPrompted[chapterId]) {
      state.boonPrompted[chapterId] = true;
      setTimeout(function () { openBoon(chapterId); }, 260);
    }
  }

  /* ---------- Modal helpers ---------- */
  function openModal(opts) {
    if (state.modalTimer) {
      clearTimeout(state.modalTimer);
      state.modalTimer = null;
    }
    state.modalOpen = true;
    var title = '';
    if (opts.title) {
      title = '<div class="modal-title"><div><h3>' + opts.title + '</h3>' + (opts.subtitle ? '<p>' + opts.subtitle + '</p>' : '') + '</div>' + (opts.dismissible === false ? '' : '<button class="modal-close" type="button" aria-label="关闭">×</button>') + '</div>';
    }
    modalRoot.innerHTML = '<div class="modal-backdrop"></div>' +
      '<div class="modal-panel' + (opts.center ? ' center' : '') + '">' +
      (opts.center ? '' : '<div class="modal-grabber"></div>') +
      title + opts.body + '</div>';
    var panel = modalRoot.querySelector('.modal-panel');
    var backdrop = modalRoot.querySelector('.modal-backdrop');
    var closeBtn = modalRoot.querySelector('.modal-close');
    modalRoot.classList.add('open');
    if (closeBtn) closeBtn.addEventListener('click', function () { closeModal(); });
    if (backdrop && opts.dismissible !== false) backdrop.addEventListener('click', function () { closeModal(); });
    if (opts.onMount) opts.onMount(panel);
    return panel;
  }

  function closeModal(instant) {
    if (!state.modalOpen) return;
    state.modalOpen = false;
    modalRoot.classList.remove('open');
    if (instant) {
      modalRoot.innerHTML = '';
      return;
    }
    if (state.modalTimer) clearTimeout(state.modalTimer);
    state.modalTimer = setTimeout(function () {
      modalRoot.innerHTML = '';
      state.modalTimer = null;
    }, 240);
  }

  function openConfirm(title, text, onYes, onNo) {
    openModal({
      title: title,
      subtitle: text,
      center: true,
      body: '<div class="modal-actions"><button class="secondary-btn" id="confirm-no" type="button">取消</button><button class="primary-btn gold" id="confirm-yes" type="button">确认</button></div>',
      onMount: function (panel) {
        panel.querySelector('#confirm-no').addEventListener('click', function () {
          closeModal();
          if (onNo) onNo();
        });
        panel.querySelector('#confirm-yes').addEventListener('click', function () {
          closeModal();
          if (onYes) onYes();
        });
      }
    });
  }

  /* ---------- Boons ---------- */
  function openBoon(chapterId) {
    var eff = UK.Save.effectTotals(chapterId, null);
    var count = Math.min(6, 3 + (eff.blessingPlus || 0));
    var choices = shuffled(UK.BOONS, chapterId * 977 + 41).slice(0, count);
    var cards = '';
    for (var i = 0; i < choices.length; i += 1) {
      var b = choices[i];
      cards += '<button class="boon-card" data-boon="' + b.id + '" type="button"><span class="boon-glyph">' + b.glyph + '</span><span class="boon-copy"><b>' + b.name + '</b><p>' + b.desc + '</p></span><span class="tag gold">选择</span></button>';
    }
    openModal({
      title: '第 ' + chapterId + ' 章 · 光之祝福',
      subtitle: '选择一项祝福，本章所有关卡生效',
      body: '<div class="boon-grid">' + cards + '</div><p class="modal-note" style="margin-top:12px">已拥有的宝物会叠加生效；BOSS 关首通还可三选一宝物。</p>',
      dismissible: true,
      onMount: function (panel) {
        var buttons = panel.querySelectorAll('[data-boon]');
        for (var i = 0; i < buttons.length; i += 1) {
          buttons[i].addEventListener('click', function () {
            var id = this.dataset.boon;
            UK.Save.setBlessing(chapterId, id);
            UK.Audio.play('gate');
            closeModal();
            renderLevels(chapterId);
            toast('已获得祝福：' + UK.boonById(id).name);
          });
        }
      }
    });
  }

  /* ---------- Level intro & game start ---------- */
  function openLevelIntro(levelId) {
    var level = levelById(levelId);
    if (!level) return;
    if (!UK.Save.levelUnlocked(level.id)) {
      toast(UK.Save.chapterUnlocked(level.chapter) ? '请先通关上一关' : '请先通关上一章');
      return;
    }
    var rec = UK.Save.recordFor(level.id);
    var boonId = UK.Save.blessingFor(level.chapter);
    var boon = boonId ? UK.boonById(boonId) : null;
    var eff = UK.Save.effectTotals(level.chapter, boonId);
    var hero = activeHero();
    var limit = limitFor(level, eff);
    var two = twoFor(level, eff);
    var recommended = UK.heroById(level.hero.sprite);
    var bossPiece = null;
    if (level.boss) {
      for (var i = 0; i < level.pieces.length; i += 1) {
        if (level.pieces[i].kind === 'B') bossPiece = level.pieces[i];
      }
    }
    var bonuses = [];
    if (boon) bonuses.push('<span class="tag gold">祝福 · ' + boon.name + '</span>');
    if (eff.allMoves) bonuses.push('<span class="tag">全关 +' + eff.allMoves + ' 步</span>');
    if ((level.mechanic === 'limited' || level.boss) && eff.limitedMoves) bonuses.push('<span class="tag">限步 +' + eff.limitedMoves + '</span>');
    if (level.boss && eff.bossMoves) bonuses.push('<span class="tag red">BOSS +' + eff.bossMoves + ' 步</span>');
    if ((level.mechanic === 'rescue' || level.mechanic === 'dual') && eff.rescueMoves) bonuses.push('<span class="tag green">救援 +' + eff.rescueMoves + ' 步</span>');
    if (level.mechanic === 'collect' && eff.collectMoves) bonuses.push('<span class="tag green">收集 +' + eff.collectMoves + ' 步</span>');
    if (eff.skillCharges) bonuses.push('<span class="tag">技能 +' + eff.skillCharges + ' 次</span>');
    if (eff.startHint) bonuses.push('<span class="tag">开局预知 ' + eff.startHint + ' 步</span>');
    if (eff.rescueMoves === undefined) { /* noop */ }

    var body = '<div class="intro-hero"><img src="' + UK.assetHero(hero.id, 'idle') + '" alt=""><div class="intro-main"><b>' + hero.name + '</b><p>你的英雄 · ' + hero.skill.name + '</p><span class="tag gold">技能 ' + hero.skill.glyph + '</span></div>';
    if (recommended && recommended.id !== hero.id) {
      body += '<div class="intro-main" style="text-align:right"><span class="tag">推荐</span><p>' + recommended.short + '</p></div>';
    }
    body += '</div>';
    if (bossPiece) {
      body += '<div class="intro-hero" style="margin-top:8px"><img src="' + UK.assetMonster(bossPiece.sprite, 'idle') + '" alt=""><div class="intro-main"><b>BOSS · ' + UK.pieceName(bossPiece.sprite) + '</b><p>' + (UK.MONSTERS[bossPiece.sprite] ? UK.MONSTERS[bossPiece.sprite].lore : '挡在光之门前的强敌。') + '</p></div></div>';
    }
    body += '<div class="intro-grid">';
    body += '<div class="intro-stat"><span>机制</span><b>' + UK.MECHANICS[level.mechanic].name + '</b></div>';
    body += '<div class="intro-stat"><span>最优步数</span><b class="gold">' + level.optimal + '</b></div>';
    body += '<div class="intro-stat"><span>步数上限</span><b>' + (limit === null ? '不限步' : limit) + '</b></div>';
    body += '<div class="intro-stat"><span>三星 / 二星</span><b>≤ ' + level.rating.three + ' / ≤ ' + two + '</b></div>';
    body += '</div>';
    body += '<div class="intro-goal">' + UK.MECHANICS[level.mechanic].hint + '。按住棋子滑动即可移动一格，一次单格移动记 1 步。</div>';
    if (bonuses.length) body += '<div class="intro-bonuses">' + bonuses.join('') + '</div>';
    if (rec.best !== null) body += '<p class="modal-note" style="margin-top:10px">最佳纪录：' + rec.best + ' 步 · ' + rec.stars + ' 星</p>';

    openModal({
      title: '第 ' + level.id + ' 关 · ' + level.name,
      subtitle: '第 ' + level.chapter + ' 章 · ' + level.chapterName,
      body: body,
      onMount: function (panel) {
        panel.insertAdjacentHTML('beforeend', '<div class="modal-actions"><button class="secondary-btn" id="intro-cancel" type="button">取消</button><button class="primary-btn" id="intro-start" type="button">开始挑战</button></div>');
        panel.querySelector('#intro-cancel').addEventListener('click', closeModal);
        panel.querySelector('#intro-start').addEventListener('click', function () {
          closeModal();
          startGame(level.id);
        });
      }
    });
  }

  function startGame(levelId) {
    var level = levelById(levelId);
    if (!level) return;
    closeModal(true);
    UK.Game.destroy();
    state.gameLevel = level;
    state.chapter = level.chapter;
    state.winHandled = false;
    state.lastWin = null;
    state.boonPrompted[level.chapter] = true;
    var boonId = UK.Save.blessingFor(level.chapter);
    var boon = boonId ? UK.boonById(boonId) : null;
    var eff = UK.Save.effectTotals(level.chapter, boonId);
    state.runEffects = eff;
    state.runBoon = boon;
    var save = UK.Save.get();
    UK.Save.seenHero(activeHero().id);
    for (var i = 0; i < level.pieces.length; i += 1) UK.Save.seenMonster(level.pieces[i].sprite);
    showScreen('game');
    var screenEl = $('screen-game');
    var chapterCode = (level.chapter < 10 ? '0' : '') + level.chapter;
    if (screenEl) {
      screenEl.dataset.chapter = String(level.chapter);
      screenEl.classList.toggle('boss-level', !!level.boss);
    }
    $('game-chapter').textContent = 'CHAPTER ' + chapterCode + ' · ' + level.chapterName;
    $('game-level').textContent = '第 ' + level.id + ' 关 · ' + level.name;
    if ($('board-sector')) $('board-sector').textContent = chapterCode;
    $('game-status').textContent = UK.MECHANICS[level.mechanic].hint;
    clearHintStrip();
    UK.Game.start(level, {
      hero: activeHero(),
      effects: eff,
      boon: boon,
      tokens: { undo: save.tokens.undo, hint: save.tokens.hint, shield: save.tokens.shield },
      chapterRevive: (eff.chapterRevive || 0) > 0 && !UK.Save.chapterReviveUsed(level.chapter),
      startHint: eff.startHint || 0,
      boardEl: $('board'),
      callbacks: {
        onRender: updateGameHud,
        onMove: function () {
          UK.Audio.play('move');
          clearHintStrip();
        },
        onStar: function () {
          UK.Audio.play('star');
          sparks(10, 'star');
          toast('+1 星光');
        },
        onInvalid: function () {
          UK.Audio.play('invalid');
          shakeBoard();
        },
        onWin: handleWin,
        onLose: handleLose,
        onRevive: function (info) {
          UK.Audio.play('revive');
          flash('rgba(94,230,168,0.35)');
          toast(info.type === 'chapter' ? '光之国护照生效：+5 步继续' : '护盾生效：+5 步继续');
        },
        onSkill: function () {
          UK.Audio.play('skill');
          flash('rgba(123,227,255,0.24)');
        },
        onHint: showHint,
        onToast: toast,
        onUndo: function () { UK.Audio.play('undo'); clearHintStrip(); },
        onSelect: function () { UK.Audio.play('select'); },
        onReset: function () { UK.Audio.play('gate'); clearHintStrip(); },
        consumeToken: function (kind) { return UK.Save.useToken(kind); },
        onChapterRevive: function () {
          if (UK.Save.chapterReviveUsed(level.chapter)) return false;
          UK.Save.markChapterRevive(level.chapter);
          return true;
        }
      }
    });
    updateGameHud(UK.Game.summary());
    if (level.boss) {
      var boss = null;
      for (var b = 0; b < level.pieces.length; b += 1) {
        if (level.pieces[b].kind === 'B') boss = level.pieces[b];
      }
      if (boss) showBossBanner(level, boss);
    }
  }

  function updateGameHud(summary) {
    if (!summary) return;
    $('game-moves').textContent = String(summary.moves);
    $('game-limit').textContent = summary.limit === null ? '不限步' : '剩 ' + summary.movesLeft + ' 步';
    $('game-optimal').textContent = '最优 ' + summary.optimal;
    var capsule = $('game-moves').closest('.move-capsule');
    if (capsule) capsule.classList.toggle('low', summary.limit !== null && summary.movesLeft <= 3 && summary.status === 'playing');
    var ratingStars = $('rating-stars') ? $('rating-stars').children : [];
    for (var r = 0; r < ratingStars.length; r += 1) ratingStars[r].classList.toggle('on', r < summary.rating);
    if ($('rating-text')) $('rating-text').textContent = summary.rating === 3 ? '3★ 可达' : summary.rating === 2 ? '2★ 达标' : '1★ 保底';
    if ($('rating-thresholds')) $('rating-thresholds').textContent = '≤' + summary.three + ' / ≤' + summary.two;
    var chips = [];
    if (summary.mechanic === 'escape' || summary.mechanic === 'boss' || summary.mechanic === 'limited' || summary.starsTotal > 0 || summary.padsTotal > 0) {
      chips.push('<span class="goal-chip ' + (summary.heroAtExit ? 'done' : '') + '">光之门 <b>' + (summary.heroAtExit ? '1/1' : '0/1') + '</b></span>');
    }
    if (summary.starsTotal > 0) {
      chips.push('<span class="goal-chip ' + (summary.starsGot >= summary.starsTotal ? 'done' : '') + '">星光 <b>' + summary.starsGot + '/' + summary.starsTotal + '</b></span>');
    }
    if (summary.padsTotal > 0) {
      chips.push('<span class="goal-chip ' + (summary.padsFilled >= summary.padsTotal ? 'done' : '') + '">救援 <b>' + summary.padsFilled + '/' + summary.padsTotal + '</b></span>');
    }
    if (summary.isBoss) chips.push('<span class="goal-chip warn">BOSS 挡路</span>');
    if (summary.freeMoves > 0) chips.push('<span class="goal-chip done">免费步数 <b>' + summary.freeMoves + '</b></span>');
    if (summary.chapterRevive) chips.push('<span class="goal-chip done">护照复活 <b>1</b></span>');
    $('goal-chips').innerHTML = chips.join('');
    var shieldHtml = '';
    for (var i = 0; i < Math.min(4, summary.shields); i += 1) shieldHtml += '<i>盾</i>';
    $('goal-shields').innerHTML = shieldHtml;

    $('undo-count').textContent = String(summary.undoFree + summary.undoTokens);
    $('hint-count').textContent = String(summary.hintsFree + summary.hintTokens);
    $('btn-undo').disabled = (summary.undoFree + summary.undoTokens) <= 0;
    $('btn-hint').disabled = (summary.hintsFree + summary.hintTokens) <= 0;
    $('skill-glyph').textContent = summary.skill.glyph;
    $('skill-name').textContent = summary.skill.name;
    $('skill-count').textContent = String(summary.skillCharges);
    $('btn-skill').disabled = summary.skillCharges <= 0;
    $('btn-skill').classList.toggle('active', summary.mode === 'remove' || summary.mode === 'gravity' || summary.mode === 'gravityPlace');
    if (summary.mode === 'remove') $('game-status').textContent = '选择要移除的 1×1 障碍';
    else if (summary.mode === 'gravity') $('game-status').textContent = '选择要牵引的 1×1 棋子';
    else if (summary.mode === 'gravityPlace') $('game-status').textContent = '选择一个空格放置棋子';
    else if (summary.freeMoves > 0) $('game-status').textContent = '闪电步生效中：剩余 ' + summary.freeMoves + ' 步不计数';
    else $('game-status').textContent = UK.MECHANICS[summary.mechanic].hint;
  }

  function clearHintStrip() {
    if (state.hintTimer) {
      clearTimeout(state.hintTimer);
      state.hintTimer = null;
    }
    var strip = $('hint-strip');
    if (strip) strip.innerHTML = '';
    if (UK.Game && UK.Game.clearHint) UK.Game.clearHint();
  }

  function showHint(batch) {
    if (!batch || !batch.desc || !batch.desc.length) return;
    clearHintStrip();
    var html = '';
    for (var i = 0; i < batch.desc.length && i < 8; i += 1) {
      html += '<span class="hint-chip' + (i === 0 ? ' active' : '') + '"><b>' + (i + 1) + '</b>' + batch.desc[i].text + '</span>';
    }
    if (batch.desc.length > 8) html += '<span class="hint-chip">+' + (batch.desc.length - 8) + '</span>';
    html += '<button class="hint-chip" data-clear="1" type="button">收起 ×</button>';
    var strip = $('hint-strip');
    strip.innerHTML = html;
    var clear = strip.querySelector('[data-clear]');
    if (clear) clear.addEventListener('click', function () { clearHintStrip(); });
    UK.Game.highlightHint(batch);
    state.hintTimer = setTimeout(function () { clearHintStrip(); }, 6000);
  }

  /* ---------- Win / lose ---------- */
  function calculateCoins(level, stars, eff, firstClear, chapterFirst) {
    var base = 20 + level.chapter * 5 + stars * 8;
    if (level.boss) base *= 2;
    if (!firstClear) base = Math.max(6, Math.round(base * 0.35));
    var mul = (eff.coinMul || 0) + (level.boss ? (eff.bossCoinMul || 0) : 0);
    var total = Math.round(base * (1 + mul));
    total += (eff.starCoins || 0) * stars;
    if (stars === 3) total += eff.threeStarCoins || 0;
    total += eff.winCoins || 0;
    if (chapterFirst) total += eff.chapterFirstCoins || 0;
    return total;
  }

  function handleWin(result) {
    if (state.winHandled) return;
    state.winHandled = true;
    var level = state.gameLevel;
    if (!level) return;
    var before = UK.Save.recordFor(level.id);
    var chapterWasCleared = UK.Save.chapterCleared(level.chapter);
    var firstClear = !before.cleared;
    var chapterFirst = level.boss && !chapterWasCleared;
    var coins = calculateCoins(level, result.stars, state.runEffects || {}, firstClear, chapterFirst);
    UK.Save.recordClear(level, result.stars, result.moves);
    UK.Save.addCoins(coins);
    state.lastWin = { level: level, result: result, coins: coins, firstClear: firstClear, chapterFirst: chapterFirst };
    UK.Audio.play(level.boss ? 'boss-win' : 'win');
    if (!reducedMotion()) {
      flash('rgba(255,255,255,0.52)');
      beam();
      sparks(26, 'win');
      coinBurst(10);
    }
    updateWallet();
    setTimeout(function () {
      if (state.screen !== 'game') return;
      openWinModal(state.lastWin);
    }, 700);
  }

  function openWinModal(win) {
    if (!win) return;
    var level = win.level;
    var result = win.result;
    var hero = activeHero();
    var bossPiece = null;
    if (level.boss) {
      for (var i = 0; i < level.pieces.length; i += 1) {
        if (level.pieces[i].kind === 'B') bossPiece = level.pieces[i];
      }
    }
    var next = nextLevelAfter(level);
    var rewardAvailable = level.boss && !UK.Save.bossRewardTaken(level.chapter) && unownedTreasures().length > 0;
    var rec = UK.Save.recordFor(level.id);
    var body = '<div class="win-screen"><div class="win-rays"></div>';
    body += '<div class="win-emblem"><b>' + (level.boss ? '破' : '光') + '</b></div>';
    body += '<div class="win-kicker">' + (level.boss ? 'BOSS BREAK' : 'LEVEL CLEAR') + '</div>';
    body += '<h2>' + (level.boss ? 'BOSS 击破' : '关卡完成') + '</h2>';
    body += '<p class="win-sub">第 ' + level.id + ' 关 · ' + level.name + ' · ' + (win.firstClear ? '首次通关' : '再次挑战') + '</p>';
    body += '<div class="win-stars">' + starsHtml(result.stars) + '</div>';
    body += '<div class="win-hero-line"><img src="' + UK.assetHero(hero.id, 'victory') + '" alt="">';
    if (bossPiece) body += '<img class="boss-hurt" src="' + UK.assetMonster(bossPiece.sprite, 'hurt') + '" alt="">';
    body += '</div>';
    body += '<div class="win-stats"><div><b>' + result.moves + '</b><span>计步步数</span></div><div><b>' + result.optimal + '</b><span>最优步数</span></div><div><b>' + (result.limit === null ? '∞' : result.limit) + '</b><span>步数上限</span></div></div>';
    body += '<div class="win-reward"><i></i>+' + win.coins + ' 金币<small>' + (win.firstClear ? '首通奖励' : '重复挑战奖励') + '</small></div>';
    if (win.chapterFirst && level.chapter < 10) body += '<p class="modal-note" style="color:var(--gold);margin-bottom:8px">第 ' + (level.chapter + 1) + ' 章已解锁</p>';
    if (rewardAvailable) body += '<p class="modal-note" style="color:var(--cyan);margin-bottom:8px">BOSS 宝藏三选一待领取</p>';
    body += '</div>';
    var primary = rewardAvailable ? '选择 BOSS 宝藏' : (next ? '下一关' : '返回章节');
    var actions = '<div class="modal-actions"><button class="secondary-btn" id="win-back" type="button">返回章节</button><button class="primary-btn" id="win-primary" type="button">' + primary + '</button></div>';
    body += actions;
    body += '<p class="modal-note" style="text-align:center;margin-top:9px"><button class="mini-btn" id="win-replay" type="button">重玩本关</button></p>';
    openModal({
      title: '',
      body: body,
      dismissible: false,
      onMount: function (panel) {
        panel.querySelector('#win-replay').addEventListener('click', function () {
          closeModal();
          startGame(level.id);
        });
        panel.querySelector('#win-back').addEventListener('click', function () {
          closeModal();
          goLevels(level.chapter);
        });
        panel.querySelector('#win-primary').addEventListener('click', function () {
          closeModal();
          if (rewardAvailable) {
            openBossReward(level.chapter, win.chapterFirst);
          } else if (next) {
            openLevelIntro(next.id);
          } else if (win.chapterFirst && level.chapter < 10) {
            openChapterUnlock(level.chapter + 1, level.chapter);
          } else {
            goLevels(level.chapter);
          }
        });
        if (win.chapterFirst && level.chapter >= 10) {
          toast('光之回廊已全部通关');
        }
      }
    });
  }

  function nextLevelAfter(level) {
    if (level.id >= 100) return null;
    var next = levelById(level.id + 1);
    if (next && UK.Save.levelUnlocked(next.id)) return next;
    return null;
  }

  function handleLose(result) {
    var level = state.gameLevel;
    if (!level) return;
    UK.Audio.play('fail');
    shakeBoard();
    setTimeout(function () {
      if (state.screen !== 'game') return;
      openFailModal(result);
    }, 520);
  }

  function openFailModal(result) {
    var level = state.gameLevel;
    if (!level) return;
    var body = '<div class="fail-screen"><div class="fail-emblem">!</div>';
    body += '<div class="win-kicker" style="color:var(--red)">ENERGY DEPLETED</div>';
    body += '<h2>光能耗尽</h2>';
    body += '<p class="fail-sub">步数已用尽，再试一次。</p>';
    body += '<div class="fail-stats"><div><b>' + result.moves + '</b><span>已用步数</span></div><div><b>' + result.limit + '</b><span>步数上限</span></div><div><b>' + result.optimal + '</b><span>最优步数</span></div></div>';
    body += '<div class="modal-actions"><button class="secondary-btn" id="fail-back" type="button">返回章节</button><button class="primary-btn gold" id="fail-retry" type="button">再试一次</button></div></div>';
    openModal({
      title: '',
      body: body,
      dismissible: false,
      onMount: function (panel) {
        panel.querySelector('#fail-retry').addEventListener('click', function () {
          closeModal();
          startGame(level.id);
        });
        panel.querySelector('#fail-back').addEventListener('click', function () {
          closeModal();
          goLevels(level.chapter);
        });
      }
    });
  }

  /* ---------- Pause / reset ---------- */
  function openPause() {
    if (state.screen !== 'game' || state.modalOpen) return;
    var s = UK.Save.get();
    var body = '<div class="settings-row"><div><b>音效</b><span>移动、星光、胜利提示音</span></div><button class="switch ' + (s.settings.sfx ? 'on' : '') + '" id="pause-sfx" type="button" aria-label="音效开关"></button></div>';
    body += '<div class="settings-row"><div><b>减少动效</b><span>关闭粒子与光线动画</span></div><button class="switch ' + (s.settings.reducedMotion ? 'on' : '') + '" id="pause-motion" type="button" aria-label="减少动效开关"></button></div>';
    body += '<div class="modal-actions"><button class="secondary-btn" id="pause-quit" type="button">退出本关</button><button class="primary-btn" id="pause-resume" type="button">继续挑战</button></div>';
    body += '<p class="modal-note" style="text-align:center;margin-top:10px">按住棋子向可移动方向滑动，可直接移动一格；点选棋子后用方向盘精确移动。</p>';
    body += '<p class="modal-note" style="text-align:center;margin-top:6px"><button class="mini-btn" id="pause-restart" type="button">重新开始</button></p>';
    openModal({
      title: '暂停',
      subtitle: '第 ' + state.gameLevel.id + ' 关 · ' + state.gameLevel.name,
      body: body,
      onMount: function (panel) {
        panel.querySelector('#pause-resume').addEventListener('click', closeModal);
        panel.querySelector('#pause-restart').addEventListener('click', function () {
          closeModal();
          startGame(state.gameLevel.id);
        });
        panel.querySelector('#pause-quit').addEventListener('click', function () {
          openConfirm('退出本关？', '当前走步进度将丢失，已消耗的道具不会返还。', function () {
            goLevels(state.gameLevel.chapter);
          });
        });
        panel.querySelector('#pause-sfx').addEventListener('click', function () {
          s.settings.sfx = !s.settings.sfx;
          UK.Save.persist();
          applySettings();
          this.classList.toggle('on', s.settings.sfx);
          UK.Audio.play('ui');
        });
        panel.querySelector('#pause-motion').addEventListener('click', function () {
          s.settings.reducedMotion = !s.settings.reducedMotion;
          UK.Save.persist();
          applySettings();
          this.classList.toggle('on', s.settings.reducedMotion);
        });
      }
    });
  }

  function openResetConfirm() {
    openConfirm('重置本关？', '步数、星光与技能次数将回到起点。', function () {
      UK.Game.reset();
      toast('本关已重置');
    });
  }

  function goLevels(chapterId) {
    closeModal(true);
    UK.Game.destroy();
    state.chapter = chapterId || state.chapter;
    showScreen('levels');
  }

  /* ---------- Boss banner ---------- */
  function showBossBanner(level, boss) {
    UK.Audio.play('boss');
    var el = document.createElement('div');
    el.className = 'boss-banner';
    el.innerHTML = '<img src="' + UK.assetMonster(boss.sprite, 'attack') + '" alt=""><div><span>BOSS ENCOUNTER</span><b>' + UK.pieceName(boss.sprite) + '</b><p>' + (UK.MONSTERS[boss.sprite] ? UK.MONSTERS[boss.sprite].lore : '强敌挡住了光之门。') + '</p></div>';
    document.getElementById('app').appendChild(el);
    requestAnimationFrame(function () { el.classList.add('show'); });
    setTimeout(function () {
      el.classList.remove('show');
      setTimeout(function () { el.remove(); }, 320);
    }, 2100);
  }

  /* ---------- Shop ---------- */
  function openShop() {
    var chapters = DATA.chapters.filter(function (c) { return UK.Save.chapterUnlocked(c.id); });
    var highest = chapters.length ? chapters[chapters.length - 1].id : 1;
    if (!state.shopChapter || state.shopChapter > highest) state.shopChapter = highest;
    var body = '<div class="shop-top"><div class="shop-chips" id="shop-chapters"></div><span class="chip coin-chip"><i></i><b id="shop-coins">0</b></span></div><div id="shop-body"></div>';
    openModal({
      title: '星际商店',
      subtitle: '宝物永久生效 · 补给品可重复购买',
      body: body,
      onMount: function (panel) {
        var chips = panel.querySelector('#shop-chapters');
        var chipHtml = '';
        for (var i = 0; i < chapters.length; i += 1) {
          chipHtml += '<button class="shop-chip' + (chapters[i].id === state.shopChapter ? ' active' : '') + '" data-shop-chapter="' + chapters[i].id + '" type="button">第 ' + chapters[i].id + ' 章</button>';
        }
        chips.innerHTML = chipHtml;
        chips.addEventListener('click', function (e) {
          var btn = e.target.closest('[data-shop-chapter]');
          if (!btn) return;
          state.shopChapter = Number(btn.dataset.shopChapter);
          var all = chips.querySelectorAll('[data-shop-chapter]');
          for (var j = 0; j < all.length; j += 1) all[j].classList.toggle('active', Number(all[j].dataset.shopChapter) === state.shopChapter);
          renderShopBody(panel);
        });
        renderShopBody(panel);
      }
    });
  }

  function renderShopBody(panel) {
    var chapterId = state.shopChapter;
    var stock = UK.Save.ensureShopStock(chapterId);
    var body = panel.querySelector('#shop-body');
    var coins = panel.querySelector('#shop-coins');
    coins.textContent = UK.formatNumber(UK.Save.get().coins);
    var html = '<div class="modal-section-label">宝物 · 第 ' + chapterId + ' 章库存</div><div class="shop-list">';
    var sold = 0;
    for (var i = 0; i < stock.treasures.length; i += 1) {
      var t = UK.treasureById(stock.treasures[i]);
      if (!t) continue;
      var owned = UK.Save.ownsTreasure(t.id) || stock.bought[t.id];
      if (owned) sold += 1;
      var price = UK.Save.treasurePrice(t);
      html += '<div class="shop-card' + (owned ? ' owned' : '') + '"><span class="shop-glyph">' + t.glyph + '</span><span class="shop-copy"><b>' + t.name + '</b><p>' + t.desc + '</p></span><button class="shop-buy" data-buy-treasure="' + t.id + '" type="button" ' + (owned ? 'disabled' : '') + '>' + (owned ? '已拥有' : price + '<small>金币</small>') + '</button></div>';
    }
    if (!stock.treasures.length) html += '<p class="modal-note">本期宝物已全部售罄，等待下一次章节刷新。</p>';
    html += '</div><div class="modal-section-label">补给</div><div class="shop-list">';
    for (var c = 0; c < UK.Save.CONSUMABLES.length; c += 1) {
      var item = UK.Save.CONSUMABLES[c];
      var count = UK.Save.get().tokens[item.token] || 0;
      var cp = UK.Save.consumablePrice(item);
      html += '<div class="shop-card"><span class="shop-glyph">' + item.glyph + '</span><span class="shop-copy"><b>' + item.name + '</b><p>' + item.desc + ' 当前 ' + count + ' 个。</p></span><button class="shop-buy" data-buy-consumable="' + item.id + '" type="button">' + cp + '<small>金币</small></button></div>';
    }
    html += '</div><p class="modal-note" style="margin-top:10px">' + (UK.Save.shopDiscount() ? '次元口袋生效：商店价格 -15%。' : '已拥有的宝物不会重复出售；每章库存独立。') + '</p>';
    body.innerHTML = html;
    var buyT = body.querySelectorAll('[data-buy-treasure]');
    for (var b = 0; b < buyT.length; b += 1) {
      buyT[b].addEventListener('click', function () {
        var id = this.dataset.buyTreasure;
        var res = UK.Save.buyShopTreasure(state.shopChapter, id);
        if (!res.ok) { toast(res.reason); UK.Audio.play('invalid'); return; }
        UK.Audio.play('coin');
        toast('已获得 ' + res.treasure.name);
        updateWallet();
        renderShopBody(panel);
      });
    }
    var buyC = body.querySelectorAll('[data-buy-consumable]');
    for (var d = 0; d < buyC.length; d += 1) {
      buyC[d].addEventListener('click', function () {
        var res = UK.Save.buyConsumable(this.dataset.buyConsumable);
        if (!res.ok) { toast(res.reason); UK.Audio.play('invalid'); return; }
        UK.Audio.play('coin');
        toast('已获得 ' + res.item.name);
        updateWallet();
        renderShopBody(panel);
      });
    }
  }

  /* ---------- Boss treasure reward ---------- */
  function openBossReward(chapterId, chapterFirst) {
    if (UK.Save.bossRewardTaken(chapterId)) {
      if (chapterFirst && chapterId < 10) openChapterUnlock(chapterId + 1, chapterId);
      else goLevels(chapterId);
      return;
    }
    var unowned = unownedTreasures();
    if (!unowned.length) {
      UK.Save.markBossReward(chapterId);
      toast('宝物已全部收集');
      if (chapterFirst && chapterId < 10) openChapterUnlock(chapterId + 1, chapterId);
      else goLevels(chapterId);
      return;
    }
    var choices = shuffled(unowned, chapterId * 2017 + 73).slice(0, 3);
    var cards = '';
    for (var i = 0; i < choices.length; i += 1) {
      var t = choices[i];
      cards += '<button class="reward-card" data-reward="' + t.id + '" type="button"><span class="reward-glyph">' + t.glyph + '</span><span class="reward-copy"><b>' + t.name + '</b><p>' + t.desc + '</p></span><span class="tag gold">免费</span></button>';
    }
    openModal({
      title: 'BOSS 宝藏 · 三选一',
      subtitle: '第 ' + chapterId + ' 章首通奖励，选择一件永久宝物',
      body: '<div class="reward-grid">' + cards + '</div><p class="modal-note" style="margin-top:12px">宝物会立即生效，并可在图鉴中查看。</p>',
      dismissible: true,
      onMount: function (panel) {
        var buttons = panel.querySelectorAll('[data-reward]');
        for (var j = 0; j < buttons.length; j += 1) {
          buttons[j].addEventListener('click', function () {
            var id = this.dataset.reward;
            var t = UK.treasureById(id);
            UK.Save.addTreasure(id);
            UK.Save.markBossReward(chapterId);
            UK.Audio.play('gate');
            toast('已获得 ' + t.name);
            closeModal();
            if (chapterFirst && chapterId < 10) openChapterUnlock(chapterId + 1, chapterId);
            else goLevels(chapterId);
          });
        }
      }
    });
  }

  function openChapterUnlock(nextChapter, fromChapter) {
    var ch = chapterById(nextChapter);
    if (!ch) { goLevels(fromChapter); return; }
    var boss = bossOfChapter(nextChapter);
    var body = '<div class="win-screen" style="text-align:left"><div class="win-kicker">NEW CHAPTER</div><h2 style="font-size:24px;letter-spacing:2px;margin-top:4px">第 ' + nextChapter + ' 章解锁</h2><p class="win-sub">' + ch.name + ' · ' + (UK.CHAPTER_TAGLINES[nextChapter] || '') + '</p>';
    if (boss) body += '<div class="win-hero-line" style="justify-content:flex-start"><img src="' + UK.assetMonster(boss.sprite, 'idle') + '" style="height:96px" alt=""><div><span class="tag red">BOSS</span><p class="modal-note" style="margin-top:5px">' + UK.pieceName(boss.sprite) + ' 正在下一章等待。</p></div></div>';
    body += '</div><div class="modal-actions"><button class="secondary-btn" id="unlock-stay" type="button">留在本章</button><button class="primary-btn gold" id="unlock-go" type="button">进入下一章</button></div>';
    openModal({
      title: '',
      body: body,
      dismissible: false,
      onMount: function (panel) {
        panel.querySelector('#unlock-stay').addEventListener('click', function () {
          closeModal();
          goLevels(fromChapter);
        });
        panel.querySelector('#unlock-go').addEventListener('click', function () {
          closeModal();
          state.chapter = nextChapter;
          showScreen('levels');
        });
      }
    });
  }

  /* ---------- Hero picker ---------- */
  function cycleHero(step) {
    var totalStars = UK.Save.totalStars();
    var unlocked = UK.HEROES.filter(function (hero) { return UK.heroUnlocked(hero, totalStars); });
    if (unlocked.length <= 1) {
      UK.Audio.play('invalid');
      toast('收集星光可解锁更多英雄');
      return;
    }
    var current = activeHero();
    var index = 0;
    for (var i = 0; i < unlocked.length; i += 1) {
      if (unlocked[i].id === current.id) index = i;
    }
    var next = unlocked[(index + step + unlocked.length) % unlocked.length];
    UK.Save.get().hero = next.id;
    UK.Save.seenHero(next.id);
    UK.Save.persist();
    UK.Audio.play('gate');
    renderHome();
    toast('已切换为 ' + next.short);
  }

  /* ---------- Codex ---------- */
  function openCodex(tab) {
    state.codexTab = tab || 'heroes';
    var body = '<div class="codex-tabs" id="codex-tabs">' +
      '<button class="codex-tab' + (state.codexTab === 'heroes' ? ' active' : '') + '" data-codex-tab="heroes" type="button">英雄</button>' +
      '<button class="codex-tab' + (state.codexTab === 'monsters' ? ' active' : '') + '" data-codex-tab="monsters" type="button">怪兽</button>' +
      '<button class="codex-tab' + (state.codexTab === 'treasures' ? ' active' : '') + '" data-codex-tab="treasures" type="button">宝物</button>' +
      '<button class="codex-tab' + (state.codexTab === 'stats' ? ' active' : '') + '" data-codex-tab="stats" type="button">记录</button>' +
      '</div><div id="codex-body"></div>';
    openModal({
      title: '光之图鉴',
      subtitle: '英雄 · 怪兽 · 宝物 · 远征记录',
      body: body,
      onMount: function (panel) {
        panel.querySelector('#codex-tabs').addEventListener('click', function (e) {
          var btn = e.target.closest('[data-codex-tab]');
          if (!btn) return;
          state.codexTab = btn.dataset.codexTab;
          var tabs = panel.querySelectorAll('[data-codex-tab]');
          for (var i = 0; i < tabs.length; i += 1) tabs[i].classList.toggle('active', tabs[i].dataset.codexTab === state.codexTab);
          renderCodexBody(panel);
        });
        renderCodexBody(panel);
      }
    });
  }

  function renderCodexBody(panel) {
    var body = panel.querySelector('#codex-body');
    var totalStars = UK.Save.totalStars();
    var html = '';
    if (state.codexTab === 'heroes') {
      var current = activeHero();
      for (var i = 0; i < UK.HEROES.length; i += 1) {
        var hero = UK.HEROES[i];
        var unlocked = UK.heroUnlocked(hero, totalStars);
        var selected = hero.id === current.id;
        html += '<div class="codex-card' + (unlocked ? '' : ' locked') + (selected ? ' selected' : '') + '"><img src="' + UK.assetHero(hero.id, 'thumb') + '" alt="" loading="lazy"><b>' + hero.name + '</b><span>' + (unlocked ? hero.title : '★ ' + hero.unlock + ' 解锁') + '</span><div class="codex-skill">' + hero.skill.name + '：' + hero.skill.desc + '</div>';
        if (unlocked && !selected) html += '<button class="choose" data-codex-hero="' + hero.id + '" type="button">使用</button>';
        else if (selected) html += '<button type="button" disabled>使用中</button>';
        else html += '<button type="button" disabled>未解锁</button>';
        html += '</div>';
      }
      html = '<div class="codex-grid">' + html + '</div>';
    } else if (state.codexTab === 'monsters') {
      var seen = UK.Save.get().seenMonsters;
      for (var key in UK.MONSTERS) {
        if (!Object.prototype.hasOwnProperty.call(UK.MONSTERS, key)) continue;
        var mon = UK.MONSTERS[key];
        var got = !!seen[key];
        html += '<div class="codex-card' + (got ? ' owned' : ' locked') + '"><img src="' + UK.assetMonster(key, 'thumb') + '" alt="" loading="lazy"><b>' + (got ? mon.name : '未遭遇') + '</b><span>' + (got ? '已记录' : '继续探索回廊') + '</span><div class="codex-skill">' + (got ? mon.lore : '?????') + '</div></div>';
      }
      html = '<div class="codex-grid">' + html + '</div>';
    } else if (state.codexTab === 'treasures') {
      var ownedCount = 0;
      for (var t = 0; t < UK.TREASURES.length; t += 1) {
        var tr = UK.TREASURES[t];
        var owned = UK.Save.ownsTreasure(tr.id);
        if (owned) ownedCount += 1;
        html += '<div class="codex-card' + (owned ? ' owned' : ' locked') + '"><div class="shop-glyph" style="width:44px;height:44px;border-radius:13px">' + tr.glyph + '</div><b>' + tr.name + '</b><span>' + (owned ? '已获得' : '未获得') + '</span><div class="codex-skill">' + tr.desc + '</div></div>';
      }
      html = '<p class="modal-note" style="margin-bottom:9px">已收集 ' + ownedCount + ' / ' + UK.TREASURES.length + '</p><div class="codex-grid">' + html + '</div>';
    } else {
      var s = UK.Save.get();
      var playMinutes = Math.round((s.stats.playSeconds || 0) / 60);
      html = '<div class="codex-stats">';
      html += '<div class="codex-stat"><span>通关关卡</span><b>' + UK.Save.clearedCount() + '</b><small>/ 100</small></div>';
      html += '<div class="codex-stat"><span>累计星光</span><b>' + totalStars + '</b><small>/ 300</small></div>';
      html += '<div class="codex-stat"><span>金币</span><b>' + UK.formatNumber(s.coins) + '</b><small>可用</small></div>';
      html += '<div class="codex-stat"><span>宝物</span><b>' + Object.keys(s.treasures).length + '</b><small>/ 20</small></div>';
      html += '<div class="codex-stat"><span>三星关卡</span><b>' + (s.stats.threeStars || 0) + '</b><small>完美通关</small></div>';
      html += '<div class="codex-stat"><span>累计走步</span><b>' + UK.formatNumber(s.stats.moves || 0) + '</b><small>步</small></div>';
      html += '</div>';
      html += '<p class="modal-note" style="margin-top:12px">游戏时长约 ' + playMinutes + ' 分钟 · 当前英雄 ' + activeHero().name + '。</p>';
      html += '<p class="modal-note" style="margin-top:6px">提示：重复挑战已通关关卡可获得金币，但首通奖励更丰厚。</p>';
    }
    body.innerHTML = html;
    var heroButtons = body.querySelectorAll('[data-codex-hero]');
    for (var h = 0; h < heroButtons.length; h += 1) {
      heroButtons[h].addEventListener('click', function () {
        var id = this.dataset.codexHero;
        UK.Save.get().hero = id;
        UK.Save.seenHero(id);
        UK.Save.persist();
        UK.Audio.play('gate');
        renderCodexBody(panel);
        renderHome();
        toast('已切换为 ' + UK.heroById(id).short);
      });
    }
  }

  /* ---------- Settings ---------- */
  function openSettings() {
    var s = UK.Save.get();
    var body = '<div class="settings-row"><div><b>音效</b><span>合成音效，无外部音频文件</span></div><button class="switch ' + (s.settings.sfx ? 'on' : '') + '" id="set-sfx" type="button"></button></div>';
    body += '<div class="settings-row"><div><b>减少动效</b><span>关闭光线、粒子与震屏</span></div><button class="switch ' + (s.settings.reducedMotion ? 'on' : '') + '" id="set-motion" type="button"></button></div>';
    body += '<div class="settings-row"><div><b>键盘提示</b><span>桌面端显示方向键说明</span></div><button class="switch ' + (s.settings.keyboardHints ? 'on' : '') + '" id="set-keys" type="button"></button></div>';
    body += '<p class="modal-note" style="margin-top:12px">存档保存在本机浏览器 localStorage，不会上传。清除浏览器数据会丢失进度。</p>';
    body += '<button class="danger-btn" id="set-reset" type="button">重置全部进度</button>';
    body += '<p class="modal-note" style="text-align:center;margin-top:10px">奥特曼·光之回廊 · 100 关 · 数据版本 ' + (DATA.version || '1') + '</p>';
    openModal({
      title: '设置',
      body: body,
      onMount: function (panel) {
        panel.querySelector('#set-sfx').addEventListener('click', function () {
          s.settings.sfx = !s.settings.sfx;
          UK.Save.persist();
          applySettings();
          this.classList.toggle('on', s.settings.sfx);
          UK.Audio.play('ui');
        });
        panel.querySelector('#set-motion').addEventListener('click', function () {
          s.settings.reducedMotion = !s.settings.reducedMotion;
          UK.Save.persist();
          applySettings();
          this.classList.toggle('on', s.settings.reducedMotion);
        });
        panel.querySelector('#set-keys').addEventListener('click', function () {
          s.settings.keyboardHints = !s.settings.keyboardHints;
          UK.Save.persist();
          applySettings();
          this.classList.toggle('on', s.settings.keyboardHints);
        });
        panel.querySelector('#set-reset').addEventListener('click', function () {
          openConfirm('重置全部进度？', '所有关卡、星光、金币和宝物都会清空，无法恢复。', function () {
            UK.Save.reset();
            UK.Game.destroy();
            applySettings();
            state.boonPrompted = {};
            state.chapter = 1;
            showScreen('home');
            toast('进度已重置');
          }, function () { openSettings(); });
        });
      }
    });
  }

  function applySettings() {
    var s = UK.Save.get();
    UK.Audio.setMuted(!s.settings.sfx);
    document.documentElement.classList.toggle('reduce-motion', !!s.settings.reducedMotion);
    document.documentElement.classList.toggle('show-keyboard', !!s.settings.keyboardHints);
  }

  /* ---------- FX ---------- */
  function flash(color) {
    if (reducedMotion()) return;
    var el = document.createElement('div');
    el.className = 'flash';
    if (color) el.style.background = 'radial-gradient(circle, ' + color + ', transparent 64%)';
    fxLayer.appendChild(el);
    setTimeout(function () { el.remove(); }, 650);
  }

  function beam() {
    if (reducedMotion()) return;
    var el = document.createElement('div');
    el.className = 'beam';
    fxLayer.appendChild(el);
    setTimeout(function () { el.remove(); }, 950);
  }

  function sparks(count, kind) {
    if (reducedMotion()) return;
    var cx = 50;
    var cy = kind === 'star' ? 50 : 46;
    for (var i = 0; i < count; i += 1) {
      var el = document.createElement('i');
      el.className = 'spark';
      el.style.left = cx + '%';
      el.style.top = cy + '%';
      var angle = Math.random() * Math.PI * 2;
      var dist = 40 + Math.random() * 140;
      el.style.setProperty('--dx', Math.cos(angle) * dist + 'px');
      el.style.setProperty('--dy', Math.sin(angle) * dist + 'px');
      if (i % 3 === 0) el.style.background = 'var(--cyan)';
      if (i % 5 === 0) el.style.background = '#fff';
      fxLayer.appendChild(el);
      (function (node) { setTimeout(function () { node.remove(); }, 1000); })(el);
    }
  }

  function coinBurst(count) {
    if (reducedMotion()) return;
    for (var i = 0; i < count; i += 1) {
      var el = document.createElement('i');
      el.className = 'coin-fly';
      el.style.left = (50 + (Math.random() * 36 - 18)) + '%';
      el.style.top = (52 + Math.random() * 16) + '%';
      el.style.animationDelay = (Math.random() * 0.2) + 's';
      fxLayer.appendChild(el);
      (function (node) { setTimeout(function () { node.remove(); }, 1100); })(el);
    }
  }

  function shakeBoard() {
    if (reducedMotion()) return;
    var board = $('board');
    if (!board) return;
    board.style.animation = 'boardShake 0.35s ease';
    setTimeout(function () { board.style.animation = ''; }, 380);
  }

  var toastTimer = null;
  function toast(text) {
    if (!text) return;
    var el = document.createElement('div');
    el.className = 'toast';
    el.textContent = text;
    toastRoot.appendChild(el);
    while (toastRoot.children.length > 2) toastRoot.firstElementChild.remove();
    setTimeout(function () {
      el.classList.add('out');
      setTimeout(function () { el.remove(); }, 260);
    }, 2100);
    if (toastTimer) clearTimeout(toastTimer);
  }

  /* ---------- Bind ---------- */
  function bind() {
    var navs = document.querySelectorAll('[data-nav]');
    for (var i = 0; i < navs.length; i += 1) {
      navs[i].addEventListener('click', function () {
        var nav = this.dataset.nav;
        UK.Audio.play('ui');
        if (nav === 'chapters') showScreen('chapters');
        else if (nav === 'shop') openShop();
        else if (nav === 'codex') openCodex('heroes');
      });
    }
    var backs = document.querySelectorAll('[data-back]');
    for (var b = 0; b < backs.length; b += 1) {
      backs[b].addEventListener('click', function () {
        UK.Audio.play('ui');
        showScreen(this.dataset.back);
      });
    }
    $('btn-continue').addEventListener('click', function () {
      UK.Audio.play('ui');
      openLevelIntro(UK.Save.nextLevel().id);
    });
    $('btn-hero-prev').addEventListener('click', function () { cycleHero(-1); });
    $('btn-hero-next').addEventListener('click', function () { cycleHero(1); });
    $('btn-settings').addEventListener('click', function () {
      UK.Audio.play('ui');
      openSettings();
    });
    $('chapter-list').addEventListener('click', function (e) {
      var card = e.target.closest('[data-chapter]');
      if (!card) return;
      var id = Number(card.dataset.chapter);
      if (!UK.Save.chapterUnlocked(id)) { toast('请先通关上一章'); UK.Audio.play('invalid'); return; }
      UK.Audio.play('ui');
      state.chapter = id;
      showScreen('levels');
    });
    $('level-list').addEventListener('click', function (e) {
      var row = e.target.closest('[data-level]');
      if (!row) return;
      var id = Number(row.dataset.level);
      if (!UK.Save.levelUnlocked(id)) { toast('请先通关上一关'); UK.Audio.play('invalid'); return; }
      UK.Audio.play('ui');
      openLevelIntro(id);
    });
    $('chapter-boon').addEventListener('click', function (e) {
      if (!e.target.closest('#btn-choose-boon')) return;
      UK.Audio.play('ui');
      openBoon(state.chapter);
    });
    $('btn-pause').addEventListener('click', openPause);
    $('btn-undo').addEventListener('click', function () { UK.Game.useUndo(false); });
    $('btn-hint').addEventListener('click', function () { UK.Game.useHint(); });
    var resetBtn = $('btn-reset');
    if (resetBtn) resetBtn.addEventListener('click', openResetConfirm);
    $('btn-skill').addEventListener('click', function () { UK.Game.useSkill(); });
    var dpad = document.querySelectorAll('[data-dir]');
    for (var d = 0; d < dpad.length; d += 1) {
      dpad[d].addEventListener('click', function () {
        UK.Audio.play('tap');
        UK.Game.dirMove(this.dataset.dir);
      });
    }
    document.addEventListener('keydown', function (e) {
      if (state.modalOpen) {
        if (e.key === 'Escape') closeModal();
        return;
      }
      if (state.screen === 'game') {
        var map = { ArrowUp: 'U', ArrowDown: 'D', ArrowLeft: 'L', ArrowRight: 'R', w: 'U', s: 'D', a: 'L', d: 'R' };
        var dir = map[e.key];
        if (dir) { e.preventDefault(); UK.Game.dirMove(dir); return; }
        if (e.key === 'Escape') { e.preventDefault(); openPause(); return; }
        if (e.key === 'z' || e.key === 'Z') { UK.Game.useUndo(false); return; }
        if (e.key === 'h' || e.key === 'H') { UK.Game.useHint(); return; }
        if (e.key === 'r' || e.key === 'R') { openResetConfirm(); return; }
        if (e.key === '1') { UK.Game.useSkill(); return; }
      }
      if (state.screen === 'home' && e.key === 'Enter') {
        openLevelIntro(UK.Save.nextLevel().id);
      }
    });
    window.addEventListener('resize', syncViewport);
    window.addEventListener('orientationchange', syncViewport);
    if (window.visualViewport) window.visualViewport.addEventListener('resize', syncViewport);
  }

  UI.init = function () {
    fxLayer = $('fx-layer');
    toastRoot = $('toast-root');
    modalRoot = $('modal-root');
    screens = {
      loading: $('screen-loading'),
      home: $('screen-home'),
      chapters: $('screen-chapters'),
      levels: $('screen-levels'),
      game: $('screen-game')
    };
    UK.Save.load();
    applySettings();
    syncViewport();
    bind();
    setInterval(function () {
      var s = UK.Save.get();
      s.stats.playSeconds = (s.stats.playSeconds || 0) + 1;
      if (s.stats.playSeconds % 20 === 0) UK.Save.persist();
    }, 1000);
    setTimeout(function () {
      showScreen('home');
    }, 520);
  };

  UI.toast = toast;
  UI.showScreen = showScreen;
  UK.UI = UI;
})();
