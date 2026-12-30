"""Test E2E pentru Jocul liniștii (Playwright + Chrome, telefon Android emulat).
Rulare: python3 tests/test_e2e.py   (din folderul jocul-linistii; construiește întâi cu src/build.py)"""
import asyncio, json, os, re, shutil, socket, subprocess, sys, tempfile, time, pathlib
from concurrent.futures import ThreadPoolExecutor
from playwright.async_api import async_playwright
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")

def _find_chrome():
    """Returnează calea către Chrome (CHROME env, Linux sau instalarea standard Windows) ori None."""
    env = os.environ.get("CHROME", "").strip()
    if env:
        return env
    for exe in ("google-chrome", "chrome"):
        found = shutil.which(exe)
        if found:
            return found
    linux_default = pathlib.Path("/usr/bin/google-chrome")
    if linux_default.exists():
        return str(linux_default)
    if sys.platform == "win32":
        for base in (os.environ.get("ProgramFiles"), os.environ.get("ProgramFiles(x86)"), os.environ.get("LOCALAPPDATA")):
            if not base:
                continue
            cand = pathlib.Path(base) / "Google" / "Chrome" / "Application" / "chrome.exe"
            if cand.exists():
                return str(cand)
    return None

ROOT = pathlib.Path(__file__).resolve().parent.parent
PART = os.environ.get("JL_PART", "")  # gol = pornește toate părțile, fiecare în procesul, browserul și portul ei
JOBS = max(1, int(os.environ.get("JL_JOBS", "4")))

def _free_port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]
PORT = _free_port()
WORKER_API = "https://jocul-linistii-licente.andifreelancer2.workers.dev"
CF_BEACON = "https://static.cloudflareinsights.com/beacon.min.js"
URL = f"http://localhost:{PORT}/index.html"
CHROME = _find_chrome()

def _noise_wav():
    """Fake mic = steady room noise (~-60 dBFS). Chromium's default fake mic beeps with digital-silence gaps,
    so the calibration median sometimes landed in a gap (-155 dB) and the sensor test flaked (1 in 12)."""
    import random
    import struct
    import wave
    path = pathlib.Path(os.environ.get("JL_TMP") or tempfile.gettempdir()) / f"jl_room_noise_{os.getpid()}.wav"
    if not path.exists():
        rnd = random.Random(7)
        with wave.open(str(path), "wb") as w:
            w.setnchannels(1); w.setsampwidth(2); w.setframerate(16000)
            w.writeframes(b"".join(struct.pack("<h", int(rnd.gauss(0, 33))) for _ in range(16000 * 3)))
    return path
LANGS = {"ro": "ro", "en": "en", "es": "es", "pt": "pt-BR", "zh": "zh-Hans", "hi": "hi", "fr": "fr", "de": "de"}  # codul nostru -> eticheta din <html lang>
fails, notes = [], []
def light(png):
    """(media canalului albastru, luminanța medie) a unei capturi, 0–255."""
    import io

    from PIL import Image
    im = Image.open(io.BytesIO(png)).convert("RGB").resize((90, 195))
    px = list(im.get_flattened_data() if hasattr(im, "get_flattened_data") else im.getdata()); n = len(px)
    return sum(q[2] for q in px) / n, sum(.2126 * q[0] + .7152 * q[1] + .0722 * q[2] for q in px) / n

def peak(png):
    """Cel mai luminos pixel (luminanță 0–255): media pe tot ecranul ascunde un titlu mic rămas aprins (Codex P2, #19)."""
    import io

    from PIL import Image
    im = Image.open(io.BytesIO(png)).convert("L")
    return max(im.get_flattened_data() if hasattr(im, "get_flattened_data") else im.getdata())

def check(cond, msg):
    (notes if cond else fails).append(("OK  " if cond else "FAIL") + " " + msg)

TEST_NOW = "2026-12-25T10:00:00+02:00"  # ceas fix, ca testele să nu depindă de ora rulării

async def new_page(b, dev, mic=False, block_mic=False, lang="ro-RO", now=TEST_NOW, breath=False, ua=None):
    if ua:
        dev = {**dev, "user_agent": ua}
    ctx = await b.new_context(**dev, locale=lang, permissions=["microphone"] if mic else [])
    if not breath:  # respirația (21 s) e testată separat, la secțiunea 7b
        await ctx.add_init_script("try{if(!localStorage.getItem('jl-breath'))localStorage.setItem('jl-breath','0')}catch(e){}")
    if now:  # mută ceasul paginii, păstrând curgerea timpului
        await ctx.add_init_script(f"{{const o=Date.parse('{now}')-Date.now(),n=Date.now.bind(Date);Date.now=()=>n()+o;}}")
    if block_mic:
        await ctx.add_init_script("navigator.mediaDevices.getUserMedia=()=>Promise.reject(new Error('blocked'))")
    pg = await ctx.new_page()
    await pg.route(CF_BEACON, lambda route: route.fulfill(status=200, content_type="application/javascript", body=""))
    pg.errs, pg.ext = [], []
    pg.on("pageerror", lambda e: pg.errs.append(str(e)))
    pg.on("console", lambda m: m.type == "error" and pg.errs.append(m.text))
    pg.on("request", lambda r: (not r.url.startswith(f"http://localhost:{PORT}") and not r.url.startswith("data:") and r.url != CF_BEACON) and pg.ext.append(r.url))
    return ctx, pg

async def part_1_start(b, dev):
    # 1. Start în română, nicio cerere externă
    ctx, pg = await new_page(b, dev, block_mic=True)
    await pg.goto(URL); await pg.wait_for_timeout(1200)
    check(await pg.text_content("h1") == "Luminița adoarme", "titlu în română")
    check("Ursa Mare" in await pg.text_content("#cName"), "prima constelație e Ursa Mare")
    check(await pg.is_visible("#go"), "Ursa Mare se poate juca")
    start_txt = await pg.inner_text("#start")
    check("3,99" not in start_txt and "€" not in start_txt, "copilul nu vede niciun preț pe ecranul de start")
    check("jocul liniștii" not in start_txt.lower() and "ritual" not in start_txt.lower(), "pe start nu apar vechiul nume sau cuvântul ritual")
    pnote_txt = await pg.text_content("#pnote") or ""
    check(await pg.is_visible("#pnote") and "Totul e gratuit" in pnote_txt and "24 de constelații" in pnote_txt and "8 animale" in pnote_txt, "nota de pe start: totul e gratuit, 24 constelații + 8 animale")
    mic_txt = await pg.text_content("#micNote") or ""
    check(await pg.is_visible("#micNote") and "100% pe telefon" in mic_txt and "nimic nu se înregistrează" in mic_txt, "explicația microfonului local e vizibilă înainte de permisiune")
    check(await pg.is_visible("#shareFoot") and "Trimite unui părinte" in (await pg.text_content("#shareFoot") or ""), "butonul „Trimite unui părinte” e vizibil în subsol")
    await pg.screenshot(path=str(ROOT / "tests/shots/ro_start.png"))
    check(await pg.is_hidden("#inApp"), "în Chrome normal nu apare avertismentul pentru browserul din aplicații")
    await ctx.close()
    # 1b. Browserul din Facebook (Android): avertisment + „Deschide în Chrome” (intent://) + „Copiază linkul”; Start rămâne activ
    se = {**dev, "viewport": {"width": 375, "height": 667}}
    go_top = {}
    for label, ua in (("normal", dev["user_agent"]), ("fb", dev["user_agent"] + " [FB_IAB/FB4A;FBAV/450.0.0.0;]")):
        ctx, pg = await new_page(b, se, block_mic=True, ua=ua)
        await pg.goto(URL + "?fbclid=abc123"); await pg.wait_for_timeout(800)
        go_top[label] = (await pg.locator("#go").bounding_box())["y"]
        if label == "fb":
            href = await pg.get_attribute("#inAppChrome", "href") or ""
            check(await pg.is_visible("#inApp") and await pg.is_visible("#inAppChrome") and href.startswith("intent://") and "package=" not in href and "browser_fallback_url" in href, "în Facebook pe Android: link „Deschide în browser” cu intent:// (browser implicit) și adresă de rezervă")
            check("fbclid" not in href, "linkul spre Chrome nu duce parametrul de urmărire fbclid")
            check(await pg.is_visible("#go") and await pg.is_enabled("#go"), "avertismentul nu blochează Start")
            await pg.screenshot(path=str(ROOT / "tests/shots/ro_inapp_fb.png"))
            await pg.click("#inAppCopy"); await pg.wait_for_timeout(200)
            check(bool((await pg.text_content("#inAppMsg") or "").strip()) and "#" not in pg.url.split("?")[0][-1:], "„Copiază linkul” dă un mesaj și nu schimbă pagina")
            await pg.select_option("#langSel", "en"); await pg.wait_for_timeout(200)
            check((await pg.text_content("#inAppChrome") or "").strip() == "Open in browser" and await pg.is_visible("#inApp"), "avertismentul trece în engleză și rămâne vizibil")
            check(not pg.errs, f"fără erori JS în browserul din Facebook: {pg.errs[:2]}")
        await ctx.close()
    check(go_top["fb"] - go_top["normal"] <= 80, f"pe ecran de 375x667, avertismentul coboară Start cu cel mult 80 px (3 rânduri) ({go_top['fb'] - go_top['normal']:.0f} px)")
    # 1c. Instagram pe iPhone: avertisment text + „Copiază linkul”, fără intent://
    ctx, pg = await new_page(b, dev, block_mic=True, ua="Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 360.0.0.0.0")
    await pg.goto(URL); await pg.wait_for_timeout(800)
    check(await pg.is_visible("#inApp") and await pg.is_hidden("#inAppChrome") and await pg.is_visible("#inAppCopy"), "în Instagram pe iPhone: text + „Copiază linkul”, fără intent://")
    await ctx.close()
    ctx, pg = await new_page(b, dev, block_mic=True)
    await pg.goto(URL); await pg.wait_for_timeout(800)
    # 2. Totul e deschis din prima: 24 de constelații + 8 animale, fără preț, fără cumpărare
    for sec, total in (("a", 8), ("c", 24)):
        await pg.click(f"#secSel [data-v={sec}]")
        seen, playable = set(), True
        for _ in range(total + 2):
            seen.add((await pg.text_content("#cName")).split(" (")[0]); playable = playable and await pg.is_visible("#go")
            await pg.click("#nextC")
        check(len(seen) == total and playable, f"telefon nou, fără cod: toate cele {total} figuri se pot juca ({len(seen)})")
    for _ in range(24):
        if "Ursa Mare" in await pg.text_content("#cName"):
            break
        await pg.click("#nextC")
    await pg.click("summary")
    full = await pg.inner_text("#start")
    check(not re.search(r"3[.,]99|€|stripe|cumpăr|deblocheaz|plăt|chitanț|link\.com", full, re.I), "nici la „Pentru părinți” nu mai apare preț, plată sau cumpărare")
    check(await pg.evaluate("[...document.querySelectorAll('a[href]')].every(a=>!/stripe|link\\.com/.test(a.href)) && !document.getElementById('pack') && !document.getElementById('buyBtn')"), "niciun link de plată în pagină")
    check("Totul e gratuit" in (await pg.text_content("#unlockState") or "") and await pg.is_visible("#codeF"), "la părinți: scrie că totul e gratuit; câmpul de cod rămâne pentru familiile din test")
    await pg.screenshot(path=str(ROOT / "tests/shots/ro_parinti.png"), full_page=True)
    # secțiunea părinților rămâne deschisă intenționat: jocul trebuie s-o închidă
    # 3. Joc complet în modul deget
    await pg.tap("#go"); await pg.wait_for_function("window.__jl.phase==='play'", timeout=8000)
    check(await pg.evaluate("document.querySelector('#start details').open") is False, "pornirea jocului închide secțiunea părinților")
    s = await pg.evaluate("({...window.__jl})")
    check(s["useTouch"] and not s["useMove"] and not s["useSound"], "fără senzori -> mod deget")
    await pg.evaluate("window.__jl.cap=9;window.__jl.dur=5")
    await pg.mouse.move(195, 420); await pg.mouse.down(); await pg.wait_for_timeout(2000)
    b_play, l_play = light(await pg.screenshot())
    check(b_play < 20 and l_play < 30, f"în timpul jocului: chihlimbar pe negru (albastru {b_play:.1f}, luminanță {l_play:.1f})")
    p1 = await pg.evaluate("window.__jl.p")
    for i in range(8):
        await pg.mouse.move(195 + (i % 2) * 40, 420); await pg.wait_for_timeout(50)
    await pg.wait_for_timeout(300)
    p2 = await pg.evaluate("window.__jl.p")
    check(p1 > 0.12 and p1 - 0.001 <= p2 < p1 + 0.12, f"progresul crește nemișcat ({p1:.2f}), nu scade la mișcare și abia înaintează ({p2:.2f})")
    await pg.wait_for_timeout(5500); await pg.mouse.up(); await pg.wait_for_timeout(1500)
    check(await pg.evaluate("window.__jl.phase") == "done", "jocul ajunge la final")
    check(not await pg.is_visible("#end"), "panoul de final așteaptă: copilul vede întâi cum se stinge camera (Neon)")
    lum = []
    for _ in range(12):
        lum.append(light(await pg.screenshot())[1]); await pg.wait_for_timeout(500)
    check(max(lum) - lum[0] < 3 and lum[-1] <= lum[0] + 0.5, f"la final camera nu se aprinde, ci se stinge lin (luminanță {lum[0]:.1f} -> max {max(lum):.1f} -> {lum[-1]:.1f})")
    await pg.wait_for_timeout(2200)
    story = await pg.text_content("#stT")
    check(await pg.is_visible("#end") and "Calisto" in story, "apare povestea Ursei Mari în română")
    await pg.screenshot(path=str(ROOT / "tests/shots/ro_end.png"))
    end_txt = await pg.inner_text("#end")
    check("Întreabă blând" not in end_txt and await pg.is_visible("#gnBtn") and "Încă o dată" not in end_txt, "final: fără întrebare (Carbon, 30 nov), „Noapte bună”, fără „Încă o dată”")
    check("închidă ochii" in end_txt and end_txt.index("închidă ochii") < end_txt.index("Calisto"), "înainte de poveste: părintele îi spune copilului să închidă ochii")
    check("a intrat pe fereastra camerei tale și s-a culcat lângă tine" in end_txt, "final: Luminița a intrat pe fereastra camerei copilului")
    check("Nopți" not in await pg.inner_text("#end"), "copilul nu vede contorul de nopți pe panoul de final (test simulat, Gemini)")
    b_end, l_end = light(await pg.screenshot())
    check(b_end < 20 and l_end < 40, f"panoul de final e întunecat și cald (albastru {b_end:.1f}, luminanță {l_end:.1f})")
    await pg.click("#gnBtn"); await pg.wait_for_timeout(300)
    check(await pg.evaluate("window.__jl.phase") == "gn" and "fereastra" in await pg.text_content("#hint"), "„Noapte bună”: copilul e invitat să atingă fereastra")
    await pg.mouse.click(195, 560); await pg.wait_for_timeout(4000)
    shot_mid = await pg.screenshot(); pk_mid = peak(shot_mid)
    check(await pg.evaluate("window.__jl.phase") == "sleep" and pk_mid > 15, f"după atingere întreaga scenă se stinge lin împreună (cel mai luminos pixel {pk_mid})")
    await pg.wait_for_timeout(9200)
    shot = await pg.screenshot(); b_s, l_s = light(shot); pk = peak(shot)
    check(await pg.evaluate("window.__jl.phase") == "sleep" and l_s < 2 and b_s < 2 and pk < 12, f"după atingere ecranul se stinge complet, inclusiv titlul (luminanță {l_s:.2f}, cel mai luminos pixel {pk})")
    await pg.wait_for_timeout(1200)
    check(await pg.evaluate("window.__jl.blacked===true"), "pe ecranul negru jocul nu mai desenează nimic (baterie)")
    await pg.mouse.dblclick(195, 400); await pg.wait_for_timeout(400)
    check(await pg.evaluate("window.__jl.phase") == "idle" and await pg.is_visible("#start") and not await pg.evaluate("document.body.classList.contains('night')"), "dublă atingere pe negru: înapoi la început")
    check(await pg.evaluate("document.getElementById('go').previousElementSibling.dataset.t") == "dimTip", "sfatul cu luminozitatea stă chiar deasupra butonului „Începe”")
    check("Nopți liniștite: 1" in await pg.evaluate("document.getElementById('nights').textContent") and "atinge-l de două ori" in await pg.evaluate("document.querySelector('[data-t=p4]').textContent"), "la părinți: contorul de nopți și cum revii de pe ecranul negru")
    await pg.wait_for_timeout(1600)  # tranziția de opacitate a titlului durează 1,5 s
    check(await pg.evaluate("getComputedStyle(document.querySelector('.top')).opacity") == "1", "înapoi la început, titlul reapare")
    intro = await pg.evaluate("document.querySelector('[data-t=intro]').textContent")
    check("sperie" not in intro and "așteaptă" in intro, "textul nu mai spune că Luminița se sperie")
    # 4. Comutare în engleză
    await pg.select_option("#langSel", "en")
    await pg.wait_for_function("document.documentElement.lang==='en'", timeout=8000)
    check(await pg.text_content("h1") == "Glimmer Falls Asleep", "comutare în engleză")
    en_txt = await pg.inner_text("#start")
    check("the quiet game" not in en_txt.lower() and "ritual" not in en_txt.lower(), "în engleză nu apar vechiul nume sau cuvântul ritual")
    check("Ursa Minor" in await pg.text_content("#cName"), "după Ursa Mare urmează următoarea din listă, Ursa Mică")
    check(not pg.ext, f"nicio cerere către alte site-uri în timpul jocului ({pg.ext[:3]})")
    # 5. Cod de testare greșit (Worker simulat ermetic, fără rețea externă)
    await pg.route(f"{WORKER_API}/verifica", lambda route: route.fulfill(status=200, content_type="application/json", body='{"valid":false}'))
    await pg.click("summary"); await pg.fill("#codeIn", "gresit"); await pg.click("#codeF button"); await pg.wait_for_timeout(300)
    check("not correct" in await pg.text_content("#codeMsg") and await pg.is_visible("#go"), "codul greșit e refuzat, iar jocul rămâne deschis")
    check("Everything is free" in (await pg.text_content("#unlockState") or ""), "în engleză: totul e gratuit")
    other_ext = [u for u in pg.ext if not u.startswith(WORKER_API)]
    check(not other_ext, f"nicio cerere către alte site-uri în afara Worker-ului de licențe ({other_ext[:3]})")
    check(not pg.errs, f"fără erori în consolă ({pg.errs[:3]})")
    await ctx.close()

async def part_2_poveste_plafon(b, dev):
    # 3a. Povestea înainte de joc (varianta A), aleasă de părinte
    ctx3, pg3 = await new_page(b, dev, block_mic=True)
    await pg3.goto(URL); await pg3.wait_for_timeout(800)
    await pg3.click("summary"); await pg3.click('#storyAt button[data-v="A"]'); await pg3.click("summary")
    await pg3.tap("#go"); await pg3.wait_for_timeout(500)
    check(await pg3.is_visible("#pre") and "Calisto" in await pg3.text_content("#preT") and "Întreabă blând" not in await pg3.inner_text("#pre"), "varianta A: povestea vine înainte de joc, fără întrebare")
    await pg3.click("#preGo"); await pg3.wait_for_function("window.__jl.phase==='play'", timeout=8000)
    check(not await pg3.is_visible("#pre"), "varianta A: după poveste începe jocul")
    await pg3.reload(); await pg3.wait_for_timeout(600)
    check(await pg3.evaluate("document.querySelector('#storyAt [data-v=A]').getAttribute('aria-pressed')") == "true", "alegerea poveștii rămâne salvată")
    check(not pg3.errs, f"fără erori în varianta A ({pg3.errs[:3]})")
    await ctx3.close()
    # 3b. Plafon blând: copilul se mișcă mereu -> Luminița obosește, o atingere o duce acasă
    ctx2, pg2 = await new_page(b, dev, block_mic=True)
    await pg2.goto(URL); await pg2.wait_for_timeout(800)
    await pg2.tap("#go"); await pg2.wait_for_function("window.__jl.phase==='play'", timeout=8000)
    await pg2.evaluate("window.__jl.cap=9;window.__jl.dur=3")
    await pg2.mouse.move(195, 420); await pg2.mouse.down()
    for i in range(70):
        await pg2.mouse.move(195 + (i % 2) * 40, 420); await pg2.wait_for_timeout(100)
    await pg2.mouse.up()
    tired = await pg2.evaluate("window.__jl.tired")
    check(tired and "obosit" in await pg2.text_content("#hint"), "după plafon, Luminița spune că a obosit")
    await pg2.mouse.click(195, 300); await pg2.wait_for_timeout(5000)
    check(await pg2.evaluate("window.__jl.phase") in ("done",), "o atingere o duce acasă, fără mesaj de eșec")
    check(not pg2.errs, f"fără erori la plafon ({pg2.errs[:3]})")
    await ctx2.close()


async def part_3_traseu_animale(b, dev):
    # 3c. Alegere voită „Cu degetul” (cerut de Alexandru, 30 nov): fără microfon chiar dacă e disponibil; alegerea se ține minte
    ctx4, pg4 = await new_page(b, dev, mic=True)
    await pg4.goto(URL); await pg4.wait_for_timeout(800)
    check(await pg4.is_visible("#modeSel") and await pg4.evaluate("document.querySelector('#modeSel [data-v=\"0\"]').getAttribute('aria-pressed')") == "true", "implicit: „În liniște”, alegerea e vizibilă pe ecranul de start")
    await pg4.click('#modeSel button[data-v="1"]')
    check(await pg4.is_hidden("#micNote"), "în modul „Cu degetul”, nota despre microfon se ascunde")
    await pg4.evaluate("window.__gum=0;const g=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);navigator.mediaDevices.getUserMedia=(...a)=>{window.__gum++;return g(...a);};0")
    await pg4.tap("#go"); await pg4.wait_for_function("window.__jl.phase==='play'", timeout=30000)
    s4 = await pg4.evaluate("({...window.__jl})"); r4 = await pg4.evaluate("window.__jlRes()")
    gum = await pg4.evaluate("window.__gum")
    check(s4["useTouch"] and not s4["useSound"] and not s4["useMove"] and not r4["mic"] and gum == 0, f"„Cu degetul”: mod deget, microfonul nici nu e cerut ({r4}, getUserMedia apelat de {gum} ori)")
    await pg4.click("#stop") if await pg4.is_visible("#stop") else await pg4.evaluate("stop()")
    await pg4.reload(); await pg4.wait_for_timeout(600)
    check(await pg4.evaluate("document.querySelector('#modeSel [data-v=\"1\"]').getAttribute('aria-pressed')") == "true", "alegerea „Cu degetul” rămâne salvată")
    # 3d. Geometrie: Luminița pe măsura ferestrei; Ursa Mare se desenează de sus în jos și termină lângă fereastră
    geo = await pg4.evaluate("(()=>{const S=window.__jl,p=S.p;S.p=1;const h=winBack(),o=orbPos(h);S.p=p;return {r:o.r,s:h.s,halo:o.r*(3.2-1.6*o.e)};})()")
    check(2 * geo["r"] <= 0.56 * geo["s"] + 0.5 and geo["halo"] <= 0.9 * geo["s"], f"la final, Luminița încape în fereastră și halo-ul e mic (r {geo['r']:.1f}, halo {geo['halo']:.1f}, căsuța {geo['s']:.1f})")
    uma = await pg4.evaluate("(()=>{const c=window.__jlCons().find(c=>c.id==='UMa'),O=edgeOrder(c),y=O.map(([a,b])=>c.p[b][1]);return {first:y.slice(0,5),last:y[y.length-1],max:Math.max(...c.p.map(q=>q[1])),n:O.length,e:c.e.length};})()")
    check(uma["n"] == uma["e"] and abs(uma["last"] - uma["max"]) < 1e-9 and max(uma["first"]) < 0.3, f"Ursa Mare: întâi partea de sus, ultima linie jos, spre fereastră ({uma})")
    bad = await pg4.evaluate("""(()=>{const bad=[];for(const c of window.__jlCons()){const O=edgeOrder(c),k=e=>[...e].sort((x,y)=>x-y).join('-');
      const want=new Set(c.e.map(k)),got=O.map(k);if(got.length!==want.size||new Set(got).size!==got.length||got.some(x=>!want.has(x)))bad.push(c.id+':muchii');}return bad;})()""")
    check(not bad, f"toate cele 24 de constelații și 8 animale: fiecare linie se desenează exact o dată ({bad})")
    spd = await pg4.evaluate("""(()=>{const S=window.__jl,T=window.__jlTrack(),p=S.p,ph=S.phase;S.phase='play';const h=winBack();const rates=[];
      for(const g of T.segs){if(g.len<8)continue;const pA=g.p0+.2*(g.p1-g.p0),pB=g.p0+.8*(g.p1-g.p0);
        S.p=pA;const a=orbPos(h);S.p=pB;const b=orbPos(h);
        rates.push(Math.hypot(b.x-a.x,b.y-a.y)/(pB-pA));}
      S.p=p;S.phase=ph;const mn=Math.min(...rates),mx=Math.max(...rates);
      return {n:rates.length,mn,mx,ratio:mx/Math.max(1e-6,mn)};})()""")
    check(spd["n"] >= 5 and spd["ratio"] <= 1.05, f"viteză constantă pe tot traseul (intrare, stele, salturi, ieșire: ratio {spd['ratio']:.4f}, n={spd['n']})")
    # 3e. Animale care dorm (cerut de Alexandru, 30 nov): secțiune separată, Pisica prima, povestea de adormire
    n_anim = await pg4.evaluate("window.__jlCons().filter(c=>c.a).length")
    check(n_anim == 8, f"8 animale care dorm ({n_anim})")
    await pg4.click('#secSel button[data-v="a"]')
    check("Pisica" in await pg4.text_content("#cName") and await pg4.text_content("#lPick") == "Animalul" and await pg4.is_visible("#go"), "„Animale care dorm”: primul e Pisica")
    seen_a = set()
    for _ in range(8):
        await pg4.click("#nextC"); seen_a.add(await pg4.text_content("#cName"))
    check(len(seen_a) == 8 and "Pisica" in await pg4.text_content("#cName"), f"fără cod, săgețile trec prin toate cele 8 animale și revin la Pisica ({seen_a})")
    await pg4.screenshot(path=str(ROOT / "tests/shots/ro_animale_start.png"))
    await pg4.tap("#go"); await pg4.wait_for_function("window.__jl.phase==='play'", timeout=30000)
    check("Din stele: Pisica" in await pg4.text_content("#sub"), "în timpul jocului: „Din stele: Pisica”, nu „Constelația”")
    await pg4.evaluate("window.__jl.cap=9;window.__jl.dur=3")
    await pg4.mouse.move(195, 420); await pg4.mouse.down(); await pg4.wait_for_timeout(5200); await pg4.mouse.up(); await pg4.wait_for_timeout(9800)
    end4 = await pg4.inner_text("#end")
    check(await pg4.evaluate("window.__jl.phase") == "done" and "ghemuiește" in await pg4.text_content("#stT") and "Noapte bună" in await pg4.text_content("#stT") and "închidă ochii" in end4 and "Întreabă" not in end4, "Pisica: povestea de adormire, cu ochii închiși, fără întrebare")
    await pg4.screenshot(path=str(ROOT / "tests/shots/ro_animale_final.png"))
    await pg4.evaluate("window.__jl.endAct=window.__jl.t-140")
    await pg4.click("#stT"); await pg4.wait_for_timeout(200)
    check(await pg4.evaluate("window.__jl.phase==='done' && window.__jl.t-window.__jl.endAct<5"), "atingerea poveștii resetează timerul de auto-somn")
    await pg4.evaluate("window.__jl.endAct=window.__jl.t-151")
    await pg4.wait_for_function("window.__jl.phase==='gn'", timeout=2000)
    check(await pg4.evaluate("window.__jl.phase==='gn'"), "după inactivitate pe poveste, trece automat la Noapte bună")
    await pg4.reload(); await pg4.wait_for_timeout(600)
    check(await pg4.evaluate("document.querySelector('#secSel [data-v=\"a\"]').getAttribute('aria-pressed')") == "true" and await pg4.text_content("#cName") in seen_a - {"Pisica"}, "secțiunea aleasă rămâne salvată, iar în seara următoare vine alt animal")
    check(not pg4.errs, f"fără erori în modul deget ales ({pg4.errs[:3]})")
    await ctx4.close()

async def part_4_coduri_test(b, dev):
    # 6. Link de testare #cod-...: cod bun și cod greșit
    ctx, pg = await new_page(b, dev, block_mic=True, lang="en-US")
    await pg.route(f"{WORKER_API}/verifica", lambda route: route.fulfill(status=200, content_type="application/json", body='{"valid":true,"tester":true}'))
    await pg.goto(URL + "#cod-TSTR-2345-ABCD"); await pg.wait_for_timeout(1000)
    us_txt = await pg.text_content("#unlockState") or ""
    check("TSTR-2345-ABCD" in us_txt and "installed as an app" in us_txt and await pg.is_visible("#copyCode") and await pg.is_hidden("#codeF") and "#cod" not in pg.url, "linkul de testare pornește testul, arată codul și îl scoate din bara de adrese")
    check(await pg.text_content("h1") == "Glimmer Falls Asleep", "browser în engleză -> aplicație în engleză")
    await ctx.close()
    ctx, pg = await new_page(b, dev, block_mic=True, lang="en-US")
    await pg.route(f"{WORKER_API}/verifica", lambda route: route.fulfill(status=200, content_type="application/json", body='{"valid":false}'))
    await pg.goto(URL + "#cod-GRESIT-1"); await pg.wait_for_timeout(1000)
    check("#cod-GRESIT-1" in pg.url and await pg.is_visible("#go"), "cod greșit în link: linkul rămâne în bară, jocul merge")
    await ctx.close()
    # 6b. Link vechi de după plată + telefon cu pachetul vechi deblocat: aplicația se deschide normal, fără cereri
    ctx, pg = await new_page(b, dev, block_mic=True, lang="ro-RO")
    await ctx.add_init_script("try{localStorage.setItem('jl-unlocked','1');localStorage.setItem('jl-code','VECHI-1234')}catch(e){}")
    await pg.goto(URL + "?session_id=cs_live_e2eTest123456"); await pg.wait_for_timeout(800)
    check(not pg.ext and await pg.is_visible("#go") and "VECHI-1234" not in (await pg.text_content("#unlockState") or ""), f"linkul vechi de după plată: fără cereri, aplicația se deschide ({pg.ext[:2]})")
    await pg.click("summary")
    await pg.evaluate("window.__shared=[];Object.defineProperty(navigator,'share',{configurable:true,value:d=>{window.__shared.push(d);return Promise.resolve();}});0")
    await pg.click("#shareBtn"); await pg.wait_for_timeout(100)
    sh = await pg.evaluate("window.__shared")
    check(len(sh) == 1 and sh[0].get("url") == "https://luminita.publimag.ro/ro/", f"shareBtn trimite adresa curată, în limba familiei ({sh})")
    await pg.evaluate("Object.defineProperty(navigator,'share',{configurable:true,value:undefined});window.__clip='';Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:t=>{window.__clip=t;return Promise.resolve();}}});0")
    await pg.click("#shareFoot"); await pg.wait_for_timeout(100)
    clip = await pg.evaluate("window.__clip")
    check("https://luminita.publimag.ro/ro/" in clip and "session_id" not in clip and await pg.is_visible("#shareMsg"), f"fallback clipboard copiază linkul curat și afișează confirmarea ({clip!r})")
    check(not pg.errs, f"fără erori pe telefonul cu date vechi ({pg.errs[:3]})")
    await ctx.close()
    # 6c. Testul cu familii: întrebările apar doar cu cod de tester, după ieșirea din ecranul negru (Worker simulat)
    ctx, pg = await new_page(b, dev, block_mic=True, lang="ro-RO")
    fb_sent, fb_state = [], {"status": 503}
    async def mock_fb(route):
        fb_sent.append(route.request.post_data_json)
        await route.fulfill(status=fb_state["status"], content_type="application/json", body='{"ok":true}' if fb_state["status"] == 200 else '{"error":"x"}')
    await pg.route(f"{WORKER_API}/verifica", lambda route: route.fulfill(status=200, content_type="application/json", body='{"valid":true,"tester":true}'))
    await pg.route(f"{WORKER_API}/feedback", mock_fb)
    await pg.goto(URL); await pg.wait_for_timeout(600)
    check(await pg.is_hidden("#fb"), "fără cod de tester, cardul de testare nu există pentru părinte")
    await pg.click("summary"); await pg.fill("#codeIn", "TSTR-2345-ABCD"); await pg.click("#codeF button"); await pg.wait_for_timeout(400)
    check(await pg.evaluate("localStorage.getItem('jl-tester')") == "1" and await pg.is_visible("#fb") and await pg.is_hidden("#fbNight") and "nimic de completat" in (await pg.text_content("#fbH") or ""), "cod de tester: cardul apare la părinți, fără nimic de completat încă")
    check("numele, vârsta sau detalii despre sănătatea copilului" in (await pg.text_content("#fb") or "") and "„Sari peste” nu trimite nimic" in (await pg.text_content("#fb") or ""), "sub întrebări: fără nume, vârstă sau sănătate; „Sari peste” nu trimite nimic")
    await pg.tap("#go"); await pg.wait_for_function("window.__jl.phase==='play'", timeout=8000)
    check(await pg.evaluate("document.querySelector('#start details').open") is False, "la culcare, secțiunea părinților (cu întrebările) se închide")
    await pg.evaluate("finish()"); await pg.wait_for_timeout(200)
    check(await pg.is_hidden("#fb") or not await pg.evaluate("document.getElementById('start').offsetParent"), "pe panoul de final copilul nu vede întrebările")
    await pg.evaluate("window.__jlHome()"); await pg.wait_for_timeout(900)
    check(await pg.evaluate("document.querySelector('#start details').open") and await pg.is_visible("#fbNight") and "seara 1" in (await pg.text_content("#fbH") or ""), "după dubla atingere pe negru: secțiunea părinților se deschide la „seara 1”")
    await pg.screenshot(path=str(ROOT / "tests/shots/ro_tester_fb.png"))
    await pg.click("#fbSend"); await pg.wait_for_timeout(150)
    check("Alege un răspuns" in (await pg.text_content("#fbMsg") or "") and not fb_sent, "fără răspunsuri: nu trimite nimic și cere alegerea")
    await pg.click("#fbCalm [data-v=partly]"); await pg.click("#fbEase [data-v='4']"); await pg.fill("#fbProb", "a vrut încă o dată")
    await pg.click("#fbSend"); await pg.wait_for_timeout(400)
    check(len(fb_sent) == 1 and "Nu s-a putut trimite" in (await pg.text_content("#fbMsg") or "") and await pg.evaluate("JSON.parse(localStorage.getItem('jl-fbq')).length") == 1, "Worker căzut: răspunsul rămâne în telefon, cu mesaj clar")
    fb_state["status"] = 200
    await pg.click("#fbSend"); await pg.wait_for_timeout(400)
    body = fb_sent[-1] or {}
    ans, meta = body.get("answers", {}), body.get("meta", {})
    check(body.get("code") == "TSTR-2345-ABCD" and body.get("kind") == "night" and body.get("night") == 1 and ans.get("calm") == "partly" and ans.get("ease") == 4 and ans.get("problem") == "a vrut încă o dată" and ans.get("completed") is True and ans.get("started") == 1 and ans.get("mode") in ("quiet", "finger") and ans.get("sec") == "c", f"seara 1 trimisă cu răspunsurile și seara terminată ({body})")
    check(meta.get("platform") == "android" and re.fullmatch(r"[a-z0-9]{8,32}", meta.get("device", "")) and meta.get("inApp") is False and set(body) == {"code", "kind", "night", "answers", "meta"}, f"meta: doar platforma, id aleator de telefon, fără alte date ({meta})")
    check(await pg.evaluate("JSON.parse(localStorage.getItem('jl-fbq')).length") == 0 and "Mulțumim" in (await pg.text_content("#fbMsg") or "") and await pg.is_hidden("#fbNight"), "după trimitere: coada e goală și apare mulțumirea")
    check(re.fullmatch(r"\d{4}-\d{2}-\d{2}", ans.get("day", "")) is not None, f"seara poartă ziua logică, ca două telefoane să nu se amestece ({ans.get('day')})")
    # seara 2 (altă zi logică): pornită de două ori, apoi „Sari peste”
    old_day = "{const l=JSON.parse(localStorage.getItem('jl-fb-last'));l.day='2000-01-01';localStorage.setItem('jl-fb-last',JSON.stringify(l));}"
    await pg.evaluate(old_day + "0")
    await pg.tap("#go"); await pg.wait_for_function("window.__jl.phase==='play'", timeout=8000)
    await pg.evaluate("window.__jlHome()"); await pg.wait_for_timeout(300)
    await pg.tap("#go"); await pg.wait_for_function("window.__jl.phase==='play'", timeout=8000)
    await pg.evaluate("window.__jlHome()"); await pg.wait_for_timeout(900)
    check("seara 2" in (await pg.text_content("#fbH") or ""), "seara următoare (altă zi, tăiere la prânz) devine „seara 2”; a doua pornire în aceeași zi nu face seară nouă")
    q2 = await pg.evaluate("JSON.parse(localStorage.getItem('jl-fbq'))")
    check(len(q2) == 1 and q2[0].get("started") == 2 and q2[0].get("completed") is False, f"seara 2, pornită de 2 ori, e în coadă ca neterminată ({q2})")
    n_before = len(fb_sent)
    await pg.click("#fbSkip"); await pg.wait_for_timeout(400)
    check(len(fb_sent) == n_before and await pg.evaluate("JSON.parse(localStorage.getItem('jl-fbq')).length") == 0 and await pg.is_hidden("#fbNight"), "„Sari peste” nu trimite nimic (refuzul nu e consimțământ) și scoate seara din coadă")
    q_len = await pg.evaluate("for(let i=0;i<5;i++){" + old_day + "fbStart();} JSON.parse(localStorage.getItem('jl-fbq')).length")
    check(q_len == 3, f"coada păstrează cel mult 3 seri necompletate ({q_len})")
    await pg.evaluate("localStorage.setItem('jl-fbq','[]');localStorage.setItem('jl-nopti','14');render()")
    check(await pg.is_visible("#fbFinal") and await pg.is_hidden("#fbFinalOpen"), "după 14 seri apare chestionarul final")
    await pg.click("#fbAgain [data-v=yes]"); await pg.click("#fbPay [data-v=maybe]"); await pg.click("#fbRec [data-v=yes]"); await pg.fill("#fbChange", "mai multe animale")
    await pg.click("#fbFSend"); await pg.wait_for_timeout(400)
    fin = fb_sent[-1] or {}
    check(fin.get("kind") == "final" and fin.get("night") == 0 and fin.get("answers") == {"again": "yes", "pay": "maybe", "recommend": "yes", "change": "mai multe animale", "nights": 14}, f"chestionarul final trimite cele 3 răspunsuri, ce ar schimba și numărul de seri ({fin})")
    check(await pg.evaluate("localStorage.getItem('jl-fb-final')") == "1" and await pg.is_hidden("#fbFinal") and await pg.is_hidden("#fbFinalOpen"), "după chestionarul final, cardul nu mai cere nimic")
    other_ext = [u for u in pg.ext if not u.startswith(WORKER_API)]
    errs = [e for e in pg.errs if "503" not in e]  # 503 e provocat intenționat mai sus (Worker căzut)
    check(not other_ext and not errs, f"testarea: doar cereri spre Worker-ul de licențe și fără erori ({other_ext[:2]} {errs[:2]})")
    await ctx.close()
    # 6d. Cod vechi, care nu e de testare: fără card și fără nicio cerere de feedback
    ctx, pg = await new_page(b, dev, block_mic=True, lang="ro-RO")
    fb_buyer = []
    await pg.route(f"{WORKER_API}/verifica", lambda route: route.fulfill(status=200, content_type="application/json", body='{"valid":true}'))
    await pg.route(f"{WORKER_API}/feedback", lambda route: (fb_buyer.append(1), route.fulfill(status=200, body="{}"))[1])
    await pg.goto(URL); await pg.wait_for_timeout(600)
    await pg.click("summary"); await pg.fill("#codeIn", "VECH-2345-ABCD"); await pg.click("#codeF button"); await pg.wait_for_timeout(400)
    check("Nu mai ai nevoie de cod" in (await pg.text_content("#codeMsg") or ""), "cod vechi: aplicația spune că nu mai e nevoie de el")
    await pg.tap("#go"); await pg.wait_for_function("window.__jl.phase==='play'", timeout=8000)
    await pg.evaluate("finish();window.__jlHome()"); await pg.wait_for_timeout(900)
    check(await pg.is_hidden("#fb") and not fb_buyer and await pg.evaluate("localStorage.getItem('jl-fbq')") is None, "fără cod de testare: fără întrebări de testare și fără nicio cerere /feedback")
    check(not pg.errs, f"fără erori cu un cod vechi ({pg.errs[:2]})")
    await ctx.close()

async def part_5_senzori_respiratie(b, dev):
    # 7. Senzori: mișcare + microfon (fals)
    ctx, pg = await new_page(b, dev, mic=True)
    await pg.goto(URL); await pg.wait_for_timeout(800)
    await pg.evaluate("window.__sh=0;setInterval(()=>{const n=window.__sh?3:0.03;dispatchEvent(new DeviceMotionEvent('devicemotion',{accelerationIncludingGravity:{x:(Math.random()-.5)*n,y:9.8+(Math.random()-.5)*n,z:(Math.random()-.5)*n}}))},16)")
    await pg.tap("#go"); await pg.wait_for_function("window.__jl.phase==='play'", timeout=8000)
    s = await pg.evaluate("({...window.__jl})")
    check(s["useMove"] and s["useSound"] and not s["useTouch"], f"cu senzori -> mișcare + sunet ({s['useMove']},{s['useSound']},{s['useTouch']})")
    await pg.evaluate("window.__sh=1"); await pg.wait_for_timeout(500)
    check(not await pg.evaluate("window.__jl.still"), "scuturarea e detectată")
    await pg.evaluate("window.__sh=0"); await pg.wait_for_timeout(900)
    check(await pg.evaluate("window.__jl.still"), "revine la nemișcat")
    check(await pg.is_visible("#toFinger"), "butonul discret „Cu degetul” apare în joc când rulează pe senzori")
    p_sw = await pg.evaluate("window.__jl.p")
    await pg.click("#toFinger"); await pg.wait_for_timeout(200)
    s_sw = await pg.evaluate("({...window.__jl})"); r_sw = await pg.evaluate("window.__jlRes()")
    check(s_sw["useTouch"] and not s_sw["useSound"] and not s_sw["useMove"] and not r_sw["mic"] and await pg.is_hidden("#toFinger") and s_sw["p"] >= p_sw, f"trecerea live pe „Cu degetul” oprește microfonul și păstrează progresul ({p_sw:.2f} -> {s_sw['p']:.2f})")
    await ctx.close()
    # 7b. F3 — respirația ghidată (implicit pornită) și valurile opționale
    ctx, pg = await new_page(b, dev, mic=True, breath=True)
    await pg.goto(URL); await pg.wait_for_timeout(600)
    await pg.click("summary")
    bp = await pg.evaluate("[...document.querySelectorAll('#breathOn button,#waveOn button')].map(x=>x.getAttribute('aria-pressed'))")
    check(bp == ["true", "false", "false", "true"], f"implicit: respirația pornită, valurile oprite ({bp})")
    await pg.click('#waveOn button[data-v="1"]')
    check(await pg.evaluate("localStorage.getItem('jl-wave')") == "1", "părintele pornește valurile și alegerea se salvează")
    await pg.click("summary")
    await pg.evaluate("Object.defineProperty(navigator,'wakeLock',{configurable:true,value:{request:()=>Promise.resolve({release:()=>Promise.resolve()})}})")
    await pg.tap("#go"); await pg.wait_for_timeout(500)
    check(await pg.evaluate("window.__jl.phase") == "breath" and await pg.is_visible("#skipB"), "jocul începe cu respirația, cu buton „Sari peste”")
    check(await pg.evaluate("window.__jlRes().wake"), "ecranul e ținut aprins încă din respirație (Codex P2, #20)")
    check("Trage aer" in await pg.text_content("#hint"), "primul pas: „Trage aer ușor”")
    w0 = await pg.evaluate("[window.__jlWave&&window.__jlWave.ac.state, window.__jl.bk]")
    await pg.wait_for_timeout(2200)
    k_in = await pg.evaluate("window.__jl.bk")
    await pg.wait_for_timeout(2400)
    k_out = await pg.evaluate("window.__jl.bk")
    check(w0[0] == "running", f"valurile cântă în timpul respirației ({w0[0]})")
    check(k_in > 0.7 and k_out < k_in and "Suflă" in await pg.text_content("#hint"), f"Luminița crește la inspir ({k_in:.2f}) și scade la expir ({k_out:.2f})")
    await pg.click("#skipB"); await pg.wait_for_timeout(300)
    ph, hint = await pg.evaluate("[window.__jl.phase, document.getElementById('hint').textContent]")
    check(ph == "calib" and "Trage" not in hint and "Suflă" not in hint, f"„Sari peste” iese imediat din respirație, fără text agățat ({ph}, {hint})")
    await pg.wait_for_function("window.__jl.phase==='play'", timeout=8000)
    gap = await pg.evaluate("window.__jl.sensAt-window.__jl.waveOffAt")
    res = await pg.evaluate("window.__jlRes()")
    check(gap >= 1750 and not res["wave"], f"valurile se sting, apoi 800 ms de liniște înainte de microfon ({gap:.0f} ms de la oprire)")
    s = await pg.evaluate("({...window.__jl})")
    check(s["useSound"], "după valuri, microfonul calibrează normal")
    check(not pg.errs, f"fără erori în respirație ({pg.errs[:3]})")
    await ctx.close()

async def part_6_iesiri_microfon(b, dev):
    # 7c. Respirația merge și în modul deget, și se oprește curat când pagina e ascunsă
    ctx, pg = await new_page(b, dev, block_mic=True, breath=True)
    # iOS: cererea de permisiune pentru mișcare trebuie făcută cât timp atingerea e încă „activă” (Codex P2, #20)
    # măsurăm întârzierea de la atingere: iOS refuză cererea dacă vine după respirația de 21 s
    await ctx.add_init_script("addEventListener('pointerdown',()=>{window.__t0=window.__t0||performance.now()},true);window.DeviceMotionEvent&&(DeviceMotionEvent.requestPermission=()=>{window.__rp=performance.now()-window.__t0;return Promise.resolve('granted')})")
    await pg.goto(URL); await pg.wait_for_timeout(600)
    await pg.tap("#go"); await pg.wait_for_timeout(1500)
    await pg.evaluate("window.__jl.bT-=20.5")  # sare la ultima jumătate de secundă a celor 3 cicluri (21 s)
    await pg.wait_for_function("window.__jl.phase==='play'", timeout=8000)
    check(await pg.evaluate("window.__jl.useTouch") and await pg.is_hidden("#skipB"), "respirația se termină singură, apoi modul deget fără microfon")
    rp = await pg.evaluate("window.__rp")
    check(rp is not None and rp < 500, f"permisiunea de mișcare se cere din atingerea „Începe”, nu după respirație ({rp} ms după atingere)")
    await ctx.close()
    ctx, pg = await new_page(b, dev, mic=True, breath=True)
    await pg.add_init_script("localStorage.setItem('jl-wave','1')")
    await pg.goto(URL); await pg.wait_for_timeout(600)
    await pg.tap("#go"); await pg.wait_for_timeout(800)
    await pg.evaluate("Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'))")
    await pg.wait_for_timeout(2500)
    res = await pg.evaluate("window.__jlRes()")
    check(await pg.evaluate("window.__jl.phase") == "idle" and not res["wave"] and not res["mic"], f"ascuns în timpul respirației -> oprit, fără sunet și fără microfon ({res})")
    await ctx.close()
    # 7d. Neon: ieșiri, mai multe degete, microfon nefolosit, ecran ținut aprins fără respirație, setări păstrate, date stricate
    ctx, pg = await new_page(b, dev, block_mic=True, breath=True)
    await pg.goto(URL); await pg.wait_for_timeout(600)
    await pg.tap("#go"); await pg.wait_for_timeout(500)
    await pg.click("#bStop"); await pg.wait_for_timeout(300)
    check(await pg.evaluate("window.__jl.phase") == "idle" and await pg.is_visible("#start"), "„Oprește” în timpul respirației -> înapoi la început")
    await pg.evaluate("localStorage.setItem('jl-story','A')"); await pg.reload(); await pg.wait_for_timeout(600)
    await pg.tap("#go"); await pg.wait_for_timeout(300)
    await pg.click("#preBack"); await pg.wait_for_timeout(300)
    check(await pg.evaluate("window.__jl.phase") == "idle" and await pg.is_visible("#start") and await pg.is_hidden("#pre"), "„Înapoi” din povestea de dinainte -> înapoi la început")
    await ctx.close()
    ctx, pg = await new_page(b, dev, block_mic=True)
    await ctx.add_init_script("Object.defineProperty(navigator,'wakeLock',{configurable:true,value:{request:()=>Promise.resolve({release:()=>Promise.resolve(),addEventListener(){}})}})")
    await pg.goto(URL); await pg.wait_for_timeout(600)
    check(await pg.is_hidden("#dur") and await pg.is_hidden("#lvl"), "copilul nu vede durata și dificultatea pe ecranul de start (sunt la „Pentru părinți”)")
    await pg.click("summary")
    check(await pg.is_visible("#dur") and await pg.is_visible("#lvl"), "părintele găsește durata și dificultatea după ce deschide „Pentru părinți”")
    await pg.click('#dur button[data-v="120"]'); await pg.click('#lvl button[data-v="0"]')
    await pg.tap("#go"); await pg.wait_for_function("window.__jl.phase==='play'", timeout=8000)
    check(await pg.evaluate("window.__jlRes().wake"), "fără respirație, ecranul e ținut aprins în joc (Neon)")
    box = await pg.evaluate("(()=>{const r=document.getElementById('sky').getBoundingClientRect();return [r.width/2,r.height*.6]})()")
    ev = lambda t, i, x: f"document.getElementById('sky').dispatchEvent(new PointerEvent('{t}',{{pointerId:{i},clientX:{x},clientY:{box[1]},bubbles:true}}))"
    await pg.evaluate(ev("pointerdown", 1, box[0])); await pg.wait_for_timeout(100)
    await pg.evaluate(f"{ev('pointerdown', 2, box[0] + 150)};{ev('pointermove', 2, box[0] + 170)};{ev('pointerup', 2, box[0] + 170)}")
    mt = await pg.evaluate("[window.__jl.held, window.__jl.touchAmt]")
    check(mt[0] and mt[1] < 5, f"al doilea deget nu strică modul deget ({mt})")
    await pg.reload(); await pg.wait_for_timeout(600)
    kept = await pg.evaluate("[document.querySelector('#dur [aria-pressed=true]').dataset.v, document.querySelector('#lvl [aria-pressed=true]').dataset.v, window.__jl.dur, window.__jl.lvl]")
    check(kept == ["120", "0", 120, 0], f"durata și dificultatea alese rămân salvate ({kept})")
    fam = await pg.evaluate("getComputedStyle(document.querySelector('h1')).fontFamily")
    check("Fredoka" not in fam, f"titlurile nu mai amestecă fonturi (Fredoka nu are ș/ț/ă): {fam}")
    await pg.evaluate("localStorage.setItem('jl-ci','abc')"); await pg.reload(); await pg.wait_for_timeout(600)
    check(not pg.errs and await pg.is_visible("#go") and await pg.text_content("#cName"), f"date locale stricate nu blochează pornirea ({pg.errs[:2]})")
    await ctx.close()
    ctx, pg = await new_page(b, dev, mic=True)
    await ctx.add_init_script("AnalyserNode.prototype.getFloatTimeDomainData=function(a){a.fill(0)}")
    await pg.goto(URL); await pg.wait_for_timeout(600)
    await pg.tap("#go"); await pg.wait_for_function("window.__jl.phase==='play'", timeout=8000)
    res = await pg.evaluate("window.__jlRes()")
    check(not await pg.evaluate("window.__jl.useSound") and not res["mic"], f"microfon care nu dă semnal -> e oprit, nu rămâne aprins (Neon) ({res})")
    await ctx.close()
    # 8. Pagina ascunsă cât timp se cere microfonul: nu rămâne microfonul pornit (Codex P1)
    ctx, pg = await new_page(b, dev, mic=True)
    await ctx.add_init_script("""{const g=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      navigator.mediaDevices.getUserMedia=c=>new Promise(r=>setTimeout(r,1200)).then(()=>g(c));}""")
    await pg.goto(URL); await pg.wait_for_timeout(800)
    await pg.tap("#go"); await pg.wait_for_timeout(300)
    await pg.evaluate("Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'))")
    await pg.wait_for_timeout(3500)
    res = await pg.evaluate("window.__jlRes()")
    check(await pg.evaluate("window.__jl.phase") == "idle" and not res["mic"], f"oprit în timpul calibrării -> microfon eliberat ({res})")
    await ctx.close()
    # 8b. Pagina ascunsă cât timp se deblochează sunetul: microfonul nu rămâne pornit (Codex P2, #21)
    ctx, pg = await new_page(b, dev, mic=True)
    await ctx.add_init_script("""{const r=AudioContext.prototype.resume;let n=0;AudioContext.prototype.resume=function(){return ++n>1?new Promise(x=>setTimeout(x,1500)).then(()=>r.call(this)):r.call(this)};
      const g=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);window.__tracks=[];navigator.mediaDevices.getUserMedia=c=>g(c).then(s=>{window.__tracks.push(...s.getTracks());return s;});}""")
    await pg.goto(URL); await pg.wait_for_timeout(600)
    await pg.tap("#go"); await pg.wait_for_timeout(500)
    await pg.evaluate("Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'))")
    await pg.wait_for_timeout(2500)
    live = await pg.evaluate("window.__tracks.filter(t=>t.readyState==='live').length")
    check(await pg.evaluate("window.__jl.phase") == "idle" and live == 0 and not (await pg.evaluate("window.__jlRes()"))["mic"], f"oprit cât se deblochează sunetul -> microfonul se închide ({live} piste active)")
    await ctx.close()

async def part_7_pagini_instalare(b, dev):
    # 9. Paginile legale se deschid
    ctx, pg = await new_page(b, dev)
    for page in ("confidentialitate.html", "termeni.html"):
        r = await pg.goto(f"http://localhost:{PORT}/{page}")
        txt = await pg.content()
        check(r.ok and "andifreelancer2@gmail.com" in txt, f"{page} se deschide și are contact")
        check(not re.search(r"stripe|link\.com|3[.,]99|€|ramburs|refund|factur|invoice", txt, re.I), f"{page} nu mai vorbește despre plată")
    await pg.goto(f"http://localhost:{PORT}/confidentialitate.html")
    priv = await pg.content()
    check("lit. a) GDPR — consimțământ" in priv and "Art. 6(1)(a) — consent" in priv and "cel mult la 6 luni" in priv and "not the code itself" in priv, "politica descrie răspunsurile din test (consimțământ, amprenta codului, ștergere în 6 luni), RO + EN")
    check(not pg.ext, "paginile legale nu încarcă nimic din exterior")
    await ctx.close()
    # 10. Aplicație instalabilă (PWA): manifest, iconițe, buton, offline
    ctx, pg = await new_page(b, dev)
    await pg.goto(URL); await pg.wait_for_timeout(500)
    man = await pg.evaluate("fetch(document.querySelector('link[rel=manifest]').href).then(r=>r.json())")
    og = await pg.get_attribute('meta[property="og:image"]', "content")
    can = await pg.get_attribute('link[rel="canonical"]', "href")
    check(og == "https://luminita.publimag.ro/og.png" and can == "https://luminita.publimag.ro/" and (ROOT / "og.png").exists() and await pg.title() == "Luminița – stele și povești de seară, în liniște", "titlu, canonical și imagine de distribuire pe luminita.publimag.ro setate")
    pn = await pg.text_content(".pnote")
    check(await pg.is_visible(".pnote") and "3,99" not in pn and "Pentru părinți" in pn, "nota de pe start trimite la „Pentru părinți”, fără preț")
    check(man["display"] == "standalone" and man["start_url"] == "./" and any(i["sizes"] == "512x512" and i.get("purpose") == "maskable" for i in man["icons"]), "manifest valid, cu iconiță maskable 512")
    bad = [i["src"] for i in man["icons"] if not (await pg.request.get(f"http://localhost:{PORT}/{i['src']}")).ok]
    check(not bad, f"toate iconițele din manifest există ({bad})")
    check(await pg.is_visible("#inst"), "butonul de instalare e vizibil și fără oferta browserului")
    await pg.click("#inst"); await pg.wait_for_timeout(400)
    check(await pg.evaluate("document.querySelector('#start details').open") and await pg.is_visible('[data-t="p5"]'), "fără oferta browserului, butonul arată instrucțiunile din meniu")
    await pg.evaluate("{const e=new Event('beforeinstallprompt');e.prompt=()=>{window.__pr=1;return Promise.resolve()};e.userChoice=Promise.resolve({outcome:'accepted'});dispatchEvent(e)}")
    check(await pg.is_visible("#inst") and "Instalează" in await pg.text_content("#inst"), "butonul apare când browserul oferă instalarea")
    await pg.click("#inst"); await pg.wait_for_timeout(200)
    check(await pg.evaluate("window.__pr===1") and await pg.is_hidden("#inst"), "butonul pornește instalarea și dispare")
    check(await pg.evaluate("navigator.serviceWorker.ready.then(r=>!!r.active)"), "service worker-ul e activ")
    await pg.wait_for_timeout(1000)
    await ctx.set_offline(True)
    await pg.reload(); await pg.wait_for_timeout(800)
    font_ok = await pg.evaluate("fetch('fonts/nunito-latin-400-normal.woff2').then(r=>r.ok).catch(()=>false)")
    check(await pg.text_content("h1") == "Luminița adoarme" and font_ok, "fără internet, aplicația și fonturile se deschid din cache")
    await pg.tap("#go"); await pg.wait_for_timeout(2400)
    check(await pg.evaluate("window.__jl.phase") != "idle", "fără internet, jocul pornește")
    await ctx.set_offline(False)
    check(not pg.errs, f"fără erori în consolă în modul aplicație ({pg.errs[:3]})")
    await ctx.close()

async def part_8_limbi(b, dev):
    # 11. Cele 8 limbi: linkul /xx/ duce în joc, în limba lui; nimic nu iese din telefonul îngust; povestea e în limba aleasă
    names = {c: json.loads((ROOT / f"{'manifest' if c == 'ro' else 'manifest.' + c}.webmanifest").read_text(encoding="utf-8"))["name"] for c in LANGS}
    small = {**dev, "viewport": {"width": 320, "height": 640}}
    for code, tag in LANGS.items():
        beta = code not in ("ro", "en")
        ctx, pg = await new_page(b, small, block_mic=True, lang="en-US")
        await pg.goto(f"http://localhost:{PORT}/{code}/")
        await pg.wait_for_function(f"document.documentElement.lang==='{tag}' && window.__jl", timeout=8000)
        await pg.wait_for_function(f"localStorage.getItem('jl-lang')==='{code}'", timeout=8000)
        h1 = await pg.text_content("h1")
        man = await pg.evaluate("fetch(document.querySelector('link[rel=manifest]').href).then(r=>r.json())")
        check(h1 == names[code] == man["name"] and await pg.input_value("#langSel") == code, f"{code}: linkul /{code}/ deschide jocul în limba lui, iar aplicația instalată poartă același nume ({h1} / {man['name']})")
        await pg.screenshot(path=str(ROOT / f"tests/shots/{code}_start.png"))
        await pg.click("summary")
        over = await pg.evaluate("[document.documentElement,document.getElementById('start')].map(e=>e.scrollWidth-e.clientWidth)")
        clip = await pg.evaluate("[...document.querySelectorAll('#start button')].filter(x=>x.offsetParent&&x.scrollWidth>x.clientWidth+1).map(x=>x.textContent.trim())")
        check(max(over) <= 1 and not clip, f"{code}: pe un telefon îngust (320 px) nimic nu iese din ecran ({over}, {clip})")
        check(await pg.is_visible("#langNote") == beta and (not beta or (await pg.get_attribute("#langNote a", "href")) == "confidentialitate.html#contact"), f"{code}: nota „traducere nouă, scrie-ne” apare doar la limbile neverificate de vorbitori")
        await pg.screenshot(path=str(ROOT / f"tests/shots/{code}_parinti.png"), full_page=True)
        await pg.click('#storyAt button[data-v="A"]'); await pg.click("summary")
        await pg.tap("#go"); await pg.wait_for_function("window.__jl.phase==='pre'", timeout=8000)
        want = json.loads((ROOT / f"lang/{code}.json").read_text(encoding="utf-8"))["stories"]["UMa"]["t"] if beta else ""
        txt = await pg.text_content("#preT") or ""
        check(len(txt) > 40 and (not beta or txt == want), f"{code}: povestea e în limba aleasă ({txt[:40]}…)")
        await pg.screenshot(path=str(ROOT / f"tests/shots/{code}_poveste.png"))
        check(not pg.errs and not pg.ext, f"{code}: fără erori și fără cereri în afară ({pg.errs[:2]} {pg.ext[:2]})")
        await ctx.close()
    # 12. Limba telefonului, fără link: hindi; prima vizită ajunge ca limba să meargă apoi și fără internet
    ctx, pg = await new_page(b, dev, block_mic=True, lang="hi-IN")
    await pg.goto(URL)
    await pg.wait_for_function("caches.open('glimmer-lang').then(c=>c.match('lang/hi.json')).then(r=>!!r)", timeout=8000)
    check(await pg.evaluate("document.documentElement.lang") == "hi" and await pg.evaluate("localStorage.getItem('jl-lang')") is None, "telefon în hindi: jocul pornește în hindi, fără să fixeze limba")
    check(await pg.evaluate("navigator.serviceWorker.ready.then(r=>!!r.active)"), "service worker-ul e gata după prima vizită")
    await ctx.set_offline(True); await pg.reload()
    await pg.wait_for_function("window.__jl && document.documentElement.lang==='hi'", timeout=8000)
    await pg.click("summary"); await pg.click('#storyAt button[data-v="A"]'); await pg.click("summary")
    await pg.tap("#go"); await pg.wait_for_function("window.__jl.phase==='pre'", timeout=8000)
    hi = json.loads((ROOT / "lang/hi.json").read_text(encoding="utf-8"))["stories"]["UMa"]["t"]
    check(await pg.text_content("#preT") == hi, "după o singură vizită, povestea în hindi se deschide și fără internet")
    # 12b. Fără internet, un link într-o limbă nedeschisă până acum: jocul pornește întreg, nu o pagină fără fișiere
    await pg.goto(f"http://localhost:{PORT}/es/"); await pg.wait_for_function("window.__jl", timeout=8000)
    font_ok = await pg.evaluate("fetch('fonts/nunito-latin-400-normal.woff2').then(r=>r.ok).catch(()=>false)")
    check(pg.url == f"http://localhost:{PORT}/?lang=es" and font_ok and await pg.is_visible("#go"), f"fără internet, linkul /es/ nedeschis până acum duce în jocul salvat ({pg.url})")
    await pg.goto(URL); await pg.wait_for_function("window.__jl && document.documentElement.lang==='hi'", timeout=8000)
    await pg.click("summary"); await pg.click('#storyAt button[data-v="A"]'); await pg.click("summary")
    await pg.tap("#go"); await pg.wait_for_function("window.__jl.phase==='pre'", timeout=8000)
    # 13. Fără internet, o limbă nedescărcată: rămâne limba de acum, cu mesaj clar
    await pg.click("#preBack"); await pg.select_option("#langSel", "fr")
    await pg.wait_for_function("!document.getElementById('shareMsg').hidden", timeout=8000)
    check(await pg.input_value("#langSel") == "hi" and "इंटरनेट" in (await pg.text_content("#shareMsg") or ""), "limbă nedescărcată, fără internet: rămâne hindi și spune de ce")
    await ctx.close()
    # 14. Găzduirea răspunde 200 cu pagina în loc de pachet: nu se salvează și jocul trece în engleză
    ctx, pg = await new_page(b, dev, block_mic=True, lang="es-ES")
    await pg.route("**/lang/es.json", lambda r: r.fulfill(status=200, content_type="text/html", body="<!DOCTYPE html><title>x</title>"))
    await pg.goto(URL); await pg.wait_for_function("document.documentElement.lang==='en'", timeout=8000)
    check(await pg.evaluate("caches.open('glimmer-lang').then(c=>c.match('lang/es.json')).then(r=>!r)") and await pg.is_visible("#go") and not pg.errs, f"pachet înlocuit cu o pagină: nu se salvează, jocul merge în engleză ({pg.errs[:2]})")
    await ctx.close()
    # 15. Limba aleasă de familie e mai tare decât limba telefonului; două alegeri rapide: rămâne ultima
    ctx, pg = await new_page(b, dev, block_mic=True, lang="de-DE")
    gate, zh_done = asyncio.Event(), asyncio.Event()
    async def held(route):
        await gate.wait(); await route.continue_(); zh_done.set()
    await pg.route("**/lang/zh.json", held)
    await pg.goto(URL); await pg.wait_for_function("document.documentElement.lang==='de'", timeout=8000)
    await pg.select_option("#langSel", "zh"); await pg.select_option("#langSel", "pt")
    await pg.wait_for_function("document.documentElement.lang==='pt-BR'", timeout=8000)
    gate.set(); await asyncio.wait_for(zh_done.wait(), 8)
    await pg.wait_for_function("caches.open('glimmer-lang').then(c=>c.match('lang/zh.json')).then(r=>!!r)", timeout=8000)
    check(await pg.evaluate("document.documentElement.lang") == "pt-BR" and await pg.input_value("#langSel") == "pt", "două alegeri rapide: rămâne ultima, chiar dacă prima se descarcă mai târziu")
    await pg.reload(); await pg.wait_for_function("document.documentElement.lang==='pt-BR'", timeout=8000)
    check(await pg.input_value("#langSel") == "pt", "limba aleasă rămâne și la deschiderea următoare")
    await ctx.close()

async def part_9_presentation(b, dev):
    # 16. #go above the fold on mobile viewports + despre.html / about.html load cleanly with zero external requests
    for code in ("ro", "en"):
        for w, h in ((375, 667), (360, 640), (412, 915)):
            vp = {**dev, "viewport": {"width": w, "height": h}}
            ctx, pg = await new_page(b, vp, block_mic=True, lang="ro-RO" if code == "ro" else "en-US")
            await pg.goto(f"http://localhost:{PORT}/{code}/")
            await pg.wait_for_function("window.__jl", timeout=8000)
            await pg.wait_for_timeout(400)
            box = await pg.locator("#go").bounding_box()
            sbox = await pg.locator("#start").bounding_box()
            check(bool(box) and box["y"] >= 0 and box["y"] + box["height"] <= h - 8, f"{code} {w}x{h}: butonul #go e complet deasupra pliului ({box})")
            check(bool(sbox) and sbox["y"] >= h * 0.25, f"{code} {w}x{h}: cerul de sus e vizibil peste panoul #start (top={sbox['y'] if sbox else -1:.0f}, h={h})")
            await ctx.close()
    # With FB in-app banner visible on 375x667
    fb_vp = {**dev, "viewport": {"width": 375, "height": 667}}
    ctx, pg = await new_page(b, fb_vp, block_mic=True, ua=dev["user_agent"] + " [FB_IAB/FB4A;FBAV/450.0.0.0;]")
    await pg.goto(f"http://localhost:{PORT}/ro/?fbclid=xyz")
    await pg.wait_for_function("window.__jl", timeout=8000)
    await pg.wait_for_timeout(400)
    box = await pg.locator("#go").bounding_box()
    check(await pg.is_visible("#inApp") and bool(box) and box["y"] + box["height"] <= 667 - 8, f"ro 375x667 (FB IAB): #go rămâne deasupra pliului chiar și cu bannerul in-app ({box})")
    await ctx.close()
    # Showcase pages despre.html and about.html
    for fn, expected_h1 in (("despre.html", "Aplicația de seară care se stinge singură."), ("about.html", "The bedtime app that turns itself off.")):
        ctx, pg = await new_page(b, dev, block_mic=True)
        resp = await pg.goto(f"http://localhost:{PORT}/{fn}")
        await pg.wait_for_timeout(400)
        h1 = (await pg.text_content("h1") or "").strip()
        broken_imgs = await pg.evaluate("[...document.querySelectorAll('img')].filter(i=>!i.complete||i.naturalWidth===0).map(i=>i.src)")
        check(resp and resp.status == 200 and h1 == expected_h1, f"{fn}: HTTP 200 și H1 corect ({h1})")
        check(not broken_imgs and not pg.errs and not pg.ext, f"{fn}: toate imaginile se încarcă, fără erori/cereri externe ({broken_imgs} {pg.errs[:2]} {pg.ext[:2]})")
        await ctx.close()

PARTS = {name[5:]: fn for name, fn in sorted(globals().items()) if name.startswith("part_")}

async def run_part(noise):
    async with async_playwright() as p:
        launch_opts = {"args": ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", f"--use-file-for-fake-audio-capture={noise}"]}
        if CHROME:
            launch_opts["executable_path"] = CHROME
        b = await p.chromium.launch(**launch_opts)
        try:
            await PARTS[PART](b, p.devices["Pixel 7"])
        finally:
            await b.close()

def run_all():
    """Fiecare parte rulează în alt proces; raportul iese mereu în ordinea părților, nu a terminării."""
    def one(name):
        with tempfile.TemporaryDirectory(prefix="jl_e2e_", ignore_cleanup_errors=True) as tmp:
            r = subprocess.run([sys.executable, __file__], env={**os.environ, "JL_PART": name, "JL_TMP": tmp, "PYTHONIOENCODING": "utf-8"},
                               capture_output=True, encoding="utf-8", errors="replace")
        return name, r
    ok = bad = 0
    with ThreadPoolExecutor(JOBS) as pool:
        results = list(pool.map(one, PARTS))
    for name, r in results:
        m = re.search(r"(\d+) trecute, (\d+) picate", r.stdout)
        print(f"== {name}\n{r.stdout.strip()}" + (f"\n{r.stderr.strip()[-1500:]}" if r.returncode and not m else ""))
        ok += int(m[1]) if m else 0
        bad += int(m[2]) if m else 1  # partea a căzut înainte de raport
    print(f"\nTOTAL {ok} trecute, {bad} picate, {len(PARTS)} părți")
    return 1 if bad or any(r.returncode for _, r in results) else 0

if not PART:
    (ROOT / "tests/shots").mkdir(parents=True, exist_ok=True)
    sys.exit(run_all())

(ROOT / "tests/shots").mkdir(parents=True, exist_ok=True)
srv = subprocess.Popen([sys.executable, "-m", "http.server", str(PORT), "-d", str(ROOT)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
try:
    for _ in range(50):
        if srv.poll() is not None:
            sys.exit(f"http.server s-a oprit prematur pe portul {PORT}")
        try:
            with socket.create_connection(("localhost", PORT), 0.2):
                break
        except OSError:
            time.sleep(0.2)
    else:
        sys.exit(f"http.server nu a răspuns pe portul {PORT}")
    asyncio.run(run_part(_noise_wav()))
finally:
    srv.terminate()
    try:
        srv.wait(timeout=5)
    except subprocess.TimeoutExpired:
        srv.kill()
        srv.wait(timeout=5)
print("\n".join(notes + fails))
print(f"{len(notes)} trecute, {len(fails)} picate")
sys.exit(1 if fails else 0)
