/**
 * Configurazione unica della piattaforma.
 *
 * Per cambiare date o giochi basta toccare questo file:
 *   opensAt / closesAt  → ISO con fuso Europe/Rome (CET = +01:00 a dicembre)
 *   type                → "bonus" (veloce, 1 ora e 15) o "normale" (impegnativo, più giorni)
 *   pace                → "veloce" | "impegnativo" (etichetta in card)
 *   engine / title / subtitle / data → il gioco di quella puntata
 *
 * Mappatura GIOCHI PROVVISORIA (Francesca non ha ancora detto quale gioco
 * va in ogni data: si cambia solo engine, title, subtitle e data):
 *   3 dic   BONUS    20:00–21:15              → impiccato  (CONFERMATO da Francesca)
 *   5–6 dic NORMALE  16:00 → 23:00            → puzzle  (CONFERMATO da Francesca)
 *   9 dic   BONUS    20:00–21:15              → dadi  (Dadi K-pop · Chi c'è sul dado?)
 *  11–13 dic NORMALE  16:00 → 23:00            → crittogramma
 *  16 dic   BONUS    20:00–21:15              → emoji-rebus (motore musica.js)
 *  18–20 dic NORMALE  16:00 → 23:00            → scacco (Scacco...Matto!!: tabellone, sacchetti 1-2-3, vetro nascosto, torii)
 *  22 dic   BONUS    20:00–21:15              → bowling (Strike d'Asia: 3 tiri, domande a scelta multipla)
 *  24–27 dic NORMALE  16:00 → 23:00            → memory
 *  29 dic   BONUS    20:00–21:15              → musica
 *  31 dic   NORMALE  16:00–23:00              → cruciverba
 *
 * sheetsEndpoint: incolla qui l'URL della Web App di Google Apps Script.
 * Se resta vuoto, i punteggi si salvano in locale e restano in coda
 * finché non lo configuri (e torna la connessione).
 *
 * Anteprima per mostrare i giochi ai colleghi prima del 3 dicembre:
 *   aggiungi ?preview=scervella26 all'URL (il codice è in previewCode, qui sotto).
 * Le partite fatte in anteprima o dopo la chiusura NON entrano in classifica.
 */

/**
 * ─── IMPICCATO · 5 SET DA 5 NOMI (PROVVISORI: Francesca li sostituirà) ───────
 * Come si cambiano: modifica solo le scritte `word` e `clue` qui sotto.
 *  - `word`: MAIUSCOLO, alfabeto latino A–Z (niente accenti). Spazi e trattini
 *    sono ammessi e compaiono già scoperti in gioco. Evita apostrofi e numeri.
 *  - `clue`: indizio breve (categoria).
 * Ogni giocatrice riceve UN set in base al nickname (stesso nickname → stesso set,
 * anche ricaricando). Per forzare un set a una giocatrice usa `setOverrides`
 * (numeri da 1 a 5), es.: setOverrides: { "Luna": 3 }
 */
var IMPICCATO_SETS = [
  {
    id: "set-1",
    label: "Set 1",
    words: [
      { word: "BONG JOON-HO", clue: "Regista coreano, firma di Parasite" },
      { word: "BRUCE LEE", clue: "Leggenda del kung fu al cinema, nato a San Francisco e cresciuto a Hong Kong" },
      { word: "SQUID GAME", clue: "Serie coreana dei giochi mortali per bambini" },
      { word: "BLACKPINK", clue: "Girl group K-pop di Jennie, Lisa, Rosé e Jisoo" },
      { word: "ONE OK ROCK", clue: "Band rock giapponese con Taka alla voce" }
    ]
  },
  {
    id: "set-2",
    label: "Set 2",
    words: [
      { word: "PARK CHAN-WOOK", clue: "Regista coreano di Decision to Leave e della trilogia della vendetta" },
      { word: "JACKIE CHAN", clue: "Attore di Hong Kong, re delle acrobazie comiche" },
      { word: "YOUR NAME", clue: "Film d'animazione giapponese dello scambio di corpi" },
      { word: "STRAY KIDS", clue: "Gruppo K-pop di otto ragazzi: «Bambini randagi»" },
      { word: "OLDBOY", clue: "Cult coreano del 2003, famoso per la scena del corridoio" }
    ]
  },
  {
    id: "set-3",
    label: "Set 3",
    words: [
      { word: "HAYAO MIYAZAKI", clue: "Regista giapponese, fondatore dello Studio Ghibli" },
      { word: "SONG KANG-HO", clue: "Attore coreano, volto-feticcio di molti film di Bong Joon-ho" },
      { word: "TRAIN TO BUSAN", clue: "Film coreano di zombie su un treno ad alta velocità" },
      { word: "NEWJEANS", clue: "Girl group K-pop di Hanni, Minji, Danielle, Haerin e Hyein" },
      { word: "JAY CHOU", clue: "Cantante taiwanese, re del C-pop e attore di Kung Fu Dunk" }
    ]
  },
  {
    id: "set-4",
    label: "Set 4",
    words: [
      { word: "WONG KAR-WAI", clue: "Regista di Hong Kong di In the Mood for Love" },
      { word: "GONG YOO", clue: "Attore coreano del K-drama Goblin e di un celebre film di zombie sul treno" },
      { word: "SPIRITED AWAY", clue: "Film Ghibli: la piccola Chihiro nel mondo degli spiriti (titolo inglese)" },
      { word: "RED VELVET", clue: "Girl group K-pop di Irene, Seulgi, Wendy, Joy e Yeri" },
      { word: "YOASOBI", clue: "Duo J-pop di «Idol» e «Yoru ni kakeru»" }
    ]
  },
  {
    id: "set-5",
    label: "Set 5",
    words: [
      { word: "AKIRA KUROSAWA", clue: "Maestro giapponese de I sette samurai e Rashomon" },
      { word: "LEE JUNG-JAE", clue: "Attore coreano, il giocatore 456 della serie dei giochi mortali" },
      { word: "PARASITE", clue: "Primo film non in inglese a vincere l'Oscar come miglior film" },
      { word: "SEVENTEEN", clue: "Gruppo K-pop da 13 membri con un nome «numerico»" },
      { word: "ZHANG ZIYI", clue: "Attrice cinese de La tigre e il dragone e La foresta dei pugnali volanti" }
    ]
  }
];

/** Parametri del gioco Impiccato (uguali per tutti i set). */
var IMPICCATO_REGOLE = {
  lives: 6,                 // errori consentiti per parola: alla sesta la parola è persa
  passThreshold: 3,         // parole indovinate per superare il turno
  helpAfterWrongAnswers: 2, // risposte intere sbagliate che attivano il pulsante AIUTO
  helpCooldownSec: 60       // secondi di ricarica dell'aiuto (tempo netto: in pausa si ferma)
};

/**
 * ─── PUZZLE · 3 IMMAGINI A ROTAZIONE (5–6 dicembre) ──────────────────────────
 * Ogni giocatrice riceve UNA delle immagini in base al nickname (stesso nickname →
 * stessa immagine, anche ricaricando). Per forzarla usa `imageOverrides`
 * (numeri da 1 a 3), es.: imageOverrides: { "Luna": 2 }
 * Le immagini sono still/poster promozionali ufficiali di titoli asiatici recenti,
 * usati per un gioco privato del forum. Titolo, piattaforma, anno e fonti sono anche nel README.
 * Per sostituirle: metti il file in assets/puzzle/ (3:2, es. 1200×800 webp), aggiorna qui
 * e nella lista ASSETS di sw.js.
 * A puzzle ricomposto NON si rivela il titolo: compare un `indizio` (modificabile qui)
 * e un campo per indovinare. In `titoliAccettati` metti i titoli alternativi verificati
 * (inglese, originale, romanizzazione, italiano se esiste). Il confronto è tollerante
 * (maiuscole, accenti, articoli, piccoli refusi).
 */
var PUZZLE_IMMAGINI = [
  {
    id: "immagine-1",
    file: "assets/puzzle/puzzle-1.webp",
    titolo: "When Life Gives You Tangerines",
    titoloOriginale: "폭싹 속았수다",
    anno: 2025,
    tipo: "Serie TV · Corea del Sud",
    piattaforma: "Netflix",
    fonteDisponibilita: "https://www.netflix.com/title/81681535",
    fonteImmagine: "https://image.tmdb.org/t/p/original/tlwHxXNuuseSkscIfRRiCYdTXlk.jpg",
    indizio: "Drama Netflix del 2025 ambientato sull'isola di Jeju, dalla povertà degli anni Cinquanta fino a oggi: una ragazza che sogna di diventare poetessa e il ragazzo fedele al suo fianco, interpretati da IU e Park Bo-gum.",
    titoliAccettati: [
      "Quando la vita ti dà mandarini",
      "Pokssak sogatsuda",
      "Pokssak Sog-atsuda",
      "Pokssak sog-atsuda",
      "P'okssak sogassuda",
      "Pokssak Sogassuda",
      "You Have Done Well",
      "Thank You for Your Hard Work",
      "Grazie per il tuo duro lavoro"
    ]
  },
  {
    id: "immagine-2",
    file: "assets/puzzle/puzzle-2.webp",
    titolo: "Moon River",
    titoloOriginale: "이강에는 달이 흐른다",
    anno: 2025,
    tipo: "Serie TV · Corea del Sud",
    piattaforma: "Viki",
    fonteDisponibilita: "https://www.viki.com/tv/41235c-moon-river",
    fonteImmagine: "https://image.tmdb.org/t/p/original/2i4WbWTwMNTHAVuoAcAUrI05PP1.jpg",
    indizio: "Drama storico-fantasy del 2025 su Viki: un principe ereditario della Joseon, dopo aver perso la consorte, si scambia il corpo con una mercante che le assomiglia in modo sconcertante. Protagonisti Kang Tae-oh e Kim Se-jeong.",
    titoliAccettati: [
      "Igangeneun dari heureunda",
      "Igangeneun dali heureunda",
      "Yigangeneun dalyi heureunda",
      "Igangenun tari hurunda",
      "I-gang-e-neun Dal-i Heu-reun-da",
      "The Moon Flows in This River",
      "The Moon Flows Over the River",
      "The Moon Flows Through the River",
      "Moonlight Flows Over the Yi River",
      "Fiume di Luna",
      "La luna scorre in questo fiume",
      "Il chiaro di luna scorre sul fiume Yi"
    ]
  },
  {
    id: "immagine-3",
    file: "assets/puzzle/puzzle-3.webp",
    titolo: "Broken Rage",
    titoloOriginale: "ブロークン・レイジ",
    anno: 2024,
    tipo: "Film · Giappone",
    piattaforma: "Prime Video",
    fonteDisponibilita: "https://press.amazonmgmstudios.com/us/en/press-release/prime-video-to-premiere-amazon-original-film-broke",
    fonteImmagine: "https://image.tmdb.org/t/p/original/vJ8hQnwkNjTZ7LiZirfIZ6Im9aa.jpg",
    indizio: "Film di Takeshi Kitano presentato a Venezia nel 2024 e poi arrivato in esclusiva su Prime Video: un sicario della yakuza racconta due volte la stessa storia, prima come thriller gelido e poi come parodia slapstick di se stesso.",
    titoliAccettati: [
      "ブロークン レイジ",
      "Burōkun reiji",
      "Burokun reiji",
      "Rabbia infranta"
    ]
  }
];

/** Parametri del Puzzle (uguali per tutte le immagini). */
var PUZZLE_REGOLE = {
  cols: 6,                 // 6 × 5 = 30 pezzi
  rows: 5,
  aspect: 1.5,             // immagine 3:2
  firstHelpAfterSec: 180,  // il primo AIUTO si accende dopo 3 minuti di tempo netto
  helpCooldownSec: 300,    // poi si ricarica per 5 minuti di tempo netto (in pausa si ferma)
  helpMax: 5,              // al massimo 5 aiuti a testa
  helpPenaltySec: 60,      // ogni aiuto aggiunge 60 secondi al tempo di classifica
  guessMax: 3              // tentativi per indovinare il titolo (il tempo di questa fase non conta)
};

/** Gruppi K-pop del gioco dei Dadi (ortografia ufficiale). */
var DADI_GRUPPI = [
  "BTOB", "SEVENTEEN", "EXO", "BTS", "FTISLAND", "MONSTA X", "BLACKPINK", "PENTAGON", "THE ROSE", "VIXX",
  "ATEEZ", "A.C.E", "ONEWE", "SHINEE", "GOLDEN CHILD", "VICTON", "N.FLYING", "ENHYPEN", "SF9", "TREASURE",
  "ZEROBASEONE", "ASTRO", "MAMAMOO", "TWICE", "STRAY KIDS", "NCT 127", "DAY6", "RED VELVET", "ITZY", "IKON"
];

/** Parametri dei Dadi K-pop. */
var DADI_REGOLE = {
  rounds: 5,         // 5 manche, un dado ciascuna
  watchSec: 10,      // il dado gira 10 secondi di tempo netto
  laps: 2,           // due giri: ogni faccia compare due volte, in ordine diverso
  totalPoints: 15    // somma dei punti massimi (uguale per tutte, anche con dadi diversi)
};

/**
 * Bowling · Strike d'Asia (22 dic). Le 260 domande stanno in data/bowling_domande.js (solo impronte delle risposte).
 *  throws: tiri a testa · limits: secondi per rispondere (strike più lungo)
 *  slotOverrides: {"nickname": numero 1–30} per assegnare a mano un mazzetto di domande a una giocatrice
 *  slotRoster:    {"<hash>": slot 0–29} generato da  python3 tools/bowling_slots.py  (vedi README)
 */
var BOWLING_REGOLE = {
  throws: 3,
  slots: 30,
  limits: { consolazione: 15, facile: 15, media: 15, difficile: 15, strike: 20 },
  slotOverrides: {},
  slotRoster: {}
};

/**
 * Scacco...Matto!! (18–20 dic). Le 480 domande stanno in data/scacco_domande.js (solo impronte delle risposte).
 *  cols / rows:   7 colonne; rows = fila del torii (12). La partenza è la fila 0.
 *  deck:          domande per giocatrice in ogni sacchetto (5 + 7 + 4 = 16; banca 150/210/120 = 30 giocatrici)
 *  deckBlocks:    sacchetto 2: le 150 domande originali restano divise 5 a testa come prima; le 60 nuove
 *                 (in coda alla banca) si aggiungono 2 a testa. Così nessun mazzetto già assegnato cambia.
 *  limits:        secondi per rispondere per sacchetto
 *  glassPerRow:   tra questi numeri si estrae quanti vetri ha ogni fila (1–11): in media 1,8 su 7 ≈ 26%
 *  resetAfter:    vetri DI FILA che rimandano alla partenza
 *  colori:        i 10 colori della pedina (id, nome, codice colore) — la giocatrice sceglie all'inizio
 *  pedinaImmagine: "" = pedina disegnata (SVG in games/scacco.js). Per un'immagine: "assets/scacco/pedina.png"
 *                  (meglio PNG chiaro o bianco su sfondo trasparente: viene tinta col colore scelto)
 *  slotOverrides / slotRoster: come nel Bowling (python3 tools/scacco_slots.py, vedi README)
 */
var SCACCO_REGOLE = {
  cols: 7,
  rows: 12,
  slots: 30,
  deck: { 1: 5, 2: 7, 3: 4 },
  deckBlocks: {
    2: [
      { size: 150, per: 5 },
      { size: 60, per: 2, seed: "scacco-sacchetto-2-nuove" }
    ]
  },
  limits: { 1: 15, 2: 20, 3: 25 },
  glassPerRow: [1, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 3, 3, 3],
  resetAfter: 3,
  colori: [
    { id: "rosa", nome: "Rosa", hex: "#f48fb1" },
    { id: "rosso", nome: "Rosso", hex: "#e53935" },
    { id: "verde", nome: "Verde", hex: "#2e9d4f" },
    { id: "blu", nome: "Blu", hex: "#1e5bd8" },
    { id: "celeste", nome: "Celeste", hex: "#5cc8f5" },
    { id: "giallo", nome: "Giallo", hex: "#fdd835" },
    { id: "arancione", nome: "Arancione", hex: "#fb8c00" },
    { id: "viola", nome: "Viola", hex: "#8e3cc9" },
    { id: "nero", nome: "Nero", hex: "#17151c" },
    { id: "bianco", nome: "Bianco", hex: "#f7f5f0" }
  ],
  pedinaImmagine: "",
  slotOverrides: {},
  slotRoster: {}
};


/**
 * Crittogramma · Messaggi cifrati (11–13 dic).
 * Le nove frasi (in ordine di difficoltà) sono OFFUSCATE: nel file non c'è mai il testo
 * leggibile, così non si trova con un copia-incolla né con la ricerca nella pagina.
 * Per cambiarle: normalizeText + encodeText di games/crittogramma.js (vedi README).
 */
var CRITTO_REGOLE = {
  chiave: "scervella26",   // chiave dell'offuscamento
  tentativiDrama: 2,       // tentativi per indovinare il drama dopo ogni frase
  aiutoPrimoSec: 180,      // primo aiuto disponibile 3 minuti dopo l'apertura della frase
  aiutoRicaricaSec: 600,   // poi si ricarica ogni 10 minuti
  aiutiMax: 5,             // al massimo 5 aiuti in tutta la puntata
  aiutoPenalitaSec: 30     // ogni aiuto sposta il momento di conclusione di +30 secondi
};

/** Elenco fisso dei drama tra cui scegliere (i 9 giusti più alcuni intrusi). Ordine alfabetico. */
var CRITTO_DRAMA = [
  { id: "bof", titolo: "Boys Over Flowers" },
  { id: "businessproposal", titolo: "Business Proposal" },
  { id: "cloy", titolo: "Crash Landing on You" },
  { id: "goblin", titolo: "Goblin" },
  { id: "hcc", titolo: "Hometown Cha-Cha-Cha" },
  { id: "hdl", titolo: "Hotel Del Luna" },
  { id: "dots", titolo: "I discendenti del sole" },
  { id: "iokaytonotbeokay", titolo: "It's Okay to Not Be Okay" },
  { id: "itaewon", titolo: "Itaewon Class" },
  { id: "woo", titolo: "La straordinaria avvocata Woo" },
  { id: "mrsunshine", titolo: "Mr. Sunshine" },
  { id: "mlfts", titolo: "My Love from the Star" },
  { id: "mymister", titolo: "My Mister" },
  { id: "reply1988", titolo: "Reply 1988" },
  { id: "sonata", titolo: "Sonata d'inverno" },
  { id: "squidgame", titolo: "Squid Game" },
  { id: "theglory", titolo: "The Glory" },
  { id: "2521", titolo: "Twenty-Five Twenty-One" },
  { id: "vincenzo", titolo: "Vincenzo" }
];

/** Le nove frasi: cifrata = testo normalizzato (MAIUSCOLO, senza accenti) offuscato; dramaKey = controllo del drama. */
var CRITTO_FRASI = [
  { id: "f1", cifrata: "3243333d3a31294c287e162731203c39453f2e20757a3a22313d5631254c317d64272245333a292d4c326677292a2a3c33452b25346162324d", dramaKey: 4116559103 },
  { id: "f2", cifrata: "202645263f453c2933767f5f43263724262d4c2d73162037203e3a244c3c2e7e7721265f5225312d4c32777b23312052382020202e12652726362139453c233266795d", dramaKey: 1237110855 },
  { id: "f3", cifrata: "3b222c52312c2d4c357378272a4527392825222812723a4326273f453c3e247d7530363533243125424176113c3124523f2b4c3c2e7b162331203d3526393c20667f53302a3e39452825417f735d", dramaKey: 1941237160 },
  { id: "f4", cifrata: "3d263621232b234c377b603643353724452123337b64364d45232320204c227a7353202a3c22244c2941647f25263737562c224c3067733f43283d3b2022382e1e16322d263a33453f29417e7753252c3c3345294c267b77533026203f31382d4f", dramaKey: 1196476419 },
  { id: "f5", cifrata: "322f3f3b3728232f28127f3d302c373b204c2d2f717e36433637562b232241617f322e2a523f2b3f25247f735d432c3d5621253a247c6236312a52273029202d7316352c372837452f242412623a43233324244c3e28737a292237375621254c2f6779252c4b", dramaKey: 1260526454 },
  { id: "f6", cifrata: "2026453322313e2d3777642026373d563439292d12663c2d31375a452f2d2f71733f2f2020394521232d667f53312c31393728254d127b32432c5222302325417e7f53372020242a4c2a287c795322293e37452a252f7718", dramaKey: 1852137249 },
  { id: "f7", cifrata: "232637313e204c252d12713a2c373c3945293e201274362f293d5a453c2933717e36432b3d38452023417764324f452233372f2424127321224523232020202e12713a36362639494c23267c7f53242c3d242b234c2412652722313d562729202d7d18", dramaKey: 1505289941 },
  { id: "f8", cifrata: "25224530332b294041627321202d37563439293266775326453e374521252012603a37245c5624222f29771620264537562c223f2e7e7f272245375636383e207c775f43205226372936287d653243205234202020201c", dramaKey: 2130471230 },
  { id: "f9", cifrata: "3f2245243f312d4c2f7d78532645353f303f3820081630442052352d254c377b60364336275636383e2076735330313724372d38241e163643263a3f452f2333607353264526242a3a2d41677853333737352c3c253b7b795d", dramaKey: 1172966578 }
];


/**
 * Emoji-rebus · Che canzone è? (16 dic).
 * I 7 rebus giusti + 7 titoli intrusi (elenco da 14). I gruppi sono i 30 di DADI_GRUPPI.
 * L'ordine dei rebus e dei titoli è mescolato per giocatrice nel motore.
 */
var REBUS_TITOLI = [
  { id: "boombayah", titolo: "Boombayah" },
  { id: "cheer-up", titolo: "Cheer Up" },
  { id: "dont-wanna-cry", titolo: "Don't Wanna Cry" },
  { id: "fire", titolo: "Fire" },
  { id: "first-snow", titolo: "First Snow" },
  { id: "gods-menu", titolo: "God's Menu" },
  { id: "kill-this-love", titolo: "Kill This Love" },
  { id: "love-scenario", titolo: "Love Scenario" },
  { id: "love-shot", titolo: "Love Shot" },
  { id: "mic-drop", titolo: "Mic Drop" },
  { id: "pirate-king", titolo: "Pirate King" },
  { id: "psycho", titolo: "Psycho" },
  { id: "red-flavor", titolo: "Red Flavor" },
  { id: "ring-ding-dong", titolo: "Ring Ding Dong" }
];

var REBUS_ITEMS = [
  { id: "r1", emoji: "❄️1️⃣", titleId: "first-snow", groupId: "EXO" },
  { id: "r2", emoji: "🎤⬇️", titleId: "mic-drop", groupId: "BTS" },
  { id: "r3", emoji: "🏴‍☠️👑", titleId: "pirate-king", groupId: "ATEEZ" },
  { id: "r4", emoji: "💍🔔🔔", titleId: "ring-ding-dong", groupId: "SHINEE" },
  { id: "r5", emoji: "🚫😭", titleId: "dont-wanna-cry", groupId: "SEVENTEEN" },
  { id: "r6", emoji: "🙏📜🍽️", titleId: "gods-menu", groupId: "STRAY KIDS" },
  { id: "r7", emoji: "❤️🎬📝", titleId: "love-scenario", groupId: "IKON" }
];

window.PiattaformaConfig = {
  titolo: "Buon Scervellamento!",
  sottotitolo: "Cinema e musica dell'Asia · una puntata alla volta",
  timezone: "Europe/Rome",
  /* Pulsante «Classifica» visibile solo a queste giocatrici; il foglio resta privato (si apre solo col tuo account Google). */
  adminNames: ["Tolesia Tolesiana"],
  classificaUrl: "https://docs.google.com/spreadsheets/d/1ia1Z7Xn9NadpeXHER9gfMJ1IE1phsLgnGQMlaJzBjRk/edit",
  sheetsEndpoint: "https://script.google.com/macros/s/AKfycbxMoORAnK-7P3K2oh-MGu02fZquRhBdb1IW3148bP2gE-8CArGt3aLIm3XS9pYBUZd_/exec",
  maxGiocatrici: 30,
  /* Codice dell'anteprima: ?preview=<questo>. Non usare 1: troppo facile da indovinare. */
  previewCode: "scervella26",
  /* «Come si gioca» sulla schermata iniziale, per motore (si può sovrascrivere sul singolo gioco con howTo). */
  howto: {
    impiccato: [
      "Un giro da 5 nomi di cinema e musica d'Asia: si giocano tutti e 5, anche se ne sbagli qualcuno. Con almeno 3 indovinati superi il turno.",
      "Per ogni nome hai 6 errori. Dopo 2 risposte intere sbagliate si accende AIUTO: svela una lettera e si ricarica ogni minuto di tempo netto.",
      "In classifica contano le parole indovinate e, a parità, il tempo netto più breve (la pausa non conta)."
    ],
    puzzle: [
      "L'immagine si frantuma in 30 pezzi magnetici: vicino al loro posto si agganciano da soli. Hai anche un pulsante AIUTO (max 5, con 60 secondi di penalità ciascuno).",
      "A puzzle ricomposto il tempo si ferma: compare un indizio e hai 3 tentativi per dire di che drama si tratta. Se indovini prendi una stella ⭐.",
      "In classifica conta prima la stella, poi il tempo effettivo (tempo netto + penalità degli aiuti)."
    ],
    memory: [
      "Trova tutte le coppie di icone sul tabellone. Il cronometro corre solo mentre giochi: in pausa il tabellone si nasconde.",
      "In classifica conta il tempo netto: più sei veloce, meglio è."
    ],
    dadi: [
      "Cinque manche, un dado per manche: gira per 10 secondi e mostra, faccia dopo faccia, i NOMI di gruppi K-pop (in stampatello) o forme geometriche. Poi sparisce.",
      "Dall'elenco fisso dei 30 gruppi scegli quelli che c'erano sul dado (puoi sceglierne più d'uno), oppure «NON C'È» se c'erano solo forme. Conferma e passi al dado dopo.",
      "Punti per manche: +1 per ogni gruppo giusto, −1 per ogni gruppo sbagliato (mai sotto zero). «NON C'È» giusto vale 1; sbagliato vale 0. In tutto 15 punti per tutte, con dadi diversi per ognuna.",
      "In classifica vince chi fa più punti; a parità, il tempo netto più breve (i 10 secondi di ogni dado contano per tutte). È un gioco BONUS: finisci tutto in pochi minuti."
    ],
    crittogramma: [
      "Nove frasi di drama asiatici, dalla più facile alla più difficile. Ogni lettera è nascosta da un SIMBOLO: stesso simbolo = stessa lettera. Spazi e punteggiatura si vedono; gli accenti no (è = E, già = GIA).",
      "Tocca un simbolo e scegli la lettera: in ogni casella il simbolo resta sopra e la lettera che hai scelto compare sotto. La tabella dei simboli ti fa correggere o cancellare in qualsiasi momento. Quando premi «Controlla la frase», le lettere giuste si illuminano di verde e restano verdi.",
      "Le frasi si aprono a CATENA: la successiva si sblocca solo dopo aver decifrato la precedente e chiuso la domanda «da quale drama viene?». Se indovini il drama dall'elenco (2 tentativi, oppure salti) prendi una stellina ⭐.",
      "Hai tre giorni: puoi chiudere e riprendere quando vuoi, i progressi restano salvati in questo browser (usa sempre lo stesso telefono o computer). I simboli sono diversi per ogni giocatrice e il testo non si può copiare né selezionare.",
      "Aiuto 💡: svela la lettera di un simbolo. Si ricarica col tempo (il primo dopo 3 minuti su ogni frase, poi uno ogni 10 minuti, massimo 5 in tutto) e costa +30 secondi sul tuo momento di conclusione.",
      "In classifica: 1) frasi decifrate, 2) stelline, 3) a parità vince chi ha concluso per prima. Conta il giorno e l'ora in cui risolvi l'ultima frase (es. 12 dic 18:40), non il tempo netto."
    ],
    bowling: [
      "Hai 3 tiri. Tocca la corsia e trascina verso il BASSO, poi rilascia: la palla parte nella direzione opposta al tuo dito (come una fionda). La lunghezza del trascinamento è la forza; col mouse funziona uguale.",
      "Più birilli abbatti, più la domanda a scelta multipla (4 risposte, su cinema e musica d'Asia) è difficile: 0 birilli = domanda di consolazione da 1 punto; 1–3 facile; 4–6 media; 7–9 difficile. Risposta giusta = tanti punti quanti i birilli.",
      "STRIKE (10 birilli) = domanda bonus molto difficile da 20 punti! Il tiro ha anche un pizzico di fortuna: la palla può curvare un po'.",
      "Ogni domanda ha un conto alla rovescia (15 secondi, 20 per lo strike): risposta sbagliata o tempo scaduto = 0 punti. Le domande sono diverse per ogni giocatrice.",
      "In classifica vince chi fa più punti (massimo 60); a parità, il tempo netto più breve."
    ],
    musica: [
      "Sette rebus di canzoni K-pop in emoji, uno alla volta. Per ognuno scegli il TITOLO da un elenco di 14 canzoni (le 7 di questa puntata più 7 intruse) e poi il GRUPPO tra i 30 del gioco dei dadi.",
      "Se indovini sia il titolo sia il gruppo prendi una stellina ⭐ e passi al rebus dopo. Se sbagli il titolo o il gruppo, vedi la soluzione e vai comunque avanti: in classifica conta prima quanti titoli hai indovinato.",
      "L'ordine dei 7 rebus e dei 14 titoli è diverso per ogni giocatrice (e resta lo stesso se ricarichi la pagina), così non si possono passare le risposte. Non c'è audio.",
      "È un gioco BONUS: hai un'ora e un quarto. In classifica: 1) titoli giusti, 2) stelline, 3) a parità il tempo netto più breve (la pausa non conta)."
    ],
    scacco: [
      "Porta la tua pedina dalla PARTENZA (in basso) fino al TORII rosso illuminato (in cima). All'inizio scegli il colore della pedina tra i 10 disponibili.",
      "Per muoverti scegli uno dei tre SACCHETTI ROSSI: il numero (1, 2 o 3) è quanti passi puoi fare. Il sacchetto si agita ed esce una domanda a scelta multipla su cinema, drama, anime e musica d'Asia: più alto il numero, più la domanda è difficile.",
      "Conto alla rovescia: 15 secondi per il sacchetto 1, 20 per il 2, 25 per il 3. Risposta giusta: si accendono le caselle che puoi raggiungere (avanti, di lato o in diagonale, mai indietro) e tocchi quella che vuoi. Sbagliata o tempo scaduto: la pedina resta ferma.",
      "Attenta al VETRO: alcune caselle sono di vetro e non si vedono finché non ci metti il piede. Il vetro si frantuma e cadi indietro di una fila. Tre vetri DI FILA (senza un atterraggio sicuro in mezzo) e ricominci dalla partenza. La mappa del vetro e le domande sono diverse per ogni giocatrice.",
      "Hai 16 domande in tutto (5 nel sacchetto 1, 7 nel 2, 4 nel 3): quando un sacchetto è vuoto si chiude. Puoi fermarti e riprendere quando vuoi fino a domenica 20 alle 23:00 (stesso telefono o computer): la partita resta salvata.",
      "In classifica: prima chi arriva al torii (in ordine di tempo netto), poi chi è arrivata più in alto (fila raggiunta), a parità il tempo netto più breve. Se non arrivi al torii premi «Consegna qui la partita» prima della chiusura, altrimenti il risultato non viene registrato."
    ],
    cruciverba: [
      "Un cruciverba su drama e colonne sonore. I contenuti di questa puntata arriveranno a breve.",
      "È un gioco da fare con calma: in classifica conteranno le risposte e il tempo netto."
    ]
  },
  games: [
    {
      id: "2026-12-03-bonus",
      type: "bonus",
      pace: "veloce",
      engine: "impiccato",
      title: "Impiccato · Il giullare e la forca",
      subtitle: "5 nomi di cinema e musica d'Asia: indovinane almeno 3, il più in fretta possibile",
      opensAt: "2026-12-03T20:00:00+01:00",
      closesAt: "2026-12-03T21:15:00+01:00",
      scoringMode: "parole_e_tempo",
      data: Object.assign({}, IMPICCATO_REGOLE, {
        sets: IMPICCATO_SETS,
        setOverrides: {}
      })
    },
    {
      id: "2026-12-05-normale",
      type: "normale",
      pace: "impegnativo",
      engine: "puzzle",
      title: "Puzzle · Il fotogramma frantumato",
      subtitle: "30 pezzi magnetici da ricomporre: indovina da quale film o serie viene",
      opensAt: "2026-12-05T16:00:00+01:00",
      closesAt: "2026-12-06T23:00:00+01:00",
      scoringMode: "puzzle",
      data: Object.assign({}, PUZZLE_REGOLE, {
        images: PUZZLE_IMMAGINI,
        imageOverrides: {}
      })
    },
    {
      id: "2026-12-09-bonus",
      type: "bonus",
      pace: "veloce",
      engine: "dadi",
      title: "Dadi K-pop · Chi c'è sul dado?",
      subtitle: "5 dadi che girano per 10 secondi: dì quali gruppi K-pop c'erano sulle facce",
      opensAt: "2026-12-09T20:00:00+01:00",
      closesAt: "2026-12-09T21:15:00+01:00",
      scoringMode: "dadi",
      data: Object.assign({}, DADI_REGOLE, {
        groups: DADI_GRUPPI.slice()
      })
    },
    {
      id: "2026-12-11-normale",
      type: "normale",
      pace: "impegnativo",
      engine: "crittogramma",
      title: "Crittogramma · Messaggi cifrati",
      subtitle: "9 frasi di drama a simboli, a catena: decifrale, indovina il drama e prendi le stelline",
      opensAt: "2026-12-11T16:00:00+01:00",
      closesAt: "2026-12-13T23:00:00+01:00",
      scoringMode: "crittogramma",
      noTimer: true,
      data: Object.assign({}, CRITTO_REGOLE, {
        frasi: CRITTO_FRASI,
        drama: CRITTO_DRAMA
      })
    },
    {
      id: "2026-12-16-bonus",
      type: "bonus",
      pace: "veloce",
      engine: "musica",
      title: "Emoji-rebus · Che canzone è?",
      subtitle: "7 rebus di canzoni K-pop in emoji: scegli il titolo e il gruppo, prendi le stelline",
      opensAt: "2026-12-16T20:00:00+01:00",
      closesAt: "2026-12-16T21:15:00+01:00",
      scoringMode: "rebus",
      data: {
        rebus: REBUS_ITEMS,
        titoli: REBUS_TITOLI,
        gruppi: DADI_GRUPPI.slice()
      }
    },
    {
      id: "2026-12-18-normale",
      type: "normale",
      pace: "impegnativo",
      engine: "scacco",
      title: "Scacco...Matto!!",
      subtitle: "Dal sacchetto rosso al torii: rispondi, scegli la casella e attenta al vetro nascosto",
      opensAt: "2026-12-18T16:00:00+01:00",
      closesAt: "2026-12-20T23:00:00+01:00",
      scoringMode: "scacco",
      data: Object.assign({}, SCACCO_REGOLE)
    },
    {
      id: "2026-12-22-bonus",
      type: "bonus",
      pace: "veloce",
      engine: "bowling",
      title: "Bowling · Strike d'Asia",
      subtitle: "3 tiri: più birilli abbatti, più la domanda su cinema e musica d'Asia è difficile (e vale)",
      opensAt: "2026-12-22T20:00:00+01:00",
      closesAt: "2026-12-22T21:15:00+01:00",
      scoringMode: "bowling",
      data: Object.assign({}, BOWLING_REGOLE)
    },
    {
      id: "2026-12-24-normale",
      type: "normale",
      pace: "impegnativo",
      engine: "memory",
      title: "Memory · Icone d'Asia",
      subtitle: "Trova le 6 coppie di cinema e musica asiatica",
      opensAt: "2026-12-24T16:00:00+01:00",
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
      opensAt: "2026-12-29T20:00:00+01:00",
      closesAt: "2026-12-29T21:15:00+01:00",
      scoringMode: "tempo_e_risposte",
      howTo: [
        "I contenuti di questa puntata arriveranno a breve.",
        "È un gioco BONUS: in classifica conteranno le risposte e il tempo netto (la pausa non conta)."
      ],
      data: {}
    },
    {
      id: "2026-12-31-normale",
      type: "normale",
      pace: "impegnativo",
      engine: "cruciverba",
      title: "Cruciverba · Notte di San Silvestro",
      subtitle: "In arrivo: un cruciverba di fine anno su drama e pop d'Asia",
      opensAt: "2026-12-31T16:00:00+01:00",
      closesAt: "2026-12-31T23:00:00+01:00",
      scoringMode: "tempo_e_risposte",
      data: {}
    }
  ]
};
