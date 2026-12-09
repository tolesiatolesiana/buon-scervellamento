#!/usr/bin/env python3
"""
Assegna a ogni giocatrice uno «slot» (1–30) del Bowling e stampa la riga da incollare in config.js
(BOWLING_REGOLE → slotRoster). Così ognuna ha un mazzetto di domande diverso da tutte le altre,
senza il rischio che due nickname finiscano per caso nello stesso slot.

Nel risultato NON ci sono i nomi, solo le impronte (hash) dei nickname: il repository è pubblico.

Uso:
  python3 tools/bowling_slots.py "Tolesia Tolesiana" "Anna" "Giulia"
  python3 tools/bowling_slots.py elenco.txt            # un nome per riga
  python3 tools/bowling_slots.py risultati.csv         # CSV esportato dal foglio (colonna «Giocatrice»)

Le maiuscole, gli accenti e gli spazi doppi non contano (come nel gioco).
Le nuove giocatrici che arrivano dopo (non nell'elenco) vanno comunque negli slot rimasti liberi.
"""
import csv
import os
import sys
import unicodedata

N_SLOT = 30


def normalizza(nome):
    s = unicodedata.normalize("NFD", str(nome).strip().lower())
    s = "".join(c for c in s if not unicodedata.combining(c))
    return " ".join(s.split())


def fnv1a(testo):
    h = 0x811C9DC5
    dati = testo.encode("utf-16-le")
    for i in range(0, len(dati), 2):
        h ^= dati[i] | (dati[i + 1] << 8)
        h = (h * 0x01000193) & 0xFFFFFFFF
    return h


def leggi(arg):
    if not os.path.isfile(arg):
        return [arg]
    with open(arg, encoding="utf-8-sig", newline="") as f:
        if arg.lower().endswith(".csv"):
            righe = list(csv.DictReader(f))
            if not righe or "Giocatrice" not in righe[0]:
                sys.exit("Nel CSV manca la colonna «Giocatrice».")
            return [r["Giocatrice"] for r in righe]
        return [r.strip() for r in f if r.strip()]


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    nomi = []
    for a in sys.argv[1:]:
        nomi.extend(leggi(a))
    visti = {}
    for n in nomi:
        k = normalizza(n)
        if k:
            visti.setdefault(k, n)
    if len(visti) > N_SLOT:
        sys.exit("Ci sono %d giocatrici diverse ma gli slot sono %d: alza data.slots in config.js e aggiungi domande." % (len(visti), N_SLOT))
    ordine = sorted(visti, key=lambda k: (fnv1a(k), k))
    roster = {}
    for slot, k in enumerate(ordine):
        roster[str(fnv1a(k))] = slot
    print("// %d giocatrici → slot 0–%d (%d slot liberi per chi arriva dopo)" % (len(ordine), max(0, len(ordine) - 1), N_SLOT - len(ordine)))
    print("slotRoster: {")
    voci = ['  "%s": %d' % (h, s) for h, s in roster.items()]
    print(",\n".join(voci))
    print("}")


if __name__ == "__main__":
    main()
