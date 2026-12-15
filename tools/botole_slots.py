#!/usr/bin/env python3
"""
Assegna a ogni giocatrice uno «slot» di Botole Musicali e stampa la riga da incollare in config.js
(BOTOLE_REGOLE → slotRoster). Così ognuna ha il suo mazzetto di canzoni, diverso da tutte le altre.

Nel risultato NON ci sono i nomi, solo le impronte (hash) dei nickname: il repository è pubblico.

Uso (come per Bowling e Scacco):
  python3 tools/botole_slots.py "Tolesia Tolesiana" "Anna" "Giulia"
  python3 tools/botole_slots.py elenco.txt            # un nome per riga
  python3 tools/botole_slots.py risultati.csv         # CSV esportato dal foglio (colonna «Giocatrice»)

Gli slot sono quelli della banca (data/botole_brani.js → slots, oggi 25): con più giocatrici di così
bisogna aggiungere canzoni (tools/botole_banca.py --slots N).
"""
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bowling_slots  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
try:
    with open(os.path.join(ROOT, "data", "botole_brani.js"), encoding="utf-8") as f:
        m = re.search(r'"slots":(\d+)', f.read())
        bowling_slots.N_SLOT = int(m.group(1)) if m else 25
except OSError:
    bowling_slots.N_SLOT = 25
bowling_slots.__doc__ = __doc__

if __name__ == "__main__":
    bowling_slots.main()
