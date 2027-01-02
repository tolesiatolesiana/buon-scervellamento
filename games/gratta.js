/**
 * Motore «Gratta e Vinci · La Fenice DFG» (3 gennaio 2027, 16:00–19:45).
 * Biglietto con 6 caselle glitterate sotto le lettere D, F, G (2 per lettera)
 * e la Fenice bonus centrale, bloccata finché le 6 caselle non sono completate.
 * Le 6 domande sono distribuite sulle caselle in ordine deterministico per nickname;
 * le 4 opzioni sono sempre mescolate in modo deterministico (nickname + ID domanda).
 * Punti: D +10/+15, F +15/+20, G +20/+25 (errore −5); Fenice +50 (errore −10).
 * Massimo 155, pavimento a 0. Spareggio: tempo netto.
 */
(function (root) {
  "use strict";

  var DEFAULT_KEY = "feniceDFG3gen27";
  var CELLS = [
    { id: "D1", letter: "D", points: 10, penalty: 5 },
    { id: "D2", letter: "D", points: 15, penalty: 5 },
    { id: "F1", letter: "F", points: 15, penalty: 5 },
    { id: "F2", letter: "F", points: 20, penalty: 5 },
    { id: "G1", letter: "G", points: 20, penalty: 5 },
    { id: "G2", letter: "G", points: 25, penalty: 5 }
  ];
  var BONUS = { id: "FENICE", letter: "Fenice", points: 50, penalty: 10 };
  var REVEAL_THRESHOLD = 0.52;

  function getCore() {
    if (root.PiattaformaCore) return root.PiattaformaCore;
    if (typeof require === "function") {
      try { return require("../core.js"); } catch (e) {}
    }
    return null;
  }

  function getArchivio() {
    if (root.GRATTA_ARCHIVIO) return root.GRATTA_ARCHIVIO;
    if (typeof require === "function") {
      try { return require("../data/gratta_archivio.js").GRATTA_ARCHIVIO; } catch (e) {}
    }
    return { domande: [], fenice: null };
  }

  function getRegole(data) {
    var base = root.GRATTA_REGOLE;
    if (!base && typeof require === "function") {
      try { base = require("../data/gratta_archivio.js").GRATTA_REGOLE; } catch (e) {}
    }
    return Object.assign({ version: 1, chiave: DEFAULT_KEY, cells: CELLS, bonus: BONUS, maxPoints: 155, revealThreshold: REVEAL_THRESHOLD, totalQuestions: 7 }, base || {}, data || {});
  }

  function fnv1a(str) {
    var h = 0x811c9dc5;
    var s = String(str == null ? "" : str);
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h >>> 0;
  }

  function mulberry32(seed) {
    var a = (seed >>> 0) || 1;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffleDet(list, rand) {
    var arr = list.slice();
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(rand() * (i + 1));
      var tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  function decode(hex, key) {
    if (!hex || typeof hex !== "string") return "";
    var bytes = [];
    for (var i = 0; i < hex.length; i += 2) bytes.push(parseInt(hex.slice(i, i + 2), 16));
    var out = new Uint8Array(bytes.length);
    var k = key || DEFAULT_KEY;
    for (var j = 0; j < bytes.length; j++) out[j] = bytes[j] ^ k.charCodeAt(j % k.length);
    try {
      return new TextDecoder("utf-8").decode(out);
    } catch (e) {
      var str = "";
      for (var n = 0; n < out.length; n++) str += String.fromCharCode(out[n]);
      return str;
    }
  }

  function normalizeNick(name) {
    var Core = getCore();
    if (Core && Core.normalizeNickname) return Core.normalizeNickname(name);
    var s = String(name == null ? "" : name).trim().toLowerCase();
    if (s.normalize) s = s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    return s.replace(/\s+/g, " ");
  }

  function normalizeAnswer(s) {
    var t = String(s == null ? "" : s).toUpperCase();
    if (t.normalize) t = t.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    return t.replace(/[^A-Z0-9+]/g, "");
  }

  function cellsOf(data) {
    var r = getRegole(data);
    return Array.isArray(r.cells) && r.cells.length === 6 ? r.cells : CELLS;
  }

  function bonusOf(data) {
    var r = getRegole(data);
    return r.bonus || BONUS;
  }

  function cellDef(cellId, data) {
    if (cellId === "FENICE") return bonusOf(data);
    var cells = cellsOf(data);
    for (var i = 0; i < cells.length; i++) if (cells[i].id === cellId) return cells[i];
    return null;
  }

  /** Domanda assegnata a una casella: permutazione deterministica delle 6 domande per nickname. */
  function assignment(playerName, data) {
    var arch = getArchivio();
    var ids = (arch.domande || []).map(function (d) { return d.id; });
    var order = shuffleDet(ids, mulberry32(fnv1a("gratta-caselle|" + normalizeNick(playerName))));
    var map = {};
    cellsOf(data).forEach(function (c, i) { map[c.id] = order[i]; });
    map.FENICE = arch.fenice ? arch.fenice.id : "fenice";
    return map;
  }

  function questionById(qid) {
    var arch = getArchivio();
    if (arch.fenice && arch.fenice.id === qid) return arch.fenice;
    var list = arch.domande || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === qid) return list[i];
    return null;
  }

  /** Testo decodificato della domanda e opzioni mescolate (deterministico: nickname + ID domanda). */
  function questionFor(playerName, qid, data) {
    var item = questionById(qid);
    if (!item) return null;
    var key = getRegole(data).chiave || DEFAULT_KEY;
    var opts = (item.o || []).map(function (h) { return decode(h, key); });
    var order = shuffleDet(opts.map(function (_, i) { return i; }), mulberry32(fnv1a("gratta-opzioni|" + normalizeNick(playerName) + "|" + qid)));
    return {
      id: qid,
      text: decode(item.q, key),
      options: order.map(function (i) { return opts[i]; }),
      h: item.h
    };
  }

  function isCorrect(qid, optionText) {
    var item = questionById(qid);
    if (!item) return false;
    return fnv1a(qid + "|" + normalizeAnswer(optionText)) === (item.h >>> 0);
  }

  function createState(data, opts) {
    opts = opts || {};
    var playerName = opts.playerName || "";
    var cells = {};
    cellsOf(data).forEach(function (c) {
      cells[c.id] = { revealed: false, answered: false, correct: null, choice: null, delta: 0 };
    });
    cells.FENICE = { revealed: false, answered: false, correct: null, choice: null, delta: 0 };
    return {
      kind: "gratta",
      version: 1,
      player: normalizeNick(playerName),
      assign: assignment(playerName, data),
      cells: cells,
      active: null,
      feedback: null,
      complete: false
    };
  }

  function clone(state) {
    return JSON.parse(JSON.stringify(state));
  }

  function lettersDone(state, data) {
    return cellsOf(data).every(function (c) { return state.cells[c.id] && state.cells[c.id].answered; });
  }

  function countAnswered(state, data) {
    return cellsOf(data).filter(function (c) { return state.cells[c.id] && state.cells[c.id].answered; }).length;
  }

  function phoenixUnlocked(state, data) {
    return lettersDone(state, data);
  }

  function canScratch(state, cellId, data) {
    if (!state || state.complete) return false;
    var cell = state.cells[cellId];
    if (!cell || cell.revealed) return false;
    if (state.active) return false;
    if (cellId === "FENICE" && !phoenixUnlocked(state, data)) return false;
    return true;
  }

  function revealCell(state, cellId, data) {
    if (!canScratch(state, cellId, data)) return state;
    var st = clone(state);
    st.cells[cellId].revealed = true;
    st.active = cellId;
    st.feedback = null;
    return st;
  }

  /** Risponde alla domanda aperta sulla casella. optionIndex si riferisce alle opzioni mescolate. */
  function answer(state, cellId, optionIndex, data, playerName) {
    if (!state || state.active !== cellId) return { state: state, event: "invalid" };
    var st = clone(state);
    var cell = st.cells[cellId];
    if (!cell || !cell.revealed || cell.answered) return { state: state, event: "invalid" };
    var qid = st.assign[cellId];
    var q = questionFor(playerName != null ? playerName : st.player, qid, data);
    if (!q || optionIndex < 0 || optionIndex >= q.options.length) return { state: state, event: "invalid" };
    var def = cellDef(cellId, data);
    var chosen = q.options[optionIndex];
    var ok = isCorrect(qid, chosen);
    cell.answered = true;
    cell.correct = ok;
    cell.choice = chosen;
    cell.delta = ok ? def.points : -def.penalty;
    st.active = null;
    st.feedback = { cellId: cellId, correct: ok, delta: cell.delta, choice: chosen };
    if (cellId === "FENICE") st.complete = true;
    return { state: st, event: ok ? "correct" : "wrong", correct: ok, delta: cell.delta };
  }

  function rawScore(state, data) {
    var total = 0;
    Object.keys(state.cells || {}).forEach(function (k) {
      var c = state.cells[k];
      if (c && c.answered) total += Number(c.delta) || 0;
    });
    return total;
  }

  function currentScore(state, data) {
    return Math.max(0, rawScore(state, data));
  }

  function stats(state) {
    var esatte = 0, errori = 0;
    Object.keys(state.cells || {}).forEach(function (k) {
      var c = state.cells[k];
      if (c && c.answered) {
        if (c.correct) esatte += 1; else errori += 1;
      }
    });
    return { esatte: esatte, errori: errori };
  }

  function scoreFromState(state, game, elapsedMs) {
    var Core = getCore();
    var data = game && game.data;
    var s = stats(state);
    var score = Core.computeScore({
      scoringMode: (game && game.scoringMode) || "tempo_e_risposte",
      elapsedMs: elapsedMs,
      risposteEsatte: s.esatte,
      totaleDomande: 7,
      errori: s.errori
    });
    score.punteggio = currentScore(state, data);
    score.gratta = true;
    score.scoringMode = (game && game.scoringMode) || "tempo_e_risposte";
    score.formula = "Punti delle caselle: D +10/+15, F +15/+20, G +20/+25 (errore −5); Fenice bonus +50 (errore −10). Massimo 155, minimo 0. A parità di punteggio vince il tempo netto più breve.";
    return score;
  }

  function escapeHtml(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function signed(n) {
    return (n > 0 ? "+" : n < 0 ? "−" : "") + Math.abs(n);
  }

  /* ————————————————————————————————————————————————————————————————
   * Patina glitterata su <canvas>
   * ———————————————————————————————————————————————————————————————— */
  function paintCoating(ctx, w, h, seed, phoenix) {
    var g = ctx.createLinearGradient(0, 0, w, h);
    if (phoenix) {
      g.addColorStop(0, "#7a1230");
      g.addColorStop(0.25, "#d94a3a");
      g.addColorStop(0.45, "#ffd27a");
      g.addColorStop(0.6, "#f08a3c");
      g.addColorStop(0.8, "#b8203f");
      g.addColorStop(1, "#5e0d28");
    } else {
      g.addColorStop(0, "#8a5a12");
      g.addColorStop(0.22, "#e8b64a");
      g.addColorStop(0.42, "#fff1b8");
      g.addColorStop(0.55, "#f2c45c");
      g.addColorStop(0.75, "#c9822a");
      g.addColorStop(1, "#7a3e10");
    }
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    /* riflesso diagonale metallico */
    var sheen = ctx.createLinearGradient(0, h, w, 0);
    sheen.addColorStop(0.35, "rgba(255,255,255,0)");
    sheen.addColorStop(0.5, "rgba(255,255,255,0.38)");
    sheen.addColorStop(0.62, "rgba(255,255,255,0)");
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, w, h);
    /* brillantini fissi */
    var rand = mulberry32(seed);
    var n = Math.round((w * h) / 55);
    for (var i = 0; i < n; i++) {
      var x = rand() * w, y = rand() * h, r = 0.6 + rand() * 1.5;
      var t = rand();
      ctx.fillStyle = t < 0.45 ? "rgba(255,255,240," + (0.55 + rand() * 0.45) + ")"
        : t < 0.75 ? "rgba(255,214,120," + (0.5 + rand() * 0.4) + ")"
        : "rgba(255,120,150," + (0.45 + rand() * 0.4) + ")";
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    /* bordo interno */
    ctx.strokeStyle = "rgba(90,40,5,0.55)";
    ctx.lineWidth = 3;
    ctx.strokeRect(1.5, 1.5, w - 3, h - 3);
  }

  function mount(container, ctx) {
    var data = ctx.game && ctx.game.data;
    var playerName = ctx.playerName || "";
    var saved = ctx.savedState && ctx.savedState.engineState;
    var state = (saved && saved.kind === "gratta" && saved.cells && saved.cells.FENICE && saved.assign)
      ? saved
      : createState(data, { playerName: playerName });
    if (state.player !== normalizeNick(playerName) && !(saved && saved.kind === "gratta")) {
      state = createState(data, { playerName: playerName });
    }
    var threshold = Number(getRegole(data).revealThreshold) || REVEAL_THRESHOLD;
    var completedNotified = false;
    var scratches = {};
    var rafId = null;
    var destroyed = false;
    var reduceMotion = false;
    try { reduceMotion = !!(root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)").matches); } catch (e) {}

    function progress() { if (ctx.onProgress) ctx.onProgress(); }

    function finishIfDone() {
      if (state.complete && !completedNotified) {
        completedNotified = true;
        if (ctx.freezeTimer) ctx.freezeTimer();
        var elapsed = ctx.getElapsedMs ? ctx.getElapsedMs() : 0;
        var score = scoreFromState(state, ctx.game, elapsed);
        if (ctx.onComplete) ctx.onComplete(score);
      }
    }

    function cellInnerHtml(cellId) {
      var def = cellDef(cellId, data);
      var c = state.cells[cellId];
      var label = cellId === "FENICE" ? "Fenice bonus" : cellId;
      if (c.answered) {
        return '<div class="gratta-under is-answered ' + (c.correct ? "is-ok" : "is-ko") + '">' +
          '<span class="gratta-under-label">' + escapeHtml(label) + "</span>" +
          '<span class="gratta-under-result">' + (c.correct ? "✔ Esatta" : "✘ Errata") + "</span>" +
          '<span class="gratta-under-delta">' + signed(c.delta) + " pt</span>" +
          "</div>";
      }
      if (cellId === "FENICE" && !phoenixUnlocked(state, data)) {
        return '<img class="gratta-fenice-img is-locked" src="assets/gratta/fenice.webp" alt="" draggable="false" />' +
          '<div class="gratta-lock"><span class="gratta-lock-icon" aria-hidden="true">🔒</span><span>Si sblocca dopo D, F e G</span></div>';
      }
      if (cellId === "FENICE") {
        return '<img class="gratta-fenice-img" src="assets/gratta/fenice.webp" alt="" draggable="false" />' +
          '<div class="gratta-under gratta-under-fenice"><span class="gratta-under-label">Fenice bonus</span><span class="gratta-under-delta">+' + def.points + " pt</span></div>";
      }
      return '<div class="gratta-under">' +
        '<span class="gratta-under-label">' + escapeHtml(label) + "</span>" +
        '<span class="gratta-under-delta">+' + def.points + " pt</span>" +
        '<span class="gratta-under-pen">errore −' + def.penalty + "</span>" +
        "</div>";
    }

    function cellHtml(cellId) {
      var c = state.cells[cellId];
      var locked = cellId === "FENICE" && !phoenixUnlocked(state, data);
      var scratchable = canScratch(state, cellId, data) || (state.active === cellId);
      var showCanvas = !c.revealed && !locked;
      var cls = "gratta-cell" + (cellId === "FENICE" ? " gratta-cell-fenice" : "") + (locked ? " is-locked" : "") +
        (c.revealed ? " is-revealed" : "") + (c.answered ? " is-answered" : "") + (state.active === cellId ? " is-active" : "");
      var name = cellId === "FENICE" ? "Fenice bonus" : "Casella " + cellId;
      return '<div class="' + cls + '" data-cell="' + cellId + '">' +
        '<div class="gratta-cell-inner">' + cellInnerHtml(cellId) + "</div>" +
        (showCanvas ? '<canvas class="gratta-canvas" data-cell="' + cellId + '" aria-label="' + escapeHtml(name) + ': gratta per scoprire"></canvas>' : "") +
        (showCanvas && !state.active ? '<button type="button" class="gratta-reveal-btn" data-reveal="' + cellId + '" aria-label="Svela subito la ' + escapeHtml(name.toLowerCase()) + '">Svela subito</button>' : "") +
        (c.revealed && !c.answered && state.active !== cellId ? '<button type="button" class="gratta-open-btn" data-open="' + cellId + '">Apri la domanda</button>' : "") +
        "</div>";
    }

    function letterHtml(letter) {
      var cells = cellsOf(data).filter(function (c) { return c.letter === letter; });
      var done = cells.filter(function (c) { return state.cells[c.id].answered; }).length;
      return '<section class="gratta-letter' + (done === cells.length ? " is-done" : "") + '" aria-label="Lettera ' + letter + '">' +
        '<div class="gratta-letter-head"><span class="gratta-letter-big">' + letter + '</span><span class="gratta-letter-count">' + done + "/" + cells.length + "</span></div>" +
        '<div class="gratta-letter-cells">' + cells.map(function (c) { return cellHtml(c.id); }).join("") + "</div>" +
        "</section>";
    }

    function questionHtml() {
      if (!state.active) return "";
      var cellId = state.active;
      var qid = state.assign[cellId];
      var q = questionFor(playerName, qid, data);
      if (!q) return "";
      var def = cellDef(cellId, data);
      var title = cellId === "FENICE" ? "🔥 Domanda Fenice bonus" : "Casella " + cellId + " · lettera " + def.letter;
      var letters = ["A", "B", "C", "D"];
      return '<div class="gratta-modal" role="dialog" aria-modal="true" aria-labelledby="gratta-q-text">' +
        '<div class="gratta-question' + (cellId === "FENICE" ? " is-fenice" : "") + '">' +
          '<div class="gratta-q-head"><span class="gratta-q-cell">' + title + "</span>" +
          '<span class="gratta-q-points">Esatta <strong>+' + def.points + "</strong> · errore <strong>−" + def.penalty + "</strong></span></div>" +
          '<p class="gratta-q-text" id="gratta-q-text">' + escapeHtml(q.text) + "</p>" +
          '<div class="gratta-options">' + q.options.map(function (o, i) {
            return '<button type="button" class="gratta-option" data-opt="' + i + '"><span class="gratta-option-letter">' + letters[i] + '</span><span class="gratta-option-text">' + escapeHtml(o) + "</span></button>";
          }).join("") + "</div>" +
          '<p class="gratta-q-note">Scegli una sola risposta: non si può cambiare.</p>' +
        "</div></div>";
    }

    function feedbackHtml() {
      var f = state.feedback;
      if (!f || state.active) return "";
      var label = f.cellId === "FENICE" ? "Fenice bonus" : "Casella " + f.cellId;
      var unlocked = f.cellId !== "FENICE" && lettersDone(state, data) && !state.cells.FENICE.answered;
      return '<div class="gratta-feedback ' + (f.correct ? "is-ok" : "is-ko") + '" role="status">' +
        "<strong>" + escapeHtml(label) + ": " + (f.correct ? "risposta esatta!" : "risposta sbagliata.") + "</strong> " +
        "<span>" + signed(f.delta) + " punti</span>" +
        (unlocked ? '<span class="gratta-feedback-unlock">🔥 La Fenice si è illuminata: ora puoi grattarla!</span>' : "") +
        "</div>";
    }

    function recapHtml() {
      var ids = cellsOf(data).map(function (c) { return c.id; }).concat(["FENICE"]);
      return '<ul class="gratta-recap">' + ids.map(function (id) {
        var c = state.cells[id];
        var label = id === "FENICE" ? "Fenice bonus" : id;
        return "<li class=\"" + (c.correct ? "is-ok" : "is-ko") + "\"><span>" + escapeHtml(label) + "</span><span>" + (c.correct ? "✔" : "✘") + " " + signed(c.delta) + " pt</span></li>";
      }).join("") + "</ul>";
    }

    function render() {
      stopLoop();
      scratches = {};
      var done = countAnswered(state, data);
      var unlocked = phoenixUnlocked(state, data);
      var html = '<div class="gratta-wrap">';
      html += '<div class="gratta-statusbar">' +
        '<div class="gratta-stat"><span class="gratta-stat-k">Punteggio</span><span class="gratta-stat-v" id="gratta-score">' + currentScore(state, data) + " pt</span></div>" +
        '<div class="gratta-stat"><span class="gratta-stat-k">Caselle D · F · G</span><span class="gratta-stat-v">' + done + " / 6</span></div>" +
        '<div class="gratta-stat"><span class="gratta-stat-k">Fenice bonus</span><span class="gratta-stat-v">' + (state.cells.FENICE.answered ? "Completata" : unlocked ? "Sbloccata 🔥" : "🔒 Bloccata") + "</span></div>" +
        "</div>";

      if (state.complete) {
        var s = stats(state);
        html += '<div class="gratta-ticket is-complete">' +
          '<div class="gratta-ticket-head"><p class="gratta-kicker">Gratta e Vinci</p><h3 class="gratta-title">La Fenice DFG</h3></div>' +
          '<img class="gratta-fenice-img gratta-fenice-final" src="assets/gratta/fenice.webp" alt="La Fenice DFG" />' +
          '<p class="gratta-final-score">Punteggio finale: <strong>' + currentScore(state, data) + " punti</strong> su 155</p>" +
          '<p class="gratta-final-meta">Risposte esatte: ' + s.esatte + " su 7 · errori: " + s.errori + "</p>" +
          recapHtml() +
          "</div></div>";
        container.innerHTML = html;
        finishIfDone();
        return;
      }

      html += '<div class="gratta-ticket">' +
        '<div class="gratta-ticket-head">' +
          '<p class="gratta-kicker">✦ Gratta e Vinci ✦</p>' +
          '<h3 class="gratta-title">La Fenice DFG</h3>' +
          '<p class="gratta-hint">Gratta le caselle glitterate con il dito o con il mouse: sotto c\'è la domanda!</p>' +
        "</div>" +
        feedbackHtml() +
        '<div class="gratta-main"><div class="gratta-letters">' + letterHtml("D") + letterHtml("F") + letterHtml("G") + "</div>" +
        '<div class="gratta-fenice-zone' + (unlocked ? " is-unlocked" : " is-locked") + '">' +
          '<p class="gratta-fenice-title">' + (unlocked ? "🔥 Fenice bonus sbloccata: grattala!" : "🔒 Fenice bonus · completa D, F e G per sbloccarla") + "</p>" +
          cellHtml("FENICE") +
        "</div></div>" +
        '<p class="gratta-legend">D: +10 / +15 · F: +15 / +20 · G: +20 / +25 · errore −5 &nbsp;|&nbsp; Fenice: +50 · errore −10</p>' +
        "</div>";
      html += questionHtml();
      html += "</div>";
      container.innerHTML = html;
      setupCanvases();
      bindEvents();
    }

    /* ——— canvas ——— */
    function setupCanvases() {
      var list = container.querySelectorAll("canvas.gratta-canvas");
      Array.prototype.forEach.call(list, function (cv) {
        var cellId = cv.getAttribute("data-cell");
        initScratch(cv, cellId);
      });
      if (list.length && !reduceMotion) startLoop();
    }

    function initScratch(cv, cellId) {
      var rect = cv.getBoundingClientRect();
      var w = Math.max(40, Math.round(rect.width));
      var h = Math.max(40, Math.round(rect.height));
      var dpr = Math.min(2, root.devicePixelRatio || 1);
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
      var ctx2 = cv.getContext("2d");
      ctx2.setTransform(dpr, 0, 0, dpr, 0, 0);
      var coat = document.createElement("canvas");
      coat.width = cv.width;
      coat.height = cv.height;
      var cctx = coat.getContext("2d");
      cctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      paintCoating(cctx, w, h, fnv1a("glitter|" + cellId), cellId === "FENICE");
      var rand = mulberry32(fnv1a("sparkle|" + cellId));
      var sparks = [];
      var ns = Math.max(8, Math.round((w * h) / 1400));
      for (var i = 0; i < ns; i++) sparks.push({ x: rand() * w, y: rand() * h, p: rand() * Math.PI * 2, s: 2 + rand() * 3 });
      var sc = { cv: cv, ctx: ctx2, coat: coat, w: w, h: h, dpr: dpr, sparks: sparks, cellId: cellId, drawing: false, last: null, moved: 0, lastCheck: 0, done: false };
      scratches[cellId] = sc;
      drawScratch(sc, 0);
      bindScratch(sc);
    }

    function drawScratch(sc, t) {
      var c = sc.ctx;
      c.save();
      c.globalCompositeOperation = "source-over";
      c.clearRect(0, 0, sc.w, sc.h);
      c.drawImage(sc.coat, 0, 0, sc.w, sc.h);
      /* brillantini che scintillano */
      c.globalCompositeOperation = "source-atop";
      sc.sparks.forEach(function (sp) {
        var tw = reduceMotion ? 0.6 : (Math.sin(t / 380 + sp.p) + 1) / 2;
        if (tw < 0.35) return;
        var a = (tw - 0.35) / 0.65;
        c.strokeStyle = "rgba(255,255,255," + (0.35 + 0.6 * a) + ")";
        c.lineWidth = 1.2;
        var s = sp.s * (0.6 + 0.6 * a);
        c.beginPath();
        c.moveTo(sp.x - s, sp.y); c.lineTo(sp.x + s, sp.y);
        c.moveTo(sp.x, sp.y - s); c.lineTo(sp.x, sp.y + s);
        c.stroke();
      });
      c.restore();
    }

    function startLoop() {
      if (rafId || !root.requestAnimationFrame) return;
      var step = function (t) {
        rafId = null;
        if (destroyed) return;
        Object.keys(scratches).forEach(function (k) { if (!scratches[k].done) drawScratch(scratches[k], t || 0); });
        rafId = root.requestAnimationFrame(step);
      };
      rafId = root.requestAnimationFrame(step);
    }

    function stopLoop() {
      if (rafId && root.cancelAnimationFrame) root.cancelAnimationFrame(rafId);
      rafId = null;
    }

    function pos(sc, ev) {
      var r = sc.cv.getBoundingClientRect();
      return { x: (ev.clientX - r.left) * (sc.w / (r.width || sc.w)), y: (ev.clientY - r.top) * (sc.h / (r.height || sc.h)) };
    }

    function erase(sc, a, b) {
      var c = sc.coat.getContext("2d");
      var radius = sc.cellId === "FENICE" ? 24 : 17;
      c.save();
      c.globalCompositeOperation = "destination-out";
      c.lineCap = "round";
      c.lineJoin = "round";
      c.lineWidth = radius * 2;
      c.strokeStyle = "rgba(0,0,0,1)";
      c.fillStyle = "rgba(0,0,0,1)";
      c.beginPath();
      if (a) {
        c.moveTo(a.x, a.y);
        c.lineTo(b.x, b.y);
        c.stroke();
      } else {
        c.arc(b.x, b.y, radius, 0, Math.PI * 2);
        c.fill();
      }
      c.restore();
      drawScratch(sc, (root.performance && performance.now()) || 0);
    }

    function scratchedRatio(sc) {
      var c = sc.coat.getContext("2d");
      var img;
      try { img = c.getImageData(0, 0, sc.coat.width, sc.coat.height); } catch (e) { return 0; }
      var d = img.data;
      var total = 0, clear = 0;
      var stride = 4 * 4;
      for (var i = 3; i < d.length; i += stride) {
        total++;
        if (d[i] < 40) clear++;
      }
      return total ? clear / total : 0;
    }

    function burst(cellId) {
      var cell = container.querySelector('.gratta-cell[data-cell="' + cellId + '"]');
      if (!cell) return;
      var box = document.createElement("div");
      box.className = "gratta-burst";
      box.setAttribute("aria-hidden", "true");
      for (var i = 0; i < 14; i++) {
        var s = document.createElement("span");
        var ang = (Math.PI * 2 * i) / 14;
        var dist = 40 + (i % 3) * 18;
        s.style.setProperty("--dx", Math.round(Math.cos(ang) * dist) + "px");
        s.style.setProperty("--dy", Math.round(Math.sin(ang) * dist) + "px");
        s.style.animationDelay = (i % 4) * 40 + "ms";
        box.appendChild(s);
      }
      cell.appendChild(box);
    }

    function doReveal(cellId) {
      if (!canScratch(state, cellId, data)) return;
      var sc = scratches[cellId];
      if (sc) sc.done = true;
      state = revealCell(state, cellId, data);
      progress();
      var cell = container.querySelector('.gratta-cell[data-cell="' + cellId + '"]');
      var cv = cell && cell.querySelector("canvas.gratta-canvas");
      if (cv) {
        cv.classList.add("is-fading");
        burst(cellId);
        setTimeout(function () { if (!destroyed) render(); }, reduceMotion ? 50 : 650);
      } else {
        render();
      }
    }

    function bindScratch(sc) {
      var cv = sc.cv;
      cv.addEventListener("pointerdown", function (ev) {
        if (!canScratch(state, sc.cellId, data)) return;
        ev.preventDefault();
        sc.drawing = true;
        sc.moved = 0;
        try { cv.setPointerCapture(ev.pointerId); } catch (e) {}
        var p = pos(sc, ev);
        sc.last = p;
        erase(sc, null, p);
      });
      cv.addEventListener("pointermove", function (ev) {
        if (!sc.drawing) return;
        ev.preventDefault();
        var p = pos(sc, ev);
        if (sc.last) sc.moved += Math.abs(p.x - sc.last.x) + Math.abs(p.y - sc.last.y);
        erase(sc, sc.last, p);
        sc.last = p;
        var now = Date.now();
        if (now - sc.lastCheck > 120) {
          sc.lastCheck = now;
          if (scratchedRatio(sc) >= threshold) {
            sc.drawing = false;
            doReveal(sc.cellId);
          }
        }
      });
      function end(ev) {
        if (!sc.drawing) return;
        sc.drawing = false;
        sc.last = null;
        if (scratchedRatio(sc) >= threshold) doReveal(sc.cellId);
      }
      cv.addEventListener("pointerup", end);
      cv.addEventListener("pointercancel", end);
      cv.addEventListener("dblclick", function (ev) {
        ev.preventDefault();
        doReveal(sc.cellId);
      });
    }

    function bindEvents() {
      Array.prototype.forEach.call(container.querySelectorAll("[data-reveal]"), function (b) {
        b.addEventListener("click", function () { doReveal(b.getAttribute("data-reveal")); });
      });
      Array.prototype.forEach.call(container.querySelectorAll("[data-open]"), function (b) {
        b.addEventListener("click", function () {
          var id = b.getAttribute("data-open");
          if (state.cells[id] && state.cells[id].revealed && !state.cells[id].answered && !state.active) {
            state.active = id;
            progress();
            render();
          }
        });
      });
      Array.prototype.forEach.call(container.querySelectorAll(".gratta-option"), function (b) {
        b.addEventListener("click", function () {
          if (!state.active) return;
          var res = answer(state, state.active, Number(b.getAttribute("data-opt")), data, playerName);
          if (res.event === "invalid") return;
          state = res.state;
          progress();
          render();
          var fb = container.querySelector(".gratta-feedback");
          if (fb && fb.scrollIntoView) {
            try { fb.scrollIntoView({ block: "nearest", behavior: reduceMotion ? "auto" : "smooth" }); } catch (e) {}
          }
        });
      });
      var first = container.querySelector(".gratta-option");
      if (first && state.active) {
        try { first.focus({ preventScroll: true }); } catch (e) {}
      }
    }

    render();

    var onResize = function () {
      if (destroyed || state.complete) return;
      /* ridimensiona solo se cambia davvero la larghezza (evita loop su mobile per la barra URL) */
      var changed = Object.keys(scratches).some(function (k) {
        var r = scratches[k].cv.getBoundingClientRect();
        return Math.abs(Math.round(r.width) - scratches[k].w) > 2;
      });
      if (changed && !state.active) render();
    };
    if (root.addEventListener) root.addEventListener("resize", onResize);

    return {
      getState: function () { return state; },
      destroy: function () {
        destroyed = true;
        stopLoop();
        if (root.removeEventListener) root.removeEventListener("resize", onResize);
        container.innerHTML = "";
      }
    };
  }

  var engine = {
    ready: true,
    CELLS: CELLS,
    BONUS: BONUS,
    REVEAL_THRESHOLD: REVEAL_THRESHOLD,
    fnv1a: fnv1a,
    decode: decode,
    normalizeAnswer: normalizeAnswer,
    assignment: assignment,
    questionFor: questionFor,
    isCorrect: isCorrect,
    createState: createState,
    canScratch: canScratch,
    revealCell: revealCell,
    answer: answer,
    lettersDone: lettersDone,
    phoenixUnlocked: phoenixUnlocked,
    currentScore: currentScore,
    rawScore: rawScore,
    stats: stats,
    scoreFromState: scoreFromState,
    mount: mount
  };

  root.GameEngines = root.GameEngines || {};
  root.GameEngines.gratta = engine;
  if (typeof module !== "undefined" && module.exports) module.exports = engine;
})(typeof window !== "undefined" ? window : globalThis);
