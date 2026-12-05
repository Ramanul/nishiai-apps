import {
  DEFAULT_LEGACY_CODE_HASH,
  formatCode,
  normalizeCode,
  sha256Hex,
  timingSafeEqualString,
  verifyStripeSignature,
} from './crypto.js';
import {
  buildCorsHeaders,
  handlePreflight,
  jsonResponse,
  rejectDisallowedOrigin,
  resolveAllowedOrigin,
} from './cors.js';
import {
  checkD1RateLimit,
  getLicenseByCode,
  getLicenseBySessionId,
  issueOrGetLicense,
} from './store.js';
import {
  extractPaymentLinkId,
  extractSessionEmail,
  fetchStripeCheckoutSession,
  isSessionPaid,
  isValidSessionId,
} from './stripe.js';
import { validateFeedback } from './feedback.js';

const MAX_WEBHOOK_BYTES = 256 * 1024;
const MAX_VERIFY_BYTES = 4 * 1024;
const VERIFY_FALLBACK_LIMIT = 15;
const CODE_FETCH_FALLBACK_LIMIT = 20;
const FEEDBACK_FALLBACK_LIMIT = 20;
const TESTER_LINK = 'tester';
const RATE_LIMIT_WINDOW_SEC = 60;

async function readBoundedText(request, maxBytes) {
  const contentLength = request.headers.get('Content-Length');
  if (contentLength !== null) {
    const parsed = Number(contentLength);
    if (Number.isFinite(parsed) && parsed > maxBytes) {
      return { ok: false, tooLarge: true };
    }
  }
  if (!request.body) {
    return { ok: true, text: '' };
  }
  const reader = request.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        return { ok: false, tooLarge: true };
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const combined = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { ok: true, text: new TextDecoder().decode(combined) };
}

function getClientKey(request, routeTag) {
  const ip =
    request.headers.get('CF-Connecting-IP') ||
    request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() ||
    'unknown';
  return `${routeTag}:${ip}`;
}

async function enforceRateLimit(request, env, { bindingName, routeTag, fallbackLimit, nowSec }) {
  const key = getClientKey(request, routeTag);
  const limiter = env?.[bindingName];
  if (limiter && typeof limiter.limit === 'function') {
    const { success } = await limiter.limit({ key });
    return { success: Boolean(success), retryAfterSec: RATE_LIMIT_WINDOW_SEC };
  }
  if (env?.LICENSES_DB) {
    return checkD1RateLimit(env.LICENSES_DB, key, {
      limit: fallbackLimit,
      windowSec: RATE_LIMIT_WINDOW_SEC,
      nowSec,
    });
  }
  return { success: true, retryAfterSec: RATE_LIMIT_WINDOW_SEC };
}

async function hashOptionalEmail(email) {
  if (!email) return null;
  return sha256Hex(email);
}

async function handleStripeWebhook(request, env, deps) {
  if (request.method !== 'POST') {
    return jsonResponse({ error: 'method_not_allowed' }, { status: 405 });
  }
  if (!env?.STRIPE_WEBHOOK_SECRET) {
    console.error(JSON.stringify({ event: 'webhook_misconfigured', reason: 'missing_secret' }));
    return jsonResponse({ error: 'server_misconfigured' }, { status: 500 });
  }
  if (!env?.LICENSES_DB) {
    console.error(JSON.stringify({ event: 'webhook_misconfigured', reason: 'missing_db' }));
    return jsonResponse({ error: 'server_misconfigured' }, { status: 500 });
  }

  const bodyResult = await readBoundedText(request, MAX_WEBHOOK_BYTES);
  if (!bodyResult.ok) {
    return jsonResponse({ error: 'payload_too_large' }, { status: 413 });
  }

  const sigHeader = request.headers.get('Stripe-Signature');
  const verification = await verifyStripeSignature(
    bodyResult.text,
    sigHeader,
    env.STRIPE_WEBHOOK_SECRET,
    { nowSec: deps.nowSec() }
  );
  if (!verification.ok) {
    console.error(JSON.stringify({ event: 'webhook_sig_failed', reason: verification.reason }));
    return jsonResponse({ error: 'invalid_signature' }, { status: 400 });
  }

  let stripeEvent;
  try {
    stripeEvent = JSON.parse(bodyResult.text);
  } catch {
    return jsonResponse({ error: 'invalid_json' }, { status: 400 });
  }

  const eventType = stripeEvent?.type;
  if (
    eventType !== 'checkout.session.completed' &&
    eventType !== 'checkout.session.async_payment_succeeded'
  ) {
    return jsonResponse({ received: true, ignored: true });
  }

  const session = stripeEvent?.data?.object;
  if (!isSessionPaid(session, env.STRIPE_PAYMENT_LINK_ID || '')) {
    console.log(
      JSON.stringify({
        event: 'webhook_session_not_paid',
        type: eventType,
        payment_status: session?.payment_status ?? null,
      })
    );
    return jsonResponse({ received: true, issued: false, reason: 'not_paid' });
  }

  const emailHash = await hashOptionalEmail(extractSessionEmail(session));
  const { created } = await issueOrGetLicense(env.LICENSES_DB, {
    sessionId: session.id,
    emailHash,
    paymentLink: extractPaymentLinkId(session),
    nowIso: deps.nowIso(),
    codeGenerator: deps.codeGenerator,
  });

  console.log(
    JSON.stringify({
      event: 'webhook_license_processed',
      type: eventType,
      created,
    })
  );

  return jsonResponse({ received: true, issued: true, already_existed: !created });
}

async function handleGetCode(request, url, env, deps, allowedOrigin) {
  if (request.method === 'OPTIONS') {
    return handlePreflight(request, allowedOrigin, 'GET, OPTIONS');
  }
  const originRejection = rejectDisallowedOrigin(request, allowedOrigin);
  if (originRejection) return originRejection;

  const corsHeaders = buildCorsHeaders(request, allowedOrigin);
  if (request.method !== 'GET') {
    return jsonResponse({ error: 'method_not_allowed' }, { status: 405, headers: corsHeaders });
  }

  const rl = await enforceRateLimit(request, env, {
    bindingName: 'CODE_FETCH_RATE_LIMITER',
    routeTag: 'cod',
    fallbackLimit: CODE_FETCH_FALLBACK_LIMIT,
    nowSec: deps.nowSec(),
  });
  if (!rl.success) {
    return jsonResponse(
      { error: 'rate_limited' },
      { status: 429, headers: { ...corsHeaders, 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  const sessionId = url.searchParams.get('session_id') || '';
  if (!isValidSessionId(sessionId)) {
    return jsonResponse({ error: 'invalid_session_id' }, { status: 400, headers: corsHeaders });
  }

  if (!env?.LICENSES_DB) {
    return jsonResponse({ error: 'server_misconfigured' }, { status: 500, headers: corsHeaders });
  }

  const stored = await getLicenseBySessionId(env.LICENSES_DB, sessionId);
  if (stored) {
    if (stored.status !== 'active') {
      return jsonResponse({ error: 'session_not_paid' }, { status: 404, headers: corsHeaders });
    }
    return jsonResponse(
      { code: formatCode(stored.code), status: stored.status },
      { status: 200, headers: corsHeaders }
    );
  }

  // Fallback: webhook may not have arrived yet; verify directly with Stripe API.
  if (!env.STRIPE_SECRET_KEY) {
    return jsonResponse({ error: 'session_not_paid' }, { status: 404, headers: corsHeaders });
  }

  const stripeRes = await fetchStripeCheckoutSession(sessionId, env.STRIPE_SECRET_KEY, deps.fetch);
  if (!stripeRes.ok) {
    if (stripeRes.notFound) {
      return jsonResponse({ error: 'session_not_paid' }, { status: 404, headers: corsHeaders });
    }
    console.error(
      JSON.stringify({ event: 'stripe_fallback_error', status: stripeRes.status })
    );
    return jsonResponse({ error: 'upstream_error' }, { status: 502, headers: corsHeaders });
  }

  if (!isSessionPaid(stripeRes.session, env.STRIPE_PAYMENT_LINK_ID || '')) {
    return jsonResponse({ error: 'session_not_paid' }, { status: 404, headers: corsHeaders });
  }

  const emailHash = await hashOptionalEmail(extractSessionEmail(stripeRes.session));
  const { license } = await issueOrGetLicense(env.LICENSES_DB, {
    sessionId,
    emailHash,
    paymentLink: extractPaymentLinkId(stripeRes.session),
    nowIso: deps.nowIso(),
    codeGenerator: deps.codeGenerator,
  });

  if (license.status !== 'active') {
    return jsonResponse({ error: 'session_not_paid' }, { status: 404, headers: corsHeaders });
  }

  return jsonResponse(
    { code: formatCode(license.code), status: license.status },
    { status: 200, headers: corsHeaders }
  );
}

async function handleVerifyCode(request, env, deps, allowedOrigin) {
  if (request.method === 'OPTIONS') {
    return handlePreflight(request, allowedOrigin, 'POST, OPTIONS');
  }
  const originRejection = rejectDisallowedOrigin(request, allowedOrigin);
  if (originRejection) return originRejection;

  const corsHeaders = buildCorsHeaders(request, allowedOrigin);
  if (request.method !== 'POST') {
    return jsonResponse({ valid: false, error: 'method_not_allowed' }, { status: 405, headers: corsHeaders });
  }

  const rl = await enforceRateLimit(request, env, {
    bindingName: 'VERIFY_RATE_LIMITER',
    routeTag: 'verifica',
    fallbackLimit: VERIFY_FALLBACK_LIMIT,
    nowSec: deps.nowSec(),
  });
  if (!rl.success) {
    return jsonResponse(
      { valid: false, error: 'rate_limited' },
      { status: 429, headers: { ...corsHeaders, 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  const bodyResult = await readBoundedText(request, MAX_VERIFY_BYTES);
  if (!bodyResult.ok) {
    return jsonResponse({ valid: false, error: 'payload_too_large' }, { status: 413, headers: corsHeaders });
  }

  let payload;
  try {
    payload = JSON.parse(bodyResult.text);
  } catch {
    return jsonResponse({ valid: false, error: 'invalid_json' }, { status: 400, headers: corsHeaders });
  }

  if (!payload || typeof payload.code !== 'string') {
    return jsonResponse({ valid: false, error: 'missing_code' }, { status: 400, headers: corsHeaders });
  }

  const normalized = normalizeCode(payload.code);
  if (!normalized || normalized.length > 64) {
    return jsonResponse({ valid: false }, { status: 200, headers: corsHeaders });
  }

  // 1. Keep the legacy shared code valid so earlier buyers never lose access.
  const legacyHash = (
    typeof env?.LEGACY_CODE_HASH === 'string' && env.LEGACY_CODE_HASH.trim()
      ? env.LEGACY_CODE_HASH.trim()
      : DEFAULT_LEGACY_CODE_HASH
  ).toLowerCase();

  const candidateHash = await sha256Hex(normalized);
  if (await timingSafeEqualString(candidateHash, legacyHash)) {
    return jsonResponse({ valid: true }, { status: 200, headers: corsHeaders });
  }

  // 2. Check issued unique codes in D1.
  if (!env?.LICENSES_DB) {
    return jsonResponse({ valid: false, error: 'server_misconfigured' }, { status: 500, headers: corsHeaders });
  }

  const row = await getLicenseByCode(env.LICENSES_DB, normalized);
  if (row && row.status === 'active') {
    const body = row.payment_link === TESTER_LINK ? { valid: true, tester: true } : { valid: true };
    return jsonResponse(body, { status: 200, headers: corsHeaders });
  }

  return jsonResponse({ valid: false }, { status: 200, headers: corsHeaders });
}

async function handleFeedback(request, env, deps, allowedOrigin) {
  if (request.method === 'OPTIONS') {
    return handlePreflight(request, allowedOrigin, 'POST, OPTIONS');
  }
  const originRejection = rejectDisallowedOrigin(request, allowedOrigin);
  if (originRejection) return originRejection;

  const corsHeaders = buildCorsHeaders(request, allowedOrigin);
  if (request.method !== 'POST') {
    return jsonResponse({ ok: false, error: 'method_not_allowed' }, { status: 405, headers: corsHeaders });
  }

  const rl = await enforceRateLimit(request, env, {
    bindingName: 'FEEDBACK_RATE_LIMITER',
    routeTag: 'feedback',
    fallbackLimit: FEEDBACK_FALLBACK_LIMIT,
    nowSec: deps.nowSec(),
  });
  if (!rl.success) {
    return jsonResponse(
      { ok: false, error: 'rate_limited' },
      { status: 429, headers: { ...corsHeaders, 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  const bodyResult = await readBoundedText(request, MAX_VERIFY_BYTES);
  if (!bodyResult.ok) {
    return jsonResponse({ ok: false, error: 'payload_too_large' }, { status: 413, headers: corsHeaders });
  }
  let payload;
  try {
    payload = JSON.parse(bodyResult.text);
  } catch {
    return jsonResponse({ ok: false, error: 'invalid_json' }, { status: 400, headers: corsHeaders });
  }
  if (!env?.LICENSES_DB) {
    return jsonResponse({ ok: false, error: 'server_misconfigured' }, { status: 500, headers: corsHeaders });
  }

  // Only active tester codes may send feedback; the code itself is never stored.
  const normalized = normalizeCode(typeof payload?.code === 'string' ? payload.code : '');
  const license = normalized && normalized.length <= 64 ? await getLicenseByCode(env.LICENSES_DB, normalized) : null;
  if (!license || license.status !== 'active' || license.payment_link !== TESTER_LINK) {
    return jsonResponse({ ok: false, error: 'not_a_tester' }, { status: 403, headers: corsHeaders });
  }

  const checked = validateFeedback(payload);
  if (!checked.ok) {
    return jsonResponse({ ok: false, error: checked.error }, { status: 400, headers: corsHeaders });
  }
  const { row } = checked;
  const tester = (await sha256Hex(license.code)).slice(0, 12);
  await env.LICENSES_DB
    .prepare(
      `INSERT OR REPLACE INTO feedback (tester, device, kind, night, created_at, answers, platform, in_app)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(tester, row.device, row.kind, row.night, deps.nowIso(), JSON.stringify(row.answers), row.platform, row.inApp)
    .run();

  return jsonResponse({ ok: true }, { status: 200, headers: corsHeaders });
}

export function createHandler(overrides = {}) {
  const deps = {
    fetch: overrides.fetch || ((...args) => fetch(...args)),
    nowSec: overrides.nowSec || (() => Math.floor(Date.now() / 1000)),
    nowIso: overrides.nowIso || (() => new Date().toISOString()),
    codeGenerator: overrides.codeGenerator,
  };

  return {
    async fetch(request, env) {
      const url = new URL(request.url);
      const allowedOrigin = resolveAllowedOrigin(env);

      try {
        if (url.pathname === '/health' && request.method === 'GET') {
          return jsonResponse({ ok: true });
        }
        if (url.pathname === '/stripe-webhook') {
          return await handleStripeWebhook(request, env, deps);
        }
        if (url.pathname === '/cod') {
          return await handleGetCode(request, url, env, deps, allowedOrigin);
        }
        if (url.pathname === '/verifica') {
          return await handleVerifyCode(request, env, deps, allowedOrigin);
        }
        if (url.pathname === '/feedback') {
          return await handleFeedback(request, env, deps, allowedOrigin);
        }
        return jsonResponse({ error: 'not_found' }, { status: 404 });
      } catch (err) {
        console.error(
          JSON.stringify({
            event: 'unhandled_error',
            path: url.pathname,
            error: err instanceof Error ? err.message : String(err),
          })
        );
        return jsonResponse({ error: 'internal_error' }, { status: 500 });
      }
    },
  };
}

export default createHandler();
