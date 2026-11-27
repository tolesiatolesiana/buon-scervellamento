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
import { spawn } from "node:child_process";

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

  expect("core e config caricati", !!(Core && config && Array.isArray(config.games) && config.games.length >= 5));
  expect("sheetsEndpoint è una stringa (vuota in demo)", typeof config.sheetsEndpoint === "string");

  const memory = config.games.find(function (g) { return g.engine === "memory"; });
  const impiccato = config.games.find(function (g) { return g.engine === "impiccato"; });
  const cruciverba = config.games.find(function (g) { return g.engine === "cruciverba"; });
  const puzzle = config.games.find(function (g) { return g.engine === "puzzle"; });
  const musica = config.games.find(function (g) { return g.engine === "musica"; });

  const duringDemo = new Date("2026-11-27T20:10:00+01:00").getTime();
  const beforeOpen = new Date("2026-11-26T19:00:00+01:00").getTime();
  const afterMemory = new Date("2026-11-29T00:00:00+01:00").getTime();
  const duringWeek2 = new Date("2026-12-05T12:00:00+01:00").getTime();

  expect("Memory aperto nel weekend demo", Core.getGameStatus(memory, duringDemo) === "open");
  expect("Impiccato aperto nel weekend demo", Core.getGameStatus(impiccato, duringDemo) === "open");
  expect("Cruciverba in arrivo (locked)", Core.getGameStatus(cruciverba, duringDemo) === "locked");
  expect("Puzzle in arrivo (locked)", Core.getGameStatus(puzzle, duringDemo) === "locked");
  expect("Musica futura locked", Core.getGameStatus(musica, duringDemo) === "locked");
  expect("preview=1 sblocca i locked in 'preview'", Core.getGameStatus(cruciverba, duringDemo, { preview: true }) === "preview");
  expect("Memory locked prima dell'apertura", Core.getGameStatus(memory, beforeOpen) === "locked");
  expect("Memory closed dopo la chiusura", Core.getGameStatus(memory, afterMemory) === "closed");
  expect("Cruciverba aperto nella sua finestra", Core.getGameStatus(cruciverba, duringWeek2) === "open");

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

  /* Impiccato completion + score */
  expect("motore impiccato ready", engines.impiccato && engines.impiccato.ready === true);
  let h = engines.impiccato.createState(impiccato.data);
  expect("impiccato: 3 parole", h.words.length === 3);
  for (let w = 0; w < h.words.length; w++) {
    const unique = Array.from(new Set(h.words[h.index].word.split("")));
    unique.forEach(function (ch) {
      const r = engines.impiccato.guessLetter(h, ch);
      h = r.state;
    });
    expect("parola " + (w + 1) + " indovinata", h.currentWon === true, h.words[h.index].word);
    h = engines.impiccato.advance(h);
  }
  expect("impiccato completato 3/3 senza errori", engines.impiccato.isComplete(h) && h.wonWords === 3 && h.errors === 0);
  const hscore = engines.impiccato.scoreFromState(h, impiccato, 90000);
  expect("impiccato punteggio coerente", hscore.risposteEsatte === 3 && hscore.punteggio === 3 * 1000 + Math.max(0, 5000 - 90));

  /* un errore fa scendere il punteggio */
  let h2 = engines.impiccato.createState(impiccato.data);
  let miss = engines.impiccato.guessLetter(h2, "Z");
  /* Z potrebbe essere nella parola? PARASITE/TOTORO/BLACKPINK — no Z */
  h2 = miss.state;
  expect("lettera sbagliata scala una vita e conta un errore", h2.errors === 1 && h2.lives === h2.livesMax - 1);

  /* placeholders presenti */
  ["cruciverba", "crittogramma", "puzzle", "rubik", "musica"].forEach(function (id) {
    expect("scaffold " + id, engines[id] && typeof engines[id].mount === "function" && engines[id].ready === false);
  });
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
    "assets/favicon.png", "assets/apple-touch-icon.png"
  ];
  required.forEach(function (f) {
    const p = path.join(ROOT, f);
    expect("esiste " + f, fs.existsSync(p) && fs.statSync(p).size > 0, fs.existsSync(p) ? fs.statSync(p).size + " byte" : "mancante");
  });

  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "manifest.webmanifest"), "utf8"));
  expect("manifest valido", manifest.name && manifest.icons && manifest.icons.length >= 2);

  const sw = fs.readFileSync(path.join(ROOT, "sw.js"), "utf8");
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
  const skip = new Set(["README.md", "tests", "anteprime", "google-apps-script"]);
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
      await page.goto(url, { waitUntil: "networkidle", timeout: 20000 });
      await page.waitForSelector("h1", { timeout: 8000 });
      await sleep(400);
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
          const btn = Array.from(document.querySelectorAll("[data-open]"))
            .find(function (b) { return /Inizia a giocare/.test(b.textContent || ""); });
          if (btn) { btn.click(); return true; }
          return false;
        });
        expect(name + ": apertura Memory", started === true);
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
  } finally {
    if (browser) await browser.close();
    await new Promise(function (r) { server.close(function () { r(); }); });
  }
}

async function main() {
  console.log("Verifica piattaforma  (" + ROOT + ")");
  await testLogic();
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
