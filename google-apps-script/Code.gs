/**
 * Buon Scervellamento! — Google Apps Script
 * ---------------------------------------------------------------------------
 * Schede: Risultati (tutti gli invii), Classifica (per giocatrice: parole indovinate desc, poi tempo asc)
 * e ClassificaGiochi (per puntata). Se avevi già creato il foglio con una versione precedente,
 * cancella le schede Risultati/Classifica/ClassificaGiochi e rilancia setupFoglio (le intestazioni sono cambiate).
 *
 * PUZZLE (5–6 dicembre): colonne PezziSistemati, Completato, TempoEffettivoMs, ImmagineAssegnata, Stella.
 * Classifica della puntata = completato (sì prima), STELLA (titolo indovinato),
 * poi TEMPO EFFETTIVO più basso (tempo netto + 60 s per ogni aiuto usato),
 * a parità meno aiuti, poi chi ha inviato prima.
 * Le righe del puzzle non contano come «parole indovinate» nella classifica generale;
 * per il tempo totale di una giocatrice si somma il tempo effettivo (con la penalità).
 *
 * CRITTOGRAMMA (11–13 dicembre): le righe riusano le colonne esistenti (nessuna colonna nuova):
 *   RisposteEsatte / ParoleIndovinate = frasi decifrate (su 9), TotaleDomande = 9,
 *   TempoMs = momento di conclusione − apertura della puntata (ms), TempoFormattato = «12 dic 18:40»,
 *   Stella = NUMERO di stelline, Completato = sì/no (tutte e nove chiuse), AiutiUsati, Errori.
 * La piattaforma invia un AGGIORNAMENTO a ogni frase risolta (campo `aggiorna`): la riga della
 * giocatrice viene aggiornata solo se migliora (più frasi, oppure stesse frasi e più stelline).
 * Classifica della puntata = frasi (desc), stelline (desc), a parità MOMENTO DI CONCLUSIONE (asc).
 * Il tempo del Crittogramma NON entra nel tempo totale della classifica generale.
 *
 * EMOJI-REBUS (16 dicembre): righe con Stella = NUMERO di stelline (come il Crittogramma),
 * ma TempoFormattato è un tempo netto (es. «4:12»), non una data. Classifica della puntata =
 * titoli (desc), stelline (desc), tempo netto (asc). Il tempo DEL REBUS entra nel totale generale
 * (a differenza del Crittogramma, il cui «tempo» è un momento del calendario).
 *
 * Come si installa (2 minuti):
 *  1. Crea un nuovo Foglio Google (es. "Classifica Scervellamento") e tienilo PRIVATO.
 *  2. Estensioni → Apps Script, cancella il codice di default e incolla QUESTO file.
 *  3. Salva, poi esegui una volta la funzione `setupFoglio` (autorizza il tuo account).
 *  4. Distribuisci → Nuova distribuzione → tipo "App Web":
 *       - Descrizione: Classifica Scervellamento
 *       - Esegui come: Me
 *       - Chi può accedere: Chiunque  (i dati restano nel TUO foglio privato;
 *         l'URL serve solo alla piattaforma per scrivere i punteggi)
 *  5. Copia l'URL della Web App e incollalo in config.js come sheetsEndpoint.
 *
 *  Quando aggiorni lo script: Distribuisci → Gestisci le distribuzioni → Versione nuova.
 *
 * I risultati arrivati fuori dalla finestra della puntata (prima di opensAt o
 * da closesAt in poi), o marcati come modalità libera/prova, vengono rifiutati
 * e non entrano in classifica.
 */

var FOGLIO_RISULTATI = "Risultati";
var FOGLIO_CLASSIFICA = "Classifica";

var INTESTAZIONE_RISULTATI = [
  "Timestamp",
  "Giocatrice",
  "GiocoID",
  "TitoloGioco",
  "Tipo",
  "RisposteEsatte",
  "TotaleDomande",
  "TempoMs",
  "TempoFormattato",
  "Punteggio",
  "StatoInvio",
  "ParoleIndovinate",
  "Superato",
  "SetAssegnato",
  "AiutiUsati",
  "Errori",
  "PezziSistemati",
  "Completato",
  "TempoEffettivoMs",
  "ImmagineAssegnata",
  "Stella"
];

// Classifica per giocatrice: prima le parole indovinate (desc), poi il tempo netto totale (asc).
var INTESTAZIONE_CLASSIFICA = [
  "Posizione",
  "Giocatrice",
  "ParoleIndovinate",
  "TurniSuperati",
  "GiochiCompletati",
  "TempoTotaleFormattato",
  "AiutiUsati",
  "PuntiTotali",
  "UltimoInvio"
];

// Classifica di ogni singola puntata: parole indovinate (desc), poi tempo netto (asc).
var FOGLIO_CLASSIFICA_GIOCHI = "ClassificaGiochi";
var INTESTAZIONE_CLASSIFICA_GIOCHI = [
  "GiocoID",
  "Posizione",
  "Giocatrice",
  "ParoleIndovinate",
  "Superato",
  "TempoFormattato",
  "SetAssegnato",
  "AiutiUsati",
  "Timestamp",
  "PezziSistemati",
  "Completato",
  "TempoEffettivoFormattato",
  "ImmagineAssegnata",
  "Stella"
];


/** Finestre ufficiali delle puntate (stesse di config.js, Europe/Rome). */
var FINESTRE_PUNTATE = {
  "2026-12-03-bonus":   { opensAt: "2026-12-03T20:00:00+01:00", closesAt: "2026-12-03T21:15:00+01:00" },
  "2026-12-05-normale": { opensAt: "2026-12-05T16:00:00+01:00", closesAt: "2026-12-06T23:00:00+01:00" },
  "2026-12-09-bonus":   { opensAt: "2026-12-09T20:00:00+01:00", closesAt: "2026-12-09T21:15:00+01:00" },
  "2026-12-11-normale": { opensAt: "2026-12-11T16:00:00+01:00", closesAt: "2026-12-13T23:00:00+01:00" },
  "2026-12-16-bonus":   { opensAt: "2026-12-16T20:00:00+01:00", closesAt: "2026-12-16T21:15:00+01:00" },
  "2026-12-18-normale": { opensAt: "2026-12-18T16:00:00+01:00", closesAt: "2026-12-20T23:00:00+01:00" },
  "2026-12-22-bonus":   { opensAt: "2026-12-22T20:00:00+01:00", closesAt: "2026-12-22T21:15:00+01:00" },
  "2026-12-24-normale": { opensAt: "2026-12-24T16:00:00+01:00", closesAt: "2026-12-27T23:00:00+01:00" },
  "2026-12-29-bonus":   { opensAt: "2026-12-29T20:00:00+01:00", closesAt: "2026-12-29T21:15:00+01:00" },
  "2026-12-31-normale": { opensAt: "2026-12-31T16:00:00+01:00", closesAt: "2026-12-31T23:00:00+01:00" }
};

function _inFinestra_(giocoId, timestamp) {
  var win = FINESTRE_PUNTATE[giocoId];
  if (!win) return true; /* gioco sconosciuto: non blocchiamo l'inserimento */
  var ts = new Date(timestamp || "").getTime();
  if (isNaN(ts)) ts = Date.now();
  var opens = new Date(win.opensAt).getTime();
  var closes = new Date(win.closesAt).getTime();
  return ts >= opens && ts < closes;
}

function setupFoglio() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var risultati = _getOrCreateSheet_(ss, FOGLIO_RISULTATI, INTESTAZIONE_RISULTATI);
  var classifica = _getOrCreateSheet_(ss, FOGLIO_CLASSIFICA, INTESTAZIONE_CLASSIFICA);
  var classificaGiochi = _getOrCreateSheet_(ss, FOGLIO_CLASSIFICA_GIOCHI, INTESTAZIONE_CLASSIFICA_GIOCHI);
  risultati.setFrozenRows(1);
  classifica.setFrozenRows(1);
  classificaGiochi.setFrozenRows(1);
  risultati.getRange(1, 1, 1, INTESTAZIONE_RISULTATI.length)
    .setFontWeight("bold")
    .setBackground("#1a1233")
    .setFontColor("#e8c872");
  classifica.getRange(1, 1, 1, INTESTAZIONE_CLASSIFICA.length)
    .setFontWeight("bold")
    .setBackground("#1a1233")
    .setFontColor("#2ec9c0");
  classificaGiochi.getRange(1, 1, 1, INTESTAZIONE_CLASSIFICA_GIOCHI.length)
    .setFontWeight("bold")
    .setBackground("#1a1233")
    .setFontColor("#2ec9c0");
  risultati.autoResizeColumns(1, INTESTAZIONE_RISULTATI.length);
  classifica.autoResizeColumns(1, INTESTAZIONE_CLASSIFICA.length);
  classificaGiochi.autoResizeColumns(1, INTESTAZIONE_CLASSIFICA_GIOCHI.length);
}

function _getOrCreateSheet_(ss, name, header) {
  var sheet = ss.getSheetByName(name);
  if (!sheet) sheet = ss.insertSheet(name);
  var existing = sheet.getRange(1, 1, 1, header.length).getValues()[0];
  var empty = existing.every(function (c) { return c === ""; });
  if (empty) {
    sheet.getRange(1, 1, 1, header.length).setValues([header]);
  }
  return sheet;
}

function _parseBody_(e) {
  if (!e) return {};
  if (e.postData && e.postData.contents) {
    try {
      return JSON.parse(e.postData.contents);
    } catch (err) {
      // eventuale form-urlencoded
    }
  }
  if (e.parameter) {
    if (e.parameter.payload) {
      try { return JSON.parse(e.parameter.payload); } catch (err2) {}
    }
    return e.parameter;
  }
  return {};
}

/**
 * Riceve i risultati dalla piattaforma e li accoda nel foglio Risultati.
 * Evita i doppioni (stessa giocatrice + stesso GiocoID): tiene il primo ufficiale.
 */
function doPost(e) {
  var data = _parseBody_(e);
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = _getOrCreateSheet_(ss, FOGLIO_RISULTATI, INTESTAZIONE_RISULTATI);

  var giocatrice = String(data.playerName || data.Giocatrice || "").trim();
  var giocoId = String(data.gameId || data.GiocoID || "").trim();
  if (!giocatrice || !giocoId) {
    return _json_({ ok: false, error: "Dati incompleti (giocatrice o gioco mancanti)." });
  }

  var libera = data.freePlay || data.libera || data.practice || data.anteprima ||
    data.FreePlay || data.Libera || data.Practice;
  if (libera && String(libera) !== "false" && String(libera) !== "0") {
    return _json_({ ok: false, rejected: true, error: "Modalità libera: il risultato non entra in classifica." });
  }
  if (!_inFinestra_(giocoId, data.timestamp || data.Timestamp)) {
    return _json_({ ok: false, rejected: true, error: "Fuori dalla finestra della puntata: risultato non registrato." });
  }

  var puzzle = data.pezziSistemati !== undefined || data.PezziSistemati !== undefined;
  var crit = !puzzle && (_vero_(data.crittogramma) || data.citazioniRisolte !== undefined);
  var rebus = !puzzle && !crit && (_vero_(data.rebus) || data.scoringMode === "rebus");
  var riga = [
    data.timestamp || new Date().toISOString(),
    giocatrice,
    giocoId,
    data.titoloGioco || data.TitoloGioco || "",
    data.tipo || data.Tipo || "",
    Number(data.risposteEsatte || data.RisposteEsatte || 0),
    Number(data.totaleDomande || data.TotaleDomande || 0),
    Number(data.tempoMs || data.TempoMs || 0),
    data.tempoFormattato || data.TempoFormattato || "",
    Number(data.punteggio || data.Punteggio || 0),
    data.statoInvio || "ricevuto",
    // Il puzzle non ha «parole»: la colonna resta vuota e non gonfia la classifica generale.
    puzzle ? "" : _numOr_(data.paroleIndovinate, data.ParoleIndovinate, data.risposteEsatte, data.RisposteEsatte),
    puzzle || crit || rebus ? "" : _siNo_(data.superato != null ? data.superato : data.Superato),
    puzzle || crit || rebus ? "" : _numOr_(data.setAssegnato, data.SetAssegnato),
    _numOr_(data.aiutiUsati, data.AiutiUsati),
    _numOr_(data.errori, data.Errori),
    puzzle ? _numOr_(data.pezziSistemati, data.PezziSistemati) : "",
    puzzle || crit || rebus ? _siNo_(data.completato != null ? data.completato : data.Completato) : "",
    puzzle ? _numOr_(data.tempoEffettivoMs, data.TempoEffettivoMs, data.tempoMs, data.TempoMs) : "",
    puzzle ? _numOr_(data.immagineAssegnata, data.ImmagineAssegnata) : "",
    puzzle ? _siNo_(data.stella != null ? data.stella : data.Stella)
      : (crit || rebus ? _numOr_(data.stelle, data.Stelle, data.stella) : "")
  ];
  if (crit) {
    /* «12 dic 18:40» deve restare testo: Fogli potrebbe leggerlo come data. */
    riga[8] = String(riga[8]);
  }

  var last = sheet.getLastRow();
  if (last >= 2) {
    var values = sheet.getRange(2, 1, last - 1, INTESTAZIONE_RISULTATI.length).getValues();
    for (var i = 0; i < values.length; i++) {
      if (String(values[i][1]) === giocatrice && String(values[i][2]) === giocoId) {
        /* Crittogramma: la riga si aggiorna, ma solo se la giocatrice è migliorata (mai peggiorata). */
        if (crit && _vero_(data.aggiorna) && !_leggiRiga_(values[i]).puzzle &&
            _critMigliora_(_leggiRiga_(values[i]), _leggiRiga_(riga))) {
          _scriviRiga_(sheet, i + 2, riga, true);
          aggiornaClassifica();
          return _json_({ ok: true, duplicate: false, updated: true });
        }
        return _json_({ ok: true, duplicate: true, message: "Punteggio già presente, non sovrascritto." });
      }
    }
  }

  if (crit) {
    _scriviRiga_(sheet, sheet.getLastRow() + 1, riga, true);
  } else {
    sheet.appendRow(riga);
  }
  aggiornaClassifica();
  return _json_({ ok: true, duplicate: false });
}

/** true / "true" / "sì" / 1 → true. */
function _vero_(v) {
  var s = String(v === undefined || v === null ? "" : v).toLowerCase();
  return s === "true" || s === "si" || s === "sì" || s === "1" || s === "yes";
}

/** Scrive una riga di Risultati; col testo (TempoFormattato) forzato a testo, così «12 dic 18:40» non diventa una data. */
function _scriviRiga_(sheet, numeroRiga, riga, testo) {
  if (testo) {
    var cella = sheet.getRange(numeroRiga, 9, 1, 1);
    if (cella.setNumberFormat) cella.setNumberFormat("@");
  }
  sheet.getRange(numeroRiga, 1, 1, riga.length).setValues([riga]);
}

/**
 * (Una riga inviata con la VECCHIA versione dello script, senza stelline, si può comunque aggiornare.)
 * Il nuovo invio del Crittogramma sostituisce la riga solo se migliora:
 * più frasi, oppure stesse frasi e più stelline, oppure stesse frasi e stelline ma ora completato.
 */
function _critMigliora_(vecchia, nuova) {
  if (nuova.parole !== vecchia.parole) return nuova.parole > vecchia.parole;
  if (nuova.stelle !== vecchia.stelle) return nuova.stelle > vecchia.stelle;
  return !!nuova.completato && !vecchia.completato;
}

function doGet(e) {
  return _json_({
    ok: true,
    servizio: "Buon Scervellamento!",
    messaggio: "Endpoint attivo. I punteggi arrivano con POST."
  });
}

/** Primo valore numerico valido tra gli argomenti (altrimenti 0). */
function _numOr_() {
  for (var i = 0; i < arguments.length; i++) {
    var v = arguments[i];
    if (v !== undefined && v !== null && v !== "" && !isNaN(Number(v))) return Number(v);
  }
  return 0;
}

/** true / "true" / "si" / "sì" / 1 → "sì", altrimenti "no". */
function _siNo_(v) {
  var s = String(v === undefined || v === null ? "" : v).toLowerCase();
  return (s === "true" || s === "si" || s === "sì" || s === "1" || s === "yes") ? "sì" : "no";
}

/**
 * Ordine di classifica: parole indovinate (desc), poi tempo netto in ms (asc),
 * poi chi ha inviato per primo. a e b: { parole, tempoMs, ts }.
 */
function _confrontaClassifica_(a, b) {
  if (b.parole !== a.parole) return b.parole - a.parole;
  if (a.tempoMs !== b.tempoMs) return a.tempoMs - b.tempoMs;
  return String(a.ts) < String(b.ts) ? -1 : (String(a.ts) > String(b.ts) ? 1 : 0);
}

/**
 * Ordine di classifica di una singola puntata. Per il Puzzle: completato (sì prima),
 * stella (sì prima), tempo effettivo (asc), meno aiuti, chi ha inviato per primo.
 * Per gli altri giochi come _confrontaClassifica_.
 */
function _confrontaPuntata_(a, b) {
  /* Crittogramma: frasi (desc), stelline (desc), momento di conclusione = tempoMs (asc), poi invio. */
  if ((a.crit || a.rebus) && (b.crit || b.rebus)) {
    if (a.parole !== b.parole) return b.parole - a.parole;
    if (a.stelle !== b.stelle) return b.stelle - a.stelle;
    if (a.tempoMs !== b.tempoMs) return a.tempoMs - b.tempoMs;
    return String(a.ts) < String(b.ts) ? -1 : (String(a.ts) > String(b.ts) ? 1 : 0);
  }
  if (a.puzzle && b.puzzle) {
    if (a.completato !== b.completato) return a.completato ? -1 : 1;
    if (a.stella !== b.stella) return a.stella ? -1 : 1;
    if (a.tempoEffMs !== b.tempoEffMs) return a.tempoEffMs - b.tempoEffMs;
    if (a.aiuti !== b.aiuti) return a.aiuti - b.aiuti;
    return String(a.ts) < String(b.ts) ? -1 : (String(a.ts) > String(b.ts) ? 1 : 0);
  }
  return _confrontaClassifica_(a, b);
}

/** Legge una riga della scheda Risultati in un oggetto comodo. */
function _leggiRiga_(row) {
  var puzzle = row[16] !== "" && row[16] !== undefined;
  /* Crittogramma / emoji-rebus: la colonna Stella contiene il NUMERO di stelline.
   * Si distinguono dal formato di TempoFormattato: il Crittogramma ha «12 dic 18:40», il rebus un mm:ss. */
  var hasStelleNum = !puzzle && row[20] !== "" && row[20] !== undefined && row[20] !== null && !isNaN(Number(row[20]));
  var crit = hasStelleNum && / dic /.test(String(row[8] || ""));
  var rebus = hasStelleNum && !crit;
  var parole = puzzle ? 0 : ((row[11] !== "" && row[11] !== undefined) ? Number(row[11]) : Number(row[5] || 0));
  return {
    puzzle: puzzle,
    crit: crit,
    rebus: rebus,
    stelle: (crit || rebus) ? Number(row[20] || 0) : 0,
    pezzi: puzzle ? Number(row[16] || 0) : 0,
    completato: (puzzle || crit || rebus) && String(row[17] || "") === "sì",
    tempoEffMs: puzzle ? Number(row[18] || row[7] || 0) : Number(row[7] || 0),
    immagine: puzzle ? row[19] : "",
    stella: puzzle && String(row[20] || "") === "sì",
    ts: row[0],
    nome: String(row[1] || "").trim(),
    giocoId: String(row[2] || ""),
    parole: parole || 0,
    totale: Number(row[6] || 0),
    tempoMs: Number(row[7] || 0),
    tempoFmt: row[8],
    punti: Number(row[9] || 0),
    superato: !puzzle && String(row[12] || "") === "sì",
    set: row[13],
    aiuti: Number(row[14] || 0)
  };
}

/**
 * Classifica per giocatrice (parole indovinate desc, poi tempo totale asc)
 * e classifica di ogni puntata (scheda ClassificaGiochi).
 */
function aggiornaClassifica() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var src = _getOrCreateSheet_(ss, FOGLIO_RISULTATI, INTESTAZIONE_RISULTATI);
  var dest = _getOrCreateSheet_(ss, FOGLIO_CLASSIFICA, INTESTAZIONE_CLASSIFICA);
  var destGiochi = _getOrCreateSheet_(ss, FOGLIO_CLASSIFICA_GIOCHI, INTESTAZIONE_CLASSIFICA_GIOCHI);
  var last = src.getLastRow();
  var righe = [];
  if (last >= 2) {
    righe = src.getRange(2, 1, last - 1, INTESTAZIONE_RISULTATI.length).getValues()
      .map(_leggiRiga_)
      .filter(function (r) { return r.nome; });
  }

  // —— Per giocatrice ——
  var map = {};
  righe.forEach(function (r) {
    if (!map[r.nome]) {
      map[r.nome] = { nome: r.nome, parole: 0, superati: 0, giochi: 0, tempoMs: 0, aiuti: 0, punti: 0, ts: r.ts };
    }
    var x = map[r.nome];
    x.parole += r.parole;
    x.superati += r.superato ? 1 : 0;
    x.giochi += 1;
    /* Il Crittogramma non somma tempo: il suo «tempo» è un momento del calendario, non una durata di gioco. */
    x.tempoMs += r.puzzle ? r.tempoEffMs : (r.crit ? 0 : r.tempoMs);
    x.aiuti += r.aiuti;
    x.punti += r.punti;
    x.ts = r.ts;
  });
  var giocatrici = Object.keys(map).map(function (n) { return map[n]; }).sort(_confrontaClassifica_);
  var rows = giocatrici.map(function (x, i) {
    return [i + 1, x.nome, x.parole, x.superati, x.giochi, _formatMs_(x.tempoMs), x.aiuti, x.punti, x.ts];
  });
  if (dest.getLastRow() > 1) {
    dest.getRange(2, 1, dest.getLastRow() - 1, INTESTAZIONE_CLASSIFICA.length).clearContent();
  }
  if (rows.length) {
    dest.getRange(2, 1, rows.length, INTESTAZIONE_CLASSIFICA.length).setValues(rows);
  }

  // —— Per puntata ——
  var perGioco = {};
  righe.forEach(function (r) {
    (perGioco[r.giocoId] = perGioco[r.giocoId] || []).push(r);
  });
  var righeGiochi = [];
  Object.keys(perGioco).sort().forEach(function (id) {
    perGioco[id].sort(_confrontaPuntata_).forEach(function (r, i) {
      righeGiochi.push([
        id, i + 1, r.nome,
        r.puzzle ? "" : r.parole,
        r.puzzle || r.crit || r.rebus ? "" : (r.superato ? "sì" : "no"),
        r.puzzle ? _formatMs_(r.tempoMs) : (r.tempoFmt || _formatMs_(r.tempoMs)),
        r.puzzle ? "" : r.set,
        r.aiuti, r.ts,
        r.puzzle ? r.pezzi : "",
        r.puzzle || r.crit || r.rebus ? (r.completato ? "sì" : "no") : "",
        r.puzzle ? _formatMs_(r.tempoEffMs) : "",
        r.puzzle ? r.immagine : "",
        r.puzzle ? (r.stella ? "sì" : "no") : ((r.crit || r.rebus) ? r.stelle : "")
      ]);
    });
  });
  if (destGiochi.getLastRow() > 1) {
    destGiochi.getRange(2, 1, destGiochi.getLastRow() - 1, INTESTAZIONE_CLASSIFICA_GIOCHI.length).clearContent();
  }
  if (righeGiochi.length) {
    /* «Momento di conclusione» e tempi restano testo (niente conversioni in data/ora). */
    var colTempo = destGiochi.getRange(2, 6, righeGiochi.length, 1);
    if (colTempo.setNumberFormat) colTempo.setNumberFormat("@");
    destGiochi.getRange(2, 1, righeGiochi.length, INTESTAZIONE_CLASSIFICA_GIOCHI.length).setValues(righeGiochi);
  }
}

function _formatMs_(ms) {
  ms = Math.max(0, Number(ms) || 0);
  var s = Math.floor(ms / 1000);
  var h = Math.floor(s / 3600);
  var m = Math.floor((s % 3600) / 60);
  var sec = s % 60;
  function pad(n) { return ("0" + n).slice(-2); }
  if (h > 0) return h + ":" + pad(m) + ":" + pad(sec);
  return m + ":" + pad(sec);
}

function _json_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
