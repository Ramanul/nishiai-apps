// Popup: reads the tables of the active tab and hands them over as CSV or as text to paste.
const ui = Object.fromEntries(["status", "which", "download", "separator", "copy", "feedback"]
  .map((id) => [id, document.getElementById(id)]));
let pageTables = [];
let pageHost = "";

// OWASP: cells starting with = + - @ (or tab / carriage return) would execute as formulas in
// Excel/LibreOffice. Prefixing with ' keeps the literal text visible instead of an active formula.
// A lone "-" and plain amounts such as -0.8%, -$50 or -5 lei are left alone, so they stay numbers.
function safe(cell) {
  const text = String(cell ?? "");
  const isAmount = /^[+-]\s?\p{Sc}?\s?\d[\d.,\s]*(%|\p{Sc}|\p{L}{1,3})?$/u.test(text);
  return /^[=+\-@\t\r]./.test(text) && !isAmount ? `'${text}` : text;
}
const quoted = (text) => `"${text.replace(/"/g, '""')}"`;

function toCSV(rows, separator = ",") {
  return rows.map((row) => row.map((cell) => quoted(safe(cell))).join(separator)).join("\r\n");
}

// Spreadsheets split pasted text on tabs, not on commas. Only a cell that starts with a quote needs
// quoting, because Excel would drop that quote.
function toPaste(rows) {
  const plain = (text) => (text.startsWith('"') ? quoted(text) : text);
  return rows.map((row) => row.map((cell) => plain(safe(cell))).join("\t")).join("\r\n");
}

// Exposed for automated testing.
window.__buildCSV = toCSV;

// Runs inside the page. Merged cells: the value stays in the first covered position and the others
// are empty, so every value keeps its own column (same result as unmerging in Excel).
function readTables() {
  const text = (cell) => (cell.innerText ?? "").replace(/\s+/g, " ").trim();
  const toGrid = (table) => {
    const grid = [...table.rows].map(() => []);
    [...table.rows].forEach((tr, r) => {
      const rowsLeft = tr.parentElement.rows.length - tr.sectionRowIndex;
      let c = 0;
      for (const cell of tr.cells) {
        while (grid[r][c] !== undefined) c++;
        const height = Math.min(cell.rowSpan || rowsLeft, rowsLeft);
        for (let dr = 0; dr < height; dr++) {
          for (let dc = 0; dc < cell.colSpan; dc++) grid[r + dr][c + dc] = dr || dc ? "" : text(cell);
        }
        c += cell.colSpan;
      }
    });
    return grid.map((row) => Array.from(row, (value) => value ?? ""));
  };
  const tables = [...document.querySelectorAll("table")].map(toGrid);
  return { host: location.hostname, tables: tables.filter((grid) => grid.some((row) => row.some(Boolean))) };
}

async function getTargetTabId() {
  const params = new URLSearchParams(location.search);
  if (params.has("src")) return Number(params.get("src")); // test hook
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab?.id;
}

function tableName(table, i) {
  const heading = table.find((row) => row.some(Boolean)).filter(Boolean).join(", ");
  const short = heading.length > 40 ? `${heading.slice(0, 40)}…` : heading;
  return `${i + 1}. ${short} (${table.length} row${table.length > 1 ? "s" : ""})`;
}

function show() {
  const n = pageTables.length;
  ui.status.textContent = n
    ? `Found ${n} table${n > 1 ? "s" : ""} on ${pageHost}.`
    : `No tables found on ${pageHost}.`;
  ui.which.replaceChildren(
    new Option(`All ${n} tables`, ""),
    ...pageTables.map((table, i) => new Option(tableName(table, i), i)),
  );
  ui.which.hidden = n < 2;
  ui.download.disabled = ui.copy.disabled = !n;
}

async function scan() {
  const params = new URLSearchParams(location.search);
  if (params.has("tables")) {
    // test hook: injecteaza tabele fara executeScript (fara user gesture in tab)
    pageTables = JSON.parse(params.get("tables"));
    pageHost = params.get("host") || "test.local";
    return show();
  }
  try {
    const target = { tabId: await getTargetTabId() };
    const [{ result }] = await chrome.scripting.executeScript({ target, func: readTables });
    pageTables = result.tables;
    pageHost = result.host;
  } catch {
    ui.status.textContent = "This page can't be read: browsers keep extensions out of their own pages "
      + "and stores. Try a normal web page.";
    return undefined;
  }
  return show();
}

function selectedRows() {
  const tables = ui.which.value ? [pageTables[ui.which.value]] : pageTables;
  return tables.flatMap((table, i) => (i ? [[], ...table] : table));
}

// Excel expects ";" between columns wherever the comma is the decimal mark, which is most of Europe.
ui.separator.value = localStorage.getItem("separator") ?? ((1.1).toLocaleString().includes(",") ? ";" : ",");
ui.separator.addEventListener("change", () => localStorage.setItem("separator", ui.separator.value));

ui.download.addEventListener("click", () => {
  const csv = "\uFEFF" + toCSV(selectedRows(), ui.separator.value);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `tables-${pageHost || "page"}.csv`;
  a.click();
});

ui.copy.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(toPaste(selectedRows()));
  } catch {
    ui.status.textContent = "The browser blocked copying. Use Download CSV instead.";
    return;
  }
  ui.copy.textContent = "Copied. Now paste it";
  setTimeout(() => (ui.copy.textContent = "Copy for Excel or Sheets"), 1500);
});

// Only a copy installed from the store has a page where people can write.
ui.feedback.href = `https://microsoftedge.microsoft.com/addons/detail/${chrome.runtime.id}`;
ui.feedback.hidden = !chrome.runtime.getManifest().update_url;

scan();
