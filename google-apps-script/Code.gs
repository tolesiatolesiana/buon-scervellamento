/**
 * Buon Scervellamento! — Google Apps Script
 * ---------------------------------------------------------------------------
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
  "StatoInvio"
];

var INTESTAZIONE_CLASSIFICA = [
  "Giocatrice",
  "PuntiTotali",
  "GiochiCompletati",
  "TempoTotaleFormattato",
  "UltimoInvio"
];

function setupFoglio() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var risultati = _getOrCreateSheet_(ss, FOGLIO_RISULTATI, INTESTAZIONE_RISULTATI);
  var classifica = _getOrCreateSheet_(ss, FOGLIO_CLASSIFICA, INTESTAZIONE_CLASSIFICA);
  risultati.setFrozenRows(1);
  classifica.setFrozenRows(1);
  risultati.getRange(1, 1, 1, INTESTAZIONE_RISULTATI.length)
    .setFontWeight("bold")
    .setBackground("#1a1233")
    .setFontColor("#e8c872");
  classifica.getRange(1, 1, 1, INTESTAZIONE_CLASSIFICA.length)
    .setFontWeight("bold")
    .setBackground("#1a1233")
    .setFontColor("#2ec9c0");
  risultati.autoResizeColumns(1, INTESTAZIONE_RISULTATI.length);
  classifica.autoResizeColumns(1, INTESTAZIONE_CLASSIFICA.length);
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

  var last = sheet.getLastRow();
  if (last >= 2) {
    var values = sheet.getRange(2, 1, last - 1, INTESTAZIONE_RISULTATI.length).getValues();
    for (var i = 0; i < values.length; i++) {
      if (String(values[i][1]) === giocatrice && String(values[i][2]) === giocoId) {
        return _json_({ ok: true, duplicate: true, message: "Punteggio già presente, non sovrascritto." });
      }
    }
  }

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
    data.statoInvio || "ricevuto"
  ];
  sheet.appendRow(riga);
  aggiornaClassifica();
  return _json_({ ok: true, duplicate: false });
}

function doGet(e) {
  return _json_({
    ok: true,
    servizio: "Buon Scervellamento!",
    messaggio: "Endpoint attivo. I punteggi arrivano con POST."
  });
}

/**
 * Riepilogo per giocatrice nella scheda Classifica
 * (punti totali, giochi completati, tempo complessivo, ultimo invio).
 */
function aggiornaClassifica() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var src = _getOrCreateSheet_(ss, FOGLIO_RISULTATI, INTESTAZIONE_RISULTATI);
  var dest = _getOrCreateSheet_(ss, FOGLIO_CLASSIFICA, INTESTAZIONE_CLASSIFICA);
  var last = src.getLastRow();
  var map = {};
  if (last >= 2) {
    var values = src.getRange(2, 1, last - 1, INTESTAZIONE_RISULTATI.length).getValues();
    values.forEach(function (row) {
      var nome = String(row[1] || "").trim();
      if (!nome) return;
      if (!map[nome]) {
        map[nome] = { punti: 0, giochi: 0, tempoMs: 0, ultimo: row[0] };
      }
      map[nome].punti += Number(row[9] || 0);
      map[nome].giochi += 1;
      map[nome].tempoMs += Number(row[7] || 0);
      map[nome].ultimo = row[0];
    });
  }
  var rows = Object.keys(map).map(function (nome) {
    var x = map[nome];
    return [nome, x.punti, x.giochi, _formatMs_(x.tempoMs), x.ultimo];
  }).sort(function (a, b) {
    if (b[1] !== a[1]) return b[1] - a[1];
    return a[3] < b[3] ? -1 : 1;
  });
  if (dest.getLastRow() > 1) {
    dest.getRange(2, 1, dest.getLastRow() - 1, INTESTAZIONE_CLASSIFICA.length).clearContent();
  }
  if (rows.length) {
    dest.getRange(2, 1, rows.length, INTESTAZIONE_CLASSIFICA.length).setValues(rows);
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
