// Verifică regex-ul IN_APP extras din codul real (src/index.src.html), fără browser.
// Rulare: node tests/test_inapp_ua.mjs   (din folderul jocul-linistii)
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = readFileSync(join(root, "src", "index.src.html"), "utf8");
const m = src.match(/const IN_APP=\/(.+)\/i\.test\(navigator\.userAgent\);/);
if (!m) { console.error("FAIL: nu găsesc const IN_APP în index.src.html"); process.exit(1); }
const re = new RegExp(m[1], "i");

const inApp = {
  "Facebook Android": "Mozilla/5.0 (Linux; Android 13; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/440.0.0.35.108;]",
  "Facebook iOS": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/21C62 [FBAN/FBIOS;FBAV/445.0.0.30.113;FBBV/57]",
  "Instagram iOS": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/21C62 Instagram 315.0.0.30.109",
  "TikTok Android": "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36 musical_ly_2023 BytedanceWebview/d8a21c6",
  "TikTok iOS (Bytedance)": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/21C62 BytedanceWebview/d8a21c6 ByteLocale/ro-RO",
  "Android WebView": "Mozilla/5.0 (Linux; Android 13; Pixel 7 Build/TQ3A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36",
  "Snapchat": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 Mobile/21C62 Snapchat/12.70.0.35",
  "Line": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/21C62 Safari Line/13.9.0",
};
const normal = {
  "Chrome Android": "Mozilla/5.0 (Linux; Android 13; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36",
  "Safari iPhone": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Mobile/15E148 Safari/604.1",
  "Chrome iOS": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/120.0.6099.119 Mobile/15E148 Safari/604.1",
  "Firefox Android": "Mozilla/5.0 (Android 13; Mobile; rv:121.0) Gecko/121.0 Firefox/121.0",
  "Samsung Internet": "Mozilla/5.0 (Linux; Android 13; SAMSUNG SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/23.0 Chrome/115.0.0.0 Mobile Safari/537.36",
  "App cu pipeline/ în UA": "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36 Pipeline/2.1",
  "Chrome desktop": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
};

let pass = 0, fail = 0;
const check = (ok, msg) => { ok ? pass++ : fail++; console.log((ok ? "OK   " : "FAIL ") + msg); };
for (const [k, ua] of Object.entries(inApp)) check(re.test(ua), `${k}: detectat ca browser intern`);
for (const [k, ua] of Object.entries(normal)) check(!re.test(ua), `${k}: NU e marcat ca browser intern`);
check(/data-t="inApp"/.test(src) && /inApp:'Pentru ca microfonul și salvarea/.test(src) && /inApp:'For the microphone/.test(src), "banner + texte RO și EN prezente");
console.log(`PASS ${pass} FAIL ${fail}`);
process.exit(fail ? 1 : 0);
