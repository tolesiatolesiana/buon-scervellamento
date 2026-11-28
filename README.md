# Buon Scervellamento!

Piattaforma mobile-first di giochi a puntate su **cinema e musica dell'Asia** (K-drama, C-drama, J-drama, K-pop, C-pop, J-pop, OST). Pensata per circa 30 giocatrici di un forum: un solo link, nome all'ingresso, cronometro con pausa/ripresa, uso anche offline e **classifica privata su Google Sheets** visibile solo a te.

Le **date e gli orari veri** di dicembre 2026 sono già in `config.js`. I contenuti di ogni gioco (tranne Memory e Impiccato di prova) arriveranno dopo: la mappatura data→gioco è ancora provvisoria.

## Cosa c'è già pronto

- Home con il calendario reale di dicembre: ogni puntata ha apertura e chiusura esatte, etichetta **Bonus** (veloce, 2 ore) o **Normale** (impegnativo, più giorni), countdown all'apertura o alla chiusura, e «Puntata conclusa» dopo la scadenza.
- Due giochi giocabili per provare tutto il giro:
  - **Memory · Icone d'Asia** (normale) — 6 coppie, mosse, tempo netto.
  - **Impiccato · Parole d'Asia** (bonus) — 3 parole con indizio, tastiera italiana, vite.
- Cinque motori già innestati, pronti da riempire: **cruciverba**, **crittogramma**, **puzzle**, **rubik**, **musica**.
- Nome/nickname salvato sul telefono, modificabile prima di iniziare.
- **⏸ Metti in pausa / ▶ Riprendi**: il tabellone si offusca (niente sbirciatine) e il tempo netto si ferma. Se chiudi la scheda o ti arriva una chiamata, il cronometro si pausa da solo e al rientro ti chiede se vuoi riprendere.
- Punteggio con formula trasparente:
  - *solo tempo*: `Punteggio = max(0, 10.000 − secondi netti)`
  - *tempo e risposte*: `Punteggio = (risposte esatte × 1.000) + max(0, 5.000 − secondi netti) − (errori × 50)`
- Coda offline: se non c'è rete (o manca ancora l'URL di Sheets) il risultato resta in locale con il messaggio *«Salvato in locale — verrà inviato appena torna la connessione»* e parte in automatico al ritorno online, oppure con **Sincronizza ora**.
- PWA / Service Worker: dopo la prima apertura, gli asset restano in cache per giocare anche offline.
- Modalità anteprima per te: aggiungi `?preview=1` all'indirizzo per aprire anche i giochi ancora chiusi.

## Come si prova (senza installare nulla)

1. Apri la cartella `piattaforma_asia` con un piccolo server locale (non col `file://`, altrimenti il Service Worker non parte), ad esempio:

   ```bash
   python3 -m http.server 8080 --bind 127.0.0.1
   ```

2. Sul computer: `http://127.0.0.1:8080/`
   Sul telefono (stessa rete Wi-Fi): `http://<IP-del-computer>:8080/`
3. Inserisci un nome, gioca a Memory e Impiccato, prova la pausa e la chiusura/riapertura della scheda.
4. Per vedere i giochi ancora chiusi: `http://127.0.0.1:8080/?preview=1`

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
`Timestamp, Giocatrice, GiocoID, TitoloGioco, Tipo, RisposteEsatte, TotaleDomande, TempoMs, TempoFormattato, Punteggio, StatoInvio`.

La scheda *Classifica* si aggiorna da sola (punti totali, giochi completati, tempo complessivo).

## Come si cambiano date e giochi

Tutto sta in `config.js`, campo `games`. Per ogni puntata imposti:

- `opensAt` e `closesAt` in formato ISO con fuso **Europe/Rome**, es. `"2026-12-03T19:00:00+01:00"`
- Alle 19:00 / 09:00 in punto la puntata si apre; alle 21:00 / 23:00 in punto è già chiusa
- `type`: `"bonus"` (veloce, due ore) oppure `"normale"` (impegnativo, più giorni)
- `pace`: `"veloce"` oppure `"impegnativo"` (testo in card; se manca, si ricava da `type`)
- `engine`: `memory` | `impiccato` | `cruciverba` | `crittogramma` | `puzzle` | `rubik` | `musica`
- `scoringMode`: `"tempo"` oppure `"tempo_e_risposte"`
- `data`: i contenuti del singolo gioco (coppie del memory, parole dell'impiccato, ecc.)

La mappatura dei motori alle date è **provvisoria** finché Francesca non assegna il gioco definitivo a ogni puntata: basta cambiare `engine`, `title`, `subtitle` e `data`.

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
  assets/              ← mascotte, avatar, icone, font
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

Verificano lo stato dei giochi (prima / durante / dopo, compresi i confini esatti 19:00, 21:00, 23:00 e il passaggio di giorno e di mese), il cronometro con pausa e persistenza, la coda offline, il completamento di Memory e Impiccato, la validità dei file e che la lista del Service Worker coincida con gli asset reali. Le anteprime mobile e desktop vengono salvate in `anteprime/`.
