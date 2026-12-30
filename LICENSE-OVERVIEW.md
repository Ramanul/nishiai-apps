# Licensing Overview — `Ramanul/nishiai-apps`

This monorepo intentionally has **no single root `LICENSE`** because its folders carry different licensing scopes:

| Folder | License | Summary |
|---|---|---|
| `jocul-linistii/` | **MIT** ([`jocul-linistii/LICENSE`](jocul-linistii/LICENSE)) | Scoped to original materials in `jocul-linistii/` (already published in PR #41 and validated by `.github/workflows/validate-luminita-license.yml`). Third-party assets keep their own licenses (`fonts/` Nunito OFL 1.1; `src/constellations.json` d3-celestial BSD-3-Clause). |
| `pdf-batch-excel/` | **PolyForm Shield 1.0.0** ([`pdf-batch-excel/LICENSE`](pdf-batch-excel/LICENSE)) | Free for personal and internal business use; no competing products or resale. Source-available (not OSI open source). Dependencies: `pdfplumber` (MIT), `openpyxl` (MIT). |
| `chrome-extensions/` (`table-exporter/`, `cookie-decliner/`) | **PolyForm Shield 1.0.0** ([`chrome-extensions/LICENSE`](chrome-extensions/LICENSE)) | Free for personal and internal business use; no competing products or resale. Source-available (not OSI open source). Pure vanilla JS (no third-party libraries). |
| `csv-viewer/` | **PolyForm Shield 1.0.0** ([`csv-viewer/LICENSE`](csv-viewer/LICENSE)) | Free for personal and internal business use; no competing products or resale. Source-available (not OSI open source). Dependencies: AndroidX / Jetpack Compose / Material3 (Apache-2.0). Note: F-Droid requires an OSI-approved license; Google Play does not. |
| `jocul-linistii-licente/` | **All Rights Reserved** ([`jocul-linistii-licente/LICENSE`](jocul-linistii-licente/LICENSE)) | Proprietary Cloudflare Worker + D1 backend. Staged for migration to a private repository. |
| `servicii/` | **All Rights Reserved** ([`servicii/LICENSE`](servicii/LICENSE)) | Proprietary commercial service offers/templates and synthetic demo. Staged for migration to a private repository. |

## Important Notes

- Trademarks and brand names (including `NISHIAI`, `Luminița` / `Glimmer`) are not granted by any code license.
- Software is provided *as is*, without warranties.
- External code contributions are not accepted at this time.
- **Note for Alexandru:** `jocul-linistii/LICENSE` (MIT) was already merged on `origin/main` (commit `e4d4898`, PR #41) prior to this branch. Published MIT grants cannot be revoked retroactively for already-published versions. Keeping it untouched preserves CI (`.github/workflows/validate-luminita-license.yml`).
