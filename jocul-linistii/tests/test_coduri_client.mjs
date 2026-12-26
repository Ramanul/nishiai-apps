import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { webcrypto } from 'node:crypto';

import { createHandler } from '../../jocul-linistii-licente/src/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const INDEX_HTML_PATH = path.resolve(__dirname, '..', 'index.html');
const WRANGLER_TOML_PATH = path.resolve(__dirname, '..', '..', 'jocul-linistii-licente', 'wrangler.toml');
const MIGRATION_PATH = path.resolve(
  __dirname,
  '..',
  '..',
  'jocul-linistii-licente',
  'migrations',
  '0001_init.sql'
);

const EXPECTED_API = 'https://jocul-linistii-licente.andifreelancer2.workers.dev';
const PROD_LEGACY_HASH = 'b382ffd92cad5ef7ed8a2ce64da1c2b378091bab1a1d5f87dba9d93822584639';
const ALLOWED_ORIGIN = 'https://ramanul.github.io';

const BUILT_HTML = fs.readFileSync(INDEX_HTML_PATH, 'utf8');
const MIGRATION_SQL = fs.readFileSync(MIGRATION_PATH, 'utf8');

function extractScript(html) {
  const matches = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  assert.ok(matches.length > 0, 'Built index.html must contain an inline <script> block');
  return matches.sort((a, b) => b.length - a.length)[0];
}

// Minimal deterministic DOM implementation sufficient to boot the built index.html script in Node vm.
class FakeElement {
  constructor(tag, id = '') {
    this.tagName = tag.toUpperCase();
    this.id = id;
    this.hidden = false;
    this.open = false;
    this.value = '';
    this.href = '';
    this.placeholder = '';
    this.className = '';
    this.dataset = {};
    this.attrs = {};
    this.style = {};
    this.children = [];
    this.nodes = [];
    this.listeners = new Map();
    this.scrolled = false;
    this.classList = {
      _set: new Set(),
      add: (c) => this.classList._set.add(c),
      remove: (c) => this.classList._set.delete(c),
      contains: (c) => this.classList._set.has(c),
      toggle: (c, f) => {
        if (f === undefined) {
          if (this.classList._set.has(c)) this.classList._set.delete(c);
          else this.classList._set.add(c);
        } else if (f) this.classList._set.add(c);
        else this.classList._set.delete(c);
      },
    };
  }
  get textContent() {
    if (this.nodes.length === 0) return this._text || '';
    return this.nodes.map((n) => (typeof n === 'string' ? n : n.textContent)).join('');
  }
  set textContent(v) {
    this._text = String(v ?? '');
    this.nodes = [];
    this.children = [];
  }
  append(...items) {
    if (this._text) {
      this.nodes.push(this._text);
      this._text = '';
    }
    for (const item of items) {
      if (typeof item === 'string') {
        this.nodes.push(item);
      } else if (item) {
        this.nodes.push(item);
        this.children.push(item);
      }
    }
  }
  setAttribute(k, v) {
    this.attrs[k] = String(v);
    if (k.startsWith('data-')) this.dataset[k.slice(5)] = String(v);
  }
  getAttribute(k) {
    return this.attrs[k] ?? null;
  }
  addEventListener(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(fn);
  }
  async dispatch(type, event = {}) {
    const fns = this.listeners.get(type) || [];
    const ev = { preventDefault() {}, target: this, ...event };
    for (const fn of fns) {
      await fn(ev);
    }
  }
  closest(sel) {
    return sel.toUpperCase() === this.tagName ? this : null;
  }
  querySelector(sel) {
    if (sel === 'details') return this._details || null;
    return null;
  }
  scrollIntoView() {
    this.scrolled = true;
  }
  focus() {}
  select() {}
  remove() {}
  getContext() {
    const grad = { addColorStop() {} };
    return {
      setTransform() {},
      createLinearGradient: () => grad,
      createRadialGradient: () => grad,
      fillRect() {},
      strokeRect() {},
      beginPath() {},
      closePath() {},
      moveTo() {},
      lineTo() {},
      quadraticCurveTo() {},
      bezierCurveTo() {},
      arc() {},
      fill() {},
      stroke() {},
      setLineDash() {},
      fillText() {},
      measureText: () => ({ width: 20 }),
    };
  }
}

function bootClient({
  url = 'https://ramanul.github.io/nishiai-apps/',
  lang = 'ro-RO',
  fetchImpl,
  clipboard = { writeText: async (text) => { clipboard.copied = text; } },
  shareFn = null,
  initialStorage = {},
  fastTimers = true,
} = {}) {
  const storage = new Map(Object.entries(initialStorage));
  const ids = [
    'sky', 'sub', 'cMove', 'cSound', 'cTouch', 'start', 'pnote', 'secSel', 'lPick', 'prevC', 'cName',
    'nextC', 'dur', 'lvl', 'modeSel', 'micNote', 'go', 'inst', 'storyAt', 'breathOn', 'waveOn', 'nights',
    'unlockState', 'copyCode', 'codeF', 'codeIn', 'codeMsg', 'shareBtn', 'shareFoot', 'shareMsg', 'langSel', 'langNote', 'langNoteT', 'mf', 'hint',
    'srSleep', 'bhud', 'bStop', 'skipB', 'hud', 'prog', 'stop', 'pre', 'preName', 'preT',
    'preF', 'preGo', 'preBack', 'end', 'endTxt', 'endStory', 'stT', 'stF', 'gnBtn',
  ];
  const elements = new Map();
  for (const id of ids) {
    const tag = id === 'sky' ? 'canvas' : id.endsWith('F') ? 'form' : id.endsWith('In') ? 'input' : 'div';
    elements.set(id, new FakeElement(tag, id));
  }
  const detailsEl = new FakeElement('details');
  elements.get('start')._details = detailsEl;
  elements.get('copyCode').hidden = true;
  elements.get('shareMsg').hidden = true;

  // Populate segmented button children expected by init code
  for (const [id, vals] of [
    ['dur', ['60', '120', '180']],
    ['lvl', ['0', '1', '2']],
    ['storyAt', ['B', 'A']],
    ['secSel', ['c', 'a']],
    ['modeSel', ['0', '1']],
    ['breathOn', ['1', '0']],
    ['waveOn', ['1', '0']],
  ]) {
    const parent = elements.get(id);
    for (const v of vals) {
      const btn = new FakeElement('button');
      btn.dataset.v = v;
      parent.children.push(btn);
    }
  }

  // Register data-t elements for key labels we assert on
  const dataTElements = [];
  elements.get('copyCode').dataset.t = 'copy';
  dataTElements.push(elements.get('copyCode'));

  const currentUrl = new URL(url);
  const locationObj = {
    get href() { return currentUrl.href; },
    get pathname() { return currentUrl.pathname; },
    get search() { return currentUrl.search; },
    get hash() { return currentUrl.hash; },
    get protocol() { return currentUrl.protocol; },
    get hostname() { return currentUrl.hostname; },
    get origin() { return currentUrl.origin; },
  };
  const historyCalls = [];
  const historyObj = {
    replaceState(_state, _title, nextUrl) {
      historyCalls.push(nextUrl);
      const resolved = new URL(nextUrl, currentUrl.origin);
      currentUrl.href = resolved.href;
    },
  };

  const doc = {
    documentElement: { lang: 'ro' },
    title: '',
    hidden: false,
    activeElement: null,
    body: {
      classList: new FakeElement('body').classList,
      append() {},
    },
    getElementById(id) {
      return elements.get(id) || null;
    },
    createElement(tag) {
      return new FakeElement(tag);
    },
    querySelector(sel) {
      if (sel === '.top') return new FakeElement('div');
      if (sel === '[data-t="p5"]') return new FakeElement('p');
      if (sel === 'meta[name="apple-mobile-web-app-title"]') return new FakeElement('meta');
      return null;
    },
    querySelectorAll(sel) {
      if (sel === '[data-t]') return dataTElements;
      return [];
    },
    addEventListener() {},
  };

  const scriptCode = extractScript(BUILT_HTML);

  const sandbox = {
    URL,
    URLSearchParams,
    TextEncoder,
    Uint8Array,
    AbortController,
    Promise,
    Math,
    Date,
    Number,
    JSON,
    Map,
    Set,
    Array,
    Error,
    console,
    crypto: webcrypto,
    document: doc,
    location: locationObj,
    history: historyObj,
    navigator: {
      language: lang,
      clipboard,
      ...(shareFn ? { share: shareFn } : {}),
    },
    localStorage: {
      getItem: (k) => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v)),
      removeItem: (k) => storage.delete(k),
    },
    matchMedia: () => ({ matches: false }),
    innerWidth: 390,
    innerHeight: 844,
    devicePixelRatio: 1,
    performance: { now: () => Date.now() },
    addEventListener() {},
    removeEventListener() {},
    requestAnimationFrame() { return 1; },
    setTimeout: fastTimers
      ? (fn, ms) => setTimeout(fn, Math.min(ms || 0, 10))
      : setTimeout,
    clearTimeout,
    fetch: fetchImpl || (async () => { throw new Error('unexpected fetch call'); }),
  };
  sandbox.window = sandbox;

  vm.runInNewContext(scriptCode, sandbox, { filename: 'jocul-linistii/index.html' });

  return {
    window: sandbox,
    elements,
    details: detailsEl,
    storage,
    location: locationObj,
    historyCalls,
    clipboard,
    async waitIdle(ms = 60) {
      await new Promise((r) => setTimeout(r, ms));
    },
  };
}

// In-memory D1 mock for full hermetic client <-> real Worker integration test
function createInMemoryD1() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(MIGRATION_SQL);
  return {
    prepare(sql) {
      return {
        _params: [],
        bind(...params) {
          this._params = params;
          return this;
        },
        async first() {
          const stmt = sqlite.prepare(sql);
          const row = stmt.get(...this._params);
          return row === undefined ? null : row;
        },
        async run() {
          const stmt = sqlite.prepare(sql);
          const info = stmt.run(...this._params);
          return {
            success: true,
            meta: { changes: Number(info.changes ?? 0) },
          };
        },
      };
    },
  };
}

const tests = [];
function test(name, fn) {
  tests.push({ name, fn });
}

/** Every figure the arrows can reach in one section, starting from the current one. */
async function playableNames(client) {
  const seen = new Set();
  for (let i = 0; i < 40; i += 1) {
    seen.add(client.elements.get('cName').textContent);
    assert.equal(client.elements.get('go').hidden, false, 'Start must stay available on every figure');
    await client.elements.get('nextC').dispatch('click');
  }
  return seen;
}

// 1. Build & config integrity
test('built index.html has a single Worker URL constant and wrangler.toml has D1 UUID', () => {
  const matches = BUILT_HTML.match(/jocul-linistii-licente\.andifreelancer2\.workers\.dev/g) || [];
  assert.equal(matches.length, 1, `Expected Worker URL in ONE constant, found ${matches.length}`);
  assert.ok(BUILT_HTML.includes(`const LICENSE_API = '${EXPECTED_API}';`));
  assert.ok(!/sk_live_|rk_live_|whsec_/.test(BUILT_HTML), 'No Stripe secrets in built HTML');

  const wranglerToml = fs.readFileSync(WRANGLER_TOML_PATH, 'utf8');
  assert.ok(!wranglerToml.includes('REPLACE_WITH_D1_DATABASE_ID'), 'wrangler.toml must have real D1 id');
  assert.match(
    wranglerToml,
    /database_id\s*=\s*"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}"/i,
    'wrangler.toml database_id must be a valid UUID'
  );
});

// 2. No trace of selling is left in anything the visitor can open
test('published pages contain no price, checkout link or purchase wording', () => {
  const root = path.resolve(__dirname, '..');
  for (const page of ['index.html', 'termeni.html', 'confidentialitate.html', 'sw.js']) {
    const txt = fs.readFileSync(path.join(root, page), 'utf8');
    const hit = txt.match(/stripe|link\.com|3[.,]99|€|ramburs|refund|factur|invoice|deblocheaz|jl-unlocked|session_id|packBtn|buyBtn/i);
    assert.equal(hit, null, `${page} still mentions "${hit && hit[0]}"`);
  }
});

// 3. Empty storage: everything is playable, no network
test('fresh phone: all 24 constellations and 8 animals are playable without a code or a request', async () => {
  const calls = [];
  const client = bootClient({
    url: 'https://luminita.publimag.ro/',
    fetchImpl: async (url) => { calls.push(url); throw new Error('should not be called'); },
  });
  await client.waitIdle();
  assert.equal((await playableNames(client)).size, 24);
  const animals = bootClient({ url: 'https://luminita.publimag.ro/', initialStorage: { 'jl-sec': 'a' } });
  assert.equal((await playableNames(animals)).size, 8);
  assert.equal(calls.length, 0);
  assert.equal(client.details.open, false);
  assert.ok(client.elements.get('unlockState').textContent.includes('Totul e gratuit'));
  assert.equal(client.elements.get('codeF').hidden, false);
  assert.equal(client.elements.get('copyCode').hidden, true);
});

// 4. Phones that unlocked the old pack keep working and see no test wording
test('old jl-unlocked / non-tester jl-code storage is harmless', async () => {
  const client = bootClient({ initialStorage: { 'jl-unlocked': '1', 'jl-code': 'OLD-CODE-1234' } });
  await client.waitIdle();
  assert.equal((await playableNames(client)).size, 24);
  assert.ok(!client.elements.get('unlockState').textContent.includes('OLD-CODE-1234'));
});

// 5. Old return-from-payment links just open the app
test('old ?session_id= links open the app without calling the server', async () => {
  let called = 0;
  const client = bootClient({
    url: 'https://luminita.publimag.ro/?session_id=cs_live_oldPaidSession1234',
    fetchImpl: async () => { called += 1; return new Response('{}', { status: 200 }); },
  });
  await client.waitIdle();
  assert.equal(called, 0);
  assert.equal(client.elements.get('go').hidden, false);
});

// 7. Manual unique code entry via POST /verifica
test('manual test code is checked via POST /verifica and starts the family test', async () => {
  const calls = [];
  const client = bootClient({
    fetchImpl: async (url, opts) => {
      calls.push({ url, opts });
      const body = JSON.parse(opts.body);
      return new Response(JSON.stringify(body.code === 'K7M9-P3Q2-W8X4' ? { valid: true, tester: true } : { valid: false }), { status: 200 });
    },
  });

  // Wrong code first
  client.elements.get('codeIn').value = 'gresit-1234';
  await client.elements.get('codeF').dispatch('submit');
  assert.equal(client.storage.has('jl-code'), false);
  assert.equal(client.elements.get('codeMsg').textContent, 'Codul nu e corect.');

  // Valid unique code
  client.elements.get('codeIn').value = 'k7m9-p3q2-w8x4';
  await client.elements.get('codeF').dispatch('submit');
  assert.equal(calls.length, 2);
  assert.equal(calls[1].url, `${EXPECTED_API}/verifica`);
  assert.equal(calls[1].opts.method, 'POST');
  assert.equal(client.storage.get('jl-tester'), '1');
  assert.equal(client.storage.get('jl-code'), 'K7M9-P3Q2-W8X4');
  assert.ok(client.elements.get('unlockState').textContent.includes('K7M9-P3Q2-W8X4'));
  assert.equal(client.elements.get('codeF').hidden, true);
  assert.equal(client.elements.get('copyCode').hidden, false);
  await client.elements.get('copyCode').dispatch('click');
  assert.equal(client.clipboard.copied, 'K7M9-P3Q2-W8X4');
});

// 8. Manual entry handles 429 rate limiting clearly
test('manual code entry shows rate-limit message on HTTP 429', async () => {
  const client = bootClient({
    fetchImpl: async () => new Response(JSON.stringify({ valid: false, error: 'rate_limited' }), { status: 429 }),
  });
  client.elements.get('codeIn').value = 'ABCD-EFGH-JKLM';
  await client.elements.get('codeF').dispatch('submit');
  assert.equal(client.storage.has('jl-code'), false);
  assert.ok(client.elements.get('codeMsg').textContent.includes('Prea multe încercări'));
});

// 9. Server down: clear message, nothing saved, the app itself is unaffected
test('server down (network error or HTTP 503): clear message, no code saved, everything still playable', async () => {
  for (const fetchImpl of [
    async () => { throw new TypeError('Failed to fetch'); },
    async () => new Response('Service Unavailable', { status: 503 }),
  ]) {
    const client = bootClient({ fetchImpl });
    client.elements.get('codeIn').value = 'ALT-COD-9999';
    await client.elements.get('codeF').dispatch('submit');
    assert.ok(client.elements.get('codeMsg').textContent.includes('Nu am putut contacta serverul'));
    assert.equal(client.storage.has('jl-code'), false);
    assert.equal((await playableNames(client)).size, 24);
  }
});

// 10. A valid code that is not a test code is no longer needed
test('valid non-test code: says it is no longer needed and stores nothing', async () => {
  const client = bootClient({ fetchImpl: async () => new Response(JSON.stringify({ valid: true }), { status: 200 }) });
  client.elements.get('codeIn').value = 'VECHI-1234';
  await client.elements.get('codeF').dispatch('submit');
  assert.equal(client.elements.get('codeMsg').textContent, 'Nu mai ai nevoie de cod: totul e gratuit.');
  assert.equal(client.storage.has('jl-code'), false);
  assert.equal(client.storage.has('jl-tester'), false);
});

// 11. #cod-<COD> link for test families, against the real Worker code
test('#cod- link with a real test code starts the family test; a wrong code stays in the address', async () => {
  const db = createInMemoryD1();
  await db.prepare("INSERT INTO licenses (code, session_id, created_at, status, customer_email_hash, payment_link) VALUES (?, ?, ?, 'active', NULL, 'tester')")
    .bind('TSTR2345ABCD', 'tester:0001', '2026-12-05T00:00:00.000Z').run();
  const worker = createHandler();
  const env = { LICENSES_DB: db, ALLOWED_ORIGIN, LEGACY_CODE_HASH: PROD_LEGACY_HASH };
  const wiredFetch = (url, opts = {}) => {
    const headers = new Headers(opts.headers || {});
    headers.set('Origin', ALLOWED_ORIGIN);
    headers.set('CF-Connecting-IP', '198.51.100.77');
    return worker.fetch(new Request(url, { ...opts, headers }), env);
  };
  const good = bootClient({ url: 'https://luminita.publimag.ro/#cod-TSTR-2345-ABCD', fetchImpl: wiredFetch });
  await good.waitIdle(80);
  assert.equal(good.storage.get('jl-tester'), '1');
  assert.equal(good.storage.get('jl-code'), 'TSTR-2345-ABCD');
  assert.equal(good.details.open, true);
  assert.equal(good.location.hash, '');

  const bad = bootClient({ url: 'https://luminita.publimag.ro/#cod-GRESIT-1', fetchImpl: wiredFetch });
  await bad.waitIdle(80);
  assert.equal(bad.storage.has('jl-tester'), false);
  assert.equal(bad.location.hash, '#cod-GRESIT-1');
  assert.equal(bad.elements.get('go').hidden, false);
});

// 13. Share URL safety + multi-origin Pages.dev Worker integration
test('shareGame uses clean luminita.publimag.ro URL without leaking session/code and works with luminita.publimag.ro CORS', async () => {
  const db = createInMemoryD1();
  const env = {
    LICENSES_DB: db,
    ALLOWED_ORIGIN: 'https://luminita.publimag.ro,https://jocul-linistii.pages.dev,https://ramanul.github.io',
    LEGACY_CODE_HASH: PROD_LEGACY_HASH,
    STRIPE_WEBHOOK_SECRET: 'test_webhook_secret_0001',
    STRIPE_SECRET_KEY: 'test_stripe_key_0001',
    STRIPE_PAYMENT_LINK_ID: 'plink_test_jl',
  };
  const worker = createHandler();

  const shared = [];
  let lastCorsOrigin = null;
  const clientShare = bootClient({
    url: 'https://luminita.publimag.ro/#cod-SECRET123',
    shareFn: async (d) => { shared.push(d); },
    fetchImpl: async (url, opts = {}) => {
      const headers = new Headers(opts.headers || {});
      headers.set('Origin', 'https://luminita.publimag.ro');
      headers.set('CF-Connecting-IP', '198.51.100.88');
      const res = await worker.fetch(new Request(url, { ...opts, headers }), env);
      lastCorsOrigin = res.headers.get('Access-Control-Allow-Origin');
      return res;
    },
  });
  await clientShare.waitIdle(60);
  assert.equal(lastCorsOrigin, 'https://luminita.publimag.ro');
  await clientShare.elements.get('shareFoot').dispatch('click');
  assert.equal(shared.length, 1);
  assert.equal(shared[0].url, 'https://luminita.publimag.ro/ro/');
  assert.ok(!JSON.stringify(shared[0]).includes('SECRET123'));

  // AbortError must not fall back to clipboard copy
  const clipAbort = { writeText: async (txt) => { clipAbort.copied = txt; } };
  const clientAbort = bootClient({
    url: 'https://luminita.publimag.ro/',
    clipboard: clipAbort,
    shareFn: async () => { const e = new Error('cancelled'); e.name = 'AbortError'; throw e; },
  });
  await clientAbort.elements.get('shareBtn').dispatch('click');
  assert.equal(clipAbort.copied, undefined);
  assert.equal(clientAbort.elements.get('shareMsg').hidden, true);

  // Clipboard fallback copies clean URL + message and updates #shareMsg
  const clipFallback = { writeText: async (txt) => { clipFallback.copied = txt; } };
  const clientClip = bootClient({
    url: 'https://luminita.publimag.ro/?session_id=cs_live_LeakCheck123',
    clipboard: clipFallback,
  });
  await clientClip.waitIdle(60);
  await clientClip.elements.get('shareBtn').dispatch('click');
  assert.ok(clipFallback.copied.includes('https://luminita.publimag.ro/ro/'));
  assert.ok(!clipFallback.copied.includes('LeakCheck123'));
  assert.equal(clientClip.elements.get('shareMsg').hidden, false);
  assert.ok(clientClip.elements.get('shareMsg').textContent.includes('WhatsApp'));
});

let passed = 0;
let failed = 0;

for (const { name, fn } of tests) {
  try {
    await fn();
    passed += 1;
    console.log(`OK   ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`FAIL ${name}`);
    console.error(err);
  }
}

console.log(`PASS ${passed} FAIL ${failed}`);
if (failed > 0) process.exitCode = 1;
