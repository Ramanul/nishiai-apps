"""Construiește index.html, lang/*.json, <limbă>/index.html, despre.html, about.html, clip.html, watch.html, manifest.*.webmanifest, sitemap.xml, robots.txt și sw.js din surse (fără dependențe)."""
import hashlib, html, json, pathlib, re, sys

sys.stdout.reconfigure(encoding="utf-8")  # a Windows console set to cp1252 cannot print "ț" and stopped the build half way

SITE = "https://luminita.publimag.ro/"
EXTRA_LANGS = ("es", "pt", "zh", "hi", "fr", "de", "it", "pl", "tr", "id", "vi", "nl")
TEMPLATE_KEYS = {"endTxt", "endTxtA", "nights", "cons", "consA"}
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
    out_file.write_text(runtime_pack + "\n", encoding="utf-8")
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

OG_MAP = {
    "ro": ("og-ro-v2.png", "Luminița adoarme — o casă cu fereastra aprinsă sub un cer de seară cu constelație"),
    "en": ("og-en-v2.png", "Glimmer falls asleep — a house with a lit window under an evening sky with a constellation"),
}
OG_DEFAULT = ("og.png", "Luminița / Glimmer — a house with a lit window under an evening sky with a constellation")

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
# Some install checkers ignore <base> and look for the manifest next to the page (/en/manifest.en.webmanifest).
for code in landing:
    name = "manifest.webmanifest" if code == "ro" else f"manifest.{code}.webmanifest"
    man = json.loads((here.parent / name).read_text(encoding="utf-8"))
    man["icons"] = [{**i, "src": "../" + i["src"]} for i in man["icons"]]
    (here.parent / code / name).write_text(json.dumps(man, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(f"{len(landing)} pagini de limbă, {len(landing) - 1} manifeste")

# Static daytime showcase pages (despre.html RO & about.html EN) — zero trackers, zero external requests
despre_tpl = (here / "despre.src.html").read_text(encoding="utf-8")

RO_BODY = """
  <nav class="top">
    <a class="brand" href="ro/">Luminița</a>
    <div class="links">
      <a href="parinti">Pentru părinți</a>
      <a href="#scrie">Scrie-ne</a>
      <a href="about.html">English</a>
    </div>
  </nav>
  <header class="hero">
    <h1>Aplicația de seară care se stinge singură.</h1>
    <p class="lead">Copilul stă liniștit, iar o luminiță coboară încet spre casă. Apoi îi citești o poveste scurtă și ecranul se face negru. Durează 1–3 minute și nu cere „încă o dată”.</p>
    <div class="cta-row">
      <a class="btn btn-primary" href="ro/">Deschide Luminița</a>
      <button type="button" class="btn btn-secondary" data-share data-share-title="Luminița — aplicația de seară care se stinge singură" data-share-text="O aplicație gratuită de seară pentru copii: o luminiță coboară cât e liniște, citești o poveste scurtă, apoi ecranul se face negru. Fără reclame și fără cont:" data-share-url="https://luminita.publimag.ro/despre" data-copied="Link copiat — îl poți lipi direct pe WhatsApp." data-copy-fail="Copiază adresa: https://luminita.publimag.ro/despre">Trimite unui părinte</button>
    </div>
    <p class="share-status" role="status" aria-live="polite" hidden></p>
    <p class="fb-note" style="margin-top:14px">Gratuită, fără reclame și fără cont. Pentru copii de 3–8 ani, împreună cu un părinte.</p>
    <div class="hero-art"><img src="og-ro.png" width="1200" height="630" alt="Luminița adoarme — o casă cu fereastra aprinsă sub un cer de seară cu constelație"></div>
  </header>

  <section id="demo">
    <h2>Vezi cum arată</h2>
    <figure class="demo-wrap">
      <video class="demo-video" controls playsinline preload="metadata" width="1280" height="720" poster="media/demo-orion-ro-poster.jpg" aria-label="Demo video Luminița cu constelația Orion la ritm real">
        <source src="media/luminita-orion-lateral-ro.mp4" type="video/mp4">
        Browserul tău nu poate reda clipul video. <a href="media/luminita-orion-lateral-ro.mp4">Descarcă demo-ul MP4 (1,3 MB)</a>.
      </video>
      <figcaption class="demo-cap">Un minut și un sfert, la viteza reală, fără sunet. <a href="clip.html" style="color:inherit">Pagina clipului</a></figcaption>
    </figure>
  </section>

  <section id="etape">
    <h2>Cum decurge seara</h2>
    <div class="grid">
      <article class="card">
        <span class="step-num">1</span>
        <h3>Pui telefonul pe pat</h3>
        <p>Dai luminozitatea la minim, pornești „Nu deranja” și apeși „Începe”. Dacă vreți, faceți întâi împreună trei respirații lente.</p>
      </article>
      <article class="card">
        <span class="step-num">2</span>
        <h3>Stați liniștiți</h3>
        <p>Luminița coboară cât timp e liniște. Dacă se aude ceva, se oprește și așteaptă. Nu se pierde și nu se greșește nimic.</p>
      </article>
      <article class="card">
        <span class="step-num">3</span>
        <h3>Citești povestea</h3>
        <p>Pe cer se aprinde o constelație adevărată sau un animal care doarme, cu o poveste scurtă de citit cu voce tare.</p>
      </article>
      <article class="card">
        <span class="step-num">4</span>
        <h3>Noapte bună</h3>
        <p>Copilul atinge fereastra, iar ecranul se face negru și rămâne așa. Tu revii la meniu cu două atingeri rapide.</p>
      </article>
    </div>
    <div class="shots">
      <figure><img src="media/preview-ro-start.png" alt="Ecranul de start Luminița pe mobil cu cerul înstelat și butonul Începe vizibil fără scroll"><figcaption>Începutul</figcaption></figure>
      <figure><img src="media/preview-ro-poveste.png" alt="Povestea Orion în nuanțe calde de chihlimbar pe fundal întunecat"><figcaption>Povestea, în lumină caldă</figcaption></figure>
      <figure><img src="media/preview-ro-end.png" alt="Finalul serii: Orion aprinsă în chihlimbar și butonul Noapte bună"><figcaption>Înainte de „Noapte bună”</figcaption></figure>
    </div>
  </section>

  <section id="onestitate">
    <h2>Ce nu promitem</h2>
    <div class="box">
      <p><b>Nu adoarme copilul și nu este un produs medical.</b> Dacă serile voastre sunt deja fără ecrane, lăsați-le așa: e cel mai bine.</p>
      <p>Pe unele telefoane ecranul negru mai luminează puțin. De aceea e bine să dai luminozitatea la minim.</p>
    </div>
  </section>

  <section id="privacy">
    <h2>De ce cere microfonul</h2>
    <div class="box">
      <p>Ca să știe dacă e liniște. Măsoară doar cât de tare se aude; nu înregistrează și nu trimite nimic din telefon. Dacă nu vrei, alege „Cu degetul” și merge fără microfon.</p>
      <p>Numărăm doar câte vizite are pagina, fără să știm cine ești. Detalii: <a href="confidentialitate.html">confidențialitate</a>.</p>
    </div>
  </section>

  <section id="familii">
    <h2>Ne ajuți cu o părere?</h2>
    <div class="card">
      <p>Luminița e în versiune beta: o poate folosi oricine, gratuit. Luminița e gratuită și așa rămâne, fără reclame. Pe viitor am putea primi donații, doar de bunăvoie, fără să schimbe accesul gratuit. Ne ajuți mult dacă ne spui cum a fost, chiar și „la noi n-a mers”. Durează cam 20 de secunde și nu cerem nume sau e-mail. Publicăm un comentariu doar cu acordul tău.</p>
      <p style="margin-top:10px"><a class="btn btn-secondary" href="ro/#parere">Spune-ne cum a fost</a></p>
      <p style="margin-top:10px"><a href="mailto:contact@publimag.ro?subject=Feedback%20Luminita">Sau scrie-ne pe e-mail</a></p>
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

  <section id="surse">
    <details class="tech">
      <summary>Detalii tehnice și cercetare</summary>
      <ul class="clean">
        <li>Merge și fără internet după prima deschidere. O poți pune pe ecranul telefonului: în Chrome, meniul ⋮ → „Instalează aplicația”; în Safari, Partajare → „Adaugă pe ecranul principal”.</li>
        <li>După „Începe”, culorile sunt negru pur (#000) și chihlimbar; la final, luminozitatea maximă măsurată în teste este 0.</li>
        <li>Cele 24 de constelații folosesc date astronomice reale (<code>d3-celestial</code>, BSD-3-Clause). Codul are licență MIT.</li>
        <li>Poți verifica singur: în DevTools → Network nu apare nicio cerere cu sunet sau mișcare. Vizitele sunt numărate cu Cloudflare Web Analytics, fără cookie-uri.</li>
        <li>Româna și engleza sunt revizuite. Celelalte 6 limbi sunt „beta” până le citește un vorbitor nativ.</li>
      </ul>
      <h3>Studii care ne-au inspirat</h3>
      <ul class="clean">
      <li><b>Hartstein et al. (Journal of Pineal Research, 2022):</b> preșcolarii prezintă suprimare ridicată a melatoninei chiar la lumină slabă de seară (5–40 lux) → ne-a determinat să limităm paleta la negru pur și chihlimbar cald (nu face ecranul „inofensiv”, doar cât mai întunecat).</li>
      <li><b>Radesky et al. (JAMA Network Open, 2022):</b> într-un eșantion de aplicații folosite de copii de 3–5 ani, aproximativ 4 din 5 conțineau elemente de design manipulativ („dark patterns”) → ne-a determinat să interzicem punctele, seriile zilnice, notificările și butonul «încă o dată».</li>
      <li><b>Obradović et al. (Developmental Psychobiology, 2021):</b> exercițiile scurte de respirație lentă ghidată („miroase floarea / suflă lumânarea”) la copii → au inspirat cele 3 cicluri opționale de 3 s / 4 s de la început.</li>
    </ul>
      <p class="fb-note" style="margin-top:10px">Studiile ne-au ghidat alegerile. Luminița nu a fost testată clinic.</p>
    </details>
  </section>
"""

EN_BODY = """
  <nav class="top">
    <a class="brand" href="en/">Glimmer</a>
    <div class="links">
      <a href="en/parents">For parents</a>
      <a href="#write">Write to us</a>
      <a href="despre.html">Română</a>
    </div>
  </nav>
  <header class="hero">
    <h1>The bedtime app that turns itself off.</h1>
    <p class="lead">While your child stays quiet, a small light drifts slowly home. Then you read a short story and the screen goes black. It takes 1–3 minutes and never asks for “one more”.</p>
    <div class="cta-row">
      <a class="btn btn-primary" href="en/">Open Glimmer</a>
      <button type="button" class="btn btn-secondary" data-share data-share-title="Glimmer — the bedtime app that turns itself off" data-share-text="A free bedtime app for kids: a small light drifts down while it is quiet, you read a short story, then the screen goes black. No ads, no account:" data-share-url="https://luminita.publimag.ro/about" data-copied="Link copied — ready to paste in WhatsApp or Messages." data-copy-fail="Copy this link: https://luminita.publimag.ro/about">Share with a parent</button>
    </div>
    <p class="share-status" role="status" aria-live="polite" hidden></p>
    <p class="fb-note" style="margin-top:14px">Free, no ads, no account. For ages 3–8, together with a parent.</p>
    <div class="hero-art"><img src="og-en.png" width="1200" height="630" alt="Glimmer falls asleep — a house with a lit window under an evening sky with a constellation"></div>
  </header>

  <section id="demo">
    <h2>See what it looks like</h2>
    <figure class="demo-wrap">
      <video class="demo-video" controls playsinline preload="metadata" width="1280" height="720" poster="media/demo-orion-en-poster.jpg" aria-label="Glimmer demo video showing Orion constellation at real calm pace">
        <source src="media/glimmer-orion-side-en.mp4" type="video/mp4">
        Your browser cannot play this video. <a href="media/glimmer-orion-side-en.mp4">Download the MP4 demo (1.3 MB)</a>.
      </video>
      <figcaption class="demo-cap">A minute and a quarter, at real speed, no sound. <a href="watch.html" style="color:inherit">Video page</a></figcaption>
    </figure>
  </section>

  <section id="stages">
    <h2>How the evening goes</h2>
    <div class="grid">
      <article class="card">
        <span class="step-num">1</span>
        <h3>Put the phone on the bed</h3>
        <p>Turn the brightness all the way down, switch on Do Not Disturb and tap Start. If you like, take three slow breaths together first.</p>
      </article>
      <article class="card">
        <span class="step-num">2</span>
        <h3>Stay quiet</h3>
        <p>The light drifts down while it is quiet. If there is a noise, it stops and waits. There is nothing to lose or get wrong.</p>
      </article>
      <article class="card">
        <span class="step-num">3</span>
        <h3>Read the story</h3>
        <p>A real constellation or a sleeping animal lights up in the sky, with a short story to read aloud.</p>
      </article>
      <article class="card">
        <span class="step-num">4</span>
        <h3>Good night</h3>
        <p>Your child taps the window, and the screen goes black and stays black. You get the menu back with a quick double tap.</p>
      </article>
    </div>
    <div class="shots">
      <figure><img src="media/preview-en-start.png" alt="Glimmer mobile start screen with starry sky visible and Start button above the fold"><figcaption>The start</figcaption></figure>
      <figure><img src="media/preview-ro-poveste.png" alt="Warm amber constellation story view on dark background"><figcaption>The story, in warm light (Romanian shown)</figcaption></figure>
      <figure><img src="media/preview-ro-end.png" alt="Warm amber Orion lit above the Good Night button"><figcaption>Just before “Good night” (Romanian shown)</figcaption></figure>
    </div>
  </section>

  <section id="honesty">
    <h2>What we do not promise</h2>
    <div class="box">
      <p><b>It will not put your child to sleep, and it is not a medical product.</b> If your evenings are already screen-free, keep them that way: that is best.</p>
      <p>On some phones a black screen still glows a little, which is why it helps to turn the brightness all the way down.</p>
    </div>
  </section>

  <section id="privacy">
    <h2>Why it asks for the microphone</h2>
    <div class="box">
      <p>To know whether it is quiet. It only measures how loud the room is; it records nothing and sends nothing from your phone. If you prefer, choose finger mode and it works without the microphone.</p>
      <p>We only count visits to the page, without knowing who you are. Details: <a href="confidentialitate.html">privacy</a>.</p>
    </div>
  </section>

  <section id="families">
    <h2>Would you tell us how it went?</h2>
    <div class="card">
      <p>Glimmer is in beta: anyone can use it, for free. Glimmer is free and will stay free, with no ads. In the future we may accept donations, always voluntary, without changing free access. It helps us a lot if you tell us how it went, even “it did not work for us”. It takes about 20 seconds and we do not ask for a name or email. We publish a comment only with your permission.</p>
      <p style="margin-top:10px"><a class="btn btn-secondary" href="en/#parere">Tell us how it went</a></p>
      <p style="margin-top:10px"><a href="mailto:contact@publimag.ro?subject=Glimmer%20feedback">Or email us</a></p>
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

  <section id="research">
    <details class="tech">
      <summary>Technical details and research</summary>
      <ul class="clean">
        <li>Works offline after the first visit. You can add it to your home screen: in Chrome, ⋮ menu → “Install app”; in Safari, Share → “Add to Home Screen”.</li>
        <li>After Start, the colours are pure black (#000) and amber; at the end, the peak brightness measured in tests is 0.</li>
        <li>The 24 constellations use real astronomical data (<code>d3-celestial</code>, BSD-3-Clause). The code is MIT licensed.</li>
        <li>You can check for yourself: DevTools → Network shows no request carrying sound or motion. Visits are counted with Cloudflare Web Analytics, without cookies.</li>
        <li>Romanian and English are reviewed. The other 6 languages are marked beta until a native speaker reads them.</li>
      </ul>
      <h3>Studies that inspired us</h3>
      <ul class="clean">
      <li><b>Hartstein et al. (Journal of Pineal Research, 2022):</b> preschoolers show strong melatonin suppression even under dim evening light (5–40 lux) → informed keeping the screen as dark and warm-amber as possible (screens are never “safe light”).</li>
      <li><b>Radesky et al. (JAMA Network Open, 2022):</b> in one study of apps used by children ages 3–5, roughly 4 in 5 contained manipulative design (“dark patterns”) → informed banning points, streaks, notifications, upsells, and “play again”.</li>
      <li><b>Obradović et al. (Developmental Psychobiology, 2021):</b> short slow-paced breathing with young children (“smell the flower / blow out the candle”) → informed the optional 3s/4s start.</li>
    </ul>
      <p class="fb-note" style="margin-top:10px">These studies guided our choices. Glimmer has not been clinically tested.</p>
    </details>
  </section>
"""

SHOWCASE_PAGES = [
    {
        "file": "despre.html",
        "canonical": "despre",
        "lang": "ro",
        "title": "Despre Luminița – aplicația de seară care se stinge singură",
        "desc": "Cum funcționează Luminița (4 etape), ce NU face, dovada de confidențialitate verificabilă, cercetarea care a ghidat designul și fișa pentru părinți și educatori.",
        "og": "og-ro-v2.png",
        "og_alt": OG_MAP["ro"][1],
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
        "og": "og-en-v2.png",
        "og_alt": OG_MAP["en"][1],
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

# Watch pages: Google indexes a video only when the page exists mainly to show it, so each clip has a page of its own.
WATCH_TPL = """
  <nav class="top">
    <a class="brand" href="{app}">{brand}</a>
    <div class="links">
      <a href="{about}">{about_label}</a>
      <a href="{alt}">{alt_label}</a>
    </div>
  </nav>
  <header class="hero watch">
    <h1>{h1}</h1>
  </header>
  <figure class="demo-wrap">
    <video class="demo-video" controls playsinline preload="metadata" width="1280" height="720" poster="{thumb}" aria-label="{h1}">
      <source src="{src}" type="video/mp4">
      {fallback} <a href="{src}">{download}</a>.
    </video>
  </figure>
  <p class="watch-desc">{desc}</p>
  <div class="cta-row"><a class="btn btn-primary" href="{app}">{open}</a></div>
  <section id="moments">
    <h2>{see}</h2>
    <ol class="steps-list">{moments}</ol>
  </section>
"""
VIDEOS = {
    "ro": {
        "file": "clip.html", "canonical": "clip", "app": "ro/", "brand": "Luminița", "about": "despre.html", "about_label": "Despre",
        "alt": "watch.html", "alt_label": "English", "src": "media/luminita-orion-lateral-ro.mp4", "thumb": "media/clip-luminita-ro.jpg",
        "duration": 76, "name": "Clip: cum arată o seară cu Luminița", "h1": "Cum arată o seară cu Luminița",
        "desc": "Un minut și un sfert din aplicația de seară Luminița, la viteza ei reală și fără sunet: o luminiță aprinde pe rând stelele din Orion, apoi intră în casă.",
        "fallback": "Browserul tău nu poate reda clipul.", "download": "Descarcă-l (MP4, 1,3 MB)", "open": "Deschide Luminița", "see": "Ce vezi în clip",
        "moments": ("<b>Începutul.</b> Luminița pornește de sus și aprinde primele stele. Se mișcă doar cât e liniște.",
                    "<b>Mai târziu.</b> Orion prinde contur. Dacă se aude ceva, luminița așteaptă și nu se pierde nimic.",
                    "<b>Finalul.</b> Constelația e întreagă, iar luminița coboară în casă. Urmează povestea pe care o citești tu."),
    },
    "en": {
        "file": "watch.html", "canonical": "watch", "app": "en/", "brand": "Glimmer", "about": "about.html", "about_label": "About",
        "alt": "clip.html", "alt_label": "Română", "src": "media/glimmer-orion-side-en.mp4", "thumb": "media/clip-glimmer-en.jpg",
        "duration": 76, "name": "Video: what an evening with Glimmer looks like", "h1": "What an evening with Glimmer looks like",
        "desc": "A minute and a quarter of the Glimmer bedtime app, at its real speed and with no sound: a small light wakes the stars of Orion one by one, then goes into the house.",
        "fallback": "Your browser cannot play this video.", "download": "Download it (MP4, 1.3 MB)", "open": "Open Glimmer", "see": "What you see in the video",
        "moments": ("<b>The start.</b> The light sets off from the top and wakes the first stars. It moves only while it is quiet.",
                    "<b>Later on.</b> Orion takes shape. If there is a noise, the light waits and nothing is lost.",
                    "<b>The end.</b> The constellation is complete and the light drifts into the house. Next comes the story you read aloud."),
    },
}
VIDEO_DATE = "2026-12-31T05:30:00+02:00"  # when both clips first went online


def watch_page(code):
    v = VIDEOS[code]
    base = next(p for p in SHOWCASE_PAGES if p["lang"] == code)
    data = {
        "@context": "https://schema.org", "@type": "VideoObject", "name": v["name"], "description": v["desc"],
        "thumbnailUrl": [SITE + v["thumb"]], "uploadDate": VIDEO_DATE, "duration": f"PT{v['duration'] // 60}M{v['duration'] % 60}S",
        "contentUrl": SITE + v["src"], "url": SITE + v["canonical"], "inLanguage": code, "isFamilyFriendly": True,
    }
    body = WATCH_TPL.format(**{k: esc(v[k]) for k in ("app", "brand", "about", "about_label", "alt", "alt_label", "h1", "src", "thumb", "desc", "fallback", "download", "open", "see")},
                            moments="".join(f"<li>{m}</li>" for m in v["moments"]))
    head = (
        f'<meta property="og:video" content="{SITE}{v["src"]}">\n<meta property="og:video:type" content="video/mp4">\n'
        '<meta property="og:video:width" content="1280">\n<meta property="og:video:height" content="720">\n'
        f'<script type="application/ld+json">{dump(data)}</script>\n'
    )
    return {**base, "file": v["file"], "canonical": v["canonical"], "title": v["name"], "desc": v["desc"], "og": v["thumb"], "og_alt": v["h1"],
            "body": body, "alt_page": v["alt"], "alt_label": v["alt_label"], "pair": ("clip", "watch"), "og_type": "video.other", "og_size": (1280, 720), "head": head}


SHOWCASE_PAGES += [watch_page(code) for code in VIDEOS]

# One page per story (RO and EN) plus an index, so that each story can be found by a search.
import unicodedata

stories = json.loads((here / "stories.json").read_text(encoding="utf-8"))
skies = json.loads((here / "constellations.json").read_text(encoding="utf-8")) + json.loads((here / "animals.json").read_text(encoding="utf-8"))
STORY_UI = {
    "ro": {"dir": "povesti", "app": "ro/", "brand": "Luminița", "index": "Povești de seară", "all": "Toate poveștile",
           "sky": "Povești despre constelații", "animals": "Povești cu animale", "fact": "Știați că", "prev": "Povestea dinainte", "next": "Povestea următoare",
           "open": "Deschide Luminița", "draw": "Desenul format din stele: ", "read": "Citiți-o împreună, încet. În aplicația Luminița vine după un minut sau trei de liniște, apoi ecranul se stinge.",
           "lead": "Povești scurte de citit seara, câte una pe pagină: despre constelații adevărate și despre animale. Gratuit, fără reclame, fără cont."},
    "en": {"dir": "stories", "app": "en/", "brand": "Glimmer", "index": "Bedtime stories", "all": "All stories",
           "sky": "Constellation stories", "animals": "Animal stories", "fact": "Did you know", "prev": "Previous story", "next": "Next story",
           "open": "Open Glimmer", "draw": "The picture made of stars: ", "read": "Read it together, slowly. In the Glimmer app it follows one to three quiet minutes, then the screen goes dark.",
           "lead": "Short stories to read at bedtime, one per page: about real constellations and about animals. Free, no ads, no account."},
}


def slug(name):
    flat = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", flat).strip("-")


def sky_svg(c, label):
    pad, k = 24, 300 / max(c["w"], c["h"])
    pt = [(round(pad + x * k, 1), round(pad + y * k, 1)) for x, y in c["p"]]
    lines = "".join(f'<line x1="{pt[a][0]}" y1="{pt[a][1]}" x2="{pt[b][0]}" y2="{pt[b][1]}"/>' for a, b in c.get("e", []))
    dots = "".join(f'<circle cx="{x}" cy="{y}" r="4"/>' for x, y in pt)
    return (f'<svg viewBox="0 0 {round(c["w"] * k + 2 * pad)} {round(c["h"] * k + 2 * pad)}" role="img" aria-label="{esc(label)}" '
            'style="display:block;width:100%;max-width:340px;margin:22px auto">'
            f'<g stroke="#b98544" stroke-width="1.5">{lines}</g><g fill="#ffd9a0">{dots}</g></svg>')


STORY_PAGES = []
for code, ui in STORY_UI.items():
    other = STORY_UI["en" if code == "ro" else "ro"]
    base = next(p for p in SHOWCASE_PAGES if p["lang"] == code)
    slugs = [slug(c[code]) for c in skies]
    assert len(set(slugs)) == len(slugs), slugs
    common = {**base, "alt_label": "English" if code == "ro" else "Română", "head": ""}
    for i, c in enumerate(skies):
        name, st = c[code], stories[c["id"]][code]
        prev, nxt = (i - 1) % len(skies), (i + 1) % len(skies)
        body = (f'<nav class="top"><a class="brand" href="{ui["app"]}">{ui["brand"]}</a> <a href="{ui["dir"]}/">{ui["all"]}</a></nav>'
                f'<h1>{esc(name)}</h1>{sky_svg(c, ui["draw"] + name)}<p>{esc(st["t"])}</p>'
                f'<h2>{ui["fact"]}</h2><p>{esc(st["f"])}</p><p>{ui["read"]}</p>'
                f'<div class="cta-row"><a class="btn btn-primary" href="{ui["app"]}">{ui["open"]}</a></div>'
                f'<p><a href="{ui["dir"]}/{slugs[prev]}">← {ui["prev"]}: {esc(skies[prev][code])}</a></p>'
                f'<p><a href="{ui["dir"]}/{slugs[nxt]}">{ui["next"]}: {esc(skies[nxt][code])} →</a></p>')
        pair = (f'povesti/{slug(c["ro"])}', f'stories/{slug(c["en"])}')
        STORY_PAGES.append({**common, "file": f'{ui["dir"]}/{slugs[i]}.html', "canonical": f'{ui["dir"]}/{slugs[i]}', "pair": pair,
                            "title": f'{name} · {ui["index"]} · {ui["brand"]}', "desc": st["t"].split(". ")[0].rstrip(".") + ".",
                            "body": body, "alt_page": pair[1 if code == "ro" else 0]})
    lists = "".join(
        f'<h2>{ui["animals" if animal else "sky"]}</h2><ul>'
        + "".join(f'<li><a href="{ui["dir"]}/{slugs[i]}">{esc(c[code])}</a></li>' for i, c in enumerate(skies) if bool(c.get("a")) is animal)
        + "</ul>"
        for animal in (False, True))
    STORY_PAGES.append({**common, "file": f'{ui["dir"]}/index.html', "canonical": f'{ui["dir"]}/', "pair": ("povesti/", "stories/"),
                        "title": f'{ui["index"]} · {ui["brand"]}', "desc": ui["lead"],
                        "body": f'<nav class="top"><a class="brand" href="{ui["app"]}">{ui["brand"]}</a></nav><h1>{ui["index"]}</h1><p>{ui["lead"]}</p>{lists}',
                        "alt_page": other["dir"] + "/"})
SHOWCASE_PAGES += STORY_PAGES

# A page for parents, in Romanian and English: how to put the app on the phone, and where to say how it went (the form inside the app).
PARENTS_BODY = """
  <nav class="top">
    <a class="brand" href="ro/">Luminița</a>
    <div class="links">
      <a href="#instalare">Instalare</a>
      <a href="#pareri">Părerea ta</a>
      <a href="despre.html">Despre</a>
    </div>
  </nav>
  <header class="hero">
    <h1>Pentru părinți: pune Luminița pe telefon</h1>
    <p class="lead">Luminița e o aplicație de seară pentru copii de 3–8 ani, folosită împreună cu un părinte: 1–3 minute de liniște, o poveste scurtă, apoi ecranul se face negru. E gratuită, fără reclame și fără cont.</p>
    <div class="cta-row">
      <a class="btn btn-primary" href="ro/">Deschide Luminița</a>
      <a class="btn btn-secondary" href="ro/#parere">Spune-ne cum a fost</a>
    </div>
    <div class="hero-art"><img src="og-ro.png" width="1200" height="630" alt="Luminița adoarme — o casă cu fereastra aprinsă sub un cer de seară cu constelație"></div>
  </header>

  <section id="instalare">
    <h2>Instalare, fără magazin de aplicații</h2>
    <div class="grid">
      <article class="card">
        <h3>Android (Chrome)</h3>
        <ol class="steps-list">
          <li>Deschide <a href="ro/" style="color:inherit">Luminița</a> în Chrome.</li>
          <li>Apasă meniul <b>⋮</b>.</li>
          <li>Alege <b>„Instalează aplicația”</b> sau <b>„Adaugă pe ecranul de pornire”</b>.</li>
        </ol>
      </article>
      <article class="card">
        <h3>iPhone și iPad (Safari)</h3>
        <ol class="steps-list">
          <li>Deschide <a href="ro/" style="color:inherit">Luminița</a> în Safari.</li>
          <li>Apasă butonul <b>Partajare</b>.</li>
          <li>Alege <b>„Adaugă pe ecranul principal”</b>.</li>
        </ol>
      </article>
    </div>
    <div class="box">
      <p><b>Ai deschis linkul din TikTok, Instagram sau Facebook?</b> Alege întâi „Deschide în browser” din meniu, ca să meargă microfonul, salvarea și instalarea.</p>
      <p>După prima deschidere, Luminița merge și fără internet.</p>
    </div>
  </section>

  <section id="seara">
    <h2>Prima seară</h2>
    <div class="box">
      <p>Pune telefonul pe pat, cu luminozitatea la minim și „Nu deranja” pornit, apoi apasă „Începe”.</p>
      <p>Microfonul măsoară doar cât de tare se aude; nu înregistrează și nu trimite nimic din telefon. Dacă nu vrei, alege „Cu degetul”.</p>
      <p><b>Luminița nu adoarme copilul și nu este un produs medical.</b></p>
    </div>
  </section>

  <section id="pareri">
    <h2>Ne ajuți cu o părere?</h2>
    <div class="card">
      <p>Luminița e în versiune beta. Ne ajuți mult dacă ne spui cum a fost, chiar și „la noi n-a mers”. Durează cam 20 de secunde și nu cerem nume sau e-mail. Publicăm un comentariu doar cu acordul tău.</p>
      <p style="margin-top:10px"><a class="btn btn-primary" href="ro/#parere">Spune-ne cum a fost</a></p>
      <p style="margin-top:10px"><a href="despre.html#scrie" style="color:inherit">Trimite o sugestie privată</a> · <a href="mailto:contact@publimag.ro?subject=Feedback%20Luminita" style="color:inherit">scrie-ne pe e-mail</a></p>
    </div>
    <p class="fb-note" style="margin-top:12px">Această pagină nu pune cookie-uri. Numărăm doar vizitele, fără să știm cine ești: <a href="confidentialitate.html" style="color:inherit">confidențialitate</a>.</p>
  </section>
"""
# The same page in English. It lives in en/, where <base href="../"> would send a bare "#install" to the home page,
# so its own anchors carry the full path.
PARENTS_BODY_EN = """
  <nav class="top">
    <a class="brand" href="en/">Glimmer</a>
    <div class="links">
      <a href="en/parents#install">Install</a>
      <a href="en/parents#feedback">Your feedback</a>
      <a href="about.html">About</a>
    </div>
  </nav>
  <header class="hero">
    <h1>For parents: put Glimmer on your phone</h1>
    <p class="lead">Glimmer is a bedtime app for children aged 3–8, used together with a parent: 1–3 minutes of quiet, a short story, then the screen goes black. It is free, with no ads and no account.</p>
    <div class="cta-row">
      <a class="btn btn-primary" href="en/">Open Glimmer</a>
      <a class="btn btn-secondary" href="en/#parere">Tell us how it went</a>
    </div>
    <div class="hero-art"><img src="og.png" width="1200" height="630" alt="A house with a lit window under an evening sky with a constellation"></div>
  </header>

  <section id="install">
    <h2>Install it without an app store</h2>
    <div class="grid">
      <article class="card">
        <h3>Android (Chrome)</h3>
        <ol class="steps-list">
          <li>Open <a href="en/" style="color:inherit">Glimmer</a> in Chrome.</li>
          <li>Tap the <b>⋮</b> menu.</li>
          <li>Choose <b>“Install app”</b> or <b>“Add to Home screen”</b>.</li>
        </ol>
      </article>
      <article class="card">
        <h3>iPhone and iPad (Safari)</h3>
        <ol class="steps-list">
          <li>Open <a href="en/" style="color:inherit">Glimmer</a> in Safari.</li>
          <li>Tap the <b>Share</b> button. If you do not see it, tap <b>⋯</b> first.</li>
          <li>Choose <b>“Add to Home Screen”</b>.</li>
        </ol>
      </article>
    </div>
    <div class="box">
      <p><b>Did you open the link from TikTok, Instagram or Facebook?</b> First choose “Open in browser” from the menu, so that the microphone, saving and installing work.</p>
    </div>
  </section>

  <section id="first-evening">
    <h2>The first evening</h2>
    <div class="box">
      <p>Put the phone on the bed, with the brightness all the way down and Do Not Disturb on, then tap “Start”.</p>
      <p>The microphone only measures how loud the room is; it records nothing and sends nothing from your phone. If you prefer not to use it, choose “With a finger”.</p>
      <p><b>Glimmer will not put your child to sleep, and it is not a medical product.</b></p>
    </div>
  </section>

  <section id="feedback">
    <h2>Would you tell us how it went?</h2>
    <div class="card">
      <p>Glimmer is in beta. It helps us a lot if you tell us how it went, even “it did not work for us”. It takes about 20 seconds and we do not ask for a name or email. We publish a comment only with your permission.</p>
      <p style="margin-top:10px"><a class="btn btn-primary" href="en/#parere">Tell us how it went</a></p>
      <p style="margin-top:10px"><a href="about.html#write" style="color:inherit">Send a private suggestion</a> · <a href="mailto:contact@publimag.ro?subject=Glimmer%20feedback" style="color:inherit">email us</a></p>
    </div>
    <p class="fb-note" style="margin-top:12px">This page sets no cookies. We only count visits, without knowing who you are: <a href="confidentialitate.html" style="color:inherit">privacy</a>.</p>
  </section>
"""
PARENTS_PAIR = ("parinti", "en/parents")
SHOWCASE_PAGES.append({
    **SHOWCASE_PAGES[0],
    "file": "parinti.html", "canonical": "parinti", "pair": PARENTS_PAIR, "alt_page": "en/parents",
    "title": "Pentru părinți: instalează Luminița și spune-ne cum a fost",
    "desc": "Cum pui Luminița, aplicația gratuită de seară pentru copii, pe ecranul telefonului (Android sau iPhone) și unde ne spui cum a fost. Fără reclame și fără cont.",
    "body": PARENTS_BODY,
})
SHOWCASE_PAGES.append({
    **SHOWCASE_PAGES[1],
    "file": "en/parents.html", "canonical": "en/parents", "pair": PARENTS_PAIR, "alt_page": "parinti",
    "og": "og.png",  # the English card says "works offline", not proven on a phone yet
    "title": "For parents: install Glimmer and tell us how it went",
    "desc": "How to put Glimmer, the free bedtime app for kids, on your phone's home screen (Android or iPhone), and where to tell us how it went. No ads, no account.",
    "body": PARENTS_BODY_EN,
})

DONATE_TEXT = {
    "ro": "Luminița e gratuită și așa rămâne, fără reclame. Pe viitor am putea primi donații, doar de bunăvoie, fără să schimbe accesul gratuit.",
    "en": "Glimmer is free and will stay free, with no ads. In the future we may accept donations, always voluntary, without changing free access.",
}

for sp in SHOWCASE_PAGES:
    donate_footer = (
        ""
        if sp["file"] in ("despre.html", "about.html")
        else f'<p style="flex-basis:100%;margin:0 0 6px;color:var(--soft)">{esc(DONATE_TEXT[sp["lang"]])}</p>\n    '
    )
    html_out = (
        despre_tpl
        .replace("__DONATE_FOOTER__", donate_footer)
        .replace("__LANG__", sp["lang"])
        .replace("__TITLE__", esc(sp["title"]))
        .replace("__DESC__", esc(sp["desc"]))
        .replace("__URL__", SITE + sp["canonical"])
        .replace("__OG__", sp["og"])
        .replace("__OG_ALT__", esc(sp["og_alt"]))
        .replace("__HREF_RO__", SITE + sp.get("pair", ("despre", "about"))[0])
        .replace("__HREF_EN__", SITE + sp.get("pair", ("despre", "about"))[1])
        .replace("__OG_TYPE__", sp.get("og_type", "website"))
        .replace("__OG_W__", str(sp.get("og_size", (1200, 630))[0]))
        .replace("__OG_H__", str(sp.get("og_size", (1200, 630))[1]))
        .replace("__HEAD_EXTRA__", sp.get("head", ""))
        .replace("__BODY__", sp["body"].strip())
        .replace("__FOOTER_BRAND__", esc(sp["footer_brand"]))
        .replace("__APP_URL__", sp["app_url"])
        .replace("__FOOTER_OPEN__", esc(sp["footer_open"]))
        .replace("__ALT_PAGE__", sp["alt_page"])
        .replace("__STORIES_HREF__", STORY_UI[sp["lang"]]["dir"] + "/")
        .replace("__STORIES_LABEL__", STORY_UI[sp["lang"]]["index"])
        .replace("__ALT_LABEL__", esc(sp["alt_label"]))
        .replace("__PRIVACY_LABEL__", esc(sp["privacy_label"]))
        .replace("__TERMS_LABEL__", esc(sp["terms_label"]))
    )
    assert not re.search(r"__[A-Z_]+__", html_out), f"Unreplaced placeholder in {sp['file']}"
    if "/" in sp["file"]:  # pages in a folder keep the same relative links as the ones at the root
        html_out = html_out.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n<base href="../">', 1)
    p = here.parent / sp["file"]
    p.parent.mkdir(exist_ok=True)
    p.write_text(html_out, encoding="utf-8")
    built_html_files.append(p)
print(f"showcase: {len(SHOWCASE_PAGES)} pages, {len(STORY_PAGES)} of them for stories")

# Sitemap: main app URLs + canonical /despre and /about + the two watch pages with their video data
urls = [SITE] + [f"{SITE}{k}/" for k in landing]
alt = "".join(f'<xhtml:link rel="alternate" hreflang="{k}" href="{SITE}{k}/"/>' for k in landing) + f'<xhtml:link rel="alternate" hreflang="x-default" href="{SITE}"/>'
about_alt = (
    f'<xhtml:link rel="alternate" hreflang="ro" href="{SITE}despre"/>'
    f'<xhtml:link rel="alternate" hreflang="en" href="{SITE}about"/>'
    f'<xhtml:link rel="alternate" hreflang="x-default" href="{SITE}about"/>'
)
parents_alt = about_alt.replace(f"{SITE}despre", f"{SITE}parinti").replace(f"{SITE}about", f"{SITE}en/parents")
watch_alt = about_alt.replace(f"{SITE}despre", f"{SITE}clip").replace(f"{SITE}about", f"{SITE}watch")
watch_urls = "".join(
    f"<url><loc>{SITE}{v['canonical']}</loc>{watch_alt}<video:video><video:thumbnail_loc>{SITE}{v['thumb']}</video:thumbnail_loc>"
    f"<video:title>{esc(v['name'])}</video:title><video:description>{esc(v['desc'])}</video:description>"
    f"<video:content_loc>{SITE}{v['src']}</video:content_loc><video:duration>{v['duration']}</video:duration>"
    f"<video:publication_date>{VIDEO_DATE}</video:publication_date></video:video></url>\n"
    for v in VIDEOS.values()
)
(here.parent / "sitemap.xml").write_text(
    '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml" xmlns:video="http://www.google.com/schemas/sitemap-video/1.1">\n'
    + "".join(f"<url><loc>{u}</loc>{alt}</url>\n" for u in urls)
    + f"<url><loc>{SITE}despre</loc>{about_alt}</url>\n"
    + f"<url><loc>{SITE}about</loc>{about_alt}</url>\n"
    + watch_urls
    + "".join(f"<url><loc>{SITE}{p}</loc>{parents_alt}</url>\n" for p in PARENTS_PAIR)
    + "".join(f"<url><loc>{SITE}{p['canonical']}</loc></url>\n" for p in STORY_PAGES)
    + "</urlset>\n",
    encoding="utf-8",
)
(here.parent / "robots.txt").write_text(f"User-agent: *\nAllow: /\n\nSitemap: {SITE}sitemap.xml\n", encoding="utf-8")
print(f"sitemap.xml: {len(urls) + 4 + len(VIDEOS) + len(STORY_PAGES)} adrese")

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
for icon in sorted((here.parent / "icons").glob("*.png")):  # the service worker serves icons from its cache first
    h.update(icon.read_bytes())
ver = h.hexdigest()[:12]
sw = (here / "sw.src.js").read_text(encoding="utf-8").replace("__VER__", ver)
assert "__VER__" not in sw
(here.parent / "sw.js").write_text(sw, encoding="utf-8")
print(f"sw.js: cache jl-{ver} ({len(EXTRA_LANGS)} fișiere lang/*.json)")
