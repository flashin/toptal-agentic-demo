'use strict';
// The sync engine: a pure state machine. It never touches the network, the disk or the clock.
// It receives events (see _shared/CONTRACT.md) and returns "effects" for the platform layer to carry out.
const crypto = require('crypto');
const outbox = require('./outbox');
const idempotency = require('./idempotency');
const ownership = require('./ownership');
const dispatcher = require('./dispatcher');
const scheduler = require('./scheduler');
const retry = require('./retry');

class Engine {
  constructor() {
    this.session = null;   // { user, token } or null
    this.net = 'offline';  // 'offline' | 'cellular' | 'wifi'
    this.app = 'foreground';
    this.ops = [];         // the outbox: operations waiting to be delivered, oldest first
    this.dead = [];        // operations the server rejected for good
    this.reqs = new Map(); // reqId -> op currently on the wire
    this.n = 0;
  }

  ctx(now) {
    return { now, session: this.session, net: this.net, ops: this.ops, mayHandle: ownership.mayHandle };
  }

  handle(ev) {
    const fx = [];
    const t = ev.t;
    switch (ev.ev) {
      case 'launch': {
        this.session = ev.session || null;
        this.net = ev.net || 'offline';
        this.app = ev.app || 'foreground';
        const restored = outbox.restore(ev.storage || {});
        this.ops = restored.ops;
        this.dead = restored.dead;
        this.reqs = new Map();
        for (const op of this.ops) delete op.sending;
        this.pump(t, fx);
        break;
      }
      case 'enqueue': {
        const o = ev.op;
        this.ops.push({
          jobId: o.jobId, kind: o.kind, payload: o.payload || {},
          owner: this.session ? this.session.user : null,
          key: crypto.randomUUID(), attempts: 0, nextAt: 0,
        });
        fx.push(...outbox.save(this.ops, this.dead, 'enqueue'));
        this.pump(t, fx);
        break;
      }
      case 'net':
        this.net = ev.state;
        this.pump(t, fx);
        break;
      case 'app':
        this.app = ev.state;
        fx.push(...outbox.save(this.ops, this.dead, 'app:' + ev.state));
        break;
      case 'login':
        this.session = { user: ev.user, token: ev.token };
        this.pump(t, fx);
        break;
      case 'logout':
        this.session = null;
        fx.push(...scheduler.plan(this.ctx(t)));
        break;
      case 'wake':
        this.pump(t, fx);
        break;
      case 'result':
        this.onResult(t, ev, fx);
        break;
      default:
        break;
    }
    return fx;
  }

  pump(t, fx) {
    if (this.session && this.net !== 'offline') {
      for (const op of dispatcher.nextBatch(this.ops, this.ctx(t))) this.send(op, fx);
    }
    fx.push(...scheduler.plan(this.ctx(t)));
  }

  send(op, fx) {
    const reqId = 'r' + (++this.n);
    op.attempts += 1;
    op.sending = true;
    this.reqs.set(reqId, op);
    fx.push({
      type: 'http', reqId, method: 'POST', path: '/v1/jobs/' + op.jobId + '/events',
      headers: { Authorization: 'Bearer ' + this.session.token, 'Idempotency-Key': idempotency.keyFor(op) },
      body: { kind: op.kind, payload: op.payload },
    });
  }

  onResult(t, ev, fx) {
    const op = this.reqs.get(ev.reqId);
    this.reqs.delete(ev.reqId);
    if (!op) return this.pump(t, fx);
    delete op.sending;
    if (ev.status >= 200 && ev.status < 300) {
      this.ops = this.ops.filter((x) => x !== op);
      fx.push(...outbox.save(this.ops, this.dead, 'result'));
      return this.pump(t, fx);
    }
    const d = retry.decide(op, { status: ev.status, headers: ev.headers || {} }, t);
    if (d.action === 'dead') {
      this.ops = this.ops.filter((x) => x !== op);
      this.dead.push(op);
      fx.push({ type: 'surface', reason: 'rejected', jobId: op.jobId, kind: op.kind, detail: 'HTTP ' + ev.status });
    } else {
      op.nextAt = d.nextAt;
    }
    fx.push(...outbox.save(this.ops, this.dead, 'result'));
    return this.pump(t, fx);
  }
}

module.exports = { Engine };
