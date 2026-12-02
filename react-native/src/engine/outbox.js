'use strict';
// The outbox: durable queue + related engine state.

const STORAGE_KEY = 'outbox';

function empty() {
  return {
    ops: [],
    dead: [],
    blockedJobs: Object.create(null),
    authPause: Object.create(null),
    sendTimestamps: Object.create(null),
    authGen: Object.create(null),
  };
}

function asDict(o) {
  return Object.assign(Object.create(null), o && typeof o === 'object' && !Array.isArray(o) ? o : {});
}

// Rebuild from what the platform has stored. Called on every process start.
function restore(storage) {
  const raw = storage && storage[STORAGE_KEY];
  if (raw == null || raw === '') return empty();
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return {
        ops: parsed,
        dead: [],
        blockedJobs: Object.create(null),
        authPause: Object.create(null),
        sendTimestamps: Object.create(null),
        authGen: Object.create(null),
      };
    }
    return {
      ops: Array.isArray(parsed.ops) ? parsed.ops : [],
      dead: Array.isArray(parsed.dead) ? parsed.dead : [],
      blockedJobs: asDict(parsed.blockedJobs),
      authPause: asDict(parsed.authPause),
      sendTimestamps: asDict(parsed.sendTimestamps),
      authGen: asDict(parsed.authGen),
    };
  } catch (_) {
    return empty();
  }
}

// Persist whenever queue / block / auth-pause / retry state changes (and with each send).
function save(state, _reason) {
  return [{
    type: 'persist',
    key: STORAGE_KEY,
    value: JSON.stringify({
      ops: state.ops,
      dead: state.dead,
      blockedJobs: state.blockedJobs,
      authPause: state.authPause,
      sendTimestamps: state.sendTimestamps,
      authGen: state.authGen,
    }),
  }];
}

module.exports = { restore, save, STORAGE_KEY };
