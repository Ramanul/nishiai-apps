"""Cadrul final (1080x1920) lipit la sfârșitul clipului de prezentare: cum se instalează jocul.

Rulare: python3 make_endcard.py OUT.png
"""
import sys

from PIL import Image, ImageDraw

from make_icons import draw as draw_icon
from make_og import font_for, text

W, H = 1080, 1920


def centered(d, y, s, size, fill):
    width = sum(font_for(ch, size).getlength(ch) for ch in s)
    text(d, ((W - width) / 2, y), s, size, fill)


def main(out):
    img = Image.new("RGB", (W, H), "#120a2e")
    art = draw_icon().resize((760, 760), Image.LANCZOS)
    mask = Image.new("L", (760, 760), 0)
    md = ImageDraw.Draw(mask)
    for r in range(380, 0, -4):  # mască radială: marginile pătratului se topesc în fundal
        md.ellipse((380 - r, 380 - r, 380 + r, 380 + r), fill=int(255 * min(1, (380 - r) / 120 + 0.0)))
    img.paste(art, ((W - 760) // 2, 150), mask)
    d = ImageDraw.Draw(img)
    centered(d, 960, "Jocul liniștii", 104, (245, 242, 255))
    centered(d, 1120, "Se instalează pe telefon", 64, (215, 205, 255))
    centered(d, 1205, "ca o aplicație, gratis", 64, (215, 205, 255))
    centered(d, 1300, "merge și fără internet", 52, (190, 180, 235))
    # caseta cu adresa
    d.rounded_rectangle((90, 1470, W - 90, 1640), radius=40, fill=(243, 251, 255))
    centered(d, 1517, "ramanul.github.io/nishiai-apps", 56, (27, 18, 64))
    centered(d, 1690, "apasă „Instalează jocul pe telefon”", 44, (190, 180, 235))
    centered(d, 1755, "sau din meniul browserului: „Adaugă pe ecranul", 40, (190, 180, 235))
    centered(d, 1808, "de pornire” / „Instalează aplicația”", 40, (190, 180, 235))
    img.save(out, optimize=True)
    print(out)


if __name__ == "__main__":
    main(sys.argv[1])
