"""Generează iconițele aplicației instalabile (PWA): cer de noapte, o constelație mică și luminița.

Rulare: python3 make_icons.py  ->  ../icons/icon-{192,512}.png, icon-maskable-512.png, apple-touch-icon.png
Desenul stă în zona sigură (80% central), deci aceeași imagine merge și ca „maskable”.
"""
import math
import pathlib

from PIL import Image, ImageDraw, ImageFilter

OUT = pathlib.Path(__file__).resolve().parent.parent / "icons"
S = 1024  # desenăm mare și micșorăm, pentru margini netede


def sky():
    img = Image.new("RGB", (S, S), "#120a2e")
    px = img.load()
    cx, cy = S * 0.5, S * 0.42
    for y in range(S):
        for x in range(S):
            d = min(1.0, math.hypot(x - cx, y - cy) / (S * 0.75))
            r = int(0x3a * (1 - d) + 0x12 * d)
            g = int(0x26 * (1 - d) + 0x0a * d)
            b = int(0x7a * (1 - d) + 0x2e * d)
            px[x, y] = (r, g, b)
    return img


def draw():
    img = sky().convert("RGBA")
    # constelație: 5 stele unite, în treimea de sus a zonei sigure
    stars = [(0.27, 0.33), (0.40, 0.25), (0.55, 0.30), (0.67, 0.22), (0.74, 0.36)]
    pts = [(x * S, y * S) for x, y in stars]
    lines = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    ld = ImageDraw.Draw(lines)
    ld.line(pts, fill=(200, 190, 255, 150), width=10, joint="curve")
    img = Image.alpha_composite(img, lines)
    glow = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    for x, y in pts:
        gd.ellipse((x - 34, y - 34, x + 34, y + 34), fill=(210, 200, 255, 120))
    img = Image.alpha_composite(img, glow.filter(ImageFilter.GaussianBlur(14)))
    sd = ImageDraw.Draw(img)
    for x, y in pts:
        sd.ellipse((x - 16, y - 16, x + 16, y + 16), fill=(245, 242, 255, 255))
    # luminița: halo mare + nucleu
    ox, oy = S * 0.5, S * 0.64
    halo = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    hd = ImageDraw.Draw(halo)
    for r, a in ((230, 70), (160, 120), (110, 190)):
        hd.ellipse((ox - r, oy - r, ox + r, oy + r), fill=(185, 166, 255, a))
    img = Image.alpha_composite(img, halo.filter(ImageFilter.GaussianBlur(40)))
    cd = ImageDraw.Draw(img)
    cd.ellipse((ox - 84, oy - 84, ox + 84, oy + 84), fill=(243, 251, 255, 255))
    return img.convert("RGB")


def main():
    OUT.mkdir(exist_ok=True)
    big = draw()
    for name, size in (("icon-512.png", 512), ("icon-maskable-512.png", 512), ("icon-192.png", 192), ("apple-touch-icon.png", 180)):
        big.resize((size, size), Image.LANCZOS).save(OUT / name, optimize=True)
        print(name, (OUT / name).stat().st_size, "bytes")


if __name__ == "__main__":
    main()
