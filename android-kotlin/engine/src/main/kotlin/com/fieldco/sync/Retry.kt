package com.fieldco.sync

object Retry {
    /**
     * A request failed. Decide what happens to the operation: try again no earlier than some
     * time (ms on the engine clock), or stop trying.
     * [status] 0 means no answer. Header names are lower-case.
     */
    fun decide(op: Op, status: Int, headers: Map<String, String>, now: Long): Decision =
        Decision.Retry(now)
}
