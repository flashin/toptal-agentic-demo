package com.fieldco.sync

import java.util.UUID

object Idempotency {
    /** The Idempotency-Key header value sent with a request. */
    fun keyFor(op: Op): String = UUID.randomUUID().toString()
}
