#!/usr/bin/env python3
"""
Prepara le 3 immagini del Puzzle (5-6 dicembre): scarica gli still promozionali
da TMDB (immagini ufficiali messe a disposizione dagli studi/piattaforme),
li ritaglia in 3:2 e li salva in assets/puzzle/ in webp (1200x800).

Uso:  python3 tools/prepara_puzzle.py
Servono Pillow e accesso a internet. Non fa parte del sito: serve solo a rigenerare i file.
"""
import io
import os
import sys
import urllib.request

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "assets", "puzzle")
W, H = 1200, 800  # 3:2 → griglia 6x5

IMMAGINI = [
    # (file di uscita, url sorgente, centro orizzontale del ritaglio 0..1)
    ("puzzle-1.webp", "https://image.tmdb.org/t/p/original/tlwHxXNuuseSkscIfRRiCYdTXlk.jpg", 0.52),   # When Life Gives You Tangerines (Netflix)
    ("puzzle-2.webp", "https://image.tmdb.org/t/p/original/2i4WbWTwMNTHAVuoAcAUrI05PP1.jpg", 0.50),   # Moon River (Viki)
    ("puzzle-3.webp", "https://image.tmdb.org/t/p/original/vJ8hQnwkNjTZ7LiZirfIZ6Im9aa.jpg", 0.50),   # Broken Rage (Prime Video)
]


def scarica(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return Image.open(io.BytesIO(r.read())).convert("RGB")


def ritaglia_3x2(im, cx):
    w, h = im.size
    target_w = int(round(h * 3 / 2))
    if target_w > w:  # immagine più stretta di 3:2 → ritaglio verticale
        target_h = int(round(w * 2 / 3))
        top = max(0, (h - target_h) // 2)
        return im.crop((0, top, w, top + target_h))
    left = int(round(cx * w - target_w / 2))
    left = max(0, min(w - target_w, left))
    return im.crop((left, 0, left + target_w, h))


def main():
    os.makedirs(OUT, exist_ok=True)
    for name, url, cx in IMMAGINI:
        im = ritaglia_3x2(scarica(url), cx).resize((W, H), Image.LANCZOS)
        path = os.path.join(OUT, name)
        im.save(path, "WEBP", quality=82, method=6)
        print(name, im.size, os.path.getsize(path), "byte")


if __name__ == "__main__":
    sys.exit(main())
