"""Construiește index.html, lang/*.json, <limbă>/index.html, despre.html, about.html, manifest.*.webmanifest, sitemap.xml, robots.txt și sw.js din surse (fără dependențe)."""
import hashlib, html, json, pathlib, re, sys

sys.stdout.reconfigure(encoding="utf-8")  # a Windows console set to cp1252 cannot print "ț" and stopped the build half way

SITE = "https://luminita.publimag.ro/"
EXTRA_LANGS = ("es", "pt", "zh", "hi", "fr", "de")
TEMPLATE_KEYS = {"fbH", "endTxt", "endTxtA", "nights", "cons", "consA"}
FORBIDDEN_TERMS = ("stripe", "ko-fi", "kofi", "patreon", "paypal", "link.com")
BUILD_FORBIDDEN_RE = re.compile(
    r"VideoGame|GameApplication|3[.,]99|buy\.stripe|pages\.dev|aplicatieul|un aplicatie",
    re.IGNORECASE,
)

here = pathlib.Path(__file__).parent
cons = json.loads((here / "constellations.json").read_text(encoding="utf-8"))
cons += json.loads((here / "animals.json").read_text(encoding="utf-8"))  # animalele care dorm, după constelații
stories = json.loads((here / "stories.json").read_text(encoding="utf-8"))
ids = [c["id"] for c in cons]

missing = [cid for cid in ids if cid not in stories or not all(stories[cid][l]["t"] and stories[cid][l]["f"] for l in ("ro", "en"))]
if missing:
    sys.exit(f"Lipsesc povești RO/EN pentru: {missing}")

dump = lambda o: json.dumps(o, ensure_ascii=False, separators=(",", ":"))

# Încarcă, validează și generează pachetele runtime lang/<code>.json pentru cele 6 limbi suplimentare.
lang_out_dir = here.parent / "lang"
lang_out_dir.mkdir(exist_ok=True)
ui_extra = {}
canon_ui_keys = None
generated_lang_bytes = []

for code in EXTRA_LANGS:
    pack_path = here / "lang" / f"{code}.json"
    if not pack_path.exists():
        sys.exit(f"Lipsește fișierul de limbă: {pack_path}")
    raw = json.loads(pack_path.read_text(encoding="utf-8"))
    meta = raw.get("meta") or {}
    ui = raw.get("ui") or {}
    names = raw.get("names") or {}
    st = raw.get("stories") or {}

    if meta.get("code") != code or not meta.get("htmlLang") or not meta.get("label"):
        sys.exit(f"meta invalid în {code}.json")
    if canon_ui_keys is None:
        canon_ui_keys = set(ui.keys())
    if set(ui.keys()) != canon_ui_keys:
        diff_missing = sorted(canon_ui_keys - set(ui.keys()))
        diff_extra = sorted(set(ui.keys()) - canon_ui_keys)
        sys.exit(f"Chei UI nealiniate în {code}.json: lipsă={diff_missing}, extra={diff_extra}")
    empty_ui = [k for k, v in ui.items() if not isinstance(v, str) or not v.strip()]
    if empty_ui:
        sys.exit(f"Valori UI goale în {code}.json: {empty_ui}")
    bad_tpl = [k for k in TEMPLATE_KEYS if "{n}" not in ui.get(k, "")]
    if bad_tpl:
        sys.exit(f"Placeholder {{n}} lipsă în {code}.json: {bad_tpl}")

    bad_names = [cid for cid in ids if not isinstance(names.get(cid), str) or not names[cid].strip()]
    if bad_names:
        sys.exit(f"Nume lipsă în {code}.json: {bad_names}")
    bad_stories = [
        cid for cid in ids
        if cid not in st or not isinstance(st[cid].get("t"), str) or not st[cid]["t"].strip()
        or not isinstance(st[cid].get("f"), str) or not st[cid]["f"].strip()
    ]
    if bad_stories:
        sys.exit(f"Povești lipsă în {code}.json: {bad_stories}")

    blob_lower = json.dumps(raw, ensure_ascii=False).lower()
    hits = [w for w in FORBIDDEN_TERMS if w in blob_lower]
    if hits:
        sys.exit(f"Termeni interziși de plată în {code}.json: {hits}")

    runtime_pack = dump({"names": {cid: names[cid] for cid in ids}, "stories": {cid: st[cid] for cid in ids}})
    out_file = lang_out_dir / f"{code}.json"
    out_file.write_text(runtime_pack, encoding="utf-8")
    generated_lang_bytes.append(f"{code}:{runtime_pack}".encode("utf-8"))
    ui_extra[code] = {"meta": meta, "ui": ui}

src = (here / "index.src.html").read_text(encoding="utf-8")
out = (
    src.replace("__CONS__", dump(cons))
    .replace("__STORIES__", dump(stories))
    .replace("__UI_EXTRA__", dump(ui_extra))
)
assert "__CONS__" not in out and "__STORIES__" not in out and "__UI_EXTRA__" not in out
ROOT_STATS = (
    f"index.html: {len(out)} bytes, {sum(1 for c in cons if not c.get('a'))} constelații, "
    f"{sum(1 for c in cons if c.get('a'))} animale, {2 + len(EXTRA_LANGS)} limbi"
)

landing = json.loads((here / "landing.json").read_text(encoding="utf-8"))
if tuple(landing) != ("ro", "en") + EXTRA_LANGS or any(not str(v).strip() for d in landing.values() for v in d.values()):
    sys.exit("landing.json: limbi sau texte lipsă")
esc = lambda v: html.escape(v, quote=True)
tag_of = lambda code: ui_extra[code]["meta"]["htmlLang"] if code in ui_extra else code
ALTERNATES = "".join(f'<link rel="alternate" hreflang="{k}" href="{SITE}{k}/">\n' for k in landing) + f'<link rel="alternate" hreflang="x-default" href="{SITE}">\n'

# Bright OG images generated from the real app start screen (make_og_bright.py)
# Versioned URLs for anti-cache: og-ro-v2.png?v=YYYYMMDD
import datetime as _dt
_OG_VER = _dt.date.today().strftime("%Y%m%d")
_OG_RO = f"og-ro-v2.png?v={_OG_VER}"
_OG_EN = f"og-en-v2.png?v={_OG_VER}"

OG_MAP = {
    "ro": (_OG_RO, "Luminița — constelația Orion și seară luminată în aplicație"),
    "en": (_OG_EN, "Glimmer — Orion constellation and luminous bedtime screen"),
}
OG_DEFAULT = (_OG_RO, "Luminița / Glimmer — luminous bedtime screen with Orion")

NOSCRIPT_EXTRA = {
    "ro": (
        "1–3 minute de liniște cu un părinte, o constelație adevărată din 24 și o poveste scurtă, apoi ecranul devine negru pur fără buton de «încă o dată». "
        "Gratuită, fără reclame, fără cont și fără înregistrare audio; microfonul măsoară doar volumul pe telefon. "
        "Nu adoarme copii și nu face promisiuni medicale.",
        "despre.html",
        "Despre Luminița și arhitectura de confidențialitate",
    ),
    "en": (
        "1–3 quiet minutes with a parent, one of 24 real constellations and a short story, then the screen fades to pure black with no play-again button. "
        "Free, no ads, no account and no audio recording; microphone loudness stays on the device. "
        "It does not put children to sleep and makes no medical claims.",
        "about.html",
        "About Glimmer and privacy architecture",
    ),
}


def structured(url, code=None):
    """schema.org description for search engines: facts only, the same ones the page shows."""
    d = landing[code or "en"]
    og_file, _ = OG_MAP.get(code, OG_DEFAULT)
    data = {
        "@context": "https://schema.org",
        "@type": "WebApplication",
        "name": d["name"],
        "alternateName": d["short"],
        "description": d["desc"],
        "url": url,
        "image": SITE + og_file,
        "inLanguage": tag_of(code) if code else [tag_of(k) for k in landing],
        "applicationCategory": "LifestyleApplication",
        "operatingSystem": "Any",
        "isAccessibleForFree": True,
        "offers": {"@type": "Offer", "price": "0", "priceCurrency": "EUR"},
        "audience": {"@type": "PeopleAudience", "suggestedMinAge": 3, "suggestedMaxAge": 8},
        "license": "https://opensource.org/licenses/MIT",
    }
    return '<script type="application/ld+json">' + dump(data).replace("<", "\\u003c") + "</script>\n"


def static_text(code):
    extra, about_href, about_lbl = NOSCRIPT_EXTRA["ro" if code == "ro" else "en"]
    links = " · ".join(f'<a href="{k}/" hreflang="{k}" lang="{tag_of(k)}">{esc(v["short"])}</a>' for k, v in landing.items())
    return (
        f'<noscript><p>{esc(landing[code]["desc"])}</p>'
        f'<p>{esc(extra)}</p>'
        f'<p><a href="{about_href}">{esc(about_lbl)}</a> · {links}</p></noscript>'
    )


assert out.count("<!--SEO-->\n") == 1 and out.count("<!--NOSCRIPT-->") == 1
root = out.replace("<!--SEO-->\n", ALTERNATES + structured(SITE)).replace("<!--NOSCRIPT-->", static_text("en"))
(here.parent / "index.html").write_text(root, encoding="utf-8")
print(ROOT_STATS)
HEAD_START, HEAD_END = "<!--SEO-->\n<title>", '<meta name="twitter:card"'
base_manifest = json.loads((here.parent / "manifest.webmanifest").read_text(encoding="utf-8"))
built_html_files = [here.parent / "index.html"]

for code, d in landing.items():
    tag = tag_of(code)
    e = {k: esc(v) for k, v in d.items()}
    og_file, og_alt = OG_MAP.get(code, OG_DEFAULT)
    head = f"""{ALTERNATES}{structured(f"{SITE}{code}/", code)}<title>{e['title']}</title>
<meta name="description" content="{e['desc']}">
<link rel="canonical" href="{SITE}{code}/">
<meta property="og:type" content="website">
<meta property="og:url" content="{SITE}{code}/">
<meta property="og:title" content="{e['title']}">
<meta property="og:description" content="{e['desc']}">
<meta property="og:image" content="{SITE}{og_file}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="{esc(og_alt)}">
<meta property="og:locale" content="{d['locale']}">
<script>window.__jlPage={dump({"lang": code, "title": d["title"]}).replace("<", chr(92) + "u003c")}</script>
"""
    before, rest = out.split(HEAD_START)
    page = before + head + rest[rest.index(HEAD_END):]
    for old, new in (
        ('<html lang="ro">', f'<html lang="{tag}">'),
        ('<meta charset="utf-8">', '<meta charset="utf-8">\n<base href="../">'),
        ('id="mf" href="manifest.webmanifest"', 'id="mf" href="manifest.webmanifest"' if code == "ro" else f'id="mf" href="manifest.{code}.webmanifest"'),
        ('name="apple-mobile-web-app-title" content="Luminița · Glimmer"', f'name="apple-mobile-web-app-title" content="{e["short"]}"'),
        ("<!--NOSCRIPT-->", static_text(code)),
    ):
        assert page.count(old) == 1, f"{code}: {old}"
        page = page.replace(old, new)
    (here.parent / code).mkdir(exist_ok=True)
    out_page = here.parent / code / "index.html"
    out_page.write_text(page, encoding="utf-8")
    built_html_files.append(out_page)
    if code != "ro":  # româna rămâne în manifest.webmanifest, cel al aplicațiilor deja instalate
        man = {**base_manifest, "name": d["name"], "short_name": d["short"], "description": d["desc"], "lang": tag}
        (here.parent / f"manifest.{code}.webmanifest").write_text(json.dumps(man, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(f"{len(landing)} pagini de limbă, {len(landing) - 1} manifeste")

# Static daytime showcase pages (despre.html RO & about.html EN) — zero trackers, zero external requests
despre_tpl = (here / "despre.src.html").read_text(encoding="utf-8")

RO_BODY = """
  <nav class="top">
    <a class="brand" href="ro/">Luminița</a>
    <div class="links">
      <a href="#demo">Demo</a>
      <a href="#etape">Cum funcționează</a>
      <a href="#privacy">Confidențialitate</a>
      <a href="#surse">Cercetare</a>
      <a href="#scrie">Scrie-ne</a>
      <a href="about.html">English</a>
    </div>
  </nav>
  <header class="hero">
    <h1>Aplicația de seară care se stinge singură.</h1>
    <p class="lead">1–3 minute de liniște împreună cu copilul (3–8 ani), o constelație adevărată și o poveste scurtă de citit cu voce tare — apoi ecranul devine negru pur (#000), fără buton de «încă o dată».</p>
    <div class="cta-row">
      <a class="btn btn-primary" href="ro/">Deschide Luminița</a>
      <a class="btn btn-secondary" href="#privacy">Cum verifici confidențialitatea</a>
      <button type="button" class="btn btn-secondary" data-share data-share-title="Luminița — aplicația de seară care se stinge singură" data-share-text="Aplicație web gratuită de seară pentru copii (3–8 ani): 1–3 minute de liniște, o constelație reală și o poveste scurtă, apoi ecran negru pur #000 fără «încă o dată». Fără reclame sau cont:" data-share-url="https://luminita.publimag.ro/despre" data-copied="Link copiat — îl poți lipi direct pe WhatsApp." data-copy-fail="Copiază adresa: https://luminita.publimag.ro/despre">Trimite unui părinte</button>
    </div>
    <p class="share-status" role="status" aria-live="polite" hidden></p>
    <div class="pills">
      <span class="pill">100% gratuită</span>
      <span class="pill">0 reclame · 0 conturi</span>
      <span class="pill">Negru pur #000 + chihlimbar</span>
      <span class="pill">Funcționează offline</span>
      <span class="pill">Licență MIT</span>
    </div>
    <div class="hero-art"><img src="../{_OG_RO}" width="1200" height="630" alt="Luminița — constelația Orion și ecran luminos de seară"></div>
  </header>

  <section id="demo">
    <h2>Vezi aplicația în ritm real (76 s)</h2>
    <figure class="demo-wrap">
      <video class="demo-video" controls playsinline preload="metadata" width="1280" height="720" poster="media/demo-orion-ro-poster.jpg" aria-label="Demo video Luminița cu constelația Orion la ritm real">
        <source src="media/luminita-orion-lateral-ro.mp4" type="video/mp4">
        Browserul tău nu poate reda clipul video. <a href="media/luminita-orion-lateral-ro.mp4">Descarcă demo-ul MP4 (1,3 MB)</a>.
      </video>
      <figcaption class="demo-cap">3 momente calme din Orion cu desenul stelelor la viteza reală (1–3 minute, 10,3 px/s): început, pauză blândă la zgomot, povestea «Noapte bună» și stingerea pe negru pur #000. Fără sunet, fără reclame.</figcaption>
    </figure>
  </section>

  <section id="etape">
    <h2>Cum arată o seară de 1–3 minute (4 etape)</h2>
    <div class="grid">
      <article class="card">
        <span class="step-num">1</span>
        <h3>3 respirații lente (3s / 4s)</h3>
        <p>Opțional, la început: „miroase floarea” (3 s inspir) și „suflă lumânarea” (4 s expir), ritm potrivit preșcolarilor, cu sunet sintetic opțional de valuri care se stinge înainte de microfon. Se poate sări.</p>
      </article>
      <article class="card">
        <span class="step-num">2</span>
        <h3>Liniște fără eșec și fără frică</h3>
        <p>După „Începe”, totul trece în negru pur (#000) și chihlimbar cald (canalul albastru ~2/255 în testele automate). Luminița coboară doar cât e liniște și telefonul stă nemișcat; la zgomot doar așteaptă. Fără senzori, merge cu degetul.</p>
      </article>
      <article class="card">
        <span class="step-num">3</span>
        <h3>24 de constelații reale + poveste</h3>
        <p>Pe drum se aprind stelele unor constelații astronomice reale (date proiectate din <code>d3-celestial</code>, BSD-3-Clause) sau 8 animale somnoroase. Părintele alege dacă citește povestea și „Știai că?” înainte sau la final.</p>
      </article>
      <article class="card">
        <span class="step-num">4</span>
        <h3>Regula serii: ecran negru pur</h3>
        <p>Copilul atinge fereastra ca să spună „Noapte bună”. Întreaga scenă se stinge treptat până la negru pur (#000, luminozitate maximă 0 în teste). Nu există buton «încă o dată», puncte, insigne sau notificări. Dublă atingere readuce meniul pentru părinte.</p>
      </article>
    </div>
    <div class="shots">
      <figure><img src="media/preview-ro-start.png" alt="Ecranul de start Luminița pe mobil cu cerul înstelat și butonul Începe vizibil fără scroll"><figcaption>1. Start pe mobil: cerul vizibil și butonul „Începe” direct deasupra pliului.</figcaption></figure>
      <figure><img src="media/preview-ro-poveste.png" alt="Povestea Orion în nuanțe calde de chihlimbar pe fundal întunecat"><figcaption>2. Poveste scurtă în lumină caldă, aleasă de părinte.</figcaption></figure>
      <figure><img src="media/preview-ro-end.png" alt="Finalul serii: Orion aprinsă în chihlimbar și butonul Noapte bună"><figcaption>3. Final cald cu fereastra deschisă pentru „Noapte bună”.</figcaption></figure>
      <figure><div class="black-demo"><span>Negru pur #000<br>Fără „încă o dată”<br>(dublă atingere pentru părinte)</span></div><figcaption>4. După „Noapte bună”, ecranul rămâne complet negru.</figcaption></figure>
    </div>
  </section>

  <section id="onestitate">
    <h2>Ce NU face Luminița</h2>
    <div class="box">
      <p><b>Nu adoarme copii și nu este un produs medical sau dovedit clinic.</b> Dacă seara voastră este deja fără ecrane, lăsați-o așa — este varianta cea mai bună.</p>
      <p><b>„Negru pur #000” nu înseamnă „ecran oprit fizic” pe orice telefon:</b> pe ecranele OLED pixelii se sting, dar pe ecranele LCD lumina de fundal rămâne aprinsă. Reduceți luminozitatea telefonului la minim înainte de start.</p>
      <p><b>Limbi:</b> româna și engleza sunt revizuite. Celelalte 6 limbi (es, pt, zh, hi, fr, de) sunt marcate „beta” până sunt citite de vorbitori nativi.</p>
    </div>
  </section>

  <section id="privacy">
    <h2>Confidențialitate verificabilă (în 30 de secunde)</h2>
    <div class="grid">
      <div class="card">
        <h3>Ce rămâne strict pe telefon</h3>
        <ul class="clean">
          <li><b>Microfonul</b> citește doar nivelul sonor (volumul), în memoria browserului. Nu se înregistrează și nu pleacă nimic.</li>
          <li><b>Senzorul de mișcare</b> măsoară doar cât se mișcă telefonul, local.</li>
          <li><b>Fără cookie-uri, fără cont, fără reclame;</b> folosim doar statistici anonime agregate de vizitare (Cloudflare Web Analytics), fără date personale. Fonturile sunt găzduite local (OFL).</li>
        </ul>
      </div>
      <div class="card">
        <h3>Cum verifici singur</h3>
        <ul class="clean">
          <li><b>Mod avion:</b> deschide Luminița o dată, pornește Modul Avion și reîncarcă — funcționează integral offline (în modul „Cu degetul”).</li>
          <li><b>DevTools → Network:</b> apasă „Începe” și urmărește cererile — niciun pachet audio sau de mișcare nu pleacă din telefon.</li>
          <li><b>Transparență găzduire:</b> pagina de <a href="confidentialitate.html">confidențialitate</a> explică exact statisticile anonime agregate de vizitare (Cloudflare Web Analytics — pe zile și ore, fără cookie-uri și fără date personale).</li>
        </ul>
      </div>
    </div>
  </section>

  <section id="surse">
    <h2>Principii și cercetare (sursă de inspirație, nu validare clinică)</h2>
    <ul class="clean">
      <li><b>Hartstein et al. (Journal of Pineal Research, 2022):</b> preșcolarii prezintă suprimare ridicată a melatoninei chiar la lumină slabă de seară (5–40 lux) → ne-a determinat să limităm paleta la negru pur și chihlimbar cald (nu face ecranul „inofensiv”, doar cât mai întunecat).</li>
      <li><b>Radesky et al. (JAMA Network Open, 2022):</b> într-un eșantion de aplicații folosite de copii de 3–5 ani, aproximativ 4 din 5 conțineau elemente de design manipulativ („dark patterns”) → ne-a determinat să interzicem punctele, seriile zilnice, notificările și butonul «încă o dată».</li>
      <li><b>Obradović et al. (Developmental Psychobiology, 2021):</b> exercițiile scurte de respirație lentă ghidată („miroase floarea / suflă lumânarea”) la copii → au inspirat cele 3 cicluri opționale de 3 s / 4 s de la început.</li>
    </ul>
    <p style="color:var(--muted);font-size:14px;margin-top:10px">Aceste studii au ghidat constrângerile de design; Luminița în sine nu a fost testată clinic.</p>
  </section>

  <section id="educatori">
    <h2>Pentru părinți, educatori și presă</h2>
    <div class="grid">
      <div class="card">
        <h3>Salvează pentru diseară (2 pași)</h3>
        <ol class="steps-list">
          <li><b>Salvează pe ecran (PWA):</b> pe Android (Chrome) meniul ⋮ → „Instalează aplicația”; pe iPhone (Safari) Partajare → „Adaugă pe ecranul principal”. Merge și offline.</li>
          <li><b>Activează „Nu deranja”:</b> înainte să apeși „Începe”, ca o notificare WhatsApp sau SMS să nu aprindă brusc ecranul negru #000.</li>
        </ol>
      </div>
      <div class="card">
        <h3>Testare cu primele familii (P2) &amp; feedback real</h3>
        <p>Încă nu afișăm mărturii publice: testăm acum cu primele 10 familii reale (3–5 seri, fără stimulente și fără date despre copii). Vom publica aici inclusiv reacțiile neutre sau negative („la noi n-a mers”).</p>
        <p style="margin-top:10px"><a href="mailto:contact@publimag.ro?subject=Feedback%20Luminita">Trimite o impresie după 2–3 seri (e-mail direct)</a><br><span style="font-size:13px;color:var(--muted)">Fără numele copilului și fără fotografii.</span></p>
      </div>
      <div class="card">
        <h3>Fișă scurtă (pentru recenzii și școli)</h3>
        <ul class="clean">
          <li><b>Vârstă recomandată:</b> 3–8 ani, împreună cu un adult.</li>
          <li><b>Preț / licență:</b> gratuită, cod MIT, 0 reclame, 0 colectare de date despre copii.</li>
          <li><b>Contact:</b> vezi secțiunea de contact din <a href="confidentialitate.html#contact">confidențialitate.html</a>.</li>
        </ul>
      </div>
    </div>
  </section>

  <section id="scrie">
    <h2>Scrie-ne o sugestie (privat)</h2>
    <div class="card">
      <p class="fb-note"><b>Mesajul ajunge privat pe email la autor</b> — nu se publică și nu se salvează în nicio bază de date. <b>Nu scrie numele, vârsta exactă sau date medicale ale copilului.</b></p>
      <form class="fb-form" method="POST" action="https://publimag.ro/luminita/mesaj">
        <input type="hidden" name="lang" value="ro">
        <div class="fb-hp" aria-hidden="true"><label>Lasă gol <input type="text" name="hp_w9" tabindex="-1" autocomplete="off"></label></div>
        <label>Mesajul tău (3–1.000 caractere)
          <textarea name="mesaj" required minlength="3" maxlength="1000" rows="4" placeholder="Ce a mers bine, ce ar putea fi mai simplu sau o idee pentru o seară viitoare…"></textarea>
        </label>
        <label>Email pentru răspuns (opțional)
          <input type="email" name="email" maxlength="200" autocomplete="email" placeholder="doar dacă vrei un răspuns">
        </label>
        <div class="cta-row">
          <button type="submit" class="btn btn-primary">Trimite privat</button>
          <a class="btn btn-secondary" href="mailto:contact@publimag.ro?subject=Feedback%20Luminita">Sau prin email direct</a>
        </div>
      </form>
      <p class="fb-note" style="margin-top:10px">Detalii de confidențialitate: <a href="confidentialitate.html#sugestii">politica de confidențialitate</a>.</p>
    </div>
  </section>
"""

EN_BODY = """
  <nav class="top">
    <a class="brand" href="en/">Glimmer</a>
    <div class="links">
      <a href="#demo">Demo</a>
      <a href="#stages">How it works</a>
      <a href="#privacy">Privacy</a>
      <a href="#research">Research</a>
      <a href="#write">Write to us</a>
      <a href="despre.html">Română</a>
    </div>
  </nav>
  <header class="hero">
    <h1>The bedtime app that turns itself off.</h1>
    <p class="lead">1–3 quiet minutes with a parent (ages 3–8), one real constellation and a short read-aloud story — then the screen fades to pure black (#000) with no “play again” button.</p>
    <div class="cta-row">
      <a class="btn btn-primary" href="en/">Open Glimmer</a>
      <a class="btn btn-secondary" href="#privacy">Verify privacy in 30s</a>
      <button type="button" class="btn btn-secondary" data-share data-share-title="Glimmer — the bedtime app that turns itself off" data-share-text="Free bedtime web app for kids (ages 3–8): 1–3 quiet minutes, one real constellation and a short story, then pure #000 black with no play-again button. No ads or accounts:" data-share-url="https://luminita.publimag.ro/about" data-copied="Link copied — ready to paste in WhatsApp or Messages." data-copy-fail="Copy this link: https://luminita.publimag.ro/about">Share with a parent</button>
    </div>
    <p class="share-status" role="status" aria-live="polite" hidden></p>
    <div class="pills">
      <span class="pill">100% free</span>
      <span class="pill">0 ads · 0 accounts</span>
      <span class="pill">Pure #000 + warm amber</span>
      <span class="pill">Works offline</span>
      <span class="pill">MIT license</span>
    </div>
    <div class="hero-art"><img src="../{_OG_EN}" width="1200" height="630" alt="Glimmer — Orion constellation and luminous bedtime screen"></div>
  </header>

  <section id="demo">
    <h2>Watch Glimmer at real calm pace (76 s)</h2>
    <figure class="demo-wrap">
      <video class="demo-video" controls playsinline preload="metadata" width="1280" height="720" poster="media/demo-orion-en-poster.jpg" aria-label="Glimmer demo video showing Orion constellation at real calm pace">
        <source src="media/glimmer-orion-side-en.mp4" type="video/mp4">
        Your browser cannot play this video. <a href="media/glimmer-orion-side-en.mp4">Download the MP4 demo (1.3 MB)</a>.
      </video>
      <figcaption class="demo-cap">3 calm Orion moments with star drawing at real pace (1–3 minutes, 10.3 px/s): start, gentle pause on noise, the “Good night” story, and fade to pure #000 black. Silent, no ads.</figcaption>
    </figure>
  </section>

  <section id="stages">
    <h2>How a 1–3 minute session works (4 stages)</h2>
    <div class="grid">
      <article class="card">
        <span class="step-num">1</span>
        <h3>3 slow breaths (3s / 4s)</h3>
        <p>Optional start calibrated for young children: “smell the flower” (3s inhale) and “blow out the candle” (4s exhale), with optional synthesized Web Audio ocean waves that fade cleanly before the microphone starts. Skippable.</p>
      </article>
      <article class="card">
        <span class="step-num">2</span>
        <h3>Stillness without failure</h3>
        <p>After Start, everything shifts to pure #000 black and warm amber (blue channel ~2/255 in automated tests). Glimmer drifts down only while the room is quiet and the phone is still; noise simply pauses it. Seamless finger-still fallback.</p>
      </article>
      <article class="card">
        <span class="step-num">3</span>
        <h3>24 real constellations + story</h3>
        <p>Star coordinates projected from <code>d3-celestial</code> (BSD-3-Clause) light up 24 real constellations, plus 8 sleepy star-animals. Parents choose whether to read the short story and “Did you know?” before or after the calm phase.</p>
      </article>
      <article class="card">
        <span class="step-num">4</span>
        <h3>The Evening Rule: pure black ending</h3>
        <p>Your child taps the window to say “Good night”. The entire scene fades to pure #000 black (peak luminance = 0 in automated tests). No “play again” button, no points, badges, streaks, or notifications. Double-tap black to return (parent gesture).</p>
      </article>
    </div>
    <div class="shots">
      <figure><img src="media/preview-en-start.png" alt="Glimmer mobile start screen with starry sky visible and Start button above the fold"><figcaption>1. Mobile start: starry sky visible and Start button above the fold.</figcaption></figure>
      <figure><img src="media/preview-ro-poveste.png" alt="Warm amber constellation story view on dark background"><figcaption>2. Read-aloud story in warm amber on dark background (RO shown).</figcaption></figure>
      <figure><img src="media/preview-ro-end.png" alt="Warm amber Orion lit above the Good Night button"><figcaption>3. Warm ending with Orion lit before tapping Good night.</figcaption></figure>
      <figure><div class="black-demo"><span>Pure #000 black<br>No “play again”<br>(double-tap for parents)</span></div><figcaption>4. After “Good night”, the screen stays completely black.</figcaption></figure>
    </div>
  </section>

  <section id="honesty">
    <h2>What Glimmer will NOT do</h2>
    <div class="box">
      <p><b>It will not put your child to sleep, and makes no medical or clinical claims.</b> If your evenings are already screen-free, keep them that way — that is better.</p>
      <p><b>Pure black (#000) is not “screen physically off” on every device:</b> OLED pixels turn off, while LCD backlights remain lit. Lower your phone brightness to minimum before pressing Start.</p>
      <p><b>Languages:</b> Romanian and English are reviewed. The other 6 languages (es, pt, zh, hi, fr, de) are marked beta pending native speaker review.</p>
    </div>
  </section>

  <section id="privacy">
    <h2>Verifiable privacy (check it in 30 seconds)</h2>
    <div class="grid">
      <div class="card">
        <h3>What stays strictly on-device</h3>
        <ul class="clean">
          <li><b>Microphone</b> reads only loudness in browser memory — never recorded, stored, or uploaded.</li>
          <li><b>Motion sensor</b> detects device movement locally only.</li>
          <li><b>No cookies, no account, no ads;</b> we use only anonymous aggregate visit statistics (Cloudflare Web Analytics), with no personal data. Fonts are self-hosted (OFL).</li>
        </ul>
      </div>
      <div class="card">
        <h3>How to verify yourself</h3>
        <ul class="clean">
          <li><b>Airplane mode:</b> open Glimmer once, turn on Airplane Mode, reload — runs completely offline (in finger mode).</li>
          <li><b>DevTools → Network:</b> press Start and watch — zero audio or motion payloads leave the browser.</li>
          <li><b>Hosting transparency:</b> our <a href="confidentialitate.html">privacy page</a> discloses the anonymous aggregate visit statistics (Cloudflare Web Analytics — daily/hourly counts, no cookies and no personal data).</li>
        </ul>
      </div>
    </div>
  </section>

  <section id="research">
    <h2>Design principles &amp; cited research (inspiration, not clinical proof)</h2>
    <ul class="clean">
      <li><b>Hartstein et al. (Journal of Pineal Research, 2022):</b> preschoolers show strong melatonin suppression even under dim evening light (5–40 lux) → informed keeping the screen as dark and warm-amber as possible (screens are never “safe light”).</li>
      <li><b>Radesky et al. (JAMA Network Open, 2022):</b> in one study of apps used by children ages 3–5, roughly 4 in 5 contained manipulative design (“dark patterns”) → informed banning points, streaks, notifications, upsells, and “play again”.</li>
      <li><b>Obradović et al. (Developmental Psychobiology, 2021):</b> short slow-paced breathing with young children (“smell the flower / blow out the candle”) → informed the optional 3s/4s start.</li>
    </ul>
    <p style="color:var(--muted);font-size:14px;margin-top:10px">These studies informed our design constraints; Glimmer itself has not been clinically tested.</p>
  </section>

  <section id="educators">
    <h2>For parents, educators &amp; reviewers</h2>
    <div class="grid">
      <div class="card">
        <h3>Save for tonight (2 steps)</h3>
        <ol class="steps-list">
          <li><b>Save to home screen (PWA):</b> on Android (Chrome) ⋮ menu → “Install app”; on iPhone (Safari) Share → “Add to Home Screen”. Works offline after first visit.</li>
          <li><b>Turn on Do Not Disturb:</b> before tapping Start, so a WhatsApp or SMS notification does not light up the pure #000 black screen.</li>
        </ol>
      </div>
      <div class="card">
        <h3>Early family testing (first 10 families) &amp; real feedback</h3>
        <p>We do not display public testimonials yet: we are testing with the first 10 real families (3–5 evenings, no incentives, no child data). We will publish neutral or negative reactions (“it did not work for us”) alongside positive ones.</p>
        <p style="margin-top:10px"><a href="mailto:contact@publimag.ro?subject=Glimmer%20feedback">Send feedback after 2–3 evenings (direct email)</a><br><span style="font-size:13px;color:var(--muted)">No child names or photos.</span></p>
      </div>
      <div class="card">
        <h3>Fact sheet</h3>
        <ul class="clean">
          <li><b>Suggested ages:</b> 3–8, together with a parent/adult.</li>
          <li><b>Price / license:</b> free, MIT license, 0 ads, 0 child data collected.</li>
          <li><b>Contact:</b> see contact details on <a href="confidentialitate.html#contact">confidentialitate.html</a>.</li>
        </ul>
      </div>
    </div>
  </section>

  <section id="write">
    <h2>Send a private suggestion</h2>
    <div class="card">
      <p class="fb-note"><b>Your message goes privately by email to the author</b> — it is never published and is not stored in any database. <b>Do not include your child’s name, exact age, or medical details.</b></p>
      <form class="fb-form" method="POST" action="https://publimag.ro/luminita/mesaj">
        <input type="hidden" name="lang" value="en">
        <div class="fb-hp" aria-hidden="true"><label>Leave empty <input type="text" name="hp_w9" tabindex="-1" autocomplete="off"></label></div>
        <label>Your message (3–1,000 characters)
          <textarea name="mesaj" required minlength="3" maxlength="1000" rows="4" placeholder="What worked well, what felt awkward, or an idea for calmer evenings…"></textarea>
        </label>
        <label>Reply email (optional)
          <input type="email" name="email" maxlength="200" autocomplete="email" placeholder="only if you would like a reply">
        </label>
        <div class="cta-row">
          <button type="submit" class="btn btn-primary">Send privately</button>
          <a class="btn btn-secondary" href="mailto:contact@publimag.ro?subject=Glimmer%20feedback">Or email directly</a>
        </div>
      </form>
      <p class="fb-note" style="margin-top:10px">Privacy details: <a href="confidentialitate.html#suggestions">privacy policy</a>.</p>
    </div>
  </section>
"""

SHOWCASE_PAGES = [
    {
        "file": "despre.html",
        "canonical": "despre",
        "lang": "ro",
        "title": "Despre Luminița – aplicația de seară care se stinge singură",
        "desc": "Cum funcționează Luminița (4 etape), ce NU face, dovada de confidențialitate verificabilă, cercetarea care a ghidat designul și fișa pentru părinți și educatori.",
        "og": _OG_RO,
        "og_alt": "Luminița — constelația Orion și ecran luminos de seară",
        "body": RO_BODY,
        "footer_brand": "Luminița adoarme · gratuită, cod MIT",
        "app_url": "ro/",
        "footer_open": "Deschide aplicația",
        "alt_page": "about.html",
        "alt_label": "English",
        "privacy_label": "Confidențialitate",
        "terms_label": "Termeni",
    },
    {
        "file": "about.html",
        "canonical": "about",
        "lang": "en",
        "title": "About Glimmer – the bedtime app that turns itself off",
        "desc": "How Glimmer works (4 stages), what it will NOT do, verifiable privacy checks, research that informed the design, and fact sheet for parents and educators.",
        "og": _OG_EN,
        "og_alt": "Glimmer — Orion constellation and luminous bedtime screen",
        "body": EN_BODY,
        "footer_brand": "Glimmer Falls Asleep · free, MIT license",
        "app_url": "en/",
        "footer_open": "Open the app",
        "alt_page": "despre.html",
        "alt_label": "Română",
        "privacy_label": "Privacy",
        "terms_label": "Terms",
    },
]

for sp in SHOWCASE_PAGES:
    html_out = (
        despre_tpl
        .replace("__LANG__", sp["lang"])
        .replace("__TITLE__", esc(sp["title"]))
        .replace("__DESC__", esc(sp["desc"]))
        .replace("__URL__", SITE + sp["canonical"])
        .replace("__OG__", sp["og"])
        .replace("__OG_ALT__", esc(sp["og_alt"]))
        .replace("__BODY__", sp["body"].strip())
        .replace("__FOOTER_BRAND__", esc(sp["footer_brand"]))
        .replace("__APP_URL__", sp["app_url"])
        .replace("__FOOTER_OPEN__", esc(sp["footer_open"]))
        .replace("__ALT_PAGE__", sp["alt_page"])
        .replace("__ALT_LABEL__", esc(sp["alt_label"]))
        .replace("__PRIVACY_LABEL__", esc(sp["privacy_label"]))
        .replace("__TERMS_LABEL__", esc(sp["terms_label"]))
    )
    assert not re.search(r"__[A-Z_]+__", html_out), f"Unreplaced placeholder in {sp['file']}"
    p = here.parent / sp["file"]
    p.write_text(html_out, encoding="utf-8")
    built_html_files.append(p)
print(f"showcase: despre.html, about.html")

# Sitemap: main app URLs + canonical /despre and /about + clip, watch, parinti, povesti, stories
urls = [SITE] + [f"{SITE}{k}/" for k in landing]
alt = "".join(f'<xhtml:link rel="alternate" hreflang="{k}" href="{SITE}{k}/"/>' for k in landing) + f'<xhtml:link rel="alternate" hreflang="x-default" href="{SITE}"/>'
about_alt = (
    f'<xhtml:link rel="alternate" hreflang="ro" href="{SITE}despre"/>'
    f'<xhtml:link rel="alternate" hreflang="en" href="{SITE}about"/>'
    f'<xhtml:link rel="alternate" hreflang="x-default" href="{SITE}about"/>'
)

# Additional pages with VideoObject schema (clip, watch) and per-constellation story pages
story_ids = [c["id"] for c in cons]

clip_alt = (
    f'<xhtml:link rel="alternate" hreflang="ro" href="{SITE}clip"/>'
    f'<xhtml:link rel="alternate" hreflang="en" href="{SITE}watch"/>'
    f'<xhtml:link rel="alternate" hreflang="x-default" href="{SITE}watch"/>'
)
watch_alt = clip_alt
parinti_alt = (
    f'<xhtml:link rel="alternate" hreflang="ro" href="{SITE}parinti"/>'
    f'<xhtml:link rel="alternate" hreflang="en" href="{SITE}parents"/>'
    f'<xhtml:link rel="alternate" hreflang="x-default" href="{SITE}parents"/>'
)

# Story pages: RO /povesti/{id}, EN /stories/{id}
story_entries = []
for sid in story_ids:
    story_entries.append(f'<url><loc>{SITE}povesti/{sid}</loc><xhtml:link rel="alternate" hreflang="ro" href="{SITE}povesti/{sid}"/><xhtml:link rel="alternate" hreflang="en" href="{SITE}stories/{sid}"/><xhtml:link rel="alternate" hreflang="x-default" href="{SITE}stories/{sid}"/></url>')
    story_entries.append(f'<url><loc>{SITE}stories/{sid}</loc><xhtml:link rel="alternate" hreflang="ro" href="{SITE}povesti/{sid}"/><xhtml:link rel="alternate" hreflang="en" href="{SITE}stories/{sid}"/><xhtml:link rel="alternate" hreflang="x-default" href="{SITE}stories/{sid}"/></url>')
story_entries.append(f'<url><loc>{SITE}povesti/</loc><xhtml:link rel="alternate" hreflang="ro" href="{SITE}povesti/"/><xhtml:link rel="alternate" hreflang="en" href="{SITE}stories/"/><xhtml:link rel="alternate" hreflang="x-default" href="{SITE}stories/"/></url>')
story_entries.append(f'<url><loc>{SITE}stories/</loc><xhtml:link rel="alternate" hreflang="ro" href="{SITE}povesti/"/><xhtml:link rel="alternate" hreflang="en" href="{SITE}stories/"/><xhtml:link rel="alternate" hreflang="x-default" href="{SITE}stories/"/></url>')

(here.parent / "sitemap.xml").write_text(
    '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml" xmlns:video="http://www.google.com/schemas/sitemap-video/1.1">\n'
    + "".join(f"<url><loc>{u}</loc>{alt}</url>\n" for u in urls)
    + f"<url><loc>{SITE}despre</loc>{about_alt}</url>\n"
    + f"<url><loc>{SITE}about</loc>{about_alt}</url>\n"
    + f'<url><loc>{SITE}clip</loc>{clip_alt}<video:video><video:thumbnail_loc>{SITE}media/clip-luminita-ro.jpg</video:thumbnail_loc><video:title>Clip: cum arată o seară cu Luminița</video:title><video:description>Un minut și un sfert din aplicația de seară Luminița, la viteza ei reală și fără sunet: o luminiță aprinde pe rând stelele din Orion, apoi intră în casă.</video:description><video:content_loc>{SITE}media/luminita-orion-lateral-ro.mp4</video:content_loc><video:duration>76</video:duration><video:publication_date>2026-12-31T05:30:00+02:00</video:publication_date></video:video></url>\n'
    + f'<url><loc>{SITE}watch</loc>{watch_alt}<video:video><video:thumbnail_loc>{SITE}media/clip-glimmer-en.jpg</video:thumbnail_loc><video:title>Video: what an evening with Glimmer looks like</video:title><video:description>A minute and a quarter of the Glimmer bedtime app, at its real speed and with no sound: a small light wakes the stars of Orion one by one, then goes into the house.</video:description><video:content_loc>{SITE}media/glimmer-orion-side-en.mp4</video:content_loc><video:duration>76</video:duration><video:publication_date>2026-12-31T05:30:00+02:00</video:publication_date></video:video></url>\n'
    + f'<url><loc>{SITE}parinti</loc>{parinti_alt}</url>\n'
    + "".join(story_entries)
    + "</urlset>\n",
    encoding="utf-8",
)
(here.parent / "robots.txt").write_text(f"User-agent: *\nAllow: /\n\nSitemap: {SITE}sitemap.xml\n", encoding="utf-8")
total_urls = len(urls) + 2 + 2 + 1 + len(story_entries)
print(f"sitemap.xml: {total_urls} adrese")

# Forbidden-term build gate across all built HTML/XML outputs
for fp in [*built_html_files, here.parent / "sitemap.xml"]:
    txt = fp.read_text(encoding="utf-8")
    m = BUILD_FORBIDDEN_RE.search(txt)
    if m:
        sys.exit(f"BUILD GATE FAILED: forbidden term {m.group(0)!r} in {fp.name}")
    low = txt.lower()
    for term in FORBIDDEN_TERMS:
        if term in low:
            sys.exit(f"BUILD GATE FAILED: forbidden payment word {term!r} in {fp.name}")
print("build gate: 0 forbidden terms across generated HTML/XML")

h = hashlib.sha256((root + dump(landing) + despre_tpl).encode("utf-8"))
for chunk in generated_lang_bytes:
    h.update(chunk)
ver = h.hexdigest()[:12]
sw = (here / "sw.src.js").read_text(encoding="utf-8").replace("__VER__", ver)
assert "__VER__" not in sw
(here.parent / "sw.js").write_text(sw, encoding="utf-8")
print(f"sw.js: cache jl-{ver} ({len(EXTRA_LANGS)} fișiere lang/*.json)")
