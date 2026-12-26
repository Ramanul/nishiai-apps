// Real-user checks for Table Exporter: loads the extension, clicks its toolbar icon on a page and
// reads what the user gets. Private headless browser, ephemeral port, clipboard never touched.
// Usage: node chrome-extensions/test_table_exporter.mjs [path/to/extension]
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import { launch, report, waitFor } from "./cdp.mjs";

const here = import.meta.dirname;
const extension = path.resolve(process.argv[2] ?? path.join(here, "table-exporter"));
const PAGES = {
  "/tables": readFileSync(path.join(here, "../store/demo/tables.html"), "utf8"),
  "/cells": `<!doctype html><meta charset="utf-8"><table>
    <tr><th>Oraș</th><th>Preț</th><th>Notă</th></tr>
    <tr><td>Timișoara</td><td>1.234,50</td><td>"ieftin", zice</td></tr>
    <tr><td>Arad; centru</td><td>-0.8%</td><td>=1+1</td></tr></table>`,
  "/merged": `<!doctype html><meta charset="utf-8"><table>
    <thead><tr><th rowspan="2">Oraș</th><th colspan="2">Preț</th></tr><tr><th>Min</th><th>Max</th></tr></thead>
    <tbody><tr><td rowspan="2">Timișoara</td><td>10</td><td>20</td></tr><tr><td>11</td><td>21</td></tr>
    <tr><td>Arad</td><td></td><td>-</td></tr></tbody>
    <tfoot><tr><td colspan="2">Total</td><td>46</td></tr></tfoot></table><table><tr><td></td></tr></table>`,
  "/amounts": `<!doctype html><meta charset="utf-8"><table><tr><td>-$50</td><td>-€1,200</td><td>-5 lei</td><td>+6.7%</td>
    <td>-</td></tr><tr><td>-2+3+cmd|' /C calc'!A0</td><td>-A1</td><td>+SUM(1)</td><td>@SUM(1)</td><td>=1+1</td></tr></table>`,
  "/nested": `<!doctype html><meta charset="utf-8"><table><tr><td>Menu</td><td><table><tr><th>City</th><th>Code</th></tr>
    <tr><td>Arad<span style="display:none">0099</span></td><td>00310</td></tr></table></td></tr></table>`,
  "/long": `<!doctype html><meta charset="utf-8"><table>${Array.from({ length: 5000 },
    (_, i) => `<tr><td>${i}</td><td>row ${i}</td><td>${i * 2}</td></tr>`).join("")}</table>`,
  "/empty": "<!doctype html><p>No tables here.</p>",
};
const csv = (sep) => [
  ['"Oraș"', '"Preț"', '"Notă"'],
  ['"Timișoara"', '"1.234,50"', '"""ieftin"", zice"'],
  ['"Arad; centru"', '"-0.8%"', '"\'=1+1"'],
].map((row) => row.join(sep)).join("\r\n");
const PASTED = [
  ["Oraș", "Preț", "Notă"],
  ["Timișoara", "1.234,50", '"""ieftin"", zice"'],
  ["Arad; centru", "-0.8%", "'=1+1"],
].map((row) => row.join("\t")).join("\r\n");

const server = createServer((req, res) => {
  const body = PAGES[req.url];
  res.writeHead(body ? 200 : 404, { "content-type": "text/html; charset=utf-8" }).end(body ?? "");
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await launch({ args: ["--lang=en-US"] });
const { id } = await browser.send("Extensions.loadUnpacked", { path: extension });

// Opens the page, clicks the toolbar icon and hands the popup to the check once the scan is over.
const afterClick = (url, check) => async () => {
  const page = await browser.open(url);
  const popup = await browser.clickIcon(id, page);
  // A popup that is still opening or reloading has no status element yet, or no document at all.
  popup.scanned = () => waitFor(() => popup.run(() => {
    const text = document.getElementById("status")?.textContent;
    return document.readyState === "complete" && text && text !== "Scanning page…";
  }).catch(() => false), "the end of the scan", 10000);
  popup.reload = async () => {
    await popup.run(() => { window.stale = true; });
    await popup.call("Page.reload");
    await waitFor(() => popup.run(() => !window.stale).catch(() => false), "the popup to reload");
    await popup.scanned();
  };
  try {
    await popup.scanned();
    return await check(popup);
  } finally {
    await popup.close();
    await page.close();
  }
};
const copied = (popup) => popup.run(async () => {
  let text;
  navigator.clipboard.writeText = async (value) => { text = value; };
  document.getElementById("copy").click();
  await new Promise((resolve) => setTimeout(resolve));
  return text;
});
const same = (got, expected) => (got === expected ? "" : `got ${JSON.stringify(got)}`);
const downloaded = async (popup) => {
  await popup.run(() => document.getElementById("download").click());
  return (await browser.download()).data.toString("utf8");
};
const choose = (popup, value) => popup.run((sep) => {
  const select = document.getElementById("separator");
  select.value = sep;
  select.dispatchEvent(new Event("change"));
}, value);

let code = 1;
try {
  code = await report({
    "counts the tables on the page": afterClick(`${origin}/tables`, async (popup) =>
      same(await popup.run(() => document.getElementById("status").textContent), "Found 3 tables on 127.0.0.1.")),

    "downloads text, numbers and quotes unchanged": afterClick(`${origin}/cells`, async (popup) =>
      same(await downloaded(popup), `\uFEFF${csv(",")}`)),

    "copied cells paste into separate columns": afterClick(`${origin}/cells`, async (popup) =>
      same(await copied(popup), PASTED)),

    "merged cells keep every value in its own column": afterClick(`${origin}/merged`, async (popup) =>
      same(await copied(popup), ["Oraș\tPreț\t", "\tMin\tMax", "Timișoara\t10\t20", "\t11\t21", "Arad\t\t-",
        "Total\t\t46"].join("\r\n"))),

    "amounts stay numbers and formulas become text": afterClick(`${origin}/amounts`, async (popup) =>
      same(await copied(popup), ["-$50\t-€1,200\t-5 lei\t+6.7%\t-",
        "'-2+3+cmd|' /C calc'!A0\t'-A1\t'+SUM(1)\t'@SUM(1)\t'=1+1"].join("\r\n"))),

    "a table inside a table can be picked alone, without its hidden text": afterClick(`${origin}/nested`, async (popup) => {
      await popup.run(() => { document.getElementById("which").value = "1"; });
      return same(await copied(popup), "City\tCode\r\nArad\t00310");
    }),

    "all the rows of a long table are copied": afterClick(`${origin}/long`, async (popup) => {
      const rows = (await copied(popup)).split("\r\n");
      return same(`${rows.length} ${rows[0]} ${rows.at(-1)}`, "5000 0\trow 0\t0 4999\trow 4999\t9998");
    }),

    "blocked copying is reported": afterClick(`${origin}/cells`, (popup) => popup.run(async () => {
      navigator.clipboard.writeText = () => Promise.reject(new Error("blocked"));
      document.getElementById("copy").click();
      await new Promise((resolve) => setTimeout(resolve));
      const said = `${document.getElementById("status").textContent} ${document.getElementById("copy").textContent}`;
      return said.includes("blocked copying") && !said.includes("Copied") ? "" : said;
    })),

    "one table can be picked": afterClick(`${origin}/tables`, async (popup) => {
      const picked = await popup.run(() => {
        const which = document.getElementById("which");
        which.value = "1";
        return `${which.checkVisibility()} ${which.selectedOptions[0].text}`;
      });
      return same(picked, "true 2. SKU, Product, Units (4 rows)")
        || same((await copied(popup)).split("\r\n").length, 4);
    }),

    "semicolon is the default where the comma is a decimal mark": afterClick(`${origin}/cells`, async (popup) => {
      await popup.call("Emulation.setLocaleOverride", { locale: "ro-RO" });
      await popup.reload();
      return same(await downloaded(popup), `\uFEFF${csv(";")}`);
    }),

    "the chosen separator is used and remembered": afterClick(`${origin}/cells`, async (popup) => {
      await choose(popup, ";");
      const first = await downloaded(popup);
      await popup.reload();
      const second = await downloaded(popup);
      await choose(popup, ",");
      return same(first, `\uFEFF${csv(";")}`) || same(second, first);
    }),

    "a page that cannot be read says so": afterClick("chrome://version", async (popup) => {
      const text = await popup.run(() => document.getElementById("status").textContent);
      return /can.t be read/.test(text) ? "" : `says "${text}"`;
    }),

    "a page without tables says so": afterClick(`${origin}/empty`, (popup) => popup.run(() => {
      const text = document.getElementById("status").textContent;
      const enabled = document.querySelectorAll("button:enabled").length;
      return text === "No tables found on 127.0.0.1." && !enabled ? "" : `says "${text}", ${enabled} buttons enabled`;
    })),

    "no outdated version is shown": afterClick(`${origin}/empty`, (popup) => popup.run(() => {
      const shown = document.body.innerText.match(/\bv(\d[\d.]*)/)?.[1];
      const { version } = chrome.runtime.getManifest();
      return !shown || shown === version ? "" : `shows ${shown}, is ${version}`;
    })),

    "the feedback link leads to this extension and hides outside the store": afterClick(`${origin}/empty`, (popup) =>
      popup.run(() => {
        const link = document.getElementById("feedback");
        if (!link) return "no link";
        return !link.checkVisibility() && link.href.endsWith(chrome.runtime.id) ? "" : `hidden=${link.hidden} ${link.href}`;
      })),

    "zero script errors": async () => browser.errors.slice(0, 3).join(" | "),
  });
} finally {
  await browser.close();
  server.close();
}
process.exit(code);
