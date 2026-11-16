'use strict';
// The outbox: the list of operations waiting to be delivered.

// Rebuild the outbox from what the platform has stored. Called on every process start.
function restore(storage) {
  return { ops: [], dead: [] };
}

// Called whenever the outbox changes or the app changes state. `reason` says which.
function save(ops, dead, reason) {
  return [];
}

module.exports = { restore, save };
