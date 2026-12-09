#!/usr/bin/env python3
"""
Prepara le domande del Bowling per la piattaforma.

Legge data/bowling_domande.json (con la risposta giusta in chiaro: "ok" = indice 0-3, NON va pubblicato)
e scrive data/bowling_domande.js, il file che la pagina carica. In quel file la risposta giusta
non c'è più: resta solo un'impronta (hash FNV-1a di "id|testo della risposta giusta"), la stessa
che calcola games/bowling.js nel browser. Così chi guarda il codice del sito non legge le risposte.

Uso:  python3 tools/prepara_bowling.py
"""
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "data", "bowling_domande.json")
DST = os.path.join(ROOT, "data", "bowling_domande.js")
TIERS = ["consolazione", "facile", "media", "difficile", "strike"]
ATTESE = {"consolazione": 40, "facile": 60, "media": 60, "difficile": 60, "strike": 40}


def fnv1a(text):
    """Stesso calcolo di Core.hashString (unità di codice UTF-16, come charCodeAt)."""
    h = 0x811C9DC5
    data = text.encode("utf-16-le")
    for i in range(0, len(data), 2):
        unit = data[i] | (data[i + 1] << 8)
        h ^= unit
        h = (h * 0x01000193) & 0xFFFFFFFF
    return h


def main():
    with open(SRC, encoding="utf-8") as f:
        src = json.load(f)
    out = {"v": 1, "tiers": {}}
    ids = set()
    for t in TIERS:
        lst = []
        for q in src[t]:
            assert len(q["opts"]) == 4 and 0 <= q["ok"] < 4, q["id"]
            assert len(set(q["opts"])) == 4, "opzioni duplicate in " + q["id"]
            assert q["id"] not in ids, "id doppio " + q["id"]
            ids.add(q["id"])
            lst.append({"id": q["id"], "t": q["tema"], "q": q["q"], "o": q["opts"],
                        "h": fnv1a(q["id"] + "|" + q["opts"][q["ok"]])})
        if len(lst) != ATTESE[t]:
            print("ATTENZIONE: %s ha %d domande (attese %d)" % (t, len(lst), ATTESE[t]), file=sys.stderr)
        out["tiers"][t] = lst
    body = json.dumps(out, ensure_ascii=False, separators=(",", ":"))
    with open(DST, "w", encoding="utf-8") as f:
        f.write("/* Generato da tools/prepara_bowling.py: non modificare a mano. Risposte solo come impronte. */\n")
        f.write("window.BowlingDomande = " + body + ";\n")
    print("Scritto %s (%d domande, %d byte)" % (DST, len(ids), os.path.getsize(DST)))


if __name__ == "__main__":
    main()
