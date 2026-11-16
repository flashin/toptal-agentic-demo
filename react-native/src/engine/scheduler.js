'use strict';

// Tell the OS when to wake the app to sync. Returns effects:
//   { type: 'schedule', id, delayMs, constraints: { network: 'connected' | 'unmetered' } }
//   { type: 'cancel', id }
function plan(ctx) {
  return [{ type: 'schedule', id: 'sync', delayMs: 30000, constraints: {} }];
}

module.exports = { plan };
