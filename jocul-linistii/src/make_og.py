"""Imaginea de previzualizare (1200x630) afișată când linkul jocului e distribuit.

Rulare: python3 make_og.py  ->  ../og.png
Textul e scris cu Nunito (fonturile jocului); subsetul latin nu are ă/ș/ț, deci fiecare
caracter se ia din subsetul care îl conține.
"""
import pathlib

from PIL import Image, ImageDraw, ImageFont

try:
    from fontTools.ttLib import TTFont
except ImportError:
    TTFont = None

from make_icons import draw as draw_icon

HERE = pathlib.Path(__file__).resolve().parent
FONTS = HERE.parent / "fonts"
W, H = 1200, 630
SUBSETS = ["nunito-latin-700-normal.woff2", "nunito-latin-ext-700-normal.woff2"]
# Fallback când lipsește fontTools: latin acoperă Basic Latin + Latin-1 (<=0xFF), iar latin-ext acoperă ă/ș/ț (0x0100+).
CMAPS = [set(TTFont(FONTS / f).getBestCmap()) for f in SUBSETS] if TTFont else None


def font_for(ch, size):
    if CMAPS:
        for f, cmap in zip(SUBSETS, CMAPS):
            if ord(ch) in cmap:
                return ImageFont.truetype(str(FONTS / f), size)
        raise SystemExit(f"caracter fără font: {ch!r}")
    f = SUBSETS[1] if 0x0100 <= ord(ch) <= 0x02BA else SUBSETS[0]
    return ImageFont.truetype(str(FONTS / f), size)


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
    text(d, (70, 145), "Luminița", 96, (245, 242, 255))
    text(d, (72, 278), "Stele și povești de seară,", 38, (215, 205, 255))
    text(d, (72, 328), "în liniște", 38, (215, 205, 255))
    text(d, (72, 435), "3 povești gratuite · fără reclame", 30, (190, 180, 235))
    text(d, (72, 479), "Direct în browser · merge offline", 30, (190, 180, 235))
    out = HERE.parent / "og.png"
    img.convert("RGB").save(out, optimize=True)
    print("og.png", out.stat().st_size, "bytes")


if __name__ == "__main__":
    main()
