/**
 * Emoji-rebus · Che canzone è? (bonus del 16 dicembre).
 *
 * Sette rebus di canzoni K-pop in emoji, uno alla volta. Per ognuno si sceglie
 * il titolo da un elenco di 14 (le 7 giuste + 7 intruse) e poi il gruppo dai
 * 30 del gioco dei dadi. Stellina ⭐ solo se titolo E gruppo sono giusti.
 *
 * L'ordine dei 7 rebus e dei 14 titoli è diverso per ogni giocatrice
 * (seme = nickname + puntata), stabile al ricaricamento e salvato nello stato.
 *
 * Classifica: 1) titoli giusti, 2) stelline, 3) a parità il tempo netto.
 * Nessun audio. Anti-copia leggero sul rebus.
 *
 * Contratto window.GameEngines.musica:
 *   mount(container, { game, playerName, savedState, getElapsedMs, onProgress, onComplete })
 *     → { getState(), destroy() }
 */
(function (root) {
  "use strict";
  var engines = root.GameEngines || (root.GameEngines = {});
  var Core = root.PiattaformaCore;
  var STATE_VERSION = 1;

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function nickKey(playerName, gameId, extra) {
    return Core.hashString(Core.normalizeNickname(playerName) + "|" + gameId + (extra ? "|" + extra : ""));
  }

  function itemMap(list) {
    var m = {};
    (list || []).forEach(function (x) { if (x && x.id) m[x.id] = x; });
    return m;
  }

  function titleList(data) {
    return ((data && data.titoli) || []).slice();
  }

  function rebusList(data) {
    return ((data && data.rebus) || []).slice();
  }

  function groupList(data) {
    var g = (data && data.gruppi && data.gruppi.length) ? data.gruppi.slice() : [];
    return g.sort(function (a, b) { return String(a).localeCompare(String(b), "en", { sensitivity: "base" }); });
  }

  /** Ordine dei 7 rebus: diverso per giocatrice, stabile. */
  function shuffledRebusIds(data, playerName, gameId) {
    var ids = rebusList(data).map(function (r) { return r.id; });
    return Core.shuffle(ids, Core.mulberry32(nickKey(playerName, gameId)));
  }

  /** Ordine dei 14 titoli: diverso per giocatrice, stabile (seme distinto). */
  function shuffledTitleIds(data, playerName, gameId) {
    var ids = titleList(data).map(function (t) { return t.id; });
    return Core.shuffle(ids, Core.mulberry32(nickKey(playerName, gameId, "titoli")));
  }

  function createState(data, opts) {
    opts = opts || {};
    var player = opts.playerName || "";
    var gameId = opts.gameId || "";
    return {
      engine: "musica",
      kind: "rebus",
      v: STATE_VERSION,
      order: shuffledRebusIds(data, player, gameId),
      titles: shuffledTitleIds(data, player, gameId),
      i: 0,
      pickTitle: null,
      pickGroup: null,
      answers: [],
      complete: false
    };
  }

  function validState(saved, data) {
    var n = rebusList(data).length;
    var t = titleList(data).length;
    return !!(saved && saved.engine === "musica" && saved.kind === "rebus" && saved.v === STATE_VERSION &&
      Array.isArray(saved.order) && saved.order.length === n &&
      Array.isArray(saved.titles) && saved.titles.length === t &&
      Array.isArray(saved.answers));
  }

  function currentRebus(state, data) {
    var id = state.order[state.i];
    return itemMap(rebusList(data))[id] || null;
  }

  function canConfirm(state) {
    var cur = state.answers[state.i];
    return !state.complete && !cur && !!state.pickTitle && !!state.pickGroup;
  }

  /** Conferma titolo + gruppo del rebus corrente. */
  function confirm(state, data) {
    if (!canConfirm(state)) return { ok: false, reason: "not_ready" };
    var item = currentRebus(state, data);
    if (!item) return { ok: false, reason: "missing" };
    var titleOk = state.pickTitle === item.titleId;
    var star = titleOk && state.pickGroup === item.groupId;
    var ans = {
      rebusId: item.id,
      titleId: state.pickTitle,
      groupId: state.pickGroup,
      titleOk: titleOk,
      star: star
    };
    state.answers[state.i] = ans;
    state.pickTitle = null;
    state.pickGroup = null;
    if (state.answers.length >= state.order.length && state.order.every(function (_, idx) { return !!state.answers[idx]; })) {
      state.complete = true;
    }
    return { ok: true, titleOk: titleOk, star: star, complete: state.complete, answer: ans };
  }

  function goNext(state) {
    if (state.complete) return false;
    if (!state.answers[state.i]) return false;
    if (state.i >= state.order.length - 1) return false;
    state.i += 1;
    state.pickTitle = null;
    state.pickGroup = null;
    return true;
  }

  function scoreFromState(state, data, elapsedMs) {
    var total = (state.order && state.order.length) || rebusList(data).length;
    var titles = 0;
    var stars = 0;
    (state.answers || []).forEach(function (a) {
      if (a && a.titleOk) titles += 1;
      if (a && a.star) stars += 1;
    });
    var errori = Math.max(0, (state.answers || []).filter(Boolean).length - titles);
    var base = Core.computeScore({
      scoringMode: "rebus",
      elapsedMs: elapsedMs || 0,
      risposteEsatte: titles,
      totaleDomande: total,
      errori: errori,
      stelle: stars
    });
    return Object.assign(base, {
      rebus: true,
      titoliGiusti: titles,
      stelle: stars,
      completato: !!state.complete
    });
  }

  function hasRebusData(data) {
    return !!(data && Array.isArray(data.rebus) && data.rebus.length && Array.isArray(data.titoli) && data.titoli.length);
  }

  function mountScaffold(container, game) {
    container.innerHTML =
      '<div class="scaffold">' +
        '<p class="scaffold-kicker">' + (game && game.type === "bonus" ? "Gioco bonus" : "Gioco normale") + " · motore pronto</p>" +
        "<h3>" + esc((game && game.title) || "Bonus musicale") + "</h3>" +
        "<p>I contenuti di questa puntata arriveranno a breve.</p>" +
      "</div>";
    return {
      getState: function () { return { engine: "musica", placeholder: true }; },
      destroy: function () { container.innerHTML = ""; }
    };
  }

  function mount(container, ctx) {
    var game = ctx.game || {};
    var data = game.data || {};
    if (!hasRebusData(data)) return mountScaffold(container, game);

    var titlesById = itemMap(titleList(data));
    var rebusById = itemMap(rebusList(data));
    var groups = groupList(data);
    var state = validState(ctx.savedState && ctx.savedState.engineState, data)
      ? ctx.savedState.engineState
      : createState(data, { playerName: ctx.playerName || "", gameId: game.id || "" });
    var destroyed = false;
    var lastResult = null;

    if (state.answers[state.i]) {
      lastResult = {
        titleOk: !!state.answers[state.i].titleOk,
        star: !!state.answers[state.i].star,
        complete: !!state.complete
      };
    }

    function persist() {
      if (typeof ctx.onProgress === "function") ctx.onProgress();
    }

    function elapsed() {
      return typeof ctx.getElapsedMs === "function" ? ctx.getElapsedMs() : 0;
    }

    function scoreLine() {
      var sc = scoreFromState(state, data, elapsed());
      return sc.titoliGiusti + "/" + sc.totaleDomande + " titoli · ⭐ " + sc.stelle;
    }

    function titleButtons() {
      var locked = !!state.answers[state.i];
      var pick = locked ? state.answers[state.i].titleId : state.pickTitle;
      return state.titles.map(function (id) {
        var t = titlesById[id];
        if (!t) return "";
        var cls = "rb-choice" + (pick === id ? " is-pick" : "");
        return '<button type="button" class="' + cls + '" data-title="' + esc(id) + '"' + (locked ? " disabled" : "") + ">" +
          esc(t.titolo) + "</button>";
      }).join("");
    }

    function groupButtons() {
      var locked = !!state.answers[state.i];
      var pick = locked ? state.answers[state.i].groupId : state.pickGroup;
      return groups.map(function (g) {
        var cls = "rb-group" + (pick === g ? " is-pick" : "");
        return '<button type="button" class="' + cls + '" data-group="' + esc(g) + '"' + (locked ? " disabled" : "") + ">" +
          esc(g) + "</button>";
      }).join("");
    }

    function feedbackHtml() {
      if (!lastResult || !state.answers[state.i]) return "";
      var ans = state.answers[state.i];
      var item = rebusById[ans.rebusId];
      var rightTitle = item && titlesById[item.titleId] ? titlesById[item.titleId].titolo : "";
      var rightGroup = item ? item.groupId : "";
      var isLast = state.i >= state.order.length - 1;
      var body;
      if (ans.star) {
        body = '<p class="rb-res is-pass">⭐ Stellina! Era <strong>' + esc(rightTitle) + "</strong> di <strong>" + esc(rightGroup) + "</strong>.</p>";
      } else if (ans.titleOk) {
        body = '<p class="rb-res is-mid">Titolo giusto: <strong>' + esc(rightTitle) + "</strong>. Il gruppo però era <strong>" + esc(rightGroup) + "</strong>: niente stellina.</p>";
      } else {
        body = '<p class="rb-res is-fail">Non era quella. Il rebus era <strong>' + esc(rightTitle) + "</strong> di <strong>" + esc(rightGroup) + "</strong>.</p>";
      }
      return '<div class="rb-feedback">' + body +
        (isLast || state.complete
          ? '<button type="button" class="btn btn-primary" id="rb-done">Vedi il risultato</button>'
          : '<button type="button" class="btn btn-primary" id="rb-next">Rebus successivo →</button>') +
        "</div>";
    }

    function render() {
      if (destroyed) return;
      var item = currentRebus(state, data);
      if (!item) { container.innerHTML = "<p>Rebus non trovato.</p>"; return; }
      var answered = !!state.answers[state.i];
      var showGroups = answered || !!state.pickTitle;
      container.innerHTML =
        '<div class="rebus" data-rebus="1">' +
          '<div class="rb-top">' +
            '<p class="rb-kicker">Rebus ' + (state.i + 1) + " di " + state.order.length + "</p>" +
            '<p class="rb-score" id="rb-score">' + esc(scoreLine()) + "</p>" +
          "</div>" +
          '<div class="rb-card">' +
            '<p class="rb-ask">Che canzone è?</p>' +
            '<div class="rb-emoji" id="rb-emoji" role="img" aria-label="Rebus di emoji">' + esc(item.emoji) + "</div>" +
            '<p class="rb-step"><strong>1. Scegli il titolo</strong> tra queste 14 canzoni.</p>' +
            '<div class="rb-titles" id="rb-titles">' + titleButtons() + "</div>" +
            (showGroups
              ? '<p class="rb-step"><strong>2. Di quale gruppo è?</strong> Scegli tra i 30 gruppi.</p>' +
                '<div class="rb-groups" id="rb-groups">' + groupButtons() + "</div>"
              : "") +
            (answered
              ? ""
              : '<div class="rb-actions">' +
                  '<button type="button" class="btn btn-primary" id="rb-ok"' + (canConfirm(state) ? "" : " disabled") + ">Conferma</button>" +
                "</div>") +
            feedbackHtml() +
          "</div>" +
        "</div>";
      bind(container.querySelector(".rebus"));
    }

    function bind(board) {
      if (!board) return;
      board.addEventListener("click", function (ev) {
        var t = ev.target;
        if (!t || !t.closest) return;
        if (state.answers[state.i]) {
          if (t.closest("#rb-next")) {
            if (goNext(state)) { lastResult = null; persist(); render(); }
            return;
          }
          if (t.closest("#rb-done")) {
            if (typeof ctx.onComplete === "function") ctx.onComplete(scoreFromState(state, data, elapsed()));
            return;
          }
          return;
        }
        var tit = t.closest("[data-title]");
        if (tit) {
          state.pickTitle = tit.getAttribute("data-title");
          persist();
          render();
          return;
        }
        var gr = t.closest("[data-group]");
        if (gr) {
          state.pickGroup = gr.getAttribute("data-group");
          persist();
          render();
          return;
        }
        if (t.closest("#rb-ok")) {
          var res = confirm(state, data);
          if (!res.ok) return;
          lastResult = res;
          persist();
          render();
        }
      });
      ["copy", "cut", "contextmenu"].forEach(function (evName) {
        board.addEventListener(evName, function (ev) {
          if (ev.target && ev.target.closest && ev.target.closest(".rb-emoji")) ev.preventDefault();
        });
      });
    }

    render();

    return {
      getState: function () { return state; },
      destroy: function () {
        destroyed = true;
        container.innerHTML = "";
      }
    };
  }

  engines.musica = {
    id: "musica",
    ready: true,
    createState: createState,
    validState: validState,
    shuffledRebusIds: shuffledRebusIds,
    shuffledTitleIds: shuffledTitleIds,
    confirm: confirm,
    goNext: goNext,
    canConfirm: canConfirm,
    currentRebus: currentRebus,
    scoreFromState: scoreFromState,
    hasRebusData: hasRebusData,
    groupList: groupList,
    mount: mount
  };
})(typeof window !== "undefined" ? window : globalThis);
