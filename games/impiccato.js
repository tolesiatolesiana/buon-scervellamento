/**
 * Motore Impiccato (gioco bonus) — "Il giullare e la forca".
 *
 * Regole:
 *  - 1 giro da 5 parole (nomi di cinema e musica d'Asia), scelte da UNO dei 5 set
 *    assegnato in base al nickname (stesso nickname → stesso set).
 *  - Si giocano sempre tutte le 5 parole (niente fine anticipata, anche se con 3 perse
 *    non si può più arrivare alla soglia). Si supera il turno con almeno
 *    `passThreshold` (3) parole indovinate su 5.
 *  - Ogni parola ha 6 errori a disposizione. Sono errori: una lettera sbagliata
 *    e una risposta intera sbagliata. Al 6° errore la parola è persa.
 *    Ogni errore fa avanzare il giullare di un passo verso la forca.
 *  - Dopo la 2ª risposta intera sbagliata sulla parola corrente si attiva AIUTO:
 *    svela una lettera mancante (mai l'ultima), poi si ricarica per 60 secondi
 *    di TEMPO NETTO (in pausa la ricarica si ferma).
 *  - Classifica: parole indovinate (desc), poi tempo netto (asc).
 */
(function (root) {
  "use strict";
  var engines = root.GameEngines || (root.GameEngines = {});
  var Core = root.PiattaformaCore;

  var KEYBOARD = [
    ["Q", "W", "E", "R", "T", "Y", "U", "I", "O", "P"],
    ["A", "S", "D", "F", "G", "H", "J", "K", "L"],
    ["Z", "X", "C", "V", "B", "N", "M"]
  ];

  var DEFAULTS = {
    lives: 6,
    passThreshold: 3,
    helpAfterWrongAnswers: 2,
    helpCooldownSec: 60
  };

  var IMG_FORCA = "assets/impiccato_forca.webp";
  var IMG_GIULLARE = "assets/impiccato_giullare.webp";

  function cfg(data, key) {
    var v = data && data[key];
    return typeof v === "number" && isFinite(v) ? v : DEFAULTS[key];
  }

  /** Lettere A–Z senza accenti (le risposte non tengono conto di spazi, trattini, maiuscole). */
  function foldLetters(text) {
    var s = String(text == null ? "" : text).toUpperCase();
    if (s.normalize) s = s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    return s.replace(/[^A-Z]/g, "");
  }

  function lettersOf(word) {
    return foldLetters(word).split("");
  }

  function uniqueLetters(word) {
    var seen = {};
    return lettersOf(word).filter(function (c) {
      if (seen[c]) return false;
      seen[c] = true;
      return true;
    });
  }

  function pickSets(data) {
    if (data && Array.isArray(data.sets) && data.sets.length) return data.sets;
    if (data && Array.isArray(data.words)) return [{ id: "set-1", label: "Set 1", words: data.words }];
    return [{ id: "set-1", label: "Set 1", words: [] }];
  }

  /**
   * options.playerName → set assegnato; options.setIndex forza un set (test/anteprime).
   */
  function createState(data, options) {
    options = options || {};
    var sets = pickSets(data);
    var setIndex = typeof options.setIndex === "number"
      ? options.setIndex % sets.length
      : Core.assignSetIndex(options.playerName || "", sets.length, data && data.setOverrides);
    var set = sets[setIndex];
    var words = (set.words || []).map(function (w) {
      return { word: String(w.word || "").toUpperCase(), clue: w.clue || "" };
    });
    var livesMax = cfg(data, "lives");
    return {
      engine: "impiccato",
      setIndex: setIndex,
      setId: set.id || "set-" + (setIndex + 1),
      setLabel: set.label || "Set " + (setIndex + 1),
      words: words,
      index: 0,
      livesMax: livesMax,
      lives: livesMax,
      passThreshold: cfg(data, "passThreshold"),
      helpAfterWrongAnswers: cfg(data, "helpAfterWrongAnswers"),
      helpCooldownMs: cfg(data, "helpCooldownSec") * 1000,
      guessed: [],
      wrong: [],
      helped: [],
      wrongAnswersWord: 0,
      wrongAnswersTotal: 0,
      helpUsed: 0,
      helpReadyAtMs: 0,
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
      var f = foldLetters(ch);
      if (!f) return ch; /* spazi, trattini e simili sono sempre scoperti */
      return state.guessed.indexOf(f) !== -1 ? ch : "_";
    }).join("");
  }

  function missingLetters(state) {
    var w = currentWord(state);
    if (!w) return [];
    return uniqueLetters(w.word).filter(function (c) {
      return state.guessed.indexOf(c) === -1;
    });
  }

  function isWordGuessed(state) {
    return missingLetters(state).length === 0;
  }

  function copyState(state) {
    return Object.assign({}, state, {
      guessed: state.guessed.slice(),
      wrong: state.wrong.slice(),
      helped: state.helped.slice()
    });
  }

  function winWord(next, prev) {
    next.currentResolved = true;
    next.currentWon = true;
    next.wonWords = prev.wonWords + 1;
  }

  function addError(next, prev) {
    next.lives = prev.lives - 1;
    next.errors = prev.errors + 1;
    if (next.lives <= 0) {
      next.lives = 0;
      next.currentResolved = true;
      next.currentWon = false;
      next.lostWords = prev.lostWords + 1;
      return "word_lost";
    }
    return "miss";
  }

  function guessLetter(state, letter) {
    if (!state || state.complete || state.currentResolved) {
      return { state: state, event: "ignored" };
    }
    var ch = foldLetters(letter);
    if (ch.length !== 1 || state.guessed.indexOf(ch) !== -1 || state.wrong.indexOf(ch) !== -1) {
      return { state: state, event: "ignored" };
    }
    var w = currentWord(state);
    if (!w) return { state: state, event: "ignored" };

    var next = copyState(state);
    if (lettersOf(w.word).indexOf(ch) !== -1) {
      next.guessed.push(ch);
      if (isWordGuessed(next)) {
        winWord(next, state);
        return { state: next, event: "word_won" };
      }
      return { state: next, event: "hit" };
    }
    next.wrong.push(ch);
    return { state: next, event: addError(next, state) };
  }

  /** Tentativo di scrivere il nome intero. Se errato costa 1 errore e conta per l'AIUTO. */
  function guessWord(state, text) {
    if (!state || state.complete || state.currentResolved) {
      return { state: state, event: "ignored" };
    }
    var typed = foldLetters(text);
    if (!typed) return { state: state, event: "ignored" };
    var w = currentWord(state);
    if (!w) return { state: state, event: "ignored" };

    var next = copyState(state);
    if (typed === lettersOf(w.word).join("")) {
      next.guessed = uniqueLetters(w.word);
      winWord(next, state);
      return { state: next, event: "word_won" };
    }
    next.wrongAnswersWord = state.wrongAnswersWord + 1;
    next.wrongAnswersTotal = state.wrongAnswersTotal + 1;
    var ev = addError(next, state);
    return { state: next, event: ev === "word_lost" ? "word_lost" : "wrong_answer" };
  }

  /**
   * Stato del pulsante AIUTO. elapsedMs = tempo NETTO della partita:
   * in pausa non avanza, quindi la ricarica si ferma e riparte con il cronometro.
   */
  function helpStatus(state, elapsedMs) {
    var elapsed = Math.max(0, Number(elapsedMs) || 0);
    var need = state.helpAfterWrongAnswers;
    var res = {
      active: false,
      canUse: false,
      cooldownLeftMs: 0,
      wrongAnswersWord: state.wrongAnswersWord,
      remainingAttempts: Math.max(0, need - state.wrongAnswersWord),
      reason: ""
    };
    if (state.complete || state.currentResolved) { res.reason = "parola chiusa"; return res; }
    if (state.wrongAnswersWord < need) { res.reason = "bloccato"; return res; }
    res.active = true;
    res.cooldownLeftMs = Math.max(0, (state.helpReadyAtMs || 0) - elapsed);
    if (res.cooldownLeftMs > 0) { res.reason = "ricarica"; return res; }
    if (missingLetters(state).length < 2) { res.reason = "ultima lettera"; return res; }
    res.canUse = true;
    return res;
  }

  /** Svela una lettera mancante (mai l'ultima) e avvia la ricarica. */
  function useHelp(state, elapsedMs) {
    var st = helpStatus(state, elapsedMs);
    if (!st.canUse) return { state: state, event: "ignored", status: st };
    var missing = missingLetters(state);
    var pick = missing[(state.helpUsed + state.index * 3) % missing.length];
    var next = copyState(state);
    next.guessed.push(pick);
    next.helped.push(pick);
    next.helpUsed = state.helpUsed + 1;
    next.helpReadyAtMs = Math.max(0, Number(elapsedMs) || 0) + state.helpCooldownMs;
    return { state: next, event: "help", letter: pick };
  }

  function advance(state) {
    if (!state.currentResolved) return state;
    var nextIndex = state.index + 1;
    /* Il giro finisce solo dopo l'ultima parola, mai prima, anche se la soglia è già impossibile. */
    if (nextIndex >= state.words.length) {
      return Object.assign({}, state, { complete: true });
    }
    return Object.assign({}, state, {
      index: nextIndex,
      lives: state.livesMax,
      guessed: [],
      wrong: [],
      helped: [],
      wrongAnswersWord: 0,
      currentResolved: false,
      currentWon: false
    });
  }

  function isComplete(state) {
    return !!(state && state.complete);
  }

  function isPassed(state) {
    return state.wonWords >= state.passThreshold;
  }

  function scoreFromState(state, game, elapsedMs) {
    var base = Core.computeScore({
      scoringMode: game.scoringMode || "parole_e_tempo",
      elapsedMs: elapsedMs,
      risposteEsatte: state.wonWords,
      totaleDomande: state.words.length,
      errori: state.errors
    });
    base.paroleIndovinate = state.wonWords;
    base.superato = isPassed(state);
    base.setAssegnato = state.setIndex + 1;
    base.setId = state.setId;
    base.aiutiUsati = state.helpUsed;
    return base;
  }

  /* ——— Scena: giullare che cammina verso la forca ——— */

  function sceneHtml() {
    return '<div class="hangman-scene" id="hm-scene" data-step="0" style="--step:0" aria-hidden="true">' +
      '<div class="scene-sky"></div>' +
      '<img class="scene-forca" src="' + IMG_FORCA + '" alt="" draggable="false">' +
      '<div class="scene-mover" id="hm-mover">' +
        '<span class="scene-flip"><img class="scene-jester" id="hm-jester" src="' + IMG_GIULLARE + '" alt="" draggable="false"></span>' +
        '<span class="scene-burst" id="hm-burst"></span>' +
      "</div>" +
      '<div class="scene-ground"></div>' +
    "</div>";
  }

  function mount(container, ctx) {
    var game = ctx.game;
    var saved = ctx.savedState && ctx.savedState.engineState;
    var state = saved && saved.words
      ? Object.assign(createState(game.data, { setIndex: saved.setIndex || 0 }), saved)
      : createState(game.data, { playerName: ctx.playerName || "" });
    var data = game.data || {};
    var message = { kind: "", text: "" };
    var timers = [];
    var helpTick = null;
    var shownIndex = -1;
    var shownStep = -1;
    var freshStart = !(saved && saved.words) || (state.index === 0 && state.errors === 0 && state.wonWords === 0);

    function later(fn, ms) {
      var id = setTimeout(fn, ms);
      timers.push(id);
      return id;
    }

    function elapsed() {
      return ctx.getElapsedMs ? ctx.getElapsedMs() : 0;
    }

    container.innerHTML =
      '<div class="hangman">' +
        sceneHtml() +
        '<details class="hangman-rules"' + (freshStart ? " open" : "") + ">" +
          "<summary>Come si gioca</summary>" +
          "<ul>" +
            "<li>Hai <strong>" + state.words.length + " nomi</strong> di cinema e musica d'Asia: si giocano <strong>tutti</strong>, anche se ne indovini solo 1 o 2 (o nessuno). Per superare il turno ne servono almeno <strong>" + state.passThreshold + "</strong>.</li>" +
            "<li>Tocca le lettere oppure <strong>scrivi il nome intero</strong> nel campo.</li>" +
            "<li>Ogni errore (lettera sbagliata <em>o</em> nome intero sbagliato) fa avanzare il giullare di un passo verso la forca: al <strong>" + state.livesMax + "° errore</strong> la parola è persa.</li>" +
            "<li>Dopo <strong>" + state.helpAfterWrongAnswers + " nomi interi sbagliati</strong> sulla stessa parola si attiva <strong>AIUTO</strong>: svela una lettera, poi si ricarica per " + Math.round(state.helpCooldownMs / 1000) + " secondi di tempo netto (in pausa si ferma).</li>" +
            "<li>In classifica contano prima le parole indovinate, poi il tempo netto.</li>" +
          "</ul>" +
        "</details>" +
        '<div id="hm-body"></div>' +
      "</div>";

    var sceneEl = container.querySelector("#hm-scene");
    var jesterEl = container.querySelector("#hm-jester");
    var burstEl = container.querySelector("#hm-burst");
    var bodyEl = container.querySelector("#hm-body");

    function clearSceneClasses() {
      sceneEl.classList.remove("is-walking", "is-cheer", "is-oops", "is-static-oops", "is-static-cheer", "is-entering");
    }

    function setStep(step) {
      sceneEl.setAttribute("data-step", String(step));
      sceneEl.style.setProperty("--step", String(step));
    }

    /**
     * Aggiorna il giullare. animate=true quando lo stato cambia per un'azione;
     * false alla ripresa di una partita salvata (nessun movimento, posizione esatta).
     */
    function syncScene(event, animate) {
      var step = Math.min(state.livesMax, state.livesMax - state.lives);
      var newWord = state.index !== shownIndex;

      if (newWord || !animate) {
        clearSceneClasses();
        sceneEl.classList.add("no-move");
        setStep(step);
        void sceneEl.offsetWidth;
        sceneEl.classList.remove("no-move");
        if (animate && newWord && shownIndex !== -1) {
          sceneEl.classList.add("is-entering");
          later(function () { sceneEl.classList.remove("is-entering"); }, 900);
        }
        if (state.currentResolved) {
          sceneEl.classList.add(state.currentWon ? "is-static-cheer" : "is-static-oops");
        }
        shownIndex = state.index;
        shownStep = step;
        return;
      }

      if (step !== shownStep) {
        sceneEl.classList.remove("is-cheer", "is-oops", "is-static-oops", "is-static-cheer");
        sceneEl.classList.add("is-walking");
        setStep(step);
        shownStep = step;
        later(function () {
          sceneEl.classList.remove("is-walking");
          if (event === "word_lost") {
            sceneEl.classList.add("is-oops");
            burstEl.textContent = "Ops!";
          }
        }, 950);
      }
      if (event === "word_won") {
        sceneEl.classList.remove("is-oops", "is-static-oops", "is-static-cheer");
        sceneEl.classList.add("is-cheer");
        burstEl.textContent = "Evviva!";
      }
    }

    function helpButtonLabel(st) {
      if (!st.active) {
        return "AIUTO · si attiva dopo " + st.remainingAttempts +
          (st.remainingAttempts === 1 ? " errore" : " errori") + " di risposta";
      }
      if (st.cooldownLeftMs > 0) {
        return "AIUTO · ricarica " + Math.ceil(st.cooldownLeftMs / 1000) + " s";
      }
      if (!st.canUse) return "AIUTO · manca una sola lettera";
      return "AIUTO · svela una lettera";
    }

    function updateHelpButton() {
      var btn = bodyEl.querySelector("#hm-help");
      if (!btn) return;
      var st = helpStatus(state, elapsed());
      btn.disabled = !st.canUse;
      btn.textContent = helpButtonLabel(st);
      btn.classList.toggle("is-ready", st.canUse);
      btn.classList.toggle("is-charging", st.active && st.cooldownLeftMs > 0);
    }

    function paint() {
      var w = currentWord(state);
      var mask = maskOf(state);
      var isLast = state.index >= state.words.length - 1;
      var html = "";
      html += '<div class="hangman-meta">';
      html += '<p class="hangman-round">Parola ' + (state.index + 1) + " / " + state.words.length +
        ' · <span class="hangman-set">' + state.setLabel + "</span></p>";
      html += '<p class="hangman-clue">' + (w ? escapeText(w.clue) : "") + "</p>";
      html += '<p class="hangman-lives" aria-label="Errori rimasti">Errori rimasti: ' +
        "<strong>" + state.lives + " / " + state.livesMax + "</strong> " +
        '<span class="hearts">' + "♥".repeat(state.lives) +
        '<span class="lives-lost">' + "♥".repeat(Math.max(0, state.livesMax - state.lives)) + "</span></span></p>";
      html += "</div>";

      html += '<div class="hangman-word" aria-label="Parola da indovinare">' +
        mask.split("").map(function (ch) {
          if (ch === " ") return '<span class="letter-gap" aria-hidden="true"></span>';
          if (ch === "-") return '<span class="letter letter-dash">-</span>';
          var helped = ch !== "_" && state.helped.indexOf(foldLetters(ch)) !== -1;
          return '<span class="letter' + (ch === "_" ? " is-empty" : "") + (helped ? " is-helped" : "") + '">' +
            (ch === "_" ? "&nbsp;" : ch) + "</span>";
        }).join("") + "</div>";

      if (state.currentResolved) {
        html += '<div class="hangman-result ' + (state.currentWon ? "is-win" : "is-lose") + '">';
        html += state.currentWon
          ? "<p>Brava, è <strong>" + escapeText(w.word) + "</strong>!</p>"
          : "<p>Era <strong>" + escapeText(w.word) + "</strong>. Il giullare è saltato via: si va avanti!</p>";
        html += '<button type="button" class="btn btn-primary" id="hangman-next">' +
          (isLast ? "Vedi il risultato" : "Prossima parola") + "</button>";
        html += "</div>";
      } else {
        var st = helpStatus(state, elapsed());
        html += '<form class="hangman-answer" id="hm-form" autocomplete="off">' +
          '<label for="hm-input">Scrivi la risposta</label>' +
          '<div class="answer-row">' +
            '<input type="text" id="hm-input" inputmode="text" autocapitalize="characters" ' +
              'autocomplete="off" autocorrect="off" spellcheck="false" placeholder="Il nome intero…" maxlength="40">' +
            '<button type="submit" class="btn btn-primary" id="hm-submit">Prova</button>' +
          "</div>" +
          '<p class="answer-msg ' + (message.kind ? "is-" + message.kind : "") + '" id="hm-msg" role="status">' +
            escapeText(message.text) + "</p>" +
        "</form>";
        html += '<button type="button" class="btn hangman-help" id="hm-help"' + (st.canUse ? "" : " disabled") + ">" +
          helpButtonLabel(st) + "</button>";
      }

      html += '<div class="hangman-keys" role="group" aria-label="Tastiera">';
      KEYBOARD.forEach(function (row) {
        html += '<div class="key-row">';
        row.forEach(function (k) {
          var usedGood = state.guessed.indexOf(k) !== -1;
          var usedBad = state.wrong.indexOf(k) !== -1;
          var helped = state.helped.indexOf(k) !== -1;
          var cls = "key" + (usedGood ? " is-good" : "") + (usedBad ? " is-bad" : "") + (helped ? " is-help" : "");
          var dis = usedGood || usedBad || state.currentResolved || state.complete ? " disabled" : "";
          html += '<button type="button" class="' + cls + '" data-k="' + k + '"' + dis + ">" + k + "</button>";
        });
        html += "</div>";
      });
      html += "</div>";
      html += '<div class="game-stats">' +
        "<span>Indovinate: <strong>" + state.wonWords + " / " + state.words.length + "</strong>" +
        " (serve " + state.passThreshold + ")</span>" +
        "<span>Aiuti usati: <strong>" + state.helpUsed + "</strong></span></div>";
      bodyEl.innerHTML = html;

      bodyEl.querySelectorAll(".key").forEach(function (btn) {
        btn.addEventListener("click", function () { onLetter(btn.getAttribute("data-k")); });
      });
      var nextBtn = bodyEl.querySelector("#hangman-next");
      if (nextBtn) nextBtn.addEventListener("click", onAdvance);
      var form = bodyEl.querySelector("#hm-form");
      if (form) form.addEventListener("submit", onSubmitAnswer);
      var helpBtn = bodyEl.querySelector("#hm-help");
      if (helpBtn) helpBtn.addEventListener("click", onHelp);
    }

    function escapeText(s) {
      return String(s == null ? "" : s)
        .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    }

    function emitProgress() {
      if (ctx.onProgress) {
        ctx.onProgress({
          engineState: state,
          stats: { parole: state.wonWords, totale: state.words.length, errori: state.errors, aiuti: state.helpUsed }
        });
      }
    }

    function finish() {
      if (ctx.onComplete) ctx.onComplete(scoreFromState(state, game, elapsed()));
    }

    function after(result, text, kind) {
      state = result.state;
      if (result.event === "ignored") return false;
      message = { kind: kind || "", text: text || "" };
      syncScene(result.event, true);
      paint();
      emitProgress();
      if (state.complete) finish();
      return true;
    }

    function onLetter(letter) {
      var r = guessLetter(state, letter);
      var text = "";
      var kind = "";
      if (r.event === "miss") { text = "La lettera «" + foldLetters(letter) + "» non c'è: il giullare avanza di un passo."; kind = "bad"; }
      if (r.event === "word_lost") { kind = "bad"; }
      after(r, text, kind);
    }

    function onSubmitAnswer(ev) {
      ev.preventDefault();
      var input = bodyEl.querySelector("#hm-input");
      var typed = input ? input.value : "";
      var r = guessWord(state, typed);
      if (r.event === "ignored") {
        message = { kind: "", text: "Scrivi un nome prima di provare." };
        var m = bodyEl.querySelector("#hm-msg");
        if (m) m.textContent = message.text;
        return;
      }
      var text = "";
      var kind = "";
      if (r.event === "wrong_answer") {
        var left = Math.max(0, state.helpAfterWrongAnswers - r.state.wrongAnswersWord);
        text = left > 0
          ? "Non è «" + typed.trim() + "»: costa un errore. Ancora " + left + (left === 1 ? " risposta sbagliata" : " risposte sbagliate") + " e si attiva AIUTO."
          : "Non è «" + typed.trim() + "»: costa un errore. L'AIUTO è attivo!";
        kind = "bad";
      }
      after(r, text, kind);
      var again = bodyEl.querySelector("#hm-input");
      if (again && !state.currentResolved) again.focus();
    }

    function onHelp() {
      var r = useHelp(state, elapsed());
      if (r.event === "ignored") { updateHelpButton(); return; }
      after(r, "Aiuto: ti ho svelato la lettera «" + r.letter + "». Si ricarica tra " + Math.round(state.helpCooldownMs / 1000) + " secondi di tempo netto.", "ok");
    }

    function onAdvance() {
      message = { kind: "", text: "" };
      burstEl.textContent = "";
      state = advance(state);
      syncScene("advance", true);
      paint();
      emitProgress();
      if (state.complete) finish();
    }

    function onKey(ev) {
      if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
      var t = ev.target;
      if (t && t.tagName && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
      if (state.complete || state.currentResolved) return;
      var k = foldLetters(ev.key);
      if (k.length === 1 && ev.key.length === 1) onLetter(k);
    }

    document.addEventListener("keydown", onKey);
    helpTick = setInterval(updateHelpButton, 500);
    syncScene("restore", false);
    paint();
    emitProgress();
    if (state.complete) finish();

    return {
      getState: function () { return state; },
      destroy: function () {
        document.removeEventListener("keydown", onKey);
        if (helpTick) clearInterval(helpTick);
        timers.forEach(clearTimeout);
        container.innerHTML = "";
      }
    };
  }

  engines.impiccato = {
    id: "impiccato",
    ready: true,
    KEYBOARD: KEYBOARD,
    DEFAULTS: DEFAULTS,
    foldLetters: foldLetters,
    createState: createState,
    guessLetter: guessLetter,
    guessWord: guessWord,
    helpStatus: helpStatus,
    useHelp: useHelp,
    advance: advance,
    maskOf: maskOf,
    isComplete: isComplete,
    isPassed: isPassed,
    scoreFromState: scoreFromState,
    mount: mount
  };
})(typeof window !== "undefined" ? window : globalThis);
