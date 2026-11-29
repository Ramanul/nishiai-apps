"""Test E2E pentru Jocul liniștii (Playwright + Chrome, telefon Android emulat).
Rulare: python3 tests/test_e2e.py   (din folderul jocul-linistii; construiește întâi cu src/build.py)"""
import asyncio, os, subprocess, sys, time, pathlib
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
PORT = 8790
URL = f"http://localhost:{PORT}/index.html"
CHROME = os.environ.get("CHROME", "/usr/bin/google-chrome")
CODE = os.environ.get("JL_CODE", "")  # codul real nu stă în repo (e public); fără el, testele de deblocare se sar
skips = []
fails, notes = [], []
def check(cond, msg):
    (notes if cond else fails).append(("OK  " if cond else "FAIL") + " " + msg)

SALE_OPEN = "2026-12-03T10:00:00+02:00"  # după deschiderea vânzării; testele de flux complet rulează aici

async def new_page(b, dev, mic=False, block_mic=False, lang="ro-RO", now=SALE_OPEN):
    ctx = await b.new_context(**dev, locale=lang, permissions=["microphone"] if mic else [])
    if now:  # mută ceasul paginii, păstrând curgerea timpului
        await ctx.add_init_script(f"{{const o=Date.parse('{now}')-Date.now(),n=Date.now.bind(Date);Date.now=()=>n()+o;}}")
    if block_mic:
        await ctx.add_init_script("navigator.mediaDevices.getUserMedia=()=>Promise.reject(new Error('blocked'))")
    pg = await ctx.new_page()
    pg.errs, pg.ext = [], []
    pg.on("pageerror", lambda e: pg.errs.append(str(e)))
    pg.on("console", lambda m: m.type == "error" and pg.errs.append(m.text))
    pg.on("request", lambda r: (not r.url.startswith(f"http://localhost:{PORT}") and not r.url.startswith("data:")) and pg.ext.append(r.url))
    return ctx, pg

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"])
        dev = p.devices["Pixel 7"]
        # 1. Start în română, Ursa Mare gratuită, nicio cerere externă
        ctx, pg = await new_page(b, dev, block_mic=True)
        await pg.goto(URL); await pg.wait_for_timeout(1200)
        check(await pg.text_content("h1") == "Jocul liniștii", "titlu în română")
        check("Ursa Mare" in await pg.text_content("#cName"), "prima constelație e Ursa Mare")
        check(await pg.is_visible("#go") and not await pg.is_visible("#buy"), "Ursa Mare se poate juca gratuit")
        await pg.screenshot(path=str(ROOT / "tests/shots/ro_start.png"))
        # 2. Constelație blocată -> panou de cumpărare, fără link de plată încă
        await pg.click("#prevC")  # Ursa Mare -> Peștii (blocată)
        check(await pg.is_visible("#buy") and not await pg.is_visible("#go"), "constelația blocată arată pachetul complet")
        href = await pg.get_attribute("#buyBtn", "href") or ""
        check(href.startswith("https://buy.stripe.com/") and "3,99" in await pg.text_content("#buyBtn"), f"butonul de plată duce la Stripe ({href})")
        await pg.click("#nextC")
        # 3. Joc complet în modul deget
        await pg.tap("#go"); await pg.wait_for_timeout(2400)
        s = await pg.evaluate("({...window.__jl})")
        check(s["useTouch"] and not s["useMove"] and not s["useSound"], "fără senzori -> mod deget")
        await pg.evaluate("window.__jl.dur=5")
        await pg.mouse.move(195, 420); await pg.mouse.down(); await pg.wait_for_timeout(2000)
        p1 = await pg.evaluate("window.__jl.p")
        for i in range(8):
            await pg.mouse.move(195 + (i % 2) * 40, 420); await pg.wait_for_timeout(50)
        await pg.wait_for_timeout(300)
        p2 = await pg.evaluate("window.__jl.p")
        check(p1 > 0.2 and p2 < p1, f"progresul crește nemișcat ({p1:.2f}) și scade la mișcare ({p2:.2f})")
        await pg.wait_for_timeout(5500); await pg.mouse.up(); await pg.wait_for_timeout(3200)
        check(await pg.evaluate("window.__jl.phase") == "done", "jocul ajunge la final")
        story = await pg.text_content("#stT")
        check(await pg.is_visible("#end") and "Calisto" in story, "apare povestea Ursei Mari în română")
        await pg.screenshot(path=str(ROOT / "tests/shots/ro_end.png"))
        # 4. Comutare în engleză
        await pg.click("#again"); await pg.click("#lang")
        check(await pg.text_content("h1") == "The Quiet Game", "comutare în engleză")
        check("Orion" in await pg.text_content("#cName"), "după Ursa Mare urmează Orion (singura altă gratuită)")
        # 5. Cod greșit / corect
        await pg.click("summary"); await pg.fill("#codeIn", "gresit"); await pg.click("#codeF button"); await pg.wait_for_timeout(200)
        check("not correct" in await pg.text_content("#codeMsg"), "codul greșit e refuzat")
        lost = await pg.text_content("#lost") or ""
        check(await pg.is_visible("#lost") and "andifreelancer2@gmail.com" in lost and await pg.get_attribute("#lost a", "href") == "mailto:andifreelancer2@gmail.com?subject=Jocul%20linistii", "blocat: apare contactul pentru cod pierdut")
        if CODE:
            await pg.fill("#codeIn", CODE.lower()); await pg.click("#codeF button"); await pg.wait_for_timeout(300)
            check(await pg.evaluate("window.__jl.unlocked"), "codul corect deblochează")
            check(not await pg.is_visible("#lost") and CODE.upper() in await pg.text_content("#unlockState"), "deblocat: contactul dispare, codul rămâne vizibil")
            await pg.click("#prevC"); await pg.click("#prevC")
            check(await pg.is_visible("#go"), "după deblocare și constelațiile plătite se pot juca")
            await pg.screenshot(path=str(ROOT / "tests/shots/en_unlocked.png"))
        else:
            skips.append("SKIP codul corect (setează JL_CODE)")
        check(not pg.ext, f"nicio cerere către alte site-uri ({pg.ext[:3]})")
        check(not pg.errs, f"fără erori în consolă ({pg.errs[:3]})")
        await ctx.close()
        # 6. Deblocare din link de după plată (#cod-...)
        ctx, pg = await new_page(b, dev, block_mic=True, lang="en-US")
        await pg.goto(URL + "#cod-" + (CODE or "X")); await pg.wait_for_timeout(1200)
        if CODE:
            check(await pg.evaluate("window.__jl.unlocked"), "linkul #cod-... deblochează automat")
            check("#cod" not in pg.url, "codul e scos din bara de adrese")
        else:
            skips.append("SKIP linkul #cod-... (setează JL_CODE)")
        check(await pg.text_content("h1") == "The Quiet Game", "browser în engleză -> joc în engleză")
        await ctx.close()
        # 7. Senzori: mișcare + microfon (fals)
        ctx, pg = await new_page(b, dev, mic=True)
        await pg.goto(URL); await pg.wait_for_timeout(800)
        await pg.evaluate("window.__sh=0;setInterval(()=>{const n=window.__sh?3:0.03;dispatchEvent(new DeviceMotionEvent('devicemotion',{accelerationIncludingGravity:{x:(Math.random()-.5)*n,y:9.8+(Math.random()-.5)*n,z:(Math.random()-.5)*n}}))},16)")
        await pg.tap("#go"); await pg.wait_for_timeout(2600)
        s = await pg.evaluate("({...window.__jl})")
        check(s["useMove"] and s["useSound"] and not s["useTouch"], "cu senzori -> mișcare + sunet")
        await pg.evaluate("window.__sh=1"); await pg.wait_for_timeout(500)
        check(not await pg.evaluate("window.__jl.still"), "scuturarea e detectată")
        await pg.evaluate("window.__sh=0"); await pg.wait_for_timeout(900)
        check(await pg.evaluate("window.__jl.still"), "revine la nemișcat")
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
        # 9. Paginile legale se deschid
        ctx, pg = await new_page(b, dev)
        for page in ("confidentialitate.html", "termeni.html"):
            r = await pg.goto(f"http://localhost:{PORT}/{page}")
            check(r.ok and "andifreelancer2@gmail.com" in await pg.content(), f"{page} se deschide și are contact")
        check(not pg.ext, "paginile legale nu încarcă nimic din exterior")
        await ctx.close()
        # 9b. Înainte de deschiderea vânzării (2 decembrie): fără buton de plată, cu data
        ctx, pg = await new_page(b, dev, now="2026-11-30T12:00:00+02:00")
        await pg.goto(URL); await pg.wait_for_timeout(600)
        await pg.click("#prevC")
        lm = await pg.text_content("#lockMsg")
        check(await pg.is_visible("#lockMsg") and "miercuri, 2 decembrie" in lm and not await pg.is_visible("#buyBtn"), "înainte de 2 decembrie: constelația blocată arată data, fără buton de plată")
        check("de miercuri, 2 decembrie" in await pg.text_content(".pnote") and "Ursa Mare și Orion" in await pg.text_content(".pnote"), "înainte de 2 decembrie: nota pentru părinți anunță data")
        check(not pg.errs, f"fără erori înainte de deschiderea vânzării ({pg.errs[:3]})")
        await ctx.close()
        # 10. Aplicație instalabilă (PWA): manifest, iconițe, buton, offline
        ctx, pg = await new_page(b, dev)
        await pg.goto(URL); await pg.wait_for_timeout(500)
        man = await pg.evaluate("fetch(document.querySelector('link[rel=manifest]').href).then(r=>r.json())")
        og = await pg.get_attribute('meta[property="og:image"]', "content")
        check(og == "https://ramanul.github.io/nishiai-apps/og.png" and (ROOT / "og.png").exists() and await pg.title() == "Jocul liniștii – joc de culcare pentru copii", "titlu și imagine de distribuire setate")
        pn = await pg.text_content(".pnote")
        check(await pg.is_visible(".pnote") and "3,99 €" in pn and "fără abonament" in pn, "nota pentru părinți arată prețul și plata unică")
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
        check(await pg.text_content("h1") == "Jocul liniștii" and font_ok, "fără internet, jocul și fonturile se deschid din cache")
        await pg.tap("#go"); await pg.wait_for_timeout(2400)
        check(await pg.evaluate("window.__jl.phase") != "idle", "fără internet, jocul pornește")
        await ctx.set_offline(False)
        check(not pg.errs, f"fără erori în consolă în modul aplicație ({pg.errs[:3]})")
        await ctx.close()
        await b.close()

(ROOT / "tests/shots").mkdir(parents=True, exist_ok=True)
srv = subprocess.Popen([sys.executable, "-m", "http.server", str(PORT), "-d", str(ROOT)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
try:
    asyncio.run(main())
finally:
    srv.terminate()
print("\n".join(notes + skips + fails))
print(f"\n{len(notes)} trecute, {len(skips)} sărite, {len(fails)} picate")
sys.exit(1 if fails else 0)
