package com.fieldco.sync

/** The outbox: operations waiting to be delivered. */
object Outbox {
    class Restored(val ops: MutableList<Op>, val dead: MutableList<Op>)

    /** Rebuild the outbox from what the platform has stored. Called on every process start. */
    fun restore(storage: Map<String, String>): Restored {
        return Restored(mutableListOf(), mutableListOf())
    }

    /** Called whenever the outbox changes or the app changes state. [reason] says which. */
    fun save(ops: List<Op>, dead: List<Op>, reason: String): List<Json> {
        return emptyList()
    }
}
