/**
 * Motore «Ruota della Fortuna · Epifania d'Oriente» (dal 5 gennaio 2027 16:00 al 6 gennaio 2027 23:00, NORMALE).
 * 3 manche a partita, 3 frasi diverse per ogni giocatrice (30 set primari, slot per nickname
 * come Bowling/Botole: slotOverrides > slotRoster > impronta tra gli slot liberi).
 * Versione cattiva: vocali a pagamento (200), consonante assente −150, soluzione sbagliata −250,
 * Ruota da 20 spicchi: 15 punti (compresi 2 spicchi da 5), ×2, −150, −250, DIMEZZA e 1 BANCAROTTA.
 * Solo titoli di K-drama, C-drama e J-drama: ogni tripletta ha 1 titolo per paese.
 * BANCAROTTA, ciclo 2+1: la 1ª e la 2ª del ciclo azzerano tutto e fanno ripartire dalla manche 1
 * con 3 titoli nuovi (mazzo di riserva); la 3ª lascia proseguire la manche senza azzerare e
 * ricarica il ciclo. Dopo una BANCAROTTA uscita, non può riuscirne un'altra nei 4 giri successivi.
 * Il cronometro continua sempre.
 * Vince chi fa più punti totali; a parità il tempo netto più breve.
 */
(function (root) {
  "use strict";

  var VOWELS = "AEIOU";
  var ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

  /* 20 spicchi: 15 punti (2 da 5, più 50 e 75), ×2, −150, −250, DIMEZZA, 1 BANCAROTTA.
     Speciali distanziati: 5 agli indici 1 e 11, −150 al 3, ×2 al 6, DIMEZZA al 9,
     BANCAROTTA al 13, −250 al 17. */
  var WEDGES = [
    { kind: "punti", value: 100, label: "100", color: "#e63946", ink: "#ffffff" },
    { kind: "punti", value: 5, label: "5", color: "#8d99ae", ink: "#ffffff" },
    { kind: "punti", value: 300, label: "300", color: "#1d6fd1", ink: "#ffffff" },
    { kind: "meno", value: 150, label: "−150", color: "#6a4c93", ink: "#ffffff" },
    { kind: "punti", value: 500, label: "500", color: "#f4b400", ink: "#3a2a00" },
    { kind: "punti", value: 50, label: "50", color: "#2a9d8f", ink: "#ffffff" },
    { kind: "doppio", label: "×2", color: "#f72585", ink: "#ffffff" },
    { kind: "punti", value: 200, label: "200", color: "#43aa8b", ink: "#ffffff" },
    { kind: "punti", value: 800, label: "800", color: "#ff7b00", ink: "#ffffff" },
    { kind: "dimezza", label: "DIMEZZA", color: "#7b2cbf", ink: "#ffffff" },
    { kind: "punti", value: 150, label: "150", color: "#e63946", ink: "#ffffff" },
    { kind: "punti", value: 5, label: "5", color: "#8d99ae", ink: "#ffffff" },
    { kind: "punti", value: 250, label: "250", color: "#1d6fd1", ink: "#ffffff" },
    { kind: "bancarotta", label: "BANCAROTTA", color: "#111111", ink: "#ffffff" },
    { kind: "punti", value: 600, label: "600", color: "#f4b400", ink: "#3a2a00" },
    { kind: "punti", value: 75, label: "75", color: "#2a9d8f", ink: "#ffffff" },
    { kind: "punti", value: 400, label: "400", color: "#43aa8b", ink: "#ffffff" },
    { kind: "meno", value: 250, label: "−250", color: "#6a4c93", ink: "#ffffff" },
    { kind: "punti", value: 1000, label: "1000", color: "#ff7b00", ink: "#ffffff" },
    { kind: "punti", value: 350, label: "350", color: "#e63946", ink: "#ffffff" }
  ];
  var BANCA_COOLDOWN = 4; /* giri dopo una BANCAROTTA in cui non può riuscire */

  function getCore() {
    if (root.PiattaformaCore) return root.PiattaformaCore;
    if (typeof require === "function") { try { return require("../core.js"); } catch (e) {} }
    return null;
  }

  function getArchivio() {
    var a = root.RUOTA_ARCHIVIO;
    if (!a && typeof require === "function") {
      try { a = require("../data/ruota_archivio.js").RUOTA_ARCHIVIO; } catch (e) {}
    }
    return a || { primarie: [], riserva: [] };
  }

  function getRegole(data) {
    var base = root.RUOTA_REGOLE;
    if (!base && typeof require === "function") {
      try { base = require("../data/ruota_archivio.js").RUOTA_REGOLE; } catch (e) {}
    }
    return Object.assign({
      version: 1, rounds: 3, slots: 30, chiave: "ruota6gen27", costoVocale: 200,
      penalitaConsonanteAssente: 150, penalitaSoluzioneErrata: 250, bonusRisoluzione: 300,
      bonusPerLetteraCoperta: 25, bonusCompletamento: 150, slotOverrides: {}, slotRoster: {}
    }, base || {}, data || {});
  }

  function decode(hex, key) {
    if (!hex) return "";
    var out = "";
    for (var i = 0; i < hex.length; i += 2) {
      out += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16) ^ key.charCodeAt((i / 2) % key.length));
    }
    return out;
  }

  function phraseOf(item, regole) {
    return decode(item && item.x, (regole && regole.chiave) || "ruota6gen27");
  }

  function fnv1a(str) {
    var h = 0x811c9dc5;
    var s = String(str);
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

  function normalizeNick(name) {
    var Core = getCore();
    if (Core && Core.normalizeNickname) return Core.normalizeNickname(name);
    return String(name == null ? "" : name).trim().toLowerCase().replace(/\s+/g, " ");
  }

  /** Confronto soluzione: maiuscole, accenti, spazi e punteggiatura non contano. */
  function normalizeAnswer(s) {
    var t = String(s == null ? "" : s).toUpperCase();
    if (t.normalize) t = t.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    return t.replace(/[^A-Z0-9]/g, "");
  }

  function isVowel(ch) { return VOWELS.indexOf(ch) !== -1; }
  function isLetter(ch) { return ALPHABET.indexOf(ch) !== -1 || /[0-9]/.test(ch); }

  function slotCount(regole) { return Math.max(1, Number(regole && regole.slots) || 30); }

  /** Slot (0-based): 1) slotOverrides {"nickname": numero 1-based}, 2) slotRoster {hash: slot}, 3) impronta tra gli slot liberi. */
  function assignSlot(playerName, data) {
    var regole = getRegole(data);
    var n = slotCount(regole);
    var key = normalizeNick(playerName);
    var h = fnv1a(key);
    var ov = regole.slotOverrides || {};
    var taken = {};
    var found = -1;
    Object.keys(ov).forEach(function (name) {
      var s = Math.max(0, Math.min(n - 1, (Number(ov[name]) || 1) - 1));
      taken[s] = true;
      if (normalizeNick(name) === key) found = s;
    });
    if (found >= 0) return found;
    var roster = regole.slotRoster || {};
    if (roster[String(h)] != null) return Math.max(0, Number(roster[String(h)]) % n);
    Object.keys(roster).forEach(function (k) { taken[Number(roster[k]) % n] = true; });
    var free = [];
    for (var s = 0; s < n; s++) if (!taken[s]) free.push(s);
    return free.length ? free[h % free.length] : h % n;
  }

  function findItem(id) {
    var a = getArchivio();
    var all = (a.primarie || []).concat(a.riserva || []);
    for (var i = 0; i < all.length; i++) if (all[i].id === id) return all[i];
    return null;
  }

  function primaryForSlot(slot) {
    return (getArchivio().primarie || []).filter(function (p) { return p.set === slot; });
  }

  function reserveGroups() {
    var groups = {};
    (getArchivio().riserva || []).forEach(function (p) {
      if (!groups[p.group]) groups[p.group] = [];
      groups[p.group].push(p);
    });
    return Object.keys(groups).map(Number).sort(function (a, b) { return a - b; }).map(function (g) { return groups[g]; });
  }

  /**
   * Terzetto di riserva per la k-esima bancarotta: ordine dei terzetti mescolato
   * con l'impronta del nickname; si prende il (k−1)-esimo non ancora visto.
   * Se tutti i terzetti sono già stati visti, si ricicla quello usato meno di recente
   * che non ripete nessuna delle 3 frasi appena giocate.
   */
  function pickReserve(playerName, k, seenIds, previousIds) {
    var groups = reserveGroups();
    if (!groups.length) return [];
    var key = normalizeNick(playerName);
    var rand = mulberry32(fnv1a("ruota-riserva|" + key));
    var order = groups.map(function (_, i) { return i; });
    for (var i = order.length - 1; i > 0; i--) {
      var j = Math.floor(rand() * (i + 1));
      var tmp = order[i]; order[i] = order[j]; order[j] = tmp;
    }
    var seen = seenIds || [];
    var prev = previousIds || [];
    var start = Math.max(0, (Number(k) || 1) - 1);
    for (var s = 0; s < order.length; s++) {
      var g = groups[order[(start + s) % order.length]];
      var unseen = g.every(function (p) { return seen.indexOf(p.id) === -1; });
      if (unseen) return g;
    }
    /* Riciclo: il terzetto la cui frase vista più di recente è la più vecchia. */
    var best = null, bestRank = Infinity;
    for (var t = 0; t < order.length; t++) {
      var gg = groups[order[(start + t) % order.length]];
      if (gg.some(function (p) { return prev.indexOf(p.id) !== -1; })) continue;
      var rank = -1;
      gg.forEach(function (p) { rank = Math.max(rank, seen.lastIndexOf(p.id)); });
      if (rank < bestRank) { bestRank = rank; best = gg; }
    }
    return best || groups[order[start % order.length]];
  }

  function makeRound(item, regole) {
    return {
      id: item.id,
      cat: item.cat,
      phrase: phraseOf(item, regole),
      clue: item.c ? decode(item.c, (regole && regole.chiave) || "ruota6gen27") : "",
      revealed: [],
      called: [],
      done: false,
      solvedBy: null,
      bonus: 0
    };
  }

  function createState(data, opts) {
    opts = opts || {};
    var regole = getRegole(data);
    var name = opts.playerName || "ospite";
    var slot = assignSlot(name, data);
    var items = primaryForSlot(slot);
    return {
      kind: "ruota",
      version: regole.version || 1,
      playerKey: normalizeNick(name),
      slot: slot,
      score: 0,
      roundIndex: 0,
      rounds: items.map(function (it) { return makeRound(it, regole); }),
      seen: items.map(function (it) { return it.id; }),
      bancarottaCount: 0,
      bancaCycle: 0,
      reserveDraws: 0,
      spinsSinceBanca: null,
      phase: "spin",
      wedge: null,
      doubleNext: false,
      nextMult: 1,
      errori: 0,
      giri: 0,
      vocaliComprate: 0,
      soluzioniSbagliate: 0,
      consonantiAssenti: 0,
      complete: false,
      rotation: 0,
      lastEvent: "Gira la ruota per iniziare la manche 1!",
      lastTone: "info",
      history: []
    };
  }

  function clone(state) { return JSON.parse(JSON.stringify(state)); }

  function currentRound(state) { return state.rounds[state.roundIndex]; }

  /* Indizio minimo: dallo stato salvato o, per partite salvate prima dell'aggiunta, dall'archivio. */
  function clueOf(round) {
    if (!round) return "";
    if (round.clue) return round.clue;
    var item = findItem(round.id);
    return item && item.c ? decode(item.c, getRegole(null).chiave) : "";
  }

  function hiddenLetters(round, filter) {
    var out = [];
    for (var i = 0; i < round.phrase.length; i++) {
      var ch = round.phrase.charAt(i);
      if (!/[A-Z0-9]/.test(ch)) continue;
      if (round.revealed.indexOf(ch) !== -1) continue;
      if (filter && !filter(ch)) continue;
      if (out.indexOf(ch) === -1) out.push(ch);
    }
    return out;
  }

  function countOccurrences(round, letter) {
    var n = 0;
    for (var i = 0; i < round.phrase.length; i++) if (round.phrase.charAt(i) === letter) n++;
    return n;
  }

  function allRevealed(round) {
    return hiddenLetters(round).length === 0;
  }

  function hiddenCount(round) {
    var n = 0;
    for (var i = 0; i < round.phrase.length; i++) {
      var ch = round.phrase.charAt(i);
      if (/[A-Z0-9]/.test(ch) && round.revealed.indexOf(ch) === -1) n++;
    }
    return n;
  }

  /** Moltiplicatore attivo sulla prossima consonante trovata: 1, 2 o 4. Stato vecchio con solo doubleNext: true = ×2. */
  function multOf(state) {
    if (!state) return 1;
    if (state.nextMult === 2 || state.nextMult === 4) return state.nextMult;
    if (state.nextMult == null && state.doubleNext) return 2;
    return 1;
  }

  function setMult(state, n) {
    state.nextMult = n;
    state.doubleNext = n > 1;
  }

  function completeRound(state, regole, how) {
    var round = currentRound(state);
    round.done = true;
    round.solvedBy = how;
    for (var i = 0; i < round.phrase.length; i++) {
      var ch = round.phrase.charAt(i);
      if (/[A-Z0-9]/.test(ch) && round.revealed.indexOf(ch) === -1) round.revealed.push(ch);
    }
    setMult(state, 1);
    state.wedge = null;
    if (how === "soluzione") {
      state.phase = "roundDone";
    } else {
      var bonus = regole.bonusCompletamento;
      state.score += bonus;
      round.bonus = bonus;
      state.phase = "roundDone";
      state.lastEvent = "Hai scoperto tutte le lettere! «" + round.phrase + "» completata: +" + bonus + " punti.";
      state.lastTone = "good";
    }
  }

  /**
   * BANCAROTTA uscita. Ciclo 2+1: se nel ciclo ne sono già uscite 2 che hanno azzerato
   * (bancaCycle === 2), questa lascia proseguire senza azzerare e ricarica il ciclo;
   * altrimenti azzera tutto e riparte dalla manche 1 con 3 titoli nuovi di riserva.
   * In ogni caso parte il cooldown: niente altra BANCAROTTA nei 4 giri successivi.
   */
  function applyBankruptcy(state, data) {
    var regole = getRegole(data);
    state.bancarottaCount = (state.bancarottaCount || 0) + 1;
    state.spinsSinceBanca = 0;
    state.wedge = null;
    if ((state.bancaCycle || 0) >= 2) {
      state.bancaCycle = 0;
      state.bancaSalvate = (state.bancaSalvate || 0) + 1;
      state.phase = "spin";
      state.lastEvent = "3ª BANCAROTTA del ciclo: per questa volta sei salva, prosegui la manche! Il ciclo si ricarica.";
      state.lastTone = "good";
      state.history.push({ evento: "bancarotta-salva", n: state.bancarottaCount });
      return "salvata";
    }
    var previous = state.rounds.map(function (r) { return r.id; });
    state.bancaCycle = (state.bancaCycle || 0) + 1;
    state.reserveDraws = (state.reserveDraws || 0) + 1;
    state.score = 0;
    setMult(state, 1);
    var trio = pickReserve(state.playerKey, state.reserveDraws, state.seen, previous);
    trio.forEach(function (it) { if (state.seen.indexOf(it.id) === -1) state.seen.push(it.id); });
    state.rounds = trio.map(function (it) { return makeRound(it, regole); });
    state.roundIndex = 0;
    state.phase = "bancarotta";
    state.lastEvent = "BANCAROTTA! Il punteggio totale torna a 0 e la partita riparte dalla manche 1 con 3 titoli nuovi. Il cronometro continua a scorrere.";
    state.lastTone = "bad";
    state.history.push({ evento: "bancarotta", n: state.bancarottaCount });
    return "azzerata";
  }

  /** Vero se la BANCAROTTA è bloccata dal cooldown (nei 4 giri dopo l'ultima uscita). */
  function bancaBlocked(state) {
    var n = state && state.spinsSinceBanca;
    return typeof n === "number" && n < BANCA_COOLDOWN;
  }

  /**
   * Spicchio del prossimo giro: casuale tra i 20, ma senza BANCAROTTA durante il cooldown.
   * Da chiamare PRIMA del giro; tickCooldown aggiorna il contatore dopo l'esito.
   */
  function chooseWedge(state, random) {
    var rnd = typeof random === "function" ? random : Math.random;
    var pool = [];
    for (var i = 0; i < WEDGES.length; i++) {
      if (WEDGES[i].kind === "bancarotta" && bancaBlocked(state)) continue;
      pool.push(i);
    }
    return pool[Math.min(pool.length - 1, Math.floor(rnd() * pool.length))];
  }

  /** Esito dello spicchio su cui si è fermata la ruota. */
  function applyWedge(state, index, data) {
    var st = clone(state);
    if (st.complete || st.phase !== "spin") return { state: state, event: "blocked" };
    var w = WEDGES[((index % WEDGES.length) + WEDGES.length) % WEDGES.length];
    st.giri += 1;
    if (typeof st.spinsSinceBanca === "number") st.spinsSinceBanca += 1;
    st.wedge = WEDGES.indexOf(w);
    if (w.kind === "punti") {
      var round = currentRound(st);
      var left = hiddenLetters(round, function (ch) { return !isVowel(ch) && st && round.called.indexOf(ch) === -1; });
      var anyCons = false;
      for (var i = 0; i < round.phrase.length; i++) {
        var ch = round.phrase.charAt(i);
        if (/[A-Z]/.test(ch) && !isVowel(ch) && round.called.indexOf(ch) === -1) anyCons = true;
      }
      if (!anyCons) {
        st.phase = "spin";
        st.wedge = null;
        st.lastEvent = "Spicchio da " + w.value + ", ma non ci sono più consonanti da chiamare: compra una vocale o prova a risolvere!";
        st.lastTone = "info";
        return { state: st, event: "noConsonants", wedge: w };
      }
      st.phase = "consonant";
      st.lastEvent = "Spicchio da " + w.value + " punti" + (multOf(st) > 1 ? " (×" + multOf(st) + " attivo!)" : "") + ": scegli una consonante.";
      st.lastTone = "good";
      return { state: st, event: "points", wedge: w };
    }
    if (w.kind === "doppio") {
      var prevMult = multOf(st);
      if (prevMult === 1) {
        setMult(st, 2);
        st.lastEvent = "×2! La prossima consonante trovata vale il doppio: gira di nuovo.";
      } else if (prevMult === 2) {
        setMult(st, 4);
        st.lastEvent = "×2 di nuovo! Moltiplicatore cumulato a ×4 (il massimo) sulla prossima consonante trovata: gira di nuovo.";
      } else {
        setMult(st, 2);
        st.lastEvent = "×2 di nuovo: il tetto era ×4, quindi il moltiplicatore riparte da ×2! Gira di nuovo.";
      }
      st.wedge = null;
      st.lastTone = "good";
      return { state: st, event: "double", wedge: w };
    }
    if (w.kind === "meno") {
      var before = st.score;
      st.score = Math.max(0, st.score - w.value);
      st.wedge = null;
      st.lastEvent = "Spicchio −" + w.value + ": perdi " + (before - st.score) + " punti. Gira di nuovo la ruota.";
      st.lastTone = "bad";
      return { state: st, event: "penalty", wedge: w };
    }
    if (w.kind === "dimezza") {
      st.score = Math.floor(st.score / 2);
      st.wedge = null;
      st.lastEvent = "DIMEZZA! Il tuo punteggio totale è dimezzato: ora hai " + st.score + " punti. Gira di nuovo la ruota.";
      st.lastTone = "bad";
      return { state: st, event: "halve", wedge: w };
    }
    if (w.kind === "bancarotta") {
      var outcome = applyBankruptcy(st, data);
      return { state: st, event: outcome === "salvata" ? "bancarottaSalvata" : "bancarotta", wedge: w };
    }
    return { state: st, event: "blocked" };
  }

  function chooseConsonant(state, letter, data) {
    var regole = getRegole(data);
    var st = clone(state);
    if (st.phase !== "consonant") return { state: state, event: "blocked" };
    var L = String(letter || "").toUpperCase();
    if (!/^[A-Z]$/.test(L) || isVowel(L)) return { state: state, event: "invalid" };
    var round = currentRound(st);
    if (round.called.indexOf(L) !== -1) return { state: state, event: "already" };
    var w = WEDGES[st.wedge] || { value: 0 };
    round.called.push(L);
    var k = countOccurrences(round, L);
    st.wedge = null;
    st.phase = "spin";
    if (k > 0) {
      round.revealed.push(L);
      var mult = multOf(st);
      var pts = w.value * k * mult;
      st.score += pts;
      setMult(st, 1);
      st.lastEvent = "C'è! " + L + " compare " + k + (k === 1 ? " volta" : " volte") + ": +" + pts + " punti (" + w.value + " × " + k + (mult > 1 ? " × " + mult : "") + ").";
      st.lastTone = "good";
      if (allRevealed(round)) completeRound(st, regole, "lettere");
      return { state: st, event: "hit", count: k, points: pts };
    }
    setMult(st, 1);
    var before = st.score;
    st.score = Math.max(0, st.score - regole.penalitaConsonanteAssente);
    st.errori += 1;
    st.consonantiAssenti += 1;
    st.lastEvent = "La " + L + " non c'è: −" + (before - st.score) + " punti (penalità " + regole.penalitaConsonanteAssente + "). Gira di nuovo la ruota.";
    st.lastTone = "bad";
    return { state: st, event: "miss" };
  }

  function canBuyVowel(state, data) {
    var regole = getRegole(data);
    if (!state || state.complete || state.phase !== "spin") return false;
    var round = currentRound(state);
    if (!round || round.done) return false;
    if (state.score < regole.costoVocale) return false;
    return hiddenLetters(round, isVowel).some(function (v) { return round.called.indexOf(v) === -1; });
  }

  function buyVowel(state, letter, data) {
    var regole = getRegole(data);
    var st = clone(state);
    if (!canBuyVowel(st, data)) return { state: state, event: "blocked" };
    var L = String(letter || "").toUpperCase();
    if (!isVowel(L)) return { state: state, event: "invalid" };
    var round = currentRound(st);
    if (round.called.indexOf(L) !== -1) return { state: state, event: "already" };
    st.score -= regole.costoVocale;
    st.vocaliComprate += 1;
    round.called.push(L);
    var k = countOccurrences(round, L);
    if (k > 0) {
      round.revealed.push(L);
      st.lastEvent = "Vocale " + L + " comprata (−" + regole.costoVocale + "): compare " + k + (k === 1 ? " volta" : " volte") + "!";
      st.lastTone = "good";
      if (allRevealed(round)) completeRound(st, regole, "lettere");
      return { state: st, event: "hit", count: k };
    }
    st.lastEvent = "Vocale " + L + " comprata (−" + regole.costoVocale + "), ma non c'è nel titolo.";
    st.lastTone = "bad";
    return { state: st, event: "miss" };
  }

  function solve(state, text, data) {
    var regole = getRegole(data);
    var st = clone(state);
    if (st.complete || (st.phase !== "spin" && st.phase !== "consonant")) return { state: state, event: "blocked" };
    var round = currentRound(st);
    var guess = normalizeAnswer(text);
    if (!guess) return { state: state, event: "empty" };
    if (guess === normalizeAnswer(round.phrase)) {
      var hidden = hiddenCount(round);
      var bonus = regole.bonusRisoluzione + regole.bonusPerLetteraCoperta * hidden;
      st.score += bonus;
      round.bonus = bonus;
      st.lastEvent = "Esatto! «" + round.phrase + "»: +" + bonus + " punti (300 + 25 × " + hidden + " lettere ancora coperte).";
      st.lastTone = "good";
      completeRound(st, regole, "soluzione");
      return { state: st, event: "solved", bonus: bonus };
    }
    var before = st.score;
    st.score = Math.max(0, st.score - regole.penalitaSoluzioneErrata);
    st.errori += 1;
    st.soluzioniSbagliate += 1;
    if (st.phase === "consonant") {
      /* resta la scelta della consonante: lo spicchio è ancora valido */
    }
    st.lastEvent = "Non è la soluzione: −" + (before - st.score) + " punti (penalità " + regole.penalitaSoluzioneErrata + ").";
    st.lastTone = "bad";
    return { state: st, event: "wrong" };
  }

  function nextRound(state) {
    var st = clone(state);
    if (st.phase === "bancarotta") {
      st.phase = "spin";
      st.lastEvent = "Nuova partenza: manche 1 di 3. Gira la ruota!";
      st.lastTone = "info";
      return st;
    }
    if (st.phase !== "roundDone") return state;
    if (st.roundIndex < st.rounds.length - 1) {
      st.roundIndex += 1;
      st.phase = "spin";
      st.lastEvent = "Manche " + (st.roundIndex + 1) + " di " + st.rounds.length + ": gira la ruota!";
      st.lastTone = "info";
    } else {
      st.complete = true;
      st.phase = "done";
    }
    return st;
  }

  function isComplete(state) { return !!(state && state.complete); }

  function scoreFromState(state, game, elapsedMs) {
    var Core = getCore();
    var rounds = (state && state.rounds) || [];
    var done = rounds.filter(function (r) { return r.done; }).length;
    var score = Core.computeScore({
      scoringMode: "tempo_e_risposte",
      elapsedMs: elapsedMs,
      risposteEsatte: done,
      totaleDomande: rounds.length || 3,
      errori: (state && state.errori) || 0
    });
    score.punteggio = Math.max(0, (state && state.score) || 0);
    score.ruota = true;
    score.bancarotte = (state && state.bancarottaCount) || 0;
    score.scoringMode = (game && game.scoringMode) || "tempo_e_risposte";
    score.formula = "Vince chi fa più punti totali; a parità vince il tempo netto più breve (la pausa non conta). BANCAROTTA: la 1ª e la 2ª del ciclo azzerano tutto e fanno ripartire dalla manche 1 con 3 titoli nuovi; la 3ª lascia proseguire e ricarica il ciclo.";
    return score;
  }

  function escapeHtml(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  /* ——— Ruota SVG ——— */
  function wheelSvg(rotation) {
    var n = WEDGES.length;
    var step = 360 / n;
    var cx = 200, cy = 200, r = 186;
    var parts = [];
    for (var i = 0; i < n; i++) {
      var w = WEDGES[i];
      var a0 = (-90 - step / 2 + i * step) * Math.PI / 180;
      var a1 = (-90 + step / 2 + i * step) * Math.PI / 180;
      var x0 = cx + r * Math.cos(a0), y0 = cy + r * Math.sin(a0);
      var x1 = cx + r * Math.cos(a1), y1 = cy + r * Math.sin(a1);
      parts.push('<path d="M' + cx + " " + cy + " L" + x0.toFixed(2) + " " + y0.toFixed(2) + " A" + r + " " + r + " 0 0 1 " + x1.toFixed(2) + " " + y1.toFixed(2) + ' Z" fill="' + w.color + '" stroke="#fff6d8" stroke-width="2.5"/>');
      var mid = i * step;
      var label = w.label;
      var size = label.length > 5 ? 11 : (label.length > 3 ? 19 : 22);
      var ty = w.kind === "bancarotta" ? -132 : -142;
      parts.push('<g transform="rotate(' + mid + " " + cx + " " + cy + ')">' +
        '<text x="' + cx + '" y="' + (cy + ty) + '" transform="rotate(' + ((mid > 0 && mid < 180) ? 270 : 90) + ' ' + cx + " " + (cy + ty) + ')" text-anchor="middle" dominant-baseline="middle" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="' + size + '" fill="' + w.ink + '"' +
        (w.kind === "bancarotta" ? ' letter-spacing="0.5"' : "") + ">" + label + "</text></g>");
    }
    var bulbs = [];
    for (var b = 0; b < 32; b++) {
      var ab = (b * 360 / 32) * Math.PI / 180;
      bulbs.push('<circle cx="' + (cx + 193 * Math.cos(ab)).toFixed(2) + '" cy="' + (cy + 193 * Math.sin(ab)).toFixed(2) + '" r="3.2" fill="' + (b % 2 ? "#fff3b0" : "#ffffff") + '"/>');
    }
    return '<svg class="ruota-svg" viewBox="0 0 400 400" role="img" aria-label="Ruota della Fortuna con 20 spicchi">' +
      '<circle cx="200" cy="200" r="199" fill="#b8860b"/>' +
      '<circle cx="200" cy="200" r="196" fill="#ffd966"/>' +
      bulbs.join("") +
      '<g class="ruota-disco" style="transform:rotate(' + (rotation || 0) + 'deg)">' + parts.join("") +
        '<circle cx="200" cy="200" r="34" fill="#ffd966" stroke="#b8860b" stroke-width="4"/>' +
        '<circle cx="200" cy="200" r="22" fill="#e63946" stroke="#fff6d8" stroke-width="3"/>' +
      "</g>" +
      '<polygon class="ruota-puntatore" points="200,44 180,4 220,4" fill="#ffffff" stroke="#b8860b" stroke-width="3"/>' +
      "</svg>";
  }

  /* ——— Suoni morbidi (Web Audio, nessun file) ——— */
  var audioCtx = null;
  function tone(kind) {
    try {
      var AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return;
      audioCtx = audioCtx || new AC();
      var seq = kind === "bad" ? [220, 165] : kind === "banca" ? [196, 147, 110] : kind === "good" ? [523, 659, 784] : [440];
      seq.forEach(function (f, i) {
        var o = audioCtx.createOscillator();
        var g = audioCtx.createGain();
        o.type = "sine";
        o.frequency.value = f;
        var t0 = audioCtx.currentTime + i * 0.12;
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(0.08, t0 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.22);
        o.connect(g); g.connect(audioCtx.destination);
        o.start(t0); o.stop(t0 + 0.25);
      });
    } catch (e) {}
  }

  function mount(container, ctx) {
    var data = ctx.game && ctx.game.data;
    var regole = getRegole(data);
    var saved = ctx.savedState && ctx.savedState.engineState;
    /* Partite salvate con il vecchio archivio (version < 2) ripartono con i nuovi titoli. */
    var sameVersion = saved && (saved.version || 1) >= (regole.version || 1);
    var state = (saved && saved.kind === "ruota" && Array.isArray(saved.rounds) && saved.rounds.length && sameVersion)
      ? saved
      : createState(data, { playerName: ctx.playerName });
    if (state.bancaCycle == null) state.bancaCycle = 0;
    if (state.nextMult == null) setMult(state, state.doubleNext ? 2 : 1);
    if (state.phase === "spinning") state.phase = "spin";
    var mode = null; /* null | "vowel" | "solve" */
    var solveText = "";
    var spinning = false;
    var completedNotified = false;
    var reduceMotion = false;
    try { reduceMotion = root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) {}

    function progress() { if (ctx.onProgress) ctx.onProgress(); }

    function finishIfDone() {
      if (isComplete(state) && !completedNotified) {
        completedNotified = true;
        if (ctx.freezeTimer) ctx.freezeTimer();
        var elapsed = ctx.getElapsedMs ? ctx.getElapsedMs() : 0;
        if (ctx.onComplete) ctx.onComplete(scoreFromState(state, ctx.game, elapsed));
      }
    }

    function boardHtml(round, revealAll) {
      var words = round.phrase.split(" ");
      return '<div class="ruota-board" aria-label="Tabellone delle lettere">' + words.map(function (word) {
        var tiles = "";
        for (var i = 0; i < word.length; i++) {
          var ch = word.charAt(i);
          if (!/[A-Z0-9]/.test(ch)) {
            tiles += '<span class="ruota-tile is-punct">' + escapeHtml(ch) + "</span>";
          } else if (revealAll || round.revealed.indexOf(ch) !== -1) {
            tiles += '<span class="ruota-tile is-open' + (isVowel(ch) ? " is-vowel" : "") + '">' + escapeHtml(ch) + "</span>";
          } else {
            tiles += '<span class="ruota-tile is-closed" aria-label="lettera coperta"></span>';
          }
        }
        return '<span class="ruota-word">' + tiles + "</span>";
      }).join("") + "</div>";
    }

    function keyboardHtml(kind, round) {
      var letters = kind === "vowel" ? VOWELS.split("") : ALPHABET.split("").filter(function (c) { return !isVowel(c); });
      return '<div class="ruota-keys' + (kind === "vowel" ? " is-vowels" : "") + '">' + letters.map(function (c) {
        var used = round.called.indexOf(c) !== -1;
        return '<button type="button" class="ruota-key' + (used ? " is-used" : "") + '" data-letter="' + c + '"' + (used ? " disabled" : "") + ">" + c + "</button>";
      }).join("") + "</div>";
    }

    function render() {
      if (isComplete(state)) {
        container.innerHTML =
          '<div class="ruota-wrap ruota-done">' +
            '<div class="ruota-summary">' +
              "<h3>🎡 Partita conclusa!</h3>" +
              '<p class="ruota-final-score">Punti totali: <strong>' + state.score + "</strong></p>" +
              '<ul class="ruota-recap">' + state.rounds.map(function (r, i) {
                return "<li><span>Manche " + (i + 1) + " · " + escapeHtml(r.cat) + "</span><strong>" + escapeHtml(r.phrase) + "</strong></li>";
              }).join("") + "</ul>" +
              '<p class="ruota-recap-meta">Errori: ' + state.errori + " · Bancarotte: " + state.bancarottaCount + "</p>" +
            "</div>" +
          "</div>";
        finishIfDone();
        return;
      }

      var round = currentRound(state);
      var dots = state.rounds.map(function (r, i) {
        var cls = "ruota-dot" + (i === state.roundIndex ? " is-current" : "") + (r.done ? " is-done" : "");
        return '<span class="' + cls + '">' + (i + 1) + "</span>";
      }).join("");

      var body = "";
      if (state.phase === "bancarotta") {
        body =
          '<div class="ruota-bancarotta" role="alert">' +
            '<div class="ruota-bancarotta-title">BANCAROTTA!</div>' +
            "<p>Il punteggio totale torna a <strong>0</strong>, anche i punti delle manche precedenti.</p>" +
            "<p>La partita riparte dalla <strong>manche 1 di 3</strong> con <strong>3 titoli nuovi</strong>. Il cronometro continua a scorrere.</p>" +
            '<button type="button" class="btn btn-primary" id="ruota-btn-restart">Ricomincia dalla manche 1 →</button>' +
          "</div>";
      } else if (state.phase === "roundDone") {
        var last = state.roundIndex >= state.rounds.length - 1;
        body =
          '<div class="ruota-round-done">' +
            boardHtml(round, true) +
            '<p class="ruota-solved-label">Manche ' + (state.roundIndex + 1) + " completata" + (round.solvedBy === "soluzione" ? " con la soluzione!" : "!") + "</p>" +
            '<button type="button" class="btn btn-primary" id="ruota-btn-next">' + (last ? "Vedi il risultato →" : "Manche successiva (" + (state.roundIndex + 2) + "/3) →") + "</button>" +
          "</div>";
      } else {
        var canSpin = state.phase === "spin" && !spinning && !mode;
        var vowelOk = canBuyVowel(state, data) && !spinning;
        var controls = "";
        if (state.phase === "consonant") {
          controls = '<p class="ruota-prompt">Scegli una <strong>consonante</strong>:</p>' + keyboardHtml("consonant", round);
        }
        if (mode === "vowel") {
          controls = '<p class="ruota-prompt">Scegli una <strong>vocale</strong> (costa ' + regole.costoVocale + ' punti):</p>' + keyboardHtml("vowel", round) +
            '<button type="button" class="btn btn-ghost" id="ruota-btn-cancel">Annulla</button>';
        } else if (mode === "solve") {
          controls =
            '<form class="ruota-solve-form" id="ruota-solve-form">' +
              '<label for="ruota-solve-input">Scrivi il titolo completo:</label>' +
              '<input type="text" id="ruota-solve-input" class="ruota-solve-input" autocomplete="off" autocapitalize="characters" maxlength="60" value="' + escapeHtml(solveText) + '" />' +
              '<div class="ruota-solve-actions"><button type="submit" class="btn btn-primary">Conferma la soluzione</button>' +
              '<button type="button" class="btn btn-ghost" id="ruota-btn-cancel">Annulla</button></div>' +
              '<p class="ruota-hint">Maiuscole, accenti e punteggiatura non contano. Se sbagli: −' + regole.penalitaSoluzioneErrata + " punti.</p>" +
            "</form>";
        }
        var mainButtons = "";
        if (!mode) {
          mainButtons =
            '<div class="ruota-actions">' +
              '<button type="button" class="btn btn-primary ruota-spin-btn" id="ruota-btn-spin"' + (canSpin ? "" : " disabled") + ">🎡 Gira la ruota</button>" +
              '<button type="button" class="btn ruota-vowel-btn" id="ruota-btn-vowel"' + (vowelOk && state.phase === "spin" ? "" : " disabled") + ">Compra una vocale (−" + regole.costoVocale + ")</button>" +
              '<button type="button" class="btn ruota-solve-btn" id="ruota-btn-solve"' + (spinning ? " disabled" : "") + ">💡 Risolvi il titolo</button>" +
            "</div>";
        }
        body =
          boardHtml(round, false) +
          '<div class="ruota-stage">' +
            '<div class="ruota-wheel' + (spinning ? " is-spinning" : "") + '" id="ruota-wheel">' + wheelSvg(state.rotation) + "</div>" +
            '<div class="ruota-side">' +
              (multOf(state) > 1 ? '<div class="ruota-double-badge">×' + multOf(state) + ' attivo sulla prossima consonante trovata</div>' : "") +
              mainButtons +
              controls +
            "</div>" +
          "</div>";
      }

      container.innerHTML =
        '<div class="ruota-wrap">' +
          '<div class="ruota-topbar">' +
            '<div class="ruota-progress"><span class="ruota-round-label">Manche <strong>' + (state.roundIndex + 1) + "</strong> di " + state.rounds.length + '</span><div class="ruota-dots">' + dots + "</div></div>" +
            '<div class="ruota-score-pill">Punti totali: <strong id="ruota-score">' + state.score + "</strong></div>" +
          "</div>" +
          (state.phase !== "bancarotta" ? '<div class="ruota-category">Categoria: <strong>' + escapeHtml(round.cat) + "</strong></div>" +
            (clueOf(round) ? '<div class="ruota-clue" id="ruota-clue"><span class="ruota-clue-label">Indizio:</span> ' + escapeHtml(clueOf(round)) + "</div>" : "") : "") +
          '<div class="ruota-feedback is-' + escapeHtml(state.lastTone || "info") + (state.phase === "bancarotta" ? " is-banca" : "") + '" id="ruota-feedback" role="status" aria-live="polite">' + escapeHtml(state.lastEvent || "") + "</div>" +
          body +
          (state.bancarottaCount ? '<p class="ruota-banca-count">Bancarotte subite: ' + state.bancarottaCount + "</p>" : "") +
        "</div>";

      bind();
    }

    function afterAction(res) {
      state = res.state;
      progress();
      if (res.event === "bancarotta") tone("banca");
      else if (state.lastTone === "bad") tone("bad");
      else if (state.lastTone === "good") tone("good");
      render();
    }

    function spin() {
      if (spinning || state.phase !== "spin" || mode) return;
      spinning = true;
      var forced = root.__RUOTA_FORCE_WEDGE;
      var idx;
      if (typeof forced === "number") idx = forced;
      else if (Array.isArray(forced) && forced.length) idx = forced.shift();
      else idx = chooseWedge(state);
      idx = ((idx % WEDGES.length) + WEDGES.length) % WEDGES.length;
      var step = 360 / WEDGES.length;
      var current = state.rotation || 0;
      var targetMod = (360 - idx * step) % 360;
      var curMod = ((current % 360) + 360) % 360;
      var delta = (targetMod - curMod + 360) % 360;
      var jitter = (Math.random() - 0.5) * step * 0.6;
      var finalRot = current + 360 * (reduceMotion ? 1 : 5) + delta + jitter;
      /* evita di fermarsi proprio sul bordo tra due spicchi */
      state.rotation = finalRot;
      var disco = container.querySelector(".ruota-disco");
      var dur = reduceMotion ? 600 : 4200;
      if (disco) {
        disco.style.transition = "transform " + dur + "ms cubic-bezier(0.12, 0.72, 0.16, 1)";
        disco.style.transform = "rotate(" + finalRot + "deg)";
      }
      var btns = container.querySelectorAll(".ruota-actions button");
      for (var i = 0; i < btns.length; i++) btns[i].disabled = true;
      root.setTimeout(function () {
        spinning = false;
        /* normalizza la rotazione per non far crescere il numero all'infinito */
        state.rotation = ((finalRot % 360) + 360) % 360;
        var res = applyWedge(state, idx, data);
        afterAction(res);
      }, dur + 80);
    }

    function bind() {
      var spinBtn = container.querySelector("#ruota-btn-spin");
      if (spinBtn) spinBtn.addEventListener("click", spin);
      var wheel = container.querySelector("#ruota-wheel");
      if (wheel) wheel.addEventListener("click", spin);

      var vowelBtn = container.querySelector("#ruota-btn-vowel");
      if (vowelBtn) vowelBtn.addEventListener("click", function () { mode = "vowel"; render(); });
      var solveBtn = container.querySelector("#ruota-btn-solve");
      if (solveBtn) solveBtn.addEventListener("click", function () { mode = "solve"; solveText = ""; render(); var inp = container.querySelector("#ruota-solve-input"); if (inp) inp.focus(); });
      var cancel = container.querySelector("#ruota-btn-cancel");
      if (cancel) cancel.addEventListener("click", function () { mode = null; render(); });

      var keys = container.querySelectorAll(".ruota-key");
      for (var i = 0; i < keys.length; i++) {
        keys[i].addEventListener("click", function (ev) {
          var L = ev.currentTarget.getAttribute("data-letter");
          if (mode === "vowel") {
            mode = null;
            afterAction(buyVowel(state, L, data));
          } else {
            afterAction(chooseConsonant(state, L, data));
          }
        });
      }

      var form = container.querySelector("#ruota-solve-form");
      if (form) {
        var input = container.querySelector("#ruota-solve-input");
        if (input) input.addEventListener("input", function () { solveText = input.value; });
        form.addEventListener("submit", function (ev) {
          ev.preventDefault();
          var txt = input ? input.value : solveText;
          if (!normalizeAnswer(txt)) return;
          mode = null;
          solveText = "";
          afterAction(solve(state, txt, data));
        });
      }

      var next = container.querySelector("#ruota-btn-next");
      if (next) next.addEventListener("click", function () { state = nextRound(state); progress(); render(); });
      var restart = container.querySelector("#ruota-btn-restart");
      if (restart) restart.addEventListener("click", function () { state = nextRound(state); progress(); render(); });
    }

    render();

    return {
      getState: function () { return state; },
      destroy: function () { container.innerHTML = ""; }
    };
  }

  var engine = {
    ready: true,
    WEDGES: WEDGES,
    decode: decode,
    phraseOf: phraseOf,
    normalizeAnswer: normalizeAnswer,
    assignSlot: assignSlot,
    pickReserve: pickReserve,
    createState: createState,
    applyWedge: applyWedge,
    chooseConsonant: chooseConsonant,
    canBuyVowel: canBuyVowel,
    buyVowel: buyVowel,
    solve: solve,
    nextRound: nextRound,
    isComplete: isComplete,
    scoreFromState: scoreFromState,
    hiddenCount: hiddenCount,
    wheelSvg: wheelSvg,
    bancaBlocked: bancaBlocked,
    chooseWedge: chooseWedge,
    mount: mount
  };

  root.GameEngines = root.GameEngines || {};
  root.GameEngines.ruota = engine;
  if (typeof module !== "undefined" && module.exports) module.exports = engine;
})(typeof window !== "undefined" ? window : globalThis);
