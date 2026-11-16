package com.fieldco.sync

object Scheduler {
    /**
     * Tell the OS when to wake the app to sync. Returns effects:
     *   {type: schedule, id, delayMs, constraints: {network: connected | unmetered}}
     *   {type: cancel, id}
     */
    fun plan(ctx: Ctx): List<Json> {
        return listOf(linkedMapOf("type" to "schedule", "id" to "sync", "delayMs" to 30000L, "constraints" to emptyMap<String, Any?>()))
    }
}
