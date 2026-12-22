# TrueColumns — store listing

Fields in the order Partner Center (Microsoft Edge Add-ons) asks for them. Registration is free of charge.
Package: `store/dist/table-exporter-<version>.zip`, built with `python store/build_packages.py`.
Images: `store/assets/truecolumns/`, built with `node store/make_images.mjs`.
The same texts fit the Chrome Web Store, which costs 5 USD once.

## Availability

Visibility: Public. Markets: all.

## Properties

- **Category:** Productivity
- **Website:** leave empty
- **Support contact:** https://github.com/Ramanul/nishiai-apps/issues
- **Mature content:** no

## Privacy

**Single purpose:** Copies or exports the HTML tables of the page the user is viewing, for use in a spreadsheet.

**Permission justification**
- `activeTab`: temporary access only to the tab where the user clicks the extension icon, to read its tables.
- `scripting`: runs one function in that tab, after the click, which reads `<table>` elements and returns their text.

**Remote code:** No, I am not using remote code.

**Data usage:** nothing is collected; tick no data type and tick all three certifications.

**Privacy policy URL:** https://github.com/Ramanul/nishiai-apps/blob/main/store/table-exporter/PRIVACY.md

## Store listing, English

**Description** (250 to 10,000 characters):

TrueColumns takes the tables on a web page and puts them into your spreadsheet with every value in the right column.

How it works
1. Open a page that contains tables and click the TrueColumns icon.
2. Pick one table, or keep all of them.
3. Click "Copy for Excel or Sheets" and paste, or click "Download CSV".

Why it is different
- Merged cells are unfolded. Prices and dates never slide under the wrong heading.
- It works with European Excel. If your Excel expects semicolons instead of commas, switch once and TrueColumns remembers it.
- Text that looks like a formula (starting with =, +, - or @) stays text, so a web page cannot run a formula in your spreadsheet.
- Accents and non-Latin letters open correctly in Excel.

Privacy
- Everything happens in your browser. No data is sent anywhere, there are no analytics and no account.
- The extension reads a page only after you click its icon on that page.

Limits
- It reads real HTML tables. Grids built from other elements, tables inside embedded frames and tables in PDF files are not found.
- Browsers do not let extensions read their own built-in pages or the add-ons store.

**Extension logo:** `logo-300x300.png`
**Small promotional tile:** `promo-440x280.png`
**Screenshots:** `screenshot-1.png`, `screenshot-2.png`

**Search terms** (at most 7 terms and 21 words): table to csv · web table to excel · copy table · export table · google sheets · merged cells · csv

## Notes for certification

No account or settings are needed.
1. Open https://en.wikipedia.org/wiki/List_of_largest_cities and click the TrueColumns icon. It reports the number of tables.
2. Choose the second table, click "Copy for Excel or Sheets" and paste into a spreadsheet: 87 rows, 13 columns.
3. On a built-in browser page the popup explains that the page cannot be read. This is expected.
