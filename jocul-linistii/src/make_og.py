"""Imaginea de previzualizare (1200x630) afișată când linkul aplicației e distribuit.

Rulare: python3 make_og.py  ->  ../og.png   (are nevoie doar de Pillow)
Fără niciun cuvânt: aceeași imagine merge la toate limbile, iar titlul și descrierea vin din pagina limbii (/es/, /zh/…).
Tot ce contează stă în pătratul din mijloc (630x630), pentru că WhatsApp și WeChat decupează acolo.
"""
import json
import pathlib

from PIL import Image, ImageChops, ImageDraw, ImageFilter

HERE = pathlib.Path(__file__).resolve().parent
W, H, K = 1200, 630, 3  # desenat de 3 ori mai mare, apoi micșorat: margini netede
GOLD, CREAM = (255, 233, 168), (255, 240, 200)


def px(*v):
    return [round(x * K) for x in v]


def dot(d, x, y, r, fill):
    d.ellipse(px(x - r, y - r, x + r, y + r), fill=fill)


def glow(img, x, y, r, color, power):
    """Lumină moale în jurul unui punct."""
    m = Image.new("L", (W, H), 0)
    ImageDraw.Draw(m).ellipse([x - r * .55, y - r * .55, x + r * .55, y + r * .55], fill=round(255 * power))
    m = m.filter(ImageFilter.GaussianBlur(r * .3)).resize(img.size, Image.BICUBIC)
    img.paste(Image.new("RGB", img.size, color), (0, 0), m)


def sky():
    stops = [(0, (52, 60, 110)), (.42, (112, 126, 190)), (.66, (240, 190, 160)), (1, (255, 224, 190))]
    col = Image.new("RGB", (1, H))
    for y in range(H):
        t = y / (H - 1)
        (a, ca), (b, cb) = next(s for s in zip(stops, stops[1:]) if t <= s[1][0])
        q = (t - a) / (b - a)
        col.putpixel((0, y), tuple(round(m + (n - m) * q) for m, n in zip(ca, cb)))
    return col.resize((W * K, H * K), Image.BICUBIC)


def main():
    img = sky()
    glow(img, 815, 165, 210, (255, 240, 200), .55)
    d = ImageDraw.Draw(img)
    for x, y, r in ((90, 60, 3), (205, 150, 2.2), (150, 285, 2.4), (300, 55, 2.6), (560, 42, 2.4), (650, 110, 2), (1010, 60, 2.6), (1085, 190, 3), (1140, 90, 2.2), (985, 300, 2.2), (60, 210, 2), (1150, 320, 2)):
        dot(d, x, y, r, (255, 250, 232))
    # luna care doarme
    moon, bite = Image.new("L", img.size, 0), Image.new("L", img.size, 0)
    ImageDraw.Draw(moon).ellipse(px(700, 55, 920, 275), fill=255)
    ImageDraw.Draw(bite).ellipse(px(790, 35, 980, 235), fill=255)
    img.paste(Image.new("RGB", img.size, CREAM), (0, 0), ImageChops.subtract(moon, bite))
    d.arc(px(728, 158, 768, 186), 20, 160, fill=(190, 140, 80), width=5 * K)
    dot(d, 752, 206, 11, (246, 190, 165))
    # Ursa Mare, din datele aplicației
    uma = next(c for c in json.loads((HERE / "constellations.json").read_text(encoding="utf-8")) if c["id"] == "UMa")
    s, ox, oy = 330, 318, 78
    pts = [(ox + x * s, oy + y * s) for x, y in uma["p"]]
    for a, b in uma["e"]:
        d.line(px(*pts[a], *pts[b]), fill=(236, 214, 170), width=3 * K)
    for x, y in pts:
        dot(d, x, y, 6.5, GOLD)
    # dealul și căsuța
    d.ellipse(px(-260, 470, 1460, 1150), fill=(255, 243, 226))
    d.polygon(px(520, 420, 600, 350, 680, 420), fill=(74, 66, 120))
    d.rectangle(px(536, 418, 664, 492), fill=(98, 90, 150))
    glow(img, 600, 455, 70, (255, 205, 110), .75)
    d = ImageDraw.Draw(img)
    d.rounded_rectangle(px(576, 432, 624, 478), 6 * K, fill=(255, 214, 122))
    d.line(px(600, 432, 600, 478), fill=(98, 90, 150), width=4 * K)
    d.line(px(576, 455, 624, 455), fill=(98, 90, 150), width=4 * K)
    # Luminița coboară spre fereastră
    for x, y, r in ((768, 306, 2.4), (758, 330, 2.8), (744, 352, 3.2)):
        dot(d, x, y, r, (255, 244, 205))
    glow(img, 722, 384, 62, (255, 236, 160), .95)
    d = ImageDraw.Draw(img)
    dot(d, 722, 384, 13, (255, 252, 235))
    out = HERE.parent / "og.png"
    img.resize((W, H), Image.LANCZOS).save(out, optimize=True)
    print("og.png", out.stat().st_size, "bytes")


if __name__ == "__main__":
    main()
