/**
 * Scacco...Matto!! (puntata NORMALE del 18–20 dicembre).
 *
 * Un tabellone di 7 colonne × 13 file: in basso la PARTENZA (fila 0), in cima il TORII rosso
 * giapponese illuminato (fila 12 = traguardo). La pedina sale rispondendo a domande a scelta multipla:
 *   - la giocatrice sceglie uno dei tre SACCHETTI ROSSI cinesi (1, 2 o 3), il sacchetto si agita
 *     e ne esce una domanda che vale 1, 2 o 3 passi (più è alto il numero, più è difficile);
 *   - conto alla rovescia: 15 s (sacchetto 1), 20 s (2), 25 s (3);
 *   - risposta giusta → si accendono le caselle raggiungibili con al massimo N passi «da re»
 *     (avanti, di lato o in diagonale, MAI indietro), come le mosse evidenziate negli scacchi online;
 *     la giocatrice tocca la casella e la pedina ci va;
 *   - risposta sbagliata o tempo scaduto → la pedina resta ferma.
 * VETRO (il ponte di vetro di «Squid Game»): alcune caselle sono di vetro, invisibili finché non ci si
 * atterra. Il vetro si frantuma, resta un buco e la pedina cade di UNA fila (stessa colonna: lì sotto
 * il vetro non c'è mai). Tre vetri DI FILA (senza un atterraggio sicuro in mezzo) → si torna alla partenza.
 * La mappa del vetro è diversa per ogni giocatrice (seme dal nickname) e c'è sempre un percorso sicuro.
 *
 * DOMANDE DIVERSE PER OGNI GIOCATRICE: come nel Bowling, ogni giocatrice ha uno «slot» (0–29) e ogni slot
 * ha un mazzetto privato: 5 domande nel sacchetto 1, 7 nel 2, 4 nel 3 (16 in tutto, 480 in banca).
 * Se un sacchetto si svuota resta chiuso; se si svuotano tutti la partita finisce dove si trova la pedina.
 *
 * Classifica (nessuna modifica a Code.gs): RisposteEsatte = fila raggiunta (12 = torii), poi tempo netto.
 * Chi arriva al torii è davanti a tutte (in ordine di tempo netto); le altre per fila raggiunta, poi tempo.
 *
 * PEDINA: SVG originale (pedone lucido con cappello di Babbo Natale e filo di lucine) in PEDINA_SVG qui
 * sotto; il colore del corpo è la variabile CSS --pedina-colore (vedi styles.css, sezione «Scacco...Matto!!»).
 * I 10 colori stanno in config.js (SCACCO_REGOLE.colori). Per usare un'immagine al posto dell'SVG:
 * SCACCO_REGOLE.pedinaImmagine = "assets/scacco/pedina.png" (vedi README).
 *
 * Contratto window.GameEngines.scacco:
 *   mount(container, { game, playerName, savedState, getElapsedMs, freezeTimer, onProgress, onComplete })
 *     → { getState(), destroy() }
 */
(function (root) {
  "use strict";
  var engines = root.GameEngines || (root.GameEngines = {});
  var Core = root.PiattaformaCore;
  var STATE_VERSION = 1;

  var DEFAULTS = {
    cols: 7, rows: 12, slots: 30,
    deck: { 1: 5, 2: 5, 3: 4 },
    limits: { 1: 15, 2: 20, 3: 25 },
    glassPerRow: [1, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 3, 3, 3],  /* in media 1,8 vetri per fila ≈ 26% */
    resetAfter: 3,
    colori: [
      { id: "rosa", nome: "Rosa", hex: "#f48fb1" }, { id: "rosso", nome: "Rosso", hex: "#e53935" },
      { id: "verde", nome: "Verde", hex: "#2e9d4f" }, { id: "blu", nome: "Blu", hex: "#1e5bd8" },
      { id: "celeste", nome: "Celeste", hex: "#5cc8f5" }, { id: "giallo", nome: "Giallo", hex: "#fdd835" },
      { id: "arancione", nome: "Arancione", hex: "#fb8c00" }, { id: "viola", nome: "Viola", hex: "#8e3cc9" },
      { id: "nero", nome: "Nero", hex: "#17151c" }, { id: "bianco", nome: "Bianco", hex: "#f7f5f0" }
    ]
  };
  /* Colori chiari: serve un contorno scuro. Colori scuri: serve un riflesso chiaro. */
  var CHIARI = { giallo: 1, bianco: 1, celeste: 1, rosa: 1 };
  var SCURI = { nero: 1, blu: 1, viola: 1 };

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function opt(data, k) { return (data && data[k] != null) ? data[k] : DEFAULTS[k]; }
  function cols(data) { return Number(opt(data, "cols")) || 7; }
  function rows(data) { return Number(opt(data, "rows")) || 12; }      /* fila del torii */
  function deckSize(data, bag) { var d = opt(data, "deck"); return Number(d[bag] != null ? d[bag] : DEFAULTS.deck[bag]); }
  function limitFor(data, bag) { var l = opt(data, "limits"); return Number(l[bag] != null ? l[bag] : DEFAULTS.limits[bag]); }
  function colori(data) { var c = opt(data, "colori"); return Array.isArray(c) && c.length ? c : DEFAULTS.colori; }
  function startCol(data) { return Math.floor(cols(data) / 2); }
  function key(r, c) { return r + "," + c; }

  /* ——— Pedina (SVG originale; il colore del corpo arriva da --pedina-colore) ——— */
  var PEDINA_SVG =
    '<svg class="sc-pawn-svg" viewBox="0 0 100 140" aria-hidden="true" focusable="false">' +
      '<ellipse cx="50" cy="134" rx="34" ry="5" fill="rgba(0,0,0,.35)"/>' +
      /* corpo del pedone */
      '<g class="sc-pawn-body" stroke="var(--pedina-bordo)" stroke-width="var(--pedina-bordo-w)" stroke-linejoin="round">' +
        '<path d="M18 132 Q16 120 26 116 L74 116 Q84 120 82 132 Z" fill="var(--pedina-colore)"/>' +
        '<path d="M28 117 Q31 100 38 88 Q42 78 41 70 L59 70 Q58 78 62 88 Q69 100 72 117 Z" fill="var(--pedina-colore)"/>' +
        '<rect x="30" y="62" width="40" height="10" rx="5" fill="var(--pedina-colore)"/>' +
        '<circle cx="50" cy="45" r="19" fill="var(--pedina-colore)"/>' +
      '</g>' +
      /* riflessi lucidi */
      '<g fill="var(--pedina-luce)" opacity=".85">' +
        '<ellipse cx="42" cy="40" rx="6" ry="7.5"/>' +
        '<path d="M44 74 Q41 92 35 112 L39 112 Q45 92 48 74 Z"/>' +
        '<path d="M24 126 Q25 120 32 119 L36 119 Q30 121 29 127 Z"/>' +
      '</g>' +
      /* cappello di Babbo Natale */
      '<g transform="translate(1 -10) rotate(-6 50 40)">' +
      '<path d="M31 38 Q34 12 56 10 Q76 9 84 30 L80 33 Q73 20 62 22 Q66 30 69 38 Z" fill="#d62839" stroke="#7a0f1d" stroke-width="1.5"/>' +
      '<path d="M28 41 Q50 30 72 41 Q74 46 70 49 Q50 40 30 49 Q26 46 28 41 Z" fill="#fbf3e4" stroke="#d9cbb3" stroke-width="1.2"/>' +
      '<circle cx="83" cy="33" r="7" fill="#fbf3e4" stroke="#d9cbb3" stroke-width="1.2"/>' +
      '</g>' +
      /* filo di lucine natalizie che avvolge il pedone */
      '<path d="M30 70 Q50 82 70 72 M66 74 Q50 96 32 96 M33 97 Q52 106 70 104 M68 104 Q50 120 26 120" fill="none" stroke="#3b3b3b" stroke-width="1.6" stroke-linecap="round"/>' +
      '<g stroke="#2a2a2a" stroke-width=".8">' +
        '<ellipse cx="40" cy="79" rx="3.2" ry="4.6" fill="#ff3b4e" transform="rotate(-20 40 79)"/>' +
        '<ellipse cx="60" cy="80" rx="3.2" ry="4.6" fill="#2ecc71" transform="rotate(20 60 80)"/>' +
        '<ellipse cx="46" cy="96" rx="3.2" ry="4.6" fill="#3d7bff"/>' +
        '<ellipse cx="62" cy="106" rx="3.2" ry="4.6" fill="#ffd23f"/>' +
        '<ellipse cx="36" cy="102" rx="3.2" ry="4.6" fill="#ff3b4e"/>' +
        '<ellipse cx="50" cy="114" rx="3.2" ry="4.6" fill="#2ecc71"/>' +
        '<ellipse cx="30" cy="121" rx="3.2" ry="4.6" fill="#3d7bff"/>' +
      '</g>' +
      '<g fill="#fff" opacity=".8"><circle cx="39" cy="77" r="1"/><circle cx="59" cy="78" r="1"/><circle cx="45" cy="94" r="1"/><circle cx="61" cy="104" r="1"/><circle cx="35" cy="100" r="1"/><circle cx="49" cy="112" r="1"/><circle cx="29" cy="119" r="1"/></g>' +
    "</svg>";

  function colorById(data, id) {
    var list = colori(data);
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return list[0];
  }
  /** Stile inline della pedina per un colore: corpo, contorno e riflesso leggibili su ogni sfondo. */
  function pawnStyle(data, id) {
    var c = colorById(data, id);
    var chiaro = !!CHIARI[c.id], scuro = !!SCURI[c.id];
    return "--pedina-colore:" + c.hex +
      ";--pedina-bordo:" + (chiaro ? "#2a2235" : (scuro ? "#cfc6e6" : "rgba(30,20,40,.75)")) +
      ";--pedina-bordo-w:" + (chiaro ? "3" : (scuro ? "2.2" : "1.6")) +
      ";--pedina-luce:" + (scuro ? "rgba(255,255,255,.75)" : "rgba(255,255,255,.6)");
  }
  function pawnHtml(data, colorId, extraClass) {
    var img = data && data.pedinaImmagine;
    var cls = "sc-pawn" + (extraClass ? " " + extraClass : "") + " is-" + esc(colorById(data, colorId).id);
    if (img) {
      return '<span class="' + cls + ' is-img" style="' + pawnStyle(data, colorId) + ";--pedina-img:url('" + esc(img) + "')\">" +
        '<img src="' + esc(img) + '" alt=""><i class="sc-pawn-tint"></i></span>';
    }
    return '<span class="' + cls + '" style="' + pawnStyle(data, colorId) + '">' + PEDINA_SVG + "</span>";
  }

  /* ——— Mappa del vetro (seme dal nickname) ——— */
  /** Esiste un percorso di passi singoli (avanti, lato, diagonale) dalla partenza al torii senza vetro? */
  function hasSafePath(glass, data) {
    var C = cols(data), R = rows(data);
    var seen = {}, queue = [];
    for (var c0 = 0; c0 < C; c0++) { seen[key(0, c0)] = 1; queue.push([0, c0]); }
    while (queue.length) {
      var p = queue.shift();
      if (p[0] === R) return true;
      var nb = [[p[0], p[1] - 1], [p[0], p[1] + 1], [p[0] + 1, p[1] - 1], [p[0] + 1, p[1]], [p[0] + 1, p[1] + 1]];
      for (var i = 0; i < nb.length; i++) {
        var r = nb[i][0], c = nb[i][1];
        if (c < 0 || c >= C || r > R) continue;
        var k = key(r, c);
        if (seen[k] || glass[k]) continue;
        seen[k] = 1; queue.push([r, c]);
      }
    }
    return false;
  }

  /**
   * Genera il vetro: solo nelle file 1 … R-1 (partenza e torii sono sicuri), mai due vetri uno sopra
   * l'altro (così cadendo di una fila si atterra sempre sul sicuro), sempre un percorso sicuro.
   * Restituisce { "r,c": true }.
   */
  function generateGlass(seed, data) {
    var C = cols(data), R = rows(data);
    var perRow = opt(data, "glassPerRow");
    for (var attempt = 0; attempt < 200; attempt++) {
      var rng = Core.mulberry32(((seed >>> 0) + attempt * 7919) >>> 0 || 1);
      var glass = {};
      for (var r = 1; r < R; r++) {
        var n = perRow[Math.floor(rng() * perRow.length)];
        var free = [];
        for (var c = 0; c < C; c++) if (!glass[key(r - 1, c)]) free.push(c);
        free = Core.shuffle(free, rng);
        for (var k = 0; k < n && k < free.length; k++) glass[key(r, free[k])] = true;
      }
      if (hasSafePath(glass, data)) return glass;
    }
    return {};
  }

  /** Caselle raggiungibili con al massimo n passi da re senza tornare indietro (buchi esclusi). */
  function reachable(pos, n, holes, data) {
    var C = cols(data), R = rows(data), out = [];
    holes = holes || {};
    for (var r = pos.r; r <= Math.min(R, pos.r + n); r++) {
      for (var c = Math.max(0, pos.c - n); c <= Math.min(C - 1, pos.c + n); c++) {
        if (r === pos.r && c === pos.c) continue;
        if (Math.max(r - pos.r, Math.abs(c - pos.c)) > n) continue;
        if (holes[key(r, c)]) continue;
        out.push({ r: r, c: c });
      }
    }
    return out;
  }

  /* ——— Domande: banca, slot, mazzetti ——— */
  function bankOf(game) {
    var d = game && game.data;
    return (d && d.bank) || root.ScaccoDomande || null;
  }
  function bagList(bank, bag) { return (bank && bank.bags && bank.bags[String(bag)]) || []; }
  var permCache = {};
  function bagPerm(n, bag) {
    var k = bag + ":" + n;
    if (!permCache[k]) {
      var idx = [];
      for (var i = 0; i < n; i++) idx.push(i);
      permCache[k] = Core.shuffle(idx, Core.mulberry32(Core.hashString("scacco-sacchetto-" + bag)));
    }
    return permCache[k];
  }
  /**
   * Blocchi di un sacchetto (data.deckBlocks[bag]): servono ad AGGIUNGERE domande in coda alla banca
   * senza cambiare i mazzetti già assegnati. Ogni blocco: { size, per, seed? } — le domande
   * dalla posizione offset a offset+size vengono mescolate con il proprio seme e divise in gruppi da «per».
   * Sacchetto 2: blocco 1 = le 150 domande originali (5 a testa, come prima), blocco 2 = le 60 nuove (2 a testa).
   */
  function deckBlocks(data, bag) {
    var b = opt(data, "deckBlocks");
    var bl = b && (b[bag] || b[String(bag)]);
    return (bl && bl.length) ? bl : null;
  }
  function permSeed(n, seedText) {
    var k = "seed:" + seedText + ":" + n;
    if (!permCache[k]) {
      var idx = [];
      for (var i = 0; i < n; i++) idx.push(i);
      permCache[k] = Core.shuffle(idx, Core.mulberry32(Core.hashString(seedText)));
    }
    return permCache[k];
  }
  /** Mazzetto privato dello slot per un sacchetto (le domande in ordine di pesca). */
  function deckFor(bank, slot, bag, data) {
    var list = bagList(bank, bag), out = [];
    var bl = deckBlocks(data, bag);
    if (bl) {
      var offset = 0;
      for (var bi = 0; bi < bl.length; bi++) {
        var size = Number(bl[bi].size), per = Number(bl[bi].per);
        var pm = permSeed(size, bl[bi].seed || ("scacco-sacchetto-" + bag));
        for (var j = 0; j < per; j++) {
          var a = slot * per + j;
          if (a < pm.length && offset + pm[a] < list.length) out.push(list[offset + pm[a]]);
        }
        offset += size;
      }
      return out;
    }
    var perm = bagPerm(list.length, bag), d = deckSize(data, bag);
    for (var k = 0; k < d; k++) {
      var at = slot * d + k;
      if (at < perm.length) out.push(list[perm[at]]);
    }
    return out;
  }
  function slotCount(data) { return Math.max(1, Number(opt(data, "slots")) || 30); }
  /** Stessa regola del Bowling: slotOverrides (1-based) > slotRoster (hash → slot) > hash tra gli slot liberi. */
  function assignSlot(playerName, data) {
    var n = slotCount(data);
    var k = Core.normalizeNickname(playerName);
    var h = Core.hashString(k);
    var ov = (data && data.slotOverrides) || {};
    var taken = {}, found = -1;
    Object.keys(ov).forEach(function (name) {
      var s = Math.max(0, Math.min(n - 1, (Number(ov[name]) || 1) - 1));
      taken[s] = true;
      if (Core.normalizeNickname(name) === k) found = s;
    });
    if (found >= 0) return found;
    var roster = (data && data.slotRoster) || {};
    if (roster[String(h)] != null) return Math.max(0, Number(roster[String(h)]) % n);
    Object.keys(roster).forEach(function (x) { taken[Number(roster[x]) % n] = true; });
    var free = [];
    for (var s = 0; s < n; s++) if (!taken[s]) free.push(s);
    return free.length ? free[h % free.length] : h % n;
  }
  function remaining(state, bank, bag, data) {
    return Math.max(0, deckFor(bank, state.slot, bag, data).length - (state.used[bag] || 0));
  }
  function totalRemaining(state, bank, data) { return remaining(state, bank, 1, data) + remaining(state, bank, 2, data) + remaining(state, bank, 3, data); }
  function isCorrect(q, idx) {
    if (!q || idx == null || idx < 0 || idx >= q.o.length) return false;
    if (q.h != null) return Core.hashString(q.id + "|" + q.o[idx]) === q.h;
    return q.ok === idx;
  }
  function findQuestion(bank, id) {
    for (var b = 1; b <= 3; b++) {
      var l = bagList(bank, b);
      for (var i = 0; i < l.length; i++) if (l[i].id === id) return l[i];
    }
    return null;
  }

  /* ——— Stato e regole ——— */
  function createState(data, opts) {
    opts = opts || {};
    var name = Core.normalizeNickname(opts.playerName || "");
    return {
      engine: "scacco", v: STATE_VERSION,
      slot: assignSlot(opts.playerName || "", data),
      seed: Core.hashString("scacco|" + name),
      color: null,
      phase: "color",
      pos: { r: 0, c: startCol(data) },
      cons: 0, holes: {}, used: { 1: 0, 2: 0, 3: 0 },
      cur: null, log: [],
      points: 0, right: 0, wrong: 0, glassHits: 0, resets: 0, maxRow: 0,
      arrived: false, complete: false, endReason: ""
    };
  }
  function validState(s) {
    return !!(s && s.engine === "scacco" && s.v === STATE_VERSION && s.pos && typeof s.pos.r === "number" &&
      s.used && s.holes && Array.isArray(s.log) && typeof s.slot === "number");
  }
  function setColor(state, id, data) {
    if (!colori(data).some(function (c) { return c.id === id; })) return false;
    state.color = id;
    if (state.phase === "color") state.phase = "choose";
    return true;
  }
  /** Sceglie un sacchetto e pesca la domanda. null se il sacchetto è vuoto o non è il momento. */
  function chooseBag(state, bank, bag, elapsedMs, data) {
    if (state.phase !== "choose" || state.complete) return null;
    bag = Number(bag);
    if (!(bag >= 1 && bag <= 3)) return null;
    var deck = deckFor(bank, state.slot, bag, data);
    var u = state.used[bag] || 0;
    if (u >= deck.length) return null;
    state.used[bag] = u + 1;
    state.cur = { bag: bag, qid: deck[u].id, qStart: elapsedMs || 0, ans: null, ok: null, timeout: false, usedMs: 0 };
    state.phase = "question";
    return deck[u];
  }
  /** idx 0–3, oppure -1 = tempo scaduto. */
  function answer(state, bank, idx, elapsedMs) {
    if (state.phase !== "question" || !state.cur) return null;
    var q = findQuestion(bank, state.cur.qid);
    var timeout = idx == null || idx < 0;
    var ok = !timeout && isCorrect(q, idx);
    var cur = state.cur;
    cur.ans = timeout ? -1 : idx; cur.timeout = timeout; cur.ok = ok;
    cur.usedMs = Math.max(0, (elapsedMs || 0) - (cur.qStart || 0));
    if (ok) { state.right += 1; state.points += cur.bag; } else state.wrong += 1;
    state.log.push({ bag: cur.bag, qid: cur.qid, ok: ok, timeout: timeout, ms: cur.usedMs });
    state.phase = "feedback";
    return { ok: ok, timeout: timeout, question: q, steps: ok ? cur.bag : 0 };
  }
  /** Dopo il riscontro: con risposta giusta si passa alla mossa, altrimenti si torna ai sacchetti (o si finisce). */
  function afterFeedback(state, bank, data) {
    if (state.phase !== "feedback" || !state.cur) return false;
    if (state.cur.ok) { state.phase = "move"; return true; }
    state.cur = null;
    endIfEmpty(state, bank, data);
    if (!state.complete) state.phase = "choose";
    return true;
  }
  function endIfEmpty(state, bank, data) {
    if (!state.complete && totalRemaining(state, bank, data) === 0) {
      state.complete = true; state.phase = "done"; state.endReason = "domande";
    }
  }
  /**
   * Muove la pedina sulla casella dest (deve essere tra quelle accese).
   * Restituisce { glass, reset, arrived, from, to, landed } oppure null se la mossa non è valida.
   */
  function move(state, dest, bank, data) {
    if (state.phase !== "move" || !state.cur || !state.cur.ok) return null;
    var opts = reachable(state.pos, state.cur.bag, state.holes, data);
    var okDest = opts.some(function (p) { return p.r === dest.r && p.c === dest.c; });
    if (!okDest) return null;
    var glassMap = generateGlass(state.seed, data);
    var from = { r: state.pos.r, c: state.pos.c };
    var res = { from: from, landed: { r: dest.r, c: dest.c }, glass: false, reset: false, arrived: false, to: null };
    var k = key(dest.r, dest.c);
    if (glassMap[k] && !state.holes[k]) {
      res.glass = true;
      state.holes[k] = true;
      state.glassHits += 1;
      state.cons += 1;
      state.pos = { r: Math.max(0, dest.r - 1), c: dest.c };
      if (state.cons >= (Number(opt(data, "resetAfter")) || 3)) {
        res.reset = true; state.resets += 1; state.cons = 0;
        state.pos = { r: 0, c: startCol(data) };
      }
    } else {
      state.pos = { r: dest.r, c: dest.c };
      state.cons = 0;
    }
    res.to = { r: state.pos.r, c: state.pos.c };
    state.maxRow = Math.max(state.maxRow, state.pos.r);
    var last = state.log[state.log.length - 1];
    if (last) { last.from = key(from.r, from.c); last.to = key(res.to.r, res.to.c); last.glass = res.glass; last.reset = res.reset; }
    state.cur = null;
    if (state.pos.r >= rows(data)) {
      res.arrived = true; state.arrived = true; state.complete = true; state.phase = "done"; state.endReason = "torii";
    } else {
      endIfEmpty(state, bank, data);
      if (!state.complete) state.phase = "choose";
    }
    return res;
  }
  /** La giocatrice consegna la partita dove si trova. */
  function surrender(state) {
    if (state.complete) return false;
    if (state.phase === "question" || state.phase === "move") return false;
    state.complete = true; state.phase = "done"; state.endReason = "consegna"; state.cur = null;
    return true;
  }

  function rowScore(state, data) { return state.arrived ? rows(data) : Math.max(0, Math.min(rows(data), state.pos.r)); }
  function scoreFromState(state, data, elapsedMs) {
    var fila = rowScore(state, data);
    var base = Core.computeScore({
      scoringMode: "scacco",
      elapsedMs: elapsedMs || 0,
      risposteEsatte: fila,
      totaleDomande: rows(data),
      errori: state.wrong || 0
    });
    return Object.assign(base, {
      scacco: true,
      arrivata: !!state.arrived,
      fila: fila,
      punti: state.points || 0,
      giuste: state.right || 0,
      vetri: state.glassHits || 0,
      ripartenze: state.resets || 0,
      domandeUsate: (state.log || []).length,
      colore: state.color || "",
      slot: state.slot,
      completato: !!state.complete
    });
  }

  /* ——— Suoni ——— */
  var audioCtx = null;
  function ctxAudio() {
    try {
      if (!audioCtx) { var A = root.AudioContext || root.webkitAudioContext; if (A) audioCtx = new A(); }
      if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
    } catch (e) { audioCtx = null; }
    return audioCtx;
  }
  function soundGlass() {
    var ac = ctxAudio(); if (!ac) return;
    try {
      var t = ac.currentTime, len = Math.floor(ac.sampleRate * 0.6);
      var buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.4);
      var src = ac.createBufferSource(); src.buffer = buf;
      var hp = ac.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 2400;
      var g = ac.createGain(); g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
      src.connect(hp); hp.connect(g); g.connect(ac.destination); src.start(t);
      [3100, 4200, 5300, 3700].forEach(function (f, j) {
        var o = ac.createOscillator(), og = ac.createGain();
        o.type = "triangle"; o.frequency.value = f;
        og.gain.setValueAtTime(0.0001, t + j * 0.05); og.gain.exponentialRampToValueAtTime(0.12, t + j * 0.05 + 0.01);
        og.gain.exponentialRampToValueAtTime(0.0001, t + j * 0.05 + 0.35);
        o.connect(og); og.connect(ac.destination); o.start(t + j * 0.05); o.stop(t + j * 0.05 + 0.4);
      });
    } catch (e) { /* niente audio */ }
  }
  function soundTone(freqs, dur) {
    var ac = ctxAudio(); if (!ac) return;
    try {
      var t = ac.currentTime;
      freqs.forEach(function (f, j) {
        var o = ac.createOscillator(), g = ac.createGain();
        o.type = "sine"; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t + j * dur); g.gain.exponentialRampToValueAtTime(0.15, t + j * dur + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + j * dur + dur * 1.6);
        o.connect(g); g.connect(ac.destination); o.start(t + j * dur); o.stop(t + j * dur + dur * 1.8);
      });
    } catch (e) { /* niente audio */ }
  }

  /* ——— Disegni ——— */
  var TORII_SVG =
    '<svg class="sc-torii-svg" viewBox="0 0 220 120" aria-hidden="true">' +
      '<defs><radialGradient id="sc-glow" cx="50%" cy="62%" r="50%"><stop offset="0" stop-color="#fff6c8"/><stop offset=".35" stop-color="#ffd166" stop-opacity=".85"/><stop offset="1" stop-color="#ff7b54" stop-opacity="0"/></radialGradient></defs>' +
      '<ellipse class="sc-torii-light" cx="110" cy="76" rx="70" ry="46" fill="url(#sc-glow)"/>' +
      '<path d="M8 20 Q110 2 212 20 L208 32 Q110 18 12 32 Z" fill="#d7263d" stroke="#5a0b16" stroke-width="2"/>' +
      '<rect x="4" y="16" width="212" height="6" rx="3" fill="#2b1a1a"/>' +
      '<rect x="30" y="42" width="160" height="10" rx="2" fill="#d7263d" stroke="#5a0b16" stroke-width="2"/>' +
      '<rect x="102" y="30" width="16" height="14" fill="#d7263d" stroke="#5a0b16" stroke-width="1.5"/>' +
      '<rect x="44" y="30" width="16" height="90" fill="#d7263d" stroke="#5a0b16" stroke-width="2"/>' +
      '<rect x="160" y="30" width="16" height="90" fill="#d7263d" stroke="#5a0b16" stroke-width="2"/>' +
      '<rect x="40" y="110" width="24" height="10" fill="#2b1a1a"/><rect x="156" y="110" width="24" height="10" fill="#2b1a1a"/>' +
    "</svg>";
  function bagSvg(n) {
    return '<svg class="sc-bag-svg" viewBox="0 0 80 96" aria-hidden="true">' +
      '<path d="M22 30 Q14 18 20 8 Q30 16 40 14 Q50 16 60 8 Q66 18 58 30 Z" fill="#b5122b" stroke="#5e0716" stroke-width="2"/>' +
      '<path d="M24 30 Q6 50 10 72 Q14 92 40 92 Q66 92 70 72 Q74 50 56 30 Z" fill="#d7263d" stroke="#5e0716" stroke-width="2"/>' +
      '<path d="M22 31 Q40 38 58 31" fill="none" stroke="#f2c14e" stroke-width="4" stroke-linecap="round"/>' +
      '<path d="M40 34 Q34 44 36 50" fill="none" stroke="#f2c14e" stroke-width="2"/>' +
      '<circle cx="40" cy="64" r="17" fill="#f2c14e" stroke="#9c6b0f" stroke-width="2"/>' +
      '<text x="40" y="72" text-anchor="middle" font-size="24" font-weight="800" fill="#7a0f1d" font-family="Outfit, sans-serif">' + n + "</text>" +
      '<path d="M18 52 Q16 66 22 76" fill="none" stroke="rgba(255,255,255,.35)" stroke-width="3" stroke-linecap="round"/>' +
      "</svg>";
  }

  function confetti(host) {
    if (!host) return;
    var box = document.createElement("div");
    box.className = "sc-confetti";
    var colors = ["#d7263d", "#f2c14e", "#2ec9c0", "#ff8a7a", "#ffffff", "#8e3cc9"];
    for (var i = 0; i < 70; i++) {
      var p = document.createElement("i");
      p.style.left = (Math.random() * 100).toFixed(1) + "%";
      p.style.background = colors[i % colors.length];
      p.style.animationDelay = (Math.random() * 0.6).toFixed(2) + "s";
      p.style.animationDuration = (1.6 + Math.random() * 1.4).toFixed(2) + "s";
      p.style.transform = "rotate(" + Math.round(Math.random() * 360) + "deg)";
      box.appendChild(p);
    }
    host.appendChild(box);
    setTimeout(function () { if (box.parentNode) box.parentNode.removeChild(box); }, 3600);
  }

  /* ——— Montaggio ——— */
  function mount(container, ctx) {
    var game = ctx.game || {};
    var data = game.data || {};
    var bank = bankOf(game);
    if (!bank) {
      container.innerHTML = '<div class="scaffold"><h3>' + esc(game.title || "Scacco...Matto!!") + "</h3><p>Le domande di questa puntata arriveranno a breve.</p></div>";
      return { getState: function () { return { engine: "scacco", placeholder: true }; }, destroy: function () { container.innerHTML = ""; } };
    }
    var state = validState(ctx.savedState && ctx.savedState.engineState)
      ? ctx.savedState.engineState
      : createState(data, { playerName: ctx.playerName || "" });
    var C = cols(data), R = rows(data);
    var destroyed = false, tickId = 0, timers = [], confirmSurrender = false;

    function persist() { if (typeof ctx.onProgress === "function") ctx.onProgress(); }
    function elapsed() { return typeof ctx.getElapsedMs === "function" ? ctx.getElapsedMs() : 0; }
    function later(fn, ms) { var id = setTimeout(function () { if (!destroyed) fn(); }, ms); timers.push(id); return id; }
    function clearTimers() {
      if (tickId) clearInterval(tickId); tickId = 0;
      timers.forEach(clearTimeout); timers = [];
    }
    function finish() {
      if (typeof ctx.freezeTimer === "function") ctx.freezeTimer();
      persist();
      if (typeof ctx.onComplete === "function") ctx.onComplete(scoreFromState(state, data, elapsed()));
    }

    /** Porta in vista quello che serve: su PC tutto il gioco dall'alto, sul telefono il tabellone (mossa) o i sacchetti (scelta). */
    function scrollFor(what) {
      try {
        var el = what === "bags" && root.innerWidth < 900 ? container.querySelector("#sc-bags") : container.querySelector(".sc");
        if (!el || !el.getBoundingClientRect) return;
        var r = el.getBoundingClientRect();
        var y = what === "bags" && root.innerWidth < 900 ? r.bottom + root.scrollY - root.innerHeight + 16 : r.top + root.scrollY - 6;
        if (Math.abs(root.scrollY - y) > 4) root.scrollTo(0, Math.max(0, y));
      } catch (e) { /* ok */ }
    }
    function dots() {
      var h = "";
      for (var i = 0; i < 3; i++) h += '<i class="' + (i < state.cons ? "is-on" : "") + '"></i>';
      return '<span class="sc-glassdots" title="Vetri di fila" aria-label="Vetri di fila: ' + state.cons + ' su 3">' + h + "</span>";
    }
    function statusHtml() {
      return '<div class="sc-status">' +
        '<span class="sc-stat"><b>Fila</b> <strong id="sc-row">' + state.pos.r + "</strong>/" + R + "</span>" +
        '<span class="sc-stat"><b>Vetri di fila</b> ' + dots() + "</span>" +
        '<span class="sc-stat"><b>Domande</b> <strong>' + totalRemaining(state, bank, data) + "</strong> rimaste</span>" +
      "</div>";
    }
    function boardHtml(highlights) {
      var hl = {};
      (highlights || []).forEach(function (p) { hl[key(p.r, p.c)] = 1; });
      var cells = "";
      for (var r = R; r >= 0; r--) {
        for (var c = 0; c < C; c++) {
          var k = key(r, c);
          var cls = "sc-cell" + ((r + c) % 2 ? " is-dark" : " is-light");
          if (r === 0) cls += " is-start";
          if (r === R) cls += " is-goal";
          if (state.holes[k]) cls += " is-hole";
          if (hl[k]) cls += " is-reach";
          var inner = "";
          if (state.holes[k]) inner = '<span class="sc-crack" aria-hidden="true"></span>';
          if (state.pos.r === r && state.pos.c === c) inner += pawnHtml(data, state.color, "");
          cells += '<button type="button" class="' + cls + '" data-r="' + r + '" data-c="' + c + '"' +
            (hl[k] ? "" : ' tabindex="-1"') + ' aria-label="Fila ' + r + ", colonna " + (c + 1) + (hl[k] ? " (raggiungibile)" : "") + '">' + inner + "</button>";
        }
      }
      return '<div class="sc-boardbox" id="sc-boardbox">' +
        '<div class="sc-torii' + (state.arrived ? " is-lit" : "") + '" id="sc-torii">' + TORII_SVG + "</div>" +
        '<div class="sc-board" id="sc-board" style="--sc-cols:' + C + ";--sc-rows:" + (R + 1) + '">' + cells + "</div>" +
        '<p class="sc-startlabel">Partenza</p>' +
      "</div>";
    }
    function bagsHtml(disabled) {
      var h = "";
      for (var b = 1; b <= 3; b++) {
        var left = remaining(state, bank, b, data);
        var off = disabled || left === 0;
        h += '<button type="button" class="sc-bag" data-bag="' + b + '"' + (off ? " disabled" : "") + ' aria-label="Sacchetto ' + b + ": " + b + (b === 1 ? " passo" : " passi") + ", " + left + ' domande rimaste">' +
          bagSvg(b) +
          '<span class="sc-bag-cap">' + b + (b === 1 ? " passo" : " passi") + " · " + limitFor(data, b) + " s</span>" +
          '<span class="sc-bag-left">' + (left ? left + (left === 1 ? " domanda" : " domande") : "vuoto") + "</span></button>";
      }
      return '<div class="sc-bags" id="sc-bags">' + h + "</div>";
    }

    /* ——— fase: scelta del colore ——— */
    function renderColor() {
      clearTimers();
      var sw = colori(data).map(function (c) {
        return '<button type="button" class="sc-swatch' + (state.color === c.id ? " is-on" : "") + '" data-color="' + esc(c.id) + '" aria-label="' + esc(c.nome) + '">' +
          pawnHtml(data, c.id, "is-mini") + '<span class="sc-swatch-name">' + esc(c.nome) + "</span></button>";
      }).join("");
      container.innerHTML =
        '<div class="sc" data-phase="color">' +
          '<div class="sc-colorcard">' +
            "<h3>Scegli il colore della tua pedina</h3>" +
            '<p class="sc-hint">Puoi sceglierlo una volta sola: resta tuo per tutta la partita (anche se ricarichi la pagina).</p>' +
            '<div class="sc-swatches">' + sw + "</div>" +
          "</div>" +
        "</div>";
      container.querySelector(".sc-swatches").addEventListener("click", function (ev) {
        var b = ev.target.closest && ev.target.closest(".sc-swatch");
        if (!b) return;
        if (setColor(state, b.getAttribute("data-color"), data)) { persist(); renderChoose(); }
      });
    }

    /* ——— fase: tabellone + sacchetti ——— */
    function renderChoose(msgHtml) {
      clearTimers();
      confirmSurrender = false;
      container.innerHTML =
        '<div class="sc" data-phase="choose">' +
          '<div class="sc-layout">' +
            boardHtml(null) +
            '<div class="sc-side">' + statusHtml() +
              (msgHtml ? '<div class="sc-msg" id="sc-msg">' + msgHtml + "</div>" : "") +
              '<p class="sc-hint">Scegli un sacchetto rosso: il numero è quanti passi puoi fare se rispondi giusto. Più è alto, più la domanda è difficile.</p>' +
              bagsHtml(false) +
              '<button type="button" class="btn btn-ghost sc-surrender" id="sc-surrender">🏳️ Consegna qui la partita</button>' +
            "</div>" +
          "</div>" +
        "</div>";
      container.querySelector("#sc-bags").addEventListener("click", function (ev) {
        var b = ev.target.closest && ev.target.closest(".sc-bag");
        if (!b || b.disabled || state.phase !== "choose") return;
        shakeAndDraw(Number(b.getAttribute("data-bag")), b);
      });
      scrollFor(msgHtml ? "board" : "bags");
      container.querySelector("#sc-surrender").addEventListener("click", function (ev) {
        var btn = ev.currentTarget;
        if (!confirmSurrender) {
          confirmSurrender = true;
          btn.textContent = "Sicura? Tocca di nuovo per consegnare alla fila " + state.pos.r;
          btn.classList.add("is-warn");
          return;
        }
        if (surrender(state)) finish();
      });
    }

    function shakeAndDraw(bag, btn) {
      ctxAudio();
      var all = container.querySelectorAll(".sc-bag");
      for (var i = 0; i < all.length; i++) all[i].disabled = true;
      btn.classList.add("is-shaking");
      soundTone([660, 880], 0.07);
      later(function () {
        var q = chooseBag(state, bank, bag, elapsed(), data);
        persist();
        if (!q) { renderChoose(); return; }
        renderQuestion();
      }, 850);
    }

    /* ——— fase: domanda a tempo ——— */
    function renderQuestion() {
      clearTimers();
      var cur = state.cur;
      var q = findQuestion(bank, cur.qid);
      if (!q) { container.innerHTML = "<p>Domanda non trovata.</p>"; return; }
      var limit = limitFor(data, cur.bag);
      var opts = q.o.map(function (o, i) {
        return '<button type="button" class="bw-opt sc-opt" data-i="' + i + '"><span class="bw-letter">' + "ABCD".charAt(i) + '</span><span class="bw-opt-txt">' + esc(o) + "</span></button>";
      }).join("");
      container.innerHTML =
        '<div class="sc" data-phase="question">' +
          '<div class="bw-qcard sc-qcard is-bag' + cur.bag + '">' +
            '<p class="bw-qtier sc-qtier">🧧 Sacchetto <strong>' + cur.bag + "</strong> · se rispondi giusto fai fino a <strong>" + cur.bag + (cur.bag === 1 ? " passo" : " passi") + "</strong> · fila " + state.pos.r + "/" + R + " " + dots() + "</p>" +
            '<div class="bw-clock" id="sc-clock"><div class="bw-clock-bar"><i id="sc-clock-fill"></i></div><span class="bw-clock-num" id="sc-clock-num">' + limit + "</span></div>" +
            '<p class="bw-qtema">' + esc(q.t || "") + "</p>" +
            '<h3 class="bw-q" id="sc-q">' + esc(q.q) + "</h3>" +
            '<div class="bw-opts" id="sc-opts">' + opts + "</div>" +
            '<div class="bw-feedback" id="sc-feedback"></div>' +
          "</div>" +
        "</div>";
      var card = container.querySelector(".sc-qcard");
      card.addEventListener("click", function (ev) {
        var b = ev.target.closest && ev.target.closest(".sc-opt");
        if (b && state.phase === "question") { choose(Number(b.getAttribute("data-i"))); return; }
        if (ev.target.closest && ev.target.closest("#sc-go")) {
          var wasOk = state.cur && state.cur.ok;
          afterFeedback(state, bank, data);
          persist();
          if (state.complete) { finish(); return; }
          if (wasOk) renderMove(); else renderChoose();
        }
      });
      ["copy", "cut", "contextmenu"].forEach(function (n) { card.addEventListener(n, function (e) { e.preventDefault(); }); });
      if (state.phase === "feedback") { paintFeedback(q); return; }
      tick(limit);
      tickId = setInterval(function () { tick(limit); }, 100);
    }
    function tick(limit) {
      if (destroyed || state.phase !== "question" || !state.cur) return;
      var rem = limit * 1000 - (elapsed() - (state.cur.qStart || 0));
      var fill = container.querySelector("#sc-clock-fill"), num = container.querySelector("#sc-clock-num"), clock = container.querySelector("#sc-clock");
      if (fill) fill.style.width = (Math.max(0, Math.min(1, rem / (limit * 1000))) * 100).toFixed(1) + "%";
      if (num) num.textContent = String(Math.max(0, Math.ceil(rem / 1000)));
      if (clock) clock.classList.toggle("is-hot", rem <= 5000);
      if (rem <= 0) choose(-1);
    }
    function choose(idx) {
      if (state.phase !== "question") return;
      if (tickId) clearInterval(tickId); tickId = 0;
      var res = answer(state, bank, idx, elapsed());
      if (!res) return;
      persist();
      if (res.ok) soundTone([523, 659, 784], 0.08); else soundTone([330, 247], 0.12);
      paintFeedback(res.question);
    }
    function paintFeedback(q) {
      var cur = state.cur;
      var btns = container.querySelectorAll(".sc-opt"), right = -1;
      for (var i = 0; i < q.o.length; i++) if (isCorrect(q, i)) right = i;
      for (var j = 0; j < btns.length; j++) {
        btns[j].disabled = true;
        if (j === right) btns[j].classList.add("is-right");
        else if (j === cur.ans) btns[j].classList.add("is-wrong");
      }
      var clock = container.querySelector("#sc-clock");
      if (clock) clock.classList.add("is-stop");
      var left = totalRemaining(state, bank, data);
      var msg = cur.ok
        ? '<p class="bw-res is-pass">✔ Giusto! Puoi fare fino a <strong>' + cur.bag + (cur.bag === 1 ? " passo" : " passi") + "</strong>.</p>"
        : (cur.timeout ? '<p class="bw-res is-fail">⏱ Tempo scaduto: la pedina resta ferma. Era «' + esc(q.o[right]) + "».</p>"
                       : '<p class="bw-res is-fail">✘ Non era quella: la pedina resta ferma. Era «' + esc(q.o[right]) + "».</p>");
      var label = cur.ok ? "Scegli la casella ♟️" : (left ? "Torna ai sacchetti" : "Vedi il risultato");
      var fb = container.querySelector("#sc-feedback");
      if (fb) fb.innerHTML = msg + '<button type="button" class="btn btn-primary bw-go" id="sc-go">' + label + "</button>";
    }

    /* ——— fase: mossa (caselle accese) ——— */
    function renderMove() {
      clearTimers();
      var hl = reachable(state.pos, state.cur.bag, state.holes, data);
      container.innerHTML =
        '<div class="sc" data-phase="move">' +
          '<div class="sc-layout">' +
            boardHtml(hl) +
            '<div class="sc-side">' + statusHtml() +
              '<div class="sc-msg is-go">♟️ Tocca una casella accesa: fino a <strong>' + state.cur.bag + (state.cur.bag === 1 ? " passo" : " passi") + "</strong> avanti, di lato o in diagonale. Attenta al vetro nascosto!</div>" +
              bagsHtml(true) +
            "</div>" +
          "</div>" +
        "</div>";
      container.querySelector("#sc-board").addEventListener("click", function (ev) {
        var cell = ev.target.closest && ev.target.closest(".sc-cell.is-reach");
        if (!cell || state.phase !== "move") return;
        doMove({ r: Number(cell.getAttribute("data-r")), c: Number(cell.getAttribute("data-c")) });
      });
      scrollFor("board");
    }

    function cellEl(p) { return container.querySelector('.sc-cell[data-r="' + p.r + '"][data-c="' + p.c + '"]'); }
    function placePawn(p, extra) {
      var old = container.querySelector(".sc-board .sc-pawn");
      if (old && old.parentNode) old.parentNode.removeChild(old);
      var el = cellEl(p);
      if (el) el.insertAdjacentHTML("beforeend", pawnHtml(data, state.color, extra || ""));
    }
    function doMove(dest) {
      var res = move(state, dest, bank, data);
      if (!res) return;
      persist();
      var reach = container.querySelectorAll(".sc-cell.is-reach");
      for (var i = 0; i < reach.length; i++) reach[i].classList.remove("is-reach");
      placePawn(res.landed, "is-hop");
      soundTone([440], 0.06);
      if (!res.glass) {
        later(function () {
          if (res.arrived) { arrive(); return; }
          if (state.complete) { finish(); return; }
          renderChoose('✔ Atterraggio sicuro sulla fila <strong>' + res.to.r + "</strong>.");
        }, 650);
        return;
      }
      later(function () {
        var el = cellEl(res.landed);
        if (el) { el.classList.add("is-hole", "is-shatter"); el.insertAdjacentHTML("afterbegin", '<span class="sc-crack" aria-hidden="true"></span><span class="sc-shards" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></span>'); }
        soundGlass();
        var bx = container.querySelector("#sc-boardbox");
        if (bx) bx.classList.add("is-quake");
        later(function () {
          placePawn(res.to, "is-fall");
          later(function () {
            if (state.complete) { finish(); return; }
            renderChoose(res.reset
              ? '💥 Terzo vetro di fila! Si ricomincia dalla <strong>partenza</strong>.'
              : '💥 Vetro! Si è frantumato e sei caduta di una fila (fila <strong>' + res.to.r + "</strong>). Vetri di fila: " + state.cons + "/3.");
          }, res.reset ? 900 : 700);
        }, 650);
      }, 450);
    }
    function arrive() {
      if (typeof ctx.freezeTimer === "function") ctx.freezeTimer();
      persist();
      var t = container.querySelector("#sc-torii");
      if (t) t.classList.add("is-lit");
      soundTone([523, 659, 784, 1047], 0.12);
      confetti(container.querySelector(".sc") || container);
      var side = container.querySelector(".sc-side");
      if (side) side.innerHTML = '<div class="sc-msg is-win">⛩️ Sei arrivata sotto il torii! Scacco...Matto!!</div>' +
        '<button type="button" class="btn btn-primary bw-go" id="sc-done">Vedi il risultato</button>';
      var d = container.querySelector("#sc-done");
      if (d) d.addEventListener("click", function () {
        if (typeof ctx.onComplete === "function") ctx.onComplete(scoreFromState(state, data, elapsed()));
      });
    }

    function renderDone() {
      container.innerHTML =
        '<div class="sc" data-phase="done"><div class="sc-layout">' + boardHtml(null) +
          '<div class="sc-side">' + statusHtml() +
            '<div class="sc-msg' + (state.arrived ? " is-win" : "") + '">' + (state.arrived ? "⛩️ Sei arrivata sotto il torii!" : "Partita conclusa alla fila " + state.pos.r + ".") + "</div>" +
            '<button type="button" class="btn btn-primary bw-go" id="sc-done">Vedi il risultato</button>' +
          "</div></div></div>";
      container.querySelector("#sc-done").addEventListener("click", function () {
        if (typeof ctx.onComplete === "function") ctx.onComplete(scoreFromState(state, data, elapsed()));
      });
    }

    function resume() {
      if (!state.color || state.phase === "color") { state.phase = "color"; renderColor(); return; }
      if (state.phase === "question" || state.phase === "feedback") { renderQuestion(); return; }
      if (state.phase === "move") { renderMove(); return; }
      if (state.phase === "done" || state.complete) { renderDone(); return; }
      state.phase = "choose";
      renderChoose();
    }
    resume();

    return {
      getState: function () { return state; },
      destroy: function () { destroyed = true; clearTimers(); container.innerHTML = ""; }
    };
  }

  engines.scacco = {
    id: "scacco",
    ready: true,
    DEFAULTS: DEFAULTS,
    PEDINA_SVG: PEDINA_SVG,
    generateGlass: generateGlass,
    hasSafePath: hasSafePath,
    reachable: reachable,
    assignSlot: assignSlot,
    deckFor: deckFor,
    remaining: remaining,
    isCorrect: isCorrect,
    findQuestion: findQuestion,
    createState: createState,
    validState: validState,
    setColor: setColor,
    chooseBag: chooseBag,
    answer: answer,
    afterFeedback: afterFeedback,
    move: move,
    surrender: surrender,
    scoreFromState: scoreFromState,
    pawnStyle: pawnStyle,
    mount: mount
  };
})(typeof window !== "undefined" ? window : globalThis);
