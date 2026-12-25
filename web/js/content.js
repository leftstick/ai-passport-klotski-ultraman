/* Static game content: heroes, monsters, relics, boons, copy. */
window.UK = window.UK || {};

(function () {
  var HEROES = [
    {
      id: 'zero', name: '赛罗奥特曼', short: '赛罗', title: '光辉的勇者',
      accent: '#4c9dff', unlock: 0,
      quote: '想赢的话，就跟我来。',
      skill: {
        id: 'undo', name: '时间回溯', glyph: '回',
        desc: '撤销上一步，且不消耗步数。',
        tip: '需要有可撤销的走步。'
      }
    },
    {
      id: 'seven', name: '赛文奥特曼', short: '赛文', title: '银河警备队',
      accent: '#ff8a3d', unlock: 6,
      quote: '冷静观察，答案就在棋盘上。',
      skill: {
        id: 'hints', name: '精准预知', glyph: '知',
        desc: '获得 3 次最优路线提示。',
        tip: '偏离最优路线时提示会失效。'
      }
    },
    {
      id: 'mebius', name: '梦比优斯奥特曼', short: '梦比优斯', title: '炎之勇者',
      accent: '#f2c14e', unlock: 14,
      quote: '伙伴的光，会变成力量。',
      skill: {
        id: 'surge', name: '燃烧斗志', glyph: '燃',
        desc: '本关步数上限 +3。',
        tip: '不限步关卡只影响二星判定。'
      }
    },
    {
      id: 'tiga-multi', name: '迪迦奥特曼·复合', short: '迪迦', title: '光之继承者',
      accent: '#b07cff', unlock: 24,
      quote: '只要还有光，就还能战斗。',
      skill: {
        id: 'shield', name: '复合护盾', glyph: '盾',
        desc: '获得一次失败护盾：触发时 +5 步继续。',
        tip: '本关内有效。'
      }
    },
    {
      id: 'z', name: '泽塔奥特曼', short: '泽塔', title: '宇宙拳法',
      accent: '#7be3ff', unlock: 36,
      quote: '一鼓作气，冲过去！',
      skill: {
        id: 'freeSteps', name: '闪电步', glyph: '电',
        desc: '接下来 5 步不消耗步数。',
        tip: '免费步数用完后恢复正常计步。'
      }
    },
    {
      id: 'x', name: '艾克斯奥特曼', short: '艾克斯', title: '数据之光',
      accent: '#38d6ff', unlock: 50,
      quote: '解析完成，障碍已锁定。',
      skill: {
        id: 'remove', name: 'X 斩击', glyph: '斩',
        desc: '移除棋盘上一个 1×1 障碍（盟友除外）。',
        tip: '没有可移除的障碍时会浪费技能。'
      }
    },
    {
      id: 'trigger', name: '特利迦奥特曼', short: '特利迦', title: '新时代之光',
      accent: '#c08cff', unlock: 66,
      quote: '抓住未来，创造新的可能。',
      skill: {
        id: 'future', name: '未来视', glyph: '视',
        desc: '显示当前剩余最优路线 5 秒。',
        tip: '偏离最优路线时无法推演。'
      }
    },
    {
      id: 'decker', name: '德凯奥特曼', short: '德凯', title: '明日之光',
      accent: '#5ad1ff', unlock: 84,
      quote: '明日，由我们亲手抓住。',
      skill: {
        id: 'star', name: '双重星光', glyph: '星',
        desc: '立即收集 1 颗星光；没有星光时改为 +3 步。',
        tip: '收集关的强力技能。'
      }
    },
    {
      id: 'blazar', name: '布莱泽奥特曼', short: '布莱泽', title: '野性之光',
      accent: '#6fa8ff', unlock: 104,
      quote: '跟上我的节奏。',
      skill: {
        id: 'gravity', name: '引力解放', glyph: '引',
        desc: '将一个 1×1 棋子移动到任意空格。',
        tip: '不能移动盟友，也不能移动到被占据的格子。'
      }
    },
    {
      id: 'ultimate-zero', name: '究极赛罗', short: '究极赛罗', title: '穿越时空',
      accent: '#ffd166', unlock: 128,
      quote: '光之极限，由我突破。',
      skill: {
        id: 'ultimate', name: '终极光辉', glyph: '终',
        desc: '本关步数上限 +5，并获得一次失败护盾。',
        tip: '限步关的最强保险。'
      }
    }
  ];

  var ALLIES = {
    zoffy: '佐菲',
    taro: '泰罗'
  };

  var MONSTERS = {
    baltan: { name: '巴尔坦星人', accent: '#8bd450', lore: '宇宙忍者，擅长分身与冷冻光线。' },
    belial: { name: '贝利亚', accent: '#ff3b6b', lore: '堕落的邪恶巨人，光之回廊的最终威胁。' },
    bemular: { name: '百慕拉', accent: '#6fa8ff', lore: '宇宙恐龙，最初袭来的蓝色威胁。' },
    blackking: { name: '黑王', accent: '#b07cff', lore: '暗黑宇宙大皇帝麾下的重装怪兽。' },
    eleking: { name: '艾雷王', accent: '#7be3ff', lore: '电击怪兽，尾巴能释放高压电流。' },
    golza: { name: '哥尔赞', accent: '#c08cff', lore: '超古代怪兽，擅长光线与地震。' },
    gomora: { name: '哥莫拉', accent: '#ff8a3d', lore: '古代怪兽，怪力与超振动波的代表。' },
    kingjoe: { name: '金古桥', accent: '#ffd166', lore: '宇宙机器人，钢铁之躯难以撼动。' },
    redking: { name: '红王', accent: '#ff6b6b', lore: '蛮力型怪兽，岩石般的拳头。' },
    twintail: { name: '双尾怪', accent: '#5ee6a8', lore: '双鞭尾怪兽，擅长从死角偷袭。' },
    tyrant: { name: '泰兰特', accent: '#ff5c8a', lore: '由多头怪兽合体而成的暴君。' },
    zetton: { name: '杰顿', accent: '#ffb020', lore: '宇宙恐龙，能反射光线的终极兵器。' }
  };

  var TREASURES = [
    { id: 'chrono', name: '光能计时器', glyph: '时', rarity: 1, price: 180, effect: { allMoves: 2 }, desc: '所有关卡步数上限 +2。', lore: '记录每一次光能流动的节拍。' },
    { id: 'compass', name: '星云罗盘', glyph: '罗', rarity: 1, price: 160, effect: { twoStar: 2 }, desc: '二星判定放宽 2 步。', lore: '指针永远朝向最亮的那颗星。' },
    { id: 'signature', name: '奥特签名', glyph: '签', rarity: 1, price: 160, effect: { coinMul: 0.15 }, desc: '金币收益 +15%。', lore: '光之国每位战士的专属签名。' },
    { id: 'rescue-badge', name: '救援徽章', glyph: '救', rarity: 1, price: 170, effect: { rescueMoves: 3 }, desc: '救援关步数上限 +3。', lore: '为守护同伴而生的荣誉。' },
    { id: 'prism', name: '星光棱镜', glyph: '棱', rarity: 1, price: 170, effect: { collectMoves: 3 }, desc: '星光收集关步数上限 +3。', lore: '把散落的星光折回同一条轨迹。' },
    { id: 'bestiary', name: '怪兽图鉴', glyph: '兽', rarity: 2, price: 190, effect: { bossMoves: 4 }, desc: 'BOSS 关步数上限 +4。', lore: '知己知彼，百战不殆。' },
    { id: 'core', name: '能量核心', glyph: '核', rarity: 2, price: 220, effect: { skillCharges: 1 }, desc: '每关英雄技能次数 +1。', lore: '压缩到极致的等离子能量。' },
    { id: 'hourglass', name: '时间沙漏', glyph: '沙', rarity: 2, price: 180, effect: { freeUndo: 1 }, desc: '每关获得 1 次免费回溯。', lore: '沙粒倒流时，错误也可以被抹去。' },
    { id: 'passport', name: '光之国护照', glyph: '护', rarity: 3, price: 240, effect: { chapterRevive: 1 }, desc: '每章首次失败自动复活并 +5 步。', lore: '无论身处哪个宇宙，光都会接你回家。' },
    { id: 'spark', name: '等离子火花', glyph: '火', rarity: 2, price: 200, effect: { threeStarCoins: 30 }, desc: '三星通关额外 +30 金币。', lore: '光之国的能量之源，永不熄灭。' },
    { id: 'map', name: '宇宙地图', glyph: '图', rarity: 2, price: 170, effect: { startHint: 3 }, desc: '每关开局显示前 3 步最优路线。', lore: '星图上的每一条线，都是先人走过的路。' },
    { id: 'cross', name: '银十字徽章', glyph: '十', rarity: 2, price: 180, effect: { chapterFirstCoins: 50 }, desc: '每章首次通关额外 +50 金币。', lore: '银十字军的救援誓言。' },
    { id: 'stardust', name: '星之碎片', glyph: '碎', rarity: 1, price: 160, effect: { starCoins: 3 }, desc: '通关时每颗星额外 +3 金币。', lore: '星光碎裂后，仍然记得天空。' },
    { id: 'belial-shard', name: '贝利亚碎片', glyph: '贝', rarity: 3, price: 220, effect: { bossCoinMul: 0.5 }, desc: 'BOSS 关金币收益 +50%。', lore: '危险的力量，也可以被正确使用。' },
    { id: 'cloak', name: '奥特之王披风', glyph: '披', rarity: 3, price: 260, effect: { blessingPlus: 1 }, desc: '章节祝福多一个选项。', lore: '王者披风拂过，命运多出一条岔路。' },
    { id: 'pocket', name: '次元口袋', glyph: '袋', rarity: 2, price: 180, effect: { shopDiscount: 0.15 }, desc: '商店价格 -15%。', lore: '里面装着整个次元的存货。' },
    { id: 'engine', name: '光能引擎', glyph: '擎', rarity: 2, price: 190, effect: { limitedMoves: 3 }, desc: '限步关卡步数上限 +3。', lore: '把每一束光都转化为推进力。' },
    { id: 'pose', name: '胜利姿势', glyph: '姿', rarity: 1, price: 150, effect: { winCoins: 15 }, desc: '每次通关额外 +15 金币。', lore: '胜利的姿势，也是一种光。' },
    { id: 'bond', name: '兄弟羁绊', glyph: '绊', rarity: 3, price: 300, effect: { skillCharges: 1, allMoves: 1 }, desc: '技能次数 +1，所有关卡步数上限 +1。', lore: '并肩作战时，光会变得更亮。' },
    { id: 'ring', name: '终极光戒', glyph: '戒', rarity: 3, price: 280, effect: { allMoves: 1, twoStar: 1 }, desc: '所有关卡步数上限 +1，二星判定放宽 1 步。', lore: '戴上它的人，将背负整个宇宙的希望。' }
  ];

  var BOONS = [
    { id: 'guard', name: '光之加护', glyph: '护', desc: '本章所有关卡步数上限 +2。', effect: { allMoves: 2 } },
    { id: 'skill', name: '技巧徽章', glyph: '技', desc: '本章二星判定放宽 2 步。', effect: { twoStar: 2 } },
    { id: 'coin', name: '金币祝福', glyph: '金', desc: '本章金币收益 +25%。', effect: { coinMul: 0.25 } },
    { id: 'core', name: '能量祝福', glyph: '能', desc: '本章每关技能次数 +1。', effect: { skillCharges: 1 } },
    { id: 'star', name: '星光祝福', glyph: '星', desc: '本章通关时每颗星额外 +3 金币。', effect: { starCoins: 3 } },
    { id: 'rescue', name: '救援祝福', glyph: '援', desc: '本章救援/收集关步数上限 +2。', effect: { rescueMoves: 2, collectMoves: 2 } }
  ];

  var MECHANICS = {
    escape: { name: '突围', short: '突围', hint: '把英雄送到光之门' },
    rescue: { name: '救援', short: '救援', hint: '英雄抵达光之门，盟友站上救援点' },
    collect: { name: '星光收集', short: '收集', hint: '收集全部星光，再把英雄送到光之门' },
    dual: { name: '双生救援', short: '双救援', hint: '两位盟友分别站上左右救援点' },
    limited: { name: '限步突围', short: '限步', hint: '在步数耗尽前抵达光之门' },
    boss: { name: 'BOSS 决战', short: 'BOSS', hint: '击破挡路的 BOSS，送英雄抵达光之门' }
  };

  var CHAPTER_TAGLINES = {
    1: '光之国的第一道门，从这里开始。',
    2: '警备队的号角响起，去把同伴带回来。',
    3: '散落的星光，是通往下一站的坐标。',
    4: '两条生命线，必须同时抵达终点。',
    5: '步数开始收紧，每一步都要算数。',
    6: '星海连环，光与影的赛跑。',
    7: '暗域没有退路，只有更快的判断。',
    8: '星云迷阵中，方向感就是生命。',
    9: '终局倒计时，光能正在流逝。',
    10: '贝利亚的阴影笼罩回廊，最后一战。'
  };

  function byId(list, id) {
    for (var i = 0; i < list.length; i += 1) {
      if (list[i].id === id) return list[i];
    }
    return null;
  }

  UK.HEROES = HEROES;
  UK.MONSTERS = MONSTERS;
  UK.TREASURES = TREASURES;
  UK.BOONS = BOONS;
  UK.MECHANICS = MECHANICS;
  UK.CHAPTER_TAGLINES = CHAPTER_TAGLINES;
  UK.heroById = function (id) { return byId(HEROES, id) || HEROES[0]; };
  UK.treasureById = function (id) { return byId(TREASURES, id); };
  UK.boonById = function (id) { return byId(BOONS, id); };
  UK.assetHero = function (sprite, pose) {
    return 'assets/heroes/' + sprite + '-' + (pose || 'idle') + '.webp';
  };
  UK.assetMonster = function (sprite, pose) {
    return 'assets/monsters/' + sprite + '-' + (pose || 'idle') + '.webp';
  };
  UK.pieceName = function (sprite) {
    if (MONSTERS[sprite]) return MONSTERS[sprite].name;
    var hero = byId(HEROES, sprite);
    if (hero) return hero.short;
    return ALLIES[sprite] || sprite;
  };
  UK.pieceAccent = function (sprite) {
    if (MONSTERS[sprite]) return MONSTERS[sprite].accent;
    var hero = byId(HEROES, sprite);
    return hero ? hero.accent : '#8ba6d8';
  };
  UK.heroUnlocked = function (hero, totalStars) {
    return totalStars >= hero.unlock;
  };
  UK.nextHeroUnlock = function (totalStars) {
    for (var i = 0; i < HEROES.length; i += 1) {
      if (HEROES[i].unlock > totalStars) return HEROES[i];
    }
    return null;
  };
  UK.formatNumber = function (n) {
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  };
  UK.clamp = function (n, low, high) {
    return Math.max(low, Math.min(high, n));
  };
})();
