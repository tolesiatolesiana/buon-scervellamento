/**
 * Motore Puzzle (gioco NORMALE, 5–6 dicembre) — "Il fotogramma frantumato".
 *
 * Regole:
 *  - 3 immagini a rotazione (still di film/serie asiatici recenti): ogni giocatrice ne riceve
 *    UNA in base al nickname (stesso nickname → stessa immagine, anche ricaricando).
 *    `imageOverrides` in config.js forza l'immagine a una giocatrice (numeri 1-based).
 *  - All'avvio l'immagine si frantuma in 30 pezzi (griglia 6×5, forme a incastro tipo
 *    jigsaw) che si sparpagliano nel «vassoio» sotto il riquadro.
 *  - Pezzi MAGNETICI: trascinato vicino al suo posto, il pezzo si aggancia e resta fissato.
 *    Funziona con mouse e touch (pointer events, touch-action: none sui pezzi).
 *  - AIUTO: sistema da solo un pezzo. Il primo è disponibile dopo 3 minuti di tempo netto,
 *    poi si ricarica per 5 minuti di tempo netto (in pausa si ferma), al massimo 5 aiuti.
 *  - A puzzle ricomposto il cronometro si ferma: compare un INDIZIO e si indovina il titolo
 *    (3 tentativi, confronto tollerante). Risposta giusta → stella ⭐. Il tempo per
 *    indovinare NON conta. Poi si rivelano titolo, anno e piattaforma.
 *  - Classifica: prima chi ha la stella, poi il TEMPO EFFETTIVO più basso =
 *    tempo netto + 60 secondi per ogni aiuto usato; i non completati restano in fondo.
 *    A parità di stella e tempo, meno aiuti, poi chi ha inviato prima.
 *  - Stato (posizioni, pezzi, aiuti, tentativi sul titolo, tempo) salvato in localStorage:
 *    si riprende anche giorni dopo, anche a metà della domanda sul titolo.
 */
(function (root) {
  "use strict";
  var engines = root.GameEngines || (root.GameEngines = {});
  var Core = root.PiattaformaCore;

  var DEFAULTS = {
    cols: 6,
    rows: 5,
    aspect: 1.5,
    firstHelpAfterSec: 180,
    helpCooldownSec: 300,
    helpMax: 5,
    helpPenaltySec: 60,
    guessMax: 3
  };

  /* Le forme a incastro sono uguali per tutte le giocatrici. */
  var EDGE_SEED = 20261205;
  var SNAP_FACTOR = 0.6; /* raggio di aggancio = 0.6 × lato corto del pezzo */

  function cfg(data, key) {
    var v = data && data[key];
    return typeof v === "number" && isFinite(v) ? v : DEFAULTS[key];
  }

  /* ——— Geometria (tutto in «unità tavolo»: 1 = larghezza del riquadro) ——— */

  function geometry(src) {
    var cols = src.cols, rows = src.rows, aspect = src.aspect;
    var boardH = 1 / aspect;
    var pw = 1 / cols;
    var ph = boardH / rows;
    var cellH = ph * 1.22;
    var trayTop = boardH + 0.075;
    var trayH = rows * cellH;
    return {
      cols: cols, rows: rows, aspect: aspect,
      boardH: boardH, pw: pw, ph: ph,
      tab: 0.23 * Math.max(pw, ph),
      cellH: cellH, trayTop: trayTop, trayH: trayH,
      tableH: trayTop + trayH + 0.02,
      snap: SNAP_FACTOR * Math.min(pw, ph)
    };
  }

  function homeOf(g, p) {
    return { x: p.col * g.pw, y: p.row * g.ph };
  }

  /* ——— Forme a incastro (deterministiche) ——— */

  /** edges[id] = { top, right, bottom, left } con 0 = piatto, 1 = sporge, -1 = incavo. */
  function buildEdges(cols, rows, seed) {
    var rnd = Core.mulberry32(seed == null ? EDGE_SEED : seed);
    var edges = [];
    var i, c, r;
    for (i = 0; i < cols * rows; i++) edges.push({ top: 0, right: 0, bottom: 0, left: 0 });
    for (r = 0; r < rows; r++) {
      for (c = 0; c < cols; c++) {
        var id = r * cols + c;
        if (c < cols - 1) {
          var tr = rnd() < 0.5 ? 1 : -1;
          edges[id].right = tr;
          edges[id + 1].left = -tr;
        }
        if (r < rows - 1) {
          var tb = rnd() < 0.5 ? 1 : -1;
          edges[id].bottom = tb;
          edges[id + cols].top = -tb;
        }
      }
    }
    return edges;
  }

  function n2(v) { return Math.round(v * 100) / 100; }

  /**
   * Percorso SVG (px) del pezzo in coordinate locali: il corpo occupa
   * [t, t+w] × [t, t+h], i margini t ospitano le linguette.
   */
  function jigsawPath(w, h, t, e) {
    var x0 = t, y0 = t, x1 = t + w, y1 = t + h;
    var d = "M" + n2(x0) + " " + n2(y0);
    function edge(px, py, dx, dy, len, type) {
      /* normale uscente (senso orario in coordinate schermo): (dy, -dx) */
      var nx = dy, ny = -dx;
      var ex = px + dx * len, ey = py + dy * len;
      if (!type) return " L" + n2(ex) + " " + n2(ey);
      function pt(u, v) {
        return n2(px + dx * u * len + nx * v * len * type) + " " + n2(py + dy * u * len + ny * v * len * type);
      }
      var r = n2(0.09 * len);
      return " L" + pt(0.36, 0) +
        " C" + pt(0.40, 0) + " " + pt(0.43, 0.03) + " " + pt(0.43, 0.07) +
        " A" + r + " " + r + " 0 1 " + (type > 0 ? 1 : 0) + " " + pt(0.57, 0.07) +
        " C" + pt(0.57, 0.03) + " " + pt(0.60, 0) + " " + pt(0.64, 0) +
        " L" + n2(ex) + " " + n2(ey);
    }
    d += edge(x0, y0, 1, 0, w, e.top);
    d += edge(x1, y0, 0, 1, h, e.right);
    d += edge(x1, y1, -1, 0, w, e.bottom);
    d += edge(x0, y1, 0, -1, h, e.left);
    return d + " Z";
  }

  /* ——— Stato ——— */

  function pickImages(data) {
    return data && Array.isArray(data.images) ? data.images : [];
  }

  function seedFor(name, imageId, shuffles) {
    return (Core.hashString(Core.normalizeNickname(name || "") + "|" + (imageId || "")) + (shuffles || 0) * 7919) >>> 0;
  }

  /** Posiziona (o riposiziona) i pezzi NON sistemati nel vassoio, mescolati. */
  function scatter(state, seed) {
    var g = geometry(state);
    var rnd = Core.mulberry32(seed);
    var loose = state.pieces.filter(function (p) { return !p.placed; }).map(function (p) { return p.id; });
    var cells = [];
    var total = g.cols * g.rows;
    for (var k = 0; k < total; k++) cells.push(k);
    cells = Core.shuffle(cells, rnd);
    var jitterX = 0.10 * g.pw;
    loose.forEach(function (id, i) {
      var p = state.pieces[id];
      var cell = cells[i];
      var cx = (cell % g.cols) * g.pw;
      var cy = g.trayTop + Math.floor(cell / g.cols) * g.cellH;
      var x = cx + (rnd() - 0.5) * 2 * jitterX;
      var y = cy + rnd() * (g.cellH - g.ph);
      p.x = Math.max(0, Math.min(1 - g.pw, x));
      p.y = Math.max(g.trayTop, Math.min(g.tableH - g.ph, y));
    });
  }

  /**
   * options.playerName → immagine assegnata; options.imageIndex forza l'immagine (test/anteprime).
   */
  function createState(data, options) {
    options = options || {};
    var images = pickImages(data);
    var count = Math.max(1, images.length);
    var imageIndex = typeof options.imageIndex === "number"
      ? ((options.imageIndex % count) + count) % count
      : Core.assignSetIndex(options.playerName || "", count, data && data.imageOverrides);
    var img = images[imageIndex] || {};
    var cols = Math.max(1, Math.round(cfg(data, "cols")));
    var rows = Math.max(1, Math.round(cfg(data, "rows")));
    var pieces = [];
    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        pieces.push({ id: r * cols + c, col: c, row: r, x: 0, y: 0, placed: false, helped: false, z: 0 });
      }
    }
    var state = {
      engine: "puzzle",
      version: 1,
      imageIndex: imageIndex,
      imageId: img.id || "immagine-" + (imageIndex + 1),
      cols: cols,
      rows: rows,
      aspect: cfg(data, "aspect"),
      pieces: pieces,
      placedCount: 0,
      shuffles: 0,
      zTop: 0,
      helpUsed: 0,
      helpMax: cfg(data, "helpMax"),
      helpCooldownMs: cfg(data, "helpCooldownSec") * 1000,
      helpPenaltyMs: cfg(data, "helpPenaltySec") * 1000,
      helpReadyAtMs: cfg(data, "firstHelpAfterSec") * 1000,
      complete: false,
      finalElapsedMs: null,
      guessMax: Math.max(1, Math.round(cfg(data, "guessMax"))),
      guessUsed: 0,
      guessHistory: [],
      stella: false,
      titleResolved: false
    };
    state.seed = typeof options.seed === "number" ? options.seed >>> 0 : seedFor(options.playerName, state.imageId, 0);
    scatter(state, state.seed);
    return state;
  }

  function copyState(state) {
    return Object.assign({}, state, {
      pieces: state.pieces.map(function (p) { return Object.assign({}, p); }),
      guessHistory: Array.isArray(state.guessHistory) ? state.guessHistory.slice() : []
    });
  }

  function isComplete(state) {
    return !!state.complete;
  }

  function clampPos(g, x, y) {
    return {
      x: Math.max(0, Math.min(1 - g.pw, x)),
      y: Math.max(0, Math.min(g.tableH - g.ph, y))
    };
  }

  function distToHome(state, piece, x, y) {
    var g = geometry(state);
    var h = homeOf(g, piece);
    return Math.sqrt((x - h.x) * (x - h.x) + (y - h.y) * (y - h.y));
  }

  function maybeComplete(next, elapsedMs) {
    if (next.placedCount >= next.pieces.length && !next.complete) {
      next.complete = true;
      next.finalElapsedMs = Math.max(0, Number(elapsedMs) || 0);
    }
  }

  function bringToFront(next, piece) {
    next.zTop += 1;
    piece.z = next.zTop;
  }

  /**
   * Il pezzo `id` viene lasciato in (x, y) (unità tavolo, angolo in alto a sinistra del corpo).
   * Se è abbastanza vicino al suo posto si aggancia (event "snap"), altrimenti resta dove è (event "move").
   */
  function dropPiece(state, id, x, y, elapsedMs) {
    var piece = state.pieces[id];
    if (!piece || piece.placed || state.complete) return { state: state, event: "ignored" };
    var next = copyState(state);
    var p = next.pieces[id];
    var g = geometry(next);
    var pos = clampPos(g, x, y);
    bringToFront(next, p);
    if (distToHome(next, p, pos.x, pos.y) <= g.snap) {
      var h = homeOf(g, p);
      p.x = h.x; p.y = h.y; p.placed = true; p.z = 0;
      next.placedCount += 1;
      maybeComplete(next, elapsedMs);
      return { state: next, event: next.complete ? "complete" : "snap", pieceId: id };
    }
    p.x = pos.x; p.y = pos.y;
    return { state: next, event: "move", pieceId: id };
  }

  /* ——— Aiuto ——— */

  function helpStatus(state, elapsedMs) {
    var left = state.pieces.length - state.placedCount;
    var exhausted = state.helpUsed >= state.helpMax;
    var cooldownLeftMs = Math.max(0, state.helpReadyAtMs - (Number(elapsedMs) || 0));
    var canUse = !state.complete && !exhausted && left > 0 && cooldownLeftMs <= 0;
    return {
      used: state.helpUsed,
      max: state.helpMax,
      remaining: Math.max(0, state.helpMax - state.helpUsed),
      exhausted: exhausted,
      cooldownLeftMs: cooldownLeftMs,
      canUse: canUse,
      piecesLeft: left
    };
  }

  /** Il pezzo più «utile»: quello con più vicini già sistemati (poi il primo in ordine di lettura). */
  function pickHelpPiece(state) {
    var best = null, bestScore = -1;
    state.pieces.forEach(function (p) {
      if (p.placed) return;
      var score = 0;
      [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(function (d) {
        var c = p.col + d[0], r = p.row + d[1];
        if (c < 0 || r < 0 || c >= state.cols || r >= state.rows) return;
        if (state.pieces[r * state.cols + c].placed) score += 1;
      });
      if (score > bestScore) { best = p; bestScore = score; }
    });
    return best;
  }

  function useHelp(state, elapsedMs) {
    var st = helpStatus(state, elapsedMs);
    if (!st.canUse) return { state: state, event: "ignored", reason: st.exhausted ? "exhausted" : (st.cooldownLeftMs > 0 ? "cooldown" : "none") };
    var next = copyState(state);
    var target = pickHelpPiece(next);
    if (!target) return { state: state, event: "ignored", reason: "none" };
    var g = geometry(next);
    var h = homeOf(g, target);
    target.x = h.x; target.y = h.y; target.placed = true; target.helped = true; target.z = 0;
    next.placedCount += 1;
    next.helpUsed += 1;
    next.helpReadyAtMs = (Number(elapsedMs) || 0) + next.helpCooldownMs;
    maybeComplete(next, elapsedMs);
    return { state: next, event: next.complete ? "complete" : "help", pieceId: target.id };
  }

  /** Riordina i pezzi non sistemati nel vassoio (utile se si sono accumulati uno sull'altro). */
  function respread(state) {
    if (state.complete) return state;
    var next = copyState(state);
    next.shuffles += 1;
    scatter(next, seedFor("", next.imageId, next.shuffles) ^ next.seed);
    return next;
  }


  /* ——— Indovinare il titolo (dopo il completamento del puzzle) ——— */

  var TITLE_ARTICLES = /^(il|lo|la|gli|le|l|un|uno|una|the|a|an|el|los|las|les)\s+/;
  var TITLE_TAILS = /\s+(netflix|viki|prime video|amazon prime|prime|drama|kdrama|serie tv|serie|film|movie)$/;

  function stripDiacritics(s) {
    return String(s == null ? "" : s)
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .normalize("NFC");
  }

  function normalizeTitle(s) {
    var t = stripDiacritics(s).toLowerCase();
    t = t.replace(/[’'`´]/g, "");
    t = t.replace(/&/g, " e ");
    t = t.replace(/[^a-z0-9\u1100-\u11ff\u3130-\u318f\uac00-\ud7a3\u3040-\u30ff\u4e00-\u9fff]+/g, " ");
    t = t.replace(/\s+/g, " ").trim();
    while (TITLE_TAILS.test(t)) t = t.replace(TITLE_TAILS, "").trim();
    while (TITLE_ARTICLES.test(t)) t = t.replace(TITLE_ARTICLES, "").trim();
    return t;
  }

  function levenshtein(a, b) {
    var m = a.length, n = b.length, i, j;
    if (m === 0) return n;
    if (n === 0) return m;
    var prev = new Array(n + 1), cur = new Array(n + 1);
    for (j = 0; j <= n; j++) prev[j] = j;
    for (i = 1; i <= m; i++) {
      cur[0] = i;
      for (j = 1; j <= n; j++) {
        var cost = a.charCodeAt(i - 1) === b.charCodeAt(j - 1) ? 0 : 1;
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      }
      var tmp = prev; prev = cur; cur = tmp;
    }
    return prev[n];
  }

  function typoAllowance(len) {
    if (len <= 4) return 0;
    if (len <= 8) return 1;
    if (len <= 16) return 2;
    return 3;
  }

  function titlesMatch(guess, accepted) {
    var g = normalizeTitle(guess);
    if (!g) return false;
    var gTight = g.replace(/ /g, "");
    accepted = accepted || [];
    for (var i = 0; i < accepted.length; i++) {
      var a = normalizeTitle(accepted[i]);
      if (!a) continue;
      var aTight = a.replace(/ /g, "");
      if (g === a || gTight === aTight) return true;
      var len = Math.max(g.length, a.length);
      var dist = levenshtein(g, a);
      if (dist > 0 && dist <= typoAllowance(len) && dist < len / 2) return true;
      var lenT = Math.max(gTight.length, aTight.length);
      var distT = levenshtein(gTight, aTight);
      if (distT > 0 && distT <= typoAllowance(lenT) && distT < lenT / 2) return true;
    }
    return false;
  }

  function acceptedTitles(img) {
    var list = [], seen = {};
    function add(s) {
      var k = normalizeTitle(s);
      if (!s || !String(s).trim() || seen[k]) return;
      seen[k] = true;
      list.push(String(s).trim());
    }
    if (!img) return list;
    add(img.titolo);
    add(img.titoloOriginale);
    (img.titoliAccettati || []).forEach(add);
    return list;
  }

  function guessTitle(state, text, data) {
    if (!state || !state.complete || state.titleResolved) {
      return { state: state, event: "ignored" };
    }
    var answer = String(text == null ? "" : text).trim();
    if (!answer) return { state: state, event: "ignored", reason: "empty" };
    var next = copyState(state);
    next.guessHistory = (next.guessHistory || []).concat([answer]);
    next.guessUsed = (next.guessUsed || 0) + 1;
    var images = pickImages(data);
    var img = images[next.imageIndex] || {};
    var ok = titlesMatch(answer, acceptedTitles(img));
    if (ok) {
      next.stella = true;
      next.titleResolved = true;
      return { state: next, event: "star" };
    }
    if (next.guessUsed >= (next.guessMax || 3)) {
      next.stella = false;
      next.titleResolved = true;
      return { state: next, event: "giveup" };
    }
    return { state: next, event: "miss", remaining: (next.guessMax || 3) - next.guessUsed };
  }

  /* ——— Punteggio ——— */

  function tempoEffettivoMs(state, elapsedMs) {
    var base = state.finalElapsedMs != null ? state.finalElapsedMs : (Number(elapsedMs) || 0);
    return base + state.helpUsed * state.helpPenaltyMs;
  }

  function scoreFromState(state, game, elapsedMs, data) {
    var net = state.finalElapsedMs != null ? state.finalElapsedMs : (Number(elapsedMs) || 0);
    var eff = tempoEffettivoMs(state, elapsedMs);
    var base = Core.computeScore({
      scoringMode: (game && game.scoringMode) || "puzzle",
      elapsedMs: net,
      tempoEffettivoMs: eff,
      risposteEsatte: state.placedCount,
      totaleDomande: state.pieces.length,
      errori: 0,
      stella: !!state.stella
    });
    var images = pickImages((game && game.data) || data);
    var img = images[state.imageIndex] || {};
    base.puzzle = true;
    base.completato = !!state.complete;
    base.pezziSistemati = state.placedCount;
    base.aiutiUsati = state.helpUsed;
    base.tempoEffettivoMs = eff;
    base.penalitaMs = state.helpUsed * state.helpPenaltyMs;
    base.immagineAssegnata = state.imageIndex + 1;
    base.immagineId = state.imageId;
    base.titoloRivelato = img.titolo || "";
    base.piattaformaRivelata = img.piattaforma || "";
    base.annoRivelato = img.anno || "";
    base.fileRivelato = img.file || "";
    base.stella = !!state.stella;
    base.titleResolved = !!state.titleResolved;
    base.tentativiTitolo = state.guessUsed || 0;
    base.indizio = img.indizio || "";
    return base;
  }

  /* ——— Interfaccia ——— */

  function escapeText(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function mount(container, ctx) {
    var game = ctx.game;
    var data = game.data || {};
    var images = pickImages(data);
    var saved = ctx.savedState && ctx.savedState.engineState;
    var restored = !!(saved && saved.engine === "puzzle" && Array.isArray(saved.pieces) && saved.pieces.length);
    var state;
    if (restored) {
      state = copyState(saved);
      if (!state.imageId || !images[state.imageIndex]) {
        var byId = images.map(function (im) { return im.id; }).indexOf(state.imageId);
        state.imageIndex = byId >= 0 ? byId : 0;
      }
      if (state.guessMax == null) state.guessMax = cfg(data, "guessMax");
      if (state.guessUsed == null) state.guessUsed = 0;
      if (!Array.isArray(state.guessHistory)) state.guessHistory = [];
      if (state.stella == null) state.stella = false;
      if (state.titleResolved == null) state.titleResolved = false;
    } else {
      state = createState(data, { playerName: ctx.playerName || "" });
    }
    var img = images[state.imageIndex] || images[0] || { file: "", titolo: "" };
    var reduceMotion = !!(root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)").matches);
    var edges = buildEdges(state.cols, state.rows);
    var g = geometry(state);
    var timers = [];
    var introActive = false;
    var doneCalled = false;
    var message = { kind: "", text: "" };
    var els = {};
    var L = null;
    var drag = null;
    var helpTick = null;
    var ro = null;

    function elapsed() { return ctx.getElapsedMs ? ctx.getElapsedMs() : 0; }
    function later(fn, ms) { var id = setTimeout(fn, ms); timers.push(id); return id; }
    function fmt(ms) { return Core.formatTempo(ms); }

    var wrapEl = container.closest ? container.closest(".board-wrap") : null;
    if (wrapEl) wrapEl.classList.add("is-puzzle");

    container.innerHTML =
      '<div class="pz">' +
        '<details class="hangman-rules pz-rules">' +
          "<summary>Come si gioca</summary>" +
          "<ul>" +
            "<li>L'immagine si <strong>frantuma in " + state.pieces.length + " pezzi</strong>: trascinali nel riquadro tratteggiato per ricomporla. Scopri a fine puzzle da quale film o serie viene!</li>" +
            "<li>I pezzi sono <strong>magnetici</strong>: vicino al loro posto si agganciano da soli e restano fissi.</li>" +
            "<li><strong>AIUTO</strong>: sistema un pezzo al posto tuo. Il primo si accende dopo " + Math.round(cfg(data, "firstHelpAfterSec") / 60) + " minuti di tempo netto, poi si ricarica per " + Math.round(state.helpCooldownMs / 60000) + " minuti (in pausa si ferma). Al massimo " + state.helpMax + " aiuti; ognuno aggiunge <strong>" + Math.round(state.helpPenaltyMs / 1000) + " secondi</strong> al tuo tempo di classifica.</li>" +
            "<li>Quando hai ricomposto l'immagine il tempo si ferma: compare un <strong>indizio</strong> e hai <strong>" + state.guessMax + " tentativi</strong> per dire di che drama si tratta. Se indovini prendi una <strong>stella ⭐</strong> (il tempo per rispondere non conta).</li>" +
            "<li>In classifica conta prima la <strong>stella</strong>, poi il <strong>tempo effettivo</strong> (tempo netto + 60 secondi per ogni aiuto). Chi non completa il puzzle resta in fondo.</li>" +
            "<li>Puoi smettere quando vuoi: il puzzle si salva e riparte da dove eri, anche a metà della domanda sul titolo.</li>" +
          "</ul>" +
        "</details>" +
        '<div class="pz-bar">' +
          '<p class="pz-count" id="pz-count" aria-live="polite"></p>' +
          '<div class="pz-actions">' +
            '<button type="button" class="btn hangman-help pz-help" id="pz-help"></button>' +
            '<button type="button" class="btn btn-ghost pz-spread" id="pz-spread">↻ Riordina</button>' +
          "</div>" +
        "</div>" +
        '<p class="answer-msg pz-msg" id="pz-msg" role="status"></p>' +
        '<div class="pz-table" id="pz-table">' +
          '<div class="pz-board" id="pz-board"></div>' +
          '<p class="pz-tray-label" id="pz-tray-label">Pezzi da sistemare</p>' +
          '<div class="pz-target" id="pz-target"></div>' +
          '<div class="pz-flash" id="pz-flash"></div>' +
          '<div class="pz-final" id="pz-final"></div>' +
          '<div class="pz-reveal hidden" id="pz-reveal"></div>' +
        "</div>" +
      "</div>";

    ["pz-count", "pz-help", "pz-spread", "pz-msg", "pz-table", "pz-board", "pz-tray-label", "pz-target", "pz-flash", "pz-final", "pz-reveal"].forEach(function (id) {
      els[id] = container.querySelector("#" + id);
    });
    var table = els["pz-table"];
    var pieceEls = [];

    state.pieces.forEach(function (p) {
      var wrap = document.createElement("div");
      wrap.className = "pz-piece";
      wrap.setAttribute("data-id", String(p.id));
      wrap.setAttribute("data-col", String(p.col));
      wrap.setAttribute("data-row", String(p.row));
      var face = document.createElement("div");
      face.className = "pz-face";
      wrap.appendChild(face);
      table.appendChild(wrap);
      pieceEls[p.id] = wrap;
    });

    /* ——— Layout in pixel ——— */

    function layout() {
      var B = table.clientWidth;
      if (!B) return false;
      var t = g.tab * B;
      L = { B: B, t: t, pw: g.pw * B, ph: g.ph * B };
      table.style.height = Math.round(g.tableH * B) + "px";
      table.style.setProperty("--pw", L.pw + "px");
      table.style.setProperty("--ph", L.ph + "px");
      els["pz-board"].style.height = (g.boardH * B) + "px";
      els["pz-tray-label"].style.top = (g.boardH * B + 4) + "px";
      els["pz-flash"].style.height = (g.boardH * B) + "px";
      els["pz-final"].style.height = (g.boardH * B) + "px";
      els["pz-final"].style.backgroundImage = 'url("' + img.file + '")';
      els["pz-reveal"].style.top = (g.trayTop * B - 6) + "px";
      els["pz-target"].style.width = L.pw + "px";
      els["pz-target"].style.height = L.ph + "px";
      state.pieces.forEach(function (p) {
        var el = pieceEls[p.id];
        var face = el.firstChild;
        el.style.width = (L.pw + 2 * t) + "px";
        el.style.height = (L.ph + 2 * t) + "px";
        face.style.backgroundImage = 'url("' + img.file + '")';
        face.style.backgroundSize = B + "px " + (g.boardH * B) + "px";
        face.style.backgroundPosition = (-(p.col * L.pw - t)) + "px " + (-(p.row * L.ph - t)) + "px";
        face.style.clipPath = 'path("' + jigsawPath(L.pw, L.ph, t, edges[p.id]) + '")';
        if (!el.__flying) place(el, p.x * B, p.y * B);
        applyClasses(el, p);
      });
      return true;
    }

    function place(el, px, py) {
      el.style.transform = "translate(" + (px - L.t) + "px," + (py - L.t) + "px)";
    }

    function applyClasses(el, p) {
      el.classList.toggle("is-placed", !!p.placed);
      el.classList.toggle("is-helped", !!p.helped);
      if (!(drag && drag.id === p.id)) el.style.zIndex = p.placed ? 1 : String(10 + (p.z || 0));
    }

    /* ——— Testi e pulsanti ——— */

    function helpLabel(st) {
      if (state.complete) return "AIUTO · puzzle completato";
      if (st.exhausted) return "AIUTO · finiti (" + st.used + "/" + st.max + ")";
      if (st.cooldownLeftMs > 0) return "AIUTO · pronto tra " + fmt(st.cooldownLeftMs);
      return "AIUTO · sistema un pezzo";
    }

    function updateHelp() {
      var st = helpStatus(state, elapsed());
      var btn = els["pz-help"];
      btn.disabled = !st.canUse;
      btn.textContent = helpLabel(st);
      btn.classList.toggle("is-ready", st.canUse);
      btn.classList.toggle("is-charging", !st.canUse && !st.exhausted && !state.complete);
    }

    function paintCount() {
      els["pz-count"].innerHTML =
        "Pezzi <strong>" + state.placedCount + " / " + state.pieces.length + "</strong>" +
        ' · Aiuti <strong>' + state.helpUsed + " / " + state.helpMax + "</strong>" +
        (state.helpUsed ? " (+" + Math.round(state.helpUsed * state.helpPenaltyMs / 1000) + " s)" : "");
      els["pz-spread"].disabled = state.complete;
    }

    function paintMessage() {
      els["pz-msg"].textContent = message.text || "";
      els["pz-msg"].className = "answer-msg pz-msg" + (message.kind ? " is-" + message.kind : "");
    }

    function say(kind, text) { message = { kind: kind, text: text }; paintMessage(); }

    function emitProgress() {
      if (ctx.onProgress) {
        ctx.onProgress({
          engineState: state,
          stats: { pezzi: state.placedCount, totale: state.pieces.length, aiuti: state.helpUsed }
        });
      }
    }

    /* ——— Fine puzzle ——— */

    function fitReveal() {
      if (!L || !els["pz-reveal"]) return;
      var rv = els["pz-reveal"];
      var top = parseFloat(rv.style.top) || (g.trayTop * L.B - 6);
      var need = top + rv.offsetHeight + 16;
      if (table.clientHeight < need) table.style.height = Math.round(need) + "px";
    }

    function timeLine() {
      var net = state.finalElapsedMs != null ? state.finalElapsedMs : elapsed();
      var eff = tempoEffettivoMs(state, net);
      return "Tempo netto <strong>" + fmt(net) + "</strong> · Aiuti <strong>" + state.helpUsed +
        "</strong> · Tempo effettivo <strong>" + fmt(eff) + "</strong>";
    }

    function freezeNow() {
      later(function () { if (ctx.freezeTimer) ctx.freezeTimer(); }, 60);
    }

    function bindDone() {
      var done = els["pz-reveal"].querySelector("#pz-done");
      if (!done) return;
      done.addEventListener("click", function () {
        if (doneCalled) return;
        doneCalled = true;
        if (ctx.onComplete) ctx.onComplete(scoreFromState(state, game, elapsed()));
      });
    }

    function showGuess(animate) {
      table.classList.add("is-complete");
      els["pz-final"].classList.toggle("is-instant", !animate);
      els["pz-tray-label"].classList.add("hidden");
      var left = Math.max(0, (state.guessMax || 3) - (state.guessUsed || 0));
      var rv = els["pz-reveal"];
      rv.classList.remove("hidden");
      rv.innerHTML =
        '<p class="pz-reveal-kicker">Puzzle completato! 🎉</p>' +
        '<p class="pz-reveal-stats">' + timeLine() + " · il cronometro è fermo</p>" +
        '<p class="pz-hint-label">Indizio per il titolo</p>' +
        '<p class="pz-hint" id="pz-hint">' + escapeText(img.indizio || "Indovina da quale film o serie viene questo fotogramma.") + "</p>" +
        '<form class="pz-guess-form" id="pz-guess-form" autocomplete="off">' +
          '<label for="pz-guess">Di che drama si tratta?</label>' +
          '<input type="text" id="pz-guess" name="titolo" maxlength="160" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Scrivi il titolo">' +
          '<button type="submit" class="btn btn-primary" id="pz-guess-btn">Prova</button>' +
          '<p class="pz-guess-left" id="pz-guess-left">' +
            (left === 1 ? "Hai ancora 1 tentativo." : "Hai " + left + " tentativi.") +
          "</p>" +
        "</form>";
      var form = rv.querySelector("#pz-guess-form");
      form.addEventListener("submit", function (ev) {
        ev.preventDefault();
        var input = rv.querySelector("#pz-guess");
        var r = guessTitle(state, input && input.value, data);
        if (r.event === "ignored") {
          say("", "Scrivi un titolo per provare.");
          if (input) input.focus();
          return;
        }
        state = r.state;
        emitProgress();
        if (r.event === "star") {
          say("ok", "Brava! È proprio questo: stella presa! ⭐");
          showReveal(false);
          return;
        }
        if (r.event === "giveup") {
          say("", "I tentativi sono finiti: ecco il titolo.");
          showReveal(false);
          return;
        }
        var remain = r.remaining;
        say("", "Non è questo. Ti " + (remain === 1 ? "resta 1 tentativo." : "restano " + remain + " tentativi."));
        var leftEl = rv.querySelector("#pz-guess-left");
        if (leftEl) leftEl.textContent = remain === 1 ? "Hai ancora 1 tentativo." : "Hai " + remain + " tentativi.";
        if (input) { input.value = ""; input.focus(); }
      });
      updateHelp();
      freezeNow();
      fitReveal();
      later(function () {
        fitReveal();
        var input = rv.querySelector("#pz-guess");
        if (input && input.focus) input.focus();
      }, 80);
    }

    function showReveal(animate) {
      table.classList.add("is-complete");
      els["pz-final"].classList.toggle("is-instant", !animate);
      els["pz-tray-label"].classList.add("hidden");
      var rv = els["pz-reveal"];
      rv.classList.remove("hidden");
      rv.innerHTML =
        '<p class="pz-reveal-kicker">' + (state.stella ? "Stella presa! ⭐" : "Puzzle completato") + "</p>" +
        '<h3 class="pz-reveal-title">' + escapeText(img.titolo) + "</h3>" +
        (img.titoloOriginale && img.titoloOriginale !== img.titolo
          ? '<p class="pz-reveal-original">' + escapeText(img.titoloOriginale) + "</p>" : "") +
        '<p class="pz-reveal-meta">' + escapeText([img.tipo, img.anno, img.piattaforma ? "su " + img.piattaforma : ""].filter(Boolean).join(" · ")) + "</p>" +
        '<p class="pz-reveal-stats">' + timeLine() +
          (state.stella ? " · <strong>⭐ Stella</strong>" : " · senza stella") + "</p>" +
        '<button type="button" class="btn btn-primary" id="pz-done">Vedi il risultato</button>';
      bindDone();
      updateHelp();
      freezeNow();
      fitReveal();
    }

    /* ——— Aggancio / aiuto: animazione verso il posto ——— */

    function snapTo(p, className) {
      var el = pieceEls[p.id];
      var h = homeOf(g, p);
      el.classList.add("is-snapping");
      place(el, h.x * L.B, h.y * L.B);
      if (className) el.classList.add(className);
      applyClasses(el, p);
      later(function () { el.classList.remove("is-snapping", "pz-pop", "pz-help-pop"); }, 700);
    }

    function afterChange(result, okText) {
      state = result.state;
      var p = state.pieces[result.pieceId];
      if (result.event === "snap" || result.event === "complete") {
        snapTo(p, "pz-pop");
      } else if (result.event === "help") {
        snapTo(p, "pz-help-pop");
      } else if (result.event === "move") {
        pieceEls[p.id].style.zIndex = String(10 + p.z);
      }
      if (result.event === "complete") {
        if (ctx.freezeTimer) ctx.freezeTimer();
        later(function () { showGuess(!reduceMotion); }, reduceMotion ? 0 : 450);
      }
      if (okText) say("ok", okText);
      paintCount();
      updateHelp();
      emitProgress();
    }

    /* ——— Trascinamento (mouse + touch con pointer events) ——— */

    function tablePoint(ev) {
      var r = table.getBoundingClientRect();
      return { x: ev.clientX - r.left, y: ev.clientY - r.top };
    }

    function onPointerDown(ev) {
      if (introActive || state.complete) return;
      var target = ev.target && ev.target.closest ? ev.target.closest(".pz-piece") : null;
      if (!target || !table.contains(target)) return;
      if (ev.pointerType === "mouse" && ev.button !== 0) return;
      if (drag) return;
      var id = Number(target.getAttribute("data-id"));
      var p = state.pieces[id];
      if (!p || p.placed || !L) return;
      ev.preventDefault();
      var pt = tablePoint(ev);
      drag = { id: id, el: target, pid: ev.pointerId, dx: pt.x - p.x * L.B, dy: pt.y - p.y * L.B, x: p.x, y: p.y, snapped: false };
      try { target.setPointerCapture(ev.pointerId); } catch (e) { /* ok */ }
      target.classList.add("is-dragging");
      target.style.zIndex = "100000";
    }

    function onPointerMove(ev) {
      if (!drag || ev.pointerId !== drag.pid) return;
      ev.preventDefault();
      var pt = tablePoint(ev);
      var pos = clampPos(g, (pt.x - drag.dx) / L.B, (pt.y - drag.dy) / L.B);
      drag.x = pos.x; drag.y = pos.y;
      var p = state.pieces[drag.id];
      var h = homeOf(g, p);
      var near = distToHome(state, p, pos.x, pos.y) <= g.snap;
      drag.snapped = near;
      drag.el.classList.toggle("is-near", near);
      els["pz-target"].classList.toggle("is-on", near);
      if (near) {
        els["pz-target"].style.transform = "translate(" + (h.x * L.B) + "px," + (h.y * L.B) + "px)";
        place(drag.el, h.x * L.B, h.y * L.B);
      } else {
        place(drag.el, pos.x * L.B, pos.y * L.B);
      }
    }

    function endDrag(ev, cancelled) {
      if (!drag || (ev && ev.pointerId !== drag.pid)) return;
      var d = drag;
      drag = null;
      try { d.el.releasePointerCapture(d.pid); } catch (e) { /* ok */ }
      d.el.classList.remove("is-dragging", "is-near");
      els["pz-target"].classList.remove("is-on");
      var result = dropPiece(state, d.id, d.x, d.y, elapsed());
      if (result.event === "ignored") return;
      if (cancelled && result.event === "snap") {
        /* annullato: non agganciare per sbaglio */
      }
      afterChange(result, result.event === "snap" ? "Click! Pezzo agganciato." : (result.event === "complete" ? "Ultimo pezzo: il fotogramma è di nuovo intero!" : ""));
      if (result.event === "move") {
        place(d.el, state.pieces[d.id].x * L.B, state.pieces[d.id].y * L.B);
      }
    }

    table.addEventListener("pointerdown", onPointerDown);
    table.addEventListener("pointermove", onPointerMove);
    table.addEventListener("pointerup", function (ev) { endDrag(ev, false); });
    table.addEventListener("pointercancel", function (ev) { endDrag(ev, true); });
    table.addEventListener("dragstart", function (ev) { ev.preventDefault(); });
    table.addEventListener("contextmenu", function (ev) { ev.preventDefault(); });

    /* ——— Pulsanti ——— */

    els["pz-help"].addEventListener("click", function () {
      var r = useHelp(state, elapsed());
      if (r.event === "ignored") { updateHelp(); return; }
      var left = state.helpMax - state.helpUsed;
      afterChange(r, "Aiuto: ho sistemato un pezzo per te (+" + Math.round(state.helpPenaltyMs / 1000) + " s di penalità). " +
        (r.event === "complete" ? "" : (left > 0 ? "Prossimo aiuto tra " + Math.round(state.helpCooldownMs / 60000) + " minuti di tempo netto." : "Aiuti finiti.")));
    });

    els["pz-spread"].addEventListener("click", function () {
      if (state.complete || introActive) return;
      state = respread(state);
      state.pieces.forEach(function (p) {
        if (p.placed) return;
        var el = pieceEls[p.id];
        el.classList.add("is-snapping");
        place(el, p.x * L.B, p.y * L.B);
        later(function () { el.classList.remove("is-snapping"); }, 600);
      });
      say("", "Pezzi riordinati nel vassoio.");
      emitProgress();
    });

    /* ——— Frantumazione all'avvio ——— */

    function intro() {
      introActive = true;
      els["pz-table"].classList.add("is-intro");
      var B = L.B;
      /* 1) immagine intera */
      state.pieces.forEach(function (p) {
        var el = pieceEls[p.id];
        el.__flying = true;
        el.style.zIndex = "5";
        el.classList.add("is-intact");
        var h = homeOf(g, p);
        place(el, h.x * B, h.y * B);
      });
      say("", "Crack! Il fotogramma si frantuma…");
      /* 2) si frantuma */
      later(function () {
        els["pz-flash"].classList.add("is-on");
        var rnd = Core.mulberry32(state.seed ^ 0x5bd1e995);
        state.pieces.forEach(function (p) {
          var el = pieceEls[p.id];
          var h = homeOf(g, p);
          var from = "translate(" + (h.x * B - L.t) + "px," + (h.y * B - L.t) + "px)";
          var midX = h.x * B + (rnd() - 0.5) * B * 0.5;
          var midY = h.y * B + (rnd() - 0.2) * B * 0.35;
          var mid = "translate(" + (midX - L.t) + "px," + (midY - L.t) + "px) rotate(" + Math.round((rnd() - 0.5) * 50) + "deg) scale(1.12)";
          var to = "translate(" + (p.x * B - L.t) + "px," + (p.y * B - L.t) + "px)";
          el.classList.remove("is-intact");
          el.style.transform = to;
          if (el.animate) {
            var a = el.animate([{ transform: from }, { transform: mid, offset: 0.35 }, { transform: to }], {
              duration: 1000 + Math.round(rnd() * 300),
              delay: Math.round(rnd() * 160),
              easing: "cubic-bezier(.25,.8,.3,1)"
            });
            a.onfinish = function () { el.__flying = false; };
          } else {
            el.__flying = false;
          }
        });
      }, 750);
      later(function () {
        state.pieces.forEach(function (p) { pieceEls[p.id].__flying = false; });
        introActive = false;
        els["pz-table"].classList.remove("is-intro");
        els["pz-flash"].classList.remove("is-on");
        say("", "Trascina i pezzi nel riquadro: vicino al loro posto si agganciano da soli.");
        layout();
      }, 2300);
    }

    /* ——— Avvio ——— */

    function start() {
      if (!layout()) { later(start, 60); return; }
      paintCount();
      updateHelp();
      paintMessage();
      if (state.complete && state.titleResolved) {
        showReveal(false);
      } else if (state.complete) {
        showGuess(false);
      } else if (!restored && !reduceMotion) {
        intro();
      } else if (!restored) {
        say("", "Trascina i pezzi nel riquadro: vicino al loro posto si agganciano da soli.");
      } else {
        say("", "Bentornata! Si riparte da " + state.placedCount + " pezzi sistemati su " + state.pieces.length + ".");
      }
      emitProgress();
    }

    helpTick = setInterval(updateHelp, 500);
    if (root.ResizeObserver) {
      ro = new root.ResizeObserver(function () { if (!drag) layout(); });
      ro.observe(table);
    } else {
      root.addEventListener("resize", layout);
    }
    start();

    return {
      getState: function () { return state; },
      destroy: function () {
        if (helpTick) clearInterval(helpTick);
        timers.forEach(clearTimeout);
        if (ro) ro.disconnect(); else root.removeEventListener("resize", layout);
        if (wrapEl) wrapEl.classList.remove("is-puzzle");
        container.innerHTML = "";
      }
    };
  }

  engines.puzzle = {
    id: "puzzle",
    ready: true,
    DEFAULTS: DEFAULTS,
    geometry: geometry,
    buildEdges: buildEdges,
    jigsawPath: jigsawPath,
    createState: createState,
    dropPiece: dropPiece,
    helpStatus: helpStatus,
    useHelp: useHelp,
    respread: respread,
    isComplete: isComplete,
    tempoEffettivoMs: tempoEffettivoMs,
    scoreFromState: scoreFromState,
    normalizeTitle: normalizeTitle,
    titlesMatch: titlesMatch,
    acceptedTitles: acceptedTitles,
    guessTitle: guessTitle,
    mount: mount
  };
})(typeof window !== "undefined" ? window : globalThis);
