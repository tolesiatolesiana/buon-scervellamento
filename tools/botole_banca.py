#!/usr/bin/env python3
"""
Botole Musicali — costruisce la banca delle canzoni (data/botole_brani.json, NON va pubblicato).

Legge data/botole_raccolta.json (le canzoni trovate su iTunes da tools/botole_raccogli.py, con trackId,
titolo, artista, album, anno e anteprima) e:
  1. sceglie le canzoni «da indovinare» (le più note di ogni gruppo: l'ordine della lista curata),
  2. per ognuna sceglie 3 titoli trabocchetto VERI dello stesso gruppo (stesso artista o stessa colonna
     sonora), preferendo canzoni dello stesso periodo,
  3. le distribuisce negli slot: ogni slot ha PER_SLOT canzoni di gruppi tutti diversi (le ultime sono
     le riserve), e nessuna canzone sta in due slot.
Poi lancia tools/prepara_botole.py per scrivere il file pubblico data/botole_brani.js.

Uso:  python3 tools/botole_banca.py [--slots 25] [--per-slot 10]
"""
import argparse
import json
import os
import random
import re
import subprocess
import sys
import unicodedata

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "data", "botole_raccolta.json")
DST = os.path.join(ROOT, "data", "botole_brani.json")


def norm(s):
    s = unicodedata.normalize("NFKC", s).lower()
    s = re.sub(r"[\(\[].*?[\)\]]", "", s)
    s = re.sub(r"[^\w]+", "", s)
    return s


def year(t):
    try:
        return int(str(t.get("releaseDate") or "")[:4])
    except ValueError:
        return 0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--slots", type=int, default=25)
    ap.add_argument("--per-slot", type=int, default=10)
    ap.add_argument("--seed", default="botole-musicali-2026")
    a = ap.parse_args()
    S, P = a.slots, a.per_slot
    rnd = random.Random(a.seed)
    src = json.load(open(SRC, encoding="utf-8"))

    groups = []
    for g in src["gruppi"]:
        songs, seen = [], set()
        for t in g["brani"]:
            k = norm(t["display"])
            if not k or k in seen:
                continue
            seen.add(k)
            songs.append(t)
        if len(songs) >= 5:
            groups.append({"id": g["id"], "genere": g["genere"], "nome": g.get("nome", g["id"]), "songs": songs})
        else:
            print("gruppo scartato (meno di 5 canzoni):", g["id"], len(songs), file=sys.stderr)

    total = S * P
    # quante canzoni da indovinare per gruppo: a turno, ognuno al massimo min(S, canzoni-0)
    quota = {g["id"]: 0 for g in groups}
    order = sorted(groups, key=lambda g: (-len(g["songs"]), g["id"]))
    assigned = 0
    while assigned < total:
        progress = False
        for g in order:
            if assigned >= total:
                break
            if quota[g["id"]] < min(S, len(g["songs"]) - 1 if len(g["songs"]) > 5 else len(g["songs"])):
                quota[g["id"]] += 1
                assigned += 1
                progress = True
        if not progress:
            sys.exit("Canzoni insufficienti: servono %d bersagli, ne ho %d. Riduci --slots." % (total, assigned))

    targets = []
    for g in groups:
        for t in g["songs"][:quota[g["id"]]]:
            targets.append((g, t))

    # distribuzione negli slot: gruppi diversi in ogni slot, generi bilanciati
    slots = [[] for _ in range(S)]
    rnd.shuffle(targets)
    targets.sort(key=lambda x: -quota[x[0]["id"]])
    for g, t in targets:
        best = None
        for s in range(S):
            if len(slots[s]) >= P or any(x[0]["id"] == g["id"] for x in slots[s]):
                continue
            same_genre = sum(1 for x in slots[s] if x[0]["genere"] == g["genere"])
            key = (len(slots[s]), same_genre, rnd.random())
            if best is None or key < best[0]:
                best = (key, s)
        if best is None:
            sys.exit("Distribuzione impossibile per " + t["display"])
        slots[best[1]].append((g, t))

    items = []
    n = 0
    for s in range(S):
        lst = slots[s][:]
        rnd.shuffle(lst)
        for k, (g, t) in enumerate(lst):
            n += 1
            others = [o for o in g["songs"] if norm(o["display"]) != norm(t["display"])
                      and norm(o["display"]) not in norm(t["display"]) and norm(t["display"]) not in norm(o["display"])]
            yt = year(t)
            others.sort(key=lambda o: (abs(year(o) - yt) if yt and year(o) else 50, rnd.random()))
            pool = others[:6]
            wrong = rnd.sample(pool, 3) if len(pool) >= 3 else others[:3]
            opts = [t] + wrong
            rnd.shuffle(opts)
            items.append({
                "id": "bm%03d" % n,
                "slot": s, "k": k,
                "genere": g["genere"], "gruppo": g["nome"],
                "titolo": t["display"], "artista": t["artistName"],
                "album": t.get("collectionName"), "anno": yt,
                "trackId": t["trackId"], "country": t.get("country", "it"),
                "previewUrl": t["previewUrl"], "trackViewUrl": t.get("trackViewUrl"),
                "trackNameItunes": t["trackName"],
                "opzioni": [o["display"] for o in opts],
                "ok": opts.index(t),
                "trabocchetti": [{"titolo": o["display"], "trackNameItunes": o["trackName"], "artista": o["artistName"],
                                  "album": o.get("collectionName"), "anno": year(o), "trackId": o["trackId"],
                                  "trackViewUrl": o.get("trackViewUrl")} for o in wrong]
            })
    out = {"v": 1, "slots": S, "perSlot": P, "items": items}
    json.dump(out, open(DST, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print("Scritto %s: %d canzoni, %d slot x %d" % (DST, len(items), S, P))
    subprocess.run([sys.executable, os.path.join(ROOT, "tools", "prepara_botole.py")], check=True)


if __name__ == "__main__":
    main()
