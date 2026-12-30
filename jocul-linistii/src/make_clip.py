"""Clipul de prezentare (Short vertical 1080x1920), în română sau engleză.

Rulare: python3 make_clip.py ro|en OUT.mp4
Filmează aplicația reală în Chrome (mod deget, fără senzori), pune textele sus, apoi
lipește cadrul final despre instalare (make_endcard.py). Necesită ffmpeg și Playwright.
"""
import asyncio
import pathlib
import shutil
import subprocess
import sys
import tempfile
import time

from PIL import Image, ImageDraw
from playwright.async_api import async_playwright

from make_endcard import render as endcard
from make_og import font_for, text

ROOT = pathlib.Path(__file__).resolve().parent.parent
PORT = 8799
FPS = 14
CAPS = {  # (început ca fracție din înregistrare, rând 1, rând 2)
    "ro": [(0.0, "O aplicație liniștită", "pentru culcare"), (0.15, "Fiecare stea se aprinde", "doar în liniște"),
           (0.45, "Constelații adevărate.", "24 de povești."), (0.68, "Încearcă gratuit", "link în bio")],
    "en": [(0.0, "A quiet bedtime app", "for kids"), (0.15, "Each star lights up", "only in the quiet"),
           (0.45, "Real constellations.", "24 stories."), (0.68, "Try it free", "link in bio")],
}
LOCALE = {"ro": "ro-RO", "en": "en-US"}


async def record(lang, out):
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome")
        ctx = await b.new_context(viewport={"width": 360, "height": 640}, device_scale_factor=3,
                                  has_touch=True, is_mobile=True, locale=LOCALE[lang])
        await ctx.add_init_script("navigator.mediaDevices.getUserMedia=()=>Promise.reject(new Error('x'))")
        pg = await ctx.new_page()
        await pg.goto(f"http://localhost:{PORT}/index.html")
        await pg.wait_for_timeout(1500)
        await pg.tap("#go")
        await pg.add_style_tag(content=".top,.hud,.hint{display:none!important}")
        await pg.wait_for_timeout(22 * 60)  # calibrarea nu intră în clip
        await pg.evaluate("window.__jl.dur=11")
        await pg.mouse.move(180, 330)
        await pg.mouse.down()
        n = 0
        for i in range(400):
            if 85 <= i < 90:  # o mică mișcare: luminița se sperie și urcă puțin
                await pg.mouse.move(180 + (i % 2) * 45, 330)
            await pg.screenshot(path=str(out / f"{n:04d}.png"))
            n += 1
            if await pg.evaluate("window.__jl.phase") == "done":
                break
        await pg.mouse.up()
        for _ in range(90):
            await pg.screenshot(path=str(out / f"{n:04d}.png"))
            n += 1
            await pg.wait_for_timeout(40)
        await b.close()
        return n


def caption(img, l1, l2):
    d = ImageDraw.Draw(img)
    d.rounded_rectangle((60, 40, 1020, 272), radius=36, fill=(17, 9, 46), outline=(90, 80, 136), width=3)
    for y, s in ((78, l1), (166, l2)):
        w = sum(font_for(ch, 64).getlength(ch) for ch in s)
        text(d, ((1080 - w) / 2, y), s, 64, (245, 242, 255))


def main(lang, out_mp4):
    tmp = pathlib.Path(tempfile.mkdtemp(prefix=f"clip-{lang}-"))
    raw, comp = tmp / "raw", tmp / "comp"
    raw.mkdir()
    comp.mkdir()
    srv = subprocess.Popen([sys.executable, "-m", "http.server", str(PORT), "-d", str(ROOT)],
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1)
    try:
        n = asyncio.run(record(lang, raw))
    finally:
        srv.terminate()
    caps = CAPS[lang]
    for i in range(n):
        img = Image.open(raw / f"{i:04d}.png").convert("RGB").resize((1080, 1920), Image.LANCZOS)
        cur = [c for c in caps if c[0] <= i / n][-1]
        caption(img, cur[1], cur[2])
        img.save(comp / f"{i:04d}.png")
    endcard(lang).save(tmp / "end.png")
    dur = n / FPS
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-framerate", str(FPS), "-i", str(comp / "%04d.png"),
                    "-loop", "1", "-framerate", "30", "-t", "4", "-i", str(tmp / "end.png"),
                    "-filter_complex",
                    f"[0:v]fps=30,format=yuv420p,setsar=1[a];[1:v]format=yuv420p,setsar=1[b];"
                    f"[a][b]xfade=transition=fade:duration=0.5:offset={dur - 0.5:.2f},format=yuv420p[v]",
                    "-map", "[v]", "-c:v", "libx264", "-preset", "veryfast", "-crf", "20",
                    "-movflags", "+faststart", str(out_mp4)], check=True)
    shutil.rmtree(tmp)
    print(out_mp4, f"{n} cadre, {dur + 3.5:.1f} s")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
