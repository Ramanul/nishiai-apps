const SESSION_ID_RE = /^cs_(test|live)_[A-Za-z0-9_]{8,200}$/;

export function isValidSessionId(sessionId) {
  return typeof sessionId === 'string' && SESSION_ID_RE.test(sessionId);
}

/**
 * Verifies whether a Stripe Checkout Session object represents a completed paid purchase
 * for this product. Compatible with Stripe Managed Payments (does not rely on invoice fields).
 */
export function isSessionPaid(session, expectedPaymentLinkId = '') {
  if (!session || typeof session !== 'object') return false;
  if (!isValidSessionId(session.id)) return false;
  if (session.payment_status !== 'paid') return false;

  const linkFilter = typeof expectedPaymentLinkId === 'string' ? expectedPaymentLinkId.trim() : '';
  if (linkFilter) {
    const actualLink =
      typeof session.payment_link === 'string'
        ? session.payment_link
        : session.payment_link?.id || '';
    if (actualLink !== linkFilter) return false;
  }
  return true;
}

export function extractSessionEmail(session) {
  const email = session?.customer_details?.email || session?.customer_email || '';
  if (typeof email !== 'string') return '';
  return email.trim().toLowerCase();
}

export function extractPaymentLinkId(session) {
  if (typeof session?.payment_link === 'string') return session.payment_link;
  if (typeof session?.payment_link?.id === 'string') return session.payment_link.id;
  return null;
}

/**
 * Fallback retrieval of a Checkout Session from Stripe API (GET /v1/checkout/sessions/:id).
 * Uses only standard Checkout Session fields supported with Managed Payments.
 */
export async function fetchStripeCheckoutSession(sessionId, stripeSecretKey, fetchImpl = fetch) {
  if (!isValidSessionId(sessionId)) {
    return { ok: false, status: 400, notFound: false };
  }
  if (typeof stripeSecretKey !== 'string' || !stripeSecretKey) {
    return { ok: false, status: 500, notFound: false, missingKey: true };
  }

  const url = `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`;
  let response;
  try {
    response = await fetchImpl(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${stripeSecretKey}`,
        Accept: 'application/json',
      },
    });
  } catch (err) {
    return {
      ok: false,
      status: 502,
      notFound: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }

  if (response.status === 404) {
    return { ok: false, status: 404, notFound: true };
  }
  if (!response.ok) {
    return { ok: false, status: response.status, notFound: false };
  }

  let data;
  try {
    data = await response.json();
  } catch {
    return { ok: false, status: 502, notFound: false };
  }

  if (!data || data.id !== sessionId) {
    return { ok: false, status: 502, notFound: false };
  }
  return { ok: true, status: 200, session: data };
}
