'use strict';

const { jobKey, isOwnerAuthPaused } = require('./dispatcher');

// Tell the OS when to wake the app to sync. Returns effects:
//   { type: 'schedule', id, delayMs, constraints: { network: 'connected' | 'unmetered' } }
//   { type: 'cancel', id }

function recoverableInFlight(ctx) {
  const ops = ctx.inFlightOps || [];
  for (const op of ops) {
    if (isOwnerAuthPaused(op.owner, ctx)) continue;
    if (ctx.blockedJobs && ctx.blockedJobs[jobKey(op.owner, op.jobId)]) continue;
    if (!ctx.session || !ctx.mayHandle(op, ctx.session)) continue;
    return true;
  }
  return false;
}

/** Heads only — same grouping as the dispatcher (successors wait without their own wake). */
function heads(ops) {
  const seen = new Set();
  const out = [];
  for (const op of ops) {
    const k = jobKey(op.owner, op.jobId);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(op);
  }
  return out;
}

function plan(ctx) {
  const id = 'sync';
  const constraints = { network: 'connected' };
  const hasInFlightRecovery = recoverableInFlight(ctx);

  let soonest = null;
  let needsNetwork = false;

  for (const op of heads(ctx.ops)) {
    if (op.owner == null) continue; // U5: never schedule for unowned work
    if (isOwnerAuthPaused(op.owner, ctx)) continue;
    if (ctx.blockedJobs && ctx.blockedJobs[jobKey(op.owner, op.jobId)]) continue;
    if (op.sending) continue;
    if (!ctx.session || op.owner !== ctx.session.user) continue;
    if (!ctx.mayHandle(op, ctx.session)) continue;

    const wait = Math.max(0, (op.nextAt || 0) - ctx.now);

    if (ctx.net === 'offline') {
      needsNetwork = true;
      if (soonest == null || wait < soonest) soonest = wait;
      continue;
    }

    if (soonest == null || wait < soonest) soonest = wait;
  }

  // Earliest actionable wake across retry deadlines and in-flight recovery.
  if (soonest != null && soonest > 0 && hasInFlightRecovery) {
    return [{
      type: 'schedule', id,
      delayMs: Math.max(1000, Math.min(30_000, soonest)),
      constraints,
    }];
  }
  if (soonest != null && soonest > 0) {
    return [{ type: 'schedule', id, delayMs: Math.max(1000, soonest), constraints }];
  }
  if (hasInFlightRecovery) {
    return [{ type: 'schedule', id, delayMs: 30_000, constraints }];
  }
  if (needsNetwork) {
    return [{ type: 'schedule', id, delayMs: Math.max(0, soonest || 0), constraints }];
  }
  return [{ type: 'cancel', id }];
}

module.exports = { plan };
