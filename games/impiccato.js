/**
 * Motore Impiccato (gioco bonus) — tastiera italiana e parole
 * di cinema / musica asiatica, con vite e più manche.
 */
(function (root) {
  "use strict";
  var engines = root.GameEngines || (root.GameEngines = {});
  var Core = root.PiattaformaCore;

  var KEYBOARD = [
    ["Q", "W", "E", "R", "T", "Y", "U", "I", "O", "P"],
    ["A", "S", "D", "F", "G", "H", "J", "K", "L"],
    ["Z", "X", "C", "V", "B", "N", "M"],
    ["À", "È", "É", "Ì", "Ò", "Ù"]
  ];

  function normalizeChar(ch) {
    return String(ch || "").toUpperCase();
  }

  function lettersOf(word) {
    return String(word).toUpperCase().split("").filter(function (c) {
      return /[A-ZÀÈÉÌÒÙ]/.test(c);
    });
  }

  function createState(data, options) {
    var words = ((data && data.words) || []).map(function (w) {
      return {
        word: String(w.word || "").toUpperCase(),
        clue: w.clue || ""
      };
    });
    var livesMax = (data && data.lives) || 6;
    return {
      engine: "impiccato",
      words: words,
      index: 0,
      livesMax: livesMax,
      lives: livesMax,
      guessed: [],
      wrong: [],
      wonWords: 0,
      lostWords: 0,
      errors: 0,
      complete: false,
      currentResolved: false,
      currentWon: false
    };
  }

  function currentWord(state) {
    return state.words[state.index] || null;
  }

  function maskOf(state) {
    var w = currentWord(state);
    if (!w) return "";
    return w.word.split("").map(function (ch) {
      if (!/[A-ZÀÈÉÌÒÙ]/.test(ch)) return ch;
      return state.guessed.indexOf(ch) !== -1 ? ch : "_";
    }).join("");
  }

  function isWordGuessed(state) {
    var w = currentWord(state);
    if (!w) return false;
    return lettersOf(w.word).every(function (ch) {
      return state.guessed.indexOf(ch) !== -1;
    });
  }

  function guessLetter(state, letter) {
    if (!state || state.complete || state.currentResolved) {
      return { state: state, event: "ignored" };
    }
    var ch = normalizeChar(letter);
    if (!ch || state.guessed.indexOf(ch) !== -1 || state.wrong.indexOf(ch) !== -1) {
      return { state: state, event: "ignored" };
    }
    var w = currentWord(state);
    if (!w) return { state: state, event: "ignored" };

    var next = Object.assign({}, state, {
      guessed: state.guessed.slice(),
      wrong: state.wrong.slice()
    });

    if (w.word.indexOf(ch) !== -1) {
      next.guessed.push(ch);
      if (isWordGuessed(next)) {
        next.currentResolved = true;
        next.currentWon = true;
        next.wonWords = state.wonWords + 1;
        return { state: next, event: "word_won" };
      }
      return { state: next, event: "hit" };
    }

    next.wrong.push(ch);
    next.lives = state.lives - 1;
    next.errors = state.errors + 1;
    if (next.lives <= 0) {
      next.currentResolved = true;
      next.currentWon = false;
      next.lostWords = state.lostWords + 1;
      next.lives = 0;
      return { state: next, event: "word_lost" };
    }
    return { state: next, event: "miss" };
  }

  function advance(state) {
    if (!state.currentResolved) return state;
    var nextIndex = state.index + 1;
    if (nextIndex >= state.words.length) {
      return Object.assign({}, state, { complete: true });
    }
    return Object.assign({}, state, {
      index: nextIndex,
      lives: state.livesMax,
      guessed: [],
      wrong: [],
      currentResolved: false,
      currentWon: false
    });
  }

  function isComplete(state) {
    return !!(state && state.complete);
  }

  function scoreFromState(state, game, elapsedMs) {
    return Core.computeScore({
      scoringMode: game.scoringMode,
      elapsedMs: elapsedMs,
      risposteEsatte: state.wonWords,
      totaleDomande: state.words.length,
      errori: state.errors
    });
  }

  function gallowsSvg(lives, livesMax) {
    var lost = livesMax - lives;
    // Disegno progressivo, 6 stadi.
    var parts = [
      lost >= 1 ? '<line x1="20" y1="132" x2="100" y2="132" />' : "",
      lost >= 1 ? '<line x1="36" y1="132" x2="36" y2="16" />' : "",
      lost >= 1 ? '<line x1="36" y1="16" x2="88" y2="16" />' : "",
      lost >= 2 ? '<line x1="88" y1="16" x2="88" y2="32" />' : "",
      lost >= 3 ? '<circle cx="88" cy="44" r="12" />' : "",
      lost >= 4 ? '<line x1="88" y1="56" x2="88" y2="88" />' : "",
      lost >= 5 ? '<line x1="88" y1="64" x2="72" y2="80" /><line x1="88" y1="64" x2="104" y2="80" />' : "",
      lost >= 6 ? '<line x1="88" y1="88" x2="74" y2="112" /><line x1="88" y1="88" x2="102" y2="112" />' : ""
    ].join("");
    return '<svg class="gallows" viewBox="0 0 124 148" aria-hidden="true">' +
      '<g fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">' +
      parts + "</g></svg>";
  }

  function mount(container, ctx) {
    var game = ctx.game;
    var saved = ctx.savedState && ctx.savedState.engineState;
    var state = saved && saved.words ? saved : createState(game.data, ctx.options || {});

    function paint() {
      var w = currentWord(state);
      var mask = maskOf(state);
      var round = (state.index + 1) + " / " + state.words.length;
      var html = '<div class="hangman">';
      html += '<div class="hangman-top">';
      html += gallowsSvg(state.lives, state.livesMax);
      html += '<div class="hangman-meta">';
      html += '<p class="hangman-round">Parola ' + round + "</p>";
      html += '<p class="hangman-clue">' + (w ? w.clue : "") + "</p>";
      html += '<p class="hangman-lives">Vite: ' + "❤".repeat(state.lives) +
        '<span class="lives-lost">' + "❤".repeat(Math.max(0, state.livesMax - state.lives)) + "</span></p>";
      html += "</div></div>";
      html += '<p class="hangman-word" aria-label="Parola">' +
        mask.split("").map(function (ch) {
          return '<span class="letter' + (ch === "_" ? " is-empty" : "") + '">' +
            (ch === "_" ? "&nbsp;" : ch) + "</span>";
        }).join("") + "</p>";

      if (state.currentResolved && !state.complete) {
        html += '<div class="hangman-result ' + (state.currentWon ? "is-win" : "is-lose") + '">';
        html += state.currentWon
          ? "<p>Brava, è <strong>" + w.word + "</strong>!</p>"
          : "<p>Era <strong>" + w.word + "</strong>. Si va avanti lo stesso!</p>";
        html += '<button type="button" class="btn btn-primary" id="hangman-next">Prossima parola</button>';
        html += "</div>";
      }

      html += '<div class="hangman-keys" role="group" aria-label="Tastiera">';
      KEYBOARD.forEach(function (row) {
        html += '<div class="key-row">';
        row.forEach(function (k) {
          var usedGood = state.guessed.indexOf(k) !== -1;
          var usedBad = state.wrong.indexOf(k) !== -1;
          var cls = "key" + (usedGood ? " is-good" : "") + (usedBad ? " is-bad" : "");
          var dis = usedGood || usedBad || state.currentResolved || state.complete ? " disabled" : "";
          html += '<button type="button" class="' + cls + '" data-k="' + k + '"' + dis + ">" + k + "</button>";
        });
        html += "</div>";
      });
      html += "</div>";
      html += '<div class="game-stats">' +
        "<span>Parole indovinate: <strong>" + state.wonWords + " / " + state.words.length + "</strong></span>" +
        "<span>Errori: <strong>" + state.errors + "</strong></span></div>";
      html += "</div>";
      container.innerHTML = html;

      container.querySelectorAll(".key").forEach(function (btn) {
        btn.addEventListener("click", function () {
          onGuess(btn.getAttribute("data-k"));
        });
      });
      var nextBtn = container.querySelector("#hangman-next");
      if (nextBtn) nextBtn.addEventListener("click", onAdvance);
    }

    function emitProgress() {
      if (ctx.onProgress) {
        ctx.onProgress({
          engineState: state,
          stats: {
            parole: state.wonWords,
            totale: state.words.length,
            errori: state.errors
          }
        });
      }
    }

    function finish() {
      if (ctx.onComplete) {
        var elapsed = ctx.getElapsedMs ? ctx.getElapsedMs() : 0;
        ctx.onComplete(scoreFromState(state, game, elapsed));
      }
    }

    function onGuess(letter) {
      var result = guessLetter(state, letter);
      state = result.state;
      if (result.event === "ignored") return;
      paint();
      emitProgress();
      if (state.complete) finish();
    }

    function onAdvance() {
      state = advance(state);
      paint();
      emitProgress();
      if (state.complete) finish();
    }

    function onKey(ev) {
      if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
      var k = normalizeChar(ev.key);
      if (/^[A-ZÀÈÉÌÒÙ]$/.test(k)) onGuess(k);
    }

    document.addEventListener("keydown", onKey);
    paint();
    emitProgress();
    if (state.complete) finish();

    return {
      getState: function () { return state; },
      destroy: function () {
        document.removeEventListener("keydown", onKey);
        container.innerHTML = "";
      }
    };
  }

  engines.impiccato = {
    id: "impiccato",
    ready: true,
    KEYBOARD: KEYBOARD,
    createState: createState,
    guessLetter: guessLetter,
    advance: advance,
    maskOf: maskOf,
    isComplete: isComplete,
    scoreFromState: scoreFromState,
    mount: mount
  };
})(typeof window !== "undefined" ? window : globalThis);
