"""Merged cells (rowspan/colspan) must keep every value under its own column.

Runs the real extraction function from popup.js in a headless browser on a crafted page.
Usage: python test_merged_cells.py [path/to/popup.js]
"""
import html
import json
import pathlib
import re
import subprocess
import sys
import tempfile

BROWSERS = [
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
]
PAGE = """<!doctype html><meta charset="utf-8">
<table>
<thead><tr><th rowspan="2">Oraș</th><th colspan="2">Preț</th></tr><tr><th>Min</th><th>Max</th></tr></thead>
<tbody><tr><td rowspan="2">Timișoara</td><td>10</td><td>20</td></tr><tr><td>11</td><td>21</td></tr>
<tr><td>Arad, "centru"</td><td></td><td>5</td></tr></tbody>
<tfoot><tr><td colspan="2">Total</td><td>46</td></tr></tfoot>
</table>
<pre id="out"></pre><script>const scan = @@SCAN@@;
document.getElementById("out").textContent = JSON.stringify(scan().tables[0]);</script>"""
EXPECTED = [
    ["Oraș", "Preț", ""],
    ["", "Min", "Max"],
    ["Timișoara", "10", "20"],
    ["", "11", "21"],
    ['Arad, "centru"', "", "5"],
    ["Total", "", "46"],
]


def run(popup: pathlib.Path) -> list:
    source = popup.read_text(encoding="utf-8")
    scan = re.search(r"func: (\(\) => \{.*?\n    \}),\n  \}\);", source, re.S).group(1)
    browser = next(b for b in BROWSERS if pathlib.Path(b).exists())
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
        page = pathlib.Path(tmp) / "table.html"
        page.write_text(PAGE.replace("@@SCAN@@", scan), encoding="utf-8")
        args = [browser, "--headless=new", "--disable-gpu", f"--user-data-dir={tmp}/profile", "--dump-dom", page.as_uri()]
        dom = subprocess.run(args, capture_output=True, timeout=45).stdout.decode("utf-8")
    return json.loads(html.unescape(re.search(r'<pre id="out">(.*?)</pre>', dom, re.S).group(1)))


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    default = pathlib.Path(__file__).parent / "table-exporter" / "popup.js"
    got = run(pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else default)
    bad = [(i, g, e) for i, (g, e) in enumerate(zip(got, EXPECTED)) if g != e]
    for i, g, e in bad:
        print(f"row {i}: got {g} expected {e}")
    ok = not bad and len(got) == len(EXPECTED)
    print("PASS" if ok else "FAIL")
    sys.exit(0 if ok else 1)
