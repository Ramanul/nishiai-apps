"""Imaginea de previzualizare (1200x630) afișată când linkul jocului e distribuit.

Rulare: python3 make_og.py  ->  ../og.png
Textul e scris cu Nunito (fonturile jocului); subsetul latin nu are ă/ș/ț, deci fiecare
caracter se ia din subsetul care îl conține.
"""
import pathlib

from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw, ImageFont

from make_icons import draw as draw_icon

HERE = pathlib.Path(__file__).resolve().parent
FONTS = HERE.parent / "fonts"
W, H = 1200, 630
SUBSETS = ["nunito-latin-700-normal.woff2", "nunito-latin-ext-700-normal.woff2"]
CMAPS = [set(TTFont(FONTS / f).getBestCmap()) for f in SUBSETS]


def font_for(ch, size):
    for f, cmap in zip(SUBSETS, CMAPS):
        if ord(ch) in cmap:
            return ImageFont.truetype(str(FONTS / f), size)
    raise SystemExit(f"caracter fără font: {ch!r}")


def text(d, xy, s, size, fill):
    x, y = xy
    for ch in s:
        f = font_for(ch, size)
        d.text((x, y), ch, font=f, fill=fill)
        x += f.getlength(ch)
    return x


def main():
    art = draw_icon().resize((630, 630), Image.LANCZOS)
    img = Image.new("RGB", (W, H), "#120a2e")
    img.paste(art, (W - 630, 0))
    # tranziție lină între zona de text și desen
    fade = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    fd = ImageDraw.Draw(fade)
    for i in range(200):
        fd.line([(W - 630 + i, 0), (W - 630 + i, H)], fill=(18, 10, 46, int(255 * (1 - i / 200))))
    img = Image.alpha_composite(img.convert("RGBA"), fade)
    d = ImageDraw.Draw(img)
    text(d, (70, 150), "Jocul liniștii", 92, (245, 242, 255))
    text(d, (72, 285), "Luminița coboară doar când", 40, (215, 205, 255))
    text(d, (72, 337), "copilul stă liniștit", 40, (215, 205, 255))
    text(d, (72, 445), "Joc de culcare · 4 constelații gratuite", 30, (190, 180, 235))
    text(d, (72, 487), "Se instalează pe telefon · merge offline", 30, (190, 180, 235))
    out = HERE.parent / "og.png"
    img.convert("RGB").save(out, optimize=True)
    print("og.png", out.stat().st_size, "bytes")


if __name__ == "__main__":
    main()
