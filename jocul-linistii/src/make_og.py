"""Generates pure-#000 warm-amber Open Graph preview images (1200x630).

Run: python3 src/make_og.py
Outputs:
  - ../og.png     (language-neutral, centered inside 630x630 for WhatsApp/WeChat)
  - ../og-ro.png  (Romanian headline + real Ursa Major + amber window on #000)
  - ../og-en.png  (English headline + real Ursa Major + amber window on #000)

Requires only Pillow. Zero pastel gradients, zero cartoon faces, zero children.
"""
import json
import pathlib
import random

from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = pathlib.Path(__file__).resolve().parent
W, H, K = 1200, 630, 2  # 2x supersampling for crisp anti-aliased lines & text
BG = (0, 0, 0)
BORDER = (42, 26, 8)
STAR_DIM = (110, 72, 28)
STAR_AMBER = (255, 196, 107)
LINE_AMBER = (122, 74, 18)
WINDOW_GLOW = (255, 179, 71)
ORB_CORE = (255, 228, 168)
HILL_DARK = (10, 6, 2)
HOUSE_DARK = (18, 10, 2)
HOUSE_ROOF = (24, 14, 4)
TEXT_TITLE = (255, 208, 138)
TEXT_TAG = (230, 166, 88)
TEXT_SUB = (184, 126, 62)
TEXT_FOOT = (138, 96, 48)


def px(*v):
    return [round(x * K) for x in v]


def load_font(bold: bool, size: int) -> ImageFont.FreeTypeFont:
    candidates = (
        [
            r"C:\Windows\Fonts\segoeuib.ttf",
            r"C:\Windows\Fonts\arialbd.ttf",
            "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
            "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
        ]
        if bold
        else [
            r"C:\Windows\Fonts\segoeui.ttf",
            r"C:\Windows\Fonts\arial.ttf",
            "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
            "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
        ]
    )
    for path in candidates:
        p = pathlib.Path(path)
        if p.exists():
            return ImageFont.truetype(str(p), round(size * K))
    raise SystemExit("No suitable TrueType font found for make_og.py")


def check_glyph_t_comma(font: ImageFont.FreeTypeFont):
    """Ensure Romanian glyph U+021B (ț) renders non-empty."""
    probe = Image.new("L", (120, 120), 0)
    ImageDraw.Draw(probe).text((10, 10), "ț", font=font, fill=255)
    assert probe.getbbox() is not None, "Font missing Romanian glyph U+021B (ț)"


def dot(d: ImageDraw.ImageDraw, x: float, y: float, r: float, fill):
    d.ellipse(px(x - r, y - r, x + r, y + r), fill=fill)


def glow(img: Image.Image, x: float, y: float, r: float, color, power: float):
    """Soft radial amber glow blended on pure black."""
    m = Image.new("L", (W, H), 0)
    ImageDraw.Draw(m).ellipse([x - r * 0.52, y - r * 0.52, x + r * 0.52, y + r * 0.52], fill=round(255 * power))
    m = m.filter(ImageFilter.GaussianBlur(r * 0.34)).resize(img.size, Image.BICUBIC)
    img.paste(Image.new("RGB", img.size, color), (0, 0), m)


def draw_night_scene(img: Image.Image, cx_const: float, cy_const: float, scale: float, house_cx: float, orb_xy, seed: int = 42, star_area=(40, 1160, 24, 490)):
    # Subtle warm ambient vignette behind constellation (still near-black #000 overall)
    glow(img, cx_const + scale * 0.45, cy_const + scale * 0.25, 290, (48, 26, 8), 0.55)

    # Seeded deterministic background stars
    rng = random.Random(seed)
    d = ImageDraw.Draw(img)
    x0, x1, y0, y1 = star_area
    for _ in range(46):
        sx = rng.uniform(x0, x1)
        sy = rng.uniform(y0, y1)
        sr = rng.uniform(1.0, 2.3)
        shade = rng.uniform(0.45, 0.95)
        col = tuple(round(c * shade) for c in STAR_DIM)
        dot(d, sx, sy, sr, col)

    # Real Ursa Major constellation from game data
    cons = json.loads((HERE / "constellations.json").read_text(encoding="utf-8"))
    uma = next(c for c in cons if c["id"] == "UMa")
    pts = [(cx_const + x * scale, cy_const + y * scale) for x, y in uma["p"]]
    for a, b in uma["e"]:
        d.line(px(*pts[a], *pts[b]), fill=LINE_AMBER, width=round(2.4 * K))
    for px_x, px_y in pts:
        glow(img, px_x, px_y, 20, WINDOW_GLOW, 0.38)
    d = ImageDraw.Draw(img)
    for px_x, px_y in pts:
        dot(d, px_x, px_y, 4.6, STAR_AMBER)

    # Dark minimal horizon hill
    d.ellipse(px(-280, 520, 1480, 1180), fill=HILL_DARK)
    d.arc(px(-280, 520, 1480, 1180), 195, 345, fill=(38, 22, 8), width=round(1.5 * K))

    # Minimal house silhouette + warm lit bedroom window
    hw, hh = 132, 84
    hx0 = house_cx - hw / 2
    hy0 = 468
    d.rectangle(px(hx0 - 20, hy0 - 38, hx0 - 4, hy0 - 8), fill=HOUSE_ROOF)  # chimney
    d.polygon(px(hx0 - 16, hy0 + 2, house_cx, hy0 - 66, hx0 + hw + 16, hy0 + 2), fill=HOUSE_ROOF)
    d.rectangle(px(hx0, hy0, hx0 + hw, hy0 + hh), fill=HOUSE_DARK)
    d.line(px(hx0 - 16, hy0 + 2, house_cx, hy0 - 66), fill=(58, 34, 12), width=round(1.5 * K))
    d.line(px(house_cx, hy0 - 66, hx0 + hw + 16, hy0 + 2), fill=(58, 34, 12), width=round(1.5 * K))

    # Window glow & warm frame
    wx0, wy0, wx1, wy1 = house_cx - 26, hy0 + 18, house_cx + 26, hy0 + 66
    glow(img, house_cx, (wy0 + wy1) / 2, 115, WINDOW_GLOW, 0.72)
    d = ImageDraw.Draw(img)
    d.rounded_rectangle(px(wx0, wy0, wx1, wy1), round(5 * K), fill=WINDOW_GLOW)
    d.line(px(house_cx, wy0, house_cx, wy1), fill=HOUSE_DARK, width=round(3.5 * K))
    d.line(px(wx0, (wy0 + wy1) / 2, wx1, (wy0 + wy1) / 2), fill=HOUSE_DARK, width=round(3.5 * K))

    # Descending Glimmer orb + soft dotted trail
    ox, oy = orb_xy
    trail = [
        (ox - 24, oy - 72, 2.0, 0.45),
        (ox - 16, oy - 48, 2.4, 0.60),
        (ox - 8, oy - 24, 2.8, 0.75),
    ]
    for tx, ty, tr, alpha in trail:
        col = tuple(round(c * alpha) for c in ORB_CORE)
        dot(d, tx, ty, tr, col)
    glow(img, ox, oy, 72, WINDOW_GLOW, 0.88)
    d = ImageDraw.Draw(img)
    dot(d, ox, oy, 11.5, ORB_CORE)


def draw_frame(img: Image.Image):
    d = ImageDraw.Draw(img)
    d.rectangle(px(12, 12, W - 12, H - 12), outline=BORDER, width=round(1.5 * K))


def save_og(img: Image.Image, out_path: pathlib.Path):
    final = img.resize((W, H), Image.LANCZOS)
    final.save(out_path, optimize=True)
    size = out_path.stat().st_size
    assert size < 300_000, f"{out_path.name} too large: {size} bytes"
    print(f"{out_path.name}: {size} bytes ({W}x{H})")


def build_neutral():
    img = Image.new("RGB", (W * K, H * K), BG)
    draw_night_scene(img, cx_const=395, cy_const=78, scale=395, house_cx=600, orb_xy=(678, 396), seed=42)
    draw_frame(img)
    save_og(img, HERE.parent / "og.png")


def build_text_og(filename: str, wordmark: str, line1: str, line2: str, substrip: str, footer: str):
    f_title = load_font(bold=True, size=86)
    f_tag = load_font(bold=True, size=42)
    f_sub = load_font(bold=False, size=24)
    f_foot = load_font(bold=False, size=22)
    check_glyph_t_comma(f_title)
    check_glyph_t_comma(f_sub)

    img = Image.new("RGB", (W * K, H * K), BG)
    # Scene anchored cleanly on the right half so left typography has pure #000 contrast
    draw_night_scene(
        img,
        cx_const=675,
        cy_const=72,
        scale=385,
        house_cx=925,
        orb_xy=(990, 392),
        seed=77,
        star_area=(590, 1170, 26, 470),
    )

    # Extra dark fade on left side to guarantee crisp readability
    d = ImageDraw.Draw(img)
    x_margin = 76
    d.text(px(x_margin, 128), wordmark, font=f_title, fill=TEXT_TITLE)
    d.text(px(x_margin, 250), line1, font=f_tag, fill=TEXT_TAG)
    d.text(px(x_margin, 304), line2, font=f_tag, fill=TEXT_TAG)
    d.line(px(x_margin, 384, x_margin + 96, 384), fill=LINE_AMBER, width=round(2 * K))
    d.text(px(x_margin, 412), substrip, font=f_sub, fill=TEXT_SUB)
    d.text(px(x_margin, 536), footer, font=f_foot, fill=TEXT_FOOT)

    draw_frame(img)
    save_og(img, HERE.parent / filename)


def main():
    build_neutral()
    build_text_og(
        "og-ro.png",
        wordmark="Luminița",
        line1="Aplicația de seară",
        line2="care se stinge singură.",
        substrip="1–3 min · negru pur #000 · fără „încă o dată”",
        footer="Gratuită · fără reclame · fără cont · offline",
    )
    build_text_og(
        "og-en.png",
        wordmark="Glimmer",
        line1="The bedtime app that",
        line2="turns itself off.",
        substrip="1–3 min · pure #000 black · no “play again”",
        footer="Free · no ads · no account · works offline",
    )


if __name__ == "__main__":
    main()
