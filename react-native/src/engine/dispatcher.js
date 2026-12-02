'use strict';

function jobKey(owner, jobId) {
  return String(owner) + '\0' + String(jobId);
}

function isOwnerAuthPaused(owner, ctx) {
  if (owner == null) return false;
  const pause = ctx.authPause && ctx.authPause[owner];
  if (!pause) return false;
  if (!ctx.session || ctx.session.user !== owner) return false;
  return ctx.tokenFp(ctx.session.token) === pause.tokenFp;
}

// Which queued operations should go on the wire right now?
// One eligible head per (owner, jobId), oldest first within the group.
function nextBatch(ops, ctx) {
  const groups = new Map();
  for (const op of ops) {
    const k = jobKey(op.owner, op.jobId);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(op);
  }

  const out = [];
  for (const group of groups.values()) {
    const head = group[0];
    if (isOwnerAuthPaused(head.owner, ctx)) continue;
    if (ctx.blockedJobs && ctx.blockedJobs[jobKey(head.owner, head.jobId)]) continue;
    if (head.sending) continue;
    if ((head.nextAt || 0) > ctx.now) continue;
    if (!ctx.mayHandle(head, ctx.session)) continue;
    out.push(head);
  }
  return out;
}

module.exports = { nextBatch, jobKey, isOwnerAuthPaused };
