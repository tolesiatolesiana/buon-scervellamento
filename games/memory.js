/**
 * Motore Memory a 3 step progressivi (gioco normale, 25–27 dic).
 *   Step 1: 10 tessere (5 coppie)  — Simbolo K-pop B/N ↔ Nome gruppo
 *   Step 2: 20 tessere (10 coppie) — Ritratto attore ↔ Nome attore
 *   Step 3: 30 tessere (15 coppie) — Fotogramma drama ↔ Titolo drama
 *
 * Punteggio:
 *   - Ogni coppia giusta = +1 punto (coppie, max 30).
 *   - Ogni 3 coppie giuste di seguito (senza errori in mezzo; la serie riparte
 *     da 0 dopo un errore, dopo aver preso il +1 e all'inizio di ogni step)
 *     = +1 punto bonus (bonusCombo, tenuto separato).
 *   - Totale = coppie + bonusCombo.
 *
 * Anti-spoiler: nessun nome o pairId negli attributi DOM, alt o aria-label.
 */
(function (root) {
  "use strict";
  var engines = root.GameEngines || (root.GameEngines = {});
  var Core = root.PiattaformaCore;

  var DEFAULT_STEPS = [
    {
      id: "kpop",
      num: 1,
      title: "Step 1 · Gruppi K-pop",
      shortTitle: "K-pop",
      subtitle: "Abbina ogni simbolo in bianco e nero al nome del gruppo",
      pairs: 5,
      colsMobile: 2,
      colsDesktop: 5,
      aspect: "square"
    },
    {
      id: "attori",
      num: 2,
      title: "Step 2 · Attori d'Asia",
      shortTitle: "Attori",
      subtitle: "Abbina ogni ritratto al nome dell'attore o dell'attrice",
      pairs: 10,
      colsMobile: 4,
      colsDesktop: 5,
      aspect: "square"
    },
    {
      id: "drama",
      num: 3,
      title: "Step 3 · Fotogrammi Drama",
      shortTitle: "Drama",
      subtitle: "Abbina ogni scena al titolo del drama",
      pairs: 15,
      colsMobile: 5,
      colsDesktop: 6,
      aspect: "wide"
    }
  ];

  function getArchive(data) {
    if (data && data.archive) return data.archive;
    if (root.MEMORY_ARCHIVIO) return root.MEMORY_ARCHIVIO;
    return { kpop: [], attori: [], drama: [] };
  }

  function getStepsConfig(data) {
    if (data && Array.isArray(data.steps) && data.steps.length) return data.steps;
    return DEFAULT_STEPS;
  }

  function deriveSeed(options) {
    if (options && typeof options.seed === "number" && isFinite(options.seed)) {
      return options.seed >>> 0;
    }
    var name = String((options && options.playerName) || "ospite").trim().toLowerCase();
    return Core.hashString(name + "|memory-2026-12-24");
  }

  function buildStepCards(stepCfg, pool, rng) {
    var shuffledPool = Core.shuffle(pool.slice(), rng);
    var count = Math.min(stepCfg.pairs, shuffledPool.length);
    var chosen = shuffledPool.slice(0, count);
    var cards = [];
    chosen.forEach(function (item, i) {
      var key = stepCfg.num + "-" + i;
      cards.push({
        uid: key + "-i",
        pairKey: key,
        kind: "img",
        img: item.img
      });
      cards.push({
        uid: key + "-t",
        pairKey: key,
        kind: "text",
        label: item.label
      });
    });
    return Core.shuffle(cards, rng);
  }

  function createState(data, options) {
    var archive = getArchive(data);
    var stepsCfg = getStepsConfig(data);
    var seed = deriveSeed(options);
    var rng = Core.mulberry32(seed);

    var steps = stepsCfg.map(function (cfg) {
      var pool = archive[cfg.id] || [];
      var cards = buildStepCards(cfg, pool, rng);
      return {
        id: cfg.id,
        num: cfg.num,
        title: cfg.title,
        shortTitle: cfg.shortTitle || cfg.title,
        subtitle: cfg.subtitle || "",
        colsMobile: cfg.colsMobile || 4,
        colsDesktop: cfg.colsDesktop || 5,
        aspect: cfg.aspect || "square",
        totalPairs: cards.length / 2,
        cards: cards,
        matched: []
      };
    });

    var totalPairsAll = steps.reduce(function (acc, s) { return acc + s.totalPairs; }, 0);

    return {
      engine: "memory",
      version: 2,
      seed: seed,
      steps: steps,
      stepIndex: 0,
      flipped: [],
      stepComplete: false,
      coppie: 0,
      totalPairs: totalPairsAll,
      streak: 0,
      bonusCombo: 0,
      moves: 0,
      errori: 0,
      lock: false,
      complete: false
    };
  }

  function currentStep(state) {
    return (state && state.steps && state.steps[state.stepIndex]) || null;
  }

  function flipCard(state, index) {
    if (!state || state.complete || state.stepComplete || state.lock) {
      return { state: state, event: "ignored" };
    }
    var step = currentStep(state);
    if (!step) return { state: state, event: "ignored" };
    if (index < 0 || index >= step.cards.length) return { state: state, event: "ignored" };
    if (step.matched.indexOf(index) !== -1) return { state: state, event: "ignored" };
    if (state.flipped.indexOf(index) !== -1) return { state: state, event: "ignored" };
    if (state.flipped.length >= 2) return { state: state, event: "ignored" };

    var nextFlipped = state.flipped.concat([index]);
    var next = Object.assign({}, state, {
      flipped: nextFlipped
    });

    if (nextFlipped.length < 2) {
      return { state: next, event: "flip", cardIndex: index };
    }

    var a = nextFlipped[0];
    var b = nextFlipped[1];
    var cardA = step.cards[a];
    var cardB = step.cards[b];
    next.moves = (state.moves || 0) + 1;

    if (cardA.pairKey === cardB.pairKey) {
      var newSteps = state.steps.slice();
      var newMatched = step.matched.concat([a, b]);
      newSteps[state.stepIndex] = Object.assign({}, step, { matched: newMatched });
      next.steps = newSteps;
      next.flipped = [];
      next.coppie = (state.coppie || 0) + 1;

      var newStreak = (state.streak || 0) + 1;
      var earnedBonus = false;
      if (newStreak >= 3) {
        next.bonusCombo = (state.bonusCombo || 0) + 1;
        next.streak = 0;
        earnedBonus = true;
      } else {
        next.streak = newStreak;
      }

      var finishedStep = newMatched.length === step.cards.length;
      if (finishedStep) {
        var isLastStep = state.stepIndex >= state.steps.length - 1;
        if (isLastStep) {
          next.stepComplete = true;
          next.complete = true;
          return { state: next, event: "complete", matched: [a, b], earnedBonus: earnedBonus };
        }
        next.stepComplete = true;
        return { state: next, event: "step_complete", matched: [a, b], earnedBonus: earnedBonus };
      }

      return { state: next, event: "match", matched: [a, b], earnedBonus: earnedBonus };
    }

    // Mismatch: reset streak, increment errori
    next.errori = (state.errori || 0) + 1;
    next.streak = 0;
    return { state: next, event: "mismatch", flipped: [a, b] };
  }

  function resolveMismatch(state) {
    if (!state) return state;
    return Object.assign({}, state, { flipped: [] });
  }

  function advanceStep(state) {
    if (!state || !state.stepComplete || state.complete) return state;
    if (state.stepIndex >= state.steps.length - 1) return state;
    return Object.assign({}, state, {
      stepIndex: state.stepIndex + 1,
      flipped: [],
      stepComplete: false,
      streak: 0,
      lock: false
    });
  }

  function isComplete(state) {
    return !!(state && state.complete);
  }

  function scoreFromState(state, game, elapsedMs) {
    var coppie = Math.max(0, Number(state && state.coppie) || 0);
    var totalPairs = Math.max(1, Number(state && state.totalPairs) || 30);
    var bonusCombo = Math.max(0, Number(state && state.bonusCombo) || 0);
    var errori = Math.max(0, Number(state && state.errori) || 0);
    var base = Core.computeScore({
      scoringMode: (game && game.scoringMode) || "memory",
      elapsedMs: elapsedMs,
      risposteEsatte: coppie,
      totaleDomande: totalPairs,
      bonusCombo: bonusCombo,
      errori: errori
    });
    base.memory = true;
    base.coppie = coppie;
    base.bonusCombo = bonusCombo;
    return base;
  }

  function escapeHtml(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function isValidSavedState(saved) {
    return !!(saved && saved.version === 2 && Array.isArray(saved.steps) && saved.steps.length === 3);
  }

  function mount(container, ctx) {
    var game = ctx.game;
    var saved = ctx.savedState && ctx.savedState.engineState;
    var state = isValidSavedState(saved)
      ? saved
      : createState(game.data, { playerName: ctx.playerName, seed: ctx.options && ctx.options.seed });

    var mismatchTimer = null;
    var toastTimer = null;
    var toastMsg = "";
    var lastMatchIndices = [];

    function showToast(msg, ms) {
      toastMsg = msg;
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(function () {
        toastMsg = "";
        var el = container.querySelector(".memory-toast");
        if (el) el.classList.remove("is-visible");
      }, ms || 1900);
    }

    function renderPreviewSlot(card, slotLabel, stepAspect) {
      if (!card) {
        return '<div class="memory-preview-slot is-empty">' +
          '<span class="memory-preview-placeholder">' + escapeHtml(slotLabel) + "</span>" +
        "</div>";
      }
      if (card.kind === "img") {
        return '<div class="memory-preview-slot is-img aspect-' + escapeHtml(stepAspect) + '" data-zoom="' + escapeHtml(card.img) + '" role="button" tabindex="0" aria-label="Ingrandisci immagine">' +
          '<img src="' + escapeHtml(card.img) + '" alt="Carta immagine" draggable="false" />' +
        "</div>";
      }
      return '<div class="memory-preview-slot is-text">' +
        '<span class="memory-preview-text">' + escapeHtml(card.label) + "</span>" +
      "</div>";
    }

    function paint() {
      var step = currentStep(state);
      if (!step) return;
      var totale = state.coppie + state.bonusCombo;

      var stepsBarHtml = '<div class="memory-steps-bar" aria-label="Avanzamento step">';
      state.steps.forEach(function (s, idx) {
        var cls = "memory-step-pill";
        if (idx < state.stepIndex || (idx === state.stepIndex && state.stepComplete)) cls += " is-done";
        else if (idx === state.stepIndex) cls += " is-active";
        stepsBarHtml += '<span class="' + cls + '">' +
          (idx < state.stepIndex || (idx === state.stepIndex && state.stepComplete) ? "✓ " : "") +
          s.num + ". " + escapeHtml(s.shortTitle) + " (" + (s.totalPairs * 2) + ")" +
        "</span>";
      });
      stepsBarHtml += "</div>";

      var hudHtml =
        '<div class="memory-hud">' +
          '<div class="memory-stat"><span class="k">Coppie</span><span class="v">' + state.coppie + " / " + state.totalPairs + "</span></div>" +
          '<div class="memory-stat is-bonus"><span class="k">Bonus 3×</span><span class="v">+' + state.bonusCombo + "</span></div>" +
          '<div class="memory-stat is-total"><span class="k">Totale</span><span class="v">' + totale + "</span></div>" +
          '<div class="memory-stat is-streak' + (state.streak === 2 ? " is-hot" : "") + '"><span class="k">Serie</span><span class="v">🔥 ' + state.streak + "/3</span></div>" +
        "</div>";

      var headHtml =
        '<div class="memory-step-head">' +
          "<h3>" + escapeHtml(step.title) + "</h3>" +
          "<p>" + escapeHtml(step.subtitle) + " · <strong>" + (step.matched.length / 2) + "/" + step.totalPairs + "</strong> coppie in questo step</p>" +
        "</div>";

      // Enlarged preview of currently flipped cards (or last matched pair)
      var previewCards = [];
      if (state.flipped.length > 0) {
        previewCards = state.flipped.map(function (i) { return step.cards[i]; });
      } else if (lastMatchIndices.length === 2) {
        previewCards = lastMatchIndices.map(function (i) { return step.cards[i]; });
      }
      var previewHtml =
        '<div class="memory-preview" aria-live="polite">' +
          renderPreviewSlot(previewCards[0], "1ª carta", step.aspect) +
          '<span class="memory-preview-vs" aria-hidden="true">↔</span>' +
          renderPreviewSlot(previewCards[1], "2ª carta", step.aspect) +
        "</div>";

      var toastHtml = '<div class="memory-toast' + (toastMsg ? " is-visible" : "") + '" role="status" aria-live="polite">' +
        escapeHtml(toastMsg) +
      "</div>";

      var boardClass = "memory-board memory-step-" + step.num + " aspect-" + step.aspect;
      var boardHtml = '<div class="' + boardClass + '" style="--cols-m:' + step.colsMobile + ";--cols-d:" + step.colsDesktop + '">';
      step.cards.forEach(function (card, idx) {
        var isMatched = step.matched.indexOf(idx) !== -1;
        var isFlipped = isMatched || state.flipped.indexOf(idx) !== -1;
        var isMismatch = !isMatched && state.flipped.length === 2 && state.flipped.indexOf(idx) !== -1;
        var cls = "memory-card";
        if (isFlipped) cls += " is-flipped";
        if (isMatched) cls += " is-matched";
        if (isMismatch) cls += " is-mismatch";
        if (card.kind === "img") cls += " is-img-card";
        else cls += " is-text-card";

        var frontInner = card.kind === "img"
          ? '<img class="memory-thumb" src="' + escapeHtml(card.img) + '" alt="Carta immagine" draggable="false" loading="eager" />'
          : '<span class="memory-label">' + escapeHtml(card.label) + "</span>";

        boardHtml +=
          '<button type="button" class="' + cls + '" data-idx="' + idx + '" aria-label="' + (isFlipped ? "Carta scoperta" : "Carta coperta") + '">' +
            '<span class="memory-face memory-back" aria-hidden="true">✦</span>' +
            '<span class="memory-face memory-front">' + frontInner + "</span>" +
          "</button>";
      });
      boardHtml += "</div>";

      var transitionHtml = "";
      if (state.stepComplete && !state.complete) {
        var nextStep = state.steps[state.stepIndex + 1];
        transitionHtml =
          '<div class="memory-next-banner">' +
            "<h4>🎉 " + escapeHtml(step.title) + " completato!</h4>" +
            "<p>Coppie: <strong>" + state.coppie + "/" + state.totalPairs + "</strong> · Bonus 3×: <strong>+" + state.bonusCombo + "</strong> · Totale: <strong>" + totale + "</strong></p>" +
            '<button type="button" class="btn btn-primary" id="btn-memory-next-step">Passa a ' + escapeHtml(nextStep.title) + " (" + (nextStep.totalPairs * 2) + " tessere) →</button>" +
          "</div>";
      }

      container.innerHTML =
        '<div class="memory-wrap">' +
          stepsBarHtml +
          hudHtml +
          headHtml +
          previewHtml +
          toastHtml +
          transitionHtml +
          boardHtml +
        "</div>";

      container.querySelectorAll(".memory-card").forEach(function (btn) {
        btn.addEventListener("click", function () {
          handleFlip(Number(btn.getAttribute("data-idx")));
        });
      });

      container.querySelectorAll("img").forEach(function (img) {
        img.addEventListener("contextmenu", function (e) { e.preventDefault(); });
      });

      container.querySelectorAll("[data-zoom]").forEach(function (el) {
        el.addEventListener("click", function () { openZoom(el.getAttribute("data-zoom"), null); });
      });

      var nextBtn = container.querySelector("#btn-memory-next-step");
      if (nextBtn) {
        nextBtn.addEventListener("click", function () {
          lastMatchIndices = [];
          state = advanceStep(state);
          ctx.onProgress(state);
          paint();
        });
      }
    }

    var zoomEl = null;
    var zoomOnClose = null;
    function closeZoom() {
      if (!zoomEl) return;
      if (zoomEl.parentNode) zoomEl.parentNode.removeChild(zoomEl);
      zoomEl = null;
      document.removeEventListener("keydown", onZoomKey, true);
      var cb = zoomOnClose; zoomOnClose = null;
      if (cb) cb();
    }
    function onZoomKey(e) {
      if (e.key === "Escape" || e.key === "Enter" || e.key === " " || e.key === "Spacebar") {
        e.preventDefault(); e.stopPropagation(); closeZoom();
      }
    }
    function openZoom(src, onClose, badge) {
      if (zoomEl) closeZoom();
      zoomOnClose = onClose || null;
      var el = document.createElement("div");
      el.className = "memory-zoom";
      el.setAttribute("role", "dialog");
      el.setAttribute("aria-modal", "true");
      el.setAttribute("aria-label", "Immagine in primo piano");
      el.innerHTML = '<div class="memory-zoom-box">' +
        '<img src="' + escapeHtml(src) + '" alt="Carta immagine ingrandita" draggable="false" />' +
        (badge ? '<span class="memory-zoom-badge">' + escapeHtml(badge) + "</span>" : "") +
        '<span class="memory-zoom-hint">Tocca per chiudere</span></div>';
      el.addEventListener("click", function (e) { e.preventDefault(); closeZoom(); });
      var im = el.querySelector("img");
      im.addEventListener("contextmenu", function (e) { e.preventDefault(); });
      document.body.appendChild(el);
      zoomEl = el;
      document.addEventListener("keydown", onZoomKey, true);
    }

    function handleFlip(index) {
      if (mismatchTimer || zoomEl) return;
      var flippedCard = (currentStep(state) || { cards: [] }).cards[index];
      var res = flipCard(state, index);
      if (res.event === "ignored") return;
      state = res.state;

      var isImg = flippedCard && flippedCard.kind === "img";
      if (res.event === "flip") {
        lastMatchIndices = [];
        paint();
        if (isImg) openZoom(flippedCard.img, null);
        return;
      }

      if (res.event === "match" || res.event === "step_complete" || res.event === "complete") {
        lastMatchIndices = res.matched || [];
        if (res.earnedBonus) {
          showToast("🔥 3 coppie di fila! +1 punto bonus!", 2200);
        } else if (res.event === "step_complete") {
          showToast("✨ Step completato!", 2000);
        } else {
          showToast("✓ Coppia trovata! (+1)", 1200);
        }
        ctx.onProgress(state);
        paint();
        if (isImg && res.event !== "complete") openZoom(flippedCard.img, null, "✓ Coppia trovata!");
        if (res.event === "complete") {
          setTimeout(function () {
            ctx.onComplete(scoreFromState(state, game, ctx.getElapsedMs()));
          }, 550);
        }
        return;
      }

      if (res.event === "mismatch") {
        lastMatchIndices = [];
        paint();
        var flipBack = function (delay) {
          mismatchTimer = setTimeout(function () {
            mismatchTimer = null;
            state = resolveMismatch(state);
            ctx.onProgress(state);
            paint();
          }, delay);
        };
        if (isImg) {
          mismatchTimer = -1; /* blocca i tocchi finché il primo piano è aperto */
          openZoom(flippedCard.img, function () { flipBack(450); });
        } else {
          flipBack(900);
        }
      }
    }

    paint();
    return {
      getState: function () { return state; },
      destroy: function () {
        if (mismatchTimer && mismatchTimer !== -1) clearTimeout(mismatchTimer);
        zoomOnClose = null; closeZoom();
        if (toastTimer) clearTimeout(toastTimer);
      }
    };
  }

  engines.memory = {
    ready: true,
    DEFAULT_STEPS: DEFAULT_STEPS,
    createState: createState,
    flipCard: flipCard,
    resolveMismatch: resolveMismatch,
    advanceStep: advanceStep,
    isComplete: isComplete,
    scoreFromState: scoreFromState,
    mount: mount
  };
})(typeof window !== "undefined" ? window : globalThis);
