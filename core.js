/**
 * Motore condiviso della piattaforma "Buon Scervellamento!".
 * Funziona sia nel browser (window.PiattaformaCore) sia in Node (module.exports),
 * così i test automatici verificano la stessa logica usata in gioco.
 */
(function (root) {
  "use strict";

  var STORAGE_KEYS = {
    playerName: "scervellamento_player_name",
    pendingQueue: "scervellamento_pending_queue",
    results: "scervellamento_results",
    gameStatePrefix: "scervellamento_state_"
  };

  var FORMULE = {
    tempo:
      "Punteggio = max(0, 10.000 − secondi netti). Più sei veloce, più punti fai.",
    tempo_e_risposte:
      "Punteggio = (risposte esatte × 1.000) + max(0, 5.000 − secondi netti) − (errori × 50).",
    memory:
      "Ogni coppia vale 1 punto (max 30); ogni 3 coppie giuste di fila vale +1 punto bonus (colonna separata). Classifica: Totale (Coppie + Bonus), poi tempo netto più breve, poi ordine di consegna.",
    parole_e_tempo:
      "Classifica: prima le parole indovinate (con almeno 3 su 5 superi il turno), a parità vince il tempo netto più breve.",
    dadi:
      "Classifica: prima i punti (massimo 15), a parità vince il tempo netto più breve. In ogni manche: +1 per ogni gruppo giusto, −1 per ogni gruppo sbagliato (mai sotto zero); «NON C'È» giusto vale 1.",
    puzzle:
      "Classifica: prima chi ha la stella ⭐ (titolo indovinato), poi il tempo effettivo più basso = tempo netto + 60 secondi per ogni aiuto usato. " +
      "Si entra in classifica solo completando il puzzle (i non completati restano in fondo). A parità di stella e tempo, meno aiuti; poi chi ha inviato prima.",
    crittogramma:
      "Classifica: 1) frasi decifrate (max 9), 2) stelline ⭐ (drama indovinato), 3) a parità vince chi ha concluso per prima: conta il momento (giorno e ora) in cui hai risolto l'ultima frase, " +
      "più 30 secondi per ogni aiuto usato. Il tempo netto non conta.",
    bowling:
      "Classifica: prima i punti (massimo 60), a parità vince il tempo netto più breve. Per ogni tiro: risposta giusta = punti pari ai birilli abbattuti (0 birilli = 1 punto, strike = 20 punti); sbagliata o a tempo scaduto = 0.",
    scacco:
      "Classifica: prima chi arriva al torii (fila 12), in ordine di tempo netto; poi la fila raggiunta (più in alto è meglio) e, a parità, il tempo netto più breve. La pausa non conta.",
    rebus:
      "Classifica: 1) titoli indovinati (max 7), 2) stelline ⭐ (titolo e gruppo giusti), 3) a parità vince il tempo netto più breve. La pausa non conta."
  };

  function gameStateKey(gameId) {
    return STORAGE_KEYS.gameStatePrefix + gameId;
  }

  function parseMs(isoOrMs) {
    if (typeof isoOrMs === "number") return isoOrMs;
    var t = new Date(isoOrMs).getTime();
    return Number.isFinite(t) ? t : NaN;
  }

  /**
   * Stato di un gioco rispetto a una data (default: adesso).
   * Con options.preview === true i giochi ancora chiusi diventano "preview".
   * @returns {"locked"|"open"|"closed"|"preview"}
   */
  function getGameStatus(game, nowMs, options) {
    var now = nowMs == null ? Date.now() : nowMs;
    var preview = !!(options && options.preview);
    var opens = parseMs(game.opensAt);
    var closes = parseMs(game.closesAt);
    if (!Number.isFinite(opens) || !Number.isFinite(closes)) return "locked";
    if (now < opens) return preview ? "preview" : "locked";
    /* Alle 21:15 / 23:00 in punto la puntata è già chiusa: niente nuovi invii. */
    if (now >= closes) return "closed";
    return "open";
  }

  /**
   * La prossima puntata che deve ancora aprire (opensAt > now), o null.
   */
  function nextUpcomingGame(games, nowMs) {
    var now = nowMs == null ? Date.now() : nowMs;
    var upcoming = (games || []).filter(function (g) {
      var opens = parseMs(g && g.opensAt);
      return Number.isFinite(opens) && opens > now;
    }).sort(function (a, b) {
      return parseMs(a.opensAt) - parseMs(b.opensAt);
    });
    return upcoming[0] || null;
  }

  /**
   * True se in calendario la puntata va coperta dalla nebbia.
   * In anteprima mai. Puntate aperte o già chiuse: mai.
   * Se c'è una puntata aperta, tutte le future sono coperte.
   * Se non c'è niente di aperto, la prima in arrivo resta visibile; le successive no.
   */
  function isFogged(game, nowMs, options) {
    if (!game) return false;
    if (options && options.preview) return false;
    var now = nowMs == null ? Date.now() : nowMs;
    var status = getGameStatus(game, now);
    if (status === "open" || status === "closed" || status === "preview") return false;
    var games = (options && options.games) || [];
    var hasOpen = games.some(function (g) { return getGameStatus(g, now) === "open"; });
    if (hasOpen) return true;
    var next = nextUpcomingGame(games, now);
    if (!next) return true;
    return game.id !== next.id;
  }

  /** True solo durante la finestra ufficiale: opensAt inclusa, closesAt esclusa. */
  function isInOfficialWindow(game, nowMs) {
    var now = nowMs == null ? Date.now() : nowMs;
    var opens = parseMs(game && game.opensAt);
    var closes = parseMs(game && game.closesAt);
    return Number.isFinite(opens) && Number.isFinite(closes) && now >= opens && now < closes;
  }

  /**
   * Si registra in classifica solo una partita finita DENTRO la finestra ufficiale.
   * Anteprima, modalità libera e «rigioca per prova» restano fuori.
   */
  function shouldRecordOfficial(game, nowMs, options) {
    if (options && (options.freePlay || options.practice || options.preview || options.libera)) return false;
    return isInOfficialWindow(game, nowMs);
  }

  function typeLabel(game) {
    return (game && game.type === "bonus") ? "BONUS" : "NORMALE";
  }

  function typeLabelLunga(game) {
    return (game && game.type === "bonus") ? "Bonus" : "Gioco normale";
  }

  function statusLabel(status) {
    return {
      open: "Aperto",
      locked: "In arrivo",
      closed: "Puntata conclusa",
      preview: "Anteprima",
      free: "Modalità libera"
    }[status] || status;
  }

  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  /** Formatta un intervallo in mm:ss (o h:mm:ss se serve). */
  function formatTempo(ms) {
    var total = Math.max(0, Math.round(Number(ms) || 0));
    var s = Math.floor(total / 1000);
    var h = Math.floor(s / 3600);
    var m = Math.floor((s % 3600) / 60);
    var sec = s % 60;
    if (h > 0) return h + ":" + pad2(m) + ":" + pad2(sec);
    return m + ":" + pad2(sec);
  }

  /** Countdown leggibile in italiano: "6g 12h 04m" / "03h 12m 05s" / "12m 05s". */
  function formatCountdown(ms) {
    var total = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
    var d = Math.floor(total / 86400);
    var h = Math.floor((total % 86400) / 3600);
    var m = Math.floor((total % 3600) / 60);
    var s = total % 60;
    if (d > 0) return d + "g " + pad2(h) + "h " + pad2(m) + "m";
    if (h > 0) return pad2(h) + "h " + pad2(m) + "m " + pad2(s) + "s";
    return pad2(m) + "m " + pad2(s) + "s";
  }

  function formatRome(isoOrMs) {
    var d = new Date(typeof isoOrMs === "number" ? isoOrMs : parseMs(isoOrMs));
    if (!Number.isFinite(d.getTime())) return "—";
    try {
      return new Intl.DateTimeFormat("it-IT", {
        timeZone: "Europe/Rome",
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
      }).format(d);
    } catch (e) {
      return d.toISOString();
    }
  }

  function romeParts(isoOrMs) {
    var d = new Date(typeof isoOrMs === "number" ? isoOrMs : parseMs(isoOrMs));
    if (!Number.isFinite(d.getTime())) return null;
    try {
      var parts = new Intl.DateTimeFormat("it-IT", {
        timeZone: "Europe/Rome",
        weekday: "short",
        day: "numeric",
        month: "short",
        hour: "numeric",
        minute: "2-digit",
        second: "2-digit",
        hour12: false,
        hourCycle: "h23"
      }).formatToParts(d);
      var map = {};
      parts.forEach(function (p) {
        if (p.type !== "literal") map[p.type] = p.value;
      });
      if (map.month) map.month = map.month.replace(/\./g, "").toLowerCase();
      if (map.weekday) map.weekday = map.weekday.replace(/\./g, "").toLowerCase();
      return map;
    } catch (e) {
      return null;
    }
  }

  function formatClock(parts) {
    var hour = String(parseInt(parts.hour, 10));
    var minute = String(parts.minute == null ? "00" : parts.minute).padStart(2, "0");
    return hour + ":" + minute;
  }

  /**
   * Momento di conclusione, ora italiana: "12 dic 18:40".
   * Usato dal Crittogramma sia a schermo sia nel foglio.
   */
  function formatConclusione(isoOrMs) {
    var p = romeParts(isoOrMs);
    if (!p) return "—";
    var h = String(parseInt(p.hour, 10)).padStart(2, "0");
    var m = String(p.minute == null ? "00" : p.minute).padStart(2, "0");
    var sec = String(p.second == null ? "00" : p.second).padStart(2, "0");
    return p.day + " " + p.month + " " + h + ":" + m + (sec === "00" ? "" : ":" + sec);
  }

  function formatDay(parts) {
    return parts.weekday + " " + parts.day + " " + parts.month;
  }

  /**
   * Intervallo in italiano per la card.
   * Stesso giorno: "gio 3 dic · 20:00–21:15"
   * Più giorni:    "sab 5 dic 9:00 → dom 6 dic 23:00"
   */
  function formatWindow(gameOrOpens, closesAt) {
    var opens = gameOrOpens && typeof gameOrOpens === "object"
      ? gameOrOpens.opensAt
      : gameOrOpens;
    var closes = gameOrOpens && typeof gameOrOpens === "object"
      ? gameOrOpens.closesAt
      : closesAt;
    var a = romeParts(opens);
    var b = romeParts(closes);
    if (!a || !b) return "—";
    if (a.day === b.day && a.month === b.month) {
      return formatDay(a) + " · " + formatClock(a) + "–" + formatClock(b);
    }
    return formatDay(a) + " " + formatClock(a) + " → " + formatDay(b) + " " + formatClock(b);
  }

  /** Solo il giorno di apertura, senza orario: "mer 16 dic". */
  function formatOpenDay(gameOrOpens) {
    var opens = gameOrOpens && typeof gameOrOpens === "object" ? gameOrOpens.opensAt : gameOrOpens;
    var a = romeParts(opens);
    return a ? formatDay(a) : "—";
  }

  function paceLabel(game) {
    var pace = game && game.pace;
    if (pace === "veloce") return "Gioco veloce · pensato per un'ora e un quarto";
    if (pace === "impegnativo") return "Gioco impegnativo · hai più tempo per scervellarti · risultati annunciati dopo la chiusura";
    if (game && game.type === "bonus") return "Gioco veloce · pensato per un'ora e un quarto";
    if (game && game.type === "normale") return "Gioco impegnativo · hai più tempo per scervellarti · risultati annunciati dopo la chiusura";
    return "";
  }

  function computeScore(input) {
    var mode = (input && input.scoringMode) || "tempo";
    var elapsedMs = Math.max(0, Number(input && input.elapsedMs) || 0);
    var secondi = Math.floor(elapsedMs / 1000);
    var esatte = Math.max(0, Number(input && input.risposteEsatte) || 0);
    var errori = Math.max(0, Number(input && input.errori) || 0);
    var punteggio;
    if (mode === "memory") {
      var bonus = Math.max(0, Number(input && input.bonusCombo) || 0);
      punteggio = esatte + bonus;
    } else if (mode === "tempo_e_risposte") {
      punteggio = esatte * 1000 + Math.max(0, 5000 - secondi) - errori * 50;
    } else if (mode === "parole_e_tempo") {
      /* Ordinabile con un solo numero: prima le parole, poi il tempo (meno secondi = più punti). */
      punteggio = esatte * 10000 + Math.max(0, 9999 - secondi);
    } else if (mode === "dadi" || mode === "bowling" || mode === "scacco") {
      /* Prima i punti, poi il tempo (meno secondi = più punti): un solo numero ordinabile. */
      punteggio = esatte * 10000 + Math.max(0, 9999 - secondi);
    } else if (mode === "crittogramma" || mode === "rebus") {
      /* Titoli/frasi, poi stelline (la classifica vera usa anche il tempo o il momento). */
      var stelle = Math.max(0, Number(input && input.stelle) || 0);
      punteggio = esatte * 100 + stelle * 10;
    } else if (mode === "puzzle") {
      /* Stella vale di più del tempo; il tempo è quello effettivo (netto + penalità aiuti). */
      var eff = Number(input && input.tempoEffettivoMs);
      var secEff = Math.floor((isFinite(eff) && eff >= 0 ? eff : elapsedMs) / 1000);
      var star = input && (input.stella === true || input.stella === "sì" || input.stella === "si" || input.stella === 1);
      punteggio = (star ? 100000 : 0) + Math.max(0, 10000 - secEff);
    } else {
      punteggio = Math.max(0, 10000 - secondi);
    }
    punteggio = Math.max(0, Math.round(punteggio));
    return {
      punteggio: punteggio,
      scoringMode: mode,
      formula: FORMULE[mode] || FORMULE.tempo,
      secondiNetti: secondi,
      risposteEsatte: esatte,
      totaleDomande: Math.max(0, Number(input && input.totaleDomande) || 0),
      errori: errori,
      elapsedMs: elapsedMs
    };
  }

  /**
   * Cronometro del tempo netto di gioco (ms).
   * pause() congela elapsedMs; resume()/start() riparte da quel valore.
   * stop() chiude definitivamente la misurazione (fine partita).
   */
  function TimerEngine(initial) {
    this.elapsedMs = Math.max(0, Number(initial && initial.elapsedMs) || 0);
    this.running = false;
    this.stopped = !!(initial && initial.stopped);
    this._startedAt = null;
  }

  TimerEngine.prototype._commit = function () {
    if (this.running && this._startedAt != null) {
      this.elapsedMs += Date.now() - this._startedAt;
      this._startedAt = Date.now();
    }
  };

  TimerEngine.prototype.getElapsedMs = function () {
    if (this.running && this._startedAt != null) {
      return this.elapsedMs + (Date.now() - this._startedAt);
    }
    return this.elapsedMs;
  };

  TimerEngine.prototype.start = function () {
    if (this.stopped || this.running) return this;
    this.running = true;
    this._startedAt = Date.now();
    return this;
  };

  TimerEngine.prototype.pause = function () {
    if (this.stopped) return this;
    this._commit();
    this.running = false;
    this._startedAt = null;
    return this;
  };

  TimerEngine.prototype.resume = function () {
    return this.start();
  };

  TimerEngine.prototype.stop = function () {
    this.pause();
    this.stopped = true;
    this.running = false;
    return this;
  };

  TimerEngine.prototype.isRunning = function () {
    return !!this.running && !this.stopped;
  };

  TimerEngine.prototype.isStopped = function () {
    return !!this.stopped;
  };

  TimerEngine.prototype.toState = function () {
    return {
      elapsedMs: this.getElapsedMs(),
      running: false,
      stopped: !!this.stopped
    };
  };

  TimerEngine.fromState = function (state) {
    return new TimerEngine(state || {});
  };

  /* —— Persistenza (localStorage o store in memoria per i test) —— */

  function safeParse(raw, fallback) {
    if (raw == null || raw === "") return fallback;
    try {
      return JSON.parse(raw);
    } catch (e) {
      return fallback;
    }
  }

  function getItem(storage, key) {
    if (!storage) return null;
    try {
      return storage.getItem(key);
    } catch (e) {
      return null;
    }
  }

  function setItem(storage, key, value) {
    if (!storage) return false;
    try {
      storage.setItem(key, value);
      return true;
    } catch (e) {
      return false;
    }
  }

  function removeItem(storage, key) {
    if (!storage) return;
    try {
      storage.removeItem(key);
    } catch (e) {}
  }

  function getPlayerName(storage) {
    var n = getItem(storage, STORAGE_KEYS.playerName);
    return n ? String(n).trim() : "";
  }

  function setPlayerName(storage, name) {
    var n = String(name || "").trim();
    if (n) setItem(storage, STORAGE_KEYS.playerName, n);
    else removeItem(storage, STORAGE_KEYS.playerName);
    return n;
  }

  function saveGameSession(storage, gameId, payload) {
    var data = Object.assign({}, payload, { savedAt: Date.now() });
    setItem(storage, gameStateKey(gameId), JSON.stringify(data));
    return data;
  }

  function loadGameSession(storage, gameId) {
    return safeParse(getItem(storage, gameStateKey(gameId)), null);
  }

  function clearGameSession(storage, gameId) {
    removeItem(storage, gameStateKey(gameId));
  }

  function listResults(storage) {
    var list = safeParse(getItem(storage, STORAGE_KEYS.results), []);
    return Array.isArray(list) ? list : [];
  }

  function saveOfficialResult(storage, result) {
    var list = listResults(storage);
    var existing = list.findIndex(function (r) {
      return r.gameId === result.gameId && r.playerName === result.playerName;
    });
    if (existing >= 0) {
      return { result: list[existing], isOfficial: false, alreadySubmitted: true };
    }
    list.push(result);
    setItem(storage, STORAGE_KEYS.results, JSON.stringify(list));
    return { result: result, isOfficial: true, alreadySubmitted: false };
  }

  function listPending(storage) {
    var list = safeParse(getItem(storage, STORAGE_KEYS.pendingQueue), []);
    return Array.isArray(list) ? list : [];
  }

  function enqueuePending(storage, result) {
    var list = listPending(storage);
    var item = Object.assign({}, result, {
      queueId: result.queueId || "q_" + Date.now() + "_" + Math.random().toString(36).slice(2, 8),
      queuedAt: result.queuedAt || Date.now(),
      statoInvio: "in_coda"
    });
    list.push(item);
    setItem(storage, STORAGE_KEYS.pendingQueue, JSON.stringify(list));
    return item;
  }

  function removePending(storage, queueId) {
    var list = listPending(storage).filter(function (x) {
      return x.queueId !== queueId;
    });
    setItem(storage, STORAGE_KEYS.pendingQueue, JSON.stringify(list));
    return list;
  }

  function updatePendingStatus(storage, queueId, statoInvio, extra) {
    var list = listPending(storage).map(function (x) {
      if (x.queueId !== queueId) return x;
      return Object.assign({}, x, extra || {}, { statoInvio: statoInvio });
    });
    setItem(storage, STORAGE_KEYS.pendingQueue, JSON.stringify(list));
    return list;
  }

  /**
   * Invia un risultato all'endpoint Google Apps Script.
   * Se l'endpoint è vuoto, oppure siamo offline, oppure il POST fallisce,
   * il risultato resta in coda locale (pendingQueue).
   */
  function submitResult(result, endpoint, options) {
    var storage = options && options.storage;
    var fetchFn = (options && options.fetchFn) || (typeof fetch === "function" ? fetch : null);
    var online = options && Object.prototype.hasOwnProperty.call(options, "online")
      ? !!options.online
      : (typeof navigator === "undefined" ? true : navigator.onLine !== false);

    if (result && (result.freePlay || result.libera || result.practice || result.anteprima)) {
      return Promise.resolve({ ok: false, queued: false, rejected: true, reason: "free_play" });
    }

    var payload = Object.assign({}, result);
    if (!payload.queueId) {
      payload = enqueuePending(storage, payload);
    }

    if (!endpoint || !String(endpoint).trim()) {
      updatePendingStatus(storage, payload.queueId, "locale", {
        motivo: "Endpoint Google Sheets non ancora configurato"
      });
      return Promise.resolve({
        ok: false,
        queued: true,
        reason: "no_endpoint",
        item: payload
      });
    }

    if (!online) {
      updatePendingStatus(storage, payload.queueId, "in_coda", { motivo: "offline" });
      return Promise.resolve({
        ok: false,
        queued: true,
        reason: "offline",
        item: payload
      });
    }

    if (!fetchFn) {
      updatePendingStatus(storage, payload.queueId, "in_coda", { motivo: "no_fetch" });
      return Promise.resolve({ ok: false, queued: true, reason: "no_fetch", item: payload });
    }

    var body = JSON.stringify(payload);
    return fetchFn(endpoint, {
      method: "POST",
      // text/plain evita il preflight CORS con Apps Script
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: body
    }).then(function (res) {
      var ok = !res || res.ok !== false;
      // Anche le risposte "opaque" (no-cors) le consideriamo un tentativo riuscito
      // solo se non c'è uno status esplicito di errore.
      if (res && typeof res.status === "number" && res.type !== "opaque" && res.status >= 400) {
        ok = false;
      }
      if (ok) {
        removePending(storage, payload.queueId);
        return { ok: true, queued: false, item: payload };
      }
      updatePendingStatus(storage, payload.queueId, "errore", {
        motivo: "HTTP " + (res && res.status)
      });
      return { ok: false, queued: true, reason: "http_error", item: payload };
    }).catch(function (err) {
      updatePendingStatus(storage, payload.queueId, "in_coda", {
        motivo: String(err && err.message ? err.message : err)
      });
      return { ok: false, queued: true, reason: "network", item: payload };
    });
  }

  function flushPendingQueue(storage, endpoint, options) {
    var items = listPending(storage);
    if (!items.length) return Promise.resolve({ flushed: 0, remaining: 0, results: [] });
    var chain = Promise.resolve();
    var results = [];
    items.forEach(function (item) {
      chain = chain.then(function () {
        return submitResult(item, endpoint, Object.assign({}, options, { storage: storage })).then(function (r) {
          results.push(r);
        });
      });
    });
    return chain.then(function () {
      return {
        flushed: results.filter(function (r) { return r.ok; }).length,
        remaining: listPending(storage).length,
        results: results
      };
    });
  }

  /* —— Set di parole assegnato in base al nickname (stesso nickname → stesso set) —— */

  function normalizeNickname(name) {
    var s = String(name == null ? "" : name).trim().toLowerCase();
    if (s.normalize) s = s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    return s.replace(/\s+/g, " ");
  }

  /** FNV-1a a 32 bit: stabile su ogni dispositivo e browser. */
  function hashString(str) {
    var h = 0x811c9dc5;
    var s = String(str);
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h >>> 0;
  }

  /**
   * Indice (0-based) del set assegnato. overrides: { "nickname": numeroSet (1-based) }.
   */
  function assignSetIndex(name, count, overrides) {
    var n = Math.max(1, Number(count) || 1);
    var key = normalizeNickname(name);
    if (overrides) {
      var keys = Object.keys(overrides);
      for (var i = 0; i < keys.length; i++) {
        if (normalizeNickname(keys[i]) === key) {
          var forced = Math.floor(Number(overrides[keys[i]]));
          if (forced >= 1 && forced <= n) return forced - 1;
        }
      }
    }
    return hashString(key) % n;
  }

  /**
   * Classifica: prima parole indovinate (desc), poi tempo netto (asc),
   * poi chi ha inviato prima. Per il Puzzle: completato, stella, tempo effettivo, aiuti, invio.
   * Usata dai test e rispecchiata in Code.gs.
   */
  function compareRanking(a, b) {
    /* Puzzle: completato (sì prima), stella ⭐, tempo effettivo (netto + penalità aiuti) asc, meno aiuti, invio. */
    if (a.tempoEffettivoMs != null && b.tempoEffettivoMs != null) {
      var ca = a.completato === false ? 0 : 1;
      var cb = b.completato === false ? 0 : 1;
      if (ca !== cb) return cb - ca;
      var sa = (a.stella === true || a.stella === "sì" || a.stella === "si" || a.stella === 1) ? 1 : 0;
      var sb = (b.stella === true || b.stella === "sì" || b.stella === "si" || b.stella === 1) ? 1 : 0;
      if (sa !== sb) return sb - sa;
      var ea = Number(a.tempoEffettivoMs) || 0;
      var eb = Number(b.tempoEffettivoMs) || 0;
      if (ea !== eb) return ea - eb;
      var ha = Number(a.aiutiUsati) || 0;
      var hb = Number(b.aiutiUsati) || 0;
      if (ha !== hb) return ha - hb;
      return String(a.timestamp || "") < String(b.timestamp || "") ? -1 : 1;
    }
    var pa = Number(a.paroleIndovinate != null ? a.paroleIndovinate : a.risposteEsatte) || 0;
    var pb = Number(b.paroleIndovinate != null ? b.paroleIndovinate : b.risposteEsatte) || 0;
    if (pb !== pa) return pb - pa;
    /* Crittogramma / emoji-rebus: a parità di titoli (o frasi) contano le stelline, poi il tempo/momento. */
    if (a.stelle != null && b.stelle != null) {
      var sta = Number(a.stelle) || 0;
      var stb = Number(b.stelle) || 0;
      if (sta !== stb) return stb - sta;
    }
    var ta = Number(a.tempoMs) || 0;
    var tb = Number(b.tempoMs) || 0;
    if (ta !== tb) return ta - tb;
    return String(a.timestamp || "") < String(b.timestamp || "") ? -1 : 1;
  }

  function rankResults(list) {
    return list.slice().sort(compareRanking);
  }

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffle(array, rng) {
    var a = array.slice();
    var rand = rng || Math.random;
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rand() * (i + 1));
      var tmp = a[i];
      a[i] = a[j];
      a[j] = tmp;
    }
    return a;
  }

  var API = {
    STORAGE_KEYS: STORAGE_KEYS,
    FORMULE: FORMULE,
    getGameStatus: getGameStatus,
    nextUpcomingGame: nextUpcomingGame,
    isFogged: isFogged,
    isInOfficialWindow: isInOfficialWindow,
    shouldRecordOfficial: shouldRecordOfficial,
    typeLabel: typeLabel,
    typeLabelLunga: typeLabelLunga,
    statusLabel: statusLabel,
    formatTempo: formatTempo,
    formatCountdown: formatCountdown,
    formatRome: formatRome,
    formatWindow: formatWindow,
    formatOpenDay: formatOpenDay,
    formatConclusione: formatConclusione,
    paceLabel: paceLabel,
    computeScore: computeScore,
    TimerEngine: TimerEngine,
    getPlayerName: getPlayerName,
    setPlayerName: setPlayerName,
    saveGameSession: saveGameSession,
    loadGameSession: loadGameSession,
    clearGameSession: clearGameSession,
    listResults: listResults,
    saveOfficialResult: saveOfficialResult,
    listPending: listPending,
    enqueuePending: enqueuePending,
    removePending: removePending,
    submitResult: submitResult,
    flushPendingQueue: flushPendingQueue,
    normalizeNickname: normalizeNickname,
    hashString: hashString,
    assignSetIndex: assignSetIndex,
    compareRanking: compareRanking,
    rankResults: rankResults,
    mulberry32: mulberry32,
    shuffle: shuffle,
    gameStateKey: gameStateKey
  };

  root.PiattaformaCore = API;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = API;
  }
})(typeof window !== "undefined" ? window : globalThis);
