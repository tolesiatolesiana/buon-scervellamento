# Buon Scervellamento!

Piattaforma mobile-first di giochi a puntate su **cinema e musica dell'Asia** (K-drama, C-drama, J-drama, K-pop, C-pop, J-pop, OST). Pensata per circa 30 giocatrici di un forum: un solo link, nome all'ingresso, cronometro con pausa/ripresa, uso anche offline e **classifica privata su Google Sheets** visibile solo a te.

Le **date e gli orari veri** di dicembre 2026 sono già in `config.js`. I giochi **Impiccato (3 dic)** e **Puzzle (5–6 dic)** sono confermati e pronti; i contenuti degli altri (tranne Memory di prova) arriveranno dopo: la mappatura delle altre date è ancora provvisoria.

## Cosa c'è già pronto

- Home con il calendario reale di dicembre: ogni puntata ha apertura e chiusura esatte, etichetta **Bonus** (veloce, 2 ore) o **Normale** (impegnativo, più giorni), countdown all'apertura o alla chiusura, e «Puntata conclusa» dopo la scadenza.
- Quattro giochi giocabili:
  - **Memory · Icone d'Asia** (normale) — 6 coppie, mosse, tempo netto.
  - **Impiccato · Il giullare e la forca** (bonus, 3 dic) — 5 nomi, tastiera italiana, aiuto a ricarica.
  - **Puzzle · Il fotogramma frantumato** (normale, 5–6 dic) — 30 pezzi magnetici con incastri jigsaw, 3 immagini a rotazione.
  - **Dadi K-pop · Chi c'è sul dado?** (bonus, 9 dic) — 5 manche: un dado 3D gira per 10 secondi (nomi di gruppi K-pop in stampatello o forme geometriche), poi si scelgono i gruppi visti da un elenco fisso di 30 + «NON C'È». Punti: +1 per gruppo giusto, −1 per sbagliato (min 0 per manche), «NON C'È» giusto = 1; 15 punti in tutto per tutte; a parità vince il tempo netto. Gruppi, durata e manche si cambiano in `config.js` (`DADI_GRUPPI`, `DADI_REGOLE`). Nessuna musica di sottofondo.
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
- `engine`: `memory` | `impiccato` | `cruciverba` | `crittogramma` | `puzzle` | `dadi` | `musica`
- `scoringMode`: `"tempo"`, `"tempo_e_risposte"`, `"parole_e_tempo"` (Impiccato), `"puzzle"` oppure `"dadi"`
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
