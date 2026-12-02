export const DEFAULT_ALLOWED_ORIGIN = 'https://ramanul.github.io';

export function parseAllowedOrigins(allowed) {
  const rawList = Array.isArray(allowed) || allowed instanceof Set
    ? [...allowed]
    : typeof allowed === 'string'
      ? allowed.split(',')
      : [];
  const out = [];
  for (const item of rawList) {
    if (typeof item !== 'string') continue;
    const norm = item.trim().replace(/\/+$/, '');
    if (!norm || norm === '*' || norm === 'null') continue;
    if (!out.includes(norm)) out.push(norm);
  }
  return out;
}

export function resolveAllowedOrigin(env) {
  if (env && typeof env.ALLOWED_ORIGIN === 'string') {
    return parseAllowedOrigins(env.ALLOWED_ORIGIN);
  }
  return parseAllowedOrigins(DEFAULT_ALLOWED_ORIGIN);
}

export function isOriginAllowed(origin, allowedOrigin) {
  if (typeof origin !== 'string' || !origin || origin === 'null') return false;
  return parseAllowedOrigins(allowedOrigin).includes(origin);
}

export function buildBaseHeaders(extra = {}) {
  return {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...extra,
  };
}

export function buildCorsHeaders(request, allowedOrigin) {
  const origin = request.headers.get('Origin');
  const headers = { Vary: 'Origin' };
  if (isOriginAllowed(origin, allowedOrigin)) {
    headers['Access-Control-Allow-Origin'] = origin;
  }
  return headers;
}

export function handlePreflight(request, allowedOrigin, allowedMethods) {
  const origin = request.headers.get('Origin');
  if (!isOriginAllowed(origin, allowedOrigin)) {
    return new Response(JSON.stringify({ error: 'origin_not_allowed' }), {
      status: 403,
      headers: buildBaseHeaders({ Vary: 'Origin' }),
    });
  }
  return new Response(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': allowedMethods,
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '86400',
      Vary: 'Origin',
    },
  });
}

export function rejectDisallowedOrigin(request, allowedOrigin) {
  const origin = request.headers.get('Origin');
  if (origin && !isOriginAllowed(origin, allowedOrigin)) {
    return new Response(JSON.stringify({ error: 'origin_not_allowed' }), {
      status: 403,
      headers: buildBaseHeaders({ Vary: 'Origin' }),
    });
  }
  return null;
}

export function jsonResponse(body, { status = 200, headers = {} } = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: buildBaseHeaders(headers),
  });
}
