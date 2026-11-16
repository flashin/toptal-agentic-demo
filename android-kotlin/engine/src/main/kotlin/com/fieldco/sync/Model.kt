package com.fieldco.sync

typealias Json = Map<String, Any?>

/** The person logged in on the device right now. */
data class Session(val user: String, val token: String)

/** One recorded operation waiting to be delivered. */
class Op(
    val jobId: String,
    val kind: String,
    val payload: Json,
    val owner: String?,
    val key: String,
    var attempts: Int = 0,
    var nextAt: Long = 0,
    var sending: Boolean = false,
) {
    fun toJson(): Json = linkedMapOf(
        "jobId" to jobId, "kind" to kind, "payload" to payload, "owner" to owner,
        "key" to key, "attempts" to attempts.toLong(), "nextAt" to nextAt,
    )

    companion object {
        @Suppress("UNCHECKED_CAST")
        fun fromJson(m: Json) = Op(
            jobId = m["jobId"] as String, kind = m["kind"] as String,
            payload = (m["payload"] as? Json) ?: emptyMap(), owner = m["owner"] as String?,
            key = m["key"] as String, attempts = ((m["attempts"] as? Number)?.toInt()) ?: 0,
            nextAt = ((m["nextAt"] as? Number)?.toLong()) ?: 0L,
        )
    }
}

/** What the engine knows when it asks a policy module for a decision. */
class Ctx(val now: Long, val session: Session?, val net: String, val ops: List<Op>)

/** Outcome of a failed request. */
sealed class Decision {
    data class Retry(val nextAt: Long) : Decision()
    object Dead : Decision()
}
