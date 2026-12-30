"""Construiește index.html, lang/*.json, <limbă>/index.html, manifest.*.webmanifest și sw.js din surse (fără dependențe)."""
import hashlib, html, json, pathlib, sys

sys.stdout.reconfigure(encoding="utf-8")  # a Windows console set to cp1252 cannot print "ț" and stopped the build half way

SITE = "https://luminita.publimag.ro/"
EXTRA_LANGS = ("es", "pt", "zh", "hi", "fr", "de")
TEMPLATE_KEYS = {"fbH", "endTxt", "endTxtA", "nights", "cons", "consA"}
FORBIDDEN_TERMS = ("stripe", "ko-fi", "kofi", "patreon", "paypal", "link.com")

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
# "print" waits until the head is complete, below
ROOT_STATS = (
    f"index.html: {len(out)} bytes, {sum(1 for c in cons if not c.get('a'))} constelații, "
    f"{sum(1 for c in cons if c.get('a'))} animale, {2 + len(EXTRA_LANGS)} limbi"
)

# Every language has its own address (/es/, /zh/…) with the app itself, not a redirect: search engines index the page they
# end up on, so a redirect to the home page left seven languages out of every search. WhatsApp and Facebook read the title and
# the description from the same head (they run no JavaScript). The installed app takes its name from here too.
landing = json.loads((here / "landing.json").read_text(encoding="utf-8"))
if tuple(landing) != ("ro", "en") + EXTRA_LANGS or any(not str(v).strip() for d in landing.values() for v in d.values()):
    sys.exit("landing.json: limbi sau texte lipsă")
esc = lambda v: html.escape(v, quote=True)
tag_of = lambda code: ui_extra[code]["meta"]["htmlLang"] if code in ui_extra else code
# hreflang takes the bare language: "pt-BR" would leave out Portugal, and there is only one version of each
ALTERNATES = "".join(f'<link rel="alternate" hreflang="{k}" href="{SITE}{k}/">\n' for k in landing) + f'<link rel="alternate" hreflang="x-default" href="{SITE}">\n'


def structured(url, code=None):
    """schema.org description for search engines: facts only, the same ones the page shows."""
    d = landing[code or "en"]
    data = {
        "@context": "https://schema.org", "@type": "WebApplication", "name": d["name"], "alternateName": d["short"], "description": d["desc"],
        "url": url, "image": SITE + "og.png", "inLanguage": tag_of(code) if code else [tag_of(k) for k in landing],
        "applicationCategory": "LifestyleApplication", "operatingSystem": "Any", "isAccessibleForFree": True,
        "license": "https://opensource.org/licenses/MIT",
    }
    return '<script type="application/ld+json">' + dump(data).replace("<", "\\u003c") + "</script>\n"


def static_text(code):
    links = " · ".join(f'<a href="{k}/" hreflang="{k}" lang="{tag_of(k)}">{esc(v["short"])}</a>' for k, v in landing.items())
    return f'<noscript><p>{esc(landing[code]["desc"])}</p><p>{links}</p></noscript>'


assert out.count("<!--SEO-->\n") == 1 and out.count("<!--NOSCRIPT-->") == 1
root = out.replace("<!--SEO-->\n", ALTERNATES + structured(SITE)).replace("<!--NOSCRIPT-->", static_text("en"))
(here.parent / "index.html").write_text(root, encoding="utf-8")
print(ROOT_STATS)
HEAD_START, HEAD_END = "<!--SEO-->\n<title>", '<meta name="twitter:card"'
base_manifest = json.loads((here.parent / "manifest.webmanifest").read_text(encoding="utf-8"))
for code, d in landing.items():
    tag = tag_of(code)
    e = {k: esc(v) for k, v in d.items()}
    head = f"""{ALTERNATES}{structured(f"{SITE}{code}/", code)}<title>{e['title']}</title>
<meta name="description" content="{e['desc']}">
<link rel="canonical" href="{SITE}{code}/">
<meta property="og:type" content="website">
<meta property="og:url" content="{SITE}{code}/">
<meta property="og:title" content="{e['title']}">
<meta property="og:description" content="{e['desc']}">
<meta property="og:image" content="{SITE}og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:locale" content="{d['locale']}">
<script>window.__jlPage={dump({"lang": code, "title": d["title"]}).replace("<", chr(92) + "u003c")}</script>
"""
    before, rest = out.split(HEAD_START)
    page = before + head + rest[rest.index(HEAD_END):]
    # files live one level up; <base> comes first, so that every relative address in the page obeys it
    # The name and the manifest are written here too, not only by the script: a phone may read them before the script runs.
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
    (here.parent / code / "index.html").write_text(page, encoding="utf-8")
    if code != "ro":  # româna rămâne în manifest.webmanifest, cel al aplicațiilor deja instalate
        man = {**base_manifest, "name": d["name"], "short_name": d["short"], "description": d["desc"], "lang": tag}
        (here.parent / f"manifest.{code}.webmanifest").write_text(json.dumps(man, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(f"{len(landing)} pagini de limbă, {len(landing) - 1} manifeste")

urls = [SITE] + [f"{SITE}{k}/" for k in landing]
alt = "".join(f'<xhtml:link rel="alternate" hreflang="{k}" href="{SITE}{k}/"/>' for k in landing) + f'<xhtml:link rel="alternate" hreflang="x-default" href="{SITE}"/>'
(here.parent / "sitemap.xml").write_text(
    '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n'
    + "".join(f"<url><loc>{u}</loc>{alt}</url>\n" for u in urls) + "</urlset>\n", encoding="utf-8")
(here.parent / "robots.txt").write_text(f"User-agent: *\nAllow: /\n\nSitemap: {SITE}sitemap.xml\n", encoding="utf-8")
print(f"sitemap.xml: {len(urls)} adrese")

h = hashlib.sha256((root + dump(landing)).encode("utf-8"))
for chunk in generated_lang_bytes:
    h.update(chunk)
ver = h.hexdigest()[:12]
sw = (here / "sw.src.js").read_text(encoding="utf-8").replace("__VER__", ver)
assert "__VER__" not in sw
(here.parent / "sw.js").write_text(sw, encoding="utf-8")
print(f"sw.js: cache jl-{ver} ({len(EXTRA_LANGS)} fișiere lang/*.json)")
