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

function tokenFp(token) {
  if (token == null || token === '') return '';
  return crypto.createHash('sha256').update(String(token)).digest('hex').slice(0, 16);
}

class Engine {
  constructor() {
    this.session = null;   // { user, token } or null
    this.net = 'offline';  // 'offline' | 'cellular' | 'wifi'
    this.app = 'foreground';
    this.ops = [];
    this.dead = [];
    this.blockedJobs = Object.create(null);
    this.authPause = Object.create(null);
    this.sendTimestamps = Object.create(null);
    this.authGen = Object.create(null); // owner -> login generation (credential freshness)
    this.reqs = new Map(); // reqId -> { op, tokenFp, authGen }
    this.n = 0;
  }

  state() {
    return {
      ops: this.ops,
      dead: this.dead,
      blockedJobs: this.blockedJobs,
      authPause: this.authPause,
      sendTimestamps: this.sendTimestamps,
      authGen: this.authGen,
    };
  }

  persist(fx, reason) {
    fx.push(...outbox.save(this.state(), reason));
  }

  ctx(now) {
    return {
      now,
      session: this.session,
      net: this.net,
      ops: this.ops,
      mayHandle: ownership.mayHandle,
      blockedJobs: this.blockedJobs,
      authPause: this.authPause,
      tokenFp,
      inFlightOps: [...this.reqs.values()].map((m) => m.op),
    };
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
        this.blockedJobs = restored.blockedJobs;
        this.authPause = restored.authPause;
        this.sendTimestamps = restored.sendTimestamps;
        this.authGen = restored.authGen || Object.create(null);
        this.reqs = new Map();
        for (const op of this.ops) delete op.sending;
        this.pump(t, fx);
        break;
      }
      case 'enqueue': {
        const o = ev.op;
        this.ops.push({
          jobId: o.jobId,
          kind: o.kind,
          payload: o.payload || {},
          owner: this.session ? this.session.user : null,
          key: crypto.randomUUID(),
          attempts: 0,
          nextAt: 0,
        });
        this.persist(fx, 'enqueue');
        this.pump(t, fx);
        break;
      }
      case 'net':
        this.net = ev.state;
        this.pump(t, fx);
        break;
      case 'app':
        this.app = ev.state;
        this.persist(fx, 'app:' + ev.state);
        break;
      case 'login': {
        this.session = { user: ev.user, token: ev.token };
        this.authGen[ev.user] = (this.authGen[ev.user] || 0) + 1;
        const fp = tokenFp(ev.token);
        const pause = this.authPause[ev.user];
        if (pause && pause.tokenFp !== fp) {
          delete this.authPause[ev.user];
        }
        this.persist(fx, 'login');
        this.pump(t, fx);
        break;
      }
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
      for (const op of dispatcher.nextBatch(this.ops, this.ctx(t))) {
        this.send(op, t, fx);
      }
    }
    fx.push(...scheduler.plan(this.ctx(t)));
  }

  pruneTimestamps(jobId, now) {
    // Strict window: stamps older than or equal to (now - 2h) are expired, so an exact
    // deadline wake can free capacity without needing an extra external event.
    const windowStart = now - 2 * 60 * 60_000;
    const prev = Object.prototype.hasOwnProperty.call(this.sendTimestamps, jobId)
      ? this.sendTimestamps[jobId]
      : [];
    const arr = (Array.isArray(prev) ? prev : []).filter((ts) => ts > windowStart);
    this.sendTimestamps[jobId] = arr;
    return arr;
  }

  failHeadPermanently(op, detail, now, fx) {
    this.ops = this.ops.filter((x) => x !== op);
    this.dead.push(op);
    this.blockedJobs[dispatcher.jobKey(op.owner, op.jobId)] = {
      owner: op.owner,
      jobId: op.jobId,
      reason: detail,
      at: now,
    };
    fx.push({
      type: 'surface',
      reason: 'rejected',
      jobId: op.jobId,
      kind: op.kind,
      detail,
    });
  }

  send(op, now, fx) {
    const stamps = this.pruneTimestamps(op.jobId, now);
    if (stamps.length >= 60) {
      // Defer — do not permanently fail valid work when the rolling window is full.
      const oldest = stamps.reduce((a, b) => (a < b ? a : b));
      op.nextAt = Math.max(op.nextAt || 0, oldest + 2 * 60 * 60_000);
      this.persist(fx, 'budget-defer');
      return;
    }
    stamps.push(now);
    this.sendTimestamps[op.jobId] = stamps;

    const reqId = 'r' + (++this.n);
    const fp = tokenFp(this.session.token);
    const gen = this.authGen[op.owner] || 0;
    op.attempts += 1;
    op.sending = true;
    this.reqs.set(reqId, { op, tokenFp: fp, authGen: gen });
    fx.push({
      type: 'http',
      reqId,
      method: 'POST',
      path: '/v1/jobs/' + op.jobId + '/events',
      headers: {
        Authorization: 'Bearer ' + this.session.token,
        'Idempotency-Key': idempotency.keyFor(op),
      },
      body: { kind: op.kind, payload: op.payload },
    });
    this.persist(fx, 'send');
  }

  onResult(t, ev, fx) {
    const meta = this.reqs.get(ev.reqId);
    this.reqs.delete(ev.reqId);
    if (!meta) return this.pump(t, fx);
    const { op, tokenFp: rejectedFp, authGen: reqGen } = meta;
    delete op.sending;

    if (ev.status >= 200 && ev.status < 300) {
      this.ops = this.ops.filter((x) => x !== op);
      this.persist(fx, 'result-ok');
      return this.pump(t, fx);
    }

    if (ev.status === 401) {
      const owner = op.owner;
      if (owner != null) {
        const currentFp = (this.session && this.session.user === owner)
          ? tokenFp(this.session.token)
          : null;
        const existing = this.authPause[owner];
        const record = { tokenFp: rejectedFp, gen: reqGen || 0 };
        if (currentFp !== null && currentFp === rejectedFp) {
          // Active credential rejected — pause with the *current* login generation so a later
          // late-401 for an older login cannot overwrite it after logout.
          this.authPause[owner] = {
            tokenFp: rejectedFp,
            gen: this.authGen[owner] || 0,
          };
          fx.push({
            type: 'surface',
            reason: 'auth',
            jobId: op.jobId,
            kind: op.kind,
            detail: 'unauthorized',
          });
        } else if (currentFp !== null && currentFp !== rejectedFp) {
          // Late 401 for an old credential while a newer token is active — ignore.
        } else if (!existing || (reqGen || 0) >= (existing.gen || 0)) {
          // Signed out / other user: keep the freshest rejected credential by login generation.
          this.authPause[owner] = record;
        }
      }
      // Do not set nextAt retry — auth pause gates dispatch/scheduling.
      this.persist(fx, 'result-401');
      return this.pump(t, fx);
    }

    const d = retry.decide(op, {
      status: ev.status,
      headers: ev.headers || {},
      body: ev.body || {},
    }, t);

    if (d.action === 'dead') {
      this.failHeadPermanently(op, 'HTTP ' + ev.status, t, fx);
    } else if (d.action === 'retry') {
      op.nextAt = d.nextAt;
    }

    this.persist(fx, 'result');
    return this.pump(t, fx);
  }
}

module.exports = { Engine, tokenFp };
