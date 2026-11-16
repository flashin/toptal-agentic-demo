'use strict';

// A request failed. Decide what happens to the operation.
//   { action: 'retry', nextAt }   next attempt no earlier than nextAt (ms on the engine clock)
//   { action: 'dead' }            stop trying
// `result` is { status, headers } (status 0 = no answer; header names are lower-case).
function decide(op, result, now) {
  return { action: 'retry', nextAt: now };
}

module.exports = { decide };
