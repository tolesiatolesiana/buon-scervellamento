#!/usr/bin/env python3
"""
Assegna a ogni giocatrice uno «slot» (1–30) di Scacco...Matto!! e stampa la riga da incollare in config.js
(SCACCO_REGOLE → slotRoster). Così ognuna ha il suo mazzetto di 14 domande (5 + 5 + 4), diverso da tutte le altre.

Nel risultato NON ci sono i nomi, solo le impronte (hash) dei nickname: il repository è pubblico.

Uso (come per il Bowling):
  python3 tools/scacco_slots.py "Tolesia Tolesiana" "Anna" "Giulia"
  python3 tools/scacco_slots.py elenco.txt            # un nome per riga
  python3 tools/scacco_slots.py risultati.csv         # CSV esportato dal foglio (colonna «Giocatrice»)

Nota: il calcolo è lo stesso del Bowling, quindi con lo stesso elenco di nomi esce lo stesso slotRoster
(si può incollare la stessa riga in BOWLING_REGOLE e in SCACCO_REGOLE).
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bowling_slots  # noqa: E402

bowling_slots.__doc__ = __doc__

if __name__ == "__main__":
    bowling_slots.main()
