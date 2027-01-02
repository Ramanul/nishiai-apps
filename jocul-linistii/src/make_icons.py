"""App icons and favicon, cut out of the bright storybook-cottage scene of make_og_bright.py (the house with the lit window).

Run: python src/make_icons.py  ->  ../icons/icon-{192,512}.png, icon-maskable-512.png, apple-touch-icon.png, ../favicon.ico
"""
from PIL import Image

import make_og_bright as art

ROOT = art.HERE.parent
CANVAS_H = 700  # the hills reach 700; the wider "maskable" cut needs the ground under the house
# (centre x, centre y, side) in the scene's frame
ANY = (930, 420, 430)       # the house fills the icon
MASKABLE = (930, 420, 540)  # Android may cut a circle: the house stays inside the middle 80%
FAVICON = (930, 405, 390)   # tighter, to stay readable at 16 px


def cut(img, box, size):
    cx, cy, side = box
    x, y, half = cx * art.S, cy * art.S, side * art.S / 2
    assert x - half >= 0 and y - half >= 0 and x + half <= img.width and y + half <= img.height, box
    return img.crop((round(x - half), round(y - half), round(x + half), round(y + half))).resize((size, size), Image.LANCZOS).convert("RGB")


def main():
    img = art.scene(height=CANVAS_H)
    for name, box, size in (("icon-512.png", ANY, 512), ("icon-maskable-512.png", MASKABLE, 512),
                            ("icon-192.png", ANY, 192), ("apple-touch-icon.png", ANY, 180)):
        out = ROOT / "icons" / name
        cut(img, box, size).save(out, optimize=True)
        print(name, out.stat().st_size, "bytes")
    ico = ROOT / "favicon.ico"
    cut(img, FAVICON, 256).save(ico, sizes=[(16, 16), (32, 32), (48, 48)])
    print(ico.name, ico.stat().st_size, "bytes")


if __name__ == "__main__":
    main()
