"""
Placeholder app icons (a black belt with a red bar) until the real logo is designed.
Usage: python tools/make-icons.py  (needs Pillow). Writes icons/icon-192.png, icon-512.png, icon-maskable-512.png.
"""
from pathlib import Path
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / 'icons'
BG = (31, 78, 121)  # --primary


def icon(size, maskable=False):
    img = Image.new('RGBA', (size, size), BG if maskable else (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    s = size / 512
    if not maskable:
        d.rounded_rectangle([0, 0, size - 1, size - 1], radius=int(110 * s), fill=BG)
    # The safe zone of a maskable icon is the central 80%: keep the drawing inside it.
    k = 0.8 if maskable else 1.0
    cx, cy = size / 2, size / 2
    w, h = 360 * s * k, 96 * s * k
    d.rounded_rectangle([cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2], radius=int(14 * s * k), fill=(20, 20, 20))
    bar = 92 * s * k
    d.rectangle([cx + w / 2 - bar - 40 * s * k, cy - h / 2, cx + w / 2 - 40 * s * k, cy + h / 2], fill=(200, 30, 30))
    return img


OUT.mkdir(exist_ok=True)
icon(192).save(OUT / 'icon-192.png')
icon(512).save(OUT / 'icon-512.png')
icon(512, maskable=True).save(OUT / 'icon-maskable-512.png')
print('icons written')
