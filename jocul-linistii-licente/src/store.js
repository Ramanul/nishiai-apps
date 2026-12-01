import { generateUniqueCode, normalizeCode } from './crypto.js';

const MAX_GENERATION_ATTEMPTS = 5;

export async function getLicenseBySessionId(db, sessionId) {
  const row = await db
    .prepare(
      'SELECT code, session_id, created_at, status, payment_link FROM licenses WHERE session_id = ?'
    )
    .bind(sessionId)
    .first();
  return row || null;
}

export async function getLicenseByCode(db, rawCode) {
  const normalized = normalizeCode(rawCode);
  if (!normalized) return null;
  const row = await db
    .prepare(
      'SELECT code, session_id, created_at, status, payment_link FROM licenses WHERE code = ?'
    )
    .bind(normalized)
    .first();
  return row || null;
}

/**
 * Atomically issues a unique unlock code for a paid Stripe Checkout Session,
 * or returns the existing code if one was already issued (idempotent even under concurrent calls).
 */
export async function issueOrGetLicense(
  db,
  {
    sessionId,
    emailHash = null,
    paymentLink = null,
    nowIso = new Date().toISOString(),
    codeGenerator = generateUniqueCode,
  }
) {
  const existing = await getLicenseBySessionId(db, sessionId);
  if (existing) {
    return { license: existing, created: false };
  }

  for (let attempt = 0; attempt < MAX_GENERATION_ATTEMPTS; attempt += 1) {
    const candidateCode = normalizeCode(codeGenerator());
    if (candidateCode.length < 10) {
      throw new Error('Generated code must be at least 10 characters');
    }

    const res = await db
      .prepare(
        `INSERT OR IGNORE INTO licenses
           (code, session_id, created_at, status, customer_email_hash, payment_link)
         VALUES (?, ?, ?, 'active', ?, ?)`
      )
      .bind(candidateCode, sessionId, nowIso, emailHash, paymentLink)
      .run();

    // Always re-read by session_id:
    // - If our insert succeeded -> returns our row (created: true).
    // - If a concurrent request inserted for the same session_id first -> returns that row (created: false).
    // - If candidateCode collided with another session's code -> row is null, retry with a fresh code.
    const stored = await getLicenseBySessionId(db, sessionId);
    if (stored) {
      const insertedByUs = Boolean(res?.meta?.changes && res.meta.changes > 0 && stored.code === candidateCode);
      return { license: stored, created: insertedByUs };
    }
  }

  throw new Error('Failed to issue unique code after maximum retries');
}

/**
 * Fixed-window rate limiter backed by D1 (used when Cloudflare [[ratelimits]] binding is not attached).
 */
export async function checkD1RateLimit(
  db,
  key,
  { limit = 15, windowSec = 60, nowSec = Math.floor(Date.now() / 1000) } = {}
) {
  const windowStart = Math.floor(nowSec / windowSec) * windowSec;
  const row = await db
    .prepare(
      `INSERT INTO rate_limits (rl_key, window_start, count)
       VALUES (?, ?, 1)
       ON CONFLICT(rl_key) DO UPDATE SET
         count = CASE
           WHEN rate_limits.window_start = excluded.window_start THEN rate_limits.count + 1
           ELSE 1
         END,
         window_start = excluded.window_start
       RETURNING count, window_start`
    )
    .bind(key, windowStart)
    .first();

  const count = Number(row?.count ?? 1);
  const retryAfterSec = Math.max(1, windowStart + windowSec - nowSec);
  return {
    success: count <= limit,
    count,
    retryAfterSec,
  };
}
