'use strict';

// May this operation be sent in the current session?
function mayHandle(op, session) {
  return session != null && op.owner != null && op.owner === session.user;
}

module.exports = { mayHandle };
