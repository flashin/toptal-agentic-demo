'use strict';
// The given tests: the basic send path.
const test = require('node:test');
const assert = require('node:assert');
const { Engine } = require('../src/engine/engine');

function launch(e, net = 'wifi') {
  e.handle({ ev: 'launch', t: 0, storage: {}, session: { user: 'alice', token: 'tok-alice' }, net, app: 'foreground' });
}
const enqueue = (e, t, kind) => e.handle({ ev: 'enqueue', t, op: { jobId: 'J1', kind, payload: {} } });

test('online: an enqueued operation is sent', () => {
  const e = new Engine(); launch(e);
  assert.ok(enqueue(e, 1000, 'start').some((f) => f.type === 'http'));
});

test('offline: nothing is sent', () => {
  const e = new Engine(); launch(e, 'offline');
  assert.ok(!enqueue(e, 1000, 'start').some((f) => f.type === 'http'));
});

test('a 200 clears the operation (no further requests)', () => {
  const e = new Engine(); launch(e);
  const http = enqueue(e, 1000, 'start').find((f) => f.type === 'http');
  const fx = e.handle({ ev: 'result', t: 1400, reqId: http.reqId, status: 200, headers: {} });
  assert.ok(!fx.some((f) => f.type === 'http'));
});

test('requests carry a bearer token and an Idempotency-Key', () => {
  const e = new Engine(); launch(e);
  const http = enqueue(e, 1000, 'start').find((f) => f.type === 'http');
  assert.strictEqual(http.headers.Authorization, 'Bearer tok-alice');
  assert.ok(http.headers['Idempotency-Key'].length > 0);
});
