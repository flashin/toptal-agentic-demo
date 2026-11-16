'use strict';
const crypto = require('crypto');

// The Idempotency-Key header value sent with a request.
function keyFor(op) {
  return crypto.randomUUID();
}

module.exports = { keyFor };
