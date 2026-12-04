import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { webcrypto } from 'node:crypto';

import { createHandler } from '../../jocul-linistii-licente/src/index.js';
import { computeStripeHmacHex, sha256Hex } from '../../jocul-linistii-licente/src/crypto.js';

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
  const m = html.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(m, 'Built index.html must contain an inline <script> block');
  return m[1];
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
  replaceCodeHash = null,
  fastTimers = true,
} = {}) {
  const storage = new Map(Object.entries(initialStorage));
  const ids = [
    'sky', 'sub', 'cMove', 'cSound', 'cTouch', 'start', 'pnote', 'secSel', 'lPick', 'prevC', 'cName',
    'nextC', 'dur', 'lvl', 'modeSel', 'micNote', 'go', 'inst', 'storyAt', 'breathOn', 'waveOn', 'nights',
    'pack', 'packMsg', 'packBtn', 'gate', 'gateQ', 'gateF', 'gateIn', 'gateMsg', 'buyBtn',
    'unlockState', 'copyCode', 'codeF', 'codeIn', 'codeMsg', 'lost', 'shareBtn', 'shareFoot', 'shareMsg', 'bills', 'lang', 'hint',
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
  elements.get('gate').hidden = true;
  elements.get('buyBtn').hidden = true;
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
  elements.get('bills').dataset.t = 'bills';
  dataTElements.push(elements.get('bills'));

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
      return null;
    },
    querySelectorAll(sel) {
      if (sel === '[data-t]') return dataTElements;
      return [];
    },
    addEventListener() {},
  };

  let scriptCode = extractScript(BUILT_HTML);
  if (replaceCodeHash) {
    scriptCode = scriptCode.replace(
      `const CODE_HASH = '${PROD_LEGACY_HASH}';`,
      `const CODE_HASH = '${replaceCodeHash}';`
    );
  }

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

// 1. Build & config integrity
test('built index.html has single Worker URL constant, preserves CODE_HASH, and wrangler.toml has D1 UUID', () => {
  const matches = BUILT_HTML.match(/jocul-linistii-licente\.andifreelancer2\.workers\.dev/g) || [];
  assert.equal(matches.length, 1, `Expected Worker URL in ONE constant, found ${matches.length}`);
  assert.ok(BUILT_HTML.includes(`const LICENSE_API = '${EXPECTED_API}';`));
  assert.ok(BUILT_HTML.includes(`const CODE_HASH = '${PROD_LEGACY_HASH}';`));
  assert.ok(!/sk_live_|rk_live_|whsec_/.test(BUILT_HTML), 'No Stripe secrets in built HTML');

  const wranglerToml = fs.readFileSync(WRANGLER_TOML_PATH, 'utf8');
  assert.ok(!wranglerToml.includes('REPLACE_WITH_D1_DATABASE_ID'), 'wrangler.toml must have real D1 id');
  assert.match(
    wranglerToml,
    /database_id\s*=\s*"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}"/i,
    'wrangler.toml database_id must be a valid UUID'
  );
});

// 2. Normal load makes zero external requests
test('normal page load without session_id or #cod- makes zero fetch calls', async () => {
  const calls = [];
  const client = bootClient({
    url: 'https://ramanul.github.io/nishiai-apps/',
    fetchImpl: async (url) => {
      calls.push(url);
      throw new Error('should not be called');
    },
  });
  await client.waitIdle();
  assert.equal(calls.length, 0);
  assert.equal(client.window.__jl.unlocked, false);
  assert.equal(client.details.open, false);
});

// 3. ?session_id=cs_... flow fetches unique code, shows prominently, copies, unlocks, strips URL
test('session_id flow calls GET /cod, shows unique code prominently with copy + RO text, unlocks and strips URL', async () => {
  const calls = [];
  const client = bootClient({
    url: 'https://ramanul.github.io/nishiai-apps/?utm=ok&session_id=cs_live_paidSession123456',
    lang: 'ro-RO',
    fetchImpl: async (url, opts) => {
      calls.push({ url, opts });
      return new Response(JSON.stringify({ code: 'K7M9-P3Q2-W8X4', status: 'active' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    },
  });
  await client.waitIdle(80);

  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, `${EXPECTED_API}/cod?session_id=cs_live_paidSession123456`);
  assert.equal(calls[0].opts.method, 'GET');

  assert.equal(client.window.__jl.unlocked, true);
  assert.equal(client.storage.get('jl-unlocked'), '1');
  assert.equal(client.storage.get('jl-code'), 'K7M9-P3Q2-W8X4');
  assert.equal(client.details.open, true);

  const unlockText = client.elements.get('unlockState').textContent;
  assert.ok(unlockText.includes('Notează codul, îți trebuie pe alt telefon'), `Got: ${unlockText}`);
  assert.ok(unlockText.includes('K7M9-P3Q2-W8X4'), `Got: ${unlockText}`);
  const codeBox = client.elements.get('unlockState').children.find((el) => el.id === 'codeVal');
  assert.ok(codeBox && codeBox.className === 'codebox' && codeBox.textContent === 'K7M9-P3Q2-W8X4');

  assert.equal(client.elements.get('copyCode').hidden, false);
  assert.equal(client.elements.get('copyCode').textContent, 'Copiază codul');
  assert.equal(client.elements.get('pack').hidden, true);
  assert.equal(client.elements.get('codeF').hidden, true);
  assert.equal(client.elements.get('lost').hidden, true);

  // URL has session_id stripped while keeping utm=ok
  assert.ok(!client.location.search.includes('session_id'), `URL still has session_id: ${client.location.href}`);
  assert.equal(client.location.search, '?utm=ok');

  // Clicking "Copiază codul" copies the unique code
  await client.elements.get('copyCode').dispatch('click');
  assert.equal(client.clipboard.copied, 'K7M9-P3Q2-W8X4');
  assert.ok(client.elements.get('codeMsg').textContent.includes('Codul e copiat.'));
});

// 4. ?session_id retries transient 502 once and succeeds
test('session_id flow retries transient 502 and unlocks on retry', async () => {
  let tries = 0;
  const client = bootClient({
    url: 'https://ramanul.github.io/nishiai-apps/?session_id=cs_live_retrySession9999',
    fetchImpl: async () => {
      tries += 1;
      if (tries === 1) return new Response(JSON.stringify({ error: 'upstream_error' }), { status: 502 });
      return new Response(JSON.stringify({ code: 'Q4R8-T2V6-Y9Z3', status: 'active' }), { status: 200 });
    },
  });
  await client.waitIdle(120);
  assert.equal(tries, 2);
  assert.equal(client.window.__jl.unlocked, true);
  assert.equal(client.storage.get('jl-code'), 'Q4R8-T2V6-Y9Z3');
  assert.ok(!client.location.search.includes('session_id'));
});

// 5. ?session_id keeps URL intact on failure so reload can retry
test('session_id flow keeps session_id in URL and shows error when Worker is down', async () => {
  let tries = 0;
  const client = bootClient({
    url: 'https://ramanul.github.io/nishiai-apps/?session_id=cs_live_downSession1234',
    fetchImpl: async () => {
      tries += 1;
      throw new Error('network down');
    },
  });
  await client.waitIdle(150);
  assert.equal(tries, 3);
  assert.equal(client.window.__jl.unlocked, false);
  assert.equal(client.details.open, true);
  assert.ok(client.location.search.includes('session_id=cs_live_downSession1234'));
  assert.ok(client.elements.get('codeMsg').textContent.includes('Nu am putut prelua codul'));
});

// 6. Invalid session_id format does not call Worker
test('invalid session_id query param is ignored without calling Worker', async () => {
  let called = 0;
  const client = bootClient({
    url: 'https://ramanul.github.io/nishiai-apps/?session_id=bogus_123',
    fetchImpl: async () => {
      called += 1;
      return new Response('{}', { status: 200 });
    },
  });
  await client.waitIdle();
  assert.equal(called, 0);
  assert.equal(client.window.__jl.unlocked, false);
});

// 7. Manual unique code entry via POST /verifica
test('manual code entry verifies via Worker POST /verifica and unlocks on valid=true', async () => {
  const calls = [];
  const client = bootClient({
    fetchImpl: async (url, opts) => {
      calls.push({ url, opts });
      const body = JSON.parse(opts.body);
      return new Response(JSON.stringify({ valid: body.code === 'K7M9-P3Q2-W8X4' }), { status: 200 });
    },
  });

  // Wrong code first
  client.elements.get('codeIn').value = 'gresit-1234';
  await client.elements.get('codeF').dispatch('submit');
  assert.equal(client.window.__jl.unlocked, false);
  assert.equal(client.elements.get('codeMsg').textContent, 'Codul nu e corect.');

  // Valid unique code
  client.elements.get('codeIn').value = 'k7m9-p3q2-w8x4';
  await client.elements.get('codeF').dispatch('submit');
  assert.equal(calls.length, 2);
  assert.equal(calls[1].url, `${EXPECTED_API}/verifica`);
  assert.equal(calls[1].opts.method, 'POST');
  assert.equal(client.window.__jl.unlocked, true);
  assert.equal(client.storage.get('jl-code'), 'K7M9-P3Q2-W8X4');
  assert.equal(client.elements.get('copyCode').hidden, false);
});

// 8. Manual entry handles 429 rate limiting clearly
test('manual code entry shows rate-limit message on HTTP 429', async () => {
  const client = bootClient({
    fetchImpl: async () => new Response(JSON.stringify({ valid: false, error: 'rate_limited' }), { status: 429 }),
  });
  client.elements.get('codeIn').value = 'ABCD-EFGH-JKLM';
  await client.elements.get('codeF').dispatch('submit');
  assert.equal(client.window.__jl.unlocked, false);
  assert.ok(client.elements.get('codeMsg').textContent.includes('Prea multe încercări'));
});

// 9. Worker DOWN (network error) -> falls back to local CODE_HASH so OLD common code works offline
test('Worker down (network error) falls back to local CODE_HASH so old common code works offline', async () => {
  const oldCode = 'LINISTE-VECHI-2026';
  const oldHash = await sha256Hex(oldCode.replace(/[^A-Z0-9]/g, ''));

  const client = bootClient({
    replaceCodeHash: oldHash,
    fetchImpl: async () => {
      throw new TypeError('Failed to fetch');
    },
  });

  // Non-matching code while Worker is down shows server-unreachable message
  client.elements.get('codeIn').value = 'ALT-COD-9999';
  await client.elements.get('codeF').dispatch('submit');
  assert.equal(client.window.__jl.unlocked, false);
  assert.ok(client.elements.get('codeMsg').textContent.includes('Nu am putut contacta serverul'));

  // Old common code unlocks offline via local SHA-256 CODE_HASH fallback
  client.elements.get('codeIn').value = oldCode.toLowerCase();
  await client.elements.get('codeF').dispatch('submit');
  assert.equal(client.window.__jl.unlocked, true);
  assert.equal(client.storage.get('jl-unlocked'), '1');
  assert.equal(client.storage.get('jl-code'), oldCode);
});

// 10. Worker DOWN (HTTP 503) -> local CODE_HASH fallback unlocks old code
test('Worker down (HTTP 503) falls back to local CODE_HASH for old common code', async () => {
  const oldCode = 'VECHI-503-OK';
  const oldHash = await sha256Hex(oldCode.replace(/[^A-Z0-9]/g, ''));

  const client = bootClient({
    replaceCodeHash: oldHash,
    fetchImpl: async () => new Response('Service Unavailable', { status: 503 }),
  });

  client.elements.get('codeIn').value = oldCode;
  await client.elements.get('codeF').dispatch('submit');
  assert.equal(client.window.__jl.unlocked, true);
  assert.equal(client.storage.get('jl-code'), oldCode);
});

// 11. Legacy #cod-<COD> redirect path works both online and offline (Worker down)
test('legacy #cod-<COD> redirect path works with Worker up, Worker down, and rejects wrong code', async () => {
  const oldCode = 'VECHI-HASH-REDIRECT';
  const oldHash = await sha256Hex(oldCode.replace(/[^A-Z0-9]/g, ''));

  // 11a. Worker UP
  const cUp = bootClient({
    url: `https://ramanul.github.io/nishiai-apps/#cod-${oldCode}`,
    replaceCodeHash: oldHash,
    fetchImpl: async () => new Response(JSON.stringify({ valid: true }), { status: 200 }),
  });
  await cUp.waitIdle(60);
  assert.equal(cUp.window.__jl.unlocked, true);
  assert.equal(cUp.details.open, true);
  assert.equal(cUp.location.hash, '');

  // 11b. Worker DOWN (offline fallback)
  const cDown = bootClient({
    url: `https://ramanul.github.io/nishiai-apps/#cod-${oldCode}`,
    replaceCodeHash: oldHash,
    fetchImpl: async () => { throw new Error('offline'); },
  });
  await cDown.waitIdle(60);
  assert.equal(cDown.window.__jl.unlocked, true);
  assert.equal(cDown.details.open, true);
  assert.equal(cDown.location.hash, '');

  // 11c. Wrong code in #cod- stays locked and preserves hash
  const cBad = bootClient({
    url: 'https://ramanul.github.io/nishiai-apps/#cod-GRESIT-1',
    replaceCodeHash: oldHash,
    fetchImpl: async () => new Response(JSON.stringify({ valid: false }), { status: 200 }),
  });
  await cBad.waitIdle(60);
  assert.equal(cBad.window.__jl.unlocked, false);
  assert.equal(cBad.location.hash, '#cod-GRESIT-1');
});

// 12. Full hermetic client <-> real Worker integration (webhook -> ?session_id -> second phone POST /verifica)
test('end-to-end hermetic integration: real Worker webhook -> client ?session_id -> second phone manual verify', async () => {
  const db = createInMemoryD1();
  const webhookSecret = 'whsec_test_faza2_integration';
  const legacyCode = 'OLD-BUYER-LEGACY';
  const legacyHash = await sha256Hex(legacyCode.replace(/[^A-Z0-9]/g, ''));
  const nowSec = 1796100000;
  const worker = createHandler({ nowSec: () => nowSec });
  const env = {
    LICENSES_DB: db,
    ALLOWED_ORIGIN,
    LEGACY_CODE_HASH: legacyHash,
    STRIPE_WEBHOOK_SECRET: webhookSecret,
    STRIPE_SECRET_KEY: 'rk_test_unused',
  };

  // Step A: Stripe sends signed webhook for completed checkout session
  const sessionId = 'cs_live_faza2EndToEnd001';
  const payload = JSON.stringify({
    id: 'evt_faza2_001',
    type: 'checkout.session.completed',
    data: {
      object: {
        id: sessionId,
        payment_status: 'paid',
        customer_details: { email: 'parinte@example.ro' },
      },
    },
  });
  const sigHex = await computeStripeHmacHex(webhookSecret, `${nowSec}.${payload}`);
  const whRes = await worker.fetch(
    new Request(`${EXPECTED_API}/stripe-webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Stripe-Signature': `t=${nowSec},v1=${sigHex}`,
      },
      body: payload,
    }),
    env
  );
  assert.equal(whRes.status, 200);

  // Wire client fetch directly to the real Worker handler with GitHub Pages Origin
  const wiredFetch = (url, opts = {}) => {
    const headers = new Headers(opts.headers || {});
    headers.set('Origin', ALLOWED_ORIGIN);
    headers.set('CF-Connecting-IP', '198.51.100.77');
    return worker.fetch(new Request(url, { ...opts, headers }), env);
  };

  // Step B: Phone 1 returns from Stripe with ?session_id=...
  const phone1 = bootClient({
    url: `https://ramanul.github.io/nishiai-apps/?session_id=${sessionId}`,
    fetchImpl: wiredFetch,
  });
  await phone1.waitIdle(80);
  assert.equal(phone1.window.__jl.unlocked, true);
  const issuedCode = phone1.storage.get('jl-code');
  assert.match(issuedCode, /^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  assert.ok(!phone1.location.search.includes('session_id'));
  assert.ok(phone1.elements.get('unlockState').textContent.includes(issuedCode));

  // Step C: Phone 2 (fresh storage) enters the unique code manually
  const phone2 = bootClient({
    url: 'https://ramanul.github.io/nishiai-apps/',
    fetchImpl: wiredFetch,
  });
  phone2.elements.get('codeIn').value = issuedCode.toLowerCase();
  await phone2.elements.get('codeF').dispatch('submit');
  assert.equal(phone2.window.__jl.unlocked, true);
  assert.equal(phone2.storage.get('jl-code'), issuedCode);

  // Step D: Phone 3 (old buyer) enters legacy shared code via real Worker
  const phone3 = bootClient({
    url: 'https://ramanul.github.io/nishiai-apps/',
    fetchImpl: wiredFetch,
  });
  phone3.elements.get('codeIn').value = legacyCode;
  await phone3.elements.get('codeF').dispatch('submit');
  assert.equal(phone3.window.__jl.unlocked, true);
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
  assert.equal(shared[0].url, 'https://luminita.publimag.ro/');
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
    fetchImpl: async () => new Response(JSON.stringify({ code: 'ABCD-2345-EFGH', status: 'active' }), { status: 200 }),
  });
  await clientClip.waitIdle(60);
  await clientClip.elements.get('shareBtn').dispatch('click');
  assert.ok(clipFallback.copied.includes('https://luminita.publimag.ro/'));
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
