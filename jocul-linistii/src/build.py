"""Construiește index.html, lang/*.json și sw.js din surse (fără dependențe)."""
import hashlib, json, pathlib, sys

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

h = hashlib.sha256(out.encode("utf-8"))
for chunk in generated_lang_bytes:
    h.update(chunk)
ver = h.hexdigest()[:12]
sw = (here / "sw.src.js").read_text(encoding="utf-8").replace("__VER__", ver)
assert "__VER__" not in sw
(here.parent / "sw.js").write_text(sw, encoding="utf-8")
print(f"sw.js: cache jl-{ver} ({len(EXTRA_LANGS)} fișiere lang/*.json)")
