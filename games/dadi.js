/**
 * Motore Dadi K-pop (gioco bonus) — "Chi c'è sul dado?".
 *
 * Regole:
 *  - 5 manche. In ogni manche compare UN dado 3D (cubo a 6 facce, CSS 3D) che gira di
 *    continuo per 10 secondi di TEMPO NETTO (in pausa il dado si ferma e il tabellone si
 *    nasconde). Il dado mostra tutte le facce a turno, due giri con ordine diverso.
 *  - Ogni faccia ha o il NOME di un gruppo K-pop in stampatello (testo) o una forma
 *    geometrica. Le facce-gruppo per dado sono da 0 a 6 (0 = dado di sole forme).
 *  - Nessun gruppo si ripete tra i 5 dadi.
 *  - Dopo i 10 secondi il dado sparisce: si scelgono, da un ELENCO FISSO (uguale in tutte le
 *    manche: tutti i 30 gruppi + «NON C'È»), i gruppi che erano sul dado. «NON C'È» è esclusivo.
 *  - Punti per manche: +1 per ogni gruppo giusto, −1 per ogni gruppo sbagliato selezionato
 *    (mai sotto zero). «NON C'È» corretto (dado di sole forme) vale 1; «NON C'È» su un dado
 *    che aveva gruppi, o gruppi scelti su un dado di sole forme, valgono 0.
 *  - Massimo punti per manche = max(1, gruppi sul dado). La generazione è deterministica per
 *    giocatrice+gioco (nickname → stessi dadi) ed è vincolata in modo che la somma dei punti
 *    massimi sia la stessa (15) per tutte: i punteggi sono confrontabili anche con dadi diversi.
 *  - Classifica: punti totali (desc), poi tempo netto (asc). Il tempo netto comprende i 10 secondi
 *    di osservazione, uguali per tutte.
 */
(function (root) {
  "use strict";
  var engines = root.GameEngines || (root.GameEngines = {});
  var Core = root.PiattaformaCore;

  var NONE_ID = "__NONE__";
  var NONE_LABEL = "NON C'È";

  var DEFAULTS = {
    rounds: 5,
    watchSec: 10,
    laps: 2,
    totalPoints: 15
  };

  /* Colori evidenziatore (facce) e pastello (forme). */
  var HIGHLIGHTERS = ["#fff200", "#39ff14", "#ff5fd2", "#ff9f1c", "#00e5ff"];
  var PASTELS = ["#ffb3c7", "#b8e0ff", "#c9f2c7", "#ffe5a0", "#e0c3fc", "#ffd3b6", "#b5eada"];

  /* Forme geometriche (viewBox 100×100). */
  var SHAPES = [
    { id: "cerchio", label: "cerchio", svg: '<circle cx="50" cy="50" r="34"/>' },
    { id: "triangolo", label: "triangolo", svg: '<polygon points="50,14 88,80 12,80"/>' },
    { id: "quadrato", label: "quadrato", svg: '<rect x="18" y="18" width="64" height="64" rx="4"/>' },
    { id: "stella", label: "stella", svg: '<polygon points="50,8 61,38 92,38 67,57 76,88 50,69 24,88 33,57 8,38 39,38"/>' },
    { id: "rombo", label: "rombo", svg: '<polygon points="50,8 88,50 50,92 12,50"/>' },
    { id: "esagono", label: "esagono", svg: '<polygon points="50,10 85,30 85,70 50,90 15,70 15,30"/>' },
    { id: "pentagono", label: "pentagono", svg: '<polygon points="50,10 90,40 75,88 25,88 10,40"/>' },
    { id: "croce", label: "croce", svg: '<polygon points="36,12 64,12 64,36 88,36 88,64 64,64 64,88 36,88 36,64 12,64 12,36 36,36"/>' }
  ];

  /*
   * Facce del cubo: 0 fronte, 1 destra, 2 retro, 3 sinistra, 4 sopra, 5 sotto.
   * place = rotateX(fx) rotateY(fy) applicata alla faccia; view = rotazione del cubo
   * (rotateX(rx) rotateY(ry)) che porta quella faccia di fronte, col testo dritto.
   */
  var FACE_PLACE = [
    { fx: 0, fy: 0 }, { fx: 0, fy: 90 }, { fx: 0, fy: 180 },
    { fx: 0, fy: -90 }, { fx: 90, fy: 0 }, { fx: -90, fy: 0 }
  ];
  var FACE_VIEW = [[0, 0], [0, -90], [0, -180], [0, 90], [-90, 0], [90, 0]];

  function num(data, key) {
    var v = data && data[key];
    return typeof v === "number" && isFinite(v) && v > 0 ? v : DEFAULTS[key];
  }

  function maxPoints(groupCount) {
    return Math.max(1, groupCount);
  }

  function wrap180(d) {
    return ((d + 180) % 360 + 360) % 360 - 180;
  }

  /** Elenco fisso delle risposte: i 30 gruppi in ordine alfabetico (poi «NON C'È»). */
  function answerList(data) {
    var groups = ((data && data.groups) || []).slice();
    groups.sort(function (a, b) { return a.localeCompare(b, "it"); });
    return groups;
  }

  /** Numero di facce-gruppo per dado: da 0 a 6, somma dei punti massimi = totalPoints. */
  function sampleCounts(rng, rounds, total) {
    for (var tries = 0; tries < 20000; tries++) {
      var counts = [];
      var sum = 0;
      for (var i = 0; i < rounds; i++) {
        var k = Math.floor(rng() * 7);
        counts.push(k);
        sum += maxPoints(k);
      }
      if (sum === total) return counts;
    }
    var even = [];
    for (var j = 0; j < rounds; j++) even.push(Math.round(total / rounds));
    return even;
  }

  /** Ordine con cui il dado mostra le facce: `laps` giri, ognuno con tutte e 6 le facce. */
  function makeViewOrder(rng, laps) {
    var order = [];
    for (var l = 0; l < laps; l++) {
      var lap = Core.shuffle([0, 1, 2, 3, 4, 5], rng);
      if (order.length && lap[0] === order[order.length - 1]) {
        lap.push(lap.shift());
      }
      order = order.concat(lap);
    }
    return order;
  }

  /** Angoli cumulativi (percorso più corto fra una faccia e la successiva). */
  function buildPath(order) {
    var out = [];
    var rx = 0;
    var ry = 0;
    order.forEach(function (face, i) {
      var t = FACE_VIEW[face];
      if (i === 0) {
        rx = t[0];
        ry = t[1];
      } else {
        rx += wrap180(t[0] - rx);
        ry += wrap180(t[1] - ry);
      }
      out.push([rx, ry]);
    });
    return out;
  }

  /** Orientazione del cubo a t ms dall'inizio dei `watchMs` di osservazione. */
  function rotationAt(path, tMs, watchMs, stepped) {
    var n = path.length;
    if (n === 1) return path[0];
    var u = Math.max(0, Math.min(1, tMs / watchMs));
    var p = u * (n - 1);
    var i = Math.min(n - 2, Math.floor(p));
    var f = p - i;
    if (stepped) return path[Math.min(n - 1, Math.floor(p + 1e-9))];
    /* sosta quasi ferma su ogni faccia (20% a inizio e fine), poi scorre con dolcezza */
    var g = f < 0.2 ? 0 : f > 0.8 ? 1 : (1 - Math.cos(Math.PI * (f - 0.2) / 0.6)) / 2;
    var a = path[i];
    var b = path[i + 1];
    return [a[0] + (b[0] - a[0]) * g, a[1] + (b[1] - a[1]) * g];
  }

  /**
   * options.playerName + options.gameId → seed deterministico; options.seed lo forza (test/anteprime).
   */
  function createState(data, options) {
    options = options || {};
    var rounds = Math.round(num(data, "rounds"));
    var watchMs = num(data, "watchSec") * 1000;
    var laps = Math.round(num(data, "laps"));
    var total = Math.round(num(data, "totalPoints"));
    var groups = ((data && data.groups) || []).slice();
    var seed = typeof options.seed === "number"
      ? options.seed >>> 0
      : Core.hashString(Core.normalizeNickname(options.playerName || "") + "|" + (options.gameId || "dadi"));
    var rng = Core.mulberry32(seed);

    var counts = sampleCounts(rng, rounds, total);
    var pool = Core.shuffle(groups, rng);
    var dice = counts.map(function (k) {
      var chosen = pool.splice(0, k);
      var slots = Core.shuffle([0, 1, 2, 3, 4, 5], rng);
      var groupSlots = slots.slice(0, k);
      var shapes = Core.shuffle(SHAPES.slice(), rng);
      var colors = Core.shuffle(HIGHLIGHTERS.concat([HIGHLIGHTERS[Math.floor(rng() * HIGHLIGHTERS.length)]]), rng);
      var gi = 0;
      var si = 0;
      var faces = [];
      for (var f = 0; f < 6; f++) {
        var isGroup = groupSlots.indexOf(f) !== -1;
        if (isGroup) {
          faces.push({ type: "group", label: chosen[gi++], color: colors[f] });
        } else {
          var sh = shapes[si++];
          faces.push({
            type: "shape",
            shape: sh.id,
            label: sh.label,
            color: colors[f],
            pastel: PASTELS[Math.floor(rng() * PASTELS.length)]
          });
        }
      }
      return { groups: chosen, faces: faces, order: makeViewOrder(rng, laps) };
    });

    return {
      engine: "dadi",
      seed: seed,
      rounds: rounds,
      watchMs: watchMs,
      noneLabel: NONE_LABEL,
      dice: dice,
      round: 0,
      phase: "ready",
      watchStartMs: null,
      selection: [],
      answers: [],
      points: 0,
      wrong: 0,
      totalPoints: dice.reduce(function (s, d) { return s + maxPoints(d.groups.length); }, 0),
      complete: false
    };
  }

  /**
   * Punti di una manche. selected: nomi dei gruppi e/o NONE_ID.
   * correct/wrong contano le selezioni giuste/sbagliate; points ≥ 0.
   */
  function scoreRound(die, selected) {
    var sel = (selected || []).filter(function (x, i, arr) { return arr.indexOf(x) === i; });
    var truth = die.groups || [];
    if (sel.indexOf(NONE_ID) !== -1) {
      var ok = truth.length === 0;
      return { correct: ok ? 1 : 0, wrong: ok ? 0 : 1, points: ok ? 1 : 0, max: maxPoints(truth.length), none: true };
    }
    var correct = sel.filter(function (g) { return truth.indexOf(g) !== -1; }).length;
    var wrong = sel.length - correct;
    return {
      correct: correct,
      wrong: wrong,
      points: Math.max(0, correct - wrong),
      max: maxPoints(truth.length),
      none: false
    };
  }

  /** Aggiunge/toglie una scelta; «NON C'È» è esclusivo. */
  function toggleSelection(selection, id) {
    var sel = (selection || []).slice();
    var at = sel.indexOf(id);
    if (at !== -1) {
      sel.splice(at, 1);
      return sel;
    }
    if (id === NONE_ID) return [NONE_ID];
    return sel.filter(function (x) { return x !== NONE_ID; }).concat([id]);
  }

  function copyState(state, patch) {
    return Object.assign({}, state, patch || {});
  }

  /** Conferma la risposta della manche corrente (serve almeno una scelta). */
  function submitAnswer(state) {
    if (!state || state.complete || state.phase !== "answer") return state;
    if (!state.selection.length) return state;
    var die = state.dice[state.round];
    var r = scoreRound(die, state.selection);
    var answers = state.answers.concat([{
      round: state.round,
      selected: state.selection.slice(),
      correct: r.correct,
      wrong: r.wrong,
      points: r.points,
      max: r.max
    }]);
    var nextRound = state.round + 1;
    var done = nextRound >= state.rounds;
    return copyState(state, {
      answers: answers,
      points: state.points + r.points,
      wrong: state.wrong + r.wrong,
      round: done ? state.round : nextRound,
      phase: done ? "done" : "ready",
      selection: [],
      watchStartMs: null,
      complete: done
    });
  }

  function scoreFromState(state, game, elapsedMs) {
    var base = Core.computeScore({
      scoringMode: (game && game.scoringMode) || "dadi",
      elapsedMs: elapsedMs,
      risposteEsatte: state.points,
      totaleDomande: state.totalPoints,
      errori: state.wrong
    });
    base.manche = state.answers.slice();
    return base;
  }

  /* ——— Disegno ——— */

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function nameScale(label) {
    var longest = String(label).split(/\s+/).reduce(function (m, w) { return Math.max(m, w.length); }, 1);
    var table = { 1: 0.3, 2: 0.3, 3: 0.3, 4: 0.26, 5: 0.22, 6: 0.19, 7: 0.17, 8: 0.15, 9: 0.13, 10: 0.125 };
    return table[longest] || 0.112;
  }

  function faceHtml(face, index) {
    var place = FACE_PLACE[index];
    var style = "background:" + face.color + ";" +
      "transform:rotateX(" + place.fx + "deg) rotateY(" + place.fy + "deg) translateZ(calc(var(--dice) / 2))";
    var inner;
    if (face.type === "group") {
      inner = '<span class="dice-name" style="font-size:calc(var(--dice) * ' + nameScale(face.label) + ')">' +
        esc(face.label) + "</span>";
    } else {
      var sh = SHAPES.filter(function (s) { return s.id === face.shape; })[0];
      inner = '<svg class="dice-shape" viewBox="0 0 100 100" aria-hidden="true" ' +
        'fill="' + face.pastel + '" stroke="#000" stroke-width="5" stroke-linejoin="round">' +
        sh.svg + "</svg>";
    }
    return '<div class="dice-face" data-face="' + index + '" data-type="' + face.type + '" style="' + style + '">' + inner + "</div>";
  }

  function cubeHtml(die) {
    return '<div class="dice-stage" id="dice-stage">' +
      '<div class="dice-cube" id="dice-cube">' +
      die.faces.map(faceHtml).join("") +
      "</div></div>";
  }

  function mount(container, ctx) {
    var game = ctx.game;
    var data = (game && game.data) || {};
    var saved = ctx.savedState && ctx.savedState.engineState;
    var state = saved && saved.dice && saved.dice.length
      ? Object.assign(createState(data, { seed: saved.seed || 1 }), saved)
      : createState(data, { playerName: ctx.playerName || "", gameId: game && game.id });
    var list = answerList(data);
    var raf = null;
    var cubeEl = null;
    var clockEl = null;
    var barEl = null;
    var lastLabel = "";
    var lastEmit = 0;
    var stepped = !!(root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)").matches);
    var destroyed = false;

    function elapsed() {
      return ctx.getElapsedMs ? ctx.getElapsedMs() : 0;
    }

    function emit() {
      lastEmit = elapsed();
      if (ctx.onProgress) {
        ctx.onProgress({
          engineState: state,
          stats: { manche: Math.min(state.round + 1, state.rounds), totale: state.rounds }
        });
      }
    }

    function headHtml() {
      return '<div class="dice-head"><span class="dice-round">Manche <strong>' +
        (state.round + 1) + "</strong> / " + state.rounds + "</span>" +
        '<span class="dice-dots" aria-hidden="true">' +
        state.dice.map(function (_, i) {
          return '<i class="' + (i < state.round || state.complete ? "is-done" : i === state.round ? "is-now" : "") + '"></i>';
        }).join("") + "</span></div>";
    }

    function paint() {
      cubeEl = null;
      clockEl = null;
      barEl = null;
      lastLabel = "";
      container.setAttribute("data-phase", state.phase);
      container.setAttribute("data-round", String(state.round + 1));
      var html = '<div class="dice-board" data-phase="' + state.phase + '">' + headHtml();
      if (state.phase === "ready") {
        html += '<div class="dice-ready">' +
          "<p class=\"dice-big\">Pronta per la manche " + (state.round + 1) + "?</p>" +
          "<p>Il dado gira per " + Math.round(state.watchMs / 1000) + " secondi, poi sparisce: guarda bene i gruppi sulle facce. Il cronometro corre.</p>" +
          '<button type="button" class="btn btn-primary" id="dice-go">▶ Via! Mostra il dado</button>' +
          "</div>";
      } else if (state.phase === "watch") {
        html += '<p class="dice-instruction">Guarda bene: quali <strong>gruppi</strong> compaiono sulle facce?</p>' +
          cubeHtml(state.dice[state.round]) +
          '<div class="dice-clock"><div class="dice-bar"><i id="dice-bar"></i></div>' +
          '<span id="dice-clock">' + Math.ceil(state.watchMs / 1000) + " s</span></div>";
      } else if (state.phase === "answer") {
        var sel = state.selection;
        var noneOn = sel.indexOf(NONE_ID) !== -1;
        html += '<p class="dice-question">Quali gruppi c\'erano su questo dado?</p>' +
          '<p class="dice-hint">Tocca tutti quelli che hai visto. Se c\'erano solo forme geometriche scegli «' + esc(NONE_LABEL) + "».</p>" +
          '<button type="button" class="dice-chip dice-chip-none' + (noneOn ? " is-on" : "") + '" data-id="' + NONE_ID + '" aria-pressed="' + noneOn + '">' + esc(NONE_LABEL) + "</button>" +
          '<div class="dice-chips" role="group" aria-label="Elenco dei gruppi">' +
          list.map(function (g) {
            var on = sel.indexOf(g) !== -1;
            return '<button type="button" class="dice-chip' + (on ? " is-on" : "") + '" data-id="' + esc(g) + '" aria-pressed="' + on + '">' + esc(g) + "</button>";
          }).join("") +
          "</div>" +
          '<div class="dice-confirm"><span id="dice-count">' + selectionText() + "</span>" +
          '<button type="button" class="btn btn-primary" id="dice-confirm"' + (sel.length ? "" : " disabled") + ">" +
          (state.round + 1 >= state.rounds ? "Conferma e finisci" : "Conferma e vai avanti") + "</button></div>";
      } else {
        html += '<p class="dice-big">Fatto! Calcolo il risultato…</p>';
      }
      html += "</div>";
      container.innerHTML = html;
      bind();
      if (state.phase === "answer") {
        var boardEl = container.querySelector(".dice-board");
        if (boardEl && boardEl.getBoundingClientRect().top < 0 && boardEl.scrollIntoView) boardEl.scrollIntoView({ block: "start", behavior: "auto" });
      }
      if (state.phase === "watch") {
        cubeEl = container.querySelector("#dice-cube");
        clockEl = container.querySelector("#dice-clock");
        barEl = container.querySelector("#dice-bar");
        applyRotation(0);
        keepStageVisible();
      }
    }

    /* Sul telefono il dado deve stare tutto nello schermo, senza scorrere mentre gira. */
    function keepStageVisible() {
      var stage = container.querySelector("#dice-stage");
      if (!stage || !stage.getBoundingClientRect) return;
      var r = stage.getBoundingClientRect();
      var clock = container.querySelector(".dice-clock");
      var bottom = clock ? clock.getBoundingClientRect().bottom : r.bottom;
      var vh = root.innerHeight || 0;
      if (vh && (bottom > vh - 8 || r.top < 8) && stage.scrollIntoView) {
        stage.scrollIntoView({ block: "center", behavior: "auto" });
      }
    }

    function selectionText() {
      var n = state.selection.length;
      if (!n) return "Nessuna scelta";
      if (state.selection.indexOf(NONE_ID) !== -1) return "«" + NONE_LABEL + "»";
      return n + (n === 1 ? " gruppo scelto" : " gruppi scelti");
    }

    function bind() {
      var go = container.querySelector("#dice-go");
      if (go) {
        go.addEventListener("click", function () {
          state = copyState(state, { phase: "watch", watchStartMs: elapsed(), selection: [] });
          paint();
          emit();
        });
      }
      var chips = container.querySelectorAll(".dice-chip");
      chips.forEach(function (chip) {
        chip.addEventListener("click", function () {
          if (state.phase !== "answer") return;
          state = copyState(state, { selection: toggleSelection(state.selection, chip.getAttribute("data-id")) });
          refreshChips();
          emit();
        });
      });
      var confirm = container.querySelector("#dice-confirm");
      if (confirm) {
        confirm.addEventListener("click", function () {
          if (state.phase !== "answer" || !state.selection.length) return;
          state = submitAnswer(state);
          if (state.complete) {
            paint();
            emit();
            finish();
          } else {
            paint();
            emit();
          }
        });
      }
    }

    function refreshChips() {
      container.querySelectorAll(".dice-chip").forEach(function (chip) {
        var on = state.selection.indexOf(chip.getAttribute("data-id")) !== -1;
        chip.classList.toggle("is-on", on);
        chip.setAttribute("aria-pressed", on ? "true" : "false");
      });
      var count = container.querySelector("#dice-count");
      if (count) count.textContent = selectionText();
      var confirm = container.querySelector("#dice-confirm");
      if (confirm) confirm.disabled = !state.selection.length;
    }

    function applyRotation(t) {
      if (!cubeEl) return;
      var die = state.dice[state.round];
      var path = buildPath(die.order);
      var rot = rotationAt(path, t, state.watchMs, stepped);
      cubeEl.style.transform = "rotateX(" + rot[0].toFixed(2) + "deg) rotateY(" + rot[1].toFixed(2) + "deg)";
    }

    function endWatch() {
      state = copyState(state, { phase: "answer", watchStartMs: null, selection: [] });
      paint();
      emit();
    }

    function tick() {
      if (destroyed) return;
      raf = root.requestAnimationFrame(tick);
      if (state.phase !== "watch" || !cubeEl) return;
      var el = elapsed();
      if (state.watchStartMs == null) {
        state = copyState(state, { watchStartMs: el });
        emit();
      }
      var t = Math.max(0, el - state.watchStartMs);
      if (t >= state.watchMs) {
        endWatch();
        return;
      }
      applyRotation(t);
      var left = Math.ceil((state.watchMs - t) / 1000);
      var label = left + " s";
      if (label !== lastLabel && clockEl) {
        clockEl.textContent = label;
        lastLabel = label;
      }
      if (barEl) barEl.style.width = (100 - (t / state.watchMs) * 100).toFixed(1) + "%";
      /* salvo ogni secondo: se si ricarica la pagina il dado riparte da qui, non da capo */
      if (el - lastEmit > 1000) emit();
    }

    function finish() {
      if (ctx.onComplete) ctx.onComplete(scoreFromState(state, game, elapsed()));
    }

    paint();
    emit();
    if (state.complete) {
      finish();
    } else if (root.requestAnimationFrame) {
      raf = root.requestAnimationFrame(tick);
    }

    return {
      getState: function () { return state; },
      destroy: function () {
        destroyed = true;
        if (raf && root.cancelAnimationFrame) root.cancelAnimationFrame(raf);
        container.innerHTML = "";
      }
    };
  }

  engines.dadi = {
    id: "dadi",
    ready: true,
    NONE_ID: NONE_ID,
    NONE_LABEL: NONE_LABEL,
    FACE_PLACE: FACE_PLACE,
    FACE_VIEW: FACE_VIEW,
    SHAPES: SHAPES,
    HIGHLIGHTERS: HIGHLIGHTERS,
    PASTELS: PASTELS,
    answerList: answerList,
    createState: createState,
    scoreRound: scoreRound,
    toggleSelection: toggleSelection,
    submitAnswer: submitAnswer,
    buildPath: buildPath,
    rotationAt: rotationAt,
    scoreFromState: scoreFromState,
    mount: mount
  };
})(typeof window !== "undefined" ? window : globalThis);
