/**
 * Bowling · Strike d'Asia (bonus del 23 dicembre, spostato dal 22).
 *
 * Tre tiri. Si trascina all'indietro e si rilascia (dito o mouse): la direzione è opposta al
 * trascinamento e la forza è la lunghezza. La palla rotola su una corsia con 10 birilli
 * (piccola fisica con un pizzico di casualità: l'effetto sulla palla cambia a ogni tiro).
 * I birilli abbattuti scelgono il livello della domanda a risposta multipla (4 scelte, conto alla rovescia):
 *   0 birilli (canale) → domanda di consolazione, 1 punto
 *   1–3 → facile · 4–6 → media · 7–9 → difficile  (punti = birilli, se la risposta è giusta)
 *   10 (strike) → domanda bonus molto difficile, 20 punti
 * Risposta sbagliata o tempo scaduto = 0 punti. Classifica: punti (max 60), a parità tempo netto.
 *
 * DOMANDE DIVERSE PER OGNI GIOCATRICE: a ogni giocatrice è assegnato uno «slot» (0–29) e a ogni slot
 * spetta un MAZZETTO PRIVATO senza elementi in comune con gli altri slot:
 *   consolazione 1 · facile 2 · media 2 · difficile 2 · strike 1 (= 8 domande su 260).
 * Se in un livello finiscono le domande del mazzetto (es. tre tiri nella stessa fascia) si pesca dal mazzetto
 * dello STESSO slot nel livello più vicino: i punti restano quelli dei birilli, ma nessuna domanda è condivisa.
 * Lo slot si ricava dal nickname (data.slotOverrides > data.slotRoster > hash sugli slot liberi):
 * vedi README, sezione Bowling. Le risposte giuste nel file delle domande sono solo impronte (hash).
 *
 * Contratto window.GameEngines.bowling:
 *   mount(container, { game, playerName, savedState, getElapsedMs, freezeTimer, onProgress, onComplete })
 *     → { getState(), destroy() }
 */
(function (root) {
  "use strict";
  var engines = root.GameEngines || (root.GameEngines = {});
  var Core = root.PiattaformaCore;
  var STATE_VERSION = 1;

  var TIERS = ["consolazione", "facile", "media", "difficile", "strike"];
  var TIER_LABEL = {
    consolazione: "di consolazione",
    facile: "facile",
    media: "media",
    difficile: "difficile",
    strike: "STRIKE · bonus"
  };
  var DECK = { consolazione: 1, facile: 2, media: 2, difficile: 2, strike: 1 };
  var FALLBACK = {
    consolazione: ["facile", "media", "difficile", "strike"],
    facile: ["media", "consolazione", "difficile", "strike"],
    media: ["facile", "difficile", "consolazione", "strike"],
    difficile: ["media", "facile", "strike", "consolazione"],
    strike: ["difficile", "media", "facile", "consolazione"]
  };
  var DEFAULTS = { throws: 3, slots: 30, limits: { consolazione: 15, facile: 15, media: 15, difficile: 15, strike: 20 } };
  var MAX_POINTS = 60;

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  /* ——— Fisica semplificata (unità di corsia: la corsia è larga 100, lunga ~260) ——— */
  var W = {
    PIN_R: 3.2, BALL_R: 5.0,
    Y_PINS: 200, ROW_DY: 10.4, PIN_DX: 12,
    Y_END: 258, GUTTER: 45.5,
    MAX_ANGLE: 0.38,                 /* ±21,8° */
    V_MIN: 52, V_MAX: 142,
    DT: 1 / 240, STEPS_PER_FRAME: 4, MAX_STEPS: 240 * 7
  };

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  function layoutPins() {
    var pins = [];
    for (var r = 0; r < 4; r++) {
      for (var k = 0; k <= r; k++) {
        pins.push({ x: 50 + (k - r / 2) * W.PIN_DX, y: W.Y_PINS + r * W.ROW_DY });
      }
    }
    return pins;
  }

  /**
   * Simula un tiro. params: { angle (rad, + = destra), power (0..1), seed }.
   * Restituisce { frames:[[bx,by,bgone, x0,y0,d0, ... x9,y9,d9]...], pins (abbattuti 0–10), gutter, v }.
   * Deterministico a parità di params. 60 frame al secondo.
   */
  function simulate(params) {
    var rng = Core.mulberry32((params.seed >>> 0) || 1);
    var pw = clamp(Number(params.power) || 0, 0, 1);
    var ang = clamp(Number(params.angle) || 0, -W.MAX_ANGLE, W.MAX_ANGLE);
    ang += (rng() - 0.5) * 0.02 * (0.4 + pw);                 /* tremolio della mano */
    var v = W.V_MIN + (W.V_MAX - W.V_MIN) * pw;
    var ball = { x: 50, y: W.BALL_R, vx: v * Math.sin(ang), vy: v * Math.cos(ang), gone: false, gutter: false };
    var tFly = (W.Y_PINS - 22) / Math.max(20, ball.vy);
    var hook = (rng() * 2 - 1) * (4 + 9 * pw);                 /* effetto: spostamento laterale casuale */
    var ax = 2 * hook / (tFly * tFly);
    var lay = layoutPins();
    var pins = lay.map(function (p, i) {
      return { x: p.x, y: p.y, vx: 0, vy: 0, down: false, downStep: -1, dir: 1, thr: 6 + rng() * 10, i: i };
    });
    var frames = [];
    var step, moving, quiet = 0;

    function frame() {
      var f = [ball.x, ball.y, ball.gone ? 1 : 0];
      for (var i = 0; i < pins.length; i++) f.push(pins[i].x, pins[i].y, pins[i].down ? 1 : 0);
      frames.push(f);
    }
    function knock(p, dirx) {
      if (!p.down) { p.down = true; p.downStep = frames.length; p.dir = dirx >= 0 ? 1 : -1; }
    }
    function collide(a, b, ma, mb, e, onHit) {
      var dx = b.x - a.x, dy = b.y - a.y;
      var rr = a.r + b.r;
      var d2 = dx * dx + dy * dy;
      if (d2 >= rr * rr || d2 === 0) return;
      var d = Math.sqrt(d2);
      var nx = dx / d, ny = dy / d;
      var rvx = b.vx - a.vx, rvy = b.vy - a.vy;
      var vn = rvx * nx + rvy * ny;               /* < 0: si avvicinano */
      var overlap = rr - d;
      var tm = ma + mb;
      a.x -= nx * overlap * (mb / tm); a.y -= ny * overlap * (mb / tm);
      b.x += nx * overlap * (ma / tm); b.y += ny * overlap * (ma / tm);
      if (vn >= 0) return;
      var jitter = (rng() - 0.5) * 0.18;           /* piccola casualità sull'urto */
      var cs = Math.cos(jitter), sn = Math.sin(jitter);
      var jx = nx * cs - ny * sn, jy = nx * sn + ny * cs;
      var j = -(1 + e) * vn / (1 / ma + 1 / mb);
      a.vx -= (j * jx) / ma; a.vy -= (j * jy) / ma;
      b.vx += (j * jx) / mb; b.vy += (j * jy) / mb;
      if (onHit) onHit(-vn);
    }

    frame();
    for (step = 1; step <= W.MAX_STEPS; step++) {
      if (!ball.gone) {
        if (!ball.gutter && ball.y < W.Y_PINS - 24) ball.vx += ax * W.DT;
        ball.x += ball.vx * W.DT; ball.y += ball.vy * W.DT;
        if (!ball.gutter && Math.abs(ball.x - 50) > W.GUTTER) {
          ball.gutter = true; ball.vx = 0; ball.x = 50 + (ball.x > 50 ? 1 : -1) * (W.GUTTER + 4.5);
        }
        if (ball.gutter) ball.x = 50 + (ball.x > 50 ? 1 : -1) * (W.GUTTER + 4.5);
        ball.vx *= Math.exp(-0.25 * W.DT); ball.vy *= Math.exp(-0.25 * W.DT);
        if (ball.y > W.Y_END + 14) ball.gone = true;
      }
      moving = false;
      for (var i = 0; i < pins.length; i++) {
        var p = pins[i];
        var sp = Math.abs(p.vx) + Math.abs(p.vy);
        if (sp > 0.05) {
          p.x += p.vx * W.DT; p.y += p.vy * W.DT;
          var k = p.down ? 1.8 : 16;
          var f = Math.exp(-k * W.DT);
          p.vx *= f; p.vy *= f;
          if (p.x < 3) { p.x = 3; p.vx = Math.abs(p.vx) * 0.45; }
          if (p.x > 97) { p.x = 97; p.vx = -Math.abs(p.vx) * 0.45; }
          if (p.y > W.Y_END) { p.y = W.Y_END; p.vy = -Math.abs(p.vy) * 0.35; }
          if (sp > 4) moving = true;
        }
      }
      /* palla ↔ birilli */
      if (!ball.gone && !ball.gutter) {
        for (var a = 0; a < pins.length; a++) {
          (function (pin) {
            var A = { x: ball.x, y: ball.y, vx: ball.vx, vy: ball.vy, r: W.BALL_R };
            var B = { x: pin.x, y: pin.y, vx: pin.vx, vy: pin.vy, r: W.PIN_R };
            var dx = B.x - A.x, dy = B.y - A.y;
            if (dx * dx + dy * dy >= (A.r + B.r) * (A.r + B.r)) return;
            collide(A, B, 5.5, 1, 0.7, function () { knock(pin, B.vx - 0 + (pin.x - ball.x)); });
            ball.x = A.x; ball.y = A.y; ball.vx = A.vx; ball.vy = A.vy;
            pin.x = B.x; pin.y = B.y; pin.vx = B.vx; pin.vy = B.vy;
          })(pins[a]);
        }
      }
      /* birilli ↔ birilli */
      for (var m = 0; m < pins.length; m++) {
        for (var n = m + 1; n < pins.length; n++) {
          var pa = pins[m], pb = pins[n];
          var ddx = pb.x - pa.x, ddy = pb.y - pa.y;
          if (ddx * ddx + ddy * ddy >= 4 * W.PIN_R * W.PIN_R) continue;
          if (!pa.down && !pb.down) continue;
          (function (P, Q) {
            var A = { x: P.x, y: P.y, vx: P.vx, vy: P.vy, r: W.PIN_R };
            var B = { x: Q.x, y: Q.y, vx: Q.vx, vy: Q.vy, r: W.PIN_R };
            collide(A, B, 1, 1, 0.62, function (vn) {
              if (!P.down && vn > P.thr) knock(P, A.x - B.x);
              if (!Q.down && vn > Q.thr) knock(Q, B.x - A.x);
            });
            P.x = A.x; P.y = A.y; P.vx = A.vx; P.vy = A.vy;
            Q.x = B.x; Q.y = B.y; Q.vx = B.vx; Q.vy = B.vy;
          })(pa, pb);
        }
      }
      if (step % W.STEPS_PER_FRAME === 0) {
        frame();
        if (ball.gone && !moving) { quiet++; if (quiet > 20) break; } else quiet = 0;
      }
    }
    frame();
    var down = 0;
    for (var q = 0; q < pins.length; q++) if (pins[q].down) down++;
    return {
      frames: frames,
      pins: down,
      gutter: ball.gutter,
      speed: Math.round(v),
      downSteps: pins.map(function (p) { return p.down ? p.downStep : -1; }),
      dirs: pins.map(function (p) { return p.dir; })
    };
  }

  /* ——— Livelli, punti, domande ——— */
  function tierForPins(n) {
    n = Math.max(0, Math.min(10, Math.round(Number(n) || 0)));
    if (n === 0) return "consolazione";
    if (n <= 3) return "facile";
    if (n <= 6) return "media";
    if (n <= 9) return "difficile";
    return "strike";
  }
  function pointsForPins(n) {
    n = Math.max(0, Math.min(10, Math.round(Number(n) || 0)));
    return n === 0 ? 1 : (n === 10 ? 20 : n);
  }
  function limitFor(data, tier) {
    var l = (data && data.limits) || DEFAULTS.limits;
    return Number(l[tier]) || DEFAULTS.limits[tier];
  }

  function bankOf(game) {
    var d = game && game.data;
    return (d && d.bank) || root.BowlingDomande || null;
  }
  function tierList(bank, tier) {
    return (bank && bank.tiers && bank.tiers[tier]) || [];
  }

  var permCache = {};
  /** Permutazione fissa (uguale per tutte) degli indici di un livello: così i mazzetti non seguono l'ordine degli argomenti. */
  function tierPerm(n, tier) {
    var key = tier + ":" + n;
    if (!permCache[key]) {
      var idx = [];
      for (var i = 0; i < n; i++) idx.push(i);
      permCache[key] = Core.shuffle(idx, Core.mulberry32(Core.hashString("bowling-" + tier)));
    }
    return permCache[key];
  }

  /** Mazzetto privato dello slot per un livello (le domande, in ordine di pesca). */
  function deckFor(bank, slot, tier) {
    var list = tierList(bank, tier);
    var perm = tierPerm(list.length, tier);
    var d = DECK[tier];
    var out = [];
    for (var k = 0; k < d; k++) {
      var at = slot * d + k;
      if (at < perm.length) out.push(list[perm[at]]);
    }
    return out;
  }

  function slotCount(data) {
    return Math.max(1, Number(data && data.slots) || DEFAULTS.slots);
  }

  /**
   * Slot (0-based) della giocatrice: 1) slotOverrides {"nickname": numero 1-based},
   * 2) slotRoster {"<hash del nickname>": slot 0-based} (elenco da tools/bowling_slots.py),
   * 3) hash del nickname tra gli slot ancora liberi (non in roster né in override).
   */
  function assignSlot(playerName, data) {
    var n = slotCount(data);
    var key = Core.normalizeNickname(playerName);
    var h = Core.hashString(key);
    var ov = (data && data.slotOverrides) || {};
    var taken = {};
    var found = -1;
    Object.keys(ov).forEach(function (name) {
      var s = Math.max(0, Math.min(n - 1, (Number(ov[name]) || 1) - 1));
      taken[s] = true;
      if (Core.normalizeNickname(name) === key) found = s;
    });
    if (found >= 0) return found;
    var roster = (data && data.slotRoster) || {};
    if (roster[String(h)] != null) return Math.max(0, Number(roster[String(h)]) % n);
    Object.keys(roster).forEach(function (k) { taken[Number(roster[k]) % n] = true; });
    var free = [];
    for (var s = 0; s < n; s++) if (!taken[s]) free.push(s);
    return free.length ? free[h % free.length] : h % n;
  }

  /** Pesca la prossima domanda del mazzetto (con ripiego sui livelli vicini). Aggiorna state.used. */
  function drawQuestion(state, bank, tier) {
    var order = [tier].concat(FALLBACK[tier] || []);
    state.used = state.used || {};
    for (var i = 0; i < order.length; i++) {
      var t = order[i];
      var deck = deckFor(bank, state.slot, t);
      var used = state.used[t] || 0;
      if (used < deck.length) {
        state.used[t] = used + 1;
        return { tier: t, q: deck[used] };
      }
    }
    /* Non dovrebbe succedere (3 tiri ≤ 8 domande): ultima spiaggia, domanda del livello scelta per hash. */
    var list = tierList(bank, tier);
    return list.length ? { tier: tier, q: list[(state.slot + (state.i || 0)) % list.length] } : null;
  }

  function isCorrect(q, idx) {
    if (!q || idx == null || idx < 0 || idx >= q.o.length) return false;
    if (q.h != null) return Core.hashString(q.id + "|" + q.o[idx]) === q.h;
    return q.ok === idx;
  }
  function findQuestion(bank, id) {
    for (var t = 0; t < TIERS.length; t++) {
      var list = tierList(bank, TIERS[t]);
      for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    }
    return null;
  }

  /* ——— Stato ——— */
  function createState(data, opts) {
    opts = opts || {};
    return {
      engine: "bowling",
      v: STATE_VERSION,
      slot: assignSlot(opts.playerName || "", data),
      phase: "aim",
      i: 0,
      throws: [],
      used: {},
      qStart: 0,
      points: 0,
      complete: false
    };
  }
  function validState(saved) {
    return !!(saved && saved.engine === "bowling" && saved.v === STATE_VERSION &&
      typeof saved.slot === "number" && Array.isArray(saved.throws) && saved.used && typeof saved.i === "number");
  }
  function totalThrows(data) { return Number(data && data.throws) || DEFAULTS.throws; }

  /** Registra il tiro appena lanciato (prima dell'animazione: il risultato resta salvato). */
  function registerThrow(state, params, pins) {
    var tier = tierForPins(pins);
    state.throws[state.i] = {
      angle: params.angle, power: params.power, seed: params.seed,
      pins: pins, tier: tier, pts: pointsForPins(pins),
      qid: null, qtier: null, ans: null, ok: null, timeout: false, got: 0, usedMs: 0
    };
    state.phase = "rolling";
    return state.throws[state.i];
  }
  /** Passa alla domanda del tiro corrente. */
  function showQuestion(state, bank, elapsedMs) {
    var t = state.throws[state.i];
    if (!t) return null;
    if (!t.qid) {
      var d = drawQuestion(state, bank, t.tier);
      if (!d) return null;
      t.qid = d.q.id;
      t.qtier = d.tier;
    }
    state.phase = "question";
    state.qStart = elapsedMs || 0;
    return findQuestion(bank, t.qid);
  }
  /** idx = scelta (0–3) oppure -1 per tempo scaduto. */
  function answerQuestion(state, bank, idx, elapsedMs, total) {
    var t = state.throws[state.i];
    if (!t || state.phase !== "question") return null;
    var q = findQuestion(bank, t.qid);
    var timeout = idx == null || idx < 0;
    var ok = !timeout && isCorrect(q, idx);
    t.ans = timeout ? -1 : idx;
    t.timeout = timeout;
    t.ok = ok;
    t.got = ok ? t.pts : 0;
    t.usedMs = Math.max(0, (elapsedMs || 0) - (state.qStart || 0));
    state.points = state.throws.reduce(function (s, x) { return s + (x && x.got ? x.got : 0); }, 0);
    state.phase = "feedback";
    if (state.i >= (total || DEFAULTS.throws) - 1) state.complete = true;
    return { ok: ok, timeout: timeout, got: t.got, question: q };
  }
  function goNext(state, total) {
    if (state.phase !== "feedback" || state.complete) return false;
    if (state.i >= (total || DEFAULTS.throws) - 1) return false;
    state.i += 1;
    state.phase = "aim";
    return true;
  }

  function scoreFromState(state, data, elapsedMs) {
    var th = (state.throws || []).filter(Boolean);
    var points = th.reduce(function (s, x) { return s + (x.got || 0); }, 0);
    var right = th.filter(function (x) { return x.ok; }).length;
    var base = Core.computeScore({
      scoringMode: "bowling",
      elapsedMs: elapsedMs || 0,
      risposteEsatte: points,
      totaleDomande: MAX_POINTS,
      errori: th.length - right
    });
    return Object.assign(base, {
      bowling: true,
      punti: points,
      birilli: th.map(function (x) { return x.pins; }),
      giuste: right,
      strike: th.filter(function (x) { return x.pins === 10; }).length,
      slot: state.slot,
      completato: !!state.complete
    });
  }

  /* ——— Disegno della corsia ——— */
  var CAN_RATIO = 1.18;   /* altezza / larghezza della tela */

  function makeProjector(w, h) {
    var kx = w * 0.9 / 100;
    return function (x, y) {
      var d = Math.max(0, Math.min(1.1, y / 262));
      var s = 1 - 0.47 * d;
      return { x: w / 2 + (x - 50) * s * kx, y: h * 0.955 - d * h * 0.815, s: s, k: kx };
    };
  }

  function drawLane(g, w, h, P) {
    g.clearRect(0, 0, w, h);
    /* fondo sala */
    var bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, "#1a1033"); bg.addColorStop(1, "#2a1550");
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    /* corsia */
    var y0 = 0, y1 = 262;
    var a = P(50 - 50, y0), b = P(50 + 50, y0), c = P(50 + 50, y1), d = P(50 - 50, y1);
    function poly(pts, fill) {
      g.beginPath(); g.moveTo(pts[0].x, pts[0].y);
      for (var i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
      g.closePath(); g.fillStyle = fill; g.fill();
    }
    /* canaline */
    poly([P(0, y0), P(4.5, y0), P(4.5, y1), P(0, y1)], "#241338");
    poly([P(95.5, y0), P(100, y0), P(100, y1), P(95.5, y1)], "#241338");
    /* parquet */
    var wood = g.createLinearGradient(0, h, 0, 0);
    wood.addColorStop(0, "#f2c27d"); wood.addColorStop(0.55, "#d9a05b"); wood.addColorStop(1, "#b97f3e");
    poly([P(4.5, y0), P(95.5, y0), P(95.5, y1), P(4.5, y1)], wood);
    /* assi del parquet */
    g.strokeStyle = "rgba(120,70,20,0.22)"; g.lineWidth = 1;
    for (var k = 1; k < 12; k++) {
      var xx = 4.5 + k * (91 / 12);
      var p0 = P(xx, y0), p1 = P(xx, y1);
      g.beginPath(); g.moveTo(p0.x, p0.y); g.lineTo(p1.x, p1.y); g.stroke();
    }
    /* frecce e punti di mira */
    g.fillStyle = "rgba(90,40,10,0.55)";
    [[50, 78], [38, 66], [62, 66], [26, 54], [74, 54], [14, 42], [86, 42]].forEach(function (pt) {
      var q = P(pt[0], pt[1]); var sz = 3.4 * q.k * q.s;
      g.beginPath(); g.moveTo(q.x, q.y - sz * 1.5); g.lineTo(q.x - sz, q.y + sz * 0.8); g.lineTo(q.x + sz, q.y + sz * 0.8); g.closePath(); g.fill();
    });
    /* linea di foul */
    var f0 = P(4.5, 14), f1 = P(95.5, 14);
    g.strokeStyle = "rgba(255,255,255,0.8)"; g.lineWidth = 2;
    g.beginPath(); g.moveTo(f0.x, f0.y); g.lineTo(f1.x, f1.y); g.stroke();
    /* fossa in fondo */
    var pit = g.createLinearGradient(0, d.y, 0, d.y - h * 0.18);
    pit.addColorStop(0, "#120a22"); pit.addColorStop(1, "#05030b");
    var e0 = P(4.5, 238), e1 = P(95.5, 238), e2 = P(95.5, 270), e3 = P(4.5, 270);
    g.beginPath(); g.moveTo(e0.x, e0.y); g.lineTo(e1.x, e1.y); g.lineTo(e2.x, e2.y); g.lineTo(e3.x, e3.y); g.closePath();
    g.fillStyle = pit; g.fill();
    g.strokeStyle = "rgba(255,255,255,0.12)"; g.lineWidth = 1; g.stroke();
  }

  function drawPin(g, p, k, s, angle, alpha) {
    var w = 2 * W.PIN_R * k * s * 1.35;
    var hh = w * 2.55;
    g.save();
    g.globalAlpha = alpha;
    g.translate(p.x, p.y);
    g.rotate(angle);
    /* ombra */
    g.fillStyle = "rgba(0,0,0,0.25)";
    g.beginPath(); g.ellipse(0, 0, w * 0.5, w * 0.17, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#fffdf6"; g.strokeStyle = "rgba(60,40,60,0.55)"; g.lineWidth = Math.max(1, w * 0.05);
    g.beginPath(); g.ellipse(0, -hh * 0.33, w * 0.47, hh * 0.31, 0, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillRect(-w * 0.17, -hh * 0.78, w * 0.34, hh * 0.3);
    g.beginPath(); g.arc(0, -hh * 0.84, w * 0.24, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = "#d7263d";
    g.fillRect(-w * 0.2, -hh * 0.69, w * 0.4, hh * 0.05);
    g.fillRect(-w * 0.2, -hh * 0.61, w * 0.4, hh * 0.035);
    g.restore();
  }

  function drawBall(g, b, k, s) {
    var r = W.BALL_R * k * s;
    var grad = g.createRadialGradient(b.x - r * 0.35, b.y - r * 0.4, r * 0.1, b.x, b.y, r);
    grad.addColorStop(0, "#ffe9a8"); grad.addColorStop(0.18, "#8b3fd1"); grad.addColorStop(1, "#2a0f55");
    g.fillStyle = "rgba(0,0,0,0.3)";
    g.beginPath(); g.ellipse(b.x + r * 0.12, b.y + r * 0.45, r * 0.95, r * 0.38, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = grad;
    g.beginPath(); g.arc(b.x, b.y - r * 0.15, r, 0, Math.PI * 2); g.fill();
    g.fillStyle = "rgba(10,0,30,0.85)";
    [[-0.28, -0.42], [0.1, -0.5], [-0.05, -0.15]].forEach(function (o) {
      g.beginPath(); g.arc(b.x + o[0] * r, b.y - r * 0.15 + o[1] * r * 0.8, r * 0.1, 0, Math.PI * 2); g.fill();
    });
  }

  /** Disegna un fotogramma (frame = array della simulazione) o la scena iniziale (frame null). */
  function drawScene(g, w, h, frame, idx, sim, aim) {
    var P = makeProjector(w, h);
    drawLane(g, w, h, P);
    var lay = layoutPins();
    var items = [];
    for (var i = 0; i < 10; i++) {
      var x = frame ? frame[3 + i * 3] : lay[i].x;
      var y = frame ? frame[4 + i * 3] : lay[i].y;
      var down = frame ? frame[5 + i * 3] : 0;
      items.push({ i: i, x: x, y: y, down: down });
    }
    items.sort(function (a, b) { return b.y - a.y; });
    items.forEach(function (it) {
      var p = P(it.x, it.y);
      var ang = 0, alpha = 1;
      if (it.down && sim) {
        var t = Math.max(0, (idx - sim.downSteps[it.i]) / 60);
        ang = Math.min(1, t / 0.28) * (Math.PI / 2) * sim.dirs[it.i];
        alpha = 0.82;
      }
      drawPin(g, p, p.k, p.s, ang, alpha);
    });
    var bp = frame ? { x: frame[0], y: frame[1], gone: frame[2] } : { x: 50, y: W.BALL_R, gone: 0 };
    if (!bp.gone || (frame && frame[1] < W.Y_END + 14)) {
      var pr = P(bp.x, bp.y);
      if (aim && aim.dragging) {
        /* traiettoria prevista (puntini) */
        var ang2 = aim.angle;
        g.save();
        g.setLineDash([2, 7]); g.lineCap = "round"; g.lineWidth = 3;
        g.strokeStyle = aim.power > 0.35 ? "rgba(255,255,255,0.9)" : "rgba(255,255,255,0.5)";
        g.beginPath();
        var q0 = P(50, 14); g.moveTo(q0.x, q0.y);
        var steps = 18;
        for (var s2 = 1; s2 <= steps; s2++) {
          var yy = 14 + (W.Y_PINS + 20 - 14) * s2 / steps;
          var xx = 50 + Math.tan(ang2) * (yy - 14);
          var qq = P(xx, yy); g.lineTo(qq.x, qq.y);
        }
        g.stroke();
        g.restore();
      }
      drawBall(g, P(bp.x, bp.y), pr.k, pr.s);
    }
  }

  function mount(container, ctx) {
    var game = ctx.game || {};
    var data = game.data || {};
    var bank = bankOf(game);
    if (!bank) {
      container.innerHTML = '<div class="scaffold"><h3>' + esc(game.title || "Bowling") + "</h3><p>Le domande di questa puntata arriveranno a breve.</p></div>";
      return { getState: function () { return { engine: "bowling", placeholder: true }; }, destroy: function () { container.innerHTML = ""; } };
    }
    var TOTAL = totalThrows(data);
    var state = validState(ctx.savedState && ctx.savedState.engineState)
      ? ctx.savedState.engineState
      : createState(data, { playerName: ctx.playerName || "" });
    var destroyed = false;
    var raf = 0, tickId = 0, showTimer = 0;
    var canvas = null, g = null, cw = 0, ch = 0;
    var aim = { dragging: false, valid: false, angle: 0, power: 0, sx: 0, sy: 0 };
    var sim = null, animStart = 0;
    var resizeHandler = null;

    function persist() { if (typeof ctx.onProgress === "function") ctx.onProgress(); }
    function elapsed() { return typeof ctx.getElapsedMs === "function" ? ctx.getElapsedMs() : 0; }
    function clearTimers() {
      if (raf) cancelAnimationFrame(raf); raf = 0;
      if (tickId) clearInterval(tickId); tickId = 0;
      if (showTimer) clearTimeout(showTimer); showTimer = 0;
    }

    function topHtml() {
      var chips = "";
      for (var i = 0; i < TOTAL; i++) {
        var t = state.throws[i];
        var cls = "bw-chip";
        var txt = "Tiro " + (i + 1);
        if (t && t.ok != null) {
          cls += t.ok ? " is-ok" : " is-bad";
          txt = (t.pins === 10 ? "STRIKE" : t.pins + (t.pins === 1 ? " birillo" : " birilli")) + " · " + (t.ok ? "+" + t.got : "0");
        } else if (t) {
          cls += " is-now"; txt = t.pins + (t.pins === 1 ? " birillo" : " birilli");
        } else if (i === state.i) cls += " is-now";
        chips += '<span class="' + cls + '">' + esc(txt) + "</span>";
      }
      return '<div class="bw-top">' +
        '<p class="bw-kicker">Tiro ' + Math.min(TOTAL, state.i + 1) + " di " + TOTAL + "</p>" +
        '<p class="bw-score" id="bw-score">Punti: <strong>' + state.points + "</strong></p>" +
        "</div>" +
        '<div class="bw-chips">' + chips + "</div>";
    }

    /* ——— fase: mira e tiro ——— */
    function renderAim(afterBanner) {
      clearTimers();
      container.innerHTML =
        '<div class="bw" data-phase="aim">' + topHtml() +
          '<div class="bw-stage" id="bw-stage">' +
            '<canvas class="bw-canvas" id="bw-canvas" aria-label="Corsia da bowling con dieci birilli"></canvas>' +
            '<div class="bw-banner" id="bw-banner" hidden></div>' +
          "</div>" +
          '<div class="bw-power" aria-hidden="true"><span class="bw-power-label">Forza</span>' +
            '<div class="bw-power-bar"><i id="bw-power-fill"></i><b class="bw-sweet"></b></div>' +
            '<span class="bw-power-val" id="bw-power-val">0%</span></div>' +
          '<p class="bw-hint" id="bw-hint">Trascina all\'indietro e rilascia: la palla parte nella direzione opposta. Punta ai birilli centrali, con forza media o alta.</p>' +
        "</div>";
      canvas = container.querySelector("#bw-canvas");
      setupCanvas();
      bindCanvas();
      drawIdle();
    }

    function setupCanvas() {
      var stage = container.querySelector("#bw-stage");
      var w = Math.max(240, Math.min(460, stage ? stage.clientWidth || 360 : 360));
      var h = Math.round(w * CAN_RATIO);
      var dpr = Math.min(2, (root.devicePixelRatio || 1));
      canvas.style.width = w + "px";
      canvas.style.height = h + "px";
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      g = canvas.getContext("2d");
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      cw = w; ch = h;
      if (!resizeHandler) {
        resizeHandler = function () {
          if (destroyed || !canvas || !canvas.isConnected) return;
          setupCanvas();
          if (sim) drawAnimFrame(Math.min(sim.frames.length - 1, Math.floor((performance.now() - animStart) / 16.667)));
          else drawIdle();
        };
        root.addEventListener("resize", resizeHandler);
      }
    }

    function drawIdle() { if (g) drawScene(g, cw, ch, null, 0, null, aim.dragging ? aim : null); }
    function drawAnimFrame(i) { if (g && sim) drawScene(g, cw, ch, sim.frames[i], i, sim, null); }

    function pointerPos(ev) {
      var r = canvas.getBoundingClientRect();
      return { x: ev.clientX - r.left, y: ev.clientY - r.top };
    }

    function updateAim(ev) {
      var p = pointerPos(ev);
      var dx = p.x - aim.sx, dy = p.y - aim.sy;
      var len = Math.sqrt(dx * dx + dy * dy);
      var lmax = ch * 0.34;
      aim.valid = (dy > 10) && len > 22;
      aim.angle = Math.max(-W.MAX_ANGLE, Math.min(W.MAX_ANGLE, Math.atan2(-dx, Math.max(dy, 1))));
      aim.power = Math.max(0, Math.min(1, (len - 22) / (lmax - 22)));
      var fill = container.querySelector("#bw-power-fill");
      var val = container.querySelector("#bw-power-val");
      if (fill) fill.style.width = Math.round(aim.power * 100) + "%";
      if (val) val.textContent = Math.round(aim.power * 100) + "%";
      drawIdle();
    }

    function bindCanvas() {
      canvas.style.touchAction = "none";
      canvas.addEventListener("pointerdown", function (ev) {
        if (state.phase !== "aim" || aim.dragging) return;
        ev.preventDefault();
        var p = pointerPos(ev);
        aim.dragging = true; aim.sx = p.x; aim.sy = p.y; aim.valid = false; aim.power = 0; aim.angle = 0;
        try { canvas.setPointerCapture(ev.pointerId); } catch (e) { /* ok */ }
        updateAim(ev);
      });
      canvas.addEventListener("pointermove", function (ev) {
        if (!aim.dragging) return;
        ev.preventDefault();
        updateAim(ev);
      });
      function end(ev, cancel) {
        if (!aim.dragging) return;
        aim.dragging = false;
        var ok = aim.valid && !cancel && state.phase === "aim";
        var hint = container.querySelector("#bw-hint");
        var fill = container.querySelector("#bw-power-fill");
        var val = container.querySelector("#bw-power-val");
        if (fill) fill.style.width = "0%";
        if (val) val.textContent = "0%";
        if (!ok) {
          if (hint && !cancel) hint.textContent = "Trascina di più, verso il basso: poi rilascia per tirare.";
          drawIdle();
          return;
        }
        launch({ angle: aim.angle, power: aim.power, seed: ((Math.random() * 4294967295) >>> 0) || 1 });
      }
      canvas.addEventListener("pointerup", function (ev) { end(ev, false); });
      canvas.addEventListener("pointercancel", function (ev) { end(ev, true); });
      canvas.addEventListener("contextmenu", function (ev) { ev.preventDefault(); });
    }

    function launch(params) {
      registerThrow(state, params, 0);              /* provvisorio: i birilli arrivano dalla simulazione */
      sim = simulate(params);
      var t = state.throws[state.i];
      t.pins = sim.pins; t.tier = tierForPins(sim.pins); t.pts = pointsForPins(sim.pins);
      persist();
      var hint = container.querySelector("#bw-hint");
      if (hint) hint.textContent = "…";
      animStart = performance.now();
      var n = sim.frames.length;
      function loop() {
        if (destroyed) return;
        var i = Math.floor((performance.now() - animStart) / 16.667);
        if (i >= n - 1) { drawAnimFrame(n - 1); rollEnded(); return; }
        drawAnimFrame(i);
        raf = requestAnimationFrame(loop);
      }
      raf = requestAnimationFrame(loop);
    }

    function bannerText(pins) {
      if (pins === 10) return "STRIKE! 🎳🎉 Domanda bonus da 20 punti";
      if (pins === 0) return "Canale… 0 birilli. Domanda di consolazione da 1 punto";
      return pins + (pins === 1 ? " birillo" : " birilli") + "! Domanda " + TIER_LABEL[tierForPins(pins)] + " da " + pointsForPins(pins) + (pointsForPins(pins) === 1 ? " punto" : " punti");
    }

    function rollEnded() {
      raf = 0;
      var t = state.throws[state.i];
      state.phase = "shown";
      persist();
      var b = container.querySelector("#bw-banner");
      if (b) {
        b.hidden = false;
        b.className = "bw-banner" + (t.pins === 10 ? " is-strike" : (t.pins === 0 ? " is-gutter" : ""));
        b.textContent = bannerText(t.pins);
      }
      showTimer = setTimeout(function () { if (!destroyed) gotoQuestion(); }, 1700);
    }

    function gotoQuestion() {
      var q = showQuestion(state, bank, elapsed());
      persist();
      renderQuestion(q);
    }

    /* ——— fase: domanda a tempo ——— */
    function renderQuestion(q) {
      clearTimers();
      var t = state.throws[state.i];
      if (!q) { container.innerHTML = "<p>Domanda non trovata.</p>"; return; }
      var tier = t.tier;
      var limit = limitFor(data, tier);
      var opts = q.o.map(function (o, i) {
        return '<button type="button" class="bw-opt" data-i="' + i + '"><span class="bw-letter">' + "ABCD".charAt(i) + "</span><span class=\"bw-opt-txt\">" + esc(o) + "</span></button>";
      }).join("");
      var done = state.phase === "feedback";
      container.innerHTML =
        '<div class="bw" data-phase="question">' + topHtml() +
          '<div class="bw-qcard is-' + tier + '">' +
            '<p class="bw-qtier">' + (t.pins === 10 ? "🎳 STRIKE!" : "🎳 " + t.pins + (t.pins === 1 ? " birillo" : " birilli")) +
              " · domanda " + esc(TIER_LABEL[tier]) + " · vale <strong>" + t.pts + (t.pts === 1 ? " punto" : " punti") + "</strong></p>" +
            '<div class="bw-clock" id="bw-clock"><div class="bw-clock-bar"><i id="bw-clock-fill"></i></div><span class="bw-clock-num" id="bw-clock-num">' + limit + "</span></div>" +
            '<p class="bw-qtema">' + esc(q.t || "") + "</p>" +
            '<h3 class="bw-q" id="bw-q">' + esc(q.q) + "</h3>" +
            '<div class="bw-opts" id="bw-opts">' + opts + "</div>" +
            '<div class="bw-feedback" id="bw-feedback"></div>' +
          "</div>" +
        "</div>";
      var box = container.querySelector(".bw-qcard");
      box.addEventListener("click", function (ev) {
        var btn = ev.target && ev.target.closest ? ev.target.closest(".bw-opt") : null;
        if (btn && state.phase === "question") { choose(Number(btn.getAttribute("data-i")), q); return; }
        if (ev.target && ev.target.closest && ev.target.closest("#bw-next")) {
          if (goNext(state, TOTAL)) { persist(); sim = null; renderAim(); }
          return;
        }
        if (ev.target && ev.target.closest && ev.target.closest("#bw-done")) {
          if (typeof ctx.onComplete === "function") ctx.onComplete(scoreFromState(state, data, elapsed()));
        }
      });
      ["copy", "cut", "contextmenu"].forEach(function (n) { box.addEventListener(n, function (e) { e.preventDefault(); }); });
      if (done) { paintFeedback(q); return; }
      tickClock(limit);
      tickId = setInterval(function () { tickClock(limit); }, 100);
    }

    function remainingMs(limit) {
      return limit * 1000 - (elapsed() - (state.qStart || 0));
    }
    function tickClock(limit) {
      if (destroyed || state.phase !== "question") return;
      var rem = remainingMs(limit);
      var fill = container.querySelector("#bw-clock-fill");
      var num = container.querySelector("#bw-clock-num");
      var clock = container.querySelector("#bw-clock");
      var frac = Math.max(0, Math.min(1, rem / (limit * 1000)));
      if (fill) fill.style.width = (frac * 100).toFixed(1) + "%";
      if (num) num.textContent = String(Math.max(0, Math.ceil(rem / 1000)));
      if (clock) clock.classList.toggle("is-hot", rem <= 5000);
      if (rem <= 0) choose(-1, findQuestion(bank, state.throws[state.i].qid));
    }

    function choose(idx, q) {
      if (state.phase !== "question") return;
      if (tickId) clearInterval(tickId); tickId = 0;
      var res = answerQuestion(state, bank, idx, elapsed(), TOTAL);
      if (!res) return;
      if (state.complete && typeof ctx.freezeTimer === "function") ctx.freezeTimer();
      persist();
      paintFeedback(q);
    }

    function paintFeedback(q) {
      var t = state.throws[state.i];
      var btns = container.querySelectorAll(".bw-opt");
      var rightIdx = -1;
      for (var i = 0; i < q.o.length; i++) if (isCorrect(q, i)) rightIdx = i;
      for (var j = 0; j < btns.length; j++) {
        btns[j].disabled = true;
        if (j === rightIdx) btns[j].classList.add("is-right");
        else if (j === t.ans) btns[j].classList.add("is-wrong");
      }
      var clock = container.querySelector("#bw-clock");
      if (clock) clock.classList.add("is-stop");
      var last = state.complete;
      var msg = t.ok
        ? '<p class="bw-res is-pass">✔ Giusto! <strong>+' + t.got + (t.got === 1 ? " punto" : " punti") + "</strong></p>"
        : t.timeout
          ? '<p class="bw-res is-fail">⏱ Tempo scaduto: 0 punti. Era «' + esc(q.o[rightIdx]) + "».</p>"
          : '<p class="bw-res is-fail">✘ Non era quella: 0 punti. Era «' + esc(q.o[rightIdx]) + "».</p>";
      var fb = container.querySelector("#bw-feedback");
      if (fb) fb.innerHTML = msg + (last
        ? '<button type="button" class="btn btn-primary bw-go" id="bw-done">Vedi il risultato</button>'
        : '<button type="button" class="btn btn-primary bw-go" id="bw-next">Tiro successivo →</button>');
      var sc = container.querySelector("#bw-score");
      if (sc) sc.innerHTML = "Punti: <strong>" + state.points + "</strong>";
    }

    /* ——— ripresa dopo ricarica ——— */
    function resume() {
      var t = state.throws[state.i];
      if (state.phase === "aim" || !t) { state.phase = "aim"; renderAim(); return; }
      /* l'animazione non si rivede: il risultato del tiro è già salvato, si passa alla domanda */
      if (state.phase === "rolling" || state.phase === "shown") { gotoQuestion(); return; }
      var q = findQuestion(bank, t.qid);
      if (state.phase === "question" || state.phase === "feedback") { renderQuestion(q); return; }
      renderAim();
    }
    resume();

    return {
      getState: function () { return state; },
      destroy: function () {
        destroyed = true;
        clearTimers();
        if (resizeHandler) root.removeEventListener("resize", resizeHandler);
        container.innerHTML = "";
      }
    };
  }

  engines.bowling = {
    id: "bowling",
    ready: true,
    TIERS: TIERS,
    DECK: DECK,
    MAX_POINTS: MAX_POINTS,
    simulate: simulate,
    layoutPins: layoutPins,
    tierForPins: tierForPins,
    pointsForPins: pointsForPins,
    assignSlot: assignSlot,
    deckFor: deckFor,
    drawQuestion: drawQuestion,
    isCorrect: isCorrect,
    createState: createState,
    validState: validState,
    registerThrow: registerThrow,
    showQuestion: showQuestion,
    answerQuestion: answerQuestion,
    goNext: goNext,
    scoreFromState: scoreFromState,
    mount: mount
  };
})(typeof window !== "undefined" ? window : globalThis);
