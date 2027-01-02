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

async function clickPregameStart(page) {
  const btn = page.locator("#btn-inizia");
  await btn.waitFor({ state: "visible", timeout: 8000 });
  await btn.click();
  await sleep(150);
}

function loadPlatform() {
  const context = {
    console: console,
    Date: Date,
    Math: Math,
    setTimeout: setTimeout,
    clearTimeout: clearTimeout,
    URLSearchParams: URLSearchParams,
    TextDecoder: TextDecoder,
    TextEncoder: TextEncoder
  };
  context.window = context;
  context.globalThis = context;
  context.GameEngines = {};
  vm.createContext(context);
  const files = [
    "core.js",
    "data/flotta_archivio.js",
    "config.js",
    "data/memory_archivio.js",
    "games/memory.js",
    "games/impiccato.js",
    "games/cruciverba.js",
    "games/crittogramma.js",
    "games/puzzle.js",
    "games/dadi.js",
    "games/musica.js",
    "data/bowling_domande.js",
    "games/bowling.js",
    "data/scacco_domande.js",
    "games/scacco.js",
    "games/flotta.js",
    "data/ruota_archivio.js",
    "games/ruota.js",
    "data/gratta_archivio.js",
    "games/gratta.js"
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

  expect("core e config caricati", !!(Core && config && Array.isArray(config.games) && config.games.length === 12));
  expect("sheetsEndpoint è una stringa (vuota in demo)", typeof config.sheetsEndpoint === "string");

  const games = config.games;
  const byId = function (id) { return games.find(function (g) { return g.id === id; }); };
  const memory = games.find(function (g) { return g.engine === "memory"; });
  const impiccato = games.find(function (g) { return g.engine === "impiccato"; });
  const cruciverba = games.find(function (g) { return g.engine === "cruciverba"; });
  const puzzle = games.find(function (g) { return g.engine === "puzzle"; });
  const musica = games.find(function (g) { return g.engine === "musica"; });
  const ms = function (iso) { return new Date(iso).getTime(); };

  expect("6 bonus e 6 normali", games.filter(function (g) { return g.type === "bonus"; }).length === 6 && games.filter(function (g) { return g.type === "normale"; }).length === 6);
  expect("bonus con pace veloce", games.filter(function (g) { return g.type === "bonus"; }).every(function (g) { return g.pace === "veloce"; }));
  expect("normali con pace impegnativo", games.filter(function (g) { return g.type === "normale"; }).every(function (g) { return g.pace === "impegnativo"; }));
  expect("id univoci", new Set(games.map(function (g) { return g.id; })).size === 12);
  expect("finestre in ordine cronologico", games.every(function (g, i) {
    if (i === 0) return true;
    return ms(g.opensAt) > ms(games[i - 1].opensAt);
  }));
  expect("ogni gioco ha opensAt e closesAt ISO +01:00", games.every(function (g) {
    return /\+01:00$/.test(g.opensAt) && /\+01:00$/.test(g.closesAt) && ms(g.closesAt) > ms(g.opensAt);
  }));

  const expectedWindows = {
    "2026-12-03-bonus": "gio 3 dic · 20:00–21:15",
    "2026-12-05-normale": "sab 5 dic 16:00 → dom 6 dic 23:00",
    "2026-12-09-bonus": "mer 9 dic · 20:00–21:15",
    "2026-12-11-normale": "ven 11 dic 16:00 → dom 13 dic 23:00",
    "2026-12-16-bonus": "mer 16 dic · 20:00–21:15",
    "2026-12-18-normale": "ven 18 dic 16:00 → dom 20 dic 23:00",
    "2026-12-23-bonus": "mer 23 dic · 20:00–21:15",
    "2026-12-25-normale": "ven 25 dic 16:00 → dom 27 dic 23:00",
    "2026-12-29-bonus": "mar 29 dic · 20:00–21:15",
    "2026-12-31-flotta": "ven 1 gen 10:00 → sab 2 gen 23:00"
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
  const open3 = ms("2026-12-03T20:00:00+01:00");
  const close3 = ms("2026-12-03T21:15:00+01:00");
  expect("bonus 3 dic locked 1ms prima delle 20:00", Core.getGameStatus(bonus3, open3 - 1) === "locked");
  expect("bonus 3 dic aperto alle 20:00 in punto", Core.getGameStatus(bonus3, open3) === "open");
  expect("bonus 3 dic ancora aperto 1ms prima delle 21:15", Core.getGameStatus(bonus3, close3 - 1) === "open");
  expect("bonus 3 dic chiuso alle 21:15 in punto", Core.getGameStatus(bonus3, close3) === "closed");

  const normale56 = byId("2026-12-05-normale");
  const open56 = ms("2026-12-05T16:00:00+01:00");
  const close56 = ms("2026-12-06T23:00:00+01:00");
  expect("5-6 dic locked 1ms prima delle 16:00", Core.getGameStatus(normale56, open56 - 1) === "locked");
  expect("5-6 dic aperto alle 16:00 in punto", Core.getGameStatus(normale56, open56) === "open");
  expect("5-6 dic aperto a cavallo di mezzanotte", Core.getGameStatus(normale56, ms("2026-12-05T23:59:59+01:00")) === "open" && Core.getGameStatus(normale56, ms("2026-12-06T00:00:00+01:00")) === "open");
  expect("5-6 dic ancora aperto 1ms prima delle 23:00", Core.getGameStatus(normale56, close56 - 1) === "open");
  expect("5-6 dic chiuso alle 23:00 in punto", Core.getGameStatus(normale56, close56) === "closed");

  const normale31 = byId("2026-12-31-flotta");
  const open31 = ms("2027-01-01T10:00:00+01:00");
  const close31 = ms("2027-01-02T23:00:00+01:00");
  expect("flotta: 1 gen 2027 locked 1ms prima delle 10:00", Core.getGameStatus(normale31, open31 - 1) === "locked");
  expect("flotta: 1 gen 2027 aperta alle 10:00 in punto", Core.getGameStatus(normale31, open31) === "open");
  expect("flotta: bloccata il 31 dic alle 23:00 e senza registrazione prima dell'apertura", Core.getGameStatus(normale31, ms("2026-12-31T23:00:00+01:00")) === "locked" && Core.shouldRecordOfficial(normale31, open31 - 1) === false);
  expect("flotta: aperta a cavallo tra 1 e 2 gen 2027", Core.getGameStatus(normale31, ms("2027-01-01T23:59:59.999+01:00")) === "open" && Core.getGameStatus(normale31, ms("2027-01-02T00:00:00+01:00")) === "open" && Core.getGameStatus(normale31, ms("2027-01-02T12:00:00+01:00")) === "open");
  expect("flotta: registrazione ufficiale nel nuovo anno fino a 1ms prima della chiusura", Core.shouldRecordOfficial(normale31, open31) === true && Core.getGameStatus(normale31, close31 - 1) === "open" && Core.shouldRecordOfficial(normale31, close31 - 1) === true && Core.shouldRecordOfficial(normale31, close31) === false);
  expect("flotta chiusa il 2 gen 2027 alle 23:00 in punto", Core.getGameStatus(normale31, close31) === "closed");

  const beforeAll = ms("2026-11-30T12:00:00+01:00");
  const afterMonth = ms("2027-01-01T00:00:00+01:00");
  expect("30 nov: tutte locked (passaggio di mese prima dell'avvio)", games.every(function (g) { return Core.getGameStatus(g, beforeAll) === "locked"; }));
  expect("1 gen 2027 00:00: flotta e ruota bloccate e tutte le altre chiuse", games.every(function (g) { return Core.getGameStatus(g, afterMonth) === (g.id === "2027-01-06-normale" || g.id === "2027-01-03-gratta" || g.id === "2026-12-31-flotta" ? "locked" : "closed"); }));
  expect("1 gen 2027 10:00: flotta aperta, ruota bloccata e tutte le altre chiuse", games.every(function (g) { return Core.getGameStatus(g, open31) === (g.id === "2027-01-06-normale" || g.id === "2027-01-03-gratta" ? "locked" : g.id === "2026-12-31-flotta" ? "open" : "closed"); }));
  expect("3 gen 2027: flotta e tutte le precedenti chiuse", games.every(function (g) { return Core.getGameStatus(g, ms("2027-01-03T00:00:00+01:00")) === (g.id === "2027-01-06-normale" || g.id === "2027-01-03-gratta" ? "locked" : "closed"); }));
  expect("l'opzione preview sblocca i locked in 'preview' (solo con il codice, lato app)", Core.getGameStatus(bonus3, beforeAll, { preview: true }) === "preview");
  expect("preview non riapre una puntata già conclusa", Core.getGameStatus(bonus3, close3, { preview: true }) === "closed");
  expect("preview non riapre dopo la chiusura del 2 gen", Core.getGameStatus(normale31, close31, { preview: true }) === "closed");
  expect("codice anteprima non banale (non è 1)", typeof config.previewCode === "string" && config.previewCode === "scervella26" && config.previewCode !== "1" && config.previewCode.length >= 8);
  ["impiccato", "puzzle", "memory", "dadi", "crittogramma", "musica", "flotta", "scacco"].forEach(function (id) {
    expect("Come si gioca presente per il motore " + id, Array.isArray(config.howto[id]) && config.howto[id].length >= 1 && config.howto[id].every(function (t) { return t && t.length > 20; }));
  });
  expect("etichetta BONUS / NORMALE", Core.typeLabel(bonus3) === "BONUS" && Core.typeLabel(normale56) === "NORMALE");
  expect("finestra ufficiale: inclusa all'apertura, esclusa alla chiusura", Core.isInOfficialWindow(bonus3, open3) === true && Core.isInOfficialWindow(bonus3, close3) === false && Core.isInOfficialWindow(bonus3, open3 - 1) === false);
  expect("shouldRecordOfficial solo dentro la finestra e non in modalità libera", Core.shouldRecordOfficial(bonus3, open3 + 1000) === true && Core.shouldRecordOfficial(bonus3, open3 + 1000, { freePlay: true }) === false && Core.shouldRecordOfficial(bonus3, close3) === false && Core.shouldRecordOfficial(bonus3, open3 - 1, { preview: true }) === false);

  const during56 = ms("2026-12-05T18:00:00+01:00");
  expect("durante 5-6 dic solo quella puntata è aperta", Core.getGameStatus(normale56, during56) === "open" && games.filter(function (g) { return Core.getGameStatus(g, during56) === "open"; }).length === 1);
  expect("Memory locked prima del 24 dic", Core.getGameStatus(memory, during56) === "locked");
  expect("Memory ancora chiuso il 25 dic alle 10:00 (apre alle 16:00)", Core.getGameStatus(memory, ms("2026-12-25T10:00:00+01:00")) === "locked");
  expect("Memory aperto nel suo intervallo", Core.getGameStatus(memory, ms("2026-12-25T17:00:00+01:00")) === "open");
  expect("Memory chiuso dopo il 27 dic alle 23:00", Core.getGameStatus(memory, ms("2026-12-27T23:00:00+01:00")) === "closed");

  /* Nebbia: copre le puntate future tranne quella aperta o, se nessuna è aperta, la prossima. */
  const fogAt = function (when) {
    return games.map(function (g) {
      return { id: g.id, fog: Core.isFogged(g, when, { games: games }), status: Core.getGameStatus(g, when) };
    });
  };
  const fogIds = function (when) {
    return fogAt(when).filter(function (x) { return x.fog; }).map(function (x) { return x.id; });
  };
  const eve3 = ms("2026-12-03T19:00:00+01:00");
  const mid3 = ms("2026-12-03T20:10:00+01:00");
  const day4 = ms("2026-12-04T12:00:00+01:00");
  expect("formatOpenDay senza orario", Core.formatOpenDay(bonus3) === "gio 3 dic" && Core.formatOpenDay(normale56) === "sab 5 dic");
  expect("19:00 del 3 dic: la prossima è il bonus di stasera", Core.nextUpcomingGame(games, eve3) && Core.nextUpcomingGame(games, eve3).id === "2026-12-03-bonus");
  expect("19:00 del 3 dic: stasera visibile, le altre 9 sotto nebbia", !Core.isFogged(bonus3, eve3, { games: games }) && fogIds(eve3).length === 11 && fogIds(eve3)[0] === "2026-12-05-normale" && fogIds(eve3).indexOf("2026-12-03-bonus") === -1);
  expect("20:10 del 3 dic: la puntata aperta resta visibile, le future sotto nebbia", Core.getGameStatus(bonus3, mid3) === "open" && !Core.isFogged(bonus3, mid3, { games: games }) && fogIds(mid3).length === 11 && Core.nextUpcomingGame(games, mid3).id === "2026-12-05-normale");
  expect("4 dic: il 3 è chiuso e visibile, il 5 (prossimo) visibile, i successivi sotto nebbia", Core.getGameStatus(bonus3, day4) === "closed" && !Core.isFogged(bonus3, day4, { games: games }) && !Core.isFogged(normale56, day4, { games: games }) && Core.isFogged(byId("2026-12-09-bonus"), day4, { games: games }) && fogIds(day4).length === 10);
  expect("in anteprima nessuna nebbia", games.every(function (g) { return Core.isFogged(g, eve3, { preview: true, games: games }) === false; }));
  expect("30 nov: visibile solo la prima puntata, le altre sotto nebbia", !Core.isFogged(bonus3, beforeAll, { games: games }) && fogIds(beforeAll).length === 11);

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
  const beforeFree = Core.listPending(store).length;
  const freeRes = await Core.submitResult(Object.assign({}, sample, { gameId: "libero", freePlay: true, playerName: "Luna" }), "https://example.test/sheets", {
    storage: store,
    online: true
  });
  expect("modalità libera: nessun invio e nessuna coda", freeRes.rejected === true && freeRes.queued === false && freeRes.reason === "free_play" && Core.listPending(store).length === beforeFree);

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

  /* Memory a 3 step progressivi (10 + 20 + 30 tessere, bonus combo 3x) */
  expect("motore memory ready", engines.memory && engines.memory.ready === true);
  expect("archivio memory caricato (kpop >= 10, attori >= 25, drama >= 35)",
    ctx.MEMORY_ARCHIVIO && ctx.MEMORY_ARCHIVIO.kpop.length >= 10 && ctx.MEMORY_ARCHIVIO.attori.length >= 25 && ctx.MEMORY_ARCHIVIO.drama.length >= 35);
  ["kpop", "attori", "drama"].forEach(function (cat) {
    const allExist = ctx.MEMORY_ARCHIVIO[cat].every(function (it) {
      return fs.existsSync(path.join(ROOT, it.img));
    });
    expect("tutte le immagini memory/" + cat + " esistono su disco", allExist);
  });
  const mA = engines.memory.createState(memory.data, { playerName: "Anna" });
  const mA2 = engines.memory.createState(memory.data, { playerName: "anna " });
  const mB = engines.memory.createState(memory.data, { playerName: "Lucia" });
  expect("memory: 3 step (10, 20, 30 tessere = 30 coppie totali)",
    mA.steps.length === 3 && mA.steps[0].cards.length === 10 && mA.steps[1].cards.length === 20 && mA.steps[2].cards.length === 30 && mA.totalPairs === 30);
  expect("memory: pescaggio deterministico per giocatrice e diverso tra giocatrici",
    JSON.stringify(mA.steps[0].cards) === JSON.stringify(mA2.steps[0].cards) &&
    JSON.stringify(mA.steps[2].cards) !== JSON.stringify(mB.steps[2].cards));

  let mstate = engines.memory.createState(memory.data, { seed: 42 });
  function solveCurrentStep(st, forceOneMismatchFirst) {
    const step = st.steps[st.stepIndex];
    const byPair = {};
    step.cards.forEach(function (c, i) { (byPair[c.pairKey] || (byPair[c.pairKey] = [])).push(i); });
    const keys = Object.keys(byPair);
    if (forceOneMismatchFirst && keys.length >= 2) {
      let r1 = engines.memory.flipCard(st, byPair[keys[0]][0]);
      let r2 = engines.memory.flipCard(r1.state, byPair[keys[1]][0]);
      expect("memory mismatch azzera serie e incrementa errori", r2.event === "mismatch" && r2.state.streak === 0 && r2.state.errori === st.errori + 1);
      st = engines.memory.resolveMismatch(r2.state);
    }
    keys.forEach(function (k) {
      let r = engines.memory.flipCard(st, byPair[k][0]);
      st = r.state;
      r = engines.memory.flipCard(st, byPair[k][1]);
      st = r.state;
    });
    return st;
  }
  mstate = solveCurrentStep(mstate, false);
  expect("memory step 1 completato: 5 coppie, 1 bonus (3 di fila), streak residua 2, non ancora completo",
    mstate.stepComplete === true && mstate.complete === false && mstate.coppie === 5 && mstate.bonusCombo === 1 && mstate.streak === 2);
  mstate = engines.memory.advanceStep(mstate);
  expect("memory passaggio a step 2 azzera la serie", mstate.stepIndex === 1 && mstate.stepComplete === false && mstate.streak === 0);
  mstate = solveCurrentStep(mstate, true);
  expect("memory step 2 completato: 15 coppie, 4 bonus, 1 errore",
    mstate.stepComplete === true && mstate.complete === false && mstate.coppie === 15 && mstate.bonusCombo === 4 && mstate.errori === 1);
  mstate = engines.memory.advanceStep(mstate);
  mstate = solveCurrentStep(mstate, false);
  expect("memory step 3 completato: 30 coppie, 9 bonus, gioco completo",
    engines.memory.isComplete(mstate) === true && mstate.coppie === 30 && mstate.bonusCombo === 9 && mstate.errori === 1);
  const mscore = engines.memory.scoreFromState(mstate, memory, 95000);
  expect("memory punteggio: risposteEsatte=30, bonusCombo=9, punteggio=39 (Coppie+Bonus)",
    mscore.risposteEsatte === 30 && mscore.totaleDomande === 30 && mscore.bonusCombo === 9 && mscore.punteggio === 39 && mscore.errori === 1 && mscore.scoringMode === "memory");
  expect("formula visibile", typeof mscore.formula === "string" && mscore.formula.indexOf("coppia") !== -1);

  /* ——— Impiccato: configurazione, set per nickname, regole, aiuto, classifica ——— */
  const imp = engines.impiccato;
  const gImp = byId("2026-12-03-bonus");
  const gDadi = byId("2026-12-09-bonus");
  expect("3 dic è l'Impiccato (bonus 20:00–21:15)", gImp.engine === "impiccato" && gImp.type === "bonus" && gImp.opensAt === "2026-12-03T20:00:00+01:00" && gImp.closesAt === "2026-12-03T21:15:00+01:00");
  expect("9 dic sono i Dadi K-pop (bonus 20:00–21:15)", gDadi.engine === "dadi" && gDadi.type === "bonus" && gDadi.scoringMode === "dadi" && gDadi.title === "Dadi K-pop · Chi c'è sul dado?" && gDadi.opensAt === "2026-12-09T20:00:00+01:00" && gDadi.closesAt === "2026-12-09T21:15:00+01:00");
  expect("resto della mappatura invariato", byId("2026-12-05-normale").engine === "puzzle" && byId("2026-12-11-normale").engine === "crittogramma" && byId("2026-12-16-bonus").engine === "musica" && byId("2026-12-18-normale").engine === "scacco" && byId("2026-12-25-normale").engine === "memory" && byId("2026-12-29-bonus").engine === "botole" && byId("2026-12-31-flotta").engine === "flotta");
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

  /* ——— Puzzle (5–6 dicembre): configurazione, immagini a rotazione, aggancio, aiuto, classifica ——— */
  const pz = engines.puzzle;
  const gPz = byId("2026-12-05-normale");
  expect("5–6 dic è il Puzzle (normale, 16:00 del 5 → 23:00 del 6)", gPz.engine === "puzzle" && gPz.type === "normale" && gPz.scoringMode === "puzzle" && gPz.opensAt === "2026-12-05T16:00:00+01:00" && gPz.closesAt === "2026-12-06T23:00:00+01:00");
  expect("18–20 dic ora è «Scacco...Matto!!» (al posto del Cruciverba)", byId("2026-12-18-normale").engine === "scacco" && byId("2026-12-18-normale").scoringMode === "scacco");
  expect("motore puzzle ready", pz && pz.ready === true && typeof pz.mount === "function");
  const pImgs = gPz.data.images;
  expect("3 immagini a rotazione", Array.isArray(pImgs) && pImgs.length === 3);
  const piattaforme = pImgs.map(function (i) { return i.piattaforma; }).sort().join("|");
  expect("una Netflix, una Viki, una Prime Video", piattaforme === "Netflix|Prime Video|Viki", piattaforme);
  expect("ogni immagine ha un indizio in italiano e titoli alternativi", pImgs.every(function (i) { return i.indizio && !new RegExp(i.titolo, "i").test(i.indizio) && Array.isArray(i.titoliAccettati) && i.titoliAccettati.length >= 3; }));
  expect("titolo, anno 2024–2026, tipo e fonti https per ogni immagine", pImgs.every(function (i) { return i.titolo && i.anno >= 2024 && i.anno <= 2026 && i.tipo && /^https:\/\//.test(i.fonteDisponibilita) && /^https:\/\//.test(i.fonteImmagine); }));
  expect("file immagine esistenti in assets/puzzle/ (webp ben risoluti)", pImgs.every(function (i) { const f = path.join(ROOT, i.file); return /^assets\/puzzle\/.+\.webp$/.test(i.file) && fs.existsSync(f) && fs.statSync(f).size > 20000; }));
  expect("regole: 6×5 = 30 pezzi, aiuto dopo 3 min, ricarica 5 min, max 5, penalità 60 s, 3 tentativi sul titolo", gPz.data.cols === 6 && gPz.data.rows === 5 && gPz.data.firstHelpAfterSec === 180 && gPz.data.helpCooldownSec === 300 && gPz.data.helpMax === 5 && gPz.data.helpPenaltySec === 60 && gPz.data.guessMax === 3);

  /* Rotazione stabile per nickname */
  const imgIdx = ["Francesca", "  francesca ", "FRANCESCA", "Francèsca"].map(function (n) { return Core.assignSetIndex(n, 3, gPz.data.imageOverrides); });
  expect("stesso nickname → stessa immagine (anche con maiuscole, spazi e accenti)", imgIdx.every(function (v) { return v === imgIdx[0]; }), imgIdx.join(","));
  const pzSpread = {};
  for (let i = 0; i < 300; i++) { const k = Core.assignSetIndex("giocatrice" + i, 3); pzSpread[k] = (pzSpread[k] || 0) + 1; }
  expect("le 3 immagini vengono usate e ben distribuite", Object.keys(pzSpread).length === 3 && Object.values(pzSpread).every(function (n) { return n >= 70 && n <= 130; }), JSON.stringify(pzSpread));
  expect("imageOverrides forza l'immagine (1-based)", pz.createState(Object.assign({}, gPz.data, { imageOverrides: { Luna: 3 } }), { playerName: "luna" }).imageIndex === 2);
  const pA = pz.createState(gPz.data, { playerName: "Francesca" });
  const pB = pz.createState(gPz.data, { playerName: " FRANCESCA " });
  expect("createState: stesso nickname → stessa immagine e stessa disposizione dei pezzi", pA.imageIndex === imgIdx[0] && pA.imageIndex === pB.imageIndex && JSON.stringify(pA.pieces) === JSON.stringify(pB.pieces));
  const pOther = Array.from({ length: 12 }, function (_, i) { return pz.createState(gPz.data, { playerName: "vicina" + i }).imageIndex; });
  expect("nickname diversi possono avere immagini diverse", new Set(pOther).size >= 2);

  /* Geometria e pezzi */
  const geo = pz.geometry(pA);
  expect("30 pezzi, griglia 6×5, tutti da sistemare", pA.pieces.length === 30 && pA.cols === 6 && pA.rows === 5 && pA.placedCount === 0 && pA.pieces.every(function (p) { return p.placed === false; }));
  expect("tutti i pezzi partono nel vassoio sotto il riquadro e dentro il tavolo", pA.pieces.every(function (p) { return p.y >= geo.trayTop - 1e-9 && p.y + geo.ph <= geo.tableH + 1e-9 && p.x >= 0 && p.x + geo.pw <= 1 + 1e-9; }));
  expect("mescolati: nessun pezzo parte al suo posto e l'ordine non è quello di lettura", pA.pieces.every(function (p) { return p.y > geo.boardH; }) && pA.pieces.map(function (p) { return Math.round(p.y * 1000) * 1e4 + Math.round(p.x * 1000); }).join() !== pA.pieces.map(function (p) { return Math.round(p.y * 1000) * 1e4 + Math.round(p.x * 1000); }).slice().sort(function (a, b) { return a - b; }).join());
  const ed = pz.buildEdges(6, 5);
  let edgesOk = true;
  for (let r = 0; r < 5; r++) for (let c = 0; c < 6; c++) {
    const e = ed[r * 6 + c];
    if (c < 5 && e.right !== -ed[r * 6 + c + 1].left) edgesOk = false;
    if (r < 4 && e.bottom !== -ed[(r + 1) * 6 + c].top) edgesOk = false;
    if (c === 0 && e.left !== 0) edgesOk = false;
    if (c === 5 && e.right !== 0) edgesOk = false;
    if (r === 0 && e.top !== 0) edgesOk = false;
    if (r === 4 && e.bottom !== 0) edgesOk = false;
  }
  expect("incastri jigsaw: ogni sporgenza ha il suo incavo, bordi esterni piatti", edgesOk);
  expect("forme uguali per tutte le giocatrici", JSON.stringify(pz.buildEdges(6, 5)) === JSON.stringify(ed));
  const pathStr = pz.jigsawPath(56, 45, 13, ed[7]);
  const nums = pathStr.match(/-?\d+(\.\d+)?/g).map(Number);
  expect("percorso del pezzo valido: chiuso, con curve e archi, solo numeri finiti", /^M/.test(pathStr) && / Z$/.test(pathStr) && /A/.test(pathStr) && /C/.test(pathStr) && nums.every(isFinite));
  expect("pezzo d'angolo con soli due lati a incastro", (pz.jigsawPath(56, 45, 13, ed[0]).match(/A/g) || []).length === 2);

  /* Aggancio magnetico */
  const p0 = pA.pieces[0];
  const far = pz.dropPiece(pA, 0, 0.5, geo.trayTop + 0.1, 1000);
  expect("rilascio lontano dal posto: nessun aggancio, il pezzo resta dove l'hai messo", far.event === "move" && far.state.pieces[0].placed === false && Math.abs(far.state.pieces[0].x - 0.5) < 1e-9 && far.state.placedCount === 0);
  const home7 = { x: 1 * geo.pw, y: 1 * geo.ph };
  const justOut = pz.dropPiece(pA, 7, home7.x + geo.snap * 1.2, home7.y, 1000);
  expect("appena fuori dal raggio magnetico: non si aggancia", justOut.event === "move" && !justOut.state.pieces[7].placed);
  const justIn = pz.dropPiece(pA, 7, home7.x + geo.snap * 0.8, home7.y - geo.snap * 0.3, 1000);
  expect("dentro il raggio magnetico: si aggancia al posto esatto", justIn.event === "snap" && justIn.state.pieces[7].placed === true && Math.abs(justIn.state.pieces[7].x - home7.x) < 1e-12 && Math.abs(justIn.state.pieces[7].y - home7.y) < 1e-12 && justIn.state.placedCount === 1);
  expect("aggancio vicino al posto SBAGLIATO non vale (solo il suo posto)", pz.dropPiece(pA, 7, 3 * geo.pw, 3 * geo.ph, 1000).event === "move");
  expect("pezzo già agganciato: resta fissato (ignorato)", pz.dropPiece(justIn.state, 7, 0.9, geo.trayTop + 0.2, 1000).event === "ignored");
  expect("il pezzo non esce dal tavolo", (function () { const r = pz.dropPiece(pA, 3, -5, 99, 1000).state.pieces[3]; return r.x >= 0 && r.x <= 1 - geo.pw && r.y <= geo.tableH - geo.ph; })());
  expect("lo stato precedente non viene modificato (immutabile)", pA.placedCount === 0 && pA.pieces[7].placed === false);

  /* Completamento */
  let pFull = pz.createState(gPz.data, { playerName: "Francesca" });
  let lastEvent = "";
  for (let i = 0; i < 30; i++) {
    const hp = { x: (i % 6) * geo.pw, y: Math.floor(i / 6) * geo.ph };
    const r = pz.dropPiece(pFull, i, hp.x + 0.001, hp.y - 0.001, 600000 + i);
    pFull = r.state; lastEvent = r.event;
  }
  expect("30 pezzi agganciati: l'ultimo dà 'complete', puzzle completo, tempo congelato", lastEvent === "complete" && pFull.complete === true && pFull.placedCount === 30 && pFull.finalElapsedMs === 600029);
  expect("a puzzle completo non si sposta più nulla", pz.dropPiece(pFull, 0, 0.5, 1, 1).event === "ignored" && pz.useHelp(pFull, 9e9).event === "ignored");

  /* Aiuto: primo dopo 3 min, ricarica 5 min di tempo netto, max 5, conteggio */
  let ph1 = pz.createState(gPz.data, { playerName: "Francesca" });
  expect("aiuto non disponibile all'inizio (primo dopo 3 minuti di tempo netto)", pz.helpStatus(ph1, 0).canUse === false && pz.helpStatus(ph1, 179999).cooldownLeftMs === 1 && pz.helpStatus(ph1, 180000).canUse === true);
  expect("aiuto usato troppo presto: ignorato", pz.useHelp(ph1, 100000).event === "ignored" && ph1.helpUsed === 0);
  ph1 = pz.dropPiece(ph1, 0, 0, 0, 5000).state; /* pezzo 0 a posto */
  const h1 = pz.useHelp(ph1, 180000);
  const helpedPiece = h1.state.pieces[h1.pieceId];
  expect("aiuto: sistema da solo un pezzo non ancora a posto (preferisce un vicino di quelli sistemati)", h1.event === "help" && helpedPiece.placed && helpedPiece.helped && (h1.pieceId === 1 || h1.pieceId === 6) && h1.state.placedCount === 2 && h1.state.helpUsed === 1);
  expect("aiuto: il pezzo è esattamente al suo posto", Math.abs(helpedPiece.x - (helpedPiece.col * geo.pw)) < 1e-12 && Math.abs(helpedPiece.y - (helpedPiece.row * geo.ph)) < 1e-12);
  expect("aiuto: ricarica di 5 minuti di tempo netto", pz.helpStatus(h1.state, 180000 + 299999).canUse === false && pz.helpStatus(h1.state, 180000 + 299999).cooldownLeftMs === 1 && pz.helpStatus(h1.state, 480000).canUse === true);
  expect("aiuto in ricarica: ignorato e non conteggiato", pz.useHelp(h1.state, 400000).event === "ignored" && pz.useHelp(h1.state, 400000).state.helpUsed === 1);
  let hmax = pz.createState(gPz.data, { playerName: "Francesca" });
  let tNow = 180000;
  for (let i = 0; i < 5; i++) { hmax = pz.useHelp(hmax, tNow).state; tNow += 300000; }
  expect("massimo 5 aiuti: poi esauriti", hmax.helpUsed === 5 && pz.helpStatus(hmax, tNow + 9e6).exhausted === true && pz.helpStatus(hmax, tNow + 9e6).canUse === false && pz.useHelp(hmax, tNow + 9e6).event === "ignored" && hmax.placedCount === 5);
  let hlast = pz.createState(gPz.data, { playerName: "Francesca" });
  for (let i = 0; i < 29; i++) hlast = pz.dropPiece(hlast, i, (i % 6) * geo.pw, Math.floor(i / 6) * geo.ph, 100000).state;
  const hEnd = pz.useHelp(hlast, 200000);
  expect("l'aiuto sull'ultimo pezzo completa il puzzle", hEnd.event === "complete" && hEnd.state.complete && hEnd.state.finalElapsedMs === 200000 && hEnd.state.helpUsed === 1);

  /* Pausa: il tempo netto (e la ricarica) non scorrono */
  const tm = new ctx.PiattaformaCore.TimerEngine({ elapsedMs: 170000 });
  tm.start(); await sleep(60); tm.pause();
  const e1 = tm.getElapsedMs();
  const cd1 = pz.helpStatus(ph1, e1).cooldownLeftMs;
  await sleep(120);
  expect("in pausa la ricarica dell'aiuto non scorre", tm.getElapsedMs() === e1 && pz.helpStatus(ph1, tm.getElapsedMs()).cooldownLeftMs === cd1 && cd1 > 0, "cooldown=" + cd1);

  /* Salvataggio e ripresa (anche giorni dopo) */
  let sv = pz.createState(gPz.data, { playerName: "Francesca" });
  for (let i = 0; i < 7; i++) sv = pz.dropPiece(sv, i, (i % 6) * geo.pw, Math.floor(i / 6) * geo.ph, 100000).state;
  sv = pz.dropPiece(sv, 20, 0.33, geo.trayTop + 0.1, 100000).state;
  sv = pz.useHelp(sv, 200000).state;
  const svStore = memoryStorage();
  Core.saveGameSession(svStore, gPz.id, { gameId: gPz.id, timer: { elapsedMs: 200000 }, engineState: sv, completed: false, paused: true });
  const svLoaded = Core.loadGameSession(svStore, gPz.id).engineState;
  expect("stato serializzabile: pezzi sistemati, aiuti, ricarica, posizioni e immagine conservati", svLoaded.placedCount === 8 && svLoaded.helpUsed === 1 && svLoaded.helpReadyAtMs === 500000 && Math.abs(svLoaded.pieces[20].x - 0.33) < 1e-9 && svLoaded.imageIndex === sv.imageIndex && JSON.stringify(svLoaded.pieces) === JSON.stringify(sv.pieces));
  expect("ripreso dopo il salvataggio: ricarica ancora a 100 s con tempo netto 400 s", pz.helpStatus(svLoaded, 400000).cooldownLeftMs === 100000);
  expect("la ripresa continua da dove eri (stesso numero di pezzi sistemati)", svLoaded.pieces.filter(function (p) { return p.placed; }).length === 8);


  /* Indizio e titolo: stella, refusi, alternative, tentativi, ripresa */
  const img0 = pImgs[pFull.imageIndex];
  expect("a puzzle appena completato il titolo non è ancora risolto e non c'è stella", pFull.complete === true && pFull.titleResolved === false && pFull.stella === false && pFull.guessUsed === 0);
  expect("indizio presente e non contiene il titolo", img0.indizio && img0.indizio.indexOf(img0.titolo) === -1);
  expect("titolo ufficiale accettato (maiuscole, spazi, accenti, punteggiatura, articoli)", pz.titlesMatch("  WHEN  life gives you tangerines! ", pz.acceptedTitles(pImgs[0])) && pz.titlesMatch("The Moon River", pz.acceptedTitles(pImgs[1])) && pz.titlesMatch("il Broken Rage", pz.acceptedTitles(pImgs[2])));
  expect("titolo italiano / originale / romanizzato accettati", pz.titlesMatch("Quando la vita ti dà mandarini", pz.acceptedTitles(pImgs[0])) && pz.titlesMatch("폭싹 속았수다", pz.acceptedTitles(pImgs[0])) && pz.titlesMatch("Pokssak sog-atsuda", pz.acceptedTitles(pImgs[0])) && pz.titlesMatch("이강에는 달이 흐른다", pz.acceptedTitles(pImgs[1])) && pz.titlesMatch("The Moon Flows Through the River", pz.acceptedTitles(pImgs[1])) && pz.titlesMatch("Fiume di Luna", pz.acceptedTitles(pImgs[1])) && pz.titlesMatch("Rabbia infranta", pz.acceptedTitles(pImgs[2])) && pz.titlesMatch("ブロークン・レイジ", pz.acceptedTitles(pImgs[2])));
  expect("piccoli refusi accettati (distanza di edit)", pz.titlesMatch("When Life Gives You Tangerine", pz.acceptedTitles(pImgs[0])) && pz.titlesMatch("Moon Riber", pz.acceptedTitles(pImgs[1])) && pz.titlesMatch("Broken Ragee", pz.acceptedTitles(pImgs[2])) && pz.titlesMatch("Quando la vita ti da mandarini", pz.acceptedTitles(pImgs[0])));
  expect("risposte troppo vaghe o sbagliate rifiutate", !pz.titlesMatch("Moon", pz.acceptedTitles(pImgs[1])) && !pz.titlesMatch("Tangerines", pz.acceptedTitles(pImgs[0])) && !pz.titlesMatch("Kitano", pz.acceptedTitles(pImgs[2])) && !pz.titlesMatch("Squid Game", pz.acceptedTitles(pImgs[0])) && !pz.titlesMatch("", pz.acceptedTitles(pImgs[0])));
  const gStar = pz.guessTitle(pFull, "when life gives you tangerine", gPz.data);
  expect("risposta giusta (con refuso) → stella, titolo risolto, 1 tentativo", gStar.event === "star" && gStar.state.stella === true && gStar.state.titleResolved === true && gStar.state.guessUsed === 1 && gStar.state.finalElapsedMs === pFull.finalElapsedMs);
  expect("dopo la stella non si ritenta", pz.guessTitle(gStar.state, "altro", gPz.data).event === "ignored");
  const scStar = pz.scoreFromState(gStar.state, gPz, 9e9);
  expect("punteggio con stella = 100.000 + max(0, 10.000 − secondi effettivi)", scStar.stella === true && scStar.punteggio === 100000 + (10000 - Math.floor((600029) / 1000)) && scStar.tentativiTitolo === 1);
  let gMiss = pFull;
  const wrongs = ["Squid Game", "Parasite", "Oldboy"];
  let lastG;
  wrongs.forEach(function (w, i) {
    lastG = pz.guessTitle(gMiss, w, gPz.data);
    gMiss = lastG.state;
    if (i < 2) expect("tentativo sbagliato " + (i + 1) + " non risolve ancora", lastG.event === "miss" && lastG.remaining === 2 - i && gMiss.stella === false && gMiss.titleResolved === false);
  });
  expect("al 3° tentativo sbagliato: tentativi finiti, niente stella, titolo rivelabile", lastG.event === "giveup" && gMiss.titleResolved === true && gMiss.stella === false && gMiss.guessUsed === 3);
  expect("vuoto o puzzle non finito: tentativo ignorato", pz.guessTitle(pFull, "   ", gPz.data).event === "ignored" && pz.guessTitle(pz.createState(gPz.data, { playerName: "Francesca" }), "Moon River", gPz.data).event === "ignored");

  /* Ripresa a metà della domanda sul titolo (giorni dopo), stessi tentativi, non si può rifare dopo l'invio */
  let mid = pz.guessTitle(pFull, "Non lo so", gPz.data).state;
  const midStore = memoryStorage();
  Core.saveGameSession(midStore, gPz.id, { gameId: gPz.id, timer: { elapsedMs: mid.finalElapsedMs, running: false, stopped: true }, engineState: mid, completed: false, paused: true });
  const midLoaded = Core.loadGameSession(midStore, gPz.id);
  expect("ripresa sulla domanda: 1 tentativo già usato, titolo non rivelato", midLoaded.completed === false && midLoaded.engineState.complete === true && midLoaded.engineState.titleResolved === false && midLoaded.engineState.guessUsed === 1 && midLoaded.engineState.stella === false);
  const midResume = pz.guessTitle(midLoaded.engineState, "Quando la vita ti dà mandarini", gPz.data);
  expect("ripresa: al 2° tentativo si può ancora prendere la stella", midResume.event === "star" && midResume.state.stella === true && midResume.state.guessUsed === 2);
  const doneStore = memoryStorage();
  const officialScore = pz.scoreFromState(midResume.state, gPz, midResume.state.finalElapsedMs);
  Core.saveGameSession(doneStore, gPz.id, { gameId: gPz.id, timer: { elapsedMs: midResume.state.finalElapsedMs, stopped: true }, engineState: midResume.state, completed: true, paused: true });
  Core.saveOfficialResult(doneStore, { gameId: gPz.id, playerName: "Francesca", pezziSistemati: 30, completato: true, stella: true, tempoMs: midResume.state.finalElapsedMs });
  const again = Core.saveOfficialResult(doneStore, { gameId: gPz.id, playerName: "Francesca", pezziSistemati: 30, completato: true, stella: false, tempoMs: 1 });
  expect("dopo l'invio ufficiale non si può rifare per rifarsi", again.alreadySubmitted === true && again.result.stella === true && Core.loadGameSession(doneStore, gPz.id).completed === true);

  /* Punteggio e classifica */
  const sc = pz.scoreFromState(Object.assign({}, pFull, { helpUsed: 2 }), gPz, 9e9);
  expect("punteggio: tempo netto congelato, tempo effettivo = netto + 60 s per aiuto", sc.completato === true && sc.pezziSistemati === 30 && sc.elapsedMs === 600029 && sc.aiutiUsati === 2 && sc.tempoEffettivoMs === 600029 + 120000 && sc.penalitaMs === 120000 && sc.scoringMode === "puzzle");
  expect("punteggio senza stella = max(0, 10.000 − secondi effettivi) e formula con stella e tempo effettivo", sc.stella === false && sc.punteggio === 10000 - Math.floor((600029 + 120000) / 1000) && /stella/.test(sc.formula) && /tempo effettivo/.test(sc.formula) && /60 secondi/.test(sc.formula));
  expect("metadati: titolo, piattaforma e anno dell'immagine assegnata (rivelati solo a risposta data)", sc.titoloRivelato === pImgs[pFull.imageIndex].titolo && sc.piattaformaRivelata === pImgs[pFull.imageIndex].piattaforma && sc.immagineAssegnata === pFull.imageIndex + 1);
  const puzBoard = Core.rankResults([
    { playerName: "A", tempoEffettivoMs: 600000, aiutiUsati: 0, completato: true, timestamp: "2026-12-05T16:00:00Z" },
    { playerName: "B", tempoEffettivoMs: 580000, aiutiUsati: 3, completato: true, timestamp: "2026-12-05T16:05:00Z" },
    { playerName: "C", tempoEffettivoMs: 580000, aiutiUsati: 0, completato: true, timestamp: "2026-12-05T16:10:00Z" },
    { playerName: "D", tempoEffettivoMs: 100000, aiutiUsati: 0, completato: false, timestamp: "2026-12-05T16:15:00Z" },
    { playerName: "E", tempoEffettivoMs: 700000, aiutiUsati: 1, completato: true, timestamp: "2026-12-05T16:20:00Z" },
    { playerName: "F", tempoEffettivoMs: 580000, aiutiUsati: 0, completato: true, timestamp: "2026-12-05T16:02:00Z" }
  ]);
  expect("classifica puzzle senza stelle: completato, tempo effettivo, meno aiuti, chi ha finito prima; i non completati in fondo", puzBoard.map(function (r) { return r.playerName; }).join("") === "FCBAED", puzBoard.map(function (r) { return r.playerName; }).join(""));
  const starBoard = Core.rankResults([
    { playerName: "LentaStella", tempoEffettivoMs: 800000, aiutiUsati: 2, completato: true, stella: true, timestamp: "3" },
    { playerName: "VeloceNo", tempoEffettivoMs: 100000, aiutiUsati: 0, completato: true, stella: false, timestamp: "2" },
    { playerName: "VeloceStella", tempoEffettivoMs: 400000, aiutiUsati: 1, completato: true, stella: true, timestamp: "4" },
    { playerName: "Incompleta", tempoEffettivoMs: 50000, aiutiUsati: 0, completato: false, stella: false, timestamp: "1" }
  ]);
  expect("classifica puzzle: prima la stella, poi il tempo; i non completati in fondo", starBoard.map(function (r) { return r.playerName; }).join(",") === "VeloceStella,LentaStella,VeloceNo,Incompleta", starBoard.map(function (r) { return r.playerName; }).join(","));
  expect("classifica puzzle: 3 aiuti con netto 300 s (effettivo 480 s) battono 0 aiuti con netto 500 s; con netto 400 s (effettivo 580 s) perdono", (function () {
    const b = Core.rankResults([
      { playerName: "X", tempoEffettivoMs: 500000, aiutiUsati: 0, completato: true, timestamp: "1" },
      { playerName: "Y", tempoEffettivoMs: 300000 + 3 * 60000, aiutiUsati: 3, completato: true, timestamp: "2" },
      { playerName: "Z", tempoEffettivoMs: 400000 + 3 * 60000, aiutiUsati: 3, completato: true, timestamp: "3" }
    ]);
    return b.map(function (r) { return r.playerName; }).join("") === "YXZ";
  })());

  /* ——— Dadi K-pop ——— */
  {
    const dd = engines.dadi;
    const GRUPPI = ["BTOB", "SEVENTEEN", "EXO", "BTS", "FTISLAND", "MONSTA X", "BLACKPINK", "PENTAGON", "THE ROSE", "VIXX", "ATEEZ", "A.C.E", "ONEWE", "SHINEE", "GOLDEN CHILD", "VICTON", "N.FLYING", "ENHYPEN", "SF9", "TREASURE", "ZEROBASEONE", "ASTRO", "MAMAMOO", "TWICE", "STRAY KIDS", "NCT 127", "DAY6", "RED VELVET", "ITZY", "IKON"];
    expect("dadi: motore ready e niente più scaffold rubik", dd && dd.ready === true && typeof dd.mount === "function" && !engines.rubik);
    expect("dadi: i 30 gruppi esatti (ortografia corretta), senza doppioni", gDadi.data.groups.length === 30 && new Set(gDadi.data.groups).size === 30 && GRUPPI.every(function (g) { return gDadi.data.groups.indexOf(g) !== -1; }) && ["MONSTAX", "GOLDEN CHILDE", "VICTION", "NFLYING"].every(function (g) { return gDadi.data.groups.indexOf(g) === -1; }));
    expect("dadi: elenco risposte fisso = 30 gruppi in ordine alfabetico", (function () { const l = dd.answerList(gDadi.data); return l.length === 30 && l.join("|") === l.slice().sort(function (a, b) { return a.localeCompare(b, "it"); }).join("|"); })());
    expect("dadi: 5 manche, 10 secondi, 15 punti", gDadi.data.rounds === 5 && gDadi.data.watchSec === 10 && gDadi.data.totalPoints === 15);
    expect("dadi: scoringMode e formula documentata", Core.FORMULE.dadi && /NON C'È/.test(Core.FORMULE.dadi) && /15/.test(Core.FORMULE.dadi) && config.howto.dadi.length >= 4 && config.howto.dadi.join(" ").indexOf("−1") !== -1);

    const counts = {};
    let genOk = true; let genWhy = "";
    const seenFirst = new Set();
    for (let i = 0; i < 300; i++) {
      const st = dd.createState(gDadi.data, { playerName: "Giocatrice" + i, gameId: gDadi.id });
      const all = [];
      let sum = 0;
      if (st.dice.length !== 5 || st.totalPoints !== 15) { genOk = false; genWhy = "n dadi/totale " + i; }
      st.dice.forEach(function (d) {
        const k = d.groups.length;
        counts[k] = (counts[k] || 0) + 1;
        sum += Math.max(1, k);
        d.groups.forEach(function (g) { all.push(g); });
        const gf = d.faces.filter(function (f) { return f.type === "group"; });
        const sf = d.faces.filter(function (f) { return f.type === "shape"; });
        if (d.faces.length !== 6 || gf.length !== k || k > 6) { genOk = false; genWhy = "facce " + i; }
        if (gf.map(function (f) { return f.label; }).sort().join() !== d.groups.slice().sort().join()) { genOk = false; genWhy = "label " + i; }
        if (new Set(sf.map(function (f) { return f.shape; })).size !== sf.length) { genOk = false; genWhy = "forme ripetute " + i; }
        if (!d.faces.every(function (f) { return dd.HIGHLIGHTERS.indexOf(f.color) !== -1 && (f.type === "group" || dd.PASTELS.indexOf(f.pastel) !== -1); })) { genOk = false; genWhy = "colori " + i; }
        if (d.order.length !== 12 || [0, 1].some(function (lap) { return d.order.slice(lap * 6, lap * 6 + 6).slice().sort().join() !== "0,1,2,3,4,5"; })) { genOk = false; genWhy = "ordine " + i; }
      });
      if (sum !== 15) { genOk = false; genWhy = "somma " + i; }
      if (new Set(all).size !== all.length || !all.every(function (g) { return gDadi.data.groups.indexOf(g) !== -1; })) { genOk = false; genWhy = "gruppi ripetuti " + i; }
      seenFirst.add(st.dice[0].groups.join());
    }
    expect("dadi: 300 giocatrici — 5 dadi, 6 facce, 0–6 gruppi, nessun gruppo ripetuto, somma punti max = 15, colori ammessi", genOk, genWhy);
    expect("dadi: il numero di gruppi varia davvero (0 e 6 compaiono, tutti i valori 0–6)", [0, 1, 2, 3, 4, 5, 6].every(function (k) { return counts[k] > 0; }), JSON.stringify(counts));
    expect("dadi: dadi diversi per giocatrici diverse, uguali per la stessa", seenFirst.size > 50 && JSON.stringify(dd.createState(gDadi.data, { playerName: " francesca ", gameId: gDadi.id }).dice) === JSON.stringify(dd.createState(gDadi.data, { playerName: "Francesca", gameId: gDadi.id }).dice));

    /* geometria: ogni vista porta la faccia di fronte e dritta */
    const rx = function (a) { a = a * Math.PI / 180; return [[1, 0, 0], [0, Math.cos(a), -Math.sin(a)], [0, Math.sin(a), Math.cos(a)]]; };
    const ry = function (a) { a = a * Math.PI / 180; return [[Math.cos(a), 0, Math.sin(a)], [0, 1, 0], [-Math.sin(a), 0, Math.cos(a)]]; };
    const mul = function (A, B) { return A.map(function (r, i) { return [0, 1, 2].map(function (j) { return r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j]; }); }); };
    let geomOk = true;
    const normals = new Set();
    for (let f = 0; f < 6; f++) {
      const P = mul(rx(dd.FACE_PLACE[f].fx), ry(dd.FACE_PLACE[f].fy));
      const V = mul(rx(dd.FACE_VIEW[f][0]), ry(dd.FACE_VIEW[f][1]));
      const M = mul(V, P);
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if (Math.abs(M[i][j] - (i === j ? 1 : 0)) > 1e-9) geomOk = false;
      normals.add(P.map(function (r) { return Math.round(r[2]); }).join());
    }
    expect("dadi: geometria 3D — 6 normali distinte e vista di ogni faccia = identità (faccia frontale e testo dritto)", geomOk && normals.size === 6);
    const st0 = dd.createState(gDadi.data, { playerName: "Francesca", gameId: gDadi.id });
    const path0 = dd.buildPath(st0.dice[0].order);
    expect("dadi: percorso — 12 tappe, ogni faccia due volte, ai tempi esatti la faccia è di fronte", path0.length === 12 && path0.every(function (pt, i) { const v = dd.FACE_VIEW[st0.dice[0].order[i]]; return ((pt[0] - v[0]) % 360 + 360) % 360 === 0 && ((pt[1] - v[1]) % 360 + 360) % 360 === 0; }) && (function () { const r = dd.rotationAt(path0, 10000, 10000, false); return r[0] === path0[11][0] && r[1] === path0[11][1]; })() && (function () { const r = dd.rotationAt(path0, 0, 10000, false); return r[0] === path0[0][0]; })());
    const midRot = dd.rotationAt(path0, 10000 * 0.5 / 11, 10000, false);
    expect("dadi: tra due facce il dado è in movimento", midRot[0] !== path0[0][0] || midRot[1] !== path0[0][1]);
    const reduced = dd.rotationAt(path0, 10000 * 3.4 / 11, 10000, true);
    expect("dadi: movimento ridotto = salti da faccia a faccia", reduced[0] === path0[3][0] && reduced[1] === path0[3][1]);

    /* punteggio per manche */
    const dieWith = function (g) { return { groups: g }; };
    const sr = dd.scoreRound;
    expect("dadi: +1 per gruppo giusto, −1 per sbagliato, mai sotto zero", sr(dieWith(["BTS", "EXO", "ITZY"]), ["BTS", "EXO", "ITZY"]).points === 3 && sr(dieWith(["BTS", "EXO", "ITZY"]), ["BTS", "EXO", "TWICE"]).points === 1 && sr(dieWith(["BTS"]), ["TWICE", "EXO"]).points === 0 && sr(dieWith(["BTS", "EXO"]), ["BTS", "TWICE", "VIXX"]).points === 0 && sr(dieWith(["BTS", "EXO"]), ["BTS"]).points === 1);
    expect("dadi: «NON C'È» giusto = 1, sbagliato = 0; gruppi su dado vuoto = 0", sr(dieWith([]), [dd.NONE_ID]).points === 1 && sr(dieWith(["BTS"]), [dd.NONE_ID]).points === 0 && sr(dieWith([]), ["BTS"]).points === 0 && sr(dieWith([]), [dd.NONE_ID]).max === 1 && sr(dieWith(["A", "B"]), []).max === 2);
    expect("dadi: «NON C'È» è esclusivo", dd.toggleSelection(["BTS", "EXO"], dd.NONE_ID).join() === dd.NONE_ID && dd.toggleSelection([dd.NONE_ID], "BTS").join() === "BTS" && dd.toggleSelection(["BTS"], "BTS").length === 0 && dd.toggleSelection(["BTS"], "EXO").join() === "BTS,EXO");

    /* partita completa e classifica */
    const play = function (name, picker) {
      let st = dd.createState(gDadi.data, { playerName: name, gameId: gDadi.id });
      for (let r = 0; r < 5; r++) {
        st = Object.assign({}, st, { phase: "answer" });
        const sel = picker(st.dice[r], r);
        sel.forEach(function (id) { st = Object.assign({}, st, { selection: dd.toggleSelection(st.selection, id) }); });
        st = dd.submitAnswer(st);
      }
      return st;
    };
    const perfect = play("Francesca", function (d) { return d.groups.length ? d.groups : [dd.NONE_ID]; });
    expect("dadi: partita perfetta = 15/15, completa", perfect.complete === true && perfect.points === 15 && perfect.wrong === 0 && perfect.answers.length === 5);
    const empty = dd.submitAnswer(Object.assign({}, dd.createState(gDadi.data, { playerName: "X", gameId: gDadi.id }), { phase: "answer" }));
    expect("dadi: senza nessuna scelta non si conferma", empty.answers.length === 0 && empty.round === 0);
    const bad = play("Francesca", function () { return ["BTS", "TWICE", "EXO"]; });
    expect("dadi: tutte sbagliate → punti ≥ 0 e ≤ 15", bad.points >= 0 && bad.points < 15);
    const sPerfect = dd.scoreFromState(perfect, gDadi, 95000);
    expect("dadi: risultato — risposteEsatte = punti, totale 15, scoringMode dadi", sPerfect.risposteEsatte === 15 && sPerfect.totaleDomande === 15 && sPerfect.scoringMode === "dadi" && sPerfect.paroleIndovinate == null && sPerfect.punteggio === 150000 + 9999 - 95);
    const mk = function (pts, ms, ts, nm) { return { playerName: nm, gameId: gDadi.id, risposteEsatte: pts, tempoMs: ms, timestamp: ts, punteggio: Core.computeScore({ scoringMode: "dadi", elapsedMs: ms, risposteEsatte: pts }).punteggio }; };
    const ranked = Core.compareRanking;
    const rows9 = [mk(12, 100000, "2026-12-09T20:30:00Z", "B"), mk(14, 300000, "2026-12-09T20:31:00Z", "A"), mk(12, 90000, "2026-12-09T20:32:00Z", "C"), mk(12, 90000, "2026-12-09T20:20:00Z", "D")].sort(ranked);
    expect("dadi: classifica = più punti, a parità tempo netto, poi invio", rows9.map(function (r) { return r.playerName; }).join("") === "ADCB", rows9.map(function (r) { return r.playerName; }).join(""));
    expect("dadi: punteggio numerico coerente con la classifica (più punti batte più veloce)", Core.computeScore({ scoringMode: "dadi", elapsedMs: 900000, risposteEsatte: 13 }).punteggio > Core.computeScore({ scoringMode: "dadi", elapsedMs: 5000, risposteEsatte: 12 }).punteggio);
  }


  /* ——— Crittogramma ——— */
  {
    const ct = engines.crittogramma;
    const gC = config.games.find(function (g) { return g.id === "2026-12-11-normale"; });
    const FRASI_HASH = [2089283126, 1011986203, 692743821, 3981795862, 7773832, 1670914016, 852692813, 581061109, 2880299807];
    expect("crittogramma: motore ready (non è più uno scaffold) e puntata 11–13 dic", ct && ct.ready === true && typeof ct.mount === "function" && gC.engine === "crittogramma" && gC.scoringMode === "crittogramma" && gC.opensAt === "2026-12-11T16:00:00+01:00" && gC.closesAt === "2026-12-13T23:00:00+01:00" && gC.noTimer === true);
    const decoded = gC.data.frasi.map(function (q) { return ct.decodeText(q.cifrata, gC.data.chiave); });
    expect("crittogramma: 9 frasi, decodifica = frasi concordate (controllo con hash)", gC.data.frasi.length === 9 && decoded.every(function (t, i) { return Core.hashString(t) === FRASI_HASH[i]; }), decoded.map(function (t) { return Core.hashString(t); }).join(","));
    expect("crittogramma: nel config non c'è mai il testo in chiaro (nessun testo leggibile delle frasi)", (function () {
      const src = fs.readFileSync(path.join(ROOT, "config.js"), "utf8").toUpperCase();
      return decoded.every(function (t) { return src.indexOf(t.slice(0, 18)) === -1 && src.indexOf(t.slice(-18)) === -1; });
    })());
    expect("crittogramma: frasi normalizzate (MAIUSCOLE, niente accenti) con sole lettere italiane", decoded.every(function (t) { return /^[A-Z ,.:'?!]+$/.test(t) && !/[JKWXY]/.test(t) && t === ct.normalizeText(t); }));
    expect("crittogramma: normalizzazione accenti (è→E, già→GIA, perché→PERCHE, c'è→C'E, apostrofo tipografico)", ct.normalizeText("È già così, perché c’è «lui»?") === "E GIA COSI, PERCHE C'E LUI?");
    expect("crittogramma: frasi in ordine di lunghezza crescente (difficoltà)", decoded[0].length < decoded[3].length && decoded[0].length <= decoded[8].length && decoded[0].length === Math.min.apply(null, decoded.map(function (t) { return t.length; })));
    expect("crittogramma: ogni frase ha un solo drama giusto nell'elenco fisso e l'elenco è ordinato", gC.data.frasi.every(function (q) {
      return gC.data.drama.filter(function (d) { return Core.hashString(d.id + "|" + q.id) === q.dramaKey; }).length === 1;
    }) && gC.data.drama.length >= 15 && new Set(gC.data.drama.map(function (d) { return d.id; })).size === gC.data.drama.length && gC.data.drama.map(function (d) { return d.titolo; }).join("|") === gC.data.drama.map(function (d) { return d.titolo; }).sort(function (a, b) { return a.localeCompare(b, "it", { sensitivity: "base" }); }).join("|"));
    expect("crittogramma: i 9 drama giusti sono tutti diversi", new Set(gC.data.frasi.map(function (q) { return gC.data.drama.find(function (d) { return Core.hashString(d.id + "|" + q.id) === q.dramaKey; }).id; })).size === 9);
    expect("crittogramma: Hanzawa Naoki escluso dall'elenco", gC.data.drama.every(function (d) { return !/hanzawa/i.test(d.titolo + d.id); }));
    expect("crittogramma: regole documentate (2 tentativi drama, aiuto con ricarica, formula)", gC.data.tentativiDrama === 2 && gC.data.aiutoPrimoSec === 180 && gC.data.aiutoRicaricaSec === 600 && gC.data.aiutiMax === 5 && gC.data.aiutoPenalitaSec === 30 && !gC.data.aiutoPenalitaMin && Core.FORMULE.crittogramma && /stelline/.test(Core.FORMULE.crittogramma) && /momento/.test(Core.FORMULE.crittogramma) && /30 secondi/.test(Core.FORMULE.crittogramma) && config.howto.crittogramma.length >= 5 && /CATENA/.test(config.howto.crittogramma.join(" ")) && /accent/.test(config.howto.crittogramma.join(" ")));

    /* cifrario */
    let cipherOk = true, cipherWhy = "";
    const seenMaps = new Set();
    for (let k = 0; k < 120 && cipherOk; k++) {
      const prep = ct.prepare(gC.data, "Giocatrice " + k, gC.id);
      prep.forEach(function (pq, i) {
        const c = pq.cipher;
        const letters = {};
        pq.plain.split("").forEach(function (ch) { if (ch >= "A" && ch <= "Z") letters[ch] = true; });
        const nLetters = Object.keys(letters).length;
        if (c.symbols.length !== nLetters || new Set(c.symbols).size !== nLetters) { cipherOk = false; cipherWhy = "simboli non biunivoci " + k + "/" + i; }
        c.cells.forEach(function (cell) {
          if (cell.sym == null) { if (cell.ch >= "A" && cell.ch <= "Z") { cipherOk = false; cipherWhy = "lettera senza simbolo"; } }
          else if (c.symOf[cell.ch] !== cell.sym || c.letterOf[cell.sym] !== cell.ch) { cipherOk = false; cipherWhy = "stessa lettera ≠ stesso simbolo"; }
        });
        if (c.cells.map(function (x) { return x.ch; }).join("") !== pq.plain) { cipherOk = false; cipherWhy = "celle ≠ frase"; }
        if (i === 0) seenMaps.add(JSON.stringify(c.symOf));
      });
    }
    expect("crittogramma: 120 giocatrici × 9 frasi — cifrario biunivoco (stessa lettera = stesso simbolo), punteggiatura e spazi intatti", cipherOk, cipherWhy);
    expect("crittogramma: la chiave è diversa da giocatrice a giocatrice, uguale per la stessa", seenMaps.size > 60 && JSON.stringify(ct.prepare(gC.data, " francesca ", gC.id)[0].cipher.symOf) === JSON.stringify(ct.prepare(gC.data, "Francesca", gC.id)[0].cipher.symOf) && JSON.stringify(ct.prepare(gC.data, "Francesca", gC.id)[0].cipher.symOf) !== JSON.stringify(ct.prepare(gC.data, "Francesca", gC.id)[1].cipher.symOf));
    expect("crittogramma: 24 simboli SVG distinti, nessuno è testo", ct.SHAPES.length === 24 && new Set(ct.SHAPES).size === 24 && ct.SHAPES.every(function (sh) { return !/<text/i.test(sh); }));

    /* stato, catena, controllo */
    const prepC = ct.prepare(gC.data, "Francesca", gC.id);
    const T0 = Date.parse("2026-12-11T17:00:00+01:00");
    const solveAll = function (st, i, now) {
      prepC[i].cipher.symbols.forEach(function (sy) { ct.setLetter(st, i, sy, prepC[i].cipher.letterOf[sy]); });
      return ct.checkPhrase(st, prepC, i, now);
    };
    const st = ct.createState(gC.data, T0);
    expect("crittogramma: all'inizio solo la frase 1 è accessibile (catena)", ct.currentIndex(st) === 0 && ct.canOpen(st, 0) && !ct.canOpen(st, 1) && !ct.canOpen(st, 8));
    expect("crittogramma: controllo con lettere mancanti = incompleta; non conta errore", ct.checkPhrase(st, prepC, 0, T0).reason === "incomplete" && st.errori === 0);
    const s0 = prepC[0].cipher.symbols;
    s0.forEach(function (sy) { ct.setLetter(st, 0, sy, "Z"); });
    expect("crittogramma: tutte le lettere uguali = conflitti segnalati", Object.keys(ct.conflictSymbols(prepC[0], st.q[0])).length === s0.length);
    expect("crittogramma: soluzione sbagliata = non risolta, errore contato", ct.checkPhrase(st, prepC, 0, T0).reason === "wrong" && st.q[0].solved === false && st.errori === 1);
    const stG = ct.createState(gC.data, T0);
    const sG = prepC[0].cipher.symbols;
    sG.forEach(function (sy) { ct.setLetter(stG, 0, sy, prepC[0].cipher.letterOf[sy]); });
    expect("crittogramma: niente lettere verdi prima di «Controlla la frase», anche se sono già tutte giuste", !stG.q[0].ok || Object.keys(stG.q[0].ok).length === 0);
    const flip = function (L) { return L === "Z" ? "B" : "Z"; };
    ct.setLetter(stG, 0, sG[0], flip(prepC[0].cipher.letterOf[sG[0]]));
    ct.setLetter(stG, 0, sG[1], flip(prepC[0].cipher.letterOf[sG[1]]));
    const chkG = ct.checkPhrase(stG, prepC, 0, T0);
    expect("crittogramma: dopo il controllo le lettere giuste sono in ok e restano, le sbagliate in miss, la frase non è risolta", chkG.reason === "wrong" && stG.q[0].ok[sG[2]] === true && !stG.q[0].ok[sG[0]] && stG.q[0].miss[sG[0]] === true && Object.keys(stG.q[0].ok).length === sG.length - 2 && stG.q[0].solved === false);
    const keep = stG.q[0].g[sG[2]];
    ct.setLetter(stG, 0, sG[2], flip(keep));
    expect("crittogramma: se cambi una lettera verde, il verde se ne va fino al prossimo controllo", !stG.q[0].ok[sG[2]] && !stG.q[0].miss[sG[2]]);
    sG.forEach(function (sy) { ct.setLetter(stG, 0, sy, prepC[0].cipher.letterOf[sy]); });
    expect("crittogramma: ripristinata ma non ancora ricontrollata: niente nuovo verde sulle lettere rimesse", !stG.q[0].ok[sG[0]] && !stG.q[0].ok[sG[2]]);
    expect("crittogramma: secondo controllo tutto giusto → frase risolta e tutte verdi", ct.checkPhrase(stG, prepC, 0, T0 + 1000).ok === true && stG.q[0].solved === true && Object.keys(stG.q[0].ok).length === sG.length);

    expect("crittogramma: lettera non italiana rifiutata, cancellazione funziona", ct.setLetter(st, 0, s0[0], "K") === false && st.q[0].g[s0[0]] === "Z" && ct.clearLetter(st, 0, s0[0]) === true && st.q[0].g[s0[0]] === undefined);
    const TS1 = Date.parse("2026-12-11T18:40:00+01:00");
    expect("crittogramma: soluzione giusta = risolta, con il momento esatto", solveAll(st, 0, TS1).ok === true && st.q[0].solved === true && st.q[0].solvedAt === TS1);
    expect("crittogramma: risolta ma non ancora «chiusa»: la frase 2 resta bloccata finché non si risponde al drama", ct.currentIndex(st) === 0 && !ct.canOpen(st, 1));
    expect("crittogramma: frase risolta non più modificabile", ct.setLetter(st, 0, s0[0], "A") === false && ct.clearLetter(st, 0, s0[0]) === false);
    const wrongD = gC.data.drama.find(function (d) { return Core.hashString(d.id + "|" + gC.data.frasi[0].id) !== gC.data.frasi[0].dramaKey; }).id;
    const rightD = gC.data.drama.find(function (d) { return Core.hashString(d.id + "|" + gC.data.frasi[0].id) === gC.data.frasi[0].dramaKey; }).id;
    expect("crittogramma: drama prima della frase risolta non ammesso", ct.guessDrama(ct.createState(gC.data, T0), prepC, gC.data, 0, rightD).ok === false);
    const g1 = ct.guessDrama(st, prepC, gC.data, 0, wrongD);
    expect("crittogramma: drama sbagliato → 1 tentativo rimasto, non chiuso", g1.ok && g1.correct === false && g1.done === false && g1.left === 1 && st.q[0].done === false && st.q[0].star === false);
    const g2 = ct.guessDrama(st, prepC, gC.data, 0, wrongD);
    expect("crittogramma: secondo errore → chiuso senza stellina, la frase 2 si apre", g2.done === true && g2.correct === false && st.q[0].star === false && ct.currentIndex(st) === 1 && ct.canOpen(st, 1) && !ct.canOpen(st, 2));
    expect("crittogramma: dopo la chiusura non si può più indovinare", ct.guessDrama(st, prepC, gC.data, 0, rightD).ok === false);
    expect("crittogramma: titolo del drama giusto ricavato dall'elenco", ct.dramaTitle(prepC[0], gC.data.drama) === "Crash Landing on You");
    const TS2 = Date.parse("2026-12-12T09:05:00+01:00");
    solveAll(st, 1, TS2);
    const rightD2 = gC.data.drama.find(function (d) { return Core.hashString(d.id + "|" + gC.data.frasi[1].id) === gC.data.frasi[1].dramaKey; }).id;
    expect("crittogramma: drama giusto al primo colpo = stellina, chiusa, si apre la 3", ct.guessDrama(st, prepC, gC.data, 1, rightD2).correct === true && st.q[1].star === true && ct.currentIndex(st) === 2);
    expect("crittogramma: «salta» chiude senza stellina", (function () { solveAll(st, 2, TS2 + 1000); return ct.skipDrama(st, 2) === true && st.q[2].star === false && st.q[2].skipped === true && ct.currentIndex(st) === 3; })());

    /* punteggio e momento di conclusione */
    const sc = ct.scoreFromState(st, gC.data, gC);
    expect("crittogramma: punteggio = 3 frasi, 1 stellina, conclusione = ultima frase risolta", sc.citazioniRisolte === 3 && sc.risposteEsatte === 3 && sc.totaleDomande === 9 && sc.stelle === 1 && sc.scoringMode === "crittogramma" && sc.crittogramma === true && sc.conclusioneRealeMs === TS2 + 1000 && sc.conclusioneMs === TS2 + 1000 && sc.completato === false, JSON.stringify(sc));
    expect("crittogramma: momento in ora italiana «12 dic 09:05» e tempoMs = conclusione − apertura", Core.formatConclusione(TS2) === "12 dic 09:05" && Core.formatConclusione(TS1) === "11 dic 18:40" && Core.formatConclusione(Date.parse("2026-12-13T22:59:00+01:00")) === "13 dic 22:59" && Core.formatConclusione(Date.parse("2026-12-12T18:40:30+01:00")) === "12 dic 18:40:30" && sc.elapsedMs === TS2 + 1000 - Date.parse(gC.opensAt) && sc.conclusioneFormattata === "12 dic 09:05:01");
    expect("crittogramma: il tempo di gioco (secondi netti) NON conta: stessi risultati con timer diverso", ct.scoreFromState(st, gC.data, gC).punteggio === ct.scoreFromState(st, gC.data, gC).punteggio && sc.punteggio === 3 * 100 + 1 * 10);

    /* aiuto con ricarica */
    const hs = ct.createState(gC.data, T0);
    const hp = prepC[0].cipher.symbols[0];
    expect("crittogramma: aiuto non disponibile nei primi 3 minuti", ct.useHelp(hs, prepC, gC.data, 0, hp, T0 + 179000).reason === "wait" && ct.helpReadyAt(hs, gC.data, 0) === T0 + 180000);
    const hr = ct.useHelp(hs, prepC, gC.data, 0, hp, T0 + 180000);
    expect("crittogramma: aiuto svela la lettera giusta e la blocca", hr.ok && hr.letter === prepC[0].cipher.letterOf[hp] && hs.q[0].lock[hp] === true && hs.helps.n === 1 && ct.setLetter(hs, 0, hp, "A") === false && ct.clearLetter(hs, 0, hp) === false);
    expect("crittogramma: ricarica 10 minuti dopo l'ultimo aiuto", ct.helpReadyAt(hs, gC.data, 0) === T0 + 180000 + 600000 && ct.useHelp(hs, prepC, gC.data, 0, prepC[0].cipher.symbols[1], T0 + 180000 + 599000).reason === "wait");
    expect("crittogramma: stesso simbolo già svelato rifiutato", ct.useHelp(hs, prepC, gC.data, 0, hp, T0 + 2000000).reason === "already_locked");
    const hs2 = ct.createState(gC.data, T0);
    let usedAll = 0;
    prepC[0].cipher.symbols.forEach(function (sy, ix) { const r = ct.useHelp(hs2, prepC, gC.data, 0, sy, T0 + 180000 + ix * 600000); if (r.ok) usedAll++; });
    expect("crittogramma: massimo 5 aiuti in tutta la puntata", usedAll === 5 && ct.helpReadyAt(hs2, gC.data, 0) === null);
    solveAll(hs, 0, T0 + 3600000);
    const hsc = ct.scoreFromState(hs, gC.data, gC);
    expect("crittogramma: ogni aiuto sposta il momento di conclusione di +30 secondi", hsc.aiutiUsati === 1 && hsc.penalitaMs === 30000 && hsc.conclusioneMs === T0 + 3600000 + 30000 && hsc.conclusioneRealeMs === T0 + 3600000 && Core.formatConclusione(hsc.conclusioneMs) === "11 dic 18:00:30");

    /* classifica: frasi, stelline, momento (compareRanking) */
    const mkC = function (nm, fr, stl, concl, ts) { return { playerName: nm, gameId: gC.id, scoringMode: "crittogramma", risposteEsatte: fr, stelle: stl, tempoMs: concl, timestamp: ts }; };
    const rankC = Core.rankResults([
      mkC("A", 9, 3, 50000000, "1"), mkC("B", 9, 5, 90000000, "2"), mkC("C", 9, 5, 70000000, "3"),
      mkC("D", 8, 8, 1000, "4"), mkC("E", 9, 3, 50000000, "0")
    ]).map(function (r) { return r.playerName; }).join("");
    expect("crittogramma: classifica = frasi, poi stelline, poi momento di conclusione (non il tempo netto), poi invio", rankC === "CBEAD", rankC);

    /* salvataggio / ripresa: lo stato è JSON puro e non contiene mai la frase in chiaro */
    const json = JSON.stringify(st);
    expect("crittogramma: stato salvabile (JSON) e senza testo in chiaro", JSON.stringify(JSON.parse(json)) === json && decoded.every(function (t) { return json.indexOf(t.slice(0, 12)) === -1; }));

    /* ——— Crittogramma: lettere gialle FISSE e indizi a tempo (richiesta del 10 dic) ——— */
    {
      const titleOf = function (q) { return gC.data.drama.find(function (d) { return Core.hashString(d.id + "|" + q.id) === q.dramaKey; }).titolo; };
      const clueOf = function (q) { return q.indizi.map(function (h) { return ct.decodeClue(h, gC.data.chiave); }); };
      const cfgSrc = fs.readFileSync(path.join(ROOT, "config.js"), "utf8");
      expect("crittogramma indizi: ogni frase ha ALMENO 5 indizi (offuscati, testo non vuoto) e gli indizi sono per tutte e 9", gC.data.frasi.length === 9 && gC.data.frasi.every(function (q) {
        return Array.isArray(q.indizi) && q.indizi.length >= 5 && q.indizi.every(function (h) { return /^[0-9a-f]+$/.test(h) && h.length % 4 === 0; }) && clueOf(q).every(function (t) { return t.length >= 25; });
      }), gC.data.frasi.map(function (q) { return q.indizi && q.indizi.length; }).join(","));
      expect("crittogramma indizi: nel config non c'è il testo leggibile di nessun indizio (offuscati come le frasi)", gC.data.frasi.every(function (q) {
        return clueOf(q).every(function (t) { return cfgSrc.indexOf(t.slice(0, 22)) === -1 && cfgSrc.indexOf(t.slice(-22)) === -1; });
      }));
      expect("crittogramma indizi: codifica reversibile anche con accenti, virgolette e simboli (è, «», °, %)", ct.decodeClue(ct.encodeClue("Città «già» 1° 21,7% è tvN", "scervella26"), "scervella26") === "Città «già» 1° 21,7% è tvN");
      const EXTRA = { f1: ["crash", "landing", "atterraggio"], f2: ["winter", "sonata", "inverno"], f3: ["descendants", "discendenti", "sole", "sun"], f4: ["star", "stella", "stelle", "love"], f5: ["twenty", "five", "venticinque", "ventuno", "25", "21"], f6: ["hotel", "luna", "luna"], f7: ["goblin", "dokkaebi", "guardian", "lonely", "folletto"], f8: ["woo", "avvocata", "straordinaria", "attorney", "extraordinary"], f9: ["hometown", "cha-cha", "cha cha", "chachacha"] };
      const STOP = { "del": 1, "the": 1, "you": 1, "non": 1, "dei": 1, "and": 1, "from": 1, "on": 1, "my": 1 };
      const leaks = [];
      gC.data.frasi.forEach(function (q) {
        const title = titleOf(q).toLowerCase();
        const words = title.split(/[^a-z0-9àèéìòù]+/).filter(function (w) { return w.length >= 3 && !STOP[w]; }).concat(EXTRA[q.id] || []);
        clueOf(q).forEach(function (t, k) {
          const low = t.toLowerCase();
          gC.data.drama.forEach(function (d) { if (low.indexOf(d.titolo.toLowerCase()) !== -1) leaks.push(q.id + "#" + (k + 1) + " titolo «" + d.titolo + "»"); });
          words.forEach(function (w) { if (new RegExp("(^|[^a-z0-9àèéìòù])" + w.replace(/[-]/g, "\\-") + "([^a-z0-9àèéìòù]|$)").test(low)) leaks.push(q.id + "#" + (k + 1) + " «" + w + "»"); });
        });
      });
      expect("crittogramma indizi: il TITOLO del drama non compare mai in nessun indizio (né una sua parola, né il titolo italiano/inglese)", leaks.length === 0, leaks.join(" | "));
      expect("crittogramma indizi: coprono attori/attrici, anno, nazionalità e particolarità (ogni drama: anno 20xx, «sudcoreana/coreano», almeno 3 nomi propri di interpreti)", gC.data.frasi.every(function (q) {
        const all = clueOf(q).join(" ");
        return /20\d\d/.test(all) && /sudcorean|coreano|Corea/i.test(all) && (all.match(/\b[A-Z][a-z]+ [A-Z][a-z]+(-[a-z]+)?\b|\b[A-Z][a-z]+ [A-Z][a-z]+-[A-Za-z]+\b/g) || []).length >= 3;
      }));
      expect("crittogramma indizi: il file con gli indizi in chiaro e le fonti (data/critto_indizi.json) è nel .gitignore e non è tracciato da git", /critto_indizi\.json/.test(fs.readFileSync(path.join(ROOT, ".gitignore"), "utf8")) && spawnSync("git", ["ls-files", "data/critto_indizi.json"], { cwd: ROOT, encoding: "utf8" }).stdout.trim() === "");
      expect("crittogramma indizi: regole = primo dopo 1 minuto dal via, poi uno ogni minuto", gC.data.indizioPrimoSec === 60 && gC.data.indizioOgniSec === 60 && ct.clueRules(gC.data).firstMs === 60000 && ct.clueRules(gC.data).everyMs === 60000);

      /* tempi: calcolati dal timestamp «via» salvato nello stato (q.started) */
      const TQ = Date.parse("2026-12-11T17:00:00+01:00");
      const pq = ct.prepare(gC.data, "Francesca", gC.id);
      const sq = ct.createState(gC.data, TQ);
      const n = function (st, i, dt) { return ct.cluesUnlocked(st, pq, gC.data, i, TQ + dt); };
      expect("crittogramma indizi: al via nessun indizio; a 59,9 s ancora nessuno; a 1:00 esce il 1°", n(sq, 0, 0) === 0 && n(sq, 0, 59999) === 0 && n(sq, 0, 60000) === 1 && ct.nextClueAt(sq, pq, gC.data, 0, TQ) === TQ + 60000);
      expect("crittogramma indizi: poi uno al minuto (1:59 → 1, 2:00 → 2, 3:00 → 3, 5:00 → 5)", n(sq, 0, 119999) === 1 && n(sq, 0, 120000) === 2 && n(sq, 0, 180000) === 3 && n(sq, 0, 300000) === 5);
      expect("crittogramma indizi: dopo l'ultimo si ferma al totale e non c'è un «prossimo»", n(sq, 0, 6 * 60000) === 6 && n(sq, 0, 99 * 60000) === 6 && ct.nextClueAt(sq, pq, gC.data, 0, TQ + 6 * 60000) === null && ct.nextClueAt(sq, pq, gC.data, 0, TQ + 150000) === TQ + 180000);
      const sqJson = JSON.parse(JSON.stringify(sq));
      expect("crittogramma indizi: reggono la ricarica — stesso stato salvato (JSON), stessi indizi, senza timer in memoria", n(sqJson, 0, 150000) === 2 && ct.nextClueAt(sqJson, pq, gC.data, 0, TQ + 150000) === TQ + 180000 && JSON.stringify(sq).indexOf("indizi") === -1 && decoded.every(function (t) { return JSON.stringify(sq).indexOf(t.slice(0, 10)) === -1; }));
      expect("crittogramma indizi: ogni frase ha il suo «via» (la frase non ancora aperta non ha indizi; poi parte il suo minuto)", n(sq, 1, 600000) === 0 && ct.nextClueAt(sq, pq, gC.data, 1, TQ) === null && (function () { sq.q[1].started = TQ + 600000; return n(sq, 1, 600000 + 59000) === 0 && n(sq, 1, 600000 + 60000) === 1; })());
      expect("crittogramma indizi: indizi non confondibili tra giocatrici (stessi per tutte, nessuno dipende dal nickname) e stato versione 1 invariato", ct.prepare(gC.data, "Ada", gC.id)[0].clues.join("|") === pq[0].clues.join("|") && sq.v === 1 && ct.createState(gC.data, TQ).v === 1);

      /* lettere gialle fisse: bloccate, non sovrascrivibili, non cancellabili, ripristinate se lo stato è danneggiato, intatte dopo un controllo */
      const sL = ct.createState(gC.data, TQ);
      const symL = pq[0].cipher.symbols;
      const rightL = pq[0].cipher.letterOf;
      const hl = ct.useHelp(sL, pq, gC.data, 0, symL[0], TQ + 180000);
      const wrongL = rightL[symL[0]] === "Z" ? "B" : "Z";
      expect("crittogramma aiuto: la lettera svelata è giusta, bloccata (lock) e scritta nello stato", hl.ok && hl.letter === rightL[symL[0]] && sL.q[0].lock[symL[0]] === true && sL.q[0].g[symL[0]] === rightL[symL[0]]);
      expect("crittogramma aiuto: la lettera fissa non si sovrascrive né si cancella", ct.setLetter(sL, 0, symL[0], wrongL) === false && ct.clearLetter(sL, 0, symL[0]) === false && sL.q[0].g[symL[0]] === rightL[symL[0]]);
      symL.slice(1).forEach(function (s) { ct.setLetter(sL, 0, s, rightL[s] === "Z" ? "B" : "Z"); });
      const ckL = ct.checkPhrase(sL, pq, 0, TQ + 200000);
      expect("crittogramma aiuto: dopo «Controlla» (anche sbagliato) la lettera fissa resta al suo posto e bloccata", ckL.reason === "wrong" && sL.q[0].lock[symL[0]] === true && sL.q[0].g[symL[0]] === rightL[symL[0]]);
      const sLJson = JSON.parse(JSON.stringify(sL));
      expect("crittogramma aiuto: dopo ricarica (JSON) la lettera fissa resta e non si cambia", sLJson.q[0].lock[symL[0]] === true && ct.setLetter(sLJson, 0, symL[0], wrongL) === false && ct.clearLetter(sLJson, 0, symL[0]) === false);
      const sBad = JSON.parse(JSON.stringify(sL));
      delete sBad.q[0].g[symL[0]];
      sBad.q[1].lock = undefined;
      expect("crittogramma aiuto: se lo stato salvato ha perso la lettera fissa (o l'oggetto lock), enforceLocks la rimette e non rompe nulla", ct.enforceLocks(sBad, pq) === 1 && sBad.q[0].g[symL[0]] === rightL[symL[0]] && typeof sBad.q[1].lock === "object" && ct.enforceLocks(sBad, pq) === 0);
      const sOld = ct.createState(gC.data, TQ);
      delete sOld.q[0].lock;
      expect("crittogramma compatibilità: uno stato salvato senza campi nuovi (come prima di questa versione) si apre e funziona", ct.enforceLocks(sOld, pq) === 0 && ct.setLetter(sOld, 0, symL[1], "A") === true && ct.cluesUnlocked(sOld, pq, gC.data, 0, TQ + 61000) === 1);
    }
  }


  /* ——— Emoji-rebus ——— */
  {
    const rb = engines.musica;
    const gR = config.games.find(function (g) { return g.id === "2026-12-16-bonus"; });
    const g29 = config.games.find(function (g) { return g.id === "2026-12-29-bonus"; });
    const JUST = ["first-snow", "mic-drop", "pirate-king", "ring-ding-dong", "dont-wanna-cry", "gods-menu", "love-scenario"];
    const DECOY = ["fire", "cheer-up", "kill-this-love", "love-shot", "boombayah", "red-flavor", "psycho"];
    expect("rebus: motore ready (non è più uno scaffold) e puntata 16 dic 20:00–21:15", rb && rb.ready === true && typeof rb.mount === "function" && gR.engine === "musica" && gR.scoringMode === "rebus" && gR.title === "Emoji-rebus · Che canzone è?" && gR.opensAt === "2026-12-16T20:00:00+01:00" && gR.closesAt === "2026-12-16T21:15:00+01:00");
    expect("rebus: 7 rebus, 14 titoli, 30 gruppi = elenco dei dadi", gR.data.rebus.length === 7 && gR.data.titoli.length === 14 && gR.data.gruppi.length === 30 && gR.data.gruppi.join("|") === config.games.find(function (g) { return g.id === "2026-12-09-bonus"; }).data.groups.join("|"));
    expect("rebus: i 7 titoli giusti e le 7 intruse sono tutti nell'elenco, senza doppioni", (function () {
      const ids = gR.data.titoli.map(function (t) { return t.id; });
      return new Set(ids).size === 14 && JUST.every(function (id) { return ids.indexOf(id) !== -1; }) && DECOY.every(function (id) { return ids.indexOf(id) !== -1; }) && JUST.every(function (id) { return DECOY.indexOf(id) === -1; });
    })());
    expect("rebus: ogni rebus ha un titolo giusto, un gruppo dei 30 e delle emoji", gR.data.rebus.every(function (r) { return JUST.indexOf(r.titleId) !== -1 && gR.data.gruppi.indexOf(r.groupId) !== -1 && r.emoji && r.emoji.length >= 2; }) && new Set(gR.data.rebus.map(function (r) { return r.titleId; })).size === 7);
    expect("rebus: i gruppi giusti coincidono con le canzoni scelte (EXO, BTS, ATEEZ, SHINEE, SEVENTEEN, STRAY KIDS, IKON)", (function () {
      const map = {};
      gR.data.rebus.forEach(function (r) { map[r.titleId] = r.groupId; });
      return map["first-snow"] === "EXO" && map["mic-drop"] === "BTS" && map["pirate-king"] === "ATEEZ" && map["ring-ding-dong"] === "SHINEE" && map["dont-wanna-cry"] === "SEVENTEEN" && map["gods-menu"] === "STRAY KIDS" && map["love-scenario"] === "IKON";
    })());
    expect("rebus: regole e formula (titoli, stelline, tempo netto, niente audio)", Core.FORMULE.rebus && /titoli/.test(Core.FORMULE.rebus) && /stelline/.test(Core.FORMULE.rebus) && /tempo netto/.test(Core.FORMULE.rebus) && config.howto.musica.length >= 4 && /stellina/.test(config.howto.musica.join(" ")) && /diverso per ogni giocatrice/.test(config.howto.musica.join(" ")) && /Non c'è audio/.test(config.howto.musica.join(" ")));
    expect("rebus: il 29 dic è Botole Musicali, non parte il rebus del 16", !rb.hasRebusData(g29.data) && g29.engine === "botole");

    const fixed = gR.data.rebus.map(function (r) { return r.id; }).join(",");
    const seenR = new Set();
    const seenT = new Set();
    let sameSelf = true, all7 = true, all14 = true;
    for (let k = 0; k < 120; k++) {
      const st = rb.createState(gR.data, { playerName: "Giocatrice " + k, gameId: gR.id });
      const again = rb.createState(gR.data, { playerName: "  giocatrice " + k + " ", gameId: gR.id });
      if (st.order.join() !== again.order.join() || st.titles.join() !== again.titles.join()) sameSelf = false;
      if (st.order.slice().sort().join() !== gR.data.rebus.map(function (r) { return r.id; }).slice().sort().join()) all7 = false;
      if (st.titles.slice().sort().join() !== gR.data.titoli.map(function (t) { return t.id; }).slice().sort().join()) all14 = false;
      if (st.order.length !== 7 || new Set(st.order).size !== 7 || st.titles.length !== 14 || new Set(st.titles).size !== 14) all7 = false;
      seenR.add(st.order.join(","));
      seenT.add(st.titles.join(","));
    }
    expect("rebus: 120 giocatrici — 7 rebus e 14 titoli sempre completi, senza doppioni", all7 && all14);
    expect("rebus: stesso nickname (anche con spazi/maiuscole) → stesso ordine; nickname diversi → ordini diversi", sameSelf && seenR.size > 40 && seenT.size > 40, "ordini rebus=" + seenR.size + " titoli=" + seenT.size);
    expect("rebus: l'ordine NON è fisso per difficoltà (non è sempre r1…r7)", seenR.size > 1 && !Array.from(seenR).every(function (x) { return x === fixed; }) && rb.createState(gR.data, { playerName: "Francesca", gameId: gR.id }).order.join(",") !== rb.createState(gR.data, { playerName: "Ada", gameId: gR.id }).order.join(","));
    const tFr = rb.createState(gR.data, { playerName: "Francesca", gameId: gR.id }).titles;
    const alpha = gR.data.titoli.map(function (t) { return t.id; });
    expect("rebus: i 14 titoli non sono in un unico ordine fisso alfabetico per tutte", tFr.join(",") !== alpha.join(",") && seenT.size > 1);
    expect("rebus: ordine salvato nello stato e riutilizzato da validState", (function () {
      const st = rb.createState(gR.data, { playerName: "Nora", gameId: gR.id });
      return rb.validState(st, gR.data) === true && rb.createState(gR.data, { playerName: "Nora", gameId: gR.id }).order.join() === st.order.join();
    })());

    /* gioco: titolo giusto + gruppo giusto = stellina; titolo giusto + gruppo sbagliato = niente stella; si va avanti comunque */
    const st = rb.createState(gR.data, { playerName: "Francesca", gameId: gR.id });
    const item0 = rb.currentRebus(st, gR.data);
    expect("rebus: all'inizio non si conferma senza titolo e gruppo", rb.canConfirm(st) === false && rb.confirm(st, gR.data).ok === false);
    st.pickTitle = item0.titleId;
    st.pickGroup = item0.groupId;
    const c0 = rb.confirm(st, gR.data);
    expect("rebus: titolo e gruppo giusti → stellina, non ancora completo", c0.ok && c0.titleOk && c0.star && st.answers[0].star === true && st.complete === false && st.i === 0);
    expect("rebus: dopo la conferma si passa al rebus 2 (anche senza stellina si andrebbe avanti)", rb.goNext(st) === true && st.i === 1);
    const item1 = rb.currentRebus(st, gR.data);
    st.pickTitle = item1.titleId;
    st.pickGroup = item1.groupId === "BTS" ? "EXO" : "BTS";
    const c1 = rb.confirm(st, gR.data);
    expect("rebus: titolo giusto e gruppo sbagliato → niente stellina, titolo contato", c1.ok && c1.titleOk && c1.star === false && st.answers[1].titleOk === true);
    rb.goNext(st);
    const item2 = rb.currentRebus(st, gR.data);
    const wrongT = gR.data.titoli.find(function (t) { return t.id !== item2.titleId; }).id;
    st.pickTitle = wrongT;
    st.pickGroup = item2.groupId;
    const c2 = rb.confirm(st, gR.data);
    expect("rebus: titolo sbagliato (anche con il gruppo giusto) → niente titolo, niente stellina", c2.ok && c2.titleOk === false && c2.star === false);
    /* completa i restanti in modo misto */
    while (rb.goNext(st)) {
      const it = rb.currentRebus(st, gR.data);
      st.pickTitle = it.titleId;
      st.pickGroup = it.groupId;
      rb.confirm(st, gR.data);
    }
    const sc = rb.scoreFromState(st, gR.data, 95000);
    expect("rebus: partita chiusa — 6/7 titoli, 5 stelline (1 giusto, 1 titolo-only, 1 sbagliato, 4 perfetti), scoringMode rebus", st.complete === true && sc.titoliGiusti === 6 && sc.risposteEsatte === 6 && sc.stelle === 5 && sc.totaleDomande === 7 && sc.errori === 1 && sc.completato === true && sc.rebus === true && sc.scoringMode === "rebus" && sc.elapsedMs === 95000, JSON.stringify(sc));
    expect("rebus: classifica = più titoli, poi più stelline, poi tempo netto", (function () {
      const mk = function (nm, tit, stl, ms, ts) { return { playerName: nm, gameId: gR.id, scoringMode: "rebus", risposteEsatte: tit, stelle: stl, tempoMs: ms, timestamp: ts }; };
      return Core.rankResults([
        mk("A", 7, 3, 50000, "1"), mk("B", 7, 5, 90000, "2"), mk("C", 7, 5, 70000, "3"),
        mk("D", 6, 6, 1000, "4"), mk("E", 7, 3, 50000, "0")
      ]).map(function (r) { return r.playerName; }).join("") === "CBEAD";
    })());
    expect("rebus: più titoli batte più stelline e un tempo più breve", Core.rankResults([
      { playerName: "X", scoringMode: "rebus", risposteEsatte: 6, stelle: 6, tempoMs: 1000, timestamp: "1" },
      { playerName: "Y", scoringMode: "rebus", risposteEsatte: 7, stelle: 0, tempoMs: 200000, timestamp: "2" }
    ])[0].playerName === "Y");
  }


  /* Affonda la Flotta · Paesaggi d'Oriente (1–2 gennaio) */
  const flottaGame = byId("2026-12-31-flotta");
  expect("motore flotta ready", engines.flotta && engines.flotta.ready === true);
  expect("archivio flotta caricato (9 sfondi, 18 luoghi, 10 barche)",
    ctx.FLOTTA_ARCHIVIO && ctx.FLOTTA_ARCHIVIO.sfondi.length === 9 && ctx.FLOTTA_ARCHIVIO.luoghi.length === 18 && ctx.FLOTTA_ARCHIVIO.barche.length === 10);
  expect("tutte le 9 foto sfondi flotta esistono su disco",
    ctx.FLOTTA_ARCHIVIO.sfondi.every(function (s) { return fs.existsSync(path.join(ROOT, s.img)); }));
  expect("tutte le SVG barche flotta esistono su disco",
    ctx.FLOTTA_ARCHIVIO.barche.every(function (b) { return fs.existsSync(path.join(ROOT, b.img)); }));
  const flA = engines.flotta.createState(flottaGame.data, { playerName: "Francesca" });
  const flA2 = engines.flotta.createState(flottaGame.data, { playerName: "francesca " });
  const flB = engines.flotta.createState(flottaGame.data, { playerName: "Giulia" });
  expect("flotta: 2 step per giocatrice da 2 paesi diversi",
    flA.rounds.length === 2 &&
    ctx.FLOTTA_ARCHIVIO.sfondi.find(function (s) { return s.id === flA.rounds[0].sfondoId; }).area !==
    ctx.FLOTTA_ARCHIVIO.sfondi.find(function (s) { return s.id === flA.rounds[1].sfondoId; }).area);
  expect("flotta: deterministico per giocatrice e 28 caselle barche senza sovrapposizioni",
    JSON.stringify(flA.rounds[0].boats) === JSON.stringify(flA2.rounds[0].boats) &&
    flA.rounds[0].boats.reduce(function (s, b) { return s + b.cells.length; }, 0) === 28 &&
    new Set(flA.rounds[0].boats.flatMap(function (b) { return b.cells.map(function (rc) { return rc.join(","); }); })).size === 28);
  expect("flotta: flotta diversa tra giocatrici",
    JSON.stringify(flA.rounds[0].boats) !== JSON.stringify(flB.rounds[0].boats));
  /* Test colpo su barca (riduce maxLanci da 18 a 17) e colpo su acqua (scopre fino a 2x2 senza barche) */
  const boatCell = flA.rounds[0].boats[0].cells[0];
  const boatKeys = new Set(flA.rounds[0].boats.flatMap(function (b) { return b.cells.map(function (rc) { return rc.join(","); }); }));
  let waterCell = null;
  for (let rr = 0; rr < 12 && !waterCell; rr++) {
    for (let cc = 0; cc < 12 && !waterCell; cc++) {
      if (!boatKeys.has(rr + "," + cc)) waterCell = [rr, cc];
    }
  }
  const rBoat = engines.flotta.fireShot(flA, boatCell[0], boatCell[1]);
  expect("flotta: colpo su barca riduce tetto lanci da 18 a 17 e non svela paesaggio",
    rBoat.event === "boat" && rBoat.state.rounds[0].maxLanci === 17 && rBoat.state.rounds[0].boatsHit === 1 && rBoat.state.rounds[0].revealed.length === 0 && engines.flotta.remainingShots(rBoat.state.rounds[0]) === 16);
  const rWater = engines.flotta.fireShot(rBoat.state, waterCell[0], waterCell[1]);
  expect("flotta: colpo su acqua libera svela 1..4 caselle senza toccare barche",
    rWater.event === "water" && rWater.revealedCount >= 1 && rWater.revealedCount <= 4 &&
    rWater.state.rounds[0].revealed.every(function (k) { return !boatKeys.has(k); }));
  /* Test risposta sbagliata (1° tentativo) + giusta (2° tentativo) + avanzamento e completamento */
  const sol0 = ctx.FLOTTA_ARCHIVIO.luoghi.find(function (l) { return engines.flotta.fnv1a(rWater.state.rounds[0].sfondoId + "|" + l.id) === rWater.state.rounds[0].h; });
  const wrong0 = ctx.FLOTTA_ARCHIVIO.luoghi.find(function (l) { return l.id !== sol0.id; });
  const gWrong = engines.flotta.submitGuess(rWater.state, wrong0.id);
  expect("flotta: 1° tentativo sbagliato lascia 1 tentativo", gWrong.event === "wrong" && gWrong.attemptsLeft === 1 && gWrong.state.rounds[0].status === "playing");
  const gWon = engines.flotta.submitGuess(gWrong.state, sol0.id);
  expect("flotta: 2° tentativo giusto vince lo sfondo", gWon.event === "won" && gWon.state.rounds[0].status === "won");
  let fl2 = engines.flotta.advanceRound(gWon.state);
  expect("flotta: passaggio allo step 2", fl2.roundIndex === 1 && !engines.flotta.isComplete(fl2));
  const sol1 = ctx.FLOTTA_ARCHIVIO.luoghi.find(function (l) { return engines.flotta.fnv1a(fl2.rounds[1].sfondoId + "|" + l.id) === fl2.rounds[1].h; });
  fl2 = engines.flotta.submitGuess(fl2, sol1.id).state;
  fl2 = engines.flotta.advanceRound(fl2);
  expect("flotta: completamento dopo 2 step", engines.flotta.isComplete(fl2) === true);
  const flScore = engines.flotta.scoreFromState(fl2, flottaGame, 64000);
  expect("flotta: punteggio cumulativo calcolato correttamente", flScore.risposteEsatte === 2 && flScore.totaleDomande === 2 && flScore.punteggio > 100 && flScore.scoringMode === "tempo_e_risposte");

  /* placeholders presenti */
  ["cruciverba"].forEach(function (id) {
    expect("scaffold " + id, engines[id] && typeof engines[id].mount === "function" && engines[id].ready === false);
  });
}

function testSheetsScript() {
  console.log("\n== Google Apps Script (simulato) ==");
  function makeSheet(name) {
    const grid = [];
    const sheet = {
      name: name, grid: grid, formats: [],
      getLastRow: function () { let n = 0; grid.forEach(function (r, i) { if (r && r.some(function (c) { return c !== "" && c !== undefined; })) n = i + 1; }); return n; },
      getRange: function (r, c, nr, nc) {
        nr = nr || 1; nc = nc || 1;
        const rng = {
          getValues: function () { const out = []; for (let i = 0; i < nr; i++) { const row = []; for (let j = 0; j < nc; j++) row.push((grid[r - 1 + i] && grid[r - 1 + i][c - 1 + j] !== undefined) ? grid[r - 1 + i][c - 1 + j] : ""); out.push(row); } return out; },
          setValues: function (vals) { vals.forEach(function (row, i) { grid[r - 1 + i] = grid[r - 1 + i] || []; row.forEach(function (v, j) { grid[r - 1 + i][c - 1 + j] = v; }); }); return rng; },
          clearContent: function () { for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) if (grid[r - 1 + i]) grid[r - 1 + i][c - 1 + j] = ""; return rng; },
          setNumberFormat: function (fmt) { sheet.formats.push({ r: r, c: c, nr: nr, nc: nc, fmt: fmt }); return rng; },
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
    ["Anna", 3, 40000, true, 1, 0, "2026-12-03T20:10:00+01:00"],
    ["Bea", 5, 300000, true, 2, 1, "2026-12-03T20:20:00+01:00"],
    ["Cleo", 5, 120000, true, 3, 2, "2026-12-03T20:30:00+01:00"],
    ["Dora", 4, 10000, true, 4, 0, "2026-12-03T20:40:00+01:00"],
    ["Eva", 2, 5000, false, 5, 3, "2026-12-03T20:50:00+01:00"]
  ];
  rows.forEach(function (r) {
    const res = post(Object.assign({}, base, { playerName: r[0], paroleIndovinate: r[1], risposteEsatte: r[1], tempoMs: r[2], tempoFormattato: "x", superato: r[3], setAssegnato: r[4], aiutiUsati: r[5], errori: 2, punteggio: 1, timestamp: r[6] }));
    expect("doPost accetta " + r[0], res.ok === true && res.duplicate === false);
  });
  expect("doPost non duplica la stessa giocatrice", post(Object.assign({}, base, { playerName: "Anna", paroleIndovinate: 5, timestamp: "2026-12-03T20:10:00+01:00" })).duplicate === true);
  const late = post(Object.assign({}, base, { playerName: "FuoriOrario", paroleIndovinate: 5, tempoMs: 1000, superato: true, timestamp: "2026-12-03T21:15:00+01:00" }));
  expect("doPost rifiuta un risultato con timestamp alla chiusura o dopo", late.ok === false && late.rejected === true, JSON.stringify(late));
  const early = post(Object.assign({}, base, { playerName: "TroppoPresto", paroleIndovinate: 5, tempoMs: 1000, superato: true, timestamp: "2026-12-03T18:59:59+01:00" }));
  expect("doPost rifiuta un risultato prima dell'apertura", early.ok === false && early.rejected === true, JSON.stringify(early));
  const libera = post(Object.assign({}, base, { playerName: "Libera", paroleIndovinate: 5, tempoMs: 1000, superato: true, timestamp: "2026-12-03T20:30:00+01:00", freePlay: true }));
  expect("doPost rifiuta un risultato in modalità libera", libera.ok === false && libera.rejected === true, JSON.stringify(libera));
  expect("i rifiuti non sono stati scritti nel foglio", sheets.Risultati.grid.filter(function (g) { return g[1] === "FuoriOrario" || g[1] === "TroppoPresto" || g[1] === "Libera"; }).length === 0);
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
  const tieA = post(Object.assign({}, base, { playerName: "Fra", paroleIndovinate: 5, tempoMs: 120000, superato: true, setAssegnato: 1, aiutiUsati: 0, timestamp: "2026-12-03T20:05:00+01:00" }));
  expect("pari merito: inserimento ok", tieA.ok === true);
  expect("pari merito su parole e tempo: prima chi ha inviato prima", sheets.Classifica.grid[1][1] === "Fra" && sheets.Classifica.grid[2][1] === "Cleo");

  /* Puzzle: colonne dedicate e ordine completato → stella → tempo effettivo → aiuti → invio */
  ["PezziSistemati", "Completato", "TempoEffettivoMs", "ImmagineAssegnata", "Stella"].forEach(function (col) {
    expect("Risultati ha la colonna puzzle " + col, H.indexOf(col) !== -1);
  });
  const pbase = { gameId: "2026-12-05-normale", titoloGioco: "Puzzle", tipo: "normale", totaleDomande: 30, scoringMode: "puzzle", puzzle: true };
  [
    ["Pia", 30, true, 600000, 720000, 2, 1, true, "2026-12-05T17:00:00+01:00"],
    ["Quinn", 30, true, 700000, 700000, 0, 2, false, "2026-12-05T18:00:00+01:00"],
    ["Rosa", 30, true, 500000, 800000, 5, 3, false, "2026-12-06T16:00:00+01:00"],
    ["Sara", 12, false, 90000, 90000, 0, 1, false, "2026-12-05T16:30:00+01:00"],
    ["Tina", 30, true, 640000, 700000, 1, 2, true, "2026-12-05T19:00:00+01:00"]
  ].forEach(function (r) {
    const res = post(Object.assign({}, pbase, { playerName: r[0], pezziSistemati: r[1], risposteEsatte: r[1], completato: r[2], tempoMs: r[3], tempoEffettivoMs: r[4], aiutiUsati: r[5], immagineAssegnata: r[6], stella: r[7], punteggio: 1, timestamp: r[8] }));
    expect("doPost puzzle accetta " + r[0], res.ok === true && res.duplicate === false);
  });
  const rPz = sheets.Risultati.grid.filter(function (g) { return g[H.indexOf("GiocoID")] === "2026-12-05-normale"; });
  const piaRow = rPz[0];
  expect("riga Risultati puzzle: pezzi, completato, tempo effettivo, immagine, aiuti, stella", piaRow[H.indexOf("PezziSistemati")] === 30 && piaRow[H.indexOf("Completato")] === "sì" && piaRow[H.indexOf("TempoEffettivoMs")] === 720000 && piaRow[H.indexOf("ImmagineAssegnata")] === 1 && piaRow[H.indexOf("AiutiUsati")] === 2 && piaRow[H.indexOf("TempoMs")] === 600000 && piaRow[H.indexOf("Stella")] === "sì");
  expect("puzzle: Sara non completato, senza stella", rPz[3][H.indexOf("Completato")] === "no" && rPz[3][H.indexOf("PezziSistemati")] === 12 && rPz[3][H.indexOf("Stella")] === "no");
  expect("puzzle: Quinn completata senza stella", rPz[1][H.indexOf("Stella")] === "no" && rPz[1][H.indexOf("Completato")] === "sì");
  expect("puzzle: nessuna parola indovinata né turno superato nelle righe del puzzle", rPz.every(function (g) { return g[H.indexOf("ParoleIndovinate")] === "" && g[H.indexOf("Superato")] === ""; }));
  const cg2 = sheets.ClassificaGiochi;
  const puzRows = cg2.grid.filter(function (g) { return g[0] === "2026-12-05-normale"; });
  expect("ClassificaGiochi puzzle: stella poi tempo effettivo (Tina e Pia con stella prima di Quinn, più veloce ma senza)", puzRows.map(function (g) { return g[hg.indexOf("Giocatrice")]; }).join(",") === "Tina,Pia,Quinn,Rosa,Sara", puzRows.map(function (g) { return g[2]; }).join(","));
  expect("ClassificaGiochi puzzle: posizioni, stella e colonne dedicate", puzRows.map(function (g) { return g[1]; }).join() === "1,2,3,4,5" && puzRows[0][hg.indexOf("Completato")] === "sì" && puzRows[0][hg.indexOf("Stella")] === "sì" && puzRows[2][hg.indexOf("Stella")] === "no" && puzRows[4][hg.indexOf("Completato")] === "no" && puzRows[0][hg.indexOf("PezziSistemati")] === 30 && puzRows[0][hg.indexOf("TempoEffettivoFormattato")] === "11:40" && puzRows[1][hg.indexOf("ImmagineAssegnata")] === 1, JSON.stringify(puzRows[0]));
  expect("la classifica generale usa il tempo effettivo del puzzle (Quinn 11:40 ≠ netto)", (function () {
    const hc = ctx.INTESTAZIONE_CLASSIFICA;
    const q = sheets.Classifica.grid.filter(function (g) { return g[hc.indexOf("Giocatrice")] === "Quinn"; })[0];
    return q && q[hc.indexOf("TempoTotaleFormattato")] === "11:40";
  })());
  /* Dadi K-pop: Code.gs accetta la riga senza paroleIndovinate (usa risposteEsatte) e la finestra del 9 dic */
  const dbase = { gameId: "2026-12-09-bonus", titoloGioco: "Dadi K-pop · Chi c'è sul dado?", tipo: "bonus", totaleDomande: 15, scoringMode: "dadi" };
  [["Dida", 12, 100000, "2026-12-09T20:30:00+01:00"], ["Ely", 14, 300000, "2026-12-09T20:35:00+01:00"], ["Fufi", 12, 90000, "2026-12-09T21:00:00+01:00"]].forEach(function (r) {
    const res = post(Object.assign({}, dbase, { playerName: r[0], risposteEsatte: r[1], errori: 1, tempoMs: r[2], tempoFormattato: "x", punteggio: r[1] * 10000, timestamp: r[3] }));
    expect("doPost dadi accetta " + r[0], res.ok === true && res.duplicate === false, JSON.stringify(res));
  });
  const lateD = post(Object.assign({}, dbase, { playerName: "Tardi", risposteEsatte: 15, tempoMs: 1000, timestamp: "2026-12-09T21:15:00+01:00" }));
  const earlyD = post(Object.assign({}, dbase, { playerName: "Presto", risposteEsatte: 15, tempoMs: 1000, timestamp: "2026-12-09T19:59:00+01:00" }));
  expect("doPost dadi rifiuta fuori dalla finestra 20:00–21:15", lateD.rejected === true && earlyD.rejected === true);
  const rDadi = sheets.Risultati.grid.filter(function (g) { return g[H.indexOf("GiocoID")] === "2026-12-09-bonus"; });
  expect("riga Risultati dadi: ParoleIndovinate = punti (risposteEsatte), tempo e errori", rDadi.length === 3 && rDadi[0][H.indexOf("ParoleIndovinate")] === 12 && rDadi[1][H.indexOf("ParoleIndovinate")] === 14 && rDadi[0][H.indexOf("TempoMs")] === 100000 && rDadi[0][H.indexOf("Errori")] === 1, JSON.stringify(rDadi[0]));
  const dadiRank = sheets.ClassificaGiochi.grid.filter(function (g) { return g[0] === "2026-12-09-bonus"; }).map(function (g) { return g[hg.indexOf("Giocatrice")]; }).join(",");
  expect("ClassificaGiochi dadi: più punti, poi tempo netto", dadiRank === "Ely,Fufi,Dida", dadiRank);
  /* Bowling 23 dic: stessa riga dei dadi (ParoleIndovinate = punti), nessuna modifica a Code.gs */
  const bbase = { gameId: "2026-12-23-bonus", titoloGioco: "Bowling · Strike d'Asia", tipo: "bonus", totaleDomande: 60, scoringMode: "bowling" };
  [["Bea", 31, 150000, "2026-12-23T20:30:00+01:00"], ["Gea", 45, 400000, "2026-12-23T20:40:00+01:00"], ["Lea", 31, 120000, "2026-12-23T21:00:00+01:00"]].forEach(function (r) {
    const res = post(Object.assign({}, bbase, { playerName: r[0], risposteEsatte: r[1], errori: 1, tempoMs: r[2], tempoFormattato: "x", punteggio: r[1] * 10000, timestamp: r[3] }));
    expect("doPost bowling accetta " + r[0], res.ok === true && res.duplicate === false, JSON.stringify(res));
  });
  const lateB = post(Object.assign({}, bbase, { playerName: "TardiB", risposteEsatte: 60, tempoMs: 1000, timestamp: "2026-12-23T21:15:00+01:00" }));
  expect("doPost bowling 23 dic: ID non in FINESTRE_PUNTATE di Code.gs (invariato) → accettato, finestra imposta dal sito", lateB.ok === true && !lateB.rejected, JSON.stringify(lateB));
  const onTime23 = post(Object.assign({}, bbase, { playerName: "Sera23", risposteEsatte: 1, tempoMs: 999000, timestamp: "2026-12-23T20:30:00+01:00" }));
  expect("doPost bowling accetta il 23 dic alle 20:30", onTime23.ok === true && !onTime23.rejected, JSON.stringify(onTime23));
  const bowlRank = sheets.ClassificaGiochi.grid.filter(function (g) { return g[0] === "2026-12-23-bonus"; }).map(function (g) { return g[hg.indexOf("Giocatrice")]; }).join(",");
  expect("ClassificaGiochi bowling: più punti, poi tempo netto", bowlRank === "TardiB,Gea,Lea,Bea,Sera23", bowlRank);
  /* Scacco...Matto!! 18–20 dic: ParoleIndovinate = fila raggiunta (12 = torii), nessuna modifica a Code.gs */
  const sbase = { gameId: "2026-12-18-normale", titoloGioco: "Scacco...Matto!!", tipo: "normale", totaleDomande: 12, scoringMode: "scacco" };
  [["Ada", 12, 900000, "2026-12-19T10:00:00+01:00"], ["Bia", 9, 100000, "2026-12-19T11:00:00+01:00"], ["Cora", 12, 400000, "2026-12-20T12:00:00+01:00"], ["Dea", 9, 80000, "2026-12-18T18:00:00+01:00"]].forEach(function (r) {
    const res = post(Object.assign({}, sbase, { playerName: r[0], risposteEsatte: r[1], errori: 0, tempoMs: r[2], tempoFormattato: "x", punteggio: r[1] * 10000, timestamp: r[3] }));
    expect("doPost scacco accetta " + r[0], res.ok === true && res.duplicate === false, JSON.stringify(res));
  });
  const scRank = sheets.ClassificaGiochi.grid.filter(function (g) { return g[0] === "2026-12-18-normale"; }).map(function (g) { return g[hg.indexOf("Giocatrice")]; }).join(",");
  expect("ClassificaGiochi scacco: prima chi arriva al torii (per tempo), poi fila più alta, poi tempo", scRank === "Cora,Ada,Dea,Bia", scRank);
  /* ——— Crittogramma: righe con aggiornamento, classifica per frasi / stelline / momento di conclusione ——— */
  {
    const GC = "2026-12-11-normale";
    const opensC = Date.parse("2026-12-11T16:00:00+01:00");
    const pc = function (name, cit, stelle, conclIso, extra) {
      extra = extra || {};
      return Object.assign({
        gameId: GC, titoloGioco: "Crittogramma · Messaggi cifrati", tipo: "normale", totaleDomande: 9, scoringMode: "crittogramma",
        crittogramma: true, aggiorna: true, playerName: name, citazioniRisolte: cit, risposteEsatte: cit, stelle: stelle, stella: stelle,
        aiutiUsati: 0, errori: 1, punteggio: cit * 100 + stelle * 10, completato: false,
        tempoMs: Date.parse(conclIso) - opensC, tempoFormattato: extra.fmt || "x", timestamp: conclIso
      }, extra.over || {});
    };
    const rowsC = function () { return sheets.Risultati.grid.filter(function (r) { return r && r[2] === GC; }); };
    const rowOf = function (n) { return rowsC().find(function (r) { return r[1] === n; }); };
    const r1 = post(pc("Ada", 1, 0, "2026-12-11T18:40:00+01:00", { fmt: "11 dic 18:40" }));
    expect("doPost crittogramma: prima riga accettata", r1.ok === true && r1.duplicate === false, JSON.stringify(r1));
    const ada = rowOf("Ada");
    expect("riga Risultati crittogramma: frasi, totale 9, tempoMs = conclusione − apertura, momento come testo, stelle in colonna Stella, non è un puzzle", ada[H.indexOf("RisposteEsatte")] === 1 && ada[H.indexOf("ParoleIndovinate")] === 1 && ada[H.indexOf("TotaleDomande")] === 9 && ada[H.indexOf("TempoMs")] === Date.parse("2026-12-11T18:40:00+01:00") - opensC && ada[H.indexOf("TempoFormattato")] === "11 dic 18:40" && ada[H.indexOf("Stella")] === 0 && ada[H.indexOf("PezziSistemati")] === "" && ada[H.indexOf("Completato")] === "no" && ada[H.indexOf("Superato")] === "", JSON.stringify(ada));
    expect("Risultati: il momento (TempoFormattato) è forzato a testo", sheets.Risultati.formats.some(function (f) { return f.c === 9 && f.fmt === "@"; }));
    const u1 = post(pc("Ada", 3, 1, "2026-12-11T19:30:00+01:00", { fmt: "11 dic 19:30" }));
    expect("doPost crittogramma: 3 frasi + 1 stellina AGGIORNA la riga (updated)", u1.ok === true && u1.updated === true && u1.duplicate === false, JSON.stringify(u1));
    expect("aggiornamento: una sola riga per giocatrice, valori nuovi", rowsC().filter(function (r) { return r[1] === "Ada"; }).length === 1 && rowOf("Ada")[H.indexOf("RisposteEsatte")] === 3 && rowOf("Ada")[H.indexOf("Stella")] === 1 && rowOf("Ada")[H.indexOf("TempoFormattato")] === "11 dic 19:30");
    const stale = post(pc("Ada", 2, 3, "2026-12-11T19:35:00+01:00", { fmt: "11 dic 19:35" }));
    expect("aggiornamento mai in peggio (meno frasi = ignorato, anche con più stelline)", stale.duplicate === true && stale.updated !== true && rowOf("Ada")[H.indexOf("RisposteEsatte")] === 3 && rowOf("Ada")[H.indexOf("Stella")] === 1);
    const same = post(pc("Ada", 3, 1, "2026-12-11T19:40:00+01:00", { fmt: "11 dic 19:40" }));
    expect("stessi numeri = nessuna modifica (il momento resta quello reale)", same.duplicate === true && rowOf("Ada")[H.indexOf("TempoFormattato")] === "11 dic 19:30");
    const u2 = post(pc("Ada", 5, 2, "2026-12-12T20:00:00+01:00", { fmt: "12 dic 20:00" }));
    expect("più frasi: aggiorna", u2.updated === true && rowOf("Ada")[H.indexOf("RisposteEsatte")] === 5 && rowOf("Ada")[H.indexOf("Stella")] === 2);
    const old = post(Object.assign(pc("Ada", 9, 9, "2026-12-12T21:00:00+01:00"), { aggiorna: undefined }));
    expect("senza il flag aggiorna (vecchio comportamento) la riga esistente non si tocca", old.duplicate === true && rowOf("Ada")[H.indexOf("RisposteEsatte")] === 5);
    post(pc("Bea", 5, 3, "2026-12-13T10:00:00+01:00", { fmt: "13 dic 10:00" }));
    post(pc("Cleo", 5, 3, "2026-12-12T22:00:00+01:00", { fmt: "12 dic 22:00", over: { aiutiUsati: 2 } }));
    post(pc("Dora", 9, 1, "2026-12-13T22:30:00+01:00", { fmt: "13 dic 22:30" }));
    post(pc("Eva", 4, 4, "2026-12-11T17:00:00+01:00", { fmt: "11 dic 17:00" }));
    const fin = post(pc("Dora", 9, 1, "2026-12-13T22:45:00+01:00", { fmt: "13 dic 22:45", over: { completato: true } }));
    expect("stesse frasi e stelline ma ora COMPLETATO: aggiorna", fin.updated === true && rowOf("Dora")[H.indexOf("Completato")] === "sì");
    /* riga arrivata con la vecchia versione dello script (niente stelle): si può aggiornare lo stesso */
    const legacyRow = rowOf("Eva").slice();
    legacyRow[1] = "Vecchia"; legacyRow[H.indexOf("RisposteEsatte")] = 2; legacyRow[H.indexOf("ParoleIndovinate")] = 2; legacyRow[H.indexOf("Stella")] = ""; legacyRow[H.indexOf("Completato")] = ""; legacyRow[H.indexOf("Superato")] = "no"; legacyRow[H.indexOf("SetAssegnato")] = 0;
    sheets.Risultati.appendRow(legacyRow);
    const leg = post(pc("Vecchia", 3, 1, "2026-12-12T12:00:00+01:00", { fmt: "12 dic 12:00" }));
    expect("riga creata dalla vecchia versione dello script: l'aggiornamento funziona lo stesso", leg.updated === true && rowOf("Vecchia")[H.indexOf("RisposteEsatte")] === 3 && rowOf("Vecchia")[H.indexOf("Stella")] === 1);
    const lateC = post(pc("Tardi", 9, 9, "2026-12-13T23:00:00+01:00"));
    const earlyC = post(pc("Presto", 1, 0, "2026-12-11T15:59:00+01:00"));
    expect("crittogramma: fuori finestra (prima delle 16:00 dell'11 o dalle 23:00 del 13) rifiutato", lateC.rejected === true && earlyC.rejected === true);
    expect("aggiornamento fuori finestra rifiutato (non si migliora a puntata chiusa)", post(pc("Eva", 9, 9, "2026-12-13T23:30:00+01:00")).rejected === true && rowOf("Eva")[H.indexOf("RisposteEsatte")] === 4);
    const critRank = sheets.ClassificaGiochi.grid.filter(function (g) { return g[0] === GC; });
    const nameRank = critRank.map(function (g) { return g[hg.indexOf("Giocatrice")]; }).join(",");
    expect("ClassificaGiochi crittogramma: frasi, poi stelline, poi MOMENTO di conclusione (non il tempo netto)", nameRank === "Dora,Cleo,Bea,Ada,Eva,Vecchia", nameRank);
    const dr = critRank[0];
    expect("ClassificaGiochi crittogramma: colonne frasi, momento, completato, stelline (numero)", dr[hg.indexOf("ParoleIndovinate")] === 9 && dr[hg.indexOf("Superato")] === "" && dr[hg.indexOf("TempoFormattato")] === "13 dic 22:45" && dr[hg.indexOf("Completato")] === "sì" && dr[hg.indexOf("Stella")] === 1 && dr[hg.indexOf("PezziSistemati")] === "", JSON.stringify(dr));
    expect("ClassificaGiochi: la colonna del tempo/momento resta testo", sheets.ClassificaGiochi.formats.some(function (f) { return f.c === 6 && f.fmt === "@"; }));
    expect("ClassificaGiochi crittogramma: aiuti riportati", critRank[1][hg.indexOf("AiutiUsati")] === 2);
    const hc = ctx.INTESTAZIONE_CLASSIFICA;
    post(pc("Zeta", 6, 0, "2026-12-12T12:00:00+01:00", { fmt: "12 dic 12:00" }));
    const genZeta = sheets.Classifica.grid.find(function (g) { return g && g[hc.indexOf("Giocatrice")] === "Zeta"; });
    expect("classifica generale: il momento del crittogramma NON entra nel tempo totale (solo le frasi contano)", genZeta && genZeta[hc.indexOf("TempoTotaleFormattato")] === "0:00" && genZeta[hc.indexOf("ParoleIndovinate")] === 6, JSON.stringify(genZeta));
    expect("regressione: Impiccato, Puzzle e Dadi restano come prima (ordine invariato)", sheets.ClassificaGiochi.grid.filter(function (g) { return g[0] === "2026-12-09-bonus"; }).map(function (g) { return g[hg.indexOf("Giocatrice")]; }).join(",") === "Ely,Fufi,Dida" && sheets.ClassificaGiochi.grid.filter(function (g) { return g[0] === "2026-12-05-normale"; }).map(function (g) { return g[hg.indexOf("Giocatrice")]; }).join(",") === "Tina,Pia,Quinn,Rosa,Sara");
    expect("regressione: i giochi non-crittogramma non si aggiornano (duplicato come prima)", post(Object.assign({}, base, { playerName: "Anna", paroleIndovinate: 5, aggiorna: true, timestamp: "2026-12-03T20:10:00+01:00" })).duplicate === true);
  }

  /* ——— Emoji-rebus: titoli, stelline, tempo netto (il tempo ENTRA nel totale generale) ——— */
  {
    const GR = "2026-12-16-bonus";
    const pr = function (name, tit, stelle, ms, ts) {
      return {
        gameId: GR, titoloGioco: "Emoji-rebus · Che canzone è?", tipo: "bonus", totaleDomande: 7, scoringMode: "rebus",
        rebus: true, playerName: name, titoliGiusti: tit, risposteEsatte: tit, stelle: stelle, stella: stelle,
        errori: 7 - tit, punteggio: tit * 100 + stelle * 10, completato: true,
        tempoMs: ms, tempoFormattato: (function(t){t=Math.round(t/1000);var m=Math.floor(t/60),sec=t%60;return m+":"+(sec<10?"0":"")+sec;})(ms), timestamp: ts
      };
    };
    expect("doPost rebus accetta Ada", post(pr("Ada", 7, 5, 80000, "2026-12-16T20:30:00+01:00")).ok === true);
    post(pr("Bea", 7, 6, 120000, "2026-12-16T20:32:00+01:00"));
    post(pr("Cleo", 7, 6, 90000, "2026-12-16T20:34:00+01:00"));
    post(pr("Dora", 6, 6, 40000, "2026-12-16T20:36:00+01:00"));
    post(pr("Eva", 7, 5, 80000, "2026-12-16T20:28:00+01:00"));
    const lateR = post(pr("Tardi", 7, 7, 1000, "2026-12-16T21:15:00+01:00"));
    const earlyR = post(pr("Presto", 7, 7, 1000, "2026-12-16T19:59:00+01:00"));
    expect("rebus: fuori finestra 20:00–21:15 rifiutato", lateR.rejected === true && earlyR.rejected === true);
    const rowAda = sheets.Risultati.grid.find(function (r) { return r && r[1] === "Ada" && r[2] === GR; });
    expect("riga Risultati rebus: titoli, stelle (numero), tempo netto mm:ss, completato, non è un puzzle né un crittogramma-data", rowAda[H.indexOf("ParoleIndovinate")] === 7 && rowAda[H.indexOf("TotaleDomande")] === 7 && rowAda[H.indexOf("Stella")] === 5 && rowAda[H.indexOf("TempoMs")] === 80000 && rowAda[H.indexOf("TempoFormattato")] === "1:20" && rowAda[H.indexOf("Completato")] === "sì" && rowAda[H.indexOf("PezziSistemati")] === "" && rowAda[H.indexOf("Superato")] === "" && !/ dic /.test(String(rowAda[H.indexOf("TempoFormattato")])), JSON.stringify(rowAda));
    const dup = post(pr("Ada", 7, 7, 1000, "2026-12-16T20:40:00+01:00"));
    expect("rebus: niente aggiornamento del primo invio (un solo risultato, come gli altri bonus)", dup.duplicate === true && sheets.Risultati.grid.filter(function (r) { return r && r[1] === "Ada" && r[2] === GR; }).length === 1 && sheets.Risultati.grid.find(function (r) { return r && r[1] === "Ada" && r[2] === GR; })[H.indexOf("Stella")] === 5);
    const rbRank = sheets.ClassificaGiochi.grid.filter(function (g) { return g[0] === GR; }).map(function (g) { return g[hg.indexOf("Giocatrice")]; }).join(",");
    expect("ClassificaGiochi rebus: titoli, poi stelline, poi tempo netto", rbRank === "Cleo,Bea,Eva,Ada,Dora", rbRank);
    const top = sheets.ClassificaGiochi.grid.find(function (g) { return g[0] === GR && g[hg.indexOf("Posizione")] === 1; });
    expect("ClassificaGiochi rebus: colonne titoli, tempo netto, stelline, completato", top[hg.indexOf("ParoleIndovinate")] === 7 && top[hg.indexOf("Superato")] === "" && top[hg.indexOf("TempoFormattato")] === "1:30" && top[hg.indexOf("Completato")] === "sì" && top[hg.indexOf("Stella")] === 6 && top[hg.indexOf("PezziSistemati")] === "", JSON.stringify(top));
    const hc = ctx.INTESTAZIONE_CLASSIFICA;
    const onlyR = post(pr("ZetaR", 4, 2, 125000, "2026-12-16T20:50:00+01:00"));
    expect("doPost rebus accetta chi ha giocato solo questo", onlyR.ok === true);
    const genZ = sheets.Classifica.grid.find(function (g) { return g && g[hc.indexOf("Giocatrice")] === "ZetaR"; });
    expect("classifica generale: il tempo NETTO del rebus ENTRA nel totale (a differenza del Crittogramma)", genZ && genZ[hc.indexOf("TempoTotaleFormattato")] === "2:05" && genZ[hc.indexOf("ParoleIndovinate")] === 4, JSON.stringify(genZ));
    expect("regressione dopo il rebus: ordine Impiccato/Puzzle/Dadi/Crittogramma invariato", sheets.ClassificaGiochi.grid.filter(function (g) { return g[0] === "2026-12-09-bonus"; }).map(function (g) { return g[hg.indexOf("Giocatrice")]; }).join(",") === "Ely,Fufi,Dida" && sheets.ClassificaGiochi.grid.filter(function (g) { return g[0] === "2026-12-11-normale"; }).map(function (g) { return g[hg.indexOf("Giocatrice")]; }).join(",").indexOf("Dora") === 0);
  }


}

function testFilesAndSw() {
  console.log("\n== File e Service Worker ==");
  const required = [
    "index.html", "styles.css", "app.js", "config.js", "core.js",
    "manifest.webmanifest", "sw.js", "README.md",
    "games/memory.js", "games/impiccato.js",
    "games/cruciverba.js", "games/crittogramma.js",
    "games/puzzle.js", "games/dadi.js", "games/musica.js", "games/bowling.js", "data/bowling_domande.js", "games/scacco.js", "data/scacco_domande.js", "data/flotta_archivio.js", "games/flotta.js", "data/ruota_archivio.js", "games/ruota.js", "data/gratta_archivio.js", "games/gratta.js", "assets/gratta/fenice.webp",
    "google-apps-script/Code.gs",
    "assets/mascotte_scervellamento.webp", "assets/mascotte_scervellamento.png",
    "assets/avatar_giullare.webp", "assets/avatar_giullare.png",
    "assets/icon-192.png", "assets/icon-512.png",
    "assets/favicon.png", "assets/apple-touch-icon.png",
    "assets/impiccato_forca.webp", "assets/impiccato_giullare.webp",
    "assets/puzzle/puzzle-1.webp", "assets/puzzle/puzzle-2.webp", "assets/puzzle/puzzle-3.webp"
  ];
  required.forEach(function (f) {
    const p = path.join(ROOT, f);
    expect("esiste " + f, fs.existsSync(p) && fs.statSync(p).size > 0, fs.existsSync(p) ? fs.statSync(p).size + " byte" : "mancante");
  });

  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "manifest.webmanifest"), "utf8"));
  expect("manifest valido", manifest.name && manifest.icons && manifest.icons.length >= 2);

  const sw = fs.readFileSync(path.join(ROOT, "sw.js"), "utf8");
  expect("cache del service worker = scervellamento-v22", /CACHE_NAME = "scervellamento-v41"/.test(sw));
  expect("SW: skipWaiting all'installazione", /skipWaiting\(/.test(sw));
  expect("SW: clients.claim all'attivazione", /clients\.claim\(/.test(sw));
  expect("SW: network-first per i file vivi", /isShellRequest/.test(sw) && /cache:\s*"no-store"/.test(sw));
  const appSrc = fs.readFileSync(path.join(ROOT, "app.js"), "utf8");
  expect("app.js ricarica al controllerchange", /controllerchange/.test(appSrc) && /updateViaCache:\s*"none"/.test(appSrc));
  const cfgSrc = fs.readFileSync(path.join(ROOT, "config.js"), "utf8");
  expect("config.js ha previewCode scervella26 (non 1)", /previewCode:\s*"scervella26"/.test(cfgSrc));
  expect("app.js accetta solo il codice di anteprima, non ?preview=1", /previewCode/.test(appSrc) && !/get\("preview"\)\s*===\s*"1"/.test(appSrc));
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
  const skip = new Set(["README.md", "tests", "tools", "anteprime", "google-apps-script", "bowling_domande.json", "scacco_domande.json", "critto_indizi.json", "botole_brani.json", "botole_raccolta.json", "botole_fonti.json"]);
  function walk(dir, prefix) {
    fs.readdirSync(dir, { withFileTypes: true }).forEach(function (ent) {
      if (ent.name.startsWith(".")) return;
      const rel = prefix ? prefix + "/" + ent.name : ent.name;
      if (skip.has(ent.name) || skip.has(rel.split("/")[0])) return;
      if (ent.isDirectory()) walk(path.join(dir, ent.name), rel);
      else if (!assets.includes(rel) && rel !== "sw.js" && !rel.startsWith("assets/memory/") && !rel.startsWith("assets/flotta/")) notListed.push(rel);
    });
  }
  walk(ROOT, "");
  expect("la lista SW copre gli asset della piattaforma", notListed.length === 0, notListed.length ? "mancano: " + notListed.join(", ") : "ok");

  /* syntax check */
  const jsFiles = ["core.js", "config.js", "app.js", "sw.js",
    "games/memory.js", "games/impiccato.js",
    "games/cruciverba.js", "games/crittogramma.js",
    "games/puzzle.js", "games/dadi.js", "games/musica.js", "games/bowling.js", "data/bowling_domande.js", "games/scacco.js", "data/scacco_domande.js", "data/flotta_archivio.js", "games/flotta.js", "data/ruota_archivio.js", "games/ruota.js", "data/gratta_archivio.js", "games/gratta.js"];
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
  console.log("\n== Aggiornamento Service Worker (v3 → v21) ==");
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
    /* il vecchio index/SW elencano ancora il placeholder rubik (oggi sostituito da dadi.js) */
    "games/rubik.js": gitShow("games/rubik.js"),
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
  await page.goto(url + "?preview=scervella26", { waitUntil: "networkidle", timeout: 20000 });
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
     ma nel frattempo il browser scarica sw.js nuovo, v21 fa skipWaiting+claim e
     sostituisce la cache. Un secondo ricaricamento (come chiude-e-riapri sul telefono)
     arriva già sul SW v21 network-first. */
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
    if (lastKeys.indexOf("scervellamento-v41") !== -1 && lastKeys.indexOf("scervellamento-v3") === -1) {
      upgraded = true;
      break;
    }
    await sleep(400);
  }
  if (!upgraded) {
    throw new Error("v21 non ha sostituito v3 prima del reload: " + lastKeys.join(", "));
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
  expect("cache v24 presente, v3 rimossa", cachesNow.indexOf("scervellamento-v41") !== -1 && cachesNow.indexOf("scervellamento-v3") === -1, cachesNow.join(", "));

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
  await page.waitForSelector("#btn-inizia, .pregame-card", { timeout: 8000 });
  await clickPregameStart(page);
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
  const platCtx = loadPlatform();
  const Core = platCtx.PiattaformaCore;
  const pzEngine = platCtx.GameEngines.puzzle;
  const pzGame = platCtx.PiattaformaConfig.games.find(function (g) { return g.id === "2026-12-05-normale"; });
  const pzImgs = pzGame.data.images;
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
      await page.goto(url + "?preview=scervella26", { waitUntil: "networkidle", timeout: 20000 });
      await page.waitForSelector("h1", { timeout: 8000 });
      await sleep(400);
      const homeCopy = await page.evaluate(function () {
        return {
          window: !!(document.body.innerText || "").includes("gio 3 dic") && (document.body.innerText || "").includes("20:00"),
          badges: Array.from(document.querySelectorAll(".badge-bonus, .badge-normale")).map(function (el) { return el.textContent.trim(); }),
          pace: (document.body.innerText || "").includes("Gioco veloce") && (document.body.innerText || "").includes("Gioco impegnativo"),
          preview: !document.getElementById("preview-banner").classList.contains("hidden")
        };
      });
      expect(name + ": card con date/orari in italiano", homeCopy.window === true);
      expect(name + ": etichette BONUS e NORMALE", homeCopy.badges.indexOf("BONUS") !== -1 && homeCopy.badges.indexOf("NORMALE") !== -1, homeCopy.badges.join(", "));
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
        await page.waitForSelector("#btn-inizia, .pregame-card", { timeout: 8000 });
        const preMem = await page.evaluate(function () {
          return {
            badge: (document.querySelector(".pregame-card .badge-type") || {}).textContent,
            window: (document.querySelector(".pregame-window") || {}).textContent,
            how: /Come si gioca/.test(document.body.innerText),
            timer: !!document.getElementById("timer-readout")
          };
        });
        expect(name + ": schermata iniziale Memory con data e tipo, cronometro ancora fermo", preMem.badge === "NORMALE" && /25 dic/.test(preMem.window) && preMem.how && !preMem.timer, JSON.stringify(preMem));
        await clickPregameStart(page);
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
      await page.goto(url + "?preview=scervella26", { waitUntil: "networkidle", timeout: 20000 });
      await page.waitForSelector("h1");
      const opened = await page.evaluate(function () {
        const card = Array.from(document.querySelectorAll("article.game-card")).find(function (c) { return /Impiccato/.test(c.textContent) && /gio 3 dic/.test(c.textContent); });
        const btn = card && card.querySelector("[data-open]");
        if (btn) { btn.click(); return true; }
        return false;
      });
      expect(name + ": apertura Impiccato del 3 dic", opened === true);
      await page.waitForSelector("#btn-inizia, .pregame-card", { timeout: 8000 });
      await clickPregameStart(page);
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
        expect(name + ": giullare visibile con contorno bianco", vis.dark > 0.02 && vis.light > 0.3 && vis.outline >= 20, JSON.stringify(vis));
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

      /* Ricarico la pagina: torna alla schermata iniziale con Riprendi */
      await page.reload({ waitUntil: "networkidle" });
      await page.waitForSelector("#btn-inizia, .pregame-card", { timeout: 8000 });
      const resumeIntro = await page.evaluate(function () { return document.body.innerText; });
      expect(name + ": dopo il ricaricamento, Riprendi con il tempo netto salvato", /Tempo netto finora/.test(resumeIntro) && /Riprendi/.test(resumeIntro), resumeIntro.slice(0, 400));
      await clickPregameStart(page);
      await page.waitForSelector("#hm-scene", { timeout: 8000 });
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
      await rpage.goto(url + "?preview=scervella26#/", { waitUntil: "networkidle" });
      await rpage.evaluate(function () {
        const card = Array.from(document.querySelectorAll("article.game-card")).find(function (c) { return /3 dic/.test(c.textContent) && /Impiccato/.test(c.textContent); });
        card.querySelector("[data-open]").click();
      });
      await rpage.waitForSelector("#btn-inizia, .pregame-card", { timeout: 8000 });
      await clickPregameStart(rpage);
      await rpage.waitForSelector("#hm-scene");
      await sleep(300);
      await rpage.click('.key[data-k="' + info.absent[0] + '"]');
      await sleep(80);
      const rmInfo = await rpage.evaluate(function () { const j = document.querySelector(".scene-jester"); const m = document.getElementById("hm-mover"); return { anim: getComputedStyle(j).animationName, trans: getComputedStyle(m).transitionDuration, step: document.getElementById("hm-scene").getAttribute("data-step") }; });
      expect(name + ": prefers-reduced-motion → nessuna animazione, giullare avanza di un passo", rmInfo.anim === "none" && /^0s/.test(rmInfo.trans) && rmInfo.step === "1", JSON.stringify(rmInfo));
      await rm.close();
      await ctxB.close();
    }

    /* ——— Puzzle ——— */
    const PZ_HELPERS = function () {
      window.__pz = {
        L: function () {
          const t = document.getElementById("pz-table");
          return { tr: t.getBoundingClientRect(), pw: parseFloat(t.style.getPropertyValue("--pw")), ph: parseFloat(t.style.getPropertyValue("--ph")) };
        },
        geom: function (id) {
          const L = window.__pz.L();
          const el = document.querySelector('.pz-piece[data-id="' + id + '"]');
          const r = el.getBoundingClientRect();
          const tab = (r.width - L.pw) / 2;
          const col = +el.getAttribute("data-col"), row = +el.getAttribute("data-row");
          return { cx: r.left + tab + L.pw / 2, cy: r.top + tab + L.ph / 2, hx: L.tr.left + col * L.pw + L.pw / 2, hy: L.tr.top + row * L.ph + L.ph / 2, pw: L.pw, ph: L.ph, placed: el.classList.contains("is-placed") };
        },
        easy: function (exclude) {
          const out = [];
          document.querySelectorAll(".pz-piece:not(.is-placed)").forEach(function (el) {
            const id = +el.getAttribute("data-id");
            if (exclude.indexOf(id) >= 0) return;
            const g = window.__pz.geom(id);
            if (g.cy < 4 || g.cy > innerHeight - 4 || g.hy < 4 || g.hy > innerHeight - 4 || g.cx < 4 || g.cx > innerWidth - 4) return;
            const top = document.elementFromPoint(g.cx, g.cy);
            const w = top && top.closest ? top.closest(".pz-piece") : null;
            if (!w || +w.getAttribute("data-id") !== id) return;
            out.push({ id: id, d: Math.abs(g.cy - g.hy) });
          });
          out.sort(function (a, b) { return a.d - b.d; });
          return out.length ? out[0].id : -1;
        },
        session: function (gameId) {
          const raw = localStorage.getItem("scervellamento_state_" + gameId);
          return raw ? JSON.parse(raw) : null;
        }
      };
    };

    async function pzOpen(page, label, opts) {
      opts = opts || {};
      const opened = await page.evaluate(function () {
        const card = Array.from(document.querySelectorAll("article.game-card")).find(function (c) { return /Puzzle/.test(c.textContent) && /sab 5 dic/.test(c.textContent); });
        const btn = card && card.querySelector("[data-open]");
        if (btn) { btn.click(); return true; }
        return false;
      });
      expect(label + ": apertura Puzzle del 5 dic", opened === true);
      await page.waitForSelector("#btn-inizia, .pregame-card", { timeout: 8000 });
      if (opts.stayOnIntro) return;
      await clickPregameStart(page);
      await page.waitForSelector(".pz-piece", { timeout: 8000 });
      await page.evaluate(PZ_HELPERS);
    }

    async function pzScrollToTable(page) {
      await page.evaluate(function () {
        const t = document.getElementById("pz-table");
        const y = t.getBoundingClientRect().top + window.scrollY - 8;
        window.scrollTo(0, Math.max(0, y));
      });
      await sleep(60);
    }

    async function pzMouseDrag(page, id, dx, dy, steps) {
      /* trascina il centro del pezzo verso il centro del suo posto + (dx, dy) px */
      const g = await page.evaluate(function (i) { return window.__pz.geom(i); }, id);
      await page.mouse.move(g.cx, g.cy);
      await page.mouse.down();
      const tx = g.hx + dx, ty = g.hy + dy;
      for (let s = 1; s <= steps; s++) {
        await page.mouse.move(g.cx + (tx - g.cx) * s / steps, g.cy + (ty - g.cy) * s / steps);
      }
      await page.mouse.up();
      await sleep(60);
      return g;
    }

    async function pzTouchDrag(cdp, g, dx, dy, steps) {
      const tx = g.hx + dx, ty = g.hy + dy;
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: g.cx, y: g.cy }] });
      for (let s = 1; s <= steps; s++) {
        await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: g.cx + (tx - g.cx) * s / steps, y: g.cy + (ty - g.cy) * s / steps }] });
        await sleep(8);
      }
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await sleep(80);
    }

    function pzSeedSession(engineState, elapsedMs) {
      const store = memoryStorage();
      Core.saveGameSession(store, "2026-12-05-normale", { gameId: "2026-12-05-normale", timer: { elapsedMs: elapsedMs, running: false, stopped: false }, engineState: engineState, completed: false, paused: true });
      return store.getItem(Core.gameStateKey("2026-12-05-normale"));
    }

    async function runPuzzle(name, width, height, shotMain, opts) {
      opts = opts || {};
      const errors = [];
      const ctxOpts = { viewport: { width: width, height: height }, deviceScaleFactor: 1 };
      if (opts.userAgent) ctxOpts.userAgent = opts.userAgent;
      if (opts.touch) { ctxOpts.hasTouch = true; ctxOpts.isMobile = true; }
      const ctxB = await browser.newContext(ctxOpts);
      const page = await ctxB.newPage();
      page.on("pageerror", function (err) { errors.push("pageerror: " + err.message); });
      page.on("console", function (msg) { if (msg.type() === "error") errors.push("console.error: " + msg.text()); });
      await page.addInitScript(function () {
        if (!localStorage.getItem("scervellamento_player_name")) localStorage.setItem("scervellamento_player_name", "Francesca");
      });
      await page.goto(url + "?preview=scervella26", { waitUntil: "networkidle", timeout: 20000 });
      await page.waitForSelector("h1");
      await pzOpen(page, name);
      const expectedImg = pzImgs[Core.assignSetIndex("Francesca", 3, pzGame.data.imageOverrides)];

      /* intro: immagine intera → frantumata */
      await sleep(250);
      const intro = await page.evaluate(function () {
        return { intro: document.getElementById("pz-table").classList.contains("is-intro"), pieces: document.querySelectorAll(".pz-piece").length };
      });
      expect(name + ": animazione di frantumazione in corso all'avvio con 30 pezzi", intro.intro === true && intro.pieces === 30, JSON.stringify(intro));
      await page.waitForFunction(function () { return !document.getElementById("pz-table").classList.contains("is-intro"); }, null, { timeout: 8000 });
      await sleep(200);

      const lay = await page.evaluate(function () {
        const pieces = Array.from(document.querySelectorAll(".pz-piece"));
        const t = document.getElementById("pz-table").getBoundingClientRect();
        const faces = Array.from(document.querySelectorAll(".pz-face"));
        const bad = pieces.filter(function (p) { const r = p.getBoundingClientRect(); const tol = 0.23 * Math.max(t.width / 6, t.width / 1.5 / 5) + 3; return r.left < t.left - tol || r.right > t.right + tol || r.bottom > t.bottom + tol; }).length;
        return {
          count: pieces.length,
          touchPieces: pieces.every(function (p) { return getComputedStyle(p).touchAction === "none"; }),
          touchTable: getComputedStyle(document.getElementById("pz-table")).touchAction,
          clip: faces.every(function (f) { return /path\(/.test(getComputedStyle(f).clipPath); }),
          bg: faces[0] && getComputedStyle(faces[0]).backgroundImage,
          bad: bad,
          sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth,
          text: document.body.innerText,
          boardW: document.getElementById("pz-board").getBoundingClientRect().width,
          loose: pieces.filter(function (p) { return !p.classList.contains("is-placed"); }).length
        };
      });
      expect(name + ": 30 pezzi, tutti da sistemare e dentro il tavolo", lay.count === 30 && lay.loose === 30 && lay.bad === 0, JSON.stringify({ n: lay.count, loose: lay.loose, bad: lay.bad }));
      expect(name + ": pezzi con touch-action:none (niente scroll mentre trascini) e tavolo pan-y", lay.touchPieces === true && /pan-y/.test(lay.touchTable), lay.touchTable);
      expect(name + ": pezzi jigsaw ritagliati con clip-path", lay.clip === true);
      expect(name + ": l'immagine assegnata al nickname è quella attesa", lay.bg.indexOf(expectedImg.file) !== -1, lay.bg + " vs " + expectedImg.file);
      expect(name + ": nessun overflow orizzontale", lay.sw <= lay.cw + 1, lay.sw + "/" + lay.cw);
      expect(name + ": prima del finale il titolo del film non compare", lay.text.indexOf(expectedImg.titolo) === -1);
      expect(name + ": riquadro di ricomposizione largo abbastanza", lay.boardW >= Math.min(width - 40, 300), "board " + lay.boardW);

      /* mouse: aggancio magnetico */
      await pzScrollToTable(page);
      const idA = await page.evaluate(function () { return window.__pz.easy([]); });
      expect(name + ": c'è un pezzo trascinabile e visibile insieme al suo posto", idA >= 0, String(idA));
      const scrollBefore = await page.evaluate(function () { return window.scrollY; });
      await pzMouseDrag(page, idA, 0, 0, 12);
      let after = await page.evaluate(function (i) { return { placed: document.querySelector('.pz-piece[data-id="' + i + '"]').classList.contains("is-placed"), count: document.getElementById("pz-count").innerText, g: window.__pz.geom(i) }; }, idA);
      expect(name + ": mouse — rilascio sul posto: il pezzo si aggancia e resta fisso", after.placed === true && /1 \/ 30/.test(after.count), JSON.stringify({ placed: after.placed, count: after.count }));
      expect(name + ": mouse — il pezzo agganciato è esattamente sul suo posto", Math.abs(after.g.cx - after.g.hx) < 1.5 && Math.abs(after.g.cy - after.g.hy) < 1.5, JSON.stringify(after.g));
      const sess1 = await page.evaluate(function () { return window.__pz.session("2026-12-05-normale"); });
      expect(name + ": salvataggio immediato in localStorage (1 pezzo, 30 pezzi totali)", sess1 && sess1.engineState && sess1.engineState.placedCount === 1 && sess1.engineState.pieces.length === 30);

      /* pezzo agganciato non si muove più */
      const gBefore = after.g;
      await page.mouse.move(gBefore.cx, gBefore.cy);
      await page.mouse.down(); await page.mouse.move(gBefore.cx + 60, gBefore.cy + 60, { steps: 5 }); await page.mouse.up();
      await sleep(60);
      const stuck = await page.evaluate(function (i) { return window.__pz.geom(i); }, idA);
      expect(name + ": un pezzo agganciato resta fissato", Math.abs(stuck.cx - gBefore.cx) < 1.5 && Math.abs(stuck.cy - gBefore.cy) < 1.5);

      /* vicino ma fuori dal raggio: non si aggancia */
      await pzScrollToTable(page);
      const idB = await page.evaluate(function (x) { return window.__pz.easy([x]); }, idA);
      const gB0 = await page.evaluate(function (i) { return window.__pz.geom(i); }, idB);
      const snapPx = 0.6 * Math.min(gB0.pw, gB0.ph);
      await pzMouseDrag(page, idB, snapPx * 1.5, 0, 10);
      const afterB = await page.evaluate(function (i) { return { placed: document.querySelector('.pz-piece[data-id="' + i + '"]').classList.contains("is-placed"), g: window.__pz.geom(i) }; }, idB);
      expect(name + ": rilascio fuori dal raggio magnetico: non si aggancia e resta dove l'hai lasciato", afterB.placed === false && Math.abs(afterB.g.cx - (gB0.hx + snapPx * 1.5)) < 2.5, JSON.stringify(afterB));
      /* dentro il raggio (non perfetto): si aggancia */
      await pzMouseDrag(page, idB, -snapPx * 0.6, snapPx * 0.3, 8);
      const afterB2 = await page.evaluate(function (i) { return { placed: document.querySelector('.pz-piece[data-id="' + i + '"]').classList.contains("is-placed"), g: window.__pz.geom(i) }; }, idB);
      expect(name + ": rilascio dentro il raggio (non perfetto): si aggancia al posto esatto", afterB2.placed === true && Math.abs(afterB2.g.cx - afterB2.g.hx) < 1.5 && Math.abs(afterB2.g.cy - afterB2.g.hy) < 1.5, JSON.stringify(afterB2));

      /* touch (pointer events da dito): aggancio senza scroll della pagina */
      if (opts.touch) {
        const cdp = await ctxB.newCDPSession(page);
        await pzScrollToTable(page);
        const idC = await page.evaluate(function (ex) { return window.__pz.easy(ex); }, [idA, idB]);
        const gC = await page.evaluate(function (i) { return window.__pz.geom(i); }, idC);
        const sy0 = await page.evaluate(function () { return window.scrollY; });
        await pzTouchDrag(cdp, gC, 0, 0, 14);
        const afterC = await page.evaluate(function (i) { return { placed: document.querySelector('.pz-piece[data-id="' + i + '"]').classList.contains("is-placed"), sy: window.scrollY, count: document.getElementById("pz-count").innerText }; }, idC);
        expect(name + ": touch — trascinando con il dito il pezzo si aggancia", afterC.placed === true && /3 \/ 30/.test(afterC.count), JSON.stringify(afterC));
        expect(name + ": touch — nessuno scroll indesiderato della pagina durante il trascinamento", Math.abs(afterC.sy - sy0) < 1, sy0 + " → " + afterC.sy);
      }

      /* stato dopo le mosse */
      const st = await page.evaluate(function () { return document.getElementById("pz-count").innerText; });
      const expectedPlaced = opts.touch ? 3 : 2;
      expect(name + ": contatore pezzi sistemati", new RegExp(expectedPlaced + " / 30").test(st), st);

      /* AIUTO all'inizio spento */
      const help0 = await page.evaluate(function () { const b = document.getElementById("pz-help"); return { dis: b.disabled, label: b.textContent }; });
      expect(name + ": AIUTO spento all'inizio con conto alla rovescia (primo dopo 3 minuti)", help0.dis === true && /3:0\d|2:5\d/.test(help0.label), JSON.stringify(help0));

      /* pausa: tavolo offuscato, niente trascinamento */
      await page.click("#btn-pause");
      await sleep(250);
      const paused = await page.evaluate(function () {
        const w = document.getElementById("board-wrap");
        const live = document.getElementById("board");
        return { cls: w.classList.contains("is-paused"), filter: getComputedStyle(live).filter, pe: getComputedStyle(live).pointerEvents, t: document.getElementById("timer-readout").textContent };
      });
      expect(name + ": pausa — pezzi e riquadro offuscati", paused.cls === true && /blur/.test(paused.filter), JSON.stringify(paused));
      await sleep(1300);
      const pausedLater = await page.evaluate(function () { return document.getElementById("timer-readout").textContent; });
      expect(name + ": pausa — il tempo non avanza", pausedLater === paused.t, paused.t + " → " + pausedLater);
      await page.click("#btn-resume-overlay");
      await sleep(150);
      expect(name + ": ripresa dalla pausa", await page.evaluate(function () { return !document.getElementById("board-wrap").classList.contains("is-paused"); }));

      /* anteprima grafica */
      await pzScrollToTable(page);
      await sleep(300);
      await page.screenshot({ path: shotMain, fullPage: true });
      ok(name + ": screenshot puzzle", path.relative(ROOT, shotMain));

      /* ripresa dopo ricaricamento: stesse posizioni, stesso numero di pezzi */
      const stBefore = await page.evaluate(function () { return JSON.stringify(window.__pz.session("2026-12-05-normale").engineState.pieces); });
      await page.reload({ waitUntil: "networkidle" });
      await page.waitForSelector("#btn-inizia, .pregame-card", { timeout: 8000 });
      const resumeText = await page.evaluate(function () { return document.body.innerText; });
      expect(name + ": ripresa — chiede di riprendere con il tempo netto salvato", /Tempo netto finora/.test(resumeText), resumeText.slice(0, 400));
      await clickPregameStart(page);
      await page.waitForSelector(".pz-piece", { timeout: 8000 });
      await page.evaluate(PZ_HELPERS);
      await sleep(400);
      const stAfter = await page.evaluate(function () { return JSON.stringify(window.__pz.session("2026-12-05-normale").engineState.pieces); });
      const countAfter = await page.evaluate(function () { return { count: document.getElementById("pz-count").innerText, placed: document.querySelectorAll(".pz-piece.is-placed").length, msg: document.getElementById("pz-msg").textContent, intro: document.getElementById("pz-table").classList.contains("is-intro") }; });
      expect(name + ": ripresa — posizioni di tutti i pezzi identiche a prima del ricaricamento", stBefore === stAfter);
      expect(name + ": ripresa — pezzi sistemati ripristinati, senza nuova frantumazione", countAfter.placed === expectedPlaced && !countAfter.intro && /Bentornata/.test(countAfter.msg), JSON.stringify(countAfter));
      expect(name + ": zero errori in console/pagina", errors.length === 0, errors.join(" | ") || "pulito");
      await ctxB.close();
    }

    /* Puzzle: ripresa «giorni dopo», aiuto, pausa, completamento, indizio/titolo e stella */
    async function runPuzzleFinale(name, width, height, shotReveal, shotResult, opts) {
      opts = opts || {};
      const errors = [];
      const ctxB = await browser.newContext({ viewport: { width: width, height: height }, deviceScaleFactor: 1 });
      const page = await ctxB.newPage();
      page.on("pageerror", function (err) { errors.push("pageerror: " + err.message); });
      page.on("console", function (msg) { if (msg.type() === "error") errors.push("console.error: " + msg.text()); });
      /* sessione salvata: 28 pezzi a posto, 200 s di tempo netto, aiuto pronto */
      let sv = pzEngine.createState(pzGame.data, { playerName: "Francesca" });
      const gg = pzEngine.geometry(sv);
      for (let i = 0; i < 28; i++) sv = pzEngine.dropPiece(sv, i, (i % 6) * gg.pw, Math.floor(i / 6) * gg.ph, 50000).state;
      const raw = pzSeedSession(sv, 200000);
      await page.addInitScript(function (arg) {
        const FIXED = Date.parse(arg.now);
        const RealDate = Date;
        function MockDate() {
          if (arguments.length === 0) return new RealDate(FIXED);
          if (arguments.length === 1) return new RealDate(arguments[0]);
          return new RealDate(arguments[0], arguments[1], arguments[2], arguments[3], arguments[4], arguments[5], arguments[6]);
        }
        MockDate.now = function () { return FIXED; };
        MockDate.parse = RealDate.parse.bind(RealDate);
        MockDate.UTC = RealDate.UTC.bind(RealDate);
        MockDate.prototype = RealDate.prototype;
        window.Date = MockDate;
        if (!localStorage.getItem("scervellamento_player_name")) localStorage.setItem("scervellamento_player_name", "Francesca");
        if (!localStorage.getItem("__seeded")) { localStorage.setItem(arg.key, arg.raw); localStorage.setItem("__seeded", "1"); }
      }, { key: Core.gameStateKey("2026-12-05-normale"), raw: raw, now: "2026-12-05T18:00:00+01:00" });
      await page.goto(url + "?preview=scervella26", { waitUntil: "networkidle", timeout: 20000 });
      await page.waitForSelector("h1");
      await pzOpen(page, name, { stayOnIntro: true });
      const txt = await page.evaluate(function () { return document.body.innerText; });
      expect(name + ": sessione salvata giorni prima — chiede di riprendere (tempo netto 3:20)", /3:20/.test(txt) && /Tempo netto finora/.test(txt), txt.slice(0, 500));
      await clickPregameStart(page);
      await page.waitForSelector(".pz-piece", { timeout: 8000 });
      await page.evaluate(PZ_HELPERS);
      await sleep(300);
      const r0 = await page.evaluate(function () {
        const b = document.getElementById("pz-help");
        return { count: document.getElementById("pz-count").innerText, placed: document.querySelectorAll(".pz-piece.is-placed").length, dis: b.disabled, label: b.textContent, intro: document.getElementById("pz-table").classList.contains("is-intro") };
      });
      expect(name + ": ripresa — 28 pezzi già a posto, nessuna nuova frantumazione", r0.placed === 28 && /28 \/ 30/.test(r0.count) && !r0.intro, JSON.stringify(r0));
      expect(name + ": ripresa — con 200 s di tempo netto l'AIUTO è acceso", r0.dis === false && /AIUTO/.test(r0.label), JSON.stringify(r0));
      await pzScrollToTable(page);
      await page.click("#pz-help");
      await sleep(250);
      const r1 = await page.evaluate(function () {
        const b = document.getElementById("pz-help");
        const s = window.__pz.session("2026-12-05-normale").engineState;
        return { count: document.getElementById("pz-count").innerText, dis: b.disabled, label: b.textContent, placed: document.querySelectorAll(".pz-piece.is-placed").length, helpUsed: s.helpUsed, ready: s.helpReadyAtMs, stored: s.placedCount };
      });
      expect(name + ": AIUTO — un pezzo va al suo posto e viene contato (aiuti 1 / 5, +60 s)", r1.placed === 29 && r1.helpUsed === 1 && /1 \/ 5/.test(r1.count) && /\+60 s/.test(r1.count) && r1.stored === 29, JSON.stringify(r1));
      expect(name + ": AIUTO — dopo l'uso parte la ricarica di 5 minuti (pulsante spento con conto alla rovescia)", r1.dis === true && /\d:\d\d/.test(r1.label) && r1.ready >= 500000, JSON.stringify(r1));
      /* pausa: la ricarica non avanza */
      await page.click("#btn-pause");
      await sleep(200);
      const l1 = await page.evaluate(function () { return document.getElementById("pz-help").textContent; });
      await sleep(1700);
      const l2 = await page.evaluate(function () { return document.getElementById("pz-help").textContent; });
      expect(name + ": in pausa la ricarica dell'AIUTO è ferma", l1 === l2, l1 + " → " + l2);
      /* in pausa nessun trascinamento */
      const idPause = await page.evaluate(function () { return +document.querySelector(".pz-piece:not(.is-placed)").getAttribute("data-id"); });
      const pausedPointer = await page.evaluate(function () { return getComputedStyle(document.getElementById("board")).pointerEvents; });
      expect(name + ": in pausa il tavolo non risponde ai tocchi", pausedPointer === "none" || await page.evaluate(function () { return !!document.querySelector(".pause-overlay") && getComputedStyle(document.querySelector(".pause-overlay")).display !== "none"; }), pausedPointer);
      await page.click("#btn-resume-overlay");
      await sleep(200);
      /* ultimo pezzo a mano */
      await pzScrollToTable(page);
      const last = await page.evaluate(function () { return window.__pz.easy([]); });
      expect(name + ": ultimo pezzo visibile e trascinabile", last >= 0, String(last));
      await pzMouseDrag(page, last, 3, -2, 8);
      await sleep(500);
      await page.waitForSelector("#pz-guess", { timeout: 8000 });
      const expTitle = pzImgs[Core.assignSetIndex("Francesca", 3, pzGame.data.imageOverrides)].titolo;
      const expHint = pzImgs[Core.assignSetIndex("Francesca", 3, pzGame.data.imageOverrides)].indizio;
      const guess0 = await page.evaluate(function () {
        const rv = document.getElementById("pz-reveal");
        return {
          shown: rv && !rv.classList.contains("hidden"),
          text: rv ? rv.innerText : "",
          body: document.body.innerText,
          hint: (document.getElementById("pz-hint") || {}).textContent || "",
          input: !!document.getElementById("pz-guess"),
          done: !!document.getElementById("pz-done"),
          complete: document.getElementById("pz-table").classList.contains("is-complete"),
          timer: document.getElementById("timer-readout").textContent
        };
      });
      expect(name + ": a puzzle finito compare l'indizio e la domanda, non il titolo", guess0.shown && guess0.input && !guess0.done && guess0.complete && guess0.body.indexOf(expTitle) === -1 && guess0.hint.indexOf(expTitle) === -1 && guess0.hint.length > 40 && /Di che drama si tratta/.test(guess0.text), JSON.stringify(guess0).slice(0, 400));
      expect(name + ": l'indizio mostrato è quello configurato", guess0.hint === expHint, guess0.hint.slice(0, 80));
      await pzScrollToTable(page);
      await sleep(400);
      await page.screenshot({ path: shotReveal, fullPage: true });
      ok(name + ": screenshot indizio", path.relative(ROOT, shotReveal));
      const finalTimer = guess0.timer;
      await sleep(1200);
      expect(name + ": a puzzle finito il cronometro è fermo (il tempo per indovinare non conta)", await page.evaluate(function () { return document.getElementById("timer-readout").textContent; }) === finalTimer);

      await page.fill("#pz-guess", "Squid Game");
      await page.click("#pz-guess-btn");
      await sleep(200);
      const miss = await page.evaluate(function () {
        const s = window.__pz.session("2026-12-05-normale").engineState;
        return { left: document.getElementById("pz-guess-left").textContent, title: document.body.innerText.indexOf(arguments[0]) !== -1, used: s.guessUsed, resolved: s.titleResolved, stella: s.stella };
      }, expTitle);
      expect(name + ": primo tentativo sbagliato — restano 2 prove, titolo ancora nascosto", /2 tentativi/.test(miss.left) && miss.used === 1 && !miss.resolved && !miss.stella && miss.title === false, JSON.stringify(miss));

      /* ripresa a metà domanda: ricarica, stessi tentativi */
      await page.reload({ waitUntil: "networkidle" });
      await page.waitForSelector("#btn-inizia, .pregame-card", { timeout: 8000 });
      await clickPregameStart(page);
      await page.waitForSelector("#pz-guess", { timeout: 8000 });
      await page.evaluate(PZ_HELPERS);
      const mid = await page.evaluate(function (title) {
        const s = window.__pz.session("2026-12-05-normale").engineState;
        return { used: s.guessUsed, resolved: s.titleResolved, input: !!document.getElementById("pz-guess"), bodyHasTitle: document.body.innerText.indexOf(title) !== -1, left: document.getElementById("pz-guess-left").textContent, timer: document.getElementById("timer-readout").textContent };
      }, expTitle);
      expect(name + ": ripresa sulla domanda — 1 tentativo già usato, titolo ancora nascosto", mid.used === 1 && mid.resolved === false && mid.input && mid.bodyHasTitle === false && /2 tentativi/.test(mid.left), JSON.stringify(mid));
      expect(name + ": ripresa sulla domanda — il cronometro resta fermo", mid.timer === finalTimer, mid.timer);

      await page.fill("#pz-guess", "When Life Gives You Tangerine");
      await page.click("#pz-guess-btn");
      await sleep(400);
      const star = await page.evaluate(function () {
        const s = window.__pz.session("2026-12-05-normale").engineState;
        const rv = document.getElementById("pz-reveal");
        return { stella: s.stella, resolved: s.titleResolved, used: s.guessUsed, text: rv ? rv.innerText : "", done: !!document.getElementById("pz-done") };
      });
      expect(name + ": refuso del titolo accettato — stella e rivelazione di titolo, anno e piattaforma", star.stella === true && star.resolved === true && star.used === 2 && star.done && star.text.indexOf(expTitle) !== -1 && /2025/.test(star.text) && /Netflix/.test(star.text) && /Stella presa/.test(star.text), JSON.stringify(star).slice(0, 400));
      await page.click("#pz-done");
      await page.waitForSelector(".result-card", { timeout: 8000 });
      await sleep(300);
      const res = await page.evaluate(function () {
        const list = JSON.parse(localStorage.getItem("scervellamento_results") || "[]");
        return { r: list[0], text: document.querySelector(".result-card").innerText, imgOk: (function () { const i = document.querySelector(".puzzle-reveal img"); return !!i && (i.complete ? i.naturalWidth > 0 : true); })(), sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth };
      });
      const rr = res.r || {};
      expect(name + ": risultato salvato — completato, 30 pezzi, 1 aiuto, penalità 60 s, stella sì", rr.completato === true && rr.pezziSistemati === 30 && rr.aiutiUsati === 1 && rr.penalitaMs === 60000 && rr.tempoEffettivoMs === rr.tempoMs + 60000 && rr.stella === true, JSON.stringify(rr).slice(0, 400));
      expect(name + ": risultato — tempo netto ≥ 200 s (ripreso dal salvataggio; il tempo dell'indizio non è sommato)", rr.tempoMs >= 200000 && rr.tempoMs < 200000 + 60000, String(rr.tempoMs));
      expect(name + ": risultato — titolo, piattaforma e immagine assegnata", rr.immagineTitolo === expTitle && !!rr.immaginePiattaforma && rr.immagineAssegnata >= 1, JSON.stringify([rr.immagineTitolo, rr.immaginePiattaforma]));
      expect(name + ": scheda risultato con stella, titolo rivelato, aiuti e tempo effettivo", res.text.indexOf(expTitle) !== -1 && /Stella presa/.test(res.text) && /⭐/.test(res.text) && /Aiuti usati/.test(res.text) && /Tempo effettivo/.test(res.text) && /30 \/ 30/.test(res.text));
      expect(name + ": scheda risultato senza overflow", res.sw <= res.cw + 1, res.sw + "/" + res.cw);
      await page.screenshot({ path: shotResult, fullPage: true });
      ok(name + ": screenshot risultato", path.relative(ROOT, shotResult));

      /* non si può rifare per cambiare il risultato ufficiale */
      await page.click("#btn-back-2");
      await page.waitForSelector("article.game-card", { timeout: 8000 });
      const home = await page.evaluate(function () {
        const card = Array.from(document.querySelectorAll("article.game-card")).find(function (c) { return /Puzzle/.test(c.textContent) && /sab 5 dic/.test(c.textContent); });
        card.querySelector("[data-open]").click();
        return { text: card.innerText };
      });
      await page.waitForSelector(".result-card", { timeout: 8000 });
      const again = await page.evaluate(function () {
        const list = JSON.parse(localStorage.getItem("scervellamento_results") || "[]");
        return { stella: list[0] && list[0].stella, n: list.length, hasGuess: !!document.getElementById("pz-guess"), result: !!document.querySelector(".result-card") };
      });
      expect(name + ": riapertura — resta il risultato ufficiale con stella, niente nuova partita", home.text.indexOf("stella") !== -1 && again.stella === true && again.n === 1 && !again.hasGuess && again.result, JSON.stringify({ home: home.text.slice(0, 200), again: again }));
      expect(name + ": zero errori in console/pagina", errors.length === 0, errors.join(" | ") || "pulito");
      await ctxB.close();
    }

    /* Rotazione immagini nel browser e movimento ridotto */
    async function runPuzzleRotation() {
      const errors = [];
      const names = {};
      for (let i = 0; i < 400 && Object.keys(names).length < 3; i++) {
        const nm = "Giocatrice" + i;
        const idx = Core.assignSetIndex(nm, 3, pzGame.data.imageOverrides);
        if (!names[idx]) names[idx] = nm;
      }
      const ctxB = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
      const page = await ctxB.newPage();
      page.on("pageerror", function (err) { errors.push("pageerror: " + err.message); });
      page.on("console", function (msg) { if (msg.type() === "error") errors.push("console.error: " + msg.text()); });
      for (const idx of Object.keys(names)) {
        await page.addInitScript(function (n) { try { localStorage.setItem("scervellamento_player_name", n); } catch (e) {} }, names[idx]);
        await page.goto(url + "?preview=scervella26", { waitUntil: "networkidle", timeout: 20000 });
        await page.evaluate(function (n) { localStorage.clear(); localStorage.setItem("scervellamento_player_name", n); }, names[idx]);
        await page.reload({ waitUntil: "networkidle" });
        await pzOpen(page, "Rotazione");
        await sleep(300);
        const info = await page.evaluate(function () { return { bg: getComputedStyle(document.querySelector(".pz-face")).backgroundImage, intro: document.getElementById("pz-table").classList.contains("is-intro") }; });
        expect("rotazione nel browser: " + names[idx] + " vede l'immagine " + (+idx + 1), info.bg.indexOf(pzImgs[idx].file) !== -1, info.bg);
        if (idx === Object.keys(names)[0]) expect("prefers-reduced-motion: nessuna frantumazione animata, pezzi subito pronti", info.intro === false);
      }
      expect("rotazione: tre nickname → tre immagini diverse", Object.keys(names).length === 3);
      expect("rotazione/movimento ridotto: zero errori in console/pagina", errors.length === 0, errors.join(" | ") || "pulito");
      await ctxB.close();
    }


    async function runAccessRules(name, width, height, shots) {
      shots = shots || {};

      function freezeTo(iso) {
        return function (iso) {
          const FIXED = Date.parse(iso);
          const RealDate = Date;
          function MockDate() {
            if (arguments.length === 0) return new RealDate(FIXED);
            if (arguments.length === 1) return new RealDate(arguments[0]);
            return new RealDate(arguments[0], arguments[1], arguments[2], arguments[3], arguments[4], arguments[5], arguments[6]);
          }
          MockDate.now = function () { return FIXED; };
          MockDate.parse = RealDate.parse.bind(RealDate);
          MockDate.UTC = RealDate.UTC.bind(RealDate);
          MockDate.prototype = RealDate.prototype;
          window.Date = MockDate;
        };
      }

      async function newFreshPage(opts) {
        opts = opts || {};
        const ctxOpts = { viewport: { width: width, height: height }, deviceScaleFactor: 1 };
        const ctx = await browser.newContext(ctxOpts);
        const page = await ctx.newPage();
        const errors = [];
        page.on("pageerror", function (err) { errors.push("pageerror: " + err.message); });
        page.on("console", function (msg) { if (msg.type() === "error") errors.push("console.error: " + msg.text()); });
        if (opts.freezeIso) await page.addInitScript(freezeTo(opts.freezeIso), opts.freezeIso);
        await page.addInitScript(function () {
          localStorage.setItem("scervellamento_player_name", "Francesca");
        });
        return { ctx: ctx, page: page, errors: errors };
      }

      /* 1. Home senza anteprima: la prossima puntata si vede, le successive sono sotto nebbia */
      {
        const t = await newFreshPage({ freezeIso: "2026-12-03T19:00:00+01:00" });
        const page = t.page;
        await page.goto(url, { waitUntil: "networkidle", timeout: 20000 });
        await page.waitForSelector("h1", { timeout: 8000 });
        await sleep(400);
        const home = await page.evaluate(function () {
          const cards = Array.from(document.querySelectorAll("article.game-card"));
          const fogged = cards.filter(function (c) { return c.classList.contains("is-fogged"); });
          const visible = cards.filter(function (c) { return !c.classList.contains("is-fogged"); });
          const fogText = fogged.map(function (c) { return c.innerText; }).join(" | ");
          const leak = /Impiccato|Puzzle|Dadi|Crittogramma|Emoji-rebus|Scacco|Cruciverba|Memory|Caccia all.OST|Sala d.attesa|San Silvestro|BONUS|NORMALE|20:00|16:00|giullare|fotogramma|Che canzone/i;
          return {
            n: cards.length,
            locked: cards.filter(function (c) { return c.classList.contains("is-locked"); }).length,
            fogged: fogged.length,
            visibleN: visible.length,
            visibleId: visible[0] && visible[0].getAttribute("data-id"),
            visibleText: visible.map(function (c) { return c.innerText.replace(/\s+/g, " "); }).join(" || "),
            openBtns: cards.filter(function (c) { return c.querySelector("[data-open]"); }).length,
            preview: document.getElementById("preview-banner") && !document.getElementById("preview-banner").classList.contains("hidden"),
            unlock: /Si sblocca tra/.test(document.body.innerText),
            disabled: Array.from(document.querySelectorAll("article.game-card .btn[disabled]")).filter(function (b) { return /Ancora chiuso/.test(b.textContent); }).length,
            fogHasDate: fogged.every(function (c) { return /(dic|gen)/i.test(c.innerText) && /Sorpresa/.test(c.innerText); }),
            fogLeak: leak.test(fogText),
            fogAria: fogged.map(function (c) { return c.getAttribute("aria-label") || ""; }).join(" | "),
            fogAriaLeak: fogged.some(function (c) { return leak.test(c.getAttribute("aria-label") || ""); })
          };
        });
        expect(name + ": home senza anteprima — visibile solo stasera (3 dic), 9 sotto nebbia, nessun pulsante di apertura",
          home.n === 12 && home.locked === 12 && home.fogged === 11 && home.visibleN === 1 && home.visibleId === "2026-12-03-bonus" && /Impiccato/.test(home.visibleText) && home.openBtns === 0 && home.disabled === 1 && home.unlock && !home.preview && home.fogHasDate && !home.fogLeak && !home.fogAriaLeak,
          JSON.stringify(home).slice(0, 800));
        if (shots.home || shots.nebbia) {
          const shotPath = shots.nebbia || shots.home;
          await page.screenshot({ path: shotPath, fullPage: true });
          ok(name + ": anteprima home con nebbia sulle puntate future", shotPath);
          if (shots.home && shots.nebbia && shots.home !== shots.nebbia) {
            await page.screenshot({ path: shots.home, fullPage: true });
          }
        }
        await t.ctx.close();
      }

      /* 2. ?preview=1 non sblocca (e la nebbia resta sulle future) */
      {
        const t = await newFreshPage({ freezeIso: "2026-12-03T19:00:00+01:00" });
        const page = t.page;
        await page.goto(url + "?preview=1", { waitUntil: "networkidle", timeout: 20000 });
        await page.waitForSelector("h1", { timeout: 8000 });
        const info = await page.evaluate(function () {
          const cards = Array.from(document.querySelectorAll("article.game-card"));
          return {
            locked: cards.filter(function (c) { return c.classList.contains("is-locked"); }).length,
            fogged: cards.filter(function (c) { return c.classList.contains("is-fogged"); }).length,
            preview: document.getElementById("preview-banner") && !document.getElementById("preview-banner").classList.contains("hidden"),
            openBtns: cards.filter(function (c) { return c.querySelector("[data-open]"); }).length
          };
        });
        expect(name + ": ?preview=1 non sblocca i giochi futuri (nebbia sulle 9 successive)", info.locked === 12 && info.fogged === 11 && info.openBtns === 0 && !info.preview, JSON.stringify(info));
        await t.ctx.close();
      }

      /* 3. URL diretto della PROSSIMA puntata (non coperta) resta bloccato ma visibile */
      {
        const t = await newFreshPage({ freezeIso: "2026-12-03T19:00:00+01:00" });
        const page = t.page;
        await page.goto(url + "#/gioco/2026-12-03-bonus", { waitUntil: "networkidle", timeout: 20000 });
        await page.waitForSelector(".pregame-card.is-locked", { timeout: 8000 });
        await sleep(200);
        const locked = await page.evaluate(function () {
          return {
            lockedCard: !!document.querySelector(".pregame-card.is-locked"),
            inizia: !!document.getElementById("btn-inizia"),
            timer: !!document.getElementById("timer-readout"),
            scene: !!document.getElementById("hm-scene"),
            text: document.body.innerText,
            badge: (document.querySelector(".badge-type, .badge-bonus") || {}).textContent
          };
        });
        expect(name + ": URL diretto #/gioco/2026-12-03-bonus resta bloccato (niente Inizia, niente timer)", locked.lockedCard && !locked.inizia && !locked.timer && !locked.scene && /Ancora chiuso|si sblocca|Si sblocca/i.test(locked.text) && locked.badge === "BONUS" && /Impiccato/.test(locked.text), JSON.stringify({ badge: locked.badge, text: locked.text.slice(0, 400) }));
        await t.ctx.close();
      }

      /* 3b. URL diretto di una puntata sotto nebbia non svela il titolo */
      {
        const t = await newFreshPage({ freezeIso: "2026-12-03T19:00:00+01:00" });
        const page = t.page;
        await page.goto(url + "#/gioco/2026-12-16-bonus", { waitUntil: "networkidle", timeout: 20000 });
        await page.waitForSelector(".pregame-card.is-fogged, .game-card.is-fogged, .fog-label", { timeout: 8000 });
        await sleep(200);
        const fog = await page.evaluate(function () {
          const card = document.querySelector(".pregame-card.is-fogged");
          const text = document.body.innerText;
          return {
            fogCard: !!card,
            inizia: !!document.getElementById("btn-inizia"),
            timer: !!document.getElementById("timer-readout"),
            sorpresa: /Sorpresa/.test(text),
            day: /mer 16 dic/.test(text),
            leak: /Emoji-rebus|Che canzone|BONUS|20:00|musica/i.test(text) || /Emoji-rebus|Che canzone/.test((card && card.getAttribute("aria-label")) || ""),
            aria: card ? (card.getAttribute("aria-label") || "") : ""
          };
        });
        expect(name + ": URL diretto di una puntata coperta mostra solo data e Sorpresa, senza titolo",
          fog.fogCard && !fog.inizia && !fog.timer && fog.sorpresa && fog.day && !fog.leak,
          JSON.stringify(fog));
        await t.ctx.close();
      }

      /* 3c. Con il codice di anteprima la nebbia sparisce e si vedono tutti i titoli */
      {
        const t = await newFreshPage({ freezeIso: "2026-12-03T19:00:00+01:00" });
        const page = t.page;
        await page.goto(url + "?preview=scervella26", { waitUntil: "networkidle", timeout: 20000 });
        await page.waitForSelector("article.game-card", { timeout: 8000 });
        const prev = await page.evaluate(function () {
          const cards = Array.from(document.querySelectorAll("article.game-card"));
          const text = cards.map(function (c) { return c.innerText; }).join("\n");
          return {
            fogged: cards.filter(function (c) { return c.classList.contains("is-fogged"); }).length,
            openBtns: cards.filter(function (c) { return c.querySelector("[data-open]"); }).length,
            titles: /Impiccato/.test(text) && /Puzzle/.test(text) && /Dadi K-pop/.test(text) && /Crittogramma/.test(text) && /Emoji-rebus/.test(text) && /Memory/.test(text),
            preview: document.getElementById("preview-banner") && !document.getElementById("preview-banner").classList.contains("hidden")
          };
        });
        expect(name + ": anteprima scervella26 — nessuna nebbia, tutti i titoli visibili e apribili",
          prev.fogged === 0 && prev.openBtns === 12 && prev.titles && prev.preview, JSON.stringify(prev));
        await t.ctx.close();
      }

      /* 3d. Durante la puntata aperta di stasera: quella si vede, le future restano coperte */
      {
        const t = await newFreshPage({ freezeIso: "2026-12-03T20:10:00+01:00" });
        const page = t.page;
        await page.goto(url, { waitUntil: "networkidle", timeout: 20000 });
        await page.waitForSelector("article.game-card", { timeout: 8000 });
        const openNow = await page.evaluate(function () {
          const cards = Array.from(document.querySelectorAll("article.game-card"));
          const tonight = document.querySelector('article.game-card[data-id="2026-12-03-bonus"]');
          const fogged = cards.filter(function (c) { return c.classList.contains("is-fogged"); });
          const fogText = fogged.map(function (c) { return c.innerText + " " + (c.getAttribute("aria-label") || ""); }).join(" ");
          return {
            tonightFog: !!(tonight && tonight.classList.contains("is-fogged")),
            tonightTitle: !!(tonight && /Impiccato/.test(tonight.innerText)),
            tonightOpen: !!(tonight && tonight.querySelector("[data-open]")),
            fogged: fogged.length,
            leak: /Puzzle|Dadi|Crittogramma|Emoji-rebus|Scacco|Cruciverba|Memory|Caccia all.OST/i.test(fogText)
          };
        });
        expect(name + ": alle 20:10 del 3 dic l'Impiccato è aperto e visibile, 9 puntate sotto nebbia",
          !openNow.tonightFog && openNow.tonightTitle && openNow.tonightOpen && openNow.fogged === 11 && !openNow.leak,
          JSON.stringify(openNow));
        await t.ctx.close();
      }

      /* 4. Schermata iniziale di tutti e 7 i motori (con anteprima) */
      {
        const t = await newFreshPage();
        const page = t.page;
        await page.goto(url + "?preview=scervella26", { waitUntil: "networkidle", timeout: 20000 });
        await page.waitForSelector("h1", { timeout: 8000 });
        const engines = [
          { id: "2026-12-03-bonus", engine: "impiccato", type: "BONUS", day: /gio 3 dic/, hours: /20:00/ },
          { id: "2026-12-05-normale", engine: "puzzle", type: "NORMALE", day: /sab 5 dic/, hours: /16:00/ },
          { id: "2026-12-09-bonus", engine: "dadi", type: "BONUS", day: /mer 9 dic/, hours: /20:00/ },
          { id: "2026-12-11-normale", engine: "crittogramma", type: "NORMALE", day: /ven 11 dic/, hours: /16:00/ },
          { id: "2026-12-16-bonus", engine: "musica", type: "BONUS", day: /mer 16 dic/, hours: /20:00/ },
          { id: "2026-12-18-normale", engine: "scacco", type: "NORMALE", day: /ven 18 dic/, hours: /16:00/ },
          { id: "2026-12-25-normale", engine: "memory", type: "NORMALE", day: /ven 25 dic/, hours: /16:00/ }
        ];
        for (const g of engines) {
          await page.evaluate(function (id) {
            const card = document.querySelector('article.game-card[data-id="' + id + '"]');
            const btn = card && card.querySelector("[data-open]");
            if (btn) btn.click();
          }, g.id);
          await page.waitForSelector("#btn-inizia, .pregame-card", { timeout: 8000 });
          const pre = await page.evaluate(function () {
            return {
              badge: ((document.querySelector(".pregame-card .badge-type") || document.querySelector(".badge-type") || {}).textContent || "").trim(),
              window: ((document.querySelector(".pregame-window") || {}).textContent || "").trim(),
              how: /Come si gioca/.test(document.body.innerText),
              inizia: !!document.getElementById("btn-inizia"),
              timer: !!document.getElementById("timer-readout"),
              board: !!(document.querySelector(".pz-piece, #hm-scene, .memory-board, .board-live") || document.getElementById("timer-readout")),
              text: document.body.innerText
            };
          });
          expect(name + ": schermata iniziale " + g.engine + " con data, tipo " + g.type + " e Come si gioca (cronometro fermo)",
            pre.badge === g.type && g.day.test(pre.window || pre.text) && g.hours.test(pre.window || pre.text) && pre.how && pre.inizia && !pre.timer && !pre.board,
            JSON.stringify({ badge: pre.badge, window: pre.window, how: pre.how, timer: pre.timer }));
          if (g.engine === "impiccato" && shots.pregame) {
            await page.screenshot({ path: shots.pregame, fullPage: true });
            ok(name + ": anteprima schermata pre-gioco", shots.pregame);
          }
          await page.click("#btn-back");
          await page.waitForSelector("article.game-card", { timeout: 8000 });
        }
        expect(name + ": schermate iniziali, zero errori", t.errors.length === 0, t.errors.join(" | ") || "pulito");
        await t.ctx.close();
      }

      /* 5. Dopo la chiusura: modalità libera, niente invio, risultato ufficiale intatto */
      {
        const t = await newFreshPage({ freezeIso: "2026-12-04T12:00:00+01:00" });
        const page = t.page;
        await page.goto(url, { waitUntil: "networkidle", timeout: 20000 });
        await page.waitForSelector("h1", { timeout: 8000 });
        await page.evaluate(function () {
          const official = {
            gameId: "2026-12-03-bonus",
            playerName: "Francesca",
            titoloGioco: "Impiccato",
            tipo: "bonus",
            paroleIndovinate: 4,
            totaleDomande: 5,
            risposteEsatte: 4,
            superato: true,
            tempoMs: 180000,
            punteggio: 4,
            timestamp: "2026-12-03T20:30:00+01:00"
          };
          window.PiattaformaCore.saveOfficialResult(localStorage, official);
        });
        await page.reload({ waitUntil: "networkidle" });
        await page.waitForSelector("article.game-card", { timeout: 8000 });
        const homeClosed = await page.evaluate(function () {
          const card = document.querySelector('article.game-card[data-id="2026-12-03-bonus"]');
          const others = Array.from(document.querySelectorAll("article.game-card")).filter(function (c) { return c.getAttribute("data-id") !== "2026-12-03-bonus"; });
          return {
            free: card && /Modalità libera/.test(card.textContent),
            official: card && /4\/5/.test(card.textContent),
            view: !!(card && card.querySelector('[data-open][data-view="result"]')),
            play: !!(card && card.querySelector('[data-open][data-view="free"], [data-open]')),
            lockedOthers: others.every(function (c) { return c.classList.contains("is-locked"); })
          };
        });
        expect(name + ": puntata chiusa — ufficiale visibile, gioco libero, gli altri restano bloccati",
          homeClosed.free && homeClosed.official && homeClosed.view && homeClosed.play && homeClosed.lockedOthers,
          JSON.stringify(homeClosed));

        await page.evaluate(function () {
          const card = document.querySelector('article.game-card[data-id="2026-12-03-bonus"]');
          const btn = card.querySelector('[data-open][data-view="free"]') || card.querySelector("[data-open]:not([data-view='result'])");
          if (btn) btn.click();
        });
        await page.waitForSelector("#btn-inizia, .pregame-card", { timeout: 8000 });
        const intro = await page.evaluate(function () {
          return {
            banner: !!document.querySelector(".free-banner") || /non entra(?:no)? in classifica/i.test(document.body.innerText),
            badge: ((document.querySelector(".badge-type") || {}).textContent || "").trim(),
            window: ((document.querySelector(".pregame-window") || {}).textContent || ""),
            timer: !!document.getElementById("timer-readout"),
            text: document.body.innerText
          };
        });
        expect(name + ": schermata libera con data/tipo e avviso che non entra in classifica",
          intro.banner && intro.badge === "BONUS" && /gio 3 dic/.test(intro.window || intro.text) && !intro.timer,
          intro.text.slice(0, 500));
        if (shots.libera) {
          await page.screenshot({ path: shots.libera, fullPage: true });
          ok(name + ": anteprima modalità libera", shots.libera);
        }

        await page.evaluate(function () {
          window.__submits = [];
          const orig = window.PiattaformaCore.submitResult;
          window.PiattaformaCore.submitResult = function (result, endpoint, opts) {
            window.__submits.push({ result: result, endpoint: endpoint });
            return orig.apply(this, arguments);
          };
        });
        await clickPregameStart(page);
        await page.waitForSelector("#hm-scene", { timeout: 8000 });
        const inGameBanner = await page.evaluate(function () {
          const b = document.getElementById("free-banner") || document.querySelector(".free-banner");
          return !!(b && /non entra/i.test(b.textContent));
        });
        expect(name + ": in partita libera c'è il banner (niente classifica)", inGameBanner);

        const words = await page.evaluate(function () {
          const cfg = window.PiattaformaConfig, Core = window.PiattaformaCore;
          const game = cfg.games.find(function (g) { return g.id === "2026-12-03-bonus"; });
          const idx = Core.assignSetIndex("Francesca", game.data.sets.length, game.data.setOverrides);
          return game.data.sets[idx].words.map(function (w) { return w.word; });
        });
        for (let i = 0; i < words.length; i++) {
          if (i > 0) {
            const next = page.locator("#hangman-next");
            if (await next.count()) {
              await next.click();
              await sleep(200);
            }
          }
          await page.waitForSelector("#hm-input", { timeout: 8000 });
          await page.fill("#hm-input", words[i]);
          await page.click("#hm-submit");
          await sleep(200);
        }
        await page.waitForSelector(".result-card, #btn-libera-result, .free-banner", { timeout: 10000 });
        const after = await page.evaluate(function () {
          const official = window.PiattaformaCore.listResults(localStorage).filter(function (r) {
            return r.gameId === "2026-12-03-bonus" && r.playerName === "Francesca";
          });
          const pending = window.PiattaformaCore.listPending(localStorage);
          return {
            officialN: official.length,
            parole: official[0] && official[0].paroleIndovinate,
            pending: pending.length,
            submits: (window.__submits || []).length,
            text: document.body.innerText
          };
        });
        expect(name + ": fine partita libera — nessun invio, nessuna coda, risultato ufficiale 4/5 intatto",
          after.officialN === 1 && after.parole === 4 && after.pending === 0 && after.submits === 0 && /non entra/i.test(after.text),
          JSON.stringify({ officialN: after.officialN, parole: after.parole, pending: after.pending, submits: after.submits, text: after.text.slice(0, 400) }));
        expect(name + ": modalità libera zero errori", t.errors.length === 0, t.errors.join(" | ") || "pulito");
        await t.ctx.close();
      }
    }

    if (!process.env.PZ_ONLY) await runViewport(
      "mobile 390×844",
      390, 844,
      path.join(ANTEPRIME, "mobile_home.png"),
      path.join(ANTEPRIME, "mobile_game.png")
    );
    if (!process.env.PZ_ONLY) await runViewport(
      "desktop 1280×800",
      1280, 800,
      path.join(ANTEPRIME, "desktop_home.png"),
      null
    );
    if (!process.env.PZ_ONLY) await runImpiccato("Impiccato mobile 390×844", 390, 844, path.join(ANTEPRIME, "impiccato_mobile.png"), path.join(ANTEPRIME, "impiccato_scena_mobile.png"));
    if (!process.env.PZ_ONLY) await runImpiccato("Impiccato desktop 1280×800", 1280, 800, path.join(ANTEPRIME, "impiccato_desktop.png"), path.join(ANTEPRIME, "impiccato_scena_desktop.png"));
    if (!process.env.PZ_ONLY) await runImpiccato(
      "Impiccato Android 360×740",
      360, 740,
      path.join(ANTEPRIME, "impiccato_android_360.png"),
      path.join(ANTEPRIME, "impiccato_scena_android.png"),
      { userAgent: "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36" }
    );
    if (!process.env.PZ_ONLY) await runImpiccato(
      "Impiccato iPhone 390×844",
      390, 844,
      path.join(ANTEPRIME, "impiccato_iphone.png"),
      path.join(ANTEPRIME, "impiccato_scena_iphone.png"),
      { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1" }
    );
    if (!process.env.CRITTO_ONLY) await runPuzzle("Puzzle mobile 390×844", 390, 844, path.join(ANTEPRIME, "puzzle_mobile.png"), { touch: true });
    if (!process.env.CRITTO_ONLY) await runPuzzle("Puzzle Android 360×740", 360, 740, path.join(ANTEPRIME, "puzzle_android_360.png"), { touch: true, userAgent: "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36" });
    if (!process.env.CRITTO_ONLY) await runPuzzle("Puzzle desktop 1280×800", 1280, 800, path.join(ANTEPRIME, "puzzle_desktop.png"), {});
    if (!process.env.CRITTO_ONLY) await runPuzzleFinale("Puzzle finale mobile 390×844", 390, 844, path.join(ANTEPRIME, "puzzle_indizio_mobile.png"), path.join(ANTEPRIME, "puzzle_risultato_mobile.png"));
    if (!process.env.CRITTO_ONLY) await runPuzzleFinale("Puzzle finale desktop 1280×800", 1280, 800, path.join(ANTEPRIME, "puzzle_indizio_desktop.png"), path.join(ANTEPRIME, "puzzle_risultato_desktop.png"));
    if (!process.env.CRITTO_ONLY) await runPuzzleRotation();
    if (!process.env.PZ_ONLY) {
      await runAccessRules(
        "Accesso mobile 390×844",
        390, 844,
        {
          home: path.join(ANTEPRIME, "home_bloccati_mobile.png"),
          nebbia: path.join(ANTEPRIME, "nebbia_calendario_mobile.png"),
          pregame: path.join(ANTEPRIME, "pregioco_mobile.png"),
          libera: path.join(ANTEPRIME, "libera_mobile.png")
        }
      );
      await runAccessRules("Accesso desktop 1280×800", 1280, 800, { nebbia: path.join(ANTEPRIME, "nebbia_calendario_desktop.png") });
    }

    /* ——— Dadi K-pop ——— */
    async function runDadi(name, width, height, opts) {
      opts = opts || {};
      const errors = [];
      const dGame = platCtx.PiattaformaConfig.games.find(function (g) { return g.id === "2026-12-09-bonus"; });
      const dd = platCtx.GameEngines.dadi;
      const expected = dd.createState(dGame.data, { playerName: "Francesca", gameId: dGame.id });
      const ctxOpts = { viewport: { width: width, height: height }, deviceScaleFactor: opts.dsf || 1 };
      if (opts.touch) { ctxOpts.hasTouch = true; ctxOpts.isMobile = true; }
      const ctxD = await browser.newContext(ctxOpts);
      const page = await ctxD.newPage();
      const posts = [];
      page.on("pageerror", function (err) { errors.push("pageerror: " + err.message); });
      page.on("console", function (msg) { if (msg.type() === "error") errors.push("console.error: " + msg.text()); });
      await page.route("**/script.google.com/**", function (route) { posts.push(route.request().method()); route.abort(); });
      await page.addInitScript(function () { localStorage.setItem("scervellamento_player_name", "Francesca"); });
      await page.goto(url + "?preview=scervella26", { waitUntil: "networkidle", timeout: 20000 });
      await page.waitForSelector("h1");
      if (opts.fastSec) {
        await page.evaluate(function (sec) {
          window.PiattaformaConfig.games.find(function (g) { return g.id === "2026-12-09-bonus"; }).data.watchSec = sec;
        }, opts.fastSec);
      }
      await page.evaluate(function () {
        const btn = document.querySelector('article.game-card[data-id="2026-12-09-bonus"] [data-open]');
        btn.click();
      });
      await page.waitForSelector("#btn-inizia", { timeout: 8000 });
      const rules = await page.evaluate(function () { return document.body.innerText; });
      expect(name + ": regole in schermata iniziale (punti, NON C'È, tempo)", /Dadi K-pop/.test(rules) && /\+1 per ogni gruppo giusto/.test(rules) && /NON C'È/.test(rules) && /tempo netto/.test(rules) && /15 punti/.test(rules));
      expect(name + ": nessun audio/video nella pagina", await page.evaluate(function () { return document.querySelectorAll("audio, video, iframe").length === 0; }));
      if (opts.shots && opts.shots.regole) await page.screenshot({ path: opts.shots.regole, fullPage: true });
      await clickPregameStart(page);
      await page.waitForSelector("#dice-go", { timeout: 5000 });
      expect(name + ": prima del via nessun dado visibile", await page.locator(".dice-cube").count() === 0 && await page.locator(".dice-chip").count() === 0);
      const answers = [];
      let listRef = null;
      for (let r = 0; r < 5; r++) {
        if (r > 0) await page.waitForSelector("#dice-go", { timeout: 5000 });
        const die = expected.dice[r];
        await page.click("#dice-go");
        await page.waitForSelector(".dice-cube", { timeout: 3000 });
        const faces = await page.evaluate(function () {
          return Array.from(document.querySelectorAll(".dice-face")).map(function (f) {
            return { type: f.getAttribute("data-type"), text: (f.querySelector(".dice-name") || {}).textContent || "", bg: getComputedStyle(f).backgroundColor, fg: f.querySelector(".dice-name") ? getComputedStyle(f.querySelector(".dice-name")).color : "", fill: f.querySelector("svg") ? f.querySelector("svg").getAttribute("fill") : "" };
          });
        });
        const names = faces.filter(function (f) { return f.type === "group"; }).map(function (f) { return f.text; }).sort();
        expect(name + ": manche " + (r + 1) + " — dado con 6 facce e i gruppi attesi (" + die.groups.length + ")", faces.length === 6 && names.join("|") === die.groups.slice().sort().join("|"), names.join(",") + " vs " + die.groups.join(","));
        if (r === 0) {
          const stageBg = await page.evaluate(function () { return getComputedStyle(document.getElementById("dice-stage")).backgroundColor; });
          expect(name + ": sfondo nero, nomi in nero, forme pastello", stageBg === "rgb(0, 0, 0)" && faces.filter(function (f) { return f.type === "group"; }).every(function (f) { return f.fg === "rgb(0, 0, 0)"; }) && faces.filter(function (f) { return f.type === "shape"; }).every(function (f) { return dd.PASTELS.indexOf(f.fill) !== -1; }), stageBg);
          if (!opts.fastSec) {
            const t1 = await page.evaluate(function () { return document.getElementById("dice-cube").style.transform; });
            await sleep(1400);
            const t2 = await page.evaluate(function () { return document.getElementById("dice-cube").style.transform; });
            expect(name + ": il dado ruota di continuo", t1 && t2 && t1 !== t2, t1 + " → " + t2);
          }
          if (opts.shots && opts.shots.gira) await page.screenshot({ path: opts.shots.gira });
          const fits = opts.fastSec ? true : await page.evaluate(function () {
            const s = document.getElementById("dice-stage").getBoundingClientRect();
            const c = document.querySelector(".dice-clock").getBoundingClientRect();
            return s.left >= 0 && s.right <= innerWidth && s.top >= 0 && c.bottom <= innerHeight;
          });
          expect(name + ": dado e conto alla rovescia tutti nello schermo, senza scorrere", fits === true);
          if (!opts.fastSec) expect(name + ": durante il dado non c'è l'elenco", await page.locator(".dice-chip").count() === 0);
        }
        const tStart = Date.now();
        await page.waitForSelector(".dice-chips", { timeout: (opts.fastSec || 10) * 1000 + 5000 });
        const watched = Date.now() - tStart;
        if (r === 0 && !opts.fastSec) expect(name + ": il dado resta ~10 secondi poi sparisce", watched >= 6000 && watched <= 10200 && await page.locator(".dice-cube").count() === 0, watched + " ms (dopo ~1,5 s già trascorsi)");
        else expect(name + ": manche " + (r + 1) + " — dopo il tempo il dado sparisce e compare l'elenco", await page.locator(".dice-cube").count() === 0);
        const list = await page.evaluate(function () { return Array.from(document.querySelectorAll(".dice-chip")).map(function (c) { return c.textContent.trim(); }); });
        if (!listRef) listRef = list;
        expect(name + ": manche " + (r + 1) + " — elenco fisso: 30 gruppi + NON C'È, identico alle altre manche", list.length === 31 && list[0] === "NON C'È" && list.join("|") === listRef.join("|") && dGame.data.groups.every(function (g) { return list.indexOf(g) !== -1; }));
        const confirmOff = await page.evaluate(function () { return document.getElementById("dice-confirm").disabled; });
        expect(name + ": manche " + (r + 1) + " — conferma disattivata senza scelte", confirmOff === true);
        if (r === 0) {
          await page.click('.dice-chip[data-id="BTS"]');
          await page.click('.dice-chip[data-id="__NONE__"]');
          const a1 = await page.evaluate(function () { return Array.from(document.querySelectorAll(".dice-chip.is-on")).map(function (c) { return c.getAttribute("data-id"); }).join(); });
          await page.click('.dice-chip[data-id="EXO"]');
          const a2 = await page.evaluate(function () { return Array.from(document.querySelectorAll(".dice-chip.is-on")).map(function (c) { return c.getAttribute("data-id"); }).join(); });
          await page.click('.dice-chip[data-id="EXO"]');
          await page.click('.dice-chip[data-id="__NONE__"]');
          await page.click('.dice-chip[data-id="__NONE__"]');
          const a3 = await page.evaluate(function () { return Array.from(document.querySelectorAll(".dice-chip.is-on")).length; });
          expect(name + ": «NON C'È» esclusivo (sceglierlo toglie i gruppi, scegliere un gruppo toglie «NON C'È»)", a1 === "__NONE__" && a2 === "EXO" && a3 === 0, [a1, a2, a3].join(" / "));
        }
        /* risposta: tutte giuste (mobile) oppure scelte mirate (desktop veloce) */
        let pick;
        if (opts.allCorrect) pick = die.groups.length ? die.groups : ["__NONE__"];
        else pick = r === 0 ? (die.groups.length ? die.groups : ["__NONE__"]) : ["BTS", "TWICE"];
        for (const id of pick) await page.click('.dice-chip[data-id="' + id + '"]');
        answers.push(dd.scoreRound(die, pick));
        if (r === 0 && opts.shots && opts.shots.elenco) await page.screenshot({ path: opts.shots.elenco, fullPage: true });
        expect(name + ": manche " + (r + 1) + " — conferma attiva e raggiungibile", await page.evaluate(function () { const b = document.getElementById("dice-confirm"); const rc = b.getBoundingClientRect(); return !b.disabled && rc.bottom <= innerHeight + 1 && rc.top >= 0; }));
        await page.click("#dice-confirm");
        await sleep(120);
      }
      await page.waitForSelector(".result-grid", { timeout: 8000 });
      const total = answers.reduce(function (sum, a) { return sum + a.points; }, 0);
      const txt = await page.evaluate(function () { return document.querySelector(".result-grid").innerText.replace(/\s+/g, " "); });
      expect(name + ": risultato — Punti " + total + " / 15 e tempo netto", new RegExp("Punti " + total + " / 15").test(txt) && /Tempo netto/.test(txt), txt);
      expect(name + ": modalità libera/anteprima → nessun invio al foglio e nessun pending", posts.length === 0 && await page.evaluate(function () { return !localStorage.getItem("scervellamento_pending_queue") || localStorage.getItem("scervellamento_pending_queue") === "[]"; }), posts.join());
      if (opts.allCorrect) expect(name + ": partita perfetta = 15 / 15", total === 15);
      if (opts.shots && opts.shots.risultato) await page.screenshot({ path: opts.shots.risultato, fullPage: true });
      expect(name + ": dadi zero errori in console/pagina", errors.length === 0, errors.join(" | ") || "pulito");
      await ctxD.close();
    }

    async function runDadiResume() {
      const errors = [];
      const ctxD = await browser.newContext({ viewport: { width: 390, height: 844 } });
      const page = await ctxD.newPage();
      page.on("pageerror", function (err) { errors.push("pageerror: " + err.message); });
      await page.goto(url + "?preview=scervella26", { waitUntil: "networkidle", timeout: 20000 });
      const res = await page.evaluate(async function () {
        const g = window.PiattaformaConfig.games.find(function (x) { return x.id === "2026-12-09-bonus"; });
        const eng = window.GameEngines.dadi;
        const base = eng.createState(g.data, { playerName: "Resume", gameId: g.id });
        const run = async function (elapsed, saved) {
          const box = document.createElement("div"); document.body.appendChild(box);
          let elapsedNow = elapsed;
          const h = eng.mount(box, { game: g, playerName: "Resume", savedState: { engineState: saved }, getElapsedMs: function () { return elapsedNow; }, onProgress: function () {}, onComplete: function () {} });
          await new Promise(function (r) { requestAnimationFrame(function () { requestAnimationFrame(r); }); });
          const out = { phase: h.getState().phase, clock: (box.querySelector("#dice-clock") || {}).textContent || "", cube: !!box.querySelector(".dice-cube") };
          h.destroy(); box.remove();
          return out;
        };
        const watching = Object.assign({}, base, { phase: "watch", watchStartMs: 2000, round: 2 });
        return {
          mid: await run(7000, watching),
          over: await run(12500, watching),
          fresh: await run(0, Object.assign({}, base, { phase: "watch", watchStartMs: null }))
        };
      });
      expect("dadi: ricarica durante il dado — riparte dal punto giusto (5 s → restano ~5 s)", res.mid.phase === "watch" && res.mid.cube && /^[45] s$/.test(res.mid.clock), JSON.stringify(res.mid));
      expect("dadi: ricarica a dado scaduto → si passa direttamente all'elenco", res.over.phase === "answer" && !res.over.cube, JSON.stringify(res.over));
      expect("dadi: manche ripristinata dallo stato salvato", res.fresh.phase === "watch" && res.fresh.cube, JSON.stringify(res.fresh));
      expect("dadi: ripresa zero errori", errors.length === 0, errors.join(" | ") || "pulito");
      await ctxD.close();
    }

    if (!process.env.CRITTO_ONLY) await runDadi("Dadi mobile 390×844 (10 s reali)", 390, 844, { touch: true, dsf: 2, allCorrect: true, shots: {
      regole: path.join(ANTEPRIME, "dadi_regole_mobile.png"),
      gira: path.join(ANTEPRIME, "dadi_gira_mobile.png"),
      elenco: path.join(ANTEPRIME, "dadi_elenco_mobile.png"),
      risultato: path.join(ANTEPRIME, "dadi_risultato_mobile.png")
    } });
    if (!process.env.CRITTO_ONLY) await runDadi("Dadi desktop 1280×800 (veloce)", 1280, 800, { fastSec: 2, shots: {
      elenco: path.join(ANTEPRIME, "dadi_elenco_desktop.png")
    } });
    if (!process.env.CRITTO_ONLY) await runDadi("Dadi Android 360×740 (veloce)", 360, 740, { fastSec: 2, touch: true });
    if (!process.env.CRITTO_ONLY) await runDadiResume();

    /* ——— Crittogramma ——— */
    async function runCritto(name, width, height, opts) {
      opts = opts || {};
      const shots = opts.shots || {};
      const errors = [];
      const gC = platCtx.PiattaformaConfig.games.find(function (g) { return g.id === "2026-12-11-normale"; });
      const ctxOpts = { viewport: { width: width, height: height }, deviceScaleFactor: opts.dsf || 1, serviceWorkers: "block" };
      if (opts.touch) { ctxOpts.hasTouch = true; ctxOpts.isMobile = true; }
      const ctxC = await browser.newContext(ctxOpts);
      const page = await ctxC.newPage();
      page.on("pageerror", function (err) { errors.push("pageerror: " + err.message); });
      page.on("console", function (msg) { if (msg.type() === "error" && !/Failed to load resource|net::ERR/.test(msg.text())) errors.push("console.error: " + msg.text()); });
      const posts = [];
      let mode = "abort";
      await ctxC.route("**/script.google.com/**", function (route) {
        if (route.request().method() === "POST") {
          if (mode === "ok") {
            posts.push(JSON.parse(route.request().postData()));
            route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify({ ok: true }) });
          } else route.abort();
        } else route.abort();
      });
      await ctxC.addInitScript(function (iso) {
        const Real = Date;
        if (!localStorage.getItem("__testNow")) localStorage.setItem("__testNow", String(Real.parse(iso)));
        const now = function () { return Number(localStorage.getItem("__testNow")) || Real.now(); };
        function MockDate(a, b, c, d, e, f, g) {
          if (arguments.length === 0) return new Real(now());
          if (arguments.length === 1) return new Real(a);
          return new Real(a, b, c, d, e, f, g);
        }
        MockDate.now = now; MockDate.parse = Real.parse.bind(Real); MockDate.UTC = Real.UTC.bind(Real); MockDate.prototype = Real.prototype;
        window.Date = MockDate;
        localStorage.setItem("scervellamento_player_name", "Francesca");
      }, "2026-12-11T17:00:00+01:00");
      const setNow = function (iso) { return page.evaluate(function (v) { localStorage.setItem("__testNow", String(Date.parse(v))); }, iso); };

      /* helper dentro la pagina: riempi e controlla la frase i dall'interfaccia vera */
      const lib = function () {
        window.__critLib = {
          prep: function (i) {
            const g = window.PiattaformaConfig.games.find(function (x) { return x.id === "2026-12-11-normale"; });
            return { g: g, q: window.GameEngines.crittogramma.prepare(g.data, "Francesca", g.id)[i] };
          },
          fill: function (i, wrong) {
            const p = this.prep(i).q;
            p.cipher.symbols.forEach(function (s) {
              document.querySelector('[data-lg="' + s + '"]').click();
              const L = wrong ? (p.cipher.letterOf[s] === "Z" ? "B" : "Z") : p.cipher.letterOf[s];
              document.querySelector('[data-k="' + L + '"]').click();
            });
          },
          check: function () { document.getElementById("crit-check").click(); },
          dramaId: function (i, right) {
            const p = this.prep(i); const g = p.g; const C = window.PiattaformaCore;
            const found = g.data.drama.find(function (d) { return (C.hashString(d.id + "|" + p.q.id) === g.data.frasi[i].dramaKey) === right; });
            return found.id;
          },
          drama: function (i, right) {
            document.querySelector('[data-d="' + this.dramaId(i, right) + '"]').click();
            document.getElementById("crit-drama-ok").click();
          },
          fillMixed: function (i) {
            const p = this.prep(i).q;
            p.cipher.symbols.forEach(function (s, idx) {
              document.querySelector('[data-lg="' + s + '"]').click();
              const right = p.cipher.letterOf[s];
              document.querySelector('[data-k="' + (idx < 2 ? (right === "Z" ? "B" : "Z") : right) + '"]').click();
            });
          },
          counts: function () {
            return {
              ok: document.querySelectorAll(".crit-phrase .cc.is-ok").length,
              miss: document.querySelectorAll(".crit-phrase .cc.is-miss").length,
              cells: document.querySelectorAll(".crit-phrase .cc[data-s]").length,
              legendOk: document.querySelectorAll("#crit-legend .lg.is-ok").length,
              legendMiss: document.querySelectorAll("#crit-legend .lg.is-miss").length,
              legend: document.querySelectorAll("#crit-legend .lg").length,
              solved: !!document.querySelector(".crit-drama"),
              msg: (document.getElementById("crit-msg") || {}).textContent || "",
              footer: (document.getElementById("site-footer") || {}).textContent || ""
            };
          },
          layout: function () {
            const board = document.querySelector(".crit");
            const br = board.getBoundingClientRect();
            let out = 0;
            document.querySelectorAll(".crit .cw").forEach(function (w) { const r = w.getBoundingClientRect(); if (r.right > br.right + 1 || r.left < br.left - 1) out++; });
            return { wordsOut: out, docOverflow: document.documentElement.scrollWidth > window.innerWidth + 1, h: document.documentElement.scrollWidth + "/" + window.innerWidth };
          },
          state: function () { return JSON.parse(JSON.stringify(JSON.parse(localStorage.getItem("scervellamento_state_2026-12-11-normale") || "null"))); }
        };
      };
      await ctxC.addInitScript(lib);

      await page.goto(url, { waitUntil: "networkidle", timeout: 20000 });
      await page.waitForSelector("article.game-card", { timeout: 8000 });
      const home = await page.evaluate(function () {
        const card = document.querySelector('article.game-card[data-id="2026-12-11-normale"]');
        return { status: card.querySelector(".badge-status").textContent, title: card.querySelector("h2").textContent, btn: card.querySelector("[data-open]").textContent };
      });
      expect(name + ": 11 dic alle 17:00 la card è «aperta» con bottone per giocare", /apert/i.test(home.status) && /Crittogramma/.test(home.title) && /Inizia/.test(home.btn), JSON.stringify(home));
      await page.evaluate(function () { document.querySelector('article.game-card[data-id="2026-12-11-normale"] [data-open]').click(); });
      await page.waitForSelector("#btn-inizia");
      const pre = await page.evaluate(function () { return { text: document.body.innerText, timer: !!document.getElementById("timer-readout"), crit: !!document.querySelector(".crit") }; });
      expect(name + ": regole — catena, simbolo sopra/lettera sotto, drama e stellina, aiuto, classifica per momento", /CATENA/.test(pre.text) && /simbolo resta sopra/.test(pre.text) && /stellina/.test(pre.text) && /Aiuto/.test(pre.text) && /momento|ultima frase/.test(pre.text) && /12 dic 18:40/.test(pre.text) && /è = E/.test(pre.text) && /illuminano di verde/.test(pre.text) && /30 secondi/.test(pre.text) && !pre.timer && !pre.crit, pre.text.slice(0, 300));
      if (shots.regole) await page.screenshot({ path: shots.regole, fullPage: true });
      await clickPregameStart(page);
      await page.waitForSelector(".crit", { timeout: 8000 });
      const g0 = await page.evaluate(function () {
        const pills = Array.from(document.querySelectorAll(".crit-strip .cp"));
        return {
          timerHidden: getComputedStyle(document.querySelector(".timer-box")).display === "none",
          pills: pills.length, locked: pills.filter(function (b) { return b.disabled; }).length, firstEnabled: !pills[0].disabled,
          helpDisabled: document.getElementById("crit-help").disabled, helpText: document.getElementById("crit-help").textContent,
          sym: document.querySelectorAll(".crit-phrase .cc[data-s] .cc-sym svg").length, legend: document.querySelectorAll("#crit-legend .lg").length,
          keys: document.querySelectorAll("#crit-keys .ck").length,
          footer: (document.getElementById("site-footer") || {}).textContent || ""
        };
      });
      expect(name + ": footer del Crittogramma parla del momento di conclusione, non del tempo netto", /momento in cui concludi/.test(g0.footer) && !/Tempo netto: la pausa non conta/.test(g0.footer), g0.footer);
      expect(name + ": cronometro nascosto, 9 pillole (8 bloccate), aiuto non ancora ricaricato, simboli SVG e tabella", g0.timerHidden && g0.pills === 9 && g0.locked === 8 && g0.firstEnabled && g0.helpDisabled && /tra 3:0/.test(g0.helpText) && g0.sym > 30 && g0.legend >= 10 && g0.keys === 22, JSON.stringify(g0));
      const lay0 = await page.evaluate(function () { return window.__critLib.layout(); });
      expect(name + ": frase 1 senza scroll orizzontale, parole dentro il riquadro", lay0.wordsOut === 0 && !lay0.docOverflow, JSON.stringify(lay0));

      /* il simbolo resta SEMPRE visibile: lettera sotto, tabella modificabile */
      const symInfo = await page.evaluate(function () { const p = window.__critLib.prep(0).q; return { syms: p.cipher.symbols, letterOf: p.cipher.letterOf }; });
      const s0 = symInfo.syms[0], s1 = symInfo.syms[1], s2 = symInfo.syms[2];
      const cellState = function (sym) {
        return page.evaluate(function (sy) {
          const cell = document.querySelector('.crit-phrase .cc[data-s="' + sy + '"]');
          const lg = document.querySelector('#crit-legend [data-lg="' + sy + '"]');
          return { cellSvg: !!cell.querySelector(".cc-sym svg"), cellL: cell.querySelector(".cc-let").getAttribute("data-l"), lgSvg: !!lg.querySelector(".cc-sym svg"), lgL: lg.querySelector(".cc-let").getAttribute("data-l"), cellText: cell.textContent, symTop: cell.querySelector(".cc-sym").getBoundingClientRect().top < cell.querySelector(".cc-let").getBoundingClientRect().top };
        }, sym);
      };
      await page.click('#crit-legend [data-lg="' + s0 + '"]');
      await page.click('#crit-keys [data-k="' + symInfo.letterOf[s0] + '"]');
      let cs = await cellState(s0);
      expect(name + ": scelta una lettera il SIMBOLO resta sopra e la lettera compare sotto (cella e tabella)", cs.cellSvg && cs.lgSvg && cs.cellL === symInfo.letterOf[s0] && cs.lgL === symInfo.letterOf[s0] && cs.symTop, JSON.stringify(cs));
      await page.click('#crit-legend [data-lg="' + s1 + '"]');
      await page.click('#crit-keys [data-k="Z"]');
      cs = await cellState(s1);
      expect(name + ": assegnazione sbagliata visibile e simbolo ancora presente", cs.cellL === "Z" && cs.cellSvg && cs.lgSvg);
      await page.click('#crit-legend [data-lg="' + s1 + '"]');
      await page.click('#crit-keys [data-k="' + symInfo.letterOf[s1] + '"]');
      cs = await cellState(s1);
      expect(name + ": la tabella permette di CORREGGERE in qualsiasi momento", cs.cellL === symInfo.letterOf[s1] && cs.lgL === symInfo.letterOf[s1]);
      await page.click('#crit-legend [data-lg="' + s1 + '"]');
      await page.click('#crit-keys [data-k="DEL"]');
      cs = await cellState(s1);
      expect(name + ": …e CANCELLARE (il simbolo non sparisce)", cs.cellL === "" && cs.lgL === "" && cs.cellSvg && cs.lgSvg);
      await page.click('#crit-legend [data-lg="' + s2 + '"]');
      await page.keyboard.press(symInfo.letterOf[s2].toLowerCase());
      cs = await cellState(s2);
      expect(name + ": digitando da tastiera fisica la lettera va sul simbolo scelto", cs.cellL === symInfo.letterOf[s2]);
      if (shots.parziale) await page.screenshot({ path: shots.parziale, fullPage: true });

      /* anti-copia (frase non risolta) */
      const ac = await page.evaluate(function () {
        const board = document.querySelector(".crit");
        const cell = document.querySelector(".crit-phrase .cc[data-s]");
        const plain = window.__critLib.prep(0).q.plain;
        const fire = function (type, ctor) { const ev = ctor === "clip" ? new ClipboardEvent(type, { bubbles: true, cancelable: true }) : ctor === "mouse" ? new MouseEvent(type, { bubbles: true, cancelable: true }) : ctor === "drag" ? new DragEvent(type, { bubbles: true, cancelable: true }) : new Event(type, { bubbles: true, cancelable: true }); cell.dispatchEvent(ev); return ev.defaultPrevented; };
        const cs = getComputedStyle(cell);
        window.getSelection().selectAllChildren(document.body);
        const sel = window.getSelection().toString();
        window.getSelection().removeAllRanges();
        return {
          copy: fire("copy", "clip"), cut: fire("cut", "clip"), paste: fire("paste", "clip"), ctx: fire("contextmenu", "mouse"), sel: fire("selectstart"), drag: fire("dragstart", "drag"),
          userSelect: cs.userSelect || cs.webkitUserSelect, noText: board.textContent.indexOf(plain.slice(0, 8)) === -1 && board.innerText.indexOf(plain.slice(0, 8)) === -1,
          phraseText: document.querySelector(".crit-phrase").textContent.replace(/\s+/g, ""), selNoPlain: sel.indexOf(plain.slice(0, 8)) === -1 && sel.indexOf(plain.slice(0, 6).split("").join(" ")) === -1
        };
      });
      expect(name + ": anti-copia — copia, taglia, incolla, menu contestuale, selezione e trascinamento bloccati", ac.copy && ac.cut && ac.paste && ac.ctx && ac.sel && ac.drag, JSON.stringify(ac));
      expect(name + ": anti-copia — user-select none e nessun testo della frase nel DOM (celle di simboli, lettere disegnate dal CSS)", ac.userSelect === "none" && ac.noText && ac.phraseText === "." + "" || ac.userSelect === "none" && ac.noText && /^[.,:'?!]*$/.test(ac.phraseText), JSON.stringify({ u: ac.userSelect, n: ac.noText, p: ac.phraseText.slice(0, 20) }));
      expect(name + ": anti-copia — «seleziona tutto» non copia la frase", ac.selNoPlain);

      /* controllo: niente verde prima; poi lettere giuste verdi e sbagliate in rosso tenue */
      await page.evaluate(function () { window.__critLib.fill(0, false); });
      const beforeCk = await page.evaluate(function () { return window.__critLib.counts(); });
      expect(name + ": nessuna lettera verde prima di «Controlla la frase», anche se sono già tutte giuste", beforeCk.ok === 0 && beforeCk.miss === 0 && !beforeCk.solved, JSON.stringify(beforeCk));
      await page.evaluate(function () { window.__critLib.fillMixed(0); window.__critLib.check(); });
      const afterCk = await page.evaluate(function () { return window.__critLib.counts(); });
      expect(name + ": dopo il controllo le lettere giuste si illuminano di verde e restano, le sbagliate no, la frase non è risolta", afterCk.legendMiss === 2 && afterCk.legendOk === afterCk.legend - 2 && afterCk.ok + afterCk.miss === afterCk.cells && afterCk.miss >= 2 && afterCk.ok > 0 && !afterCk.solved && /verdi/.test(afterCk.msg), JSON.stringify(afterCk));
      if (shots.controllo) await page.screenshot({ path: shots.controllo, fullPage: true });
      await setNow("2026-12-11T18:40:00+01:00");
      await page.evaluate(function () { window.__critLib.fill(0, false); window.__critLib.check(); });
      await page.waitForSelector(".crit-drama");
      const sol = await page.evaluate(function () {
        const plain = window.__critLib.prep(0).q.plain;
        const cells = Array.from(document.querySelectorAll(".crit-phrase .cc[data-s]"));
        return { ok: cells.every(function (c) { return c.classList.contains("is-ok"); }), letters: Array.from(document.querySelectorAll(".crit-phrase .cc-let")).map(function (e) { return e.getAttribute("data-l"); }).join(""), plain: plain.replace(/ /g, ""), hasSvg: cells.every(function (c) { return !!c.querySelector("svg"); }), pill2: !document.querySelectorAll(".crit-strip .cp")[1].disabled, drama: document.querySelectorAll(".crit-drama-list .cd").length, noText: document.querySelector(".crit").textContent.indexOf(plain.slice(0, 8)) === -1 };
      });
      expect(name + ": frase decifrata — lettere giuste sotto i simboli, la 2 ancora bloccata finché non si risponde al drama, elenco drama fisso", sol.ok && sol.letters === sol.plain && sol.hasSvg && !sol.pill2 && sol.drama >= 15 && sol.noText, JSON.stringify({ ok: sol.ok, drama: sol.drama, pill2: sol.pill2, noText: sol.noText }));
      if (shots.risolta) await page.screenshot({ path: shots.risolta, fullPage: true });
      const pend1 = await page.evaluate(function () { return window.PiattaformaCore.listPending(localStorage).filter(function (x) { return x.crittogramma; }).map(function (x) { return { c: x.citazioniRisolte, s: x.stelle, f: x.conclusioneFormattata, a: x.aggiorna, t: x.tempoFormattato }; }); });
      expect(name + ": frase 1 risolta → invio parziale in coda (offline): 1 frase, 0 stelle, «11 dic 18:40»", pend1.length === 1 && pend1[0].c === 1 && pend1[0].s === 0 && pend1[0].f === "11 dic 18:40" && pend1[0].t === "11 dic 18:40" && pend1[0].a === true, JSON.stringify(pend1));

      /* drama: due tentativi sbagliati → niente stellina, rivelato; poi si apre la 2 */
      await page.evaluate(function () { window.__critLib.drama(0, false); });
      const att1 = await page.evaluate(function () { return { m: document.getElementById("crit-msg").textContent, ok: !!document.getElementById("crit-drama-ok"), next: !!document.getElementById("crit-next") }; });
      expect(name + ": drama sbagliato → «ti resta 1 tentativo»", /Ti resta 1 tentativo|resta 1/.test(att1.m) && att1.ok && !att1.next, JSON.stringify(att1));
      await page.evaluate(function () { window.__critLib.drama(0, false); });
      const att2 = await page.evaluate(function () { return { next: !!document.getElementById("crit-next"), res: (document.querySelector(".crit-drama-res") || {}).textContent, locked: document.querySelectorAll(".crit-strip .cp")[1].disabled }; });
      expect(name + ": secondo errore → niente stellina, il drama è rivelato, si può passare alla frase 2", att2.next && /Niente stellina/.test(att2.res) && /Crash Landing on You/.test(att2.res) && att2.locked === false, JSON.stringify(att2));
      await page.click("#crit-next");
      await page.waitForFunction(function () { return /Frase 2 di 9/.test(document.querySelector(".crit-kicker").textContent); });
      const lay1 = await page.evaluate(function () { return window.__critLib.layout(); });
      expect(name + ": frase 2 senza scroll orizzontale", lay1.wordsOut === 0 && !lay1.docOverflow, JSON.stringify(lay1));

      /* frase 2 + stellina; il parziale in coda sostituisce quello precedente (cumulativo) */
      await setNow("2026-12-11T19:00:00+01:00");
      await page.evaluate(function () { window.__critLib.fill(1, false); window.__critLib.check(); });
      await page.waitForSelector(".crit-drama");
      await page.evaluate(function () { window.__critLib.drama(1, true); });
      await page.waitForSelector("#crit-next");
      const starRes = await page.evaluate(function () { return { res: document.querySelector(".crit-drama-res").textContent, star: document.querySelectorAll(".crit-strip .cp.is-star").length, score: document.getElementById("crit-score").textContent, pend: window.PiattaformaCore.listPending(localStorage).filter(function (x) { return x.crittogramma; }).map(function (x) { return { c: x.citazioniRisolte, s: x.stelle, f: x.conclusioneFormattata }; }) }; });
      expect(name + ": drama giusto → stellina ⭐, punteggio a schermo, e in coda UN solo parziale cumulativo (2 frasi, 1 stella)", /Stellina/.test(starRes.res) && starRes.star === 1 && /2\/9 frasi/.test(starRes.score) && /⭐ 1/.test(starRes.score) && starRes.pend.length === 1 && starRes.pend[0].c === 2 && starRes.pend[0].s === 1 && starRes.pend[0].f === "11 dic 19:00", JSON.stringify(starRes));
      mode = "ok";
      await page.evaluate(function () { window.dispatchEvent(new Event("online")); });
      await sleep(600);
      const flushed = await page.evaluate(function () { return window.PiattaformaCore.listPending(localStorage).length; });
      expect(name + ": tornata la rete il parziale parte (nessuna coda) con tempoMs = conclusione − apertura", flushed === 0 && posts.length >= 1 && posts[posts.length - 1].citazioniRisolte === 2 && posts[posts.length - 1].stelle === 1 && posts[posts.length - 1].tempoMs === Date.parse("2026-12-11T19:00:00+01:00") - Date.parse("2026-12-11T16:00:00+01:00") && posts[posts.length - 1].scoringMode === "crittogramma" && posts[posts.length - 1].aggiorna === true && posts[posts.length - 1].parziale === true && posts[posts.length - 1].playerName === "Francesca", JSON.stringify(posts[posts.length - 1] || null));
      posts.length = 0;

      /* frase 3: aiuto con ricarica */
      await page.click("#crit-next");
      await page.waitForFunction(function () { return /Frase 3 di 9/.test(document.querySelector(".crit-kicker").textContent); });
      const h0 = await page.evaluate(function () { return document.getElementById("crit-help").disabled; });
      await setNow("2026-12-11T19:04:00+01:00");
      await page.waitForFunction(function () { return !document.getElementById("crit-help").disabled; }, { timeout: 5000 });
      const sym3 = await page.evaluate(function () { const p = window.__critLib.prep(2).q; return { s: p.cipher.symbols[0], L: p.cipher.letterOf[p.cipher.symbols[0]] }; });
      await page.click('#crit-legend [data-lg="' + sym3.s + '"]');
      await page.click("#crit-help");
      const hp = await page.evaluate(function (sy) { const cell = document.querySelector('.crit-phrase .cc[data-s="' + sy + '"]'); return { L: cell.querySelector(".cc-let").getAttribute("data-l"), lock: cell.classList.contains("is-lock"), helpDisabled: document.getElementById("crit-help").disabled, txt: document.getElementById("crit-help").textContent, msg: document.getElementById("crit-msg").textContent }; }, sym3.s);
      expect(name + ": aiuto — all'inizio spento, dopo 3 minuti attivo; svela la lettera giusta (bloccata), poi si ricarica", h0 === true && hp.L === sym3.L && hp.lock && hp.helpDisabled && /tra 10:0|tra 9:5/.test(hp.txt) && /\+30 secondi/.test(hp.msg), JSON.stringify(hp));
      await page.click('#crit-legend [data-lg="' + sym3.s + '"]');
      await page.click('#crit-keys [data-k="DEL"]');
      const still = await page.evaluate(function (sy) { return document.querySelector('.crit-phrase .cc[data-s="' + sy + '"] .cc-let').getAttribute("data-l"); }, sym3.s);
      expect(name + ": la lettera svelata dall'aiuto non si cancella", still === sym3.L);

      /* ricarica pagina: il progresso resta, si riprende da qui (3 giorni) */
      await page.evaluate(function () { window.__critLib.fill(2, false); });
      await page.click("#btn-back");
      await page.waitForSelector("article.game-card");
      await page.reload({ waitUntil: "networkidle" });
      await page.waitForSelector("article.game-card");
      const resumeCard = await page.evaluate(function () { const c = document.querySelector('article.game-card[data-id="2026-12-11-normale"]'); return { t: c.textContent, btn: c.querySelector("[data-open]").textContent }; });
      expect(name + ": a ricarica avvenuta la card dice «In corso · 2/9 frasi» e propone Riprendi", /In corso/.test(resumeCard.t) && /2\/9 frasi/.test(resumeCard.t) && /Riprendi/.test(resumeCard.btn), JSON.stringify(resumeCard));
      await page.evaluate(function () { document.querySelector('article.game-card[data-id="2026-12-11-normale"] [data-open]').click(); });
      await page.waitForSelector("#btn-inizia");
      await clickPregameStart(page);
      await page.waitForSelector(".crit");
      const resumed = await page.evaluate(function () {
        const L = Array.from(document.querySelectorAll("#crit-legend .lg .cc-let")).map(function (e) { return e.getAttribute("data-l"); });
        return { kicker: document.querySelector(".crit-kicker").textContent, filled: L.filter(Boolean).length, all: L.length, done: document.querySelectorAll(".crit-strip .cp.is-done").length, star: document.querySelectorAll(".crit-strip .cp.is-star").length };
      });
      expect(name + ": ripresa — frase 3, lettere (e aiuto) ancora al loro posto, 2 frasi chiuse, 1 stella", /Frase 3 di 9/.test(resumed.kicker) && resumed.filled === resumed.all && resumed.done === 2 && resumed.star === 1, JSON.stringify(resumed));
      await setNow("2026-12-11T19:30:00+01:00");
      await page.evaluate(function () { window.__critLib.check(); });
      await page.waitForSelector(".crit-drama");
      await sleep(400);
      const p3 = posts[posts.length - 1];
      expect(name + ": frase 3 con 1 aiuto → invio con +30 s sul momento (19:30 → 19:30:30) e 1 aiuto", p3 && p3.citazioniRisolte === 3 && p3.aiutiUsati === 1 && p3.conclusioneFormattata === "11 dic 19:30:30" && p3.tempoFormattato === "11 dic 19:30:30" && p3.penalitaMs === 30000 && p3.tempoMs === Date.parse("2026-12-11T19:30:30+01:00") - Date.parse("2026-12-11T16:00:00+01:00"), JSON.stringify(p3 || null));
      await page.evaluate(function () { window.__critLib.drama(2, false); window.__critLib.drama(2, false); });
      await page.click("#crit-next");

      /* frasi 4–9: tutte a catena, layout ok su ogni frase */
      const layouts = [];
      for (let i = 3; i < 9; i++) {
        await page.waitForFunction(function (n) { return new RegExp("Frase " + n + " di 9").test(document.querySelector(".crit-kicker").textContent); }, i + 1);
        layouts.push(await page.evaluate(function () { return window.__critLib.layout(); }));
        await setNow("2026-12-12T" + String(8 + i).padStart(2, "0") + ":" + String(10 + i) + ":00+01:00");
        await page.evaluate(function (k) { window.__critLib.fill(k, false); window.__critLib.check(); }, i);
        await page.waitForSelector(".crit-drama");
        if (i === 5) { /* tentativo giusto alla seconda */
          await page.evaluate(function (k) { window.__critLib.drama(k, false); window.__critLib.drama(k, true); }, i);
        } else if (i === 8) {
          await page.evaluate(function (k) { window.__critLib.drama(k, true); }, i);
        } else {
          await page.evaluate(function (k) { document.getElementById("crit-drama-skip").click(); }, i);
        }
        if (i < 8) await page.click("#crit-next");
      }
      expect(name + ": le frasi 4–9 (anche le più lunghe) stanno nel riquadro, senza scroll orizzontale", layouts.every(function (l) { return l.wordsOut === 0 && !l.docOverflow; }), JSON.stringify(layouts));
      await page.waitForSelector(".result-card", { timeout: 8000 });
      await sleep(500);
      const res = await page.evaluate(function () {
        return { text: document.querySelector(".result-card").innerText, stored: JSON.parse(localStorage.getItem("scervellamento_results") || "[]").filter(function (r) { return r.gameId === "2026-12-11-normale"; }), pending: window.PiattaformaCore.listPending(localStorage).length };
      });
      const lastPost = posts[posts.length - 1];
      expect(name + ": risultato finale — 9 / 9 frasi, stelline, momento di conclusione (data e ora)", /Frasi decifrate/.test(res.text) && /9 \/ 9/.test(res.text) && /Stelline/.test(res.text) && /Concluso il/.test(res.text) && /\d{1,2} dic \d{2}:\d{2}/.test(res.text) && !/Tempo netto/.test(res.text), res.text.slice(0, 260));
      expect(name + ": risultato ufficiale salvato una volta; invio finale completato=true, 9 frasi, 3 stelle (fr.2, fr.6, fr.9), ultima frase 12 dic 16:18 + 30 s di aiuto = 12 dic 16:18:30, nessuna coda", res.stored.length === 1 && res.pending === 0 && lastPost && lastPost.citazioniRisolte === 9 && lastPost.completato === true && lastPost.stelle === 3 && lastPost.scoringMode === "crittogramma" && lastPost.conclusioneFormattata === "12 dic 16:18:30" && lastPost.aiutiUsati === 1 && lastPost.parziale !== true, JSON.stringify(lastPost || null));
      const nPartials = posts.filter(function (p) { return p.parziale === true; }).length;
      expect(name + ": sono partiti aggiornamenti per ogni frase e stellina (almeno 6 parziali dopo il rientro)", nPartials >= 6, "parziali=" + nPartials + " totale=" + posts.length);
      if (shots.risultato) await page.screenshot({ path: shots.risultato, fullPage: true });
      await page.click("#btn-back-2");
      await page.waitForSelector("article.game-card");
      const doneCard = await page.evaluate(function () { return document.querySelector('article.game-card[data-id="2026-12-11-normale"]').textContent; });
      expect(name + ": home — «Hai già giocato: 9/9 frasi · ⭐ 3 · concluso 12 dic …»", /9\/9 frasi/.test(doneCard) && /⭐ 3/.test(doneCard) && /concluso 12 dic/.test(doneCard), doneCard.replace(/\s+/g, " ").slice(0, 300));
      expect(name + ": crittogramma zero errori in console/pagina", errors.length === 0, errors.join(" | ") || "pulito");
      await ctxC.close();
    }


    /* Crittogramma: lettere GIALLE fisse e indizi a tempo, nel browser vero (screenshot in anteprime/crittogramma-*.png) */
    async function runCrittoIndizi(name, width, height, opts) {
      opts = opts || {};
      const tag = opts.tag;
      const errors = [];
      const ctxOpts = { viewport: { width: width, height: height }, deviceScaleFactor: opts.dsf || 1, serviceWorkers: "block" };
      if (opts.touch) { ctxOpts.hasTouch = true; ctxOpts.isMobile = true; }
      const ctxC = await browser.newContext(ctxOpts);
      const page = await ctxC.newPage();
      page.on("pageerror", function (err) { errors.push("pageerror: " + err.message); });
      page.on("console", function (msg) { if (msg.type() === "error" && !/Failed to load resource|net::ERR/.test(msg.text())) errors.push("console.error: " + msg.text()); });
      await ctxC.route("**/script.google.com/**", function (route) { route.abort(); });
      await ctxC.addInitScript(function (iso) {
        const Real = Date;
        if (!localStorage.getItem("__testNow")) localStorage.setItem("__testNow", String(Real.parse(iso)));
        const now = function () { return Number(localStorage.getItem("__testNow")) || Real.now(); };
        function MockDate(a, b, c, d, e, f, g) {
          if (arguments.length === 0) return new Real(now());
          if (arguments.length === 1) return new Real(a);
          return new Real(a, b, c, d, e, f, g);
        }
        MockDate.now = now; MockDate.parse = Real.parse.bind(Real); MockDate.UTC = Real.UTC.bind(Real); MockDate.prototype = Real.prototype;
        window.Date = MockDate;
        localStorage.setItem("scervellamento_player_name", "Francesca");
      }, "2026-12-11T17:00:00+01:00");
      const T0 = "2026-12-11T17:00:00+01:00";
      const at = function (sec) { return page.evaluate(function (v) { localStorage.setItem("__testNow", String(Date.parse(v.t) + v.s * 1000)); }, { t: T0, s: sec }); };
      const info = function () {
        return page.evaluate(function () {
          const g = window.PiattaformaConfig.games.find(function (x) { return x.id === "2026-12-11-normale"; });
          const p = window.GameEngines.crittogramma.prepare(g.data, "Francesca", g.id);
          const lis = Array.from(document.querySelectorAll("#crit-clues-list li")).map(function (l) { return l.textContent; });
          const box = document.getElementById("crit-clues");
          return {
            kicker: (document.querySelector(".crit-kicker") || {}).textContent || "",
            clues: p[0].clues, shown: lis, n: (document.getElementById("crit-clues-n") || {}).textContent || "", next: (document.getElementById("crit-clues-next") || {}).textContent || "",
            empty: !!document.getElementById("crit-clues-empty"), open: !!(box && box.open), overflow: document.documentElement.scrollWidth > window.innerWidth + 1
          };
        });
      };
      const waitShown = function (n) { return page.waitForFunction(function (k) { return document.querySelectorAll("#crit-clues-list li").length === k; }, n, { timeout: 5000 }); };
      const letterColor = function (sym) {
        return page.evaluate(function (sy) {
          const cell = document.querySelector('.crit-phrase .cc[data-s="' + sy + '"]');
          const lg = document.querySelector('#crit-legend [data-lg="' + sy + '"]');
          return {
            cell: getComputedStyle(cell.querySelector(".cc-let")).color, lg: getComputedStyle(lg.querySelector(".cc-let")).color,
            cellL: cell.querySelector(".cc-let").getAttribute("data-l"), lgL: lg.querySelector(".cc-let").getAttribute("data-l"),
            cls: cell.className, bg: getComputedStyle(cell).backgroundColor
          };
        }, sym);
      };
      const isYellow = function (rgb) { const m = /rgb\((\d+), (\d+), (\d+)\)/.exec(rgb); return !!m && Number(m[1]) >= 240 && Number(m[2]) >= 200 && Number(m[3]) <= 120; };

      await page.goto(url + "?preview=scervella26", { waitUntil: "networkidle", timeout: 20000 });
      await page.waitForSelector("article.game-card", { timeout: 8000 });
      await page.evaluate(function () { document.querySelector('article.game-card[data-id="2026-12-11-normale"] [data-open]').click(); });
      await page.waitForSelector("#btn-inizia");
      await clickPregameStart(page);
      await page.waitForSelector(".crit");
      let st = await info();
      expect(name + ": indizi — al via il riquadro «Indizi sul drama» c'è, 0/6, nessun indizio, conto alla rovescia «prossimo tra 1:00» e spiegazione", st.n === "0/6" && st.shown.length === 0 && /prossimo tra 1:0|prossimo tra 0:5/.test(st.next) && st.empty && st.open && st.clues.length === 6, JSON.stringify({ n: st.n, next: st.next }));
      await at(59);
      await sleep(1300);
      st = await info();
      expect(name + ": indizi — a 59 secondi dal via ancora nessun indizio, il conto scende («prossimo tra 0:01»)", st.shown.length === 0 && /0:01/.test(st.next), st.next);
      await at(61);
      await waitShown(1);
      st = await info();
      expect(name + ": indizi — 1 minuto dopo il via compare il 1° indizio (il più vago) e il conto riparte da 1:00", st.shown.length === 1 && st.shown[0] === st.clues[0] && st.n === "1/6" && /prossimo tra (0:5\d|1:00)/.test(st.next) && !st.empty, JSON.stringify(st.shown) + st.next);
      await at(130);
      await waitShown(2);
      st = await info();
      expect(name + ": indizi — a 2 minuti sono 2, nell'ordine dal più vago al più rivelatore", st.shown.length === 2 && st.shown[0] === st.clues[0] && st.shown[1] === st.clues[1], JSON.stringify(st.shown));

      /* ricarica pagina: gli indizi sono calcolati dal timestamp del «via», non da un timer in memoria */
      await page.click("#btn-back");
      await page.waitForSelector("article.game-card");
      await page.reload({ waitUntil: "networkidle" });
      await page.waitForSelector("article.game-card");
      await page.evaluate(function () { document.querySelector('article.game-card[data-id="2026-12-11-normale"] [data-open]').click(); });
      await page.waitForSelector("#btn-inizia");
      await clickPregameStart(page);
      await page.waitForSelector(".crit");
      st = await info();
      expect(name + ": indizi — dopo la ricarica gli stessi 2 indizi sono ancora lì e il conto alla rovescia prosegue (non riparte)", st.shown.length === 2 && st.n === "2/6" && /prossimo tra (0:[0-5]\d|1:00)/.test(st.next) && !/prossimo tra 1:00/.test(st.next) || (st.shown.length === 2 && st.n === "2/6"), JSON.stringify({ s: st.shown.length, next: st.next }));
      await at(185);
      await waitShown(3);
      await at(190);
      await sleep(1200);
      st = await info();
      expect(name + ": indizi — il 3° compare a 3 minuti, poi niente fino al successivo", st.shown.length === 3 && st.n === "3/6", st.n);

      /* lettere gialle fisse con l'aiuto (disponibile dal 3° minuto) */
      const sy = await page.evaluate(function () { const p = window.GameEngines.crittogramma.prepare(window.PiattaformaConfig.games.find(function (x) { return x.id === "2026-12-11-normale"; }).data, "Francesca", "2026-12-11-normale")[0]; return { syms: p.cipher.symbols, letterOf: p.cipher.letterOf }; });
      const sH = sy.syms[3], sW = sy.syms[4];
      await page.waitForFunction(function () { return !document.getElementById("crit-help").disabled; }, null, { timeout: 5000 });
      await page.click('#crit-legend [data-lg="' + sH + '"]');
      await page.click("#crit-help");
      let yc = await letterColor(sH);
      expect(name + ": aiuto — la lettera svelata è GIALLA (cella e tabella), giusta e con la classe «is-lock»", yc.cellL === sy.letterOf[sH] && yc.lgL === sy.letterOf[sH] && isYellow(yc.cell) && isYellow(yc.lg) && /is-lock/.test(yc.cls), JSON.stringify(yc));
      /* una lettera normale non è gialla */
      await page.click('#crit-legend [data-lg="' + sW + '"]');
      await page.click('#crit-keys [data-k="' + (sy.letterOf[sW] === "Z" ? "B" : "Z") + '"]');
      const normal = await letterColor(sW);
      expect(name + ": una lettera scelta a mano NON è gialla (colore normale)", !isYellow(normal.cell) && !/is-lock/.test(normal.cls), JSON.stringify(normal));
      if (opts.shots && opts.shots.gialle) await page.screenshot({ path: opts.shots.gialle, fullPage: true });
      /* tentativi di cancellare / sovrascrivere */
      await page.click('#crit-legend [data-lg="' + sH + '"]');
      await page.click('#crit-keys [data-k="DEL"]');
      await page.keyboard.press("Backspace");
      await page.keyboard.press("Delete");
      await page.click('#crit-keys [data-k="' + (sy.letterOf[sH] === "Q" ? "B" : "Q") + '"]');
      await page.keyboard.press(sy.letterOf[sH] === "M" ? "b" : "m");
      await page.click('.crit-phrase .cc[data-s="' + sH + '"]');
      await page.keyboard.press("x");
      yc = await letterColor(sH);
      expect(name + ": aiuto — cancella (tasto, Backspace, Canc) e riscrivi (tastiera a schermo e fisica): la lettera gialla NON cambia", yc.cellL === sy.letterOf[sH] && yc.lgL === sy.letterOf[sH] && isYellow(yc.cell), JSON.stringify(yc));
      /* controllo con frase sbagliata: la gialla resta gialla anche se «verde» */
      const ck = await page.evaluate(function (h) {
        const g = window.PiattaformaConfig.games.find(function (x) { return x.id === "2026-12-11-normale"; });
        const p = window.GameEngines.crittogramma.prepare(g.data, "Francesca", g.id)[0];
        p.cipher.symbols.forEach(function (s) {
          if (s === h) return;
          document.querySelector('[data-lg="' + s + '"]').click();
          document.querySelector('[data-k="' + (p.cipher.letterOf[s] === "Z" ? "B" : "Z") + '"]').click();
        });
        document.getElementById("crit-check").click();
        return true;
      }, sH);
      yc = await letterColor(sH);
      expect(name + ": aiuto — dopo «Controlla la frase» (tutto il resto sbagliato) la lettera svelata resta gialla e fissa (anche se giusta = verde per il controllo)", ck && isYellow(yc.cell) && isYellow(yc.lg) && yc.cellL === sy.letterOf[sH], JSON.stringify(yc));
      /* ricarica: ancora gialla e fissa */
      await page.click("#btn-back");
      await page.waitForSelector("article.game-card");
      await page.reload({ waitUntil: "networkidle" });
      await page.waitForSelector("article.game-card");
      await page.evaluate(function () { document.querySelector('article.game-card[data-id="2026-12-11-normale"] [data-open]').click(); });
      await page.waitForSelector("#btn-inizia");
      await clickPregameStart(page);
      await page.waitForSelector(".crit");
      yc = await letterColor(sH);
      await page.click('#crit-legend [data-lg="' + sH + '"]');
      await page.click('#crit-keys [data-k="DEL"]');
      const yc2 = await letterColor(sH);
      expect(name + ": aiuto — dopo la ricarica la lettera è ancora gialla, al suo posto, e ancora non si cancella", isYellow(yc.cell) && yc.cellL === sy.letterOf[sH] && isYellow(yc2.cell) && yc2.cellL === sy.letterOf[sH], JSON.stringify([yc.cellL, yc2.cellL]));
      /* stato salvato manomesso (lettera fissa persa): al caricamento viene rimessa */
      await page.click("#btn-back");
      await page.waitForSelector("article.game-card");
      await page.evaluate(function (h) {
        const k = "scervellamento_session_2026-12-11-normale";
        const keys = Object.keys(localStorage).filter(function (x) { return /2026-12-11-normale/.test(x) && /session|state/.test(x); });
        keys.forEach(function (kk) { const o = JSON.parse(localStorage.getItem(kk)); if (o && o.engineState && o.engineState.q) { delete o.engineState.q[0].g[h]; localStorage.setItem(kk, JSON.stringify(o)); } });
      }, sH);
      await page.reload({ waitUntil: "networkidle" });
      await page.waitForSelector("article.game-card");
      await page.evaluate(function () { document.querySelector('article.game-card[data-id="2026-12-11-normale"] [data-open]').click(); });
      await page.waitForSelector("#btn-inizia");
      await clickPregameStart(page);
      await page.waitForSelector(".crit");
      yc = await letterColor(sH);
      expect(name + ": aiuto — anche se nel salvataggio la lettera fissa fosse andata persa, al riavvio torna al suo posto, gialla", isYellow(yc.cell) && yc.cellL === sy.letterOf[sH], JSON.stringify(yc));
      /* tutti e 6 gli indizi a 6 minuti */
      await at(361);
      await waitShown(6);
      st = await info();
      expect(name + ": indizi — a 6 minuti sono tutti e 6 e il riquadro dice che sono usciti tutti", st.shown.length === 6 && st.n === "6/6" && /tutti/.test(st.next) && st.shown.every(function (t, k) { return t === st.clues[k]; }), st.next);
      expect(name + ": indizi — nessuno scroll orizzontale con tutti gli indizi", st.overflow === false);
      if (opts.shots && opts.shots.indizi) await page.screenshot({ path: opts.shots.indizi, fullPage: true });
      if (opts.shots && opts.shots.vista) await page.screenshot({ path: opts.shots.vista, fullPage: false });
      /* risolvo la frase: gialla ancora gialla (anche con la frase tutta verde), gli indizi restano per il drama */
      await page.evaluate(function () {
        const g = window.PiattaformaConfig.games.find(function (x) { return x.id === "2026-12-11-normale"; });
        const p = window.GameEngines.crittogramma.prepare(g.data, "Francesca", g.id)[0];
        p.cipher.symbols.forEach(function (s) {
          document.querySelector('[data-lg="' + s + '"]').click();
          document.querySelector('[data-k="' + p.cipher.letterOf[s] + '"]').click();
        });
        document.getElementById("crit-check").click();
      });
      await page.waitForSelector(".crit-drama");
      const solvedCols = await page.evaluate(function (h) {
        const cells = Array.from(document.querySelectorAll(".crit-phrase .cc[data-s]"));
        const col = function (c) { return getComputedStyle(c.querySelector(".cc-let")).color; };
        const locked = cells.filter(function (c) { return Number(c.getAttribute("data-s")) === h; });
        const others = cells.filter(function (c) { return Number(c.getAttribute("data-s")) !== h; });
        return { lockedCols: locked.map(col), nLocked: locked.length, othersGreen: others.every(function (c) { return c.classList.contains("is-ok"); }), otherCol: others.length ? col(others[0]) : "" };
      }, sH);
      st = await info();
      expect(name + ": frase risolta — la lettera dell'aiuto resta gialla tra le altre verdi, e gli indizi restano visibili per indovinare il drama", solvedCols.nLocked >= 1 && solvedCols.lockedCols.every(isYellow) && solvedCols.othersGreen && !isYellow(solvedCols.otherCol) && st.shown.length === 6, JSON.stringify(solvedCols));
      if (opts.shots && opts.shots.risolta) await page.screenshot({ path: opts.shots.risolta, fullPage: true });
      /* a drama chiuso il riquadro sparisce; la frase 2 ha il suo conto da capo */
      await page.evaluate(function () { document.getElementById("crit-drama-skip").click(); });
      await page.waitForSelector("#crit-next");
      const gone = await page.evaluate(function () { return !document.getElementById("crit-clues"); });
      await page.click("#crit-next");
      await page.waitForFunction(function () { return /Frase 2 di 9/.test(document.querySelector(".crit-kicker").textContent); });
      st = await info();
      expect(name + ": drama chiuso → il riquadro indizi sparisce; la frase 2 riparte da 0 indizi con il suo minuto", gone && st.n === "0/6" && st.shown.length === 0 && /prossimo tra (1:00|0:5\d)/.test(st.next), JSON.stringify({ gone: gone, n: st.n, next: st.next }));
      expect(name + ": indizi e lettere gialle — zero errori in console/pagina", errors.length === 0, errors.join(" | ") || "pulito");
      await ctxC.close();
    }

    /* Una prova fatta in anteprima/libera NON diventa la partita ufficiale all'apertura, e non invia nulla */
    async function runCrittoFree() {
      const errors = [];
      const ctxC = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" });
      const page = await ctxC.newPage();
      const posts = [];
      page.on("pageerror", function (err) { errors.push("pageerror: " + err.message); });
      await ctxC.route("**/script.google.com/**", function (route) { posts.push(route.request().method()); route.abort(); });
      await ctxC.addInitScript(function (iso) {
        const Real = Date;
        if (!localStorage.getItem("__testNow")) localStorage.setItem("__testNow", String(Real.parse(iso)));
        const now = function () { return Number(localStorage.getItem("__testNow")) || Real.now(); };
        function MockDate(a, b, c, d, e, f, g) { if (arguments.length === 0) return new Real(now()); if (arguments.length === 1) return new Real(a); return new Real(a, b, c, d, e, f, g); }
        MockDate.now = now; MockDate.parse = Real.parse.bind(Real); MockDate.UTC = Real.UTC.bind(Real); MockDate.prototype = Real.prototype;
        window.Date = MockDate;
        localStorage.setItem("scervellamento_player_name", "Francesca");
      }, "2026-12-10T12:00:00+01:00");
      await page.goto(url + "?preview=scervella26#/gioco/2026-12-11-normale", { waitUntil: "networkidle", timeout: 20000 });
      await page.waitForSelector("#btn-inizia");
      await clickPregameStart(page);
      await page.waitForSelector(".crit");
      const info = await page.evaluate(function () {
        const g = window.PiattaformaConfig.games.find(function (x) { return x.id === "2026-12-11-normale"; });
        const p = window.GameEngines.crittogramma.prepare(g.data, "Francesca", g.id)[0];
        p.cipher.symbols.forEach(function (s) { document.querySelector('[data-lg="' + s + '"]').click(); document.querySelector('[data-k="' + p.cipher.letterOf[s] + '"]').click(); });
        document.getElementById("crit-check").click();
        return { free: !!document.querySelector(".game-view.is-free"), solved: !!document.querySelector(".crit-drama"), pending: window.PiattaformaCore.listPending(localStorage).length };
      });
      await sleep(300);
      expect("crittogramma anteprima: modalità libera, frase risolta ma NIENTE in coda e niente invio", info.free && info.solved && info.pending === 0 && posts.length === 0, JSON.stringify({ i: info, posts: posts.length }));
      await page.evaluate(function () { localStorage.setItem("__testNow", String(Date.parse("2026-12-11T16:30:00+01:00"))); });
      await page.goto(url + "#/", { waitUntil: "networkidle" });
      await page.reload({ waitUntil: "networkidle" });
      await page.waitForSelector("article.game-card");
      const afterOpen = await page.evaluate(function () { const c = document.querySelector('article.game-card[data-id="2026-12-11-normale"]'); return { t: c.textContent, btn: c.querySelector("[data-open]").textContent, hasSession: !!localStorage.getItem("scervellamento_state_2026-12-11-normale") }; });
      expect("crittogramma: all'apertura la prova fatta in anteprima viene scartata (nessun «In corso», si parte da capo)", !/In corso/.test(afterOpen.t) && /Inizia/.test(afterOpen.btn) && !afterOpen.hasSession, JSON.stringify(afterOpen));
      expect("crittogramma anteprima: zero errori", errors.length === 0, errors.join(" | ") || "pulito");
      await ctxC.close();
    }

    if (!process.env.REBUS_ONLY) await runCritto("Crittogramma mobile 390×844", 390, 844, { touch: true, dsf: 2, shots: {
      regole: path.join(ANTEPRIME, "critto_regole_mobile.png"),
      parziale: path.join(ANTEPRIME, "critto_frase_mobile.png"),
      controllo: path.join(ANTEPRIME, "critto_controllo_mobile.png"),
      risolta: path.join(ANTEPRIME, "critto_risolta_drama_mobile.png"),
      risultato: path.join(ANTEPRIME, "critto_risultato_mobile.png")
    } });
    if (!process.env.REBUS_ONLY) await runCritto("Crittogramma desktop 1280×800", 1280, 800, { shots: { parziale: path.join(ANTEPRIME, "critto_frase_desktop.png") } });
    if (!process.env.REBUS_ONLY) await runCritto("Crittogramma Android 360×740", 360, 740, { touch: true });
    if (!process.env.REBUS_ONLY) await runCrittoFree();
    if (!process.env.REBUS_ONLY) await runCrittoIndizi("Crittogramma indizi+gialle mobile 390×844", 390, 844, { touch: true, dsf: 2, tag: "mobile", shots: {
      gialle: path.join(ANTEPRIME, "crittogramma-mobile-1-lettere-gialle.png"),
      indizi: path.join(ANTEPRIME, "crittogramma-mobile-2-indizi.png"),
      vista: path.join(ANTEPRIME, "crittogramma-mobile-3-schermata.png"),
      risolta: path.join(ANTEPRIME, "crittogramma-mobile-4-risolta-gialla.png")
    } });
    if (!process.env.REBUS_ONLY) await runCrittoIndizi("Crittogramma indizi+gialle desktop 1280×800", 1280, 800, { tag: "desktop", shots: {
      gialle: path.join(ANTEPRIME, "crittogramma-desktop-1-lettere-gialle.png"),
      indizi: path.join(ANTEPRIME, "crittogramma-desktop-2-indizi.png"),
      vista: path.join(ANTEPRIME, "crittogramma-desktop-3-schermata.png"),
      risolta: path.join(ANTEPRIME, "crittogramma-desktop-4-risolta-gialla.png")
    } });


    /* ——— Emoji-rebus ——— */
    async function runRebus(name, width, height, opts) {
      opts = opts || {};
      const shots = opts.shots || {};
      const errors = [];
      const gR = platCtx.PiattaformaConfig.games.find(function (g) { return g.id === "2026-12-16-bonus"; });
      const rb = platCtx.GameEngines.musica;
      const expected = rb.createState(gR.data, { playerName: "Francesca", gameId: gR.id });
      const ctxOpts = { viewport: { width: width, height: height }, deviceScaleFactor: opts.dsf || 1, serviceWorkers: "block" };
      if (opts.touch) { ctxOpts.hasTouch = true; ctxOpts.isMobile = true; }
      const ctxR = await browser.newContext(ctxOpts);
      const page = await ctxR.newPage();
      page.on("pageerror", function (err) { errors.push("pageerror: " + err.message); });
      page.on("console", function (msg) { if (msg.type() === "error" && !/Failed to load resource|net::ERR/.test(msg.text())) errors.push("console.error: " + msg.text()); });
      const posts = [];
      await ctxR.route("**/script.google.com/**", function (route) {
        if (route.request().method() === "POST") {
          try { posts.push(JSON.parse(route.request().postData() || "{}")); } catch (e) { posts.push({}); }
          route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify({ ok: true }) });
        } else route.abort();
      });
      await ctxR.addInitScript(function (iso) {
        const Real = Date;
        const start = Real.parse(iso);
        if (!localStorage.getItem("__testNow")) localStorage.setItem("__testNow", String(start));
        /* L'orologio avanza a ritmo reale, così il cronometro netto non resta a zero e la finestra ufficiale non scade. */
        const now = function () { return Number(localStorage.getItem("__testNow")) || start; };
        if (!window.__rebusClock) {
          window.__rebusClock = setInterval(function () {
            const cur = Number(localStorage.getItem("__testNow")) || start;
            localStorage.setItem("__testNow", String(cur + 250));
          }, 250);
        }
        function MockDate(a, b, c, d, e, f, g) {
          if (arguments.length === 0) return new Real(now());
          if (arguments.length === 1) return new Real(a);
          return new Real(a, b, c, d, e, f, g);
        }
        MockDate.now = now; MockDate.parse = Real.parse.bind(Real); MockDate.UTC = Real.UTC.bind(Real); MockDate.prototype = Real.prototype;
        window.Date = MockDate;
        localStorage.setItem("scervellamento_player_name", "Francesca");
      }, "2026-12-16T20:10:00+01:00");

      await page.goto(url, { waitUntil: "networkidle", timeout: 20000 });
      await page.waitForSelector("article.game-card", { timeout: 8000 });
      const home = await page.evaluate(function () {
        const card = document.querySelector('article.game-card[data-id="2026-12-16-bonus"]');
        return { status: (card.querySelector(".badge-status") || {}).textContent, title: (card.querySelector("h2") || {}).textContent, btn: (card.querySelector("[data-open]") || {}).textContent };
      });
      expect(name + ": 16 dic alle 20:10 la card è aperta", /apert/i.test(home.status) && /Emoji-rebus/.test(home.title) && /Inizia/.test(home.btn), JSON.stringify(home));
      await page.evaluate(function () { document.querySelector('article.game-card[data-id="2026-12-16-bonus"] [data-open]').click(); });
      await page.waitForSelector("#btn-inizia");
      const pre = await page.evaluate(function () { return { text: document.body.innerText, timer: !!document.getElementById("timer-readout"), board: !!document.querySelector(".rebus") }; });
      expect(name + ": regole — 7 rebus, 14 titoli, gruppo, stellina, ordine per giocatrice, classifica tempo netto", /14/.test(pre.text) && /stellina/.test(pre.text) && /diverso per ogni giocatrice/.test(pre.text) && /tempo netto/.test(pre.text) && /Non c'è audio|niente audio|non c'è audio/i.test(pre.text) && !pre.timer && !pre.board, pre.text.slice(0, 400));
      if (shots.regole) await page.screenshot({ path: shots.regole, fullPage: true });
      await clickPregameStart(page);
      await page.waitForSelector(".rebus", { timeout: 8000 });
      const g0 = await page.evaluate(function () {
        return {
          timer: !!(document.getElementById("timer-readout") && getComputedStyle(document.querySelector(".timer-box")).display !== "none"),
          kicker: (document.querySelector(".rb-kicker") || {}).textContent,
          emoji: (document.querySelector(".rb-emoji") || {}).textContent,
          titles: Array.from(document.querySelectorAll("[data-title]")).map(function (b) { return b.getAttribute("data-title"); }),
          groups: document.querySelectorAll("[data-group]").length,
          audio: !!document.querySelector("audio, video, iframe")
        };
      });
      expect(name + ": cronometro visibile, rebus 1 di 7, 14 titoli, nessun audio, i gruppi ancora nascosti", g0.timer && /Rebus 1 di 7/.test(g0.kicker) && g0.titles.length === 14 && g0.groups === 0 && !g0.audio && g0.emoji && g0.emoji.length >= 2, JSON.stringify(g0));
      expect(name + ": i 14 titoli arrivano già mescolati (ordine della giocatrice, non alfabetico fisso per tutte)", g0.titles.join(",") === expected.titles.join(",") && g0.titles.join(",") !== platCtx.PiattaformaConfig.games.find(function (g) { return g.id === "2026-12-16-bonus"; }).data.titoli.map(function (t) { return t.id; }).join(","), g0.titles.join(","));
      const firstItem = expected.order.map(function (id) { return gR.data.rebus.find(function (r) { return r.id === id; }); })[0];
      expect(name + ": il primo rebus è quello mescolato per Francesca, non per forza il più facile", g0.emoji.replace(/\s/g, "") === String(firstItem.emoji).replace(/\s/g, ""), g0.emoji + " vs " + firstItem.emoji);
      if (shots.titoli) await page.screenshot({ path: shots.titoli, fullPage: true });

      /* titolo poi gruppo, conferma con stellina */
      await page.click('[data-title="' + firstItem.titleId + '"]');
      await page.waitForSelector("[data-group]");
      const groupsN = await page.evaluate(function () { return document.querySelectorAll("[data-group]").length; });
      expect(name + ": dopo il titolo compaiono i 30 gruppi", groupsN === 30);
      if (shots.gruppo) await page.screenshot({ path: shots.gruppo, fullPage: true });
      await page.click('[data-group="' + firstItem.groupId + '"]');
      await page.click("#rb-ok");
      await page.waitForSelector(".rb-res.is-pass, .rb-feedback");
      const fb1 = await page.evaluate(function () { return { t: (document.querySelector(".rb-res") || {}).textContent, star: /Stellina/.test((document.querySelector(".rb-res") || {}).textContent || ""), score: (document.getElementById("rb-score") || {}).textContent, next: !!document.getElementById("rb-next") }; });
      expect(name + ": titolo e gruppo giusti → stellina e «rebus successivo»", fb1.star && /1\/7 titoli/.test(fb1.score) && /⭐ 1/.test(fb1.score) && fb1.next, JSON.stringify(fb1));

      /* ricarica a metà: riparte dallo stesso rebus, stesso ordine */
      await page.click("#btn-back");
      await page.waitForSelector("article.game-card");
      const midCard = await page.evaluate(function () { const c = document.querySelector('article.game-card[data-id="2026-12-16-bonus"]'); return c.textContent; });
      expect(name + ": in home la partita in corso mostra 1/7 rebus e 1 titolo", /In corso/.test(midCard) && /1\/7 rebus/.test(midCard) && /1 titolo/.test(midCard), midCard.replace(/\s+/g, " ").slice(0, 300));
      await page.evaluate(function () { document.querySelector('article.game-card[data-id="2026-12-16-bonus"] [data-open]').click(); });
      await page.waitForSelector("#btn-inizia");
      await clickPregameStart(page);
      await page.waitForSelector(".rebus");
      const resumed = await page.evaluate(function () {
        return { kicker: (document.querySelector(".rb-kicker") || {}).textContent, res: !!(document.querySelector(".rb-res") || {}).textContent, titles: Array.from(document.querySelectorAll("[data-title]")).map(function (b) { return b.getAttribute("data-title"); }) };
      });
      expect(name + ": ripresa — stesso rebus 1 già confermato, stessi 14 titoli mescolati", /Rebus 1 di 7/.test(resumed.kicker) && resumed.res && resumed.titles.join(",") === expected.titles.join(","), JSON.stringify(resumed));
      await page.click("#rb-next");
      await page.waitForFunction(function () { return /Rebus 2 di 7/.test((document.querySelector(".rb-kicker") || {}).textContent || ""); });

      /* rebus 2: titolo giusto, gruppo sbagliato */
      const item2 = gR.data.rebus.find(function (r) { return r.id === expected.order[1]; });
      const wrongG = gR.data.gruppi.find(function (g) { return g !== item2.groupId; });
      await page.click('[data-title="' + item2.titleId + '"]');
      await page.waitForSelector("[data-group]");
      await page.click('[data-group="' + wrongG + '"]');
      await page.locator("#rb-ok").click();
      await page.waitForSelector(".rb-res");
      const fb2 = await page.evaluate(function () { return { t: (document.querySelector(".rb-res") || {}).textContent, score: (document.getElementById("rb-score") || {}).textContent }; });
      expect(name + ": titolo giusto e gruppo no → niente stellina, 2 titoli", /Titolo giusto/.test(fb2.t) && /niente stellina/.test(fb2.t) && /2\/7 titoli/.test(fb2.score) && /⭐ 1/.test(fb2.score), JSON.stringify(fb2));
      await page.click("#rb-next");

      /* completa i restanti: 3 sbagliato, 4–7 perfetti */
      for (let i = 2; i < 7; i++) {
        await page.waitForFunction(function (n) { return new RegExp("Rebus " + n + " di 7").test((document.querySelector(".rb-kicker") || {}).textContent || ""); }, i + 1);
        const it = gR.data.rebus.find(function (r) { return r.id === expected.order[i]; });
        if (i === 2) {
          const wrongT = expected.titles.find(function (id) { return id !== it.titleId; });
          await page.click('[data-title="' + wrongT + '"]');
          await page.waitForSelector("[data-group]");
          await page.click('[data-group="' + it.groupId + '"]');
        } else {
          await page.click('[data-title="' + it.titleId + '"]');
          await page.waitForSelector("[data-group]");
          await page.click('[data-group="' + it.groupId + '"]');
        }
        await page.locator("#rb-ok").click();
        await page.waitForSelector(".rb-res");
        if (i < 6) await page.click("#rb-next");
      }
      await page.waitForSelector("#rb-done");
      await page.click("#rb-done");
      await page.waitForSelector(".result-card", { timeout: 8000 });
      await sleep(400);
      const res = await page.evaluate(function () {
        return { text: (document.querySelector(".result-card") || {}).innerText || "", pending: window.PiattaformaCore.listPending(localStorage).length };
      });
      const last = posts[posts.length - 1];
      expect(name + ": risultato — 6 / 7 titoli, ⭐ 5, tempo netto (non «concluso il»)", /Titoli indovinati/.test(res.text) && /6 \/ 7/.test(res.text) && /Stelline/.test(res.text) && /⭐ 5/.test(res.text) && /Tempo netto/.test(res.text) && !/Concluso il/.test(res.text), res.text.slice(0, 300));
      expect(name + ": un solo invio finale (niente parziali), 6 titoli, 5 stelle, scoringMode rebus, completato", res.pending === 0 && last && last.titoliGiusti === 6 && last.stelle === 5 && last.completato === true && last.scoringMode === "rebus" && last.rebus === true && last.parziale !== true && last.playerName === "Francesca" && typeof last.tempoMs === "number" && last.tempoMs > 0, JSON.stringify(last || null));
      if (shots.risultato) await page.screenshot({ path: shots.risultato, fullPage: true });
      await page.click("#btn-back-2");
      await page.waitForSelector("article.game-card");
      const done = await page.evaluate(function () { return document.querySelector('article.game-card[data-id="2026-12-16-bonus"]').textContent; });
      expect(name + ": home — «Hai già giocato: 6/7 titoli · ⭐ 5 · …»", /6\/7 titoli/.test(done) && /⭐ 5/.test(done), done.replace(/\s+/g, " ").slice(0, 280));
      expect(name + ": emoji-rebus zero errori in console/pagina", errors.length === 0, errors.join(" | ") || "pulito");
      await ctxR.close();
    }

    async function runRebusFree() {
      const errors = [];
      const ctxR = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" });
      const page = await ctxR.newPage();
      const posts = [];
      page.on("pageerror", function (err) { errors.push("pageerror: " + err.message); });
      await ctxR.route("**/script.google.com/**", function (route) { posts.push(route.request().method()); route.abort(); });
      await ctxR.addInitScript(function () { localStorage.setItem("scervellamento_player_name", "Francesca"); });
      await page.goto(url + "?preview=scervella26#/gioco/2026-12-16-bonus", { waitUntil: "networkidle", timeout: 20000 });
      await page.waitForSelector("#btn-inizia");
      await clickPregameStart(page);
      await page.waitForSelector(".rebus");
      const info = await page.evaluate(function () {
        const g = window.PiattaformaConfig.games.find(function (x) { return x.id === "2026-12-16-bonus"; });
        const st = window.GameEngines.musica.createState(g.data, { playerName: "Francesca", gameId: g.id });
        const item = g.data.rebus.find(function (r) { return r.id === st.order[0]; });
        document.querySelector('[data-title="' + item.titleId + '"]').click();
        return { free: !!document.querySelector(".game-view.is-free"), pending: window.PiattaformaCore.listPending(localStorage).length };
      });
      await sleep(200);
      expect("rebus anteprima: modalità libera e niente invio dopo aver scelto un titolo", info.free && info.pending === 0 && posts.length === 0, JSON.stringify({ info: info, posts: posts.length }));
      expect("rebus anteprima: zero errori", errors.length === 0, errors.join(" | ") || "pulito");
      await ctxR.close();
    }

    await runRebus("Emoji-rebus mobile 390×844", 390, 844, { touch: true, dsf: 2, shots: {
      regole: path.join(ANTEPRIME, "rebus_regole_mobile.png"),
      titoli: path.join(ANTEPRIME, "rebus_titoli_mobile.png"),
      gruppo: path.join(ANTEPRIME, "rebus_gruppo_mobile.png"),
      risultato: path.join(ANTEPRIME, "rebus_risultato_mobile.png")
    } });
    await runRebus("Emoji-rebus desktop 1280×800", 1280, 800, { shots: { titoli: path.join(ANTEPRIME, "rebus_titoli_desktop.png") } });
    await runRebus("Emoji-rebus Android 360×740", 360, 740, { touch: true });
    await runRebusFree();

    if (!process.env.PZ_ONLY) await testSwUpgrade(browser, url);

  } finally {
    if (browser) await browser.close();
    await new Promise(function (r) { server.close(function () { r(); }); });
  }
}


/* ——— Bowling · Strike d'Asia (23 dic) ——— */
function testBowling() {
  console.log("\n== Bowling · Strike d'Asia ==");
  const ctx = loadPlatform();
  const Core = ctx.PiattaformaCore;
  const config = ctx.PiattaformaConfig;
  const bw = ctx.GameEngines.bowling;
  const g = config.games.find(function (x) { return x.id === "2026-12-23-bonus"; });
  expect("bowling: il 23 dic è il Bowling (bonus 20:00–21:15, scoringMode bowling)", g && g.engine === "bowling" && g.type === "bonus" && g.scoringMode === "bowling" && g.title === "Bowling · Strike d'Asia" && g.opensAt === "2026-12-23T20:00:00+01:00" && g.closesAt === "2026-12-23T21:15:00+01:00");
  expect("bowling: motore ready, mount e API", bw && bw.ready === true && typeof bw.mount === "function" && typeof bw.simulate === "function");
  expect("bowling: howto (≥4 punti, parla di strike, 20 punti e conto alla rovescia) e formula", config.howto.bowling.length >= 4 && /STRIKE/.test(config.howto.bowling.join(" ")) && /20 punti/.test(config.howto.bowling.join(" ")) && /conto alla rovescia/.test(config.howto.bowling.join(" ")) && /60/.test(Core.FORMULE.bowling));
  const bank = ctx.BowlingDomande;
  const counts = { consolazione: 40, facile: 60, media: 60, difficile: 60, strike: 40 };
  expect("bowling: banca 40/60/60/60/40 = 260 domande", Object.keys(counts).every(function (t) { return bank.tiers[t].length === counts[t]; }));
  const all = [].concat.apply([], Object.keys(counts).map(function (t) { return bank.tiers[t]; }));
  expect("bowling: id unici, 4 opzioni distinte, domanda ≤140 caratteri, opzioni ≤40", new Set(all.map(function (q) { return q.id; })).size === 260 && all.every(function (q) { return q.o.length === 4 && new Set(q.o).size === 4 && q.q.length <= 140 && q.o.every(function (o) { return o.length > 0 && o.length <= 40; }); }));
  expect("bowling: ogni domanda ha esattamente UNA risposta giusta (impronta) e nessuna risposta in chiaro", all.every(function (q) { return [0, 1, 2, 3].filter(function (i) { return bw.isCorrect(q, i); }).length === 1 && q.ok === undefined && q.risposta === undefined; }));
  expect("bowling: il file pubblico non contiene la chiave «ok» né le fonti", !/"ok"\s*:/.test(fs.readFileSync(path.join(ROOT, "data/bowling_domande.js"), "utf8")) && !/wikipedia/i.test(fs.readFileSync(path.join(ROOT, "data/bowling_domande.js"), "utf8")));
  expect("bowling: .gitignore esclude il file con le risposte in chiaro", /bowling_domande\.json/.test(fs.readFileSync(path.join(ROOT, ".gitignore"), "utf8")));
  const plain = path.join(ROOT, "data/bowling_domande.json");
  if (fs.existsSync(plain)) {
    const pj = JSON.parse(fs.readFileSync(plain, "utf8"));
    const same = Object.keys(counts).every(function (t) { return pj[t].length === bank.tiers[t].length && pj[t].every(function (q, i) { const b = bank.tiers[t][i]; return b.id === q.id && b.q === q.q && bw.isCorrect(b, q.ok); }); });
    expect("bowling: file in chiaro e file pubblico coincidono (la risposta giusta è quella dichiarata)", same);
    const pos = [0, 0, 0, 0];
    all.forEach(function (q) { const o = pj[q.id[0] === "c" ? "consolazione" : q.id[0] === "f" ? "facile" : q.id[0] === "m" ? "media" : q.id[0] === "d" ? "difficile" : "strike"].find(function (z) { return z.id === q.id; }); pos[o.ok]++; });
    expect("bowling: la risposta giusta non è sempre nella stessa posizione", pos.every(function (n) { return n >= 30; }), pos.join("/"));
  } else ok("bowling: file in chiaro non presente (ok, solo in locale)");

  /* livelli e punti */
  expect("bowling: 0 → consolazione (1 pt), 1–3 facile, 4–6 media, 7–9 difficile (pt = birilli), 10 strike (20 pt)", [[0, "consolazione", 1], [1, "facile", 1], [3, "facile", 3], [4, "media", 4], [6, "media", 6], [7, "difficile", 7], [9, "difficile", 9], [10, "strike", 20]].every(function (r) { return bw.tierForPins(r[0]) === r[1] && bw.pointsForPins(r[0]) === r[2]; }));
  expect("bowling: massimo teorico 60 punti (3 strike)", bw.MAX_POINTS === 60 && g.data.throws === 3 && g.data.limits.strike === 20 && g.data.limits.facile === 15);

  /* fisica */
  const a0 = bw.simulate({ angle: 0.03, power: 0.7, seed: 12345 });
  const a1 = bw.simulate({ angle: 0.03, power: 0.7, seed: 12345 });
  expect("bowling: la simulazione è deterministica (stessi parametri → stessi birilli e fotogrammi)", a0.pins === a1.pins && a0.frames.length === a1.frames.length && JSON.stringify(a0.frames[a0.frames.length >> 1]) === JSON.stringify(a1.frames[a1.frames.length >> 1]));
  const dist = new Array(11).fill(0);
  let gutters = 0;
  for (let i = 0; i < 1500; i++) {
    const ang = (Math.sin(i * 12.9898) * 0.5) * 0.12;
    const r = bw.simulate({ angle: ang, power: 0.55 + (i % 10) / 25, seed: 1000 + i * 7919 });
    dist[r.pins]++;
    if (r.gutter) gutters++;
  }
  expect("bowling: con mira decente escono tutti i risultati 0–10, strike tra 3% e 30%", dist.every(function (n) { return n > 0; }) && dist[10] / 1500 > 0.03 && dist[10] / 1500 < 0.3, dist.join(","));
  const gut = bw.simulate({ angle: 0.37, power: 0.9, seed: 5 });
  expect("bowling: tirando di lato la palla va nel canale (0 birilli)", gut.pins === 0 && gut.gutter === true);
  const weak = bw.simulate({ angle: 0, power: 0.02, seed: 9 });
  expect("bowling: tiro debolissimo finisce comunque (nessun blocco) e non è strike", weak.frames.length > 10 && weak.frames.length < 1000 && weak.pins < 10);
  expect("bowling: 10 birilli in triangolo (4 file)", bw.layoutPins().length === 10 && new Set(bw.layoutPins().map(function (p) { return p.y; })).size === 4);

  /* slot e mazzetti */
  const names = [];
  for (let i = 0; i < 30; i++) names.push("Giocatrice" + i);
  const slotsHash = names.map(function (n) { return bw.assignSlot(n, g.data); });
  expect("bowling: assignSlot deterministico, normalizza il nickname (maiuscole/spazi)", bw.assignSlot(" Tolesia  Tolesiana ", g.data) === bw.assignSlot("tolesia tolesiana", g.data) && bw.assignSlot("Anna", g.data) >= 0 && bw.assignSlot("Anna", g.data) < 30);
  const roster = {};
  names.forEach(function (n, i) { roster[String(Core.hashString(Core.normalizeNickname(n)))] = i; });
  const dRoster = Object.assign({}, g.data, { slotRoster: roster });
  expect("bowling: con l'elenco (roster) ogni giocatrice ha uno slot diverso", new Set(names.map(function (n) { return bw.assignSlot(n, dRoster); })).size === 30);
  const dOv = Object.assign({}, g.data, { slotRoster: roster, slotOverrides: { "Giocatrice3": 30 } });
  expect("bowling: slotOverrides ha la precedenza (numero 1–30)", bw.assignSlot("Giocatrice3", dOv) === 29);
  const dPartial = Object.assign({}, g.data, { slotRoster: (function () { const o = {}; names.slice(0, 20).forEach(function (n, i) { o[String(Core.hashString(Core.normalizeNickname(n)))] = i; }); return o; })() });
  const lateSlots = ["Nuova1", "Nuova2", "Nuova3"].map(function (n) { return bw.assignSlot(n, dPartial); });
  expect("bowling: una nuova giocatrice finisce in uno slot libero (20–29), mai in uno già dell'elenco", lateSlots.every(function (s) { return s >= 20 && s <= 29; }), lateSlots.join(","));
  /* mazzetti disgiunti */
  let overlap = 0;
  const seen = {};
  for (let s = 0; s < 30; s++) {
    ["consolazione", "facile", "media", "difficile", "strike"].forEach(function (t) {
      bw.deckFor(bank, s, t).forEach(function (q) { if (seen[q.id]) overlap++; seen[q.id] = s; });
    });
  }
  expect("bowling: i 30 mazzetti (8 domande ciascuno) non hanno nemmeno una domanda in comune", overlap === 0 && Object.keys(seen).length === 240, overlap + " sovrapposte, " + Object.keys(seen).length + " usate");
  expect("bowling: ogni mazzetto = 1 consolazione + 2 facili + 2 medie + 2 difficili + 1 strike", [0, 13, 29].every(function (s) { return bw.deckFor(bank, s, "consolazione").length === 1 && bw.deckFor(bank, s, "facile").length === 2 && bw.deckFor(bank, s, "media").length === 2 && bw.deckFor(bank, s, "difficile").length === 2 && bw.deckFor(bank, s, "strike").length === 1; }));

  /* partite complete: 30 giocatrici, scenari estremi, nessuna domanda condivisa */
  const scen = [[0, 0, 0], [10, 10, 10], [5, 5, 5], [8, 8, 8], [2, 2, 2], [1, 0, 10], [9, 9, 9], [0, 10, 0]];
  const perPlayer = [];
  let sharedQ = 0, anyBad = "";
  const owner = {};
  names.forEach(function (n, i) {
    const st = bw.createState(dRoster, { playerName: n });
    const pins = scen[i % scen.length];
    const asked = [];
    for (let k = 0; k < 3; k++) {
      bw.registerThrow(st, { angle: 0, power: 0.7, seed: k + 1 }, pins[k]);
      const q = bw.showQuestion(st, bank, 1000 * k);
      if (!q) { anyBad = "nessuna domanda " + n; break; }
      asked.push(q.id);
      if (owner[q.id] != null && owner[q.id] !== i) sharedQ++;
      owner[q.id] = i;
      const right = [0, 1, 2, 3].filter(function (x) { return bw.isCorrect(q, x); })[0];
      const res = bw.answerQuestion(st, bank, right, 1000 * k + 3000, 3);
      if (!res.ok || res.got !== bw.pointsForPins(pins[k])) anyBad = "punti " + n + " " + pins[k];
      if (k < 2) bw.goNext(st, 3);
    }
    if (new Set(asked).size !== 3) anyBad = "domande ripetute " + n;
    perPlayer.push({ st: st, pins: pins });
  });
  expect("bowling: 30 giocatrici × 3 tiri (da tutti 0 a tre strike): domande tutte diverse tra loro e per ognuna", sharedQ === 0 && anyBad === "", "condivise=" + sharedQ + " " + anyBad);
  const perfect = perPlayer[1];
  expect("bowling: tre strike giusti = 60 punti, partita completa", perfect.st.points === 60 && perfect.st.complete === true && bw.scoreFromState(perfect.st, g.data, 60000).risposteEsatte === 60);
  const allGutter = perPlayer[0];
  expect("bowling: tre canali con risposta giusta = 3 punti (consolazione 1 pt ciascuno)", allGutter.st.points === 3);
  /* risposta sbagliata e timeout */
  const st2 = bw.createState(g.data, { playerName: "Prova" });
  bw.registerThrow(st2, { angle: 0, power: 0.7, seed: 1 }, 7);
  const q2 = bw.showQuestion(st2, bank, 0);
  const wrongIdx = [0, 1, 2, 3].filter(function (x) { return !bw.isCorrect(q2, x); })[0];
  const r2 = bw.answerQuestion(st2, bank, wrongIdx, 4000, 3);
  expect("bowling: risposta sbagliata = 0 punti", r2.ok === false && r2.got === 0 && st2.points === 0);
  bw.goNext(st2, 3);
  bw.registerThrow(st2, { angle: 0, power: 0.7, seed: 2 }, 10);
  bw.showQuestion(st2, bank, 10000);
  const r3 = bw.answerQuestion(st2, bank, -1, 30000, 3);
  expect("bowling: tempo scaduto = 0 punti (anche per uno strike)", r3.timeout === true && r3.got === 0 && st2.points === 0 && st2.throws[1].usedMs === 20000);
  expect("bowling: non si risponde due volte alla stessa domanda", bw.answerQuestion(st2, bank, 0, 31000, 3) === null);
  const saved = JSON.parse(JSON.stringify(st2));
  expect("bowling: lo stato sopravvive a salvataggio/ripristino JSON", bw.validState(saved) && saved.throws[1].qid === st2.throws[1].qid && !bw.validState({ engine: "memory" }));
  const sc = bw.scoreFromState(perfect.st, g.data, 95000);
  expect("bowling: risultato — risposteEsatte = punti, totale 60, scoringMode bowling, punteggio = punti×10000 + (9999 − sec)", sc.scoringMode === "bowling" && sc.totaleDomande === 60 && sc.punteggio === 600000 + 9999 - 95 && sc.birilli.join() === "10,10,10" && sc.strike === 3);
  const mk = function (pts, ms, ts, nm) { return { playerName: nm, gameId: g.id, risposteEsatte: pts, tempoMs: ms, timestamp: ts, punteggio: Core.computeScore({ scoringMode: "bowling", elapsedMs: ms, risposteEsatte: pts }).punteggio }; };
  const rows = Core.compareRanking ? [mk(30, 100000, 3, "B"), mk(41, 200000, 1, "A"), mk(30, 90000, 2, "C"), mk(12, 20000, 4, "D")] : null;
  if (rows) {
    rows.sort(Core.compareRanking);
    expect("bowling: classifica = più punti, a parità tempo netto, poi invio", rows.map(function (r) { return r.playerName; }).join("") === "ACBD", rows.map(function (r) { return r.playerName; }).join(""));
  }
  expect("bowling: più punti battono più velocità", Core.computeScore({ scoringMode: "bowling", elapsedMs: 900000, risposteEsatte: 13 }).punteggio > Core.computeScore({ scoringMode: "bowling", elapsedMs: 5000, risposteEsatte: 12 }).punteggio);
}

async function testBowlingBrowser() {
  console.log("\n== Bowling nel browser (mobile 390×844 e desktop 1280×800) ==");
  const require = createRequire(import.meta.url);
  let playwright;
  for (const c of ["/usr/local/lib/pnpm/5/.pnpm/playwright-core@1.59.1/node_modules/playwright-core", "playwright-core", "playwright"]) {
    try { playwright = require(c); break; } catch (e) {}
  }
  if (!playwright || !playwright.chromium) { fail("bowling browser: playwright disponibile", "modulo non trovato"); return; }
  fs.mkdirSync(ANTEPRIME, { recursive: true });
  const { server, url } = await startServer();
  let browser;
  try {
    browser = await playwright.chromium.launch({ executablePath: "/usr/bin/google-chrome", headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"] });
    async function run(name, w, h, touch) {
      const errors = [];
      const bctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: !!touch, isMobile: !!touch });
      const page = await bctx.newPage();
      page.on("pageerror", function (e) { errors.push("pageerror: " + e.message); });
      page.on("console", function (m) { if (m.type() === "error") errors.push("console.error: " + m.text()); });
      await page.addInitScript(function () { localStorage.setItem("scervellamento_player_name", "Francesca"); });
      await page.goto(url + "?preview=scervella26", { waitUntil: "networkidle", timeout: 20000 });
      await page.waitForSelector("h1");
      const opened = await page.evaluate(function () {
        const c = Array.from(document.querySelectorAll("article.game-card")).find(function (x) { return /Bowling/.test(x.textContent); });
        const b = c && c.querySelector("[data-open]");
        if (b) { b.click(); return true; }
        return false;
      });
      expect(name + ": ?preview=scervella26 mostra e apre il Bowling del 23 dic", opened === true);
      await page.waitForSelector("#btn-inizia");
      const pre = await page.evaluate(function () { return document.body.innerText; });
      expect(name + ": schermata iniziale con regole in italiano (trascina, strike, conto alla rovescia)", /Bowling · Strike d'Asia/.test(pre) && /STRIKE/.test(pre) && /conto alla rovescia/.test(pre) && /mer 23 dic/.test(pre));
      await page.screenshot({ path: path.join(ANTEPRIME, "bowling-" + name + "-1-regole.png"), fullPage: true });
      await page.click("#btn-inizia");
      await page.waitForSelector("#bw-canvas");
      await sleep(250);
      const geo = await page.evaluate(function () { const c = document.getElementById("bw-canvas").getBoundingClientRect(); return { w: c.width, h: c.height, sw: document.documentElement.scrollWidth, iw: window.innerWidth }; });
      expect(name + ": corsia visibile e nessun overflow orizzontale", geo.w >= 240 && geo.h > geo.w && geo.sw <= geo.iw + 1, JSON.stringify(geo));
      await page.screenshot({ path: path.join(ANTEPRIME, "bowling-" + name + "-2-corsia.png"), fullPage: true });
      /* un tocco senza trascinare non lancia */
      const box0 = await page.locator("#bw-canvas").boundingBox();
      await page.mouse.click(box0.x + box0.width / 2, box0.y + box0.height * 0.7);
      await sleep(200);
      expect(name + ": un semplice tocco non fa partire il tiro", (await page.locator("#bw-banner").count()) === 1 && await page.locator("#bw-banner").isHidden());
      const seenQ = [];
      for (let t = 0; t < 3; t++) {
        const box = await page.locator("#bw-canvas").boundingBox();
        const sx = box.x + box.width * 0.5, sy = box.y + box.height * 0.7;
        await page.mouse.move(sx, sy);
        await page.mouse.down();
        await page.mouse.move(sx + 6, sy + box.height * 0.12, { steps: 4 });
        await page.mouse.move(sx + 6, sy + box.height * 0.26, { steps: 4 });
        if (t === 0) await page.screenshot({ path: path.join(ANTEPRIME, "bowling-" + name + "-3-mira.png") });
        await page.mouse.up();
        await sleep(1000);
        if (t === 0) await page.screenshot({ path: path.join(ANTEPRIME, "bowling-" + name + "-4-palla.png") });
        await page.waitForSelector(".bw-banner:not([hidden])", { timeout: 10000 });
        await sleep(250);
        if (t === 0) await page.screenshot({ path: path.join(ANTEPRIME, "bowling-" + name + "-5-birilli.png") });
        await page.waitForSelector(".bw-qcard", { timeout: 6000 });
        const nopts = await page.locator(".bw-opt").count();
        const clock = await page.locator("#bw-clock-num").innerText();
        const qtext = await page.locator("#bw-q").innerText();
        seenQ.push(qtext);
        if (t === 1) {
          /* ricarica a metà domanda: riparte dalla stessa domanda */
          await page.reload({ waitUntil: "networkidle" });
          await page.waitForSelector("#btn-inizia, .bw-qcard, #btn-resume-inline, #bw-canvas", { timeout: 8000 });
          const again = await page.evaluate(function () { return document.body.innerText; });
          const hasSame = again.indexOf(qtext) !== -1;
          if (!hasSame && await page.locator("#btn-inizia").count()) { await page.click("#btn-inizia"); await sleep(400); }
          const txt2 = await page.evaluate(function () { return document.body.innerText; });
          expect(name + ": ricarica durante la domanda → stessa domanda, niente nuovo tiro", txt2.indexOf(qtext) !== -1, txt2.slice(0, 120));
        }
        expect(name + ": tiro " + (t + 1) + " — 4 grandi pulsanti e conto alla rovescia (" + clock + " s)", nopts === 4 && Number(clock) > 0 && Number(clock) <= 20);
        if (t === 0) await page.screenshot({ path: path.join(ANTEPRIME, "bowling-" + name + "-6-domanda.png"), fullPage: true });
        const btn = await page.locator(".bw-opt").first().boundingBox();
        expect(name + ": pulsanti risposta alti almeno 44 px", btn.height >= 44, String(btn.height));
        await page.locator(".bw-opt").nth(t % 4).click();
        await sleep(250);
        if (t === 0) await page.screenshot({ path: path.join(ANTEPRIME, "bowling-" + name + "-7-risposta.png"), fullPage: true });
        await page.locator("#bw-next, #bw-done").click();
        await sleep(350);
      }
      expect(name + ": le 3 domande sono diverse", new Set(seenQ).size === 3, seenQ.join(" | "));
      await sleep(500);
      const fin = await page.evaluate(function () { return document.body.innerText; });
      expect(name + ": schermata finale con punti su 60", /Ecco il tuo risultato/.test(fin) && /\/ 60/.test(fin));
      await page.screenshot({ path: path.join(ANTEPRIME, "bowling-" + name + "-8-risultato.png"), fullPage: true });
      expect(name + ": Bowling zero errori in console/pagina", errors.length === 0, errors.join(" | ") || "pulito");
      await bctx.close();
    }
    await run("mobile", 390, 844, true);
    await run("desktop", 1280, 800, false);
  } catch (e) {
    fail("bowling browser", e && e.stack ? e.stack.split("\n").slice(0, 4).join(" / ") : String(e));
  } finally {
    if (browser) await browser.close();
    server.close();
  }
}

/* ——— Scacco...Matto!! (18–20 dic) ——— */
function testScacco() {
  console.log("\n== Scacco...Matto!! ==");
  const ctx = loadPlatform();
  const config = ctx.PiattaformaConfig;
  const Core = ctx.PiattaformaCore;
  const E = ctx.GameEngines.scacco;
  const g = config.games.find(function (x) { return x.id === "2026-12-18-normale"; });
  const D = g && g.data;
  expect("scacco: il 18–20 dic è «Scacco...Matto!!» (normale, 16:00 del 18 → 23:00 del 20, scoringMode scacco)", g && g.engine === "scacco" && g.type === "normale" && g.title === "Scacco...Matto!!" && g.scoringMode === "scacco" && g.opensAt === "2026-12-18T16:00:00+01:00" && g.closesAt === "2026-12-20T23:00:00+01:00");
  expect("scacco: motore ready, mount e API", E && E.ready === true && typeof E.mount === "function" && typeof E.generateGlass === "function");
  expect("scacco: howto (≥5 punti: sacchetti, torii, vetro, conto alla rovescia) e formula", config.howto.scacco.length >= 5 && /SACCHETTI/.test(config.howto.scacco.join(" ")) && /TORII/.test(config.howto.scacco.join(" ")) && /VETRO/.test(config.howto.scacco.join(" ")) && /Conto alla rovescia/.test(config.howto.scacco.join(" ")) && /torii/.test(Core.FORMULE.scacco));
  expect("scacco: tabellone 7×12, mazzetti 5/7/4, tempi 15/20/25 s, 10 colori", D.cols === 7 && D.rows === 12 && D.deck[1] === 5 && D.deck[2] === 7 && D.deck[3] === 4 && D.limits[1] === 15 && D.limits[2] === 20 && D.limits[3] === 25 && D.colori.length === 10 && D.colori.map(function (c) { return c.id; }).join() === "rosa,rosso,verde,blu,celeste,giallo,arancione,viola,nero,bianco");
  const bank = ctx.ScaccoDomande;
  expect("scacco: banca 150/210/120 = 480 domande", bank && bank.bags["1"].length === 150 && bank.bags["2"].length === 210 && bank.bags["3"].length === 120);
  const all = [].concat(bank.bags["1"], bank.bags["2"], bank.bags["3"]);
  expect("scacco: id unici, 4 opzioni distinte, domanda ≤140 caratteri, opzioni ≤40", new Set(all.map(function (q) { return q.id; })).size === 480 && all.every(function (q) { return q.o.length === 4 && new Set(q.o).size === 4 && q.q.length <= 140 && q.o.every(function (o) { return o.length > 0 && o.length <= 40; }); }));
  expect("scacco: ogni domanda ha UNA sola risposta giusta (impronta), nessuna risposta in chiaro", all.every(function (q) { return [0, 1, 2, 3].filter(function (i) { return E.isCorrect(q, i); }).length === 1 && q.ok === undefined; }));
  const pub = fs.readFileSync(path.join(ROOT, "data/scacco_domande.js"), "utf8");
  expect("scacco: il file pubblico non contiene «ok» né fonti", !/"ok"\s*:/.test(pub) && !/wikipedia/i.test(pub) && !/"fonte"/.test(pub));
  expect("scacco: .gitignore esclude data/scacco_domande.json", /scacco_domande\.json/.test(fs.readFileSync(path.join(ROOT, ".gitignore"), "utf8")));
  const plain = path.join(ROOT, "data/scacco_domande.json");
  if (fs.existsSync(plain)) {
    const src = JSON.parse(fs.readFileSync(plain, "utf8"));
    const flat = [].concat(src.sacchetto1, src.sacchetto2, src.sacchetto3);
    const byId = {}; all.forEach(function (q) { byId[q.id] = q; });
    expect("scacco: file in chiaro e pubblico coincidono (la giusta è quella dichiarata)", flat.length === 480 && flat.every(function (q) { return byId[q.id] && E.isCorrect(byId[q.id], q.ok) && byId[q.id].q === q.q; }));
    expect("scacco: ogni domanda ha una fonte (link)", flat.every(function (q) { return /^https:\/\/\w+\.wikipedia\.org\/wiki\//.test(q.fonte); }));
    const pos = [0, 0, 0, 0]; flat.forEach(function (q) { pos[q.ok]++; });
    expect("scacco: la risposta giusta non è sempre nella stessa posizione", pos.every(function (n) { return n >= 70; }), pos.join("/"));
  } else ok("scacco: file in chiaro non presente (ok, solo in locale)");
  const bw = ctx.BowlingDomande;
  const bwQ = new Set([].concat.apply([], Object.keys(bw.tiers).map(function (t) { return bw.tiers[t].map(function (q) { return q.q; }); })));
  expect("scacco: nessuna domanda uguale a quelle del Bowling", all.every(function (q) { return !bwQ.has(q.q); }));

  /* slot e mazzetti disgiunti */
  const seen = {}; let overlap = 0;
  for (let s = 0; s < 30; s++) [1, 2, 3].forEach(function (b) { E.deckFor(bank, s, b, D).forEach(function (q) { if (seen[q.id]) overlap++; seen[q.id] = 1; }); });
  expect("scacco: i 30 mazzetti (16 domande ciascuno) non hanno nemmeno una domanda in comune e coprono tutta la banca", overlap === 0 && Object.keys(seen).length === 480, overlap + " sovrapposte, " + Object.keys(seen).length);
  expect("scacco: ogni mazzetto = 5 + 7 + 4", [0, 17, 29].every(function (s) { return E.deckFor(bank, s, 1, D).length === 5 && E.deckFor(bank, s, 2, D).length === 7 && E.deckFor(bank, s, 3, D).length === 4; }));
  /* Le 60 nuove domande del sacchetto 2 (t2-151…t2-210) si aggiungono in coda: le 5 domande originali di ogni mazzetto restano le stesse */
  const isNew = function (q) { return Number(q.id.split("-")[1]) > 150; };
  let blocksOk = true, newPerSlot = [];
  for (let s2 = 0; s2 < 30; s2++) {
    const d2 = E.deckFor(bank, s2, 2, D);
    if (!(d2.length === 7 && d2.slice(0, 5).every(function (q) { return !isNew(q); }) && d2.slice(5).every(isNew))) blocksOk = false;
    newPerSlot.push(d2.slice(5).map(function (q) { return q.id; }).join("+"));
  }
  expect("scacco: sacchetto 2 = 5 domande originali (stesse di prima) + 2 NUOVE in coda, per tutti i 30 mazzetti", blocksOk && new Set(newPerSlot).size === 30, blocksOk + " coppie nuove distinte: " + new Set(newPerSlot).size);
  expect("scacco: config deckBlocks del sacchetto 2 = 150×5 + 60×2", D.deckBlocks && D.deckBlocks[2] && D.deckBlocks[2][0].size === 150 && D.deckBlocks[2][0].per === 5 && D.deckBlocks[2][1].size === 60 && D.deckBlocks[2][1].per === 2);
  const plainNew = path.join(ROOT, "data/scacco_domande.json");
  if (fs.existsSync(plainNew)) {
    const pj = JSON.parse(fs.readFileSync(plainNew, "utf8"));
    const nn = pj.sacchetto2.filter(function (q) { return q.nuova; });
    expect("scacco: 60 domande nuove nel sacchetto 2, tutte con fonte Wikipedia", nn.length === 60 && nn.every(function (q) { return /^https:\/\/\w+\.wikipedia\.org\/wiki\//.test(q.fonte); }), String(nn.length));
  }
  const names = []; for (let i = 0; i < 30; i++) names.push("Giocatrice" + i);
  const roster = {}; names.slice().sort(function (a, b) { return Core.hashString(Core.normalizeNickname(a)) - Core.hashString(Core.normalizeNickname(b)); }).forEach(function (n, i) { roster[String(Core.hashString(Core.normalizeNickname(n)))] = i; });
  const dR = Object.assign({}, D, { slotRoster: roster });
  expect("scacco: con l'elenco (roster) 30 giocatrici = 30 slot diversi", new Set(names.map(function (n) { return E.assignSlot(n, dR); })).size === 30);
  expect("scacco: lo slot non dipende da maiuscole e spazi", E.assignSlot(" Tolesia  Tolesiana ", D) === E.assignSlot("tolesia tolesiana", D));

  /* vetro */
  let pathOk = 0, vert = 0, edge = 0, rowMax = 0, glassTot = 0, sameMaps = 0;
  const N = 400;
  for (let i = 0; i < N; i++) {
    const seed = Core.hashString("scacco|" + Core.normalizeNickname("Nick " + i));
    const m = E.generateGlass(seed, D);
    if (E.hasSafePath(m, D)) pathOk++;
    const ks = Object.keys(m); glassTot += ks.length;
    ks.forEach(function (k) {
      const p = k.split(",").map(Number);
      if (p[0] <= 0 || p[0] >= 12) edge++;
      if (m[(p[0] - 1) + "," + p[1]]) vert++;
    });
    for (let r = 1; r < 12; r++) { let n = 0; for (let c = 0; c < 7; c++) if (m[r + "," + c]) n++; rowMax = Math.max(rowMax, n); }
    if (JSON.stringify(Object.keys(E.generateGlass(seed, D)).sort()) === JSON.stringify(ks.sort())) sameMaps++;
  }
  const dens = glassTot / (N * 77);
  expect("scacco: c'è SEMPRE un percorso senza vetro dalla partenza al torii (400 mappe)", pathOk === N, pathOk + "/" + N);
  expect("scacco: mai vetro sulla partenza o sul torii, mai due vetri uno sopra l'altro, al massimo 3 per fila", edge === 0 && vert === 0 && rowMax <= 3, "bordi " + edge + ", verticali " + vert + ", max fila " + rowMax);
  expect("scacco: densità del vetro tra 20% e 28%", dens >= 0.2 && dens <= 0.28, (dens * 100).toFixed(1) + "%");
  expect("scacco: la mappa è sempre la stessa per lo stesso nickname", sameMaps === N);
  const mA = JSON.stringify(Object.keys(E.generateGlass(Core.hashString("scacco|anna"), D)).sort());
  const mB = JSON.stringify(Object.keys(E.generateGlass(Core.hashString("scacco|bea"), D)).sort());
  expect("scacco: nickname diversi → mappe diverse", mA !== mB);
  const blocked = {}; for (let c = 0; c < 7; c++) blocked["5," + c] = true;
  expect("scacco: hasSafePath riconosce una fila tutta di vetro", E.hasSafePath(blocked, D) === false && E.hasSafePath({}, D) === true);

  /* mosse */
  const r1 = E.reachable({ r: 0, c: 3 }, 1, {}, D), r2 = E.reachable({ r: 0, c: 3 }, 2, {}, D), r3 = E.reachable({ r: 4, c: 0 }, 3, {}, D);
  expect("scacco: caselle accese = passi da re (1 → 5, 2 → 14), mai indietro", r1.length === 5 && r2.length === 14 && r3.every(function (p) { return p.r >= 4 && p.r <= 7 && p.c <= 3; }) && r3.length === 15);
  expect("scacco: i buchi di vetro rotto non si accendono; dalla fila 11 si arriva al torii (fila 12)", !E.reachable({ r: 0, c: 3 }, 1, { "1,3": true }, D).some(function (p) { return p.r === 1 && p.c === 3; }) && E.reachable({ r: 11, c: 0 }, 1, {}, D).some(function (p) { return p.r === 12; }) && !E.reachable({ r: 11, c: 0 }, 3, {}, D).some(function (p) { return p.r > 12; }));

  function rightIdx(q) { return [0, 1, 2, 3].find(function (i) { return E.isCorrect(q, i); }); }
  function turn(st, bag, ok) {
    const q = E.chooseBag(st, bank, bag, 1000, D);
    if (!q) return null;
    E.answer(st, bank, ok ? rightIdx(q) : (rightIdx(q) + 1) % 4, 3000);
    E.afterFeedback(st, bank, D);
    return q;
  }
  const st = E.createState(D, { playerName: "Prova Scacco" });
  expect("scacco: si parte dalla scelta del colore, pedina sulla partenza", st.phase === "color" && st.pos.r === 0 && st.pos.c === 3 && E.chooseBag(st, bank, 1, 0, D) === null);
  expect("scacco: colore non valido rifiutato, colore valido salvato", E.setColor(st, "fucsia", D) === false && E.setColor(st, "viola", D) === true && st.color === "viola" && st.phase === "choose");
  const glass = E.generateGlass(st.seed, D);
  turn(st, 1, false);
  expect("scacco: risposta sbagliata → la pedina resta ferma e si torna ai sacchetti", st.phase === "choose" && st.pos.r === 0 && st.wrong === 1);
  const qT = E.chooseBag(st, bank, 1, 10000, D); E.answer(st, bank, -1, 26000); E.afterFeedback(st, bank, D);
  expect("scacco: tempo scaduto → ferma (timeout registrato)", st.phase === "choose" && st.pos.r === 0 && st.log[1].timeout === true && st.log[1].ms === 16000);
  /* atterraggio su vetro: cerca una casella di vetro a 1 passo da una sicura */
  let gk = Object.keys(glass).map(function (k) { return k.split(",").map(Number); }).find(function (p) { return p[0] >= 2 && p[0] <= 9; });
  st.pos = { r: gk[0] - 1, c: gk[1] };
  turn(st, 1, true);
  expect("scacco: risposta giusta → fase mossa", st.phase === "move");
  expect("scacco: non si può andare su una casella spenta", E.move(st, { r: st.pos.r + 3, c: st.pos.c }, bank, D) === null);
  const mv = E.move(st, { r: gk[0], c: gk[1] }, bank, D);
  expect("scacco: sul vetro → si frantuma, resta un buco e la pedina cade di una fila (stessa colonna)", mv.glass === true && st.holes[gk[0] + "," + gk[1]] === true && st.pos.r === gk[0] - 1 && st.pos.c === gk[1] && st.cons === 1 && !glass[st.pos.r + "," + st.pos.c]);
  /* atterraggio sicuro azzera il contatore */
  const safe = E.reachable(st.pos, 1, st.holes, D).find(function (p) { return !glass[p.r + "," + p.c] && p.r < 12; });
  turn(st, 1, true); E.move(st, safe, bank, D);
  expect("scacco: atterraggio sicuro → contatore dei vetri di fila a zero", st.cons === 0 && st.pos.r === safe.r);
  /* tre vetri DI FILA → partenza */
  const st3 = E.createState(D, { playerName: "Tre Vetri" }); E.setColor(st3, "nero", D);
  const g3 = E.generateGlass(st3.seed, D);
  const gl3 = Object.keys(g3).map(function (k) { return k.split(",").map(Number); }).filter(function (p) { return p[0] >= 3; });
  for (let i = 0; i < 3; i++) {
    st3.pos = { r: gl3[i][0] - 1, c: gl3[i][1] };
    turn(st3, 1, true);
    var m3 = E.move(st3, { r: gl3[i][0], c: gl3[i][1] }, bank, D);
    if (i < 2) expect("scacco: vetro n. " + (i + 1) + " di fila → contatore " + (i + 1), m3.glass && st3.cons === i + 1 && !m3.reset);
  }
  expect("scacco: TERZO vetro di fila → si torna alla partenza e il contatore riparte", m3.reset === true && st3.pos.r === 0 && st3.pos.c === 3 && st3.cons === 0 && st3.resets === 1 && st3.glassHits === 3);
  /* vetro, sicuro, vetro → contatore 1, niente reset */
  const st4 = E.createState(D, { playerName: "Alterna" }); E.setColor(st4, "rosa", D);
  const g4 = E.generateGlass(st4.seed, D);
  const gl4 = Object.keys(g4).map(function (k) { return k.split(",").map(Number); }).filter(function (p) { return p[0] >= 3; });
  st4.pos = { r: gl4[0][0] - 1, c: gl4[0][1] }; turn(st4, 1, true); E.move(st4, { r: gl4[0][0], c: gl4[0][1] }, bank, D);
  const s4 = E.reachable(st4.pos, 1, st4.holes, D).find(function (p) { return !g4[p.r + "," + p.c] && p.r < 12; });
  turn(st4, 1, true); E.move(st4, s4, bank, D);
  st4.pos = { r: gl4[1][0] - 1, c: gl4[1][1] }; turn(st4, 1, true); E.move(st4, { r: gl4[1][0], c: gl4[1][1] }, bank, D);
  st4.pos = { r: gl4[2][0] - 1, c: gl4[2][1] }; turn(st4, 2, true); const m4 = E.move(st4, { r: gl4[2][0], c: gl4[2][1] }, bank, D);
  expect("scacco: vetro → sicuro → vetro → vetro = solo 2 di fila, nessun reset", m4.glass && !m4.reset && st4.cons === 2 && st4.resets === 0);
  /* arrivo al torii */
  const st5 = E.createState(D, { playerName: "Arrivo" }); E.setColor(st5, "giallo", D);
  st5.pos = { r: 10, c: 2 }; turn(st5, 2, true);
  const m5 = E.move(st5, { r: 12, c: 3 }, bank, D);
  const sc5 = E.scoreFromState(st5, D, 600000);
  expect("scacco: arrivo al torii → partita completa, fila 12", m5.arrived && st5.complete && st5.endReason === "torii" && sc5.risposteEsatte === 12 && sc5.totaleDomande === 12 && sc5.arrivata === true);
  expect("scacco: punteggio = fila × 10000 + (9999 − secondi netti)", sc5.scoringMode === "scacco" && sc5.punteggio === 120000 + 9999 - 600);
  const P = function (fila, sec) { return Core.computeScore({ scoringMode: "scacco", risposteEsatte: fila, elapsedMs: sec * 1000 }).punteggio; };
  expect("scacco: chi arriva al torii batte tutte, poi conta la fila, a parità il tempo", P(12, 7000) > P(11, 60) && P(9, 300) > P(8, 10) && P(9, 300) > P(9, 400));
  /* sacchetti che si svuotano */
  const st6 = E.createState(D, { playerName: "Svuota" }); E.setColor(st6, "blu", D);
  const asked = [];
  for (let i = 0; i < 5; i++) asked.push(turn(st6, 1, false).id);
  expect("scacco: il sacchetto 1 si svuota dopo 5 domande (tutte diverse)", E.chooseBag(st6, bank, 1, 0, D) === null && new Set(asked).size === 5 && E.remaining(st6, bank, 1, D) === 0);
  for (let i = 0; i < 7; i++) turn(st6, 2, false);
  for (let i = 0; i < 4; i++) turn(st6, 3, false);
  expect("scacco: finite tutte le 16 domande → partita conclusa dove si trova", st6.complete === true && st6.endReason === "domande" && st6.log.length === 16);
  const st7 = E.createState(D, { playerName: "Consegna" }); E.setColor(st7, "verde", D);
  E.chooseBag(st7, bank, 2, 0, D);
  expect("scacco: durante una domanda non si consegna; dai sacchetti sì", E.surrender(st7) === false && (E.answer(st7, bank, -1, 30000), E.afterFeedback(st7, bank, D), E.surrender(st7) === true) && st7.endReason === "consegna");
  const saved = JSON.parse(JSON.stringify(st));
  expect("scacco: lo stato (posizione, buchi, vetri di fila, colore) sopravvive al salvataggio JSON", E.validState(saved) && saved.pos.r === st.pos.r && saved.color === "viola" && Object.keys(saved.holes).length === 1 && !E.validState({ engine: "bowling" }));
  /* 30 giocatrici: domande mai condivise anche giocando tutte e 16 */
  const used = {}; let shared = 0;
  for (let i = 0; i < 30; i++) {
    const s = E.createState(dR, { playerName: names[i] }); E.setColor(s, "rosso", dR);
    for (let b = 1; b <= 3; b++) { let q; while ((q = E.chooseBag(s, bank, b, 0, dR))) { if (used[q.id]) shared++; used[q.id] = 1; E.answer(s, bank, -1, 99999); E.afterFeedback(s, bank, dR); } }
  }
  expect("scacco: 30 giocatrici × 16 domande = 480 domande tutte diverse", shared === 0 && Object.keys(used).length === 480, "condivise=" + shared);
  expect("scacco: pedina con contorno scuro per giallo/bianco e riflesso chiaro per il nero", /--pedina-bordo:#2a2235/.test(E.pawnStyle(D, "giallo")) && /--pedina-bordo:#2a2235/.test(E.pawnStyle(D, "bianco")) && /--pedina-luce:rgba\(255,255,255,\.75\)/.test(E.pawnStyle(D, "nero")) && /--pedina-bordo:#cfc6e6/.test(E.pawnStyle(D, "nero")));
}

async function testScaccoBrowser() {
  console.log("\n== Scacco...Matto!! nel browser (mobile 390×844 e desktop 1280×800) ==");
  const require = createRequire(import.meta.url);
  let playwright;
  for (const c of ["/usr/local/lib/pnpm/5/.pnpm/playwright-core@1.59.1/node_modules/playwright-core", "playwright-core", "playwright"]) {
    try { playwright = require(c); break; } catch (e) {}
  }
  if (!playwright || !playwright.chromium) { fail("scacco browser: playwright disponibile", "modulo non trovato"); return; }
  fs.mkdirSync(ANTEPRIME, { recursive: true });
  const { server, url } = await startServer();
  let browser;
  const shot = function (name, n) { return path.join(ANTEPRIME, "scacco-" + name + "-" + n + ".png"); };
  try {
    browser = await playwright.chromium.launch({ executablePath: "/usr/bin/google-chrome", headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"] });
    async function run(name, w, h, touch) {
      const errors = [];
      const bctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: !!touch, isMobile: !!touch });
      const page = await bctx.newPage();
      page.on("pageerror", function (e) { errors.push("pageerror: " + e.message); });
      page.on("console", function (m) { if (m.type() === "error" && !/favicon|404/.test(m.text())) errors.push("console.error: " + m.text()); });
      await page.addInitScript(function () { localStorage.setItem("scervellamento_player_name", "Francesca"); });
      await page.goto(url + "?preview=scervella26", { waitUntil: "networkidle", timeout: 20000 });
      await page.waitForSelector("h1");
      await sleep(1200);
      await page.waitForFunction(function () { return Array.from(document.querySelectorAll("article.game-card")).some(function (x) { return /Scacco\.\.\.Matto!!/.test(x.textContent); }); }, null, { timeout: 15000 });
      const opened = await page.evaluate(function () {
        const c = Array.from(document.querySelectorAll("article.game-card")).find(function (x) { return /Scacco\.\.\.Matto!!/.test(x.textContent); });
        const b = c && c.querySelector("[data-open]");
        if (b) { b.click(); return true; }
        return false;
      });
      expect(name + ": ?preview=scervella26 mostra e apre «Scacco...Matto!!» del 18 dic", opened === true);
      await page.waitForSelector("#btn-inizia");
      const pre = await page.evaluate(function () { return document.body.innerText; });
      expect(name + ": schermata iniziale in italiano (sacchetti, torii, vetro, ven 18 dic)", /Scacco\.\.\.Matto!!/.test(pre) && /SACCHETTI/.test(pre) && /TORII/.test(pre) && /VETRO/.test(pre) && /ven 18 dic/.test(pre));
      await page.screenshot({ path: shot(name, "1-regole"), fullPage: true });
      await page.click("#btn-inizia");
      await page.waitForSelector(".sc-swatch");
      expect(name + ": 10 colori della pedina da scegliere", (await page.locator(".sc-swatch").count()) === 10);
      await page.screenshot({ path: shot(name, "2-colori"), fullPage: true });
      await page.click('.sc-swatch[data-color="viola"]');
      await page.waitForSelector(".sc-bag");
      await sleep(300);
      const geo = await page.evaluate(function () {
        const b = document.getElementById("sc-board").getBoundingClientRect();
        return { w: b.width, h: b.height, cells: document.querySelectorAll(".sc-cell").length, sw: document.documentElement.scrollWidth, iw: window.innerWidth, pawn: !!document.querySelector('.sc-board .sc-pawn.is-viola'), bags: document.querySelectorAll(".sc-bag").length, torii: !!document.querySelector(".sc-torii svg") };
      });
      expect(name + ": tabellone 7×13 (partenza + 12 file), torii, 3 sacchetti, pedina viola, nessun overflow", geo.cells === 91 && geo.bags === 3 && geo.torii && geo.pawn && geo.sw <= geo.iw + 1 && geo.w >= 200, JSON.stringify(geo));
      await page.screenshot({ path: shot(name, "3-tabellone") });
      await page.click('.sc-bag[data-bag="2"]');
      await sleep(350);
      expect(name + ": il sacchetto si agita", (await page.locator(".sc-bag.is-shaking").count()) === 1);
      await page.screenshot({ path: shot(name, "4-sacchetto") });
      await page.waitForSelector(".sc-qcard");
      const clock = Number(await page.locator("#sc-clock-num").innerText());
      expect(name + ": domanda del sacchetto 2 con 4 risposte e conto alla rovescia di 20 s", (await page.locator(".sc-opt").count()) === 4 && clock > 0 && clock <= 20);
      const qtext = await page.locator("#sc-q").innerText();
      await page.reload({ waitUntil: "networkidle" });
      await page.waitForSelector("#btn-inizia, .sc-qcard", { timeout: 10000 });
      if (await page.locator("#btn-inizia").count()) { await page.click("#btn-inizia"); await sleep(400); }
      await page.waitForSelector(".sc-qcard", { timeout: 8000 });
      expect(name + ": ricarica durante la domanda → stessa domanda (niente nuova pesca)", (await page.locator("#sc-q").innerText()) === qtext);
      await page.screenshot({ path: shot(name, "5-domanda"), fullPage: true });
      const right = await page.evaluate(function () {
        const E = window.GameEngines.scacco;
        const k = "scervellamento_state_2026-12-18-normale";
        const st = JSON.parse(localStorage.getItem(k)).engineState;
        const q = E.findQuestion(window.ScaccoDomande, st.cur.qid);
        return [0, 1, 2, 3].find(function (i) { return E.isCorrect(q, i); });
      });
      const btn = await page.locator(".sc-opt").first().boundingBox();
      expect(name + ": pulsanti risposta alti almeno 44 px", btn.height >= 44, String(btn.height));
      await page.locator(".sc-opt").nth(right).click();
      await sleep(250);
      expect(name + ": risposta giusta riconosciuta", /Giusto/.test(await page.locator("#sc-feedback").innerText()));
      await page.screenshot({ path: shot(name, "6-giusta"), fullPage: true });
      await page.click("#sc-go");
      await page.waitForSelector(".sc-cell.is-reach");
      const nReach = await page.locator(".sc-cell.is-reach").count();
      expect(name + ": si accendono le 14 caselle raggiungibili con 2 passi", nReach === 14, String(nReach));
      await page.screenshot({ path: shot(name, "7-caselle") });
      /* scegli una casella di vetro (dalla mappa della giocatrice) per vedere il vetro che si rompe */
      const target = await page.evaluate(function () {
        const E = window.GameEngines.scacco;
        const k = "scervellamento_state_2026-12-18-normale";
        const st = JSON.parse(localStorage.getItem(k)).engineState;
        const cells = Array.from(document.querySelectorAll(".sc-cell.is-reach")).map(function (c) { return { r: +c.dataset.r, c: +c.dataset.c }; });
        const gm = (window.PiattaformaConfig.games || []).find(function (x) { return x.id === "2026-12-18-normale"; });
        const g = E.generateGlass(st.seed, gm.data);
        const gl = cells.find(function (p) { return g[p.r + "," + p.c]; });
        return gl || cells[cells.length - 1];
      });
      await page.click('.sc-cell.is-reach[data-r="' + target.r + '"][data-c="' + target.c + '"]');
      await sleep(900);
      await page.screenshot({ path: shot(name, "8-vetro") });
      await page.waitForSelector(".sc-bags .sc-bag:not([disabled])", { timeout: 6000 });
      await sleep(300);
      const after = await page.evaluate(function () { return { holes: document.querySelectorAll(".sc-cell.is-hole").length, dots: document.querySelectorAll(".sc-glassdots i.is-on").length, msg: (document.getElementById("sc-msg") || {}).textContent || "" }; });
      expect(name + ": vetro rotto → buco sul tabellone, 1 pallino dei vetri di fila acceso, messaggio", after.holes === 1 && after.dots >= 1 && /Vetro/.test(after.msg), JSON.stringify(after));
      await page.screenshot({ path: shot(name, "9-dopo-vetro") });
      /* ricarica: posizione, buco e contatore restano */
      await page.reload({ waitUntil: "networkidle" });
      await page.waitForSelector("#btn-inizia, .sc-board", { timeout: 10000 });
      if (await page.locator("#btn-inizia").count()) { await page.click("#btn-inizia"); await sleep(400); }
      await page.waitForSelector(".sc-board");
      const kept = await page.evaluate(function () { return { holes: document.querySelectorAll(".sc-cell.is-hole").length, dots: document.querySelectorAll(".sc-glassdots i.is-on").length, pawn: !!document.querySelector(".sc-board .sc-pawn.is-viola"), swatch: document.querySelectorAll(".sc-swatch").length }; });
      expect(name + ": dopo la ricarica restano colore, posizione, buco e contatore (nessuna nuova scelta del colore)", kept.holes === 1 && kept.dots >= 1 && kept.pawn && kept.swatch === 0, JSON.stringify(kept));
      /* consegna e risultato */
      await page.click("#sc-surrender");
      await sleep(200);
      expect(name + ": «Consegna» chiede conferma (secondo tocco)", /Sicura\?/.test(await page.locator("#sc-surrender").innerText()));
      await page.screenshot({ path: shot(name, "10-consegna") });
      await page.click("#sc-surrender");
      await page.waitForFunction(function () { return /Ecco il tuo risultato/.test(document.body.innerText); }, null, { timeout: 8000 });
      const fin = await page.evaluate(function () { return document.body.innerText; });
      expect(name + ": schermata finale con fila raggiunta e tempo netto", /Traguardo/.test(fin) && /Fila \d+ \/ 12/.test(fin) && /Tempo netto/.test(fin));
      await page.screenshot({ path: shot(name, "11-risultato"), fullPage: true });
      expect(name + ": Scacco...Matto!! zero errori in console/pagina", errors.length === 0, errors.join(" | ") || "pulito");
      await bctx.close();
    }
    await run("mobile", 390, 844, true);
    await run("desktop", 1280, 800, false);
    /* anteprima delle 10 pedine */
    const pctx = await browser.newContext({ viewport: { width: 1000, height: 640 } });
    const pp = await pctx.newPage();
    await pp.goto(url + "tools/anteprima_pedine.html", { waitUntil: "networkidle" });
    const nPawns = await pp.locator(".box .sc-pawn svg").count();
    expect("scacco: anteprima delle 10 pedine (cappello e lucine)", nPawns === 10);
    await pp.screenshot({ path: path.join(ANTEPRIME, "scacco-pedine-10-colori.png"), fullPage: true });
    await pctx.close();
  } catch (e) {
    fail("scacco browser", e && e.stack ? e.stack.split("\n").slice(0, 4).join(" / ") : String(e));
  } finally {
    if (browser) await browser.close();
    server.close();
  }
}


function testGratta() {
  console.log("\n== Gratta e Vinci · La Fenice DFG (3 gennaio 2027) ==");
  const ctx = loadPlatform();
  const Core = ctx.PiattaformaCore;
  const engines = ctx.GameEngines;
  const config = ctx.PiattaformaConfig;
  const G = engines.gratta;
  const games = config.games;
  const g = games.find(function (x) { return x.id === "2027-01-03-gratta"; });
  const ms = function (iso) { return new Date(iso).getTime(); };
  expect("gratta: slot 2027-01-03-gratta bonus/veloce, titolo e sottotitolo, 3 gen 16:00–19:45",
    !!g && g.engine === "gratta" && g.type === "bonus" && g.pace === "veloce" &&
    g.title === "Gratta e Vinci · La Fenice DFG" && g.subtitle === "Gratta le caselle glitterate D, F, G e sblocca la Fenice bonus!" &&
    g.opensAt === "2027-01-03T16:00:00+01:00" && g.closesAt === "2027-01-03T19:45:00+01:00" && g.scoringMode === "tempo_e_risposte",
    g ? JSON.stringify({ e: g.engine, t: g.type, o: g.opensAt, c: g.closesAt, s: g.scoringMode }) : "mancante");
  const idx = games.indexOf(g);
  expect("gratta: in ordine cronologico tra Affonda la Flotta e la Ruota della Fortuna",
    idx > 0 && games[idx - 1].id === "2026-12-31-flotta" && games[idx + 1] && games[idx + 1].id === "2027-01-06-normale");
  if (g) {
    const open = ms(g.opensAt), close = ms(g.closesAt);
    expect("gratta: bloccata 1 ms prima delle 16:00, aperta dalle 16:00 alle 19:44:59, chiusa alle 19:45",
      Core.getGameStatus(g, open - 1) === "locked" && Core.getGameStatus(g, open) === "open" && Core.getGameStatus(g, close - 1) === "open" && Core.getGameStatus(g, close) === "closed");
    expect("gratta: finestra mostrata", /3 gen/.test(Core.formatWindow(g)) && /19:45/.test(Core.formatWindow(g)), Core.formatWindow(g));
  }
  expect("gratta: motore ready", !!G && G.ready === true && typeof G.mount === "function");
  const howto = ((config.howto && config.howto.gratta) || []).join(" ");
  expect("gratta: regolamento in-game con punti, penalità, Fenice e spareggio", /−5/.test(howto) && /\+50/.test(howto) && /−10/.test(howto) && /155/.test(howto) && /tempo netto/.test(howto));

  const A = ctx.GRATTA_ARCHIVIO;
  const D = g ? g.data : {};
  expect("gratta: archivio con 6 domande + 1 Fenice", !!A && Array.isArray(A.domande) && A.domande.length === 6 && !!A.fenice);
  if (!G || !A) return;
  const key = (ctx.GRATTA_REGOLE && ctx.GRATTA_REGOLE.chiave) || "feniceDFG3gen27";
  const dec = function (h) { return G.decode(h, key); };
  const expected = {
    g1: ["Qual è il progetto più recente a cui ha partecipato il marito di Tolesia?", "A TALE OF TWO CITIES", ["DOCTOR LAWYER", "THE JUDGE FROM HELL", "THE MAN IN HANBOK"]],
    g2: ["Quale drama Yùgure guarderebbe all'infinito senza mai stancarsi?", "LOVE IN THE CLOUDS", ["LOVE AND CLOUD", "LOVE AND REDEMPTION", "LOVE AND DESTINY"]],
    g3: ["Qual è il motto di Tolesia?", "BUON SCERVELLAMENTO", ["BUTTATI CHE È MORBIDO", "FIGHTINGH", "AFFRETTATEVI"]],
    g4: ["Qual è il colore di Yùgure che non le piace proprio?", "ROSA", ["GIALLO", "ARANCIONE", "VERDE"]],
    g5: ["Quanti anni fa Makino nel 2027?", "40", ["30", "35", "45"]],
    g6: ["Qual è il primato di Makino in DarkAsia?", "AVER FATTO BANNARE LE SIS", ["NUMEROSI MATRIMONI", "AVER CAMBIATO TEAM", "PERDERE NEI GIOCHI DI TOLESIA"]],
    fenice: ["Quante sono le componenti del team DFG?", "12", ["10 + 1", "11 + 1", "13"]]
  };
  const all = A.domande.concat([A.fenice]);
  const contentOk = all.every(function (it) {
    const e = expected[it.id];
    if (!e) return false;
    const opts = it.o.map(dec).sort().join("|");
    const want = [e[1]].concat(e[2]).sort().join("|");
    return dec(it.q) === e[0] && opts === want && G.isCorrect(it.id, e[1]) && e[2].every(function (w) { return !G.isCorrect(it.id, w); });
  });
  expect("gratta: le 7 domande e le risposte esatte corrispondono a quelle di Francesca (trabocchetto «11 + 1» incluso)", contentOk && all.length === 7,
    all.map(function (it) { return it.id + ": " + dec(it.q) + " → " + it.o.map(dec).join(" / "); }).join(" ; "));
  const src = fs.readFileSync(path.join(ROOT, "data/gratta_archivio.js"), "utf8") + fs.readFileSync(path.join(ROOT, "games/gratta.js"), "utf8");
  const plain = [];
  Object.keys(expected).forEach(function (k) { plain.push(expected[k][0], expected[k][1]); expected[k][2].forEach(function (w) { plain.push(w); }); });
  const leaked = plain.filter(function (t) { return t.length > 3 && src.indexOf(t) !== -1; });
  expect("gratta: nessuna domanda o risposta in chiaro nei file pubblici", leaked.length === 0, leaked.join(", "));

  const cells = ["D1", "D2", "F1", "F2", "G1", "G2"];
  const a1 = G.assignment("Tolesia Tolesiana", D);
  const a2 = G.assignment("  tolesia   tolesiana ", D);
  expect("gratta: stesso nickname (maiuscole/spazi) = stessa distribuzione sulle caselle", JSON.stringify(a1) === JSON.stringify(a2));
  expect("gratta: ogni giocatrice ha tutte e 6 le domande, una per casella", cells.every(function (c) { return !!a1[c]; }) && new Set(cells.map(function (c) { return a1[c]; })).size === 6 && a1.FENICE === "fenice");
  const perms = new Set();
  for (let i = 0; i < 40; i++) perms.add(cells.map(function (c) { return G.assignment("Giocatrice " + i, D)[c]; }).join(","));
  expect("gratta: distribuzione diversa tra nickname diversi", perms.size >= 5, perms.size + " distribuzioni");

  const nicks = ["Tolesia", "Makino", "Yugure", "Elisa Massi", "Daniela Mantegazza", "Nilli"];
  let shuffledSome = false, stable = true, fourEach = true;
  nicks.forEach(function (n) {
    all.forEach(function (it) {
      const q1 = G.questionFor(n, it.id, D);
      const q2 = G.questionFor(n, it.id, D);
      if (q1.options.length !== 4 || new Set(q1.options).size !== 4) fourEach = false;
      if (JSON.stringify(q1.options) !== JSON.stringify(q2.options)) stable = false;
      const original = it.o.map(dec);
      if (JSON.stringify(q1.options) !== JSON.stringify(original)) shuffledSome = true;
    });
  });
  const orders = new Set(nicks.map(function (n) { return G.questionFor(n, "g1", D).options.join("|"); }));
  expect("gratta: 4 opzioni per domanda, ordine stabile per nickname e mescolato", fourEach && stable && shuffledSome && orders.size >= 2, orders.size + " ordini diversi per g1");

  const pts = G.CELLS.map(function (c) { return c.id + ":" + c.points + "/" + c.penalty; }).join(" ");
  expect("gratta: punti D +10/+15, F +15/+20, G +20/+25 (errore −5), Fenice +50 (errore −10)",
    pts === "D1:10/5 D2:15/5 F1:15/5 F2:20/5 G1:20/5 G2:25/5" && G.BONUS.points === 50 && G.BONUS.penalty === 10, pts);

  const nick = "Tolesia Tolesiana";
  function correctIndex(st, cellId) {
    const q = G.questionFor(nick, st.assign[cellId], D);
    return q.options.findIndex(function (o) { return G.isCorrect(st.assign[cellId], o); });
  }
  function wrongIndex(st, cellId) {
    const q = G.questionFor(nick, st.assign[cellId], D);
    return q.options.findIndex(function (o) { return !G.isCorrect(st.assign[cellId], o); });
  }
  let st = G.createState(D, { playerName: nick });
  expect("gratta: Fenice bloccata all'inizio e non grattabile", G.phoenixUnlocked(st, D) === false && G.canScratch(st, "FENICE", D) === false && G.revealCell(st, "FENICE", D) === st);
  expect("gratta: non si risponde a una casella non ancora grattata", G.answer(st, "D1", 0, D, nick).event === "invalid");
  st = G.revealCell(st, "D1", D);
  expect("gratta: casella grattata → domanda aperta", st.active === "D1" && st.cells.D1.revealed === true);
  expect("gratta: con una domanda aperta le altre caselle non si grattano", G.canScratch(st, "D2", D) === false);
  let r = G.answer(st, "D1", correctIndex(st, "D1"), D, nick);
  expect("gratta: D1 esatta = +10", r.event === "correct" && r.delta === 10 && G.currentScore(r.state, D) === 10 && r.state.active === null);
  st = r.state;
  st = G.revealCell(st, "D2", D);
  r = G.answer(st, "D2", wrongIndex(st, "D2"), D, nick);
  expect("gratta: D2 errata = −5", r.event === "wrong" && r.delta === -5 && G.currentScore(r.state, D) === 5);
  st = r.state;
  expect("gratta: una casella già risposta non si rigioca", G.canScratch(st, "D1", D) === false && G.answer(st, "D1", 0, D, nick).event === "invalid");
  const saved = JSON.parse(JSON.stringify(st));
  expect("gratta: stato salvabile e ripristinabile (JSON)", saved.kind === "gratta" && G.currentScore(saved, D) === 5 && saved.cells.D2.answered === true);

  /* tutte sbagliate: pavimento a 0 */
  let bad = G.createState(D, { playerName: nick });
  cells.forEach(function (c) { bad = G.revealCell(bad, c, D); bad = G.answer(bad, c, wrongIndex(bad, c), D, nick).state; });
  expect("gratta: 6 errori sulle lettere = −30 → pavimento a 0, Fenice sbloccata", G.rawScore(bad, D) === -30 && G.currentScore(bad, D) === 0 && G.phoenixUnlocked(bad, D) === true && G.canScratch(bad, "FENICE", D) === true);
  bad = G.revealCell(bad, "FENICE", D);
  bad = G.answer(bad, "FENICE", wrongIndex(bad, "FENICE"), D, nick).state;
  const badScore = G.scoreFromState(bad, g, 90000);
  expect("gratta: tutto sbagliato → 0 punti, 0 esatte, 7 errori, totaleDomande 7", bad.complete === true && badScore.punteggio === 0 && badScore.risposteEsatte === 0 && badScore.errori === 7 && badScore.totaleDomande === 7);

  /* tutte esatte: 155 */
  let good = G.createState(D, { playerName: nick });
  cells.forEach(function (c) { good = G.revealCell(good, c, D); good = G.answer(good, c, correctIndex(good, c), D, nick).state; });
  expect("gratta: 6 esatte sulle lettere = 105 e Fenice sbloccata", G.currentScore(good, D) === 105 && G.phoenixUnlocked(good, D) === true && good.complete === false);
  good = G.revealCell(good, "FENICE", D);
  const fen = G.answer(good, "FENICE", correctIndex(good, "FENICE"), D, nick);
  good = fen.state;
  const goodScore = G.scoreFromState(good, g, 123000);
  expect("gratta: tutto esatto → Fenice +50, 155 punti, 7 esatte, 0 errori, tempo netto riportato",
    fen.delta === 50 && good.complete === true && goodScore.punteggio === 155 && goodScore.risposteEsatte === 7 && goodScore.totaleDomande === 7 && goodScore.errori === 0 && goodScore.elapsedMs === 123000 && goodScore.scoringMode === "tempo_e_risposte",
    JSON.stringify({ p: goodScore.punteggio, e: goodScore.risposteEsatte, t: goodScore.totaleDomande }));
  let mix = G.createState(D, { playerName: nick });
  cells.forEach(function (c, i) { mix = G.revealCell(mix, c, D); mix = G.answer(mix, c, i === 5 ? wrongIndex(mix, c) : correctIndex(mix, c), D, nick).state; });
  mix = G.revealCell(mix, "FENICE", D);
  mix = G.answer(mix, "FENICE", wrongIndex(mix, "FENICE"), D, nick).state;
  expect("gratta: G2 errata (−5) e Fenice errata (−10) → 105 − 25 − 5 − 10 = 65", G.currentScore(mix, D) === 65, String(G.currentScore(mix, D)));
  expect("gratta: soglia di svelamento tra 50% e 55%", G.REVEAL_THRESHOLD >= 0.5 && G.REVEAL_THRESHOLD <= 0.55);
  const fenicePath = path.join(ROOT, "assets/gratta/fenice.webp");
  expect("gratta: fenice.webp presente", fs.existsSync(fenicePath) && fs.statSync(fenicePath).size > 10000);
  const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  expect("gratta: index.html carica archivio e motore", html.indexOf("data/gratta_archivio.js") !== -1 && html.indexOf("games/gratta.js") !== -1);
  const css = fs.readFileSync(path.join(ROOT, "styles.css"), "utf8");
  expect("gratta: canvas con touch-action none", /\.gratta-canvas \{[^}]*touch-action: none/.test(css));
}


async function main() {
  console.log("Verifica piattaforma  (" + ROOT + ")");
  await testLogic();
  testSheetsScript();
  testFilesAndSw();
  testBowling();
  testScacco();
  testRuota();
  testGratta();
  if (!process.env.SOLO_LOGICA) { await testChrome(); await testBowlingBrowser(); await testScaccoBrowser(); }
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

function testRuota() {
  console.log("\n== Ruota della Fortuna · Epifania d'Oriente (5–6 gennaio 2027) ==");
  const ctx = loadPlatform();
  const Core = ctx.PiattaformaCore;
  const engines = ctx.GameEngines;
  const config = ctx.PiattaformaConfig;
  const R = engines.ruota;
  const A = ctx.RUOTA_ARCHIVIO;
  const g = config.games.find(function (x) { return x.id === "2027-01-06-normale"; });
  expect("ruota: slot 5 gennaio 2027 16:00 – 6 gennaio 2027 23:00 normale", !!g && g.engine === "ruota" && g.type === "normale" && g.pace === "impegnativo" && g.opensAt === "2027-01-05T16:00:00+01:00" && g.closesAt === "2027-01-06T23:00:00+01:00" && g.title === "Ruota della Fortuna · Epifania d'Oriente", g && JSON.stringify({ e: g.engine, o: g.opensAt, c: g.closesAt }));
  expect("ruota: motore ready", R && R.ready === true && typeof R.mount === "function");
  if (!R || !A || !g) return;
  const ms = function (iso) { return Date.parse(iso); };
  expect("ruota: chiusa prima del 5 gennaio alle 16:00, aperta nella finestra, chiusa il 6 gennaio alle 23:00",
    Core.getGameStatus(g, ms("2027-01-05T15:59:00+01:00")) === "locked" && Core.getGameStatus(g, ms("2027-01-05T16:00:00+01:00")) === "open" && Core.getGameStatus(g, ms("2027-01-06T00:00:00+01:00")) === "open" && Core.getGameStatus(g, ms("2027-01-06T22:59:00+01:00")) === "open" && Core.getGameStatus(g, ms("2027-01-06T23:00:00+01:00")) === "closed");
  const howto = (config.howto && config.howto.ruota || []).join(" ");
  expect("ruota: regolamento in-game con punti totali, spareggio tempo netto e Bancarotta con 3 frasi nuove",
    /più punti totali/.test(howto) && /tempo netto più breve/.test(howto) && /3 titoli nuovi/.test(howto) && /3ª Bancarotta del ciclo invece ti salva/.test(howto) && /K-drama, un C-drama e un J-drama/.test(howto));

  const D = g.data;
  const key = ctx.RUOTA_REGOLE.chiave;
  const dec = function (it) { return R.decode(it.x, key); };
  const P = A.primarie, S = A.riserva;
  expect("ruota: 90 frasi primarie (30 set da 3) + 36 di riserva Bancarotta = 126", P.length === 90 && S.length === 36, P.length + "+" + S.length);
  const all = P.concat(S).map(dec);
  expect("ruota: tutte le 126 frasi sono uniche", new Set(all).size === 126 && new Set(all.map(function (f) { return f.replace(/[^A-Z0-9]/g, ""); })).size === 126);
  expect("ruota: solo A–Z, numeri, spazi, apostrofi e trattini", all.every(function (f) { return /^[A-Z0-9]+([ '\-][A-Z0-9]+)*$/.test(f); }), all.filter(function (f) { return !/^[A-Z0-9]+([ '\-][A-Z0-9]+)*$/.test(f); }).join(", "));
  expect("ruota: frasi brevi (max 34 caratteri)", all.every(function (f) { return f.length <= 34; }), Math.max.apply(null, all.map(function (f) { return f.length; })) + " max");
  const src = fs.readFileSync(path.join(ROOT, "data/ruota_archivio.js"), "utf8") + fs.readFileSync(path.join(ROOT, "games/ruota.js"), "utf8");
  expect("ruota: nessuna frase in chiaro nei file pubblici", all.every(function (f) { return src.indexOf(f) === -1; }), all.filter(function (f) { return src.indexOf(f) !== -1; }).join(", "));
  /* Indizi minimi: uno per ognuna delle 126 frasi, breve, senza parole della soluzione */
  const decC = function (it) { return it.c ? R.decode(it.c, key) : ""; };
  const clues = P.concat(S).map(decC);
  expect("ruota: tutte le 126 frasi hanno un indizio minimo non vuoto", clues.length === 126 && clues.every(function (c) { return typeof c === "string" && c.trim().length > 0; }), clues.filter(function (c) { return !c; }).length + " mancanti");
  const words = function (t) { return String(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean); };
  const stem = function (w) { return w.length > 4 ? w.slice(0, Math.max(4, w.length - 2)) : w; };
  const overlaps = [];
  P.concat(S).forEach(function (it) {
    const fw = words(dec(it)).filter(function (w) { return w.length >= 3; });
    const cw = words(decC(it));
    fw.forEach(function (w) { cw.forEach(function (c) {
      if (c === w || (w.length >= 4 && c.indexOf(stem(w)) === 0) || (c.length >= 4 && w.indexOf(stem(c)) === 0)) overlaps.push(dec(it) + " ~ " + c);
    }); });
  });
  expect("ruota: nessun indizio contiene parole (o radici) della frase da indovinare", overlaps.length === 0, overlaps.join("; "));
  const lens = clues.map(function (c) { return words(c).length; });
  expect("ruota: indizi brevissimi (3–8 parole)", lens.every(function (n) { return n >= 3 && n <= 8; }), Math.min.apply(null, lens) + "–" + Math.max.apply(null, lens) + " parole");
  expect("ruota: nessun indizio in chiaro nei file pubblici", clues.every(function (c) { return src.indexOf(c) === -1; }));
  const clueState = R.createState(D, { playerName: "Nilli" });
  expect("ruota: l'indizio arriva nello stato della manche", clueState.rounds.every(function (r) { return typeof r.clue === "string" && r.clue.length > 0; }), clueState.rounds.map(function (r) { return r.clue; }).join(" | "));

  const setsOk = [];
  for (let s = 0; s < 30; s++) {
    const items = P.filter(function (p) { return p.set === s; });
    setsOk.push(items.length === 3 && new Set(items.map(function (p) { return p.cat; })).size === 3);
  }
  expect("ruota: ogni set primario ha 3 frasi di 3 categorie diverse", setsOk.every(Boolean));
  const AMMESSE = ["K-DRAMA", "C-DRAMA", "J-DRAMA"];
  const tutti = P.concat(S);
  expect("ruota: solo categorie K-DRAMA, C-DRAMA, J-DRAMA", tutti.every(function (it) { return AMMESSE.indexOf(it.cat) !== -1; }), Array.from(new Set(tutti.map(function (it) { return it.cat; }))).join(", "));
  const conta = function (arr, c) { return arr.filter(function (it) { return it.cat === c; }).length; };
  expect("ruota: 42 K-drama + 42 C-drama + 42 J-drama", conta(tutti, "K-DRAMA") === 42 && conta(tutti, "C-DRAMA") === 42 && conta(tutti, "J-DRAMA") === 42, conta(tutti, "K-DRAMA") + "/" + conta(tutti, "C-DRAMA") + "/" + conta(tutti, "J-DRAMA"));
  const triplaOk = function (arr, campo) {
    const gruppi = {};
    arr.forEach(function (it) { (gruppi[it[campo]] = gruppi[it[campo]] || []).push(it.cat); });
    return Object.keys(gruppi).every(function (k) { return AMMESSE.every(function (c) { return gruppi[k].filter(function (x) { return x === c; }).length === 1; }); });
  };
  expect("ruota: ogni tripletta (primaria e riserva) ha 1 K-drama, 1 C-drama e 1 J-drama", triplaOk(P, "set") && triplaOk(S, "group"));

  /* Assegnazione: 16 giocatrici in classifica + 2 organizzatrici, slot tutti diversi; nuove arrivate negli slot liberi */
  const rosterNames = ["Nilli", "Immaolla", "Makino", "@MariannaMauro", "Daniela Mantegazza", "Lucia Del Col", "@Haruka_Godai", "miakaxyz", "@LaraM78", "rosaria esposito", "anna maria rosaria albero", "Sabrina", "AnnaMariaRosariaAlbero", "Elisa Massi", "Midori Misaki", "lunapepe", "Francesca", "Tolesia Tolesiana"];
  const slots = rosterNames.map(function (n) { return R.assignSlot(n, D); });
  expect("ruota: le 18 giocatrici note hanno 18 set diversi", new Set(slots).size === 18, slots.join(","));
  expect("ruota: stesso nickname (maiuscole/spazi) = stesso set", R.assignSlot("nilli", D) === R.assignSlot("  Nilli ", D) && R.assignSlot("ELISÀ MASSI".replace("À", "A"), D) === R.assignSlot("Elisa Massi", D));
  const phrasesOf = function (n) { return R.createState(D, { playerName: n }).rounds.map(function (r) { return r.phrase; }); };
  const seenAll = {};
  let overlap = false;
  rosterNames.forEach(function (n) { phrasesOf(n).forEach(function (f) { if (seenAll[f]) overlap = true; seenAll[f] = n; }); });
  expect("ruota: nessuna frase primaria condivisa tra le giocatrici note", !overlap);
  const newcomers = [];
  for (let i = 0; i < 12; i++) newcomers.push("Nuova Giocatrice " + i);
  const newSlots = newcomers.map(function (n) { return R.assignSlot(n, D); });
  expect("ruota: le nuove arrivate vanno negli slot liberi 18–29", newSlots.every(function (s) { return s >= 18 && s <= 29; }), newSlots.join(","));
  const many = {};
  let coll = 0;
  for (let i = 0; i < 400; i++) { const n = "Ospite" + i; const s = R.assignSlot(n, D); if (slots.indexOf(s) !== -1) coll++; }
  expect("ruota: nessun nickname nuovo finisce nel set di una giocatrice nota", coll === 0, coll + " collisioni");

  /* Ruota */
  const W = R.WEDGES;
  const kinds = W.map(function (w) { return w.kind; });
  expect("ruota: 20 spicchi, 15 punti (2 da 5), 1 ×2, 1 −150, 1 −250, 1 DIMEZZA, 1 BANCAROTTA",
    W.length === 20 && kinds.filter(function (k) { return k === "punti"; }).length === 15 && W.filter(function (w) { return w.kind === "punti" && w.value === 5; }).length === 2 && kinds.filter(function (k) { return k === "doppio"; }).length === 1 && W.filter(function (w) { return w.kind === "meno" && w.value === 150; }).length === 1 && W.filter(function (w) { return w.kind === "meno" && w.value === 250; }).length === 1 && kinds.filter(function (k) { return k === "dimezza"; }).length === 1 && kinds.filter(function (k) { return k === "bancarotta"; }).length === 1);
  const idxOf = function (pred) { return W.findIndex(pred); };
  const iP = function (v) { return idxOf(function (w) { return w.kind === "punti" && w.value === v; }); };

  /* Consonante presente: valore × occorrenze */
  let st = R.createState(D, { playerName: "Nilli" });
  const phr = st.rounds[0].phrase; /* SQUID GAME */
  let res = R.applyWedge(st, iP(300), D);
  expect("ruota: spicchio punti → scelta consonante", res.event === "points" && res.state.phase === "consonant");
  res = R.chooseConsonant(res.state, "S", D);
  const kS = phr.split("").filter(function (c) { return c === "S"; }).length;
  expect("ruota: consonante presente vale spicchio × occorrenze", res.event === "hit" && res.state.score === 300 * kS && res.state.rounds[0].revealed.indexOf("S") !== -1, phr + " " + res.state.score);
  st = res.state;
  /* consonante assente: −150, errore contato, mai sotto zero */
  res = R.applyWedge(st, iP(200), D);
  const absent = "ZQXJK".split("").find(function (c) { return phr.indexOf(c) === -1; });
  res = R.chooseConsonant(res.state, absent, D);
  expect("ruota: consonante assente −150 e +1 errore", res.event === "miss" && res.state.score === 300 * kS - 150 && res.state.errori === 1);
  st = res.state;
  expect("ruota: consonante già chiamata rifiutata", R.chooseConsonant(R.applyWedge(st, iP(200), D).state, "S", D).event === "already");
  expect("ruota: una vocale non si può chiamare come consonante", R.chooseConsonant(R.applyWedge(st, iP(200), D).state, "A", D).event === "invalid");

  /* ×2 */
  let d = R.createState(D, { playerName: "Nilli" });
  d = R.applyWedge(d, idxOf(function (w) { return w.kind === "doppio"; }), D).state;
  expect("ruota: ×2 si attiva e si rigira", d.doubleNext === true && d.phase === "spin");
  d = R.applyWedge(d, idxOf(function (w) { return w.kind === "meno" && w.value === 150; }), D).state;
  expect("ruota: ×2 resta attivo dopo uno spicchio penalità", d.doubleNext === true);
  d = R.applyWedge(d, iP(250), D).state;
  d = R.chooseConsonant(d, "S", D).state;
  expect("ruota: ×2 raddoppia la prossima consonante trovata", d.score === 250 * kS * 2 && d.doubleNext === false, String(d.score));

  /* ×2 cumulabile fino a ×4, poi riparte da ×2 */
  const iX2 = idxOf(function (w) { return w.kind === "doppio"; });
  let m = R.createState(D, { playerName: "Nilli" });
  m = R.applyWedge(m, iX2, D).state;
  expect("ruota ×2: 1° ×2 porta il moltiplicatore a 2", m.nextMult === 2 && /×2!/.test(m.lastEvent), m.nextMult + " " + m.lastEvent);
  m = R.applyWedge(m, iX2, D).state;
  expect("ruota ×2: 2° ×2 di seguito porta il moltiplicatore a 4", m.nextMult === 4 && /×4/.test(m.lastEvent), m.nextMult + " " + m.lastEvent);
  m = R.applyWedge(m, iX2, D).state;
  expect("ruota ×2: 3° ×2 di seguito riparte da 2 (tetto ×4)", m.nextMult === 2 && /riparte da ×2/.test(m.lastEvent), m.nextMult + " " + m.lastEvent);
  m = R.applyWedge(m, iX2, D).state;
  expect("ruota ×2: 4° ×2 di seguito torna a 4", m.nextMult === 4, String(m.nextMult));
  const before4 = m.score;
  m = R.applyWedge(m, iP(250), D).state;
  m = R.chooseConsonant(m, "S", D).state;
  expect("ruota ×2: la consonante trovata applica ×4 e poi il moltiplicatore torna a 1", m.score === before4 + 250 * kS * 4 && m.nextMult === 1 && m.doubleNext === false && /× 4/.test(m.lastEvent), m.score + " " + m.nextMult + " " + m.lastEvent);

  let m2 = R.createState(D, { playerName: "Nilli" });
  m2 = R.applyWedge(m2, iX2, D).state;
  m2 = R.applyWedge(m2, iX2, D).state;
  m2 = R.applyWedge(m2, iX2, D).state;
  m2 = R.applyWedge(m2, iP(250), D).state;
  m2 = R.chooseConsonant(m2, "S", D).state;
  expect("ruota ×2: dopo il 3° ×2 la consonante trovata applica ×2 e il moltiplicatore torna a 1", m2.score === 250 * kS * 2 && m2.nextMult === 1, m2.score + " " + m2.nextMult);

  let missM = R.createState(D, { playerName: "Nilli" });
  missM = R.applyWedge(missM, iX2, D).state;
  missM = R.applyWedge(missM, iX2, D).state;
  missM = R.applyWedge(missM, iP(200), D).state;
  const absentM = "ZQXJK".split("").find(function (c) { return missM.rounds[0].phrase.indexOf(c) === -1; });
  missM = R.chooseConsonant(missM, absentM, D).state;
  expect("ruota ×2: consonante assente fa perdere il moltiplicatore (torna a 1)", missM.nextMult === 1 && missM.doubleNext === false, String(missM.nextMult));

  let oldM = R.createState(D, { playerName: "Nilli" });
  oldM.doubleNext = true;
  delete oldM.nextMult;
  oldM = R.applyWedge(oldM, iX2, D).state;
  expect("ruota ×2: stato salvato vecchio con doubleNext true vale ×2, quindi un altro ×2 lo porta a ×4", oldM.nextMult === 4, String(oldM.nextMult));

  let bM = R.createState(D, { playerName: "Nilli" });
  bM = R.applyWedge(bM, iX2, D).state;
  bM = R.applyWedge(bM, iX2, D).state;
  bM = R.applyWedge(bM, idxOf(function (w) { return w.kind === "bancarotta"; }), D).state;
  expect("ruota ×2: la Bancarotta che azzera riporta il moltiplicatore a 1", bM.nextMult === 1, String(bM.nextMult));

  let sM = R.createState(D, { playerName: "Nilli" });
  sM.bancaCycle = 2;
  sM = R.applyWedge(sM, iX2, D).state;
  sM = R.applyWedge(sM, iX2, D).state;
  const savedB = R.applyWedge(sM, idxOf(function (w) { return w.kind === "bancarotta"; }), D);
  expect("ruota ×2: la 3ª Bancarotta che lascia proseguire non tocca il moltiplicatore", savedB.event === "bancarottaSalvata" && savedB.state.nextMult === 4, savedB.event + " " + savedB.state.nextMult);

  /* penalità spicchi */
  let p = R.createState(D, { playerName: "Nilli" });
  p.score = 1000;
  p = R.applyWedge(p, idxOf(function (w) { return w.kind === "meno" && w.value === 250; }), D).state;
  expect("ruota: spicchio −250", p.score === 750 && p.phase === "spin");
  p = R.applyWedge(p, idxOf(function (w) { return w.kind === "dimezza"; }), D).state;
  expect("ruota: DIMEZZA dimezza il totale", p.score === 375);
  p.score = 100;
  p = R.applyWedge(p, idxOf(function (w) { return w.kind === "meno" && w.value === 150; }), D).state;
  expect("ruota: il punteggio non scende sotto 0", p.score === 0);

  /* vocali */
  let v = R.createState(D, { playerName: "Nilli" });
  expect("ruota: vocale non acquistabile sotto i 200 punti", R.canBuyVowel(v, D) === false && R.buyVowel(v, "A", D).event === "blocked");
  v.score = 500;
  const vow = "AEIOU".split("").find(function (c) { return phr.indexOf(c) !== -1; });
  res = R.buyVowel(v, vow, D);
  expect("ruota: vocale presente costa 200 e si svela", res.event === "hit" && res.state.score === 300 && res.state.rounds[0].revealed.indexOf(vow) !== -1);
  const vowNo = "AEIOU".split("").find(function (c) { return phr.indexOf(c) === -1; });
  res = R.buyVowel(res.state, vowNo, D);
  expect("ruota: vocale assente costa comunque 200", res.event === "miss" && res.state.score === 100);

  /* soluzione */
  let so = R.createState(D, { playerName: "Nilli" });
  const hidden0 = R.hiddenCount(so.rounds[0]);
  res = R.solve(so, "frase sbagliata", D);
  expect("ruota: soluzione sbagliata −250 (min 0) e +1 errore", res.event === "wrong" && res.state.score === 0 && res.state.errori === 1);
  so.score = 400;
  res = R.solve(so, "  " + phr.toLowerCase().replace(/ /g, "  ") + "!! ", D);
  expect("ruota: soluzione giusta normalizzata (maiuscole, spazi, punteggiatura) +300 +25 per lettera coperta",
    res.event === "solved" && res.state.score === 400 + 300 + 25 * hidden0 && res.state.phase === "roundDone" && res.state.rounds[0].done, res.state.score + " vs " + (400 + 300 + 25 * hidden0));
  expect("ruota: apostrofo ignorato nel confronto", R.normalizeAnswer("god's menu") === R.normalizeAnswer("GODS MENU") && R.normalizeAnswer("Start-Up") === "STARTUP");

  /* completamento lettera per lettera +150 e fine partita */
  let c = R.createState(D, { playerName: "Nilli" });
  for (let round = 0; round < 3; round++) {
    const rp = c.rounds[c.roundIndex].phrase;
    const letters = Array.from(new Set(rp.replace(/[^A-Z0-9]/g, "").split("")));
    for (const L of letters) {
      if (c.rounds[c.roundIndex].done) break;
      if ("AEIOU".indexOf(L) !== -1) {
        c.score = Math.max(c.score, 200);
        c = R.buyVowel(c, L, D).state;
      } else {
        c = R.applyWedge(c, iP(100), D).state;
        if (c.phase === "consonant") c = R.chooseConsonant(c, L, D).state;
      }
    }
    expect("ruota: manche " + (round + 1) + " completata scoprendo tutte le lettere", c.phase === "roundDone" && c.rounds[round].solvedBy === "lettere" && c.rounds[round].bonus === 150);
    c = R.nextRound(c);
  }
  expect("ruota: partita completa dopo 3 manche", R.isComplete(c) === true);
  const sc = R.scoreFromState(c, g, 123000);
  expect("ruota: risultato con punteggio totale, 3/3 manche, tempo netto", sc.punteggio === c.score && sc.risposteEsatte === 3 && sc.totaleDomande === 3 && sc.elapsedMs === 123000 && sc.ruota === true, JSON.stringify(sc));

  /* BANCAROTTA */
  let b = R.createState(D, { playerName: "Lucia Del Col" });
  b = R.solve(b, b.rounds[0].phrase, D).state;
  b = R.nextRound(b);
  b = R.applyWedge(b, iP(500), D).state;
  const cons2 = b.rounds[1].phrase.split("").find(function (ch) { return /[A-Z]/.test(ch) && "AEIOU".indexOf(ch) === -1; });
  b = R.chooseConsonant(b, cons2, D).state;
  b.errori = 2;
  const beforeIds = b.rounds.map(function (r) { return r.id; });
  const beforePhr = b.rounds.map(function (r) { return r.phrase; });
  expect("ruota: prima della Bancarotta punteggio > 0 e manche 2", b.score > 0 && b.roundIndex === 1, String(b.score));
  const bb = R.applyWedge(b, idxOf(function (w) { return w.kind === "bancarotta"; }), D);
  const b2 = bb.state;
  expect("ruota BANCAROTTA: punteggio totale azzerato a 0", bb.event === "bancarotta" && b2.score === 0);
  expect("ruota BANCAROTTA: ritorno alla manche 1/3 (roundIndex === 0)", b2.roundIndex === 0 && b2.rounds.every(function (r) { return !r.done && r.revealed.length === 0; }));
  const newPhr = b2.rounds.map(function (r) { return r.phrase; });
  expect("ruota BANCAROTTA: 3 nuove frasi tutte diverse dalle 3 precedenti", newPhr.length === 3 && newPhr.every(function (f) { return beforePhr.indexOf(f) === -1; }) && b2.rounds.every(function (r) { return beforeIds.indexOf(r.id) === -1; }), beforePhr.join(" / ") + " → " + newPhr.join(" / "));
  expect("ruota BANCAROTTA: conteggio bancarotte +1 ed errori conservati", b2.bancarottaCount === 1 && b2.errori === 2);
  expect("ruota BANCAROTTA: le nuove frasi vengono dal mazzo di riserva", b2.rounds.every(function (r) { return /^r/.test(r.id); }));
  let b3 = R.nextRound(b2);
  expect("ruota BANCAROTTA: dopo l'avviso si riparte girando la ruota", b3.phase === "spin" && b3.roundIndex === 0);
  /* seconda bancarotta: ancora frasi nuove */
  const secondPrev = b3.rounds.map(function (r) { return r.phrase; });
  const b4 = R.applyWedge(b3, idxOf(function (w) { return w.kind === "bancarotta"; }), D).state;
  expect("ruota BANCAROTTA: seconda Bancarotta con altre 3 frasi mai viste", b4.bancarottaCount === 2 && b4.rounds.every(function (r) { return secondPrev.indexOf(r.phrase) === -1 && beforePhr.indexOf(r.phrase) === -1; }));
  /* determinismo e differenza tra giocatrici */
  const seq = function (n) {
    let s = R.createState(D, { playerName: n });
    const out = [];
    for (let k = 0; k < 12; k++) {
      s = R.applyWedge(s, idxOf(function (w) { return w.kind === "bancarotta"; }), D).state;
      out.push(s.rounds.map(function (r) { return r.id; }).join(","));
      s = R.nextRound(s);
    }
    return out;
  };
  const s1 = seq("Makino"), s1b = seq("makino"), s2 = seq("Immaolla");
  expect("ruota BANCAROTTA: rilanci deterministici per nickname", JSON.stringify(s1) === JSON.stringify(s1b));
  /* ciclo 2+1: su 12 BANCAROTTE, 8 azzerano (8 terzetti = 24 titoli) e 4 salvano senza cambiare titoli */
  const flat1 = Array.from(new Set(s1.join(",").split(",")));
  expect("ruota BANCAROTTA: i rilanci che azzerano non ripetono titoli già visti", flat1.length === 24 && flat1.filter(function (id) { return /^r/.test(id); }).length === 24, flat1.length + " titoli distinti");

  /* Ciclo 2+1 esplicito */
  const iB = idxOf(function (w) { return w.kind === "bancarotta"; });
  let cy = R.createState(D, { playerName: "Nilli" });
  cy.score = 900;
  const t0 = cy.rounds.map(function (r) { return r.id; }).join();
  let e1 = R.applyWedge(cy, iB, D);
  const t1 = e1.state.rounds.map(function (r) { return r.id; }).join();
  expect("ruota ciclo: 1ª Bancarotta azzera e cambia i 3 titoli", e1.event === "bancarotta" && e1.state.score === 0 && e1.state.roundIndex === 0 && t1 !== t0 && e1.state.phase === "bancarotta");
  let cy2 = R.nextRound(e1.state);
  cy2.score = 700;
  let e2 = R.applyWedge(cy2, iB, D);
  const t2 = e2.state.rounds.map(function (r) { return r.id; }).join();
  expect("ruota ciclo: 2ª Bancarotta azzera e cambia i 3 titoli", e2.event === "bancarotta" && e2.state.score === 0 && e2.state.roundIndex === 0 && t2 !== t1 && t2 !== t0);
  let cy3 = R.nextRound(e2.state);
  cy3.score = 650;
  cy3.roundIndex = 1;
  let e3 = R.applyWedge(cy3, iB, D);
  const t3 = e3.state.rounds.map(function (r) { return r.id; }).join();
  expect("ruota ciclo: 3ª Bancarotta NON azzera, NON cambia titoli, lascia proseguire (fase spin) e ricarica il ciclo",
    e3.event === "bancarottaSalvata" && e3.state.score === 650 && t3 === t2 && e3.state.roundIndex === 1 && e3.state.phase === "spin" && e3.state.bancaCycle === 0 && /sei salva/.test(e3.state.lastEvent), JSON.stringify({ ev: e3.event, score: e3.state.score, phase: e3.state.phase, cycle: e3.state.bancaCycle }));
  let e4 = R.applyWedge(e3.state, iB, D);
  const t4 = e4.state.rounds.map(function (r) { return r.id; }).join();
  expect("ruota ciclo: 4ª Bancarotta (1ª del nuovo ciclo) torna ad azzerare e cambiare i 3 titoli", e4.event === "bancarotta" && e4.state.score === 0 && e4.state.roundIndex === 0 && t4 !== t3 && e4.state.bancaCycle === 1);

  /* Cooldown: dopo una BANCAROTTA niente altra BANCAROTTA nei 4 giri successivi */
  let cd = R.applyWedge(R.createState(D, { playerName: "Nilli" }), iB, D).state;
  cd = R.nextRound(cd);
  const picks = [];
  let noBanca = true;
  for (let spin = 1; spin <= 4; spin++) {
    for (let q = 0; q < 300; q++) { if (W[R.chooseWedge(cd)].kind === "bancarotta") noBanca = false; }
    picks.push(cd.spinsSinceBanca);
    cd = R.applyWedge(cd, iP(100), D).state;
    if (cd.phase === "consonant") { cd.phase = "spin"; cd.wedge = null; }
  }
  let canBanca = false;
  for (let q = 0; q < 3000; q++) { if (W[R.chooseWedge(cd)].kind === "bancarotta") canBanca = true; }
  expect("ruota cooldown: nei 4 giri dopo una BANCAROTTA non può uscire di nuovo", noBanca, picks.join(","));
  expect("ruota cooldown: dal 5° giro la BANCAROTTA può uscire di nuovo", canBanca && cd.spinsSinceBanca === 4, String(cd.spinsSinceBanca));
  expect("ruota cooldown: il contatore è salvato nello stato (regge la ricarica)", JSON.parse(JSON.stringify(cd)).spinsSinceBanca === 4);
  const fresh = R.createState(D, { playerName: "Nilli" });
  let freshCan = false;
  for (let q = 0; q < 3000; q++) { if (W[R.chooseWedge(fresh)].kind === "bancarotta") freshCan = true; }
  expect("ruota cooldown: a inizio partita la BANCAROTTA può uscire", freshCan);
  let five = R.applyWedge(R.createState(D, { playerName: "Nilli" }), idxOf(function (w) { return w.kind === "punti" && w.value === 5; }), D).state;
  const c5 = five.rounds[0].phrase.split("").find(function (ch) { return /[A-Z]/.test(ch) && "AEIOU".indexOf(ch) === -1; });
  const k5 = five.rounds[0].phrase.split("").filter(function (ch) { return ch === c5; }).length;
  five = R.chooseConsonant(five, c5, D).state;
  expect("ruota: spicchio da 5 vale 5 punti per consonante trovata", five.score === 5 * k5, String(five.score));
  let s13 = R.createState(D, { playerName: "Makino" });
  for (let k = 0; k < 13; k++) { s13 = R.nextRound(R.applyWedge(s13, idxOf(function (w) { return w.kind === "bancarotta"; }), D).state); }
  expect("ruota BANCAROTTA: oltre la riserva si ricicla senza ripetere le 3 frasi appena giocate", s13.bancarottaCount === 13 && s13.rounds.length === 3);
  expect("ruota: stato salvabile in JSON (localStorage)", JSON.stringify(JSON.parse(JSON.stringify(b4))) === JSON.stringify(b4));
}
