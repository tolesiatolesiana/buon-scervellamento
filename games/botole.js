/**
 * Botole Musicali (bonus del 29 dicembre) — titolo provvisorio, si cambia in config.js.
 *
 * Si ascolta un pezzetto di una canzone asiatica (K-pop, J-pop, anime, C-pop…) e si porta la
 * propria omina su una delle 4 PIATTAFORME con i titoli: se è quella giusta resta in piedi,
 * altrimenti la botola si apre e lei ci cade dentro. Conto alla rovescia per ogni canzone:
 *   risposta giusta = punti base + bonus velocità (più sei rapida, più punti);
 *   sbagliata o tempo scaduto = 0 punti e caduta nella botola.
 * Classifica (nessuna modifica a Code.gs): RisposteEsatte = punti, a parità il tempo netto
 * (scoringMode "bowling": stesso numero ordinabile di Dadi/Bowling).
 *
 * AUDIO: solo le anteprime ufficiali di 30 secondi di iTunes, ascoltate direttamente dai server Apple.
 * Nel sito non c'è nessun file audio: per ogni canzone c'è l'identificativo iTunes (trackId, offuscato);
 * al momento di ascoltare si chiede l'anteprima all'API pubblica di ricerca iTunes (lookup) —
 * prima con fetch (CORS), se non va con JSONP (callback=), e in ultima istanza con l'indirizzo
 * dell'anteprima salvato quando è stata preparata la banca. L'audio parte solo dopo un tocco
 * (regole autoplay dei browser) e il conto alla rovescia parte quando la musica suona davvero.
 * Se un'anteprima non si carica si passa a una canzone di RISERVA dello stesso mazzetto, senza penalità.
 *
 * CANZONI DIVERSE PER OGNI GIOCATRICE: come Bowling e Scacco, ogni giocatrice ha uno «slot» e ogni slot
 * ha un mazzetto privato (es. 8 canzoni + 2 di riserva) senza canzoni in comune con gli altri slot.
 * Lo slot: data.slotOverrides > data.slotRoster (python3 tools/botole_slots.py) > hash tra gli slot liberi.
 * La risposta giusta è solo un'impronta (hash) come nel Bowling; trackId, anteprima e artista sono offuscati.
 *
 * Contratto window.GameEngines.botole:
 *   mount(container, { game, playerName, savedState, getElapsedMs, freezeTimer, onProgress, onComplete })
 *     → { getState(), destroy() }
 */
(function (root) {
  "use strict";
  var engines = root.GameEngines || (root.GameEngines = {});
  var Core = root.PiattaformaCore;
  var STATE_VERSION = 1;

  var DEFAULTS = {
    rounds: 8,            /* canzoni per giocatrice */
    slots: 25,
    limitSec: 15,         /* conto alla rovescia per canzone */
    maxOffsetSec: 12,     /* l'ascolto parte da un punto a caso tra 0 e 12 s dell'anteprima */
    loadTimeoutSec: 10,   /* se in 10 s l'anteprima non suona, si passa a una riserva */
    basePoints: 5,        /* risposta giusta */
    speedPoints: 5,       /* bonus velocità massimo */
    volume: 0.9,
    chiave: "botole26",
    slotOverrides: {},
    slotRoster: {}
  };
  var POS_X = [12.5, 37.5, 62.5, 87.5];

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function opt(data, k) { return (data && data[k] != null) ? data[k] : DEFAULTS[k]; }
  function num(data, k) { var v = Number(opt(data, k)); return isFinite(v) ? v : DEFAULTS[k]; }
  function maxPoints(data) { return num(data, "rounds") * (num(data, "basePoints") + num(data, "speedPoints")); }

  /* ——— Offuscamento (XOR con la chiave + id, esadecimale) ——— */
  function utf8(s) {
    if (typeof TextEncoder !== "undefined") return Array.prototype.slice.call(new TextEncoder().encode(s));
    var out = [], e = unescape(encodeURIComponent(s));
    for (var i = 0; i < e.length; i++) out.push(e.charCodeAt(i));
    return out;
  }
  function fromUtf8(bytes) {
    if (typeof TextDecoder !== "undefined") return new TextDecoder("utf-8").decode(new Uint8Array(bytes));
    var s = ""; for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return decodeURIComponent(escape(s));
  }
  function decode(hex, id, data) {
    if (!hex) return "";
    var k = utf8(String(opt(data, "chiave")) + "|" + id), out = [];
    for (var i = 0; i + 1 < hex.length; i += 2) out.push(parseInt(hex.substr(i, 2), 16) ^ k[(i / 2) % k.length]);
    return fromUtf8(out);
  }
  function encode(text, id, data) {
    var k = utf8(String(opt(data, "chiave")) + "|" + id), b = utf8(String(text)), s = "";
    for (var i = 0; i < b.length; i++) { var x = b[i] ^ k[i % k.length]; s += (x < 16 ? "0" : "") + x.toString(16); }
    return s;
  }

  /* ——— Banca, slot, mazzetti ——— */
  function bankOf(game) {
    var d = game && game.data;
    return (d && d.bank) || root.BotoleBrani || null;
  }
  function slotCount(data, bank) {
    var n = Number(opt(data, "slots")) || 25;
    if (bank && bank.slots) n = Math.min(n, Number(bank.slots));
    return Math.max(1, n);
  }
  function assignSlot(playerName, data, bank) {
    var n = slotCount(data, bank);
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
  /** Mazzetto privato dello slot, in ordine di ascolto (le ultime sono le riserve). */
  function deckFor(bank, slot) {
    return ((bank && bank.items) || []).filter(function (x) { return x.s === slot; })
      .sort(function (a, b) { return a.k - b.k; });
  }
  function findItem(bank, id) {
    var l = (bank && bank.items) || [];
    for (var i = 0; i < l.length; i++) if (l[i].id === id) return l[i];
    return null;
  }
  function isCorrect(item, idx) {
    if (!item || idx == null || idx < 0 || idx >= item.o.length) return false;
    if (item.h != null) return Core.hashString(item.id + "|" + item.o[idx]) === item.h;
    return item.ok === idx;
  }
  function rightIndex(item) {
    for (var i = 0; i < ((item && item.o) || []).length; i++) if (isCorrect(item, i)) return i;
    return -1;
  }

  /* ——— Stato e regole (pure, testabili) ——— */
  function createState(data, opts) {
    opts = opts || {};
    var bank = opts.bank || null;
    var name = Core.normalizeNickname(opts.playerName || "");
    return {
      engine: "botole", v: STATE_VERSION,
      slot: assignSlot(opts.playerName || "", data, bank),
      seed: Core.hashString("botole|" + name),
      phase: "intro",
      round: 0, ptr: 0, pos: -1,
      cur: null, log: [], skipped: [],
      points: 0, right: 0, wrong: 0, falls: 0,
      net: { cors: 0, jsonp: 0, stored: 0, fail: 0 },
      complete: false
    };
  }
  function validState(s) {
    return !!(s && s.engine === "botole" && s.v === STATE_VERSION && typeof s.slot === "number" &&
      typeof s.round === "number" && typeof s.ptr === "number" && Array.isArray(s.log));
  }
  /** Punto di partenza dell'ascolto (secondi), stabile per giocatrice e canzone. */
  function offsetFor(state, item, data) {
    var max = Math.max(0, num(data, "maxOffsetSec"));
    var h = Core.hashString(state.seed + "|" + item.id);
    return Math.round((h % (max * 10 + 1))) / 10;
  }
  /** La canzone del turno (null se il mazzetto è finito). */
  function currentItem(state, bank) {
    var d = deckFor(bank, state.slot);
    return state.ptr < d.length ? d[state.ptr] : null;
  }
  /** Prepara il turno: canzone corrente in attesa del tocco «Ascolta». */
  function prepareRound(state, bank, data) {
    if (state.complete) return null;
    if (state.round >= num(data, "rounds")) { state.complete = true; state.phase = "done"; return null; }
    var item = currentItem(state, bank);
    if (!item) { state.complete = true; state.phase = "done"; return null; }
    state.cur = { id: item.id, start: null, offset: offsetFor(state, item, data), ans: null, ok: null, timeout: false, pts: 0, ms: 0 };
    state.pos = -1;
    state.phase = "ready";
    return item;
  }
  /** La musica è partita: da qui corre il conto alla rovescia. */
  function startPlaying(state, elapsedMs) {
    if (!state.cur || state.phase === "feedback") return false;
    if (state.cur.start == null) state.cur.start = elapsedMs || 0;
    state.phase = "play";
    return true;
  }
  /** Anteprima che non si carica: canzone scartata senza penalità, si passa alla riserva. */
  function skipSong(state, bank, data, reason) {
    if (!state.cur || state.phase === "feedback") return null;
    state.skipped.push({ id: state.cur.id, reason: reason || "" });
    state.ptr += 1;
    state.cur = null;
    var next = currentItem(state, bank);
    if (!next) {
      /* Riserve finite: il turno si salta (0 punti, nessuna caduta). */
      state.log.push({ id: "", ok: false, timeout: false, pts: 0, ms: 0, skipped: true });
      state.round += 1;
      return prepareRound(state, bank, data);
    }
    return prepareRound(state, bank, data);
  }
  function pointsFor(remMs, data) {
    var lim = num(data, "limitSec") * 1000;
    var frac = Math.max(0, Math.min(1, remMs / lim));
    return num(data, "basePoints") + Math.ceil(num(data, "speedPoints") * frac);
  }
  /** idx 0–3, oppure -1 = tempo scaduto. */
  function answer(state, bank, idx, elapsedMs, data) {
    if (state.phase !== "play" || !state.cur) return null;
    var item = findItem(bank, state.cur.id);
    var timeout = idx == null || idx < 0;
    var cur = state.cur;
    var used = Math.max(0, (elapsedMs || 0) - (cur.start || 0));
    var lim = num(data, "limitSec") * 1000;
    if (!timeout && used > lim + 250) timeout = true;      /* oltre il tempo (es. dopo una ricarica) */
    var ok = !timeout && isCorrect(item, idx);
    cur.ans = timeout ? -1 : idx; cur.timeout = timeout; cur.ok = ok; cur.ms = Math.min(used, lim);
    cur.pts = ok ? pointsFor(lim - used, data) : 0;
    if (ok) { state.right += 1; state.points += cur.pts; } else { state.wrong += 1; state.falls += 1; }
    state.log.push({ id: cur.id, ok: ok, timeout: timeout, pts: cur.pts, ms: cur.ms, ans: cur.ans });
    state.phase = "feedback";
    return { ok: ok, timeout: timeout, item: item, pts: cur.pts, right: rightIndex(item) };
  }
  function nextRound(state, bank, data) {
    if (state.phase !== "feedback") return null;
    state.round += 1;
    state.ptr += 1;
    state.cur = null;
    return prepareRound(state, bank, data);
  }
  function scoreFromState(state, data, elapsedMs) {
    var max = maxPoints(data);
    var base = Core.computeScore({
      scoringMode: "bowling",
      elapsedMs: elapsedMs || 0,
      risposteEsatte: state.points || 0,
      totaleDomande: max,
      errori: state.wrong || 0
    });
    return Object.assign(base, {
      formula: "Classifica: prima i punti (massimo " + max + "), a parità vince il tempo netto più breve. " +
        "Per ogni canzone: titolo giusto = " + num(data, "basePoints") + " punti + fino a " + num(data, "speedPoints") +
        " punti di velocità; sbagliato o tempo scaduto = 0 punti (e giù nella botola!).",
      botole: true,
      punti: state.points || 0,
      giuste: state.right || 0,
      cadute: state.falls || 0,
      saltate: (state.skipped || []).length,
      slot: state.slot,
      completato: !!state.complete
    });
  }

  /* ——— Anteprime iTunes ——— */
  var jsonpN = 0;
  function withTimeout(p, ms) {
    return new Promise(function (res, rej) {
      var t = setTimeout(function () { rej(new Error("timeout")); }, ms);
      p.then(function (v) { clearTimeout(t); res(v); }, function (e) { clearTimeout(t); rej(e); });
    });
  }
  function lookupUrl(trackId, country, cb) {
    return "https://itunes.apple.com/lookup?id=" + encodeURIComponent(trackId) + "&country=" + encodeURIComponent(country || "it") +
      "&entity=song" + (cb ? "&callback=" + cb : "");
  }
  function pickPreview(json) {
    var r = json && json.results;
    if (!r || !r.length) return "";
    for (var i = 0; i < r.length; i++) if (r[i] && r[i].previewUrl) return String(r[i].previewUrl);
    return "";
  }
  function viaFetch(trackId, country) {
    if (typeof fetch !== "function") return Promise.reject(new Error("no fetch"));
    return fetch(lookupUrl(trackId, country), { mode: "cors", credentials: "omit" })
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .then(function (j) { var u = pickPreview(j); if (!u) throw new Error("no preview"); return u; });
  }
  function viaJsonp(trackId, country) {
    return new Promise(function (res, rej) {
      if (typeof document === "undefined") { rej(new Error("no document")); return; }
      var name = "__botoleJsonp" + (++jsonpN) + "_" + Date.now();
      var s = document.createElement("script");
      function clean() { try { delete root[name]; } catch (e) { root[name] = undefined; } if (s.parentNode) s.parentNode.removeChild(s); }
      root[name] = function (j) { clean(); var u = pickPreview(j); if (u) res(u); else rej(new Error("no preview")); };
      s.onerror = function () { clean(); rej(new Error("jsonp error")); };
      s.src = lookupUrl(trackId, country, name);
      document.head.appendChild(s);
    });
  }
  /** → Promise<{ url, via }>: fetch (CORS) → JSONP → indirizzo salvato. */
  function resolvePreview(item, data) {
    var id = decode(item.t, item.id, data), country = item.c || "it";
    var stored = decode(item.u, item.id, data);
    return withTimeout(viaFetch(id, country), 6000).then(function (u) { return { url: u, via: "cors" }; })
      .catch(function () {
        return withTimeout(viaJsonp(id, country), 6000).then(function (u) { return { url: u, via: "jsonp" }; });
      })
      .catch(function () {
        if (stored) return { url: stored, via: "stored" };
        throw new Error("nessuna anteprima");
      });
  }

  /* ——— Suoni (WebAudio, morbidi) ——— */
  var audioCtx = null;
  function ctxAudio() {
    try {
      if (!audioCtx) { var A = root.AudioContext || root.webkitAudioContext; if (A) audioCtx = new A(); }
      if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
    } catch (e) { audioCtx = null; }
    return audioCtx;
  }
  function tone(freqs, dur, type, vol) {
    var ac = ctxAudio(); if (!ac) return;
    try {
      var t = ac.currentTime;
      freqs.forEach(function (f, j) {
        var o = ac.createOscillator(), g = ac.createGain();
        o.type = type || "sine"; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t + j * dur); g.gain.exponentialRampToValueAtTime(vol || 0.14, t + j * dur + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + j * dur + dur * 1.6);
        o.connect(g); g.connect(ac.destination); o.start(t + j * dur); o.stop(t + j * dur + dur * 1.8);
      });
    } catch (e) { /* niente audio */ }
  }
  function soundFall() {
    var ac = ctxAudio(); if (!ac) return;
    try {
      var t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
      o.type = "triangle";
      o.frequency.setValueAtTime(880, t); o.frequency.exponentialRampToValueAtTime(110, t + 0.9);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.0);
      o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + 1.05);
      var o2 = ac.createOscillator(), g2 = ac.createGain();
      o2.type = "sine"; o2.frequency.setValueAtTime(90, t + 1.0); o2.frequency.exponentialRampToValueAtTime(40, t + 1.3);
      g2.gain.setValueAtTime(0.0001, t + 1.0); g2.gain.exponentialRampToValueAtTime(0.25, t + 1.02);
      g2.gain.exponentialRampToValueAtTime(0.0001, t + 1.35);
      o2.connect(g2); g2.connect(ac.destination); o2.start(t + 1.0); o2.stop(t + 1.4);
    } catch (e) { /* niente audio */ }
  }

  /* ——— Disegni originali (SVG) ——— */
  var GIRL_SVG =
    '<svg class="bt-girl-svg" viewBox="0 0 64 84" aria-hidden="true">' +
      '<ellipse cx="32" cy="81" rx="15" ry="3" fill="rgba(0,0,0,.35)"/>' +
      '<rect x="24" y="64" width="6" height="14" rx="3" fill="#2b1a3a"/><rect x="34" y="64" width="6" height="14" rx="3" fill="#2b1a3a"/>' +
      '<path d="M22 79 h9 v3 h-11 z" fill="#e8c872"/><path d="M33 79 h9 l2 3 h-11 z" fill="#e8c872"/>' +
      '<path d="M20 66 L25 40 Q32 36 39 40 L44 66 Q32 70 20 66 Z" fill="#e85a4f" stroke="#7a1f2a" stroke-width="1.5"/>' +
      '<path d="M25 46 Q32 50 39 46" fill="none" stroke="#f3e0a6" stroke-width="2"/>' +
      '<path d="M24 44 Q15 52 17 60" fill="none" stroke="#ffd9b8" stroke-width="4" stroke-linecap="round"/>' +
      '<path d="M40 44 Q50 50 48 58" fill="none" stroke="#ffd9b8" stroke-width="4" stroke-linecap="round"/>' +
      '<circle cx="32" cy="24" r="16" fill="#ffd9b8"/>' +
      '<path d="M15 27 Q13 8 32 7 Q51 8 49 27 Q47 17 40 15 Q35 21 22 19 Q17 21 15 27 Z" fill="#1d1430"/>' +
      '<path d="M15 26 Q14 36 18 40 L19 28 Z M49 26 Q50 36 46 40 L45 28 Z" fill="#1d1430"/>' +
      '<path d="M14 25 Q14 4 32 4 Q50 4 50 25" fill="none" stroke="#2ec9c0" stroke-width="3.2" stroke-linecap="round"/>' +
      '<rect x="9" y="21" width="8" height="12" rx="4" fill="#2ec9c0" stroke="#0d5c58" stroke-width="1.5"/>' +
      '<rect x="47" y="21" width="8" height="12" rx="4" fill="#2ec9c0" stroke="#0d5c58" stroke-width="1.5"/>' +
      '<ellipse class="bt-eye" cx="26" cy="26" rx="2.2" ry="2.8" fill="#1d1430"/><ellipse class="bt-eye" cx="38" cy="26" rx="2.2" ry="2.8" fill="#1d1430"/>' +
      '<circle cx="26.8" cy="25" r=".8" fill="#fff"/><circle cx="38.8" cy="25" r=".8" fill="#fff"/>' +
      '<circle cx="22" cy="31" r="2.4" fill="#ff8a7a" opacity=".55"/><circle cx="42" cy="31" r="2.4" fill="#ff8a7a" opacity=".55"/>' +
      '<path class="bt-mouth" d="M28.5 32 Q32 35 35.5 32" fill="none" stroke="#7a1f2a" stroke-width="1.6" stroke-linecap="round"/>' +
      '<path d="M44 10 l4 -2 v7" fill="none" stroke="#e8c872" stroke-width="1.6"/><circle cx="46.5" cy="15.5" r="1.8" fill="#e8c872"/>' +
    "</svg>";
  var silentCache = "";
  /** 0,1 s di silenzio (WAV 8 kHz, 8 bit) per sbloccare l'audio nel tocco. */
  function silentWav() {
    if (silentCache) return silentCache;
    var n = 800, b = "RIFF", i;
    function u32(v) { return String.fromCharCode(v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >> 24) & 255); }
    function u16(v) { return String.fromCharCode(v & 255, (v >> 8) & 255); }
    b += u32(36 + n) + "WAVEfmt " + u32(16) + u16(1) + u16(1) + u32(8000) + u32(8000) + u16(1) + u16(8) + "data" + u32(n);
    for (i = 0; i < n; i++) b += String.fromCharCode(128);
    silentCache = "data:audio/wav;base64," + btoa(b);
    return silentCache;
  }
  var EQ_HTML = '<span class="bt-eq" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>';

  var CSS =
    ".bt{position:relative;user-select:none;-webkit-user-select:none}" +
    ".bt-hud{display:flex;flex-wrap:wrap;align-items:center;gap:8px 14px;margin-bottom:10px}" +
    ".bt-chip{display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border-radius:999px;background:rgba(255,255,255,.07);border:1px solid var(--line);font-weight:600;font-size:.92rem}" +
    ".bt-clock{flex:1 1 180px;display:flex;align-items:center;gap:10px;min-width:160px}" +
    ".bt-clock-bar{flex:1;height:12px;border-radius:999px;background:rgba(255,255,255,.08);overflow:hidden}" +
    ".bt-clock-bar i{display:block;height:100%;width:100%;background:linear-gradient(90deg,var(--coral),var(--warn) 45%,var(--ok));transition:width .12s linear}" +
    ".bt-clock-num{min-width:2.2ch;text-align:right;font:700 1.5rem/1 var(--font-sans);font-variant-numeric:tabular-nums}" +
    ".bt-clock.is-hot .bt-clock-num{color:var(--coral-soft);animation:bt-pulse .5s ease-in-out infinite alternate}" +
    "@keyframes bt-pulse{to{transform:scale(1.18)}}" +
    ".bt-stage{position:relative;height:330px;max-width:760px;margin:0 auto;border-radius:18px;overflow:hidden;" +
      "background:radial-gradient(120% 70% at 50% 0%,#3a2470 0%,#1a1233 55%,#0b0718 100%);border:1px solid var(--line);touch-action:none}" +
    ".bt-stage::before{content:'';position:absolute;inset:0;background-image:radial-gradient(circle,rgba(255,255,255,.55) 1px,transparent 1.5px);background-size:46px 38px;opacity:.18}" +
    ".bt-spot{position:absolute;top:-40px;width:42%;height:240px;background:linear-gradient(180deg,rgba(232,200,114,.22),transparent);clip-path:polygon(40% 0,60% 0,100% 100%,0 100%);pointer-events:none}" +
    ".bt-spot.l{left:-6%;transform:rotate(-14deg)}.bt-spot.r{right:-6%;transform:rotate(14deg)}" +
    ".bt-ledge{position:absolute;left:50%;top:96px;width:86px;height:12px;margin-left:-43px;border-radius:6px;background:linear-gradient(#e8c872,#9c6b0f);box-shadow:0 4px 0 #5e3d07}" +
    ".bt-girl{position:absolute;left:50%;top:12px;width:64px;height:84px;margin-left:-32px;z-index:5;transition:left .32s cubic-bezier(.3,.7,.4,1.2),top .34s cubic-bezier(.4,-0.4,.6,1.4);pointer-events:none}" +
    ".bt-girl-svg{width:100%;height:100%;display:block;filter:drop-shadow(0 4px 6px rgba(0,0,0,.4))}" +
    ".bt-girl.is-dance .bt-girl-svg{animation:bt-dance .5s ease-in-out infinite alternate}" +
    "@keyframes bt-dance{from{transform:rotate(-5deg) translateY(0)}to{transform:rotate(5deg) translateY(-3px)}}" +
    ".bt-girl.is-happy .bt-girl-svg{animation:bt-hop .45s ease-out 3}" +
    "@keyframes bt-hop{50%{transform:translateY(-16px)}}" +
    ".bt-girl.is-falling{transition:transform 1s cubic-bezier(.55,0,.9,.5),opacity 1s ease-in;transform:translateY(190px) rotate(560deg) scale(.35);opacity:0}" +
    ".bt-girl.is-falling .bt-mouth{d:path('M28 34 Q32 29 36 34')}" +
    ".bt-plats{position:absolute;left:0;right:0;top:178px;display:flex;justify-content:space-around;padding:0 1%}" +
    ".bt-plat{position:relative;width:23%;height:104px;border:0;padding:0;background:none;color:inherit;font:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent;perspective:420px}" +
    ".bt-plat:disabled{cursor:default}" +
    ".bt-pit{position:absolute;left:4%;right:4%;top:6px;height:110px;border-radius:0 0 40% 40%/0 0 30% 30%;background:radial-gradient(70% 60% at 50% 20%,#000 30%,#140a24 100%);box-shadow:inset 0 10px 18px rgba(0,0,0,.9)}" +
    ".bt-flap{position:absolute;top:0;width:50%;height:100%;background:linear-gradient(180deg,#f3e0a6,#c99a3c);border:2px solid #6b4a12;transition:transform .5s cubic-bezier(.5,-0.3,.7,1.3),filter .2s;backface-visibility:visible}" +
    ".bt-flap.l{left:0;border-radius:10px 0 0 10px;transform-origin:0 50%;border-right-width:1px}" +
    ".bt-flap.r{right:0;border-radius:0 10px 10px 0;transform-origin:100% 50%;border-left-width:1px}" +
    ".bt-plat::after{content:'';position:absolute;left:-2px;right:-2px;top:-7px;height:7px;border-radius:5px 5px 0 0;background:#6b4a12}" +
    ".bt-label{position:absolute;inset:6px 5px;display:flex;align-items:center;justify-content:center;text-align:center;color:#3a2307;font-weight:700;line-height:1.12;overflow-wrap:anywhere;hyphens:auto;transition:opacity .2s;z-index:2;font-size:14px}" +
    ".bt-label.is-m{font-size:12.5px}.bt-label.is-s{font-size:11px}.bt-label.is-xs{font-size:10px}" +
    ".bt-plat.is-hidden .bt-label{color:transparent}.bt-plat.is-hidden .bt-label::after{content:'?';color:#6b4a12;font-size:30px;position:absolute}" +
    ".bt-key{position:absolute;bottom:-20px;left:0;right:0;text-align:center;font-size:11px;color:var(--muted);font-weight:600}" +
    ".bt-plat.is-sel .bt-flap{filter:brightness(1.12) drop-shadow(0 0 8px rgba(46,201,192,.9))}" +
    ".bt-plat.is-open .bt-flap.l{transform:rotateY(-108deg);filter:brightness(.55)}.bt-plat.is-open .bt-flap.r{transform:rotateY(108deg);filter:brightness(.55)}" +
    ".bt-plat.is-open .bt-label{opacity:0}" +
    ".bt-plat.is-right .bt-flap{background:linear-gradient(180deg,#bff5d8,#5ecf9a);border-color:#1f6b45}" +
    ".bt-plat.is-right .bt-label{color:#0f3d26}" +
    ".bt-plat.is-right{animation:bt-glow 1s ease-in-out 2}" +
    "@keyframes bt-glow{50%{filter:drop-shadow(0 0 14px rgba(94,207,154,.95))}}" +
    ".bt-plat:not(:disabled):hover .bt-flap{filter:brightness(1.08)}" +
    ".bt-plat:focus-visible{outline:3px solid var(--teal);outline-offset:4px;border-radius:12px}" +
    ".bt-pop{position:absolute;z-index:6;font:800 1.6rem/1 var(--font-sans);color:var(--gold);text-shadow:0 2px 0 #5e3d07;animation:bt-up 1.3s ease-out forwards;pointer-events:none}" +
    ".bt-pop.is-fail{color:var(--coral-soft);text-shadow:0 2px 0 #4a0d14;font-size:1.3rem}" +
    "@keyframes bt-up{from{transform:translateY(0);opacity:1}to{transform:translateY(-60px);opacity:0}}" +
    ".bt-overlay{position:absolute;inset:0;z-index:8;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;text-align:center;padding:16px;background:rgba(11,7,24,.55);backdrop-filter:blur(2px)}" +
    ".bt-overlay p{margin:0;max-width:30rem;color:var(--gold-soft)}" +
    ".bt-listen{font-size:1.15rem;padding:14px 22px;border-radius:999px}" +
    ".bt-genre{display:inline-block;padding:3px 10px;border-radius:999px;background:rgba(46,201,192,.15);color:var(--teal-soft);font-weight:700;font-size:.85rem;letter-spacing:.02em}" +
    ".bt-eq{display:inline-flex;gap:2px;align-items:flex-end;height:16px}.bt-eq i{width:3px;background:var(--teal);border-radius:2px;height:30%;animation:bt-eq .7s ease-in-out infinite alternate}" +
    ".bt-eq i:nth-child(2){animation-delay:.15s}.bt-eq i:nth-child(3){animation-delay:.3s}.bt-eq i:nth-child(4){animation-delay:.08s}.bt-eq i:nth-child(5){animation-delay:.22s}" +
    ".bt.is-quiet .bt-eq i{animation:none;height:20%}" +
    "@keyframes bt-eq{to{height:100%}}" +
    ".bt-msg{margin:10px auto 0;max-width:760px;padding:10px 12px;border-radius:12px;background:rgba(255,255,255,.05);border:1px solid var(--line);min-height:44px}" +
    ".bt-msg.is-ok{border-color:rgba(94,207,154,.55);background:rgba(94,207,154,.10)}" +
    ".bt-msg.is-ko{border-color:rgba(239,107,120,.55);background:rgba(239,107,120,.10)}" +
    ".bt-msg p{margin:0 0 8px}.bt-msg p:last-child{margin-bottom:0}" +
    ".bt-help{font-size:.85rem;color:var(--muted);text-align:center;margin:8px 0 0}" +
    ".bt-resume{position:absolute;right:10px;top:10px;z-index:7}" +
    ".bt-dots{display:inline-flex;gap:4px}.bt-dots i{width:10px;height:10px;border-radius:50%;background:rgba(255,255,255,.15)}" +
    ".bt-dots i.ok{background:var(--ok)}.bt-dots i.ko{background:var(--coral)}.bt-dots i.cur{outline:2px solid var(--gold)}" +
    ".bt-final{text-align:center;padding:18px 8px}.bt-final h3{margin:.2em 0;font-size:1.5rem}" +
    ".bt-final .big{font:800 2.6rem/1 var(--font-sans);color:var(--gold)}" +
    "@media (max-width:520px){.bt-stage{height:310px}.bt-plats{top:168px}.bt-plat{height:100px}.bt-ledge{top:92px}.bt-girl{width:56px;height:74px;margin-left:-28px;top:18px}}";
  function injectCss() {
    if (typeof document === "undefined" || document.getElementById("bt-css")) return;
    var st = document.createElement("style");
    st.id = "bt-css";
    st.textContent = CSS;
    document.head.appendChild(st);
  }
  function labelClass(t) {
    var n = String(t || "").length;
    return n > 30 ? " is-xs" : n > 20 ? " is-s" : n > 12 ? " is-m" : "";
  }

  /* ——— Montaggio ——— */
  function mount(container, ctx) {
    var game = ctx.game || {};
    var data = game.data || {};
    var bank = bankOf(game);
    if (!bank || !bank.items || !bank.items.length) {
      container.innerHTML = '<div class="scaffold"><h3>' + esc(game.title || "Botole Musicali") + "</h3><p>Le canzoni di questa puntata arriveranno a breve.</p></div>";
      return { getState: function () { return { engine: "botole", placeholder: true }; }, destroy: function () { container.innerHTML = ""; } };
    }
    injectCss();
    var state = validState(ctx.savedState && ctx.savedState.engineState)
      ? ctx.savedState.engineState
      : createState(data, { playerName: ctx.playerName || "", bank: bank });
    var R = num(data, "rounds"), LIMIT = num(data, "limitSec");
    var destroyed = false, tickId = 0, timers = [], loadToken = 0, swipedAt = 0;
    var audio = null, pausedByUs = false, lastPaused = false, stopAt = 0;

    function persist() { if (typeof ctx.onProgress === "function") ctx.onProgress(); }
    function elapsed() { return typeof ctx.getElapsedMs === "function" ? ctx.getElapsedMs() : 0; }
    function later(fn, ms) { var id = setTimeout(function () { if (!destroyed) fn(); }, ms); timers.push(id); return id; }
    function clearTimers() {
      if (tickId) clearInterval(tickId); tickId = 0;
      timers.forEach(clearTimeout); timers = [];
    }
    function isPaused() {
      return !!(container.closest && container.closest(".is-paused")) || (typeof document !== "undefined" && document.hidden);
    }
    function getAudio() {
      if (!audio) {
        audio = new Audio();
        audio.preload = "auto";
        audio.setAttribute("playsinline", "");
        audio.volume = Math.max(0, Math.min(1, num(data, "volume")));
        engines.botole.lastAudio = audio;   /* solo per i test automatici */
      }
      return audio;
    }
    function stopAudio(fade) {
      if (!audio) return;
      var a = audio;
      if (!fade) { try { a.pause(); } catch (e) {} return; }
      var v = a.volume, n = 0;
      var id = setInterval(function () {
        n++; a.volume = Math.max(0, v * (1 - n / 6));
        if (n >= 6) { clearInterval(id); try { a.pause(); } catch (e) {} a.volume = v; }
      }, 40);
    }
    function finish() {
      clearTimers(); stopAudio(false);
      if (typeof ctx.freezeTimer === "function") ctx.freezeTimer();
      persist();
      if (typeof ctx.onComplete === "function") ctx.onComplete(scoreFromState(state, data, elapsed()));
    }

    function dotsHtml() {
      var h = "";
      for (var i = 0; i < R; i++) {
        var l = state.log[i];
        h += "<i class=\"" + (l ? (l.ok ? "ok" : "ko") : (i === state.round ? "cur" : "")) + "\"></i>";
      }
      return '<span class="bt-dots" aria-label="canzoni">' + h + "</span>";
    }
    function hudHtml(item) {
      return '<div class="bt-hud">' +
        '<span class="bt-chip">🎵 ' + Math.min(state.round + 1, R) + "/" + R + "</span>" +
        '<span class="bt-chip">⭐ <strong id="bt-pts">' + state.points + "</strong> punti</span>" +
        dotsHtml() +
        (item && item.g ? '<span class="bt-genre">' + esc(item.g) + "</span>" : "") +
        '<div class="bt-clock" id="bt-clock">' + EQ_HTML + '<div class="bt-clock-bar"><i id="bt-clock-fill"></i></div><span class="bt-clock-num" id="bt-clock-num">' + LIMIT + "</span></div>" +
      "</div>";
    }
    function stageHtml(item, hidden) {
      var plats = item.o.map(function (t, i) {
        return '<button type="button" class="bt-plat' + (hidden ? " is-hidden" : "") + '" data-i="' + i + '" aria-label="' + (hidden ? "piattaforma " + (i + 1) : esc(t)) + '"' + (hidden ? " disabled" : "") + ">" +
          '<span class="bt-pit"></span><span class="bt-flap l"></span><span class="bt-flap r"></span>' +
          '<span class="bt-label' + labelClass(t) + '">' + (hidden ? "" : esc(t)) + "</span>" +
          '<span class="bt-key">' + (i + 1) + "</span></button>";
      }).join("");
      return '<div class="bt-stage" id="bt-stage">' +
        '<span class="bt-spot l"></span><span class="bt-spot r"></span>' +
        '<span class="bt-ledge"></span>' +
        '<div class="bt-girl" id="bt-girl">' + GIRL_SVG + "</div>" +
        '<div class="bt-plats" id="bt-plats">' + plats + "</div>" +
      "</div>";
    }
    function placeGirl(pos, onPlatform) {
      var g = container.querySelector("#bt-girl"); if (!g) return;
      g.style.left = (pos < 0 ? 50 : POS_X[pos]) + "%";
      if (onPlatform) {
        var st = container.querySelector("#bt-stage"), pl = container.querySelector(".bt-plat");
        if (st && pl) g.style.top = (pl.getBoundingClientRect().top - st.getBoundingClientRect().top - g.offsetHeight + 4) + "px";
      } else g.style.top = "";
      var ps = container.querySelectorAll(".bt-plat");
      for (var i = 0; i < ps.length; i++) ps[i].classList.toggle("is-sel", i === pos);
    }
    function pop(text, pos, fail) {
      var st = container.querySelector("#bt-stage"); if (!st) return;
      var p = document.createElement("div");
      p.className = "bt-pop" + (fail ? " is-fail" : "");
      p.textContent = text;
      p.style.left = "calc(" + (pos < 0 ? 50 : POS_X[pos]) + "% - 1.2em)";
      p.style.top = "120px";
      st.appendChild(p);
      later(function () { if (p.parentNode) p.parentNode.removeChild(p); }, 1400);
    }
    function setMsg(html, cls) {
      var m = container.querySelector("#bt-msg");
      if (m) { m.className = "bt-msg" + (cls ? " " + cls : ""); m.innerHTML = html; }
    }

    /* ——— fase: pronta (in attesa del tocco «Ascolta») ——— */
    function renderReady(note) {
      clearTimers();
      var item = currentItem(state, bank);
      if (!item || !state.cur) { renderDone(); return; }
      container.innerHTML =
        '<div class="bt is-quiet" data-phase="ready">' + hudHtml(item) +
          '<div style="position:relative">' + stageHtml(item, true) +
            '<div class="bt-overlay" id="bt-ready">' +
              (note ? "<p>" + note + "</p>" : "") +
              "<p>Canzone <strong>" + (state.round + 1) + " di " + R + "</strong>" + (item.g ? " · " + esc(item.g) : "") + ". Quando tocchi parte la musica e i titoli compaiono sulle piattaforme: hai <strong>" + LIMIT + " secondi</strong>.</p>" +
              '<button type="button" class="btn btn-primary bt-listen" id="bt-listen">▶ Ascolta la canzone</button>' +
            "</div>" +
          "</div>" +
          '<div class="bt-msg" id="bt-msg"><p>🎧 Alza il volume! Scegli il titolo giusto: tocca la piattaforma, oppure sposta l\'omina con le frecce ← → (o col dito, scorrendo) e salta con ↓ / Invio.</p></div>' +
        "</div>";
      placeGirl(-1);
      container.querySelector("#bt-listen").addEventListener("click", function (ev) { startListening(ev.currentTarget); });
    }

    function startListening(btn) {
      ctxAudio();
      var item = findItem(bank, state.cur && state.cur.id);
      if (!item) return;
      var a = getAudio();
      /* Sblocco autoplay (iOS): dentro il tocco faccio suonare un attimo di silenzio sullo stesso elemento audio. */
      try { a.src = silentWav(); var pp = a.play(); if (pp && pp.catch) pp.catch(function () {}); } catch (e) {}
      if (btn) { btn.disabled = true; btn.textContent = "⏳ Carico l'anteprima…"; }
      var token = ++loadToken;
      var failed = false;
      function fail(reason) {
        if (failed || token !== loadToken || destroyed) return;
        failed = true;
        state.net.fail += 1;
        try { a.pause(); } catch (e) {}
        skipSong(state, bank, data, reason);
        persist();
        if (state.complete) { renderDone(); return; }
        renderReady("😕 Questa anteprima non si carica: passo a una canzone di riserva, <strong>senza penalità</strong>.");
      }
      var guard = later(function () { fail("timeout"); }, num(data, "loadTimeoutSec") * 1000);
      resolvePreview(item, data).then(function (res) {
        if (token !== loadToken || destroyed) return;
        state.net[res.via] = (state.net[res.via] || 0) + 1;
        state.lastVia = res.via;
        var off = state.cur.offset || 0;
        a.onerror = function () { fail("audio"); };
        a.onplaying = function () {
          if (token !== loadToken || destroyed || failed) return;
          clearTimeout(guard);
          a.onplaying = null;
          if (state.phase === "ready" || (state.phase === "play" && state.cur.start != null)) {
            var resumed = state.phase === "play";
            startPlaying(state, elapsed());
            persist();
            if (!resumed) renderPlay(); else { var rb = container.querySelector("#bt-resume"); if (rb) rb.remove(); var b = container.querySelector(".bt"); if (b) b.classList.remove("is-quiet"); }
          }
        };
        a.src = res.url;
        try { a.load(); } catch (e) {}
        var seek = function () {
          a.removeEventListener("loadedmetadata", seek);
          var startAt = off;
          if (state.phase === "play" && state.cur.start != null) startAt = off + Math.max(0, (elapsed() - state.cur.start) / 1000);
          try { if (isFinite(a.duration) && startAt > a.duration - 3) startAt = Math.max(0, a.duration - LIMIT - 1); a.currentTime = startAt; } catch (e) {}
        };
        a.addEventListener("loadedmetadata", seek);
        var p = a.play();
        if (p && p.catch) p.catch(function (e) {
          if (e && e.name === "NotAllowedError") {
            /* Il browser vuole un altro tocco: rimetto il pulsante. */
            clearTimeout(guard);
            if (btn) { btn.disabled = false; btn.textContent = "▶ Tocca ancora per ascoltare"; }
            return;
          }
          if (e && e.name === "AbortError") return;
          fail("play");
        });
      }).catch(function () { fail("lookup"); });
    }

    /* ——— fase: ascolto e scelta ——— */
    function renderPlay() {
      clearTimers();
      var item = findItem(bank, state.cur.id);
      var needResume = !audio || audio.paused;
      container.innerHTML =
        '<div class="bt' + (needResume ? " is-quiet" : "") + '" data-phase="play">' + hudHtml(item) +
          '<div style="position:relative">' + stageHtml(item, false) +
            (needResume ? '<button type="button" class="btn btn-primary bt-resume" id="bt-resume">▶ Riprendi l\'ascolto</button>' : "") +
          "</div>" +
          '<div class="bt-msg" id="bt-msg"><p>🎧 Che canzone è? Salta sulla piattaforma giusta prima che finisca il tempo!</p></div>' +
          '<p class="bt-help">Tocca una piattaforma · frecce ← → e ↓ o Invio · oppure scorri col dito ← → e giù</p>' +
        "</div>";
      placeGirl(state.pos);
      var girl = container.querySelector("#bt-girl"); if (girl) girl.classList.add("is-dance");
      bindPlay();
      var rb = container.querySelector("#bt-resume");
      if (rb) rb.addEventListener("click", function () { startListening(null); rb.disabled = true; rb.textContent = "⏳"; });
      tick();
      tickId = setInterval(tick, 100);
    }
    function bindPlay() {
      var plats = container.querySelector("#bt-plats");
      plats.addEventListener("click", function (ev) {
        var b = ev.target.closest && ev.target.closest(".bt-plat");
        if (!b || state.phase !== "play" || Date.now() - swipedAt < 350) return;
        commit(Number(b.getAttribute("data-i")));
      });
      var st = container.querySelector("#bt-stage"), sx = 0, sy = 0, down = false;
      st.addEventListener("pointerdown", function (ev) { down = true; sx = ev.clientX; sy = ev.clientY; });
      st.addEventListener("pointerup", function (ev) {
        if (!down) return; down = false;
        if (state.phase !== "play") return;
        var dx = ev.clientX - sx, dy = ev.clientY - sy;
        if (Math.abs(dx) > 30 && Math.abs(dx) > Math.abs(dy)) { swipedAt = Date.now(); move(dx > 0 ? 1 : -1); }
        else if (dy > 40 && dy > Math.abs(dx)) { swipedAt = Date.now(); if (state.pos >= 0) commit(state.pos); }
      });
    }
    function move(dir) {
      if (state.phase !== "play") return;
      if (state.pos < 0) state.pos = dir > 0 ? 2 : 1;
      else state.pos = Math.max(0, Math.min(3, state.pos + dir));
      placeGirl(state.pos);
    }
    function onKey(ev) {
      if (destroyed || state.phase !== "play" || isPaused()) return;
      var t = ev.target && ev.target.tagName;
      if (t === "INPUT" || t === "TEXTAREA") return;
      if (ev.key === "ArrowLeft") { ev.preventDefault(); move(-1); }
      else if (ev.key === "ArrowRight") { ev.preventDefault(); move(1); }
      else if (ev.key === "ArrowDown" || ev.key === "Enter" || ev.key === " ") { if (state.pos >= 0) { ev.preventDefault(); commit(state.pos); } }
      else if (/^[1-4]$/.test(ev.key)) { ev.preventDefault(); commit(Number(ev.key) - 1); }
    }
    if (typeof document !== "undefined") document.addEventListener("keydown", onKey);

    function tick() {
      if (destroyed || state.phase !== "play" || !state.cur) return;
      var paused = isPaused();
      if (audio) {
        if (paused && !audio.paused) { pausedByUs = true; try { audio.pause(); } catch (e) {} }
        else if (!paused && pausedByUs && audio.paused) {
          pausedByUs = false;
          var p = audio.play(); if (p && p.catch) p.catch(function () { renderPlay(); });
        }
      }
      if (state.cur.start == null) return;
      var rem = LIMIT * 1000 - (elapsed() - state.cur.start);
      var fill = container.querySelector("#bt-clock-fill"), numEl = container.querySelector("#bt-clock-num"), clock = container.querySelector("#bt-clock");
      if (fill) fill.style.width = (Math.max(0, Math.min(1, rem / (LIMIT * 1000))) * 100).toFixed(1) + "%";
      if (numEl) numEl.textContent = String(Math.max(0, Math.ceil(rem / 1000)));
      if (clock) clock.classList.toggle("is-hot", rem <= 5000);
      if (rem <= 0) commit(-1);
    }

    function commit(idx) {
      if (state.phase !== "play") return;
      if (state.cur.start == null) return;
      if (tickId) clearInterval(tickId); tickId = 0;
      var landPos = idx >= 0 ? idx : state.pos;
      var res = answer(state, bank, idx, elapsed(), data);
      if (!res) return;
      persist();
      stopAudio(true);
      var plats = container.querySelectorAll(".bt-plat");
      for (var i = 0; i < plats.length; i++) plats[i].disabled = true;
      var girl = container.querySelector("#bt-girl");
      if (girl) girl.classList.remove("is-dance");
      var clock = container.querySelector("#bt-clock"); if (clock) clock.classList.remove("is-hot");
      var bt = container.querySelector(".bt"); if (bt) bt.classList.add("is-quiet");
      if (landPos >= 0) { placeGirl(landPos, true); }
      later(function () {
        if (res.ok) {
          plats[landPos].classList.add("is-right");
          if (girl) girl.classList.add("is-happy");
          tone([523, 659, 784, 1047], 0.08);
          pop("+" + res.pts, landPos);
        } else {
          /* Si apre la botola sotto di lei (con il tempo scaduto si aprono tutte quelle sbagliate). */
          for (var j = 0; j < plats.length; j++) {
            if (j === res.right) continue;
            if (j === landPos || landPos < 0 || res.timeout) plats[j].classList.add("is-open");
          }
          soundFall();
          if (girl) { girl.classList.add("is-falling"); }
          pop(res.timeout ? "Tempo!" : "Aaah!", landPos, true);
          later(function () { if (res.right >= 0 && plats[res.right]) plats[res.right].classList.add("is-right"); }, 700);
        }
        later(function () { paintFeedback(res); }, res.ok ? 600 : 1150);
      }, landPos >= 0 ? 380 : 50);
    }

    function revealHtml(item) {
      var artist = decode(item.a, item.id, data);
      var r = rightIndex(item);
      return "«" + esc(item.o[r]) + "»" + (artist ? " · " + esc(artist) : "");
    }
    function paintFeedback(res) {
      var item = res.item || findItem(bank, state.cur.id);
      var last = state.round + 1 >= R;
      var msg = res.ok
        ? "<p>✔ Giusto! <strong>+" + res.pts + " punti</strong> (" + num(data, "basePoints") + " + " + (res.pts - num(data, "basePoints")) + " di velocità). Era " + revealHtml(item) + ".</p>"
        : res.timeout
          ? "<p>⏱ Tempo scaduto: giù nella botola! Era " + revealHtml(item) + ".</p>"
          : "<p>✘ Botola! Non era quella. Era " + revealHtml(item) + ".</p>";
      setMsg(msg + '<button type="button" class="btn btn-primary" id="bt-next">' + (last ? "Vedi il risultato 🏁" : "Prossima canzone ▶") + "</button>", res.ok ? "is-ok" : "is-ko");
      var pts = container.querySelector("#bt-pts"); if (pts) pts.textContent = String(state.points);
      var dots = container.querySelector(".bt-dots"); if (dots) dots.outerHTML = dotsHtml();
      var nx = container.querySelector("#bt-next");
      if (nx) {
        nx.addEventListener("click", function () {
          nextRound(state, bank, data);
          persist();
          if (state.complete) { renderDone(); finish(); return; }
          renderReady();
        });
        try { nx.focus({ preventScroll: true }); } catch (e) {}
      }
    }

    function renderDone(withButton) {
      clearTimers(); stopAudio(false);
      state.complete = true; state.phase = "done";
      container.innerHTML =
        '<div class="bt bt-final" data-phase="done">' +
          "<h3>🏁 Fine delle botole!</h3>" +
          '<p class="big">' + state.points + " punti</p>" +
          "<p>" + state.right + " titoli giusti su " + R + " · " + state.falls + (state.falls === 1 ? " caduta" : " cadute") + " nella botola</p>" +
          dotsHtml() +
          (withButton ? '<p><button type="button" class="btn btn-primary" id="bt-done">Vedi il risultato 🏁</button></p>' : "") +
        "</div>";
      var d = container.querySelector("#bt-done");
      if (d) d.addEventListener("click", finish);
    }

    function resume() {
      if (state.complete || state.phase === "done") { renderDone(true); return; }
      if (state.phase === "play" && state.cur && state.cur.start != null) { renderPlay(); return; }
      if (state.phase === "feedback" && state.cur) {
        var item = findItem(bank, state.cur.id);
        renderPlay();
        clearTimers();
        var plats = container.querySelectorAll(".bt-plat");
        for (var i = 0; i < plats.length; i++) plats[i].disabled = true;
        var r = rightIndex(item); if (r >= 0) plats[r].classList.add("is-right");
        var rb = container.querySelector("#bt-resume"); if (rb) rb.remove();
        paintFeedback({ ok: state.cur.ok, timeout: state.cur.timeout, item: item, pts: state.cur.pts, right: r });
        return;
      }
      if (!state.cur || state.phase === "intro") prepareRound(state, bank, data);
      else { state.cur.start = null; state.phase = "ready"; }
      persist();
      if (state.complete) { renderDone(true); return; }
      renderReady();
    }
    resume();

    return {
      getState: function () { return state; },
      destroy: function () {
        destroyed = true; clearTimers(); loadToken++;
        if (typeof document !== "undefined") document.removeEventListener("keydown", onKey);
        if (audio) { try { audio.pause(); audio.removeAttribute("src"); audio.load(); } catch (e) {} }
        container.innerHTML = "";
      }
    };
  }

  engines.botole = {
    id: "botole",
    ready: true,
    DEFAULTS: DEFAULTS,
    assignSlot: assignSlot,
    deckFor: deckFor,
    findItem: findItem,
    isCorrect: isCorrect,
    rightIndex: rightIndex,
    decode: decode,
    encode: encode,
    offsetFor: offsetFor,
    createState: createState,
    validState: validState,
    prepareRound: prepareRound,
    startPlaying: startPlaying,
    skipSong: skipSong,
    pointsFor: pointsFor,
    answer: answer,
    nextRound: nextRound,
    scoreFromState: scoreFromState,
    maxPoints: maxPoints,
    resolvePreview: resolvePreview,
    mount: mount
  };
})(typeof window !== "undefined" ? window : globalThis);
