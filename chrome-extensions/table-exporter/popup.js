// Table Exporter popup — collects tables from the active tab and exports CSV.
let pageTables = [];
let pageHost = "";

function toCSV(rows) {
  // OWASP: cells starting with = + - @ (or tab / carriage return) would execute as formulas in
  // Excel/LibreOffice. Prefixing with ' keeps the literal text visible instead of an active formula.
  // Plain numbers such as -0.8% or +6.7% are left alone so they stay numbers in the spreadsheet.
  const isPlainNumber = (s) => /^[+-]?\d[\d.,\s]*%?$/.test(s);
  const safe = (cell) => {
    let s = String(cell ?? "").replace(/"/g, '""');
    if (/^[=+\-@\t\r]/.test(s) && !isPlainNumber(s)) s = `'${s}`;
    return `"${s}"`;
  };
  return rows.map((row) => row.map(safe).join(",")).join("\r\n");
}

// Exposed for automated testing.
window.__buildCSV = toCSV;

async function getTargetTabId() {
  const params = new URLSearchParams(location.search);
  if (params.has("src")) return Number(params.get("src")); // test hook
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab ? tab.id : null;
}

async function scan() {
  const status = document.getElementById("status");
  const params = new URLSearchParams(location.search);
  if (params.has("tables")) {
    // test hook: injecteaza tabele fara executeScript (fara user gesture in tab)
    pageTables = JSON.parse(params.get("tables"));
    pageHost = params.get("host") || "test.local";
    const n = pageTables.length;
    status.textContent = `Found ${n} table${n > 1 ? "s" : ""} on ${pageHost}.`;
    document.getElementById("download").disabled = !n;
    document.getElementById("copy").disabled = !n;
    return;
  }
  const tabId = await getTargetTabId();
  if (tabId == null) {
    status.textContent = "No active tab (browser pages can't be scanned).";
    return;
  }
  const [res] = await chrome.scripting.executeScript({
    target: { tabId },
    func: () => {
      const tables = [...document.querySelectorAll("table")];
      const text = (cell) => (cell.innerText ?? "").replace(/\s+/g, " ").trim();
      // Merged cells: the value stays in the first covered position and the others are empty,
      // so every value keeps its own column (same result as unmerging in Excel).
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
      return { host: location.hostname, tables: tables.map(toGrid) };
    },
  });
  pageTables = res.result.tables;
  pageHost = res.result.host;
  const n = pageTables.length;
  status.textContent = n
    ? `Found ${n} table${n > 1 ? "s" : ""} on ${pageHost}.`
    : `No tables found on ${pageHost}.`;
  document.getElementById("download").disabled = !n;
  document.getElementById("copy").disabled = !n;
}

function allRows() {
  const rows = [];
  pageTables.forEach((table, i) => {
    if (i > 0) rows.push([]);
    rows.push(...table);
  });
  return rows;
}

document.getElementById("download").addEventListener("click", () => {
  const csv = "\uFEFF" + toCSV(allRows());
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `tables-${pageHost || "page"}.csv`;
  a.click();
});

document.getElementById("copy").addEventListener("click", async () => {
  await navigator.clipboard.writeText(toCSV(allRows()));
  document.getElementById("copy").textContent = "Copied!";
  setTimeout(() => (document.getElementById("copy").textContent = "Copy to clipboard"), 1500);
});

scan();
