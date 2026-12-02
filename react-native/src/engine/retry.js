'use strict';

// A request failed. Decide what happens to the operation.
//   { action: 'retry', nextAt }   next attempt no earlier than nextAt (ms on the engine clock)
//   { action: 'dead' }            stop trying (permanent)
// `result` is { status, headers, body } (status 0 = no answer; header names are lower-case).

function clientBackoffMs(attempts) {
  return Math.min(30 * 60_000, 1000 * (2 ** Math.min(attempts, 10)));
}

function retryAfterMs(headers) {
  const raw = headers && (headers['retry-after'] ?? headers['Retry-After']);
  if (raw == null || raw === '') return null;
  const sec = Number(raw);
  if (!Number.isFinite(sec) || sec < 0) return null;
  return sec * 1000;
}

function decide(op, result, now) {
  const status = result.status;
  const headers = result.headers || {};
  const body = result.body || {};
  const err = body.error || '';

  if (status === 401) {
    // Handled specially by the engine (auth pause). Keep as non-retry marker.
    return { action: 'auth' };
  }

  if (status === 403 || status === 404 || status === 422 || status === 400) {
    return { action: 'dead' };
  }

  if (status === 409 && err === 'already_started') {
    return { action: 'dead' };
  }

  // 429 / 503 / status 0 / 409 out_of_order / other → retryable with backoff.
  const backoff = clientBackoffMs(op.attempts);
  let nextAt = now + backoff;
  if (status === 429 || status === 503) {
    const ra = retryAfterMs(headers);
    if (ra != null) nextAt = Math.max(nextAt, now + ra);
  }
  return { action: 'retry', nextAt };
}

module.exports = { decide, clientBackoffMs };
