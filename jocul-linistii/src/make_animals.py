"""Construiește animals.json din animal_outlines.json: animale care dorm, desenate din stele pe conturul lor
(figuri desenate de noi, NU constelații reale). Conturul fiecărui animal vine dintr-o siluetă generată cu un model
de imagine Gemini și urmărită automat (OpenCV: contur exterior simplificat la ~36 de puncte), 30 nov 2026.
Rulare: python3 make_animals.py"""
import json, pathlib
here = pathlib.Path(__file__).parent
src = json.loads((here / "animal_outlines.json").read_text(encoding="utf-8"))
out = []
for fid, f in src.items():
    P = f["outline"]; n = len(P)
    xs = [p[0] for p in P]; ys = [p[1] for p in P]; x0, y0 = min(xs), min(ys); s = max(max(xs) - x0, max(ys) - y0)
    w, h = round((max(xs) - x0) / s, 3), round((max(ys) - y0) / s, 3)
    out.append({"id": fid, "ro": f["ro"], "en": f["en"], "z": 0, "a": 1, "w": w, "h": h,
                "p": [[round((x - x0) / s, 3), round((y - y0) / s, 3)] for x, y in P],
                "e": [[i, (i + 1) % n] for i in range(n)]})
(here / "animals.json").write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
print(f"animals.json: {len(out)} animale")
