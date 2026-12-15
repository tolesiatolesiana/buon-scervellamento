#!/usr/bin/env python3
"""
Prepara le canzoni di Botole Musicali per la piattaforma.

Legge data/botole_brani.json (con la risposta giusta in chiaro: "ok" = indice 0-3, NON va pubblicato)
e scrive data/botole_brani.js, il file che la pagina carica. Nel file pubblico:
  - la risposta giusta è solo un'impronta (FNV-1a di "id|titolo giusto", come Core.hashString);
  - trackId iTunes, indirizzo dell'anteprima e artista sono offuscati (XOR con la chiave di
    BOTOLE_REGOLE.chiave + id, come encode/decode di games/botole.js).
Nessun file audio: le anteprime si ascoltano direttamente dai server di Apple.

Uso:
  python3 tools/prepara_botole.py              # rigenera data/botole_brani.js
  python3 tools/prepara_botole.py --verifica   # prima ricontrolla su iTunes che ogni anteprima esista
                                               # (lookup per trackId, a blocchi) e aggiorna gli indirizzi
"""
import json
import os
import subprocess
import sys
import time
import urllib.parse

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "data", "botole_brani.json")
DST = os.path.join(ROOT, "data", "botole_brani.js")
CHIAVE = "botole26"   # = BOTOLE_REGOLE.chiave in config.js


def fnv1a(text):
    h = 0x811C9DC5
    data = text.encode("utf-16-le")
    for i in range(0, len(data), 2):
        h ^= data[i] | (data[i + 1] << 8)
        h = (h * 0x01000193) & 0xFFFFFFFF
    return h


def encode(text, item_id):
    k = (CHIAVE + "|" + item_id).encode("utf-8")
    b = str(text).encode("utf-8")
    return "".join("%02x" % (c ^ k[i % len(k)]) for i, c in enumerate(b))


def itunes(path, **params):
    u = "https://itunes.apple.com/" + path + "?" + urllib.parse.urlencode(params)
    for i in range(5):
        out = subprocess.run(["curl", "-s", "--max-time", "30", u], capture_output=True, text=True).stdout
        try:
            return json.loads(out)
        except ValueError:
            time.sleep(5 + 10 * i)
    raise RuntimeError("iTunes non risponde: " + u)


def verifica(src):
    by_country = {}
    for it in src["items"]:
        by_country.setdefault(it.get("country", "it"), []).append(it)
    bad = []
    for country, lst in by_country.items():
        for i in range(0, len(lst), 150):
            chunk = lst[i:i + 150]
            res = itunes("lookup", id=",".join(str(x["trackId"]) for x in chunk), country=country)
            found = {r.get("trackId"): r for r in res.get("results", [])}
            for it in chunk:
                r = found.get(it["trackId"])
                if not r or not r.get("previewUrl"):
                    bad.append(it)
                    continue
                it["previewUrl"] = r["previewUrl"]
                it["trackNameItunes"] = r.get("trackName", it.get("trackNameItunes"))
            time.sleep(3)
    for it in bad:
        print("ATTENZIONE: anteprima non disponibile per %s «%s» (%s, trackId %s)" % (it["id"], it["titolo"], it["artista"], it["trackId"]), file=sys.stderr)
    print("Verifica iTunes: %d canzoni ok, %d senza anteprima" % (len(src["items"]) - len(bad), len(bad)))
    return bad


def main():
    with open(SRC, encoding="utf-8") as f:
        src = json.load(f)
    if "--verifica" in sys.argv:
        verifica(src)
        with open(SRC, "w", encoding="utf-8") as f:
            json.dump(src, f, ensure_ascii=False, indent=1)
    items, ids, per_slot = [], set(), {}
    for it in src["items"]:
        o = it["opzioni"]
        assert len(o) == 4 and 0 <= it["ok"] < 4, it["id"]
        assert len(set(x.lower() for x in o)) == 4, "opzioni doppie in " + it["id"]
        assert it["id"] not in ids, "id doppio " + it["id"]
        ids.add(it["id"])
        per_slot.setdefault(it["slot"], []).append(it)
        items.append({
            "id": it["id"], "s": it["slot"], "k": it["k"], "g": it["genere"], "o": o,
            "h": fnv1a(it["id"] + "|" + o[it["ok"]]),
            "t": encode(it["trackId"], it["id"]), "c": it.get("country", "it"),
            "u": encode(it["previewUrl"], it["id"]), "a": encode(it["artista"], it["id"])
        })
    tracks = [it["trackId"] for it in src["items"]]
    assert len(set(tracks)) == len(tracks), "la stessa canzone compare due volte"
    out = {"v": 1, "slots": src["slots"], "perSlot": src["perSlot"], "items": items}
    body = json.dumps(out, ensure_ascii=False, separators=(",", ":"))
    with open(DST, "w", encoding="utf-8") as f:
        f.write("/* Generato da tools/prepara_botole.py: non modificare a mano. Risposte solo come impronte, identificativi offuscati, nessun file audio. */\n")
        f.write("window.BotoleBrani = " + body + ";\n")
    print("Scritto %s (%d canzoni in %d slot, %d byte)" % (DST, len(items), len(per_slot), os.path.getsize(DST)))


if __name__ == "__main__":
    main()
