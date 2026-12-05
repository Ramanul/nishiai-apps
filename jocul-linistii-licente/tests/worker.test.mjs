import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

import {
  CODE_ALPHABET,
  DEFAULT_LEGACY_CODE_HASH,
  computeStripeHmacHex,
  normalizeCode,
  sha256Hex,
} from '../src/crypto.js';
import { createHandler } from '../src/index.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const MIGRATION_SQL = ['0001_init.sql', '0002_feedback.sql']
  .map((f) => readFileSync(join(__dirname, '..', 'migrations', f), 'utf8'))
  .join('\n');
const WRANGLER_TOML = readFileSync(join(__dirname, '..', 'wrangler.toml'), 'utf8');

/**
 * In-memory SQLite adapter matching Cloudflare D1's prepare().bind().first() / .run() / .all() API.
 * Executes the real migrations/0001_init.sql schema with all UNIQUE and CHECK constraints.
 */
function createInMemoryD1() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(MIGRATION_SQL);

  return {
    sqlite,
    prepare(sql) {
      let params = [];
      const stmt = sqlite.prepare(sql);
      return {
        bind(...args) {
          params = args;
          return this;
        },
        async first() {
          const row = stmt.get(...params);
          return row === undefined ? null : { ...row };
        },
        async run() {
          const info = stmt.run(...params);
          return {
            success: true,
            meta: {
              changes: Number(info.changes ?? 0),
              last_row_id: Number(info.lastInsertRowid ?? 0),
            },
          };
        },
        async all() {
          const rows = stmt.all(...params);
          return { success: true, results: rows.map((r) => ({ ...r })) };
        },
      };
    },
  };
}

function createFakeRateLimiter(maxCalls) {
  const counts = new Map();
  return {
    async limit({ key }) {
      const next = (counts.get(key) || 0) + 1;
      counts.set(key, next);
      return { success: next <= maxCalls };
    },
  };
}

async function signWebhook(rawBody, secret, timestampSec, extraPrefix = '') {
  const sig = await computeStripeHmacHex(secret, `${timestampSec}.${rawBody}`);
  return `${extraPrefix}t=${timestampSec},v1=${sig}`;
}

function makeSessionEvent(type, sessionOverrides = {}) {
  const session = {
    id: 'cs_test_a1B2c3D4e5F6g7H8i9J0',
    object: 'checkout.session',
    status: 'complete',
    payment_status: 'paid',
    payment_link: 'plink_test_jocul_linistii',
    customer_details: { email: 'Parinte@Example.com' },
    ...sessionOverrides,
  };
  return JSON.stringify({
    id: `evt_test_${session.id}`,
    object: 'event',
    type,
    data: { object: session },
  });
}

const TEST_WEBHOOK_SECRET = 'test_webhook_secret_fixture_0001';
const TEST_STRIPE_KEY = 'test_stripe_bearer_fixture_0001';
const ALLOWED_ORIGIN = 'https://ramanul.github.io';

function makeTestEnv(db, overrides = {}) {
  return {
    LICENSES_DB: db,
    ALLOWED_ORIGIN,
    LEGACY_CODE_HASH: DEFAULT_LEGACY_CODE_HASH,
    STRIPE_WEBHOOK_SECRET: TEST_WEBHOOK_SECRET,
    STRIPE_SECRET_KEY: TEST_STRIPE_KEY,
    STRIPE_PAYMENT_LINK_ID: '',
    ...overrides,
  };
}

const tests = [];
function test(name, fn) {
  tests.push({ name, fn });
}

// 1. Webhook signature check PASS + code issuance
test('webhook valid signature issues unique code and stores normalized record', async () => {
  const db = createInMemoryD1();
  const nowSec = 1764576000;
  const handler = createHandler({
    nowSec: () => nowSec,
    nowIso: () => '2026-12-01T08:00:00.000Z',
    fetch: () => {
      throw new Error('Network should not be called');
    },
  });
  const env = makeTestEnv(db);
  const rawBody = makeSessionEvent('checkout.session.completed');
  const sigHeader = await signWebhook(rawBody, TEST_WEBHOOK_SECRET, nowSec);

  const res = await handler.fetch(
    new Request('https://worker.test/stripe-webhook', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Stripe-Signature': sigHeader },
      body: rawBody,
    }),
    env
  );
  assert.equal(res.status, 200);
  const json = await res.json();
  assert.equal(json.received, true);
  assert.equal(json.issued, true);
  assert.equal(json.already_existed, false);
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), null);

  const row = await db
    .prepare('SELECT code, session_id, created_at, status, customer_email_hash FROM licenses WHERE session_id = ?')
    .bind('cs_test_a1B2c3D4e5F6g7H8i9J0')
    .first();
  assert.ok(row, 'license row should exist');
  assert.equal(row.status, 'active');
  assert.equal(row.created_at, '2026-12-01T08:00:00.000Z');
  assert.ok(row.code.length >= 10, 'code length must be >= 10');
  for (const ch of row.code) {
    assert.ok(CODE_ALPHABET.includes(ch), `char ${ch} must be in unambiguous alphabet`);
  }
  const expectedEmailHash = await sha256Hex('parinte@example.com');
  assert.equal(row.customer_email_hash, expectedEmailHash);
});

// 2. Webhook signature rotation (multiple v1 values)
test('webhook signature accepts rotated v1 signature list', async () => {
  const db = createInMemoryD1();
  const nowSec = 1764576000;
  const handler = createHandler({ nowSec: () => nowSec });
  const env = makeTestEnv(db);
  const rawBody = makeSessionEvent('checkout.session.completed', {
    id: 'cs_test_rotation_00000001',
  });
  const validSig = await computeStripeHmacHex(TEST_WEBHOOK_SECRET, `${nowSec}.${rawBody}`);
  const fakeOldSig = '0'.repeat(64);
  const sigHeader = `t=${nowSec},v1=${fakeOldSig},v1=${validSig}`;

  const res = await handler.fetch(
    new Request('https://worker.test/stripe-webhook', {
      method: 'POST',
      headers: { 'Stripe-Signature': sigHeader },
      body: rawBody,
    }),
    env
  );
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.issued, true);
});

// 3. Webhook signature failures (tampered body, wrong secret, missing header, expired timestamp)
test('webhook rejects tampered body, wrong secret, missing header, and stale timestamp', async () => {
  const db = createInMemoryD1();
  const nowSec = 1764576000;
  const handler = createHandler({ nowSec: () => nowSec });
  const env = makeTestEnv(db);
  const rawBody = makeSessionEvent('checkout.session.completed', {
    id: 'cs_test_bad_sig_00000001',
  });

  // Tampered body
  const sigForOriginal = await signWebhook(rawBody, TEST_WEBHOOK_SECRET, nowSec);
  const resTampered = await handler.fetch(
    new Request('https://worker.test/stripe-webhook', {
      method: 'POST',
      headers: { 'Stripe-Signature': sigForOriginal },
      body: rawBody + ' ',
    }),
    env
  );
  assert.equal(resTampered.status, 400);

  // Wrong secret
  const sigWrongSecret = await signWebhook(rawBody, 'test_wrong_webhook_secret', nowSec);
  const resWrong = await handler.fetch(
    new Request('https://worker.test/stripe-webhook', {
      method: 'POST',
      headers: { 'Stripe-Signature': sigWrongSecret },
      body: rawBody,
    }),
    env
  );
  assert.equal(resWrong.status, 400);

  // Missing header
  const resMissing = await handler.fetch(
    new Request('https://worker.test/stripe-webhook', {
      method: 'POST',
      body: rawBody,
    }),
    env
  );
  assert.equal(resMissing.status, 400);

  // Stale timestamp (> 300s old)
  const staleSig = await signWebhook(rawBody, TEST_WEBHOOK_SECRET, nowSec - 301);
  const resStale = await handler.fetch(
    new Request('https://worker.test/stripe-webhook', {
      method: 'POST',
      headers: { 'Stripe-Signature': staleSig },
      body: rawBody,
    }),
    env
  );
  assert.equal(resStale.status, 400);

  const countRow = await db.prepare('SELECT COUNT(*) AS n FROM licenses').first();
  assert.equal(countRow.n, 0, 'no license should be inserted on failed signatures');
});

// 4. Idempotency across duplicate webhooks and repeated GET /cod calls
test('idempotency: duplicate webhooks and repeated GET /cod return the exact same code', async () => {
  const db = createInMemoryD1();
  const nowSec = 1764576000;
  const handler = createHandler({ nowSec: () => nowSec });
  const env = makeTestEnv(db);
  const sessionId = 'cs_test_idempotent_00001';
  const rawBody = makeSessionEvent('checkout.session.completed', { id: sessionId });
  const sigHeader = await signWebhook(rawBody, TEST_WEBHOOK_SECRET, nowSec);

  const firstHook = await handler.fetch(
    new Request('https://worker.test/stripe-webhook', {
      method: 'POST',
      headers: { 'Stripe-Signature': sigHeader },
      body: rawBody,
    }),
    env
  );
  assert.equal(firstHook.status, 200);
  assert.equal((await firstHook.json()).already_existed, false);

  const secondHook = await handler.fetch(
    new Request('https://worker.test/stripe-webhook', {
      method: 'POST',
      headers: { 'Stripe-Signature': sigHeader },
      body: rawBody,
    }),
    env
  );
  assert.equal(secondHook.status, 200);
  assert.equal((await secondHook.json()).already_existed, true);

  const get1 = await handler.fetch(
    new Request(`https://worker.test/cod?session_id=${sessionId}`, {
      headers: { Origin: ALLOWED_ORIGIN, 'CF-Connecting-IP': '198.51.100.10' },
    }),
    env
  );
  const get2 = await handler.fetch(
    new Request(`https://worker.test/cod?session_id=${sessionId}`, {
      headers: { Origin: ALLOWED_ORIGIN, 'CF-Connecting-IP': '198.51.100.10' },
    }),
    env
  );
  assert.equal(get1.status, 200);
  assert.equal(get2.status, 200);
  const data1 = await get1.json();
  const data2 = await get2.json();
  assert.equal(data1.code, data2.code);
  assert.match(data1.code, /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{4}-[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{4}-[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{4}$/);

  const countRow = await db.prepare('SELECT COUNT(*) AS n FROM licenses').first();
  assert.equal(countRow.n, 1);
});

// 5. Unique codes across multiple buyers
test('multiple paid sessions receive distinct unambiguous codes >= 10 chars', async () => {
  const db = createInMemoryD1();
  const nowSec = 1764576000;
  const handler = createHandler({ nowSec: () => nowSec });
  const env = makeTestEnv(db);

  const codes = new Set();
  for (let i = 1; i <= 25; i += 1) {
    const sid = `cs_live_buyer_session_${String(i).padStart(4, '0')}`;
    const rawBody = makeSessionEvent('checkout.session.completed', { id: sid });
    const sigHeader = await signWebhook(rawBody, TEST_WEBHOOK_SECRET, nowSec);
    const res = await handler.fetch(
      new Request('https://worker.test/stripe-webhook', {
        method: 'POST',
        headers: { 'Stripe-Signature': sigHeader },
        body: rawBody,
      }),
      env
    );
    assert.equal(res.status, 200);

    const codRes = await handler.fetch(
      new Request(`https://worker.test/cod?session_id=${sid}`, {
        headers: { 'CF-Connecting-IP': `198.51.100.${i}` },
      }),
      env
    );
    assert.equal(codRes.status, 200);
    const { code } = await codRes.json();
    const norm = normalizeCode(code);
    assert.ok(norm.length >= 10);
    assert.equal(/[01OIL]/.test(norm), false, 'code must not contain ambiguous characters 0, 1, O, I, L');
    codes.add(norm);
  }
  assert.equal(codes.size, 25, 'every buyer must get a unique code');
});

// 6. Code collision retry
test('code collision retries cleanly without overwriting existing buyer license', async () => {
  const db = createInMemoryD1();
  const nowSec = 1764576000;
  const sequence = ['AAAA2222BBBB', 'AAAA2222BBBB', 'CCCC3333DDDD'];
  let idx = 0;
  const handler = createHandler({
    nowSec: () => nowSec,
    codeGenerator: () => sequence[idx++],
  });
  const env = makeTestEnv(db);

  for (const sid of ['cs_test_collision_000001', 'cs_test_collision_000002']) {
    const rawBody = makeSessionEvent('checkout.session.completed', { id: sid });
    const sigHeader = await signWebhook(rawBody, TEST_WEBHOOK_SECRET, nowSec);
    const res = await handler.fetch(
      new Request('https://worker.test/stripe-webhook', {
        method: 'POST',
        headers: { 'Stripe-Signature': sigHeader },
        body: rawBody,
      }),
      env
    );
    assert.equal(res.status, 200);
  }

  const r1 = await (await handler.fetch(new Request('https://worker.test/cod?session_id=cs_test_collision_000001'), env)).json();
  const r2 = await (await handler.fetch(new Request('https://worker.test/cod?session_id=cs_test_collision_000002'), env)).json();
  assert.equal(r1.code, 'AAAA-2222-BBBB');
  assert.equal(r2.code, 'CCCC-3333-DDDD');
});

// 7. GET /cod fallback to Stripe API before webhook arrives, then webhook arrives idempotently
test('GET /cod falls back to Stripe API if webhook is delayed, caches in D1, and stays idempotent with late webhook', async () => {
  const db = createInMemoryD1();
  const nowSec = 1764576000;
  const sid = 'cs_live_fallback_0000001';
  let stripeCalls = 0;

  const handler = createHandler({
    nowSec: () => nowSec,
    fetch: async (url, init) => {
      stripeCalls += 1;
      assert.equal(url, `https://api.stripe.com/v1/checkout/sessions/${sid}`);
      assert.equal(init.headers.Authorization, `Bearer ${TEST_STRIPE_KEY}`);
      return new Response(
        JSON.stringify({
          id: sid,
          status: 'complete',
          payment_status: 'paid',
          payment_link: 'plink_test_jocul_linistii',
          customer_details: { email: 'mama@example.com' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    },
  });
  const env = makeTestEnv(db);

  const res1 = await handler.fetch(new Request(`https://worker.test/cod?session_id=${sid}`), env);
  assert.equal(res1.status, 200);
  const { code: code1 } = await res1.json();
  assert.equal(stripeCalls, 1);

  // Second GET /cod must hit D1 without another Stripe API call
  const res2 = await handler.fetch(new Request(`https://worker.test/cod?session_id=${sid}`), env);
  assert.equal(res2.status, 200);
  const { code: code2 } = await res2.json();
  assert.equal(code2, code1);
  assert.equal(stripeCalls, 1);

  // Late webhook must recognize existing license and not change the code
  const rawBody = makeSessionEvent('checkout.session.completed', { id: sid });
  const sigHeader = await signWebhook(rawBody, TEST_WEBHOOK_SECRET, nowSec);
  const hookRes = await handler.fetch(
    new Request('https://worker.test/stripe-webhook', {
      method: 'POST',
      headers: { 'Stripe-Signature': sigHeader },
      body: rawBody,
    }),
    env
  );
  assert.equal(hookRes.status, 200);
  assert.equal((await hookRes.json()).already_existed, true);

  const res3 = await handler.fetch(new Request(`https://worker.test/cod?session_id=${sid}`), env);
  assert.equal((await res3.json()).code, code1);
});

// 8. Session not paid -> 404 (webhook unpaid, Stripe fallback unpaid, Stripe 404, invalid format 400)
test('unpaid or unknown session returns 404 and invalid session_id returns 400 without Stripe call', async () => {
  const db = createInMemoryD1();
  const nowSec = 1764576000;
  let fetchCalledForInvalid = false;

  const handler = createHandler({
    nowSec: () => nowSec,
    fetch: async (url) => {
      if (url.includes('cs_test_unpaid_00000001')) {
        return new Response(
          JSON.stringify({ id: 'cs_test_unpaid_00000001', status: 'open', payment_status: 'unpaid' }),
          { status: 200 }
        );
      }
      if (url.includes('cs_test_unknown_0000001')) {
        return new Response(JSON.stringify({ error: { message: 'No such checkout.session' } }), { status: 404 });
      }
      fetchCalledForInvalid = true;
      return new Response('', { status: 500 });
    },
  });
  const env = makeTestEnv(db);

  // Unpaid webhook does not issue
  const unpaidBody = makeSessionEvent('checkout.session.completed', {
    id: 'cs_test_unpaid_00000001',
    payment_status: 'unpaid',
  });
  const sig = await signWebhook(unpaidBody, TEST_WEBHOOK_SECRET, nowSec);
  const hookRes = await handler.fetch(
    new Request('https://worker.test/stripe-webhook', {
      method: 'POST',
      headers: { 'Stripe-Signature': sig },
      body: unpaidBody,
    }),
    env
  );
  assert.equal(hookRes.status, 200);
  assert.equal((await hookRes.json()).issued, false);

  // GET /cod on unpaid session -> 404
  const resUnpaid = await handler.fetch(
    new Request('https://worker.test/cod?session_id=cs_test_unpaid_00000001'),
    env
  );
  assert.equal(resUnpaid.status, 404);

  // GET /cod on nonexistent session -> 404
  const resUnknown = await handler.fetch(
    new Request('https://worker.test/cod?session_id=cs_test_unknown_0000001'),
    env
  );
  assert.equal(resUnknown.status, 404);

  // Invalid session_id format -> 400 and never calls fetch
  const resInvalid = await handler.fetch(
    new Request('https://worker.test/cod?session_id=../etc/passwd'),
    env
  );
  assert.equal(resInvalid.status, 400);
  assert.equal(fetchCalledForInvalid, false);
});

// 9. Async delayed payment succeeded + optional payment_link filter
test('async_payment_succeeded issues code and STRIPE_PAYMENT_LINK_ID filters other products', async () => {
  const db = createInMemoryD1();
  const nowSec = 1764576000;
  const handler = createHandler({ nowSec: () => nowSec });
  const env = makeTestEnv(db, { STRIPE_PAYMENT_LINK_ID: 'plink_expected_only' });

  // Wrong payment_link -> ignored
  const wrongLinkBody = makeSessionEvent('checkout.session.completed', {
    id: 'cs_live_wrong_link_00001',
    payment_link: 'plink_other_product',
  });
  const wrongRes = await handler.fetch(
    new Request('https://worker.test/stripe-webhook', {
      method: 'POST',
      headers: { 'Stripe-Signature': await signWebhook(wrongLinkBody, TEST_WEBHOOK_SECRET, nowSec) },
      body: wrongLinkBody,
    }),
    env
  );
  assert.equal((await wrongRes.json()).issued, false);

  // Matching payment_link on async_payment_succeeded -> issued
  const okBody = makeSessionEvent('checkout.session.async_payment_succeeded', {
    id: 'cs_live_async_paid_00001',
    payment_link: 'plink_expected_only',
  });
  const okRes = await handler.fetch(
    new Request('https://worker.test/stripe-webhook', {
      method: 'POST',
      headers: { 'Stripe-Signature': await signWebhook(okBody, TEST_WEBHOOK_SECRET, nowSec) },
      body: okBody,
    }),
    env
  );
  assert.equal((await okRes.json()).issued, true);
});

// 10. POST /verifica accepts issued unique code (case/dash insensitive) and rejects invalid/revoked codes
test('POST /verifica validates issued unique codes and rejects unknown or revoked codes', async () => {
  const db = createInMemoryD1();
  const nowSec = 1764576000;
  const handler = createHandler({ nowSec: () => nowSec });
  const env = makeTestEnv(db);

  const sid = 'cs_live_verify_000000001';
  const rawBody = makeSessionEvent('checkout.session.completed', { id: sid });
  await handler.fetch(
    new Request('https://worker.test/stripe-webhook', {
      method: 'POST',
      headers: { 'Stripe-Signature': await signWebhook(rawBody, TEST_WEBHOOK_SECRET, nowSec) },
      body: rawBody,
    }),
    env
  );
  const { code } = await (await handler.fetch(new Request(`https://worker.test/cod?session_id=${sid}`), env)).json();

  // Exact formatted code -> valid: true
  const v1 = await handler.fetch(
    new Request('https://worker.test/verifica', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: ALLOWED_ORIGIN },
      body: JSON.stringify({ code }),
    }),
    env
  );
  assert.equal(v1.status, 200);
  assert.deepEqual(await v1.json(), { valid: true });

  // Lowercase without dashes + surrounding spaces -> valid: true
  const v2 = await handler.fetch(
    new Request('https://worker.test/verifica', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: `  ${code.replace(/-/g, '').toLowerCase()}  ` }),
    }),
    env
  );
  assert.deepEqual(await v2.json(), { valid: true });

  // Wrong code -> valid: false
  const v3 = await handler.fetch(
    new Request('https://worker.test/verifica', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: 'ZZZZ-9999-XXXX' }),
    }),
    env
  );
  assert.deepEqual(await v3.json(), { valid: false });

  // Revoke license in DB -> valid: false & GET /cod -> 404
  await db.prepare("UPDATE licenses SET status = 'revoked' WHERE session_id = ?").bind(sid).run();
  const vRevoked = await handler.fetch(
    new Request('https://worker.test/verifica', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code }),
    }),
    env
  );
  assert.deepEqual(await vRevoked.json(), { valid: false });
  const codRevoked = await handler.fetch(new Request(`https://worker.test/cod?session_id=${sid}`), env);
  assert.equal(codRevoked.status, 404);
});

// 11. Old common code stays accepted (via SHA-256 hash without storing plaintext code)
test('POST /verifica keeps the old common code valid via SHA-256 hash', async () => {
  const db = createInMemoryD1();
  const handler = createHandler();

  // Verify wrangler.toml contains the exact public CODE_HASH from jocul-linistii
  assert.ok(
    WRANGLER_TOML.includes(`LEGACY_CODE_HASH = "${DEFAULT_LEGACY_CODE_HASH}"`),
    'wrangler.toml must configure the exact public LEGACY_CODE_HASH'
  );
  assert.equal(DEFAULT_LEGACY_CODE_HASH.length, 64);

  // Test legacy verification logic with a synthetic old code hash (never embedding the real plaintext code)
  const syntheticOldCode = 'STEA-VECHE-2026';
  const syntheticHash = await sha256Hex(normalizeCode(syntheticOldCode));
  const env = makeTestEnv(db, { LEGACY_CODE_HASH: syntheticHash });

  const vExact = await handler.fetch(
    new Request('https://worker.test/verifica', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: 'stea veche 2026' }),
    }),
    env
  );
  assert.equal(vExact.status, 200);
  assert.deepEqual(await vExact.json(), { valid: true });

  const vBad = await handler.fetch(
    new Request('https://worker.test/verifica', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: 'ALT-COD-GRESIT' }),
    }),
    env
  );
  assert.equal(vBad.status, 200);
  assert.deepEqual(await vBad.json(), { valid: false });
});

// 12. Rate limiting on POST /verifica (both binding and D1 fallback)
test('POST /verifica enforces rate limiting (Cloudflare binding and D1 fallback)', async () => {
  // Part A: Cloudflare [[ratelimits]] binding
  const dbA = createInMemoryD1();
  const handlerA = createHandler();
  const envA = makeTestEnv(dbA, { VERIFY_RATE_LIMITER: createFakeRateLimiter(2) });

  for (let i = 0; i < 2; i += 1) {
    const res = await handlerA.fetch(
      new Request('https://worker.test/verifica', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.5' },
        body: JSON.stringify({ code: 'FAKE-CODE-1234' }),
      }),
      envA
    );
    assert.equal(res.status, 200);
  }
  const resBlockedA = await handlerA.fetch(
    new Request('https://worker.test/verifica', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.5' },
      body: JSON.stringify({ code: 'FAKE-CODE-1234' }),
    }),
    envA
  );
  assert.equal(resBlockedA.status, 429);
  assert.ok(resBlockedA.headers.get('Retry-After'));

  // Part B: D1 fallback rate limiter (15/60s) + window reset
  const dbB = createInMemoryD1();
  let currentSec = 1764576000;
  const handlerB = createHandler({ nowSec: () => currentSec });
  const envB = makeTestEnv(dbB);

  for (let i = 0; i < 15; i += 1) {
    const res = await handlerB.fetch(
      new Request('https://worker.test/verifica', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.9' },
        body: JSON.stringify({ code: 'FAKE-CODE-1234' }),
      }),
      envB
    );
    assert.equal(res.status, 200);
  }
  const res16 = await handlerB.fetch(
    new Request('https://worker.test/verifica', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.9' },
      body: JSON.stringify({ code: 'FAKE-CODE-1234' }),
    }),
    envB
  );
  assert.equal(res16.status, 429);

  // Advance clock by 60s -> allowed again
  currentSec += 60;
  const resAfterWindow = await handlerB.fetch(
    new Request('https://worker.test/verifica', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.9' },
      body: JSON.stringify({ code: 'FAKE-CODE-1234' }),
    }),
    envB
  );
  assert.equal(resAfterWindow.status, 200);
});

// 13. Strict CORS only for https://ramanul.github.io
test('CORS allows only https://ramanul.github.io and blocks other origins', async () => {
  const db = createInMemoryD1();
  const handler = createHandler();
  const env = makeTestEnv(db);

  // Allowed preflight
  const preOk = await handler.fetch(
    new Request('https://worker.test/verifica', {
      method: 'OPTIONS',
      headers: { Origin: ALLOWED_ORIGIN },
    }),
    env
  );
  assert.equal(preOk.status, 204);
  assert.equal(preOk.headers.get('Access-Control-Allow-Origin'), ALLOWED_ORIGIN);
  assert.equal(preOk.headers.get('Vary'), 'Origin');

  // Allowed POST
  const postOk = await handler.fetch(
    new Request('https://worker.test/verifica', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: ALLOWED_ORIGIN },
      body: JSON.stringify({ code: 'NONEXISTENT1' }),
    }),
    env
  );
  assert.equal(postOk.status, 200);
  assert.equal(postOk.headers.get('Access-Control-Allow-Origin'), ALLOWED_ORIGIN);

  // Disallowed origins
  for (const badOrigin of [
    'https://evil.example',
    'https://ramanul.github.io.evil.example',
    'http://ramanul.github.io',
  ]) {
    const preBad = await handler.fetch(
      new Request('https://worker.test/verifica', {
        method: 'OPTIONS',
        headers: { Origin: badOrigin },
      }),
      env
    );
    assert.equal(preBad.status, 403);
    assert.equal(preBad.headers.get('Access-Control-Allow-Origin'), null);

    const getBad = await handler.fetch(
      new Request('https://worker.test/cod?session_id=cs_test_1234567890', {
        headers: { Origin: badOrigin },
      }),
      env
    );
    assert.equal(getBad.status, 403);
    assert.equal(getBad.headers.get('Access-Control-Allow-Origin'), null);
    assert.equal(getBad.headers.get('Vary'), 'Origin');
  }
});

// 14. Multi-origin strict allowlist (luminita.pages.dev + jocul-linistii.pages.dev + github.io)
test('CORS supports strict comma-separated allowlist and reflects exact validated origin', async () => {
  const db = createInMemoryD1();
  const handler = createHandler();
  const allowlist = 'https://luminita.pages.dev, https://jocul-linistii.pages.dev, https://ramanul.github.io/';
  const env = makeTestEnv(db, { ALLOWED_ORIGIN: allowlist });

  assert.ok(
    WRANGLER_TOML.includes('https://luminita.pages.dev') &&
      WRANGLER_TOML.includes('https://jocul-linistii.pages.dev') &&
      WRANGLER_TOML.includes('https://ramanul.github.io'),
    'wrangler.toml must allow luminita.pages.dev, jocul-linistii.pages.dev, and github.io origins'
  );

  for (const okOrigin of [
    'https://luminita.pages.dev',
    'https://jocul-linistii.pages.dev',
    'https://ramanul.github.io',
  ]) {
    const pre = await handler.fetch(
      new Request('https://worker.test/verifica', {
        method: 'OPTIONS',
        headers: { Origin: okOrigin },
      }),
      env
    );
    assert.equal(pre.status, 204);
    assert.equal(pre.headers.get('Access-Control-Allow-Origin'), okOrigin);
    assert.equal(pre.headers.get('Vary'), 'Origin');

    const post = await handler.fetch(
      new Request('https://worker.test/verifica', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: okOrigin },
        body: JSON.stringify({ code: 'NONEXISTENT1' }),
      }),
      env
    );
    assert.equal(post.status, 200);
    assert.equal(post.headers.get('Access-Control-Allow-Origin'), okOrigin);
    assert.equal(post.headers.get('Vary'), 'Origin');
  }

  for (const badOrigin of [
    'https://luminita.pages.dev.evil.example',
    'https://jocul-linistii.pages.dev.evil.example',
    'https://evil.pages.dev',
    'http://luminita.pages.dev',
    'http://jocul-linistii.pages.dev',
    'https://luminita.pages.dev:8443',
    'https://luminita.pages.dev/',
    'null',
  ]) {
    const preBad = await handler.fetch(
      new Request('https://worker.test/verifica', {
        method: 'OPTIONS',
        headers: { Origin: badOrigin },
      }),
      env
    );
    assert.equal(preBad.status, 403);
    assert.equal(preBad.headers.get('Access-Control-Allow-Origin'), null);
    assert.equal(preBad.headers.get('Vary'), 'Origin');
  }

  // Requests without Origin header must not emit Access-Control-Allow-Origin but keep Vary: Origin
  const noOrigin = await handler.fetch(
    new Request('https://worker.test/verifica', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: 'NONEXISTENT1' }),
    }),
    env
  );
  assert.equal(noOrigin.status, 200);
  assert.equal(noOrigin.headers.get('Access-Control-Allow-Origin'), null);
  assert.equal(noOrigin.headers.get('Vary'), 'Origin');

  // Empty ALLOWED_ORIGIN fails closed (never falls back to wildcard)
  const emptyEnv = makeTestEnv(db, { ALLOWED_ORIGIN: '   , * , null ' });
  const failClosed = await handler.fetch(
    new Request('https://worker.test/verifica', {
      method: 'OPTIONS',
      headers: { Origin: 'https://jocul-linistii.pages.dev' },
    }),
    emptyEnv
  );
  assert.equal(failClosed.status, 403);
});

// 12. Family beta test: tester codes and POST /feedback
const TESTER_CODE = 'TSTR2345ABCD';
function seedTester(db, code = TESTER_CODE, status = 'active') {
  db.sqlite
    .prepare("INSERT INTO licenses (code, session_id, created_at, status, payment_link) VALUES (?, ?, '2026-12-05T00:00:00Z', ?, 'tester')")
    .run(code, `tester:${code.slice(0, 6)}`, status);
}
function postFeedback(handler, env, body, origin = ALLOWED_ORIGIN) {
  const headers = { 'Content-Type': 'application/json' };
  if (origin) headers.Origin = origin;
  return handler.fetch(
    new Request('https://worker.test/feedback', { method: 'POST', headers, body: JSON.stringify(body) }),
    env
  );
}
const NIGHT_OK = {
  code: 'tstr-2345-abcd',
  kind: 'night',
  night: 3,
  answers: { calm: 'partly', ease: 4, problem: 'Microfonul a pornit greu', completed: true, started: 1, mode: 'quiet', sec: 'c' },
  meta: { platform: 'android', inApp: true, device: 'dev0000aaaa' },
};

test('POST /verifica marks tester codes with tester:true and leaves buyer codes unchanged', async () => {
  const db = createInMemoryD1();
  seedTester(db);
  db.sqlite
    .prepare("INSERT INTO licenses (code, session_id, created_at, status, payment_link) VALUES ('BUYR2345ABCD', 'cs_live_buyer_00000001', '2026-12-05T00:00:00Z', 'active', 'plink_x')")
    .run();
  const handler = createHandler({ nowSec: () => 1764576000 });
  const env = makeTestEnv(db);
  const verify = async (code) =>
    (await handler.fetch(
      new Request('https://worker.test/verifica', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: ALLOWED_ORIGIN },
        body: JSON.stringify({ code }),
      }),
      env
    )).json();
  assert.deepEqual(await verify('TSTR-2345-ABCD'), { valid: true, tester: true });
  assert.deepEqual(await verify('BUYR-2345-ABCD'), { valid: true });
});

test('POST /feedback stores a hashed tester id, never the code, and only for active tester codes', async () => {
  const db = createInMemoryD1();
  seedTester(db);
  seedTester(db, 'REVK2345ABCD', 'revoked');
  db.sqlite
    .prepare("INSERT INTO licenses (code, session_id, created_at, status, payment_link) VALUES ('BUYR2345ABCD', 'cs_live_buyer_00000002', '2026-12-05T00:00:00Z', 'active', 'plink_x')")
    .run();
  const handler = createHandler({ nowSec: () => 1764576000, nowIso: () => '2026-12-05T20:00:00.000Z' });
  const env = makeTestEnv(db);

  const ok = await postFeedback(handler, env, NIGHT_OK);
  assert.equal(ok.status, 200);
  assert.deepEqual(await ok.json(), { ok: true });
  const rows = db.sqlite.prepare('SELECT * FROM feedback').all();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].tester, (await sha256Hex(TESTER_CODE)).slice(0, 12));
  assert.equal(JSON.stringify(rows[0]).includes(TESTER_CODE), false);
  assert.equal(rows[0].in_app, 1);
  assert.equal(rows[0].platform, 'android');
  assert.equal(JSON.parse(rows[0].answers).problem, 'Microfonul a pornit greu');

  for (const code of ['BUYR-2345-ABCD', 'REVK-2345-ABCD', 'NOPE-0000-0000', '']) {
    const res = await postFeedback(handler, env, { ...NIGHT_OK, code });
    assert.equal(res.status, 403, code);
  }
  const foreign = await postFeedback(handler, env, NIGHT_OK, 'https://evil.example');
  assert.equal(foreign.status, 403);
  assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM feedback').get().n, 1);
});

test('POST /feedback validates answers strictly (enums, ranges, 500-char text, final night 0)', async () => {
  const db = createInMemoryD1();
  seedTester(db);
  const handler = createHandler({ nowSec: () => 1764576000 });
  const env = makeTestEnv(db);
  const bad = [
    { ...NIGHT_OK, kind: 'other' },
    { ...NIGHT_OK, night: 0 },
    { ...NIGHT_OK, night: 61 },
    { ...NIGHT_OK, answers: { ...NIGHT_OK.answers, calm: 'maybe' } },
    { ...NIGHT_OK, answers: { ...NIGHT_OK.answers, ease: 6 } },
    { ...NIGHT_OK, answers: { ...NIGHT_OK.answers, problem: 'x'.repeat(501) } },
    { ...NIGHT_OK, answers: { ...NIGHT_OK.answers, day: '05.12.2026' } },
    { ...NIGHT_OK, answers: { ...NIGHT_OK.answers, day: 20261205 } },
    { ...NIGHT_OK, meta: { ...NIGHT_OK.meta, device: 'BAD DEVICE' } },
    { ...NIGHT_OK, meta: { ...NIGHT_OK.meta, platform: 'windows' } },
    { ...NIGHT_OK, kind: 'final', night: 5, answers: { again: 'yes', pay: 'yes', recommend: 'yes', change: '' } },
    { ...NIGHT_OK, kind: 'final', answers: { again: 'yes', pay: 'sure', recommend: 'yes', change: '' } },
  ];
  for (const body of bad) {
    const res = await postFeedback(handler, env, body);
    assert.equal(res.status, 400, JSON.stringify(body).slice(0, 120));
  }
  const fin = await postFeedback(handler, env, {
    ...NIGHT_OK,
    kind: 'final',
    night: undefined,
    answers: { again: 'yes', pay: 'maybe', recommend: 'yes', change: 'Mai multe animale', nights: 9 },
  });
  assert.equal(fin.status, 200);
  const skip = await postFeedback(handler, env, {
    ...NIGHT_OK,
    night: 4,
    answers: { skipped: true, completed: false, started: 2, mode: 'finger', sec: 'a', day: '2026-12-05', extra: 'dropped' },
  });
  assert.equal(skip.status, 200);
  const rows = db.sqlite.prepare('SELECT kind, night, answers FROM feedback ORDER BY kind, night').all();
  assert.deepEqual(rows.map((r) => `${r.kind}:${r.night}`), ['final:0', 'night:4']);
  assert.deepEqual(JSON.parse(rows[1].answers), { skipped: true, completed: false, started: 2, mode: 'finger', sec: 'a', day: '2026-12-05' });
});

test('POST /feedback keeps two devices apart and lets the same device correct its answer', async () => {
  const db = createInMemoryD1();
  seedTester(db);
  const handler = createHandler({ nowSec: () => 1764576000 });
  const env = makeTestEnv(db);
  await postFeedback(handler, env, NIGHT_OK);
  await postFeedback(handler, env, { ...NIGHT_OK, meta: { ...NIGHT_OK.meta, device: 'dev0000bbbb' } });
  await postFeedback(handler, env, { ...NIGHT_OK, answers: { ...NIGHT_OK.answers, calm: 'yes' } });
  const rows = db.sqlite.prepare('SELECT device, answers FROM feedback ORDER BY device').all();
  assert.equal(rows.length, 2);
  assert.equal(JSON.parse(rows[0].answers).calm, 'yes');
});

test('POST /feedback is rate limited per IP and rejects oversized bodies', async () => {
  const db = createInMemoryD1();
  seedTester(db);
  const handler = createHandler({ nowSec: () => 1764576000 });
  const env = makeTestEnv(db, { FEEDBACK_RATE_LIMITER: createFakeRateLimiter(2) });
  assert.equal((await postFeedback(handler, env, NIGHT_OK)).status, 200);
  assert.equal((await postFeedback(handler, env, NIGHT_OK)).status, 200);
  assert.equal((await postFeedback(handler, env, NIGHT_OK)).status, 429);
  const env2 = makeTestEnv(createInMemoryD1());
  const big = await postFeedback(handler, env2, { ...NIGHT_OK, pad: 'x'.repeat(5000) });
  assert.equal(big.status, 413);
});

// Run all tests sequentially and print exact summary line `PASS n FAIL m`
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
if (failed > 0) {
  process.exitCode = 1;
}
