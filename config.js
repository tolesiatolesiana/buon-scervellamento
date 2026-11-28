/**
 * Configurazione unica della piattaforma.
 *
 * Per cambiare date o giochi basta toccare questo file:
 *   opensAt / closesAt  → ISO con fuso Europe/Rome (CET = +01:00 a dicembre)
 *   type                → "bonus" (veloce, 2 ore) o "normale" (impegnativo, più giorni)
 *   pace                → "veloce" | "impegnativo" (etichetta in card)
 *   engine / title / subtitle / data → il gioco di quella puntata
 *
 * Mappatura GIOCHI PROVVISORIA (Francesca non ha ancora detto quale gioco
 * va in ogni data: si cambia solo engine, title, subtitle e data):
 *   3 dic   BONUS    19:00–21:00              → rubik
 *   5–6 dic NORMALE  09:00 → 23:00            → cruciverba
 *   9 dic   BONUS    19:00–21:00              → impiccato
 *  11–13 dic NORMALE  09:00 → 23:00            → crittogramma
 *  16 dic   BONUS    19:00–21:00              → musica
 *  18–20 dic NORMALE  09:00 → 23:00            → puzzle
 *  22 dic   BONUS    19:00–21:00              → impiccato
 *  24–27 dic NORMALE  09:00 → 23:00            → memory
 *  29 dic   BONUS    19:00–21:00              → musica
 *  31 dic   NORMALE  09:00–23:00              → cruciverba
 *
 * sheetsEndpoint: incolla qui l'URL della Web App di Google Apps Script.
 * Se resta vuoto, i punteggi si salvano in locale e restano in coda
 * finché non lo configuri (e torna la connessione).
 *
 * Anteprima per i colleghi prima del 3 dicembre: aggiungi ?preview=1 all'URL.
 */
window.PiattaformaConfig = {
  titolo: "Buon Scervellamento!",
  sottotitolo: "Cinema e musica dell'Asia · una puntata alla volta",
  timezone: "Europe/Rome",
  sheetsEndpoint: "",
  maxGiocatrici: 30,
  games: [
    {
      id: "2026-12-03-bonus",
      type: "bonus",
      pace: "veloce",
      engine: "rubik",
      title: "Rubik · Cubo lampo",
      subtitle: "In arrivo: un cubo veloce su colori, film e pop d'Asia",
      opensAt: "2026-12-03T19:00:00+01:00",
      closesAt: "2026-12-03T21:00:00+01:00",
      scoringMode: "tempo",
      data: {}
    },
    {
      id: "2026-12-05-normale",
      type: "normale",
      pace: "impegnativo",
      engine: "cruciverba",
      title: "Cruciverba · Sala d'attesa",
      subtitle: "In arrivo: un cruciverba su drama e colonne sonore",
      opensAt: "2026-12-05T09:00:00+01:00",
      closesAt: "2026-12-06T23:00:00+01:00",
      scoringMode: "tempo_e_risposte",
      data: {}
    },
    {
      id: "2026-12-09-bonus",
      type: "bonus",
      pace: "veloce",
      engine: "impiccato",
      title: "Impiccato · Parole d'Asia",
      subtitle: "Indovina 3 parole di cinema e musica, con indizio",
      opensAt: "2026-12-09T19:00:00+01:00",
      closesAt: "2026-12-09T21:00:00+01:00",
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
      id: "2026-12-11-normale",
      type: "normale",
      pace: "impegnativo",
      engine: "crittogramma",
      title: "Crittogramma · Messaggi cifrati",
      subtitle: "In arrivo: decifra un messaggio nascosto tra drama e OST",
      opensAt: "2026-12-11T09:00:00+01:00",
      closesAt: "2026-12-13T23:00:00+01:00",
      scoringMode: "tempo_e_risposte",
      data: {}
    },
    {
      id: "2026-12-16-bonus",
      type: "bonus",
      pace: "veloce",
      engine: "musica",
      title: "Bonus musicale · Indovina l'OST",
      subtitle: "Slot pronto per un ascolto lampo (K-pop, C-pop, J-pop, OST)",
      opensAt: "2026-12-16T19:00:00+01:00",
      closesAt: "2026-12-16T21:00:00+01:00",
      scoringMode: "tempo_e_risposte",
      data: {}
    },
    {
      id: "2026-12-18-normale",
      type: "normale",
      pace: "impegnativo",
      engine: "puzzle",
      title: "Puzzle · Frame celebri",
      subtitle: "In arrivo: ricomponi un fotogramma di cinema asiatico",
      opensAt: "2026-12-18T09:00:00+01:00",
      closesAt: "2026-12-20T23:00:00+01:00",
      scoringMode: "tempo",
      data: {}
    },
    {
      id: "2026-12-22-bonus",
      type: "bonus",
      pace: "veloce",
      engine: "impiccato",
      title: "Impiccato · Lampo di parole",
      subtitle: "Tre parole veloci di cinema e musica, con indizio",
      opensAt: "2026-12-22T19:00:00+01:00",
      closesAt: "2026-12-22T21:00:00+01:00",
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
      id: "2026-12-24-normale",
      type: "normale",
      pace: "impegnativo",
      engine: "memory",
      title: "Memory · Icone d'Asia",
      subtitle: "Trova le 6 coppie di cinema e musica asiatica",
      opensAt: "2026-12-24T09:00:00+01:00",
      closesAt: "2026-12-27T23:00:00+01:00",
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
      id: "2026-12-29-bonus",
      type: "bonus",
      pace: "veloce",
      engine: "musica",
      title: "Bonus musicale · Caccia all'OST",
      subtitle: "Slot pronto per un ascolto lampo di fine anno",
      opensAt: "2026-12-29T19:00:00+01:00",
      closesAt: "2026-12-29T21:00:00+01:00",
      scoringMode: "tempo_e_risposte",
      data: {}
    },
    {
      id: "2026-12-31-normale",
      type: "normale",
      pace: "impegnativo",
      engine: "cruciverba",
      title: "Cruciverba · Notte di San Silvestro",
      subtitle: "In arrivo: un cruciverba di fine anno su drama e pop d'Asia",
      opensAt: "2026-12-31T09:00:00+01:00",
      closesAt: "2026-12-31T23:00:00+01:00",
      scoringMode: "tempo_e_risposte",
      data: {}
    }
  ]
};
