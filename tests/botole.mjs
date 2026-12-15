#!/usr/bin/env node
/**
 * Test di Botole Musicali (29 dic): logica, banca delle canzoni, sicurezza delle risposte
 * e partita completa in Chrome headless (desktop 1280×800 e telefono 390×844) con le VERE
 * anteprime iTunes (serve la rete). Il risultato NON va al foglio vero: la richiesta a
 * script.google.com viene intercettata e registrata (dry-run).
 *
 * Uso:  node tests/botole.mjs            (screenshot in /workspace/botole_screens o $BOTOLE_SCREENS)
 *       node tests/botole.mjs --solo-logica
 */
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const SHOTS = process.env.BOTOLE_SCREENS || "/workspace/botole_screens";
const results = [];
function expect(name, cond, detail) {
  results.push({ name, pass: !!cond });
  console.log((cond ? "  ✓ " : "  ✗ ") + name + (detail ? " — " + detail : ""));
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function loadCtx() {
  const ctx = { console, Date, Math, setTimeout, clearTimeout, URLSearchParams, TextEncoder, TextDecoder };
  ctx.window = ctx; ctx.globalThis = ctx; ctx.GameEngines = {};
  vm.createContext(ctx);
  ["core.js", "config.js", "data/botole_brani.js", "games/botole.js"].forEach(function (f) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), ctx, { filename: f });
  });
  return ctx;
}

function testLogic() {
  console.log("\n== Botole Musicali: logica e banca ==");
  const ctx = loadCtx();
  const Core = ctx.PiattaformaCore, config = ctx.PiattaformaConfig, bt = ctx.GameEngines.botole;
  const g = config.games.find((x) => x.id === "2026-12-29-bonus");
  expect("29 dic = Botole Musicali (bonus 20:00–21:15, motore botole, punti+tempo come il Bowling)",
    g && g.engine === "botole" && g.type === "bonus" && g.title === "Botole Musicali" && g.scoringMode === "bowling" &&
    g.opensAt === "2026-12-29T20:00:00+01:00" && g.closesAt === "2026-12-29T21:15:00+01:00");
  expect("motore pronto con mount", bt && bt.ready === true && typeof bt.mount === "function");
  expect("regole in italiano (howto)", config.howto.botole.length >= 4 && /botola/i.test(config.howto.botole.join(" ")) && /iTunes/.test(config.howto.botole.join(" ")));
  const bank = ctx.BotoleBrani, d = g.data;
  const S = bank.slots, P = bank.perSlot;
  expect("banca: slots × canzoni per slot = " + S + " × " + P, bank.items.length === S * P && S >= 20 && P >= d.rounds + 1, bank.items.length + " canzoni");
  const trackIds = bank.items.map((it) => bt.decode(it.t, it.id, d));
  expect("ogni canzone ha un trackId numerico (offuscato) e una sola volta nella banca", trackIds.every((x) => /^\d{6,12}$/.test(x)) && new Set(trackIds).size === trackIds.length);
  expect("anteprima di riserva salvata (offuscata) per ogni canzone", bank.items.every((it) => /^https:\/\/audio-ssl\.itunes\.apple\.com\//.test(bt.decode(it.u, it.id, d))));
  expect("ogni canzone: 4 titoli diversi e UNA sola risposta giusta (impronta)", bank.items.every((it) => it.o.length === 4 && new Set(it.o.map((x) => x.toLowerCase())).size === 4 && [0, 1, 2, 3].filter((i) => bt.isCorrect(it, i)).length === 1 && it.ok === undefined));
  const pos = [0, 0, 0, 0]; bank.items.forEach((it) => pos[bt.rightIndex(it)]++);
  expect("la risposta giusta non è sempre nella stessa piattaforma", pos.every((n) => n >= bank.items.length * 0.15), pos.join("/"));
  const pub = fs.readFileSync(path.join(ROOT, "data/botole_brani.js"), "utf8");
  expect("file pubblico: niente risposte in chiaro, niente indirizzi iTunes leggibili, niente artisti", !/"ok"\s*:/.test(pub) && !/itunes\.apple|audio-ssl|mzaf|previewUrl|trackId/.test(pub) && !/BLACKPINK|YOASOBI|Jay Chou/.test(pub));
  const audioFiles = [];
  (function walk(dir) { fs.readdirSync(dir, { withFileTypes: true }).forEach((e) => { if (e.name === "node_modules" || e.name === ".git") return; const p = path.join(dir, e.name); if (e.isDirectory()) walk(p); else if (/\.(mp3|m4a|aac|wav|ogg|flac)$/i.test(e.name)) audioFiles.push(p); }); })(ROOT);
  expect("nessun file audio nel repository", audioFiles.length === 0, audioFiles.join(", "));
  const gi = fs.readFileSync(path.join(ROOT, ".gitignore"), "utf8");
  expect(".gitignore esclude le canzoni in chiaro e la raccolta", /botole_brani\.json/.test(gi) && /botole_raccolta\.json/.test(gi));
  const plain = path.join(ROOT, "data/botole_brani.json");
  if (fs.existsSync(plain)) {
    const src = JSON.parse(fs.readFileSync(plain, "utf8"));
    const byId = {}; src.items.forEach((x) => { byId[x.id] = x; });
    expect("file in chiaro e file pubblico coincidono (risposta giusta = titolo dichiarato)", bank.items.every((it) => { const s = byId[it.id]; return s && it.o[bt.rightIndex(it)] === s.titolo && s.opzioni[s.ok] === s.titolo; }));
  }
  /* slot e mazzetti disgiunti */
  const decks = []; let distinctGroups = true;
  for (let s = 0; s < S; s++) { const dk = bt.deckFor(bank, s); decks.push(dk); if (dk.length !== P) distinctGroups = false; }
  const seen = new Set(); let overlap = 0;
  decks.forEach((dk) => dk.forEach((it) => { if (seen.has(it.id)) overlap++; seen.add(it.id); }));
  expect("mazzetti: " + P + " canzoni per slot, nessuna canzone in due slot", distinctGroups && overlap === 0);
  const names = []; for (let i = 0; i < S; i++) names.push("Giocatrice " + (i + 1));
  const roster = {}; names.map((n) => Core.normalizeNickname(n)).sort((a, b) => (Core.hashString(a) - Core.hashString(b)) || (a < b ? -1 : 1)).forEach((k, i) => { roster[String(Core.hashString(k))] = i; });
  const dd = Object.assign({}, d, { slotRoster: roster });
  const slots = names.map((n) => bt.assignSlot(n, dd, bank));
  expect("con lo slotRoster " + S + " giocatrici hanno " + S + " slot diversi (canzoni tutte diverse)", new Set(slots).size === S);
  expect("chi non è nel roster va in uno slot libero; overrides vincono", bt.assignSlot("Ultima Arrivata", Object.assign({}, d, { slotRoster: {} }), bank) >= 0 && bt.assignSlot("Anna", Object.assign({}, d, { slotOverrides: { anna: 7 } }), bank) === 6);
  /* regole del turno */
  const st = bt.createState(d, { playerName: "Francesca", bank: bank });
  const first = bt.prepareRound(st, bank, d);
  expect("primo turno: canzone del proprio mazzetto, in attesa del tocco", first && st.phase === "ready" && bt.deckFor(bank, st.slot)[0].id === first.id && st.cur.offset >= 0 && st.cur.offset <= d.maxOffsetSec);
  expect("senza musica partita la risposta non vale (niente conto alla rovescia)", bt.answer(st, bank, 0, 1000, d) === null);
  const sk = bt.skipSong(st, bank, d, "test");
  expect("anteprima che non va → riserva, nessuna penalità", sk && st.ptr === 1 && st.round === 0 && st.points === 0 && st.wrong === 0 && st.falls === 0 && st.skipped.length === 1);
  bt.startPlaying(st, 2000);
  const it1 = bt.findItem(bank, st.cur.id), r1 = bt.rightIndex(it1);
  const a1 = bt.answer(st, bank, r1, 2000 + 1500, d);
  expect("giusta in 1,5 s → 5 + bonus velocità (" + (a1 && a1.pts) + " punti)", a1 && a1.ok && a1.pts === 10 && st.points === 10);
  bt.nextRound(st, bank, d); bt.startPlaying(st, 10000);
  const it2 = bt.findItem(bank, st.cur.id);
  const a2 = bt.answer(st, bank, (bt.rightIndex(it2) + 1) % 4, 18000, d);
  expect("sbagliata → 0 punti e caduta", a2 && !a2.ok && a2.pts === 0 && st.falls === 1);
  bt.nextRound(st, bank, d); bt.startPlaying(st, 20000);
  const a3 = bt.answer(st, bank, -1, 20000 + d.limitSec * 1000, d);
  expect("tempo scaduto → 0 punti e caduta", a3 && a3.timeout && st.falls === 2);
  bt.nextRound(st, bank, d); bt.startPlaying(st, 40000);
  const it4 = bt.findItem(bank, st.cur.id);
  const a4 = bt.answer(st, bank, bt.rightIndex(it4), 40000 + d.limitSec * 1000 + 5000, d);
  expect("risposta oltre il tempo (es. dopo una ricarica) = tempo scaduto", a4 && a4.timeout && !a4.ok);
  expect("punti per velocità: 5..10", bt.pointsFor(15000, d) === 10 && bt.pointsFor(7500, d) === 8 && bt.pointsFor(1, d) === 6);
  while (!st.complete) { bt.nextRound(st, bank, d); if (st.complete) break; bt.startPlaying(st, 50000); bt.answer(st, bank, 0, 51000, d); }
  expect("dopo 8 canzoni la partita è finita", st.complete && st.log.length === d.rounds);
  const sc = bt.scoreFromState(st, d, 123000);
  expect("risultato per il foglio: RisposteEsatte = punti, Totale = 80, scoringMode bowling", sc.risposteEsatte === st.points && sc.totaleDomande === 80 && sc.scoringMode === "bowling" && sc.punteggio === st.points * 10000 + (9999 - 123) && /80/.test(sc.formula));
  const st2 = bt.createState(d, { playerName: "Francesca", bank: bank });
  for (let i = 0; i < P; i++) bt.prepareRound(st2, bank, d) && bt.skipSong(st2, bank, d, "x");
  expect("se finiscono anche le riserve la partita si chiude senza bloccarsi", st2.complete === true);
}

function startServer() {
  return new Promise(function (resolve) {
    const server = http.createServer(function (req, res) {
      let p = decodeURIComponent((req.url || "/").split("?")[0]);
      if (p === "/") p = "/index.html";
      const file = path.normalize(path.join(ROOT, p));
      if (!file.startsWith(ROOT) || /\.json$/.test(file)) { res.writeHead(404); res.end(); return; }
      fs.readFile(file, function (err, data) {
        if (err) { res.writeHead(404); res.end(); return; }
        const types = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript; charset=utf-8", ".png": "image/png", ".webp": "image/webp", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json" };
        res.writeHead(200, { "Content-Type": types[path.extname(file)] || "application/octet-stream", "Cache-Control": "no-store" });
        res.end(data);
      });
    });
    server.listen(0, "127.0.0.1", () => resolve({ server, url: "http://127.0.0.1:" + server.address().port + "/" }));
  });
}

async function testBrowser() {
  console.log("\n== Botole Musicali: partita in Chrome ==");
  const require = createRequire(import.meta.url);
  let playwright;
  for (const c of ["/usr/local/lib/pnpm/5/.pnpm/playwright-core@1.59.1/node_modules/playwright-core", "playwright-core", "playwright"]) {
    try { playwright = require(c); break; } catch (e) {}
  }
  if (!playwright) { expect("playwright disponibile", false); return; }
  fs.mkdirSync(SHOTS, { recursive: true });
  const { server, url } = await startServer();
  const browser = await playwright.chromium.launch({ executablePath: "/usr/bin/google-chrome", headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu", "--autoplay-policy=user-gesture-required"] });
  /* Orologio spostato al 29 dic 20:05 (puntata aperta) ma che scorre: così il risultato è «ufficiale». */
  const shift = new Date("2026-12-29T20:05:00+01:00").getTime() - Date.now();
  async function run(name, w, h, touch, opts) {
    const errors = [], posts = [], audioReq = [], lookups = [];
    const bctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: !!touch, isMobile: !!touch, serviceWorkers: "block" });
    const page = await bctx.newPage();
    page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
    page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push("console: " + m.text()); });
    page.on("response", (r) => {
      const u = r.url();
      if (/audio-ssl\.itunes\.apple\.com/.test(u)) audioReq.push({ status: r.status(), ok: r.status() === 200 || r.status() === 206 });
      if (/itunes\.apple\.com\/lookup/.test(u)) lookups.push({ status: r.status(), jsonp: /callback=/.test(u), cors: r.headers()["access-control-allow-origin"] || "" });
    });
    await page.route(/script\.google\.com/, async (route) => {
      posts.push(route.request().postData() || "");
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, duplicate: false, dryRun: true }) });
    });
    await page.addInitScript((args) => {
      const RealDate = Date, shift = args.shift;
      class D extends RealDate { constructor(...a) { if (a.length) super(...a); else super(RealDate.now() + shift); } static now() { return RealDate.now() + shift; } }
      window.Date = D;
      localStorage.setItem("scervellamento_player_name", args.player);
      if (args.forceJsonp) {
        const f = window.fetch;
        window.fetch = function (u, o) { if (/itunes\.apple\.com/.test(String(u))) return Promise.reject(new TypeError("CORS bloccato (test)")); return f.call(this, u, o); };
      }
    }, { shift, player: opts.player, forceJsonp: !!opts.forceJsonp });
    if (opts.breakFirst) {
      let broken = 0;
      await page.route(/audio-ssl\.itunes\.apple\.com/, (route) => { if (broken < 1 && !/\.wav/.test(route.request().url())) { broken++; return route.abort(); } return route.continue(); });
    }
    await page.goto(url, { waitUntil: "networkidle" });
    const opened = await page.evaluate(() => {
      const c = Array.from(document.querySelectorAll("article.game-card")).find((x) => /Botole Musicali/.test(x.textContent));
      const b = c && c.querySelector("[data-open]"); if (b) { b.click(); return true; } return false;
    });
    expect(name + ": il 29 dic (aperto) mostra e apre Botole Musicali", opened);
    await page.waitForSelector("#btn-inizia");
    const pre = await page.evaluate(() => document.body.innerText);
    expect(name + ": regole in italiano (botola, conto alla rovescia, iTunes)", /Botole Musicali/.test(pre) && /botola/i.test(pre) && /conto alla rovescia/.test(pre) && /iTunes/.test(pre));
    await page.click("#btn-inizia");
    await page.waitForSelector("#bt-listen");
    const geo = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth, ph: document.querySelector(".bt-plat").getBoundingClientRect().height, pw: document.querySelector(".bt-plat").getBoundingClientRect().width }));
    expect(name + ": nessun overflow orizzontale, piattaforme grandi da toccare", geo.sw <= geo.iw + 1 && geo.ph >= 60 && geo.pw >= 60, JSON.stringify(geo));
    const plan = opts.plan;   /* per turno: "wrong" | "right" | "timeout" | "keys" | "swipe" */
    let fallbackSeen = false, playedRounds = 0;
    for (let r = 0; r < 8; r++) {
      await page.waitForSelector("#bt-listen", { timeout: 15000 });
      await page.click("#bt-listen");
      const got = await Promise.race([
        page.waitForSelector('[data-phase="play"]', { timeout: 25000 }).then(() => "play"),
        fallbackSeen ? new Promise(() => {}) : page.waitForFunction(() => /riserva/.test((document.querySelector("#bt-ready") || {}).textContent || ""), null, { timeout: 25000 }).then(() => "riserva")
      ]).catch(() => "nulla");
      if (got === "riserva") { fallbackSeen = true; r--; continue; }
      if (got !== "play") { expect(name + ": turno " + (r + 1) + " la musica parte", false, got); break; }
      playedRounds++;
      const info = await page.evaluate(() => {
        const a = Array.from(document.querySelectorAll("audio"));
        const st = window.__btState;
        return { clock: document.querySelector("#bt-clock-num").textContent, labels: Array.from(document.querySelectorAll(".bt-label")).map((x) => x.textContent) };
      });
      const right = await page.evaluate(() => {
        const labels = Array.from(document.querySelectorAll(".bt-label")).map((x) => x.textContent);
        const bank = window.BotoleBrani, bt = window.GameEngines.botole;
        const it = bank.items.find((x) => x.o.join("|") === labels.join("|"));
        return it ? bt.rightIndex(it) : -1;
      });
      if (r === 0) expect(name + ": 4 titoli sulle piattaforme e conto alla rovescia (" + info.clock + " s)", info.labels.length === 4 && info.labels.every(Boolean) && Number(info.clock) > 0 && Number(info.clock) <= 15);
      await sleep(1200);
      const what = plan[r] || "right";
      if (opts.pauseAt === r) {
        const before = await page.evaluate(() => ({ playing: !window.GameEngines.botole.lastAudio.paused, clock: document.querySelector("#bt-clock-num").textContent }));
        await page.click("#btn-pause");
        await sleep(2500);
        const during = await page.evaluate(() => ({ playing: !window.GameEngines.botole.lastAudio.paused, clock: document.querySelector("#bt-clock-num").textContent }));
        await page.click("#btn-resume-inline");
        await sleep(1200);
        const after = await page.evaluate(() => ({ playing: !window.GameEngines.botole.lastAudio.paused, clock: document.querySelector("#bt-clock-num").textContent }));
        expect(name + ": ⏸ pausa → musica e conto alla rovescia fermi; ▶ riprendi → ripartono", before.playing && !during.playing && Math.abs(Number(during.clock) - Number(before.clock)) <= 1 && after.playing, JSON.stringify([before, during, after]));
      }
      if (opts.reloadAt === r) {
        const clockBefore = Number(await page.locator("#bt-clock-num").innerText());
        const labelsBefore = await page.evaluate(() => Array.from(document.querySelectorAll(".bt-label")).map((x) => x.textContent).join("|"));
        await page.reload({ waitUntil: "networkidle" });
        for (let k = 0; k < 6 && !(await page.locator("#bt-resume").isVisible().catch(() => false)); k++) {
          for (const sel of ["#btn-inizia", "#btn-riprendi"]) if (await page.locator(sel).isVisible().catch(() => false)) { await page.click(sel); break; }
          await sleep(600);
        }
        await page.waitForSelector("#bt-resume", { timeout: 8000 });
        const labelsAfter = await page.evaluate(() => Array.from(document.querySelectorAll(".bt-label")).map((x) => x.textContent).join("|"));
        await page.click("#bt-resume");
        await page.waitForFunction(() => !document.querySelector("#bt-resume") && window.GameEngines.botole.lastAudio && !window.GameEngines.botole.lastAudio.paused, null, { timeout: 15000 });
        const clockAfter = Number(await page.locator("#bt-clock-num").innerText());
        expect(name + ": ricarica a metà canzone → stessi titoli, conto alla rovescia che prosegue, «Riprendi l'ascolto» fa ripartire la musica", labelsAfter === labelsBefore && clockAfter <= clockBefore && clockAfter > 0, clockBefore + " → " + clockAfter);
      }
      if (what === "wrong") {
        if (opts.shotPlay) await page.screenshot({ path: path.join(SHOTS, opts.shotPlay) });
        await page.locator(".bt-plat").nth((right + 1) % 4).click();
        await sleep(900);
        const fell = await page.evaluate(() => !!document.querySelector(".bt-plat.is-open") && document.querySelector("#bt-girl").classList.contains("is-falling"));
        expect(name + ": risposta sbagliata → la botola si apre e l'omina cade", fell);
        if (opts.shotFall) await page.screenshot({ path: path.join(SHOTS, opts.shotFall) });
      } else if (what === "timeout") {
        await page.waitForSelector(".bt-msg.is-ko", { timeout: 20000 });
        const t = await page.evaluate(() => document.querySelector("#bt-msg").textContent);
        expect(name + ": tempo scaduto → caduta e messaggio", /Tempo scaduto/.test(t));
      } else if (what === "keys") {
        await page.keyboard.press(right >= 2 ? "ArrowRight" : "ArrowLeft");
        const cur = right >= 2 ? 2 : 1;
        for (let k = cur; k < right; k++) await page.keyboard.press("ArrowRight");
        for (let k = cur; k > right; k--) await page.keyboard.press("ArrowLeft");
        await page.keyboard.press("Enter");
        await page.waitForSelector(".bt-msg.is-ok", { timeout: 5000 }).catch(() => {});
        expect(name + ": frecce ← → e Invio portano l'omina sul titolo giusto", await page.locator(".bt-msg.is-ok").count() === 1);
      } else if (what === "swipe") {
        const box = await page.locator("#bt-stage").boundingBox();
        const cx = box.x + box.width / 2, cy = box.y + 60;
        async function swipe(dx, dy) {
          await page.evaluate(([x, y, dx, dy]) => {
            const st = document.querySelector("#bt-stage");
            st.dispatchEvent(new PointerEvent("pointerdown", { clientX: x, clientY: y, bubbles: true, pointerType: "touch" }));
            st.dispatchEvent(new PointerEvent("pointerup", { clientX: x + dx, clientY: y + dy, bubbles: true, pointerType: "touch" }));
          }, [cx, cy, dx, dy]);
          await sleep(120);
        }
        let pos = -1;
        while (pos !== right) { const dir = pos < 0 ? (right >= 2 ? 1 : -1) : (right > pos ? 1 : -1); await swipe(dir * 80, 0); pos = pos < 0 ? (dir > 0 ? 2 : 1) : pos + dir; }
        await swipe(0, 90);
        await page.waitForSelector(".bt-msg.is-ok", { timeout: 5000 }).catch(() => {});
        expect(name + ": scorrendo col dito ← → e giù si salta sul titolo giusto", await page.locator(".bt-msg.is-ok").count() === 1);
      } else {
        if (touch) await page.locator(".bt-plat").nth(right).tap(); else await page.locator(".bt-plat").nth(right).click();
        await sleep(1400);
        const ok = await page.evaluate(() => !!document.querySelector(".bt-plat.is-right") && /Giusto/.test(document.querySelector("#bt-msg").textContent));
        expect(name + ": risposta giusta → piattaforma verde e punti", ok);
        if (opts.shotRight && r === plan.indexOf("right")) await page.screenshot({ path: path.join(SHOTS, opts.shotRight) });
      }
      await page.waitForSelector("#bt-next", { timeout: 8000 });
      await page.click("#bt-next");
      await sleep(300);
    }
    expect(name + ": 8 canzoni ascoltate (anteprime partite davvero: evento «playing»)", playedRounds === 8);
    if (opts.breakFirst) expect(name + ": anteprima rotta → canzone di riserva senza penalità", fallbackSeen);
    await page.waitForFunction(() => /Ecco il tuo risultato|risultato/i.test(document.body.innerText) && !document.querySelector(".bt[data-phase=play]"), null, { timeout: 15000 });
    await sleep(1500);
    const fin = await page.evaluate(() => document.body.innerText);
    expect(name + ": schermata finale con punti su 80", /\/ ?80/.test(fin), fin.slice(0, 160).replace(/\n/g, " "));
    const okAudio = audioReq.filter((x) => x.ok).length;
    expect(name + ": richieste audio a audio-ssl.itunes.apple.com riuscite (" + okAudio + "/" + audioReq.length + ")", okAudio >= 8);
    const cors = lookups.filter((x) => !x.jsonp), jsonp = lookups.filter((x) => x.jsonp);
    if (opts.forceJsonp) expect(name + ": con fetch bloccato funziona il JSONP (" + jsonp.length + " lookup JSONP)", jsonp.length >= 8 && jsonp.every((x) => x.status === 200));
    else expect(name + ": lookup iTunes via fetch/CORS (" + cors.length + ", Access-Control-Allow-Origin: " + (cors[0] && cors[0].cors) + ")", cors.length >= 8 && cors.every((x) => x.status === 200 && x.cors === "*"));
    await sleep(1500);
    const body = posts.map((p) => { try { return JSON.parse(p); } catch (e) { try { return Object.fromEntries(new URLSearchParams(p)); } catch (e2) { return { raw: p }; } } });
    const mine = body.find((b) => b && (b.gameId === "2026-12-29-bonus" || /2026-12-29-bonus/.test(JSON.stringify(b))));
    expect(name + ": risultato inviato (intercettato, dry-run) con gameId 29 dic, punti e totale 80", !!mine && Number(mine.totaleDomande) === 80 && mine.titoloGioco === "Botole Musicali", mine ? JSON.stringify({ g: mine.playerName, p: mine.risposteEsatte, t: mine.tempoFormattato }) : "nessun invio (" + posts.length + ")");
    if (opts.shotEnd) await page.screenshot({ path: path.join(SHOTS, opts.shotEnd), fullPage: true });
    expect(name + ": nessun errore in pagina/console", errors.length === 0, errors.join(" | ").slice(0, 300) || "pulito");
    await bctx.close();
  }
  try {
    await run("desktop", 1280, 800, false, { player: "Test Desktop", pauseAt: 1, plan: ["wrong", "right", "timeout", "keys", "keys", "right", "keys", "right"], shotPlay: "botole-desktop-1-ascolto.png", shotFall: "botole-desktop-2-botola.png" });
    await run("telefono", 390, 844, true, { player: "Test Telefono", forceJsonp: true, reloadAt: 3, breakFirst: true, plan: ["right", "wrong", "swipe", "right", "right", "swipe", "right", "right"], shotRight: "botole-telefono-3-giusta.png", shotEnd: "botole-telefono-4-risultato.png" });
  } finally {
    await browser.close();
    server.close();
  }
}

testLogic();
if (!process.argv.includes("--solo-logica")) await testBrowser();
const failed = results.filter((r) => !r.pass);
console.log("\n" + (results.length - failed.length) + "/" + results.length + " test superati");
process.exit(failed.length ? 1 : 0);
