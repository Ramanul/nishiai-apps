"""Construiește index.html din index.src.html + constellations.json + stories.json (fără dependențe)."""
import hashlib, json, pathlib, sys
here = pathlib.Path(__file__).parent
cons = json.loads((here / "constellations.json").read_text(encoding="utf-8"))
cons += json.loads((here / "animals.json").read_text(encoding="utf-8"))  # animalele care dorm, după constelații (indicii constelațiilor rămân aceiași)
stories = json.loads((here / "stories.json").read_text(encoding="utf-8"))
missing = [c["id"] for c in cons if c["id"] not in stories or not all(stories[c["id"]][l]["t"] and stories[c["id"]][l]["f"] for l in ("ro", "en"))]
if missing:
    sys.exit(f"Lipsesc povești pentru: {missing}")
src = (here / "index.src.html").read_text(encoding="utf-8")
dump = lambda o: json.dumps(o, ensure_ascii=False, separators=(",", ":"))
out = src.replace("__CONS__", dump(cons)).replace("__STORIES__", dump(stories))
assert "__CONS__" not in out and "__STORIES__" not in out
(here.parent / "index.html").write_text(out, encoding="utf-8")
print(f"index.html: {len(out)} bytes, {sum(1 for c in cons if not c.get('a'))} constelații, {sum(1 for c in cons if c.get('a'))} animale")
ver = hashlib.sha256(out.encode("utf-8")).hexdigest()[:12]
sw = (here / "sw.src.js").read_text(encoding="utf-8").replace("__VER__", ver)
assert "__VER__" not in sw
(here.parent / "sw.js").write_text(sw, encoding="utf-8")
print(f"sw.js: cache jl-{ver}")
