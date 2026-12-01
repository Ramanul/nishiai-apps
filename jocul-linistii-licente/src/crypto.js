// Unambiguous 31-character alphabet (excludes 0, O, 1, I, L).
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 12; // log2(31^12) ~= 59.4 bits of cryptographic entropy.

export const DEFAULT_LEGACY_CODE_HASH =
  'b382ffd92cad5ef7ed8a2ce64da1c2b378091bab1a1d5f87dba9d93822584639';

const encoder = new TextEncoder();

export function normalizeCode(raw) {
  if (typeof raw !== 'string') return '';
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function formatCode(normalized) {
  const clean = normalizeCode(normalized);
  if (!clean) return '';
  const groups = [];
  for (let i = 0; i < clean.length; i += 4) {
    groups.push(clean.slice(i, i + 4));
  }
  return groups.join('-');
}

export function generateUniqueCode(length = CODE_LENGTH) {
  if (!Number.isInteger(length) || length < 10) {
    throw new Error('Code length must be an integer >= 10');
  }
  // Rejection sampling eliminates modulo bias for non-power-of-two alphabet size (31).
  const alphabetLen = CODE_ALPHABET.length;
  const maxUnbiased = Math.floor(256 / alphabetLen) * alphabetLen; // 248
  const buf = new Uint8Array(length * 2);
  let out = '';
  while (out.length < length) {
    crypto.getRandomValues(buf);
    for (let i = 0; i < buf.length && out.length < length; i += 1) {
      if (buf[i] < maxUnbiased) {
        out += CODE_ALPHABET[buf[i] % alphabetLen];
      }
    }
  }
  return out;
}

export function bytesToHex(buffer) {
  const arr = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  let hex = '';
  for (let i = 0; i < arr.length; i += 1) {
    hex += arr[i].toString(16).padStart(2, '0');
  }
  return hex;
}

export async function sha256Hex(input) {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(String(input)));
  return bytesToHex(digest);
}

/**
 * Constant-time string equality.
 * Hashes both inputs to fixed-size 32-byte SHA-256 digests so length differences never short-circuit.
 * Uses native crypto.subtle.timingSafeEqual on Cloudflare Workers and constant-time XOR fallback on Node.
 */
export async function timingSafeEqualString(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const [hashA, hashB] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(a)),
    crypto.subtle.digest('SHA-256', encoder.encode(b)),
  ]);
  if (typeof crypto.subtle.timingSafeEqual === 'function') {
    return crypto.subtle.timingSafeEqual(hashA, hashB);
  }
  const viewA = new Uint8Array(hashA);
  const viewB = new Uint8Array(hashB);
  let diff = 0;
  for (let i = 0; i < viewA.length; i += 1) {
    diff |= viewA[i] ^ viewB[i];
  }
  return diff === 0;
}

export async function computeStripeHmacHex(secret, signedPayload) {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(signedPayload));
  return bytesToHex(sig);
}

export function parseStripeSignatureHeader(headerValue) {
  if (typeof headerValue !== 'string' || !headerValue.trim()) {
    return null;
  }
  let timestamp = null;
  const signatures = [];

  for (const part of headerValue.split(',')) {
    const trimmed = part.trim();
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim();
    if (!val) continue;
    if (key === 't') {
      if (!/^\d+$/.test(val)) return null;
      timestamp = Number(val);
    } else if (key === 'v1') {
      if (/^[a-fA-F0-9]{64}$/.test(val)) {
        signatures.push(val.toLowerCase());
      }
    }
  }

  if (timestamp === null || !Number.isSafeInteger(timestamp) || signatures.length === 0) {
    return null;
  }
  return { timestamp, signatures };
}

/**
 * Verifies a Stripe webhook signature according to Stripe's official manual verification specification:
 * signed_payload = `${t}.${rawBody}`, HMAC-SHA256 with whsec_... secret, constant-time compare against v1.
 */
export async function verifyStripeSignature(
  rawBody,
  signatureHeader,
  webhookSecret,
  { nowSec = Math.floor(Date.now() / 1000), toleranceSec = 300 } = {}
) {
  if (typeof rawBody !== 'string' || typeof webhookSecret !== 'string' || !webhookSecret) {
    return { ok: false, reason: 'missing_secret_or_body' };
  }
  const parsed = parseStripeSignatureHeader(signatureHeader);
  if (!parsed) {
    return { ok: false, reason: 'malformed_header' };
  }
  if (Math.abs(nowSec - parsed.timestamp) > toleranceSec) {
    return { ok: false, reason: 'timestamp_out_of_tolerance' };
  }

  const expectedHex = await computeStripeHmacHex(
    webhookSecret,
    `${parsed.timestamp}.${rawBody}`
  );

  // Check every v1 signature (supports Stripe secret rotation) without short-circuiting.
  let matched = false;
  for (const candidate of parsed.signatures) {
    const eq = await timingSafeEqualString(candidate, expectedHex);
    if (eq) matched = true;
  }

  return matched ? { ok: true, timestamp: parsed.timestamp } : { ok: false, reason: 'signature_mismatch' };
}
