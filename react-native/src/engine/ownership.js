'use strict';

// May this operation be sent in the current session?
function mayHandle(op, session) {
  return session != null;
}

module.exports = { mayHandle };
