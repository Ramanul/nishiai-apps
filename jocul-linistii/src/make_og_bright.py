"""Bright share cards: og-ro-v2.png / og-ro.png (Romanian), og-en-v2.png / og-en.png (English) and og.png (no text,
house in the middle, so a square preview still shows it). make_icons.py takes the app icons from the same scene.

Drawing taken from the storybook-cottage card of PR #35. Run: python src/make_og_bright.py
"""
import math
import pathlib
import random

from PIL import Image, ImageDraw, ImageFilter, ImageFont

try:
    from fontTools.ttLib import TTFont
except ImportError:
    TTFont = None

HERE = pathlib.Path(__file__).resolve().parent
FONTS = HERE.parent / "fonts"
W, H = 1200, 630
S = 3  # supersampling pentru margini netede
SUBSETS = ["nunito-latin-700-normal.woff2", "nunito-latin-ext-700-normal.woff2"]
CMAPS = [set(TTFont(FONTS / f).getBestCmap()) for f in SUBSETS] if TTFont else None

PLUM, CORAL, MAUVE = (66, 44, 98), (214, 88, 86), (98, 70, 112)
CREAM = (255, 246, 228)
DX = 0  # horizontal shift of what is being drawn, in the 1200x630 frame


def font_for(ch, size):
    if CMAPS:
        for f, cmap in zip(SUBSETS, CMAPS):
            if ord(ch) in cmap:
                return ImageFont.truetype(str(FONTS / f), size)
        raise SystemExit(f"caracter fără font: {ch!r}")
    f = SUBSETS[1] if 0x0100 <= ord(ch) <= 0x02BA else SUBSETS[0]
    return ImageFont.truetype(str(FONTS / f), size)


def text_len(s, size):
    return sum(font_for(ch, size).getlength(ch) for ch in s)


def text(d, xy, s, size, fill):
    x, y = xy
    for ch in s:
        f = font_for(ch, size)
        d.text((x, y), ch, font=f, fill=fill)
        x += f.getlength(ch)
    return x


def P(*v):
    """Coordonate din cadrul 1200x630 -> pixeli supraeșantionați."""
    return [round((a + (0 if i % 2 else DX)) * S) for i, a in enumerate(v)]  # v alternates x, y


def pts(seq):
    return [((x + DX) * S, y * S) for x, y in seq]


def lerp(a, b, t):
    return tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))


def glow(img, cx, cy, r, color, alpha):
    layer = Image.new("RGBA", img.size, color + (0,))  # fundal de aceeași culoare: blur-ul nu murdărește marginile
    ImageDraw.Draw(layer).ellipse(P(cx - r, cy - r, cx + r, cy + r), fill=color + (alpha,))
    layer = layer.filter(ImageFilter.GaussianBlur(r * S * 0.42))
    return Image.alpha_composite(img, layer)


def soft(poly, seed, jit=1.6, seg=26, bows=None, rounds=3):
    """Poligon „desenat de mână”: laturi împărțite, ușor bombate (pozitiv = în afară, sens orar), tremurate cu sămânță fixă,
    apoi netezite Chaikin. Întoarce lista de puncte în cadrul 1200x630."""
    rnd = random.Random(seed)
    q = []
    n = len(poly)
    for i in range(n):
        (ax, ay), (bx, by) = poly[i], poly[(i + 1) % n]
        dx, dy = bx - ax, by - ay
        L = math.hypot(dx, dy) or 1
        nx, ny = dy / L, -dx / L
        bw = (bows[i] if bows else 0) * L
        k = max(2, round(L / seg))
        for j in range(k):
            u = j / k
            s = math.sin(math.pi * u) * bw
            jj = 0.35 if j == 0 else 1
            q.append((ax + dx * u + nx * s + rnd.uniform(-jit, jit) * jj, ay + dy * u + ny * s + rnd.uniform(-jit, jit) * jj))
    for _ in range(rounds):
        r = []
        for i in range(len(q)):
            (x0, y0), (x1, y1) = q[i], q[(i + 1) % len(q)]
            r += [(0.75 * x0 + 0.25 * x1, 0.75 * y0 + 0.25 * y1), (0.25 * x0 + 0.75 * x1, 0.25 * y0 + 0.75 * y1)]
        q = r
    return q


def shape(d, poly, fill, outline, width=3.2):
    p = pts(poly)
    if fill[3]:
        d.polygon(p, fill=fill)
    d.line(p + [p[0], p[1]], fill=outline, width=round(width * S), joint="curve")


def sparkle(d, x, y, r, color):
    """Steluță cu patru raze moi."""
    q = []
    for i in range(8):
        a = math.pi / 4 * i - math.pi / 2
        rr = r if i % 2 == 0 else r * 0.36
        q.append((x + rr * math.cos(a), y + rr * math.sin(a)))
    d.polygon(pts(soft(q, int(x * 7 + y), jit=0, seg=99, rounds=1)), fill=color)


def masked(img, layer, poly):
    """Lipește `layer` peste `img` doar înăuntrul poligonului."""
    m = Image.new("L", img.size, 0)
    ImageDraw.Draw(m).polygon(pts(poly), fill=255)
    a = Image.composite(layer, Image.new("RGBA", img.size, (0, 0, 0, 0)), m)
    return Image.alpha_composite(img, a)


def sky(img, sun_x=930):
    d = ImageDraw.Draw(img)
    stops = [(0.0, (150, 160, 234)), (0.34, (192, 178, 238)), (0.6, (244, 186, 212)), (0.82, (255, 212, 182)), (1.0, (255, 230, 196))]
    for y in range(img.height):
        t = y / img.height
        for (t0, c0), (t1, c1) in zip(stops, stops[1:]):
            if t <= t1:
                c = lerp(c0, c1, (t - t0) / (t1 - t0))
                break
        d.line([(0, y), (img.width, y)], fill=c + (255,))
    img = glow(img, sun_x, 470, 300, (255, 226, 186), 170)  # lumina caldă de la orizont, în spatele casei
    # luna: o seceră subțire, crem, în colț (simbolul cel mai clar de „seară”), fără chip
    img = glow(img, 1112, 84, 58, (255, 244, 214), 150)
    moon = Image.new("L", img.size, 0)
    md = ImageDraw.Draw(moon)
    md.ellipse(P(1086, 56, 1140, 110), fill=255)
    md.ellipse(P(1100, 48, 1152, 100), fill=0)
    img.paste(Image.new("RGBA", img.size, (255, 242, 204, 255)), (0, 0), moon.filter(ImageFilter.GaussianBlur(0.6 * S)))
    d = ImageDraw.Draw(img)
    for cx_, cy_, k in [(1150, 124, 0.8), (520, 58, 0.62)]:  # nori pufoși
        for ox, oy, r in [(-34, 6, 22), (0, -6, 30), (36, 4, 24), (64, 10, 16)]:
            d.ellipse(P(cx_ + ox * k - r * k, cy_ + oy * k - r * k, cx_ + ox * k + r * k, cy_ + oy * k + r * k), fill=(255, 248, 252, 225))
    for x, y, r in [(470, 140, 6), (560, 250, 5), (1180, 230, 6), (1040, 40, 5), (700, 36, 5)]:
        sparkle(d, x, y, r, (255, 246, 214, 255))
    return img


def hills(d):
    shape(d, soft([(360, 660), (640, 474), (1260, 430), (1260, 700), (360, 700)], 3, 2, 40, [0.04, 0.05, 0, 0, 0]), (178, 208, 172, 255), (150, 184, 150, 255), 2.4)
    shape(d, soft([(-60, 540), (560, 500), (700, 700), (-60, 700)], 4, 2, 40, [0.08, 0, 0, 0]), (164, 200, 158, 255), (138, 176, 138, 255), 2.4)
    shape(d, soft([(600, 660), (760, 566), (1240, 548), (1240, 700), (600, 700)], 5, 2, 40, [0.05, 0.06, 0, 0, 0]), (142, 190, 140, 255), (118, 166, 120, 255), 2.4)
    for x, y, c in [(110, 596, (255, 170, 190)), (200, 582, (255, 222, 130)), (330, 604, (255, 190, 160)), (480, 590, (255, 222, 130)),
                    (1160, 590, (255, 170, 190)), (1110, 612, (255, 222, 130)), (760, 610, (255, 170, 190))]:
        for a in range(5):
            px, py = x + 5 * math.cos(a * 1.2566), y + 5 * math.sin(a * 1.2566)
            d.ellipse(P(px - 3.6, py - 3.6, px + 3.6, py + 3.6), fill=c + (255,))
        d.ellipse(P(x - 2.6, y - 2.6, x + 2.6, y + 2.6), fill=(255, 244, 200, 255))


def house(img):
    hx, wl, wr, yt, gy = 930, 778, 1082, 362, 574
    el, er, ye, ya = wl - 32, wr + 32, yt - 2, 236
    ink, roof_ink = (168, 118, 80, 255), (160, 66, 58, 255)
    d = ImageDraw.Draw(img)
    # hornul de cărămidă pe panta din stânga (în dreapta trece urma Luminiței)
    shape(d, soft([(838, 252), (866, 250), (866, 300), (838, 310)], 37, 0.8, 14), (206, 112, 92, 255), roof_ink)
    shape(d, soft([(832, 242), (872, 241), (872, 254), (832, 255)], 41, 0.5, 10), (180, 96, 82, 255), roof_ink)
    # peretele crem, bombat ușor, colțuri moi
    wall = soft([(wl, yt), (wr, yt), (wr + 8, gy + 20), (wl - 8, gy + 20)], 11, 1.6, 30, [0, 0.018, 0, 0.018])
    shape(d, wall, (252, 230, 186, 255), ink)
    sh = Image.new("RGBA", img.size, (255, 240, 200, 0))
    ImageDraw.Draw(sh).ellipse(P(hx - 230, 300, hx + 140, 600), fill=(255, 240, 200, 120))
    img = masked(img, sh.filter(ImageFilter.GaussianBlur(40 * S)), wall)
    d = ImageDraw.Draw(img)
    shape(d, wall, (0, 0, 0, 0), ink)
    # obloanele verzi, deschise
    for sx in (804, 968):
        shape(d, soft([(sx, 402), (sx + 26, 402), (sx + 26, 524), (sx, 524)], sx, 0.5, 20), (140, 182, 120, 255), (96, 132, 86, 255), 2.6)
        for i in range(1, 6):
            yy = 402 + 122 * i / 6
            d.line(P(sx + 6, yy, sx + 20, yy), fill=(110, 150, 98, 255), width=2 * S)
    # acoperișul în două ape, cu streașină largă: forma pe care copilul o recunoaște ca „casă”
    roof = soft([(el, ye), (hx, ya), (er, ye), (er - 4, ye + 18), (el + 4, ye + 18)], 23, 1.4, 30, [0.025, 0.025, 0, -0.01, 0])
    shape(d, roof, (232, 110, 92, 255), roof_ink, 3.6)
    rl = Image.new("RGBA", img.size, (255, 200, 172, 0))
    ImageDraw.Draw(rl).ellipse(P(hx - 120, ya - 20, hx + 120, ya + 70), fill=(255, 200, 172, 140))
    img = masked(img, rl.filter(ImageFilter.GaussianBlur(26 * S)), roof)
    tl = Image.new("RGBA", img.size, (196, 82, 72, 0))
    td = ImageDraw.Draw(tl)
    for i, t in enumerate((0.36, 0.56, 0.76, 0.94)):  # rânduri întregi de țiglă-solzi, tăiate de conturul acoperișului
        y = ya + (ye - ya) * t
        x = el - (26 if i % 2 else 13)
        while x < er + 13:
            td.arc(P(x - 13, y - 13, x + 13, y + 13), 10, 170, fill=(196, 82, 72, 200), width=2 * S)
            x += 26
    img = masked(img, tl, roof)
    d = ImageDraw.Draw(img)
    shape(d, roof, (0, 0, 0, 0), roof_ink, 3.6)
    # fereastra aurie, cu pătuț: perna e locul unde se culcă Luminița
    x0, y0, x1, y1 = 838, 398, 962, 528
    img = glow(img, (x0 + x1) / 2, (y0 + y1) / 2, 120, (255, 214, 130), 140)
    d = ImageDraw.Draw(img)
    d.rectangle(P(x0, y0, x1, y1), fill=(255, 204, 116, 255))
    img = glow(img, x0 + 82, y0 + 88, 52, (255, 240, 196), 230)  # veioza
    d = ImageDraw.Draw(img)
    d.ellipse(P(x0 + 56, y0 + 90, x0 + 106, y0 + 107), fill=(255, 238, 222, 255))  # perna
    d.polygon(pts(soft([(x0, y0 + 112), (x0 + 60, y0 + 101), (x1, y0 + 107), (x1, y1), (x0, y1)], 71, 0.6, 18, [0.04, 0.04, 0, 0, 0])), fill=(236, 132, 128, 255))
    d.arc(P(x0 + 40, y0 + 106, x1 - 6, y0 + 126), 10, 170, fill=(250, 176, 164, 255), width=2 * S)
    d.polygon(pts([(x0, y0), (x0 + 50, y0), (x0 + 24, y0 + 66), (x0 + 32, y1), (x0, y1)]), fill=(234, 140, 150, 255))  # perdeaua
    frame = pts(soft([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], 81, 0.8, 22, [0.012, 0.012, 0.012, 0.012], 2))
    d.line(frame + [frame[0], frame[1]], fill=ink, width=12 * S, joint="curve")
    d.line(frame + [frame[0], frame[1]], fill=CREAM + (255,), width=7 * S, joint="curve")
    for line in (P((x0 + x1) / 2, y0, (x0 + x1) / 2, y1), P(x0, y0 + 56, x1, y0 + 56)):
        d.line(line, fill=ink, width=7 * S)
        d.line(line, fill=CREAM + (255,), width=4 * S)
    shape(d, soft([(x0 - 16, y1 - 2), (x1 + 16, y1 - 2), (x1 + 13, y1 + 12), (x0 - 13, y1 + 12)], 61, 0.6, 16, [0.06, 0, 0.04, 0]), (240, 196, 166, 255), ink, 2.6)
    # ghiveciul cu flori de sub geam
    for i, x in enumerate(range(834, 972, 22)):
        y = 536 - 4 * ((i * 5) % 3)
        d.ellipse(P(x - 12, 540, x - 2, 546), fill=(118, 166, 100, 255))
        d.ellipse(P(x + 2, 540, x + 12, 546), fill=(118, 166, 100, 255))
        c = [(244, 140, 166), (255, 206, 90), (255, 248, 238)][i % 3]
        for a in range(5):
            px, py = x + 5 * math.cos(a * 1.2566 + i), y + 5 * math.sin(a * 1.2566 + i)
            d.ellipse(P(px - 4.2, py - 4.2, px + 4.2, py + 4.2), fill=c + (255,))
        d.ellipse(P(x - 2.6, y - 2.6, x + 2.6, y + 2.6), fill=(240, 172, 70, 255))
    shape(d, soft([(x0 - 8, 543), (x1 + 8, 543), (x1 + 4, 560), (x0 - 4, 560)], 67, 0.5, 16, [0.03, 0, 0.03, 0]), (196, 124, 80, 255), (140, 86, 56, 255), 2.6)
    # ușa mică, rotunjită, într-o parte, cu ferestruică caldă
    d0, d1, dt = 1010, 1062, 440
    dc = (d0 + d1) / 2
    arch = [(dc + (d1 - d0) / 2 * math.cos(a), dt + 28 - 28 * math.sin(a)) for a in [math.pi - i * math.pi / 16 for i in range(17)]]
    door = pts([(d0, gy + 20)] + arch + [(d1, gy + 20)])
    d.polygon(door, fill=(196, 124, 80, 255))
    d.line(door, fill=ink, width=round(3.2 * S), joint="curve")
    d.ellipse(P(dc - 9, dt + 18, dc + 9, dt + 36), fill=(255, 214, 128, 255), outline=ink, width=2 * S)
    d.ellipse(P(d1 - 15, 510, d1 - 7, 518), fill=(250, 200, 120, 255))
    # pragul de iarbă, cărarea moale și lumina ferestrei pe pământ
    shape(d, soft([(760, gy), (1110, gy - 6), (1130, 640), (740, 640)], 13, 1.5, 30, [0.05, 0, 0, 0]), (136, 186, 132, 255), (116, 162, 116, 255), 2.4)
    d.polygon(pts(soft([(d0 + 4, gy - 2), (d1 - 4, gy - 2), (1090, 640), (968, 640)], 17, 1.5, 20, [0, 0.05, 0, -0.05])), fill=(248, 228, 190, 255))
    img = glow(img, 900, 572, 100, (255, 226, 160), 120)
    d = ImageDraw.Draw(img)
    # tufe cu flori, lipite de casă
    for bx, by, r, fl in [(778, 566, 34, [(-22, -6, (244, 120, 150)), (4, -26, (255, 206, 90)), (24, -4, (255, 160, 120))]),
                          (1100, 566, 26, [(-12, -16, (255, 206, 90)), (14, -2, (244, 120, 150))])]:
        bush = soft([(bx - r * 1.5, by + r * 0.5), (bx - r * 1.1, by - r * 0.6), (bx + r * 1.1, by - r * 0.7), (bx + r * 1.5, by + r * 0.5)], bx, 1.2, 12, [0.25, 0.22, 0.25, 0])
        shape(d, bush, (112, 170, 112, 255), (88, 140, 92, 255), 2.4)
        for ox, oy, c in fl:
            d.ellipse(P(bx + ox - 5, by + oy - 5, bx + ox + 5, by + oy + 5), fill=c + (255,))
    # pisica ghemuită pe iarbă, sub fereastră: spate rotund, urechi, coada peste bot (fără chip)
    cxp, cyp, fur, line = 836, 604, (244, 172, 110, 255), (176, 108, 70, 255)
    shape(d, soft([(cxp - 30, cyp + 8), (cxp - 24, cyp - 14), (cxp + 18, cyp - 18), (cxp + 32, cyp + 8)], 91, 0.6, 10, [0.2, 0.25, 0.2, 0]), fur, line, 2.4)
    shape(d, soft([(cxp + 8, cyp - 4), (cxp + 18, cyp - 26), (cxp + 40, cyp - 18), (cxp + 42, cyp + 6)], 93, 0.5, 10, [0.15, 0.2, 0.1, 0]), fur, line, 2.4)
    for ex in (cxp + 20, cxp + 36):
        d.polygon(pts([(ex - 6, cyp - 20), (ex, cyp - 32), (ex + 5, cyp - 19)]), fill=(236, 156, 100, 255), outline=line)
    d.line(pts([(cxp - 26, cyp + 6), (cxp - 6, cyp + 12), (cxp + 22, cyp + 10), (cxp + 44, cyp + 2)]), fill=(214, 136, 86, 255), width=6 * S, joint="curve")
    for sx in (cxp - 14, cxp - 2, cxp + 10):
        d.arc(P(sx - 6, cyp - 16, sx + 6, cyp - 4), 200, 300, fill=(214, 136, 86, 255), width=2 * S)
    return img


def luminita(img):
    """Luminița: un licurici auriu mic (fără chip, fără reflex alb, ca în joc) care a aprins constelația și intră pe fereastră."""
    stars = [(560, 150), (632, 104), (712, 132), (790, 92), (862, 128)]
    d = ImageDraw.Draw(img)
    for a, b in zip(stars, stars[1:]):
        d.line(P(*a, *b), fill=(255, 236, 190, 190), width=2 * S)
    for x, y in stars:
        img = glow(img, x, y, 20, (255, 226, 150), 170)
    d = ImageDraw.Draw(img)
    for x, y in stars:
        sparkle(d, x, y, 10, (255, 214, 110, 255))
    ox, oy = 940, 424
    trail = []
    for i in range(1, 13):  # urma de steluțe, în arc peste acoperiș
        t = i / 13
        x = 862 + (ox - 862) * t + 120 * math.sin(math.pi * t)
        y = 128 + (oy - 128) * t - 30 * math.sin(math.pi * t)
        trail.append((x, y, 1.6 + 2.6 * t))
    for x, y, r in trail:
        img = glow(img, x, y, r * 3, (255, 226, 150), 120)
    d = ImageDraw.Draw(img)
    for x, y, r in trail:
        d.ellipse(P(x - r, y - r, x + r, y + r), fill=(255, 210, 110, 245))
    img = glow(img, ox, oy, 70, (255, 214, 120), 220)
    img = glow(img, ox, oy, 30, (255, 236, 170), 255)
    d = ImageDraw.Draw(img)
    img = glow(img, ox, oy, 13, (255, 246, 200), 255)  # miez moale, fără inel și fără reflex
    return img


def chips(d, x, y, items, size):
    for s in items:
        tw = text_len(s, size)
        d.rounded_rectangle(P(x, y, x + tw + 36, y + size + 22), radius=(size + 22) // 2 * S, fill=(255, 251, 244, 240), outline=(236, 200, 210, 255), width=2 * S)
        text(d, P(x + 18, y + 7), s, size * S, MAUVE)
        x += tw + 36 + 12


CARDS = {
    "ro": ("Luminița", "adoarme", "Povești scurte și liniște,", "apoi ecranul se stinge",
           ["24 de constelații", "fără reclame", "merge offline"]),
    "en": ("Glimmer", "falls asleep", "Short stories and quiet,", "then the screen goes dark",
           ["24 constellations", "no ads", "works offline"]),
}


def scene(height=H, dx=0):
    """Sky, hills, the house and Luminița, without text, at S times the frame. `dx` moves the house and the light."""
    global DX
    img = sky(Image.new("RGBA", (W * S, height * S)), 930 + dx)
    hills(ImageDraw.Draw(img))
    DX = dx
    try:
        return luminita(house(img))
    finally:
        DX = 0


def save(img, *names):
    small = img.resize((W, H), Image.LANCZOS).convert("RGB")
    for name in names:
        out = HERE.parent / name
        small.save(out, optimize=True)
        print(out.name, out.stat().st_size, "bytes")


def main():
    save(scene(dx=-330), "og.png")
    for lang, (name, verb, line1, line2, tags) in CARDS.items():
        img = scene()
        d = ImageDraw.Draw(img)
        big = 108 * S
        text(d, P(66, 104), name, big, PLUM)
        text(d, P(66, 224), verb, big, CORAL)
        text(d, P(72, 378), line1, 36 * S, MAUVE)
        text(d, P(72, 424), line2, 36 * S, MAUVE)
        chips(d, 66, 502, tags, 24)
        save(img, f"og-{lang}-v2.png", f"og-{lang}.png")


if __name__ == "__main__":
    main()
