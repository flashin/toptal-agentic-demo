'use strict';

// The Idempotency-Key header value sent with a request.
function keyFor(op) {
  return op.key;
}

module.exports = { keyFor };
