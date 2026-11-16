'use strict';

// Which queued operations should go on the wire right now?
function nextBatch(ops, ctx) {
  return ops.filter((op) => !op.sending && op.nextAt <= ctx.now && ctx.mayHandle(op, ctx.session));
}

module.exports = { nextBatch };
