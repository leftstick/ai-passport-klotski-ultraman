/* Klotski run state, board interaction, skills, goals and hints. */
window.UK = window.UK || {};

(function () {
  var SHAPES = { H: [2, 2], B: [2, 2], V: [1, 2], W: [2, 1], S: [1, 1], A: [1, 1] };
  var DIRS = {
    U: { dx: 0, dy: -1, text: '上' },
    D: { dx: 0, dy: 1, text: '下' },
    L: { dx: -1, dy: 0, text: '左' },
    R: { dx: 1, dy: 0, text: '右' }
  };
  var DIR_KEYS = ['U', 'D', 'L', 'R'];

  var run = null;
  var boardEl = null;
  var cellsEl = null;
  var decorEl = null;
  var piecesEl = null;
  var dotsEl = null;
  var hintEl = null;
  var callbacks = {};
  var pointer = null;
  var bound = false;

  function clonePieces(list) {
    return list.map(function (p) {
      return { id: p.id, kind: p.kind, sprite: p.sprite, x: p.x, y: p.y, removed: false };
    });
  }

  function shapeOf(kind) {
    return SHAPES[kind] || [1, 1];
  }

  function pieceCells(p) {
    var shape = shapeOf(p.kind);
    var cells = [];
    for (var yy = 0; yy < shape[1]; yy += 1) {
      for (var xx = 0; xx < shape[0]; xx += 1) cells.push([p.x + xx, p.y + yy]);
    }
    return cells;
  }

  function occupancy(excludeId) {
    var used = {};
    for (var i = 0; i < run.pieces.length; i += 1) {
      var p = run.pieces[i];
      if (p.removed || p.id === excludeId) continue;
      var cells = pieceCells(p);
      for (var c = 0; c < cells.length; c += 1) used[cells[c][0] + ',' + cells[c][1]] = p.id;
    }
    return used;
  }

  function heroPiece() {
    for (var i = 0; i < run.pieces.length; i += 1) {
      if (run.pieces[i].kind === 'H') return run.pieces[i];
    }
    return null;
  }

  function pieceById(id) {
    for (var i = 0; i < run.pieces.length; i += 1) {
      if (run.pieces[i].id === id) return run.pieces[i];
    }
    return null;
  }

  function pieceAt(kind, x, y) {
    for (var i = 0; i < run.pieces.length; i += 1) {
      var p = run.pieces[i];
      if (!p.removed && p.kind === kind && p.x === x && p.y === y) return p;
    }
    return null;
  }

  function canMove(p, dir) {
    var d = DIRS[dir];
    if (!p || p.removed) return false;
    var shape = shapeOf(p.kind);
    var nx = p.x + d.dx;
    var ny = p.y + d.dy;
    if (nx < 0 || ny < 0 || nx + shape[0] > 4 || ny + shape[1] > 5) return false;
    var used = occupancy(p.id);
    for (var yy = 0; yy < shape[1]; yy += 1) {
      for (var xx = 0; xx < shape[0]; xx += 1) {
        if (used[(nx + xx) + ',' + (ny + yy)]) return false;
      }
    }
    return true;
  }

  function legalDirs(p) {
    var out = [];
    for (var i = 0; i < DIR_KEYS.length; i += 1) {
      if (canMove(p, DIR_KEYS[i])) out.push(DIR_KEYS[i]);
    }
    return out;
  }

  function dotCellFor(p, dir) {
    if (dir === 'L') return [p.x - 1, p.y];
    if (dir === 'R') return [p.x + shapeOf(p.kind)[0], p.y];
    if (dir === 'U') return [p.x, p.y - 1];
    return [p.x, p.y + shapeOf(p.kind)[1]];
  }

  function starMask() {
    var mask = 0;
    for (var i = 0; i < run.stars.length; i += 1) {
      if (run.stars[i].got) mask |= 1 << (run.stars[i].y * 4 + run.stars[i].x);
    }
    return mask;
  }

  function signature(pieces, starBits) {
    var hero = null;
    var rest = [];
    for (var i = 0; i < pieces.length; i += 1) {
      var p = pieces[i];
      if (p.removed) continue;
      if (p.kind === 'H') hero = p;
      else rest.push([p.kind, p.x, p.y]);
    }
    if (!hero) return '';
    rest.sort(function (a, b) {
      if (a[0] !== b[0]) return a[0] < b[0] ? -1 : 1;
      if (a[1] !== b[1]) return a[1] - b[1];
      return a[2] - b[2];
    });
    return hero.x + ',' + hero.y + '|' + rest.map(function (r) { return r.join(','); }).join(';') + '|' + starBits;
  }

  function currentSignature() {
    return signature(run.pieces, starMask());
  }

  function applyLabelToSim(sim, label) {
    var parts = label.split(':');
    if (parts.length !== 2) return false;
    var head = parts[0].split('@');
    if (head.length !== 2) return false;
    var kind = head[0];
    var pos = head[1].split(',');
    var x = Number(pos[0]);
    var y = Number(pos[1]);
    var d = DIRS[parts[1]];
    if (!d) return false;
    for (var i = 0; i < sim.pieces.length; i += 1) {
      var p = sim.pieces[i];
      if (p.kind === kind && p.x === x && p.y === y) {
        p.x += d.dx;
        p.y += d.dy;
        if (kind === 'H') {
          for (var s = 0; s < run.stars.length; s += 1) {
            var star = run.stars[s];
            if (star.x >= p.x && star.x < p.x + 2 && star.y >= p.y && star.y < p.y + 2) {
              sim.mask |= 1 << (star.y * 4 + star.x);
            }
          }
        }
        return true;
      }
    }
    return false;
  }

  function buildPrefixes() {
    if (run.prefixes) return run.prefixes;
    var sim = {
      pieces: run.initialPieces.map(function (p) { return { kind: p.kind, x: p.x, y: p.y, removed: false }; }),
      mask: 0
    };
    var out = [{ key: signature(sim.pieces, sim.mask), index: 0 }];
    for (var i = 0; i < run.level.solution.length; i += 1) {
      if (!applyLabelToSim(sim, run.level.solution[i])) break;
      out.push({ key: signature(sim.pieces, sim.mask), index: i + 1 });
    }
    run.prefixes = out;
    return out;
  }

  function matchPrefix() {
    var prefixes = buildPrefixes();
    var key = currentSignature();
    for (var i = prefixes.length - 1; i >= 0; i -= 1) {
      if (prefixes[i].key === key) return i;
    }
    return -1;
  }

  function matchPrefixWith(pieces, mask) {
    var prefixes = buildPrefixes();
    var key = signature(pieces, mask);
    for (var i = prefixes.length - 1; i >= 0; i -= 1) {
      if (prefixes[i].key === key) return i;
    }
    return -1;
  }

  function parseMove(label) {
    var parts = String(label).split(':');
    var head = (parts[0] || '').split('@');
    var pos = (head[1] || '').split(',');
    return {
      kind: head[0] || '',
      x: Number(pos[0]),
      y: Number(pos[1]),
      dir: parts[1] || '',
      label: label
    };
  }

  function describeMove(label) {
    var m = parseMove(label);
    if (!m.kind || !DIRS[m.dir]) return null;
    var p = pieceAt(m.kind, m.x, m.y);
    var name = m.kind === 'H' ? '英雄' : (p ? UK.pieceName(p.sprite) : m.kind);
    return {
      kind: m.kind, x: m.x, y: m.y, dir: m.dir, dirText: DIRS[m.dir].text,
      text: name + DIRS[m.dir].text, pieceId: p ? p.id : null
    };
  }

  function describeSequence(labels) {
    var sim = run.pieces.map(function (p) {
      return { id: p.id, kind: p.kind, sprite: p.sprite, x: p.x, y: p.y, removed: p.removed };
    });
    var out = [];
    for (var i = 0; i < labels.length; i += 1) {
      var m = parseMove(labels[i]);
      if (!m.kind || !DIRS[m.dir]) continue;
      var found = null;
      for (var p = 0; p < sim.length; p += 1) {
        var piece = sim[p];
        if (!piece.removed && piece.kind === m.kind && piece.x === m.x && piece.y === m.y) {
          found = piece;
          break;
        }
      }
      var name = m.kind === 'H' ? '英雄' : (found ? UK.pieceName(found.sprite) : m.kind);
      out.push({
        kind: m.kind, x: m.x, y: m.y, dir: m.dir, dirText: DIRS[m.dir].text,
        text: name + DIRS[m.dir].text, pieceId: found ? found.id : null
      });
      if (found) {
        found.x += DIRS[m.dir].dx;
        found.y += DIRS[m.dir].dy;
      }
    }
    return out;
  }

  function goalReached() {
    var hero = heroPiece();
    if (!hero || hero.x !== 1 || hero.y !== 3) return false;
    for (var i = 0; i < run.stars.length; i += 1) {
      if (!run.stars[i].got) return false;
    }
    for (var p = 0; p < run.pads.length; p += 1) {
      var pad = run.pads[p];
      var covered = false;
      for (var j = 0; j < run.pieces.length; j += 1) {
        var piece = run.pieces[j];
        if (!piece.removed && piece.kind === 'A' && piece.x === pad.x && piece.y === pad.y) covered = true;
      }
      if (!covered) return false;
    }
    return true;
  }

  function collectedStarCount() {
    var n = 0;
    for (var i = 0; i < run.stars.length; i += 1) if (run.stars[i].got) n += 1;
    return n;
  }

  function padsFilled() {
    var n = 0;
    for (var p = 0; p < run.pads.length; p += 1) {
      for (var j = 0; j < run.pieces.length; j += 1) {
        var piece = run.pieces[j];
        if (!piece.removed && piece.kind === 'A' && piece.x === run.pads[p].x && piece.y === run.pads[p].y) {
          n += 1;
          break;
        }
      }
    }
    return n;
  }

  function twoStarThreshold() {
    var base = run.level.rating && run.level.rating.two ? run.level.rating.two : run.level.optimal + 3;
    return base + (run.effects.twoStar || 0) + (run.ratingTwoBonus || 0);
  }

  function ratingFor(moves) {
    var three = run.level.rating && run.level.rating.three ? run.level.rating.three : run.level.optimal;
    if (moves <= three) return 3;
    if (moves <= twoStarThreshold()) return 2;
    return 1;
  }

  function summary() {
    if (!run) return null;
    return {
      level: run.level,
      moves: run.moves,
      physicalMoves: run.physicalMoves,
      limit: run.limit,
      movesLeft: run.limit === null ? null : Math.max(0, run.limit - run.moves),
      optimal: run.level.optimal,
      three: run.level.rating ? run.level.rating.three : run.level.optimal,
      two: twoStarThreshold(),
      rating: ratingFor(run.moves),
      starsTotal: run.stars.length,
      starsGot: collectedStarCount(),
      padsTotal: run.pads.length,
      padsFilled: padsFilled(),
      heroAtExit: !!(heroPiece() && heroPiece().x === 1 && heroPiece().y === 3),
      skillCharges: run.skillCharges,
      skill: run.hero.skill,
      undoFree: run.undoFree,
      undoTokens: run.undoTokens,
      hintsFree: run.hintsFree,
      hintTokens: run.hintTokens,
      freeMoves: run.freeMoves,
      shields: run.shields + run.shieldTokens,
      shieldActive: run.shields > 0,
      chapterRevive: run.chapterReviveAvailable,
      status: run.status,
      selectedId: run.selectedId,
      mode: run.mode,
      isBoss: !!run.level.boss,
      mechanic: run.level.mechanic,
      blessing: run.boon
    };
  }

  function emitRender() {
    render();
    if (callbacks.onRender) callbacks.onRender(summary());
  }

  function notify(kind, payload) {
    if (callbacks[kind]) callbacks[kind](payload);
  }

  function baseLimit() {
    var lv = run.level;
    if (lv.moveLimit === null || lv.moveLimit === undefined) return null;
    var extra = 0;
    extra += run.effects.allMoves || 0;
    if (lv.mechanic === 'limited' || lv.boss) extra += run.effects.limitedMoves || 0;
    if (lv.boss) extra += run.effects.bossMoves || 0;
    if (lv.mechanic === 'rescue' || lv.mechanic === 'dual') extra += run.effects.rescueMoves || 0;
    if (lv.mechanic === 'collect') extra += run.effects.collectMoves || 0;
    return lv.moveLimit + extra;
  }

  function addLimit(n) {
    if (run.limit === null) {
      run.ratingTwoBonus += n;
      return false;
    }
    run.limit += n;
    return true;
  }

  function initRun(keepTokens) {
    var level = run.level;
    var old = keepTokens ? run : null;
    run.pieces = clonePieces(run.initialPieces);
    run.stars = level.stars.map(function (s) { return { x: s.x, y: s.y, got: false }; });
    run.moves = 0;
    run.physicalMoves = 0;
    run.freeMoves = 0;
    run.limit = baseLimit();
    run.ratingTwoBonus = 0;
    run.skillCharges = 1 + (run.effects.skillCharges || 0);
    run.undoFree = run.effects.freeUndo || 0;
    run.hintsFree = 0;
    run.shields = 0;
    run.history = [];
    run.status = 'playing';
    run.selectedId = 'hero';
    run.mode = null;
    run.gravityPieceId = null;
    run.shieldTokens = old ? old.shieldTokens : (run.tokenStart ? run.tokenStart.shield : 0);
    run.undoTokens = old ? old.undoTokens : (run.tokenStart ? run.tokenStart.undo : 0);
    run.hintTokens = old ? old.hintTokens : (run.tokenStart ? run.tokenStart.hint : 0);
    run.chapterReviveAvailable = old ? old.chapterReviveAvailable : run.chapterReviveStart;
    run.prefixes = null;
    if (run.boonTimer) {
      clearTimeout(run.boonTimer);
      run.boonTimer = null;
    }
  }

  function snapshot() {
    return {
      pieces: run.pieces.map(function (p) { return { id: p.id, x: p.x, y: p.y, removed: p.removed }; }),
      stars: run.stars.map(function (s) { return s.got; }),
      moves: run.moves,
      physicalMoves: run.physicalMoves,
      freeMoves: run.freeMoves,
      limit: run.limit,
      ratingTwoBonus: run.ratingTwoBonus,
      shields: run.shields,
      status: run.status,
      selectedId: run.selectedId
    };
  }

  function restore(snap) {
    for (var i = 0; i < run.pieces.length; i += 1) {
      var p = run.pieces[i];
      for (var j = 0; j < snap.pieces.length; j += 1) {
        if (snap.pieces[j].id === p.id) {
          p.x = snap.pieces[j].x;
          p.y = snap.pieces[j].y;
          p.removed = snap.pieces[j].removed;
        }
      }
    }
    for (var s = 0; s < run.stars.length; s += 1) run.stars[s].got = snap.stars[s];
    run.moves = snap.moves;
    run.physicalMoves = snap.physicalMoves;
    run.freeMoves = snap.freeMoves;
    run.limit = snap.limit;
    run.ratingTwoBonus = snap.ratingTwoBonus;
    run.shields = snap.shields;
    run.status = snap.status;
    run.selectedId = snap.selectedId;
    run.mode = null;
    run.gravityPieceId = null;
  }

  function collectStars() {
    var hero = heroPiece();
    if (!hero) return [];
    var got = [];
    for (var i = 0; i < run.stars.length; i += 1) {
      var star = run.stars[i];
      if (!star.got && star.x >= hero.x && star.x < hero.x + 2 && star.y >= hero.y && star.y < hero.y + 2) {
        star.got = true;
        got.push(star);
      }
    }
    return got;
  }

  function finishWin() {
    run.status = 'won';
    var result = summary();
    result.physicalMoves = run.physicalMoves;
    result.three = run.level.rating ? run.level.rating.three : run.level.optimal;
    result.two = twoStarThreshold();
    result.stars = ratingFor(run.moves);
    notify('onWin', result);
  }

  function finishLose() {
    run.status = 'lost';
    notify('onLose', summary());
  }

  function checkFail() {
    if (run.status !== 'playing') return false;
    if (run.limit === null || run.moves < run.limit) return false;
    var revived = false;
    if (run.shields > 0) {
      run.shields -= 1;
      run.limit += 5;
      revived = true;
      notify('onRevive', { type: 'shield', limit: run.limit });
    } else if (run.shieldTokens > 0 && callbacks.consumeToken && callbacks.consumeToken('shield')) {
      run.shieldTokens -= 1;
      run.limit += 5;
      revived = true;
      notify('onRevive', { type: 'token', limit: run.limit });
    } else if (run.chapterReviveAvailable && callbacks.onChapterRevive && callbacks.onChapterRevive()) {
      run.chapterReviveAvailable = false;
      run.limit += 5;
      revived = true;
      notify('onRevive', { type: 'chapter', limit: run.limit });
    }
    if (revived) {
      emitRender();
      return false;
    }
    finishLose();
    return true;
  }

  function afterMove(movedPiece) {
    if (movedPiece.kind === 'H') {
      var got = collectStars();
      for (var i = 0; i < got.length; i += 1) notify('onStar', got[i]);
    }
    if (goalReached()) {
      finishWin();
    } else {
      checkFail();
    }
    emitRender();
  }

  function tryMove(piece, dir) {
    if (!run || run.status !== 'playing' || !piece || !canMove(piece, dir)) {
      notify('onInvalid', piece ? { piece: piece, dir: dir } : null);
      return false;
    }
    run.history.push(snapshot());
    var d = DIRS[dir];
    piece.x += d.dx;
    piece.y += d.dy;
    run.physicalMoves += 1;
    if (run.freeMoves > 0) {
      run.freeMoves -= 1;
    } else {
      run.moves += 1;
    }
    run.selectedId = piece.id;
    run.mode = null;
    notify('onMove', { piece: piece, dir: dir, state: summary() });
    afterMove(piece);
    return true;
  }

  function dirMove(dir) {
    if (!run || run.status !== 'playing') return false;
    if (run.mode === 'gravityPlace') {
      notify('onToast', '请选择一个空格放置棋子');
      return false;
    }
    if (run.mode === 'remove' || run.mode === 'gravity') {
      notify('onToast', '请先选择目标棋子，或取消技能');
      return false;
    }
    var p = run.selectedId ? pieceById(run.selectedId) : heroPiece();
    if (!p) p = heroPiece();
    return tryMove(p, dir);
  }

  function tapPiece(id) {
    if (!run || run.status !== 'playing') return;
    var p = pieceById(id);
    if (!p || p.removed) return;
    if (run.mode === 'remove') {
      if (p.kind !== 'S') {
        notify('onToast', 'X 斩击只能移除 1×1 障碍');
        notify('onInvalid', { piece: p });
        return;
      }
      p.removed = true;
      run.skillCharges = Math.max(0, run.skillCharges - 1);
      run.mode = null;
      run.history = [];
      run.prefixes = null;
      notify('onSkill', { type: 'remove', piece: p });
      notify('onToast', '已移除 ' + UK.pieceName(p.sprite));
      emitRender();
      return;
    }
    if (run.mode === 'gravity') {
      if (p.kind !== 'S') {
        notify('onToast', '引力解放只能移动 1×1 棋子');
        notify('onInvalid', { piece: p });
        return;
      }
      run.gravityPieceId = p.id;
      run.mode = 'gravityPlace';
      notify('onToast', '选择一个空格放置 ' + UK.pieceName(p.sprite));
      emitRender();
      return;
    }
    if (run.mode === 'gravityPlace') {
      return;
    }
    run.selectedId = p.id;
    notify('onSelect', { piece: p });
    emitRender();
  }

  function tapCell(x, y) {
    if (!run || run.status !== 'playing') return;
    if (run.mode === 'gravityPlace') {
      var gp = pieceById(run.gravityPieceId);
      if (!gp) {
        run.mode = null;
        return;
      }
      var shape = shapeOf(gp.kind);
      if (x < 0 || y < 0 || x + shape[0] > 4 || y + shape[1] > 5) {
        notify('onToast', '这里放不下');
        return;
      }
      var used = occupancy(gp.id);
      for (var yy = 0; yy < shape[1]; yy += 1) {
        for (var xx = 0; xx < shape[0]; xx += 1) {
          if (used[(x + xx) + ',' + (y + yy)]) {
            notify('onToast', '目标格已被占据');
            return;
          }
        }
      }
      gp.x = x;
      gp.y = y;
      run.skillCharges = Math.max(0, run.skillCharges - 1);
      run.mode = null;
      run.gravityPieceId = null;
      run.history = [];
      run.prefixes = null;
      notify('onSkill', { type: 'gravity', piece: gp });
      notify('onToast', UK.pieceName(gp.sprite) + ' 已移动到新位置');
      emitRender();
      return;
    }
    if (run.mode === 'remove' || run.mode === 'gravity') {
      cancelMode();
      return;
    }
    var p = run.selectedId ? pieceById(run.selectedId) : heroPiece();
    if (!p) return;
    var shape = shapeOf(p.kind);
    var dir = null;
    if (y >= p.y && y < p.y + shape[1]) {
      if (x === p.x - 1) dir = 'L';
      if (x === p.x + shape[0]) dir = 'R';
    }
    if (x >= p.x && x < p.x + shape[0]) {
      if (y === p.y - 1) dir = 'U';
      if (y === p.y + shape[1]) dir = 'D';
    }
    if (dir) {
      tryMove(p, dir);
    } else {
      var occupant = null;
      for (var i = 0; i < run.pieces.length; i += 1) {
        var q = run.pieces[i];
        if (q.removed) continue;
        var cells = pieceCells(q);
        for (var c = 0; c < cells.length; c += 1) {
          if (cells[c][0] === x && cells[c][1] === y) occupant = q;
        }
      }
      if (occupant) tapPiece(occupant.id);
      else notify('onInvalid', null);
    }
  }

  function cancelMode() {
    if (!run) return;
    if (run.mode) {
      run.mode = null;
      run.gravityPieceId = null;
      notify('onToast', '已取消技能目标选择');
      emitRender();
    }
  }

  function useUndo(free) {
    if (!run || run.status !== 'playing' || !run.history.length) {
      notify('onToast', '没有可回溯的走步');
      return false;
    }
    var paid = false;
    if (!free) {
      if (run.undoFree > 0) {
        run.undoFree -= 1;
      } else if (run.undoTokens > 0 && callbacks.consumeToken && callbacks.consumeToken('undo')) {
        run.undoTokens -= 1;
        paid = true;
      } else {
        notify('onToast', '回溯符不足');
        return false;
      }
    }
    var snap = run.history.pop();
    restore(snap);
    notify('onUndo', { paid: paid });
    emitRender();
    return true;
  }

  function useHint() {
    if (!run || run.status !== 'playing') return null;
    var batch = hintBatch(3);
    if (!batch || !batch.moves.length) {
      notify('onToast', '已偏离最优路线，重置或回溯后可继续预知');
      return null;
    }
    if (run.hintsFree > 0) {
      run.hintsFree -= 1;
    } else if (run.hintTokens > 0 && callbacks.consumeToken && callbacks.consumeToken('hint')) {
      run.hintTokens -= 1;
    } else {
      notify('onToast', '预知符不足');
      return null;
    }
    emitRender();
    notify('onHint', batch);
    return batch;
  }

  function hintBatch(count) {
    var idx = matchPrefix();
    if (idx < 0) return null;
    var moves = run.level.solution.slice(idx, idx + count);
    return {
      moves: moves,
      desc: describeSequence(moves),
      from: idx,
      remaining: run.level.solution.length - idx
    };
  }

  function useSkill() {
    if (!run || run.status !== 'playing') return;
    if (run.mode === 'remove' || run.mode === 'gravity' || run.mode === 'gravityPlace') {
      cancelMode();
      return;
    }
    if (run.skillCharges <= 0) {
      notify('onToast', '技能次数已用完');
      return;
    }
    var skill = run.hero.skill;
    if (skill.id === 'undo') {
      if (!run.history.length) {
        notify('onToast', '没有可回溯的走步');
        return;
      }
      run.skillCharges -= 1;
      useUndo(true);
      notify('onSkill', { type: 'undo' });
      return;
    }
    if (skill.id === 'hints') {
      run.skillCharges -= 1;
      run.hintsFree += 3;
      notify('onSkill', { type: 'hints', free: run.hintsFree });
      notify('onToast', '获得 3 次精准预知');
      emitRender();
      return;
    }
    if (skill.id === 'surge') {
      run.skillCharges -= 1;
      addLimit(3);
      notify('onSkill', { type: 'surge' });
      notify('onToast', run.limit === null ? '二星判定放宽 3 步' : '步数上限 +3');
      emitRender();
      return;
    }
    if (skill.id === 'shield') {
      run.skillCharges -= 1;
      run.shields += 1;
      notify('onSkill', { type: 'shield' });
      notify('onToast', '复合护盾已展开');
      emitRender();
      return;
    }
    if (skill.id === 'freeSteps') {
      run.skillCharges -= 1;
      run.freeMoves += 5;
      notify('onSkill', { type: 'freeSteps' });
      notify('onToast', '接下来 5 步不消耗步数');
      emitRender();
      return;
    }
    if (skill.id === 'remove') {
      var hasSmall = run.pieces.some(function (p) { return !p.removed && p.kind === 'S'; });
      if (!hasSmall) {
        notify('onToast', '棋盘上没有可移除的 1×1 障碍');
        return;
      }
      run.mode = 'remove';
      notify('onToast', '选择一个 1×1 障碍进行斩击');
      emitRender();
      return;
    }
    if (skill.id === 'future') {
      var all = hintBatch(24);
      if (!all || !all.moves.length) {
        notify('onToast', '已偏离最优路线，无法推演未来');
        return;
      }
      run.skillCharges -= 1;
      emitRender();
      notify('onSkill', { type: 'future', batch: all });
      notify('onHint', all);
      return;
    }
    if (skill.id === 'star') {
      var target = null;
      for (var i = 0; i < run.stars.length; i += 1) {
        if (!run.stars[i].got) { target = run.stars[i]; break; }
      }
      run.skillCharges -= 1;
      if (target) {
        target.got = true;
        notify('onStar', target);
        notify('onSkill', { type: 'star' });
        notify('onToast', '星光已收入囊中');
        if (goalReached()) finishWin();
      } else {
        addLimit(3);
        notify('onSkill', { type: 'star-fallback' });
        notify('onToast', run.limit === null ? '二星判定放宽 3 步' : '步数上限 +3');
      }
      emitRender();
      return;
    }
    if (skill.id === 'gravity') {
      var small = run.pieces.some(function (p) { return !p.removed && p.kind === 'S'; });
      if (!small) {
        notify('onToast', '棋盘上没有可移动的 1×1 棋子');
        return;
      }
      run.mode = 'gravity';
      notify('onToast', '选择一个 1×1 棋子进行牵引');
      emitRender();
      return;
    }
    if (skill.id === 'ultimate') {
      run.skillCharges -= 1;
      addLimit(5);
      run.shields += 1;
      notify('onSkill', { type: 'ultimate' });
      notify('onToast', '终极光辉：+5 步并展开护盾');
      emitRender();
      return;
    }
  }

  function reset() {
    if (!run) return;
    initRun(true);
    rebuildPieces();
    rebuildDecor();
    notify('onReset', {});
    emitRender();
  }

  function assetFor(p) {
    if (p.kind === 'H') return UK.assetHero(run.hero.id, 'idle');
    if (p.kind === 'A') return UK.assetHero(p.sprite, 'idle');
    return UK.assetMonster(p.sprite, 'idle');
  }

  function pieceClass(p) {
    var cls = 'piece kind-' + p.kind;
    if (p.kind === 'H') cls += ' hero-piece';
    if (p.kind === 'B') cls += ' boss-piece';
    if (p.kind === 'A') cls += ' ally-piece';
    if (p.kind === 'S') cls += ' small-piece';
    if (run.selectedId === p.id) cls += ' selected';
    if (p.removed) cls += ' removed';
    return cls;
  }

  function buildPieces() {
    piecesEl.innerHTML = '';
    for (var i = 0; i < run.pieces.length; i += 1) {
      var p = run.pieces[i];
      var el = document.createElement('div');
      el.className = pieceClass(p);
      el.dataset.id = p.id;
      el.setAttribute('role', 'button');
      el.setAttribute('aria-label', p.kind === 'H' ? '英雄' : UK.pieceName(p.sprite));
      el.style.setProperty('--x', p.x);
      el.style.setProperty('--y', p.y);
      el.style.setProperty('--w', shapeOf(p.kind)[0]);
      el.style.setProperty('--h', shapeOf(p.kind)[1]);
      var art = document.createElement('img');
      art.src = assetFor(p);
      art.alt = '';
      art.draggable = false;
      el.appendChild(art);
      var badge = document.createElement('span');
      badge.className = 'piece-badge';
      badge.textContent = p.kind === 'H' ? '光' : p.kind === 'B' ? 'BOSS' : p.kind === 'A' ? '救' : '';
      if (badge.textContent) el.appendChild(badge);
      piecesEl.appendChild(el);
    }
  }

  function rebuildPieces() {
    if (piecesEl) buildPieces();
  }

  function buildDecor() {
    decorEl.innerHTML = '';
    for (var p = 0; p < run.pads.length; p += 1) {
      var pad = document.createElement('div');
      pad.className = 'pad-token';
      pad.dataset.pad = p;
      pad.style.setProperty('--x', run.pads[p].x);
      pad.style.setProperty('--y', run.pads[p].y);
      pad.innerHTML = '<i></i><b>救</b>';
      decorEl.appendChild(pad);
    }
    for (var s = 0; s < run.stars.length; s += 1) {
      var star = document.createElement('div');
      star.className = 'star-token';
      star.dataset.star = s;
      star.style.setProperty('--x', run.stars[s].x);
      star.style.setProperty('--y', run.stars[s].y);
      star.innerHTML = '<i></i>';
      decorEl.appendChild(star);
    }
  }

  function rebuildDecor() {
    if (decorEl) buildDecor();
  }

  function render() {
    if (!run || !piecesEl) return;
    var hero = heroPiece();
    for (var i = 0; i < run.pieces.length; i += 1) {
      var p = run.pieces[i];
      var el = piecesEl.querySelector('[data-id="' + p.id + '"]');
      if (!el) continue;
      el.className = pieceClass(p);
      el.style.setProperty('--x', p.x);
      el.style.setProperty('--y', p.y);
    }
    var padEls = decorEl.querySelectorAll('.pad-token');
    for (var pidx = 0; pidx < padEls.length; pidx += 1) {
      var pad = run.pads[pidx];
      var filled = false;
      for (var j = 0; j < run.pieces.length; j += 1) {
        var q = run.pieces[j];
        if (!q.removed && q.kind === 'A' && q.x === pad.x && q.y === pad.y) filled = true;
      }
      padEls[pidx].classList.toggle('filled', filled);
    }
    var starEls = decorEl.querySelectorAll('.star-token');
    for (var sidx = 0; sidx < starEls.length; sidx += 1) {
      starEls[sidx].classList.toggle('got', run.stars[sidx].got);
    }
    renderDots();
    if (hintEl) {
      hintEl.className = 'board-hint-arrow';
      hintEl.textContent = '';
    }
    if (run.status === 'won') boardEl.classList.add('board-won');
    else boardEl.classList.remove('board-won');
    if (run.status === 'lost') boardEl.classList.add('board-lost');
    else boardEl.classList.remove('board-lost');
    if (hero) {
      boardEl.classList.toggle('hero-home', hero.x === 1 && hero.y === 3);
    }
  }

  function renderDots() {
    if (!dotsEl) return;
    dotsEl.innerHTML = '';
    if (run.status !== 'playing') return;
    if (run.mode === 'gravityPlace') {
      return;
    }
    var p = run.selectedId ? pieceById(run.selectedId) : heroPiece();
    if (!p || p.removed) return;
    var dirs = legalDirs(p);
    for (var i = 0; i < dirs.length; i += 1) {
      var cell = dotCellFor(p, dirs[i]);
      var dot = document.createElement('div');
      dot.className = 'move-dot';
      dot.style.setProperty('--x', cell[0]);
      dot.style.setProperty('--y', cell[1]);
      dot.dataset.dir = dirs[i];
      dotsEl.appendChild(dot);
    }
  }

  function selectPreview(id) {
    if (!run || run.status !== 'playing' || run.mode) return;
    if (run.selectedId === id) return;
    var p = pieceById(id);
    if (!p || p.removed) return;
    run.selectedId = p.id;
    emitRender();
  }

  function swipeMove(id, dir) {
    if (!run || run.status !== 'playing') return false;
    var p = pieceById(id);
    if (!p || p.removed) return false;
    if (run.mode) {
      tapPiece(id);
      return false;
    }
    if (canMove(p, dir)) return tryMove(p, dir);
    run.selectedId = p.id;
    notify('onInvalid', { piece: p, dir: dir });
    emitRender();
    return false;
  }

  function clearPointerVisual(p) {
    if (!p || !p.pieceEl) return;
    p.pieceEl.classList.remove('swiping');
    p.pieceEl.style.transform = '';
  }

  function handlePointerDown(e) {
    if (!run || run.status !== 'playing' || pointer) return;
    var target = e.target;
    var pieceEl = target && target.closest ? target.closest('.piece') : null;
    if (pieceEl && pieceEl.classList.contains('removed')) pieceEl = null;
    pointer = {
      pointerId: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      target: target,
      pieceEl: pieceEl,
      pieceId: pieceEl ? pieceEl.dataset.id : null,
      moved: false,
      dir: null
    };
    if (pointer.pieceId && !run.mode) selectPreview(pointer.pieceId);
    if (boardEl && boardEl.setPointerCapture && e.pointerId !== undefined) {
      try { boardEl.setPointerCapture(e.pointerId); } catch (err) {}
    }
  }

  function handlePointerMove(e) {
    if (!pointer) return;
    if (pointer.pointerId !== undefined && e.pointerId !== undefined && pointer.pointerId !== e.pointerId) return;
    var dx = e.clientX - pointer.x;
    var dy = e.clientY - pointer.y;
    var absX = Math.abs(dx);
    var absY = Math.abs(dy);
    if (!pointer.moved && Math.max(absX, absY) < 8) return;
    pointer.moved = true;
    pointer.dir = absX >= absY ? (dx > 0 ? 'R' : 'L') : (dy > 0 ? 'D' : 'U');
    if (!pointer.pieceEl || !run || run.mode || run.status !== 'playing') return;
    pointer.pieceEl.classList.add('swiping');
    var limit = 20;
    var tx = pointer.dir === 'L' ? Math.max(dx, -limit) : pointer.dir === 'R' ? Math.min(dx, limit) : 0;
    var ty = pointer.dir === 'U' ? Math.max(dy, -limit) : pointer.dir === 'D' ? Math.min(dy, limit) : 0;
    pointer.pieceEl.style.transform = 'translate3d(' + tx + 'px,' + ty + 'px,0)';
  }

  function handlePointerUp(e) {
    if (!pointer) return;
    if (pointer.pointerId !== undefined && e.pointerId !== undefined && pointer.pointerId !== e.pointerId) return;
    var wasPointer = pointer;
    pointer = null;
    if (boardEl && boardEl.releasePointerCapture && wasPointer.pointerId !== undefined) {
      try { boardEl.releasePointerCapture(wasPointer.pointerId); } catch (err) {}
    }
    clearPointerVisual(wasPointer);
    var dx = e.clientX - wasPointer.x;
    var dy = e.clientY - wasPointer.y;
    var absX = Math.abs(dx);
    var absY = Math.abs(dy);
    if (Math.max(absX, absY) > 18) {
      var dir = absX >= absY ? (dx > 0 ? 'R' : 'L') : (dy > 0 ? 'D' : 'U');
      if (wasPointer.pieceId && run && !run.mode) {
        swipeMove(wasPointer.pieceId, dir);
        return;
      }
      if (run && !run.mode) {
        dirMove(dir);
        return;
      }
      if (wasPointer.pieceId) tapPiece(wasPointer.pieceId);
      return;
    }
    var target = wasPointer.target;
    if (!target || !target.closest) return;
    var pieceEl = target.closest('.piece');
    if (pieceEl) {
      tapPiece(pieceEl.dataset.id);
      return;
    }
    var cellEl = target.closest('.cell');
    if (cellEl) {
      tapCell(Number(cellEl.dataset.x), Number(cellEl.dataset.y));
    }
  }

  function cancelPointer() {
    if (pointer) clearPointerVisual(pointer);
    pointer = null;
  }

  function bindBoard() {
    if (bound || !boardEl) return;
    bound = true;
    boardEl.addEventListener('pointerdown', handlePointerDown);
    boardEl.addEventListener('pointermove', handlePointerMove);
    boardEl.addEventListener('pointerup', handlePointerUp);
    boardEl.addEventListener('pointercancel', cancelPointer);
    boardEl.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  }

  function mount(el) {
    boardEl = el;
    boardEl.innerHTML = '';
    var gate = document.createElement('div');
    gate.className = 'exit-gate';
    gate.innerHTML = '<i></i><b>光之门</b>';
    boardEl.appendChild(gate);
    cellsEl = document.createElement('div');
    cellsEl.className = 'board-cells';
    for (var y = 0; y < 5; y += 1) {
      for (var x = 0; x < 4; x += 1) {
        var cell = document.createElement('div');
        cell.className = 'cell';
        cell.dataset.x = x;
        cell.dataset.y = y;
        cell.style.setProperty('--x', x);
        cell.style.setProperty('--y', y);
        cellsEl.appendChild(cell);
      }
    }
    decorEl = document.createElement('div');
    decorEl.className = 'board-decor';
    dotsEl = document.createElement('div');
    dotsEl.className = 'board-dots';
    piecesEl = document.createElement('div');
    piecesEl.className = 'board-pieces';
    hintEl = document.createElement('div');
    hintEl.className = 'board-hint-arrow';
    boardEl.appendChild(cellsEl);
    boardEl.appendChild(decorEl);
    boardEl.appendChild(dotsEl);
    boardEl.appendChild(piecesEl);
    boardEl.appendChild(hintEl);
    bindBoard();
    buildPieces();
    buildDecor();
    emitRender();
  }

  function start(level, config) {
    callbacks = config.callbacks || {};
    var hero = config.hero || UK.HEROES[0];
    var pieces = [];
    var initial = [{ id: 'hero', kind: 'H', sprite: hero.id, x: level.hero.x, y: level.hero.y }];
    for (var i = 0; i < level.pieces.length; i += 1) {
      var p = level.pieces[i];
      initial.push({ id: 'p' + i, kind: p.kind, sprite: p.sprite, x: p.x, y: p.y });
    }
    run = {
      level: level,
      hero: hero,
      effects: config.effects || {},
      boon: config.boon || null,
      initialPieces: initial,
      pieces: clonePieces(initial),
      stars: [],
      pads: level.pads || [],
      moves: 0,
      physicalMoves: 0,
      freeMoves: 0,
      limit: null,
      ratingTwoBonus: 0,
      skillCharges: 1,
      undoFree: 0,
      undoTokens: 0,
      hintsFree: 0,
      hintTokens: 0,
      shields: 0,
      shieldTokens: 0,
      history: [],
      status: 'playing',
      selectedId: 'hero',
      mode: null,
      gravityPieceId: null,
      prefixes: null,
      tokenStart: {
        undo: (config.tokens && config.tokens.undo) || 0,
        hint: (config.tokens && config.tokens.hint) || 0,
        shield: (config.tokens && config.tokens.shield) || 0
      },
      chapterReviveStart: !!config.chapterRevive,
      chapterReviveAvailable: !!config.chapterRevive
    };
    initRun(false);
    mount(config.boardEl);
    if (config.startHint && config.startHint > 0) {
      var batch = hintBatch(config.startHint);
      if (batch && batch.moves.length) {
        setTimeout(function () { notify('onHint', batch); }, 380);
      }
    }
    return summary();
  }

  function destroy() {
    run = null;
    boardEl = null;
    cellsEl = null;
    decorEl = null;
    piecesEl = null;
    dotsEl = null;
    hintEl = null;
    callbacks = {};
    pointer = null;
    bound = false;
  }

  function clearHint() {
    if (!piecesEl) return;
    var hinted = piecesEl.querySelectorAll('.piece.hinted');
    for (var i = 0; i < hinted.length; i += 1) hinted[i].classList.remove('hinted');
  }

  function highlightHint(batch) {
    if (!batch || !batch.moves || !batch.moves.length || !piecesEl) return;
    clearHint();
    var desc = describeMove(batch.moves[0]);
    if (!desc || !desc.pieceId) return;
    var el = piecesEl.querySelector('[data-id="' + desc.pieceId + '"]');
    if (el) el.classList.add('hinted');
  }

  UK.Game = {
    start: start,
    destroy: destroy,
    dirMove: dirMove,
    swipeMove: swipeMove,
    tapPiece: tapPiece,
    tapCell: tapCell,
    cancelMode: cancelMode,
    useUndo: useUndo,
    useHint: useHint,
    useSkill: useSkill,
    reset: reset,
    summary: summary,
    hintBatch: hintBatch,
    describeMove: describeMove,
    highlightHint: highlightHint,
    clearHint: clearHint,
    getRun: function () { return run; }
  };
})();
