/**
 * Applicazione della piattaforma Buon Scervellamento!
 * Collega calendario, nome giocatrice, TimerEngine, motori di gioco,
 * pausa anti-sbirciata, coda offline e sincronizzazione verso Google Sheets.
 */
(function () {
  "use strict";

  var Core = window.PiattaformaCore;
  var config = window.PiattaformaConfig || { games: [], sheetsEndpoint: "" };
  var storage = window.localStorage;
  var main = document.getElementById("main");

  var state = {
    preview: false,
    view: "home",
    game: null,
    timer: null,
    mounted: null,
    tickId: null,
    countdownId: null,
    pausedByHide: false
  };

  function previewCode() {
    return String((config && config.previewCode) || "").trim();
  }

  function isPreview() {
    try {
      var v = new URLSearchParams(location.search).get("preview");
      var code = previewCode();
      return !!(code && v && v === code);
    } catch (e) {
      return false;
    }
  }

  function howToLines(game) {
    if (game && Array.isArray(game.howTo) && game.howTo.length) return game.howTo;
    var map = (config && config.howto) || {};
    var list = map[game && game.engine];
    return Array.isArray(list) && list.length
      ? list
      : ["Tocca Inizia quando sei pronta. Il cronometro parte da quel momento; in pausa il tempo non conta."];
  }

  function isFreePlayFor(game) {
    if (state.freePlay) return true;
    return !Core.isInOfficialWindow(game, nowMs());
  }

  function nowMs() {
    return Date.now();
  }

  function $(id) {
    return document.getElementById(id);
  }

  function escapeHtml(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function playerName() {
    return Core.getPlayerName(storage);
  }

  function refreshChrome() {
    var name = playerName();
    var btn = $("btn-nome");
    if (btn) {
      btn.textContent = name ? "Ciao, " + name + " · Cambia nome" : "Ciao! Scegli il tuo nome";
    }
    var cls = $("btn-classifica");
    if (cls) {
      var norm = function (x) { return String(x || "").trim().replace(/\s+/g, " ").toLowerCase(); };
      var admins = (config.adminNames || []).map(norm);
      var isAdmin = !!name && !!config.classificaUrl && admins.indexOf(norm(name)) !== -1;
      cls.hidden = !isAdmin;
      if (isAdmin) cls.href = config.classificaUrl;
    }
    var online = navigator.onLine !== false;
    var pill = $("net-pill");
    if (pill) {
      pill.textContent = online ? "In linea" : "Offline";
      pill.classList.toggle("is-online", online);
      pill.classList.toggle("is-offline", !online);
    }
    var pending = Core.listPending(storage).length;
    var q = $("queue-pill");
    if (q) {
      if (pending > 0) {
        q.classList.remove("hidden");
        q.textContent = pending === 1
          ? "1 risultato in coda"
          : pending + " risultati in coda";
      } else {
        q.classList.add("hidden");
      }
    }
    var banner = $("preview-banner");
    if (banner) banner.classList.toggle("hidden", !state.preview);
  }

  function showNameModal(required) {
    var modal = $("modal-nome");
    var input = $("input-nome");
    modal.hidden = false;
    input.value = playerName();
    setTimeout(function () { input.focus(); }, 40);
    if (!required && !$("btn-nome-annulla")) {
      /* already has only submit; ok */
    }
  }

  function hideNameModal() {
    $("modal-nome").hidden = true;
  }

  function routeFromHash() {
    var hash = (location.hash || "#/").replace(/^#/, "");
    var m = hash.match(/^\/gioco\/([^/?#]+)/);
    if (m) return { view: "game", id: decodeURIComponent(m[1]) };
    return { view: "home" };
  }

  function goHome() {
    state.freePlay = false;
    state.intent = "intro";
    location.hash = "#/";
  }

  function goGame(id) {
    location.hash = "#/gioco/" + encodeURIComponent(id);
  }

  function findGame(id) {
    return (config.games || []).find(function (g) { return g.id === id; }) || null;
  }

  function fogOptions() {
    return { preview: state.preview, games: config.games || [] };
  }

  function fogLayersHtml() {
    return '<div class="fog-layers" aria-hidden="true">' +
      '<span class="fog-veil"></span>' +
      '<span class="fog-veil fog-veil-2"></span>' +
      '<span class="fog-sparkles"></span>' +
    "</div>";
  }

  /**
   * Sessione salvata del gioco. Una partita di prova (anteprima / modalità libera) non deve
   * mai diventare la partita ufficiale quando la puntata si apre: la scartiamo.
   */
  function loadSession(game) {
    var session = Core.loadGameSession(storage, game.id);
    if (session && session.freePlay && Core.isInOfficialWindow(game, nowMs()) && !officialResult(game.id)) {
      Core.clearGameSession(storage, game.id);
      return null;
    }
    return session;
  }

  function officialResult(gameId) {
    var name = playerName();
    return Core.listResults(storage).find(function (r) {
      return r.gameId === gameId && r.playerName === name;
    }) || null;
  }

  /* ——— HOME ——— */


  var FOOTER_BASE = "Piattaforma pronta anche offline · i punteggi si salvano sul telefono e partono verso la classifica privata appena torna la connessione. ";
  function updateFooter(game) {
    var el = $("site-footer");
    if (!el) return;
    el.textContent = FOOTER_BASE + (
      game && (game.noTimer || game.scoringMode === "crittogramma")
        ? "In classifica conta il momento in cui concludi (giorno e ora), non il tempo netto."
        : "Tempo netto: la pausa non conta."
    );
  }

  function renderHome() {
    teardownGame();
    document.body.classList.remove("is-playing");
    state.view = "home";
    updateFooter(null);
    var games = config.games || [];
    var html = '<h2 class="section-title">Il calendario dei giochi</h2><div class="grid-games">';
    games.forEach(function (game) {
      var status = Core.getGameStatus(game, nowMs(), { preview: state.preview });
      var official = officialResult(game.id);
      var session = loadSession(game);
      var inProgress = session && session.engineState && !session.completed;
      if (Core.isFogged(game, nowMs(), fogOptions())) {
        var day = Core.formatOpenDay(game);
        html += '<article class="game-card is-locked is-fogged" data-id="' + escapeHtml(game.id) +
          '" aria-label="Puntata del ' + escapeHtml(day) + ', sorpresa ancora coperta">';
        html += fogLayersHtml();
        html += '<p class="fog-date">' + escapeHtml(day) + "</p>";
        html += '<p class="fog-label">Sorpresa…</p>';
        html += "</article>";
        return;
      }
      html += '<article class="game-card' +
        (status === "locked" ? " is-locked" : "") +
        (status === "closed" ? " is-closed" : "") +
        '" data-id="' + escapeHtml(game.id) + '">';
      html += '<div class="game-card-head">';
      html += '<span class="badge badge-' + escapeHtml(game.type) + '">' + Core.typeLabel(game) + "</span>";
      html += '<span class="badge badge-status badge-' + status + '">' +
        (status === "locked" ? "🔒 In arrivo" : Core.statusLabel(status)) + "</span>";
      html += "</div>";
      html += "<h2>" + escapeHtml(game.title) + "</h2>";
      html += "<p>" + escapeHtml(game.subtitle || "") + "</p>";
      html += '<p class="meta">' + escapeHtml(Core.formatWindow(game)) + "</p>";
      var pace = Core.paceLabel(game);
      if (pace) html += '<p class="meta">' + escapeHtml(pace) + "</p>";
      html += '<p class="countdown" data-countdown="' + escapeHtml(game.id) + '"></p>';
      if (official) {
        html += '<p class="meta">Hai già giocato: ' + (official.titoliGiusti != null || official.scoringMode === "rebus"
          ? (official.titoliGiusti != null ? official.titoliGiusti : official.risposteEsatte) + "/" + official.totaleDomande +
            " titoli · ⭐ " + (official.stelle || 0) + " · " + Core.formatTempo(official.tempoMs)
          : official.citazioniRisolte != null
          ? official.citazioniRisolte + "/" + official.totaleDomande + " frasi · ⭐ " + (official.stelle || 0) +
            " · concluso " + (official.conclusioneFormattata || "—")
          : official.pezziSistemati != null
          ? (official.stella ? "⭐ stella · " : "senza stella · ") +
            "tempo effettivo " + (official.tempoEffettivoFormattato || Core.formatTempo(official.tempoMs)) +
            " · " + (official.aiutiUsati || 0) + (official.aiutiUsati === 1 ? " aiuto" : " aiuti")
          : official.paroleIndovinate != null
          ? official.paroleIndovinate + "/" + official.totaleDomande + " parole · " +
            (official.superato ? "turno superato" : "turno non superato") + " · " + Core.formatTempo(official.tempoMs)
          : official.scoringMode === "scacco"
          ? (official.risposteEsatte >= official.totaleDomande ? "⛩️ arrivata al torii" : "fila " + official.risposteEsatte + "/" + official.totaleDomande) +
            " in " + Core.formatTempo(official.tempoMs)
          : official.scoringMode === "memory"
          ? (official.coppie != null ? official.coppie : official.risposteEsatte) + "/" + official.totaleDomande +
            " coppie · bonus +" + (official.bonusCombo != null ? official.bonusCombo : Math.max(0, (official.punteggio || 0) - (official.risposteEsatte || 0))) +
            " · totale " + official.punteggio + " in " + Core.formatTempo(official.tempoMs)
          : (official.scoringMode === "dadi" || official.scoringMode === "bowling")
          ? official.risposteEsatte + "/" + official.totaleDomande + " punti in " + Core.formatTempo(official.tempoMs)
          : official.punteggio + " punti in " + Core.formatTempo(official.tempoMs)) + "</p>";
      } else if (inProgress && (game.scoringMode === "rebus" || (session.engineState && session.engineState.kind === "rebus"))) {
        var rbAns = (session.engineState && session.engineState.answers) || [];
        var rbN = ((session.engineState && session.engineState.order) || []).length || 7;
        var rbT = rbAns.filter(function (x) { return x && x.titleOk; }).length;
        var rbS = rbAns.filter(function (x) { return x && x.star; }).length;
        html += '<p class="meta">In corso · ' + rbAns.filter(Boolean).length + "/" + rbN + " rebus · " + rbT +
          (rbT === 1 ? " titolo" : " titoli") + " · ⭐ " + rbS +
          " · tempo netto " + Core.formatTempo((session.timer && session.timer.elapsedMs) || 0) + "</p>";
      } else if (inProgress && game.noTimer) {
        var cq = (session.engineState && session.engineState.q) || [];
        var solvedN = cq.filter(function (x) { return x && x.solved; }).length;
        var starN = cq.filter(function (x) { return x && x.star; }).length;
        html += '<p class="meta">In corso · ' + solvedN + "/" + (cq.length || 9) + " frasi decifrate · ⭐ " + starN + "</p>";
      } else if (inProgress) {
        var waitingTitle = session.engineState && session.engineState.complete && !session.engineState.titleResolved;
        html += '<p class="meta">' + (waitingTitle
          ? "Puzzle ricomposto: manca solo di indovinare il titolo"
          : "Partita in pausa · tempo netto " + Core.formatTempo((session.timer && session.timer.elapsedMs) || 0)) + "</p>";
      }
      if (status === "closed") {
        html += '<p class="meta">Modalità libera · per divertimento. I nuovi risultati non entrano in classifica.</p>';
      }
      html += '<div class="game-card-actions">';
      if (status === "locked") {
        html += '<button type="button" class="btn" disabled>🔒 Ancora chiuso</button>';
      } else if (status === "closed") {
        if (official) {
          html += '<button type="button" class="btn btn-primary" data-open="' +
            escapeHtml(game.id) + '" data-view="result">Vedi il risultato</button>';
        }
        if (inProgress) {
          html += '<button type="button" class="btn btn-primary" data-open="' +
            escapeHtml(game.id) + '">▶ Riprendi</button>';
        } else {
          html += '<button type="button" class="btn ' + (official ? "btn-ghost" : "btn-primary") + '" data-open="' +
            escapeHtml(game.id) + '" data-view="free">Gioca per divertimento</button>';
        }
      } else if (inProgress && !official) {
        html += '<button type="button" class="btn btn-primary" data-open="' +
          escapeHtml(game.id) + '">▶ Riprendi</button>';
      } else if (official) {
        html += '<button type="button" class="btn btn-primary" data-open="' +
          escapeHtml(game.id) + '" data-view="result">Vedi il risultato</button>';
        html += '<button type="button" class="btn btn-ghost" data-replay="' +
          escapeHtml(game.id) + '">Rigioca per prova</button>';
      } else {
        html += '<button type="button" class="btn btn-primary" data-open="' +
          escapeHtml(game.id) + '">Inizia a giocare</button>';
      }
      html += "</div></article>";
    });
    html += "</div>";
    main.innerHTML = html;
    main.onclick = function (ev) {
      var open = ev.target.closest("[data-open]");
      var replay = ev.target.closest("[data-replay]");
      if (open) {
        ev.preventDefault();
        startOrResume(open.getAttribute("data-open"), false, open.getAttribute("data-view") || "intro");
      } else if (replay) {
        ev.preventDefault();
        startOrResume(replay.getAttribute("data-replay"), true, "intro");
      }
    };
    updateCountdowns();
    if (state.countdownId) clearInterval(state.countdownId);
    state.countdownId = setInterval(updateCountdowns, 1000);
  }

  function updateCountdowns() {
    document.querySelectorAll("[data-countdown]").forEach(function (el) {
      var game = findGame(el.getAttribute("data-countdown"));
      if (!game) return;
      var status = Core.getGameStatus(game, nowMs(), { preview: state.preview });
      var now = nowMs();
      var opens = new Date(game.opensAt).getTime();
      var closes = new Date(game.closesAt).getTime();
      if (status === "locked") {
        el.textContent = "Si sblocca tra " + Core.formatCountdown(opens - now);
      } else if (status === "open" || status === "preview") {
        var prefix = el.getAttribute("data-countdown-kind") === "close" ? "Puntata aperta · chiude tra " : "Chiude tra ";
        el.textContent = prefix + Core.formatCountdown(closes - now);
      } else {
        el.textContent = "Puntata conclusa";
      }
    });
  }

  /* ——— GAME FLOW ——— */

  function ensureNameThen(cb) {
    if (playerName()) { cb(); return; }
    showNameModal(true);
    $("form-nome").dataset.after = "continue";
    window.__afterName = cb;
  }

  function startOrResume(gameId, forceReplay, view) {
    ensureNameThen(function () {
      var game = findGame(gameId);
      if (!game) return;
      var status = Core.getGameStatus(game, nowMs(), { preview: state.preview });
      if (status === "locked") return;
      if (forceReplay) {
        Core.clearGameSession(storage, gameId);
      }
      var realOpen = Core.isInOfficialWindow(game, nowMs());
      state.intent = view || "intro";
      state.freePlay = !realOpen || !!(forceReplay && officialResult(gameId)) || view === "free";
      goGame(gameId);
    });
  }

  function teardownGame() {
    if (state.mounted && state.mounted.destroy) state.mounted.destroy();
    state.mounted = null;
    if (state.timer && state.timer.isRunning()) state.timer.pause();
    if (state.tickId) { clearInterval(state.tickId); state.tickId = null; }
    if (state.countdownId) { clearInterval(state.countdownId); state.countdownId = null; }
    state.game = null;
  }

  function persistSession(extra) {
    if (!state.game || !state.timer) return;
    var engineState = state.mounted && state.mounted.getState ? state.mounted.getState() : null;
    Core.saveGameSession(storage, state.game.id, Object.assign({
      gameId: state.game.id,
      timer: state.timer.toState(),
      engineState: engineState,
      completed: !!(extra && extra.completed),
      paused: !state.timer.isRunning(),
      freePlay: !!state.freePlay
    }, extra || {}));
  }

  function renderFoggedLocked(game) {
    updateFooter(null);
    var day = Core.formatOpenDay(game);
    main.innerHTML =
      '<div class="game-view pregame">' +
        '<div class="game-head">' +
          '<button type="button" class="btn btn-ghost" id="btn-back">← Home</button>' +
        "</div>" +
        '<div class="board-wrap pregame-card is-locked is-fogged" aria-label="Puntata del ' + escapeHtml(day) + ', sorpresa ancora coperta">' +
          fogLayersHtml() +
          '<p class="fog-date">' + escapeHtml(day) + "</p>" +
          '<h2 class="fog-label">Sorpresa…</h2>' +
          '<p class="pregame-lock">Questa puntata è ancora coperta. Si scoprirà da sola quando arriverà il suo giorno.</p>' +
          '<div class="modal-actions" style="justify-content:center;margin-top:16px">' +
            '<button type="button" class="btn btn-primary" id="btn-back-locked">Torna alla home</button>' +
          "</div>" +
        "</div>" +
      "</div>";
    $("btn-back").addEventListener("click", goHome);
    $("btn-back-locked").addEventListener("click", goHome);
  }

  function renderLocked(game) {
    updateFooter(game);
    main.innerHTML =
      '<div class="game-view pregame">' +
        '<div class="game-head">' +
          '<button type="button" class="btn btn-ghost" id="btn-back">← Home</button>' +
        "</div>" +
        '<div class="board-wrap pregame-card is-locked">' +
          '<div class="pregame-badges">' +
            '<span class="badge badge-type badge-' + escapeHtml(game.type) + '">' + Core.typeLabel(game) + "</span>" +
            '<span class="badge badge-status badge-locked">🔒 In arrivo</span>' +
          "</div>" +
          "<h2>" + escapeHtml(game.title) + "</h2>" +
          '<p class="pregame-window">' + escapeHtml(Core.formatWindow(game)) + "</p>" +
          '<p class="pregame-lock">Questo gioco si sblocca in automatico all\'orario della puntata. Fino ad allora resta chiuso per tutte.</p>' +
          '<p class="countdown" data-countdown="' + escapeHtml(game.id) + '"></p>' +
          '<div class="modal-actions" style="justify-content:center;margin-top:16px">' +
            '<button type="button" class="btn btn-primary" id="btn-back-locked">Torna alla home</button>' +
          "</div>" +
        "</div>" +
      "</div>";
    $("btn-back").addEventListener("click", goHome);
    $("btn-back-locked").addEventListener("click", goHome);
    updateCountdowns();
  }

  function renderPregame(game, info) {
    info = info || {};
    updateFooter(game);
    var status = info.status || Core.getGameStatus(game, nowMs(), { preview: state.preview });
    var official = info.official;
    var session = info.session;
    var inProgress = session && session.engineState && !session.completed;
    var free = isFreePlayFor(game) || status === "closed" || status === "preview";
    var lines = howToLines(game);
    var statusHtml;
    if (status === "closed") {
      statusHtml = '<p class="pregame-status" id="pregame-status">Puntata conclusa · Modalità libera per divertimento. Il risultato <strong>non entra in classifica</strong>.</p>';
    } else if (status === "preview" || !Core.isInOfficialWindow(game, nowMs())) {
      statusHtml = '<p class="pregame-status" id="pregame-status">Anteprima · la puntata si apre il ' +
        escapeHtml(Core.formatWindow(game)) + ". Questa prova <strong>non entra in classifica</strong>.</p>";
    } else {
      statusHtml = '<p class="pregame-status countdown" id="pregame-status" data-countdown="' +
        escapeHtml(game.id) + '" data-countdown-kind="close"></p>';
    }
    var startLabel = inProgress ? "▶ Riprendi" : (free && status === "closed" ? "Gioca per divertimento" : "Inizia");
    var progressNote = inProgress && game.noTimer
      ? '<p class="meta">Hai una partita in corso: riparti da dove eri rimasta, i progressi sono salvati.</p>'
      : inProgress
      ? '<p class="meta">Hai una partita in corso. Tempo netto finora: ' +
        escapeHtml(Core.formatTempo((session.timer && session.timer.elapsedMs) || 0)) +
        ". Il cronometro riparte quando tocchi Riprendi.</p>"
      : "";
    var officialBlock = official
      ? '<p class="meta">Hai già un risultato ufficiale di questa puntata. Puoi consultarlo; una nuova partita ' +
        (status === "closed" ? "è solo per divertimento e non cambia la classifica." : "di prova non sovrascrive il punteggio ufficiale.") + "</p>" +
        '<button type="button" class="btn btn-ghost" id="btn-vedi-ufficiale">Vedi il risultato ufficiale</button>'
      : "";
    main.innerHTML =
      '<div class="game-view pregame">' +
        '<div class="game-head">' +
          '<button type="button" class="btn btn-ghost" id="btn-back">← Home</button>' +
        "</div>" +
        '<div class="board-wrap pregame-card' + (free ? " is-free" : "") + '">' +
          '<div class="pregame-badges">' +
            '<span class="badge badge-type badge-' + escapeHtml(game.type) + '">' + Core.typeLabel(game) + "</span>" +
            '<span class="badge badge-status badge-' + status + '">' +
              (status === "closed" ? "Puntata conclusa" : status === "preview" ? "Anteprima" : "Puntata aperta") +
            "</span>" +
          "</div>" +
          "<h2>" + escapeHtml(game.title) + "</h2>" +
          '<p class="pregame-window">' + escapeHtml(Core.formatWindow(game)) + "</p>" +
          statusHtml +
          (free ? '<div class="free-banner">Modalità libera · per divertimento. Il risultato <strong>non entra in classifica</strong> e non viene inviato al foglio.</div>' : "") +
          '<h3 class="pregame-howto-title">Come si gioca</h3>' +
          "<ul class=\"pregame-howto\">" +
            lines.map(function (t) { return "<li>" + escapeHtml(t) + "</li>"; }).join("") +
          "</ul>" +
          progressNote +
          officialBlock +
          '<div class="modal-actions pregame-actions">' +
            '<button type="button" class="btn btn-primary" id="btn-inizia">' + startLabel + "</button>" +
          "</div>" +
        "</div>" +
      "</div>";
    $("btn-back").addEventListener("click", goHome);
    if ($("btn-vedi-ufficiale")) {
      $("btn-vedi-ufficiale").addEventListener("click", function () {
        renderResult(game, official, { already: true });
      });
    }
    $("btn-inizia").addEventListener("click", function () {
      state.intent = "play";
      state.freePlay = free;
      beginPlay(game, { official: official, session: loadSession(game), status: status });
    });
    updateCountdowns();
    if (state.countdownId) clearInterval(state.countdownId);
    state.countdownId = setInterval(updateCountdowns, 1000);
  }

  function renderGame(gameId) {
    var game = findGame(gameId);
    if (!game) { goHome(); return; }
    var status = Core.getGameStatus(game, nowMs(), { preview: state.preview });
    var official = officialResult(game.id);
    var session = loadSession(game);
    var intent = state.intent || "intro";
    state.intent = "intro";

    teardownGame();
    state.view = "game";
    state.game = game;
    document.body.classList.add("is-playing");

    if (status === "locked") {
      if (Core.isFogged(game, nowMs(), fogOptions())) renderFoggedLocked(game);
      else renderLocked(game);
      return;
    }
    if (intent === "result" && official) {
      renderResult(game, official, { already: true });
      return;
    }
    if (intent !== "play") {
      renderPregame(game, { official: official, session: session, status: status });
      return;
    }

    beginPlay(game, { official: official, session: session, status: status });
  }

  function beginPlay(game, info) {
    info = info || {};
    var official = info.official;
    var session = info.session;
    var status = info.status || Core.getGameStatus(game, nowMs(), { preview: state.preview });
    state.game = game;
    state.freePlay = isFreePlayFor(game) || status === "closed" || status === "preview";
    updateFooter(game);

    var engine = (window.GameEngines || {})[game.engine];
    if (!engine || typeof engine.mount !== "function") {
      main.innerHTML = "<p>Motore non trovato per questo gioco.</p>";
      return;
    }

    teardownGame();
    state.view = "game";
    state.game = game;
    document.body.classList.add("is-playing");

    var savedTimer = session && session.timer;
    state.timer = Core.TimerEngine.fromState(savedTimer || { elapsedMs: 0 });

    main.innerHTML =
      '<div class="game-view' + (state.freePlay ? " is-free" : "") + (game.noTimer ? " no-timer" : "") + '">' +
        (state.freePlay
          ? '<div class="free-banner" id="free-banner">Modalità libera · per divertimento. Il risultato <strong>non entra in classifica</strong> e non viene inviato al foglio.</div>'
          : "") +
        '<div class="game-head">' +
          '<button type="button" class="btn btn-ghost" id="btn-back">← Home</button>' +
          '<span class="badge badge-type badge-' + escapeHtml(game.type) + '">' + Core.typeLabel(game) + "</span>" +
          "<h2>" + escapeHtml(game.title) + "</h2>" +
          '<div class="timer-box">' +
            '<span class="timer-readout" id="timer-readout">' + Core.formatTempo(state.timer.getElapsedMs()) + "</span>" +
            '<button type="button" class="btn btn-danger" id="btn-pause">⏸ Metti in pausa</button>' +
            '<button type="button" class="btn btn-primary hidden" id="btn-resume-inline">▶ Riprendi</button>' +
          "</div>" +
        "</div>" +
        '<div class="board-wrap" id="board-wrap">' +
          '<div class="board-live" id="board"></div>' +
          '<div class="pause-overlay">' +
            "<p>Tempo in pausa. Il tabellone è nascosto, così puoi staccare senza sbirciatine extra 😉</p>" +
            '<button type="button" class="btn btn-primary" id="btn-resume-overlay">▶ Riprendi</button>' +
          "</div>" +
        "</div>" +
        '<div id="sync-slot"></div>' +
      "</div>";

    $("btn-back").addEventListener("click", function () {
      if (state.timer && !state.timer.isStopped()) {
        state.timer.pause();
        persistSession({ paused: true });
      }
      goHome();
    });
    $("btn-pause").addEventListener("click", function () { setPaused(true, "manual"); });
    $("btn-resume-inline").addEventListener("click", function () { setPaused(false); });
    $("btn-resume-overlay").addEventListener("click", function () { setPaused(false); });

    var shouldPromptResume = !!(session && session.engineState && !session.completed);
    if (session && session.engineState && session.engineState.complete && state.timer) {
      state.timer.stop();
    }
    state.mounted = engine.mount($("board"), {
      game: game,
      playerName: playerName(),
      savedState: session,
      getElapsedMs: function () { return state.timer.getElapsedMs(); },
      /* Il Puzzle ferma il cronometro a puzzle finito, prima di mostrare il risultato. */
      freezeTimer: function () {
        if (!state.timer) return;
        if (state.timer.isRunning()) state.timer.pause();
        if (!state.timer.isStopped()) state.timer.stop();
        var pauseBtn = $("btn-pause");
        var resumeBtn = $("btn-resume-inline");
        if (pauseBtn) pauseBtn.classList.add("hidden");
        if (resumeBtn) resumeBtn.classList.add("hidden");
        if (state.mounted) persistSession();
      },
      onProgress: function () { persistSession(); },
      onPartial: onGamePartial,
      onComplete: onGameComplete
    });

    startTicker();

    if (shouldPromptResume) {
      /* Già confermato dalla schermata iniziale: niente secondo modal. */
      if (state.timer && !state.timer.isStopped()) state.timer.start();
      setPaused(false);
      persistSession({ paused: false, freePlay: !!state.freePlay });
    } else if (engine.ready === false) {
      /* scaffold: no auto-start of a competitive timer, but keep it ready */
      state.timer.start();
      persistSession({ freePlay: !!state.freePlay });
    } else {
      state.timer.start();
      persistSession({ freePlay: !!state.freePlay });
      setPaused(false);
    }
  }

  function startTicker() {
    if (state.tickId) clearInterval(state.tickId);
    state.tickId = setInterval(function () {
      var el = $("timer-readout");
      if (el && state.timer) el.textContent = Core.formatTempo(state.timer.getElapsedMs());
    }, 250);
  }

  function setPaused(paused, reason) {
    if (!state.timer) return;
    var frozen = state.timer.isStopped();
    var wrap = $("board-wrap");
    var pauseBtn = $("btn-pause");
    var resumeBtn = $("btn-resume-inline");
    if (paused) {
      if (!frozen) state.timer.pause();
      if (wrap) wrap.classList.add("is-paused");
      if (pauseBtn) pauseBtn.classList.add("hidden");
      if (resumeBtn) resumeBtn.classList.remove("hidden");
      persistSession({ paused: true, reason: reason || "manual" });
    } else {
      hideResumeModal();
      if (!frozen) state.timer.resume();
      if (wrap) wrap.classList.remove("is-paused");
      if (pauseBtn) {
        if (frozen) pauseBtn.classList.add("hidden");
        else pauseBtn.classList.remove("hidden");
      }
      if (resumeBtn) resumeBtn.classList.add("hidden");
      persistSession({ paused: false });
    }
  }

  function openResumeModal(game, session) {
    var modal = $("modal-riprendi");
    var text = $("resume-text");
    var elapsed = (session && session.timer && session.timer.elapsedMs) || 0;
    if (session && session.engineState && session.engineState.complete) {
      text.textContent = "Hai ricomposto il puzzle di «" + game.title +
        "». Tempo netto: " + Core.formatTempo(elapsed) +
        ". Manca solo di indovinare il titolo: il cronometro resta fermo.";
    } else {
      text.textContent = "Hai una partita in corso a «" + game.title +
        "». Tempo netto finora: " + Core.formatTempo(elapsed) +
        ". Il cronometro riparte solo quando sei pronta.";
    }
    modal.hidden = false;
  }

  function hideResumeModal() {
    $("modal-riprendi").hidden = true;
  }

  function buildResultFromScore(score) {
    var result = {
      timestamp: new Date().toISOString(),
      playerName: playerName(),
      gameId: state.game.id,
      titoloGioco: state.game.title,
      tipo: state.game.type,
      risposteEsatte: score.risposteEsatte,
      totaleDomande: score.totaleDomande,
      errori: score.errori,
      tempoMs: score.elapsedMs,
      tempoFormattato: Core.formatTempo(score.elapsedMs),
      punteggio: score.punteggio,
      scoringMode: score.scoringMode,
      formula: score.formula,
      statoInvio: "in_coda"
    };
    /* Campi extra del gioco (es. Impiccato: parole indovinate, superato, set, aiuti). */
    if (score.paroleIndovinate != null) {
      result.paroleIndovinate = score.paroleIndovinate;
      result.superato = !!score.superato;
      result.setAssegnato = score.setAssegnato;
      result.aiutiUsati = score.aiutiUsati || 0;
    }

    /* Memory a 3 step: coppie (RisposteEsatte) + bonus combo 3x (Punteggio - RisposteEsatte) = Totale (Punteggio). */
    if (score.memory || score.scoringMode === "memory") {
      result.memory = true;
      result.coppie = score.coppie != null ? score.coppie : score.risposteEsatte;
      result.bonusCombo = score.bonusCombo != null ? score.bonusCombo : Math.max(0, (score.punteggio || 0) - (score.risposteEsatte || 0));
    }

    /* Ruota della Fortuna: bancarotte subite (solo per il riepilogo locale). */
    if (score.ruota) {
      result.ruota = true;
      result.bancarotte = score.bancarotte || 0;
    }

    /* Bowling: birilli per tiro (solo per il riepilogo locale). */
    if (score.bowling) {
      result.bowling = true;
      result.birilli = (score.birilli || []).join("-");
      result.strike = score.strike || 0;
    }

    /* Scacco...Matto!!: dettagli solo per il riepilogo locale (il foglio usa RisposteEsatte = fila e TempoMs). */
    if (score.scacco) {
      result.scacco = true;
      result.arrivata = !!score.arrivata;
      result.giuste = score.giuste;
      result.domandeUsate = score.domandeUsate;
      result.vetri = score.vetri;
      result.ripartenze = score.ripartenze;
      result.colore = score.colore;
    }

    /* Emoji-rebus: titoli, stelline, tempo netto. */
    if (score.rebus) {
      result.rebus = true;
      result.titoliGiusti = score.titoliGiusti;
      result.stelle = score.stelle;
      result.stella = score.stelle;
      result.completato = !!score.completato;
    }

    /* Crittogramma: frasi, stelline e MOMENTO di conclusione (tempoMs = conclusione − apertura, per l'ordinamento). */
    if (score.crittogramma) {
      result.crittogramma = true;
      result.aggiorna = true;
      result.citazioniRisolte = score.citazioniRisolte;
      result.stelle = score.stelle;
      result.stella = score.stelle;
      result.aiutiUsati = score.aiutiUsati || 0;
      result.penalitaMs = score.penalitaMs || 0;
      result.completato = !!score.completato;
      result.conclusioneMs = score.conclusioneMs;
      result.conclusioneFormattata = score.conclusioneFormattata;
      result.tempoFormattato = score.conclusioneFormattata;
    }

    /* Campi extra del Puzzle: completato, pezzi, aiuti, tempo effettivo (con penalità), immagine. */
    if (score.puzzle) {
      result.completato = !!score.completato;
      result.pezziSistemati = score.pezziSistemati;
      result.aiutiUsati = score.aiutiUsati || 0;
      result.penalitaMs = score.penalitaMs || 0;
      result.tempoEffettivoMs = score.tempoEffettivoMs;
      result.tempoEffettivoFormattato = Core.formatTempo(score.tempoEffettivoMs);
      result.immagineAssegnata = score.immagineAssegnata;
      result.immagineTitolo = score.titoloRivelato;
      result.immaginePiattaforma = score.piattaformaRivelata;
      result.immagineAnno = score.annoRivelato;
      result.immagineFile = score.fileRivelato;
      result.stella = !!score.stella;
      result.tentativiTitolo = score.tentativiTitolo || 0;
    }
    return result;
  }

  /** Invio parziale (Crittogramma): ogni frase risolta o stellina aggiorna la riga in classifica. */
  function onGamePartial(score) {
    if (!state.game || !score || !score.citazioniRisolte) return;
    var record = Core.shouldRecordOfficial(state.game, nowMs(), { freePlay: state.freePlay });
    if (!record) return;
    var result = buildResultFromScore(score);
    result.parziale = true;
    var me = playerName();
    /* Il nuovo invio è cumulativo: sostituisce i parziali ancora in coda. */
    Core.listPending(storage).forEach(function (x) {
      if (x.gameId === result.gameId && x.playerName === me && x.crittogramma) Core.removePending(storage, x.queueId);
    });
    Core.submitResult(result, config.sheetsEndpoint || "", {
      storage: storage,
      online: navigator.onLine !== false
    }).then(function () { refreshChrome(); });
  }

  function onGameComplete(score) {
    if (!state.game || !state.timer) return;
    state.timer.stop();
    var wrap = $("board-wrap");
    if (wrap) wrap.classList.remove("is-paused");
    var result = buildResultFromScore(score);
    var record = Core.shouldRecordOfficial(state.game, nowMs(), { freePlay: state.freePlay });

    if (!record) {
      persistSession({ completed: true, score: result, freePlay: true });
      if (!state.freePlay && !Core.isInOfficialWindow(state.game, nowMs())) {
        main.innerHTML =
          '<div class="game-view"><div class="board-wrap result-card">' +
          "<h3>Puntata conclusa</h3>" +
          "<p>Il tempo a disposizione per questa puntata è finito prima che tu terminassi: il risultato non viene registrato in classifica.</p>" +
          '<div class="modal-actions" style="justify-content:center;margin-top:16px">' +
          '<button type="button" class="btn btn-primary" id="btn-back-closed">Torna alla home</button>' +
          '<button type="button" class="btn btn-ghost" id="btn-libera-closed">Gioca per divertimento</button>' +
          "</div></div></div>";
        $("btn-back-closed").addEventListener("click", goHome);
        $("btn-libera-closed").addEventListener("click", function () {
          startOrResume(state.game.id, true, "free");
        });
        return;
      }
      renderResult(state.game, result, { freePlay: true, lastPractice: result });
      refreshChrome();
      return;
    }

    persistSession({ completed: true, score: result });
    var official = Core.saveOfficialResult(storage, result);
    var usedOfficial = official.isOfficial;

    if (usedOfficial) {
      Core.submitResult(result, config.sheetsEndpoint || "", {
        storage: storage,
        online: navigator.onLine !== false
      }).then(function () {
        refreshChrome();
        renderResult(state.game, official.result, {
          already: official.alreadySubmitted,
          justSent: true
        });
      });
    } else {
      renderResult(state.game, official.result, { already: true, practice: true, lastPractice: result });
    }
    refreshChrome();
  }

  function renderResult(game, result, flags) {
    flags = flags || {};
    updateFooter(game);
    var pending = Core.listPending(storage).some(function (x) { return x.gameId === game.id && x.playerName === playerName(); });
    var endpoint = (config.sheetsEndpoint || "").trim();
    var free = !!flags.freePlay;
    var statusHtml;
    if (free) {
      statusHtml = '<div class="sync-banner">Modalità libera: questo risultato <strong>non è stato inviato</strong> e <strong>non entra in classifica</strong>.</div>';
    } else if (!endpoint) {
      statusHtml = '<div class="sync-banner">Salvato in locale — verrà inviato alla classifica appena incollerai l\'URL di Google Sheets in config.js e toccherai «Sincronizza ora».</div>';
    } else if (pending || navigator.onLine === false) {
      statusHtml = '<div class="sync-banner">Salvato in locale — verrà inviato appena torna la connessione. <button type="button" class="btn btn-primary" id="btn-sync-result">Sincronizza ora</button></div>';
    } else {
      statusHtml = '<div class="sync-banner is-ok">Punteggio ufficiale salvato e pronto per la classifica privata.</div>';
    }

    var practiceNote = free
      ? "<p>Questa partita era per divertimento: la classifica non viene aggiornata" +
        (officialResult(game.id) && !flags.freeIsOfficial ? " e il tuo risultato ufficiale resta quello già salvato" : "") +
        ".</p>"
      : flags.practice
      ? "<p>Questa era una prova: il punteggio ufficiale resta il primo inviato.</p>"
      : (flags.already && !flags.justSent ? "<p>Hai già completato questo gioco: ecco il punteggio ufficiale.</p>" : "");

    main.innerHTML =
      '<div class="game-view' + (free ? " is-free" : "") + '">' +
        (free
          ? '<div class="free-banner" id="free-banner">Modalità libera · per divertimento. Il risultato <strong>non entra in classifica</strong> e non viene inviato al foglio.</div>'
          : "") +
        '<div class="game-head">' +
          '<button type="button" class="btn btn-ghost" id="btn-back">← Home</button>' +
          '<span class="badge badge-type badge-' + escapeHtml(game.type) + '">' + Core.typeLabel(game) + "</span>" +
          "<h2>" + escapeHtml(game.title) + "</h2>" +
        "</div>" +
        '<div class="board-wrap result-card">' +
          "<h3>Ecco il tuo risultato!</h3>" +
          practiceNote +
          (result.superato != null
            ? '<p class="result-verdict ' + (result.superato ? "is-pass" : "is-fail") + '">' +
              (result.superato ? "Turno superato! 🎉" : "Turno non superato: servivano almeno 3 parole.") + "</p>"
            : "") +
          (result.immagineTitolo
            ? '<div class="puzzle-reveal">' +
                (result.immagineFile ? '<img src="' + escapeHtml(result.immagineFile) + '" alt="Il puzzle completato" loading="lazy">' : "") +
                '<p class="result-verdict ' + (result.stella ? "is-pass" : "is-fail") + '">' +
                  (result.stella ? "Stella presa! ⭐" : "Nessuna stella: il titolo non è stato indovinato.") + "</p>" +
                '<p class="puzzle-reveal-title">Il puzzle era: <strong>' + escapeHtml(result.immagineTitolo) + "</strong></p>" +
                '<p class="puzzle-reveal-meta">' + escapeHtml([result.immagineAnno, result.immaginePiattaforma ? "su " + result.immaginePiattaforma : ""].filter(Boolean).join(" · ")) + "</p>" +
              "</div>"
            : "") +
          (result.titoliGiusti != null || result.scoringMode === "rebus"
            ? '<div class="result-grid">' +
                '<div><span class="k">Titoli indovinati</span><span class="v">' + (result.titoliGiusti != null ? result.titoliGiusti : result.risposteEsatte) + " / " + result.totaleDomande + "</span></div>" +
                '<div><span class="k">Stelline</span><span class="v">⭐ ' + (result.stelle || 0) + "</span></div>" +
                '<div><span class="k">Tempo netto</span><span class="v">' + escapeHtml(result.tempoFormattato) + "</span></div>" +
                '<div><span class="k">Giocatrice</span><span class="v">' + escapeHtml(result.playerName) + "</span></div>" +
              "</div>"
            : result.citazioniRisolte != null
            ? '<div class="result-grid">' +
                '<div><span class="k">Frasi decifrate</span><span class="v">' + result.citazioniRisolte + " / " + result.totaleDomande + "</span></div>" +
                '<div><span class="k">Stelline</span><span class="v">⭐ ' + (result.stelle || 0) + "</span></div>" +
                '<div><span class="k">Concluso il</span><span class="v">' + escapeHtml(result.conclusioneFormattata || result.tempoFormattato) + "</span></div>" +
                '<div><span class="k">Aiuti usati</span><span class="v">' + (result.aiutiUsati || 0) + "</span></div>" +
                '<div><span class="k">Giocatrice</span><span class="v">' + escapeHtml(result.playerName) + "</span></div>" +
              "</div>"
            : result.pezziSistemati != null
            ? '<div class="result-grid">' +
                '<div><span class="k">Stella</span><span class="v">' + (result.stella ? "⭐ Sì" : "No") + "</span></div>" +
                '<div><span class="k">Pezzi sistemati</span><span class="v">' + result.pezziSistemati + " / " + result.totaleDomande + "</span></div>" +
                '<div><span class="k">Tempo netto</span><span class="v">' + escapeHtml(result.tempoFormattato) + "</span></div>" +
                '<div><span class="k">Aiuti usati</span><span class="v">' + (result.aiutiUsati || 0) + "</span></div>" +
                '<div><span class="k">Tempo effettivo</span><span class="v">' + escapeHtml(result.tempoEffettivoFormattato || result.tempoFormattato) + "</span></div>" +
                '<div><span class="k">Giocatrice</span><span class="v">' + escapeHtml(result.playerName) + "</span></div>" +
              "</div>"
            : result.scoringMode === "memory"
            ? '<div class="result-grid">' +
                '<div><span class="k">Coppie trovate</span><span class="v">' + (result.coppie != null ? result.coppie : result.risposteEsatte) + " / " + result.totaleDomande + "</span></div>" +
                '<div><span class="k">Bonus 3×</span><span class="v">+' + (result.bonusCombo != null ? result.bonusCombo : Math.max(0, (result.punteggio || 0) - (result.risposteEsatte || 0))) + "</span></div>" +
                '<div><span class="k">Totale</span><span class="v">' + result.punteggio + "</span></div>" +
                '<div><span class="k">Tempo netto</span><span class="v">' + escapeHtml(result.tempoFormattato) + "</span></div>" +
                '<div><span class="k">Errori</span><span class="v">' + (result.errori || 0) + "</span></div>" +
                '<div><span class="k">Giocatrice</span><span class="v">' + escapeHtml(result.playerName) + "</span></div>" +
              "</div>"
            : result.ruota
            ? '<div class="result-grid">' +
                '<div><span class="k">Punti totali</span><span class="v">' + result.punteggio + "</span></div>" +
                '<div><span class="k">Manche completate</span><span class="v">' + result.risposteEsatte + " / " + result.totaleDomande + "</span></div>" +
                '<div><span class="k">Tempo netto</span><span class="v">' + escapeHtml(result.tempoFormattato) + "</span></div>" +
                '<div><span class="k">Errori</span><span class="v">' + (result.errori || 0) + "</span></div>" +
                '<div><span class="k">Bancarotte</span><span class="v">' + (result.bancarotte || 0) + "</span></div>" +
                '<div><span class="k">Giocatrice</span><span class="v">' + escapeHtml(result.playerName) + "</span></div>" +
              "</div>"
            : result.scoringMode === "scacco"
            ? '<div class="result-grid">' +
                '<div><span class="k">Traguardo</span><span class="v">' + (result.risposteEsatte >= result.totaleDomande ? "⛩️ Torii raggiunto" : "Fila " + result.risposteEsatte + " / " + result.totaleDomande) + "</span></div>" +
                '<div><span class="k">Tempo netto</span><span class="v">' + escapeHtml(result.tempoFormattato) + "</span></div>" +
                (result.giuste != null ? '<div><span class="k">Risposte giuste</span><span class="v">' + result.giuste + " / " + (result.domandeUsate || 0) + "</span></div>" : "") +
                (result.vetri != null ? '<div><span class="k">Vetri presi</span><span class="v">' + result.vetri + "</span></div>" : "") +
                '<div><span class="k">Giocatrice</span><span class="v">' + escapeHtml(result.playerName) + "</span></div>" +
              "</div>"
            : '<div class="result-grid">' +
                (result.paroleIndovinate != null
                  ? '<div><span class="k">Parole indovinate</span><span class="v">' + result.paroleIndovinate + " / " + result.totaleDomande + "</span></div>"
                  : (result.scoringMode === "dadi" || result.scoringMode === "bowling")
                  ? '<div><span class="k">Punti</span><span class="v">' + result.risposteEsatte + " / " + result.totaleDomande + "</span></div>"
                  : '<div><span class="k">Punteggio</span><span class="v">' + result.punteggio + "</span></div>") +
                '<div><span class="k">Tempo netto</span><span class="v">' + escapeHtml(result.tempoFormattato) + "</span></div>" +
                (result.paroleIndovinate != null
                  ? '<div><span class="k">Aiuti usati</span><span class="v">' + (result.aiutiUsati || 0) + "</span></div>" +
                    '<div><span class="k">Il tuo set</span><span class="v">Set ' + result.setAssegnato + "</span></div>"
                  : (result.scoringMode === "dadi" || result.scoringMode === "bowling")
                  ? '<div><span class="k">Errori</span><span class="v">' + (result.errori || 0) + "</span></div>"
                  : '<div><span class="k">Risposte esatte</span><span class="v">' + result.risposteEsatte + " / " + result.totaleDomande + "</span></div>") +
                '<div><span class="k">Giocatrice</span><span class="v">' + escapeHtml(result.playerName) + "</span></div>" +
              "</div>") +
          '<p class="formula">' + escapeHtml(result.formula || Core.FORMULE[game.scoringMode] || "") + "</p>" +
          statusHtml +
          '<div class="modal-actions" style="justify-content:center;margin-top:16px">' +
            '<button type="button" class="btn btn-primary" id="btn-back-2">Torna alla home</button>' +
            (function () {
              var st = Core.getGameStatus(game, nowMs(), { preview: state.preview });
              if (st === "locked") return "";
              var lab = st === "closed" || free ? "Gioca per divertimento" : "Rigioca per prova";
              return '<button type="button" class="btn btn-ghost" id="btn-libera-result">' + lab + "</button>";
            })() +
          "</div>" +
        "</div>" +
      "</div>";
    $("btn-back").addEventListener("click", goHome);
    $("btn-back-2").addEventListener("click", goHome);
    var syncBtn = $("btn-sync-result");
    if (syncBtn) syncBtn.addEventListener("click", function () { syncNow(); });
    var liberaBtn = $("btn-libera-result");
    if (liberaBtn) {
      liberaBtn.addEventListener("click", function () {
        startOrResume(game.id, true, "free");
      });
    }
  }

  function syncNow() {
    var endpoint = (config.sheetsEndpoint || "").trim();
    Core.flushPendingQueue(storage, endpoint, {
      storage: storage,
      online: navigator.onLine !== false
    }).then(function (res) {
      refreshChrome();
      var slot = $("sync-slot");
      if (slot) {
        if (!endpoint) {
          slot.innerHTML = '<div class="sync-banner">Per inviare la classifica incolla l\'URL della Web App in config.js (c\'è la guida nel README).</div>';
        } else if (res.remaining === 0) {
          slot.innerHTML = '<div class="sync-banner is-ok">Tutto sincronizzato!</div>';
        } else {
          slot.innerHTML = '<div class="sync-banner">Ancora ' + res.remaining +
            " risultat" + (res.remaining === 1 ? "o" : "i") +
            " in coda. Riprova quando sei in linea.</div>";
        }
      }
    });
  }

  /* ——— NAV / EVENTS ——— */

  function applyRoute() {
    state.preview = isPreview();
    refreshChrome();
    var route = routeFromHash();
    if (route.view === "game") renderGame(route.id);
    else renderHome();
  }

  $("form-nome").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var name = $("input-nome").value;
    if (!Core.setPlayerName(storage, name)) return;
    hideNameModal();
    refreshChrome();
    var cb = window.__afterName;
    window.__afterName = null;
    if (cb) cb();
  });

  $("btn-nome").addEventListener("click", function () { showNameModal(false); });
  $("btn-sync").addEventListener("click", syncNow);

  $("btn-riprendi").addEventListener("click", function () { setPaused(false); });
  $("btn-ricomincia").addEventListener("click", function () {
    if (!state.game) return;
    hideResumeModal();
    Core.clearGameSession(storage, state.game.id);
    var id = state.game.id;
    teardownGame();
    renderGame(id);
  });
  $("btn-resume-home").addEventListener("click", function () {
    hideResumeModal();
    goHome();
  });

  window.addEventListener("hashchange", applyRoute);
  window.addEventListener("online", function () {
    refreshChrome();
    syncNow();
  });
  window.addEventListener("offline", refreshChrome);

  document.addEventListener("visibilitychange", function () {
    if (!state.game || !state.timer || state.timer.isStopped()) return;
    if (state.game.noTimer) return;
    if (document.hidden) {
      if (state.timer.isRunning()) {
        state.pausedByHide = true;
        setPaused(true, "visibility");
      }
    } else if (state.pausedByHide) {
      state.pausedByHide = false;
      /* Resta in pausa e mostra il pulsante Riprendi: non rubiamo secondi se stavi al telefono. */
      openResumeModal(state.game, Core.loadGameSession(storage, state.game.id) || { timer: state.timer.toState() });
    }
  });

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.addEventListener("controllerchange", function () {
      if (window.__scervellamentoReloading) return;
      window.__scervellamentoReloading = true;
      location.reload();
    });
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then(function (reg) {
        if (reg && typeof reg.update === "function") reg.update();
      }).catch(function () {});
    });
  }

  state.preview = isPreview();
  if (!playerName()) showNameModal(true);
  applyRoute();
})();
