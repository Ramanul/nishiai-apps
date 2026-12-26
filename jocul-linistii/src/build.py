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
(here.parent / "index.html").write_text(out, encoding="utf-8")
print(
    f"index.html: {len(out)} bytes, {sum(1 for c in cons if not c.get('a'))} constelații, "
    f"{sum(1 for c in cons if c.get('a'))} animale, {2 + len(EXTRA_LANGS)} limbi"
)

# Pagina scurtă a fiecărei limbi (/es/, /zh/…): WhatsApp și Facebook citesc de aici titlul și descrierea în limba linkului
# (nu rulează JavaScript), iar omul ajunge imediat în joc. Tot de aici vine numele aplicației instalate pe telefon.
landing = json.loads((here / "landing.json").read_text(encoding="utf-8"))
if tuple(landing) != ("ro", "en") + EXTRA_LANGS or any(not str(v).strip() for d in landing.values() for v in d.values()):
    sys.exit("landing.json: limbi sau texte lipsă")
base_manifest = json.loads((here.parent / "manifest.webmanifest").read_text(encoding="utf-8"))
for code, d in landing.items():
    tag = ui_extra[code]["meta"]["htmlLang"] if code in ui_extra else code
    e = {k: html.escape(v, quote=True) for k, v in d.items()}
    page = f"""<!DOCTYPE html>
<html lang="{tag}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{e['title']}</title>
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
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" type="image/png" sizes="192x192" href="../icons/icon-192.png">
<style>body{{margin:0;min-height:100vh;display:grid;place-items:center;background:#120a2e;font:20px system-ui,sans-serif}}a{{color:#e6f7ff;padding:24px}}</style>
<script>location.replace('../?lang={code}'+location.hash)</script>
</head>
<body><a href="../?lang={code}">{e['title']}</a></body>
</html>
"""
    (here.parent / code).mkdir(exist_ok=True)
    (here.parent / code / "index.html").write_text(page, encoding="utf-8")
    if code != "ro":  # româna rămâne în manifest.webmanifest, cel al aplicațiilor deja instalate
        man = {**base_manifest, "name": d["name"], "short_name": d["short"], "description": d["desc"], "lang": tag}
        (here.parent / f"manifest.{code}.webmanifest").write_text(json.dumps(man, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(f"{len(landing)} pagini de limbă, {len(landing) - 1} manifeste")

h = hashlib.sha256(out.encode("utf-8"))
for chunk in generated_lang_bytes:
    h.update(chunk)
ver = h.hexdigest()[:12]
sw = (here / "sw.src.js").read_text(encoding="utf-8").replace("__VER__", ver)
assert "__VER__" not in sw
(here.parent / "sw.js").write_text(sw, encoding="utf-8")
print(f"sw.js: cache jl-{ver} ({len(EXTRA_LANGS)} fișiere lang/*.json)")
