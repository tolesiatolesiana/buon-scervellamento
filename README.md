# Buon Scervellamento!

Piattaforma mobile-first di giochi a puntate su **cinema e musica dell'Asia** (K-drama, C-drama, J-drama, K-pop, C-pop, J-pop, OST). Pensata per circa 30 giocatrici di un forum: un solo link, nome all'ingresso, cronometro con pausa/ripresa, uso anche offline e **classifica privata su Google Sheets** visibile solo a te.

Le **date e gli orari veri** di dicembre 2026 sono già in `config.js`. I giochi **Impiccato (3 dic)** e **Puzzle (5–6 dic)** sono confermati e pronti; i contenuti degli altri (tranne Memory di prova) arriveranno dopo: la mappatura delle altre date è ancora provvisoria.

## Cosa c'è già pronto

- Home con il calendario reale di dicembre: ogni puntata ha apertura e chiusura esatte, etichetta **Bonus** (veloce, 2 ore) o **Normale** (impegnativo, più giorni), countdown all'apertura o alla chiusura, e «Puntata conclusa» dopo la scadenza. Le puntate future, tranne quella aperta o la prossima in arrivo, restano coperte da una nebbia («Sorpresa…») e mostrano solo la data; con `?preview=scervella26` si vede tutto.
- Quattro giochi giocabili:
  - **Memory · Icone d'Asia** (normale) — 6 coppie, mosse, tempo netto.
  - **Impiccato · Il giullare e la forca** (bonus, 3 dic) — 5 nomi, tastiera italiana, aiuto a ricarica.
  - **Puzzle · Il fotogramma frantumato** (normale, 5–6 dic) — 30 pezzi magnetici con incastri jigsaw, 3 immagini a rotazione.
  - **Dadi K-pop · Chi c'è sul dado?** (bonus, 9 dic) — 5 manche: un dado 3D gira per 10 secondi (nomi di gruppi K-pop in stampatello o forme geometriche), poi si scelgono i gruppi visti da un elenco fisso di 30 + «NON C'È». Punti: +1 per gruppo giusto, −1 per sbagliato (min 0 per manche), «NON C'È» giusto = 1; 15 punti in tutto per tutte; a parità vince il tempo netto. Gruppi, durata e manche si cambiano in `config.js` (`DADI_GRUPPI`, `DADI_REGOLE`). Nessuna musica di sottofondo.
  - **Emoji-rebus · Che canzone è?** (bonus, 16 dic) — 7 rebus di canzoni K-pop in emoji: titolo da un elenco di 14, gruppo dai 30 del gioco dei dadi, stellina se entrambi giusti. Ordine diverso per ogni giocatrice. Classifica: titoli, stelline, tempo netto. Nessun audio.
  - **Bowling · Strike d'Asia** (bonus, 23 dic) — 3 tiri con la fionda sulla corsia: più birilli = domanda a scelta multipla più difficile (0 → consolazione 1 pt; 1–9 → punti = birilli; strike → bonus da 20). Domande diverse per ogni giocatrice (vedi sezione Bowling). Classifica: punti (max 60), poi tempo netto.
  - **Crittogramma · Messaggi cifrati** (normale, 11–13 dic) — 9 frasi di drama asiatici a simboli, a catena: la successiva si apre solo dopo aver decifrato la precedente e risposto a «da quale drama viene?» (stellina ⭐ se indovini; elenco fisso di 19 titoli, 2 tentativi o «salta»). Classifica: frasi decifrate, poi stelline, poi **momento di conclusione** (giorno e ora dell'ultima frase risolta). Dettagli nella sezione dedicata.
- Tre motori già innestati, pronti da riempire: **cruciverba**, **crittogramma**, **musica**.
- Nome/nickname salvato sul telefono, modificabile prima di iniziare.
- **⏸ Metti in pausa / ▶ Riprendi**: il tabellone si offusca (niente sbirciatine) e il tempo netto si ferma. Se chiudi la scheda o ti arriva una chiamata, il cronometro si pausa da solo e al rientro ti chiede se vuoi riprendere.
- Punteggio con formula trasparente:
  - *solo tempo*: `Punteggio = max(0, 10.000 − secondi netti)`
  - *tempo e risposte*: `Punteggio = (risposte esatte × 1.000) + max(0, 5.000 − secondi netti) − (errori × 50)`
- Coda offline: se non c'è rete (o manca ancora l'URL di Sheets) il risultato resta in locale con il messaggio *«Salvato in locale — verrà inviato appena torna la connessione»* e parte in automatico al ritorno online, oppure con **Sincronizza ora**.
- PWA / Service Worker: dopo la prima apertura, gli asset restano in cache per giocare anche offline.
- I giochi futuri restano **bloccati** fino all'orario di apertura (anche aprendo il link diretto). Quelli già chiusi restano giocabili in **modalità libera** (per divertimento: il risultato non entra in classifica e non viene inviato al foglio).
- Modalità anteprima per mostrare i giochi ai colleghi: aggiungi `?preview=scervella26` all'indirizzo (il codice è in `config.js`, campo `previewCode`). Le prove in anteprima non entrano in classifica.

## Come si prova (senza installare nulla)

1. Apri la cartella `piattaforma_asia` con un piccolo server locale (non col `file://`, altrimenti il Service Worker non parte), ad esempio:

   ```bash
   python3 -m http.server 8080 --bind 127.0.0.1
   ```

2. Sul computer: `http://127.0.0.1:8080/`
   Sul telefono (stessa rete Wi-Fi): `http://<IP-del-computer>:8080/`
3. Inserisci un nome, gioca a Memory e Impiccato, prova la pausa e la chiusura/riapertura della scheda.
4. Per vedere i giochi ancora chiusi in anteprima: `http://127.0.0.1:8080/?preview=scervella26`

Quando la pubblicheremo, basterà caricare questa cartella su GitHub Pages, Netlify o un qualsiasi hosting statico e condividere il link sul forum.

## Collegare la classifica privata (Google Sheets)

1. Crea un **nuovo Foglio Google** (es. *Classifica Scervellamento*) e lascialo **privato**, nel tuo Drive.
2. Nel foglio: **Estensioni → Apps Script**. Cancella il codice di esempio e incolla tutto il contenuto di `google-apps-script/Code.gs`.
3. Salva. Esegui una volta la funzione `setupFoglio` (menu Esegui) e autorizza il tuo account Google: verranno create le schede **Risultati** e **Classifica**.
4. **Distribuisci → Nuova distribuzione → App Web**:
   - Esegui come: *Me*
   - Chi può accedere: *Chiunque*  
     (i punteggi finiscono comunque nel *tuo* foglio privato; l'URL serve solo alla piattaforma per scriverli)
5. Copia l'URL della Web App e incollalo in `config.js`:

   ```js
   sheetsEndpoint: "https://script.google.com/macros/s/...... /exec",
   ```

6. Ricarica il sito e tocca **Sincronizza ora** se hai già dei risultati in coda.

Colonne del foglio *Risultati*:  
`Timestamp, Giocatrice, GiocoID, TitoloGioco, Tipo, RisposteEsatte, TotaleDomande, TempoMs, TempoFormattato, Punteggio, StatoInvio, ParoleIndovinate, Superato, SetAssegnato, AiutiUsati, Errori, PezziSistemati, Completato, TempoEffettivoMs, ImmagineAssegnata, Stella`.

Se avevi già creato il foglio con una versione precedente, cancella le schede *Risultati*, *Classifica* e *ClassificaGiochi* e rilancia `setupFoglio` (le intestazioni sono cambiate).

Le schede *Classifica* (per giocatrice) e *ClassificaGiochi* (per puntata) si aggiornano da sole e sono ordinate per **parole indovinate (decrescente)** e poi **tempo netto (crescente)**.

## Come si cambiano date e giochi

Tutto sta in `config.js`, campo `games`. Per ogni puntata imposti:

- `opensAt` e `closesAt` in formato ISO con fuso **Europe/Rome**, es. `"2026-12-03T20:00:00+01:00"`
- Alle 20:00 / 16:00 in punto la puntata si apre; alle 21:15 / 23:00 in punto è già chiusa
- `type`: `"bonus"` (veloce, un'ora e un quarto) oppure `"normale"` (impegnativo, più giorni; risultati annunciati dopo la chiusura)
- `pace`: `"veloce"` oppure `"impegnativo"` (testo in card; se manca, si ricava da `type`)
- `engine`: `memory` | `impiccato` | `cruciverba` | `crittogramma` | `puzzle` | `dadi` | `musica` | `bowling` | `scacco` | `botole`
- `scoringMode`: `"tempo"`, `"tempo_e_risposte"`, `"parole_e_tempo"` (Impiccato), `"puzzle"`, `"dadi"`, `"crittogramma"` oppure `"rebus"`
- `data`: i contenuti del singolo gioco (coppie del memory, parole dell'impiccato, ecc.)

La mappatura dei motori alle date è **provvisoria** finché Francesca non assegna il gioco definitivo a ogni puntata: basta cambiare `engine`, `title`, `subtitle` e `data`.

## Impiccato · «Il giullare e la forca» (bonus del 3 dicembre)

- 1 giro da **5 nomi** di cinema e musica d'Asia: si giocano **sempre tutti e 5**, anche se se ne indovinano solo 1 o 2 (o nessuno). Si **supera il turno con almeno 3 nomi indovinati**.
- Classifica: prima le parole indovinate, a parità vince il **tempo netto** più breve.
- **5 set da 5 nomi**, assegnati dal nickname (stesso nickname → stesso set, anche ricaricando).
  I nomi stanno in `config.js` (`IMPICCATO_SETS`): basta cambiare `word` e `clue`.
  Per forzare un set a una giocatrice: `setOverrides: { "Luna": 3 }`.
- Ogni parola ha **6 errori**: contano la lettera sbagliata e il nome intero sbagliato. Al 6° errore la parola è persa.
- Il **giullare cammina verso la forca**: un passo per ogni errore; all'ultimo errore salta via, alla parola indovinata fa un saltello.
- **AIUTO**: dopo 2 nomi interi sbagliati sulla stessa parola si attiva; svela una lettera (mai l'ultima) e si ricarica per 60 secondi di tempo netto (in pausa si ferma).
- Immagini: `assets/impiccato_forca.webp` e `assets/impiccato_giullare.webp` (da PNG con `python3 tools/prepara_immagini.py FORCA.png GIULLARE.png`).
- Nel foglio Google arrivano: parole indovinate, superato sì/no, tempo netto, set assegnato, aiuti usati.

## Puzzle · «Il fotogramma frantumato» (normale del 5–6 dicembre)

Apre sabato 5 dicembre alle 16:00 e chiude domenica 6 dicembre alle 23:00 (Europe/Rome).

- **3 immagini a rotazione** (still promozionali di titoli asiatici recenti), assegnate dal **nickname**: stesso nickname → stessa immagine, anche ricaricando, così le vicine non si suggeriscono. Per forzarne una: `imageOverrides: { "Luna": 2 }` (numeri da 1 a 3).
- L'immagine si **frantuma in 30 pezzi** (griglia 6 × 5, forme a incastro tipo jigsaw uguali per tutte) che si sparpagliano nel vassoio sotto il riquadro tratteggiato. Animazione di frantumazione all'avvio (disattivata con *prefers-reduced-motion*).
- Pezzi **magnetici**: si trascinano con dito o mouse (pointer events; i pezzi bloccano lo scorrimento della pagina solo mentre li trascini). Vicino al loro posto (raggio 0,6 × il lato corto del pezzo) si agganciano e restano fissati. **↻ Riordina** rimette in ordine i pezzi ancora da sistemare nel vassoio.
- **AIUTO**: sistema da solo un pezzo (preferisce uno confinante con pezzi già a posto). Il **primo aiuto si accende dopo 3 minuti di tempo netto**, poi **si ricarica per 5 minuti di tempo netto** (in pausa si ferma), **al massimo 5 aiuti**. Il numero di aiuti usati è conteggiato.
- **Classifica**: prima chi ha la **stella ⭐** (titolo indovinato), poi il **tempo effettivo** = tempo netto + **60 secondi per ogni aiuto usato**; a parità, meno aiuti; poi chi ha inviato per primo. Chi non completa il puzzle resta in fondo. Francesca ha chiesto che in classifica contino «il tempo e la stella»: il tempo usato è quello effettivo, con la penalità degli aiuti (gli aiuti restano visibili). Punteggio mostrato: `(stella ? 100.000 : 0) + max(0, 10.000 − secondi effettivi)` (la classifica usa stella e tempo effettivo, non il punteggio).
- **Pausa**: pezzi e riquadro si offuscano e il tempo (e la ricarica dell'aiuto) si fermano.
- **Salvataggio**: posizione di ogni pezzo, pezzi sistemati, aiuti, tentativi sul titolo, ricarica e tempo netto sono salvati in localStorage a ogni mossa: si riprende anche giorni dopo, finché la puntata è aperta — anche a metà della domanda sul titolo, con i tentativi già usati. Dopo l'invio del risultato non si può rigiocare per rifarsi.
- A puzzle ricomposto il cronometro si ferma: **non si rivela il titolo**, ma un **indizio** (campo `indizio` in `config.js`) e la domanda «Di che drama si tratta?». Hai **3 tentativi** (`guessMax`). Il confronto è tollerante (maiuscole, accenti, punteggiatura, articoli, piccoli refusi) e accetta i titoli in `titoliAccettati` più il titolo ufficiale e quello originale. Il tempo per indovinare **non conta**. Dopo la risposta (giusta o tentativi finiti) compaiono titolo, anno, piattaforma e la scheda risultato con stella sì/no.
- Nel foglio Google arrivano: pezzi sistemati, completato sì/no, tempo netto, tempo effettivo, aiuti usati, immagine assegnata, stella sì/no. Parametri modificabili in `config.js` (`PUZZLE_REGOLE`): `firstHelpAfterSec`, `helpCooldownSec`, `helpMax`, `helpPenaltySec`, `guessMax`.

### Le 3 immagini (uso per gioco privato del forum)

| # | Titolo | Anno | Piattaforma | Disponibilità (fonte) | Immagine (fonte) |
|---|--------|------|-------------|------------------------|------------------|
| 1 | *When Life Gives You Tangerines* (폭싹 속았수다) — serie coreana | 2025 | **Netflix** | [pagina Netflix](https://www.netflix.com/title/81681535) · [Netflix Tudum](https://www.netflix.com/tudum/articles/when-life-gives-you-tangerines-release-date-news) | still promozionale 1920×1080 da [TMDB](https://image.tmdb.org/t/p/original/tlwHxXNuuseSkscIfRRiCYdTXlk.jpg) |
| 2 | *Moon River* (이강에는 달이 흐른다) — serie coreana, Viki Original | 2025 | **Viki** (Rakuten Viki) | [pagina Viki](https://www.viki.com/tv/41235c-moon-river) · [Variety](https://variety.com/2025/tv/news/kang-tae-oh-kim-se-jeong-moon-river-lee-jae-wook-last-summer-rakuten-viki-1236556072/) | still promozionale 3840×2160 da [TMDB](https://image.tmdb.org/t/p/original/2i4WbWTwMNTHAVuoAcAUrI05PP1.jpg) |
| 3 | *Broken Rage* (ブロークン・レイジ) — film di Takeshi Kitano | 2024 (Venezia) · su Prime Video dal 14 feb 2025 | **Prime Video** | [Amazon MGM Studios](https://press.amazonmgmstudios.com/us/en/press-release/prime-video-to-premiere-amazon-original-film-broke) · [Variety](https://variety.com/2025/tv/news/takeshi-kitano-broken-rage-prime-video-1236277183/) | still promozionale 3649×2052 da [TMDB](https://image.tmdb.org/t/p/original/vJ8hQnwkNjTZ7LiZirfIZ6Im9aa.jpg) |

Le immagini sono state ritagliate in 3:2 e ottimizzate in webp 1200×800 (`assets/puzzle/puzzle-1.webp`, `-2`, `-3`) con `python3 tools/prepara_puzzle.py`. La disponibilità sulle piattaforme può variare da paese a paese e nel tempo (le licenze di Viki e Netflix cambiano).

## Crittogramma · «Messaggi cifrati» (normale dell'11–13 dicembre)

- **Gioco**: nove frasi in italiano, dalla più facile alla più difficile. Ogni lettera è nascosta da un simbolo (24 forme SVG); stesso simbolo = stessa lettera nella stessa frase. Spazi e punteggiatura si vedono, gli accenti no (è = E, già = GIA). In ogni casella il **simbolo resta sempre sopra** e la lettera scelta compare sotto; una **tabella dei simboli** permette di correggere o cancellare in qualsiasi momento (lettere doppie segnalate in rosso). Si può usare anche la tastiera fisica. Quando si preme «Controlla la frase», le lettere giuste si illuminano di verde e restano verdi; le altre no (niente indizio prima del controllo).
- **Catena**: la frase n+1 si apre solo dopo aver decifrato la n (pulsante «Controlla la frase») **e** chiuso la domanda sul drama. Le pillole in alto mostrano lo stato (✓, ⭐, 🔒).
- **Drama e stellina**: elenco fisso di 19 titoli (i 9 giusti + 10 intrusi, in ordine alfabetico). **2 tentativi** per frase (`tentativiDrama`), oppure «Salta». Stellina ⭐ se indovini. A fine passaggio il drama giusto viene rivelato.
- **Aiuto 💡**: svela la lettera del simbolo scelto. Primo aiuto 3 minuti dopo l'apertura di ogni frase, poi uno ogni 10 minuti, massimo 5 in tutta la puntata, e **+30 secondi** sul momento di conclusione per ogni aiuto (`aiutoPrimoSec`, `aiutoRicaricaSec`, `aiutiMax`, `aiutoPenalitaSec` in `CRITTO_REGOLE`). La lettera svelata è **GIALLA e FISSA**: è bloccata (`q.lock`), non si sovrascrive né si cancella (tabella, tastiera a schermo, tastiera fisica), resta gialla anche dopo «Controlla la frase» e a frase risolta, e sopravvive alla ricarica; all'avvio `enforceLocks` rimette a posto una lettera fissa persa da un salvataggio danneggiato.
- **Indizi sul drama 🔎**: ogni frase ha **almeno 5 indizi** (ora 6) su attori e attrici, anno, nazionalità e particolarità del drama, dal più vago al più rivelatore, **senza mai il titolo** (un test lo controlla). Il primo esce **1 minuto dopo il «via»** della frase (`q.started`, timestamp già salvato nello stato: nessun timer in memoria, quindi reggono ricarica e riapertura), poi **uno al minuto** (`indizioPrimoSec`, `indizioOgniSec` in `CRITTO_REGOLE`). Riquadro pieghevole sotto la frase con conto alla rovescia («prossimo tra 0:42»); resta visibile durante «da quale drama viene?» e sparisce a drama chiuso. Nessuna modifica a `Code.gs`, al punteggio né al formato dello stato salvato (versione 1: gli stati già salvati continuano a funzionare).
- **Segretezza degli indizi**: nel `config.js` gli indizi sono **offuscati** come le frasi (campo `indizi` di ogni frase, XOR con la chiave + 4 cifre esadecimali per carattere, `encodeClue`/`decodeClue`). Il testo in chiaro con le **fonti** (Wikipedia) sta in `data/critto_indizi.json`, che è nel `.gitignore` e non viene pubblicato. Per cambiarli: modifica quel file e lancia `node tools/critto_indizi.mjs` (riscrive i campi `indizi` nel config; servono almeno 5 indizi per frase).
- **Classifica**: 1) frasi decifrate (max 9), 2) stelline, 3) a parità vince chi ha concluso per prima: conta il **momento** (es. «12 dic 18:40») in cui ha risolto l'ultima frase (+ penalità aiuti). Il tempo netto non conta (il cronometro è nascosto e non si mette in pausa).
- **Tre giorni**: lo stato (lettere, frasi risolte, stelline) è salvato nel browser; si può chiudere e riprendere quando si vuole. Una prova fatta in anteprima/modalità libera viene scartata all'apertura della puntata.
- **Invio alla classifica**: a ogni frase risolta e a ogni stellina parte un aggiornamento *cumulativo* (in coda se offline; quelli vecchi ancora in coda vengono sostituiti). Alla fine delle nove si invia il risultato finale (`completato: sì`).
- **Anti-copia**: nel DOM non c'è mai il testo della frase (simboli = SVG, lettere disegnate da un pseudo-elemento CSS), `user-select: none` e `-webkit-touch-callout: none` (niente selezione né pressione lunga), bloccati copia/taglia/incolla/menu contestuale/trascinamento, stampa disattivata sul gioco. Nel `config.js` le frasi sono **offuscate** (XOR + esadecimale) e la chiave dei simboli è diversa per ogni giocatrice (seme = nickname + puntata + frase). Non è una cassaforte (chi apre gli strumenti per sviluppatori può decodificare, e uno screenshot si può sempre fare), ma impedisce il copia-incolla e la ricerca su Google.
- **Cambiare una frase**: in una console con `core.js` e `games/crittogramma.js` caricati, `GameEngines.crittogramma.encodeText("Nuova frase")` restituisce il testo offuscato da mettere in `cifrata`; `dramaKey` = `PiattaformaCore.hashString(idDrama + "|" + idFrase)`.
- **Google Sheets** (serve **ri-distribuire `Code.gs`**): le righe del Crittogramma riusano le colonne esistenti (RisposteEsatte/ParoleIndovinate = frasi, TotaleDomande = 9, TempoMs = conclusione − apertura, TempoFormattato = «12 dic 18:40», **Stella = numero di stelline**, Completato = sì/no, AiutiUsati, Errori). Lo script aggiorna la riga della giocatrice solo se migliora e ordina `ClassificaGiochi` per frasi → stelline → momento. Il momento non entra nel tempo totale della classifica generale. Senza la nuova versione dello script la riga resterebbe ferma al primo invio.

## Emoji-rebus · «Che canzone è?» (bonus del 16 dicembre)

- **Gioco**: 7 rebus di canzoni K-pop in emoji (First Snow, Mic Drop, Pirate King, Ring Ding Dong, Don't Wanna Cry, God's Menu, Love Scenario). Per ognuno si sceglie il titolo da un elenco di 14 (le 7 giuste + 7 intruse) e poi il gruppo tra i 30 di `DADI_GRUPPI`. Stellina ⭐ solo se titolo e gruppo sono entrambi giusti; poi si passa al rebus successivo anche in caso di errore.
- **Ordine**: i 7 rebus e i 14 titoli sono mescolati in modo diverso per ogni giocatrice (seme = nickname + puntata, salvato nello stato e stabile al ricaricamento). Non c'è un ordine di difficoltà fisso.
- **Classifica**: 1) titoli giusti, 2) stelline, 3) a parità il tempo netto più breve. Nessun audio.
- **Google Sheets**: le righe riusano le colonne esistenti (ParoleIndovinate = titoli, Stella = numero di stelline, TempoFormattato = mm:ss, Completato). Serve una nuova versione dello script (dopo quella del Crittogramma) perché le stelline entrino negli spareggi e il tempo del rebus conti nel totale generale. Senza lo script nuovo il primo invio arriva lo stesso, ma le stelline possono non ordinare la puntata.

## Struttura della cartella

```
piattaforma_asia/
  index.html
  styles.css
  app.js
  core.js              ← timer, punteggi, coda, calendario (testabile)
  config.js            ← date, testi, endpoint Sheets
  manifest.webmanifest
  sw.js
  assets/              ← mascotte, avatar, icone, font, puzzle/ (3 immagini)
  games/               ← un file per tipo di gioco (plugin)
  google-apps-script/Code.gs
  tests/verify.mjs
  anteprime/           ← screenshot di verifica
  README.md
```

## Test automatici

```bash
node tests/verify.mjs
```

Verificano lo stato dei giochi (prima / durante / dopo, compresi i confini esatti 20:00, 21:15, 16:00, 23:00 e il passaggio di giorno e di mese), il cronometro con pausa e persistenza, la coda offline, il completamento di Memory, Impiccato e Puzzle (rotazione immagini, aggancio magnetico, aiuto, indizio e titolo, stella, pausa/ripresa, salvataggio, classifica), la validità dei file e che la lista del Service Worker coincida con gli asset reali. Le anteprime mobile e desktop vengono salvate in `anteprime/`.

## Bowling · «Strike d'Asia» (bonus del 23 dicembre, spostato dal 22)

Sostituisce l'Impiccato bis. Motore: `games/bowling.js`; domande: `data/bowling_domande.js`; regole in `config.js` (`BOWLING_REGOLE`).

**Come si gioca.** 3 tiri. Si tocca la corsia e si trascina verso il basso (dito o mouse), poi si rilascia: la palla parte nella direzione opposta, come una fionda; la lunghezza del trascinamento è la forza (barra «Forza», con la fascia consigliata tratteggiata). Una piccola fisica (collisioni palla-birilli e birilli-birilli) con un pizzico di casualità (la palla curva un po' e ogni tiro è diverso) abbatte da 0 a 10 birilli. Con la mira giusta e forza media/alta lo strike esce circa 1 volta su 7–10; tirando a caso, meno.

| Birilli | Domanda | Se rispondi giusto |
|---|---|---|
| 0 (canale) | consolazione, facile | 1 punto |
| 1–3 | facile | tanti punti quanti i birilli |
| 4–6 | media | tanti punti quanti i birilli |
| 7–9 | difficile | tanti punti quanti i birilli |
| 10 (strike) | bonus molto difficile («cervellotica») | **20 punti** |

Risposta sbagliata o tempo scaduto = 0. Quattro risposte a scelta multipla, pulsanti grandi, conto alla rovescia di 15 secondi (20 per lo strike; si cambia in `limits`). Massimo 60 punti (3 strike).

**Classifica.** Prima i punti, a parità il tempo netto (la pausa non conta), come Dadi e Impiccato: `scoringMode: "bowling"` ha lo stesso punteggio ordinabile dei Dadi (`punti × 10000 + max(0, 9999 − secondi)`). Il foglio riceve `risposteEsatte` = punti, `totaleDomande` = 60, `errori` = risposte sbagliate: **non serve ridistribuire l'Apps Script** (`Code.gs` è invariato; il 23 dic l'ID `2026-12-23-bonus` non è in `FINESTRE_PUNTATE`, quindi l'Apps Script accetta i risultati senza controllo di finestra: la finestra 20:00–21:15 la fa rispettare il sito). La classifica generale somma i punti come per gli altri bonus.

### Domande diverse per ogni giocatrice
Le 260 domande (consolazione 40, facile 60, media 60, difficile 60, strike 40) sono divise in **30 mazzetti privati da 8** (1 consolazione, 2 facili, 2 medie, 2 difficili, 1 strike), uno per «slot». Nessuna domanda sta in due mazzetti, quindi **due giocatrici con slot diversi non vedono mai la stessa domanda**, qualunque cosa tirino (e a ogni giocatrice la stessa domanda non esce due volte). Se una giocatrice fa più tiri nella stessa fascia (es. tre tiri da 7–9 birilli) e il suo mazzetto di quel livello finisce, pesca dal proprio mazzetto del livello più vicino: i punti restano quelli dei birilli. Restano 10 domande di consolazione e 10 strike di riserva.

Lo slot si sceglie così, in ordine:
1. `slotOverrides` in `BOWLING_REGOLE`: `{"nickname": 12}` (numero 1–30) per sistemare a mano un caso.
2. `slotRoster`: l'elenco delle giocatrici, ognuna con uno slot diverso. **Va generato prima del 22 dicembre**, a gioco del 16 dic concluso (quando hanno giocato quasi tutte): scarica il foglio *Risultati* in CSV (o scrivi i nomi, uno per riga) e lancia `python3 tools/bowling_slots.py risultati.csv`; incolla il risultato al posto di `slotRoster: {}` in `config.js`. Nel repository finiscono solo le impronte (hash) dei nickname, non i nomi.
3. Chi non è nell'elenco (arriva all'ultimo) va in uno slot ancora libero, scelto dall'impronta del nickname: finché ci sono slot liberi resta comunque diversa da tutte le altre.

Maiuscole, accenti e spazi doppi nel nickname non contano. Se l'elenco non viene generato, il gioco funziona lo stesso (slot dal nickname tra tutti e 30), ma con ~30 giocatrici due nomi potrebbero cadere nello stesso slot e avere le stesse domande: per questo conviene creare l'elenco.

### Le risposte non stanno nel sito
Il repository GitHub è pubblico, quindi `data/bowling_domande.js` contiene solo un'**impronta** (hash) della risposta giusta, non la risposta. Il file con le risposte in chiaro e le fonti (`data/bowling_domande.json`) è in `.gitignore` e **non va mai pubblicato**. Per cambiare una domanda: modifica il `.json` (campo `ok` = indice 0–3 della risposta giusta) e rilancia `python3 tools/prepara_bowling.py`, che rigenera `bowling_domande.js`; poi alza la versione della cache in `sw.js`.

### Prova
Con `?preview=scervella26` il Bowling si apre e si gioca in modalità libera (non va in classifica). `node tests/verify.mjs` prova fisica, mazzetti disgiunti, punteggi e il gioco completo in Chrome mobile e desktop (screenshot in `anteprime/`).

## Scacco...Matto!! (normale del 18–20 dicembre)

Al posto del Cruciverba del 18–20 dic (il Cruciverba resta per il 31 dic). Motore: `games/scacco.js`; domande: `data/scacco_domande.js`; regole in `config.js` (`SCACCO_REGOLE`).

**Come si gioca.** Tabellone 7 colonne × 12 file: si parte dal basso (fila 0) e si arriva in cima, sotto il **torii rosso** che si illumina (fila 12). All'inizio ogni giocatrice sceglie il **colore della pedina** (10 colori). A ogni turno sceglie uno dei **tre sacchetti rossi** 1, 2, 3: il sacchetto si agita ed esce una domanda a scelta multipla (4 risposte) con conto alla rovescia di **15 / 20 / 25 secondi**. Il 3 è più difficile (risposte "trappola").

- Risposta giusta → si accendono le caselle raggiungibili con **fino a 1 / 2 / 3 passi da re** (avanti, di lato, in diagonale, mai indietro) e si tocca quella dove saltare.
- Risposta sbagliata o tempo scaduto → la pedina resta ferma.
- In alcune caselle c'è **vetro nascosto** (circa 1 casella su 4, mappa diversa per ogni nickname, sempre uguale per lo stesso nickname): si frantuma (animazione e suono), resta un buco e la pedina **cade indietro di una fila**. **Tre vetri di fila** → si torna alla partenza; un atterraggio sicuro azzera il contatore (i 3 pallini). Esiste **sempre** un percorso senza vetro (controllato dal codice) e mai due vetri uno sopra l'altro, quindi cadendo si atterra sempre sul sicuro.
- Fine: arrivo al torii (coriandoli), oppure domande finite (16), oppure pulsante «🏳️ Consegna qui la partita» (va toccato due volte). Ricaricando la pagina si riprende esattamente da dove si era (colore, posizione, buchi, domanda in corso).

**Classifica.** Prima chi arriva al torii, ordinate per **tempo netto**; poi le altre per **fila raggiunta** e, a parità, tempo. Il foglio riceve `risposteEsatte` = fila (12 = torii), `totaleDomande` = 12: **`Code.gs` non cambia** (la finestra 18–20 dic c'era già). `scoringMode: "scacco"` = `fila × 10000 + max(0, 9999 − secondi)`.

**Quante domande a testa (5 + 7 + 4 = 16).** All'inizio erano 14 (5 + 5 + 4); il 10 dicembre Francesca ha chiesto qualche domanda in più nel sacchetto 2, quindi il sacchetto 2 è passato da 5 a 7 domande a testa (60 nuove domande, banca 150 + 210 + 120 = 480). Le 60 nuove sono in coda a `sacchetto2` nel JSON (id t2-151…t2-210, campo `nuova: true`) e `deckBlocks` in `SCACCO_REGOLE` le distribuisce 2 a testa **in coda** al mazzetto del sacchetto 2: le 5 domande originali di ogni mazzetto restano quelle di prima.

**Perché prima 14 domande a testa (5 + 5 + 4).** Simulazione con risposte giuste 85% / 70% / 50% e vetro al 22%: con 12 domande arriva al torii circa il 69% delle giocatrici, con 14 circa l'83% (ne servono di solito 9–11), con 15 l'89%. 14 lascia la sfida aperta ma non frustrante. Banca: 150 + 150 + 120 = 420 domande = 30 mazzetti disgiunti.

### Domande diverse per ogni giocatrice
Come nel Bowling: 30 slot, mazzetti disgiunti (nessuna domanda in due mazzetti), slot scelto da `slotOverrides` → `slotRoster` → impronta del nickname tra gli slot liberi. Per essere sicure che ~30 giocatrici abbiano tutte slot diversi, prima del 18 dic: `python3 tools/scacco_slots.py risultati.csv` e incolla il risultato al posto di `slotRoster: {}` in `SCACCO_REGOLE` (è lo stesso calcolo del Bowling).

### Le risposte non stanno nel sito
`data/scacco_domande.json` (risposte in chiaro + link alla fonte) è in `.gitignore`. Per cambiare una domanda: modifica il `.json` (`ok` = indice 0–3 della giusta), poi `python3 tools/prepara_scacco.py` rigenera `scacco_domande.js` (solo impronte) e alza la cache in `sw.js`. Se togli o aggiungi domande, aggiorna anche `ATTESE` in `prepara_scacco.py` e `deck`/`slots` in `SCACCO_REGOLE` (servono slots × deck domande per sacchetto).

### Pedina: colori e immagine
- La pedina è un disegno SVG originale (cappello di Babbo Natale e lucine) dentro `games/scacco.js` (`PEDINA_SVG`). Il corpo prende il colore dalla variabile CSS `--pedina-colore`; contorno `--pedina-bordo` / `--pedina-bordo-w`, riflesso `--pedina-luce`; grandezza sul tabellone `--sc-pawn-scale` in `styles.css`.
- **Colori**: in `config.js` → `SCACCO_REGOLE.colori` (`{ id, nome, hex }`): si cambia l'`hex`, si toglie o si aggiunge una voce. Giallo, bianco, celeste e rosa hanno il contorno scuro; nero, blu e viola contorno e riflesso chiari (elenchi `CHIARI` / `SCURI` in `games/scacco.js`).
- **Usare un'immagine al posto del disegno**: metti il file (PNG trasparente, meglio verticale ~100×140) in `assets/`, scrivi `pedinaImmagine: "assets/pedina.png"` in `SCACCO_REGOLE` e aggiungilo agli `ASSETS` di `sw.js` (alzando la versione). Il colore scelto viene steso sopra l'immagine in modalità "multiply" (le parti chiare/grigie si colorano). Per tornare al disegno: `pedinaImmagine: ""`.
- Anteprima delle 10 pedine: `tools/anteprima_pedine.html` (screenshot `anteprime/scacco-pedine-10-colori.png`).

### Prova
Con `?preview=scervella26` si apre e si gioca in modalità libera. `node tests/verify.mjs` prova vetro (percorso sicuro su 400 mappe, mai vetri sovrapposti), mosse, reset dopo 3 vetri di fila, mazzetti disgiunti, punteggio e classifica, e la partita in Chrome mobile 390×844 e desktop 1280×800 (screenshot `anteprime/scacco-*.png`).


## Botole Musicali (bonus del 29 dicembre)

Al posto dello slot «Bonus musicale · Caccia all'OST» del 29 dic (20:00–21:15). Motore: `games/botole.js` (disegni SVG originali e stile dentro il file); canzoni: `data/botole_brani.js`; regole in `config.js` (`BOTOLE_REGOLE`). Il titolo si cambia nella voce del 29 dic in `config.js` (`title`, `subtitle`).

**Come si gioca.** 8 canzoni a testa. Si tocca «▶ Ascolta la canzone»: parte un pezzetto (da un punto a caso tra 0 e 12 secondi dell'anteprima) e sulle **4 piattaforme** compaiono 4 titoli. Si porta l'omina con le cuffie sulla piattaforma giusta entro **15 secondi**: sul telefono toccando la piattaforma o scorrendo col dito (← → per spostarsi, giù per saltare), sul computer cliccando o con le frecce ← → e ↓/Invio (anche i tasti 1–4).
- Titolo giusto → la piattaforma diventa verde: **5 punti + fino a 5 punti di velocità** (6–10).
- Titolo sbagliato o tempo scaduto → la botola si apre, l'omina ci cade dentro, 0 punti.
- I 3 titoli trabocchetto sono canzoni vere dello stesso artista (o della stessa colonna sonora), di solito dello stesso periodo.

**Classifica.** Punti (massimo 80), poi tempo netto: `scoringMode: "bowling"` (stesso numero ordinabile di Dadi e Bowling). Il foglio riceve `risposteEsatte` = punti, `totaleDomande` = 80, `errori` = cadute: **Code.gs non cambia** (la finestra del 29 dic era già in `FINESTRE_PUNTATE`).

### Audio: solo anteprime ufficiali iTunes
Nel sito **non c'è nessun file audio**. Per ogni canzone la banca contiene l'identificativo iTunes (trackId, offuscato). Al tocco su «Ascolta» la pagina chiede l'anteprima di 30 secondi all'API pubblica di iTunes (`https://itunes.apple.com/lookup?id=…`) e la riproduce direttamente dai server Apple (`audio-ssl.itunes.apple.com`):
1. con `fetch` (iTunes risponde con `Access-Control-Allow-Origin: *`);
2. se il browser blocca, con JSONP (`&callback=`);
3. in ultima istanza con l'indirizzo dell'anteprima salvato quando è stata preparata la banca.

Il conto alla rovescia parte solo quando la musica suona davvero. Se un'anteprima non si carica entro 10 secondi arriva una **canzone di riserva** dello stesso mazzetto, **senza penalità**. In pausa (o cambiando scheda) la musica si ferma insieme al cronometro.

### Canzoni diverse per ogni giocatrice
250 canzoni in **25 mazzetti privati da 10** (8 da giocare + 2 di riserva), con 10 gruppi diversi in ogni mazzetto (K-pop, J-pop, anime, C-pop, OST dei K-drama). Nessuna canzone sta in due mazzetti. Lo slot si sceglie come nel Bowling: `slotOverrides` (`{"nickname": 1–25}`), poi `slotRoster` (generato con `python3 tools/botole_slots.py risultati.csv`, da incollare in `BOTOLE_REGOLE`; va fatto prima del 29 dic, dopo il Bowling), poi uno slot libero dall'impronta del nickname. Con più di 25 giocatrici serve una banca più grande (`tools/botole_banca.py --slots 30`).

### Le risposte non stanno nel sito
In `data/botole_brani.js` la risposta giusta è solo un'impronta (hash di «id|titolo»), mentre trackId, anteprima e artista sono offuscati. I file con le risposte in chiaro sono in `.gitignore` e **non vanno mai pubblicati**: `data/botole_brani.json` (banca completa, con trabocchetti, album, anno e link iTunes), `data/botole_raccolta.json` (le canzoni trovate su iTunes) e `data/botole_fonti.json` (la lista curata). Limite noto: chi apre gli strumenti per sviluppatori del browser durante l'ascolto può leggere la risposta di iTunes con il titolo (sul telefono è praticamente impossibile; sul computer va fatto apposta mentre corre il conto alla rovescia).

**Rifare o cambiare le canzoni:**
1. modifica `data/botole_fonti.json` (gruppi di canzoni) e lancia `python3 tools/botole_raccogli.py` (cerca su iTunes, ~20 richieste al minuto);
2. `python3 tools/botole_banca.py --slots 25` (sceglie trabocchetti e mazzetti, scrive `botole_brani.json` e `botole_brani.js`);
3. per correggere una sola canzone basta modificare `data/botole_brani.json` (campi `opzioni` e `ok`) e lanciare `python3 tools/prepara_botole.py`;
4. prima della puntata: `python3 tools/prepara_botole.py --verifica` ricontrolla su iTunes che ogni anteprima esista ancora;
5. alza la versione della cache in `sw.js`.

### Prova
Con `?preview=scervella26` il gioco si apre in modalità libera (non va in classifica). `node tests/botole.mjs` prova banca, impronte, mazzetti disgiunti, punteggi e una partita completa in Chrome desktop e telefono con le vere anteprime iTunes (CORS e JSONP, canzone di riserva, pausa, ricarica, botola, tempo scaduto); l'invio al foglio viene intercettato (non arriva al foglio vero).
