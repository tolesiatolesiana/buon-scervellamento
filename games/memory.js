/**
 * Motore Memory (gioco normale) — 6 coppie / 12 carte.
 * Espone la logica pura (createState, flipCard, isComplete, scoreFromState)
 * e mount() per il tabellone in pagina.
 */
(function (root) {
  "use strict";
  var engines = root.GameEngines || (root.GameEngines = {});
  var Core = root.PiattaformaCore;

  function createState(data, options) {
    var pairs = (data && data.pairs) || [];
    var seed = options && options.seed;
    var rng = typeof seed === "number" ? Core.mulberry32(seed) : Math.random;
    var cards = [];
    pairs.forEach(function (p) {
      cards.push({ uid: p.id + "-a", pairId: p.id, emoji: p.emoji, label: p.label });
      cards.push({ uid: p.id + "-b", pairId: p.id, emoji: p.emoji, label: p.label });
    });
    cards = Core.shuffle(cards, rng);
    return {
      engine: "memory",
      cards: cards,
      flipped: [],
      matched: [],
      moves: 0,
      lock: false,
      complete: false
    };
  }

  function flipCard(state, index) {
    if (!state || state.complete || state.lock) return { state: state, event: "ignored" };
    if (index < 0 || index >= state.cards.length) return { state: state, event: "ignored" };
    if (state.matched.indexOf(index) !== -1) return { state: state, event: "ignored" };
    if (state.flipped.indexOf(index) !== -1) return { state: state, event: "ignored" };
    if (state.flipped.length >= 2) return { state: state, event: "ignored" };

    var next = Object.assign({}, state, {
      flipped: state.flipped.concat([index]),
      matched: state.matched.slice(),
      cards: state.cards
    });

    if (next.flipped.length < 2) {
      return { state: next, event: "flip" };
    }

    next.moves = (state.moves || 0) + 1;
    var a = next.flipped[0];
    var b = next.flipped[1];
    if (next.cards[a].pairId === next.cards[b].pairId) {
      next.matched = next.matched.concat([a, b]);
      next.flipped = [];
      next.complete = next.matched.length === next.cards.length;
      return { state: next, event: next.complete ? "complete" : "match", matched: [a, b] };
    }
    return { state: next, event: "mismatch", flipped: [a, b] };
  }

  function resolveMismatch(state) {
    return Object.assign({}, state, { flipped: [] });
  }

  function isComplete(state) {
    return !!(state && state.complete);
  }

  function scoreFromState(state, game, elapsedMs) {
    var pairs = state.cards.length / 2;
    var matchedPairs = (state.matched || []).length / 2;
    var errori = Math.max(0, (state.moves || 0) - matchedPairs);
    return Core.computeScore({
      scoringMode: game.scoringMode,
      elapsedMs: elapsedMs,
      risposteEsatte: matchedPairs,
      totaleDomande: pairs,
      errori: errori
    });
  }

  function mount(container, ctx) {
    var game = ctx.game;
    var saved = ctx.savedState && ctx.savedState.engineState;
    var state = saved && saved.cards ? saved : createState(game.data, ctx.options || {});
    var mismatchTimer = null;

    function paint() {
      var html = '<div class="memory-board" role="grid" aria-label="Tabellone memory">';
      state.cards.forEach(function (card, i) {
        var isMatched = state.matched.indexOf(i) !== -1;
        var isFlipped = isMatched || state.flipped.indexOf(i) !== -1;
        var cls = "memory-card" + (isFlipped ? " is-flipped" : "") + (isMatched ? " is-matched" : "");
        html += '<button type="button" class="' + cls + '" data-i="' + i + '" aria-label="' +
          (isFlipped ? card.label : "Carta coperta") + '"' + (isMatched ? " disabled" : "") + ">" +
          '<span class="memory-face memory-back" aria-hidden="true">✦</span>' +
          '<span class="memory-face memory-front">' +
          '<span class="memory-emoji">' + card.emoji + "</span>" +
          '<span class="memory-label">' + card.label + "</span>" +
          "</span></button>";
      });
      html += "</div>";
      html += '<div class="game-stats">' +
        '<span>Mosse: <strong id="memory-moves">' + state.moves + "</strong></span>" +
        '<span>Coppie: <strong id="memory-pairs">' + (state.matched.length / 2) + " / " +
        (state.cards.length / 2) + "</strong></span></div>";
      container.innerHTML = html;
      container.querySelectorAll(".memory-card").forEach(function (btn) {
        btn.addEventListener("click", function () {
          onFlip(Number(btn.getAttribute("data-i")));
        });
      });
    }

    function emitProgress() {
      if (ctx.onProgress) {
        ctx.onProgress({
          engineState: state,
          stats: {
            mosse: state.moves,
            coppie: state.matched.length / 2,
            totale: state.cards.length / 2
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

    function onFlip(index) {
      var result = flipCard(state, index);
      state = result.state;
      if (result.event === "ignored") return;
      paint();
      emitProgress();
      if (result.event === "mismatch") {
        state.lock = true;
        mismatchTimer = setTimeout(function () {
          state = resolveMismatch(state);
          state.lock = false;
          paint();
          emitProgress();
        }, 800);
      } else if (result.event === "complete") {
        finish();
      }
    }

    paint();
    emitProgress();
    if (state.complete) finish();

    return {
      getState: function () { return state; },
      destroy: function () {
        if (mismatchTimer) clearTimeout(mismatchTimer);
        container.innerHTML = "";
      }
    };
  }

  engines.memory = {
    id: "memory",
    ready: true,
    createState: createState,
    flipCard: flipCard,
    resolveMismatch: resolveMismatch,
    isComplete: isComplete,
    scoreFromState: scoreFromState,
    mount: mount
  };
})(typeof window !== "undefined" ? window : globalThis);
