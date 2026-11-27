/**
 * Scaffold / placeholder per il motore "crittogramma" (normale).
 * Domani sera basterà riempire data in config.js e implementare
 * createState / mount seguendo lo stesso contratto dei giochi già pronti
 * (Memory e Impiccato): il timer, la pausa, il salvataggio e l'invio
 * del punteggio sono già gestiti dalla piattaforma.
 *
 * Contratto window.GameEngines.crittogramma:
 *   mount(container, { game, savedState, getElapsedMs, onProgress, onComplete })
 *     → { getState(), destroy() }
 *   onComplete(score) con score prodotto da PiattaformaCore.computeScore(...)
 */
(function (root) {
  "use strict";
  var engines = root.GameEngines || (root.GameEngines = {});

  var COPY = {
    title: 'Crittogramma',
    kind: 'normale',
    blurb: 'Decifra la frase segreta: ogni simbolo nasconde una lettera.',
    hint: 'Inseriremo la chiave, il testo cifrato a tema (cinema / OST) e il controllo lettera per lettera.'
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
      getState: function () { return { engine: 'crittogramma', placeholder: true }; },
      destroy: function () { container.innerHTML = ""; }
    };
  }

  engines['crittogramma'] = {
    id: 'crittogramma',
    ready: false,
    mount: mount
  };
})(typeof window !== "undefined" ? window : globalThis);
