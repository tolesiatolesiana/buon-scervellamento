/**
 * Motore «Affonda la Flotta · Paesaggi d'Oriente» (31 dicembre – 2 gennaio).
 * Griglia 12x12 (A-L, 1-12) sopra 6 paesaggi iconici d'Asia.
 * Evita le 10 barche antiche orientali (28 caselle): ogni colpo in acqua libera
 * svela un tassello 2x2 della foto; ogni colpo su una barca mostra la barca
 * e riduce di 1 il tetto massimo di lanci (da 18 a 17, 16, ...).
 * 2 tentativi di risposta per sfondo da un elenco fisso di 18 luoghi.
 * Zero spoiler nel DOM: risposte verificate via impronta FNV-1a.
 */
(function (root) {
  "use strict";

  var COLS = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L"];
  var XOR_KEY = "scervella31dic26";

  function fnv1a(str) {
    var s = String(str || "");
    var h = 0x811c9dc5;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h >>> 0;
  }

  function decodeDesc(hex) {
    if (!hex || typeof hex !== "string") return "";
    var bytes = [];
    for (var i = 0; i < hex.length; i += 2) {
      bytes.push(parseInt(hex.slice(i, i + 2), 16));
    }
    var out = new Uint8Array(bytes.length);
    for (var j = 0; j < bytes.length; j++) {
      out[j] = bytes[j] ^ XOR_KEY.charCodeAt(j % XOR_KEY.length);
    }
    try {
      return new TextDecoder("utf-8").decode(out);
    } catch (e) {
      var str = "";
      for (var k = 0; k < out.length; k++) str += String.fromCharCode(out[k]);
      return str;
    }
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

  function getArchivio() {
    var a = root.FLOTTA_ARCHIVIO;
    if (!a && typeof require === "function") {
      try { a = require("../data/flotta_archivio.js").FLOTTA_ARCHIVIO; } catch (e) {}
    }
    return a || { barche: [], luoghi: [], sfondi: [] };
  }

  function getRegole(data) {
    var base = root.FLOTTA_REGOLE || { gridSize: 12, maxLanci: 18, maxTentativi: 2, totalSfondi: 2, version: 1 };
    return Object.assign({}, base, data || {});
  }

  /* Pesca deterministica di N sfondi da paesi diversi (kr, jp, cn) per ogni giocatrice. */
  function pickSfondiByArea(sfondi, count, rand) {
    var list = (sfondi || []).slice();
    var target = Math.max(1, Math.min(count || 2, list.length));
    var byArea = {};
    list.forEach(function (sf) {
      var a = sf.area || "asia";
      if (!byArea[a]) byArea[a] = [];
      byArea[a].push(sf);
    });
    var areas = shuffleDet(Object.keys(byArea), rand);
    areas.forEach(function (a) { byArea[a] = shuffleDet(byArea[a], rand); });
    var picked = [];
    var idx = 0;
    while (picked.length < target) {
      var addedAny = false;
      for (var i = 0; i < areas.length && picked.length < target; i++) {
        var bucket = byArea[areas[i]];
        if (idx < bucket.length) {
          picked.push(bucket[idx]);
          addedAny = true;
        }
      }
      if (!addedAny) break;
      idx += 1;
    }
    return picked;
  }

  /* Formula confermata: +2 punti per ogni casella di paesaggio scoperta (barche escluse) + 50 punti se il paesaggio viene indovinato. Cumulativo sui 2 step. */
  function computeRoundPoints(round) {
    if (!round) return 0;
    var casellePts = ((round.revealed && round.revealed.length) || 0) * 2;
    var guessPts = round.status === "won" ? 50 : 0;
    return casellePts + guessPts;
  }

  function formatCoord(r, c) {
    if (r < 0 || r >= 12 || c < 0 || c >= 12) return "";
    return COLS[c] + String(r + 1);
  }

  function parseCoord(raw) {
    var s = String(raw || "").trim().toUpperCase().replace(/s+/g, "");
    var m = /^([A-L])(1[0-2]|[1-9])$/.exec(s);
    if (!m) return null;
    var c = COLS.indexOf(m[1]);
    var r = parseInt(m[2], 10) - 1;
    return { r: r, c: c, label: COLS[c] + String(r + 1) };
  }

  function cellKey(r, c) {
    return r + "," + c;
  }

  function placeFleet(seed, gridSize, barche) {
    var rand = mulberry32(seed);
    var occupied = {};
    var boats = [];
    for (var i = 0; i < barche.length; i++) {
      var b = barche[i];
      var placed = false;
      for (var tries = 0; tries < 400 && !placed; tries++) {
        var orient = rand() < 0.5 ? "h" : "v";
        var maxR = orient === "v" ? gridSize - b.lunghezza : gridSize - 1;
        var maxC = orient === "h" ? gridSize - b.lunghezza : gridSize - 1;
        var r0 = Math.floor(rand() * (maxR + 1));
        var c0 = Math.floor(rand() * (maxC + 1));
        var cells = [];
        var ok = true;
        for (var k = 0; k < b.lunghezza; k++) {
          var rr = orient === "v" ? r0 + k : r0;
          var cc = orient === "h" ? c0 + k : c0;
          var key = cellKey(rr, cc);
          if (occupied[key]) { ok = false; break; }
          cells.push([rr, cc]);
        }
        if (ok) {
          for (var m = 0; m < cells.length; m++) {
            occupied[cellKey(cells[m][0], cells[m][1])] = true;
          }
          boats.push({
            id: b.id,
            tipo: b.tipo,
            nome: b.nome,
            origine: b.origine,
            lunghezza: b.lunghezza,
            img: b.img,
            orient: orient,
            cells: cells
          });
          placed = true;
        }
      }
    }
    return boats;
  }

  function buildBoatMap(round) {
    var map = {};
    var boats = (round && round.boats) || [];
    for (var i = 0; i < boats.length; i++) {
      var b = boats[i];
      for (var s = 0; s < b.cells.length; s++) {
        var rc = b.cells[s];
        map[cellKey(rc[0], rc[1])] = {
          boatId: b.id,
          tipo: b.tipo,
          nome: b.nome,
          img: b.img,
          length: b.lunghezza,
          seg: s,
          orient: b.orient
        };
      }
    }
    return map;
  }

  function findSolutionLuogo(round, archivio) {
    var luoghi = (archivio && archivio.luoghi) || [];
    for (var i = 0; i < luoghi.length; i++) {
      if (fnv1a(round.sfondoId + "|" + luoghi[i].id) === round.h) {
        return luoghi[i];
      }
    }
    return null;
  }

  function remainingShots(round) {
    if (!round) return 0;
    return Math.max(0, (round.maxLanci || 0) - (round.shotsUsed || 0));
  }

  function createState(data, opts) {
    opts = opts || {};
    var archivio = getArchivio();
    var regole = getRegole(data);
    var gridSize = regole.gridSize || 12;
    var maxLanci = regole.maxLanci || 18;
    var maxTentativi = regole.maxTentativi || 2;
    var seedStr = opts.seed != null
      ? String(opts.seed)
      : String(opts.playerName || "ospite").trim().toLowerCase() || "ospite";
    var baseSeed = fnv1a("flotta-v1|" + seedStr);
    var rand = mulberry32(baseSeed);

    var sfondiOrder = pickSfondiByArea(archivio.sfondi || [], regole.totalSfondi || 2, rand);
    var luoghiOrder = (archivio.luoghi || []).slice().sort(function (a, b) {
      return String(a.nome || "").localeCompare(String(b.nome || ""), "it");
    }).map(function (l) { return l.id; });

    var rounds = sfondiOrder.map(function (sf, idx) {
      var roundSeed = fnv1a(baseSeed + "|round|" + sf.id + "|" + idx);
      var boats = placeFleet(roundSeed, gridSize, archivio.barche || []);
      return {
        sfondoId: sf.id,
        img: sf.img,
        h: sf.h,
        d: sf.d,
        boats: boats,
        revealed: [],
        hits: [],
        shotsUsed: 0,
        maxLanci: maxLanci,
        initialMaxLanci: maxLanci,
        boatsHit: 0,
        tentativiUsati: 0,
        maxTentativi: maxTentativi,
        tentativiSbagliati: [],
        status: "playing",
        chosenId: null,
        lastCoord: null,
        lastEvent: "Scegli una coordinata (es. B7) o tocca una casella sulla griglia per iniziare a svelare il paesaggio."
      };
    });

    return {
      kind: "flotta",
      version: regole.version || 1,
      gridSize: gridSize,
      maxLanci: maxLanci,
      maxTentativi: maxTentativi,
      playerSeed: baseSeed,
      luoghiOrder: luoghiOrder,
      roundIndex: 0,
      rounds: rounds,
      complete: false
    };
  }

  function cloneState(st) {
    return JSON.parse(JSON.stringify(st));
  }

  function fireShot(state, r, c) {
    var st = cloneState(state);
    if (st.complete) return { state: st, event: "locked" };
    var round = st.rounds[st.roundIndex];
    if (!round || round.status !== "playing") return { state: st, event: "locked" };
    var gridSize = st.gridSize || 12;
    if (r < 0 || r >= gridSize || c < 0 || c >= gridSize) return { state: st, event: "invalid" };
    if (remainingShots(round) <= 0) return { state: st, event: "no_shots" };

    var key = cellKey(r, c);
    if (round.revealed.indexOf(key) !== -1 || round.hits.indexOf(key) !== -1) {
      return { state: st, event: "already_tried" };
    }

    var coord = formatCoord(r, c);
    round.lastCoord = coord;
    round.shotsUsed += 1;

    var boatMap = buildBoatMap(round);
    var hitBoat = boatMap[key];
    if (hitBoat) {
      round.hits.push(key);
      round.boatsHit += 1;
      round.maxLanci = Math.max(0, round.maxLanci - 1);
      var remBoat = remainingShots(round);
      round.lastEvent = coord + " · Colpita " + hitBoat.nome + "! Perdi 1 lancio massimo (tetto " +
        round.maxLanci + "/" + round.initialMaxLanci + ", rimasti " + remBoat + ").";
      return {
        state: st,
        event: "boat",
        coord: coord,
        boat: hitBoat,
        remaining: remBoat,
        maxLanci: round.maxLanci
      };
    }

    /* Acqua libera: scopre un tassello 2x2 evitando eventuali caselle con barche. */
    var rStart = r === gridSize - 1 ? r - 1 : r;
    var cStart = c === gridSize - 1 ? c - 1 : c;
    var added = 0;
    for (var dr = 0; dr < 2; dr++) {
      for (var dc = 0; dc < 2; dc++) {
        var rr = rStart + dr;
        var cc = cStart + dc;
        var k2 = cellKey(rr, cc);
        if (!boatMap[k2] && round.revealed.indexOf(k2) === -1) {
          round.revealed.push(k2);
          added += 1;
        }
      }
    }
    var remWater = remainingShots(round);
    round.lastEvent = coord + " · Acqua libera! Svelat" + (added === 1 ? "a 1 casella" : "e " + added + " caselle") +
      " del paesaggio" + (remWater === 0 ? ". Lanci terminati: prova a indovinare!" : ".");
    return {
      state: st,
      event: "water",
      coord: coord,
      revealedCount: added,
      remaining: remWater
    };
  }

  function submitGuess(state, luogoId) {
    var st = cloneState(state);
    if (st.complete) return { state: st, event: "locked" };
    var round = st.rounds[st.roundIndex];
    if (!round || round.status !== "playing") return { state: st, event: "locked" };
    var archivio = getArchivio();
    var valid = (archivio.luoghi || []).some(function (l) { return l.id === luogoId; });
    if (!valid || round.tentativiSbagliati.indexOf(luogoId) !== -1) {
      return { state: st, event: "invalid" };
    }

    round.tentativiUsati += 1;
    var sol = findSolutionLuogo(round, archivio);
    var desc = decodeDesc(round.d);

    if (fnv1a(round.sfondoId + "|" + luogoId) === round.h) {
      round.status = "won";
      round.chosenId = luogoId;
      round.lastEvent = "✓ Esatto! È " + (sol ? sol.nome : "il luogo giusto") + "!";
      return {
        state: st,
        event: "won",
        solution: sol,
        desc: desc
      };
    }

    round.tentativiSbagliati.push(luogoId);
    var left = Math.max(0, round.maxTentativi - round.tentativiUsati);
    if (left <= 0) {
      round.status = "lost";
      round.lastEvent = "Tentativi esauriti · Era " + (sol ? sol.nome : "un altro luogo") + ".";
      return {
        state: st,
        event: "lost",
        solution: sol,
        desc: desc
      };
    }

    round.lastEvent = "Non è questo luogo — ti resta " + left + (left === 1 ? " tentativo." : " tentativi.");
    return {
      state: st,
      event: "wrong",
      attemptsLeft: left
    };
  }

  function advanceRound(state) {
    var st = cloneState(state);
    var round = st.rounds[st.roundIndex];
    if (!round || round.status === "playing") return st;
    if (st.roundIndex < st.rounds.length - 1) {
      st.roundIndex += 1;
    } else {
      st.complete = true;
    }
    return st;
  }

  function isComplete(state) {
    return !!(state && state.complete);
  }

  function countWon(state) {
    if (!state || !state.rounds) return 0;
    return state.rounds.filter(function (r) { return r.status === "won"; }).length;
  }

  function scoreFromState(state, game, elapsedMs) {
    var Core = root.PiattaformaCore;
    if (!Core && typeof require === "function") {
      try { Core = require("../core.js"); } catch (e) {}
    }
    var rounds = (state && state.rounds) || [];
    var indovinati = countWon(state);
    var barcheColpite = rounds.reduce(function (s, r) { return s + (r.boatsHit || 0); }, 0);
    var sbagliati = rounds.reduce(function (s, r) { return s + ((r.tentativiSbagliati && r.tentativiSbagliati.length) || 0); }, 0);
    var lanciTotali = rounds.reduce(function (s, r) { return s + (r.shotsUsed || 0); }, 0);
    var mode = (game && game.scoringMode) || "tempo_e_risposte";
    var puntiTotali = rounds.reduce(function (s, r) { return s + computeRoundPoints(r); }, 0);
    var score = Core.computeScore({
      scoringMode: mode,
      elapsedMs: elapsedMs,
      risposteEsatte: indovinati,
      totaleDomande: rounds.length || 2,
      errori: sbagliati
    });
    score.punteggio = puntiTotali;
    score.puntiCumulativi = puntiTotali;
    score.flotta = true;
    score.barcheColpite = barcheColpite;
    score.lanciTotali = lanciTotali;
    score.formula = "Punteggio cumulativo sui " + (rounds.length || 2) + " paesaggi: +2 punti per ogni casella di paesaggio scoperta (barche escluse) + 50 punti per ogni paesaggio indovinato. A parità di punteggio vince il tempo netto più breve.";
    return score;
  }

  function escapeHtml(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function mount(container, ctx) {
    var archivio = getArchivio();
    var luoghiById = {};
    (archivio.luoghi || []).forEach(function (l) { luoghiById[l.id] = l; });

    var saved = ctx.savedState && ctx.savedState.engineState;
    var state = (saved && saved.kind === "flotta" && Array.isArray(saved.rounds) && saved.rounds.length >= 1)
      ? saved
      : createState(ctx.game && ctx.game.data, { playerName: ctx.playerName });

    var selectedCol = "A";
    var selectedRow = "1";
    var selectedGuess = "";
    var completedNotified = false;

    function finishIfDone() {
      if (isComplete(state) && !completedNotified) {
        completedNotified = true;
        var elapsed = ctx.getElapsedMs ? ctx.getElapsedMs() : 0;
        var score = scoreFromState(state, ctx.game, elapsed);
        if (ctx.onComplete) ctx.onComplete(score);
      }
    }

    function render() {
      if (isComplete(state)) {
        var won = countWon(state);
        var total = state.rounds.length;
        var barcheTot = state.rounds.reduce(function (s, r) { return s + (r.boatsHit || 0); }, 0);
        var lanciTot = state.rounds.reduce(function (s, r) { return s + (r.shotsUsed || 0); }, 0);
        var thumbsHtml = state.rounds.map(function (r, idx) {
          var sol = findSolutionLuogo(r, archivio);
          var badge = r.status === "won" ? "✓ Indovinato" : "✕ Mancato";
          return (
            '<div class="flotta-recap-card is-' + r.status + '">' +
              '<img src="' + escapeHtml(r.img) + '" alt="Paesaggio ' + (idx + 1) + '" loading="lazy" />' +
              '<div class="flotta-recap-body">' +
                '<span class="flotta-recap-badge">' + badge + '</span>' +
                '<strong>' + escapeHtml(sol ? sol.nome : "Paesaggio " + (idx + 1)) + '</strong>' +
                '<span class="flotta-recap-meta">' + computeRoundPoints(r) + ' pt · ' + r.revealed.length + ' caselle · ' + r.boatsHit + (r.boatsHit === 1 ? ' barca' : ' barche') + '</span>' +
              '</div>' +
            '</div>'
          );
        }).join("");

        container.innerHTML =
          '<div class="flotta-wrap flotta-done">' +
            '<div class="flotta-summary-head">' +
              '<h3>⚓ Traversata conclusa!</h3>' +
              '<p>Hai indovinato <strong>' + won + ' su ' + total + '</strong> paesaggi d\'Oriente (' +
                lanciTot + ' lanci totali, ' + barcheTot + (barcheTot === 1 ? ' barca colpita' : ' barche colpite') + ').</p>' +
            '</div>' +
            '<div class="flotta-recap-grid">' + thumbsHtml + '</div>' +
          '</div>';
        finishIfDone();
        return;
      }

      var round = state.rounds[state.roundIndex];
      var rem = remainingShots(round);
      var attemptsLeft = Math.max(0, round.maxTentativi - round.tentativiUsati);
      var wonSoFar = countWon(state);
      var gridSize = state.gridSize || 12;
      var boatMap = buildBoatMap(round);
      var revealedSet = {};
      round.revealed.forEach(function (k) { revealedSet[k] = true; });
      var hitSet = {};
      round.hits.forEach(function (k) { hitSet[k] = true; });
      var isResolved = round.status !== "playing";

      /* Dots di avanzamento 1..6 */
      var dotsHtml = state.rounds.map(function (r, idx) {
        var cls = "flotta-dot";
        if (idx === state.roundIndex) cls += " is-current";
        else if (r.status === "won") cls += " is-won";
        else if (r.status === "lost") cls += " is-lost";
        return '<span class="' + cls + '" title="Paesaggio ' + (idx + 1) + '">' + (idx + 1) + '</span>';
      }).join("");

      /* Costruzione griglia 12x12 o foto svelata */
      var boardHtml = "";
      if (isResolved) {
        var sol = findSolutionLuogo(round, archivio);
        var desc = decodeDesc(round.d);
        var isLast = state.roundIndex >= state.rounds.length - 1;
        boardHtml =
          '<div class="flotta-reveal-card is-' + round.status + '">' +
            '<div class="flotta-reveal-photo-wrap">' +
              '<img class="flotta-reveal-photo" src="' + escapeHtml(round.img) + '" alt="Paesaggio svelato" />' +
              '<div class="flotta-reveal-pill">' +
                (round.status === "won" ? "✓ Paesaggio indovinato!" : "✕ Tentativi esauriti") +
              '</div>' +
            '</div>' +
            '<div class="flotta-reveal-info">' +
              '<h4>' + escapeHtml(sol ? sol.nome : "") + (sol ? ' <span class="flotta-reveal-country">· ' + escapeHtml(sol.paese) + '</span>' : '') + '</h4>' +
              '<p>' + escapeHtml(desc) + '</p>' +
              '<button type="button" class="btn btn-primary flotta-next-btn" id="flotta-btn-next">' +
                (isLast ? "Concludi la traversata →" : "Prossimo paesaggio (" + (state.roundIndex + 2) + "/" + state.rounds.length + ") →") +
              '</button>' +
            '</div>' +
          '</div>';
      } else {
        var colHeadHtml = '<div class="flotta-corner" aria-hidden="true">⚓</div>' +
          COLS.map(function (ch) { return '<div class="flotta-axis-col" aria-hidden="true">' + ch + '</div>'; }).join("");

        var rowsHtml = "";
        for (var r = 0; r < gridSize; r++) {
          rowsHtml += '<div class="flotta-axis-row" aria-hidden="true">' + (r + 1) + '</div>';
          for (var c = 0; c < gridSize; c++) {
            var k = cellKey(r, c);
            var coord = formatCoord(r, c);
            if (revealedSet[k]) {
              var bx = (c / (gridSize - 1)) * 100;
              var by = (r / (gridSize - 1)) * 100;
              rowsHtml +=
                '<div class="flotta-cell is-revealed" role="gridcell" aria-label="Casella ' + coord + ' svelata" ' +
                  'style="background-image:url(' + escapeHtml(round.img) + ');background-size:' + (gridSize * 100) + '% ' + (gridSize * 100) + '%;background-position:' + bx.toFixed(4) + '% ' + by.toFixed(4) + '%;"></div>';
            } else if (hitSet[k]) {
              var bInfo = boatMap[k];
              var posPct = bInfo && bInfo.length > 1 ? (bInfo.seg / (bInfo.length - 1)) * 100 : 50;
              var segStyle = bInfo ? "background-image:url(" + escapeHtml(bInfo.img) + ");background-size:" + (bInfo.length * 100) + "% 100%;background-position:" + posPct.toFixed(4) + "% 50%;" : "";
              var rotCls = bInfo && bInfo.orient === "v" ? " is-vertical" : "";
              rowsHtml +=
                '<div class="flotta-cell is-boat" role="gridcell" aria-label="Casella ' + coord + ', barca colpita" title="' + escapeHtml(coord + " · " + (bInfo ? bInfo.nome : "Barca")) + '">' +
                  '<span class="flotta-boat-seg' + rotCls + '" style="' + segStyle + '"></span>' +
                '</div>';
            } else {
              var disabledAttr = rem <= 0 ? " disabled" : "";
              rowsHtml +=
                '<button type="button" class="flotta-cell is-sea" data-r="' + r + '" data-c="' + c + '" aria-label="Lancia su ' + coord + '"' + disabledAttr + '>' +
                  '<span class="flotta-cell-coord" aria-hidden="true">' + coord + '</span>' +
                '</button>';
            }
          }
        }

        boardHtml =
          '<div class="flotta-grid-shell">' +
            '<div class="flotta-grid" role="grid" aria-label="Griglia marina 12 per 12">' +
              colHeadHtml + rowsHtml +
            '</div>' +
          '</div>';
      }

      /* Controlli coordinate e risposta */
      var controlsHtml = "";
      if (!isResolved) {
        var colOpts = COLS.map(function (ch) {
          return '<option value="' + ch + '"' + (ch === selectedCol ? ' selected' : '') + '>' + ch + '</option>';
        }).join("");
        var rowOpts = "";
        for (var rn = 1; rn <= gridSize; rn++) {
          var rs = String(rn);
          rowOpts += '<option value="' + rs + '"' + (rs === selectedRow ? ' selected' : '') + '>' + rs + '</option>';
        }
        var placeOpts = '<option value="">— Scegli uno dei 18 luoghi d\'Oriente —</option>' +
          state.luoghiOrder.map(function (lid) {
            var l = luoghiById[lid];
            if (!l) return "";
            var wrong = round.tentativiSbagliati.indexOf(lid) !== -1;
            var sel = lid === selectedGuess && !wrong ? " selected" : "";
            return '<option value="' + escapeHtml(lid) + '"' + (wrong ? ' disabled' : '') + sel + '>' +
              (wrong ? "✗ " : "") + escapeHtml(l.nome) + " · " + escapeHtml(l.paese) +
            '</option>';
          }).join("");

        controlsHtml =
          '<div class="flotta-controls">' +
            '<form class="flotta-coord-form" id="flotta-coord-form">' +
              '<div class="flotta-ctrl-label">Coordinate di lancio <span class="flotta-ctrl-hint">(oppure tocca la griglia)</span></div>' +
              '<div class="flotta-coord-row">' +
                '<select id="flotta-sel-col" class="flotta-select flotta-select-sm" aria-label="Colonna da A a L"' + (rem <= 0 ? ' disabled' : '') + '>' + colOpts + '</select>' +
                '<select id="flotta-sel-row" class="flotta-select flotta-select-sm" aria-label="Riga da 1 a 12"' + (rem <= 0 ? ' disabled' : '') + '>' + rowOpts + '</select>' +
                '<input id="flotta-coord-input" class="flotta-input" type="text" maxlength="3" placeholder="es. B7" value="' + escapeHtml(selectedCol + selectedRow) + '" aria-label="Inserisci coordinate"' + (rem <= 0 ? ' disabled' : '') + ' />' +
                '<button type="submit" class="btn btn-primary flotta-fire-btn" id="flotta-btn-fire"' + (rem <= 0 ? ' disabled' : '') + '>🎯 Lancia!</button>' +
              '</div>' +
            '</form>' +
            '<form class="flotta-guess-form" id="flotta-guess-form">' +
              '<div class="flotta-ctrl-label">Indovina il paesaggio <span class="flotta-ctrl-hint">(' + attemptsLeft + (attemptsLeft === 1 ? ' tentativo rimasto' : ' tentativi rimasti') + ')</span></div>' +
              '<div class="flotta-guess-row">' +
                '<select id="flotta-sel-place" class="flotta-select flotta-select-wide" aria-label="Scegli il luogo">' + placeOpts + '</select>' +
                '<button type="submit" class="btn btn-primary flotta-guess-btn" id="flotta-btn-guess">🗺️ Indovina</button>' +
              '</div>' +
            '</form>' +
          '</div>';
      }

      /* Legenda flotta antica orientale */
      var fleetLegendHtml =
        '<div class="flotta-legend">' +
          '<span class="flotta-legend-title">Flotta antica da evitare (10 navi · 28 caselle):</span>' +
          '<div class="flotta-legend-items">' +
            '<span class="flotta-legend-item"><img src="assets/flotta/barche/panokseon.webp" alt="" />Panokseon · Corea (2×4)</span>' +
            '<span class="flotta-legend-item"><img src="assets/flotta/barche/chinese-junk.webp" alt="" />Chinese Junk · Cina (4×3)</span>' +
            '<span class="flotta-legend-item"><img src="assets/flotta/barche/wasen.webp" alt="" />Wasen · Giappone (4×2)</span>' +
          '</div>' +
        '</div>';

      container.innerHTML =
        '<div class="flotta-wrap">' +
          '<div class="flotta-topbar">' +
            '<div class="flotta-progress">' +
              '<span class="flotta-round-label">Paesaggio <strong>' + (state.roundIndex + 1) + '</strong> di ' + state.rounds.length + '</span>' +
              '<div class="flotta-dots">' + dotsHtml + '</div>' +
            '</div>' +
            '<div class="flotta-score-pill">Punti: <strong>' + state.rounds.reduce(function (s, r) { return s + computeRoundPoints(r); }, 0) + '</strong> · Indovinati: <strong>' + wonSoFar + '/' + state.rounds.length + '</strong></div>' +
          '</div>' +
          '<div class="flotta-hud">' +
            '<div class="flotta-stat' + (rem <= 3 && !isResolved ? ' is-low' : '') + '">' +
              '<span class="flotta-stat-lbl">Lanci rimasti</span>' +
              '<strong class="flotta-stat-val" id="flotta-rem-val">' + rem + '</strong>' +
            '</div>' +
            '<div class="flotta-stat' + (round.boatsHit > 0 ? ' is-warn' : '') + '">' +
              '<span class="flotta-stat-lbl">Tetto lanci</span>' +
              '<strong class="flotta-stat-val" id="flotta-cap-val">' + round.maxLanci + '/' + round.initialMaxLanci + '</strong>' +
              (round.boatsHit > 0 ? '<span class="flotta-stat-sub">barche colpite: ' + round.boatsHit + '</span>' : '<span class="flotta-stat-sub">0 barche colpite</span>') +
            '</div>' +
            '<div class="flotta-stat">' +
              '<span class="flotta-stat-lbl">Tentativi risposta</span>' +
              '<strong class="flotta-stat-val" id="flotta-att-val">' + attemptsLeft + '/' + round.maxTentativi + '</strong>' +
            '</div>' +
          '</div>' +
          '<div class="flotta-feedback' + (round.boatsHit > 0 && round.lastEvent.indexOf("Colpita") !== -1 ? ' is-hit' : '') + '" id="flotta-feedback" role="status" aria-live="polite">' +
            escapeHtml(round.lastEvent) +
          '</div>' +
          boardHtml +
          controlsHtml +
          fleetLegendHtml +
        '</div>';

      /* Binding eventi */
      if (isResolved) {
        var nextBtn = container.querySelector("#flotta-btn-next");
        if (nextBtn) {
          nextBtn.addEventListener("click", function () {
            state = advanceRound(state);
            if (ctx.onProgress) ctx.onProgress();
            render();
          });
        }
      } else {
        var cells = container.querySelectorAll(".flotta-cell.is-sea");
        for (var i = 0; i < cells.length; i++) {
          cells[i].addEventListener("click", function (ev) {
            var btn = ev.currentTarget;
            var rr = parseInt(btn.getAttribute("data-r"), 10);
            var cc = parseInt(btn.getAttribute("data-c"), 10);
            selectedCol = COLS[cc];
            selectedRow = String(rr + 1);
            var res = fireShot(state, rr, cc);
            if (res.event === "water" || res.event === "boat") {
              state = res.state;
              if (ctx.onProgress) ctx.onProgress();
              render();
            }
          });
        }

        var selCol = container.querySelector("#flotta-sel-col");
        var selRow = container.querySelector("#flotta-sel-row");
        var coordIn = container.querySelector("#flotta-coord-input");
        var coordForm = container.querySelector("#flotta-coord-form");

        function syncInputFromSelects() {
          selectedCol = selCol.value;
          selectedRow = selRow.value;
          coordIn.value = selectedCol + selectedRow;
        }
        if (selCol) selCol.addEventListener("change", syncInputFromSelects);
        if (selRow) selRow.addEventListener("change", syncInputFromSelects);
        if (coordIn) {
          coordIn.addEventListener("input", function () {
            var p = parseCoord(coordIn.value);
            if (p) {
              selectedCol = COLS[p.c];
              selectedRow = String(p.r + 1);
              if (selCol) selCol.value = selectedCol;
              if (selRow) selRow.value = selectedRow;
            }
          });
        }
        if (coordForm) {
          coordForm.addEventListener("submit", function (ev) {
            ev.preventDefault();
            var p = parseCoord(coordIn.value || (selCol.value + selRow.value));
            if (!p) {
              var fb = container.querySelector("#flotta-feedback");
              if (fb) fb.textContent = "Coordinata non valida: usa una lettera da A a L e un numero da 1 a 12 (es. B7).";
              return;
            }
            var res = fireShot(state, p.r, p.c);
            if (res.event === "already_tried") {
              var fb2 = container.querySelector("#flotta-feedback");
              if (fb2) fb2.textContent = p.label + " è già stata scoperta: scegli un'altra casella!";
              return;
            }
            if (res.event === "water" || res.event === "boat") {
              state = res.state;
              if (ctx.onProgress) ctx.onProgress();
              render();
            }
          });
        }

        var selPlace = container.querySelector("#flotta-sel-place");
        var guessForm = container.querySelector("#flotta-guess-form");
        if (selPlace) {
          selPlace.addEventListener("change", function () { selectedGuess = selPlace.value; });
        }
        if (guessForm) {
          guessForm.addEventListener("submit", function (ev) {
            ev.preventDefault();
            var chosen = selPlace ? selPlace.value : "";
            if (!chosen) {
              var fb3 = container.querySelector("#flotta-feedback");
              if (fb3) fb3.textContent = "Seleziona prima un luogo dall'elenco dei 18 paesaggi.";
              return;
            }
            var res = submitGuess(state, chosen);
            if (res.event === "won" || res.event === "wrong" || res.event === "lost") {
              state = res.state;
              selectedGuess = "";
              if (ctx.onProgress) ctx.onProgress();
              render();
            }
          });
        }
      }
    }

    render();

    return {
      getState: function () { return state; },
      destroy: function () { container.innerHTML = ""; }
    };
  }

  var engine = {
    ready: true,
    COLS: COLS,
    fnv1a: fnv1a,
    decodeDesc: decodeDesc,
    parseCoord: parseCoord,
    formatCoord: formatCoord,
    placeFleet: placeFleet,
    remainingShots: remainingShots,
    pickSfondiByArea: pickSfondiByArea,
    computeRoundPoints: computeRoundPoints,
    createState: createState,
    fireShot: fireShot,
    submitGuess: submitGuess,
    advanceRound: advanceRound,
    isComplete: isComplete,
    scoreFromState: scoreFromState,
    mount: mount
  };

  root.GameEngines = root.GameEngines || {};
  root.GameEngines.flotta = engine;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = engine;
  }
})(typeof window !== "undefined" ? window : globalThis);
