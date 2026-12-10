/**
 * Crittogramma · «Messaggi cifrati» (puntata NORMALE, 3 giorni).
 *
 * Nove frasi di drama asiatici, in ordine di difficoltà, a CATENA: la frase
 * successiva si apre solo dopo aver decifrato la precedente e chiuso il
 * passaggio «da quale drama viene?» (stellina se indovini).
 *
 * Cifrario a simboli: ogni lettera dell'alfabeto italiano è sostituita da un
 * simbolo (stessa lettera = stesso simbolo, nella stessa frase). La
 * corrispondenza cambia da giocatrice a giocatrice (seme = nickname + puntata
 * + frase), quindi le amiche non possono scambiarsi «la chiave».
 *
 * Classifica: 1) frasi decifrate, 2) stelline, 3) a parità il MOMENTO di
 * conclusione (giorno e ora dell'ultima frase risolta + penalità aiuti).
 *
 * Aiuto 💡: la lettera svelata diventa GIALLA e FISSA (bloccata: non si sovrascrive, non si
 * cancella, sopravvive a ricarica e a «Controlla la frase»). Indizi sul drama: dal momento del
 * «via» di ogni frase (q.started, un timestamp salvato nello stato) il primo dopo 1 minuto, poi
 * uno al minuto; nel config sono offuscati come le frasi e non contengono mai il titolo.
 *
 * Anti-copia: niente testo nel DOM per la frase (simboli = SVG, lettere
 * disegnate da un pseudo-elemento CSS), niente selezione / copia / incolla /
 * menu contestuale / trascinamento. Nel config le frasi sono offuscate.
 *
 * Contratto window.GameEngines.crittogramma:
 *   mount(container, { game, playerName, savedState, onProgress, onPartial, onComplete })
 *     → { getState(), destroy() }
 *   onPartial(score): frase risolta / stellina (invio parziale alla classifica)
 *   onComplete(score): tutte e nove chiuse (invio finale)
 */
(function (root) {
  "use strict";
  var engines = root.GameEngines || (root.GameEngines = {});
  var Core = root.PiattaformaCore;

  var LETTERS = "ABCDEFGHILMNOPQRSTUVZ".split("");
  var KEY_DEFAULT = "scervella26";
  var STATE_VERSION = 1;

  /* ——— Simboli: 24 forme SVG ben distinguibili (non sono testo, quindi non si copiano) ——— */
  var S = 'fill="currentColor"';
  var R = 'fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"';
  var SHAPES = [
    '<circle cx="12" cy="12" r="8" ' + S + "/>",
    '<circle cx="12" cy="12" r="7.4" ' + R + "/>",
    '<rect x="4.5" y="4.5" width="15" height="15" rx="1.6" ' + S + "/>",
    '<rect x="5.2" y="5.2" width="13.6" height="13.6" rx="1.6" ' + R + "/>",
    '<path d="M12 3.5 21 20H3z" ' + S + "/>",
    '<path d="M12 4.6 19.6 19H4.4z" ' + R + "/>",
    '<path d="M12 20.5 3 4h18z" ' + S + "/>",
    '<path d="M12 2.5 21.5 12 12 21.5 2.5 12z" ' + S + "/>",
    '<path d="M12 3.6 20.4 12 12 20.4 3.6 12z" ' + R + "/>",
    '<path d="M12 2.8l2.7 6 6.5.6-4.9 4.3 1.5 6.4L12 16.7 6.2 20.1l1.5-6.4L2.8 9.4l6.5-.6z" ' + S + "/>",
    '<path d="M12 4v16M4 12h16" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round"/>',
    '<path d="M5.5 5.5l13 13M18.5 5.5l-13 13" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/>',
    '<path d="M12 3l7.8 4.5v9L12 21l-7.8-4.5v-9z" ' + R + "/>",
    '<path d="M12 20.5S3.5 15 3.5 9a4.6 4.6 0 0 1 8.5-2.4A4.6 4.6 0 0 1 20.5 9c0 6-8.5 11.5-8.5 11.5z" ' + S + "/>",
    '<path d="M15.5 3.5a9 9 0 1 0 5 12.5 7 7 0 0 1-5-12.5z" ' + S + "/>",
    '<path d="M4 6.5h16M4 12h16M4 17.5h16" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>',
    '<path d="M6.5 4v16M12 4v16M17.5 4v16" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>',
    '<path d="M3 16l4.5-8 4.5 8 4.5-8L21 16" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>',
    '<path d="M12 4a8 8 0 0 0 0 16z" ' + S + "/>",
    '<path d="M12 4a8 8 0 0 1 0 16z" ' + S + "/>",
    '<circle cx="12" cy="12" r="8.2" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="12" cy="12" r="3.2" ' + S + "/>",
    '<path d="M5.5 4.5l14 7.5-14 7.5z" ' + R + "/>",
    '<path d="M18.5 4.5 4.5 12l14 7.5z" ' + S + "/>",
    '<path d="M2.5 12q3.4-7.5 6.5 0t6.5 0 6 0" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>'
  ];

  function symbolSvg(index) {
    return '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + SHAPES[index % SHAPES.length] + "</svg>";
  }

  /* ——— Testo: normalizzazione e offuscamento ——— */

  /** MAIUSCOLO senza accenti (è→E, à→A…); solo A–Z e punteggiatura semplice. */
  function normalizeText(s) {
    var t = String(s == null ? "" : s);
    if (t.normalize) t = t.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    t = t.toUpperCase().replace(/[’‘`´]/g, "'").replace(/[«»“”"]/g, "");
    t = t.replace(/[–—]/g, "-").replace(/…/g, "...");
    return t.replace(/\s+/g, " ").trim();
  }

  function isLetter(ch) {
    return ch >= "A" && ch <= "Z";
  }

  function xorHex(text, key) {
    var k = String(key || KEY_DEFAULT);
    var out = "";
    for (var i = 0; i < text.length; i++) {
      var v = text.charCodeAt(i) ^ k.charCodeAt(i % k.length);
      out += (v < 16 ? "0" : "") + v.toString(16);
    }
    return out;
  }

  /** Offusca una frase già normalizzata (serve a chi prepara il config, non al gioco). */
  function encodeText(plain, key) {
    return xorHex(normalizeText(plain), key);
  }

  function decodeText(hex, key) {
    var k = String(key || KEY_DEFAULT);
    var h = String(hex || "");
    var out = "";
    for (var i = 0; i + 1 < h.length; i += 2) {
      var v = parseInt(h.substr(i, 2), 16) ^ k.charCodeAt((i / 2) % k.length);
      out += String.fromCharCode(v);
    }
    return out;
  }

  /* ——— Indizi sul drama: testo UTF-16 offuscato (XOR con la chiave, 4 cifre esadecimali per carattere) ——— */

  /** Offusca un indizio (serve a chi prepara il config, non al gioco). */
  function encodeClue(plain, key) {
    var k = String(key || KEY_DEFAULT);
    var t = String(plain == null ? "" : plain);
    var out = "";
    for (var i = 0; i < t.length; i++) {
      var v = t.charCodeAt(i) ^ k.charCodeAt(i % k.length);
      out += ("0000" + v.toString(16)).slice(-4);
    }
    return out;
  }

  function decodeClue(hex, key) {
    var k = String(key || KEY_DEFAULT);
    var h = String(hex || "");
    var out = "";
    for (var i = 0; i + 3 < h.length; i += 4) {
      var v = parseInt(h.substr(i, 4), 16) ^ k.charCodeAt((i / 4) % k.length);
      out += String.fromCharCode(v);
    }
    return out;
  }

  /* ——— Cifrario ——— */

  function seedBase(playerName, gameId) {
    return Core.hashString(Core.normalizeNickname(playerName) + "|" + gameId);
  }

  /**
   * Cifra una frase: restituisce le celle (una per carattere), le lettere
   * usate in ordine di comparsa e la mappa lettera→simbolo.
   */
  function buildCipher(plain, seed) {
    var order = [];
    var seen = {};
    for (var i = 0; i < plain.length; i++) {
      var ch = plain.charAt(i);
      if (isLetter(ch) && !seen[ch]) { seen[ch] = true; order.push(ch); }
    }
    var ids = [];
    for (var s = 0; s < SHAPES.length; s++) ids.push(s);
    var shuffled = Core.shuffle(ids, Core.mulberry32(seed));
    var symOf = {};
    order.forEach(function (ch, idx) { symOf[ch] = shuffled[idx]; });
    var letterOf = {};
    order.forEach(function (ch) { letterOf[symOf[ch]] = ch; });
    var cells = [];
    for (var j = 0; j < plain.length; j++) {
      var c = plain.charAt(j);
      cells.push(isLetter(c) ? { ch: c, sym: symOf[c] } : { ch: c, sym: null });
    }
    var symbols = order.map(function (ch) { return symOf[ch]; });
    return { cells: cells, symbols: symbols, symOf: symOf, letterOf: letterOf, letters: order };
  }

  /** Prepara le frasi per una giocatrice (testo in chiaro solo in memoria). */
  function prepare(data, playerName, gameId) {
    var quotes = (data && data.frasi) || [];
    var key = (data && data.chiave) || KEY_DEFAULT;
    var base = seedBase(playerName, gameId);
    return quotes.map(function (q, i) {
      var plain = decodeText(q.cifrata, key);
      return {
        id: q.id,
        index: i,
        plain: plain,
        dramaKey: q.dramaKey,
        clues: (q.indizi || []).map(function (h) { return decodeClue(h, key); }),
        cipher: buildCipher(plain, Core.hashString(base + "|" + q.id))
      };
    });
  }

  /* ——— Stato ——— */

  function newQuoteState() {
    return { g: {}, lock: {}, ok: {}, miss: {}, solved: false, solvedAt: 0, started: 0, tries: 0, done: false, star: false, pick: null, skipped: false };
  }

  function createState(data, now) {
    var n = ((data && data.frasi) || []).length;
    var q = [];
    for (var i = 0; i < n; i++) q.push(newQuoteState());
    var st = {
      engine: "crittogramma",
      v: STATE_VERSION,
      view: 0,
      selected: null,
      q: q,
      helps: { n: 0, last: 0 },
      errori: 0,
      complete: false
    };
    if (q[0]) q[0].started = now || Date.now();
    return st;
  }

  function validState(saved, data) {
    var n = ((data && data.frasi) || []).length;
    return !!(saved && saved.engine === "crittogramma" && saved.v === STATE_VERSION &&
      Array.isArray(saved.q) && saved.q.length === n && saved.helps);
  }

  /** Indice della frase «attuale» = la prima non ancora chiusa (n se sono tutte chiuse). */
  function currentIndex(state) {
    for (var i = 0; i < state.q.length; i++) if (!state.q[i].done) return i;
    return state.q.length;
  }

  function canOpen(state, i) {
    return i >= 0 && i < state.q.length && i <= currentIndex(state);
  }

  /**
   * Le lettere svelate dall'aiuto sono FISSE: se lo stato salvato ha una lettera bloccata mancante
   * o diversa (stato vecchio, manomesso o danneggiato) la rimettiamo al suo posto. Restituisce
   * quante ne ha ripristinate.
   */
  function enforceLocks(state, prep) {
    var fixed = 0;
    (state.q || []).forEach(function (q, i) {
      if (!q) return;
      if (!q.lock || typeof q.lock !== "object") q.lock = {};
      if (!q.g || typeof q.g !== "object") q.g = {};
      var p = prep[i];
      if (!p) return;
      Object.keys(q.lock).forEach(function (k) {
        if (!q.lock[k]) return;
        var right = p.cipher.letterOf[Number(k)];
        if (!right) return;
        if (q.g[k] !== right) { q.g[k] = right; fixed += 1; }
        if (q.miss) delete q.miss[k];
      });
    });
    return fixed;
  }

  function setLetter(state, i, sym, letter) {
    var q = state.q[i];
    var L = String(letter || "").toUpperCase();
    if (!q || q.solved || q.lock[sym] || LETTERS.indexOf(L) === -1) return false;
    if (q.g[sym] !== L) {
      if (q.ok) delete q.ok[sym];
      if (q.miss) delete q.miss[sym];
    }
    q.g[sym] = L;
    return true;
  }

  function clearLetter(state, i, sym) {
    var q = state.q[i];
    if (!q || q.solved || q.lock[sym]) return false;
    delete q.g[sym];
    if (q.ok) delete q.ok[sym];
    if (q.miss) delete q.miss[sym];
    return true;
  }

  function allFilled(prepQ, qs) {
    return prepQ.cipher.symbols.every(function (s) { return !!qs.g[s]; });
  }

  /** Simboli che hanno la stessa lettera assegnata di un altro simbolo. */
  function conflictSymbols(prepQ, qs) {
    var byLetter = {};
    prepQ.cipher.symbols.forEach(function (s) {
      var l = qs.g[s];
      if (l) (byLetter[l] = byLetter[l] || []).push(s);
    });
    var bad = {};
    Object.keys(byLetter).forEach(function (l) {
      if (byLetter[l].length > 1) byLetter[l].forEach(function (s) { bad[s] = true; });
    });
    return bad;
  }

  function isCorrect(prepQ, qs) {
    return prepQ.cipher.symbols.every(function (s) { return qs.g[s] === prepQ.cipher.letterOf[s]; });
  }

  /** «Controlla»: incompleta | sbagliata | risolta (con il momento esatto). */
  function checkPhrase(state, prep, i, now) {
    var q = state.q[i];
    if (!q || q.solved) return { ok: false, reason: "already" };
    if (!canOpen(state, i)) return { ok: false, reason: "locked" };
    if (!allFilled(prep[i], q)) return { ok: false, reason: "incomplete" };
    markChecked(prep[i], q);
    if (!isCorrect(prep[i], q)) {
      state.errori += 1;
      return { ok: false, reason: "wrong", okCount: Object.keys(q.ok || {}).length };
    }
    q.solved = true;
    q.solvedAt = now || Date.now();
    prep[i].cipher.symbols.forEach(function (s) { q.g[s] = prep[i].cipher.letterOf[s]; });
    return { ok: true, reason: "solved" };
  }

  /** Dopo «Controlla la frase»: le lettere giuste si illuminano e restano verdi; le altre no. */
  function markChecked(prepQ, q) {
    q.ok = {};
    q.miss = {};
    prepQ.cipher.symbols.forEach(function (s) {
      if (q.g[s] === prepQ.cipher.letterOf[s]) q.ok[s] = true;
      else if (q.g[s]) q.miss[s] = true;
    });
  }

  function dramaMatches(prepQ, dramaId) {
    return Core.hashString(dramaId + "|" + prepQ.id) === prepQ.dramaKey;
  }

  function dramaAttempts(data) {
    return Math.max(1, Number(data && data.tentativiDrama) || 2);
  }

  /** Indovina il drama: stellina se giusto; chiude il passaggio a giusto o a tentativi finiti. */
  function guessDrama(state, prep, data, i, dramaId) {
    var q = state.q[i];
    if (!q || !q.solved || q.done) return { ok: false, reason: "not_ready" };
    q.tries += 1;
    q.pick = dramaId;
    var max = dramaAttempts(data);
    if (dramaMatches(prep[i], dramaId)) {
      q.star = true;
      q.done = true;
      return { ok: true, correct: true, done: true, left: 0 };
    }
    state.errori += 1;
    if (q.tries >= max) {
      q.done = true;
      return { ok: true, correct: false, done: true, left: 0 };
    }
    return { ok: true, correct: false, done: false, left: max - q.tries };
  }

  function skipDrama(state, i) {
    var q = state.q[i];
    if (!q || !q.solved || q.done) return false;
    q.skipped = true;
    q.done = true;
    return true;
  }

  function dramaTitle(prepQ, dramas) {
    for (var k = 0; k < dramas.length; k++) {
      if (dramaMatches(prepQ, dramas[k].id)) return dramas[k].titolo;
    }
    return "";
  }

  /* ——— Aiuto con ricarica ——— */

  function helpRules(data) {
    return {
      firstMs: Math.max(0, Number(data && data.aiutoPrimoSec) || 180) * 1000,
      cooldownMs: Math.max(0, Number(data && data.aiutoRicaricaSec) || 600) * 1000,
      max: Math.max(0, Number(data && data.aiutiMax) || 5),
      penaltyMs: (data && data.aiutoPenalitaSec != null)
        ? Math.max(0, Number(data.aiutoPenalitaSec) || 0) * 1000
        : (data && data.aiutoPenalitaMin != null)
          ? Math.max(0, Number(data.aiutoPenalitaMin) || 0) * 60000
          : 30000
    };
  }

  function penaltyLabel(ms) {
    var n = Math.round(Math.max(0, Number(ms) || 0) / 1000);
    if (n === 0) return "0 secondi";
    if (n === 30) return "30 secondi";
    if (n % 60 === 0) {
      var m = n / 60;
      return m === 1 ? "1 minuto" : m + " minuti";
    }
    return n === 1 ? "1 secondo" : n + " secondi";
  }

  /** Quando sarà disponibile il prossimo aiuto per la frase i (null = finiti). */
  function helpReadyAt(state, data, i) {
    var r = helpRules(data);
    if (state.helps.n >= r.max) return null;
    var q = state.q[i];
    var a = (q && q.started ? q.started : 0) + r.firstMs;
    var b = state.helps.last ? state.helps.last + r.cooldownMs : 0;
    return Math.max(a, b);
  }

  function useHelp(state, prep, data, i, sym, now) {
    var q = state.q[i];
    var t = now || Date.now();
    if (!q || q.solved || !canOpen(state, i)) return { ok: false, reason: "locked" };
    if (prep[i].cipher.symbols.indexOf(sym) === -1) return { ok: false, reason: "no_symbol" };
    if (q.lock[sym]) return { ok: false, reason: "already_locked" };
    var ready = helpReadyAt(state, data, i);
    if (ready === null) return { ok: false, reason: "none_left" };
    if (t < ready) return { ok: false, reason: "wait", readyAt: ready };
    q.g[sym] = prep[i].cipher.letterOf[sym];
    q.lock[sym] = true;
    state.helps.n += 1;
    state.helps.last = t;
    return { ok: true, letter: q.g[sym] };
  }

  /* ——— Indizi sul drama (a tempo, calcolati dai timestamp: reggono ricarica e riapertura) ——— */

  function clueRules(data) {
    var first = data && data.indizioPrimoSec != null ? Number(data.indizioPrimoSec) : 60;
    var every = data && data.indizioOgniSec != null ? Number(data.indizioOgniSec) : 60;
    return {
      firstMs: Math.max(0, isFinite(first) ? first : 60) * 1000,
      everyMs: Math.max(1, isFinite(every) && every > 0 ? every : 60) * 1000
    };
  }

  /** Quanti indizi della frase i sono già usciti: il primo dopo firstMs dal «via» (q.started), poi uno ogni everyMs. */
  function cluesUnlocked(state, prep, data, i, now) {
    var q = state.q[i];
    var total = prep[i] && prep[i].clues ? prep[i].clues.length : 0;
    if (!q || !q.started || !total) return 0;
    var r = clueRules(data);
    var el = (now == null ? root.Date.now() : now) - q.started - r.firstMs;
    if (el < 0) return 0;
    return Math.min(total, Math.floor(el / r.everyMs) + 1);
  }

  /** Momento in cui esce il prossimo indizio (null = sono usciti tutti o non c'è il «via»). */
  function nextClueAt(state, prep, data, i, now) {
    var q = state.q[i];
    var total = prep[i] && prep[i].clues ? prep[i].clues.length : 0;
    if (!q || !q.started || !total) return null;
    var n = cluesUnlocked(state, prep, data, i, now);
    if (n >= total) return null;
    var r = clueRules(data);
    return q.started + r.firstMs + n * r.everyMs;
  }

  /* ——— Punteggio ——— */

  function scoreFromState(state, data, game) {
    var total = state.q.length;
    var solved = 0;
    var stars = 0;
    var last = 0;
    state.q.forEach(function (q) {
      if (q.solved) {
        solved += 1;
        if (q.solvedAt > last) last = q.solvedAt;
      }
      if (q.star) stars += 1;
    });
    var r = helpRules(data);
    var penalty = state.helps.n * r.penaltyMs;
    var eff = solved > 0 ? last + penalty : 0;
    var opens = Core.parseMs ? Core.parseMs(game && game.opensAt) : new Date(game && game.opensAt).getTime();
    var tempoMs = solved > 0 && isFinite(opens) ? Math.max(0, eff - opens) : 0;
    var base = Core.computeScore({
      scoringMode: "crittogramma",
      elapsedMs: tempoMs,
      risposteEsatte: solved,
      totaleDomande: total,
      errori: state.errori,
      stelle: stars
    });
    return Object.assign(base, {
      crittogramma: true,
      citazioniRisolte: solved,
      stelle: stars,
      aiutiUsati: state.helps.n,
      penalitaMs: penalty,
      completato: !!state.complete,
      conclusioneRealeMs: last,
      conclusioneMs: eff,
      conclusioneFormattata: solved > 0 ? Core.formatConclusione(eff) : "—"
    });
  }

  /* ——— Interfaccia ——— */

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function mmss(ms) {
    var s = Math.max(0, Math.ceil(ms / 1000));
    var m = Math.floor(s / 60);
    return m + ":" + (s % 60 < 10 ? "0" : "") + (s % 60);
  }

  function mount(container, ctx) {
    var game = ctx.game || {};
    var data = game.data || {};
    var dramas = data.drama || [];
    var player = ctx.playerName || "";
    var prep = prepare(data, player, game.id);
    var clock = function () { return root.Date.now(); };
    var state = validState(ctx.savedState && ctx.savedState.engineState, data)
      ? ctx.savedState.engineState
      : createState(data, clock());
    enforceLocks(state, prep);
    var cluesOpen = true;
    var flashClue = -1;
    var destroyed = false;
    var message = "";
    var dramaDraft = null;
    var tickId = null;

    function persist() {
      if (typeof ctx.onProgress === "function") ctx.onProgress();
    }

    function viewIndex() {
      var cur = currentIndex(state);
      var v = state.view;
      if (typeof v !== "number" || v < 0 || v > Math.min(cur, state.q.length - 1)) v = Math.min(cur, state.q.length - 1);
      state.view = v;
      return v;
    }

    function ensureStarted(i) {
      var q = state.q[i];
      if (q && !q.started) q.started = clock();
    }

    function nextUnassigned(i, from) {
      var syms = prep[i].cipher.symbols;
      var q = state.q[i];
      for (var k = 1; k <= syms.length; k++) {
        var s = syms[(Math.max(0, syms.indexOf(from)) + k) % syms.length];
        if (!q.g[s]) return s;
      }
      return null;
    }

    function ensureSelection(i) {
      var q = state.q[i];
      if (q.solved) { state.selected = null; return; }
      var syms = prep[i].cipher.symbols;
      if (state.selected == null || syms.indexOf(state.selected) === -1) {
        state.selected = null;
        for (var k = 0; k < syms.length; k++) { if (!q.g[syms[k]]) { state.selected = syms[k]; break; } }
        if (state.selected == null) state.selected = syms[0];
      }
    }

    /* — frase a celle: simbolo sopra, lettera sotto (disegnata via CSS, mai come testo) — */
    function phraseHtml(i) {
      var p = prep[i];
      var q = state.q[i];
      var bad = conflictSymbols(p, q);
      var words = [];
      var cur = [];
      p.cipher.cells.forEach(function (c) {
        if (c.ch === " ") { words.push(cur); cur = []; } else cur.push(c);
      });
      words.push(cur);
      return words.map(function (w) {
        return '<span class="cw">' + w.map(function (c) {
          if (c.sym == null) {
            return '<span class="cc cc-p"><i class="cc-sym"></i><i class="cc-let" data-l="' + esc(c.ch) + '"></i></span>';
          }
          var letter = q.solved ? c.ch : (q.g[c.sym] || "");
          var lit = q.solved || (q.ok && q.ok[c.sym]);
          var cls = "cc" + (state.selected === c.sym && !q.solved ? " is-sel" : "") + (lit ? " is-ok" : "") + (q.lock[c.sym] ? " is-lock" : "") + (q.miss && q.miss[c.sym] && !lit && !q.lock[c.sym] ? " is-miss" : "") + (bad[c.sym] && !lit && !q.solved && !q.lock[c.sym] ? " is-bad" : "");
          return '<span class="' + cls + '" data-s="' + c.sym + '"><i class="cc-sym">' + symbolSvg(c.sym) +
            '</i><i class="cc-let" data-l="' + esc(letter) + '"></i></span>';
        }).join("") + "</span>";
      }).join("");
    }

    function legendHtml(i) {
      var p = prep[i];
      var q = state.q[i];
      var bad = conflictSymbols(p, q);
      return p.cipher.symbols.map(function (s) {
        var lit = q.solved || (q.ok && q.ok[s]);
        var cls = "lg" + (state.selected === s && !q.solved ? " is-sel" : "") + (bad[s] && !lit && !q.lock[s] ? " is-bad" : "") + (q.lock[s] ? " is-lock" : "") + (lit ? " is-ok" : "") + (q.miss && q.miss[s] && !lit && !q.lock[s] ? " is-miss" : "");
        var letter = q.solved ? p.cipher.letterOf[s] : (q.g[s] || "");
        return '<button type="button" class="' + cls + '" data-lg="' + s + '"' + (q.solved ? " disabled" : "") + ">" +
          '<i class="cc-sym">' + symbolSvg(s) + '</i><i class="cc-let" data-l="' + esc(letter) + '"></i></button>';
      }).join("");
    }

    function keysHtml(i) {
      var q = state.q[i];
      var usedBy = {};
      prep[i].cipher.symbols.forEach(function (s) { if (q.g[s]) usedBy[q.g[s]] = true; });
      return LETTERS.map(function (L) {
        return '<button type="button" class="ck' + (usedBy[L] ? " is-used" : "") + '" data-k="' + L + '">' + L + "</button>";
      }).join("") + '<button type="button" class="ck ck-del" data-k="DEL" aria-label="Cancella la lettera di questo simbolo">⌫</button>';
    }

    function stripHtml() {
      var cur = currentIndex(state);
      var v = viewIndex();
      return state.q.map(function (q, i) {
        var cls = "cp" + (q.done ? " is-done" : "") + (q.star ? " is-star" : "") + (i === cur ? " is-cur" : "") + (i === v ? " is-view" : "") + (i > cur ? " is-locked" : "");
        var label = i > cur ? "Frase " + (i + 1) + " bloccata" : "Frase " + (i + 1) + (q.star ? ", con stellina" : q.done ? ", chiusa" : "");
        return '<button type="button" class="' + cls + '" data-pill="' + i + '"' + (i > cur ? " disabled" : "") + ' aria-label="' + label + '">' +
          (i > cur ? "🔒" : (i + 1)) + (q.star ? '<b class="cp-star">⭐</b>' : "") + "</button>";
      }).join("");
    }

    function dramaHtml(i) {
      var q = state.q[i];
      var max = dramaAttempts(data);
      if (!q.solved) return "";
      if (q.done) {
        var title = dramaTitle(prep[i], dramas);
        var isLast = i === state.q.length - 1;
        return '<div class="crit-drama is-done">' +
          (q.star
            ? '<p class="crit-drama-res is-pass">⭐ Stellina! Era proprio <strong>' + esc(title) + "</strong>.</p>"
            : '<p class="crit-drama-res is-fail">' + (q.skipped ? "Niente stellina." : "Niente stellina.") + " Il drama era <strong>" + esc(title) + "</strong>.</p>") +
          (isLast
            ? ""
            : '<button type="button" class="btn btn-primary" id="crit-next">Frase ' + (i + 2) + " →</button>") +
          "</div>";
      }
      var left = max - q.tries;
      return '<div class="crit-drama">' +
        '<p class="crit-drama-q"><strong>Da quale drama viene questa frase?</strong> Se indovini prendi una stellina ⭐. ' +
        (left === max ? "Hai " + max + " tentativi." : (left === 1 ? "Ti resta 1 tentativo." : "Ti restano " + left + " tentativi.")) + "</p>" +
        '<div class="crit-drama-list" role="radiogroup" aria-label="Elenco dei drama">' +
        dramas.map(function (d) {
          return '<button type="button" class="cd' + (dramaDraft === d.id ? " is-pick" : "") + '" role="radio" aria-checked="' + (dramaDraft === d.id) + '" data-d="' + esc(d.id) + '">' + esc(d.titolo) + "</button>";
        }).join("") + "</div>" +
        '<div class="crit-actions">' +
        '<button type="button" class="btn btn-primary" id="crit-drama-ok"' + (dramaDraft ? "" : " disabled") + ">Conferma il drama</button>" +
        '<button type="button" class="btn btn-ghost" id="crit-drama-skip">Salta (niente stellina)</button>' +
        "</div></div>";
    }

    /* — indizi sul drama: elenco che cresce con il tempo (timestamp), compare solo finché il drama non è chiuso — */
    function clueNextText(i) {
      var at = nextClueAt(state, prep, data, i, clock());
      if (at === null) return "sono usciti tutti";
      return "prossimo tra " + mmss(at - clock());
    }

    function cluesHtml(i) {
      var q = state.q[i];
      var all = prep[i].clues || [];
      if (!all.length || q.done) return "";
      var n = cluesUnlocked(state, prep, data, i, clock());
      var r = clueRules(data);
      var items = all.slice(0, n).map(function (t, k) {
        return '<li' + (k === flashClue ? ' class="is-new"' : "") + ">" + esc(t) + "</li>";
      }).join("");
      return '<details class="crit-clues" id="crit-clues"' + (cluesOpen ? " open" : "") + ">" +
        '<summary><span class="crit-clues-t">🔎 Indizi sul drama</span> <span class="crit-clues-n" id="crit-clues-n">' + n + "/" + all.length + "</span>" +
        ' <span class="crit-clues-next" id="crit-clues-next">' + esc(clueNextText(i)) + "</span></summary>" +
        '<ol class="crit-clues-list" id="crit-clues-list" aria-live="polite">' + items + "</ol>" +
        (n === 0 ? '<p class="crit-clues-empty" id="crit-clues-empty">Gli indizi sul drama compaiono uno alla volta: il primo dopo ' + penaltyLabel(r.firstMs) + " dal via di questa frase, poi uno ogni " + penaltyLabel(r.everyMs) + ".</p>" : "") +
        "</details>";
    }

    function bindClues() {
      var d = container.querySelector("#crit-clues");
      if (d) d.addEventListener("toggle", function () { cluesOpen = !!d.open; });
    }

    /** Ogni secondo: aggiorna il conto alla rovescia e, quando esce un indizio nuovo, lo aggiunge all'elenco. */
    function updateClues() {
      var i = viewIndex();
      var box = container.querySelector("#crit-clues");
      if (!box || state.q[i].done) return;
      var n = cluesUnlocked(state, prep, data, i, clock());
      var list = container.querySelector("#crit-clues-list");
      if (list && list.children.length !== n) {
        flashClue = n - 1;
        box.outerHTML = cluesHtml(i);
        flashClue = -1;
        bindClues();
        return;
      }
      var nx = container.querySelector("#crit-clues-next");
      var txt = clueNextText(i);
      if (nx && nx.textContent !== txt) nx.textContent = txt;
    }

    function helpLabel(i) {
      var ready = helpReadyAt(state, data, i);
      var r = helpRules(data);
      if (ready === null) return { text: "💡 Aiuti finiti", enabled: false };
      var wait = ready - clock();
      var left = r.max - state.helps.n;
      if (wait > 0) return { text: "💡 Aiuto tra " + mmss(wait), enabled: false };
      return { text: "💡 Aiuto (" + left + ")", enabled: true };
    }

    function scoreLine() {
      var sc = scoreFromState(state, data, game);
      var parts = [sc.citazioniRisolte + "/" + state.q.length + " frasi", "⭐ " + sc.stelle];
      if (sc.citazioniRisolte > 0) parts.push("ultima " + sc.conclusioneFormattata);
      if (sc.aiutiUsati) parts.push(sc.aiutiUsati + (sc.aiutiUsati === 1 ? " aiuto" : " aiuti"));
      return parts.join(" · ");
    }

    function render() {
      if (destroyed) return;
      var i = viewIndex();
      var q = state.q[i];
      ensureStarted(i);
      ensureSelection(i);
      var hl = helpLabel(i);
      container.innerHTML =
        '<div class="crit" data-crit="1">' +
          '<div class="crit-strip" role="group" aria-label="Le nove frasi">' + stripHtml() + "</div>" +
          '<p class="crit-score" id="crit-score">' + esc(scoreLine()) + "</p>" +
          '<div class="crit-card' + (q.solved ? ' is-solved' : '') + '">' +
            '<p class="crit-kicker">Frase ' + (i + 1) + " di " + state.q.length +
              (q.solved ? " · decifrata ✔" : "") + "</p>" +
            '<div class="crit-phrase" id="crit-phrase" role="img" aria-label="Frase cifrata a simboli">' + phraseHtml(i) + "</div>" +
            cluesHtml(i) +
            (q.solved
              ? ""
              : '<p class="crit-tip">Tocca un simbolo, poi scegli la lettera: <strong>sopra resta sempre il simbolo</strong>, sotto compare la lettera che hai scelto. Quando premi «Controlla la frase», le lettere giuste si illuminano di verde e restano verdi. Le lettere svelate con l\'aiuto 💡 diventano <strong>gialle</strong> e restano fisse: non si cambiano né si cancellano. Gli accenti non ci sono (è = E, già = GIA).</p>' +
                '<div class="crit-legend" id="crit-legend" aria-label="Tabella simboli e lettere scelte">' + legendHtml(i) + "</div>" +
                '<div class="crit-keys" id="crit-keys">' + keysHtml(i) + "</div>" +
                '<div class="crit-actions">' +
                  '<button type="button" class="btn btn-primary" id="crit-check">Controlla la frase</button>' +
                  '<button type="button" class="btn btn-ghost" id="crit-help"' + (hl.enabled ? "" : " disabled") + ">" + hl.text + "</button>" +
                "</div>") +
            '<p class="crit-msg" id="crit-msg" role="status" aria-live="polite">' + esc(message) + "</p>" +
          "</div>" +
          dramaHtml(i) +
        "</div>";
      var board = container.querySelector(".crit");
      bind(board);
      bindClues();
      scheduleTick();
    }

    function setMsg(text) {
      message = text || "";
      var el = container.querySelector("#crit-msg");
      if (el) el.textContent = message;
    }

    function afterChange() {
      persist();
      render();
    }

    function assign(letter) {
      var i = viewIndex();
      var q = state.q[i];
      if (q.solved) return;
      if (state.selected == null) { setMsg("Prima tocca un simbolo."); return; }
      if (letter === "DEL") {
        if (q.lock[state.selected]) { setMsg("Quella lettera è gialla: te l'ha svelata l'aiuto, resta fissa."); return; }
        clearLetter(state, i, state.selected);
        message = "";
        afterChange();
        return;
      }
      if (q.lock[state.selected]) { setMsg("Quella lettera è gialla: te l'ha svelata l'aiuto, resta fissa."); return; }
      setLetter(state, i, state.selected, letter);
      message = "";
      var nxt = nextUnassigned(i, state.selected);
      if (nxt != null) state.selected = nxt;
      afterChange();
    }

    function emitScore(final) {
      var sc = scoreFromState(state, data, game);
      if (final) {
        if (typeof ctx.onComplete === "function") ctx.onComplete(sc);
      } else if (typeof ctx.onPartial === "function") {
        ctx.onPartial(sc);
      }
    }

    function finishIfComplete() {
      if (currentIndex(state) >= state.q.length && !state.complete) {
        state.complete = true;
        persist();
        emitScore(true);
        return true;
      }
      return false;
    }

    function onCheck() {
      var i = viewIndex();
      var res = checkPhrase(state, prep, i, clock());
      if (res.reason === "incomplete") { setMsg("Mancano ancora delle lettere: ogni simbolo deve averne una."); return; }
      if (res.reason === "wrong") {
        message = "Non ci siamo ancora: le lettere verdi sono giuste, le altre vanno corrette.";
        persist();
        render();
        return;
      }
      if (res.ok) {
        message = "Frase decifrata! 🎉 Ora indovina il drama.";
        dramaDraft = null;
        persist();
        emitScore(false);
        render();
      }
    }

    function onHelp() {
      var i = viewIndex();
      if (state.selected == null) { setMsg("Scegli prima il simbolo da svelare."); return; }
      var res = useHelp(state, prep, data, i, state.selected, clock());
      if (!res.ok) {
        setMsg(res.reason === "wait" ? "L'aiuto non è ancora ricaricato."
          : res.reason === "already_locked" ? "Quel simbolo è già svelato."
          : res.reason === "none_left" ? "Gli aiuti sono finiti." : "Aiuto non disponibile.");
        return;
      }
      var r = helpRules(data);
      message = "Svelata la lettera " + res.letter + " (gialla e fissa): +" + penaltyLabel(r.penaltyMs) + " sul tuo momento di conclusione.";
      var nxt = nextUnassigned(i, state.selected);
      if (nxt != null) state.selected = nxt;
      afterChange();
    }

    function onDramaConfirm() {
      var i = viewIndex();
      if (!dramaDraft) return;
      var res = guessDrama(state, prep, data, i, dramaDraft);
      if (!res.ok) return;
      dramaDraft = null;
      if (res.correct) {
        message = "";
        persist();
        if (state.q[i].star) emitScore(false);
        if (!finishIfComplete()) render();
      } else if (res.done) {
        message = "";
        persist();
        if (!finishIfComplete()) render();
      } else {
        message = "Non è quello. Ti resta " + res.left + (res.left === 1 ? " tentativo." : " tentativi.");
        persist();
        render();
      }
    }

    function onDramaSkip() {
      var i = viewIndex();
      if (!skipDrama(state, i)) return;
      dramaDraft = null;
      message = "";
      persist();
      if (!finishIfComplete()) render();
    }

    function bind(board) {
      board.addEventListener("click", function (ev) {
        var t = ev.target;
        if (!t || !t.closest) return;
        var i = viewIndex();
        var pill = t.closest("[data-pill]");
        if (pill) {
          var idx = Number(pill.getAttribute("data-pill"));
          if (canOpen(state, idx)) { state.view = idx; state.selected = null; message = ""; dramaDraft = null; ensureStarted(idx); persist(); render(); }
          return;
        }
        var cell = t.closest("[data-s]");
        var lg = t.closest("[data-lg]");
        if ((cell || lg) && !state.q[i].solved) {
          state.selected = Number((cell || lg).getAttribute(cell ? "data-s" : "data-lg"));
          message = "";
          persist();
          render();
          return;
        }
        var key = t.closest("[data-k]");
        if (key) { assign(key.getAttribute("data-k")); return; }
        if (t.closest("#crit-check")) { onCheck(); return; }
        if (t.closest("#crit-help")) { onHelp(); return; }
        var dr = t.closest("[data-d]");
        if (dr) { dramaDraft = dr.getAttribute("data-d"); render(); return; }
        if (t.closest("#crit-drama-ok")) { onDramaConfirm(); return; }
        if (t.closest("#crit-drama-skip")) { onDramaSkip(); return; }
        if (t.closest("#crit-next")) {
          state.view = Math.min(currentIndex(state), state.q.length - 1);
          state.selected = null;
          message = "";
          ensureStarted(state.view);
          persist();
          render();
        }
      });
      /* Anti-copia: niente copia, taglia, incolla, menu contestuale, selezione o trascinamento. */
      ["copy", "cut", "paste", "contextmenu", "selectstart", "dragstart", "beforecopy"].forEach(function (evName) {
        board.addEventListener(evName, function (ev) { ev.preventDefault(); });
      });
    }

    function onKeyDown(ev) {
      if (destroyed || ev.ctrlKey || ev.metaKey || ev.altKey) return;
      var tag = ev.target && ev.target.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      var i = viewIndex();
      if (state.q[i].solved) return;
      var k = ev.key;
      if (k && k.length === 1 && LETTERS.indexOf(k.toUpperCase()) !== -1) {
        ev.preventDefault();
        assign(k.toUpperCase());
      } else if (k === "Backspace" || k === "Delete") {
        ev.preventDefault();
        assign("DEL");
      }
    }

    function onDocCopy(ev) {
      var board = container.querySelector(".crit");
      if (board && ev.target && board.contains(ev.target)) ev.preventDefault();
    }

    function scheduleTick() {
      if (tickId) { root.clearInterval(tickId); tickId = null; }
      var i = viewIndex();
      if (state.q[i].done) return;
      tickId = root.setInterval(function () {
        if (destroyed) return;
        var btn = container.querySelector("#crit-help");
        if (btn) {
          var hl = helpLabel(viewIndex());
          if (btn.textContent !== hl.text) btn.textContent = hl.text;
          btn.disabled = !hl.enabled;
        }
        updateClues();
      }, 1000);
    }

    root.document && root.document.addEventListener("keydown", onKeyDown);
    root.document && root.document.addEventListener("copy", onDocCopy, true);

    render();
    if (state.complete && ctx.savedState && !ctx.savedState.completed) {
      /* partita chiusa ma risultato non registrato (pagina chiusa sul più bello): lo registriamo ora */
      root.setTimeout(function () { if (!destroyed) emitScore(true); }, 0);
    }

    return {
      getState: function () { return state; },
      destroy: function () {
        destroyed = true;
        if (tickId) root.clearInterval(tickId);
        if (root.document) {
          root.document.removeEventListener("keydown", onKeyDown);
          root.document.removeEventListener("copy", onDocCopy, true);
        }
        container.innerHTML = "";
      }
    };
  }

  engines.crittogramma = {
    id: "crittogramma",
    ready: true,
    LETTERS: LETTERS,
    SHAPES: SHAPES,
    normalizeText: normalizeText,
    encodeText: encodeText,
    decodeText: decodeText,
    buildCipher: buildCipher,
    prepare: prepare,
    seedBase: seedBase,
    createState: createState,
    currentIndex: currentIndex,
    canOpen: canOpen,
    setLetter: setLetter,
    clearLetter: clearLetter,
    allFilled: allFilled,
    conflictSymbols: conflictSymbols,
    checkPhrase: checkPhrase,
    markChecked: markChecked,
    penaltyLabel: penaltyLabel,
    encodeClue: encodeClue,
    decodeClue: decodeClue,
    enforceLocks: enforceLocks,
    clueRules: clueRules,
    cluesUnlocked: cluesUnlocked,
    nextClueAt: nextClueAt,
    guessDrama: guessDrama,
    skipDrama: skipDrama,
    dramaTitle: dramaTitle,
    dramaAttempts: dramaAttempts,
    helpRules: helpRules,
    helpReadyAt: helpReadyAt,
    useHelp: useHelp,
    scoreFromState: scoreFromState,
    mount: mount
  };
})(typeof window !== "undefined" ? window : globalThis);
