export const DEFAULT_ALLOWED_ORIGIN = 'https://ramanul.github.io';

export function resolveAllowedOrigin(env) {
  const raw = typeof env?.ALLOWED_ORIGIN === 'string' && env.ALLOWED_ORIGIN.trim()
    ? env.ALLOWED_ORIGIN.trim()
    : DEFAULT_ALLOWED_ORIGIN;
  return raw.replace(/\/+$/, '');
}

export function isOriginAllowed(origin, allowedOrigin) {
  return typeof origin === 'string' && origin === allowedOrigin;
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
    headers['Access-Control-Allow-Origin'] = allowedOrigin;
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
      'Access-Control-Allow-Origin': allowedOrigin,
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
