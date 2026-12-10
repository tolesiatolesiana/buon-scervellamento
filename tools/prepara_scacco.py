#!/usr/bin/env python3
"""
Prepara le domande di «Scacco...Matto!!» (18–20 dicembre) per la piattaforma.

Legge data/scacco_domande.json (risposta giusta in chiaro: "ok" = indice 0-3, NON va pubblicato:
è in .gitignore) e scrive data/scacco_domande.js, il file che la pagina carica. Lì la risposta giusta
non c'è più: resta solo l'impronta FNV-1a di "id|testo della risposta giusta", la stessa che calcola
games/scacco.js nel browser (come per il Bowling).

Struttura del JSON:  {"sacchetto1": [...150], "sacchetto2": [...210], "sacchetto3": [...120]}
ogni domanda: {"id", "q", "opts": [4 risposte], "ok": 0-3, "tema", "fonte", "verifica"}

Uso:  python3 tools/prepara_scacco.py
"""
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "data", "scacco_domande.json")
DST = os.path.join(ROOT, "data", "scacco_domande.js")
ATTESE = {"1": 150, "2": 210, "3": 120}   # 30 giocatrici × (5 + 7 + 4)


def fnv1a(text):
    """Stesso calcolo di Core.hashString (unità di codice UTF-16, come charCodeAt)."""
    h = 0x811C9DC5
    data = text.encode("utf-16-le")
    for i in range(0, len(data), 2):
        h ^= data[i] | (data[i + 1] << 8)
        h = (h * 0x01000193) & 0xFFFFFFFF
    return h


def main():
    with open(SRC, encoding="utf-8") as f:
        src = json.load(f)
    out = {"v": 1, "bags": {}}
    ids = set()
    for b in ("1", "2", "3"):
        lst = []
        for q in src["sacchetto" + b]:
            assert len(q["opts"]) == 4 and 0 <= q["ok"] < 4, q["id"]
            assert len(set(q["opts"])) == 4, "opzioni duplicate in " + q["id"]
            assert q["id"] not in ids, "id doppio " + q["id"]
            assert q.get("fonte", "").startswith("http"), "manca la fonte in " + q["id"]
            ids.add(q["id"])
            lst.append({"id": q["id"], "t": q["tema"], "q": q["q"], "o": q["opts"],
                        "h": fnv1a(q["id"] + "|" + q["opts"][q["ok"]])})
        if len(lst) != ATTESE[b]:
            print("ATTENZIONE: sacchetto %s ha %d domande (attese %d)" % (b, len(lst), ATTESE[b]), file=sys.stderr)
        out["bags"][b] = lst
    body = json.dumps(out, ensure_ascii=False, separators=(",", ":"))
    with open(DST, "w", encoding="utf-8") as f:
        f.write("/* Generato da tools/prepara_scacco.py: non modificare a mano. Risposte solo come impronte. */\n")
        f.write("window.ScaccoDomande = " + body + ";\n")
    print("Scritto %s (%d domande, %d byte)" % (DST, len(ids), os.path.getsize(DST)))


if __name__ == "__main__":
    main()
