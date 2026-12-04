"""Imaginea de previzualizare (1200x630) afișată când linkul jocului e distribuit.

Rulare: python3 make_og.py  ->  ../og.png
Cardul e LUMINOS și primitor (cerut de Alexandru, 4 dec): cer crem-auriu, dealuri blânde, o căsuță caldă cu fereastra aprinsă
și Luminița zâmbind deasupra. Fără întuneric. Textul e scris cu Nunito (fonturile jocului); subsetul latin nu are ă/ș/ț,
deci fiecare caracter se ia din subsetul care îl conține.
"""
import pathlib

from PIL import Image, ImageDraw, ImageFilter, ImageFont

try:
    from fontTools.ttLib import TTFont
except ImportError:
    TTFont = None

HERE = pathlib.Path(__file__).resolve().parent
FONTS = HERE.parent / "fonts"
W, H = 1200, 630
SS = 2  # supersampling pentru margini netede
SUBSETS = ["nunito-latin-700-normal.woff2", "nunito-latin-ext-700-normal.woff2"]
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


def lerp(a, b, t):
    return tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))


def glow(img, cx, cy, r, color, alpha):
    layer = Image.new("RGBA", img.size, color + (0,))  # fundal de aceeași culoare: blur-ul nu murdărește marginile
    ImageDraw.Draw(layer).ellipse([cx - r, cy - r, cx + r, cy + r], fill=color + (alpha,))
    layer = layer.filter(ImageFilter.GaussianBlur(r * 0.45))
    return Image.alpha_composite(img, layer)


def scene():
    w, h = W * SS, H * SS
    s = SS
    img = Image.new("RGBA", (w, h))
    d = ImageDraw.Draw(img)
    top, bot = (255, 240, 205), (255, 207, 178)  # crem-auriu -> piersică
    for y in range(h):
        d.line([(0, y), (w, y)], fill=lerp(top, bot, y / h) + (255,))
    img = glow(img, 1010 * s, 150 * s, 230 * s, (255, 247, 205), 190)
    d = ImageDraw.Draw(img)

    # dealuri blânde, verde-salvie cald
    d.ellipse([-200 * s, 520 * s, 760 * s, 900 * s], fill=(214, 226, 168, 255))
    d.ellipse([560 * s, 500 * s, 1500 * s, 920 * s], fill=(190, 216, 156, 255))
    d.ellipse([-100 * s, 575 * s, 1300 * s, 980 * s], fill=(168, 205, 146, 255))

    # căsuța
    hx0, hx1, base = 872, 1136, 640
    wall_top = 392
    d.rounded_rectangle([hx0 * s, wall_top * s, hx1 * s, base * s], radius=10 * s, fill=(255, 244, 226, 255))
    # horn
    d.rectangle([(hx0 + 36) * s, 312 * s, (hx0 + 66) * s, 372 * s], fill=(204, 120, 92, 255))
    d.rectangle([(hx0 + 32) * s, 306 * s, (hx0 + 70) * s, 318 * s], fill=(180, 98, 74, 255))
    # acoperiș teracotă
    mid = (hx0 + hx1) // 2
    d.polygon([((hx0 - 26) * s, (wall_top + 4) * s), (mid * s, 286 * s), ((hx1 + 26) * s, (wall_top + 4) * s)], fill=(222, 110, 76, 255))
    d.polygon([((hx0 - 26) * s, (wall_top + 4) * s), ((hx1 + 26) * s, (wall_top + 4) * s), ((hx1 + 22) * s, (wall_top + 16) * s), ((hx0 - 22) * s, (wall_top + 16) * s)], fill=(196, 90, 62, 255))
    # lucarnă rotundă aprinsă
    img = glow(img, mid * s, 345 * s, 40 * s, (255, 226, 130), 200)
    d = ImageDraw.Draw(img)
    d.ellipse([(mid - 17) * s, 328 * s, (mid + 17) * s, 362 * s], fill=(255, 222, 120, 255), outline=(255, 250, 238, 255), width=4 * s)
    # fereastră mare luminată
    wx0, wy0, wx1, wy1 = hx0 + 30, 428, hx0 + 130, 548
    img = glow(img, (wx0 + wx1) // 2 * s, (wy0 + wy1) // 2 * s, 90 * s, (255, 214, 120), 150)
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([wx0 * s, wy0 * s, wx1 * s, wy1 * s], radius=8 * s, fill=(255, 218, 120, 255), outline=(255, 252, 244, 255), width=6 * s)
    d.line([((wx0 + wx1) // 2 * s, wy0 * s), ((wx0 + wx1) // 2 * s, wy1 * s)], fill=(255, 252, 244, 255), width=5 * s)
    d.line([(wx0 * s, (wy0 + 52) * s), (wx1 * s, (wy0 + 52) * s)], fill=(255, 252, 244, 255), width=5 * s)
    d.polygon([(wx0 * s, wy0 * s), ((wx0 + 34) * s, wy0 * s), ((wx0 + 14) * s, (wy0 + 70) * s), (wx0 * s, wy1 * s)], fill=(240, 130, 112, 200))  # perdea
    # ghiveci cu flori
    d.rounded_rectangle([(wx0 - 8) * s, (wy1 + 2) * s, (wx1 + 8) * s, (wy1 + 18) * s], radius=5 * s, fill=(176, 100, 72, 255))
    for i, c in enumerate([(244, 120, 140), (255, 205, 80), (255, 160, 110), (244, 120, 140), (255, 205, 80)]):
        fx = wx0 + 8 + i * 21
        d.line([(fx * s, (wy1 + 4) * s), (fx * s, (wy1 - 8) * s)], fill=(104, 160, 92, 255), width=3 * s)
        d.ellipse([(fx - 8) * s, (wy1 - 18) * s, (fx + 8) * s, (wy1 - 2) * s], fill=c + (255,))
    # ușă rotunjită, albastru-turcoaz cald, cu inimioară
    dx0, dx1 = hx1 - 108, hx1 - 40
    d.rounded_rectangle([dx0 * s, 500 * s, dx1 * s, (base + 30) * s], radius=34 * s, fill=(104, 168, 178, 255), outline=(255, 252, 244, 255), width=5 * s)
    d.ellipse([(dx1 - 20) * s, 576 * s, (dx1 - 10) * s, 586 * s], fill=(255, 214, 96, 255))
    hxm, hym = (dx0 + dx1) // 2, 540
    d.ellipse([(hxm - 12) * s, (hym - 10) * s, hxm * s, (hym + 2) * s], fill=(255, 222, 130, 255))
    d.ellipse([hxm * s, (hym - 10) * s, (hxm + 12) * s, (hym + 2) * s], fill=(255, 222, 130, 255))
    d.polygon([((hxm - 12) * s, (hym - 3) * s), ((hxm + 12) * s, (hym - 3) * s), (hxm * s, (hym + 14) * s)], fill=(255, 222, 130, 255))

    # Luminița: globul auriu care zâmbește, cu stele prietene
    ox, oy, orad = 1004, 168, 40
    img = glow(img, ox * s, oy * s, 110 * s, (255, 232, 140), 220)
    d = ImageDraw.Draw(img)
    d.ellipse([(ox - orad) * s, (oy - orad) * s, (ox + orad) * s, (oy + orad) * s], fill=(255, 226, 120, 255))
    d.ellipse([(ox - orad + 8) * s, (oy - orad + 6) * s, (ox + orad - 14) * s, (oy + 6) * s], fill=(255, 240, 170, 255))
    for ex in (-13, 13):  # ochi închiși, zâmbitori
        d.arc([(ox + ex - 7) * s, (oy - 6) * s, (ox + ex + 7) * s, (oy + 8) * s], 200, 340, fill=(160, 98, 56, 255), width=3 * s)
    d.arc([(ox - 10) * s, (oy + 6) * s, (ox + 10) * s, (oy + 22) * s], 20, 160, fill=(160, 98, 56, 255), width=3 * s)
    d.ellipse([(ox - 30) * s, (oy + 8) * s, (ox - 18) * s, (oy + 18) * s], fill=(255, 168, 150, 200))
    d.ellipse([(ox + 18) * s, (oy + 8) * s, (ox + 30) * s, (oy + 18) * s], fill=(255, 168, 150, 200))
    stars = [(880, 120), (930, 210), (1110, 100), (1120, 220), (790, 240)]
    for sx, sy in stars:
        img = glow(img, sx * s, sy * s, 16 * s, (255, 226, 130), 160)
        d = ImageDraw.Draw(img)
        d.ellipse([(sx - 5) * s, (sy - 5) * s, (sx + 5) * s, (sy + 5) * s], fill=(255, 205, 90, 255))
    d.line([(880 * s, 120 * s), (930 * s, 210 * s)], fill=(255, 205, 90, 200), width=3 * s)
    d.line([(1110 * s, 100 * s), (1120 * s, 220 * s)], fill=(255, 205, 90, 200), width=3 * s)
    return img.resize((W, H), Image.LANCZOS).convert("RGB")


def main():
    img = scene()
    d = ImageDraw.Draw(img)
    ink, mid, soft = (86, 50, 84), (140, 78, 84), (150, 104, 100)
    text(d, (70, 190), "Luminița", 104, ink)
    text(d, (70, 306), "adoarme", 104, ink)
    text(d, (74, 448), "Povești liniștite și respirație,", 36, mid)
    text(d, (74, 494), "pentru somn ușor", 36, mid)
    text(d, (74, 560), "3 povești gratuite · fără reclame · merge offline", 26, soft)
    out = HERE.parent / "og.png"
    img.save(out, optimize=True)
    print("og.png", out.stat().st_size, "bytes")


if __name__ == "__main__":
    main()
