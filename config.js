/**
 * Configurazione unica della piattaforma.
 * Domani sera basterà aggiornare le date (opensAt / closesAt, fuso Europe/Rome)
 * e i contenuti in `data` di ogni gioco.
 *
 * sheetsEndpoint: incolla qui l'URL della Web App di Google Apps Script.
 * Se resta vuoto, i punteggi si salvano in locale e restano in coda
 * finché non lo configuri (e torna la connessione).
 */
window.PiattaformaConfig = {
  titolo: "Buon Scervellamento!",
  sottotitolo: "Cinema e musica dell'Asia · una puntata alla volta",
  timezone: "Europe/Rome",
  sheetsEndpoint: "",
  maxGiocatrici: 30,
  games: [
    {
      id: "settimana-1-memory",
      week: 1,
      type: "normale",
      engine: "memory",
      title: "Memory · Icone d'Asia",
      subtitle: "Trova le 6 coppie di cinema e musica asiatica",
      opensAt: "2026-11-26T20:00:00+01:00",
      closesAt: "2026-11-28T20:00:00+01:00",
      scoringMode: "tempo_e_risposte",
      data: {
        pairs: [
          { id: "parasite", emoji: "🎬", label: "Parasite" },
          { id: "yourname", emoji: "🌠", label: "Your Name" },
          { id: "squid", emoji: "🦑", label: "Squid Game" },
          { id: "chihiro", emoji: "🐉", label: "Città incantata" },
          { id: "bts", emoji: "💜", label: "BTS" },
          { id: "cloy", emoji: "🪂", label: "Crash Landing" }
        ]
      }
    },
    {
      id: "settimana-1-impiccato",
      week: 1,
      type: "bonus",
      engine: "impiccato",
      title: "Impiccato · Parole d'Asia",
      subtitle: "Indovina 3 parole di cinema e musica, con indizio",
      opensAt: "2026-11-27T08:00:00+01:00",
      closesAt: "2026-11-30T23:59:00+01:00",
      scoringMode: "tempo_e_risposte",
      data: {
        lives: 6,
        words: [
          {
            word: "PARASITE",
            clue: "Film coreano premio Oscar come miglior film"
          },
          {
            word: "TOTORO",
            clue: "Il grande spirito peloso dei film Ghibli"
          },
          {
            word: "BLACKPINK",
            clue: "Celebre girl group K-pop dal fiocco nero"
          }
        ]
      }
    },
    {
      id: "settimana-2-cruciverba",
      week: 2,
      type: "normale",
      engine: "cruciverba",
      title: "Cruciverba · Sala d'attesa",
      subtitle: "In arrivo: un cruciverba su drama e colonne sonore",
      opensAt: "2026-12-04T20:00:00+01:00",
      closesAt: "2026-12-06T20:00:00+01:00",
      scoringMode: "tempo_e_risposte",
      data: {}
    },
    {
      id: "settimana-3-puzzle",
      week: 3,
      type: "normale",
      engine: "puzzle",
      title: "Puzzle · Frame celebri",
      subtitle: "In arrivo: ricomponi un fotogramma di cinema asiatico",
      opensAt: "2026-12-11T20:00:00+01:00",
      closesAt: "2026-12-13T20:00:00+01:00",
      scoringMode: "tempo",
      data: {}
    },
    {
      id: "settimana-4-musica",
      week: 4,
      type: "bonus",
      engine: "musica",
      title: "Bonus musicale · Indovina l'OST",
      subtitle: "Slot pronto per un ascolto a puntate (K-pop, C-pop, J-pop, OST)",
      opensAt: "2026-12-18T20:00:00+01:00",
      closesAt: "2026-12-21T23:59:00+01:00",
      scoringMode: "tempo_e_risposte",
      data: {}
    }
  ]
};
