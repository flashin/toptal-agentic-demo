package com.fieldco.sync

object Ownership {
    /** May this operation be sent in the current session? */
    fun mayHandle(op: Op, session: Session?): Boolean = session != null
}
