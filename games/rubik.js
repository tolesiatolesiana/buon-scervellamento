/**
 * Scaffold / placeholder per il motore "rubik" (bonus).
 * Domani sera basterà riempire data in config.js e implementare
 * createState / mount seguendo lo stesso contratto dei giochi già pronti
 * (Memory e Impiccato): il timer, la pausa, il salvataggio e l'invio
 * del punteggio sono già gestiti dalla piattaforma.
 *
 * Contratto window.GameEngines.rubik:
 *   mount(container, { game, savedState, getElapsedMs, onProgress, onComplete })
 *     → { getState(), destroy() }
 *   onComplete(score) con score prodotto da PiattaformaCore.computeScore(...)
 */
(function (root) {
  "use strict";
  var engines = root.GameEngines || (root.GameEngines = {});

  var COPY = {
    title: 'Rubik',
    kind: 'bonus',
    blurb: 'Un rompicapo in stile cubo di Rubik, pensato per le dita sul cellulare.',
    hint: 'Valuteremo una griglia scorrevole 2D (comodissima al tocco) oppure un mini-cubo 3D interattivo.'
  };

  function mount(container, ctx) {
    var game = ctx.game || {};
    container.innerHTML =
      '<div class="scaffold">' +
        '<p class="scaffold-kicker">' + (game.type === "bonus" ? "Gioco bonus" : "Gioco normale") + " · motore pronto</p>" +
        "<h3>" + (game.title || COPY.title) + "</h3>" +
        "<p>" + COPY.blurb + "</p>" +
        '<p class="scaffold-hint">' + COPY.hint + "</p>" +
        '<p class="scaffold-note">Questo spazio è già collegato al cronometro, alla pausa/ripresa e alla classifica. ' +
        "Appena Francesca conferma date e contenuti, qui compare il gioco vero.</p>" +
      "</div>";
    return {
      getState: function () { return { engine: 'rubik', placeholder: true }; },
      destroy: function () { container.innerHTML = ""; }
    };
  }

  engines['rubik'] = {
    id: 'rubik',
    ready: false,
    mount: mount
  };
})(typeof window !== "undefined" ? window : globalThis);
