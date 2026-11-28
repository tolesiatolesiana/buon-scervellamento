#!/usr/bin/env python3
"""
Prepara le due immagini dell'Impiccato (forca e giullare) come WebP con trasparenza pulita.

Uso:
  python3 tools/prepara_immagini.py FORCA.png GIULLARE.png

Scrive:
  assets/impiccato_forca.webp
  assets/impiccato_giullare.webp

- Giullare (silhouette nera su sfondo bianco/a righe): l'opacità deriva dalla scurezza del pixel,
  quindi anche i "buchi" tra braccia e gambe diventano trasparenti, con bordi morbidi senza alone.
- Forca: ogni pixel chiaro e poco saturo (sfondo, anche nei buchi tra le travi) diventa trasparente, i colori della forca restano,
  con una piccola sfumatura sul contorno.
Entrambe vengono ritagliate sul contenuto, ridimensionate (altezza max 640 px)
e ricevono un contorno bianco spesso, visibile anche su sfondo scuro.
"""
import sys
from pathlib import Path
from collections import deque

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
OUT_FORCA = ROOT / "assets" / "impiccato_forca.webp"
OUT_GIULLARE = ROOT / "assets" / "impiccato_giullare.webp"
MAX_H = 640


def crop_and_resize(img: Image.Image, pad: int = 6) -> Image.Image:
    alpha = np.array(img.split()[-1])
    ys, xs = np.where(alpha > 12)
    if len(xs) == 0:
        raise SystemExit("Immagine vuota dopo lo scontorno: controlla la sorgente.")
    box = (max(0, xs.min() - pad), max(0, ys.min() - pad),
           min(img.width, xs.max() + pad + 1), min(img.height, ys.max() + pad + 1))
    img = img.crop(box)
    if img.height > MAX_H:
        w = round(img.width * MAX_H / img.height)
        img = img.resize((w, MAX_H), Image.LANCZOS)
    return img


def keep_main_blobs(alpha: np.ndarray, min_ratio: float = 0.02) -> np.ndarray:
    """Elimina macchioline isolate (residui di sfondo): tiene le componenti grandi."""
    mask = alpha > 40
    h, w = mask.shape
    seen = np.zeros_like(mask, dtype=bool)
    comps = []
    for sy in range(h):
        for sx in range(w):
            if mask[sy, sx] and not seen[sy, sx]:
                q = deque([(sy, sx)])
                seen[sy, sx] = True
                pix = []
                while q:
                    y, x = q.popleft()
                    pix.append((y, x))
                    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                        ny, nx = y + dy, x + dx
                        if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not seen[ny, nx]:
                            seen[ny, nx] = True
                            q.append((ny, nx))
                comps.append(pix)
    if not comps:
        return alpha
    biggest = max(len(c) for c in comps)
    out = np.zeros_like(alpha)
    for c in comps:
        if len(c) >= biggest * min_ratio:
            for y, x in c:
                out[y, x] = 1
    # dilata un filo la maschera per non tagliare i bordi morbidi
    keep = Image.fromarray((out * 255).astype("uint8")).filter(ImageFilter.MaxFilter(5))
    return (alpha * (np.array(keep) > 0)).astype("uint8")



def add_white_outline(img: Image.Image, radius: int) -> Image.Image:
    """Contorno bianco netto intorno alla sagoma (e ai buchi interni), con un filo di sfumatura esterna."""
    pad = radius + 3
    canvas = Image.new("RGBA", (img.width + 2 * pad, img.height + 2 * pad), (0, 0, 0, 0))
    canvas.paste(img, (pad, pad), img)
    alpha = np.array(canvas.split()[-1])
    mask = alpha > 32
    try:
        from scipy.ndimage import binary_dilation
        yy, xx = np.ogrid[-radius:radius + 1, -radius:radius + 1]
        kern = xx * xx + yy * yy <= radius * radius
        dil = binary_dilation(mask, structure=kern)
    except Exception:
        a = Image.fromarray((mask.astype("uint8") * 255))
        k = 9
        steps = max(1, int(round(radius / 4)))
        for _ in range(steps):
            a = a.filter(ImageFilter.MaxFilter(k))
        dil = np.array(a) > 0
    # bordo morbido di 1-2 px fuori dal bianco pieno
    try:
        from scipy.ndimage import binary_dilation as _bd
        yy, xx = np.ogrid[-2:3, -2:3]
        fringe = _bd(dil, structure=(xx * xx + yy * yy <= 4))
    except Exception:
        fringe = np.array(Image.fromarray(dil.astype("uint8") * 255).filter(ImageFilter.MaxFilter(5))) > 0
    out = np.zeros((canvas.height, canvas.width, 4), dtype="uint8")
    out[fringe] = (255, 255, 255, 140)
    out[dil] = (255, 255, 255, 255)
    base = Image.fromarray(out, "RGBA")
    return Image.alpha_composite(base, canvas)


def giullare(src: Path) -> Image.Image:
    rgb = Image.open(src).convert("RGB")
    lum = np.array(rgb.convert("L")).astype("float32")
    # scuro = silhouette (opaco), chiaro = sfondo (trasparente), rampa morbida tra 80 e 190
    alpha = np.clip((190.0 - lum) / (190.0 - 80.0), 0, 1)
    alpha8 = (alpha * 255).astype("uint8")
    alpha8 = keep_main_blobs(alpha8)
    out = np.zeros((*alpha8.shape, 4), dtype="uint8")
    out[..., 0], out[..., 1], out[..., 2] = 14, 10, 24  # nero con una punta di indaco
    out[..., 3] = alpha8
    return crop_and_resize(Image.fromarray(out, "RGBA"))


def forca(src: Path) -> Image.Image:
    rgba = Image.open(src).convert("RGBA")
    arr = np.array(rgba).astype("int32")
    h, w, _ = arr.shape
    r, g, b, a0 = arr[..., 0], arr[..., 1], arr[..., 2], arr[..., 3]
    lum = (r * 299 + g * 587 + b * 114) // 1000
    sat = arr[..., :3].max(axis=2) - arr[..., :3].min(axis=2)
    bg_like = ((lum > 175) & (sat < 40)) | (a0 < 10)
    # Sfondo = ogni pixel chiaro e poco saturo (anche i buchi tra le travi). Poi si tolgono le macchie isolate.
    bg = bg_like
    alpha = Image.fromarray(np.where(bg, 0, 255).astype("uint8"))
    alpha = alpha.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.8))
    alpha = Image.fromarray(keep_main_blobs(np.array(alpha)))
    out = Image.fromarray(arr[..., :3].astype("uint8"), "RGB").convert("RGBA")
    out.putalpha(alpha)
    return crop_and_resize(out)


def main():
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    f_src, g_src = Path(sys.argv[1]), Path(sys.argv[2])
    OUT_FORCA.parent.mkdir(exist_ok=True)
    f = add_white_outline(forca(f_src), 10)
    g = add_white_outline(giullare(g_src), 18)
    f.save(OUT_FORCA, "WEBP", quality=90, method=6)
    g.save(OUT_GIULLARE, "WEBP", quality=90, method=6)
    print("forca    ", f.size, OUT_FORCA.stat().st_size, "byte")
    print("giullare ", g.size, OUT_GIULLARE.stat().st_size, "byte")


if __name__ == "__main__":
    main()
