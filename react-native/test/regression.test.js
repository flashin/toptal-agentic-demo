'use strict';
/**
 * Regression tests from TASK_BRIEF / CONTRACT / Lead policies (incl. Phase 3 decisions).
 * Assert observable engine behaviour required by acceptance criteria — not design internals.
 * Expected to FAIL on the starter until production fixes land.
 */
const test = require('node:test');
const assert = require('node:assert');
const { Engine } = require('../src/engine/engine');

function launch(e, opts = {}) {
  const {
    t = 0,
    storage = {},
    session = { user: 'alice', token: 'tok-alice' },
    net = 'wifi',
    app = 'foreground',
  } = opts;
  return e.handle({ ev: 'launch', t, storage, session, net, app });
}

function enqueue(e, t, jobId, kind, payload = {}) {
  return e.handle({ ev: 'enqueue', t, op: { jobId, kind, payload } });
}

const httpEffects = (fx) => fx.filter((f) => f.type === 'http');
const scheduleEffects = (fx) => fx.filter((f) => f.type === 'schedule');
const surfaceEffects = (fx) => fx.filter((f) => f.type === 'surface');
const persistEffects = (fx) => fx.filter((f) => f.type === 'persist');

function applyPersist(fx, storage) {
  for (const f of persistEffects(fx)) {
    if (f.value == null) delete storage[f.key];
    else storage[f.key] = f.value;
  }
  return storage;
}

/**
 * Representation-aware peek at active queued ops (JSON array or `{ops:[...]}`).
 * Not a contract-level API — used only where the protocol has no queue-inspect event
 * (e.g. preserved successors after permanent failure). Prefer observable http/surface when possible.
 */
function queuedOpsFromStorage(storage) {
  const found = [];
  for (const v of Object.values(storage)) {
    if (typeof v !== 'string') continue;
    try {
      const parsed = JSON.parse(v);
      const ops = Array.isArray(parsed) ? parsed : parsed.ops;
      if (Array.isArray(ops)) found.push(...ops.filter((op) => op && op.kind && op.jobId));
    } catch (_) { /* ignore non-JSON */ }
  }
  return found;
}

function constrainedNetwork(s) {
  const n = s.constraints && s.constraints.network;
  return n === 'connected' || n === 'unmetered';
}

/** Wake using a schedule emitted at `emittedAt` when present. */
function wakeFrom(e, emittedAt, fx, extraMs = 0) {
  const s = scheduleEffects(Array.isArray(fx) ? fx : [])[0];
  if (s) {
    return e.handle({
      ev: 'wake', t: emittedAt + (s.delayMs || 0) + extraMs, id: s.id,
    });
  }
  return e.handle({ ev: 'wake', t: emittedAt + extraMs, id: 'sync' });
}

function allHttp(...lists) {
  return lists.flatMap((x) => httpEffects(Array.isArray(x) ? x : []));
}

/** Apply schedule/cancel effects in order onto a mutable id→schedule map. */
function trackSchedules(state, fx) {
  for (const f of Array.isArray(fx) ? fx : []) {
    if (f.type === 'schedule') state[f.id] = f;
    else if (f.type === 'cancel') delete state[f.id];
  }
  return state;
}

function assertNoActiveRetrySchedule(stateOrFx, msg) {
  const state = Array.isArray(stateOrFx)
    ? trackSchedules({}, stateOrFx)
    : stateOrFx;
  assert.strictEqual(
    Object.keys(state).length,
    0,
    msg || 'paused/blocked work must not leave an active retry schedule',
  );
}

/** Auth problem via public surface fields (reason/detail); wording not fixed. */
function isAuthSurface(s) {
  const text = `${s.reason || ''} ${s.detail || ''}`.toLowerCase();
  return /auth|unauth|401|token|session|credential|login/.test(text)
    || s.reason === 'unauthorized'
    || s.reason === 'auth';
}

/**
 * After timeout: use immediate retry http if present; otherwise honour a schedule
 * effect from that result (id + delayMs) with one wake.
 */
function retryHttpAfterTimeout(e, tResult, reqId, jobId) {
  const fx = e.handle({
    ev: 'result', t: tResult, reqId, status: 0, error: 'timeout', headers: {},
  });
  let http = httpEffects(fx).find((h) => h.path.includes('/' + jobId + '/'));
  if (http) return http;
  const sched = scheduleEffects(fx)[0];
  if (!sched) return null;
  return httpEffects(e.handle({
    ev: 'wake', t: tResult + (sched.delayMs || 0), id: sched.id,
  })).find((h) => h.path.includes('/' + jobId + '/')) || null;
}

// --- Idempotency (F1 / AC1) ---------------------------------------------------

test('regression: lost ack retry reuses the same Idempotency-Key (F1)', () => {
  const e = new Engine();
  launch(e);
  const first = httpEffects(enqueue(e, 1000, 'J1', 'complete'))[0];
  assert.ok(first);
  const key1 = first.headers['Idempotency-Key'];
  assert.ok(typeof key1 === 'string' && key1.length > 0);
  const second = retryHttpAfterTimeout(e, 31000, first.reqId, 'J1');
  assert.ok(second, 'expected retry after timeout (immediate or one scheduled wake)');
  assert.strictEqual(second.headers['Idempotency-Key'], key1);
});

test('regression: idempotency key survives kill after send (F1×F2)', () => {
  const storage = {};
  const e1 = new Engine();
  applyPersist(launch(e1, { storage }), storage);
  const sentFx = enqueue(e1, 1000, 'J1', 'start');
  applyPersist(sentFx, storage);
  const first = httpEffects(sentFx).find((h) => h.body && h.body.kind === 'start');
  assert.ok(first, 'expected start send');
  assert.ok(persistEffects(sentFx).length > 0, 'must persist before/with first send so key survives kill');
  const key1 = first.headers['Idempotency-Key'];
  assert.ok(typeof key1 === 'string' && key1.length > 0);
  const e2 = new Engine();
  const relaunch = launch(e2, {
    t: 5000, storage: { ...storage }, net: 'wifi',
    session: { user: 'alice', token: 'tok-alice' },
  });
  const retry = httpEffects(relaunch).find((h) => h.path.includes('/J1/') && h.body.kind === 'start');
  assert.ok(retry, 'pending start must resend after relaunch');
  assert.strictEqual(retry.headers['Idempotency-Key'], key1);
});

test('regression: two logical ops keep distinct stable keys (F1)', () => {
  const e = new Engine();
  launch(e, { net: 'offline' });
  enqueue(e, 1, 'J1', 'start');
  enqueue(e, 2, 'J1', 'add_part', { part: 'A' });
  const online = e.handle({ ev: 'net', t: 10, state: 'wifi' });
  const startHttp = httpEffects(online).find((h) => h.body.kind === 'start');
  assert.ok(startHttp);
  const keyStart = startHttp.headers['Idempotency-Key'];
  assert.ok(typeof keyStart === 'string' && keyStart.length > 0);
  const afterOk = e.handle({ ev: 'result', t: 20, reqId: startHttp.reqId, status: 200, headers: {} });
  const next = httpEffects(afterOk).find((h) => h.path.includes('/J1/'));
  assert.ok(next, 'successor should send on start success (same turn as FIFO test)');
  assert.strictEqual(next.body.kind, 'add_part');
  const keyNext = next.headers['Idempotency-Key'];
  assert.ok(typeof keyNext === 'string' && keyNext.length > 0);
  assert.notStrictEqual(keyNext, keyStart);
  // Contract lost-ack surfaces ~30s after send.
  const retried = retryHttpAfterTimeout(e, 20 + 30_000, next.reqId, 'J1');
  assert.ok(retried);
  assert.strictEqual(retried.headers['Idempotency-Key'], keyNext);
});

// --- Ordering + isolation (F3 / AC2) ------------------------------------------

test('regression: same job sends only FIFO head on reconnect (F3)', () => {
  const e = new Engine();
  launch(e, { net: 'offline' });
  enqueue(e, 1, 'J1', 'start');
  enqueue(e, 2, 'J1', 'add_part', { part: 'X' });
  enqueue(e, 3, 'J1', 'complete');
  const https = httpEffects(e.handle({ ev: 'net', t: 10, state: 'wifi' }));
  assert.strictEqual(https.length, 1);
  assert.strictEqual(https[0].body.kind, 'start');
});

test('regression: after start succeeds only the next op is sent (F3)', () => {
  const e = new Engine();
  launch(e, { net: 'offline' });
  enqueue(e, 1, 'J1', 'start');
  enqueue(e, 2, 'J1', 'add_part', { part: 'X' });
  enqueue(e, 3, 'J1', 'complete');
  const startHttp = httpEffects(e.handle({ ev: 'net', t: 10, state: 'wifi' }))[0];
  assert.ok(startHttp);
  // If starter already sent all three, complete this start req and check the following pump.
  const after = e.handle({ ev: 'result', t: 20, reqId: startHttp.reqId, status: 200, headers: {} });
  const j1 = httpEffects(after).filter((h) => h.path.includes('/J1/'));
  assert.strictEqual(j1.length, 1, 'only add_part may go; complete must wait');
  assert.strictEqual(j1[0].body.kind, 'add_part');
});

test('regression: other job sends while J1 start is still in flight (F3)', () => {
  const e = new Engine();
  launch(e);
  const j1 = httpEffects(enqueue(e, 1000, 'J1', 'start'))[0];
  assert.ok(j1);
  // No result yet for J1.
  const j2 = httpEffects(enqueue(e, 1100, 'J2', 'start')).filter((h) => h.path.includes('/J2/'));
  assert.strictEqual(j2.length, 1, 'J2 must not wait for J1 result');
});

test('regression: other job sends while J1 waits on Retry-After (F3/U2)', () => {
  const e = new Engine();
  launch(e);
  const j1 = httpEffects(enqueue(e, 1000, 'J1', 'start'))[0];
  const afterFail = e.handle({
    ev: 'result', t: 1500, reqId: j1.reqId, status: 503,
    headers: { 'retry-after': '120' },
  });
  assert.ok(!httpEffects(afterFail).some((h) => h.path.includes('/J1/')));
  const j2 = httpEffects(enqueue(e, 1600, 'J2', 'start')).filter((h) => h.path.includes('/J2/'));
  assert.strictEqual(j2.length, 1);
});

// --- Scheduling / retry (F4 / F5 / U2 / AC3) ---------------------------------

test('regression: idle offline does not schedule a sync wake (F4)', () => {
  const fx = launch(new Engine(), { net: 'offline' });
  assert.strictEqual(scheduleEffects(fx).length, 0);
});

test('regression: offline with queued work does not send; schedule must be network-constrained (F4)', () => {
  const e = new Engine();
  const fxLaunch = launch(e, { net: 'offline' });
  const fxEnq = enqueue(e, 1000, 'J1', 'start');
  const fx = fxLaunch.concat(fxEnq);
  assert.ok(!httpEffects(fx).length, 'no http while offline');
  for (const s of scheduleEffects(fxEnq)) {
    assert.ok(constrainedNetwork(s), 'any schedule while offline must require connectivity');
  }
});

test('regression: Retry-After 60s delays resend (F5)', () => {
  const e = new Engine();
  launch(e);
  const http = httpEffects(enqueue(e, 1000, 'J1', 'start'))[0];
  const fx = e.handle({
    ev: 'result', t: 2000, reqId: http.reqId, status: 503,
    headers: { 'retry-after': '60' },
  });
  assert.ok(!httpEffects(fx).some((h) => h.path.includes('/J1/')));
  assert.ok(!httpEffects(e.handle({ ev: 'wake', t: 2000 + 30_000, id: 'sync' }))
    .some((h) => h.path.includes('/J1/')));
  assert.ok(httpEffects(e.handle({ ev: 'wake', t: 2000 + 60_000, id: 'sync' }))
    .some((h) => h.path.includes('/J1/')));
});

test('regression: Retry-After longer than 30 minutes is still respected (U2)', () => {
  const e = new Engine();
  launch(e);
  const http = httpEffects(enqueue(e, 1000, 'J1', 'start'))[0];
  const key = http.headers['Idempotency-Key'];
  const t0 = 2000;
  const on503 = e.handle({
    ev: 'result', t: t0, reqId: http.reqId, status: 503,
    headers: { 'retry-after': '3600' }, // 1 hour server delay
  });
  assert.ok(!httpEffects(on503).some((h) => h.path.includes('/J1/')), 'must not resend on 503 turn');
  assert.ok(!httpEffects(e.handle({ ev: 'wake', t: t0 + 31 * 60_000, id: 'sync' }))
    .some((h) => h.path.includes('/J1/')), 'must still wait past client 30m cap');
  const due = httpEffects(e.handle({ ev: 'wake', t: t0 + 3600_000, id: 'sync' }))
    .find((h) => h.path.includes('/J1/') && h.body.kind === 'start');
  assert.ok(due, 'may send at server Retry-After deadline');
  assert.strictEqual(due.headers['Idempotency-Key'], key);
});

test('regression: client backoff without Retry-After waits and stays within 30 minutes (AC3.3)', () => {
  const e = new Engine();
  launch(e);
  const http = httpEffects(enqueue(e, 1000, 'J1', 'start'))[0];
  const key = http.headers['Idempotency-Key'];
  const t0 = 2000;
  const onTimeout = e.handle({
    ev: 'result', t: t0, reqId: http.reqId, status: 0, error: 'timeout', headers: {},
  });
  assert.ok(!httpEffects(onTimeout).some((h) => h.path.includes('/J1/')));
  const sched = scheduleEffects(onTimeout)[0];
  assert.ok(sched, 'must schedule a retry wake');
  assert.ok(sched.delayMs > 0 && sched.delayMs <= 30 * 60_000,
    'client backoff must be positive and capped at 30 minutes');
  assert.ok(!httpEffects(e.handle({
    ev: 'wake', t: t0 + sched.delayMs - 1, id: sched.id,
  })).some((h) => h.path.includes('/J1/')));
  const retry = httpEffects(e.handle({
    ev: 'wake', t: t0 + sched.delayMs, id: sched.id,
  })).find((h) => h.path.includes('/J1/') && h.body.kind === 'start');
  assert.ok(retry);
  assert.strictEqual(retry.headers['Idempotency-Key'], key);
});

test('regression: Retry-After deadline survives process death (AC3.3×AC4)', () => {
  const storage = {};
  const e1 = new Engine();
  applyPersist(launch(e1, { storage }), storage);
  const http = httpEffects(enqueue(e1, 1000, 'J1', 'start'))[0];
  assert.ok(http);
  const key = http.headers['Idempotency-Key'];
  const t0 = 2000;
  applyPersist(e1.handle({
    ev: 'result', t: t0, reqId: http.reqId, status: 503,
    headers: { 'retry-after': '120' },
  }), storage);

  const e2 = new Engine();
  const early = launch(e2, {
    t: t0 + 60_000, storage: { ...storage }, net: 'wifi',
    session: { user: 'alice', token: 'tok-alice' },
  });
  assert.ok(!httpEffects(early).some((h) => h.path.includes('/J1/')),
    'must not send before persisted Retry-After deadline');
  const due = httpEffects(e2.handle({ ev: 'wake', t: t0 + 120_000, id: 'sync' }))
    .find((h) => h.path.includes('/J1/') && h.body.kind === 'start');
  assert.ok(due, 'must send at persisted Retry-After deadline after relaunch');
  assert.strictEqual(due.headers['Idempotency-Key'], key);
});

// --- Persistence (F2 / AC4) ---------------------------------------------------

test('regression: enqueue persists and relaunch can send pending op (F2)', () => {
  const storage = {};
  const e1 = new Engine();
  applyPersist(launch(e1, { net: 'offline', storage }), storage);
  const fx = enqueue(e1, 1000, 'J1', 'start');
  applyPersist(fx, storage);
  assert.ok(persistEffects(fx).length > 0);
  const e2 = new Engine();
  const relaunch = launch(e2, {
    t: 5000, storage: { ...storage }, net: 'wifi',
    session: { user: 'alice', token: 'tok-alice' },
  });
  assert.ok(httpEffects(relaunch).some((h) => h.body && h.body.kind === 'start'));
});

// --- Ownership (F6 / U5) ------------------------------------------------------

test('regression: alice ops are not sent with bob token (F6)', () => {
  const e = new Engine();
  launch(e, { net: 'offline', session: { user: 'alice', token: 'tok-alice' } });
  enqueue(e, 1000, 'J1', 'start');
  e.handle({ ev: 'logout', t: 1100 });
  e.handle({ ev: 'login', t: 1200, user: 'bob', token: 'tok-bob' });
  const fx = e.handle({ ev: 'net', t: 1300, state: 'wifi' });
  assert.strictEqual(
    httpEffects(fx).filter((h) => h.headers.Authorization === 'Bearer tok-bob').length,
    0,
  );
});

test('regression: unowned enqueue is not sent after a later login (U5)', () => {
  const e = new Engine();
  launch(e, { net: 'wifi', session: null });
  const onEnq = enqueue(e, 1000, 'J1', 'start');
  assert.strictEqual(httpEffects(onEnq).length, 0, 'no session → no send on enqueue');
  const onLogin = e.handle({ ev: 'login', t: 1100, user: 'alice', token: 'tok-alice' });
  assert.strictEqual(httpEffects(onLogin).length, 0, 'owner null must not auto-claim on login');
  assert.strictEqual(
    allHttp(wakeFrom(e, 1200, onLogin), e.handle({ ev: 'net', t: 1300, state: 'wifi' })).length,
    0,
    'owner null must not auto-claim on later wake/reconnect',
  );
});

// --- Permanent conflicts (U3 / U4) --------------------------------------------

test('regression: 403 on start surfaces, does not retry head, preserves later ops, allows J2 (U3)', () => {
  const storage = {};
  const e = new Engine();
  applyPersist(launch(e, { net: 'offline', storage }), storage);
  applyPersist(enqueue(e, 1, 'J1', 'start'), storage);
  applyPersist(enqueue(e, 2, 'J1', 'complete'), storage);
  const online = e.handle({ ev: 'net', t: 10, state: 'wifi' });
  applyPersist(online, storage);
  const j1Start = httpEffects(online).find((h) => h.path.includes('/J1/') && h.body.kind === 'start');
  assert.ok(j1Start);

  const fx = e.handle({ ev: 'result', t: 20, reqId: j1Start.reqId, status: 403, headers: {} });
  applyPersist(fx, storage);
  const surfaced = surfaceEffects(fx).filter((s) => s.jobId === 'J1' && s.kind === 'start');
  assert.ok(surfaced.length > 0, 'surface must identify J1 start');
  assert.ok(!httpEffects(fx).some((h) => h.path.includes('/J1/')));
  const j2fx = enqueue(e, 21, 'J2', 'start');
  assert.ok(httpEffects(j2fx).some((h) => h.path.includes('/J2/')), 'J2 enqueued after conflict must send');
  const later = e.handle({ ev: 'wake', t: 21 + 31 * 60_000, id: 'sync' });
  applyPersist(later, storage);
  assert.ok(!httpEffects(later).some((h) => h.path.includes('/J1/')), 'failed head must not retry');
  const queued = queuedOpsFromStorage(storage).filter((op) => op.jobId === 'J1' && op.kind === 'complete');
  assert.ok(queued.length >= 1, 'J1 complete must remain queued in persisted outbox');
});

test('regression: 409 already_started surfaces, blocks job, preserves successors, allows J2 (U4)', () => {
  const storage = {};
  const e = new Engine();
  applyPersist(launch(e, { net: 'offline', storage }), storage);
  applyPersist(enqueue(e, 1, 'J1', 'start'), storage);
  applyPersist(enqueue(e, 2, 'J1', 'add_part', { part: 'X' }), storage);
  applyPersist(enqueue(e, 3, 'J1', 'complete'), storage);
  const online = e.handle({ ev: 'net', t: 10, state: 'wifi' });
  applyPersist(online, storage);
  const j1Start = httpEffects(online).find((h) => h.path.includes('/J1/') && h.body.kind === 'start');
  assert.ok(j1Start);

  const fx = e.handle({
    ev: 'result', t: 20, reqId: j1Start.reqId, status: 409,
    headers: {}, body: { error: 'already_started' },
  });
  applyPersist(fx, storage);
  assert.ok(surfaceEffects(fx).some((s) => s.jobId === 'J1' && s.kind === 'start'));
  assert.ok(!httpEffects(fx).some((h) => h.path.includes('/J1/')));
  const j2fx = enqueue(e, 21, 'J2', 'start');
  assert.ok(httpEffects(j2fx).some((h) => h.path.includes('/J2/')));
  const later = e.handle({ ev: 'wake', t: 21 + 31 * 60_000, id: 'sync' });
  applyPersist(later, storage);
  assert.ok(!httpEffects(later).some((h) => h.path.includes('/J1/')));
  const j1Queued = queuedOpsFromStorage(storage).filter((op) => op.jobId === 'J1');
  assert.ok(j1Queued.some((op) => op.kind === 'add_part'));
  assert.ok(j1Queued.some((op) => op.kind === 'complete'));
});

test('regression: permanent failure of complete head blocks that owner job (AC2.3)', () => {
  const storage = {};
  const e = new Engine();
  applyPersist(launch(e, { storage }), storage);
  const startFx = enqueue(e, 1, 'J1', 'start');
  applyPersist(startFx, storage);
  const startHttp = httpEffects(startFx)[0];
  applyPersist(e.handle({
    ev: 'result', t: 10, reqId: startHttp.reqId, status: 200, headers: {},
  }), storage);
  const doneFx = enqueue(e, 20, 'J1', 'complete', { notes: 'x' });
  applyPersist(doneFx, storage);
  const doneHttp = httpEffects(doneFx).find((h) => h.body && h.body.kind === 'complete');
  assert.ok(doneHttp);
  // Queue another complete behind the head so we can prove the successor is held.
  applyPersist(enqueue(e, 21, 'J1', 'complete', { notes: 'successor' }), storage);

  const fx = e.handle({
    ev: 'result', t: 30, reqId: doneHttp.reqId, status: 422, headers: {},
  });
  applyPersist(fx, storage);
  assert.ok(surfaceEffects(fx).some((s) => s.jobId === 'J1' && s.kind === 'complete'));
  assert.ok(!allHttp(fx, e.handle({ ev: 'wake', t: 40, id: 'sync' })).some((h) => h.path.includes('/J1/')));
  assert.ok(
    queuedOpsFromStorage(storage).some((op) => op.jobId === 'J1' && op.kind === 'complete'
      && op.payload && op.payload.notes === 'successor'),
    'successor complete must remain queued',
  );
  assert.ok(
    allHttp(enqueue(e, 50, 'J2', 'start')).some((h) => h.path.includes('/J2/')),
    'other jobs continue',
  );
});

test('regression: permanent failure of add_part head blocks job and preserves complete (AC2.3)', () => {
  const storage = {};
  const schedules = {};
  const e = new Engine();
  applyPersist(launch(e, { storage }), storage);
  const startFx = enqueue(e, 1, 'J1', 'start');
  applyPersist(startFx, storage);
  trackSchedules(schedules, startFx);
  const startHttp = httpEffects(startFx).find((h) => h.body && h.body.kind === 'start');
  assert.ok(startHttp, 'start must send while online');
  const afterStart = e.handle({
    ev: 'result', t: 10, reqId: startHttp.reqId, status: 200, headers: {},
  });
  applyPersist(afterStart, storage);
  trackSchedules(schedules, afterStart);

  const partEnq = enqueue(e, 20, 'J1', 'add_part', { part: 'X-DISCONTINUED' });
  applyPersist(partEnq, storage);
  trackSchedules(schedules, partEnq);
  const partHttp = httpEffects(partEnq).find((h) => h.body && h.body.kind === 'add_part');
  assert.ok(partHttp, 'add_part must send as the new head');

  // Successor already queued behind the in-flight non-start head (distinctive payload).
  const completeEnq = enqueue(e, 21, 'J1', 'complete', { note: 'after-part' });
  applyPersist(completeEnq, storage);
  trackSchedules(schedules, completeEnq);
  assert.ok(
    !allHttp(partEnq, completeEnq).some((h) => h.body && h.body.kind === 'complete'),
    'complete must not send while add_part is the unresolved head',
  );

  const fx = e.handle({
    ev: 'result', t: 30, reqId: partHttp.reqId, status: 422,
    headers: {}, body: { error: 'unknown_part' },
  });
  applyPersist(fx, storage);
  trackSchedules(schedules, fx);
  assert.ok(surfaceEffects(fx).some((s) => s.jobId === 'J1' && s.kind === 'add_part'));
  assert.ok(!allHttp(fx).some((h) => h.path.includes('/J1/')));
  assertNoActiveRetrySchedule(schedules, 'permanent failure must clear retries for the blocked job');

  const later = e.handle({ ev: 'wake', t: 40, id: 'sync' });
  applyPersist(later, storage);
  trackSchedules(schedules, later);
  assert.ok(!allHttp(later).some((h) => h.path.includes('/J1/')), 'blocked job must not send or retry');
  assertNoActiveRetrySchedule(schedules);
  assert.ok(
    queuedOpsFromStorage(storage).some((op) => op.jobId === 'J1' && op.kind === 'complete'
      && op.payload && op.payload.note === 'after-part'),
    'already-queued complete must remain after permanent add_part failure',
  );

  // Also reject newly enqueued successors on the blocked job.
  const lateComplete = enqueue(e, 50, 'J1', 'complete', { note: 'late' });
  applyPersist(lateComplete, storage);
  trackSchedules(schedules, lateComplete);
  assert.ok(!allHttp(lateComplete).some((h) => h.path.includes('/J1/')));
  assertNoActiveRetrySchedule(schedules, 'late enqueue on blocked job must not arm retries');

  const e2 = new Engine();
  const relaunchAt = 60;
  const relaunch = launch(e2, {
    t: relaunchAt, storage: { ...storage }, net: 'wifi',
    session: { user: 'alice', token: 'tok-alice' },
  });
  applyPersist(relaunch, storage);
  assert.ok(!allHttp(relaunch).some((h) => h.path.includes('/J1/')));
  assert.ok(
    !allHttp(enqueue(e2, relaunchAt + 10, 'J9', 'start')).some((h) => h.path.includes('/J1/')),
    'blocked Alice J1 must stay blocked on a later dispatch trigger',
  );
  assert.ok(
    queuedOpsFromStorage(storage).some((op) => op.jobId === 'J1' && op.kind === 'complete'
      && op.payload && op.payload.note === 'after-part'),
    'preserved successor must survive relaunch',
  );
  assert.ok(
    allHttp(enqueue(e2, relaunchAt + 20, 'J2', 'start')).some((h) => h.path.includes('/J2/')),
    'Alice other jobs must continue after relaunch',
  );

  e2.handle({ ev: 'logout', t: relaunchAt + 30 });
  e2.handle({ ev: 'login', t: relaunchAt + 40, user: 'bob', token: 'tok-bob' });
  assert.ok(
    allHttp(enqueue(e2, relaunchAt + 50, 'J1', 'start')).some((h) => h.path.includes('/J1/')
      && h.headers.Authorization === 'Bearer tok-bob'),
    'permanent block is per owner+job, not jobId alone',
  );
});

// --- Invalid session / 401 (AC6) ---------------------------------------------

test('regression: 401 pauses all owner jobs, surfaces auth, preserves keys, no retries (AC6)', () => {
  const storage = {};
  const schedules = {};
  const e = new Engine();
  const launchFx = launch(e, {
    net: 'offline', storage, session: { user: 'alice', token: 'tok-old' },
  });
  applyPersist(launchFx, storage);
  trackSchedules(schedules, launchFx);
  applyPersist(enqueue(e, 1, 'J1', 'start'), storage);
  applyPersist(enqueue(e, 2, 'J1', 'complete'), storage);
  const online = e.handle({ ev: 'net', t: 10, state: 'wifi' });
  applyPersist(online, storage);
  trackSchedules(schedules, online);
  const startHttp = httpEffects(online).find((h) => h.path.includes('/J1/') && h.body.kind === 'start');
  assert.ok(startHttp);
  const key1 = startHttp.headers['Idempotency-Key'];
  assert.ok(typeof key1 === 'string' && key1.length > 0);

  const fx = e.handle({
    ev: 'result', t: 20, reqId: startHttp.reqId, status: 401, headers: {},
  });
  applyPersist(fx, storage);
  trackSchedules(schedules, fx);
  assert.ok(surfaceEffects(fx).some(isAuthSurface), 'must surface an authentication problem');
  assert.ok(!allHttp(fx).some((h) => h.headers.Authorization === 'Bearer tok-old'));
  assertNoActiveRetrySchedule(schedules, '401 with only paused work must clear retry schedules');

  const other = enqueue(e, 30, 'J2', 'start');
  applyPersist(other, storage);
  trackSchedules(schedules, other);
  assert.ok(!allHttp(other).some((h) => h.headers.Authorization === 'Bearer tok-old'));
  assertNoActiveRetrySchedule(schedules, 'further paused enqueue must not arm retries');

  const sameTokWake = e.handle({ ev: 'wake', t: 35, id: 'sync' });
  applyPersist(sameTokWake, storage);
  trackSchedules(schedules, sameTokWake);
  assert.ok(!allHttp(sameTokWake).some((h) => h.headers.Authorization === 'Bearer tok-old'));
  assertNoActiveRetrySchedule(schedules, 'paused wake must not rearm retries');

  e.handle({ ev: 'logout', t: 40 });
  const sameTok = e.handle({ ev: 'login', t: 50, user: 'alice', token: 'tok-old' });
  trackSchedules(schedules, sameTok);
  const sameWake = e.handle({ ev: 'wake', t: 55, id: 'sync' });
  trackSchedules(schedules, sameWake);
  assert.ok(!allHttp(sameTok, sameWake).some((h) => h.headers.Authorization === 'Bearer tok-old'));
  assertNoActiveRetrySchedule(schedules, 'same rejected token must not schedule retries');

  const loginNew = e.handle({ ev: 'login', t: 60, user: 'alice', token: 'tok-new' });
  applyPersist(loginNew, storage);
  const resumed = allHttp(loginNew, wakeFrom(e, 60, loginNew));
  const j1 = resumed.find((h) => h.path.includes('/J1/') && h.body.kind === 'start'
    && h.headers.Authorization === 'Bearer tok-new');
  assert.ok(j1, 'new token must resume J1 start');
  assert.strictEqual(j1.headers['Idempotency-Key'], key1);
  assert.ok(
    resumed.some((h) => h.path.includes('/J2/') && h.headers.Authorization === 'Bearer tok-new'),
    'new token must also resume other paused owner jobs',
  );

  const afterStart = e.handle({
    ev: 'result', t: 70, reqId: j1.reqId, status: 200, headers: {},
  });
  applyPersist(afterStart, storage);
  assert.ok(
    allHttp(afterStart).some((h) => h.path.includes('/J1/') && h.body.kind === 'complete'
      && h.headers.Authorization === 'Bearer tok-new'),
    'J1 complete preserved across auth pause must send after start succeeds',
  );
});

test('regression: new token keeps permanent job block; Retry-After deadline survives (AC6/U2)', () => {
  const storage = {};
  const schedules = {};
  const e = new Engine();
  applyPersist(launch(e, {
    storage, session: { user: 'alice', token: 'tok-old' },
  }), storage);

  const blockFx = enqueue(e, 1, 'J-block', 'start');
  applyPersist(blockFx, storage);
  applyPersist(enqueue(e, 2, 'J-block', 'complete'), storage);
  const blockStart = httpEffects(blockFx).find((h) => h.body && h.body.kind === 'start');
  assert.ok(blockStart);
  applyPersist(e.handle({
    ev: 'result', t: 10, reqId: blockStart.reqId, status: 403, headers: {},
  }), storage);

  // Existing Retry-After deadline before auth failure (must survive credential recovery).
  const delayedFx = enqueue(e, 20, 'J-delay', 'start');
  applyPersist(delayedFx, storage);
  trackSchedules(schedules, delayedFx);
  const delayedHttp = httpEffects(delayedFx).find((h) => h.path.includes('/J-delay/'));
  assert.ok(delayedHttp);
  const keyDelay = delayedHttp.headers['Idempotency-Key'];
  const t503 = 30;
  const on503 = e.handle({
    ev: 'result', t: t503, reqId: delayedHttp.reqId, status: 503,
    headers: { 'retry-after': '120' },
  });
  applyPersist(on503, storage);
  trackSchedules(schedules, on503);
  assert.ok(!allHttp(on503).some((h) => h.path.includes('/J-delay/')), 'must not resend on 503 turn');
  assert.ok(Object.keys(schedules).length > 0, '503 must leave a live retry schedule armed');

  const okFx = enqueue(e, 40, 'J-ok', 'start');
  applyPersist(okFx, storage);
  trackSchedules(schedules, okFx);
  const okStart = httpEffects(okFx).find((h) => h.path.includes('/J-ok/'));
  assert.ok(okStart, 'eligible job must send despite permanent failure elsewhere');
  const keyOk = okStart.headers['Idempotency-Key'];
  const on401 = e.handle({
    ev: 'result', t: 50, reqId: okStart.reqId, status: 401, headers: {},
  });
  applyPersist(on401, storage);
  trackSchedules(schedules, on401);
  assert.ok(surfaceEffects(on401).some(isAuthSurface));
  assertNoActiveRetrySchedule(schedules, '401 must clear previously armed retries while credential is invalid');
  const pausedWake = e.handle({ ev: 'wake', t: 55, id: 'sync' });
  trackSchedules(schedules, pausedWake);
  assert.ok(!allHttp(pausedWake).some((h) => h.headers.Authorization === 'Bearer tok-old'));
  assertNoActiveRetrySchedule(schedules);

  e.handle({ ev: 'logout', t: 60 });
  const loginAt = 70;
  const loginNew = e.handle({ ev: 'login', t: loginAt, user: 'alice', token: 'tok-new' });
  applyPersist(loginNew, storage);
  const early = allHttp(loginNew);
  const resumedOk = early.find((h) => h.path.includes('/J-ok/') && h.body.kind === 'start'
    && h.headers.Authorization === 'Bearer tok-new');
  assert.ok(resumedOk, 'new token resumes eligible J-ok');
  assert.strictEqual(resumedOk.headers['Idempotency-Key'], keyOk);
  assert.ok(!early.some((h) => h.path.includes('/J-block/')), 'permanent block must not clear');
  assert.ok(
    !early.some((h) => h.path.includes('/J-delay/')),
    'existing Retry-After deadline must survive credential recovery',
  );
  assert.ok(
    queuedOpsFromStorage(storage).some((op) => op.jobId === 'J-block' && op.kind === 'complete'),
    'blocked successors stay preserved (representation-aware check)',
  );

  // Finish in-flight J-ok so the live schedule is only for the delayed Retry-After job.
  const afterOk = e.handle({
    ev: 'result', t: loginAt + 1, reqId: resumedOk.reqId, status: 200, headers: {},
  });
  applyPersist(afterOk, storage);
  trackSchedules(schedules, afterOk);
  const live = Object.values(schedules);
  assert.ok(live.length > 0, 'new token must rearm a schedule for remaining Retry-After work');
  assert.ok(live.every(constrainedNetwork), 'rearmed retry must be network-constrained');
  const due = live.reduce((a, b) => ((a.delayMs || 0) <= (b.delayMs || 0) ? a : b));
  assert.ok((due.delayMs || 0) > 0, 'rearmed delay must still wait for the original Retry-After');
  const dueAt = loginAt + 1 + due.delayMs;
  assert.ok(
    !allHttp(e.handle({ ev: 'wake', t: dueAt - 1, id: due.id }))
      .some((h) => h.path.includes('/J-delay/')),
    'must not send before the live schedule is due',
  );
  const delayedDue = allHttp(e.handle({ ev: 'wake', t: dueAt, id: due.id }))
    .find((h) => h.path.includes('/J-delay/') && h.body.kind === 'start'
      && h.headers.Authorization === 'Bearer tok-new');
  assert.ok(delayedDue, 'delayed job must send from the live post-recovery schedule');
  assert.strictEqual(delayedDue.headers['Idempotency-Key'], keyDelay);
});

test('regression: owner A auth-paused does not stop owner B sync (AC6)', () => {
  const storage = {};
  const schedules = {};
  const e = new Engine();
  applyPersist(launch(e, {
    net: 'offline', storage, session: { user: 'alice', token: 'tok-alice' },
  }), storage);
  applyPersist(enqueue(e, 1, 'JA', 'start'), storage);
  const online = e.handle({ ev: 'net', t: 10, state: 'wifi' });
  applyPersist(online, storage);
  trackSchedules(schedules, online);
  const aliceHttp = httpEffects(online).find((h) => h.path.includes('/JA/'));
  assert.ok(aliceHttp);
  const keyA = aliceHttp.headers['Idempotency-Key'];
  const on401 = e.handle({
    ev: 'result', t: 20, reqId: aliceHttp.reqId, status: 401, headers: {},
  });
  applyPersist(on401, storage);
  trackSchedules(schedules, on401);
  assert.ok(surfaceEffects(on401).some(isAuthSurface));
  assertNoActiveRetrySchedule(schedules);
  const wake = e.handle({ ev: 'wake', t: 25, id: 'sync' });
  trackSchedules(schedules, wake);
  assert.ok(!allHttp(on401, wake).some((h) => h.path.includes('/JA/')));
  assertNoActiveRetrySchedule(schedules);
  assert.ok(
    !allHttp(enqueue(e, 28, 'JA2', 'start')).some((h) => h.headers.Authorization === 'Bearer tok-alice'),
    'Alice pause is owner-wide, not one-job',
  );

  e.handle({ ev: 'logout', t: 30 });
  e.handle({ ev: 'login', t: 40, user: 'bob', token: 'tok-bob' });
  const bobFx = enqueue(e, 50, 'JB', 'start');
  applyPersist(bobFx, storage);
  assert.ok(
    httpEffects(bobFx).some((h) => h.path.includes('/JB/')
      && h.headers.Authorization === 'Bearer tok-bob'),
    'Bob must still synchronize while Alice is auth-paused',
  );
  assert.ok(!httpEffects(bobFx).some((h) => h.path.includes('/JA/')));

  e.handle({ ev: 'logout', t: 60 });
  const aliceSame = e.handle({ ev: 'login', t: 70, user: 'alice', token: 'tok-alice' });
  trackSchedules(schedules, aliceSame);
  assert.ok(!allHttp(aliceSame).some((h) => h.headers.Authorization === 'Bearer tok-alice'));
  assertNoActiveRetrySchedule(schedules);
  const aliceNew = e.handle({ ev: 'login', t: 80, user: 'alice', token: 'tok-alice-2' });
  applyPersist(aliceNew, storage);
  const resumed = allHttp(aliceNew, wakeFrom(e, 80, aliceNew))
    .find((h) => h.path.includes('/JA/') && h.body.kind === 'start'
      && h.headers.Authorization === 'Bearer tok-alice-2');
  assert.ok(resumed, 'Alice must resume with a new token after Bob synced');
  assert.strictEqual(resumed.headers['Idempotency-Key'], keyA);
});

test('regression: delayed 401 for old token must not pause a newer login (AC6)', () => {
  const e = new Engine();
  launch(e, { session: { user: 'alice', token: 'tok-old' } });
  const firstFx = enqueue(e, 1000, 'J1', 'start');
  enqueue(e, 1001, 'J1', 'complete');
  const first = httpEffects(firstFx)[0];
  assert.ok(first);
  const key1 = first.headers['Idempotency-Key'];
  assert.ok(typeof key1 === 'string' && key1.length > 0);

  e.handle({ ev: 'logout', t: 1100 });
  const loginNew = e.handle({ ev: 'login', t: 1200, user: 'alice', token: 'tok-new' });
  let j1New = allHttp(loginNew, wakeFrom(e, 1200, loginNew))
    .find((h) => h.path.includes('/J1/') && h.body.kind === 'start'
      && h.headers.Authorization === 'Bearer tok-new');
  if (j1New) {
    assert.strictEqual(j1New.headers['Idempotency-Key'], key1);
  }

  const late401 = e.handle({
    ev: 'result', t: 1300, reqId: first.reqId, status: 401, headers: {},
  });
  // Stale 401 must not surface as a failure of the new credential.
  assert.ok(!surfaceEffects(late401).some(isAuthSurface),
    'late 401 for an old token must not surface auth failure for the new session');

  if (!j1New) {
    j1New = allHttp(late401, wakeFrom(e, 1300, late401))
      .find((h) => h.path.includes('/J1/') && h.body.kind === 'start'
        && h.headers.Authorization === 'Bearer tok-new');
    assert.ok(j1New, 'newer login must be able to sync J1 after late 401 for old token');
    assert.strictEqual(j1New.headers['Idempotency-Key'], key1);
  }

  const afterStart = e.handle({
    ev: 'result', t: 1400, reqId: j1New.reqId, status: 200, headers: {},
  });
  assert.ok(
    allHttp(afterStart).some((h) => h.path.includes('/J1/') && h.body.kind === 'complete'
      && h.headers.Authorization === 'Bearer tok-new'),
    'J1 successor must progress under the new token after stale 401',
  );
  const probe = enqueue(e, 1500, 'J2', 'start');
  assert.ok(
    httpEffects(probe).some((h) => h.path.includes('/J2/')
      && h.headers.Authorization === 'Bearer tok-new'),
    'new session must still dispatch other work after stale 401',
  );
});

test('regression: auth pause with same token survives relaunch (AC6×AC4)', () => {
  const storage = {};
  const schedules = {};
  const e1 = new Engine();
  applyPersist(launch(e1, {
    storage, session: { user: 'alice', token: 'tok-alice' },
  }), storage);
  const sentFx = enqueue(e1, 1000, 'J1', 'start');
  applyPersist(sentFx, storage);
  trackSchedules(schedules, sentFx);
  applyPersist(enqueue(e1, 1001, 'J1', 'complete'), storage);
  const first = httpEffects(sentFx).find((h) => h.body && h.body.kind === 'start');
  assert.ok(first);
  const key1 = first.headers['Idempotency-Key'];
  const on401 = e1.handle({
    ev: 'result', t: 2000, reqId: first.reqId, status: 401, headers: {},
  });
  applyPersist(on401, storage);
  trackSchedules(schedules, on401);
  assert.ok(surfaceEffects(on401).some(isAuthSurface));
  assertNoActiveRetrySchedule(schedules);

  const e2 = new Engine();
  const relaunchSchedules = {};
  const relaunch = launch(e2, {
    t: 5000, storage: { ...storage }, net: 'wifi',
    session: { user: 'alice', token: 'tok-alice' },
  });
  applyPersist(relaunch, storage);
  trackSchedules(relaunchSchedules, relaunch);
  assert.ok(
    !allHttp(relaunch).some((h) => h.path.includes('/J1/')),
    'relaunch with same invalid token must not resume sends',
  );
  assertNoActiveRetrySchedule(relaunchSchedules);
  assert.ok(
    !allHttp(enqueue(e2, 5100, 'J-fresh', 'start'))
      .some((h) => h.headers.Authorization === 'Bearer tok-alice'),
    'new work under restored rejected token must also stay paused',
  );

  e2.handle({ ev: 'logout', t: 5200 });
  const loginFresh = e2.handle({ ev: 'login', t: 5300, user: 'alice', token: 'tok-fresh' });
  applyPersist(loginFresh, storage);
  const resumed = allHttp(loginFresh, wakeFrom(e2, 5300, loginFresh));
  const j1 = resumed.find((h) => h.path.includes('/J1/') && h.body.kind === 'start'
    && h.headers.Authorization === 'Bearer tok-fresh');
  assert.ok(j1, 'new token after relaunch must resume');
  assert.strictEqual(j1.headers['Idempotency-Key'], key1);
  assert.ok(
    resumed.some((h) => h.path.includes('/J-fresh/')
      && h.headers.Authorization === 'Bearer tok-fresh'),
    'fresh-token resume must also send work enqueued while paused',
  );
  const afterStart = e2.handle({
    ev: 'result', t: 5400, reqId: j1.reqId, status: 200, headers: {},
  });
  assert.ok(
    allHttp(afterStart).some((h) => h.path.includes('/J1/') && h.body.kind === 'complete'
      && h.headers.Authorization === 'Bearer tok-fresh'),
    'preserved successor must send after relaunch + new token',
  );
});

// --- Phase 4 audit follow-ups (keep small) -----------------------------------

test('regression: long Retry-After on J1 must not delay in-flight J2 recovery after kill', () => {
  const storage = {};
  const e1 = new Engine();
  applyPersist(launch(e1, { storage }), storage);
  const j1 = httpEffects(enqueue(e1, 100, 'J1', 'start'))[0];
  assert.ok(j1);
  const on503 = e1.handle({
    ev: 'result', t: 200, reqId: j1.reqId, status: 503,
    headers: { 'retry-after': '3600' },
  });
  applyPersist(on503, storage);
  const j2fx = enqueue(e1, 300, 'J2', 'start');
  applyPersist(j2fx, storage);
  const j2 = httpEffects(j2fx)[0];
  assert.ok(j2);
  const key2 = j2.headers['Idempotency-Key'];
  const sched = scheduleEffects(j2fx.concat(on503)).concat(scheduleEffects(j2fx));
  // After J2 send, plan should still allow recovery within ~30s, not only after 1h.
  const afterSend = scheduleEffects(j2fx);
  assert.ok(afterSend.some((s) => (s.delayMs || 0) <= 30_000),
    'in-flight J2 recovery must not wait solely on J1 Retry-After');

  const e2 = new Engine();
  const relaunch = launch(e2, {
    t: 300 + 30_000, storage: { ...storage }, net: 'wifi',
    session: { user: 'alice', token: 'tok-alice' },
  });
  const retry = httpEffects(relaunch).find((h) => h.path.includes('/J2/') && h.body.kind === 'start');
  assert.ok(retry, 'J2 must resend after kill while J1 remains deferred');
  assert.strictEqual(retry.headers['Idempotency-Key'], key2);
  assert.ok(!httpEffects(relaunch).some((h) => h.path.includes('/J1/')),
    'J1 must stay deferred until Retry-After');
});

test('regression: late 401 for old token must not clear newer rejected-token pause', () => {
  const storage = {};
  const e = new Engine();
  applyPersist(launch(e, {
    storage, session: { user: 'alice', token: 'tok-a' },
  }), storage);
  e.handle({ ev: 'login', t: 0, user: 'alice', token: 'tok-a' }); // establish auth gen
  const a1 = httpEffects(enqueue(e, 1, 'J1', 'start'))[0];
  const a2 = httpEffects(enqueue(e, 2, 'J2', 'start'))[0];
  assert.ok(a1 && a2);
  applyPersist(e.handle({
    ev: 'result', t: 10, reqId: a1.reqId, status: 401, headers: {},
  }), storage);
  e.handle({ ev: 'logout', t: 20 });
  const loginB = e.handle({ ev: 'login', t: 30, user: 'alice', token: 'tok-b' });
  applyPersist(loginB, storage);
  const bRetry = allHttp(loginB, e.handle({ ev: 'wake', t: 40, id: 'sync' }))
    .find((h) => h.path.includes('/J1/') && h.headers.Authorization === 'Bearer tok-b');
  assert.ok(bRetry);
  applyPersist(e.handle({
    ev: 'result', t: 50, reqId: bRetry.reqId, status: 401, headers: {},
  }), storage);
  e.handle({ ev: 'logout', t: 60 });
  // Late 401 for the original tok-a request on J2 must not revive tok-b.
  applyPersist(e.handle({
    ev: 'result', t: 70, reqId: a2.reqId, status: 401, headers: {},
  }), storage);

  const e2 = new Engine();
  const relaunch = launch(e2, {
    t: 100, storage: { ...storage }, net: 'wifi',
    session: { user: 'alice', token: 'tok-b' },
  });
  assert.ok(
    !httpEffects(relaunch).some((h) => h.headers.Authorization === 'Bearer tok-b'),
    'relaunch with already-rejected tok-b must stay paused',
  );
});

test('regression: 401 for current token surfaces even if older pause fingerprint exists', () => {
  const storage = {};
  const e = new Engine();
  applyPersist(launch(e, {
    storage, session: { user: 'alice', token: 'tok-a' },
  }), storage);
  e.handle({ ev: 'login', t: 0, user: 'alice', token: 'tok-a' });
  const aHttp = httpEffects(enqueue(e, 1, 'J1', 'start'))[0];
  applyPersist(e.handle({
    ev: 'result', t: 10, reqId: aHttp.reqId, status: 401, headers: {},
  }), storage);
  // Relaunch with a different token while storage still has tok-a pause (cleared on login).
  const e2 = new Engine();
  applyPersist(launch(e2, {
    t: 20, storage: { ...storage }, session: { user: 'alice', token: 'tok-b' },
  }), storage);
  e2.handle({ ev: 'login', t: 21, user: 'alice', token: 'tok-b' });
  const bHttp = httpEffects(enqueue(e2, 30, 'J2', 'start'))[0];
  assert.ok(bHttp);
  const on401 = e2.handle({
    ev: 'result', t: 40, reqId: bHttp.reqId, status: 401, headers: {},
  });
  applyPersist(on401, storage);
  assert.ok(surfaceEffects(on401).some(isAuthSurface), 'must surface auth for current token');
  assert.ok(
    !allHttp(on401, e2.handle({ ev: 'wake', t: 50, id: 'sync' }))
      .some((h) => h.headers.Authorization === 'Bearer tok-b'),
    'must not immediately resend under the rejected current token',
  );
});

test('regression: attempt budget defers head instead of permanent failure', () => {
  const storage = {};
  const e = new Engine();
  applyPersist(launch(e, { storage }), storage);
  // Fill the rolling 2h window with 60 acknowledged sends on J1.
  for (let i = 0; i < 60; i += 1) {
    const fx = enqueue(e, 1000 + i, 'J1', i === 0 ? 'start' : 'add_part', { n: i });
    applyPersist(fx, storage);
    const http = httpEffects(fx).find((h) => h.path.includes('/J1/'));
    assert.ok(http, 'expected send while under budget');
    applyPersist(e.handle({
      ev: 'result', t: 1000 + i + 1, reqId: http.reqId, status: 200, headers: {},
    }), storage);
  }
  const blocked = enqueue(e, 2000, 'J1', 'complete', { notes: 'done' });
  applyPersist(blocked, storage);
  assert.ok(!httpEffects(blocked).some((h) => h.body && h.body.kind === 'complete'),
    'must not send while budget exhausted');
  assert.ok(!surfaceEffects(blocked).length, 'must not permanently reject on budget');
  assert.ok(
    httpEffects(enqueue(e, 2100, 'J2', 'start')).some((h) => h.path.includes('/J2/')),
    'other jobs remain eligible',
  );
  // Exact budget deadline must free capacity without needing an extra external event.
  const deadline = 1000 + 2 * 60 * 60_000;
  const e2 = new Engine();
  const relaunch = launch(e2, {
    t: deadline, storage: { ...storage }, net: 'wifi',
    session: { user: 'alice', token: 'tok-alice' },
  });
  applyPersist(relaunch, storage);
  let done = httpEffects(relaunch).find((h) => h.path.includes('/J1/') && h.body.kind === 'complete');
  if (!done) {
    done = httpEffects(e2.handle({ ev: 'wake', t: deadline, id: 'sync' }))
      .find((h) => h.path.includes('/J1/') && h.body.kind === 'complete');
  }
  assert.ok(done, 'complete should send at the exact budget deadline after relaunch');
});

test('regression: unowned offline work does not schedule a reconnect wake', () => {
  const e = new Engine();
  const fxLaunch = launch(e, { net: 'offline', session: null });
  const fxEnq = enqueue(e, 1000, 'J1', 'start');
  assert.strictEqual(httpEffects(fxEnq).length, 0);
  assert.strictEqual(
    scheduleEffects(fxLaunch.concat(fxEnq)).length,
    0,
    'unowned ops must not arm a sync wake',
  );
});

test('regression: A->B->A then late B 401 must keep A pause across relaunch', () => {
  const storage = {};
  const e = new Engine();
  applyPersist(launch(e, {
    storage, session: { user: 'alice', token: 'tok-a' },
  }), storage);
  e.handle({ ev: 'login', t: 0, user: 'alice', token: 'tok-a' });
  const j1 = httpEffects(enqueue(e, 1, 'J1', 'start'))[0];
  e.handle({ ev: 'login', t: 10, user: 'alice', token: 'tok-b' });
  const j2 = httpEffects(enqueue(e, 20, 'J2', 'start'))[0];
  assert.ok(j1 && j2);
  e.handle({ ev: 'login', t: 30, user: 'alice', token: 'tok-a' });
  applyPersist(e.handle({
    ev: 'result', t: 40, reqId: j1.reqId, status: 401, headers: {},
  }), storage);
  e.handle({ ev: 'logout', t: 50 });
  applyPersist(e.handle({
    ev: 'result', t: 60, reqId: j2.reqId, status: 401, headers: {},
  }), storage);

  const e2 = new Engine();
  const relaunch = launch(e2, {
    t: 100, storage: { ...storage }, net: 'wifi',
    session: { user: 'alice', token: 'tok-a' },
  });
  assert.ok(
    !httpEffects(relaunch).some((h) => h.headers.Authorization === 'Bearer tok-a'),
    'rejected tok-a must stay paused after late B 401',
  );
});
