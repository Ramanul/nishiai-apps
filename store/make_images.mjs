// Store images for TrueColumns and Sixteen Lamps, captured from the real products.
// Usage: node store/make_images.mjs
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { launch, waitFor } from "../chrome-extensions/cdp.mjs";

const root = path.join(import.meta.dirname, "..");
const columns = path.join(root, "store/assets/truecolumns");
const lamps = path.join(root, "store/assets/sixteen-lamps");
for (const dir of [columns, lamps]) mkdirSync(dir, { recursive: true });

const DEMO = `<!doctype html><meta charset="utf-8"><title>Tickets</title>
<style>body{margin:0;font:19px system-ui;background:#f6f7f9;color:#1d2733}header{background:#1d2733;color:#fff;padding:20px 32px;font-weight:700}
main{padding:24px 32px}h2{font-size:22px;margin:0 0 14px}table{border-collapse:collapse;background:#fff;width:640px}
th,td{padding:11px 16px;border:1px solid #d9dee5;text-align:left}th{background:#eef2f6}</style>
<header>Riverside Tickets (demo data)</header><main><h2>Prices this week</h2><table>
<tr><th rowspan="2">City</th><th rowspan="2">Day</th><th colspan="2">Price</th></tr><tr><th>Min</th><th>Max</th></tr>
<tr><td rowspan="2">Lisbon</td><td>Friday</td><td>18.50</td><td>42.00</td></tr><tr><td>Saturday</td><td>24.00</td><td>55.00</td></tr>
<tr><td rowspan="2">Vienna</td><td>Friday</td><td>21.00</td><td>48.50</td></tr><tr><td>Saturday</td><td>27.50</td><td>61.00</td></tr></table></main>`;

const server = createServer((req, res) => res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(DEMO));
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const browser = await launch({ args: ["--lang=en-US", "--window-size=1500,1300", "--autoplay-policy=no-user-gesture-required"] });

const size = (page, width, height, mobile = false, deviceScaleFactor = 1) =>
  page.call("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor, mobile });
const shot = async (page, clip) => Buffer.from(
  (await page.call("Page.captureScreenshot", { format: "png", ...(clip && { clip: { ...clip, scale: 1 } }) })).data, "base64");
const uri = (png) => `data:image/png;base64,${png.toString("base64")}`;

async function render(html, width, height, file) {
  const page = await browser.open("data:text/html,<p>");
  await size(page, width, height);
  const { frameTree } = await page.call("Page.getFrameTree");
  await page.call("Page.setDocumentContent", { frameId: frameTree.frame.id, html });
  await page.run(async () => { await Promise.all([...document.images].map((image) => image.decode())); });
  writeFileSync(file, await shot(page));
  await page.close();
}

const CARD = `<style>*{box-sizing:border-box;margin:0}body{background:#0f1720;color:#e9eef5;font-family:system-ui;padding:56px 64px;overflow:hidden}
h1{font-size:46px;line-height:1.15;margin-bottom:12px}p{font-size:23px;color:#a9b8c9;margin-bottom:36px}
.row{display:flex;gap:40px;align-items:flex-start}img{border-radius:12px;box-shadow:0 18px 48px rgba(0,0,0,.45);display:block}
.sheet{border-collapse:collapse;background:#fff;color:#1d2733;font-size:22px}.sheet td,.sheet th{border:1px solid #cfd6de;padding:10px 18px;min-width:112px;height:48px;text-align:left}
.sheet th{background:#e8edf2;color:#5b6b7b;font-weight:500;text-align:center;min-width:52px}</style>`;

try {
  // TrueColumns: the page, the popup and the copied text all come from the running extension.
  const { id } = await browser.send("Extensions.loadUnpacked", { path: path.join(root, "chrome-extensions/table-exporter") });
  const page = await browser.open(`http://127.0.0.1:${server.address().port}/`);
  const popup = await browser.clickIcon(id, page);
  await waitFor(() => popup.run(() => !document.getElementById("copy")?.disabled).catch(() => false), "the scan");
  const found = await popup.run(() => ({ tables: JSON.stringify(pageTables), host: "tickets.example" }));
  const text = await popup.run(async () => {
    let copied;
    navigator.clipboard.writeText = async (value) => { copied = value; };
    document.getElementById("copy").click();
    await new Promise((resolve) => setTimeout(resolve));
    return copied;
  });
  await popup.close();
  // A headless popup never paints, so its picture is taken in a tab, with the tables it has just read.
  const view = await browser.open(`chrome-extension://${id}/popup.html?${new URLSearchParams(found)}`);
  await size(view, 304, 400);
  const box = await view.run(() => ({ x: 0, y: 0, width: 304, height: document.body.offsetHeight }));
  const popupShot = await shot(view, box);
  await view.close();
  await size(page, 704, 460);
  const pageShot = await shot(page);
  await page.close();
  const rows = text.split("\r\n").map((row) => row.split("\t"));
  const sheet = `<table class="sheet"><tr><th></th>${rows[0].map((_, i) => `<th>${"ABCD"[i]}</th>`).join("")}</tr>${rows
    .map((row, i) => `<tr><th>${i + 1}</th>${row.map((cell) => `<td>${cell}</td>`).join("")}</tr>`).join("")}</table>`;
  await render(`${CARD}<h1>Web tables into Excel or Google Sheets</h1><p>Click the icon, copy, paste. Or download a CSV file.</p>
    <div class="row"><img src="${uri(pageShot)}"><img src="${uri(popupShot)}" style="width:${box.width * 1.2}px"></div>`,
  1280, 800, path.join(columns, "screenshot-1.png"));
  await render(`${CARD}<h1>Every value stays in its own column</h1><p>Merged cells are unfolded, so prices never slide under the wrong heading.</p>
    <div class="row" style="align-items:center"><img src="${uri(pageShot)}" style="width:560px">${sheet}</div>`, 1280, 800, path.join(columns, "screenshot-2.png"));
  const icon = (px) => `<svg width="${px}" height="${px}" viewBox="0 0 30 30"><rect width="30" height="30" rx="6" fill="#1f5bd0"/>
    <g fill="#fff"><rect x="5" y="6" width="5" height="4"/><rect x="12.5" y="6" width="5" height="4"/><rect x="20" y="6" width="5" height="4"/></g>
    <g fill="#bcd3ff"><rect x="5" y="12" width="5" height="12"/><rect x="12.5" y="12" width="5" height="12"/><rect x="20" y="12" width="5" height="12"/></g></svg>`;
  await render(`<style>*{margin:0}</style>${icon(300)}`, 300, 300, path.join(columns, "logo-300x300.png"));
  await render(`${CARD}<style>body{padding:44px 36px}h1{font-size:40px;margin:16px 0 8px}p{font-size:19px;margin:0}</style>${icon(76)}
    <h1>TrueColumns</h1><p>Web tables, straight into your spreadsheet</p>`, 440, 280, path.join(columns, "promo-440x280.png"));

  // Sixteen Lamps: pictures of the running instrument, each one stopped in the middle of a beat.
  const play = async (style, step, width, height, { mobile = false, scale = 1, css = "", clip } = {}) => {
    const page = await browser.open(pathToFileURL(path.join(root, "sixteen-lamps/index.html")).href);
    await size(page, width, height, mobile, scale);
    await page.call("Emulation.setScrollbarsHidden", { hidden: true });
    await page.call("Runtime.evaluate", { awaitPromise: true, expression: `new Promise((done) => {
      document.head.insertAdjacentHTML("beforeend", ${JSON.stringify(`<style>${css}</style>`)});
      loadPreset("${style}");
      btnPlay.click();
      wordsUntil = 0; // the board shows the sound, not the name of the style
      glow.fill(0);
      const light = highlightStep;
      highlightStep = (step, bar) => {
        light(step, bar);
        if (bar < 1 || step !== ${step}) return;
        for (const pulse of [...logo.getAnimations(), ...room.getAnimations()]) { pulse.pause(); pulse.currentTime = 0; }
        clearInterval(schedTimer);
        highlightStep = () => {};
        setTimeout(() => { // by now the beat has filled the board
          for (let i = 0; i < 8; i++) frame(performance.now());
          frame = () => {};
          done();
        }, 70);
      };
    })` });
    const png = await shot(page, clip);
    await page.close();
    return png;
  };
  writeFileSync(path.join(lamps, "screenshot-1.png"), await play("house", 4, 1280, 960));
  writeFileSync(path.join(lamps, "screenshot-2.png"), await play("trap", 8, 1280, 960, { scale: 2, clip: { x: 70, y: 20, width: 640, height: 470 } }));
  const phones = [await play("house", 4, 375, 812, { mobile: true, scale: 2 }),
    await play("dnb", 8, 375, 812, { mobile: true, scale: 2, css: "body{margin-top:-1500px}" })];
  await render(`<style>*{margin:0}body{display:flex;gap:70px;justify-content:center;align-items:center;height:940px;background:radial-gradient(60% 70% at 50% 40%,#3a2818,#0c0a09)}
    img{height:860px;border-radius:34px;border:9px solid #060505;box-shadow:0 30px 60px #000c}</style>${phones.map((png) => `<img src="${uri(png)}">`).join("")}`,
  1280, 940, path.join(lamps, "screenshot-3.png"));
  writeFileSync(path.join(lamps, "cover-630x500.png"), await play("house", 4, 630, 500, { css: `body{padding:0}.cabinet,.plate{height:500px;border-radius:0}
    .cabinet{padding:0;background:none}.cabinet::before,.cabinet::after,.screw,.strip,.keybed,footer,.transport,.top>div,.end,.ruler,.trow>b{display:none!important}
    .plate{padding:34px 42px}.top{display:block}.brand span{font-size:29px;margin:0 0 16px 5px}.brand svg{width:416px}#logo{opacity:1}.grid{margin-top:32px}
    .trow{grid-template-columns:repeat(4,minmax(0,1fr));height:35px;padding:0;column-gap:14px}.four{height:auto}.cell{width:28px}` }));
} finally {
  await browser.close();
  server.close();
}
