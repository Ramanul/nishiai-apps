// Drives a private headless browser over a pipe. No port and no shared profile, so tests can run
// side by side and can never attach to a browser the user has open.
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

export const EDGE = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
export const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";

export async function waitFor(check, what, timeout = 15000) {
  const end = Date.now() + timeout;
  for (;;) {
    const value = await check();
    if (value) return value;
    if (Date.now() > end) throw new Error(`timed out waiting for ${what}`);
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}

export async function launch({ browser = [EDGE, CHROME].find(existsSync), args = [] } = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), "cdp-"));
  const downloads = path.join(dir, "downloads");
  const child = spawn(browser, [
    "--headless=new", "--remote-debugging-pipe", "--enable-unsafe-extension-debugging",
    `--user-data-dir=${path.join(dir, "profile")}`, "--no-first-run", "--no-default-browser-check",
    "--mute-audio", "--window-size=1280,900", ...args, "about:blank",
  ], { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] });
  const exited = new Promise((resolve) => child.once("exit", resolve));
  const [, , , input, output] = child.stdio;
  const pending = new Map();
  const errors = [];
  const names = new Map();
  const finished = [];
  let lastId = 0;
  let buffer = "";
  output.setEncoding("utf8");
  output.on("data", (chunk) => {
    const parts = (buffer + chunk).split("\0");
    buffer = parts.pop();
    for (const part of parts) {
      const msg = JSON.parse(part);
      if (msg.method === "Runtime.exceptionThrown") {
        const { text, exception } = msg.params.exceptionDetails;
        errors.push(exception?.description ?? text);
      }
      if (msg.method === "Browser.downloadWillBegin") names.set(msg.params.guid, msg.params.suggestedFilename);
      if (msg.method === "Browser.downloadProgress" && msg.params.state === "completed") finished.push(msg.params.guid);
      const call = pending.get(msg.id);
      if (!call) continue;
      pending.delete(msg.id);
      clearTimeout(call.timer);
      if (msg.error) call.reject(new Error(`${call.method}: ${msg.error.message}`));
      else call.resolve(msg.result);
    }
  });
  const send = (method, params = {}, sessionId = undefined) => new Promise((resolve, reject) => {
    const id = ++lastId;
    const timer = setTimeout(() => reject(new Error(`${method}: no answer in 30 s`)), 30000);
    pending.set(id, { resolve, reject, method, timer });
    input.write(`${JSON.stringify({ id, method, params, sessionId })}\0`);
  });

  const attach = async (targetId) => {
    const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
    const call = (method, params) => send(method, params, sessionId);
    await call("Runtime.enable");
    await call("Page.enable");
    const run = async (fn, ...params) => {
      const { result, exceptionDetails } = await call("Runtime.evaluate", {
        expression: `(${fn})(...${JSON.stringify(params)})`,
        awaitPromise: true, returnByValue: true, userGesture: true,
      });
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
      return result.value;
    };
    return { targetId, call, run, close: () => send("Target.closeTarget", { targetId }) };
  };

  await send("Browser.setDownloadBehavior", { behavior: "allowAndName", downloadPath: downloads, eventsEnabled: true });
  return {
    send, attach, errors,
    async open(url) {
      const { targetId } = await send("Target.createTarget", { url });
      const page = await attach(targetId);
      await waitFor(() => page.run(() => document.readyState === "complete" && location.href !== "about:blank"), url);
      return page;
    },
    // Clicks an extension's toolbar icon on a page, the way a user does, and attaches to its popup.
    async clickIcon(id, page) {
      const list = async (filter) => (await send("Target.getTargets", { filter })).targetInfos;
      const find = async () => (await list([{}]))
        .find(({ type, url }) => type !== "tab" && url.startsWith(`chrome-extension://${id}/popup.html`));
      const href = await page.run(() => location.href);
      const tab = (await list([{ type: "tab" }])).find(({ url }) => url === href);
      await send("Extensions.triggerAction", { id, targetId: tab.targetId });
      const popup = await attach((await waitFor(find, "the popup")).targetId);
      return {
        ...popup,
        async close() {
          await popup.close().catch(() => {});
          await waitFor(async () => !(await find()), "the popup to close");
        },
      };
    },
    async download() {
      const guid = await waitFor(() => finished.shift(), "a download");
      return { name: names.get(guid), data: readFileSync(path.join(downloads, guid)) };
    },
    async close() {
      send("Browser.close").catch(() => {});
      const quit = await Promise.race([exited.then(() => true), new Promise((r) => setTimeout(r, 5000, false))]);
      if (!quit) try { execFileSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" }); } catch {}
      rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    },
  };
}

// Runs named checks one after another and prints them sorted, so the report never depends on timing.
export async function report(checks) {
  const lines = [];
  for (const [name, check] of Object.entries(checks)) {
    try {
      const problem = await check();
      lines.push([name, problem ? `FAIL  ${name}: ${problem}` : `PASS  ${name}`]);
    } catch (error) {
      lines.push([name, `FAIL  ${name}: ${error.message.split("\n")[0]}`]);
    }
  }
  lines.sort(([a], [b]) => (a < b ? -1 : 1)).forEach(([, line]) => console.log(line));
  const failed = lines.filter(([, line]) => line.startsWith("FAIL")).length;
  console.log(failed ? `RESULT: ${failed} of ${lines.length} failed` : `RESULT: all ${lines.length} passed`);
  return failed ? 1 : 0;
}
