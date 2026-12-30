"""Cadrul final (1080x1920) lipit la sfârșitul clipului de prezentare: cum se instalează aplicația.

Rulare: python3 make_endcard.py OUT.png [ro|en]
"""
import sys

from PIL import Image, ImageDraw

from make_icons import draw as draw_icon
from make_og import font_for, text

W, H = 1080, 1920
TXT = {
    "ro": ["Luminița adoarme", "Se instalează pe telefon", "ca aplicație, gratis", "merge și fără internet",
           "apasă „Instalează Luminița pe telefon”", "sau din meniul browserului: „Adaugă pe ecranul",
           "de pornire” / „Instalează aplicația”"],
    "en": ["Glimmer Falls Asleep", "Installs on your phone", "as an app, for free", "works offline too",
           "tap “Install Glimmer on this phone”", "or in the browser menu:",
           "“Add to Home screen” / “Install app”"],
}
URL = "ramanul.github.io/nishiai-apps"


def centered(d, y, s, size, fill):
    width = sum(font_for(ch, size).getlength(ch) for ch in s)
    text(d, ((W - width) / 2, y), s, size, fill)


def render(lang="ro"):
    t = TXT[lang]
    img = Image.new("RGB", (W, H), "#120a2e")
    art = draw_icon().resize((760, 760), Image.LANCZOS)
    mask = Image.new("L", (760, 760), 0)
    md = ImageDraw.Draw(mask)
    for r in range(380, 0, -4):  # mască radială: marginile pătratului se topesc în fundal
        md.ellipse((380 - r, 380 - r, 380 + r, 380 + r), fill=int(255 * min(1, (380 - r) / 120)))
    img.paste(art, ((W - 760) // 2, 150), mask)
    d = ImageDraw.Draw(img)
    centered(d, 960, t[0], 104, (245, 242, 255))
    centered(d, 1120, t[1], 64, (215, 205, 255))
    centered(d, 1205, t[2], 64, (215, 205, 255))
    centered(d, 1300, t[3], 52, (190, 180, 235))
    d.rounded_rectangle((90, 1470, W - 90, 1640), radius=40, fill=(243, 251, 255))
    centered(d, 1517, URL, 56, (27, 18, 64))
    centered(d, 1690, t[4], 44, (190, 180, 235))
    centered(d, 1755, t[5], 40, (190, 180, 235))
    centered(d, 1808, t[6], 40, (190, 180, 235))
    return img


if __name__ == "__main__":
    render(sys.argv[2] if len(sys.argv) > 2 else "ro").save(sys.argv[1], optimize=True)
    print(sys.argv[1])
