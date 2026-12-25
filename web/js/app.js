/* Boot the game, plus a tiny replay harness used by automated QA. */
(function () {
  function boot() {
    if (!window.UK || !UK.UI || !window.ULTRA_DATA) {
      document.body.classList.add('boot-error');
      return;
    }
    UK.Save.load();
    UK.UI.init();
    if (new URLSearchParams(window.location.search).get('selftest') === '1') {
      window.setTimeout(function () { runSelfTest(); }, 540);
    }
  }

  function parse(label) {
    var head = String(label).split(':')[0].split('@');
    var pos = (head[1] || '').split(',');
    return {
      kind: head[0] || '',
      x: Number(pos[0]),
      y: Number(pos[1]),
      dir: String(label).split(':')[1] || ''
    };
  }

  function replay(level) {
    var board = document.createElement('div');
    var outcome = { status: 'playing', invalid: 0, error: null, result: null };
    UK.Game.start(level, {
      hero: UK.heroById('zero'),
      effects: {},
      boon: null,
      tokens: { undo: 0, hint: 0, shield: 0 },
      chapterRevive: false,
      startHint: 0,
      boardEl: board,
      callbacks: {
        onWin: function (result) { outcome.status = 'won'; outcome.result = result; },
        onLose: function () { outcome.status = 'lost'; },
        onInvalid: function () { outcome.invalid += 1; }
      }
    });

    var solution = level.solution || [];
    for (var i = 0; i < solution.length; i += 1) {
      if (outcome.status !== 'playing') {
        outcome.error = 'ended early at move ' + i;
        break;
      }
      var move = parse(solution[i]);
      var pieces = UK.Game.getRun().pieces;
      var piece = null;
      for (var p = 0; p < pieces.length; p += 1) {
        var candidate = pieces[p];
        if (!candidate.removed && candidate.kind === move.kind &&
            candidate.x === move.x && candidate.y === move.y) {
          piece = candidate;
          break;
        }
      }
      if (!piece) {
        outcome.error = 'piece not found at move ' + i + ': ' + solution[i];
        break;
      }
      UK.Game.tapPiece(piece.id);
      if (!UK.Game.dirMove(move.dir)) {
        outcome.error = 'illegal move at ' + i + ': ' + solution[i];
        break;
      }
    }

    var summary = UK.Game.summary();
    outcome.moves = summary ? summary.moves : -1;
    outcome.rating = summary ? summary.rating : 0;
    if (!outcome.error) {
      if (outcome.status !== 'won') outcome.error = 'solution did not win';
      else if (outcome.moves !== level.optimal) {
        outcome.error = 'moves ' + outcome.moves + ' != optimal ' + level.optimal;
      } else if (outcome.rating !== 3) {
        outcome.error = 'rating ' + outcome.rating + ' != 3';
      }
    }
    UK.Game.destroy();
    return outcome;
  }

  function runSelfTest() {
    var levels = window.ULTRA_DATA.levels;
    var failures = [];
    var start = performance.now();
    for (var i = 0; i < levels.length; i += 1) {
      var level = levels[i];
      var result;
      try {
        result = replay(level);
      } catch (err) {
        result = { error: 'exception: ' + (err && err.message ? err.message : err) };
      }
      if (result.error) {
        failures.push({ id: level.id, error: result.error, moves: result.moves });
      }
    }
    var summary = {
      total: levels.length,
      passed: levels.length - failures.length,
      failed: failures.length,
      ms: Math.round(performance.now() - start),
      failures: failures.slice(0, 10)
    };
    var out = document.createElement('pre');
    out.id = 'selftest-output';
    out.setAttribute('data-pass', summary.failed === 0 ? '1' : '0');
    out.textContent = 'SELFTEST ' + JSON.stringify(summary);
    document.body.appendChild(out);
    document.title = 'SELFTEST ' + (summary.failed === 0 ? 'PASS ' + summary.passed : 'FAIL ' + summary.failed);
    window.__SELFTEST__ = summary;
    return summary;
  }

  UK.selfTest = runSelfTest;
  UK.replayLevel = function (id) {
    return replay(window.ULTRA_DATA.levels[id - 1]);
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
