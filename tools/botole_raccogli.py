#!/usr/bin/env python3
"""
Botole Musicali — cerca su iTunes le canzoni della lista curata e salva la raccolta.

Legge  data/botole_fonti.json   (gitignored): i gruppi di canzoni
  - tipo "artista": {"id", "genere", "artista", "nome", "brani": [["Titolo mostrato", "alias", ...], ...]}
      il titolo (o un alias, es. in giapponese/coreano) deve coincidere col titolo iTunes di quell'artista;
  - tipo "ost":     {"id", "genere", "nome" (drama), "kw": [parole dell'album], "brani": [["Titolo", "Artista"], ...]}
      la canzone deve stare in un album iTunes il cui nome contiene una delle parole kw (la colonna sonora).
Scrive data/botole_raccolta.json (gitignored) con trackId, titolo iTunes, artista, album, data e anteprima
per ogni canzone trovata. Le versioni remix/live/strumentali/karaoke ecc. sono scartate.
Rispetta il limite di iTunes (circa 20 richieste al minuto): ci mette qualche decina di minuti.

Uso:  python3 tools/botole_raccogli.py            (riprende da dove si era fermato)
Poi:  python3 tools/botole_banca.py               (sceglie trabocchetti e slot, scrive i file della banca)
"""
import json
import os
import re
import subprocess
import time
import unicodedata
import urllib.parse

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "data", "botole_fonti.json")
DST = os.path.join(ROOT, "data", "botole_raccolta.json")
BAD = re.compile(r"remix|inst\.|instrumental|\blive\b|ver\.|version|acoustic|karaoke|sped up|slowed|demo|\bedit\b|\bmix\b|"
                 r"from the first take|tv size|tv ver|off vocal|piano|orchestra|english|japanese|korean ver|chinese ver|"
                 r"a cappella|acapella|unplugged|session|\bmr\b", re.I)


def get(path, **params):
    u = "https://itunes.apple.com/" + path + "?" + urllib.parse.urlencode(params)
    for i in range(5):
        time.sleep(3.2)
        out = subprocess.run(["curl", "-s", "--max-time", "25", u], capture_output=True, text=True).stdout
        try:
            return json.loads(out)
        except ValueError:
            time.sleep(10 + i * 10)
    print("iTunes non risponde:", u, flush=True)
    return {"results": []}


def norm(s):
    s = unicodedata.normalize("NFKC", s).lower()
    s = re.sub(r"[\(\[]\s*(feat|with|prod)[^\)\]]*[\)\]]", "", s)
    s = re.sub(r"\s-\s.*$", "", s)
    s = s.replace("&", "and")
    return re.sub(r"[^\w]+", "", s)


def track(display, t, country):
    return {"display": display, "trackId": t["trackId"], "trackName": t["trackName"], "artistName": t["artistName"],
            "collectionName": t.get("collectionName"), "releaseDate": t.get("releaseDate"),
            "previewUrl": t["previewUrl"], "trackViewUrl": t.get("trackViewUrl"), "country": country}


def good(t):
    return t.get("wrapperType") == "track" and t.get("kind") == "song" and t.get("previewUrl") and not BAD.search(t["trackName"])


def artista(g):
    res = get("search", term=g["artista"], entity="musicArtist", limit=10, country="it")["results"]
    cand = [r for r in res if norm(r["artistName"]) == norm(g["artista"])] or res[:1]
    if not cand:
        return []
    aid = cand[0]["artistId"]
    songs = get("lookup", id=aid, entity="song", limit=200, country="it")["results"][1:]
    found = []
    for b in g["brani"]:
        keys = set(norm(x) for x in b)
        pick = next((t for t in songs if good(t) and norm(t["trackName"]) in keys and t.get("artistId") == aid), None)
        if not pick:
            for term in b[:2]:
                rr = get("search", term=g["artista"] + " " + term, entity="song", limit=15, country="it")["results"]
                pick = next((t for t in rr if good(t) and norm(t["trackName"]) in keys and norm(g["artista"]) in norm(t["artistName"])), None)
                if pick:
                    break
        if pick:
            found.append(track(b[0], pick, "it"))
        else:
            print("  non trovata:", g["id"], b[0], flush=True)
    return found


def ost(g):
    found = []
    for title, artist in g["brani"]:
        pick = None
        for c in ["it", "us"]:
            rr = get("search", term=artist + " " + title, entity="song", limit=20, country=c)["results"]
            pick = next((t for t in rr if good(t) and norm(t["trackName"]) == norm(title) and norm(artist)[:4] in norm(t["artistName"])
                         and any(k in (t.get("collectionName") or "").lower() for k in g["kw"])), None)
            if pick:
                found.append(track(title, pick, c))
                break
        if not pick:
            print("  non trovata:", g["id"], title, artist, flush=True)
    return found


def main():
    src = json.load(open(SRC, encoding="utf-8"))
    out = json.load(open(DST, encoding="utf-8")) if os.path.exists(DST) else {"gruppi": []}
    done = {g["id"] for g in out["gruppi"]}
    for g in src["gruppi"]:
        if g["id"] in done:
            continue
        found = artista(g) if g.get("tipo") == "artista" else ost(g)
        out["gruppi"].append({"id": g["id"], "genere": g["genere"], "nome": g.get("nome") or g.get("artista"), "brani": found})
        print(g["id"], len(found), "/", len(g["brani"]), flush=True)
        json.dump(out, open(DST, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print("Fatto:", DST)


if __name__ == "__main__":
    main()
