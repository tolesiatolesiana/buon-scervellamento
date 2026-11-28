#!/usr/bin/env python3
"""Analizza uno screenshot della scena Impiccato: sfondo chiaro, corpo scuro, contorno bianco."""
import json, sys
from PIL import Image

im = Image.open(sys.argv[1]).convert("RGB")
pix = im.load()
w, h = im.size
light = dark = outline = 0
for y in range(h):
    for x in range(w):
        r, g, b = pix[x, y]
        if r > 180 and g > 180 and b > 180:
            light += 1
        if r < 50 and g < 50 and b < 50:
            dark += 1
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nx, ny = x + dx, y + dy
                if 0 <= nx < w and 0 <= ny < h:
                    rr, gg, bb = pix[nx, ny]
                    if rr > 230 and gg > 230 and bb > 230:
                        outline += 1
                        break
t = w * h
print(json.dumps({"light": light / t, "dark": dark / t, "outline": outline, "w": w, "h": h}))
