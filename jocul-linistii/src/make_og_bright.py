"""Generates the BRIGHT Open Graph preview images (1200x630) for /ro/ and /en/.

Run: python src/make_og_bright.py
Outputs:
  - ../og-ro-v2.png  (bright: real app night sky + Orion + title, Romanian)
  - ../og-en-v2.png  (bright: real app night sky + Orion + title, English)

Source: the real app start screen (media/preview-ro-start.png / preview-en-start.png),
not the dark #000 card from make_og.py. Same headline as make_og.py so the preview
matches the page it links to. Requires only Pillow.
"""
import pathlib

from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = pathlib.Path(__file__).resolve().parent
APP = HERE.parent
W, H = 1200, 630
K = 2  # supersampling for crisp text

TEXT_TITLE = (255, 240, 214)
TEXT_SUB = (232, 222, 246)
ACCENT = (255, 196, 107)

VARIANTS = {
    "ro": ("preview-ro-start.png", "Luminița", "Aplicația de seară care se stinge singură"),
    "en": ("preview-en-start.png", "Glimmer", "The bedtime app that goes dark on its own"),
}


def font(bold: bool, size: int) -> ImageFont.FreeTypeFont:
    for p in (
        [r"C:\Windows\Fonts\segoeuib.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"]
        if bold
        else [r"C:\Windows\Fonts\segoeui.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"]
    ):
        if pathlib.Path(p).exists():
            return ImageFont.truetype(p, round(size * K))
    raise SystemExit("No suitable TrueType font found")


def build(src: str, title: str, sub: str) -> Image.Image:
    # Background: the real app sky (840x1680 portrait). The top 560px hold the
    # moon and most of the constellation; stretch that band to 1200x630.
    phone = Image.open(APP / "media" / src).convert("RGB")
    band = phone.crop((0, 0, phone.width, 560)).resize((W * K, H * K), Image.LANCZOS)
    band = band.filter(ImageFilter.GaussianBlur(1.5 * K))
    canvas = band.convert("RGBA")

    # Soft dark gradient on the left so the title is legible over the stars.
    panel = Image.new("L", (W * K, H * K), 0)
    pd = ImageDraw.Draw(panel)
    for x in range(0, 700 * K):
        pd.line([(x, 0), (x, H * K)], fill=int(200 * (1 - x / (700 * K)) ** 1.4))
    dark = Image.new("RGBA", (W * K, H * K), (16, 12, 34, 255))
    canvas = Image.composite(dark, canvas, panel)

    d = ImageDraw.Draw(canvas)
    d.text((70 * K, 200 * K), title, font=font(True, 88), fill=TEXT_TITLE)
    d.text((72 * K, 320 * K), sub, font=font(False, 30), fill=TEXT_SUB)
    d.rounded_rectangle([72 * K, 384 * K, 192 * K, 389 * K], radius=2 * K, fill=ACCENT)

    return canvas.convert("RGB").resize((W, H), Image.LANCZOS)


def main():
    for code, (src, title, sub) in VARIANTS.items():
        out = APP / f"og-{code}-v2.png"
        build(src, title, sub).save(out, optimize=True)
        print("wrote", out)


if __name__ == "__main__":
    main()
