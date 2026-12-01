-- Schema initiala pentru licentele unice ale "Jocului linistii" (Cloudflare D1 / SQLite).
-- session_id are constrangere UNIQUE pentru idempotenta atomica intre webhook si GET /cod.
-- customer_email_hash stocheaza doar amprenta SHA-256 a adresei de email (fara PII in clar).

CREATE TABLE IF NOT EXISTS licenses (
  code TEXT PRIMARY KEY,
  session_id TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
  customer_email_hash TEXT,
  payment_link TEXT
);

CREATE INDEX IF NOT EXISTS idx_licenses_session_id ON licenses(session_id);

-- Tabel de rezerva pentru rate limiting (folosit automat daca binding-ul [[ratelimits]] nu este atasat).
CREATE TABLE IF NOT EXISTS rate_limits (
  rl_key TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  count INTEGER NOT NULL
);
