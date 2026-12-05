// Validation for parent feedback from the family beta test. Strict whitelist: anything unknown is rejected.

const MAX_TEXT = 500;
const YES_PARTLY_NO = ['yes', 'partly', 'no'];
const YES_MAYBE_NO = ['yes', 'maybe', 'no'];

function cleanText(value) {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') return null;
  // Drop control characters except newline; trim; enforce the length cap.
  const text = value.replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, '').trim();
  return text.length > MAX_TEXT ? null : text;
}

function oneOf(value, allowed) {
  return typeof value === 'string' && allowed.includes(value) ? value : null;
}

function intIn(value, min, max) {
  return Number.isInteger(value) && value >= min && value <= max ? value : null;
}

/** Returns { ok: true, row } or { ok: false, error }. row has kind, night, answers (object), platform, inApp, device. */
export function validateFeedback(payload) {
  if (!payload || typeof payload !== 'object') return { ok: false, error: 'invalid_payload' };
  const kind = oneOf(payload.kind, ['night', 'final']);
  if (!kind) return { ok: false, error: 'invalid_kind' };

  const meta = payload.meta && typeof payload.meta === 'object' ? payload.meta : {};
  const platform = oneOf(meta.platform, ['android', 'ios', 'other']);
  const device = typeof meta.device === 'string' && /^[a-z0-9]{8,32}$/.test(meta.device) ? meta.device : null;
  if (!platform || !device) return { ok: false, error: 'invalid_meta' };
  const inApp = meta.inApp === true ? 1 : 0;

  const a = payload.answers && typeof payload.answers === 'object' ? payload.answers : null;
  if (!a) return { ok: false, error: 'invalid_answers' };

  if (kind === 'night') {
    const night = intIn(payload.night, 1, 60);
    if (night === null) return { ok: false, error: 'invalid_night' };
    const completed = typeof a.completed === 'boolean' ? a.completed : null;
    const started = intIn(a.started ?? 1, 1, 20);
    const mode = oneOf(a.mode, ['quiet', 'finger']);
    const sec = oneOf(a.sec, ['c', 'a']);
    // Logical evening (noon cut-off) on the phone; lets the report merge two phones by date, not by local counter.
    const day = a.day === undefined ? undefined : (typeof a.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(a.day) ? a.day : null);
    if (completed === null || started === null || !mode || !sec || day === null) return { ok: false, error: 'invalid_answers' };
    const extra = day ? { day } : {};
    if (a.skipped === true) {
      return { ok: true, row: { kind, night, platform, inApp, device, answers: { skipped: true, completed, started, mode, sec, ...extra } } };
    }
    const calm = oneOf(a.calm, YES_PARTLY_NO);
    const ease = intIn(a.ease, 1, 5);
    const problem = cleanText(a.problem);
    if (!calm || ease === null || problem === null) return { ok: false, error: 'invalid_answers' };
    return { ok: true, row: { kind, night, platform, inApp, device, answers: { calm, ease, problem, completed, started, mode, sec, ...extra } } };
  }

  if (payload.night !== undefined && payload.night !== 0) return { ok: false, error: 'invalid_night' };
  const again = oneOf(a.again, YES_MAYBE_NO);
  const pay = oneOf(a.pay, YES_MAYBE_NO);
  const recommend = oneOf(a.recommend, YES_MAYBE_NO);
  const change = cleanText(a.change);
  const nights = intIn(a.nights ?? 0, 0, 365);
  if (!again || !pay || !recommend || change === null || nights === null) return { ok: false, error: 'invalid_answers' };
  return { ok: true, row: { kind, night: 0, platform, inApp, device, answers: { again, pay, recommend, change, nights } } };
}
