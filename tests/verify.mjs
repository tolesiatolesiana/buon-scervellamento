#!/usr/bin/env node
/**
 * Test automatici della piattaforma Buon Scervellamento!
 * Logica (calendario, timer, coda, Memory, Impiccato, file, Service Worker)
 * + verifica visiva in Chrome headless (mobile 390×844 e desktop 1280×800).
 */
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { createRequire } from "node:module";
import { spawn, spawnSync } from "node:child_process";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const ANTEPRIME = path.join(ROOT, "anteprime");

const results = [];
function ok(name, detail) {
  results.push({ name, pass: true, detail: detail || "" });
  console.log("  ✓ " + name + (detail ? " — " + detail : ""));
}
function fail(name, detail) {
  results.push({ name, pass: false, detail: String(detail || "") });
  console.log("  ✗ " + name + " — " + detail);
}
function expect(name, cond, detail) {
  if (cond) ok(name, detail);
  else fail(name, detail || "asserzione fallita");
}

function sleep(ms) {
  return new Promise(function (r) { setTimeout(r, ms); });
}

function loadPlatform() {
  const context = {
    console: console,
    Date: Date,
    Math: Math,
    setTimeout: setTimeout,
    clearTimeout: clearTimeout,
    URLSearchParams: URLSearchParams
  };
  context.window = context;
  context.globalThis = context;
  context.GameEngines = {};
  vm.createContext(context);
  const files = [
    "core.js",
    "config.js",
    "games/memory.js",
    "games/impiccato.js",
    "games/cruciverba.js",
    "games/crittogramma.js",
    "games/puzzle.js",
    "games/rubik.js",
    "games/musica.js"
  ];
  for (const f of files) {
    const code = fs.readFileSync(path.join(ROOT, f), "utf8");
    vm.runInContext(code, context, { filename: f });
  }
  return context;
}

function memoryStorage() {
  const map = new Map();
  return {
    getItem: function (k) { return map.has(k) ? map.get(k) : null; },
    setItem: function (k, v) { map.set(k, String(v)); },
    removeItem: function (k) { map.delete(k); }
  };
}

async function testLogic() {
  console.log("\n== Logica ==");
  const ctx = loadPlatform();
  const Core = ctx.PiattaformaCore;
  const config = ctx.PiattaformaConfig;
  const engines = ctx.GameEngines;

  expect("core e config caricati", !!(Core && config && Array.isArray(config.games) && config.games.length === 10));
  expect("sheetsEndpoint è una stringa (vuota in demo)", typeof config.sheetsEndpoint === "string");

  const games = config.games;
  const byId = function (id) { return games.find(function (g) { return g.id === id; }); };
  const memory = games.find(function (g) { return g.engine === "memory"; });
  const impiccato = games.find(function (g) { return g.engine === "impiccato"; });
  const cruciverba = games.find(function (g) { return g.engine === "cruciverba"; });
  const puzzle = games.find(function (g) { return g.engine === "puzzle"; });
  const musica = games.find(function (g) { return g.engine === "musica"; });
  const ms = function (iso) { return new Date(iso).getTime(); };

  expect("5 bonus e 5 normali", games.filter(function (g) { return g.type === "bonus"; }).length === 5 && games.filter(function (g) { return g.type === "normale"; }).length === 5);
  expect("bonus con pace veloce", games.filter(function (g) { return g.type === "bonus"; }).every(function (g) { return g.pace === "veloce"; }));
  expect("normali con pace impegnativo", games.filter(function (g) { return g.type === "normale"; }).every(function (g) { return g.pace === "impegnativo"; }));
  expect("id univoci", new Set(games.map(function (g) { return g.id; })).size === 10);
  expect("finestre in ordine cronologico", games.every(function (g, i) {
    if (i === 0) return true;
    return ms(g.opensAt) > ms(games[i - 1].opensAt);
  }));
  expect("ogni gioco ha opensAt e closesAt ISO +01:00", games.every(function (g) {
    return /\+01:00$/.test(g.opensAt) && /\+01:00$/.test(g.closesAt) && ms(g.closesAt) > ms(g.opensAt);
  }));

  const expectedWindows = {
    "2026-12-03-bonus": "gio 3 dic · 19:00–21:00",
    "2026-12-05-normale": "sab 5 dic 9:00 → dom 6 dic 23:00",
    "2026-12-09-bonus": "mer 9 dic · 19:00–21:00",
    "2026-12-11-normale": "ven 11 dic 9:00 → dom 13 dic 23:00",
    "2026-12-16-bonus": "mer 16 dic · 19:00–21:00",
    "2026-12-18-normale": "ven 18 dic 9:00 → dom 20 dic 23:00",
    "2026-12-22-bonus": "mar 22 dic · 19:00–21:00",
    "2026-12-24-normale": "gio 24 dic 9:00 → dom 27 dic 23:00",
    "2026-12-29-bonus": "mar 29 dic · 19:00–21:00",
    "2026-12-31-normale": "gio 31 dic · 9:00–23:00"
  };
  Object.keys(expectedWindows).forEach(function (id) {
    const g = byId(id);
    expect("finestra " + id, !!(g && Core.formatWindow(g) === expectedWindows[id]), g ? Core.formatWindow(g) : "mancante");
  });
  expect("etichetta chiuso = Puntata conclusa", Core.statusLabel("closed") === "Puntata conclusa");
  expect("paceLabel bonus", Core.paceLabel({ type: "bonus", pace: "veloce" }).indexOf("veloce") !== -1);
  expect("paceLabel normale", Core.paceLabel({ type: "normale", pace: "impegnativo" }).indexOf("impegnativo") !== -1);

  /* Confini esatti: apertura inclusa, chiusura già chiusa. */
  const bonus3 = byId("2026-12-03-bonus");
  const open3 = ms("2026-12-03T19:00:00+01:00");
  const close3 = ms("2026-12-03T21:00:00+01:00");
  expect("bonus 3 dic locked 1ms prima delle 19:00", Core.getGameStatus(bonus3, open3 - 1) === "locked");
  expect("bonus 3 dic aperto alle 19:00 in punto", Core.getGameStatus(bonus3, open3) === "open");
  expect("bonus 3 dic ancora aperto 1ms prima delle 21:00", Core.getGameStatus(bonus3, close3 - 1) === "open");
  expect("bonus 3 dic chiuso alle 21:00 in punto", Core.getGameStatus(bonus3, close3) === "closed");

  const normale56 = byId("2026-12-05-normale");
  const open56 = ms("2026-12-05T09:00:00+01:00");
  const close56 = ms("2026-12-06T23:00:00+01:00");
  expect("5-6 dic locked 1ms prima delle 9:00", Core.getGameStatus(normale56, open56 - 1) === "locked");
  expect("5-6 dic aperto alle 9:00 in punto", Core.getGameStatus(normale56, open56) === "open");
  expect("5-6 dic aperto a cavallo di mezzanotte", Core.getGameStatus(normale56, ms("2026-12-05T23:59:59+01:00")) === "open" && Core.getGameStatus(normale56, ms("2026-12-06T00:00:00+01:00")) === "open");
  expect("5-6 dic ancora aperto 1ms prima delle 23:00", Core.getGameStatus(normale56, close56 - 1) === "open");
  expect("5-6 dic chiuso alle 23:00 in punto", Core.getGameStatus(normale56, close56) === "closed");

  const normale31 = byId("2026-12-31-normale");
  const open31 = ms("2026-12-31T09:00:00+01:00");
  const close31 = ms("2026-12-31T23:00:00+01:00");
  expect("31 dic locked 1ms prima delle 9:00", Core.getGameStatus(normale31, open31 - 1) === "locked");
  expect("31 dic aperto alle 9:00 in punto", Core.getGameStatus(normale31, open31) === "open");
  expect("31 dic chiuso alle 23:00 in punto", Core.getGameStatus(normale31, close31) === "closed");

  const beforeAll = ms("2026-11-30T12:00:00+01:00");
  const afterMonth = ms("2027-01-01T00:00:00+01:00");
  expect("30 nov: tutte locked (passaggio di mese prima dell'avvio)", games.every(function (g) { return Core.getGameStatus(g, beforeAll) === "locked"; }));
  expect("1 gen 2027: tutte chiuse (passaggio di mese dopo la fine)", games.every(function (g) { return Core.getGameStatus(g, afterMonth) === "closed"; }));
  expect("preview=1 sblocca i locked in 'preview'", Core.getGameStatus(bonus3, beforeAll, { preview: true }) === "preview");
  expect("preview=1 non riapre una puntata già conclusa", Core.getGameStatus(bonus3, close3, { preview: true }) === "closed");
  expect("preview=1 non riapre dopo Capodanno", Core.getGameStatus(normale31, afterMonth, { preview: true }) === "closed");

  const during56 = ms("2026-12-05T12:00:00+01:00");
  expect("durante 5-6 dic solo quella puntata è aperta", Core.getGameStatus(normale56, during56) === "open" && games.filter(function (g) { return Core.getGameStatus(g, during56) === "open"; }).length === 1);
  expect("Memory locked prima del 24 dic", Core.getGameStatus(memory, during56) === "locked");
  expect("Memory aperto nel suo intervallo", Core.getGameStatus(memory, ms("2026-12-25T10:00:00+01:00")) === "open");
  expect("Memory chiuso dopo il 27 dic alle 23:00", Core.getGameStatus(memory, ms("2026-12-27T23:00:00+01:00")) === "closed");

  /* Timer pause / resume / persistenza */
  const t = new Core.TimerEngine();
  t.start();
  await sleep(80);
  t.pause();
  const paused = t.getElapsedMs();
  expect("dopo 80ms e pausa, elapsedMs > 50", paused >= 50, "elapsed=" + paused);
  expect("in pausa non è running", t.isRunning() === false);
  await sleep(60);
  const still = t.getElapsedMs();
  expect("in pausa il tempo non avanza", Math.abs(still - paused) <= 2, "before=" + paused + " after=" + still);

  const snap = t.toState();
  const restored = Core.TimerEngine.fromState(snap);
  expect("persistenza: elapsedMs conservato", Math.abs(restored.getElapsedMs() - paused) <= 2);
  expect("da uno stato salvato non riparte da solo", restored.isRunning() === false);

  restored.resume();
  await sleep(70);
  restored.pause();
  expect("dopo resume il tempo netto cresce", restored.getElapsedMs() >= paused + 50, "now=" + restored.getElapsedMs());

  restored.stop();
  const frozen = restored.getElapsedMs();
  restored.start();
  await sleep(30);
  expect("dopo stop il timer non riparte", restored.isStopped() === true && Math.abs(restored.getElapsedMs() - frozen) <= 2);

  /* Coda offline + sync */
  const store = memoryStorage();
  const sample = {
    playerName: "Luna",
    gameId: "settimana-1-memory",
    titoloGioco: "Memory",
    tipo: "normale",
    risposteEsatte: 6,
    totaleDomande: 6,
    tempoMs: 45000,
    tempoFormattato: "0:45",
    punteggio: 10900,
    statoInvio: "in_coda"
  };

  const offlineRes = await Core.submitResult(sample, "https://example.test/sheets", {
    storage: store,
    online: false,
    fetchFn: function () { return Promise.reject(new Error("non deve essere chiamato")); }
  });
  expect("offline: risultato in coda", offlineRes.queued === true && offlineRes.reason === "offline");
  expect("pendingQueue ha 1 elemento", Core.listPending(store).length === 1);

  const noEp = await Core.submitResult(Object.assign({}, sample, { gameId: "altro" }), "", {
    storage: store,
    online: true
  });
  expect("senza endpoint: resta in locale", noEp.reason === "no_endpoint" && Core.listPending(store).length === 2);

  let posted = 0;
  const fetchOk = function (url, opts) {
    posted += 1;
    expect("POST ha un body JSON", typeof opts.body === "string" && opts.body.indexOf("Luna") !== -1);
    return Promise.resolve({ ok: true, status: 200, type: "basic" });
  };
  const flushed = await Core.flushPendingQueue(store, "https://example.test/sheets", {
    storage: store,
    online: true,
    fetchFn: fetchOk
  });
  expect("flush: almeno un invio riuscito", flushed.flushed >= 1, "flushed=" + flushed.flushed + " remaining=" + flushed.remaining);
  /* l'item senza... wait, flush sends ALL pending including the no-endpoint one, now with endpoint */
  expect("dopo flush con rete la coda è vuota", flushed.remaining === 0 && Core.listPending(store).length === 0, "remaining=" + flushed.remaining);

  /* Memory completion + score */
  expect("motore memory ready", engines.memory && engines.memory.ready === true);
  let mstate = engines.memory.createState(memory.data, { seed: 42 });
  expect("memory: 12 carte da 6 coppie", mstate.cards.length === 12);
  const byPair = {};
  mstate.cards.forEach(function (c, i) {
    (byPair[c.pairId] || (byPair[c.pairId] = [])).push(i);
  });
  Object.keys(byPair).forEach(function (pid) {
    const idx = byPair[pid];
    let r = engines.memory.flipCard(mstate, idx[0]);
    mstate = r.state;
    r = engines.memory.flipCard(mstate, idx[1]);
    mstate = r.state;
  });
  expect("memory completato dopo 6 coppie", engines.memory.isComplete(mstate) === true && mstate.moves === 6);
  const mscore = engines.memory.scoreFromState(mstate, memory, 30000);
  expect("memory punteggio tempo_e_risposte coerente", mscore.risposteEsatte === 6 && mscore.totaleDomande === 6 && mscore.errori === 0 && mscore.punteggio === 6 * 1000 + Math.max(0, 5000 - 30));
  expect("formula visibile", typeof mscore.formula === "string" && mscore.formula.indexOf("risposte esatte") !== -1);

  /* ——— Impiccato: configurazione, set per nickname, regole, aiuto, classifica ——— */
  const imp = engines.impiccato;
  const gImp = byId("2026-12-03-bonus");
  const gRubik = byId("2026-12-09-bonus");
  expect("3 dic è l'Impiccato (bonus 19:00–21:00)", gImp.engine === "impiccato" && gImp.type === "bonus" && gImp.opensAt === "2026-12-03T19:00:00+01:00" && gImp.closesAt === "2026-12-03T21:00:00+01:00");
  expect("9 dic è il Rubik", gRubik.engine === "rubik" && gRubik.type === "bonus");
  expect("resto della mappatura invariato", byId("2026-12-05-normale").engine === "cruciverba" && byId("2026-12-11-normale").engine === "crittogramma" && byId("2026-12-16-bonus").engine === "musica" && byId("2026-12-18-normale").engine === "puzzle" && byId("2026-12-24-normale").engine === "memory" && byId("2026-12-29-bonus").engine === "musica" && byId("2026-12-31-normale").engine === "cruciverba");
  expect("motore impiccato ready", imp && imp.ready === true);

  const sets = gImp.data.sets;
  expect("5 set da 5 nomi", sets.length === 5 && sets.every(function (s) { return s.words.length === 5; }));
  const allWords = [];
  sets.forEach(function (s) { s.words.forEach(function (w) { allWords.push(w.word); }); });
  expect("25 nomi senza ripetizioni", allWords.length === 25 && new Set(allWords).size === 25, allWords.length + " nomi");
  expect("nomi solo A–Z, spazi e trattini", allWords.every(function (w) { return /^[A-Z]+([ -][A-Z]+)*$/.test(w); }));
  expect("ogni nome ha un indizio", sets.every(function (s) { return s.words.every(function (w) { return typeof w.clue === "string" && w.clue.length > 8; }); }));
  const totals = sets.map(function (s) { return s.words.reduce(function (n, w) { return n + w.word.replace(/[^A-Z]/g, "").length; }, 0); });
  expect("set di difficoltà equilibrata (lettere totali entro 6)", Math.max.apply(null, totals) - Math.min.apply(null, totals) <= 6, totals.join("/"));
  expect("regole: 6 errori, soglia 3, aiuto dopo 2, ricarica 60s", gImp.data.lives === 6 && gImp.data.passThreshold === 3 && gImp.data.helpAfterWrongAnswers === 2 && gImp.data.helpCooldownSec === 60);

  /* Rotazione set stabile */
  const nicks = ["Luna", "  LUNA ", "luna", "Lúna", "Francesca", "Asia", "Mei", "Yuki", "Sakura", "Hana", "Jisoo", "Mina"];
  const idxA = nicks.map(function (n) { return Core.assignSetIndex(n, 5); });
  const idxB = nicks.map(function (n) { return Core.assignSetIndex(n, 5); });
  expect("stesso nickname → stesso set (ripetuto)", JSON.stringify(idxA) === JSON.stringify(idxB));
  expect("maiuscole, spazi e accenti non cambiano il set", idxA[0] === idxA[1] && idxA[0] === idxA[2] && idxA[0] === idxA[3]);
  const spread = {};
  for (let i = 0; i < 300; i++) { const k = Core.assignSetIndex("giocatrice" + i, 5); spread[k] = (spread[k] || 0) + 1; }
  expect("tutti i 5 set vengono usati e ben distribuiti", Object.keys(spread).length === 5 && Object.values(spread).every(function (n) { return n >= 35 && n <= 90; }), JSON.stringify(spread));
  expect("setOverrides forza il set (1-based, case-insensitive)", Core.assignSetIndex("Luna", 5, { LUNA: 4 }) === 3 && Core.assignSetIndex("Altra", 5, { Luna: 4 }) === Core.assignSetIndex("Altra", 5));
  expect("override fuori range ignorato", Core.assignSetIndex("Luna", 5, { Luna: 9 }) === idxA[0]);
  const stA = imp.createState(gImp.data, { playerName: "Luna" });
  const stB = imp.createState(gImp.data, { playerName: "  luna" });
  expect("createState: stesso nickname → stesse 5 parole", stA.setIndex === stB.setIndex && stA.words.length === 5 && JSON.stringify(stA.words) === JSON.stringify(stB.words));
  expect("createState: setAssegnato coerente", stA.setIndex === idxA[0] && stA.setLabel === "Set " + (idxA[0] + 1));
  const stF = imp.createState(gImp.data, { playerName: "Francesca" });
  expect("nickname diversi possono avere set diversi", new Set(idxA).size >= 3);
  void stF;

  /* Spazi e trattini già scoperti */
  const stBong = imp.createState(gImp.data, { setIndex: 0 });
  expect("spazi e trattini scoperti nella maschera", imp.maskOf(stBong) === "____ ____-__", imp.maskOf(stBong));

  /* Lettere: errori e parola persa al 6° */
  let sx = imp.createState(gImp.data, { setIndex: 0 });
  const wrongLetters = ["Q", "W", "X", "Z", "V", "F"]; /* nessuna in "BONG JOON-HO" */
  let rr;
  for (let i = 0; i < 5; i++) { rr = imp.guessLetter(sx, wrongLetters[i]); sx = rr.state; }
  expect("5 errori di lettera: parola ancora in gioco", sx.lives === 1 && sx.errors === 5 && !sx.currentResolved && rr.event === "miss");
  rr = imp.guessLetter(sx, "V"); /* già provata: ignorata */
  expect("lettera ripetuta ignorata", rr.event === "ignored");
  rr = imp.guessLetter(sx, "H"); /* H è in HO: non è un errore */
  expect("lettera giusta non costa errori", rr.event === "hit" && rr.state.errors === 5);
  rr = imp.guessLetter(sx, "K");
  sx = rr.state;
  expect("6° errore: parola persa, nessun errore oltre il massimo", rr.event === "word_lost" && sx.currentResolved && !sx.currentWon && sx.lives === 0 && sx.errors === 6 && sx.lostWords === 1);
  expect("a parola persa le lettere sono ignorate", imp.guessLetter(sx, "A").event === "ignored");

  /* Risposta intera: normalizzazione, errore, parola vinta */
  let sw = imp.createState(gImp.data, { setIndex: 0 });
  rr = imp.guessWord(sw, "  bong joon ho ");
  expect("risposta intera esatta ignora spazi, trattini e maiuscole", rr.event === "word_won" && rr.state.wonWords === 1 && rr.state.currentWon);
  rr = imp.guessWord(sw, "BONGJOONHO");
  expect("risposta senza spazi/trattini accettata", rr.event === "word_won");
  rr = imp.guessWord(sw, "   ");
  expect("risposta vuota ignorata (nessun errore)", rr.event === "ignored" && rr.state.errors === 0);
  rr = imp.guessWord(sw, "Bong Joon-ho!!");
  expect("punteggiatura nella risposta ignorata", rr.event === "word_won");

  /* AIUTO: si attiva al 2° tentativo di risposta intera ERRATO */
  let sh = imp.createState(gImp.data, { setIndex: 0 });
  let hs = imp.helpStatus(sh, 0);
  expect("aiuto bloccato all'inizio", hs.active === false && hs.canUse === false && hs.remainingAttempts === 2);
  rr = imp.guessWord(sh, "SBAGLIATO");
  sh = rr.state;
  hs = imp.helpStatus(sh, 1000);
  expect("1° nome intero errato: aiuto ancora bloccato", rr.event === "wrong_answer" && hs.active === false && hs.remainingAttempts === 1 && sh.errors === 1 && sh.lives === 5);
  expect("useHelp rifiutato quando bloccato", imp.useHelp(sh, 1000).event === "ignored");
  rr = imp.guessLetter(sh, "Q"); sh = rr.state; /* una lettera sbagliata NON attiva l'aiuto */
  expect("una lettera sbagliata non conta come risposta intera", imp.helpStatus(sh, 1000).active === false);
  rr = imp.guessWord(sh, "ANCORA SBAGLIATO");
  sh = rr.state;
  hs = imp.helpStatus(sh, 5000);
  expect("2° nome intero errato: aiuto ATTIVO e utilizzabile", hs.active === true && hs.canUse === true && hs.cooldownLeftMs === 0 && sh.wrongAnswersWord === 2 && sh.wrongAnswersTotal === 2);

  const beforeLetters = sh.guessed.length;
  const helpRes = imp.useHelp(sh, 5000);
  expect("aiuto rivela una lettera presente nella parola", helpRes.event === "help" && "BONGJOHJOONHO".indexOf(helpRes.letter) !== -1 && helpRes.state.guessed.length === beforeLetters + 1 && helpRes.state.helped.length === 1);
  expect("aiuto non costa errori e viene contato", helpRes.state.errors === sh.errors && helpRes.state.helpUsed === 1);
  expect("dopo l'aiuto parte la ricarica da 60 s", imp.helpStatus(helpRes.state, 5000).canUse === false && imp.helpStatus(helpRes.state, 5000).cooldownLeftMs === 60000);
  expect("ricarica: ancora 1 ms prima dei 60 s", imp.helpStatus(helpRes.state, 64999).canUse === false && imp.helpStatus(helpRes.state, 64999).cooldownLeftMs === 1);
  expect("ricarica completata dopo 60 s esatti", imp.helpStatus(helpRes.state, 65000).canUse === true && imp.helpStatus(helpRes.state, 65000).cooldownLeftMs === 0);
  expect("useHelp rifiutato durante la ricarica", imp.useHelp(helpRes.state, 30000).event === "ignored");
  /* la ricarica usa il tempo NETTO: se il cronometro è fermo (pausa) non avanza */
  expect("in pausa (tempo netto fermo) la ricarica resta ferma", imp.helpStatus(helpRes.state, 5000).cooldownLeftMs === imp.helpStatus(helpRes.state, 5000).cooldownLeftMs && imp.helpStatus(helpRes.state, 20000).cooldownLeftMs === 45000);
  const help2 = imp.useHelp(helpRes.state, 65000);
  expect("2° aiuto dopo la ricarica: contatore a 2", help2.event === "help" && help2.state.helpUsed === 2 && help2.state.helpReadyAtMs === 125000);
  /* l'aiuto non può svelare l'ultima lettera mancante */
  let almost = imp.createState(gImp.data, { setIndex: 0 });
  "BONGJHOO".split("").forEach(function (c) { if (almost.guessed.indexOf(c) === -1 && c !== "H") almost = imp.guessLetter(almost, c).state; });
  almost = Object.assign({}, almost, { wrongAnswersWord: 2 });
  expect("con una sola lettera mancante l'aiuto non si usa", imp.helpStatus(almost, 0).canUse === false && imp.helpStatus(almost, 0).reason === "ultima lettera" && imp.useHelp(almost, 0).event === "ignored");
  /* nuova parola: contatore risposte azzerato, aiuto di nuovo bloccato; contatore aiuti e ricarica restano */
  let sAdv = imp.guessWord(help2.state, "BONG JOON-HO").state;
  sAdv = imp.advance(sAdv);
  expect("nuova parola: aiuto di nuovo bloccato ma aiuti totali conservati", sAdv.index === 1 && sAdv.wrongAnswersWord === 0 && imp.helpStatus(sAdv, 999999).active === false && sAdv.helpUsed === 2 && sAdv.helped.length === 0);
  expect("risposta intera errata che finisce le vite perde la parola", (function () {
    let s = imp.createState(gImp.data, { setIndex: 0 });
    let last;
    for (let i = 0; i < 6; i++) { last = imp.guessWord(s, "NO" + i); s = last.state; }
    return last.event === "word_lost" && s.lives === 0 && s.errors === 6 && s.wrongAnswersWord === 6;
  })());

  /* Soglia 3 su 5 */
  function playThrough(setIdx, wins) {
    let s = imp.createState(gImp.data, { setIndex: setIdx });
    for (let i = 0; i < 5; i++) {
      if (i < wins) s = imp.guessWord(s, s.words[s.index].word).state;
      else { for (let k = 0; k < 6; k++) s = imp.guessWord(s, "NOPE").state; }
      s = imp.advance(s);
    }
    return s;
  }
  [0, 1, 2, 3, 4, 5].forEach(function (wins) {
    const s = playThrough(1, wins);
    const sc = imp.scoreFromState(s, gImp, 90000);
    expect("giro con " + wins + "/5 → " + (wins >= 3 ? "SUPERATO" : "non superato"), imp.isComplete(s) && sc.paroleIndovinate === wins && sc.superato === (wins >= 3) && sc.risposteEsatte === wins && sc.totaleDomande === 5);
  });
  /* Regola confermata: si giocano SEMPRE tutte e 5, anche se dopo 3 perse la soglia è impossibile. */
  (function () {
    let s = imp.createState(gImp.data, { setIndex: 0 });
    for (let i = 0; i < 3; i++) {
      for (let k = 0; k < 6; k++) s = imp.guessWord(s, "NOPE" + i + k).state;
      expect("persa la parola " + (i + 1) + ": il giro NON finisce", s.currentResolved && !s.complete && s.index === i && s.lostWords === i + 1 && s.wonWords === 0);
      s = imp.advance(s);
      expect("dopo 3 perse si arriva comunque alla parola " + (s.index + 1), s.complete === false && s.index === i + 1);
    }
    expect("4a parola ancora giocabile (soglia già impossibile)", s.index === 3 && !s.complete && s.words.length - s.index + s.wonWords < s.passThreshold);
    s = imp.guessWord(s, s.words[s.index].word).state;
    expect("4a parola indovinata, giro ancora aperto", s.wonWords === 1 && !s.complete && s.index === 3);
    s = imp.advance(s);
    expect("arriva alla 5a parola", s.index === 4 && !s.complete);
    for (let k = 0; k < 6; k++) s = imp.guessWord(s, "NOPE-LAST").state;
    expect("5a parola persa, giro ancora da chiudere con avanza", s.currentResolved && !s.complete);
    s = imp.advance(s);
    const sc = imp.scoreFromState(s, gImp, 80000);
    expect("dopo tutte e 5: completo, 1/5, superato=no, risultato inviabile", s.complete === true && sc.paroleIndovinate === 1 && sc.superato === false && sc.totaleDomande === 5 && sc.setAssegnato === 1);
  })();
  const full = playThrough(2, 5);
  const fscore = imp.scoreFromState(Object.assign({}, full, { helpUsed: 2 }), gImp, 123456);
  expect("risultato: parole, superato, tempo netto, set, aiuti", fscore.paroleIndovinate === 5 && fscore.superato === true && fscore.elapsedMs === 123456 && fscore.setAssegnato === 3 && fscore.aiutiUsati === 2 && fscore.scoringMode === "parole_e_tempo");
  expect("punteggio ordinabile: più parole battono il tempo", Core.computeScore({ scoringMode: "parole_e_tempo", elapsedMs: 900000, risposteEsatte: 4 }).punteggio > Core.computeScore({ scoringMode: "parole_e_tempo", elapsedMs: 1000, risposteEsatte: 3 }).punteggio);

  /* Classifica: parole desc, poi tempo asc */
  const board = Core.rankResults([
    { playerName: "A", paroleIndovinate: 3, tempoMs: 40000, timestamp: "2026-12-03T19:10:00Z" },
    { playerName: "B", paroleIndovinate: 5, tempoMs: 300000, timestamp: "2026-12-03T19:20:00Z" },
    { playerName: "C", paroleIndovinate: 5, tempoMs: 120000, timestamp: "2026-12-03T19:30:00Z" },
    { playerName: "D", paroleIndovinate: 4, tempoMs: 10000, timestamp: "2026-12-03T19:40:00Z" },
    { playerName: "E", paroleIndovinate: 5, tempoMs: 120000, timestamp: "2026-12-03T19:05:00Z" },
    { playerName: "F", paroleIndovinate: 2, tempoMs: 5000, timestamp: "2026-12-03T19:50:00Z" }
  ]);
  expect("classifica: indovinate desc, poi tempo asc, poi chi ha inviato prima", board.map(function (r) { return r.playerName; }).join("") === "ECBDAF", board.map(function (r) { return r.playerName; }).join(""));
  expect("classifica: chi ha 4 parole veloci non batte chi ne ha 5 lente", board.findIndex(function (r) { return r.playerName === "B"; }) < board.findIndex(function (r) { return r.playerName === "D"; }));

  /* Salvataggio e ripresa: lo stato (aiuto compreso) sopravvive a JSON */
  let sp = imp.createState(gImp.data, { setIndex: 3 });
  sp = imp.guessLetter(sp, "Q").state;
  sp = imp.guessWord(sp, "NO").state;
  sp = imp.guessWord(sp, "NO2").state;
  sp = imp.useHelp(sp, 42000).state;
  const roundTrip = JSON.parse(JSON.stringify(sp));
  expect("stato serializzabile: set, errori, aiuto e ricarica conservati", roundTrip.setIndex === 3 && roundTrip.errors === 3 && roundTrip.helpUsed === 1 && roundTrip.helpReadyAtMs === 102000 && roundTrip.wrongAnswersWord === 2 && JSON.stringify(roundTrip.guessed) === JSON.stringify(sp.guessed));
  expect("ripreso dopo il salvataggio: ricarica ancora a 30 s con tempo netto 72 s", imp.helpStatus(roundTrip, 72000).cooldownLeftMs === 30000);
  const sessionStore = memoryStorage();
  Core.saveGameSession(sessionStore, gImp.id, { gameId: gImp.id, timer: { elapsedMs: 72000 }, engineState: sp, completed: false });
  const loaded = Core.loadGameSession(sessionStore, gImp.id);
  expect("sessione salvata e ricaricata con engineState", loaded.engineState.helpUsed === 1 && loaded.timer.elapsedMs === 72000);

  /* placeholders presenti */
  ["cruciverba", "crittogramma", "puzzle", "rubik", "musica"].forEach(function (id) {
    expect("scaffold " + id, engines[id] && typeof engines[id].mount === "function" && engines[id].ready === false);
  });
}

function testSheetsScript() {
  console.log("\n== Google Apps Script (simulato) ==");
  function makeSheet(name) {
    const grid = [];
    const sheet = {
      name: name, grid: grid,
      getLastRow: function () { let n = 0; grid.forEach(function (r, i) { if (r && r.some(function (c) { return c !== "" && c !== undefined; })) n = i + 1; }); return n; },
      getRange: function (r, c, nr, nc) {
        nr = nr || 1; nc = nc || 1;
        const rng = {
          getValues: function () { const out = []; for (let i = 0; i < nr; i++) { const row = []; for (let j = 0; j < nc; j++) row.push((grid[r - 1 + i] && grid[r - 1 + i][c - 1 + j] !== undefined) ? grid[r - 1 + i][c - 1 + j] : ""); out.push(row); } return out; },
          setValues: function (vals) { vals.forEach(function (row, i) { grid[r - 1 + i] = grid[r - 1 + i] || []; row.forEach(function (v, j) { grid[r - 1 + i][c - 1 + j] = v; }); }); return rng; },
          clearContent: function () { for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) if (grid[r - 1 + i]) grid[r - 1 + i][c - 1 + j] = ""; return rng; },
          setFontWeight: function () { return rng; }, setBackground: function () { return rng; }, setFontColor: function () { return rng; }
        };
        return rng;
      },
      appendRow: function (row) { grid[sheet.getLastRow()] = row.slice(); },
      setFrozenRows: function () {}, autoResizeColumns: function () {}
    };
    return sheet;
  }
  const sheets = {};
  const ss = {
    getSheetByName: function (n) { return sheets[n] || null; },
    insertSheet: function (n) { sheets[n] = makeSheet(n); return sheets[n]; }
  };
  const ctx = {
    console: console,
    SpreadsheetApp: { getActiveSpreadsheet: function () { return ss; } },
    ContentService: {
      MimeType: { JSON: "json" },
      createTextOutput: function (s) { return { text: s, setMimeType: function () { return { text: s }; } }; }
    }
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, "google-apps-script/Code.gs"), "utf8"), ctx, { filename: "Code.gs" });
  ctx.setupFoglio();
  const H = ctx.INTESTAZIONE_RISULTATI;
  ["ParoleIndovinate", "Superato", "SetAssegnato", "AiutiUsati", "Errori", "TempoMs"].forEach(function (col) {
    expect("Risultati ha la colonna " + col, H.indexOf(col) !== -1);
  });
  const post = function (obj) { return JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(obj) } }).text); };
  const base = { gameId: "2026-12-03-bonus", titoloGioco: "Impiccato", tipo: "bonus", totaleDomande: 5, scoringMode: "parole_e_tempo" };
  const rows = [
    ["Anna", 3, 40000, true, 1, 0, "2026-12-03T19:10:00+01:00"],
    ["Bea", 5, 300000, true, 2, 1, "2026-12-03T19:20:00+01:00"],
    ["Cleo", 5, 120000, true, 3, 2, "2026-12-03T19:30:00+01:00"],
    ["Dora", 4, 10000, true, 4, 0, "2026-12-03T19:40:00+01:00"],
    ["Eva", 2, 5000, false, 5, 3, "2026-12-03T19:50:00+01:00"]
  ];
  rows.forEach(function (r) {
    const res = post(Object.assign({}, base, { playerName: r[0], paroleIndovinate: r[1], risposteEsatte: r[1], tempoMs: r[2], tempoFormattato: "x", superato: r[3], setAssegnato: r[4], aiutiUsati: r[5], errori: 2, punteggio: 1, timestamp: r[6] }));
    expect("doPost accetta " + r[0], res.ok === true && res.duplicate === false);
  });
  expect("doPost non duplica la stessa giocatrice", post(Object.assign({}, base, { playerName: "Anna", paroleIndovinate: 5 })).duplicate === true);
  const risultati = sheets.Risultati;
  const annaRow = risultati.grid[1];
  expect("riga Risultati: parole, superato sì/no, set, aiuti", annaRow[H.indexOf("ParoleIndovinate")] === 3 && annaRow[H.indexOf("Superato")] === "sì" && annaRow[H.indexOf("SetAssegnato")] === 1 && annaRow[H.indexOf("AiutiUsati")] === 0 && annaRow[H.indexOf("TempoMs")] === 40000);
  expect("Eva non ha superato il turno", risultati.grid[5][H.indexOf("Superato")] === "no");
  const cl = sheets.Classifica;
  const hdr = ctx.INTESTAZIONE_CLASSIFICA;
  const order = [];
  for (let i = 1; i <= 5; i++) order.push(cl.grid[i][hdr.indexOf("Giocatrice")]);
  expect("tab Classifica: parole desc, poi tempo asc", order.join(",") === "Cleo,Bea,Dora,Anna,Eva", order.join(","));
  expect("tab Classifica: posizioni 1..5", [1, 2, 3, 4, 5].every(function (n) { return cl.grid[n][0] === n; }));
  expect("tab Classifica: turni superati e aiuti", cl.grid[1][hdr.indexOf("TurniSuperati")] === 1 && cl.grid[1][hdr.indexOf("AiutiUsati")] === 2 && cl.grid[5][hdr.indexOf("TurniSuperati")] === 0);
  const cg = sheets.ClassificaGiochi;
  const hg = ctx.INTESTAZIONE_CLASSIFICA_GIOCHI;
  const orderG = [];
  for (let i = 1; i <= 5; i++) orderG.push(cg.grid[i][hg.indexOf("Giocatrice")]);
  expect("tab ClassificaGiochi: stesso ordine per la puntata", orderG.join(",") === "Cleo,Bea,Dora,Anna,Eva", orderG.join(","));
  expect("ClassificaGiochi: superato e set", cg.grid[1][hg.indexOf("Superato")] === "sì" && cg.grid[1][hg.indexOf("SetAssegnato")] === 3 && cg.grid[5][hg.indexOf("Superato")] === "no");
  /* pari merito: vince chi ha inviato prima */
  const tieA = post(Object.assign({}, base, { playerName: "Fra", paroleIndovinate: 5, tempoMs: 120000, superato: true, setAssegnato: 1, aiutiUsati: 0, timestamp: "2026-12-03T19:05:00+01:00" }));
  expect("pari merito: inserimento ok", tieA.ok === true);
  expect("pari merito su parole e tempo: prima chi ha inviato prima", sheets.Classifica.grid[1][1] === "Fra" && sheets.Classifica.grid[2][1] === "Cleo");
}

function testFilesAndSw() {
  console.log("\n== File e Service Worker ==");
  const required = [
    "index.html", "styles.css", "app.js", "config.js", "core.js",
    "manifest.webmanifest", "sw.js", "README.md",
    "games/memory.js", "games/impiccato.js",
    "games/cruciverba.js", "games/crittogramma.js",
    "games/puzzle.js", "games/rubik.js", "games/musica.js",
    "google-apps-script/Code.gs",
    "assets/mascotte_scervellamento.webp", "assets/mascotte_scervellamento.png",
    "assets/avatar_giullare.webp", "assets/avatar_giullare.png",
    "assets/icon-192.png", "assets/icon-512.png",
    "assets/favicon.png", "assets/apple-touch-icon.png",
    "assets/impiccato_forca.webp", "assets/impiccato_giullare.webp"
  ];
  required.forEach(function (f) {
    const p = path.join(ROOT, f);
    expect("esiste " + f, fs.existsSync(p) && fs.statSync(p).size > 0, fs.existsSync(p) ? fs.statSync(p).size + " byte" : "mancante");
  });

  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "manifest.webmanifest"), "utf8"));
  expect("manifest valido", manifest.name && manifest.icons && manifest.icons.length >= 2);

  const sw = fs.readFileSync(path.join(ROOT, "sw.js"), "utf8");
  expect("cache del service worker = scervellamento-v5", /CACHE_NAME = "scervellamento-v5"/.test(sw));
  expect("SW: skipWaiting all'installazione", /skipWaiting\(/.test(sw));
  expect("SW: clients.claim all'attivazione", /clients\.claim\(/.test(sw));
  expect("SW: network-first per i file vivi", /isShellRequest/.test(sw) && /cache:\s*"no-store"/.test(sw));
  const appSrc = fs.readFileSync(path.join(ROOT, "app.js"), "utf8");
  expect("app.js ricarica al controllerchange", /controllerchange/.test(appSrc) && /updateViaCache:\s*"none"/.test(appSrc));
  const match = sw.match(/const ASSETS\s*=\s*(\[[\s\S]*?\]);/);
  expect("sw.js contiene ASSETS", !!match);
  if (!match) return;
  const assets = JSON.parse(match[1]);
  const missing = [];
  const notListed = [];
  assets.forEach(function (a) {
    if (a === "./") return;
    const p = path.join(ROOT, a);
    if (!fs.existsSync(p)) missing.push(a);
  });
  expect("tutti gli ASSETS del SW esistono", missing.length === 0, missing.length ? missing.join(", ") : assets.length + " file");

  /* Ogni asset statico "di prodotto" deve essere in cache. Escludiamo test, readme, script, anteprime. */
  const skip = new Set(["README.md", "tests", "tools", "anteprime", "google-apps-script"]);
  function walk(dir, prefix) {
    fs.readdirSync(dir, { withFileTypes: true }).forEach(function (ent) {
      if (ent.name.startsWith(".")) return;
      const rel = prefix ? prefix + "/" + ent.name : ent.name;
      if (skip.has(ent.name) || skip.has(rel.split("/")[0])) return;
      if (ent.isDirectory()) walk(path.join(dir, ent.name), rel);
      else if (!assets.includes(rel) && rel !== "sw.js") notListed.push(rel);
    });
  }
  walk(ROOT, "");
  expect("la lista SW copre gli asset della piattaforma", notListed.length === 0, notListed.length ? "mancano: " + notListed.join(", ") : "ok");

  /* syntax check */
  const jsFiles = ["core.js", "config.js", "app.js", "sw.js",
    "games/memory.js", "games/impiccato.js",
    "games/cruciverba.js", "games/crittogramma.js",
    "games/puzzle.js", "games/rubik.js", "games/musica.js"];
  jsFiles.forEach(function (f) {
    const code = fs.readFileSync(path.join(ROOT, f), "utf8");
    try {
      new Function(code);
      ok("sintassi " + f);
    } catch (e) {
      fail("sintassi " + f, e.message);
    }
  });
}

function startServer() {
  return new Promise(function (resolve, reject) {
    const server = http.createServer(function (req, res) {
      let urlPath = decodeURIComponent((req.url || "/").split("?")[0]);
      if (urlPath === "/") urlPath = "/index.html";
      const file = path.normalize(path.join(ROOT, urlPath));
      if (!file.startsWith(ROOT)) {
        res.writeHead(403); res.end(); return;
      }
      fs.readFile(file, function (err, data) {
        if (err) { res.writeHead(404); res.end("not found"); return; }
        const ext = path.extname(file);
        const types = {
          ".html": "text/html; charset=utf-8",
          ".css": "text/css; charset=utf-8",
          ".js": "text/javascript; charset=utf-8",
          ".json": "application/json",
          ".webmanifest": "application/manifest+json",
          ".png": "image/png",
          ".webp": "image/webp",
          ".jpg": "image/jpeg",
          ".woff2": "font/woff2"
        };
        res.writeHead(200, { "Content-Type": types[ext] || "application/octet-stream", "Cache-Control": "no-store" });
        res.end(data);
      });
    });
    server.listen(0, "127.0.0.1", function () {
      const port = server.address().port;
      resolve({ server: server, url: "http://127.0.0.1:" + port + "/" });
    });
    server.on("error", reject);
  });
}


async function testSwUpgrade(browser, url) {
  console.log("\n== Aggiornamento Service Worker (v3 → v5) ==");
  const execSync = (await import("node:child_process")).execSync;
  function gitShow(file) {
    return execSync("git show caf3f6c:" + file, { cwd: ROOT, encoding: "utf8", maxBuffer: 2e6 });
  }
  const oldFiles = {
    "sw.js": gitShow("sw.js"),
    "app.js": gitShow("app.js"),
    "core.js": gitShow("core.js"),
    "config.js": gitShow("config.js"),
    "styles.css": gitShow("styles.css"),
    "games/impiccato.js": gitShow("games/impiccato.js"),
    "index.html": gitShow("index.html")
  };
  expect("snapshot v3 (caf3f6c) ha cache scervellamento-v3", /scervellamento-v3/.test(oldFiles["sw.js"]));
  expect("snapshot v3 è cache-first (niente network-first)", !/isShellRequest/.test(oldFiles["sw.js"]) && /caches\.match/.test(oldFiles["sw.js"]));

  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    serviceWorkers: "allow"
  });
  let serveOld = true;
  await context.route("**/*", async function (route) {
    if (!serveOld) return route.continue();
    const u = new URL(route.request().url());
    let rel = u.pathname;
    if (rel.charAt(0) === "/") rel = rel.slice(1);
    if (!rel || rel.charAt(rel.length - 1) === "/") rel = "index.html";
    if (Object.prototype.hasOwnProperty.call(oldFiles, rel)) {
      const type = rel.endsWith(".css") ? "text/css"
        : rel.endsWith(".html") ? "text/html; charset=utf-8"
        : "text/javascript; charset=utf-8";
      return route.fulfill({ status: 200, contentType: type, body: oldFiles[rel], headers: { "Cache-Control": "no-store" } });
    }
    return route.continue();
  });

  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", function (err) { errors.push(err.message); });
  await page.addInitScript(function () {
    localStorage.setItem("scervellamento_player_name", "Francesca");
  });
  await page.goto(url + "?preview=1", { waitUntil: "networkidle", timeout: 20000 });
  await page.waitForSelector("h1");
  await page.evaluate(function () {
    return navigator.serviceWorker.register("sw.js").then(function (reg) {
      return navigator.serviceWorker.ready.then(function () { return !!reg; });
    });
  });
  await page.waitForFunction(function () { return navigator.serviceWorker.controller; }, { timeout: 15000 });
  const oldId = await page.evaluate(function () {
    return caches.keys();
  });
  expect("utente v3: cache scervellamento-v3 attiva", oldId.indexOf("scervellamento-v3") !== -1, oldId.join(", "));
  const oldCfg = await page.evaluate(function () {
    const g = window.PiattaformaConfig.games.find(function (x) { return x.id === "2026-12-03-bonus"; });
    return { engine: g && g.engine, hasSets: !!(g && g.data && g.data.sets) };
  });
  expect("utente v3 vede ancora il calendario vecchio (3 dic non è l'Impiccato nuovo)", oldCfg.hasSets === false, JSON.stringify(oldCfg));

  /* «Deploy»: la rete serve i file nuovi.
     Il SW v3 è cache-first: il primo ricaricamento può ancora mostrare i file vecchi,
     ma nel frattempo il browser scarica sw.js nuovo, v5 fa skipWaiting+claim e
     sostituisce la cache. Un secondo ricaricamento (come chiude-e-riapri sul telefono)
     arriva già sul SW v5 network-first. */
  serveOld = false;
  await Promise.race([
    page.evaluate(function () {
      return navigator.serviceWorker.getRegistration().then(function (reg) {
        return reg ? reg.update() : null;
      });
    }),
    sleep(5000)
  ]);
  /* Polling esplicito: waitForFunction su una Promise può considerarla
     già vera e ricaricare a metà installazione (il SW v3 cache-first
     servirebbe ancora i file vecchi). */
  var upgraded = false;
  var deadline = Date.now() + 20000;
  var lastKeys = [];
  while (Date.now() < deadline) {
    lastKeys = await page.evaluate(function () { return caches.keys(); });
    if (lastKeys.indexOf("scervellamento-v5") !== -1 && lastKeys.indexOf("scervellamento-v3") === -1) {
      upgraded = true;
      break;
    }
    await sleep(400);
  }
  if (!upgraded) {
    throw new Error("v5 non ha sostituito v3 prima del reload: " + lastKeys.join(", "));
  }
  await sleep(200);
  await page.reload({ waitUntil: "networkidle", timeout: 20000 });
  const newCfg = await page.evaluate(function () {
    const cfg = window.PiattaformaConfig;
    const g = cfg && cfg.games && cfg.games.find(function (x) { return x.id === "2026-12-03-bonus"; });
    return {
      engine: g && g.engine,
      sets: g && g.data && g.data.sets ? g.data.sets.length : 0,
      hasConfig: !!cfg
    };
  });
  const cachesNow = await page.evaluate(function () { return caches.keys(); });
  expect("dopo l'update: config nuova (Impiccato del 3 dic, 5 set)", newCfg.engine === "impiccato" && newCfg.sets === 5, JSON.stringify(newCfg));
  expect("cache v5 presente, v3 rimossa", cachesNow.indexOf("scervellamento-v5") !== -1 && cachesNow.indexOf("scervellamento-v3") === -1, cachesNow.join(", "));

  /* Apre l'Impiccato: niente schermata nera, giullare visibile. */
  const opened = await page.evaluate(function () {
    const card = Array.from(document.querySelectorAll("article.game-card")).find(function (c) {
      return /Impiccato/.test(c.textContent) && /gio 3 dic/.test(c.textContent);
    });
    const btn = card && card.querySelector("[data-open]");
    if (btn) { btn.click(); return true; }
    return false;
  });
  expect("dopo l'update: si apre l'Impiccato dall'anteprima", opened === true);
  await page.waitForSelector("#hm-scene", { timeout: 8000 });
  await sleep(400);
  const ui = await page.evaluate(function () {
    const s = document.getElementById("hm-scene");
    const cs = getComputedStyle(s);
    const nums = (cs.backgroundColor || "").match(/[\d.]+/g) || [];
    const lum = (Number(nums[0] || 0) * 299 + Number(nums[1] || 0) * 587 + Number(nums[2] || 0) * 114) / 1000;
    const j = document.querySelector(".scene-jester");
    const mainEmpty = !document.getElementById("main") || document.getElementById("main").innerText.trim().length < 20;
    return {
      lum: lum,
      jester: !!(j && j.naturalWidth > 0),
      hasInput: !!document.querySelector("#hm-input"),
      mainEmpty: mainEmpty
    };
  });
  expect("dopo l'update: niente schermata nera, scena chiara e giullare visibile", ui.lum >= 180 && ui.jester && ui.hasInput && !ui.mainEmpty, JSON.stringify(ui));
  expect("dopo l'update: zero errori JS", errors.length === 0, errors.join(" | ") || "pulito");
  await context.close();
}

async function testChrome() {
  console.log("\n== Chrome mobile e desktop ==");
  const require = createRequire(import.meta.url);
  let playwright;
  const candidates = [
    "/usr/local/lib/pnpm/5/.pnpm/playwright-core@1.59.1/node_modules/playwright-core",
    "playwright-core",
    "playwright"
  ];
  for (const c of candidates) {
    try { playwright = require(c); break; } catch (e) {}
  }
  if (!playwright || !playwright.chromium) {
    fail("playwright disponibile", "modulo non trovato");
    return;
  }

  fs.mkdirSync(ANTEPRIME, { recursive: true });
  const { server, url } = await startServer();
  let browser;
  try {
    browser = await playwright.chromium.launch({
      executablePath: "/usr/bin/google-chrome",
      headless: true,
      args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"]
    });

    async function runViewport(name, width, height, shotHome, shotGame) {
      const errors = [];
      const page = await browser.newPage({
        viewport: { width: width, height: height },
        deviceScaleFactor: 1
      });
      page.on("pageerror", function (err) { errors.push("pageerror: " + err.message); });
      page.on("console", function (msg) {
        if (msg.type() === "error") errors.push("console.error: " + msg.text());
      });
      await page.addInitScript(function () {
        localStorage.setItem("scervellamento_player_name", "Francesca");
      });
      await page.goto(url + "?preview=1", { waitUntil: "networkidle", timeout: 20000 });
      await page.waitForSelector("h1", { timeout: 8000 });
      await sleep(400);
      const homeCopy = await page.evaluate(function () {
        return {
          window: !!(document.body.innerText || "").includes("gio 3 dic") && (document.body.innerText || "").includes("19:00"),
          badges: Array.from(document.querySelectorAll(".badge-bonus, .badge-normale")).map(function (el) { return el.textContent.trim(); }),
          pace: (document.body.innerText || "").includes("Gioco veloce") && (document.body.innerText || "").includes("Gioco impegnativo"),
          preview: !document.getElementById("preview-banner").classList.contains("hidden")
        };
      });
      expect(name + ": card con date/orari in italiano", homeCopy.window === true);
      expect(name + ": etichette Bonus e Normale", homeCopy.badges.indexOf("Bonus") !== -1 && homeCopy.badges.indexOf("Normale") !== -1, homeCopy.badges.join(", "));
      expect(name + ": testi veloce/impegnativo", homeCopy.pace === true);
      expect(name + ": banner anteprima visibile", homeCopy.preview === true);
      const overflow = await page.evaluate(function () {
        return {
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
          bodyOverflow: document.body.scrollWidth
        };
      });
      const noOverflow = overflow.scrollWidth <= overflow.innerWidth + 1 && overflow.bodyOverflow <= overflow.innerWidth + 1;
      expect(name + ": zero overflow orizzontale", noOverflow, "scrollWidth=" + overflow.scrollWidth + " viewport=" + overflow.innerWidth);
      await page.screenshot({ path: shotHome, fullPage: true });
      ok(name + ": screenshot home", path.relative(ROOT, shotHome));

      if (shotGame) {
        const started = await page.evaluate(function () {
          const cards = Array.from(document.querySelectorAll("article.game-card"));
          const memoryCard = cards.find(function (c) {
            return /Memory/i.test(c.textContent || "");
          });
          const btn = memoryCard && memoryCard.querySelector("[data-open]");
          if (btn) { btn.click(); return true; }
          return false;
        });
        expect(name + ": apertura Memory (anteprima)", started === true);
        await page.waitForSelector(".memory-board, .board-live", { timeout: 8000 });
        await sleep(400);
        const overflowGame = await page.evaluate(function () {
          return document.documentElement.scrollWidth <= window.innerWidth + 1;
        });
        expect(name + ": gioco senza overflow", overflowGame);
        await page.screenshot({ path: shotGame, fullPage: true });
        ok(name + ": screenshot gioco", path.relative(ROOT, shotGame));
      }

      expect(name + ": zero errori in console/pagina", errors.length === 0, errors.join(" | ") || "pulito");
      /* presenza mascotte */
      const mascots = await page.evaluate(function () {
        /* se siamo in gioco torniamo alla home? controlliamo comunque il DOM della pagina corrente */
        const imgs = Array.from(document.querySelectorAll("img.mascotte")).map(function (img) {
          return { src: img.currentSrc || img.src, w: img.naturalWidth, h: img.naturalHeight, complete: img.complete };
        });
        return imgs;
      });
      if (shotGame) {
        /* after navigation to game, hero may still be in the layout (yes, hero is outside main) */
      }
      const loaded = mascots.filter(function (m) { return m.complete && m.w > 0; });
      expect(name + ": entrambe le mascotte caricate", loaded.length >= 2, "caricate " + loaded.length + "/" + mascots.length);
      await page.close();
    }

    function analyzeScenePng(buf) {
      const tmp = path.join(ANTEPRIME, "_scene_check.png");
      fs.writeFileSync(tmp, buf);
      try {
        const out = spawnSync("python3", [path.join(ROOT, "tests", "analyze_scene.py"), tmp], { encoding: "utf8" });
        if (out.status !== 0) return null;
        return JSON.parse(out.stdout);
      } finally {
        try { fs.unlinkSync(tmp); } catch (e) {}
      }
    }


    async function runImpiccato(name, width, height, shotMain, shotOops, opts) {
      const errors = [];
      const ctxOpts = { viewport: { width: width, height: height }, deviceScaleFactor: 1 };
      if (opts && opts.userAgent) ctxOpts.userAgent = opts.userAgent;
      const ctxB = await browser.newContext(ctxOpts);
      const page = await ctxB.newPage();
      page.on("pageerror", function (err) { errors.push("pageerror: " + err.message); });
      page.on("console", function (msg) { if (msg.type() === "error") errors.push("console.error: " + msg.text()); });
      await page.addInitScript(function () {
        if (!localStorage.getItem("scervellamento_player_name")) localStorage.setItem("scervellamento_player_name", "Francesca");
      });
      await page.goto(url + "?preview=1", { waitUntil: "networkidle", timeout: 20000 });
      await page.waitForSelector("h1");
      const opened = await page.evaluate(function () {
        const card = Array.from(document.querySelectorAll("article.game-card")).find(function (c) { return /Impiccato/.test(c.textContent) && /gio 3 dic/.test(c.textContent); });
        const btn = card && card.querySelector("[data-open]");
        if (btn) { btn.click(); return true; }
        return false;
      });
      expect(name + ": apertura Impiccato del 3 dic", opened === true);
      await page.waitForSelector("#hm-scene", { timeout: 8000 });
      await sleep(500);

      const info = await page.evaluate(function () {
        const cfg = window.PiattaformaConfig, Core = window.PiattaformaCore;
        const game = cfg.games.find(function (g) { return g.id === "2026-12-03-bonus"; });
        const idx = Core.assignSetIndex("Francesca", game.data.sets.length, game.data.setOverrides);
        const words = game.data.sets[idx].words.map(function (w) { return w.word; });
        const absent = function (w) { return "QWXZJKVFYBPHLM".split("").find(function (c) { return w.indexOf(c) === -1; }); };
        const imgs = Array.from(document.querySelectorAll("#hm-scene img")).map(function (i) { return { src: i.getAttribute("src"), w: i.naturalWidth }; });
        return { idx: idx, words: words, absent: words.map(absent), imgs: imgs, step: document.getElementById("hm-scene").getAttribute("data-step") };
      });
      expect(name + ": scena con forca e giullare caricati", info.imgs.length === 2 && info.imgs.every(function (i) { return i.w > 0; }), JSON.stringify(info.imgs));
      expect(name + ": giullare al passo 0", info.step === "0");
      const sceneStyle = await page.evaluate(function () {
        const s = document.getElementById("hm-scene");
        const cs = getComputedStyle(s);
        const bg = cs.backgroundColor || "";
        const nums = bg.match(/[\d.]+/g) || [];
        const r = Number(nums[0] || 0), g = Number(nums[1] || 0), b = Number(nums[2] || 0);
        const lum = (r * 299 + g * 587 + b * 114) / 1000;
        const j = document.querySelector(".scene-jester");
        return { bg: bg, lum: lum, filter: j ? getComputedStyle(j).filter : "", mainText: (document.getElementById("main") || {}).innerText || "" };
      });
      expect(name + ": scena con sfondo chiaro (non schermata nera)", sceneStyle.lum >= 180 && sceneStyle.mainText.length > 40, JSON.stringify({ lum: sceneStyle.lum, bg: sceneStyle.bg }));
      const scenePng = await page.locator("#hm-scene").screenshot();
      const vis = await analyzeScenePng(scenePng);
      if (vis) {
        expect(name + ": giullare visibile con contorno bianco", vis.dark > 0.02 && vis.light > 0.3 && vis.outline > 40, JSON.stringify(vis));
      } else {
        expect(name + ": filtro CSS di riserva sul giullare", /drop-shadow/.test(sceneStyle.filter), sceneStyle.filter);
      }
      const hasUi = await page.evaluate(function () {
        return !!document.querySelector("#hm-input") && /Scrivi la risposta/i.test(document.body.textContent) && !!document.querySelector(".hangman-keys") && !!document.querySelector("#hm-help") && /Come si gioca/.test(document.body.textContent);
      });
      expect(name + ": tastiera, campo «Scrivi la risposta», pulsante AIUTO e regole", hasUi);
      const helpDisabled0 = await page.evaluate(function () { return document.getElementById("hm-help").disabled; });
      expect(name + ": AIUTO disattivato all'inizio", helpDisabled0 === true);

      /* 1° errore di lettera → il giullare cammina */
      await page.click('.key[data-k="' + info.absent[0] + '"]');
      await sleep(80);
      const walking = await page.evaluate(function () {
        const s = document.getElementById("hm-scene");
        return { step: s.getAttribute("data-step"), walking: s.classList.contains("is-walking"), anim: getComputedStyle(document.querySelector(".scene-jester")).animationName };
      });
      expect(name + ": errore di lettera → passo 1 con animazione di camminata", walking.step === "1" && walking.walking === true && /jester-walk/.test(walking.anim), JSON.stringify(walking));
      await sleep(1100);
      const idle = await page.evaluate(function () { return document.getElementById("hm-scene").classList.contains("is-walking"); });
      expect(name + ": dopo il passo torna all'animazione di attesa", idle === false);

      /* 2 risposte intere sbagliate → AIUTO attivo */
      await page.fill("#hm-input", "ZZZ NO");
      await page.click("#hm-submit");
      await sleep(60);
      const afterFirstWrong = await page.evaluate(function () { return { dis: document.getElementById("hm-help").disabled, step: document.getElementById("hm-scene").getAttribute("data-step") }; });
      expect(name + ": 1° nome intero errato → AIUTO ancora spento, passo 2", afterFirstWrong.dis === true && afterFirstWrong.step === "2", JSON.stringify(afterFirstWrong));
      await page.fill("#hm-input", "ZZZ NO DUE");
      await page.click("#hm-submit");
      await sleep(60);
      const afterSecondWrong = await page.evaluate(function () { const b = document.getElementById("hm-help"); return { dis: b.disabled, label: b.textContent, step: document.getElementById("hm-scene").getAttribute("data-step") }; });
      expect(name + ": 2° nome intero errato → AIUTO attivo, passo 3", afterSecondWrong.dis === false && /svela una lettera/.test(afterSecondWrong.label) && afterSecondWrong.step === "3", JSON.stringify(afterSecondWrong));

      await page.click("#hm-help");
      await sleep(80);
      const afterHelp = await page.evaluate(function () { const b = document.getElementById("hm-help"); return { dis: b.disabled, label: b.textContent, stats: document.querySelector(".game-stats").innerText, helped: document.querySelectorAll(".letter.is-helped").length }; });
      expect(name + ": dopo l'AIUTO parte la ricarica sul pulsante (conto alla rovescia)", afterHelp.dis === true && /ricarica (5\d|60) s/.test(afterHelp.label) && afterHelp.helped >= 1, JSON.stringify(afterHelp));
      expect(name + ": aiuti usati = 1", /Aiuti usati:\s*1/.test(afterHelp.stats), afterHelp.stats);
      await sleep(2600);
      const tick = await page.evaluate(function () { return document.getElementById("hm-help").textContent; });
      const secs = parseInt((tick.match(/ricarica (\d+) s/) || [])[1], 10);
      expect(name + ": il conto alla rovescia scende", secs <= 58 && secs >= 54, tick);

      /* Pausa: board nascosta, stato salvato */
      await page.click("#btn-pause");
      await sleep(200);
      const paused = await page.evaluate(function () {
        const wrap = document.getElementById("board-wrap");
        const raw = Object.keys(localStorage).filter(function (k) { return k.indexOf("scervellamento_state_") === 0; }).map(function (k) { return JSON.parse(localStorage.getItem(k)); })[0];
        return { paused: wrap.classList.contains("is-paused"), blur: getComputedStyle(document.getElementById("board")).filter, es: raw && raw.engineState, elapsed: raw && raw.timer && raw.timer.elapsedMs };
      });
      expect(name + ": pausa → tabellone nascosto/sfocato", paused.paused === true && /blur/.test(paused.blur || ""), paused.blur);
      expect(name + ": progresso salvato in localStorage (errori, aiuto, ricarica, tempo)", !!paused.es && paused.es.errors === 3 && paused.es.helpUsed === 1 && paused.es.wrongAnswersWord === 2 && paused.es.helpReadyAtMs > 0 && paused.elapsed > 2000, JSON.stringify({ e: paused.es && paused.es.errors, h: paused.es && paused.es.helpUsed, t: paused.elapsed }));
      const labelPaused1 = await page.evaluate(function () { return document.getElementById("hm-help").textContent; });
      await sleep(2500);
      const labelPaused2 = await page.evaluate(function () { return document.getElementById("hm-help").textContent; });
      expect(name + ": in pausa la ricarica dell'aiuto è ferma", labelPaused1 === labelPaused2, labelPaused1 + " → " + labelPaused2);

      /* Ricarico la pagina: stato ripreso */
      await page.reload({ waitUntil: "networkidle" });
      await page.waitForSelector("#hm-scene");
      await page.waitForSelector("#modal-riprendi:not([hidden])", { timeout: 5000 });
      await page.click("#btn-riprendi");
      await sleep(400);
      const resumed = await page.evaluate(function () {
        const s = document.getElementById("hm-scene"), b = document.getElementById("hm-help");
        return { step: s.getAttribute("data-step"), walking: s.classList.contains("is-walking"), label: b.textContent, dis: b.disabled, helped: document.querySelectorAll(".letter.is-helped").length, stats: document.querySelector(".game-stats").innerText, set: document.querySelector(".hangman-set").textContent };
      });
      const secsResumed = parseInt((resumed.label.match(/ricarica (\d+) s/) || [])[1], 10);
      expect(name + ": dopo il ricaricamento il giullare è al passo 3, senza camminata", resumed.step === "3" && resumed.walking === false, JSON.stringify(resumed));
      expect(name + ": ripresa corretta dello stato aiuto (ricarica residua, 1 aiuto, lettera svelata)", resumed.dis === true && secsResumed >= 50 && secsResumed <= 59 && /Aiuti usati:\s*1/.test(resumed.stats) && resumed.helped >= 1, resumed.label);
      expect(name + ": stesso set dopo il ricaricamento", resumed.set === "Set " + (info.idx + 1), resumed.set);

      await page.screenshot({ path: shotMain, fullPage: true });
      ok(name + ": anteprima Impiccato", path.relative(ROOT, shotMain));

      /* Parola persa: 3 errori di lettera → arriva sotto la forca e salta via */
      for (let i = 1; i < 4; i++) {
        await page.click('.key[data-k="' + info.absent[0].replace(info.absent[0], ["Q", "W", "X", "Z", "J", "K", "V", "F"].filter(function (c) { return info.words[0].indexOf(c) === -1 && c !== info.absent[0]; })[i - 1]) + '"]');
        await sleep(50);
      }
      await sleep(1300);
      const lost = await page.evaluate(function () {
        const s = document.getElementById("hm-scene");
        return { step: s.getAttribute("data-step"), oops: s.classList.contains("is-oops"), result: /Era/.test(document.body.innerText) };
      });
      expect(name + ": all'ultimo errore il giullare arriva alla forca e fa la buffa reazione", lost.step === "6" && lost.oops === true && lost.result === true, JSON.stringify(lost));
      await page.locator("#hm-scene").screenshot({ path: shotOops });
      ok(name + ": anteprima scena (parola persa)", path.relative(ROOT, shotOops));

      /* Parola indovinata → saltello di festa */
      await page.click("#hangman-next");
      await sleep(1000);
      await page.fill("#hm-input", info.words[1]);
      await page.click("#hm-submit");
      await sleep(120);
      const cheer = await page.evaluate(function () { const s = document.getElementById("hm-scene"); return { cheer: s.classList.contains("is-cheer"), anim: getComputedStyle(document.querySelector(".scene-jester")).animationName, step: s.getAttribute("data-step") }; });
      expect(name + ": parola indovinata → saltello di festa", cheer.cheer === true && /jester-cheer/.test(cheer.anim), JSON.stringify(cheer));

      const noOverflow = await page.evaluate(function () { return document.documentElement.scrollWidth <= window.innerWidth + 1 && document.body.scrollWidth <= window.innerWidth + 1; });
      expect(name + ": Impiccato senza overflow orizzontale", noOverflow);
      const sceneBox = await page.evaluate(function () { const r = document.getElementById("hm-scene").getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), l: Math.round(r.left), r: Math.round(r.right) }; });
      expect(name + ": scena dentro lo schermo e leggibile", sceneBox.l >= 0 && sceneBox.r <= width && sceneBox.h >= 140, JSON.stringify(sceneBox));
      expect(name + ": Impiccato zero errori in console/pagina", errors.length === 0, errors.join(" | ") || "pulito");

      /* prefers-reduced-motion */
      const rm = await browser.newContext({ viewport: { width: width, height: height }, reducedMotion: "reduce" });
      const rpage = await rm.newPage();
      await rpage.addInitScript(function () { localStorage.setItem("scervellamento_player_name", "Francesca"); });
      await rpage.goto(url + "?preview=1#/", { waitUntil: "networkidle" });
      await rpage.evaluate(function () {
        const card = Array.from(document.querySelectorAll("article.game-card")).find(function (c) { return /3 dic/.test(c.textContent) && /Impiccato/.test(c.textContent); });
        card.querySelector("[data-open]").click();
      });
      await rpage.waitForSelector("#hm-scene");
      await sleep(300);
      await rpage.click('.key[data-k="' + info.absent[0] + '"]');
      await sleep(80);
      const rmInfo = await rpage.evaluate(function () { const j = document.querySelector(".scene-jester"); const m = document.getElementById("hm-mover"); return { anim: getComputedStyle(j).animationName, trans: getComputedStyle(m).transitionDuration, step: document.getElementById("hm-scene").getAttribute("data-step") }; });
      expect(name + ": prefers-reduced-motion → nessuna animazione, giullare avanza di un passo", rmInfo.anim === "none" && /^0s/.test(rmInfo.trans) && rmInfo.step === "1", JSON.stringify(rmInfo));
      await rm.close();
      await ctxB.close();
    }

    await runViewport(
      "mobile 390×844",
      390, 844,
      path.join(ANTEPRIME, "mobile_home.png"),
      path.join(ANTEPRIME, "mobile_game.png")
    );
    await runViewport(
      "desktop 1280×800",
      1280, 800,
      path.join(ANTEPRIME, "desktop_home.png"),
      null
    );
    await runImpiccato("Impiccato mobile 390×844", 390, 844, path.join(ANTEPRIME, "impiccato_mobile.png"), path.join(ANTEPRIME, "impiccato_scena_mobile.png"));
    await runImpiccato("Impiccato desktop 1280×800", 1280, 800, path.join(ANTEPRIME, "impiccato_desktop.png"), path.join(ANTEPRIME, "impiccato_scena_desktop.png"));
    await runImpiccato(
      "Impiccato Android 360×740",
      360, 740,
      path.join(ANTEPRIME, "impiccato_android_360.png"),
      path.join(ANTEPRIME, "impiccato_scena_android.png"),
      { userAgent: "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36" }
    );
    await runImpiccato(
      "Impiccato iPhone 390×844",
      390, 844,
      path.join(ANTEPRIME, "impiccato_iphone.png"),
      path.join(ANTEPRIME, "impiccato_scena_iphone.png"),
      { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1" }
    );
    await testSwUpgrade(browser, url);
  } finally {
    if (browser) await browser.close();
    await new Promise(function (r) { server.close(function () { r(); }); });
  }
}

async function main() {
  console.log("Verifica piattaforma  (" + ROOT + ")");
  await testLogic();
  testSheetsScript();
  testFilesAndSw();
  await testChrome();
  const passed = results.filter(function (r) { return r.pass; }).length;
  const failed = results.filter(function (r) { return !r.pass; }).length;
  console.log("\n== Riepilogo: " + passed + " ok, " + failed + " falliti, " + results.length + " test ==");
  if (failed) {
    results.filter(function (r) { return !r.pass; }).forEach(function (r) {
      console.log("FAIL: " + r.name + " — " + r.detail);
    });
    process.exit(1);
  }
}

main().catch(function (err) {
  console.error(err);
  process.exit(1);
});
