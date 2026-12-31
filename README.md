# NISHIAI local-first products

![License](https://img.shields.io/github/license/Ramanul/nishiai-apps)

Small, local-first software products by NISHIAI (Alexandru Stanciu), including Luminița (bedtime web app), a Windows PDF-to-Excel tool, Chrome extensions, and an Android CSV viewer. No cloud, no telemetry, no uploads.

| Product | What it does | Status |
|---|---|---|
| [`pdf-batch-excel/`](pdf-batch-excel/) | Windows CLI: batch-convert PDF tables to one XLSX workbook + explicit error report (`ok` / `needs_ocr` / `error`). Hot-folder watcher included. | v0.2, tested (pytest 18/18 (suita adversarială include 10 valori-formulă)) |
| [`chrome-extensions/table-exporter/`](chrome-extensions/table-exporter/) | Chrome MV3 extension: export page tables to CSV. | tested E2E |
| [`chrome-extensions/cookie-decliner/`](chrome-extensions/cookie-decliner/) | Chrome MV3 extension: clicks "Reject all" on consent banners. | tested E2E |
| [`csv-viewer/`](csv-viewer/) | Android (Kotlin/Compose) CSV viewer: open from SAF, search/filter. | v1.0, tested on emulator |
| [Luminița · Glimmer](jocul-linistii/) | Bedtime web app for children (8 languages: RO/EN + ES/PT/ZH/HI/FR/DE): the light descends only while the child stays still and quiet; it illuminates 24 real constellations or 8 sleepy animals, each with a story. Microphone and motion are processed on-device only. Live: https://luminita.publimag.ro/ (free; backend moved to private repo `Ramanul/nishiai-internal`) | live, tested (E2E 112+ checks + Node 25/25) |

This repository contains products with **different licensing scopes** (see [`LICENSE-OVERVIEW.md`](LICENSE-OVERVIEW.md)):

- [`jocul-linistii/`](jocul-linistii/) — original materials licensed under **MIT** ([`jocul-linistii/LICENSE`](jocul-linistii/LICENSE)), already scoped to that folder (PR #41 / #42). Third-party assets keep their own licenses (`fonts/OFL-Nunito.txt`, d3-celestial BSD-3-Clause; see [`jocul-linistii/THIRD-PARTY-LICENSES.md`](jocul-linistii/THIRD-PARTY-LICENSES.md)).
- [`pdf-batch-excel/`](pdf-batch-excel/), [`chrome-extensions/`](chrome-extensions/), [`csv-viewer/`](csv-viewer/) — **PolyForm Shield License 1.0.0** (free for personal or internal business use; no competing products or resale; not an OSI open-source license).
- Internal/commercial folders (`jocul-linistii-licente/` and `servicii/`) were moved to the private repository `Ramanul/nishiai-internal`.

External code contributions are not accepted at this time.

## Verification before release

All five products go through the frozen acceptance matrix in
[`docs/VERIFICARE-PLAN.md`](docs/VERIFICARE-PLAN.md) before any store publication.
"100%" means: every case in the declared, frozen matrix passes — not "every website/invoice
in the world". Residual risks are written down per product in the same document.

Private (never committed here): real invoices, credentials, store-account paperwork.

## Support & terms

Contact: **andifreelancer2@gmail.com** · all products are free; nothing is sold. Full details: [`SUPPORT.md`](SUPPORT.md).

If one of them is useful to you, you can support the work here: <https://ko-fi.com/ramanul>. A bug report helps just as much.
